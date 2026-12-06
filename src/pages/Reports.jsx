import { Award, Calendar, Download, FileText, Percent, TrendingUp } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import IncomeExpenseChart from '../components/IncomeExpenseChart'
import StatCard from '../components/StatCard'
import { useAuth } from '../hooks/useAuth'
import { useFinance } from '../hooks/useFinance'
import {
  formatCompactCurrency,
  formatCurrency,
  formatMonthLabel,
  getMonthKey,
} from '../services/formatters'
import { CATEGORY_COLOR_MAP } from '../services/mockData'
import { exportFinancialReportPdf } from '../services/pdfReportService'

const PERIOD_OPTIONS = [
  { value: 'all', label: 'All Time' },
  { value: '6m', label: 'Last 6 Months' },
  { value: '3m', label: 'Last 3 Months' },
  { value: '1m', label: 'Current Month' },
]

function NetTooltip({ active, payload, label, currency }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-slate-900">{label}</p>
      <p className="mt-0.5 font-medium text-indigo-600">
        Net Savings: {formatCurrency(payload[0].value, currency)}
      </p>
    </div>
  )
}

export default function Reports() {
  const { sortedTransactions, monthlySeries, currency } = useFinance()
  const { user } = useAuth()
  const [period, setPeriod] = useState('all')
  const [isExportingPdf, setIsExportingPdf] = useState(false)
  const chartWrapperRef = useRef(null)

  const selectedPeriodLabel =
    PERIOD_OPTIONS.find((opt) => opt.value === period)?.label || 'All Time'

  const filteredTransactions = useMemo(() => {
    if (period === 'all' || monthlySeries.length === 0) {
      return sortedTransactions
    }
    const monthCount = period === '6m' ? 6 : period === '3m' ? 3 : 1
    const allowedMonths = new Set(
      monthlySeries.slice(-monthCount).map((entry) => entry.monthKey)
    )
    return sortedTransactions.filter((tx) => allowedMonths.has(getMonthKey(tx.date)))
  }, [period, sortedTransactions, monthlySeries])

  const filteredSummary = useMemo(() => {
    const totalIncome = filteredTransactions
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + Number(t.amount), 0)

    const totalExpenses = filteredTransactions
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + Number(t.amount), 0)

    const totalBalance = totalIncome - totalExpenses
    const savingsRate = totalIncome > 0 ? ((totalIncome - totalExpenses) / totalIncome) * 100 : 0

    return { totalIncome, totalExpenses, totalBalance, savingsRate }
  }, [filteredTransactions])

  const filteredMonthlySeries = useMemo(() => {
    const map = new Map()
    filteredTransactions.forEach((tx) => {
      const key = getMonthKey(tx.date)
      if (!key) return
      if (!map.has(key)) {
        map.set(key, {
          monthKey: key,
          month: formatMonthLabel(key),
          income: 0,
          expenses: 0,
          net: 0,
        })
      }
      const entry = map.get(key)
      if (tx.type === 'income') {
        entry.income += Number(tx.amount)
      } else {
        entry.expenses += Number(tx.amount)
      }
      entry.net = entry.income - entry.expenses
    })

    return Array.from(map.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey))
  }, [filteredTransactions])

  const filteredCategoryExpenses = useMemo(() => {
    const totals = new Map()
    filteredTransactions
      .filter((t) => t.type === 'expense')
      .forEach((tx) => {
        totals.set(tx.category, (totals.get(tx.category) || 0) + Number(tx.amount))
      })

    const totalExpenseSum = Array.from(totals.values()).reduce((a, b) => a + b, 0)

    return Array.from(totals.entries())
      .map(([name, value]) => ({
        name,
        value,
        color: CATEGORY_COLOR_MAP[name] || '#64748b',
        percentage: totalExpenseSum > 0 ? (value / totalExpenseSum) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value)
  }, [filteredTransactions])

  const topCategory = filteredCategoryExpenses[0]
  const avgMonthlyExpense =
    filteredMonthlySeries.length > 0
      ? filteredSummary.totalExpenses / filteredMonthlySeries.length
      : 0

  const bestMonth = filteredMonthlySeries.reduce(
    (best, item) => (!best || item.net > best.net ? item : best),
    null
  )

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Title',
      'Type',
      'Category',
      'Currency',
      'Amount',
      'Formatted Amount',
      'Date',
      'Payment Method',
      'Notes',
    ]
    const rows = filteredTransactions.map((tx) => [
      tx.id,
      `"${(tx.title || '').replace(/"/g, '""')}"`,
      tx.type,
      `"${tx.category}"`,
      currency,
      tx.amount,
      `"${formatCurrency(tx.amount, currency)}"`,
      tx.date,
      `"${tx.paymentMethod}"`,
      `"${(tx.notes || '').replace(/"/g, '""')}"`,
    ])

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `spendwise-transactions-report-${currency.toLowerCase()}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleExportPdf = async () => {
    setIsExportingPdf(true)
    try {
      await exportFinancialReportPdf({
        summary: filteredSummary,
        categoryExpenses: filteredCategoryExpenses,
        transactions: filteredTransactions,
        currency,
        periodLabel: selectedPeriodLabel,
        userName: user?.name,
        chartContainer: chartWrapperRef.current,
      })
    } finally {
      setIsExportingPdf(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Analytics &amp; Insights
          </h2>
          <p className="text-xs text-slate-500">
            Performance metrics computed from your recorded transactions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            aria-label="Select reporting period"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs outline-none focus:border-indigo-500"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-indigo-600" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={isExportingPdf}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-60"
          >
            <FileText className="h-4 w-4" />
            {isExportingPdf ? 'Generating PDF...' : 'Export PDF'}
          </button>
        </div>
      </div>

      {/* Insight KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Savings Rate"
          value={`${filteredSummary.savingsRate.toFixed(1)}%`}
          icon={Percent}
          tone="emerald"
          subtitle="Share of income retained"
        />
        <StatCard
          title="Top Expense Category"
          value={topCategory ? topCategory.name : 'N/A'}
          icon={Award}
          tone="indigo"
          subtitle={
            topCategory
              ? `${formatCurrency(topCategory.value, currency)} (${topCategory.percentage.toFixed(0)}%)`
              : 'No expenses yet'
          }
        />
        <StatCard
          title="Avg. Monthly Spend"
          value={formatCurrency(avgMonthlyExpense, currency)}
          icon={Calendar}
          tone="sky"
          subtitle={`Across ${filteredMonthlySeries.length} active ${
            filteredMonthlySeries.length === 1 ? 'month' : 'months'
          }`}
        />
        <StatCard
          title="Best Cashflow Month"
          value={bestMonth ? bestMonth.month : 'N/A'}
          icon={TrendingUp}
          tone="emerald"
          subtitle={
            bestMonth ? `Net +${formatCurrency(bestMonth.net, currency)}` : 'No data'
          }
        />
      </section>

      {/* Net Cashflow Trend + Monthly Comparison */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="mb-4">
            <h3 className="font-display text-base font-bold text-slate-900">
              Net Savings Trend
            </h3>
            <p className="text-xs text-slate-500">Monthly surplus (Income minus Expenses)</p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={filteredMonthlySeries}
                margin={{ top: 8, right: 8, left: -10, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="netFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  tickFormatter={(v) => formatCompactCurrency(v, currency)}
                />
                <Tooltip content={<NetTooltip currency={currency} />} />
                <Area
                  type="monotone"
                  dataKey="net"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                  fill="url(#netFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div ref={chartWrapperRef}>
          <IncomeExpenseChart data={filteredMonthlySeries} />
        </div>
      </section>

      {/* Category Breakdown Table */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <h3 className="font-display mb-4 text-base font-bold text-slate-900">
          Expense Category Breakdown
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-semibold tracking-wider text-slate-400 uppercase">
                <th className="pb-3">Category</th>
                <th className="pb-3">Share of Spend</th>
                <th className="pb-3 text-right">Total Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCategoryExpenses.map((cat) => (
                <tr key={cat.name} className="hover:bg-slate-50/70">
                  <td className="py-3.5 font-medium text-slate-900">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      {cat.name}
                    </span>
                  </td>
                  <td className="py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="h-2 w-36 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${cat.percentage}%`,
                            backgroundColor: cat.color,
                          }}
                        />
                      </div>
                      <span className="text-xs font-medium text-slate-500">
                        {cat.percentage.toFixed(1)}%
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 text-right font-semibold text-slate-900">
                    {formatCurrency(cat.value, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
