import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { useFinance } from '../hooks/useFinance'
import { formatCurrency } from '../services/formatters'

function CustomTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null
  const item = payload[0].payload
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-slate-900">{item.name}</p>
      <p className="mt-0.5 text-slate-600">
        {formatCurrency(item.value, currency)} ({item.percentage.toFixed(1)}%)
      </p>
    </div>
  )
}

export default function CategoryExpenseChart() {
  const { categoryExpenses, summary, currency } = useFinance()

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div className="mb-4">
        <h2 className="font-display text-base font-bold text-slate-900">
          Category-wise Expenses
        </h2>
        <p className="text-xs text-slate-500">Total spending distribution by category</p>
      </div>

      {categoryExpenses.length === 0 ? (
        <div className="flex h-72 items-center justify-center text-sm text-slate-400">
          No expense data available yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
          <div className="relative h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryExpenses}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={84}
                  paddingAngle={3}
                >
                  {categoryExpenses.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip currency={currency} />} />
              </PieChart>
            </ResponsiveContainer>
            {/* Center total readout */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] font-medium text-slate-400">Total Spent</span>
              <span className="font-display text-sm font-bold text-slate-900">
                {formatCurrency(summary.totalExpenses, currency)}
              </span>
            </div>
          </div>

          <ul className="space-y-2.5">
            {categoryExpenses.slice(0, 6).map((cat) => (
              <li key={cat.name} className="flex items-center justify-between gap-2 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span className="truncate font-medium text-slate-700">{cat.name}</span>
                </div>
                <div className="shrink-0 text-right">
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(cat.value, currency)}
                  </span>
                  <span className="ml-1.5 text-slate-400">({cat.percentage.toFixed(0)}%)</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
