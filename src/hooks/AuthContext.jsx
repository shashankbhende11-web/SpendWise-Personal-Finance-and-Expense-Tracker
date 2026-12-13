import { useCallback, useEffect, useState } from 'react'
import { authService } from '../services/authService'
import { AuthContext } from './contexts'

/**
 * Provides Supabase Authentication state, session persistence,
 * and logged-in user profile data (including currency preference).
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const syncUserProfile = useCallback(async (nextSession) => {
    setSession(nextSession)
    try {
      const response = await fetch('http://127.0.0.1:8787/session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          access_token: nextSession?.access_token ?? null,
        }),
      })

      if (!response.ok) {
        throw new Error(`Local MCP session sync failed: ${response.status}`)
      }
    } catch (error) {
      console.warn('Local MCP session sync unavailable:', error.message)
    }
    if (!nextSession?.user) {
      setUser(null)
      setLoading(false)
      return
    }

    try {
      const profile = await authService.fetchProfile(nextSession.user)
      setUser(profile)
    } catch {
      setUser({
        id: nextSession.user.id,
        name:
          nextSession.user.user_metadata?.full_name ||
          nextSession.user.email?.split('@')[0] ||
          'SpendWise User',
        email: nextSession.user.email || '',
        currency: null,
        role: 'Personal Account',
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let isMounted = true

    authService
      .getSession()
      .then((initialSession) => {
        if (isMounted) {
          return syncUserProfile(initialSession)
        }
        return null
      })
      .catch(() => {
        if (isMounted) {
          setSession(null)
          setUser(null)
          setLoading(false)
        }
      })

    const subscription = authService.onAuthStateChange((_event, nextSession) => {
      if (isMounted) {
        syncUserProfile(nextSession)
      }
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [syncUserProfile])

  const login = async (credentials) => {
    const data = await authService.login(credentials)
    if (data.session) {
      await syncUserProfile(data.session)
    }
    return data
  }

  const signup = async (details) => {
    const result = await authService.signup(details)
    if (result.session) {
      await syncUserProfile(result.session)
    }
    return result
  }

  const logout = async () => {
    await authService.logout()
    setSession(null)
    setUser(null)
  }

  const updateProfileCurrency = async (nextCurrency) => {
    if (!user?.id) return
    setUser((prev) => (prev ? { ...prev, currency: nextCurrency } : prev))
    try {
      await authService.updateProfileCurrency(user.id, nextCurrency)
    } catch {
      // Keep local state resilient if profiles update is restricted
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isAuthenticated: Boolean(session && user),
        loading,
        login,
        signup,
        logout,
        updateProfileCurrency,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
