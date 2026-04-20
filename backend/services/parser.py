"""
Resume parser — extracts and cleans text from PDF and DOCX files.
Handles multi-column PDFs, DOCX tables/sections, name extraction, and chunking.
"""
import io
import re
from dataclasses import dataclass, field


# ── Data structures ──────────────────────────────────────────────────────────

@dataclass
class ParsedResume:
    raw_text: str
    name: str | None
    word_count: int
    char_count: int
    sections: list[str]           # detected section names (e.g. "Experience", "Skills")
    chunks: list[str]             # text split by section for embedding


# ── PDF parsing ──────────────────────────────────────────────────────────────

def parse_pdf(file_bytes: bytes) -> str:
    import pdfplumber

    text_parts = []
    with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
        for page in pdf.pages:
            # Try table extraction first for structured data
            tables = page.extract_tables()
            table_texts = []
            for table in tables:
                for row in table:
                    cells = [str(c).strip() for c in row if c and str(c).strip()]
                    if cells:
                        table_texts.append(" | ".join(cells))

            # Extract main text (suppress table bounding boxes to avoid duplication)
            page_text = page.extract_text(x_tolerance=3, y_tolerance=3)
            if page_text:
                text_parts.append(page_text)
            if table_texts:
                text_parts.extend(table_texts)

    return "\n".join(text_parts)


# ── DOCX parsing ─────────────────────────────────────────────────────────────

def parse_docx(file_bytes: bytes) -> str:
    import docx
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    doc = docx.Document(io.BytesIO(file_bytes))
    parts = []

    def iter_block_items(parent):
        """Yield paragraphs and tables in document order."""
        from docx.oxml.ns import qn
        from docx.oxml import OxmlElement
        body = parent.element.body
        for child in body:
            if child.tag == qn("w:p"):
                yield Paragraph(child, parent)
            elif child.tag == qn("w:tbl"):
                yield Table(child, parent)

    for block in iter_block_items(doc):
        if isinstance(block, Paragraph):
            text = block.text.strip()
            if text:
                parts.append(text)
        elif isinstance(block, Table):
            for row in block.rows:
                cells = [c.text.strip() for c in row.cells if c.text.strip()]
                if cells:
                    parts.append(" | ".join(cells))

    return "\n".join(parts)


# ── Text cleaning ─────────────────────────────────────────────────────────────

def clean_text(text: str) -> str:
    """Normalize whitespace, remove page numbers, fix common OCR artifacts."""
    # Remove page number lines (e.g. "Page 1 of 3", standalone numbers)
    text = re.sub(r"(?m)^\s*[Pp]age\s+\d+\s*(of\s+\d+)?\s*$", "", text)
    text = re.sub(r"(?m)^\s*\d+\s*$", "", text)
    # Collapse excessive newlines
    text = re.sub(r"\n{3,}", "\n\n", text)
    # Collapse excessive spaces
    text = re.sub(r"[ \t]{2,}", " ", text)
    # Fix ligatures and common encoding issues
    text = text.replace("\ufb01", "fi").replace("\ufb02", "fl")
    text = text.replace("\u2022", "-").replace("\u2013", "-").replace("\u2014", "-")
    return text.strip()


# ── Section detection ─────────────────────────────────────────────────────────

_SECTION_HEADERS = re.compile(
    r"(?im)^\s*("
    r"(work\s+)?experience|employment|career|professional\s+(background|history)|"
    r"education|academic|qualifications|"
    r"skills?|technical\s+skills?|core\s+competenc(y|ies)|expertise|"
    r"projects?|key\s+projects?|"
    r"certifications?|licenses?|credentials?|"
    r"summary|objective|profile|about(\s+me)?|"
    r"awards?|achievements?|honors?|"
    r"publications?|research|"
    r"languages?|"
    r"volunteer|extra.?curricular|activities|interests|hobbies"
    r")\s*:?\s*$"
)


def detect_sections(text: str) -> list[str]:
    """Return list of section header names found in the resume text."""
    return [m.group(1).strip().title() for m in _SECTION_HEADERS.finditer(text)]


def chunk_by_sections(text: str) -> list[str]:
    """
    Split resume text into chunks at section boundaries.
    Each chunk = one section. Falls back to paragraph chunks if no sections found.
    """
    positions = [(m.start(), m.group(0).strip()) for m in _SECTION_HEADERS.finditer(text)]

    if not positions:
        # Fallback: split by double newlines, max 800 chars per chunk
        paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
        chunks = []
        current = []
        current_len = 0
        for para in paragraphs:
            if current_len + len(para) > 800 and current:
                chunks.append("\n\n".join(current))
                current = [para]
                current_len = len(para)
            else:
                current.append(para)
                current_len += len(para)
        if current:
            chunks.append("\n\n".join(current))
        return chunks

    chunks = []
    for i, (start, header) in enumerate(positions):
        end = positions[i + 1][0] if i + 1 < len(positions) else len(text)
        chunk = text[start:end].strip()
        if chunk:
            chunks.append(chunk)

    # Include any text before first section header
    preamble = text[: positions[0][0]].strip() if positions else text
    if preamble:
        chunks.insert(0, preamble)

    return [c for c in chunks if len(c) > 10]


# ── Name extraction ───────────────────────────────────────────────────────────

def extract_name(text: str, filename: str) -> str | None:
    """
    Heuristically extract candidate name from resume.
    Strategy: first non-empty line that looks like a name (2-4 words, title-case, no digits).
    Falls back to filename stem.
    """
    lines = [l.strip() for l in text.split("\n") if l.strip()]
    for line in lines[:8]:  # check first 8 lines only
        # Skip lines with contact info markers or digits
        if re.search(r"[@#<>/\\]", line):
            continue
        if re.search(r"\d{3,}", line):  # phone numbers, zip codes
            continue
        if re.search(r"(?i)(http|www|linkedin|github|\.com|\.io)", line):
            continue
        if re.search(r"(?i)(resume|curriculum vitae|\bcv\b|profile|objective|summary)", line):
            continue
        words = line.split()
        if 2 <= len(words) <= 4 and all(w[0].isupper() for w in words if w.isalpha()):
            return line

    # Fallback: derive name from filename
    stem = re.sub(r"\.(pdf|docx)$", "", filename, flags=re.I)
    stem = re.sub(r"[-_]", " ", stem).strip()
    # Strip common prefixes like "Resume ", "CV ", "Candidate "
    stem = re.sub(r"(?i)^(resume|cv|candidate)\s*[-_]?\s*", "", stem).strip()
    if stem and len(stem.split()) >= 2:
        return stem.title()

    return None


# ── Main entry point ─────────────────────────────────────────────────────────

def parse_resume(file_bytes: bytes, filename: str) -> ParsedResume:
    """
    Parse a resume file and return a structured ParsedResume object.
    Handles PDF and DOCX formats.
    """
    lower = filename.lower()
    if lower.endswith(".pdf"):
        raw = parse_pdf(file_bytes)
    elif lower.endswith(".docx"):
        raw = parse_docx(file_bytes)
    else:
        raise ValueError(f"Unsupported file type: {filename}. Use PDF or DOCX.")

    text = clean_text(raw)
    name = extract_name(text, filename)
    sections = detect_sections(text)
    chunks = chunk_by_sections(text)

    return ParsedResume(
        raw_text=text,
        name=name,
        word_count=len(text.split()),
        char_count=len(text),
        sections=sections,
        chunks=chunks,
    )
