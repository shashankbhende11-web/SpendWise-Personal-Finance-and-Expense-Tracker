import { DEMO_USER } from './mockData'
import { storageService } from './storageService'

/**
 * Temporary frontend-only mock authentication service.
 * Replace these methods with Supabase Auth calls in a later stage.
 */
export const mockAuthService = {
  getCurrentUser() {
    return storageService.getUser()
  },

  login({ email }) {
    const rawName = email ? email.split('@')[0].replace(/[._]/g, ' ') : DEMO_USER.name
    const formattedName = rawName
      .split(' ')
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ')

    const user = {
      id: 'usr-local',
      name: formattedName || DEMO_USER.name,
      email: email || DEMO_USER.email,
      role: 'Personal Account',
    }

    storageService.saveUser(user)
    return user
  },

  signup({ name, email }) {
    const user = {
      id: `usr-${Date.now()}`,
      name: name?.trim() || DEMO_USER.name,
      email: email?.trim() || DEMO_USER.email,
      role: 'Personal Account',
    }

    storageService.saveUser(user)
    return user
  },

  logout() {
    storageService.clearUser()
  },
}
