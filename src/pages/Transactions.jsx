import { Plus, RefreshCw, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import TransactionsTable from '../components/TransactionsTable'
import { useFinance } from '../hooks/useFinance'
import { formatCurrency } from '../services/formatters'
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../services/mockData'

const ALL_CATEGORIES = [
  ...EXPENSE_CATEGORIES.map((c) => c.name),
  ...INCOME_CATEGORIES.map((c) => c.name),
]

export default function Transactions() {
  const {
    sortedTransactions,
    txLoading,
    txError,
    refreshTransactions,
    currency,
    openTxModal,
  } = useFinance()
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [dateFilter, setDateFilter] = useState('')
  const [sortBy, setSortBy] = useState('date-desc')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const items = sortedTransactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false
      if (dateFilter && tx.date !== dateFilter) return false
      if (q && !tx.title.toLowerCase().includes(q)) {
        return false
      }
      return true
    })

    return [...items].sort((a, b) => {
      if (sortBy === 'date-asc') return new Date(a.date) - new Date(b.date)
      if (sortBy === 'amount-desc') return Number(b.amount) - Number(a.amount)
      if (sortBy === 'amount-asc') return Number(a.amount) - Number(b.amount)
      return new Date(b.date) - new Date(a.date)
    })
  }, [sortedTransactions, search, typeFilter, categoryFilter, dateFilter, sortBy])

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, tx) => {
        if (tx.type === 'income') acc.income += Number(tx.amount)
        else acc.expense += Number(tx.amount)
        return acc
      },
      { income: 0, expense: 0 }
    )
  }, [filtered])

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

      {/* Filter & Summary Bar */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Search */}
          <div className="relative flex-1 lg:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search transactions by title..."
              className="w-full rounded-xl border border-slate-200 py-2.5 pr-4 pl-10 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter by transaction type"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-500"
            >
              <option value="all">All Types</option>
              <option value="income">Income Only</option>
              <option value="expense">Expenses Only</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-500"
            >
              <option value="all">All Categories</option>
              {ALL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5">
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter by date"
                className="text-sm text-slate-700 outline-none"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  title="Clear date filter"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort transactions"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-500"
            >
              <option value="date-desc">Newest First</option>
              <option value="date-asc">Oldest First</option>
              <option value="amount-desc">Highest Amount</option>
              <option value="amount-asc">Lowest Amount</option>
            </select>

            <button
              type="button"
              onClick={openTxModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Add Transaction
            </button>
          </div>
        </div>

        {/* Filtered Totals Strip */}
        <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4 text-xs">
          <span className="rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-700">
            Showing {filtered.length} of {sortedTransactions.length} entries
          </span>
          <span className="rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-700">
            Filtered Income: {formatCurrency(totals.income, currency)}
          </span>
          <span className="rounded-full bg-rose-50 px-3 py-1 font-semibold text-rose-700">
            Filtered Expenses: {formatCurrency(totals.expense, currency)}
          </span>
        </div>
      </section>

      {/* Transactions Table */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <TransactionsTable
          transactions={filtered}
          loading={txLoading}
          showEdit
          showDelete
          emptyMessage="No transactions recorded yet."
        />
      </section>
    </div>
  )
}
