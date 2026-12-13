from collections import Counter, defaultdict
from datetime import timedelta
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload
from ..database import get_db
from ..dependencies import CurrentUserContext, get_current_user
from ..library import visible_meetings
from ..models import Meeting, Task, utcnow
from ..repositories.meeting_repository import get_accessible_meeting, get_meeting_segments

router = APIRouter(tags=["analytics"])


@router.get("/meetings/{meeting_id}/analytics")
def get_meeting_analytics(
    meeting_id: int,
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> dict:
    meeting = get_accessible_meeting(
        db, meeting_id, user_id=current_user.id, workspace_id=current_user.workspace_id
    )
    if meeting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found.",
        )

    segments = get_meeting_segments(db, meeting_id)
    speaker_stats: dict[str, dict] = {}
    total_words = 0
    total_attributed_seconds = 0

    for seg in segments:
        dur = max(0, seg.end_time - seg.start_time)
        words = len(seg.text.split())
        total_words += words
        total_attributed_seconds += dur

        entry = speaker_stats.setdefault(
            seg.speaker_name,
            {
                "speaker_name": seg.speaker_name,
                "speaking_seconds": 0,
                "word_count": 0,
                "turn_count": 0,
                "longest_turn_seconds": 0,
            },
        )
        entry["speaking_seconds"] += dur
        entry["word_count"] += words
        entry["turn_count"] += 1
        if dur > entry["longest_turn_seconds"]:
            entry["longest_turn_seconds"] = dur

    denom = total_attributed_seconds if total_attributed_seconds > 0 else 1
    speakers_out = []
    for entry in sorted(
        speaker_stats.values(), key=lambda x: x["speaking_seconds"], reverse=True
    ):
        sec = entry["speaking_seconds"]
        pct = round((sec / denom) * 100, 1) if total_attributed_seconds > 0 else 0.0
        wpm = round((entry["word_count"] / sec) * 60) if sec >= 5 else None
        speakers_out.append(
            {
                **entry,
                "speaking_percentage": pct,
                "estimated_wpm": wpm,
            }
        )

    return {
        "meeting_id": meeting.id,
        "duration_seconds": meeting.duration_seconds,
        "total_words": total_words,
        "speaker_count": len(speakers_out),
        "segment_count": len(segments),
        "is_estimated": True,
        "speakers": speakers_out,
    }


@router.get("/analytics/workspace")
def get_workspace_analytics(
    range_filter: Literal["7d", "30d", "all"] = Query(default="all", alias="range"),
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> dict:
    now = utcnow()
    query = visible_meetings(
        "all", user_id=current_user.id, workspace_id=current_user.workspace_id
    )
    if range_filter == "7d":
        query = query.where(Meeting.meeting_date >= now - timedelta(days=7))
    elif range_filter == "30d":
        query = query.where(Meeting.meeting_date >= now - timedelta(days=30))

    meetings = list(
        db.scalars(
            query.options(selectinload(Meeting.participants)).order_by(
                Meeting.meeting_date.asc()
            )
        )
    )
    meeting_ids = [m.id for m in meetings]

    total_meetings = len(meetings)
    total_duration = sum(m.duration_seconds for m in meetings)
    avg_duration = round(total_duration / total_meetings) if total_meetings > 0 else 0

    week_cutoff = now - timedelta(days=7)
    meetings_this_week = sum(1 for m in meetings if m.meeting_date >= week_cutoff)

    by_day: dict[str, int] = defaultdict(int)
    participant_counts: Counter[str] = Counter()
    for m in meetings:
        by_day[m.meeting_date.strftime("%Y-%m-%d")] += 1
        for p in m.participants:
            participant_counts[p.name] += 1

    completed_tasks = 0
    pending_tasks = 0
    if meeting_ids:
        for t in db.scalars(select(Task).where(Task.meeting_id.in_(meeting_ids))):
            if t.is_completed:
                completed_tasks += 1
            else:
                pending_tasks += 1

    total_tasks = completed_tasks + pending_tasks
    completion_rate = (
        round((completed_tasks / total_tasks) * 100, 1) if total_tasks > 0 else 0.0
    )

    return {
        "range": range_filter,
        "total_meetings": total_meetings,
        "total_duration_seconds": total_duration,
        "average_duration_seconds": avg_duration,
        "meetings_this_week": meetings_this_week,
        "completed_tasks": completed_tasks,
        "pending_tasks": pending_tasks,
        "task_completion_rate": completion_rate,
        "meetings_by_day": [
            {"date": d, "count": c} for d, c in sorted(by_day.items())
        ],
        "top_participants": [
            {"name": name, "meeting_count": count}
            for name, count in participant_counts.most_common(6)
        ],
    }
