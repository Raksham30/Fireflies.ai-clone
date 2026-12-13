"""Export meeting recaps to TXT, Markdown, and multi-page PDF."""

from io import BytesIO
import re
from xml.sax.saxutils import escape
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
from ..models import Chapter, Meeting, Segment, Summary, Task


def sanitize_filename(title: str, ext: str) -> str:
    slug = re.sub(r"[^A-Za-z0-9._-]+", "_", title).strip("_.")
    if not slug:
        slug = "meeting_recap"
    return f"{slug[:80]}.{ext}"


def _fmt_ts(seconds: int) -> str:
    mins, secs = divmod(max(0, seconds), 60)
    hours, mins = divmod(mins, 60)
    if hours > 0:
        return f"{hours:02d}:{mins:02d}:{secs:02d}"
    return f"{mins:02d}:{secs:02d}"


def build_txt_export(meeting: Meeting, segments: list[Segment]) -> str:
    participants = ", ".join(p.name for p in meeting.participants) or "None"
    lines = [
        f"Title: {meeting.title}",
        f"Date (UTC): {meeting.meeting_date.strftime('%Y-%m-%d %H:%M UTC')}",
        f"Duration: {_fmt_ts(meeting.duration_seconds)}",
        f"Participants: {participants}",
        "",
        "--- TRANSCRIPT ---",
        "",
    ]
    for seg in segments:
        lines.append(f"[{_fmt_ts(seg.start_time)}] {seg.speaker_name}: {seg.text}")
    return "\n".join(lines) + "\n"


def build_markdown_export(
    meeting: Meeting,
    summary: Summary | None,
    chapters: list[Chapter],
    tasks: list[Task],
) -> str:
    participants = ", ".join(p.name for p in meeting.participants) or "None"
    lines = [
        f"# {meeting.title}",
        "",
        f"- **Date (UTC):** {meeting.meeting_date.strftime('%Y-%m-%d %H:%M UTC')}",
        f"- **Duration:** {_fmt_ts(meeting.duration_seconds)}",
        f"- **Participants:** {participants}",
        "",
    ]

    if summary:
        lines.extend(["## Overview", "", summary.overview, ""])
        lines.extend(["## Detailed Summary", "", summary.summary, ""])
        if summary.key_points:
            lines.append("## Key Discussion Points")
            lines.append("")
            for kp in summary.key_points:
                lines.append(f"- {kp}")
            lines.append("")
        if summary.decisions:
            lines.append("## Key Decisions")
            lines.append("")
            for dec in summary.decisions:
                lines.append(f"- {dec}")
            lines.append("")
        if summary.topics:
            lines.append("## Topics")
            lines.append("")
            lines.append(", ".join(f"`{t}`" for t in summary.topics))
            lines.append("")
        if summary.open_questions:
            lines.append("## Open Questions")
            lines.append("")
            for q in summary.open_questions:
                q_text = q.get("text", "") if isinstance(q, dict) else str(q)
                if q_text:
                    lines.append(f"- {q_text}")
            lines.append("")

    if tasks:
        lines.append("## Action Items")
        lines.append("")
        for t in tasks:
            box = "[x]" if t.is_completed else "[ ]"
            who = f" — *{t.assignee_name}*" if t.assignee_name else ""
            due = f" (Due: {t.due_date})" if t.due_date else ""
            lines.append(f"- {box} {t.title}{who}{due}")
        lines.append("")

    if chapters:
        lines.append("## Chapters")
        lines.append("")
        for ch in chapters:
            lines.append(f"- **{_fmt_ts(ch.start_time)} — {ch.title}**: {ch.description}")
        lines.append("")

    return "\n".join(lines)


def _draw_page_number(canvas, doc) -> None:
    canvas.saveState()
    canvas.setFont("Helvetica", 9)
    canvas.drawRightString(
        LETTER[0] - 0.75 * inch,
        0.5 * inch,
        f"Page {doc.page}",
    )
    canvas.restoreState()


def build_pdf_export(
    meeting: Meeting,
    summary: Summary | None,
    chapters: list[Chapter],
    tasks: list[Task],
    segments: list[Segment],
) -> bytes:
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=LETTER,
        leftMargin=0.75 * inch,
        rightMargin=0.75 * inch,
        topMargin=0.75 * inch,
        bottomMargin=0.75 * inch,
        title=meeting.title,
    )
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("H1", parent=styles["Heading1"], fontSize=18, spaceAfter=8)
    h2 = ParagraphStyle("H2", parent=styles["Heading2"], fontSize=13, spaceBefore=12, spaceAfter=6)
    body = ParagraphStyle("Body", parent=styles["BodyText"], fontSize=10, leading=14, spaceAfter=4)
    meta = ParagraphStyle("Meta", parent=styles["BodyText"], fontSize=9, leading=13, textColor="#444444")

    story = [
        Paragraph(escape(meeting.title), h1),
        Paragraph(
            escape(
                f"Date: {meeting.meeting_date.strftime('%Y-%m-%d %H:%M UTC')} | "
                f"Duration: {_fmt_ts(meeting.duration_seconds)} | "
                f"Source: {meeting.source.capitalize()}"
            ),
            meta,
        ),
        Paragraph(
            escape("Participants: " + (", ".join(p.name for p in meeting.participants) or "None")),
            meta,
        ),
        Spacer(1, 12),
    ]

    if summary:
        story.append(Paragraph("Executive Overview", h2))
        story.append(Paragraph(escape(summary.overview), body))
        story.append(Paragraph("Detailed Summary", h2))
        story.append(Paragraph(escape(summary.summary), body))

        if summary.decisions:
            story.append(Paragraph("Key Decisions", h2))
            for d in summary.decisions:
                story.append(Paragraph(f"• {escape(d)}", body))

    if tasks:
        story.append(Paragraph("Action Items", h2))
        for t in tasks:
            status = "[Done]" if t.is_completed else "[Pending]"
            who = f" — {t.assignee_name}" if t.assignee_name else ""
            due = f" (Due {t.due_date})" if t.due_date else ""
            story.append(Paragraph(escape(f"{status} {t.title}{who}{due}"), body))

    if chapters:
        story.append(Paragraph("Chapters", h2))
        for ch in chapters:
            story.append(
                Paragraph(
                    f"<b>{escape(_fmt_ts(ch.start_time))} - {escape(ch.title)}</b>: {escape(ch.description)}",
                    body,
                )
            )

    if segments:
        story.append(Paragraph("Transcript", h2))
        for seg in segments:
            story.append(
                Paragraph(
                    f"<b>[{escape(_fmt_ts(seg.start_time))}] {escape(seg.speaker_name)}:</b> {escape(seg.text)}",
                    body,
                )
            )

    doc.build(story, onFirstPage=_draw_page_number, onLaterPages=_draw_page_number)
    return buf.getvalue()
