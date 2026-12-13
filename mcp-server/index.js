
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
import { z } from 'zod'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

dotenv.config({ path: path.join(__dirname, '.env'), quiet: true })

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/

function getMonthBounds(monthKey) {
  const resolved = monthKey || new Date().toISOString().slice(0, 7)

  if (!MONTH_REGEX.test(resolved)) {
    throw new Error('Invalid month format. Expected YYYY-MM.')
  }

  const [yearStr, monthStr] = resolved.split('-')
  const year = Number(yearStr)
  const month = Number(monthStr)
  const nextYear = month === 12 ? year + 1 : year
  const nextMonth = month === 12 ? 1 : month + 1

  return {
    monthKey: resolved,
    monthStart: `${yearStr}-${monthStr}-01`,
    nextMonthStart: `${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}-01`,
  }
}

// Prevent simultaneous refresh-token rotation by multiple tool calls.
let authRefreshQueue = Promise.resolve()

async function getAuthenticatedContext() {
  const run = async () => {
    const supabaseUrl = process.env.SUPABASE_URL?.trim()
    const supabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim()
    const accessToken = process.env.SUPABASE_ACCESS_TOKEN?.trim()
    const refreshToken = process.env.SUPABASE_REFRESH_TOKEN?.trim()

    const missing = []

    if (!supabaseUrl) missing.push('SUPABASE_URL')
    if (!supabasePublishableKey) missing.push('SUPABASE_PUBLISHABLE_KEY')
    if (!accessToken) missing.push('SUPABASE_ACCESS_TOKEN')
    if (!refreshToken) missing.push('SUPABASE_REFRESH_TOKEN')

    if (missing.length > 0) {
      throw new Error(`Missing required environment variables: ${missing.join(', ')}`)
    }

    const supabase = createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })

    const { data, error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    })

    if (error || !data.session) {
      throw new Error(
        'Authentication failed. The MCP session may have expired. Sign in again to restore it.'
      )
    }

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()

    if (userError || !user) {
      throw new Error('Could not verify the SpendWise user session.')
    }

    // Save the latest tokens because Supabase may rotate the refresh token.
    const envPath = path.join(__dirname, '.env')
    let envText = fs.readFileSync(envPath, 'utf8')

    const updatedTokens = {
      SUPABASE_ACCESS_TOKEN: data.session.access_token,
      SUPABASE_REFRESH_TOKEN: data.session.refresh_token,
    }

    for (const [key, value] of Object.entries(updatedTokens)) {
      const line = `${key}=${value}`
      const pattern = new RegExp(`^${key}=.*$`, 'm')

      if (pattern.test(envText)) {
        envText = envText.replace(pattern, () => line)
      } else {
        envText += `${envText.endsWith('\n') ? '' : '\n'}${line}\n`
      }

      process.env[key] = value
    }

    fs.writeFileSync(envPath, envText, 'utf8')

    return { supabase, user }
  }

  const current = authRefreshQueue.then(run, run)
  authRefreshQueue = current.then(
    () => undefined,
    () => undefined
  )

  return current
}

function toolSuccess(payload) {
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(payload, null, 2),
      },
    ],
  }
}

function toolError(err) {
  const message = err instanceof Error ? err.message : 'Unexpected MCP tool error.'

  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: JSON.stringify({ error: message }, null, 2),
      },
    ],
  }
}

const server = new McpServer({
  name: 'spendwise-finance-mcp',
  version: '1.0.0',
})

// Tool 1: get_transactions
server.tool(
  'get_transactions',
  'Fetch read-only transactions for the authenticated SpendWise user, with optional YYYY-MM month filter and row limit.',
  {
    month: z
      .string()
      .regex(MONTH_REGEX, 'Expected month in YYYY-MM format')
      .optional(),
    limit: z.number().int().min(1).max(100).default(25).optional(),
  },
  async ({ month, limit = 25 }) => {
    try {
      const { supabase, user } = await getAuthenticatedContext()

      let query = supabase
        .from('transactions')
        .select('id, user_id, title, type, category, amount, transaction_date, payment_method, notes')
        .eq('user_id', user.id)
        .order('transaction_date', { ascending: false })
        .limit(limit)

      if (month) {
        const { monthStart, nextMonthStart } = getMonthBounds(month)
        query = query.gte('transaction_date', monthStart).lt('transaction_date', nextMonthStart)
      }

      const { data, error } = await query

      if (error) {
        throw new Error(`Failed to fetch transactions: ${error.message}`)
      }

      return toolSuccess({
        user_id: user.id,
        month: month || 'all',
        count: (data || []).length,
        transactions: data || [],
      })
    } catch (err) {
      return toolError(err)
    }
  }
)

// Tool 2: get_budgets
server.tool(
  'get_budgets',
  'Fetch read-only budgets for the authenticated SpendWise user, with an optional YYYY-MM month filter.',
  {
    month: z
      .string()
      .regex(MONTH_REGEX, 'Expected month in YYYY-MM format')
      .optional(),
  },
  async ({ month }) => {
    try {
      const { supabase, user } = await getAuthenticatedContext()

      let query = supabase
        .from('budgets')
        .select('id, user_id, category, amount, month_start')
        .eq('user_id', user.id)
        .order('month_start', { ascending: false })
        .order('category', { ascending: true })

      if (month) {
        const { monthStart } = getMonthBounds(month)
        query = query.eq('month_start', monthStart)
      }

      const { data, error } = await query

      if (error) {
        throw new Error(`Failed to fetch budgets: ${error.message}`)
      }

      return toolSuccess({
        user_id: user.id,
        month: month || 'all',
        count: (data || []).length,
        budgets: data || [],
      })
    } catch (err) {
      return toolError(err)
    }
  }
)

// Tool 3: get_monthly_summary
server.tool(
  'get_monthly_summary',
  'Calculate monthly income, expenses, remaining balance, and category breakdown for the authenticated SpendWise user.',
  {
    month: z
      .string()
      .regex(MONTH_REGEX, 'Expected month in YYYY-MM format')
      .optional(),
  },
  async ({ month }) => {
    try {
      const { supabase, user } = await getAuthenticatedContext()
      const { monthKey, monthStart, nextMonthStart } = getMonthBounds(month)

      const [profileRes, txRes] = await Promise.all([
        supabase.from('profiles').select('currency').eq('id', user.id).maybeSingle(),
        supabase
          .from('transactions')
          .select('type, category, amount, transaction_date')
          .eq('user_id', user.id)
          .gte('transaction_date', monthStart)
          .lt('transaction_date', nextMonthStart),
      ])

      if (txRes.error) {
        throw new Error(`Failed to fetch monthly transactions: ${txRes.error.message}`)
      }

      const rows = Array.isArray(txRes.data) ? txRes.data : []
      let totalIncome = 0
      let totalExpenses = 0
      const categoryTotals = new Map()

      for (const tx of rows) {
        const amount = Number(tx.amount) || 0

        if (tx.type === 'income') {
          totalIncome += amount
        } else if (tx.type === 'expense') {
          totalExpenses += amount
          categoryTotals.set(
            tx.category,
            (categoryTotals.get(tx.category) || 0) + amount
          )
        }
      }

      const currency =
        profileRes.data?.currency === 'USD' || profileRes.data?.currency === 'INR'
          ? profileRes.data.currency
          : 'INR'

      const expenseByCategory = Array.from(categoryTotals.entries())
        .map(([category, amount]) => ({
          category,
          amount: Number(amount.toFixed(2)),
        }))
        .sort((a, b) => b.amount - a.amount)

      return toolSuccess({
        user_id: user.id,
        month: monthKey,
        month_start: monthStart,
        currency,
        total_income: Number(totalIncome.toFixed(2)),
        total_expenses: Number(totalExpenses.toFixed(2)),
        remaining_balance: Number((totalIncome - totalExpenses).toFixed(2)),
        transaction_count: rows.length,
        expense_by_category: expenseByCategory,
      })
    } catch (err) {
      return toolError(err)
    }
  }
)

async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error('SpendWise read-only MCP server running on STDIO.')
}

main().catch((err) => {
  console.error(
    'SpendWise MCP server fatal error:',
    err instanceof Error ? err.message : err
  )
  process.exit(1)
})
