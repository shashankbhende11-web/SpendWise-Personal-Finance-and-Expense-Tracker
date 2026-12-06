import { useContext } from 'react'
import { FinanceContext } from './contexts'

export function useFinance() {
  const ctx = useContext(FinanceContext)
  if (!ctx) {
    throw new Error('useFinance must be used inside a FinanceProvider')
  }
  return ctx
}
