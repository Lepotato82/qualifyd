import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useAppStore } from '../store/appStore'
import { matchJDToCandidates, matchCandidateToJDs, extractSkills } from '../api/endpoints'
import type { MatchReport } from '../api/endpoints'
import MatchReportPanel from '../components/MatchView/MatchReportPanel'
import CandidateComparePanel from '../components/MatchView/CandidateComparePanel'

function ScoreRing({ score }: { score: number }) {
  const pct = Math.round(score * 100)
  const color = pct >= 70 ? '#22c55e' : pct >= 48 ? '#f59e0b' : '#ef4444'
  const r = 14
  const circ = 2 * Math.PI * r
  const dash = (pct / 100) * circ
  return (
    <svg width="38" height="38" viewBox="0 0 38 38" className="shrink-0">
      <circle cx="19" cy="19" r={r} fill="none" stroke="#1e293b" strokeWidth="3" />
      <circle
        cx="19" cy="19" r={r} fill="none"
        stroke={color} strokeWidth="3"
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
        transform="rotate(-90 19 19)"
        style={{ filter: `drop-shadow(0 0 4px ${color}88)` }}
      />
      <text x="19" y="23" textAnchor="middle" fill={color} fontSize="8" fontWeight="700" fontFamily="JetBrains Mono, monospace">
        {pct}%
      </text>
    </svg>
  )
}

// ── Skill filter chips (recruiter mode only) ────────────────────────────────

interface FilterChip {
  skill: string
  type: 'strength' | 'gap'
}

function SkillFilterBar({
  chips,
  active,
  onToggle,
  onReset,
}: {
  chips: FilterChip[]
  active: Set<string>
  onToggle: (skill: string) => void
  onReset: () => void
}) {
  const isFiltered = active.size < chips.length
  return (
    <div className="flex flex-wrap items-center gap-2 mb-4">
      <span className="text-xs text-slate-600 font-medium shrink-0">Filter:</span>
      {chips.map(({ skill, type }) => {
        const on = active.has(skill)
        const baseColor = type === 'strength' ? '#22c55e' : '#ef4444'
        return (
          <motion.button
            key={skill}
            layout
            onClick={() => onToggle(skill)}
            className="px-2.5 py-1 rounded-lg text-xs font-medium transition-all duration-150 select-none"
            style={{
              background: on ? `${baseColor}18` : '#1e293b',
              border: `1px solid ${on ? baseColor + '40' : '#334155'}`,
              color: on ? baseColor : '#475569',
            }}
          >
            {type === 'strength' ? '✓' : '−'} {skill}
          </motion.button>
        )
      })}
      {isFiltered && (
        <button
          onClick={onReset}
          className="text-xs text-slate-500 hover:text-slate-300 transition-colors ml-1"
        >
          Reset
        </button>
      )}
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export default function Match() {
  const navigate = useNavigate()
  const {
    uploadedCandidates, jdText, jdTitle,
    matchReports, setMatchReports,
    userRole, candidateJdTexts,
    privacyMode, anonymizedCandidateIds,
  } = useAppStore()

  const isCandidate = userRole === 'candidate'

  const [isMatching, setIsMatching] = useState(false)
  const [matchPhase, setMatchPhase] = useState<'extracting' | 'matching' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selectedReport, setSelectedReport] = useState<MatchReport | null>(null)
  const [discoveryMode, setDiscoveryMode] = useState(false)
  const [compareIds, setCompareIds] = useState<string[]>([])
  const [showCompare, setShowCompare] = useState(false)
  const ranOnce = useRef(false)
  const extractedRef = useRef(false)  // skip re-extraction on re-runs

  // ── Skill filter chips state (recruiter only) ─────────────────────────────
  const allFilterChips = useMemo<FilterChip[]>(() => {
    if (isCandidate || matchReports.length === 0) return []
    const seen = new Map<string, 'strength' | 'gap'>()
    matchReports.forEach(r => {
      r.core_strengths.forEach(s => { if (!seen.has(s.skill)) seen.set(s.skill, 'strength') })
      r.critical_gaps.forEach(g => { if (!seen.has(g)) seen.set(g, 'gap') })
    })
    return [...seen.entries()].slice(0, 12).map(([skill, type]) => ({ skill, type }))
  }, [matchReports, isCandidate])

  const [activeFilters, setActiveFilters] = useState<Set<string>>(new Set())

  // Sync filter state when chips change
  useEffect(() => {
    setActiveFilters(new Set(allFilterChips.map(c => c.skill)))
  }, [allFilterChips])

  const isFiltered = activeFilters.size < allFilterChips.length

  const displayedReports = useMemo(() => {
    if (!isFiltered || allFilterChips.length === 0) return matchReports
    return [...matchReports].sort((a, b) => {
      const aMatched = a.core_strengths.filter(s => activeFilters.has(s.skill)).length
      const bMatched = b.core_strengths.filter(s => activeFilters.has(s.skill)).length
      return bMatched - aMatched
    })
  }, [matchReports, activeFilters, isFiltered, allFilterChips.length])

  const toggleFilter = (skill: string) => {
    setActiveFilters(prev => {
      const next = new Set(prev)
      if (next.has(skill)) next.delete(skill)
      else next.add(skill)
      return next
    })
  }

  const resetFilters = () =>
    setActiveFilters(new Set(allFilterChips.map(c => c.skill)))

  // ── Navigation guard ──────────────────────────────────────────────────────
  useEffect(() => {
    // Guard against React StrictMode double-invocation
    if (ranOnce.current) return
    ranOnce.current = true

    if (uploadedCandidates.length === 0) { navigate('/'); return }
    if (!isCandidate && !jdText.trim()) { navigate('/'); return }
    if (isCandidate && candidateJdTexts.length === 0) { navigate('/'); return }

    // Always auto-run in candidate mode (stale recruiter reports aren't relevant)
    if (isCandidate || matchReports.length === 0) runMatch()
  }, [])

  // ── Match runners ─────────────────────────────────────────────────────────
  async function runMatch(discovery = discoveryMode) {
    setIsMatching(true)
    setMatchPhase(null)
    setError(null)
    setSelectedReport(null)
    try {
      if (isCandidate) {
        const candidateId = uploadedCandidates[0].candidate_id
        // Phase 1: extract skills (only on first run — skip on re-runs)
        if (!extractedRef.current) {
          setMatchPhase('extracting')
          await extractSkills(candidateId)
          extractedRef.current = true
        }
        // Phase 2: match against all pasted JDs
        setMatchPhase('matching')
        const res = await matchCandidateToJDs(candidateId, candidateJdTexts, discovery)
        setMatchReports(res.data)
      } else {
        const ids = uploadedCandidates.map(c => c.candidate_id)
        const res = await matchJDToCandidates(jdText, jdTitle || undefined, ids, discovery)
        setMatchReports(res.data)
      }
    } catch (e: unknown) {
      // Prefer the backend's detail message (axios stores it in response.data.detail)
      const axiosDetail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      const msg = axiosDetail || (e instanceof Error ? e.message : String(e))

      if (msg.includes('429') || msg.includes('rate_limit') || msg.includes('Rate limit')) {
        setError('Groq daily token limit reached — quota resets at midnight UTC. Try again later or re-run after the reset.')
      } else if (msg.includes('JD requirement parsing')) {
        setError(msg)
      } else if (msg.includes('422') || msg.includes('no extracted skills')) {
        setError('Skill extraction did not complete — please try again.')
      } else {
        setError(msg || 'Match failed')
      }
    } finally {
      setIsMatching(false)
      setMatchPhase(null)
    }
  }

  const scoreColor = (score: number) =>
    score >= 0.70 ? '#22c55e' : score >= 0.48 ? '#f59e0b' : '#ef4444'

  const scoreLabel = (score: number) =>
    score >= 0.70 ? 'Strong Fit' : score >= 0.48 ? 'Partial Fit' : 'Weak Fit'

  const toggleCompare = (id: string) => {
    setCompareIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : prev.length < 3 ? [...prev, id] : prev
    )
  }

  return (
    <div className="min-h-screen bg-[#0a0f1e] text-slate-200 flex flex-col">

      {/* Top bar */}
      <div className="sticky top-0 z-20 border-b border-slate-800 bg-[#0a0f1e]/95 backdrop-blur px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/')} className="text-slate-500 hover:text-slate-300 text-sm transition-colors">
            ← Back
          </button>
          <span className="text-slate-700">|</span>
          {isCandidate ? (
            <span className="text-cyan-400 font-semibold text-sm">Candidate Mode</span>
          ) : (
            <>
              <span className="text-amber-400 font-semibold text-sm">Match Mode</span>
              {(jdTitle || jdText) && (
                <span className="text-xs text-slate-500 max-w-[120px] sm:max-w-xs truncate">
                  {jdTitle || jdText.slice(0, 60) + '…'}
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          {/* Discovery Mode toggle — recruiter only */}
          {!isCandidate && (
            <button
              onClick={() => {
                const next = !discoveryMode
                setDiscoveryMode(next)
                runMatch(next)
              }}
              disabled={isMatching}
              className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
              style={{
                color: discoveryMode ? '#a78bfa' : '#475569',
                border: `1px solid ${discoveryMode ? '#a78bfa44' : '#334155'}`,
                background: discoveryMode ? '#a78bfa0a' : 'transparent',
                opacity: isMatching ? 0.5 : 1,
              }}
            >
              ◎ Discovery
            </button>
          )}

          {isMatching ? (
            <div className="flex items-center gap-2 text-xs text-amber-400">
              <div className="w-3.5 h-3.5 border border-amber-400 border-t-transparent rounded-full animate-spin" />
              {isCandidate ? 'Matching roles…' : 'Matching via Groq…'}
            </div>
          ) : (
            <button
              onClick={() => runMatch()}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold transition-all"
              style={{ background: '#f59e0b18', border: '1px solid #f59e0b44', color: '#f59e0b' }}
            >
              ↺ Re-run
            </button>
          )}
          <span className="text-xs text-slate-500">
            {isCandidate
              ? `${candidateJdTexts.length} role${candidateJdTexts.length !== 1 ? 's' : ''}`
              : `${uploadedCandidates.length} candidate${uploadedCandidates.length !== 1 ? 's' : ''}`
            }
          </span>
        </div>
      </div>

      {/* Discovery Mode banner */}
      <AnimatePresence>
        {discoveryMode && !isCandidate && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="mx-6 mt-3 px-4 py-2.5 rounded-xl flex items-center gap-2 text-xs"
            style={{ background: '#a78bfa0a', border: '1px solid #a78bfa25', color: '#a78bfa' }}
          >
            <span className="font-semibold">◎ Discovery Mode active</span>
            <span className="text-purple-500/60">— surfacing transferable talent (threshold: 0.32)</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Anonymization warning (candidate mode) */}
      {isCandidate && privacyMode && uploadedCandidates.length > 0 &&
        !anonymizedCandidateIds.has(uploadedCandidates[0].candidate_id) && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-6 mt-3 px-4 py-2.5 rounded-xl flex items-start gap-2 text-xs"
          style={{ background: '#f59e0b0a', border: '1px solid #f59e0b30', color: '#f59e0b' }}
        >
          <span className="shrink-0 mt-0.5 font-semibold">⚠</span>
          <span>
            <span className="font-semibold">Resume was not anonymized</span>
            {' '}— Ollama may be offline. Your personal data will be sent to Groq for skill extraction. Disable Privacy Mode or start Ollama to suppress this warning.
          </span>
        </motion.div>
      )}

      {/* Error */}
      {error && (
        <div className="mx-6 mt-4 px-4 py-3 rounded-xl border border-red-400/20 bg-red-400/5 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Loading state */}
      {isMatching && matchReports.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center gap-5">
          <div className="w-10 h-10 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
          <div className="text-center">
            <p className="text-slate-300 text-sm font-medium">
              {isCandidate
                ? matchPhase === 'extracting' ? 'Extracting your skills…' : 'Finding best-fit roles…'
                : 'Analyzing candidates…'
              }
            </p>
            <p className="text-slate-600 text-xs mt-1">
              {isCandidate
                ? matchPhase === 'extracting'
                  ? 'Reading your resume · Identifying explicit and latent skills'
                  : 'Matching your profile semantically against each role'
                : 'Extracting JD requirements · Computing semantic similarity'
              }
            </p>
            {/* Two-step progress for candidate mode */}
            {isCandidate && (
              <div className="flex items-center justify-center gap-3 mt-4 text-xs">
                <span style={{ color: matchPhase === 'extracting' ? '#f59e0b' : '#22c55e' }}>
                  {matchPhase === 'extracting' ? '⟳ ' : '✓ '}Extract skills
                </span>
                <span className="text-slate-700">→</span>
                <span style={{ color: matchPhase === 'matching' ? '#f59e0b' : '#334155' }}>
                  {matchPhase === 'matching' ? '⟳ ' : '○ '}Match roles
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Results */}
      {matchReports.length > 0 && (
        <div className="flex-1 px-6 py-6">

          {/* Context summary */}
          {isCandidate ? (
            <div className="mb-6 p-4 rounded-xl border border-slate-800 bg-[#0d1b2a] flex items-center gap-3">
              <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                style={{ background: '#00d4ff12', border: '1px solid #00d4ff25' }}>
                <span className="text-cyan-400 text-sm">👤</span>
              </div>
              <div>
                <p className="text-slate-200 text-sm font-medium">
                  {uploadedCandidates[0]?.name ?? 'Your Profile'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Matched against {matchReports.length} role{matchReports.length !== 1 ? 's' : ''}
                </p>
              </div>
            </div>
          ) : (
            <div className="mb-6 p-4 rounded-xl border border-slate-800 bg-[#0d1b2a]">
              <p className="text-xs text-slate-500 uppercase tracking-widest mb-2 font-medium">Job Description</p>
              <p className="text-slate-300 text-sm leading-relaxed line-clamp-3">
                {jdText.trim().slice(0, 300)}{jdText.length > 300 ? '…' : ''}
              </p>
            </div>
          )}

          {/* Skill filter chips — recruiter only */}
          {!isCandidate && allFilterChips.length > 0 && (
            <SkillFilterBar
              chips={allFilterChips}
              active={activeFilters}
              onToggle={toggleFilter}
              onReset={resetFilters}
            />
          )}

          {/* Ranking header */}
          <h2 className="text-slate-400 text-xs font-medium uppercase tracking-widest mb-4">
            {isCandidate
              ? `${displayedReports.length} role${displayedReports.length !== 1 ? 's' : ''} ranked by your fit`
              : `${displayedReports.length} candidate${displayedReports.length !== 1 ? 's' : ''} ranked by match score${isFiltered ? ' · filtered' : ''}`
            }
          </h2>

          <div className="space-y-3">
            <AnimatePresence mode="popLayout">
              {displayedReports.map((report, i) => {
                const pct = Math.round(report.overall_score * 100)
                const color = scoreColor(report.overall_score)
                const isSelected = selectedReport?.candidate_id === report.candidate_id

                // In candidate mode, the "name" is the JD title; in recruiter mode it's the candidate name
                const displayName = isCandidate
                  ? (report.jd_title ?? `Role ${i + 1}`)
                  : (report.candidate_name ?? 'Unknown')

                // Matched required skills count (for filter indication)
                const matchedRequired = !isCandidate && isFiltered
                  ? report.core_strengths.filter(s => activeFilters.has(s.skill)).length
                  : null

                return (
                  <motion.div
                    key={report.candidate_id + (report.jd_id ?? i)}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -1 }}
                    transition={{ delay: i * 0.06 }}
                    onClick={() => setSelectedReport(isSelected ? null : report)}
                    className="group rounded-xl border cursor-pointer transition-all duration-200 hover:border-slate-600"
                    style={{
                      background: '#0d1b2a',
                      borderColor: isSelected ? color + '50' : '#1e293b',
                      boxShadow: isSelected ? `0 0 20px ${color}18` : 'none',
                    }}
                  >
                    <div className="px-4 py-3 flex items-center gap-4">
                      {/* Rank */}
                      <span className="text-slate-700 text-xs font-mono w-5 text-center shrink-0">
                        {i + 1}
                      </span>

                      {/* Score ring */}
                      <ScoreRing score={report.overall_score} />

                      {/* Name + skills */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-slate-100 font-medium text-sm">{displayName}</span>
                          {!isCandidate && anonymizedCandidateIds.has(report.candidate_id) && (
                            <span
                              className="text-[10px] px-1.5 py-0.5 rounded font-medium"
                              style={{ background: '#00d4ff0a', color: '#00d4ff', border: '1px solid #00d4ff25' }}
                              title="Resume was anonymized — PII removed"
                            >
                              🔒 anon
                            </span>
                          )}
                          {report.github_enriched && (
                            <span
                              className="text-[10px] px-1.5 py-0.5 rounded font-medium"
                              style={{ background: '#22c55e0a', color: '#22c55e', border: '1px solid #22c55e25' }}
                              title="Skills enriched with verified GitHub project data"
                            >
                              ⌥ GitHub
                            </span>
                          )}
                          <span
                            className="text-xs px-2 py-0.5 rounded-full font-medium"
                            style={{ background: color + '18', color, border: `1px solid ${color}30` }}
                          >
                            {scoreLabel(report.overall_score)}
                          </span>
                          {matchedRequired !== null && (
                            <span className="text-xs text-slate-500">
                              {matchedRequired}/{activeFilters.size} required skills
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {report.core_strengths.slice(0, 4).map(s => (
                            <span
                              key={s.skill}
                              className="text-xs px-1.5 py-0.5 rounded"
                              style={{
                                background: (!isCandidate && isFiltered && !activeFilters.has(s.skill))
                                  ? '#1e293b' : '#22c55e12',
                                color: (!isCandidate && isFiltered && !activeFilters.has(s.skill))
                                  ? '#475569' : '#22c55e',
                              }}
                            >
                              {s.skill}
                            </span>
                          ))}
                          {report.critical_gaps.slice(0, 2).map(g => (
                            <span key={g} className="text-xs px-1.5 py-0.5 rounded text-red-400"
                              style={{ background: '#ef444412' }}>
                              − {g}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Score number */}
                      <div className="text-right shrink-0">
                        <span className="font-bold text-lg font-mono" style={{ color }}>{pct}</span>
                        <span className="text-slate-600 text-xs">%</span>
                      </div>

                      {/* Compare toggle (recruiter only) */}
                      {!isCandidate && (
                        <button
                          onClick={(e) => { e.stopPropagation(); toggleCompare(report.candidate_id) }}
                          className="shrink-0 text-[10px] px-2 py-1 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                          style={{
                            color: compareIds.includes(report.candidate_id) ? '#22d3ee' : '#475569',
                            border: `1px solid ${compareIds.includes(report.candidate_id) ? '#22d3ee44' : '#334155'}`,
                            background: compareIds.includes(report.candidate_id) ? '#22d3ee0a' : 'transparent',
                          }}
                          title={compareIds.includes(report.candidate_id) ? 'Remove from compare' : 'Add to compare'}
                        >
                          {compareIds.includes(report.candidate_id) ? '✓' : '⊞'}
                        </button>
                      )}

                      {/* Chevron */}
                      <span className="text-slate-700 text-sm transition-transform duration-200"
                        style={{ transform: isSelected ? 'rotate(90deg)' : 'none' }}>
                        ›
                      </span>
                    </div>

                    {/* Score bar */}
                    <div className="h-0.5 mx-4 mb-3 rounded-full bg-slate-800 overflow-hidden">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: color }}
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.8, delay: i * 0.06 + 0.2, ease: 'easeOut' }}
                      />
                    </div>
                  </motion.div>
                )
              })}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Sticky compare bar */}
      <AnimatePresence>
        {!isCandidate && compareIds.length >= 2 && !showCompare && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-5 py-3 rounded-2xl text-sm"
            style={{ background: '#0d1b2a', border: '1px solid #22d3ee33', boxShadow: '0 0 32px #22d3ee18' }}
          >
            <span className="text-cyan-400 font-semibold">
              ⊞ Comparing {compareIds.length} candidates
            </span>
            <button
              onClick={() => setShowCompare(true)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold"
              style={{ background: '#22d3ee18', border: '1px solid #22d3ee44', color: '#22d3ee' }}
            >
              View Side-by-Side →
            </button>
            <button
              onClick={() => setCompareIds([])}
              className="text-slate-600 hover:text-slate-400 text-xs transition-colors"
            >
              ✕ Clear
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compare panel */}
      <AnimatePresence>
        {showCompare && (
          <CandidateComparePanel
            reports={matchReports.filter(r => compareIds.includes(r.candidate_id))}
            onClose={() => setShowCompare(false)}
          />
        )}
      </AnimatePresence>

      {/* Report side panel */}
      <AnimatePresence>
        {selectedReport && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
              onClick={() => setSelectedReport(null)}
            />
            <MatchReportPanel
              report={selectedReport}
              onClose={() => setSelectedReport(null)}
              showResolver={!isCandidate}
            />
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
