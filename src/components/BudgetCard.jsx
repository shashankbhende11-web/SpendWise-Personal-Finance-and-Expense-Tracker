import { AlertTriangle, Pencil, Trash2 } from 'lucide-react'
import { useFinance } from '../hooks/useFinance'
import { formatCurrency } from '../services/formatters'

export default function BudgetCard({ budget, onEdit, onDelete }) {
  const { currency } = useFinance()
  const { category, limit, spent, remaining, percent, color } = budget

  const isOver = spent > limit
  const isWarning = !isOver && percent >= 80
  const cappedPercent = Math.min(percent, 100)

  const barColor = isOver
    ? 'bg-rose-500'
    : isWarning
      ? 'bg-amber-500'
      : 'bg-emerald-500'

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className="h-3 w-3 shrink-0 rounded-full"
            style={{ backgroundColor: color }}
          />
          <h3 className="font-display text-base font-bold text-slate-900">{category}</h3>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit(budget)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
            title="Edit budget limit"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(budget.id)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
            title="Remove budget"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-4 flex items-baseline justify-between">
        <div>
          <span className="font-display text-xl font-bold text-slate-900">
            {formatCurrency(spent, currency)}
          </span>
          <span className="ml-1.5 text-xs text-slate-500">
            of {formatCurrency(limit, currency)}
          </span>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            isOver
              ? 'bg-rose-50 text-rose-700'
              : isWarning
                ? 'bg-amber-50 text-amber-700'
                : 'bg-emerald-50 text-emerald-700'
          }`}
        >
          {percent.toFixed(0)}%
        </span>
      </div>

      {/* Progress Bar */}
      <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${cappedPercent}%` }}
        />
      </div>

      <div className="mt-3 flex items-center justify-between text-xs">
        {isOver ? (
          <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
            <AlertTriangle className="h-3.5 w-3.5" />
            Over by {formatCurrency(Math.abs(remaining), currency)}
          </span>
        ) : (
          <span className="text-slate-500">
            {formatCurrency(remaining, currency)} remaining
          </span>
        )}
        <span className="text-slate-400">Monthly cap</span>
      </div>
    </div>
  )
}
