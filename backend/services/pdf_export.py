"""
PDF Export Service — Phase 8.
Generates a professional match report PDF using reportlab.
"""
import io
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, HRFlowable, Table, TableStyle


# ── Colour palette (light/print-friendly) ────────────────────────────────────
_DARK        = colors.HexColor('#0f172a')
_BLUE        = colors.HexColor('#0369a1')
_BLUE_LIGHT  = colors.HexColor('#dbeafe')
_BLUE_BORDER = colors.HexColor('#3b82f6')
_GREEN       = colors.HexColor('#15803d')
_GREEN_LIGHT = colors.HexColor('#dcfce7')
_GREEN_BDR   = colors.HexColor('#22c55e')
_AMBER       = colors.HexColor('#b45309')
_AMBER_LIGHT = colors.HexColor('#fef3c7')
_AMBER_BDR   = colors.HexColor('#d97706')
_RED         = colors.HexColor('#b91c1c')
_GRAY        = colors.HexColor('#64748b')
_SLATE       = colors.HexColor('#f1f5f9')
_SLATE_BDR   = colors.HexColor('#cbd5e1')
_LIGHT       = colors.HexColor('#f8fafc')


def _score_color(pct: int):
    if pct >= 70:
        return _GREEN
    if pct >= 48:
        return _AMBER
    return _RED


def _roadmap_flowchart(gap_roadmap: list[dict], avail_width: float) -> list:
    """
    Build a visual flowchart from the gap roadmap.
    Returns a list of Platypus flowables (Table + Spacer rows).

    Layout per step:
      ┌─────────┬──────────────────────────────────────────┐
      │  STEP N │  Gap Name          → Action text         │
      └─────────┴──────────────────────────────────────────┘
    With ↓ connectors between steps, START banner at top,
    ROLE READY banner at bottom.
    """
    if not gap_roadmap:
        return []

    items = []

    s_banner_blue  = ParagraphStyle('b_blue',  fontSize=9,  fontName='Helvetica-Bold',
                                     textColor=_BLUE,  alignment=TA_CENTER)
    s_banner_green = ParagraphStyle('b_green', fontSize=9,  fontName='Helvetica-Bold',
                                     textColor=_GREEN, alignment=TA_CENTER)
    s_step_num     = ParagraphStyle('s_num',   fontSize=9,  fontName='Helvetica-Bold',
                                     textColor=colors.white, alignment=TA_CENTER)
    s_gap          = ParagraphStyle('s_gap',   fontSize=9,  fontName='Helvetica-Bold',
                                     textColor=_AMBER)
    s_action       = ParagraphStyle('s_act',   fontSize=8,  textColor=_DARK, leading=12)
    s_arrow        = ParagraphStyle('s_arr',   fontSize=12, textColor=_GRAY, alignment=TA_CENTER)

    col_num    = 22
    col_gap    = 110
    col_action = avail_width - col_num - col_gap

    # ── START banner ──────────────────────────────────────────────────────────
    start_row = [[Paragraph('▶  CURRENT STATE', s_banner_blue)]]
    t = Table(start_row, colWidths=[avail_width])
    t.setStyle(TableStyle([
        ('BACKGROUND',    (0, 0), (-1, -1), _BLUE_LIGHT),
        ('BOX',           (0, 0), (-1, -1), 1.2, _BLUE_BORDER),
        ('TOPPADDING',    (0, 0), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
    ]))
    items.append(t)

    for i, step in enumerate(gap_roadmap):
        gap    = step.get('gap', '')
        action = step.get('action', '')

        # ── Down arrow connector ──────────────────────────────────────────────
        arr_row = [[Paragraph('↓', s_arrow)]]
        arr_t = Table(arr_row, colWidths=[avail_width])
        arr_t.setStyle(TableStyle([
            ('TOPPADDING',    (0, 0), (-1, -1), 3),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
        ]))
        items.append(arr_t)

        # ── Step row ──────────────────────────────────────────────────────────
        step_row = [[
            Paragraph(str(i + 1), s_step_num),
            Paragraph(gap, s_gap),
            Paragraph(action, s_action),
        ]]
        step_t = Table(step_row, colWidths=[col_num, col_gap, col_action])
        step_t.setStyle(TableStyle([
            # Step number cell (amber background)
            ('BACKGROUND',    (0, 0), (0, 0), _AMBER_BDR),
            # Gap name cell (light amber background)
            ('BACKGROUND',    (1, 0), (1, 0), _AMBER_LIGHT),
            # Action cell (light slate background)
            ('BACKGROUND',    (2, 0), (2, 0), _SLATE),
            # Borders
            ('BOX',           (0, 0), (-1, -1), 0.8, _AMBER_BDR),
            ('LINEAFTER',     (0, 0), (0, 0),   0.8, _AMBER_BDR),
            ('LINEAFTER',     (1, 0), (1, 0),   0.5, _SLATE_BDR),
            # Padding
            ('TOPPADDING',    (0, 0), (-1, -1), 7),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 7),
            ('LEFTPADDING',   (0, 0), (-1, -1), 7),
            ('RIGHTPADDING',  (0, 0), (-1, -1), 7),
            ('VALIGN',        (0, 0), (-1, -1), 'MIDDLE'),
        ]))
        items.append(step_t)

    # ── Final down arrow ──────────────────────────────────────────────────────
    arr_row = [[Paragraph('↓', s_arrow)]]
    arr_t = Table(arr_row, colWidths=[avail_width])
    arr_t.setStyle(TableStyle([
        ('TOPPADDING',    (0, 0), (-1, -1), 3),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
    ]))
    items.append(arr_t)

    # ── ROLE READY banner ─────────────────────────────────────────────────────
    end_row = [[Paragraph('◉  ROLE READY', s_banner_green)]]
    t = Table(end_row, colWidths=[avail_width])
    t.setStyle(TableStyle([
        ('BACKGROUND',    (0, 0), (-1, -1), _GREEN_LIGHT),
        ('BOX',           (0, 0), (-1, -1), 1.2, _GREEN_BDR),
        ('TOPPADDING',    (0, 0), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
    ]))
    items.append(t)

    return items


def generate_match_report_pdf(data: dict) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=22 * mm,
        rightMargin=22 * mm,
        topMargin=20 * mm,
        bottomMargin=20 * mm,
    )

    # ── Styles ────────────────────────────────────────────────────────────────
    s_title    = ParagraphStyle('title',    fontSize=22, textColor=_DARK,  spaceAfter=3,  alignment=TA_CENTER, fontName='Helvetica-Bold')
    s_sub      = ParagraphStyle('sub',      fontSize=11, textColor=_GRAY,  spaceAfter=4,  alignment=TA_CENTER)
    s_score    = ParagraphStyle('score',    fontSize=15, spaceAfter=14,    alignment=TA_CENTER, fontName='Helvetica-Bold')
    s_section  = ParagraphStyle('section', fontSize=9,  textColor=_BLUE,  spaceBefore=14, spaceAfter=5, fontName='Helvetica-Bold', letterSpacing=1.4)
    s_skill    = ParagraphStyle('skill',    fontSize=10, textColor=_DARK,  spaceAfter=2,  fontName='Helvetica-Bold')
    s_evidence = ParagraphStyle('evidence', fontSize=9,  textColor=_GRAY,  spaceAfter=5,  leftIndent=12, leading=13)
    s_item     = ParagraphStyle('item',     fontSize=9,  textColor=_DARK,  spaceAfter=3,  leftIndent=12, leading=13)
    s_body     = ParagraphStyle('body',     fontSize=9,  textColor=_DARK,  spaceAfter=8,  leading=14)
    s_footer   = ParagraphStyle('footer',   fontSize=7,  textColor=_GRAY,  spaceBefore=20, alignment=TA_CENTER)

    story = []

    name  = data.get("candidate_name") or "Unknown Candidate"
    jd    = data.get("jd_title") or "Position"
    pct   = round(data.get("overall_score", 0) * 100)
    label = "Strong Match" if pct >= 70 else "Partial Match" if pct >= 48 else "Weak Match"

    story.append(Paragraph(name, s_title))
    story.append(Paragraph(f"Match Report — {jd}", s_sub))

    score_style = ParagraphStyle('sc2', fontSize=15, spaceAfter=14, alignment=TA_CENTER,
                                  fontName='Helvetica-Bold', textColor=_score_color(pct))
    story.append(Paragraph(f"{pct}% — {label}", score_style))
    story.append(HRFlowable(width="100%", thickness=0.5, color=_GRAY, spaceAfter=8))

    # ── Core Strengths ────────────────────────────────────────────────────────
    strengths = data.get("core_strengths", [])
    if strengths:
        story.append(Paragraph("CORE STRENGTHS", s_section))
        for s in strengths:
            skill    = s.get("skill", "")
            depth    = round(s.get("depth_score", 0) * 100)
            evidence = s.get("evidence_quote", "")
            story.append(Paragraph(f"{skill} — {depth}% depth", s_skill))
            if evidence:
                story.append(Paragraph(f'"{evidence}"', s_evidence))

    # ── Transferable Skills ───────────────────────────────────────────────────
    transferable = data.get("transferable_skills", [])
    if transferable:
        story.append(Paragraph("TRANSFERABLE SKILLS", s_section))
        for s in transferable:
            skill = s.get("skill", "")
            depth = round(s.get("depth_score", 0) * 100)
            story.append(Paragraph(f"• {skill} ({depth}%)", s_item))

    # ── Critical Gaps ─────────────────────────────────────────────────────────
    gaps = data.get("critical_gaps", [])
    if gaps:
        story.append(Paragraph("CRITICAL GAPS", s_section))
        for g in gaps:
            story.append(Paragraph(f"• {g}", s_item))

    # ── AI Feedback ───────────────────────────────────────────────────────────
    feedback = data.get("feedback")
    if feedback and feedback.strip():
        story.append(Paragraph("AI FEEDBACK", s_section))
        story.append(Paragraph(feedback, s_body))

    # ── Interview Questions ───────────────────────────────────────────────────
    questions = data.get("interview_questions", [])
    if questions:
        story.append(Paragraph("INTERVIEW QUESTIONS", s_section))
        for i, q in enumerate(questions, 1):
            story.append(Paragraph(f"{i}. {q}", s_item))

    # ── Learning Paths ────────────────────────────────────────────────────────
    paths = data.get("learning_paths", [])
    if paths:
        story.append(Paragraph("LEARNING PATH RECOMMENDATIONS", s_section))
        for p in paths:
            story.append(Paragraph(f"• {p}", s_item))

    # ── Skill Evolution Roadmap (flowchart) ───────────────────────────────────
    gap_roadmap = data.get("gap_roadmap", [])
    if gap_roadmap:
        story.append(Paragraph("SKILL EVOLUTION ROADMAP", s_section))
        story.append(Spacer(1, 4))
        avail = (A4[0] - 22 * mm - 22 * mm)
        for flowable in _roadmap_flowchart(gap_roadmap, avail):
            story.append(flowable)

    story.append(Spacer(1, 12))
    story.append(HRFlowable(width="100%", thickness=0.5, color=_GRAY))
    story.append(Paragraph("Generated by Qualifyd · Semantic AI Skill Engine · HackXtreme'26", s_footer))

    doc.build(story)
    return buf.getvalue()
