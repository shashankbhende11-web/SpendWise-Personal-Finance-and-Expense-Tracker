import { createClient } from 'npm:@supabase/supabase-js@2'

const EMBEDDING_MODEL = 'gemini-embedding-2'
const EXPECTED_DIMENSIONS = 768
const DEFAULT_MATCH_THRESHOLD = 0.3
const DEFAULT_MATCH_COUNT = 5

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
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

function l2Normalize(vector: number[]): number[] {
  const sumSq = vector.reduce((acc, val) => acc + val * val, 0)
  const norm = Math.sqrt(sumSq)
  if (!Number.isFinite(norm) || norm <= 0) {
    throw new Error('Invalid embedding norm: cannot normalize vector.')
  }
  return vector.map((val) => val / norm)
}

async function generateQueryEmbedding(query: string, geminiApiKey: string): Promise<number[]> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:embedContent`

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': geminiApiKey,
    },
    body: JSON.stringify({
      model: `models/${EMBEDDING_MODEL}`,
      content: {
        parts: [{ text: query }],
      },
      outputDimensionality: EXPECTED_DIMENSIONS,
    }),
  })

  if (!res.ok) {
    const errBody = await res.text().catch(() => '')
    throw new Error(`Gemini embedding request failed (${res.status}): ${errBody || res.statusText}`)
  }

  const data = await res.json()
  const values = data?.embedding?.values

  if (
    !Array.isArray(values) ||
    values.length !== EXPECTED_DIMENSIONS ||
    !values.every((val: unknown) => typeof val === 'number' && Number.isFinite(val))
  ) {
    const actualLen = Array.isArray(values) ? values.length : 'none'
    throw new Error(
      `Invalid query embedding: expected ${EXPECTED_DIMENSIONS} finite numeric values, got ${actualLen}`
    )
  }

  return l2Normalize(values)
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
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY')

    if (!supabaseUrl || !supabaseAnonKey) {
      return jsonResponse({ error: 'Supabase Edge Function environment is not configured.' }, 500)
    }

    if (!geminiApiKey) {
      return jsonResponse({ error: 'Missing GEMINI_API_KEY secret on server.' }, 500)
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

    // Parse and validate request payload
    let body: Record<string, unknown>
    try {
      body = await req.json()
    } catch {
      return jsonResponse({ error: 'Invalid JSON request body.' }, 400)
    }

    const rawQuery = typeof body?.query === 'string' ? body.query.trim() : ''
    if (!rawQuery) {
      return jsonResponse({ error: 'Query must be a non-empty string.' }, 400)
    }
    if (rawQuery.length > 1000) {
      return jsonResponse({ error: 'Query exceeds maximum length of 1000 characters.' }, 400)
    }

    const rawThreshold = body?.match_threshold ?? body?.matchThreshold
    const matchThreshold =
      typeof rawThreshold === 'number' && Number.isFinite(rawThreshold)
        ? Math.min(Math.max(rawThreshold, 0), 1)
        : DEFAULT_MATCH_THRESHOLD

    const rawCount = body?.match_count ?? body?.matchCount
    const matchCount =
      typeof rawCount === 'number' && Number.isInteger(rawCount)
        ? Math.min(Math.max(rawCount, 1), 20)
        : DEFAULT_MATCH_COUNT

    // Generate normalized 768-dim query embedding server-side
    const queryEmbedding = await generateQueryEmbedding(rawQuery, geminiApiKey)

    // Execute semantic search RPC as the authenticated user
    const { data: chunks, error: rpcError } = await supabase.rpc('match_knowledge_chunks', {
      query_embedding: queryEmbedding,
      match_threshold: matchThreshold,
      match_count: matchCount,
    })

    if (rpcError) {
      return jsonResponse({ error: `Knowledge retrieval failed: ${rpcError.message}` }, 500)
    }

    return jsonResponse({
      query: rawQuery,
      match_threshold: matchThreshold,
      match_count: matchCount,
      chunks: Array.isArray(chunks) ? chunks : [],
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.'
    return jsonResponse({ error: message }, 500)
  }
})
