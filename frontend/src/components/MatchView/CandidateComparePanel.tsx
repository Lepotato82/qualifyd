import { motion } from 'framer-motion'
import type { MatchReport } from '../../api/endpoints'

interface Props {
  reports: MatchReport[]
  onClose: () => void
}

function ScoreRing({ score, size = 56 }: { score: number; size?: number }) {
  const pct = Math.round(score * 100)
  const color = pct >= 70 ? '#22c55e' : pct >= 48 ? '#f59e0b' : '#ef4444'
  const r = size / 2 - 5
  const circ = 2 * Math.PI * r
  const dash = (pct / 100) * circ
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1e293b" strokeWidth="4" />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none"
        stroke={color} strokeWidth="4"
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ filter: `drop-shadow(0 0 6px ${color}88)` }}
      />
      <text x={size / 2} y={size / 2 + 4} textAnchor="middle" fill={color}
        fontSize={size < 50 ? '9' : '11'} fontWeight="700" fontFamily="JetBrains Mono, monospace">
        {pct}%
      </text>
    </svg>
  )
}

// Collect all unique JD requirements across reports
function getAllRequirements(reports: MatchReport[]): string[] {
  const seen = new Set<string>()
  const reqs: string[] = []
  for (const r of reports) {
    for (const rm of r.requirement_matches) {
      if (!seen.has(rm.requirement)) {
        seen.add(rm.requirement)
        reqs.push(rm.requirement)
      }
    }
  }
  return reqs
}

function getCategoryForReq(report: MatchReport, requirement: string): 'core' | 'transferable' | 'gap' | 'unknown' {
  const match = report.requirement_matches.find(rm => rm.requirement === requirement)
  if (!match) return 'unknown'
  return match.category as 'core' | 'transferable' | 'gap'
}

const COMPARE_COLORS = ['#22d3ee', '#a78bfa', '#f59e0b']

export default function CandidateComparePanel({ reports, onClose }: Props) {
  const allReqs = getAllRequirements(reports)

  return (
    <>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Panel */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 20 }}
        transition={{ type: 'spring', damping: 28, stiffness: 300 }}
        className="fixed inset-4 md:inset-8 z-50 flex flex-col rounded-2xl overflow-hidden"
        style={{ background: '#0a0f1e', border: '1px solid #1e293b' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <h2 className="text-slate-100 font-semibold text-sm">
            ⊞ Side-by-Side Comparison
          </h2>
          <button
            onClick={onClose}
            className="text-slate-600 hover:text-slate-300 text-xl leading-none transition-colors"
          >
            ×
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">

          {/* Score rings row */}
          <div className={`grid gap-4 mb-8`} style={{ gridTemplateColumns: `repeat(${reports.length}, 1fr)` }}>
            {reports.map((r, i) => {
              const pct = Math.round(r.overall_score * 100)
              const color = pct >= 70 ? '#22c55e' : pct >= 48 ? '#f59e0b' : '#ef4444'
              return (
                <div key={r.candidate_id} className="flex flex-col items-center gap-2 p-4 rounded-xl"
                  style={{ background: `${COMPARE_COLORS[i]}08`, border: `1px solid ${COMPARE_COLORS[i]}25` }}>
                  <div className="w-3 h-3 rounded-full mb-1" style={{ background: COMPARE_COLORS[i] }} />
                  <p className="text-slate-200 font-semibold text-sm text-center">
                    {r.candidate_name ?? 'Unknown'}
                  </p>
                  <ScoreRing score={r.overall_score} size={64} />
                  <span className="text-xs px-2 py-0.5 rounded-full font-medium"
                    style={{ background: color + '18', color, border: `1px solid ${color}30` }}>
                    {pct >= 70 ? 'Strong Fit' : pct >= 48 ? 'Partial Fit' : 'Weak Fit'}
                  </span>
                  <div className="flex gap-3 mt-1 text-[10px] text-slate-500">
                    <span className="text-green-400">{r.core_strengths.length} core</span>
                    <span className="text-amber-400">{r.transferable_skills.length} transfer</span>
                    <span className="text-slate-600">{r.critical_gaps.length} gaps</span>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Requirement coverage table */}
          {allReqs.length > 0 && (
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-3">
                Requirement Coverage
              </h3>
              <div className="rounded-xl overflow-hidden border border-slate-800">
                {/* Column headers */}
                <div className="grid border-b border-slate-800 px-4 py-2 bg-[#0d1b2a]"
                  style={{ gridTemplateColumns: `1fr repeat(${reports.length}, 120px)` }}>
                  <span className="text-[10px] text-slate-600 uppercase font-medium">Requirement</span>
                  {reports.map((r, i) => (
                    <span key={r.candidate_id} className="text-[10px] font-medium text-center truncate"
                      style={{ color: COMPARE_COLORS[i] }}>
                      {r.candidate_name?.split(' ')[0] ?? `Cand. ${i + 1}`}
                    </span>
                  ))}
                </div>

                {/* Rows */}
                {allReqs.map((req, ri) => (
                  <div key={ri}
                    className="grid px-4 py-2 border-b border-slate-800/50 last:border-0 hover:bg-slate-800/20 transition-colors"
                    style={{ gridTemplateColumns: `1fr repeat(${reports.length}, 120px)` }}>
                    <span className="text-xs text-slate-400 truncate pr-4" title={req}>{req}</span>
                    {reports.map((r, ci) => {
                      const cat = getCategoryForReq(r, req)
                      const catColor = cat === 'core' ? '#22c55e' : cat === 'transferable' ? '#f59e0b' : cat === 'gap' ? '#475569' : '#334155'
                      const catLabel = cat === 'core' ? '✓ Core' : cat === 'transferable' ? '~ Transfer' : cat === 'gap' ? '− Gap' : '·'
                      return (
                        <div key={ci} className="flex justify-center">
                          <span className="text-[10px] px-1.5 py-0.5 rounded font-medium"
                            style={{ background: `${catColor}15`, color: catColor }}>
                            {catLabel}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Core strengths comparison */}
          <section className="mt-6">
            <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-3">
              Top Skills
            </h3>
            <div className={`grid gap-4`} style={{ gridTemplateColumns: `repeat(${reports.length}, 1fr)` }}>
              {reports.map((r, i) => (
                <div key={r.candidate_id}>
                  <p className="text-[10px] font-medium mb-2" style={{ color: COMPARE_COLORS[i] }}>
                    {r.candidate_name?.split(' ')[0] ?? `Cand. ${i + 1}`}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {r.core_strengths.slice(0, 6).map(s => (
                      <span key={s.skill} className="text-[10px] px-2 py-0.5 rounded"
                        style={{ background: '#22c55e12', color: '#22c55e', border: '1px solid #22c55e20' }}>
                        {s.skill}
                      </span>
                    ))}
                    {r.critical_gaps.slice(0, 3).map(g => (
                      <span key={g} className="text-[10px] px-2 py-0.5 rounded"
                        style={{ background: '#ef444410', color: '#475569', border: '1px solid #1e293b' }}>
                        − {g}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

        </div>
      </motion.div>
    </>
  )
}
