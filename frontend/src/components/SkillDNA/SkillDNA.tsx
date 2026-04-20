import { useMemo } from 'react'
import type { MatchReport, SkillProfile } from '../../api/endpoints'

interface Props {
  report: MatchReport
  size?: number
}

const AXES = [
  'Technical\nDepth',
  'Breadth',
  'Leadership',
  'Domain\nExpertise',
  'Certifications',
  'Growth\nTrajectory',
]

const LEADERSHIP_KEYWORDS = ['lead', 'manag', 'mentor', 'team', 'architect', 'direct', 'head', 'principal', 'staff', 'vp', 'cto', 'founder']
const CERT_KEYWORDS = ['aws', 'gcp', 'azure', 'certified', 'certification', 'ccie', 'pmp', 'cissp', 'kubernetes', 'cka', 'ckad', 'devops', 'scrum', 'agile', 'comptia']

function computeAxes(report: MatchReport): number[] {
  const all: SkillProfile[] = [...report.core_strengths, ...report.transferable_skills]

  // 1. Technical Depth — avg depth of core strengths (or all if no core)
  const depthSource = report.core_strengths.length > 0 ? report.core_strengths : all
  const technicalDepth = depthSource.length > 0
    ? depthSource.reduce((s, x) => s + x.depth_score, 0) / depthSource.length
    : 0

  // 2. Breadth — unique categories / 6 (capped)
  const categories = new Set(all.map(s => s.category.toLowerCase().trim()))
  const breadth = Math.min(categories.size / 6, 1)

  // 3. Leadership — keywords match in skill names
  const leaderCount = all.filter(s =>
    LEADERSHIP_KEYWORDS.some(kw => s.skill.toLowerCase().includes(kw))
  ).length
  const leadership = Math.min(leaderCount / 3, 1)

  // 4. Domain Expertise — max avg depth_score in any single category
  const catDepths: Record<string, number[]> = {}
  all.forEach(s => {
    const c = s.category.toLowerCase()
    if (!catDepths[c]) catDepths[c] = []
    catDepths[c].push(s.depth_score)
  })
  const domainExpertise = Object.values(catDepths).reduce((best, depths) => {
    const avg = depths.reduce((a, b) => a + b, 0) / depths.length
    return Math.max(best, avg)
  }, 0)

  // 5. Certifications — weighted presence of cert-like skills
  const certSkills = all.filter(s =>
    CERT_KEYWORDS.some(kw => s.skill.toLowerCase().includes(kw))
  )
  const certScore = certSkills.length > 0
    ? Math.min(certSkills.reduce((s, x) => s + x.depth_score, 0) / certSkills.length + (certSkills.length - 1) * 0.1, 1)
    : 0

  // 6. Growth Trajectory — ratio of latent skills (inferred) to total
  const latentCount = all.filter(s => s.is_latent).length
  const growthTrajectory = all.length > 0 ? Math.min(latentCount / Math.max(all.length * 0.6, 1), 1) : 0

  return [technicalDepth, breadth, leadership, domainExpertise, certScore, growthTrajectory]
}

function polarToCartesian(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  }
}

export default function SkillDNA({ report, size = 220 }: Props) {
  const scores = useMemo(() => computeAxes(report), [report])

  const n = AXES.length
  const cx = size / 2
  const cy = size / 2
  const maxR = size * 0.34
  const levels = 4
  const color = '#00d4ff'

  // Angle for each axis (starting top, clockwise)
  const angles = AXES.map((_, i) => (Math.PI * 2 * i) / n - Math.PI / 2)

  // Build polygon path for scores
  const scorePath = scores
    .map((s, i) => {
      const r = s * maxR
      const pt = polarToCartesian(cx, cy, r, angles[i])
      return `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(2)},${pt.y.toFixed(2)}`
    })
    .join(' ') + 'Z'

  // Grid rings
  const rings = Array.from({ length: levels }, (_, i) => {
    const r = ((i + 1) / levels) * maxR
    return angles
      .map((a, j) => {
        const pt = polarToCartesian(cx, cy, r, a)
        return `${j === 0 ? 'M' : 'L'}${pt.x.toFixed(2)},${pt.y.toFixed(2)}`
      })
      .join(' ') + 'Z'
  })

  return (
    <div className="flex flex-col items-center gap-2">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Grid rings */}
        {rings.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="none"
            stroke="#1e293b"
            strokeWidth={1}
          />
        ))}

        {/* Axis lines */}
        {angles.map((a, i) => {
          const tip = polarToCartesian(cx, cy, maxR, a)
          return (
            <line
              key={i}
              x1={cx} y1={cy}
              x2={tip.x} y2={tip.y}
              stroke="#1e293b"
              strokeWidth={1}
            />
          )
        })}

        {/* Score polygon fill */}
        <path
          d={scorePath}
          fill={`${color}18`}
          stroke={color}
          strokeWidth={1.5}
          strokeLinejoin="round"
          style={{ filter: `drop-shadow(0 0 5px ${color}55)` }}
        />

        {/* Score dots */}
        {scores.map((s, i) => {
          const r = s * maxR
          const pt = polarToCartesian(cx, cy, r, angles[i])
          return (
            <circle
              key={i}
              cx={pt.x} cy={pt.y}
              r={3}
              fill={color}
              style={{ filter: `drop-shadow(0 0 3px ${color})` }}
            />
          )
        })}

        {/* Axis labels */}
        {AXES.map((label, i) => {
          const tipR = maxR + 22
          const pt = polarToCartesian(cx, cy, tipR, angles[i])
          const lines = label.split('\n')
          const lineH = 11
          const totalH = lines.length * lineH
          const startY = pt.y - totalH / 2 + lineH / 2

          return (
            <g key={i}>
              {lines.map((line, li) => (
                <text
                  key={li}
                  x={pt.x}
                  y={startY + li * lineH}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#94a3b8"
                  fontSize="7.5"
                  fontFamily="Inter, sans-serif"
                >
                  {line}
                </text>
              ))}
            </g>
          )
        })}

        {/* Center dot */}
        <circle cx={cx} cy={cy} r={2} fill="#1e293b" />
      </svg>

      {/* Score legend */}
      <div className="grid grid-cols-3 gap-x-4 gap-y-1">
        {AXES.map((label, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <div
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ background: color, opacity: 0.4 + scores[i] * 0.6 }}
            />
            <span className="text-slate-500 text-xs leading-none" style={{ fontSize: '9px' }}>
              {label.replace('\n', ' ')} <span style={{ color }}>{Math.round(scores[i] * 100)}%</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
