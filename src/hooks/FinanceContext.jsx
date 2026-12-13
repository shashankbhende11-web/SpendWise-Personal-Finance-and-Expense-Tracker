import { useCallback, useEffect, useMemo, useState } from 'react'
import { budgetService, triggerBudgetAlertCheck } from '../services/budgetService'
import { formatMonthLabel, getMonthKey } from '../services/formatters'
import { CATEGORY_COLOR_MAP } from '../services/mockData'
import { storageService } from '../services/storageService'
import { transactionService } from '../services/transactionService'
import { FinanceContext } from './contexts'
import { useAuth } from './useAuth'

const CURRENT_MONTH_KEY = new Date().toISOString().slice(0, 7)

export function FinanceProvider({ children }) {
  const { user, updateProfileCurrency } = useAuth()
  const [transactions, setTransactions] = useState([])
  const [txLoading, setTxLoading] = useState(false)
  const [txError, setTxError] = useState('')

  const [budgets, setBudgets] = useState([])
  const [budgetLoading, setBudgetLoading] = useState(false)
  const [budgetError, setBudgetError] = useState('')
  const [activeMonthKey, setActiveMonthKey] = useState(CURRENT_MONTH_KEY)

  const [manualCurrency, setManualCurrency] = useState(null)
  const [isTxModalOpen, setIsTxModalOpen] = useState(false)
  const [editingTransaction, setEditingTransaction] = useState(null)

  const currency = manualCurrency ?? user?.currency ?? storageService.getCurrency()

  const setCurrency = (nextCurrency) => {
    setManualCurrency(nextCurrency)
    storageService.saveCurrency(nextCurrency)
    updateProfileCurrency?.(nextCurrency)
  }

  const refreshTransactions = useCallback(async () => {
    if (!user?.id) {
      setTransactions([])
      setTxError('')
      setTxLoading(false)
      return
    }

    setTxLoading(true)
    setTxError('')
    try {
      const rows = await transactionService.fetchTransactions(user.id)
      setTransactions(rows)
    } catch (err) {
      setTxError(err?.message || 'Failed to load transactions from Supabase.')
    } finally {
      setTxLoading(false)
    }
  }, [user?.id])

  const refreshBudgets = useCallback(async () => {
    if (!user?.id) {
      setBudgets([])
      setBudgetError('')
      setBudgetLoading(false)
      return
    }

    setBudgetLoading(true)
    setBudgetError('')
    try {
      const rows = await budgetService.fetchBudgets(user.id, activeMonthKey)
      setBudgets(rows)
    } catch (err) {
      setBudgetError(err?.message || 'Failed to load budgets from Supabase.')
    } finally {
      setBudgetLoading(false)
    }
  }, [user?.id, activeMonthKey])

  useEffect(() => {
    let active = true

    if (!user?.id) {
      Promise.resolve().then(() => {
        if (active) {
          setTransactions([])
          setTxError('')
          setTxLoading(false)
        }
      })
      return () => {
        active = false
      }
    }

    Promise.resolve().then(() => {
      if (active) {
        refreshTransactions()
      }
    })

    return () => {
      active = false
    }
  }, [user?.id, refreshTransactions])

  useEffect(() => {
    let active = true

    if (!user?.id) {
      Promise.resolve().then(() => {
        if (active) {
          setBudgets([])
          setBudgetError('')
          setBudgetLoading(false)
        }
      })
      return () => {
        active = false
      }
    }

    Promise.resolve().then(() => {
      if (active) {
        refreshBudgets()
      }
    })

    return () => {
      active = false
    }
  }, [user?.id, activeMonthKey, refreshBudgets])

  useEffect(() => {
    storageService.saveCurrency(currency)
  }, [currency])

  const openTxModal = () => {
    setEditingTransaction(null)
    setIsTxModalOpen(true)
  }

  const openEditTxModal = (tx) => {
    setEditingTransaction(tx)
    setIsTxModalOpen(true)
  }

  const closeTxModal = () => {
    setIsTxModalOpen(false)
    setEditingTransaction(null)
  }

  const runBudgetAlertCheck = (monthKey) => {
    if (!user?.id || !monthKey) return
    triggerBudgetAlertCheck(monthKey).catch((err) => {
      console.warn('Budget alert check failed:', err?.message || 'Unknown error')
    })
  }

  const addTransaction = async (tx) => {
    await transactionService.createTransaction(tx, user?.id)
    await refreshTransactions()
    if (tx.type === 'expense') {
      runBudgetAlertCheck(getMonthKey(tx.date || tx.transaction_date))
    }
  }

  const editTransaction = async (id, tx) => {
    await transactionService.updateTransaction(id, tx, user?.id)
    await refreshTransactions()
    if (tx.type === 'expense') {
      runBudgetAlertCheck(getMonthKey(tx.date || tx.transaction_date))
    }
  }

  const deleteTransaction = async (id) => {
    setTxError('')
    try {
      await transactionService.deleteTransaction(id, user?.id)
      await refreshTransactions()
    } catch (err) {
      setTxError(err?.message || 'Failed to delete transaction.')
    }
  }

  const createBudget = async ({ category, limit }) => {
    await budgetService.createBudget(
      { category, limit, monthKey: activeMonthKey },
      user?.id
    )
    await refreshBudgets()
    runBudgetAlertCheck(activeMonthKey)
  }

  const updateBudget = async (id, { category, limit }) => {
    await budgetService.updateBudget(id, { category, limit }, user?.id)
    await refreshBudgets()
    runBudgetAlertCheck(activeMonthKey)
  }

  const deleteBudget = async (id) => {
    setBudgetError('')
    try {
      await budgetService.deleteBudget(id, user?.id)
      await refreshBudgets()
    } catch (err) {
      setBudgetError(err?.message || 'Failed to delete budget.')
    }
  }

  const summary = useMemo(() => {
    const totalIncome = transactions
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + Number(t.amount), 0)

    const totalExpenses = transactions
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + Number(t.amount), 0)

    const totalBalance = totalIncome - totalExpenses
    const savingsRate = totalIncome > 0 ? ((totalIncome - totalExpenses) / totalIncome) * 100 : 0

    return {
      totalIncome,
      totalExpenses,
      totalBalance,
      savingsRate,
    }
  }, [transactions])

  const sortedTransactions = useMemo(() => {
    return [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date))
  }, [transactions])

  const monthlySeries = useMemo(() => {
    const map = new Map()
    transactions.forEach((tx) => {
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
  }, [transactions])

  const categoryExpenses = useMemo(() => {
    const totals = new Map()
    transactions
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
  }, [transactions])

  const budgetProgress = useMemo(() => {
    const monthTotals = new Map()
    transactions
      .filter((t) => t.type === 'expense' && getMonthKey(t.date) === activeMonthKey)
      .forEach((tx) => {
        monthTotals.set(tx.category, (monthTotals.get(tx.category) || 0) + Number(tx.amount))
      })

    return budgets.map((b) => {
      const spent = monthTotals.get(b.category) || 0
      const remaining = b.limit - spent
      const percent = b.limit > 0 ? (spent / b.limit) * 100 : 0
      return {
        ...b,
        spent,
        remaining,
        percent,
        color: CATEGORY_COLOR_MAP[b.category] || '#6366f1',
      }
    })
  }, [budgets, transactions, activeMonthKey])

  return (
    <FinanceContext.Provider
      value={{
        transactions,
        sortedTransactions,
        txLoading,
        txError,
        refreshTransactions,
        budgets,
        budgetProgress,
        budgetLoading,
        budgetError,
        refreshBudgets,
        activeMonthKey,
        setActiveMonthKey,
        currency,
        setCurrency,
        summary,
        monthlySeries,
        categoryExpenses,
        isTxModalOpen,
        editingTransaction,
        openTxModal,
        openEditTxModal,
        closeTxModal,
        addTransaction,
        editTransaction,
        deleteTransaction,
        createBudget,
        updateBudget,
        deleteBudget,
      }}
    >
      {children}
    </FinanceContext.Provider>
  )
}
