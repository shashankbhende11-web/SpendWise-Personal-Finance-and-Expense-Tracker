import { createClient } from 'npm:@supabase/supabase-js@2'

const EMBEDDING_MODEL = 'gemini-embedding-2'
const GENERATION_MODEL = 'gemini-3.5-flash-lite'
const EXPECTED_DIMENSIONS = 768
const DEFAULT_MATCH_THRESHOLD = 0.65
const DEFAULT_MATCH_COUNT = 5
const MAX_QUERY_LENGTH = 1000

const NO_MATCH_FALLBACK =
  'I could not find relevant information in the SpendWise finance knowledge base for that question. Please try asking about personal budgeting, expense tracking, savings planning, emergency funds, debt management, or monthly financial reports.'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface KnowledgeChunk {
  id?: string | number
  topic_id?: string
  topic_title?: string
  section_title?: string
  chunk_type?: string
  content: string
  similarity?: number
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
    throw new Error(
      `Gemini embedding request failed (${res.status}): ${errBody || res.statusText}`
    )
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
      `Invalid query embedding: expected ${EXPECTED_DIMENSIONS} finite numeric values, got ${actualLen}.`
    )
  }

  return l2Normalize(values)
}

function buildKnowledgeContext(chunks: KnowledgeChunk[]): string {
  return chunks
    .map((chunk, idx) => {
      const topic = chunk.topic_title || 'General Finance'
      const section = chunk.section_title || 'Guide'
      return `[Source ${idx + 1}] Topic: ${topic} | Section: ${section}\n${chunk.content}`
    })
    .join('\n\n---\n\n')
}

async function generateGroundedAnswer(
  query: string,
  chunks: KnowledgeChunk[],
  geminiApiKey: string
): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GENERATION_MODEL}:generateContent`
  const contextBlock = buildKnowledgeContext(chunks)

  const systemPrompt = [
    'You are the SpendWise Personal Finance Assistant.',
    'Answer the user question strictly and exclusively using the provided <knowledge_context>.',
    'Do not invent financial facts, statistics, or advice outside the provided context.',
    'If the provided context does not contain enough information to answer a part of the question, state clearly that the SpendWise knowledge base does not cover that detail.',
    'Keep the response concise, educational, and beginner-friendly.',
  ].join(' ')

  const userPrompt = `<knowledge_context>\n${contextBlock}\n</knowledge_context>\n\nUser Question: ${query}`

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': geminiApiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 600,
      },
    }),
  })

  if (!res.ok) {
    const errBody = await res.text().catch(() => '')
    throw new Error(
      `Gemini answer generation failed (${res.status}): ${errBody || res.statusText}`
    )
  }

  const data = await res.json()
  const parts = data?.candidates?.[0]?.content?.parts
  const answerText = Array.isArray(parts)
    ? parts
        .map((p: { text?: string }) => p?.text || '')
        .join('')
        .trim()
    : ''

  if (!answerText) {
    throw new Error('Gemini returned an empty answer.')
  }

  return answerText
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

    // Parse and validate query-only payload (ignore any client-supplied chunks)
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
    if (rawQuery.length > MAX_QUERY_LENGTH) {
      return jsonResponse(
        { error: `Query exceeds maximum length of ${MAX_QUERY_LENGTH} characters.` },
        400
      )
    }

    const rawThreshold = body?.match_threshold ?? body?.matchThreshold
    const matchThreshold =
      typeof rawThreshold === 'number' && Number.isFinite(rawThreshold)
        ? Math.min(Math.max(rawThreshold, 0), 1)
        : DEFAULT_MATCH_THRESHOLD

    const rawCount = body?.match_count ?? body?.matchCount
    const matchCount =
      typeof rawCount === 'number' && Number.isInteger(rawCount)
        ? Math.min(Math.max(rawCount, 1), 5)
        : DEFAULT_MATCH_COUNT

    // 1. Embed query server-side and retrieve matching chunks via RPC
    const queryEmbedding = await generateQueryEmbedding(rawQuery, geminiApiKey)

    const { data: chunks, error: rpcError } = await supabase.rpc('match_knowledge_chunks', {
      query_embedding: queryEmbedding,
      match_threshold: matchThreshold,
      match_count: matchCount,
    })

    if (rpcError) {
      return jsonResponse({ error: `Knowledge retrieval failed: ${rpcError.message}` }, 500)
    }

    const matchedChunks: KnowledgeChunk[] = Array.isArray(chunks) ? chunks : []

    // 2. If no relevant chunks found, return grounded fallback without calling LLM
    if (matchedChunks.length === 0) {
      return jsonResponse({
        query: rawQuery,
        answer: NO_MATCH_FALLBACK,
        sources: [],
        grounded: false,
      })
    }

    // 3. Generate answer strictly grounded in retrieved chunks
    const answer = await generateGroundedAnswer(rawQuery, matchedChunks, geminiApiKey)

    const sources = matchedChunks.map((chunk) => ({
      topic_id: chunk.topic_id || null,
      topic_title: chunk.topic_title || 'General Finance',
      section_title: chunk.section_title || 'Guide',
      chunk_type: chunk.chunk_type || 'guide',
      similarity: typeof chunk.similarity === 'number' ? chunk.similarity : null,
    }))

    return jsonResponse({
      query: rawQuery,
      answer,
      sources,
      grounded: true,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.'
    return jsonResponse({ error: message }, 500)
  }
})
