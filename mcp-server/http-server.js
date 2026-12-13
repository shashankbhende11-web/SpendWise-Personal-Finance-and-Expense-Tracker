
import express from 'express'
import cors from 'cors'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID, timingSafeEqual } from 'node:crypto'
import dotenv from 'dotenv'
import { createClient } from '@supabase/supabase-js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__dirname, '.env'), quiet: true })

const PORT = 8787
const localBearerToken = process.env.MCP_LOCAL_BEARER_TOKEN?.trim()

if (!localBearerToken) {
  throw new Error('Missing MCP_LOCAL_BEARER_TOKEN in .env')
}
const FRONTEND_ORIGIN = 'http://localhost:5173'
const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/

const supabaseUrl = process.env.SUPABASE_URL?.trim()
const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim()

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY in .env')
}

// Only one active browser account is supported in this local demo.
let activeAccessToken = null

const transports = new Map()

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

async function getAuthenticatedContext() {
  if (!activeAccessToken) {
    throw new Error('No active SpendWise login. Please sign in to SpendWise first.')
  }

  const token = activeAccessToken

  const supabase = createClient(supabaseUrl, supabaseKey, {
    global: {
      headers: { Authorization: `Bearer ${token}` },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  })

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token)

  if (error || !user) {
    throw new Error('SpendWise session is invalid or expired. Refresh your SpendWise login.')
  }

  // Do not let an older request continue under a newly switched account.
  if (token !== activeAccessToken) {
    throw new Error('SpendWise account changed. Please retry the request.')
  }

  return { supabase, user }
}

function toolSuccess(payload) {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
  }
}

function toolError(err) {
  return {
    isError: true,
    content: [{
      type: 'text',
      text: JSON.stringify({
        error: err instanceof Error ? err.message : 'Unexpected error',
      }, null, 2),
    }],
  }
}

function createMcpServer() {
  const server = new McpServer({
    name: 'spendwise-local-auth',
    version: '1.0.0',
  })

  server.tool(
    'get_transactions',
    'Fetch read-only transactions for the currently logged-in SpendWise user.',
    {
      month: z.string().regex(MONTH_REGEX).optional(),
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
          query = query.gte('transaction_date', monthStart)
            .lt('transaction_date', nextMonthStart)
        }

        const { data, error } = await query
        if (error) throw error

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

  server.tool(
    'get_budgets',
    'Fetch read-only budgets for the currently logged-in SpendWise user.',
    {
      month: z.string().regex(MONTH_REGEX).optional(),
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
          query = query.eq('month_start', getMonthBounds(month).monthStart)
        }

        const { data, error } = await query
        if (error) throw error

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

  server.tool(
    'get_monthly_summary',
    'Calculate monthly income, expenses, balance and category breakdown.',
    {
      month: z.string().regex(MONTH_REGEX).optional(),
    },
    async ({ month }) => {
      try {
        const { supabase, user } = await getAuthenticatedContext()
        const { monthKey, monthStart, nextMonthStart } = getMonthBounds(month)

        const [profileRes, txRes] = await Promise.all([
          supabase.from('profiles')
            .select('currency')
            .eq('id', user.id)
            .maybeSingle(),
          supabase.from('transactions')
            .select('type, category, amount, transaction_date')
            .eq('user_id', user.id)
            .gte('transaction_date', monthStart)
            .lt('transaction_date', nextMonthStart),
        ])

        if (txRes.error) throw txRes.error

        let totalIncome = 0
        let totalExpenses = 0
        const categoryTotals = new Map()

        for (const tx of txRes.data || []) {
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
          currency: ['INR', 'USD'].includes(profileRes.data?.currency)
            ? profileRes.data.currency : 'INR',
          total_income: Number(totalIncome.toFixed(2)),
          total_expenses: Number(totalExpenses.toFixed(2)),
          remaining_balance: Number((totalIncome - totalExpenses).toFixed(2)),
          transaction_count: (txRes.data || []).length,
          expense_by_category: expenseByCategory,
        })
      } catch (err) {
        return toolError(err)
      }
    }
  )

  return server
}

const app = express()

app.use('/session', cors({
  origin: FRONTEND_ORIGIN,
  methods: ['POST'],
  allowedHeaders: ['Content-Type'],
}))

app.use(express.json({ limit: '10kb' }))

app.post('/session', async (req, res) => {
  if (req.get('origin') !== FRONTEND_ORIGIN) {
    return res.status(403).json({ error: 'Origin not allowed' })
  }

  const token = req.body?.access_token

  if (token === null) {
    activeAccessToken = null
    return res.json({ ok: true, authenticated: false })
  }

  if (typeof token !== 'string' || !token) {
    return res.status(400).json({ error: 'Invalid session payload' })
  }

  const verifier = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const {
    data: { user },
    error,
  } = await verifier.auth.getUser(token)

  if (error || !user) {
    return res.status(401).json({ error: 'Invalid SpendWise session' })
  }

  activeAccessToken = token

  return res.json({ ok: true, authenticated: true })
})
function hasValidMcpBearer(req) {
  const header = req.get('authorization') || ''
  const [scheme, supplied] = header.split(' ')

  if (scheme?.toLowerCase() !== 'bearer' || !supplied) {
    return false
  }

  const expectedBuffer = Buffer.from(localBearerToken)
  const suppliedBuffer = Buffer.from(supplied)

  return expectedBuffer.length === suppliedBuffer.length &&
    timingSafeEqual(expectedBuffer, suppliedBuffer)
}

async function handleMcpRequest(req, res) {
  const sessionId = req.headers['mcp-session-id']
  let transport = sessionId ? transports.get(sessionId) : undefined

  if (sessionId && !transport) {
    return res.status(404).json({ error: 'Unknown MCP session' })
  }

  if (!transport && req.method === 'POST' && isInitializeRequest(req.body)) {
    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (id) => transports.set(id, transport),
    })

    transport.onclose = () => {
      if (transport.sessionId) transports.delete(transport.sessionId)
    }

    const server = createMcpServer()
    await server.connect(transport)
  } else if (!transport) {
    return res.status(400).json({ error: 'MCP session not initialized' })
  }

  await transport.handleRequest(req, res, req.body)
}

app.all('/mcp', async (req, res) => {
  if (!hasValidMcpBearer(req)) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  try {
    await handleMcpRequest(req, res)
  } catch (err) {
    console.error('MCP request failed:', err instanceof Error ? err.message : 'Unknown error')
    if (!res.headersSent) res.status(500).json({ error: 'MCP request failed' })
  }
})

app.listen(PORT, '127.0.0.1', () => {
  console.log(`SpendWise local MCP server listening on http://127.0.0.1:${PORT}/mcp`)
})
