import client from './client'

// ── Auth ──────────────────────────────────────────────────────────────────────

export interface AuthResponse {
  access_token: string
  token_type: string
  role: 'recruiter' | 'candidate'
  username: string
  user_id: string
}

export const loginUser = (username: string, password: string) =>
  client.post<AuthResponse>('/auth/login', { username, password })

export const registerUser = (username: string, password: string) =>
  client.post<AuthResponse>('/auth/register', { username, password })

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SkillProfile {
  skill: string
  category: string
  depth_score: number
  depth_reasoning: string
  evidence_quote: string
  is_latent: boolean
  embedding: number[] | null
}

export interface UploadResponse {
  candidate_id: string
  file_name: string
  name: string | null
  word_count: number
  char_count: number
  sections: string[]
  message: string
}

export interface ExtractResponse {
  candidate_id: string
  name: string | null
  skill_count: number
  explicit_count: number
  latent_count: number
  top_skills: string[]
  categories: string[]
  message: string
}

export interface CandidateProfileResponse {
  candidate_id: string
  name: string | null
  file_name: string
  skill_profile: SkillProfile[]
  explicit_count: number
  latent_count: number
  top_categories: string[]
}

export interface TreeNode {
  name: string
  candidate_count: number
  avg_depth: number
  candidate_ids: string[]
  color: string
  children: TreeNode[]
}

export interface CandidateSummary {
  candidate_id: string
  name: string | null
  depth_score: number
  top_skills: string[]
  avg_depth: number
}

export interface MatchReport {
  candidate_id: string
  candidate_name: string | null
  jd_id: string
  jd_title: string | null
  overall_score: number
  github_enriched: boolean
  core_strengths: SkillProfile[]
  transferable_skills: SkillProfile[]
  critical_gaps: string[]
  requirement_matches: RequirementMatch[]
  feedback: string | null
  interview_questions: string[]
  learning_paths: string[]
}

export interface ResolverResult {
  capability: string
  score: number
  verdict: string
  evidence: string[]
  gaps: string[]
}

export interface GapAction {
  gap: string
  action: string
}

export interface ResumeSuggestion {
  gap: string
  phrase: string
}

export interface RequirementMatch {
  requirement: string
  matched_skill: string | null
  match_score: number
  category: 'core' | 'transferable' | 'gap'
  score_contribution: number
}

export interface FeedbackResponse {
  feedback: string
  interview_questions: string[]
  learning_paths: string[]
  gap_roadmap: GapAction[]
  resume_suggestions: ResumeSuggestion[]
}

// ── Health ───────────────────────────────────────────────────────────────────

export const healthCheck = () =>
  client.get<{ status: string; service: string }>('/health')

// ── Upload ───────────────────────────────────────────────────────────────────

export const uploadResumes = (files: File[]) => {
  const form = new FormData()
  files.forEach((f) => form.append('files', f))
  return client.post<UploadResponse[]>('/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}

// ── Extract ──────────────────────────────────────────────────────────────────

export const extractSkills = (candidate_id: string) =>
  client.post<ExtractResponse>('/extract', { candidate_id })

export const getCandidateProfile = (candidate_id: string) =>
  client.get<CandidateProfileResponse>(`/extract/${candidate_id}`)

export const batchExtract = (candidate_ids?: string[]) =>
  client.post('/extract/batch', { candidate_ids }, { timeout: 300000 }) // 5 min — extraction is slow

// ── Explore ──────────────────────────────────────────────────────────────────

export const getSkillTree = () =>
  client.get<TreeNode>('/explore/tree')

export const getDomainCandidates = (domain: string) =>
  client.get<CandidateSummary[]>(`/explore/domain/${encodeURIComponent(domain)}/candidates`)

export const getCandidatesBySubdomain = (subdomain: string) =>
  client.get<CandidateSummary[]>(`/explore/candidates/${encodeURIComponent(subdomain)}`)

// ── Match ────────────────────────────────────────────────────────────────────

export const matchJDToCandidates = (
  jd_text: string,
  jd_title?: string,
  candidate_ids?: string[],
  discovery_mode = false,
) => client.post<MatchReport[]>('/match', { jd_text, jd_title, candidate_ids, discovery_mode }, { timeout: 300000 })

export const matchCandidateToJDs = (
  candidate_id: string,
  jd_texts: string[],
  discovery_mode = false,
) => client.post<MatchReport[]>('/match/candidate', { candidate_id, jd_texts, discovery_mode })

// ── Resolve ──────────────────────────────────────────────────────────────────

export const resolveCapability = (candidate_id: string, query: string) =>
  client.post<ResolverResult>('/resolve', { candidate_id, query })

// ── Anonymize ─────────────────────────────────────────────────────────────────

export const anonymizeCandidate = (candidate_id: string) =>
  client.post('/anonymize', { candidate_id })

// ── Feedback ──────────────────────────────────────────────────────────────────

export const generateFeedback = (jd_title: string | null, gaps: string[]) =>
  client.post<FeedbackResponse>('/feedback', { jd_title, gaps })

export const exportMatchReportPDF = (payload: {
  candidate_name: string | null
  jd_title: string | null
  overall_score: number
  core_strengths: object[]
  transferable_skills: object[]
  critical_gaps: string[]
  feedback: string | null
  interview_questions: string[]
  learning_paths: string[]
  gap_roadmap: GapAction[]
}) =>
  client.post('/feedback/pdf', payload, { responseType: 'blob' })
