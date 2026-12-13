import { supabase } from '../lib/supabase'

const DEFAULT_MATCH_THRESHOLD = 0.3
const DEFAULT_ANSWER_MATCH_THRESHOLD = 0.65
const DEFAULT_MATCH_COUNT = 5

async function extractFunctionError(error, fallbackMessage) {
  let details = error.message || fallbackMessage
  if (error.context && typeof error.context.json === 'function') {
    const errorBody = await error.context.json().catch(() => null)
    if (errorBody?.error) {
      details = errorBody.error
    }
  }
  return details
}

export async function retrieveKnowledgeChunks(
  query,
  { matchThreshold = DEFAULT_MATCH_THRESHOLD, matchCount = DEFAULT_MATCH_COUNT } = {}
) {
  const trimmedQuery = typeof query === 'string' ? query.trim() : ''
  if (!trimmedQuery) {
    throw new Error('Please enter a finance question to search.')
  }

  const { data, error } = await supabase.functions.invoke('retrieve-knowledge', {
    body: {
      query: trimmedQuery,
      match_threshold: matchThreshold,
      match_count: matchCount,
    },
  })

  if (error) {
    throw new Error(await extractFunctionError(error, 'Failed to retrieve knowledge chunks.'))
  }

  if (data?.error) {
    throw new Error(data.error)
  }

  return {
    query: data?.query || trimmedQuery,
    matchThreshold: data?.match_threshold ?? matchThreshold,
    matchCount: data?.match_count ?? matchCount,
    chunks: Array.isArray(data?.chunks) ? data.chunks : [],
  }
}

export async function askFinanceAssistant(
  query,
  { matchThreshold = DEFAULT_ANSWER_MATCH_THRESHOLD, matchCount = DEFAULT_MATCH_COUNT } = {}
) {
  const trimmedQuery = typeof query === 'string' ? query.trim() : ''
  if (!trimmedQuery) {
    throw new Error('Please enter a finance question.')
  }

  const { data, error } = await supabase.functions.invoke('generate-rag-answer', {
    body: {
      query: trimmedQuery,
      match_threshold: matchThreshold,
      match_count: matchCount,
    },
  })

  if (error) {
    throw new Error(await extractFunctionError(error, 'Failed to generate finance answer.'))
  }

  if (data?.error) {
    throw new Error(data.error)
  }

  return {
    query: data?.query || trimmedQuery,
    answer: data?.answer || '',
    sources: Array.isArray(data?.sources) ? data.sources : [],
    grounded: Boolean(data?.grounded),
  }
}

export const ragService = {
  retrieveKnowledgeChunks,
  askFinanceAssistant,
}
