import { ArrowDownLeft, ArrowUpRight, Pencil, Trash2 } from 'lucide-react'
import { useFinance } from '../hooks/useFinance'
import { formatCurrency, formatDate } from '../services/formatters'
import { CATEGORY_COLOR_MAP } from '../services/mockData'

export default function TransactionsTable({
  transactions,
  loading = false,
  showEdit = false,
  showDelete = false,
  emptyMessage,
}) {
  const { currency, openEditTxModal, deleteTransaction } = useFinance()
  const showActions = showEdit || showDelete

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-slate-100 py-12 text-center">
        <div className="h-7 w-7 animate-spin rounded-full border-3 border-indigo-600 border-t-transparent" />
        <p className="mt-3 text-xs font-medium text-slate-500">Loading transactions...</p>
      </div>
    )
  }

  if (!transactions.length) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-12 text-center">
        <p className="text-sm font-medium text-slate-600">
          {emptyMessage || 'No transactions found.'}
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Try adjusting filters or click &ldquo;Add Transaction&rdquo; to record one.
        </p>
      </div>
    )
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-slate-100 text-xs font-semibold tracking-wider text-slate-400 uppercase">
            <th className="pb-3 pl-2">Transaction</th>
            <th className="pb-3">Category</th>
            <th className="pb-3">Method</th>
            <th className="pb-3">Date</th>
            <th className="pb-3 pr-2 text-right">Amount</th>
            {showActions && <th className="pb-3 pr-2 text-right">Actions</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {transactions.map((tx) => {
            const isIncome = tx.type === 'income'
            const catColor = CATEGORY_COLOR_MAP[tx.category] || '#64748b'

            return (
              <tr key={tx.id} className="group transition-colors hover:bg-slate-50/80">
                <td className="py-3.5 pl-2">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        isIncome
                          ? 'bg-emerald-50 text-emerald-600'
                          : 'bg-rose-50 text-rose-600'
                      }`}
                    >
                      {isIncome ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{tx.title}</p>
                      {tx.notes && (
                        <p className="truncate text-xs text-slate-400">{tx.notes}</p>
                      )}
                    </div>
                  </div>
                </td>
                <td className="py-3.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: catColor }}
                    />
                    {tx.category}
                  </span>
                </td>
                <td className="py-3.5 text-xs text-slate-500">{tx.paymentMethod}</td>
                <td className="py-3.5 text-xs text-slate-500">{formatDate(tx.date)}</td>
                <td
                  className={`py-3.5 pr-2 text-right font-semibold ${
                    isIncome ? 'text-emerald-600' : 'text-slate-900'
                  }`}
                >
                  {isIncome ? '+' : '-'}
                  {formatCurrency(tx.amount, currency)}
                </td>
                {showActions && (
                  <td className="py-3.5 pr-2 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      {showEdit && (
                        <button
                          type="button"
                          onClick={() => openEditTxModal(tx)}
                          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-indigo-50 hover:text-indigo-600"
                          title="Edit transaction"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {showDelete && (
                        <button
                          type="button"
                          onClick={() => deleteTransaction(tx.id)}
                          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                          title="Delete transaction"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
