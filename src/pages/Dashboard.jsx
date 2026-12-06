import { ArrowRight, Plus, RefreshCw, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import CategoryExpenseChart from '../components/CategoryExpenseChart'
import IncomeExpenseChart from '../components/IncomeExpenseChart'
import StatCard from '../components/StatCard'
import TransactionsTable from '../components/TransactionsTable'
import { useFinance } from '../hooks/useFinance'
import { formatCurrency } from '../services/formatters'

export default function Dashboard() {
  const {
    summary,
    sortedTransactions,
    categoryExpenses,
    txLoading,
    txError,
    refreshTransactions,
    currency,
    openTxModal,
  } = useFinance()
  const recentTransactions = sortedTransactions.slice(0, 6)

  return (
    <div className="space-y-6">
      {txError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          <span>{txError}</span>
          <button
            type="button"
            onClick={refreshTransactions}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 font-semibold text-rose-700 shadow-xs hover:bg-rose-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard
          title="Total Balance"
          value={txLoading ? '...' : formatCurrency(summary.totalBalance, currency)}
          icon={Wallet}
          tone="indigo"
          trend={`${summary.savingsRate.toFixed(1)}% saved`}
          subtitle="Net available across all records"
        />
        <StatCard
          title="Total Income"
          value={txLoading ? '...' : formatCurrency(summary.totalIncome, currency)}
          icon={TrendingUp}
          tone="emerald"
          trend="Inflow"
          subtitle="Salary, freelance & dividends"
        />
        <StatCard
          title="Total Expenses"
          value={txLoading ? '...' : formatCurrency(summary.totalExpenses, currency)}
          icon={TrendingDown}
          tone="rose"
          trend="Outflow"
          subtitle={`Tracked across ${categoryExpenses.length} ${
            categoryExpenses.length === 1 ? 'category' : 'categories'
          }`}
        />
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <IncomeExpenseChart />
        <CategoryExpenseChart />
      </section>

      {/* Recent Transactions */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Recent Transactions
            </h2>
            <p className="text-xs text-slate-500">Latest 6 recorded financial activities</p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={openTxModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Add New
            </button>
            <Link
              to="/transactions"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              View All
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <TransactionsTable
          transactions={recentTransactions}
          loading={txLoading}
          emptyMessage="No transactions recorded yet."
        />
      </section>
    </div>
  )
}
