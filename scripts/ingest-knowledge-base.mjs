import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { GoogleGenAI } from '@google/genai'
import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const KB_DIR = path.join(ROOT_DIR, 'knowledge-base')

// Load .env.local first (without overriding existing shell env vars), then .env fallback
dotenv.config({ path: path.join(ROOT_DIR, '.env.local') })
dotenv.config({ path: path.join(ROOT_DIR, '.env') })

const EMBEDDING_MODEL = 'gemini-embedding-2'
const EXPECTED_DIMENSIONS = 768

function requireEnv(keys) {
  const missing = keys.filter((key) => !process.env[key] || !String(process.env[key]).trim())
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}. Add them to .env.local before running.`
    )
  }
}

function l2Normalize(vector) {
  const sumSq = vector.reduce((acc, val) => acc + val * val, 0)
  const norm = Math.sqrt(sumSq)
  if (!Number.isFinite(norm) || norm <= 0) {
    throw new Error(
      'Cannot normalize embedding: vector norm must be finite and greater than zero.'
    )
  }
  return vector.map((val) => val / norm)
}

function parseTopicMarkdown(markdown, topic) {
  const chunks = []
  let chunkIndex = 0

  // 1. Extract Short Guide section (## Short Guide: ... until --- or ## Frequently Asked Questions)
  const guideMatch = markdown.match(
    /^##\s+(Short Guide:[^\r\n]+)\r?\n([\s\S]*?)(?=\r?\n---|\r?\n##\s+Frequently Asked Questions|$)/m
  )

  if (guideMatch) {
    const sectionTitle = guideMatch[1].trim()
    const body = guideMatch[2].trim()
    chunks.push({
      topic_id: topic.id,
      topic_title: topic.title,
      section_title: sectionTitle,
      chunk_type: 'guide',
      tags: topic.tags || [],
      source_file: topic.file,
      chunk_index: chunkIndex++,
      content: `Topic: ${topic.title}\nSection: ${sectionTitle}\n\n${body}`,
    })
  }

  // 2. Extract each FAQ section (### Q: ... until next ### Q: or EOF)
  const faqRegex = /^###\s+(Q:[^\r\n]+)\r?\n([\s\S]*?)(?=\r?\n###\s+Q:|$)/gm
  let match
  while ((match = faqRegex.exec(markdown)) !== null) {
    const sectionTitle = match[1].trim()
    const body = match[2].trim()
    chunks.push({
      topic_id: topic.id,
      topic_title: topic.title,
      section_title: sectionTitle,
      chunk_type: 'faq',
      tags: topic.tags || [],
      source_file: topic.file,
      chunk_index: chunkIndex++,
      content: `Topic: ${topic.title}\n${sectionTitle}\n\n${body}`,
    })
  }

  return chunks
}

async function generateEmbedding(ai, text) {
  const response = await ai.models.embedContent({
    model: EMBEDDING_MODEL,
    contents: text,
    config: {
      outputDimensionality: EXPECTED_DIMENSIONS,
    },
  })

  const values = response?.embeddings?.[0]?.values ?? response?.embedding?.values
  if (
    !Array.isArray(values) ||
    values.length !== EXPECTED_DIMENSIONS ||
    !values.every((val) => typeof val === 'number' && Number.isFinite(val))
  ) {
    const actualLen = Array.isArray(values) ? values.length : 'none'
    throw new Error(
      `Invalid embedding: expected ${EXPECTED_DIMENSIONS} finite numeric values, got ${actualLen}`
    )
  }

  return l2Normalize(values)
}

async function main() {
  requireEnv(['GEMINI_API_KEY', 'SUPABASE_URL', 'SUPABASE_SECRET_KEY'])

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  )

  const indexRaw = await fs.readFile(path.join(KB_DIR, 'index.json'), 'utf8')
  const indexData = JSON.parse(indexRaw)
  const topics = indexData.topics || []

  const allChunks = []
  for (const topic of topics) {
    const filePath = path.join(KB_DIR, topic.file)
    const markdown = await fs.readFile(filePath, 'utf8')
    const parsed = parseTopicMarkdown(markdown, topic)
    allChunks.push(...parsed)
  }

  const guideCount = allChunks.filter((c) => c.chunk_type === 'guide').length
  const faqCount = allChunks.filter((c) => c.chunk_type === 'faq').length

  console.log(
    `Parsed ${allChunks.length} chunks (${guideCount} guides, ${faqCount} FAQs) from ${topics.length} topics.`
  )

  if (allChunks.length !== 30 || guideCount !== 6 || faqCount !== 24) {
    throw new Error(
      `Expected 30 chunks (6 guides, 24 FAQs), but parsed ${allChunks.length} (${guideCount} guides, ${faqCount} FAQs).`
    )
  }

  const records = []
  for (const chunk of allChunks) {
    const embedding = await generateEmbedding(ai, chunk.content)
    records.push({
      ...chunk,
      embedding,
    })
    console.log(
      `Embedded [${chunk.topic_id} #${chunk.chunk_index}] (${chunk.chunk_type}) - 768 dims`
    )
  }

  const { error: upsertError } = await supabase
    .from('finance_knowledge_chunks')
    .upsert(records, { onConflict: 'topic_id,chunk_index' })

  if (upsertError) {
    throw new Error(`Supabase upsert failed: ${upsertError.message}`)
  }

  const { count, error: countError } = await supabase
    .from('finance_knowledge_chunks')
    .select('*', { count: 'exact', head: true })

  if (countError) {
    throw new Error(`Failed to fetch final record count: ${countError.message}`)
  }

  console.log(`Ingestion complete. Total records in finance_knowledge_chunks: ${count}`)
}

main().catch((err) => {
  console.error(`Knowledge base ingestion failed: ${err.message}`)
  process.exit(1)
})
