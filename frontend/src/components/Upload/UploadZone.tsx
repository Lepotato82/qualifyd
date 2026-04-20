import { useCallback, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import FileStatusBadge from './FileStatusBadge'
import { uploadResumes, anonymizeCandidate } from '../../api/endpoints'
import { useAppStore } from '../../store/appStore'

type FileEntry = {
  name: string
  status: 'uploading' | 'done' | 'error'
  detail?: string
  candidateId?: string
  anonymizeFailed?: boolean
}

export default function UploadZone() {
  const [dragOver, setDragOver] = useState(false)
  const [files, setFiles] = useState<FileEntry[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { addCandidates, isUploading, setIsUploading, privacyMode, setPrivacyMode, markAnonymized } =
    useAppStore()

  const updateFile = (name: string, patch: Partial<FileEntry>) =>
    setFiles((prev) => prev.map((f) => (f.name === name ? { ...f, ...patch } : f)))

  const handleFiles = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return

      const accepted = Array.from(fileList).filter(
        (f) => f.name.endsWith('.pdf') || f.name.endsWith('.docx')
      )
      if (accepted.length === 0) return

      // Add all files as "uploading" immediately
      setFiles((prev) => [
        ...prev,
        ...accepted.map((f) => ({ name: f.name, status: 'uploading' as const })),
      ])
      setIsUploading(true)

      try {
        const res = await uploadResumes(accepted)
        addCandidates(res.data)

        // Mark all as done initially
        for (const r of res.data) {
          updateFile(r.file_name, {
            status: 'done',
            detail: `${r.word_count.toLocaleString()} words`,
            candidateId: r.candidate_id,
          })
        }

        // If privacy mode is on, anonymize each candidate locally before extraction
        if (privacyMode) {
          for (const r of res.data) {
            try {
              await anonymizeCandidate(r.candidate_id)
              markAnonymized(r.candidate_id)
              updateFile(r.file_name, {
                detail: `${r.word_count.toLocaleString()} words · anonymized`,
                anonymizeFailed: false,
              })
            } catch (anonErr: unknown) {
              const detail = (anonErr as { response?: { data?: { detail?: string } } })?.response?.data?.detail
              const errMsg = detail || (anonErr instanceof Error ? anonErr.message : 'Ollama unavailable')
              updateFile(r.file_name, {
                detail: `${r.word_count.toLocaleString()} words`,
                anonymizeFailed: true,
                status: 'error',
              })
              console.error('[UploadZone] anonymize failed:', errMsg)
            }
          }
        }
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Upload failed'
        accepted.forEach((f) => updateFile(f.name, { status: 'error', detail: msg }))
      } finally {
        setIsUploading(false)
      }
    },
    [addCandidates, setIsUploading, privacyMode, markAnonymized]
  )

  const removeFile = (name: string) =>
    setFiles((prev) => prev.filter((f) => f.name !== name))

  return (
    <div className="flex flex-col gap-3">
      {/* Drop zone */}
      <div
        onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files) }}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onClick={() => fileInputRef.current?.click()}
        className={`
          relative flex flex-col items-center justify-center min-h-48 rounded-2xl border-2 border-dashed
          cursor-pointer transition-all duration-300 select-none
          ${dragOver
            ? 'border-cyan-400 bg-cyan-400/10 scale-[1.01]'
            : 'border-slate-700 bg-[#0d1b2a] hover:border-slate-600 hover:bg-[#0f2035]'
          }
        `}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.docx"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <AnimatePresence mode="wait">
          {isUploading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-3"
            >
              <div className="w-7 h-7 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
              <span className="text-slate-400 text-sm">
                {privacyMode ? 'Uploading & anonymizing locally…' : 'Parsing resumes…'}
              </span>
            </motion.div>
          ) : (
            <motion.div
              key="idle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-2 pointer-events-none"
            >
              <div className="text-3xl mb-1">📄</div>
              <p className="text-slate-300 font-medium text-sm">
                {dragOver ? 'Drop to upload' : 'Drop resumes here'}
              </p>
              <p className="text-slate-600 text-xs">PDF or DOCX · Multiple files supported</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Privacy mode toggle */}
      <div className="flex items-center justify-between px-1">
        <label className="flex items-center gap-2 cursor-pointer select-none group">
          <div
            onClick={() => setPrivacyMode(!privacyMode)}
            className={`relative w-9 h-5 rounded-full transition-colors duration-200 ${
              privacyMode ? 'bg-cyan-500' : 'bg-slate-700'
            }`}
          >
            <div
              className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${
                privacyMode ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </div>
          <span className="text-xs text-slate-400 group-hover:text-slate-300 transition-colors">
            Anonymize uploads
          </span>
        </label>
        <AnimatePresence>
          {privacyMode && (
            <motion.span
              initial={{ opacity: 0, x: 6 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 6 }}
              className="text-xs font-medium px-2 py-0.5 rounded"
              style={{ background: '#00d4ff15', color: '#00d4ff', border: '1px solid #00d4ff30' }}
            >
              Privacy Mode · Local Only
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* File list */}
      <AnimatePresence>
        {files.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            {files.map((f) => (
              <FileStatusBadge
                key={f.name}
                fileName={f.name}
                status={f.status}
                detail={f.detail}
                onRemove={() => removeFile(f.name)}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Anonymization failure warning */}
      <AnimatePresence>
        {files.some(f => f.anonymizeFailed) && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl text-xs"
            style={{
              background: '#f59e0b0a',
              border: '1px solid #f59e0b30',
              color: '#f59e0b',
            }}
          >
            <span className="shrink-0 mt-0.5">⚠</span>
            <div>
              <p className="font-semibold mb-0.5">Anonymization failed — Ollama not running</p>
              <p className="text-amber-500/70">
                Resume was uploaded without PII removal. Start Ollama locally and re-upload, or disable Privacy Mode if anonymization is not required.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
