import { CheckCircle2 } from 'lucide-react'
import { Link, Outlet } from 'react-router-dom'
import logo from '../assets/logo.svg'
import { useAuth } from '../hooks/useAuth'

const HIGHLIGHTS = [
  'Real-time cashflow & balance tracking',
  'Visual Income vs Expense analytics',
  'Smart category budgets with alerts',
]

export default function AuthLayout() {
  const { isAuthenticated } = useAuth()

  return (
    <div className="grid min-h-screen bg-slate-50 lg:grid-cols-2">
      {/* Left Brand Showcase */}
      <div className="hidden flex-col justify-between bg-slate-900 p-10 text-white lg:flex">
        <Link to="/login" className="flex items-center gap-3">
          <img src={logo} alt="SpendWise logo" className="h-10 w-10" />
          <span className="font-display text-xl font-bold tracking-tight">SpendWise</span>
        </Link>

        <div className="max-w-md space-y-6">
          <span className="inline-block rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-300">
            Personal Finance Dashboard
          </span>
          <h1 className="font-display text-3xl leading-tight font-bold">
            Take complete clarity over your income, expenses, and monthly savings.
          </h1>
          <ul className="space-y-3 text-sm text-slate-300">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-slate-400">
          SpendWise Frontend Prototype • Built with React, Vite &amp; Tailwind CSS
        </p>
      </div>

      {/* Right Auth Form Container */}
      <div className="flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="mb-8 flex items-center gap-2.5 lg:hidden">
          <img src={logo} alt="SpendWise logo" className="h-9 w-9" />
          <span className="font-display text-xl font-bold text-slate-900">SpendWise</span>
        </div>

        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8">
          <Outlet />
        </div>

        {isAuthenticated && (
          <Link
            to="/dashboard"
            className="mt-6 text-xs font-medium text-slate-500 hover:text-indigo-600"
          >
            &larr; Go to Dashboard
          </Link>
        )}
      </div>
    </div>
  )
}
