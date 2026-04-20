import { motion } from 'framer-motion'

type Status = 'uploading' | 'done' | 'error'

interface Props {
  fileName: string
  status: Status
  detail?: string
  onRemove?: () => void
}

const statusConfig: Record<Status, { color: string; icon: string; label: string }> = {
  uploading: { color: 'text-cyan-400 border-cyan-400/30 bg-cyan-400/10', icon: '⟳', label: 'Processing…' },
  done:      { color: 'text-green-400 border-green-400/30 bg-green-400/10', icon: '✓', label: 'Ready' },
  error:     { color: 'text-red-400 border-red-400/30 bg-red-400/10', icon: '✗', label: 'Error' },
}

export default function FileStatusBadge({ fileName, status, detail, onRemove }: Props) {
  const cfg = statusConfig[status]
  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 10 }}
      className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs ${cfg.color} mb-1`}
    >
      <span
        className={status === 'uploading' ? 'animate-spin inline-block' : ''}
        style={{ fontFamily: 'JetBrains Mono, monospace' }}
      >
        {cfg.icon}
      </span>
      <span className="flex-1 truncate" title={fileName}>{fileName}</span>
      {detail && <span className="opacity-60 shrink-0">{detail}</span>}
      <span className="shrink-0 opacity-60">{cfg.label}</span>
      {onRemove && status !== 'uploading' && (
        <button onClick={onRemove} className="ml-1 opacity-40 hover:opacity-100 transition-opacity">
          ×
        </button>
      )}
    </motion.div>
  )
}
