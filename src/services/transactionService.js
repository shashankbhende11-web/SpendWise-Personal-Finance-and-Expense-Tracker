import { supabase } from '../lib/supabase'

function mapFromDb(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    type: row.type,
    category: row.category,
    amount: Number(row.amount),
    date: row.transaction_date,
    transaction_date: row.transaction_date,
    paymentMethod: row.payment_method || 'Debit Card',
    payment_method: row.payment_method || 'Debit Card',
    notes: row.notes || '',
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

function mapToDb(tx, userId) {
  return {
    user_id: userId,
    title: tx.title.trim(),
    type: tx.type,
    category: tx.category,
    amount: Number(tx.amount),
    transaction_date: tx.date || tx.transaction_date,
    payment_method: tx.paymentMethod || tx.payment_method || 'Debit Card',
    notes: tx.notes?.trim() ? tx.notes.trim() : null,
  }
}

export const transactionService = {
  async fetchTransactions(userId) {
    if (!userId) return []

    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('user_id', userId)
      .order('transaction_date', { ascending: false })
      .order('created_at', { ascending: false })

    if (error) throw error
    return (data || []).map(mapFromDb)
  },

  async createTransaction(tx, userId) {
    if (!userId) {
      throw new Error('You must be signed in to add a transaction.')
    }

    const payload = mapToDb(tx, userId)
    const { data, error } = await supabase
      .from('transactions')
      .insert(payload)
      .select()
      .single()

    if (error) throw error
    return mapFromDb(data)
  },

  async updateTransaction(id, tx, userId) {
    if (!userId) {
      throw new Error('You must be signed in to update a transaction.')
    }

    const payload = {
      title: tx.title.trim(),
      type: tx.type,
      category: tx.category,
      amount: Number(tx.amount),
      transaction_date: tx.date || tx.transaction_date,
      payment_method: tx.paymentMethod || tx.payment_method || 'Debit Card',
      notes: tx.notes?.trim() ? tx.notes.trim() : null,
      updated_at: new Date().toISOString(),
    }

    const { data, error } = await supabase
      .from('transactions')
      .update(payload)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single()

    if (error) throw error
    return mapFromDb(data)
  },

  async deleteTransaction(id, userId) {
    if (!userId) {
      throw new Error('You must be signed in to delete a transaction.')
    }

    const { error } = await supabase
      .from('transactions')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)

    if (error) throw error
  },
}
