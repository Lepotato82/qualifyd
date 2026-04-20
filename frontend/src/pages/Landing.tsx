import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useAppStore } from '../store/appStore'
import { healthCheck } from '../api/endpoints'
import UploadZone from '../components/Upload/UploadZone'

function LogoutButton() {
  const { logout, currentUser } = useAppStore()
  const navigate = useNavigate()
  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs text-slate-600">
        {currentUser?.role === 'recruiter' ? '🏢' : '👤'} {currentUser?.username}
      </span>
      <button
        onClick={handleLogout}
        className="text-xs px-3 py-1 rounded-lg border border-slate-700 text-slate-500 hover:text-slate-300 hover:border-slate-500 transition-colors"
      >
        Sign out
      </button>
    </div>
  )
}

export default function Landing() {
  const navigate = useNavigate()
  const {
    backendConnected, setBackendConnected,
    jdText, setJD,
    uploadedCandidates,
    mode,
    userRole,
    setCandidateJdTexts,
    isUploading,
    privacyMode,
  } = useAppStore()

  // Local state for the multi-JD textarea (candidate mode)
  const [candidateRawJds, setCandidateRawJds] = useState('')

  useEffect(() => {
    healthCheck()
      .then(() => setBackendConnected(true))
      .catch(() => setBackendConnected(false))
  }, [setBackendConnected])

  const isCandidate = userRole === 'candidate'

  const canProceed = isCandidate
    ? uploadedCandidates.length > 0 && candidateRawJds.trim().length > 20 && !isUploading
    : uploadedCandidates.length > 0 && !isUploading

  const handleProceed = () => {
    if (isCandidate) {
      const parsed = candidateRawJds
        .split('---')
        .map(s => s.trim())
        .filter(s => s.length > 20)
      setCandidateJdTexts(parsed.length > 0 ? parsed : [candidateRawJds.trim()])
      navigate('/match')
    } else {
      navigate(mode === 'match' ? '/match' : '/explore')
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0f1e] flex flex-col items-center justify-center px-6 py-12 relative overflow-hidden">

      {/* Grid background */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: 'linear-gradient(#00d4ff08 1px, transparent 1px), linear-gradient(90deg, #00d4ff08 1px, transparent 1px)',
          backgroundSize: '60px 60px',
        }}
      />

      {/* Glow orbs */}
      <div className="absolute top-1/3 left-1/4 w-96 h-96 rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, #00d4ff08 0%, transparent 70%)' }} />
      <div className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, #f59e0b06 0%, transparent 70%)' }} />

      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="text-center mb-8 relative z-10"
      >
        <div className="flex items-center justify-center gap-3 mb-3">
          <h1
            className="text-5xl font-bold tracking-tight"
            style={{ color: '#00d4ff', fontFamily: 'Inter, sans-serif', textShadow: '0 0 40px #00d4ff44' }}
          >
            Qualifyd
          </h1>
        </div>
        <p className="text-slate-400 text-base mb-4">
          Semantic AI Skill Engine &nbsp;·&nbsp; HackXtreme'26
        </p>

        {/* Status pill */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs"
          style={{
            borderColor: backendConnected ? '#22c55e33' : '#ef444433',
            background: backendConnected ? '#22c55e0a' : '#ef44440a',
            color: backendConnected ? '#22c55e' : '#ef4444',
          }}
        >
          <div className="w-1.5 h-1.5 rounded-full"
            style={{
              background: backendConnected ? '#22c55e' : '#ef4444',
              boxShadow: backendConnected ? '0 0 6px #22c55e' : '0 0 6px #ef4444',
            }}
          />
          {backendConnected ? 'Backend Connected' : 'Backend Offline — start uvicorn'}
        </div>
      </motion.header>

      {/* Role badge + logout */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="flex items-center gap-3 mb-6 relative z-10"
      >
        <span
          className="text-xs px-3 py-1 rounded-full font-medium"
          style={{
            background: isCandidate ? '#00d4ff10' : '#f59e0b10',
            border: `1px solid ${isCandidate ? '#00d4ff30' : '#f59e0b30'}`,
            color: isCandidate ? '#00d4ff' : '#f59e0b',
          }}
        >
          {isCandidate ? '👤 Candidate' : '🏢 Recruiter'}
        </span>
        <LogoutButton />
      </motion.div>

      {/* Role description */}
      <motion.p
        key={userRole}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="text-slate-600 text-xs mb-5 relative z-10 text-center"
      >
        {isCandidate
          ? 'Upload your resume · paste job descriptions · see how well you fit each role'
          : 'Upload candidate resumes · paste a JD · rank and compare the talent pool'
        }
      </motion.p>

      {/* Main panels */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.15 }}
        className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-2 gap-5 relative z-10"
      >
        {/* Upload panel */}
        <div className="rounded-2xl border border-slate-800 bg-[#0d1b2a] overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
            <span className="text-slate-200 text-sm font-medium">
              {isCandidate ? 'Your Resume' : 'Resumes'}
            </span>
            <div className="flex items-center gap-2">
              {isCandidate && (
                <span className="text-xs text-slate-600">1 file</span>
              )}
              {uploadedCandidates.length > 0 && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-cyan-400/10 text-cyan-400 border border-cyan-400/20">
                  {uploadedCandidates.length} loaded
                </span>
              )}
            </div>
          </div>
          <div className="p-4 flex-1">
            <UploadZone />
          </div>
          {isCandidate && uploadedCandidates.length > 1 && (
            <p className="px-4 pb-3 text-xs text-amber-400/70">
              Only your first uploaded resume will be used in candidate mode.
            </p>
          )}
        </div>

        {/* JD panel */}
        <div className="rounded-2xl border border-slate-800 bg-[#0d1b2a] overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
            <span className="text-slate-200 text-sm font-medium">
              {isCandidate ? 'Job Descriptions' : 'Job Description'}
            </span>
            <AnimatePresence mode="wait">
              {isCandidate ? (
                <motion.span
                  key="candidate-hint"
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-xs px-2 py-0.5 rounded-full bg-cyan-400/10 text-cyan-400 border border-cyan-400/20"
                >
                  separate with ---
                </motion.span>
              ) : (
                jdText.trim().length > 20 && (
                  <motion.span
                    key="recruiter-active"
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-xs px-2 py-0.5 rounded-full bg-amber-400/10 text-amber-400 border border-amber-400/20"
                  >
                    Match Mode active
                  </motion.span>
                )
              )}
            </AnimatePresence>
          </div>

          <AnimatePresence mode="wait">
            {isCandidate ? (
              <motion.textarea
                key="candidate-jd"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                value={candidateRawJds}
                onChange={(e) => setCandidateRawJds(e.target.value)}
                placeholder={
                  'Paste a Job Description here…\n\nTo compare against multiple JDs, separate them with:\n---'
                }
                className="flex-1 bg-transparent text-slate-300 text-sm p-5 resize-none outline-none placeholder-slate-700 leading-relaxed"
                style={{ minHeight: '260px', fontFamily: 'Inter, sans-serif' }}
              />
            ) : (
              <motion.textarea
                key="recruiter-jd"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                value={jdText}
                onChange={(e) => setJD(e.target.value)}
                placeholder={
                  'Paste a Job Description to activate Match Mode…\n\nOr leave empty to explore the talent pool.'
                }
                className="flex-1 bg-transparent text-slate-300 text-sm p-5 resize-none outline-none placeholder-slate-700 leading-relaxed"
                style={{ minHeight: '260px', fontFamily: 'Inter, sans-serif' }}
              />
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Mode hint */}
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        className="mt-5 text-xs relative z-10"
        style={{ color: isUploading && privacyMode ? '#f59e0b' : '#475569' }}
      >
        {isUploading && privacyMode
          ? '⟳ Anonymizing locally via Ollama — please wait…'
          : isUploading
            ? 'Parsing resumes…'
            : isCandidate
              ? uploadedCandidates.length === 0
                ? 'Upload your resume to begin'
                : candidateRawJds.trim().length > 20
                  ? `Resume ready · ${candidateRawJds.split('---').filter(s => s.trim().length > 20).length} JD${candidateRawJds.split('---').filter(s => s.trim().length > 20).length !== 1 ? 's' : ''} to match against`
                  : 'Paste job descriptions on the right'
              : uploadedCandidates.length === 0
                ? 'Upload resumes to begin'
                : jdText.trim().length > 20
                  ? 'JD detected — will run semantic matching'
                  : 'No JD — will open Skill Tree explorer'
        }
      </motion.p>

      {/* CTA */}
      <AnimatePresence>
        {canProceed && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-6 relative z-10"
          >
            <motion.button
              onClick={handleProceed}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              className="group px-8 py-3 rounded-xl text-sm font-semibold"
              style={{
                background: 'linear-gradient(135deg, #00d4ff18, #00d4ff30)',
                border: '1px solid #00d4ff50',
                color: '#00d4ff',
                boxShadow: '0 0 24px #00d4ff18',
              }}
            >
              {isCandidate
                ? `Find Best-Fit Roles →`
                : mode === 'match'
                  ? `Run Semantic Match on ${uploadedCandidates.length} candidate${uploadedCandidates.length !== 1 ? 's' : ''} →`
                  : `Explore ${uploadedCandidates.length} candidate${uploadedCandidates.length > 1 ? 's' : ''} →`
              }
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
