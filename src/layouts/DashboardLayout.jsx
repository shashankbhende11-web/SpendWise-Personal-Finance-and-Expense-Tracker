import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import FinanceAssistant from '../components/FinanceAssistant'
import Sidebar from '../components/Sidebar'
import TopNavbar from '../components/TopNavbar'
import TransactionModal from '../components/TransactionModal'

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopNavbar onMenuClick={() => setSidebarOpen(true)} />

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      <TransactionModal />
      <FinanceAssistant />
    </div>
  )
}
