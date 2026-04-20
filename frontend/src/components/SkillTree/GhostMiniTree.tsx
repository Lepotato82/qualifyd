import { motion } from 'framer-motion'

interface Props {
  selectedDomain: string | null
  selectedSubdomain: string | null
  domainColor: string
  onReset: () => void
  onDomainClick: () => void
}

export default function GhostMiniTree({ selectedDomain, selectedSubdomain, domainColor, onReset, onDomainClick }: Props) {
  if (!selectedDomain) return null

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.85, y: -8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.85 }}
      className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-800 bg-[#0d1b2a]/80 backdrop-blur text-xs select-none"
    >
      {/* Root */}
      <button
        onClick={onReset}
        className="flex items-center gap-1 text-slate-500 hover:text-slate-300 transition-colors"
      >
        <svg width="10" height="10" viewBox="0 0 10 10">
          <circle cx="5" cy="5" r="4" fill="none" stroke="#00d4ff" strokeWidth="1.5" />
        </svg>
        All
      </button>

      {/* Arrow */}
      <span className="text-slate-700">›</span>

      {/* Domain */}
      <button
        onClick={selectedSubdomain ? onDomainClick : undefined}
        className="flex items-center gap-1 transition-colors"
        style={{
          color: selectedSubdomain ? domainColor + 'aa' : domainColor,
          cursor: selectedSubdomain ? 'pointer' : 'default',
        }}
      >
        <svg width="8" height="8" viewBox="0 0 8 8">
          <circle cx="4" cy="4" r="3" fill={domainColor} fillOpacity="0.4" stroke={domainColor} strokeWidth="1" />
        </svg>
        {selectedDomain}
      </button>

      {/* Subdomain */}
      {selectedSubdomain && (
        <>
          <span className="text-slate-700">›</span>
          <span className="flex items-center gap-1" style={{ color: domainColor }}>
            <svg width="6" height="6" viewBox="0 0 6 6">
              <circle cx="3" cy="3" r="2.5" fill={domainColor} fillOpacity="0.6" />
            </svg>
            {selectedSubdomain}
          </span>
        </>
      )}
    </motion.div>
  )
}
