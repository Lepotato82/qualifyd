import { motion } from 'framer-motion'
import type { GapAction } from '../../api/endpoints'

interface Props {
  items: GapAction[]
}

export default function RoadmapFlowchart({ items }: Props) {
  if (items.length === 0) return null

  return (
    <div className="relative">
      {/* Start node */}
      <div className="flex justify-center mb-3">
        <div
          className="px-4 py-1.5 rounded-full text-[10px] font-semibold tracking-wide"
          style={{ background: '#3b82f610', border: '1px solid #3b82f640', color: '#60a5fa' }}
        >
          ▶ Current State
        </div>
      </div>

      {/* Steps */}
      <div className="relative pl-5">
        {/* Vertical connector line */}
        <div
          className="absolute left-[9px] top-0 bottom-0 w-px"
          style={{ background: 'linear-gradient(to bottom, #f59e0b66, #a855f766)' }}
        />

        {items.map(({ gap, action }, i) => (
          <motion.div
            key={gap}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.08 }}
            className="relative mb-5 last:mb-3"
          >
            {/* Step circle on the line */}
            <div
              className="absolute -left-5 top-0 w-[18px] h-[18px] rounded-full flex items-center justify-center text-[9px] font-bold z-10"
              style={{
                background: '#0a0f1e',
                border: '1.5px solid #f59e0b',
                color: '#f59e0b',
              }}
            >
              {i + 1}
            </div>

            {/* Gap tag */}
            <div className="mb-1.5 ml-1">
              <span
                className="text-[10px] px-2.5 py-0.5 rounded-full font-semibold"
                style={{ background: '#f59e0b14', color: '#f59e0b', border: '1px solid #f59e0b35' }}
              >
                {gap}
              </span>
            </div>

            {/* Action card */}
            <div
              className="ml-1 rounded-lg px-3 py-2 text-[11px] text-slate-300 leading-relaxed"
              style={{ background: '#a855f708', border: '1px solid #a855f720' }}
            >
              {action}
            </div>

            {/* Down arrow between steps */}
            {i < items.length - 1 && (
              <div className="absolute -left-[13px] -bottom-3 text-slate-700 text-[10px]">↓</div>
            )}
          </motion.div>
        ))}
      </div>

      {/* Goal node */}
      <div className="flex justify-center mt-1">
        <motion.div
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: items.length * 0.08 + 0.1 }}
          className="px-4 py-1.5 rounded-full text-[10px] font-semibold tracking-wide"
          style={{ background: '#22c55e10', border: '1px solid #22c55e40', color: '#22c55e' }}
        >
          ◉ Role Ready
        </motion.div>
      </div>
    </div>
  )
}
