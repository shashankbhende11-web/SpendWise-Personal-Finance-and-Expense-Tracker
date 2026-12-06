import { Menu, Plus } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useFinance } from '../hooks/useFinance'

const PAGE_META = {
  '/dashboard': {
    title: 'Dashboard',
    subtitle: 'Track your balance, cashflow, and spending breakdown at a glance.',
  },
  '/transactions': {
    title: 'Transactions',
    subtitle: 'Review, filter, and manage every income and expense entry.',
  },
  '/budgets': {
    title: 'Budgets',
    subtitle: 'Set monthly category spending limits and monitor progress.',
  },
  '/reports': {
    title: 'Financial Reports',
    subtitle: 'Analyze monthly cashflow trends, savings rate, and category shares.',
  },
}

export default function TopNavbar({ onMenuClick }) {
  const { pathname } = useLocation()
  const { currency, setCurrency, openTxModal } = useFinance()
  const { user } = useAuth()

  const meta = PAGE_META[pathname] || PAGE_META['/dashboard']

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onMenuClick}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display truncate text-lg font-bold text-slate-900 sm:text-xl">
              {meta.title}
            </h1>
            <p className="hidden truncate text-xs text-slate-500 sm:block">{meta.subtitle}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
          {/* Currency Switcher */}
          <div
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold"
            role="group"
            aria-label="Currency selector"
          >
            <button
              type="button"
              onClick={() => setCurrency('INR')}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                currency === 'INR'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              ₹ INR
            </button>
            <button
              type="button"
              onClick={() => setCurrency('USD')}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                currency === 'USD'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              $ USD
            </button>
          </div>

          {/* Add Transaction CTA */}
          <button
            type="button"
            onClick={openTxModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:outline-none"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Add Transaction</span>
            <span className="sm:hidden">Add</span>
          </button>

          {/* Compact User Avatar */}
          {user && (
            <div
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-indigo-200 bg-indigo-50 text-xs font-bold text-indigo-700 md:flex"
              title={`Signed in as ${user.name}`}
            >
              {user.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
