import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import type { CandidateProfileResponse } from '../../api/endpoints'
import SkillDepthBar from './SkillDepthBar'

interface Props {
  profile: CandidateProfileResponse
  rank?: number
  matchScore?: number
  onFindSimilar?: () => void
}

const CATEGORY_COLORS: Record<string, string> = {
  Backend: '#00d4ff', Frontend: '#a78bfa', 'Data/AI': '#f59e0b',
  DevOps: '#22c55e', Cloud: '#38bdf8', Security: '#ef4444',
  Leadership: '#fb923c', Management: '#fb923c', Database: '#34d399',
}

export default function CandidateCard({ profile, rank, matchScore, onFindSimilar }: Props) {
  const [expanded, setExpanded] = useState(false)
  const topSkills = profile.skill_profile.slice(0, expanded ? 12 : 5)
  const avgDepth = profile.skill_profile.length > 0
    ? profile.skill_profile.reduce((a, s) => a + s.depth_score, 0) / profile.skill_profile.length
    : 0

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="group rounded-2xl border border-slate-800 bg-[#0d1b2a] overflow-hidden hover:border-slate-700 transition-colors"
    >
      {/* Header */}
      <div className="px-5 py-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {/* Avatar placeholder */}
          <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
            style={{ background: '#112236', color: '#00d4ff', border: '1px solid #00d4ff22' }}
          >
            {(profile.name ?? profile.file_name)[0]?.toUpperCase() ?? '?'}
          </div>
          <div>
            <p className="text-slate-200 font-medium text-sm">
              {profile.name ?? profile.file_name}
            </p>
            <p className="text-slate-500 text-xs mt-0.5">
              {profile.skill_profile.length} skills · {profile.explicit_count} explicit · {profile.latent_count} latent
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {matchScore !== undefined && (
            <div className="text-right">
              <div className="text-xl font-bold" style={{ color: matchScore >= 0.7 ? '#22c55e' : matchScore >= 0.4 ? '#f59e0b' : '#ef4444' }}>
                {Math.round(matchScore * 100)}%
              </div>
              <div className="text-[10px] text-slate-500">match</div>
            </div>
          )}
          {rank !== undefined && (
            <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold"
              style={{ background: '#112236', color: '#64748b', border: '1px solid #1e293b' }}
            >
              #{rank}
            </div>
          )}
        </div>
      </div>

      {/* Category pills */}
      {profile.top_categories.length > 0 && (
        <div className="px-5 pb-3 flex flex-wrap gap-1.5">
          {profile.top_categories.map((cat) => (
            <span key={cat} className="text-[10px] px-2 py-0.5 rounded-full border"
              style={{
                color: CATEGORY_COLORS[cat] ?? '#64748b',
                borderColor: (CATEGORY_COLORS[cat] ?? '#64748b') + '44',
                background: (CATEGORY_COLORS[cat] ?? '#64748b') + '0a',
              }}
            >
              {cat}
            </span>
          ))}
        </div>
      )}

      {/* Depth bar — avg */}
      <div className="px-5 pb-3">
        <div className="flex justify-between text-[10px] text-slate-600 mb-1">
          <span>Average depth</span>
          <span style={{ fontFamily: 'JetBrains Mono, monospace' }}>{Math.round(avgDepth * 100)}%</span>
        </div>
        <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${avgDepth * 100}%` }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
            className="h-full rounded-full"
            style={{ background: 'linear-gradient(90deg, #00d4ff, #0099bb)' }}
          />
        </div>
      </div>

      {/* Skills list */}
      <AnimatePresence>
        {profile.skill_profile.length > 0 && (
          <motion.div
            initial={false}
            animate={{ height: 'auto' }}
            className="px-5 pb-2"
          >
            {topSkills.map((s) => (
              <SkillDepthBar
                key={s.skill}
                skill={s.skill}
                category={s.category}
                depthScore={s.depth_score}
                depthReasoning={s.depth_reasoning}
                isLatent={s.is_latent}
                evidenceQuote={s.evidence_quote}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expand toggle */}
      {profile.skill_profile.length > 5 && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="w-full px-5 py-3 text-xs text-slate-500 hover:text-slate-300 border-t border-slate-800 transition-colors text-left"
        >
          {expanded
            ? '↑ Show less'
            : `↓ Show all ${profile.skill_profile.length} skills`
          }
        </button>
      )}

      {profile.skill_profile.length === 0 && (
        <div className="px-5 pb-4 text-xs text-slate-600">
          No skills extracted yet — run extraction first.
        </div>
      )}

      {onFindSimilar && (
        <button
          onClick={(e) => { e.stopPropagation(); onFindSimilar() }}
          className="w-full px-5 py-2.5 text-xs text-cyan-500 hover:text-cyan-300 border-t border-slate-800 transition-colors opacity-0 group-hover:opacity-100"
        >
          ◎ Find Similar Candidates
        </button>
      )}
    </motion.div>
  )
}
