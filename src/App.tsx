import React, { useState, useMemo } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import {
  Calculator,
  ArrowRight,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Table as TableIcon,
  ArrowDown,
  Info,
  PieChart as PieChartIcon,
  BarChart3,
  HelpCircle,
  GraduationCap,
  AlertOctagon,
} from 'lucide-react';

// --- Types & Interfaces ---

interface SimulationResult {
  year: number;
  realContribution: number;
  realBalance: number;
  nominalBalance: number;
  simpleNominalBalance: number;
  simpleRealBalance: number;
  realPrincipal: number;
}

interface SummaryData {
  realReturnRate: number;

  // 正解ルート（推奨・定額・実質ベース）
  annualContribReal: number;
  monthlyContribReal: number;
  finalRealBalance: number;
  finalNominalBalance: number;
  finalNominalBalanceRealVal: number;

  // 失敗ルート（インフレ無視・定額）
  monthlyContribSimple: number;
  finalSimpleRealBalance: number;
  shortfallAmount: number;
  monthlyDiff: number;

  // 構成比用（実質ベース）
  totalContribReal: number;
  totalProfitReal: number;
}

// --- Helper Functions ---

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(val);
};

const formatPercent = (val: number) => val.toFixed(2) + '%';

// --- Core Calculation Logic (FIXED) ---

const calculateSimulation = (
  targetAmount: number,
  years: number,
  nominalRate: number,
  inflationRate: number
): { data: SimulationResult[]; summary: SummaryData } => {
  // 1. レート変換 (％ -> 小数)
  const rNominal = nominalRate / 100;
  const rInflation = inflationRate / 100;

  // 2. 実質リターン率の計算 (Fisher Equation)
  const rReal = (1 + rNominal) / (1 + rInflation) - 1;

  // --- A. 推奨ルート（定額積立でインフレ勝ちするプラン・実質ベース） ---

  let annualContribReal = 0;
  if (rReal === 0) {
    annualContribReal = targetAmount / years;
  } else {
    // 期首払い (Annuity Due) の年金終価係数を使用
    const factorReal = ((Math.pow(1 + rReal, years) - 1) / rReal) * (1 + rReal);
    annualContribReal = targetAmount / factorReal;
  }

  // --- B. 失敗ルート（インフレ無視・名目リターンのみ計算） ---
  let annualContribSimple = 0;
  if (rNominal === 0) {
    annualContribSimple = targetAmount / years;
  } else {
    const factorSimple =
      ((Math.pow(1 + rNominal, years) - 1) / rNominal) * (1 + rNominal);
    annualContribSimple = targetAmount / factorSimple;
  }

  // --- 年別データの生成 ---
  const data: SimulationResult[] = [];

  let currentRealBalance = 0;
  let totalContribReal = 0;

  let currentSimpleNominalBalance = 0;

  for (let year = 1; year <= years; year++) {
    // 1. 推奨ルートの推移（実質ベース）
    currentRealBalance = (currentRealBalance + annualContribReal) * (1 + rReal);

    const currentNominalBalance =
      currentRealBalance * Math.pow(1 + rInflation, year);

    totalContribReal += annualContribReal;

    // 2. 失敗ルートの推移
    currentSimpleNominalBalance =
      (currentSimpleNominalBalance + annualContribSimple) * (1 + rNominal);
    const simpleRealVal =
      currentSimpleNominalBalance / Math.pow(1 + rInflation, year);

    data.push({
      year,
      realContribution: annualContribReal,
      realBalance: currentRealBalance,
      nominalBalance: currentNominalBalance,
      simpleNominalBalance: currentSimpleNominalBalance,
      simpleRealBalance: simpleRealVal,
      realPrincipal: totalContribReal,
    });
  }

  // 検証用
  const finalNominalBalance =
    currentRealBalance * Math.pow(1 + rInflation, years);
  const finalNominalBalanceRealVal =
    finalNominalBalance / Math.pow(1 + rInflation, years);

  // --- サマリー生成 ---
  const summary: SummaryData = {
    realReturnRate: rReal * 100,

    // 推奨ルート
    annualContribReal: annualContribReal,
    monthlyContribReal: annualContribReal / 12,
    finalRealBalance: currentRealBalance,
    finalNominalBalance: finalNominalBalance,
    finalNominalBalanceRealVal: finalNominalBalanceRealVal,

    // 失敗ルート
    monthlyContribSimple: annualContribSimple / 12,
    finalSimpleRealBalance: data[data.length - 1].simpleRealBalance,
    shortfallAmount: targetAmount - data[data.length - 1].simpleRealBalance,
    monthlyDiff: (annualContribReal - annualContribSimple) / 12,

    // 構成比
    totalContribReal: totalContribReal,
    totalProfitReal: currentRealBalance - totalContribReal,
  };

  return { data, summary };
};

// --- Main Component ---

export default function InvestmentSimulator() {
  // --- State ---
  const [showDetailTable, setShowDetailTable] = useState(false);
  const [showVerification, setShowVerification] = useState(false);
  const [showRealRateFormula, setShowRealRateFormula] = useState(false);

  // Inputs
  const [targetAmount, setTargetAmount] = useState(20000000);
  const [years, setYears] = useState(20);
  const [nominalRate, setNominalRate] = useState(7);
  const [inflationRate, setInflationRate] = useState(2);

  // --- Calculation ---
  const { data, summary } = useMemo(
    () => calculateSimulation(targetAmount, years, nominalRate, inflationRate),
    [targetAmount, years, nominalRate, inflationRate]
  );

  // --- Verification Logic ---
  const diff = Math.abs(targetAmount - summary.finalRealBalance);
  const errorRate = diff / (targetAmount || 1);
  const isVerified = errorRate < 0.001;

  // --- Bar Chart Logic (Stacked) ---
  const barData = useMemo(() => {
    return [
      {
        name: '資産構成',
        principal: summary.totalContribReal,
        profit: summary.totalProfitReal,
      },
    ];
  }, [summary]);

  // --- Handlers ---
  const handleReset = () => {
    setTargetAmount(20000000);
    setYears(20);
    setNominalRate(7);
    setInflationRate(2);
    setShowRealRateFormula(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans pb-12">
      {/* Navbar / Header */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-blue-600 rounded-lg shadow-md">
              <Calculator className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 leading-tight">
                積立投資シミュレーター
              </h1>
              <p className="text-xs text-slate-500">
                インフレ負けしないための「積立金額」を計算
              </p>
            </div>
          </div>
          <button
            onClick={handleReset}
            className="flex items-center px-3 py-1.5 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            リセット
          </button>
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 py-8 space-y-8">
        {/* Introduction Section */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="flex items-start">
            <div className="p-2 bg-blue-100 rounded-full mr-4 shrink-0">
              <Info className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 mb-2">
                本当の「必要積立額」を知りましょう
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                よくある投資のシミュレーターはインフレ（物価上昇）を考慮していません。
                <br />
                「20年後に2,000万円」貯めても、モノの値段が上がっていたら、今の2,000万円分の買い物はできません。
                <br />
                将来の購買力を守るためには、見かけの利回りではなく、インフレ分を差し引いた
                <strong className="text-blue-700 font-bold border-b-2 border-blue-200">
                  「実質リターン」を使って積立計画を立てることが何より重要
                </strong>
                です。
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* LEFT COLUMN: Inputs */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 bg-slate-50">
                <h3 className="text-sm font-bold text-slate-800 flex items-center">
                  <div className="w-1.5 h-4 bg-blue-500 rounded-full mr-2"></div>
                  シミュレーション条件
                </h3>
              </div>

              <div className="p-6 space-y-6">
                {/* Target Amount */}
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    将来使いたい金額{' '}
                    <span className="text-xs font-normal text-slate-500">
                      （今の金銭感覚で準備したい金額）
                    </span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                      ¥
                    </span>
                    <input
                      type="number"
                      value={targetAmount}
                      onChange={(e) => setTargetAmount(Number(e.target.value))}
                      step={100000}
                      className="w-full pl-8 pr-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all font-mono text-lg"
                    />
                  </div>
                  <input
                    type="range"
                    min={1000000}
                    max={100000000}
                    step={1000000}
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(Number(e.target.value))}
                    className="w-full mt-2 h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                  />
                  <div className="text-right text-xs text-slate-400 mt-1">
                    {formatCurrency(targetAmount)}
                  </div>
                </div>

                {/* Years */}
                <div>
                  <label className="flex justify-between text-sm font-semibold text-slate-700 mb-2">
                    <span>積立期間</span>
                    <span className="text-blue-600">{years} 年</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={50}
                    value={years}
                    onChange={(e) => setYears(Number(e.target.value))}
                    className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                  />
                </div>

                {/* Rates Grid */}
                <div className="grid grid-cols-1 gap-6">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">
                      想定する投資利回り (年利)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        value={nominalRate}
                        onChange={(e) => setNominalRate(Number(e.target.value))}
                        step={0.1}
                        className="w-full pr-8 pl-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                        %
                      </span>
                    </div>
                    {/* 利回りの目安注釈 */}
                    <div className="text-[10px] text-slate-500 mt-1.5 bg-slate-50 p-2 rounded border border-slate-100 leading-tight">
                      <span className="font-bold text-slate-600 mr-1">
                        入力のヒント:
                      </span>
                      株式投資の期待リターン(実質)は
                      <span className="font-bold text-blue-600 mx-0.5">5%</span>
                      程度が目安です。株式100％で運用する人は、
                      <div className="mt-1 font-mono bg-white px-1 rounded border border-slate-200 inline-block text-slate-600">
                        目安 = 5% + インフレ率
                      </div>
                      <span className="ml-1">を入力してください。</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">
                      物価上昇率(モノの値段が上がるペース)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        value={inflationRate}
                        onChange={(e) =>
                          setInflationRate(Number(e.target.value))
                        }
                        step={0.1}
                        className="w-full pr-8 pl-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                        %
                      </span>
                    </div>
                    {/* インフレ率の目安注釈 */}
                    <div className="text-[10px] text-slate-500 mt-1.5 bg-slate-50 p-2 rounded border border-slate-100 leading-tight">
                      <span className="font-bold text-slate-600 mr-1">
                        目安:
                      </span>
                      各国のインフレ目標は
                      <span className="font-bold text-blue-600 mx-0.5">2%</span>
                      程度です。より保守的に見積もる場合は
                      <span className="font-bold text-slate-600 mx-0.5">
                        3%
                      </span>
                      などに設定してください。
                    </div>
                  </div>
                </div>

                {/* Real Rate Calc Display */}
                <div className="bg-blue-50 p-4 rounded-lg border border-blue-200 relative shadow-sm">
                  <div className="flex justify-between items-center mb-1">
                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-blue-800">
                        実質リターン
                      </span>
                      <span className="text-[10px] text-blue-600">
                        ※この数値が計画の鍵です
                      </span>
                    </div>
                    <span className="text-xl font-bold text-blue-700">
                      {formatPercent(summary.realReturnRate)}
                    </span>
                  </div>

                  <button
                    onClick={() => setShowRealRateFormula(!showRealRateFormula)}
                    className="text-xs text-blue-600 hover:text-blue-800 underline flex items-center mt-2"
                  >
                    <HelpCircle className="w-3 h-3 mr-1" />
                    詳細な計算式を見る
                  </button>

                  {showRealRateFormula && (
                    <div className="mt-3 pt-3 border-t border-blue-200 text-xs text-slate-600 animate-in fade-in zoom-in-95 origin-top">
                      <div className="font-mono bg-white p-2 rounded border border-blue-100 mb-2">
                        (1 + 利回り) ÷ (1 + 物価上昇) - 1
                      </div>
                      <div className="space-y-1 font-mono text-[10px] text-slate-500">
                        <div>
                          = (1 + {nominalRate / 100}) ÷ (1 +{' '}
                          {inflationRate / 100}) - 1
                        </div>
                        <div>
                          = {(1 + nominalRate / 100).toFixed(4)} ÷{' '}
                          {(1 + inflationRate / 100).toFixed(4)} - 1
                        </div>
                        <div>
                          = {(summary.realReturnRate / 100).toFixed(5)}...
                        </div>
                        <div className="text-blue-600 font-bold mt-1">
                          = {formatPercent(summary.realReturnRate)}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Results & Visualization */}
          <div className="lg:col-span-8 space-y-6">
            {/* 1. Main Result (The "Answer") */}
            <div className="bg-white rounded-2xl shadow-md border border-blue-100 overflow-hidden">
              <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-6 py-4 text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
                <div className="flex items-center">
                  <CheckCircle className="w-6 h-6 mr-2 shrink-0" />
                  <div>
                    <div className="flex items-baseline flex-wrap gap-x-2">
                      <h2 className="text-lg font-bold leading-none">
                        推奨される積立プラン
                      </h2>
                      <span className="text-sm text-blue-100 font-normal">
                        (実質リターン {formatPercent(summary.realReturnRate)}{' '}
                        で計算)
                      </span>
                    </div>
                    <p className="text-[10px] text-blue-100 opacity-90 mt-1">
                      インフレに負けない「正解」の金額
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs bg-white/20 px-2 py-1 rounded text-white font-medium inline-block">
                    定額積立でインフレ対応済
                  </div>
                </div>
              </div>

              <div className="p-8">
                <div className="flex flex-col md:flex-row items-center justify-between gap-8">
                  {/* Left: Contribution */}
                  <div className="text-center md:text-left">
                    <p className="text-sm text-slate-500 font-medium mb-1">
                      毎月必要な積立額
                    </p>
                    <div className="text-4xl md:text-5xl font-bold text-slate-800 tracking-tight">
                      {formatCurrency(summary.monthlyContribReal)}
                      <span className="text-lg text-slate-400 font-normal ml-1">
                        /月
                      </span>
                    </div>
                    {/* UPDATED: インフレ率反映 */}
                    <p className="text-xs text-blue-600 mt-2 font-medium bg-blue-50 inline-block px-3 py-1 rounded-full">
                      この金額なら、{inflationRate}%のインフレが起きても安心
                    </p>
                  </div>

                  <ArrowRight className="hidden md:block w-8 h-8 text-slate-300" />

                  {/* Right: Outcome */}
                  <div className="text-center md:text-right">
                    <p className="text-sm text-slate-500 font-medium mb-1">
                      {years}年後の資産価値
                    </p>
                    <div className="text-2xl md:text-3xl font-bold text-blue-700">
                      {formatCurrency(summary.finalRealBalance)}
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      （今の金銭感覚での価値を維持）
                    </p>
                    <div className="mt-2 text-xs text-slate-400 border-t border-slate-100 pt-2">
                      額面上の資産額:{' '}
                      <span className="font-mono text-slate-600">
                        {formatCurrency(summary.finalNominalBalance)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Comparison / Warning */}
            <div className="bg-orange-50 rounded-2xl border border-orange-100 p-6 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-10">
                <AlertTriangle className="w-32 h-32 text-orange-600" />
              </div>

              <h3 className="text-base font-bold text-orange-800 flex items-center mb-6">
                <AlertOctagon className="w-5 h-5 mr-2" />
                なぜ名目リターンで試算した「少ない積立額」を使ってはいけないのか？
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 relative z-10">
                {/* Trap Side */}
                <div className="bg-white/60 rounded-xl p-4 border border-orange-200">
                  {/* UPDATED: タイトル修正 */}
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">
                    名目利回りで試算した場合の積立額
                  </div>
                  <div className="mb-4">
                    <span className="text-2xl font-bold text-slate-700">
                      {formatCurrency(summary.monthlyContribSimple)}
                    </span>
                    <span className="text-xs text-slate-500">/月</span>
                  </div>
                  <p className="text-xs text-orange-800 leading-relaxed">
                    推奨プランより{' '}
                    <strong className="bg-orange-100 px-1 rounded">
                      月 {formatCurrency(summary.monthlyDiff)} 安く
                    </strong>{' '}
                    済みますが、これはインフレを無視した計算です。
                  </p>
                </div>

                {/* Reality Side */}
                <div className="bg-white rounded-xl p-4 border border-red-200 shadow-sm relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-1 h-full bg-red-500"></div>
                  <div className="text-xs font-bold text-red-600 uppercase tracking-wide mb-2">
                    現実（インフレ {inflationRate}% を考慮）
                  </div>
                  <div className="flex justify-between items-end mb-1">
                    <span className="text-xs text-slate-500">
                      将来の実質価値不足額
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-red-600 mb-2">
                    -{formatCurrency(summary.shortfallAmount)}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    インフレを考慮しない利回りだと、将来これだけの価値（購買力）が不足してしまいます。
                  </p>
                </div>
              </div>
            </div>

            {/* 3. Graphs Section */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
              <div className="mb-6">
                <h3 className="text-lg font-bold text-slate-800">
                  資産の成長シミュレーション
                </h3>
                <p className="text-sm text-slate-500">
                  あなたの資産（購買力）と、額面上の資産額の推移
                </p>
              </div>

              {/* Chart 1: Balance History */}
              <div className="mb-10">
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={data}
                      margin={{ top: 10, right: 30, left: 10, bottom: 5 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="#e2e8f0"
                      />
                      <XAxis
                        dataKey="year"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#64748b', fontSize: 12 }}
                        dy={10}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#64748b', fontSize: 12 }}
                        tickFormatter={(val) => `${(val / 10000).toFixed(0)}万`}
                        width={50}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '12px',
                          border: 'none',
                          boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                        }}
                        formatter={(value: number) => formatCurrency(value)}
                        labelFormatter={(label) => `${label}年目`}
                      />
                      <Legend iconType="circle" />

                      <Line
                        type="monotone"
                        dataKey="realBalance"
                        name="実質的な価値 (購買力)"
                        stroke="#3b82f6"
                        strokeWidth={3}
                        dot={false}
                        activeDot={{ r: 6 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="nominalBalance"
                        name="額面上の資産額"
                        stroke="#94a3b8"
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        dot={false}
                        activeDot={{ r: 6 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <div className="text-xs text-center text-slate-400 mt-2 flex flex-wrap justify-center gap-4">
                  <span className="flex items-center">
                    <span className="w-3 h-1 bg-blue-500 rounded mr-1"></span>
                    推奨プランの価値
                  </span>
                  <span className="flex items-center">
                    <span className="w-3 h-1 bg-slate-400 rounded mr-1"></span>
                    推奨プランの額面額
                  </span>
                </div>
              </div>

              {/* Detail Data Table */}
              <div className="mt-6 border-t border-slate-100 pt-6">
                <button
                  onClick={() => setShowDetailTable(!showDetailTable)}
                  className="w-full flex items-center justify-between p-4 bg-slate-50 hover:bg-slate-100 rounded-xl transition-colors group"
                >
                  <div className="flex items-center">
                    <TableIcon className="w-5 h-5 text-slate-500 mr-3" />
                    <span className="font-bold text-slate-700">
                      年別詳細推移表
                    </span>
                  </div>
                  {showDetailTable ? (
                    <ChevronUp className="w-5 h-5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-slate-400" />
                  )}
                </button>

                {showDetailTable && (
                  <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 animate-in fade-in slide-in-from-top-2">
                    <table className="w-full text-sm text-left whitespace-nowrap">
                      <thead className="bg-slate-100 text-slate-600 font-semibold">
                        <tr>
                          <th className="px-4 py-3 sticky left-0 bg-slate-100 z-10">
                            年数
                          </th>
                          <th className="px-4 py-3 text-right text-blue-700 bg-blue-50">
                            積立累計(推奨)
                          </th>
                          <th className="px-4 py-3 text-right font-bold text-blue-700 bg-blue-50">
                            実質資産価値
                          </th>
                          <th className="px-4 py-3 text-right text-slate-400">
                            額面資産額
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {data.map((row) => (
                          <tr key={row.year} className="hover:bg-slate-50">
                            <td className="px-4 py-3 sticky left-0 bg-white z-10 font-medium text-slate-700 border-r border-slate-100">
                              {row.year}年目
                            </td>
                            <td className="px-4 py-3 text-right text-slate-600">
                              {formatCurrency(row.realPrincipal)}
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-blue-700 bg-blue-50/30">
                              {formatCurrency(row.realBalance)}
                            </td>
                            <td className="px-4 py-3 text-right text-slate-400 font-mono text-xs">
                              {formatCurrency(row.nominalBalance)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Chart 3: Bar Chart (Stacked) - Replaced Pie Chart */}
              <div className="mt-8 pt-8 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    {/* CHANGED: layout="vertical" removed for vertical bars, cursor set to transparent */}
                    <BarChart data={barData} barSize={60}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="#e2e8f0"
                      />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 12, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={(val) => `${(val / 10000).toFixed(0)}万`}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 12, fill: '#64748b' }}
                      />
                      <Tooltip
                        cursor={{ fill: 'transparent' }}
                        formatter={(val: number) => formatCurrency(val)}
                        contentStyle={{
                          borderRadius: '12px',
                          border: 'none',
                          boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                        }}
                      />
                      <Legend />
                      <Bar
                        dataKey="principal"
                        name="積立元本"
                        stackId="a"
                        fill="#94a3b8"
                        radius={[0, 0, 4, 4]}
                      />
                      <Bar
                        dataKey="profit"
                        name="運用収益"
                        stackId="a"
                        fill="#3b82f6"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div>
                  <h4 className="font-bold text-slate-700 mb-2 flex items-center">
                    <BarChart3 className="w-4 h-4 mr-2" />
                    将来の資産内訳（実質価値ベース）
                  </h4>
                  <div className="space-y-3">
                    <div className="flex justify-between items-center p-2 bg-slate-50 rounded border border-slate-100">
                      <div className="flex items-center">
                        <div className="w-3 h-3 bg-slate-400 rounded-full mr-2"></div>
                        <span className="text-sm text-slate-600">
                          積立元本 (あなたの入金)
                        </span>
                      </div>
                      <span className="font-mono font-medium">
                        {formatCurrency(summary.totalContribReal)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center p-2 rounded border bg-blue-50 border-blue-100">
                      <div className="flex items-center">
                        <div className="w-3 h-3 rounded-full mr-2 bg-blue-500"></div>
                        <span className="text-sm text-slate-600">運用収益</span>
                      </div>
                      <span className="font-mono font-bold text-blue-600">
                        {formatCurrency(summary.totalProfitReal)}
                      </span>
                    </div>
                    <div className="text-right text-xs text-slate-400 mt-1">
                      合計:{' '}
                      {formatCurrency(
                        summary.totalContribReal + summary.totalProfitReal
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Verification Box (Moved to Bottom & Toggleable) */}
        <div className="max-w-4xl mx-auto pt-12 pb-8">
          <button
            onClick={() => setShowVerification(!showVerification)}
            className="flex items-center justify-center w-full text-slate-400 hover:text-slate-600 transition-colors text-sm font-medium mb-4"
          >
            <GraduationCap className="w-4 h-4 mr-2" />
            {showVerification
              ? '計算の詳しい根拠を隠す'
              : '詳しい計算根拠を見る（専門家向け）'}
            {showVerification ? (
              <ChevronUp className="w-4 h-4 ml-1" />
            ) : (
              <ChevronDown className="w-4 h-4 ml-1" />
            )}
          </button>

          {showVerification && (
            <div
              className={`p-5 rounded-2xl border animate-in fade-in slide-in-from-top-2 ${
                isVerified
                  ? 'bg-slate-50 border-slate-200'
                  : 'bg-red-50 border-red-200'
              }`}
            >
              <h3 className="font-bold text-sm mb-4 text-slate-800 flex items-center">
                <Calculator className="w-4 h-4 mr-2 text-slate-500" />
                理論的整合性の証明 (Developer Mode)
              </h3>

              <div className="space-y-4 text-sm">
                <div className="text-xs text-slate-500 bg-slate-100 p-2 rounded mb-4">
                  ※修正後ロジック:
                  実質リターン率（フィッシャー方程式）を直接使用して、目標額（現在価値）に対して定額積立額を計算しています。
                </div>

                {/* Step 1: Real Result */}
                <div className="relative pl-4 border-l-2 border-slate-300">
                  <div className="text-xs text-slate-500 mb-1">
                    1. 推奨プランの最終実質資産額
                  </div>
                  <div className="font-bold text-slate-700 font-mono text-base">
                    {formatCurrency(summary.finalRealBalance)}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    (実質リターン {formatPercent(summary.realReturnRate)} で
                    {years}年間積立した結果)
                  </div>
                </div>

                {/* Transition Arrow */}
                <div className="flex flex-col items-center justify-center text-xs text-slate-500 py-1">
                  <div className="flex items-center space-x-2 bg-white px-3 py-1.5 rounded-full border border-slate-200 shadow-sm">
                    <span className="font-mono">
                      × (1 + {inflationRate / 100})^{years}
                    </span>
                    <span>で名目に変換</span>
                  </div>
                  <ArrowDown className="w-4 h-4 text-slate-300 -mt-1" />
                </div>

                {/* Step 2: Nominal Result */}
                <div className="relative pl-4 border-l-2 border-blue-200">
                  <div className="text-xs text-slate-500 mb-1">
                    2. 額面資産額への変換結果
                  </div>
                  <div className="font-bold text-blue-700 font-mono text-base">
                    {formatCurrency(summary.finalNominalBalance)}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    ({years}年後の証券口座の評価額)
                  </div>
                </div>

                {/* Step 3: Conclusion */}
                <div
                  className={`mt-4 pt-3 border-t ${
                    isVerified ? 'border-slate-200' : 'border-red-200'
                  }`}
                >
                  <div className="flex items-start">
                    {isVerified ? (
                      <CheckCircle className="w-5 h-5 text-green-600 mr-2 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-red-600 mr-2 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div
                        className={`font-bold ${
                          isVerified ? 'text-green-700' : 'text-red-700'
                        }`}
                      >
                        {isVerified ? '完全一致 (証明完了)' : '不一致 (要確認)'}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 leading-relaxed">
                        推奨プランの目標実質額
                        <span className="font-mono font-medium mx-1 text-slate-700">
                          {formatCurrency(targetAmount)}
                        </span>
                        と計算結果が
                        {isVerified
                          ? '完全に整合しています'
                          : '食い違っています'}
                        。
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
