import { create } from 'zustand'
import type { UploadResponse, MatchReport, TreeNode, ResolverResult } from '../api/endpoints'

type AppMode = 'explore' | 'match'

interface CurrentUser {
  id: string
  role: 'recruiter' | 'candidate'
  username: string
}

interface AppState {
  // Auth
  authToken: string | null
  currentUser: CurrentUser | null
  setAuth: (token: string, user: CurrentUser) => void
  logout: () => void

  // Mode
  mode: AppMode
  setMode: (mode: AppMode) => void

  // Uploads
  uploadedCandidates: UploadResponse[]
  addCandidates: (candidates: UploadResponse[]) => void
  clearCandidates: () => void

  // JD
  jdText: string
  jdTitle: string
  setJD: (text: string, title?: string) => void
  clearJD: () => void

  // Match results
  matchReports: MatchReport[]
  setMatchReports: (reports: MatchReport[]) => void

  // Skill tree
  skillTree: TreeNode | null
  setSkillTree: (tree: TreeNode) => void

  // Active candidate (for detail view / resolver)
  activeCandidateId: string | null
  setActiveCandidateId: (id: string | null) => void

  // Explore drill-down state
  selectedDomain: string | null
  selectedSubdomain: string | null
  setSelectedDomain: (d: string | null) => void
  setSelectedSubdomain: (s: string | null) => void

  // Resolver history
  resolverHistory: { query: string; result: ResolverResult; candidateId: string }[]
  addResolverEntry: (entry: { query: string; result: ResolverResult; candidateId: string }) => void
  clearResolverHistory: () => void

  // Privacy / anonymization
  privacyMode: boolean
  setPrivacyMode: (v: boolean) => void
  anonymizedCandidateIds: Set<string>
  markAnonymized: (id: string) => void

  // User role (recruiter sees full tool; candidate sees personal match flow only)
  userRole: 'recruiter' | 'candidate'
  setUserRole: (role: 'recruiter' | 'candidate') => void

  // Candidate mode: JD texts the candidate wants to match against (split by ---)
  candidateJdTexts: string[]
  setCandidateJdTexts: (texts: string[]) => void

  // Backend status
  backendConnected: boolean
  setBackendConnected: (v: boolean) => void

  // Loading states
  isUploading: boolean
  setIsUploading: (v: boolean) => void
  isMatching: boolean
  setIsMatching: (v: boolean) => void
}

export const useAppStore = create<AppState>((set) => ({
  authToken: null,
  currentUser: null,
  setAuth: (token, user) => set({ authToken: token, currentUser: user, userRole: user.role }),
  logout: () => set({
    authToken: null,
    currentUser: null,
    uploadedCandidates: [],
    matchReports: [],
    skillTree: null,
    jdText: '',
    jdTitle: '',
    mode: 'explore',
  }),

  mode: 'explore',
  setMode: (mode) => set({ mode }),

  uploadedCandidates: [],
  addCandidates: (candidates) =>
    set((s) => ({ uploadedCandidates: [...s.uploadedCandidates, ...candidates] })),
  clearCandidates: () => set({ uploadedCandidates: [] }),

  jdText: '',
  jdTitle: '',
  setJD: (text, title = '') => {
    set({ jdText: text, jdTitle: title })
    // Auto-switch mode based on JD presence
    set({ mode: text.trim().length > 20 ? 'match' : 'explore' })
  },
  clearJD: () => set({ jdText: '', jdTitle: '', mode: 'explore' }),

  matchReports: [],
  setMatchReports: (reports) => set({ matchReports: reports }),

  skillTree: null,
  setSkillTree: (tree) => set({ skillTree: tree }),

  activeCandidateId: null,
  setActiveCandidateId: (id) => set({ activeCandidateId: id }),

  selectedDomain: null,
  selectedSubdomain: null,
  setSelectedDomain: (d) => set({ selectedDomain: d, selectedSubdomain: null }),
  setSelectedSubdomain: (s) => set({ selectedSubdomain: s }),

  resolverHistory: [],
  addResolverEntry: (entry) =>
    set((s) => ({ resolverHistory: [entry, ...s.resolverHistory].slice(0, 20) })),
  clearResolverHistory: () => set({ resolverHistory: [] }),

  privacyMode: false,
  setPrivacyMode: (v) => set({ privacyMode: v }),
  anonymizedCandidateIds: new Set(),
  markAnonymized: (id) =>
    set((s) => ({ anonymizedCandidateIds: new Set([...s.anonymizedCandidateIds, id]) })),

  userRole: 'recruiter',
  setUserRole: (role) => set({ userRole: role }),

  candidateJdTexts: [],
  setCandidateJdTexts: (texts) => set({ candidateJdTexts: texts }),

  backendConnected: false,
  setBackendConnected: (v) => set({ backendConnected: v }),

  isUploading: false,
  setIsUploading: (v) => set({ isUploading: v }),
  isMatching: false,
  setIsMatching: (v) => set({ isMatching: v }),
}))
