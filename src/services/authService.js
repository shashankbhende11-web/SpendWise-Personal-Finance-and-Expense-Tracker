import { supabase } from '../lib/supabase'

function normalizeCurrency(value) {
  return value === 'USD' || value === 'INR' ? value : null
}

function buildFallbackName(authUser) {
  const metaName = authUser?.user_metadata?.full_name || authUser?.user_metadata?.name
  if (metaName && String(metaName).trim()) return String(metaName).trim()
  if (authUser?.email) return authUser.email.split('@')[0]
  return 'SpendWise User'
}

export const authService = {
  async getSession() {
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error
    return data.session
  },

  onAuthStateChange(callback) {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      callback(event, session)
    })
    return subscription
  },

  async fetchProfile(authUser) {
    if (!authUser) return null

    const { data: profile, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle()

    if (error) {
      // Fall back to auth user metadata if profile row/RLS is not yet populated
      return {
        id: authUser.id,
        name: buildFallbackName(authUser),
        email: authUser.email || '',
        currency: null,
        role: 'Personal Account',
      }
    }

    return {
      id: authUser.id,
      name: profile?.full_name || profile?.name || buildFallbackName(authUser),
      email: profile?.email || authUser.email || '',
      currency: normalizeCurrency(profile?.currency),
      role: 'Personal Account',
    }
  },

  async ensureProfile(authUser, fullName) {
    if (!authUser) return
    const trimmedName = fullName?.trim() || buildFallbackName(authUser)

    await supabase
      .from('profiles')
      .upsert(
        {
          id: authUser.id,
          full_name: trimmedName,
          email: authUser.email,
          currency: 'INR',
        },
        { onConflict: 'id' }
      )
      .select()
      .maybeSingle()
  },

  async updateProfileCurrency(userId, currency) {
    if (!userId || (currency !== 'INR' && currency !== 'USD')) return
    await supabase.from('profiles').update({ currency }).eq('id', userId)
  },

  async login({ email, password }) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (error) throw error
    return data
  },

  async signup({ name, email, password }) {
    const trimmedName = name.trim()
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: trimmedName,
        },
      },
    })
    if (error) throw error

    if (data.user && data.session) {
      try {
        await this.ensureProfile(data.user, trimmedName)
      } catch {
        // Trigger-created profiles or differing column rules are handled gracefully
      }
    }

    return {
      user: data.user,
      session: data.session,
      requiresEmailConfirmation: Boolean(data.user && !data.session),
    }
  },

  async logout() {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  },
}
