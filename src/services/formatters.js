export const CURRENCY_CONFIG = {
  INR: { code: 'INR', symbol: '₹', locale: 'en-IN' },
  USD: { code: 'USD', symbol: '$', locale: 'en-US' },
}

export function formatCurrency(amount, currency = 'INR') {
  const cfg = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.INR
  return new Intl.NumberFormat(cfg.locale, {
    style: 'currency',
    currency: cfg.code,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0)
}

export function formatCompactCurrency(amount, currency = 'INR') {
  const cfg = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.INR
  return new Intl.NumberFormat(cfg.locale, {
    style: 'currency',
    currency: cfg.code,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(Number(amount) || 0)
}

/**
 * Formats currency using ASCII-safe prefixes for PDF Helvetica fonts.
 */
export function formatPdfCurrency(amount, currency = 'INR') {
  const numeric = Number(amount) || 0
  if (currency === 'USD') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(numeric)
  }

  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(numeric))
  return `${numeric < 0 ? '-' : ''}INR ${formatted}`
}

export function formatDate(dateString) {
  if (!dateString) return ''
  const date = new Date(`${dateString}T00:00:00`)
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

export function getMonthKey(dateString) {
  return dateString ? dateString.slice(0, 7) : ''
}

export function formatMonthLabel(monthKey) {
  if (!monthKey) return ''
  const [year, month] = monthKey.split('-').map(Number)
  const date = new Date(year, month - 1, 1)
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    year: '2-digit',
  }).format(date)
}
