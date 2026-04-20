import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useAppStore } from '../store/appStore'
import {
  getCandidateProfile,
  batchExtract,
  getSkillTree,
  getDomainCandidates,
  getCandidatesBySubdomain,
} from '../api/endpoints'
import type { CandidateProfileResponse, CandidateSummary, TreeNode } from '../api/endpoints'
import CandidateCard from '../components/Candidate/CandidateCard'
import SkillTree from '../components/SkillTree/SkillTree'
import GhostMiniTree from '../components/SkillTree/GhostMiniTree'

const DOMAIN_COLORS: Record<string, string> = {
  Backend: '#00d4ff', Frontend: '#a78bfa', 'Data/AI': '#f59e0b',
  DevOps: '#22c55e', Cloud: '#38bdf8', Security: '#ef4444',
  Leadership: '#fb923c', Management: '#fb923c', Database: '#34d399',
  Mobile: '#e879f9', Domain: '#94a3b8', Language: '#c084fc',
  Certification: '#fbbf24', Other: '#64748b',
}

export default function Explore() {
  const navigate = useNavigate()
  const {
    uploadedCandidates,
    selectedDomain, setSelectedDomain,
    selectedSubdomain, setSelectedSubdomain,
  } = useAppStore()

  const [profiles, setProfiles] = useState<CandidateProfileResponse[]>([])
  const [treeData, setTreeData] = useState<TreeNode | null>(null)
  const [drillCandidates, setDrillCandidates] = useState<CandidateSummary[] | null>(null)
  const [isExtracting, setIsExtracting] = useState(false)
  const [isLoadingTree, setIsLoadingTree] = useState(false)
  const [isLoadingCards, setIsLoadingCards] = useState(false)
  const [extractDone, setExtractDone] = useState(false)
  const [extractWarning, setExtractWarning] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [heatmapMode, setHeatmapMode] = useState(false)
  const [similarTo, setSimilarTo] = useState<string | null>(null)

  useEffect(() => {
    if (uploadedCandidates.length === 0) { navigate('/'); return }
    loadProfiles()
    loadTree()
  }, [])

  async function loadProfiles() {
    const loaded: CandidateProfileResponse[] = []
    for (const c of uploadedCandidates) {
      try {
        const res = await getCandidateProfile(c.candidate_id)
        loaded.push(res.data)
      } catch { /* skip */ }
    }
    setProfiles(loaded)
  }

  async function loadTree() {
    setIsLoadingTree(true)
    try {
      const res = await getSkillTree()
      setTreeData(res.data)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load skill tree')
    } finally {
      setIsLoadingTree(false)
    }
  }

  async function runExtraction() {
    setIsExtracting(true)
    setError(null)
    setExtractWarning(null)
    const unprocessedIds = profiles.filter(p => p.skill_profile.length === 0).map(p => p.candidate_id)
    try {
      await batchExtract(unprocessedIds.length > 0 ? unprocessedIds : undefined)
    } catch (e: unknown) {
      // Timeout or network error — backend may have still completed extraction,
      // so we fall through to reload profiles anyway
      const msg = e instanceof Error ? e.message : 'Extraction request failed'
      if (!msg.includes('timeout')) {
        setError(msg)
      }
    } finally {
      // Always reload — backend may have finished even if the HTTP request timed out
      await loadProfiles()
      await loadTree()
      setExtractDone(true)
      setIsExtracting(false)

      // Warn if any resumes still have 0 skills
      setProfiles(prev => {
        const stillEmpty = prev.filter(p => p.skill_profile.length === 0).length
        if (stillEmpty > 0) {
          setExtractWarning(
            `${stillEmpty} resume${stillEmpty > 1 ? 's' : ''} returned 0 skills — Groq may have been rate-limited. Wait 60s and try again.`
          )
        }
        return prev
      })
    }
  }

  async function handleDomainSelect(domain: string) {
    setSelectedDomain(domain)
    setSelectedSubdomain(null)
    setIsLoadingCards(true)
    setDrillCandidates(null)
    try {
      const res = await getDomainCandidates(domain)
      setDrillCandidates(res.data)
    } catch {
      setDrillCandidates([])
    } finally {
      setIsLoadingCards(false)
    }
  }

  async function handleSubdomainSelect(subdomain: string) {
    setSelectedSubdomain(subdomain)
    setIsLoadingCards(true)
    setDrillCandidates(null)
    try {
      const res = await getCandidatesBySubdomain(subdomain)
      setDrillCandidates(res.data)
    } catch {
      setDrillCandidates([])
    } finally {
      setIsLoadingCards(false)
    }
  }

  function handleReset() {
    setSelectedDomain(null)
    setSelectedSubdomain(null)
    setDrillCandidates(null)
  }

  function handleFindSimilar(candidateId: string) {
    setSimilarTo(candidateId)
    setSelectedDomain(null)
    setSelectedSubdomain(null)
    setDrillCandidates(null)
  }

  function clearSimilar() {
    setSimilarTo(null)
  }

  // Compute domains shared by the "similar to" candidate
  const similarProfile = similarTo ? profiles.find(p => p.candidate_id === similarTo) : null
  const similarDomains: string[] = similarProfile ? similarProfile.top_categories : []

  const hasUnprocessed = profiles.some(p => p.skill_profile.length === 0)
  const unprocessedCount = profiles.filter(p => p.skill_profile.length === 0).length
  const domainColor = selectedDomain ? (DOMAIN_COLORS[selectedDomain] ?? '#64748b') : '#64748b'

  // Candidates to show in the card grid
  const baseCardProfiles: CandidateProfileResponse[] = drillCandidates
    ? drillCandidates.map(s => {
        const full = profiles.find(p => p.candidate_id === s.candidate_id)
        return full ?? {
          candidate_id: s.candidate_id,
          name: s.name,
          file_name: s.candidate_id,
          skill_profile: [],
          explicit_count: 0,
          latent_count: 0,
          top_categories: [],
        }
      })
    : [...profiles].sort((a, b) => {
        const avgA = a.skill_profile.reduce((s, x) => s + x.depth_score, 0) / (a.skill_profile.length || 1)
        const avgB = b.skill_profile.reduce((s, x) => s + x.depth_score, 0) / (b.skill_profile.length || 1)
        return avgB - avgA
      })

  // When "Find Similar" is active, filter and sort by domain overlap
  const cardProfiles: CandidateProfileResponse[] = similarTo && similarDomains.length > 0
    ? baseCardProfiles
        .filter(p => p.candidate_id !== similarTo && p.top_categories.some(c => similarDomains.includes(c)))
        .sort((a, b) => {
          const aOverlap = a.top_categories.filter(c => similarDomains.includes(c)).length
          const bOverlap = b.top_categories.filter(c => similarDomains.includes(c)).length
          return bOverlap - aOverlap
        })
    : baseCardProfiles

  return (
    <div className="min-h-screen bg-[#0a0f1e] text-slate-200 flex flex-col">

      {/* Top bar */}
      <div className="sticky top-0 z-20 border-b border-slate-800 bg-[#0a0f1e]/95 backdrop-blur px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/')} className="text-slate-500 hover:text-slate-300 text-sm transition-colors">
            ← Back
          </button>
          <span className="text-slate-700">|</span>
          <span className="text-cyan-400 font-semibold text-sm">Explore Mode</span>
          <span className="text-xs text-slate-500">{uploadedCandidates.length} candidate{uploadedCandidates.length !== 1 ? 's' : ''}</span>
        </div>

        {/* Ghost mini tree breadcrumb */}
        <AnimatePresence>
          {selectedDomain && (
            <GhostMiniTree
              selectedDomain={selectedDomain}
              selectedSubdomain={selectedSubdomain}
              domainColor={domainColor}
              onReset={handleReset}
              onDomainClick={() => { setSelectedSubdomain(null); handleDomainSelect(selectedDomain) }}
            />
          )}
        </AnimatePresence>

        <div className="flex items-center gap-3">
          {hasUnprocessed && !isExtracting && (
            <button onClick={runExtraction}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold transition-all"
              style={{ background: '#00d4ff18', border: '1px solid #00d4ff44', color: '#00d4ff' }}
            >
              Extract {unprocessedCount} resume{unprocessedCount > 1 ? 's' : ''}
            </button>
          )}
          {isExtracting && (
            <div className="flex items-center gap-2 text-xs text-cyan-400">
              <div className="w-3.5 h-3.5 border border-cyan-400 border-t-transparent rounded-full animate-spin" />
              Extracting via Groq…
            </div>
          )}
          <AnimatePresence>
            {extractDone && !isExtracting && (
              <motion.span
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ type: 'spring', damping: 14, stiffness: 280 }}
                className="text-xs text-green-400"
              >
                ✓ Done
              </motion.span>
            )}
          </AnimatePresence>
          <button
            onClick={() => setHeatmapMode(v => !v)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
            style={{
              color: heatmapMode ? '#f59e0b' : '#475569',
              border: `1px solid ${heatmapMode ? '#f59e0b44' : '#334155'}`,
              background: heatmapMode ? '#f59e0b0a' : 'transparent',
            }}
          >
            ⬡ Heatmap
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mx-6 mt-4 px-4 py-3 rounded-xl border border-red-400/20 bg-red-400/5 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Rate limit warning */}
      {extractWarning && (
        <div className="mx-6 mt-4 px-4 py-3 rounded-xl border border-amber-400/20 bg-amber-400/5 text-amber-400 text-sm flex items-start gap-2">
          <span className="shrink-0">⚠</span>
          <span>{extractWarning}</span>
          <button onClick={() => setExtractWarning(null)} className="ml-auto shrink-0 text-amber-600 hover:text-amber-400">×</button>
        </div>
      )}

      {/* Main layout: tree top, cards bottom */}
      <div className="flex-1 flex flex-col">

        {/* Skill Tree canvas */}
        <div className="relative" style={{ height: 'clamp(300px, 40vh, 480px)' }}>
          {/* subtle radial grid */}
          <div className="absolute inset-0 pointer-events-none"
            style={{
              background: 'radial-gradient(ellipse at center, #00d4ff05 0%, transparent 70%)',
            }}
          />

          {isLoadingTree ? (
            <div className="flex items-center justify-center h-full">
              <div className="flex flex-col items-center gap-3">
                <div className="w-8 h-8 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
                <p className="text-slate-500 text-sm">Building skill tree…</p>
              </div>
            </div>
          ) : treeData && treeData.children.length > 0 ? (
            <SkillTree
              data={treeData}
              selectedDomain={selectedDomain}
              onDomainSelect={handleDomainSelect}
              onSubdomainSelect={handleSubdomainSelect}
              onReset={handleReset}
              colorMode={heatmapMode ? 'heatmap' : 'domain'}
              highlightDomains={similarDomains.length > 0 ? similarDomains : undefined}
            />
          ) : (
            <div className="flex items-center justify-center h-full flex-col gap-3">
              <div className="text-4xl opacity-30">🌳</div>
              <p className="text-slate-600 text-sm">No skill data yet — extract skills first</p>
            </div>
          )}

          {/* Drill-down label overlay */}
          <AnimatePresence>
            {selectedDomain && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="absolute bottom-4 left-1/2 -translate-x-1/2 text-xs text-slate-500 pointer-events-none"
              >
                {selectedSubdomain
                  ? `Showing candidates with "${selectedSubdomain}"`
                  : `Showing "${selectedDomain}" domain · click a skill node to drill down`
                }
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Divider */}
        <div className="border-t border-slate-800 mx-6" />

        {/* Candidate cards */}
        <div className="px-6 py-6 flex-1">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-slate-400 text-xs font-medium uppercase tracking-widest">
              {similarTo
                ? `Similar to ${similarProfile?.name ?? similarTo} · ${cardProfiles.length}`
                : selectedSubdomain
                  ? `${selectedSubdomain} · ${drillCandidates?.length ?? 0} candidate${(drillCandidates?.length ?? 0) !== 1 ? 's' : ''}`
                  : selectedDomain
                    ? `${selectedDomain} · ${drillCandidates?.length ?? 0} candidate${(drillCandidates?.length ?? 0) !== 1 ? 's' : ''}`
                    : `All Candidates · ${profiles.length}`
              }
            </h2>
            <div className="flex items-center gap-3">
              {similarTo && (
                <AnimatePresence>
                  <motion.button
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={clearSimilar}
                    className="text-xs text-cyan-500 hover:text-cyan-300 transition-colors flex items-center gap-1"
                  >
                    × Clear similarity
                  </motion.button>
                </AnimatePresence>
              )}
              {(selectedDomain || selectedSubdomain) && !similarTo && (
                <button onClick={handleReset} className="text-xs text-slate-600 hover:text-slate-400 transition-colors">
                  × Clear filter
                </button>
              )}
            </div>
          </div>

          {isLoadingCards ? (
            <div className="flex justify-center py-8">
              <div className="w-6 h-6 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              <AnimatePresence mode="popLayout">
                {cardProfiles.map((p, i) => (
                  <motion.div
                    key={p.candidate_id}
                    layout
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ delay: i * 0.04 }}
                  >
                    <CandidateCard
                      profile={p}
                      rank={i + 1}
                      onFindSimilar={() => handleFindSimilar(p.candidate_id)}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
              {cardProfiles.length === 0 && !isLoadingCards && (
                <div className="col-span-3 text-center py-12 text-slate-600 text-sm">
                  No candidates found for this filter.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
