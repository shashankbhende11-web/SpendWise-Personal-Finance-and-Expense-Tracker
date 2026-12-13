import { createClient } from 'npm:@supabase/supabase-js@2'

const WARNING_THRESHOLD_PERCENT = 80
const EXCEEDED_THRESHOLD_PERCENT = 100
const DEFAULT_CLAIM_LEASE_SECONDS = 600
const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])(-01)?$/

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface BudgetRow {
  id: string
  category: string
  amount: number | string
  month_start: string
}

interface ExpenseRow {
  category: string
  amount: number | string
  transaction_date: string
}

interface BudgetAlertItem {
  alert_log_id?: string
  idempotency_key?: string
  budget_id: string
  category: string
  budget_amount: number
  spent_amount: number
  remaining_amount: number
  percentage_used: number
  alert_level: 'warning' | 'exceeded'
  threshold: 80 | 100
}

interface ClaimedAlertRow {
  id: string
  user_id: string
  budget_id: string
  category: string
  month_start: string
  alert_level: 'warning' | 'exceeded'
  threshold: number | string
  claim_token: string | null
  percentage_used: number | string
  spent_amount: number | string
  budget_amount: number | string
}

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  })
}

function resolveMonthBounds(rawMonth?: string): { monthStart: string; nextMonthStart: string } {
  if (rawMonth !== undefined && !MONTH_KEY_REGEX.test(rawMonth)) {
    throw new Error('Invalid month format. Expected YYYY-MM or YYYY-MM-01.')
  }

  const monthKey = rawMonth ? rawMonth.slice(0, 7) : new Date().toISOString().slice(0, 7)

  const [yearStr, monthStr] = monthKey.split('-')
  const year = Number(yearStr)
  const month = Number(monthStr)
  const nextYear = month === 12 ? year + 1 : year
  const nextMonth = month === 12 ? 1 : month + 1

  return {
    monthStart: `${yearStr}-${monthStr}-01`,
    nextMonthStart: `${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}-01`,
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed. Use POST.' }, 405)
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const n8nWebhookUrl = Deno.env.get('N8N_WEBHOOK_URL')
    const n8nWebhookSecret = Deno.env.get('N8N_WEBHOOK_SECRET')

    if (!supabaseUrl || !supabaseAnonKey) {
      return jsonResponse({ error: 'Supabase Edge Function environment is not configured.' }, 500)
    }

    // Validate authenticated user JWT
    const authHeader = req.headers.get('Authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Missing or invalid Authorization header.' }, 401)
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: {
          Authorization: authHeader,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return jsonResponse({ error: 'Unauthorized: invalid or expired user session.' }, 401)
    }

    // Parse optional JSON body for target month (defaults to current calendar month)
    let body: Record<string, unknown> = {}
    const rawBody = await req.text()
    if (rawBody.trim()) {
      try {
        body = JSON.parse(rawBody)
      } catch {
        return jsonResponse({ error: 'Invalid JSON request body.' }, 400)
      }
    }

    const requestedMonth =
      typeof body?.month === 'string'
        ? body.month.trim()
        : typeof body?.month_start === 'string'
          ? body.month_start.trim()
          : undefined

    let monthBounds: { monthStart: string; nextMonthStart: string }
    try {
      monthBounds = resolveMonthBounds(requestedMonth)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid month parameter.'
      return jsonResponse({ error: msg }, 400)
    }

    const { monthStart, nextMonthStart } = monthBounds

    // Fetch user profile (currency & name), budgets, and expenses under RLS
    const [profileRes, budgetsRes, expensesRes] = await Promise.all([
      supabase.from('profiles').select('full_name, currency').eq('id', user.id).maybeSingle(),
      supabase
        .from('budgets')
        .select('id, category, amount, month_start')
        .eq('user_id', user.id)
        .eq('month_start', monthStart)
        .order('category', { ascending: true }),
      supabase
        .from('transactions')
        .select('category, amount, transaction_date')
        .eq('user_id', user.id)
        .eq('type', 'expense')
        .gte('transaction_date', monthStart)
        .lt('transaction_date', nextMonthStart),
    ])

    if (budgetsRes.error) {
      return jsonResponse({ error: `Failed to fetch budgets: ${budgetsRes.error.message}` }, 500)
    }

    if (expensesRes.error) {
      return jsonResponse({ error: `Failed to fetch expenses: ${expensesRes.error.message}` }, 500)
    }

    const budgets: BudgetRow[] = Array.isArray(budgetsRes.data) ? budgetsRes.data : []
    const expenses: ExpenseRow[] = Array.isArray(expensesRes.data) ? expensesRes.data : []

    const spentByCategory = new Map<string, number>()
    for (const tx of expenses) {
      const amount = Number(tx.amount) || 0
      spentByCategory.set(tx.category, (spentByCategory.get(tx.category) || 0) + amount)
    }

    const alerts: BudgetAlertItem[] = []
    for (const budget of budgets) {
      const budgetAmount = Number(budget.amount) || 0
      const spentAmount = Number((spentByCategory.get(budget.category) || 0).toFixed(2))
      const remainingAmount = Number((budgetAmount - spentAmount).toFixed(2))
      const rawPercentage = budgetAmount > 0 ? (spentAmount / budgetAmount) * 100 : 0
      const percentageUsed = Number(rawPercentage.toFixed(1))

      if (rawPercentage >= EXCEEDED_THRESHOLD_PERCENT) {
        alerts.push({
          budget_id: budget.id,
          category: budget.category,
          budget_amount: budgetAmount,
          spent_amount: spentAmount,
          remaining_amount: remainingAmount,
          percentage_used: percentageUsed,
          alert_level: 'exceeded',
          threshold: 100,
        })
      } else if (rawPercentage >= WARNING_THRESHOLD_PERCENT) {
        alerts.push({
          budget_id: budget.id,
          category: budget.category,
          budget_amount: budgetAmount,
          spent_amount: spentAmount,
          remaining_amount: remainingAmount,
          percentage_used: percentageUsed,
          alert_level: 'warning',
          threshold: 80,
        })
      }
    }

    const profileCurrency =
      profileRes.data?.currency === 'USD' || profileRes.data?.currency === 'INR'
        ? profileRes.data.currency
        : 'INR'

    if (alerts.length === 0) {
      return jsonResponse({
        month_start: monthStart,
        currency: profileCurrency,
        total_budgets: budgets.length,
        alerts_triggered: 0,
        alerts: [],
        webhook_sent: false,
      })
    }

    if (!n8nWebhookUrl || !n8nWebhookSecret) {
      return jsonResponse(
        { error: 'Missing N8N_WEBHOOK_URL or N8N_WEBHOOK_SECRET secret on server.' },
        500
      )
    }

    let parsedWebhookUrl: URL
    try {
      parsedWebhookUrl = new URL(n8nWebhookUrl)
      if (parsedWebhookUrl.protocol !== 'https:' && parsedWebhookUrl.protocol !== 'http:') {
        throw new Error('Invalid webhook protocol.')
      }
    } catch {
      return jsonResponse({ error: 'Invalid N8N_WEBHOOK_URL configuration on server.' }, 500)
    }

    // Atomically claim alert rows in PostgreSQL before calling n8n
    const candidates = alerts.map((alert) => ({
      budget_id: alert.budget_id,
      alert_level: alert.alert_level,
      threshold: alert.threshold,
    }))

    const { data: claimedData, error: claimError } = await supabase.rpc('claim_budget_alerts', {
      p_month_start: monthStart,
      p_candidates: candidates,
      p_lease_seconds: DEFAULT_CLAIM_LEASE_SECONDS,
    })

    if (claimError) {
      return jsonResponse({ error: `Failed to claim budget alerts: ${claimError.message}` }, 500)
    }

    const claimedRows: ClaimedAlertRow[] = Array.isArray(claimedData) ? claimedData : []

    if (claimedRows.length === 0) {
      return jsonResponse({
        month_start: monthStart,
        currency: profileCurrency,
        total_budgets: budgets.length,
        alerts_triggered: 0,
        alerts: [],
        webhook_sent: false,
      })
    }

    // Verify every claimed row shares the same non-empty claim_token
    const claimTokens = new Set(
      claimedRows.map((row) => row.claim_token).filter((token): token is string => Boolean(token))
    )
    if (claimTokens.size !== 1 || claimedRows.some((row) => !row.claim_token)) {
      return jsonResponse(
        { error: 'Claim verification failed: missing or inconsistent claim_token across claimed rows.' },
        500
      )
    }
    const claimToken = claimedRows[0].claim_token as string

    const claimedAlerts: BudgetAlertItem[] = claimedRows.map((row) => {
      const budgetAmount = Number(row.budget_amount) || 0
      const spentAmount = Number(row.spent_amount) || 0
      const remainingAmount = Number((budgetAmount - spentAmount).toFixed(2))
      const percentageUsed = Number(row.percentage_used) || 0
      const threshold = Number(row.threshold) === 100 ? 100 : 80

      return {
        alert_log_id: row.id,
        idempotency_key: `${row.user_id}:${row.budget_id}:${row.month_start}:${row.alert_level}`,
        budget_id: row.budget_id,
        category: row.category,
        budget_amount: budgetAmount,
        spent_amount: spentAmount,
        remaining_amount: remainingAmount,
        percentage_used: percentageUsed,
        alert_level: row.alert_level,
        threshold,
      }
    })

    const webhookPayload = {
      event: 'budget_alert',
      triggered_at: new Date().toISOString(),
      month_start: monthStart,
      currency: profileCurrency,
      user: {
        id: user.id,
        email: user.email || null,
        name:
          profileRes.data?.full_name ||
          user.user_metadata?.full_name ||
          user.email?.split('@')[0] ||
          'SpendWise User',
      },
      alerts: claimedAlerts,
    }

    let webhookAccepted = false
    let deliveryErrorMessage = ''

    try {
      const webhookRes = await fetch(parsedWebhookUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-spendwise-webhook-secret': n8nWebhookSecret,
        },
        body: JSON.stringify(webhookPayload),
      })

      if (webhookRes.ok) {
        webhookAccepted = true
      } else {
        deliveryErrorMessage = `n8n webhook delivery failed with status ${webhookRes.status}.`
      }
    } catch (fetchErr) {
      deliveryErrorMessage =
        fetchErr instanceof Error && fetchErr.message
          ? `n8n webhook request error: ${fetchErr.message}`.slice(0, 500)
          : 'n8n webhook request failed.'
    }

    if (!webhookAccepted) {
      const { error: failFinalizeError } = await supabase.rpc('finalize_budget_alert_claims', {
        p_claim_token: claimToken,
        p_status: 'failed',
        p_error_message: deliveryErrorMessage,
      })

      const finalError = failFinalizeError
        ? `${deliveryErrorMessage} (Also failed to mark claim as failed: ${failFinalizeError.message})`
        : deliveryErrorMessage

      return jsonResponse({ error: finalError }, 502)
    }

    const { error: finalizeError } = await supabase.rpc('finalize_budget_alert_claims', {
      p_claim_token: claimToken,
      p_status: 'dispatched',
      p_error_message: null,
    })

    if (finalizeError) {
      return jsonResponse(
        {
          error: `n8n accepted the webhook, but failed to finalize alert log status: ${finalizeError.message}`,
          webhook_sent: true,
          finalized: false,
        },
        500
      )
    }

    return jsonResponse({
      month_start: monthStart,
      currency: profileCurrency,
      total_budgets: budgets.length,
      alerts_triggered: claimedAlerts.length,
      alerts: claimedAlerts,
      webhook_sent: true,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.'
    return jsonResponse({ error: message }, 500)
  }
})
