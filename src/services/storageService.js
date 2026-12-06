import { INITIAL_BUDGETS, INITIAL_TRANSACTIONS } from './mockData'

const KEYS = {
  TRANSACTIONS: 'spendwise_transactions_v1',
  BUDGETS: 'spendwise_budgets_v1',
  CURRENCY: 'spendwise_currency_v1',
  AUTH_USER: 'spendwise_auth_user_v1',
}

function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export const storageService = {
  getTransactions() {
    return safeRead(KEYS.TRANSACTIONS, INITIAL_TRANSACTIONS)
  },
  saveTransactions(transactions) {
    safeWrite(KEYS.TRANSACTIONS, transactions)
  },
  getBudgets() {
    return safeRead(KEYS.BUDGETS, INITIAL_BUDGETS)
  },
  saveBudgets(budgets) {
    safeWrite(KEYS.BUDGETS, budgets)
  },
  getCurrency() {
    const saved = safeRead(KEYS.CURRENCY, 'INR')
    return saved === 'USD' || saved === 'INR' ? saved : 'INR'
  },
  saveCurrency(currency) {
    safeWrite(KEYS.CURRENCY, currency)
  },
  getUser() {
    return safeRead(KEYS.AUTH_USER, null)
  },
  saveUser(user) {
    safeWrite(KEYS.AUTH_USER, user)
  },
  clearUser() {
    try {
      localStorage.removeItem(KEYS.AUTH_USER)
    } catch {
      // Ignore
    }
  },
}
