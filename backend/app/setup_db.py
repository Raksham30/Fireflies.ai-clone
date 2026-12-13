from datetime import timedelta
from sqlalchemy import inspect, select, func, text
from sqlalchemy.orm import Session
from .database import engine, DB_FILE
from .migrations import migrate_db
from .models import (
    Base,
    Workspace,
    User,
    Member,
    Meeting,
    Access,
    Participant,
    Chapter,
    Summary,
    Segment,
    Task,
    utcnow,
)
from .samples import PEOPLE, SAMPLES
from .library import visible_meetings


def seed(db):
    now = utcnow().replace(microsecond=0)
    db.add(Workspace(id=1, name="TechNova"))
    users = []
    for i, name in enumerate(PEOPLE, 1):
        user = User(id=i, name=name, email=name.split()[0].lower() + "@technova.com")
        users.append(user)
        db.add(user)
    db.flush()
    people = {}
    for user in users:
        db.add(
            Member(
                user_id=user.id,
                workspace_id=1,
                role="admin" if user.id == 1 else "member",
            )
        )
        people[user.name] = Participant(
            name=user.name, user_id=user.id, email=user.email
        )
    db.add_all(people.values())
    db.flush()
    for i, (title, _, platform, ids, topics, summary, script, tasks) in enumerate(
        SAMPLES
    ):
        names = [PEOPLE[j] for j in ids]
        rows = script.splitlines()
        times = [0]
        for row in rows:
            times.append(times[-1] + max(4, round(len(row.split()) / 2.4)))
        hosted = i in (0, 2, 4, 6)
        shared = i in (1, 3)
        meeting = Meeting(
            title=title,
            workspace_id=1,
            host_id=1 if hosted else ids[0] + 1,
            participants=[people[name] for name in names],
            meeting_date=now - timedelta(hours=[1, 4, 7, 25, 28, 50, 73, 96][i]),
            duration_seconds=times[-1],
            source="upload" if i in (0, 5) else platform.lower(),
            visibility="private" if hosted or shared else "workspace",
        )
        db.add(meeting)
        db.flush()
        mid = meeting.id
        if shared:
            db.add(Access(meeting_id=mid, user_id=1))
        for j, row in enumerate(rows):
            db.add(
                Segment(
                    meeting_id=mid,
                    speaker_name=names[j % len(names)],
                    text=row,
                    start_time=times[j],
                    end_time=times[j + 1],
                )
            )
        points = summary.split(". ")
        db.add(
            Summary(
                meeting_id=mid,
                overview=points[0].rstrip(".") + ".",
                summary=summary,
                key_points=points,
                decisions=[points[0]],
            )
        )
        for j, topic in enumerate(topics.split("|")):
            a = j * len(rows) // 3
            b = (j + 1) * len(rows) // 3
            db.add(
                Chapter(
                    meeting_id=mid,
                    title=topic,
                    description=rows[a],
                    start_time=times[a],
                    end_time=times[b],
                )
            )
        for k, item in enumerate(tasks):
            owner, task = item.split(" · ")
            db.add(
                Task(
                    meeting_id=mid,
                    title=task,
                    assignee_name=next(n for n in names if n.startswith(owner)),
                    is_completed=i % 3 == 1 and k == 0,
                )
            )


def initialize(bind=engine):
    existing = {
        t
        for t in inspect(bind).get_table_names()
        if not t.startswith("search_index")
    }
    expected = set(Base.metadata.tables)
    if existing and not existing.issubset(expected):
        raise RuntimeError(
            "Unexpected schema. Use a fresh DB_PATH or migrate the existing database."
        )
    Base.metadata.create_all(bind)
    migrate_db(bind)
    with Session(bind) as db, db.begin():
        if db.scalar(select(Workspace.id).limit(1)) is None:
            seed(db)
    with Session(bind) as db, db.begin():
        from .services.retrieval.search_index import backfill_search_index_if_empty

        backfill_search_index_if_empty(db)
    with bind.begin() as conn:
        from .services.retrieval.search_index import is_fts5_available

        if is_fts5_available(bind):
            conn.execute(text("INSERT INTO search_index(search_index) VALUES('optimize')"))

    with Session(bind) as db:
        return {
            scope: db.scalar(
                select(func.count()).select_from(visible_meetings(scope).subquery())
            )
            for scope in ["all", "my", "hosted", "shared"]
        }


if __name__ == "__main__":
    print(DB_FILE)
    print(initialize())
