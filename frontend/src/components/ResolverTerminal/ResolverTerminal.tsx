import { useState, useRef, useEffect, KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { resolveCapability, type ResolverResult } from '../../api/endpoints'
import { useAppStore } from '../../store/appStore'

interface Props {
  candidateId: string
  candidateName: string | null
}

const verdictColor = (verdict: string) => {
  if (verdict === 'Strongly Supported') return '#22c55e'
  if (verdict === 'Partially Supported') return '#f59e0b'
  return '#ef4444'
}

function ScoreRing({ score, verdict }: { score: number; verdict: string }) {
  const color = verdictColor(verdict)
  const r = 22
  const circumference = 2 * Math.PI * r
  const dash = (score / 100) * circumference

  return (
    <div className="flex flex-col items-center gap-1 shrink-0">
      <svg width="64" height="64" viewBox="0 0 64 64">
        <circle cx="32" cy="32" r={r} fill="none" stroke="#1e293b" strokeWidth="4" />
        <motion.circle
          cx="32" cy="32" r={r} fill="none"
          stroke={color} strokeWidth="4"
          strokeDasharray={`${dash} ${circumference}`}
          strokeLinecap="round"
          transform="rotate(-90 32 32)"
          style={{ filter: `drop-shadow(0 0 8px ${color}88)` }}
          initial={{ strokeDasharray: `0 ${circumference}` }}
          animate={{ strokeDasharray: `${dash} ${circumference}` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        />
        <text x="32" y="37" textAnchor="middle" fill={color} fontSize="13" fontWeight="700"
          fontFamily="JetBrains Mono, monospace">
          {score}
        </text>
      </svg>
    </div>
  )
}

function ResultCard({ result }: { result: ResolverResult }) {
  const color = verdictColor(result.verdict)

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="rounded-xl p-4 space-y-4"
      style={{ background: '#0d1b2a', border: '1px solid #1e293b' }}
    >
      {/* Header */}
      <div className="flex items-start gap-4">
        <ScoreRing score={result.score} verdict={result.verdict} />
        <div className="flex-1 min-w-0 pt-1">
          <p className="text-slate-100 font-semibold text-sm leading-snug">{result.capability}</p>
          <span
            className="inline-block mt-1.5 text-xs font-medium px-2 py-0.5 rounded"
            style={{ background: `${color}18`, color, border: `1px solid ${color}35` }}
          >
            {result.verdict}
          </span>
        </div>
      </div>

      {/* Evidence */}
      {result.evidence.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-widest text-green-400">Evidence</p>
          {result.evidence.map((e, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-slate-300 leading-relaxed">
              <span className="text-green-400 mt-0.5 shrink-0">✓</span>
              <span>{e}</span>
            </div>
          ))}
        </div>
      )}

      {/* Gaps */}
      {result.gaps.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-widest text-red-400">Gaps</p>
          {result.gaps.map((g, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-slate-400 leading-relaxed">
              <span className="text-red-400 mt-0.5 shrink-0">✗</span>
              <span>{g}</span>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  )
}

function ThinkingDots() {
  return (
    <div className="flex items-center gap-1 px-1 py-2">
      <span className="text-cyan-500 text-xs font-mono mr-1">{'>'}</span>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="w-1.5 h-1.5 rounded-full bg-cyan-400"
          animate={{ opacity: [0.3, 1, 0.3] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
        />
      ))}
      <span className="text-slate-500 text-xs ml-1 font-mono">thinking…</span>
    </div>
  )
}

export default function ResolverTerminal({ candidateId, candidateName }: Props) {
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [activeResult, setActiveResult] = useState<ResolverResult | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const { resolverHistory, addResolverEntry } = useAppStore()

  // History entries for this specific candidate
  const candidateHistory = resolverHistory.filter((e) => e.candidateId === candidateId)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const submit = async () => {
    const q = query.trim()
    if (!q || loading) return
    setQuery('')
    setLoading(true)
    setActiveResult(null)
    try {
      const res = await resolveCapability(candidateId, q)
      setActiveResult(res.data)
      addResolverEntry({ query: q, result: res.data, candidateId })
    } catch {
      const fallback: ResolverResult = {
        capability: q,
        score: 0,
        verdict: 'Not Supported',
        evidence: [],
        gaps: ['Request failed — check backend connection'],
      }
      setActiveResult(fallback)
    } finally {
      setLoading(false)
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') submit()
  }

  return (
    <div
      className="flex flex-col h-full"
      style={{ background: '#080f1a', fontFamily: "'JetBrains Mono', monospace" }}
    >
      {/* Terminal header bar */}
      <div className="px-4 py-2.5 border-b border-slate-800 flex items-center gap-2">
        <div className="flex gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-red-500/60" />
          <div className="w-2.5 h-2.5 rounded-full bg-amber-500/60" />
          <div className="w-2.5 h-2.5 rounded-full bg-green-500/60" />
        </div>
        <span className="text-slate-500 text-xs ml-2">
          resolver — {candidateName ?? 'candidate'}
        </span>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* History sidebar */}
        {candidateHistory.length > 0 && (
          <div
            className="w-36 shrink-0 border-r border-slate-800 overflow-y-auto py-2"
            style={{ background: '#060d15' }}
          >
            <p className="text-slate-600 text-xs px-3 pb-2 uppercase tracking-widest">History</p>
            {candidateHistory.slice(0, 10).map((entry, i) => (
              <button
                key={i}
                onClick={() => setActiveResult(entry.result)}
                className="w-full text-left px-3 py-2 text-xs text-slate-500 hover:text-slate-300 hover:bg-slate-800/40 transition-colors leading-snug truncate"
                title={entry.query}
              >
                {entry.query.length > 28 ? entry.query.slice(0, 28) + '…' : entry.query}
              </button>
            ))}
          </div>
        )}

        {/* Main area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Result / empty state */}
          <div className="flex-1 overflow-y-auto p-4">
            <AnimatePresence mode="wait">
              {loading ? (
                <motion.div key="thinking" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <ThinkingDots />
                </motion.div>
              ) : activeResult ? (
                <motion.div key="result" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <ResultCard result={activeResult} />
                </motion.div>
              ) : (
                <motion.div
                  key="empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center justify-center h-full gap-3 py-10"
                >
                  <p className="text-slate-600 text-xs text-center leading-relaxed max-w-48">
                    Ask a capability question about this candidate
                  </p>
                  <div className="text-slate-700 text-xs space-y-1 text-center">
                    <p>"Qualifies for Senior Distributed Systems?"</p>
                    <p>"Cloud architecture experience?"</p>
                    <p>"Ready for a team lead role?"</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Input line */}
          <div
            className="flex items-center gap-2 px-4 py-3 border-t border-slate-800"
            style={{ background: '#060d15' }}
          >
            <span className="text-cyan-500 text-sm shrink-0">{'>'}</span>
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              disabled={loading}
              placeholder="Ask about this candidate's capabilities…"
              className="flex-1 bg-transparent text-slate-200 text-xs outline-none placeholder-slate-700 caret-cyan-400"
              style={{ fontFamily: 'inherit' }}
            />
            {query.trim() && !loading && (
              <button
                onClick={submit}
                className="text-cyan-500 hover:text-cyan-300 text-xs transition-colors shrink-0"
              >
                ↵
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
