import { X } from 'lucide-react'
import { useState } from 'react'
import { useFinance } from '../hooks/useFinance'
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
} from '../services/mockData'

function getTodayDate() {
  return new Date().toISOString().slice(0, 10)
}

function TransactionModalForm({ editingTransaction, onClose, addTransaction, editTransaction }) {
  const isEditing = Boolean(editingTransaction)
  const initialType = editingTransaction?.type || 'expense'
  const initialList = initialType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES

  const [type, setType] = useState(initialType)
  const [title, setTitle] = useState(editingTransaction?.title || '')
  const [amount, setAmount] = useState(
    editingTransaction ? String(editingTransaction.amount) : ''
  )
  const [category, setCategory] = useState(
    editingTransaction?.category || initialList[0].name
  )
  const [date, setDate] = useState(editingTransaction?.date || getTodayDate())
  const [paymentMethod, setPaymentMethod] = useState(
    editingTransaction?.paymentMethod || PAYMENT_METHODS[0]
  )
  const [notes, setNotes] = useState(editingTransaction?.notes || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES

  const handleTypeChange = (nextType) => {
    setType(nextType)
    const nextList = nextType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
    if (!nextList.some((c) => c.name === category)) {
      setCategory(nextList[0].name)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!title.trim()) {
      setError('Please enter a transaction title.')
      return
    }
    const numAmount = Number(amount)
    if (!numAmount || numAmount <= 0) {
      setError('Please enter a valid positive amount.')
      return
    }

    const payload = {
      title: title.trim(),
      amount: numAmount,
      type,
      category,
      date: date || getTodayDate(),
      paymentMethod,
      notes: notes.trim(),
    }

    setSaving(true)
    try {
      if (isEditing) {
        await editTransaction(editingTransaction.id, payload)
      } else {
        await addTransaction(payload)
      }
      onClose()
    } catch (err) {
      setError(err?.message || 'Unable to save transaction. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tx-modal-title"
      >
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 id="tx-modal-title" className="font-display text-lg font-bold text-slate-900">
              {isEditing ? 'Edit Transaction' : 'Add Transaction'}
            </h2>
            <p className="text-xs text-slate-500">
              {isEditing
                ? 'Update your recorded transaction details'
                : 'Record a new income or expense item'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Type Switcher */}
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => handleTypeChange('expense')}
            className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
              type === 'expense'
                ? 'bg-white text-rose-600 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Expense
          </button>
          <button
            type="button"
            onClick={() => handleTypeChange('income')}
            className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
              type === 'income'
                ? 'bg-white text-emerald-600 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Income
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={type === 'income' ? 'e.g., Freelance Project' : 'e.g., Grocery Run'}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Amount</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              >
                {categories.map((cat) => (
                  <option key={cat.name} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Notes <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Short memo or description"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : 'Save Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function TransactionModal() {
  const {
    isTxModalOpen,
    editingTransaction,
    closeTxModal,
    addTransaction,
    editTransaction,
  } = useFinance()

  if (!isTxModalOpen) return null

  return (
    <TransactionModalForm
      key={editingTransaction ? editingTransaction.id : 'new'}
      editingTransaction={editingTransaction}
      onClose={closeTxModal}
      addTransaction={addTransaction}
      editTransaction={editTransaction}
    />
  )
}
