import { supabase } from '../lib/supabase'

export function toMonthStart(monthKey) {
  if (!monthKey) {
    return `${new Date().toISOString().slice(0, 7)}-01`
  }
  return `${monthKey.slice(0, 7)}-01`
}

function mapFromDb(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    category: row.category,
    limit: Number(row.amount),
    amount: Number(row.amount),
    month_start: row.month_start,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export const budgetService = {
  async fetchBudgets(userId, monthKey) {
    if (!userId) return []

    const monthStart = toMonthStart(monthKey)
    const { data, error } = await supabase
      .from('budgets')
      .select('*')
      .eq('user_id', userId)
      .eq('month_start', monthStart)
      .order('category', { ascending: true })

    if (error) throw error
    return (data || []).map(mapFromDb)
  },

  async createBudget({ category, limit, monthKey }, userId) {
    if (!userId) {
      throw new Error('You must be signed in to create a budget.')
    }

    const numericAmount = Number(limit)
    if (!numericAmount || numericAmount <= 0) {
      throw new Error('Budget amount must be greater than 0.')
    }

    const monthStart = toMonthStart(monthKey)

    // Pre-check to provide an immediate, clear duplicate message
    const { data: existing, error: lookupError } = await supabase
      .from('budgets')
      .select('id')
      .eq('user_id', userId)
      .eq('category', category)
      .eq('month_start', monthStart)
      .maybeSingle()

    if (lookupError) throw lookupError
    if (existing) {
      throw new Error(`A budget for "${category}" already exists for this month.`)
    }

    const { data, error } = await supabase
      .from('budgets')
      .insert({
        user_id: userId,
        category,
        amount: numericAmount,
        month_start: monthStart,
      })
      .select()
      .single()

    if (error) {
      if (error.code === '23505') {
        throw new Error(`A budget for "${category}" already exists for this month.`)
      }
      throw error
    }

    return mapFromDb(data)
  },

  async updateBudget(id, { category, limit }, userId) {
    if (!userId) {
      throw new Error('You must be signed in to update a budget.')
    }

    const numericAmount = Number(limit)
    if (!numericAmount || numericAmount <= 0) {
      throw new Error('Budget amount must be greater than 0.')
    }

    const { data, error } = await supabase
      .from('budgets')
      .update({
        category,
        amount: numericAmount,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single()

    if (error) {
      if (error.code === '23505') {
        throw new Error(`A budget for "${category}" already exists for this month.`)
      }
      throw error
    }

    return mapFromDb(data)
  },

  async deleteBudget(id, userId) {
    if (!userId) {
      throw new Error('You must be signed in to delete a budget.')
    }

    const { error } = await supabase
      .from('budgets')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)

    if (error) throw error
  },

  triggerBudgetAlertCheck,
}

export async function triggerBudgetAlertCheck(month) {
  const monthKey =
    typeof month === 'string' && month.trim()
      ? month.trim().slice(0, 7)
      : new Date().toISOString().slice(0, 7)

  const { data, error } = await supabase.functions.invoke('budget-alerts', {
    body: { month: monthKey },
  })

  if (error) {
    let details = error.message || 'Budget alert check failed.'
    if (error.context && typeof error.context.json === 'function') {
      const errorBody = await error.context.json().catch(() => null)
      if (errorBody?.error) {
        details = errorBody.error
      }
    }
    throw new Error(details)
  }

  if (data?.error) {
    throw new Error(data.error)
  }

  return data
}
