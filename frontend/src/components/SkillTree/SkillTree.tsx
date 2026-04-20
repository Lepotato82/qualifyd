import { useEffect, useRef, useState } from 'react'
import * as d3 from 'd3'
import type { TreeNode } from '../../api/endpoints'

interface Props {
  data: TreeNode
  selectedDomain: string | null
  onDomainSelect: (domain: string) => void
  onSubdomainSelect: (subdomain: string) => void
  onReset: () => void
  colorMode?: 'domain' | 'heatmap'
  highlightDomains?: string[]
}

function heatColor(count: number, maxCount: number): string {
  const t = Math.min(count / Math.max(maxCount, 1), 1)
  const hue = Math.round(200 - t * 200) // 200=blue → 0=red
  return `hsl(${hue}, 75%, 55%)`
}

type ViewState = 'root' | 'domains' | 'subdomains'

const bezierLink = (px: number, py: number, cx: number, cy: number) => {
  const my = (py + cy) / 2
  return `M${px},${py} C${px},${my} ${cx},${my} ${cx},${cy}`
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// Looping pulse animation on a circle element
function startPulse(
  el: d3.Selection<SVGCircleElement, unknown, null, undefined>,
  r: number,
) {
  el.transition()
    .duration(1600)
    .ease(d3.easeSinInOut)
    .attr('r', r * 1.7)
    .attr('stroke-opacity', 0)
    .transition()
    .duration(250)
    .attr('r', r * 1.1)
    .attr('stroke-opacity', 0.45)
    .on('end', () => startPulse(el, r))
}

export default function SkillTree({
  data,
  selectedDomain,
  onDomainSelect,
  onSubdomainSelect,
  onReset,
  colorMode = 'domain',
  highlightDomains,
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [dims, setDims] = useState({ w: 0, h: 0 })
  const [view, setView] = useState<ViewState>('root')

  // Real dimensions via ResizeObserver
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const obs = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect
      if (width > 0 && height > 0) setDims({ w: width, h: height })
    })
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  // When external reset fires (selectedDomain → null), go back to domains view
  useEffect(() => {
    if (selectedDomain === null && view === 'subdomains') setView('domains')
  }, [selectedDomain])

  useEffect(() => {
    if (!dims.w || !dims.h || !svgRef.current || !data) return
    try {
      draw(dims.w, dims.h)
    } catch (err) {
      console.error('[SkillTree] draw error:', err)
    }
  }, [data, selectedDomain, dims, view, colorMode, highlightDomains])

  // ── Shared SVG setup ──────────────────────────────────────────────────────
  function setupSvg(W: number, H: number) {
    const svg = d3.select(svgRef.current!)
    svg.selectAll('*').remove()
    svg.attr('width', W).attr('height', H)

    const defs = svg.append('defs')
    const addGlow = (id: string, std: number) => {
      const f = defs.append('filter').attr('id', id)
        .attr('x', '-80%').attr('y', '-80%')
        .attr('width', '260%').attr('height', '260%')
      f.append('feGaussianBlur').attr('in', 'SourceGraphic')
        .attr('stdDeviation', std).attr('result', 'blur')
      const m = f.append('feMerge')
      m.append('feMergeNode').attr('in', 'blur')
      m.append('feMergeNode').attr('in', 'blur')
      m.append('feMergeNode').attr('in', 'SourceGraphic')
    }
    addGlow('qt-root', 12)
    addGlow('qt-domain', 6)
    addGlow('qt-sub', 3)

    return svg
  }

  // ── Draw node (layered circles) ───────────────────────────────────────────
  function drawNode(
    g: d3.Selection<SVGGElement, unknown, null, undefined>,
    cx: number,
    cy: number,
    baseR: number,
    color: string,
    glowId: string,
    fillOpacity: number,
    strokeOpacity: number,
    strokeW: number,
    delay: number,
    haloScale = 1.9,
    showHalo = true,
  ) {
    const glowDepth = 0.6

    if (showHalo) {
      const halo = g.append('circle')
        .attr('cx', cx).attr('cy', cy).attr('r', 0)
        .attr('fill', 'none')
        .attr('stroke', color).attr('stroke-width', 1)
        .attr('stroke-opacity', 0)
        .attr('filter', `url(#${glowId})`)
      halo.transition().delay(delay + 120).duration(500)
        .attr('r', baseR * haloScale)
        .attr('stroke-opacity', 0.2 * glowDepth)
    }

    const inner = g.append('circle')
      .attr('cx', cx).attr('cy', cy).attr('r', 0)
      .attr('fill', 'none')
      .attr('stroke', color).attr('stroke-width', 1)
      .attr('stroke-opacity', 0)
      .attr('filter', `url(#${glowId})`)
    inner.transition().delay(delay + 60).duration(450)
      .attr('r', baseR * 1.5)
      .attr('stroke-opacity', 0.35)

    const core = g.append('circle')
      .attr('cx', cx).attr('cy', cy).attr('r', 0)
      .attr('fill', color).attr('fill-opacity', fillOpacity)
      .attr('stroke', color).attr('stroke-width', strokeW)
      .attr('stroke-opacity', strokeOpacity)
      .attr('filter', `url(#${glowId})`)
      .style('cursor', 'pointer')

    core.transition().delay(delay).duration(420)
      .ease(d3.easeBackOut.overshoot(1.3))
      .attr('r', baseR)

    return core
  }

  // ── VIEW: root ─────────────────────────────────────────────────────────────
  function drawRoot(W: number, H: number) {
    const svg = setupSvg(W, H)
    const cx = W / 2
    const cy = H / 2
    const R = 36

    svg.on('click', () => {}) // no-op on background

    const g = svg.append('g')

    // Pulse ring (starts before core so it's behind)
    const pulseRing = g.append('circle')
      .attr('cx', cx).attr('cy', cy)
      .attr('r', R * 1.1)
      .attr('fill', 'none')
      .attr('stroke', '#00d4ff')
      .attr('stroke-width', 1.5)
      .attr('stroke-opacity', 0.45)
      .attr('filter', 'url(#qt-root)')
    startPulse(pulseRing, R)

    // Core root node
    const core = drawNode(g, cx, cy, R, '#00d4ff', 'qt-root', 0.1, 0.95, 2.5, 0, 2.4)

    core.on('mouseover', function () {
      d3.select(this).transition().duration(140).attr('r', R * 1.2).attr('fill-opacity', 0.22)
    })
    .on('mouseout', function () {
      d3.select(this).transition().duration(140).attr('r', R).attr('fill-opacity', 0.1)
    })
    .on('click', (e) => {
      e.stopPropagation()
      setView('domains')
    })

    // Count label inside
    g.append('text')
      .attr('x', cx).attr('y', cy + 0.5)
      .attr('text-anchor', 'middle').attr('dominant-baseline', 'middle')
      .attr('fill', '#00d4ff').attr('font-size', '13px').attr('font-weight', '700')
      .attr('font-family', 'JetBrains Mono, monospace').attr('pointer-events', 'none')
      .attr('opacity', 0).text(data.candidate_count)
      .transition().delay(300).duration(400).attr('opacity', 1)

    g.append('text')
      .attr('x', cx).attr('y', cy + 16)
      .attr('text-anchor', 'middle').attr('dominant-baseline', 'middle')
      .attr('fill', '#64748b').attr('font-size', '7px')
      .attr('font-family', 'Inter, sans-serif').attr('pointer-events', 'none')
      .attr('opacity', 0).text('candidates')
      .transition().delay(400).duration(400).attr('opacity', 0.7)

    // "click to explore" hint
    g.append('text')
      .attr('x', cx).attr('y', cy + R + 22)
      .attr('text-anchor', 'middle').attr('dominant-baseline', 'hanging')
      .attr('fill', '#00d4ff').attr('font-size', '10px')
      .attr('font-family', 'Inter, sans-serif').attr('letter-spacing', '0.08em')
      .attr('pointer-events', 'none').attr('opacity', 0)
      .text('click to explore')
      .transition().delay(700).duration(600).attr('opacity', 0.35)
  }

  // ── VIEW: domains ─────────────────────────────────────────────────────────
  function drawDomains(W: number, H: number) {
    const svg = setupSvg(W, H)
    const PAD_X = 70
    const PAD_TOP = 60
    const PAD_BOT = 60

    // Prune to depth-1 only so D3 only lays out root + domains
    const pruned: TreeNode = {
      ...data,
      children: data.children.map((d) => ({ ...d, children: [] })),
    }
    const root = d3.hierarchy(pruned)
    const treeLayout = d3.tree<TreeNode>()
      .size([W - PAD_X * 2, H - PAD_TOP - PAD_BOT])
    treeLayout(root)

    svg.on('click', (e) => {
      if (e.target === svgRef.current) setView('root')
    })

    const g = svg.append('g').attr('transform', `translate(${PAD_X},${PAD_TOP})`)

    const nodes = root.descendants() as d3.HierarchyPointNode<TreeNode>[]
    const links = root.links() as d3.HierarchyPointLink<TreeNode>[]
    const domainNodes = nodes.filter(n => n.depth === 1)
    const maxCount = domainNodes.reduce((m, n) => Math.max(m, n.data.candidate_count), 1)

    // Draw links first (behind nodes)
    links.forEach((link, li) => {
      const src = link.source as d3.HierarchyPointNode<TreeNode>
      const tgt = link.target as d3.HierarchyPointNode<TreeNode>
      const linkDomain = tgt.data.name
      const isDimmedLink = highlightDomains && highlightDomains.length > 0 && !highlightDomains.includes(linkDomain)
      const color = colorMode === 'heatmap'
        ? heatColor(tgt.data.candidate_count, maxCount)
        : tgt.data.color
      const strokeW = clamp(tgt.data.candidate_count * 1.8, 1.5, 6)

      const pathEl = g.append('path')
        .attr('d', bezierLink(src.x, src.y, tgt.x, tgt.y))
        .attr('fill', 'none')
        .attr('stroke', color)
        .attr('stroke-width', strokeW)
        .attr('stroke-linecap', 'round')
        .attr('stroke-opacity', 0)

      const pathNode = pathEl.node() as SVGPathElement | null
      if (pathNode) {
        const len = pathNode.getTotalLength()
        pathEl
          .attr('stroke-dasharray', `${len} ${len}`)
          .attr('stroke-dashoffset', len)
          .transition()
          .duration(680)
          .delay(li * 30)
          .ease(d3.easeCubicOut)
          .attr('stroke-dashoffset', 0)
          .attr('stroke-opacity', isDimmedLink ? 0.15 : 0.72)
      }
    })

    // Draw nodes
    nodes.forEach((node, ni) => {
      const { x, y } = node
      const isRoot = node.depth === 0
      const domainName = node.data.name

      // Color: heatmap or domain, with optional highlight dimming
      let color: string
      if (isRoot) {
        color = '#00d4ff'
      } else if (colorMode === 'heatmap') {
        color = heatColor(node.data.candidate_count, maxCount)
      } else {
        color = node.data.color
      }

      // Highlight: if highlightDomains set, dim non-matching domains
      const isDimmed = !isRoot && highlightDomains && highlightDomains.length > 0 && !highlightDomains.includes(domainName)
      const fillOpacityBase = isDimmed ? 0.04 : (isRoot ? 0.1 : 0.14)
      const strokeOpacityBase = isDimmed ? 0.25 : 0.95

      const baseR = isRoot ? 26 : clamp(node.data.candidate_count * 3 + 13, 14, isDimmed ? 22 : 26)
      const glowId = isRoot ? 'qt-root' : 'qt-domain'
      const delay = ni * 35 + 80

      const core = drawNode(g, x, y, baseR, color, glowId, fillOpacityBase, strokeOpacityBase, isRoot ? 2.5 : 1.8, delay)

      if (isRoot) {
        core.on('click', (e) => { e.stopPropagation(); setView('root') })
        core.on('mouseover', function () { d3.select(this).transition().duration(140).attr('r', baseR * 1.2) })
        core.on('mouseout',  function () { d3.select(this).transition().duration(140).attr('r', baseR) })

        // Count text
        g.append('text')
          .attr('x', x).attr('y', y + 0.5)
          .attr('text-anchor', 'middle').attr('dominant-baseline', 'middle')
          .attr('fill', '#00d4ff').attr('font-size', '11px').attr('font-weight', '700')
          .attr('font-family', 'JetBrains Mono, monospace').attr('pointer-events', 'none')
          .attr('opacity', 0).text(data.candidate_count)
          .transition().delay(delay + 400).duration(300).attr('opacity', 1)

        g.append('text')
          .attr('x', x).attr('y', y + baseR + 14)
          .attr('text-anchor', 'middle').attr('dominant-baseline', 'hanging')
          .attr('fill', '#00d4ff').attr('font-size', '10px')
          .attr('font-family', 'Inter, sans-serif').attr('pointer-events', 'none')
          .attr('opacity', 0).text('All Candidates')
          .transition().delay(delay + 450).duration(300).attr('opacity', 0.5)
      } else {
        core.on('click', (e) => {
          e.stopPropagation()
          onDomainSelect(node.data.name)
          setView('subdomains')
        })
        core.on('mouseover', function () {
          d3.select(this).transition().duration(140).attr('r', baseR * 1.25).attr('fill-opacity', 0.4)
        })
        core.on('mouseout', function () {
          d3.select(this).transition().duration(140).attr('r', baseR).attr('fill-opacity', 0.14)
        })

        // Count badge inside node
        g.append('text')
          .attr('x', x).attr('y', y + 0.5)
          .attr('text-anchor', 'middle').attr('dominant-baseline', 'middle')
          .attr('fill', '#fff').attr('font-size', '9px').attr('font-weight', '600')
          .attr('font-family', 'JetBrains Mono, monospace').attr('pointer-events', 'none')
          .attr('opacity', 0).text(node.data.candidate_count)
          .transition().delay(delay + 440).duration(300).attr('opacity', 0.9)

        // Domain label above node
        g.append('text')
          .attr('x', x).attr('y', y - baseR - 10)
          .attr('text-anchor', 'middle').attr('dominant-baseline', 'auto')
          .attr('fill', color).attr('font-size', '11px').attr('font-weight', '400')
          .attr('font-family', 'Inter, sans-serif').attr('pointer-events', 'none')
          .attr('opacity', 0).text(node.data.name)
          .transition().delay(delay + 380).duration(400).attr('opacity', 1)
      }
    })
  }

  // ── VIEW: subdomains ──────────────────────────────────────────────────────
  function drawSubdomains(W: number, H: number) {
    const svg = setupSvg(W, H)

    const selectedNode = data.children.find((d) => d.name === selectedDomain)
    if (!selectedNode) return

    const subs = selectedNode.children ?? []
    const color = selectedNode.color
    const domainX = W / 2
    const domainY = H * 0.26
    const domainR = 32

    svg.on('click', (e) => {
      if (e.target === svgRef.current) {
        onReset()
        setView('domains')
      }
    })

    const g = svg.append('g')

    // ← back hint
    g.append('text')
      .attr('x', 18).attr('y', 18)
      .attr('dominant-baseline', 'hanging')
      .attr('fill', '#64748b').attr('font-size', '10px')
      .attr('font-family', 'Inter, sans-serif').attr('pointer-events', 'none')
      .attr('opacity', 0).text('← click background to go back')
      .transition().delay(600).duration(400).attr('opacity', 0.5)

    // Subdomains radial layout
    const n = subs.length
    const subRadius = clamp(Math.min(W * 0.38, H * 0.54), 120, 320)
    // Wide downward fan: 200° centered on straight-down (90°)
    const arcDeg = Math.min(200, 30 + n * 18)
    const startAngle = (90 - arcDeg / 2) * (Math.PI / 180)
    const endAngle   = (90 + arcDeg / 2) * (Math.PI / 180)

    subs.forEach((sub, i) => {
      const t = n === 1 ? 0.5 : i / (n - 1)
      const angle = startAngle + (endAngle - startAngle) * t
      const sx = domainX + Math.cos(angle) * subRadius
      const sy = domainY + Math.sin(angle) * subRadius
      const subR = clamp(sub.candidate_count * 2.5 + 8, 8, 16)
      const delay = 200 + i * 40

      // Link: domain → sub
      const pathEl = g.append('path')
        .attr('d', bezierLink(domainX, domainY, sx, sy))
        .attr('fill', 'none')
        .attr('stroke', color)
        .attr('stroke-width', clamp(sub.candidate_count * 1.2 + 0.8, 0.8, 3))
        .attr('stroke-linecap', 'round')
        .attr('stroke-opacity', 0)

      const pathNode = pathEl.node() as SVGPathElement | null
      if (pathNode) {
        const len = pathNode.getTotalLength()
        pathEl
          .attr('stroke-dasharray', `${len} ${len}`)
          .attr('stroke-dashoffset', len)
          .transition()
          .duration(480)
          .delay(delay)
          .ease(d3.easeCubicOut)
          .attr('stroke-dashoffset', 0)
          .attr('stroke-opacity', 0.5)
      }

      // Sub node
      const subCore = drawNode(g, sx, sy, subR, color, 'qt-sub', 0.12, 0.9, 1.5, delay + 80, 1.6, false)

      subCore
        .on('mouseover', function () {
          d3.select(this).transition().duration(140).attr('r', subR * 1.35).attr('fill-opacity', 0.45)
        })
        .on('mouseout', function () {
          d3.select(this).transition().duration(140).attr('r', subR).attr('fill-opacity', 0.12)
        })
        .on('click', (e) => {
          e.stopPropagation()
          onSubdomainSelect(sub.name)
        })

      // Label: below sub node, angled outward
      const labelDist = subR + 13
      const lx = domainX + Math.cos(angle) * (subRadius + labelDist)
      const ly = domainY + Math.sin(angle) * (subRadius + labelDist)

      g.append('text')
        .attr('x', lx).attr('y', ly)
        .attr('text-anchor', 'middle').attr('dominant-baseline', 'middle')
        .attr('fill', color).attr('font-size', '9px').attr('font-weight', '400')
        .attr('font-family', 'Inter, sans-serif').attr('pointer-events', 'none')
        .attr('opacity', 0).text(sub.name)
        .transition().delay(delay + 300).duration(350).attr('opacity', 0.9)
    })

    // Central domain node (drawn last so it's on top)
    const domCore = drawNode(
      g, domainX, domainY, domainR, color, 'qt-domain',
      0.18, 0.95, 2.2, 0, 2.2,
    )

    domCore
      .on('mouseover', function () { d3.select(this).transition().duration(140).attr('fill-opacity', 0.38) })
      .on('mouseout',  function () { d3.select(this).transition().duration(140).attr('fill-opacity', 0.18) })
      .on('click', (e) => {
        e.stopPropagation()
        onReset()
        setView('domains')
      })

    // Domain label below center node
    g.append('text')
      .attr('x', domainX).attr('y', domainY + domainR + 14)
      .attr('text-anchor', 'middle').attr('dominant-baseline', 'hanging')
      .attr('fill', color).attr('font-size', '14px').attr('font-weight', '600')
      .attr('font-family', 'Inter, sans-serif').attr('pointer-events', 'none')
      .attr('opacity', 0).text(selectedNode.name)
      .transition().delay(300).duration(400).attr('opacity', 1)

    g.append('text')
      .attr('x', domainX).attr('y', domainY + domainR + 32)
      .attr('text-anchor', 'middle').attr('dominant-baseline', 'hanging')
      .attr('fill', color).attr('font-size', '10px').attr('font-weight', '400')
      .attr('font-family', 'Inter, sans-serif').attr('pointer-events', 'none')
      .attr('opacity', 0)
      .text(`${selectedNode.candidate_count} candidate${selectedNode.candidate_count !== 1 ? 's' : ''}`)
      .transition().delay(380).duration(400).attr('opacity', 0.6)
  }

  function draw(W: number, H: number) {
    if (view === 'root') drawRoot(W, H)
    else if (view === 'domains') drawDomains(W, H)
    else drawSubdomains(W, H)
  }

  return (
    <div ref={containerRef} className="w-full h-full">
      <svg ref={svgRef} style={{ background: 'transparent', display: 'block' }} />
    </div>
  )
}
