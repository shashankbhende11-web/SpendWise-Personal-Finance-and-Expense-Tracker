import { PiggyBank, Plus, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import BudgetCard from '../components/BudgetCard'
import BudgetModal from '../components/BudgetModal'
import { useFinance } from '../hooks/useFinance'
import { formatCurrency, formatMonthLabel } from '../services/formatters'

export default function Budgets() {
  const {
    budgetProgress,
    budgetLoading,
    budgetError,
    refreshBudgets,
    activeMonthKey,
    setActiveMonthKey,
    currency,
    createBudget,
    updateBudget,
    deleteBudget,
  } = useFinance()
  const [modalOpen, setModalOpen] = useState(false)
  const [editingBudget, setEditingBudget] = useState(null)

  const overview = useMemo(() => {
    const totalLimit = budgetProgress.reduce((sum, b) => sum + b.limit, 0)
    const totalSpent = budgetProgress.reduce((sum, b) => sum + b.spent, 0)
    const remaining = totalLimit - totalSpent
    const percent = totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0
    return { totalLimit, totalSpent, remaining, percent }
  }, [budgetProgress])

  const handleOpenCreate = () => {
    setEditingBudget(null)
    setModalOpen(true)
  }

  const handleOpenEdit = (budget) => {
    setEditingBudget(budget)
    setModalOpen(true)
  }

  const handleSaveBudget = async (data) => {
    if (editingBudget) {
      await updateBudget(editingBudget.id, data)
    } else {
      await createBudget(data)
    }
  }

  return (
    <div className="space-y-6">
      {budgetError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          <span>{budgetError}</span>
          <button
            type="button"
            onClick={refreshBudgets}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 font-semibold text-rose-700 shadow-xs hover:bg-rose-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Overall Monthly Budget Banner */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <PiggyBank className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Monthly Budget Overview ({formatMonthLabel(activeMonthKey)})
              </h2>
              <p className="text-xs text-slate-500">
                {formatCurrency(overview.totalSpent, currency)} spent out of{' '}
                {formatCurrency(overview.totalLimit, currency)} total budgeted
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="month"
              value={activeMonthKey}
              onChange={(e) => {
                if (e.target.value) setActiveMonthKey(e.target.value)
              }}
              aria-label="Select budget month"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Set Budget
            </button>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between text-xs font-medium">
            <span className="text-slate-600">
              Overall Utilization ({overview.percent.toFixed(1)}%)
            </span>
            <span
              className={
                overview.remaining < 0 ? 'font-semibold text-rose-600' : 'text-emerald-600'
              }
            >
              {overview.remaining < 0
                ? `Over by ${formatCurrency(Math.abs(overview.remaining), currency)}`
                : `${formatCurrency(overview.remaining, currency)} available`}
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                overview.percent > 100
                  ? 'bg-rose-500'
                  : overview.percent >= 80
                    ? 'bg-amber-500'
                    : 'bg-indigo-600'
              }`}
              style={{ width: `${Math.min(overview.percent, 100)}%` }}
            />
          </div>
        </div>
      </section>

      {/* Budget Cards Grid */}
      {budgetLoading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white py-12 text-center shadow-xs">
          <div className="h-7 w-7 animate-spin rounded-full border-3 border-indigo-600 border-t-transparent" />
          <p className="mt-3 text-xs font-medium text-slate-500">Loading budgets...</p>
        </div>
      ) : budgetProgress.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center">
          <p className="text-sm font-medium text-slate-700">
            No category budgets configured for {formatMonthLabel(activeMonthKey)}.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Click &ldquo;Set Budget&rdquo; to create your first monthly limit.
          </p>
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {budgetProgress.map((budget) => (
            <BudgetCard
              key={budget.id}
              budget={budget}
              onEdit={handleOpenEdit}
              onDelete={deleteBudget}
            />
          ))}
        </section>
      )}

      {modalOpen && (
        <BudgetModal
          key={editingBudget ? editingBudget.id : 'new'}
          initialBudget={editingBudget}
          onClose={() => setModalOpen(false)}
          onSave={handleSaveBudget}
        />
      )}
    </div>
  )
}
