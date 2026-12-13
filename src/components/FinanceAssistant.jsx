import {
  AlertCircle,
  BookOpen,
  MessageSquare,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { askFinanceAssistant } from '../services/ragService'

const SUGGESTED_QUESTIONS = [
  'How does the 50/30/20 budgeting rule work?',
  'How can I build an emergency fund?',
  'How should I track my monthly expenses?',
]

const WELCOME_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Hi! I am your SpendWise AI Finance Assistant. Ask me any question about budgeting, expense tracking, savings planning, emergency funds, debt management, or financial reports.',
  grounded: false,
  sources: [],
}

export default function FinanceAssistant() {
  const [isOpen, setIsOpen] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState([WELCOME_MESSAGE])
  const [loading, setLoading] = useState(false)
  const [errorState, setErrorState] = useState(null)

  const messagesEndRef = useRef(null)

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, loading, isOpen])

  const sendQuery = async (rawText, { skipAppendUser = false } = {}) => {
    const trimmed = typeof rawText === 'string' ? rawText.trim() : ''
    if (!trimmed || loading) return

    setErrorState(null)

    if (!skipAppendUser) {
      setMessages((prev) => [
        ...prev,
        {
          id: `user-${Date.now()}`,
          role: 'user',
          content: trimmed,
        },
      ])
      setInput('')
    }

    setLoading(true)
    try {
      const result = await askFinanceAssistant(trimmed)
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: result.answer,
          grounded: result.grounded,
          sources: result.grounded ? result.sources : [],
        },
      ])
    } catch (err) {
      setErrorState({
        query: trimmed,
        message: err?.message || 'Unable to reach the AI Finance Assistant. Please try again.',
      })
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    sendQuery(input)
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendQuery(input)
    }
  }

  const handleRetry = () => {
    if (!errorState?.query || loading) return
    sendQuery(errorState.query, { skipAppendUser: true })
  }

  return (
    <div className="fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6">
      {isOpen ? (
        <section
          role="dialog"
          aria-label="AI Finance Assistant"
          className="flex h-[75vh] max-h-[600px] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:w-96"
        >
          {/* Header */}
          <header className="flex items-center justify-between border-b border-slate-100 bg-indigo-600 px-4 py-3.5 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-sm font-bold leading-tight">
                  AI Finance Assistant
                </h2>
                <p className="text-[11px] text-indigo-100">Grounded in SpendWise guides</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close AI Finance Assistant"
              className="rounded-lg p-1.5 text-indigo-100 transition-colors hover:bg-white/15 hover:text-white"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </header>

          {/* Messages Area */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
            {messages.map((msg) => {
              const isUser = msg.role === 'user'
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap shadow-xs ${
                      isUser
                        ? 'rounded-br-sm bg-indigo-600 text-white'
                        : 'rounded-bl-sm border border-slate-200/80 bg-white text-slate-800'
                    }`}
                  >
                    {msg.content}
                  </div>

                  {/* Sources (only when grounded === true and sources exist) */}
                  {!isUser && msg.grounded && Array.isArray(msg.sources) && msg.sources.length > 0 && (
                    <div className="mt-1.5 max-w-[85%] space-y-1">
                      <p className="flex items-center gap-1 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                        <BookOpen className="h-3 w-3" />
                        <span>Sources</span>
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.sources.map((src, idx) => (
                          <span
                            key={`${msg.id}-src-${idx}`}
                            className="inline-flex items-center rounded-lg border border-indigo-100 bg-indigo-50/70 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                          >
                            {src.topic_title} • {src.section_title}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}

            {/* Suggested Questions (shown before user sends first question) */}
            {messages.length === 1 && !loading && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-semibold text-slate-500">Suggested questions</p>
                <div className="flex flex-col gap-1.5">
                  {SUGGESTED_QUESTIONS.map((question) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => sendQuery(question)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Loading Indicator */}
            {loading && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs text-slate-500 shadow-xs">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-500" />
                  <span>Searching knowledge base...</span>
                </div>
              </div>
            )}

            {/* Error Banner with Retry */}
            {errorState && !loading && (
              <div className="flex items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorState.message}</span>
                </div>
                <button
                  type="button"
                  onClick={handleRetry}
                  aria-label="Retry last question"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-semibold text-rose-700 shadow-xs hover:bg-rose-100"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Composer */}
          <form onSubmit={handleSubmit} className="border-t border-slate-200 bg-white p-3">
            <div className="flex items-end gap-2">
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={loading}
                placeholder="Ask a finance question..."
                aria-label="Ask a finance question"
                className="max-h-24 min-h-[38px] flex-1 resize-none rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send message"
                className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-[10px] text-slate-400">
              Press Enter to send • Shift+Enter for new line
            </p>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open AI Finance Assistant"
          className="inline-flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-105 hover:bg-indigo-700 focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:outline-none"
        >
          <MessageSquare className="h-5 w-5" />
          <span className="hidden sm:inline">AI Assistant</span>
        </button>
      )}
    </div>
  )
}
