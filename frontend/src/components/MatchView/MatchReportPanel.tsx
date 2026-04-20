import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import type { MatchReport, FeedbackResponse, GapAction, ResumeSuggestion } from '../../api/endpoints'
import { generateFeedback, exportMatchReportPDF } from '../../api/endpoints'
import ResolverTerminal from '../ResolverTerminal/ResolverTerminal'
import SkillDNA from '../SkillDNA/SkillDNA'
import RoadmapFlowchart from './RoadmapFlowchart'

interface Props {
  report: MatchReport
  onClose: () => void
  showResolver?: boolean
}

function ScoreBadge({ score }: { score: number }) {
  const pct = Math.round(score * 100)
  const color = pct >= 70 ? '#22c55e' : pct >= 48 ? '#f59e0b' : '#ef4444'
  const circumference = 2 * Math.PI * 20
  const dash = (pct / 100) * circumference

  return (
    <div className="flex flex-col items-center gap-1">
      <svg width="56" height="56" viewBox="0 0 56 56">
        <circle cx="28" cy="28" r="20" fill="none" stroke="#1e293b" strokeWidth="4" />
        <circle
          cx="28" cy="28" r="20" fill="none"
          stroke={color} strokeWidth="4"
          strokeDasharray={`${dash} ${circumference}`}
          strokeLinecap="round"
          transform="rotate(-90 28 28)"
          style={{ filter: `drop-shadow(0 0 6px ${color}88)` }}
        />
        <text x="28" y="32" textAnchor="middle" fill={color} fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
          {pct}%
        </text>
      </svg>
    </div>
  )
}

function SkillChip({
  label,
  depth,
  color,
}: {
  label: string
  depth?: number
  color: string
}) {
  return (
    <div
      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium"
      style={{ background: `${color}15`, border: `1px solid ${color}30`, color }}
    >
      <span>{label}</span>
      {depth !== undefined && (
        <span className="opacity-60 font-normal">{Math.round(depth * 100)}%</span>
      )}
    </div>
  )
}

function Collapsible({ title, color, children }: { title: string; color: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-lg overflow-hidden" style={{ border: `1px solid ${color}20` }}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold transition-colors hover:bg-slate-800/30"
        style={{ color }}
      >
        <span>{title}</span>
        <span className="text-slate-600 transition-transform" style={{ transform: open ? 'rotate(180deg)' : 'none' }}>
          ▾
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ overflow: 'hidden' }}
          >
            <div className="px-3 pb-3 pt-1">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function ResumePhraseCard({ gap, phrase }: { gap: string; phrase: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(phrase).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }
  return (
    <div className="rounded-lg text-xs overflow-hidden"
      style={{ background: '#f59e0b08', border: '1px solid #f59e0b20' }}>
      <div className="flex items-center justify-between px-3 py-1.5">
        <span className="text-amber-400 font-semibold">{gap}</span>
        <button
          onClick={copy}
          className="text-[10px] transition-colors px-1.5 py-0.5 rounded"
          style={{ color: copied ? '#22c55e' : '#64748b' }}
          title="Copy to clipboard"
        >
          {copied ? '✓ Copied' : '📋 Copy'}
        </button>
      </div>
      <div className="px-3 pb-2.5 pt-0">
        <p className="text-slate-300 leading-relaxed font-mono text-[10px]">{phrase}</p>
      </div>
    </div>
  )
}

export default function MatchReportPanel({ report, onClose, showResolver = true }: Props) {
  const [activeTab, setActiveTab] = useState<'report' | 'breakdown' | 'resolver'>('report')
  const [insights, setInsights] = useState<FeedbackResponse | null>(null)
  const [loadingInsights, setLoadingInsights] = useState(false)
  const [insightsLoaded, setInsightsLoaded] = useState(false)
  const [exportingPDF, setExportingPDF] = useState(false)

  const pct = Math.round(report.overall_score * 100)
  const scoreColor = pct >= 70 ? '#22c55e' : pct >= 48 ? '#f59e0b' : '#ef4444'

  const hasSkills = report.core_strengths.length > 0 || report.transferable_skills.length > 0

  const loadInsights = async () => {
    if (insightsLoaded || loadingInsights) return
    setLoadingInsights(true)
    try {
      const res = await generateFeedback(report.jd_title, report.critical_gaps)
      setInsights(res.data)
      setInsightsLoaded(true)
    } catch {
      // silently fail — user can retry
    } finally {
      setLoadingInsights(false)
    }
  }

  const handleExportPDF = async () => {
    if (exportingPDF) return
    setExportingPDF(true)
    try {
      const res = await exportMatchReportPDF({
        candidate_name: report.candidate_name,
        jd_title: report.jd_title,
        overall_score: report.overall_score,
        core_strengths: report.core_strengths,
        transferable_skills: report.transferable_skills,
        critical_gaps: report.critical_gaps,
        feedback: insights?.feedback ?? null,
        interview_questions: insights?.interview_questions ?? [],
        learning_paths: insights?.learning_paths ?? [],
        gap_roadmap: insights?.gap_roadmap ?? [],
      })
      const blob = new Blob([res.data as BlobPart], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${report.candidate_name ?? 'match'}_report.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      // silently fail
    } finally {
      setExportingPDF(false)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, y: 16 }}
      transition={{ type: 'spring', damping: 28, stiffness: 300 }}
      className="fixed inset-x-4 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 top-6 bottom-6 w-full md:w-[780px] z-50 flex flex-col rounded-2xl overflow-hidden"
      style={{ background: '#0d1b2a', border: '1px solid #1e293b', boxShadow: '0 32px 80px #000a' }}
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <ScoreBadge score={report.overall_score} />
          <div>
            <h2 className="text-slate-100 font-semibold text-base leading-tight">
              {report.candidate_name ?? 'Unknown'}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: scoreColor }}>
              {pct >= 70 ? 'Strong Match' : pct >= 48 ? 'Partial Match' : 'Weak Match'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 mt-0.5">
          <button
            onClick={handleExportPDF}
            disabled={exportingPDF}
            className="text-slate-600 hover:text-slate-300 text-xs transition-colors px-2 py-1 rounded border border-slate-700 hover:border-slate-500"
            title="Export PDF"
          >
            {exportingPDF ? '…' : '⬇ PDF'}
          </button>
          <button
            onClick={onClose}
            className="text-slate-600 hover:text-slate-300 text-xl leading-none transition-colors"
          >
            ×
          </button>
        </div>
      </div>

      {/* Tab bar */}
      <div className="flex border-b border-slate-800 shrink-0 relative">
        {([
          { id: 'report', label: 'Report' },
          { id: 'breakdown', label: '⊞ Breakdown' },
          ...(showResolver ? [{ id: 'resolver', label: '⚡ Resolver' }] : []),
        ] as { id: 'report' | 'breakdown' | 'resolver'; label: string }[]).map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className="relative px-4 py-2.5 text-xs font-medium transition-colors"
            style={{ color: activeTab === id ? '#22d3ee' : '#64748b' }}
          >
            {label}
            {activeTab === id && (
              <motion.div
                layoutId="tab-indicator"
                className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full"
                style={{ background: '#22d3ee' }}
                transition={{ type: 'spring', damping: 24, stiffness: 320 }}
              />
            )}
          </button>
        ))}
      </div>

      {/* Resolver terminal */}
      {activeTab === 'resolver' && (
        <div className="flex-1 overflow-hidden">
          <ResolverTerminal
            candidateId={report.candidate_id}
            candidateName={report.candidate_name}
          />
        </div>
      )}

      {/* Score Breakdown tab */}
      {activeTab === 'breakdown' && (
        <div className="flex-1 overflow-y-auto px-5 py-5">
          <p className="text-xs text-slate-500 mb-4 leading-relaxed">
            Per-requirement audit trail showing how each JD requirement contributed to the final score.
          </p>

          {report.requirement_matches.length === 0 ? (
            <div className="text-center py-8 text-slate-600 text-sm">
              No breakdown data — re-run the match to generate it.
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                {report.requirement_matches.map((rm, i) => {
                  const catColor = rm.category === 'core' ? '#22c55e' : rm.category === 'transferable' ? '#f59e0b' : '#475569'
                  const catLabel = rm.category === 'core' ? '✓ Core' : rm.category === 'transferable' ? '~ Transfer' : '− Gap'
                  const contrib = (rm.score_contribution * 100).toFixed(1)
                  return (
                    <div key={i} className="flex items-center gap-3 px-3 py-2 rounded-lg text-xs"
                      style={{ background: `${catColor}08`, border: `1px solid ${catColor}20` }}>
                      {/* Requirement text */}
                      <span className="flex-1 text-slate-300 truncate" title={rm.requirement}>
                        {rm.requirement}
                      </span>
                      {/* Matched skill */}
                      <span className="shrink-0 font-medium text-[10px]" style={{ color: catColor }}>
                        {rm.matched_skill ?? '—'}
                      </span>
                      {/* Category badge */}
                      <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded"
                        style={{ background: `${catColor}18`, color: catColor }}>
                        {catLabel}
                      </span>
                      {/* Contribution */}
                      <span className="shrink-0 font-mono text-[10px]"
                        style={{ color: rm.category === 'gap' ? '#475569' : catColor }}>
                        {rm.category === 'gap' ? '+0%' : `+${contrib}%`}
                      </span>
                    </div>
                  )
                })}
              </div>

              {/* Formula footer */}
              <div className="mt-5 px-3 py-3 rounded-xl text-xs"
                style={{ background: '#0a0f1e', border: '1px solid #1e293b' }}>
                <p className="text-slate-500 mb-1 font-medium">Score Formula</p>
                {(() => {
                  const coreCount = report.requirement_matches.filter(r => r.category === 'core').length
                  const transferCount = report.requirement_matches.filter(r => r.category === 'transferable').length
                  const total = report.requirement_matches.length
                  const coverage = total > 0 ? ((coreCount * 1.0 + transferCount * 0.4) / total) : 0
                  const allMatched = [...report.core_strengths, ...report.transferable_skills]
                  const avgDepth = allMatched.length > 0
                    ? allMatched.reduce((s, x) => s + x.depth_score, 0) / allMatched.length : 0
                  return (
                    <p className="font-mono text-slate-400 leading-relaxed">
                      <span className="text-green-400">{Math.round(coverage * 100)}%</span>
                      <span className="text-slate-600"> coverage × 65% </span>
                      <span className="text-slate-500">+</span>
                      <span className="text-amber-400"> {Math.round(avgDepth * 100)}%</span>
                      <span className="text-slate-600"> depth × 35% </span>
                      <span className="text-slate-500">= </span>
                      <span style={{ color: pct >= 70 ? '#22c55e' : pct >= 48 ? '#f59e0b' : '#ef4444' }}>
                        {pct}%
                      </span>
                    </p>
                  )
                })()}
              </div>
            </>
          )}
        </div>
      )}

      {/* Report body */}
      {activeTab === 'report' && (
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">

          {/* Skill DNA radar */}
          {hasSkills && (
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-widest text-cyan-400 mb-3 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                Skill DNA
              </h3>
              <div className="flex justify-center py-2">
                <SkillDNA report={report} size={210} />
              </div>
            </section>
          )}

          {/* Core Strengths */}
          {report.core_strengths.length > 0 && (
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-widest text-green-400 mb-3 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-green-400" />
                Core Strengths
              </h3>
              <div className="flex flex-wrap gap-2">
                {report.core_strengths.map((s) => (
                  <SkillChip key={s.skill} label={s.skill} depth={s.depth_score} color="#22c55e" />
                ))}
              </div>
              <div className="mt-3 space-y-2">
                {report.core_strengths.slice(0, 4).map((s) => (
                  <div key={s.skill} className="rounded-lg px-3 py-2 text-xs text-slate-400 leading-relaxed"
                    style={{ background: '#22c55e08', border: '1px solid #22c55e15' }}>
                    <span className="text-green-400 font-medium">{s.skill}</span>
                    {' — '}
                    <span className="italic opacity-70">"{s.evidence_quote}"</span>
                    {s.depth_reasoning && (
                      <p className="mt-1 text-[10px]" style={{ color: '#f59e0b88', fontStyle: 'italic' }}>
                        {s.depth_reasoning}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Transferable Skills */}
          {report.transferable_skills.length > 0 && (
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-widest text-amber-400 mb-3 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                Transferable Skills
              </h3>
              <div className="flex flex-wrap gap-2">
                {report.transferable_skills.map((s) => (
                  <SkillChip key={s.skill} label={s.skill} depth={s.depth_score} color="#f59e0b" />
                ))}
              </div>
            </section>
          )}

          {/* Critical Gaps */}
          {report.critical_gaps.length > 0 && (
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-widest text-red-400 mb-3 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                Critical Gaps
              </h3>
              <div className="flex flex-wrap gap-2">
                {report.critical_gaps.map((gap) => (
                  <div
                    key={gap}
                    className="px-2.5 py-1 rounded-lg text-xs"
                    style={{ background: '#ef444415', border: '1px solid #ef444430', color: '#ef4444' }}
                  >
                    {gap}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Empty state */}
          {!hasSkills && (
            <div className="text-center py-8 text-slate-600 text-sm">
              No skill data available — extract skills first.
            </div>
          )}

          {/* AI Insights */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-widest text-purple-400 mb-3 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
              AI Insights
            </h3>

            {!insightsLoaded && !loadingInsights && (
              <button
                onClick={loadInsights}
                className="w-full py-2.5 rounded-lg text-xs font-medium transition-colors text-purple-400 hover:text-purple-300"
                style={{ background: '#a855f710', border: '1px solid #a855f725' }}
              >
                Generate AI Feedback + Interview Questions
              </button>
            )}

            {loadingInsights && (
              <div className="flex items-center gap-2 py-2 text-xs text-slate-500">
                <motion.div
                  className="w-1.5 h-1.5 rounded-full bg-purple-400"
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 1.2, repeat: Infinity }}
                />
                Generating insights…
              </div>
            )}

            {insightsLoaded && insights && (
              <div className="space-y-3">
                {/* Feedback text */}
                {insights.feedback && (
                  <div
                    className="rounded-lg px-3 py-3 text-xs text-slate-300 leading-relaxed"
                    style={{ background: '#a855f708', border: '1px solid #a855f720' }}
                  >
                    {insights.feedback}
                  </div>
                )}

                {/* Interview Questions */}
                {insights.interview_questions.length > 0 && (
                  <Collapsible title="Interview Questions" color="#a855f7">
                    <ol className="space-y-2">
                      {insights.interview_questions.map((q, i) => (
                        <li key={i} className="text-xs text-slate-400 leading-relaxed flex gap-2">
                          <span className="text-purple-500 font-mono shrink-0">{i + 1}.</span>
                          <span>{q}</span>
                        </li>
                      ))}
                    </ol>
                  </Collapsible>
                )}

                {/* Learning Paths */}
                {insights.learning_paths.length > 0 && (
                  <Collapsible title="Learning Path Recommendations" color="#a855f7">
                    <ul className="space-y-2">
                      {insights.learning_paths.map((p, i) => (
                        <li key={i} className="text-xs text-slate-400 leading-relaxed flex gap-2">
                          <span className="text-purple-500 shrink-0">→</span>
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  </Collapsible>
                )}

                {/* Skill Evolution Roadmap — flowchart */}
                {insights.gap_roadmap && insights.gap_roadmap.length > 0 && (
                  <Collapsible title="Skill Evolution Roadmap" color="#a855f7">
                    <RoadmapFlowchart items={insights.gap_roadmap} />
                  </Collapsible>
                )}

                {/* Resume Advisor */}
                {insights.resume_suggestions && insights.resume_suggestions.length > 0 && (
                  <Collapsible title="Resume Advisor — Suggested Bullet Points" color="#f59e0b">
                    <p className="text-[10px] text-slate-600 mb-3">
                      Copy these phrases into your resume to better signal each skill. Click 📋 to copy.
                    </p>
                    <div className="space-y-2">
                      {insights.resume_suggestions.map(({ gap, phrase }: ResumeSuggestion) => (
                        <ResumePhraseCard key={gap} gap={gap} phrase={phrase} />
                      ))}
                    </div>
                  </Collapsible>
                )}
              </div>
            )}
          </section>

        </div>
      )}
    </motion.div>
  )
}
