import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useAppStore } from '../store/appStore'
import { loginUser, registerUser } from '../api/endpoints'

type Panel = 'recruiter' | 'candidate'
type CandidateMode = 'login' | 'register'

export default function Login() {
  const navigate = useNavigate()
  const { setAuth } = useAppStore()

  const [panel, setPanel] = useState<Panel>('recruiter')
  const [candidateMode, setCandidateMode] = useState<CandidateMode>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!username.trim() || !password) return
    setError('')
    setLoading(true)
    try {
      const isRegister = panel === 'candidate' && candidateMode === 'register'
      const res = isRegister
        ? await registerUser(username.trim(), password)
        : await loginUser(username.trim(), password)
      const { access_token, role, username: uname, user_id } = res.data
      setAuth(access_token, { id: user_id, role, username: uname })
      navigate('/', { replace: true })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  const switchPanel = (p: Panel) => {
    setPanel(p)
    setUsername('')
    setPassword('')
    setError('')
  }

  return (
    <div className="min-h-screen bg-[#0a0f1e] flex items-center justify-center px-4 relative overflow-hidden">
      {/* Grid background */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: 'linear-gradient(#00d4ff08 1px, transparent 1px), linear-gradient(90deg, #00d4ff08 1px, transparent 1px)',
          backgroundSize: '60px 60px',
        }}
      />
      <div className="absolute top-1/3 left-1/4 w-96 h-96 rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, #00d4ff08 0%, transparent 70%)' }} />
      <div className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, #f59e0b06 0%, transparent 70%)' }} />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="relative z-10 w-full max-w-md"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <h1
            className="text-4xl font-bold tracking-tight mb-1"
            style={{ color: '#00d4ff', textShadow: '0 0 40px #00d4ff44' }}
          >
            Qualifyd
          </h1>
          <p className="text-slate-500 text-sm">Semantic AI Skill Engine · HackXtreme'26</p>
        </div>

        {/* Card */}
        <div className="rounded-2xl border border-slate-800 overflow-hidden" style={{ background: '#0d1b2a' }}>
          {/* Tab switcher */}
          <div className="flex border-b border-slate-800">
            {(['recruiter', 'candidate'] as Panel[]).map((p) => (
              <button
                key={p}
                onClick={() => switchPanel(p)}
                className="flex-1 py-3.5 text-sm font-medium transition-colors relative"
                style={{ color: panel === p ? (p === 'recruiter' ? '#f59e0b' : '#00d4ff') : '#475569' }}
              >
                {panel === p && (
                  <motion.div
                    layoutId="login-tab-indicator"
                    className="absolute bottom-0 left-0 right-0 h-0.5"
                    style={{ background: p === 'recruiter' ? '#f59e0b' : '#00d4ff' }}
                  />
                )}
                {p === 'recruiter' ? '🏢 Recruiter' : '👤 Candidate'}
              </button>
            ))}
          </div>

          <div className="p-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={panel}
                initial={{ opacity: 0, x: panel === 'recruiter' ? -12 : 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                {/* Recruiter panel */}
                {panel === 'recruiter' && (
                  <div className="mb-4 p-3 rounded-xl border border-amber-400/20 bg-amber-400/5">
                    <p className="text-amber-400/80 text-xs leading-relaxed">
                      Demo credentials: <span className="font-mono font-semibold">Admin</span> / <span className="font-mono font-semibold">admin</span>
                    </p>
                  </div>
                )}

                {/* Candidate mode toggle */}
                {panel === 'candidate' && (
                  <div className="flex items-center gap-1 p-1 rounded-lg mb-5" style={{ background: '#060d18', border: '1px solid #1e293b' }}>
                    {(['login', 'register'] as CandidateMode[]).map((m) => (
                      <button
                        key={m}
                        onClick={() => { setCandidateMode(m); setError('') }}
                        className="flex-1 py-1.5 rounded-md text-xs font-medium transition-colors"
                        style={{
                          background: candidateMode === m ? '#00d4ff18' : 'transparent',
                          color: candidateMode === m ? '#00d4ff' : '#475569',
                          border: candidateMode === m ? '1px solid #00d4ff30' : '1px solid transparent',
                        }}
                      >
                        {m === 'login' ? 'Sign In' : 'Create Account'}
                      </button>
                    ))}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1.5">Username</label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={panel === 'recruiter' ? 'Admin' : 'your username'}
                      autoComplete="username"
                      className="w-full px-3.5 py-2.5 rounded-lg text-sm text-slate-200 outline-none transition-colors"
                      style={{
                        background: '#060d18',
                        border: '1px solid #1e293b',
                      }}
                      onFocus={(e) => { e.target.style.borderColor = panel === 'recruiter' ? '#f59e0b50' : '#00d4ff50' }}
                      onBlur={(e) => { e.target.style.borderColor = '#1e293b' }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1.5">Password</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete={panel === 'candidate' && candidateMode === 'register' ? 'new-password' : 'current-password'}
                      className="w-full px-3.5 py-2.5 rounded-lg text-sm text-slate-200 outline-none transition-colors"
                      style={{
                        background: '#060d18',
                        border: '1px solid #1e293b',
                      }}
                      onFocus={(e) => { e.target.style.borderColor = panel === 'recruiter' ? '#f59e0b50' : '#00d4ff50' }}
                      onBlur={(e) => { e.target.style.borderColor = '#1e293b' }}
                    />
                  </div>

                  <AnimatePresence>
                    {error && (
                      <motion.p
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="text-xs text-red-400 px-1"
                      >
                        {error}
                      </motion.p>
                    )}
                  </AnimatePresence>

                  <button
                    type="submit"
                    disabled={loading || !username.trim() || !password}
                    className="w-full py-2.5 rounded-xl text-sm font-semibold transition-all"
                    style={{
                      background: panel === 'recruiter'
                        ? 'linear-gradient(135deg, #f59e0b18, #f59e0b30)'
                        : 'linear-gradient(135deg, #00d4ff18, #00d4ff30)',
                      border: `1px solid ${panel === 'recruiter' ? '#f59e0b50' : '#00d4ff50'}`,
                      color: panel === 'recruiter' ? '#f59e0b' : '#00d4ff',
                      opacity: loading || !username.trim() || !password ? 0.5 : 1,
                    }}
                  >
                    {loading
                      ? 'Please wait…'
                      : panel === 'recruiter'
                        ? 'Sign In as Recruiter'
                        : candidateMode === 'register'
                          ? 'Create Account'
                          : 'Sign In'
                    }
                  </button>
                </form>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
