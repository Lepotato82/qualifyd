import { useState } from 'react'
import { motion } from 'framer-motion'

interface Props {
  skill: string
  category: string
  depthScore: number  // 0–1
  depthReasoning?: string
  isLatent: boolean
  evidenceQuote?: string
}

const CATEGORY_COLORS: Record<string, string> = {
  Backend:       '#00d4ff',
  Frontend:      '#a78bfa',
  'Data/AI':     '#f59e0b',
  DevOps:        '#22c55e',
  Cloud:         '#38bdf8',
  Security:      '#ef4444',
  Leadership:    '#fb923c',
  Management:    '#fb923c',
  Database:      '#34d399',
  Mobile:        '#e879f9',
  Domain:        '#94a3b8',
  Certification: '#fbbf24',
  Language:      '#c084fc',
  Other:         '#64748b',
}

function depthLabel(score: number): string {
  if (score >= 0.85) return 'Expert'
  if (score >= 0.70) return 'Advanced'
  if (score >= 0.50) return 'Proficient'
  if (score >= 0.30) return 'Working'
  return 'Familiar'
}

export default function SkillDepthBar({ skill, category, depthScore, depthReasoning, isLatent, evidenceQuote }: Props) {
  const [reasoningOpen, setReasoningOpen] = useState(false)
  const color = CATEGORY_COLORS[category] ?? CATEGORY_COLORS.Other
  const pct = Math.round(depthScore * 100)

  return (
    <div className="group mb-2">
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-200">{skill}</span>
          {isLatent && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full border"
              style={{ color: '#f59e0b', borderColor: '#f59e0b44', background: '#f59e0b0a' }}
              title="Latent skill — inferred from context"
            >
              latent
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-500">{depthLabel(depthScore)}</span>
          <span className="text-[10px] font-mono" style={{ color }}>{pct}%</span>
          {depthReasoning && (
            <button
              onClick={() => setReasoningOpen(v => !v)}
              className="text-[10px] text-slate-600 hover:text-slate-400 transition-colors leading-none"
              title="Why this score?"
            >
              ⓘ
            </button>
          )}
        </div>
      </div>

      {/* Bar */}
      <div className="relative h-1.5 rounded-full bg-slate-800 overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ background: color, boxShadow: `0 0 6px ${color}66` }}
        />
      </div>

      {/* Evidence quote on hover */}
      {evidenceQuote && (
        <p className="hidden group-hover:block text-[10px] text-slate-500 mt-1 italic truncate">
          "{evidenceQuote}"
        </p>
      )}

      {/* Depth reasoning — toggled by ⓘ */}
      {depthReasoning && reasoningOpen && (
        <motion.p
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="text-[10px] mt-1 leading-relaxed"
          style={{ color: '#f59e0b99', fontStyle: 'italic' }}
        >
          {depthReasoning}
        </motion.p>
      )}
    </div>
  )
}
