from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..database import get_db
from ..dependencies import CurrentUserContext, get_current_user
from ..library import visible_meetings
from ..models import Meeting
from ..schemas.organization import SearchResponse, SearchResultItem
from ..services.retrieval.search_index import search_fts

router = APIRouter(prefix="/search", tags=["search"])


@router.get("", response_model=SearchResponse)
def global_search(
    q: str = Query(default="", max_length=200),
    type_filter: str | None = Query(default=None, alias="type"),
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: CurrentUserContext = Depends(get_current_user),
) -> SearchResponse:
    cleaned = q.strip()
    if not cleaned:
        return SearchResponse(query="", total=0, items=[])

    accessible_ids = list(
        db.scalars(
            visible_meetings(
                "all",
                user_id=current_user.id,
                workspace_id=current_user.workspace_id,
            ).with_only_columns(Meeting.id)
        )
    )
    if not accessible_ids:
        return SearchResponse(query=cleaned, total=0, items=[])

    source_types = (
        [t.strip() for t in type_filter.split(",") if t.strip()]
        if type_filter
        else None
    )
    hits = search_fts(
        db,
        cleaned,
        accessible_meeting_ids=accessible_ids,
        source_types=source_types,
        limit=limit,
    )

    meetings_by_id = {
        m.id: m
        for m in db.scalars(
            select(Meeting).where(Meeting.id.in_([h.meeting_id for h in hits]))
        )
    }

    items: list[SearchResultItem] = []
    for h in hits:
        m = meetings_by_id.get(h.meeting_id)
        if m is None:
            continue
        items.append(
            SearchResultItem(
                meeting_id=m.id,
                meeting_title=m.title,
                meeting_date=m.meeting_date,
                source_type=h.source_type,
                source_id=h.source_id,
                segment_id=h.segment_id,
                timestamp=h.timestamp,
                speaker_name=h.speaker_name,
                snippet=h.snippet,
            )
        )

    return SearchResponse(query=cleaned, total=len(items), items=items)
