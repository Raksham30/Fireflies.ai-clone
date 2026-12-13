from contextlib import asynccontextmanager
import os
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import update
from sqlalchemy.orm import Session
from .database import engine
from .migrations import migrate_db
from .models import Meeting
from .routers import (
    analytics,
    annotations,
    channels,
    chats,
    exports,
    meetings,
    search,
    tasks,
    users,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    migrate_db(engine)
    # Recover any stale 'processing' or 'pending' meetings interrupted by an unexpected restart
    with Session(engine) as db, db.begin():
        db.execute(
            update(Meeting)
            .where(Meeting.ai_status.in_(["pending", "processing"]))
            .values(ai_status="fallback", ai_error_code="interrupted")
        )
    yield


app = FastAPI(
    title="Fireflies Meeting Workspace API",
    version="1.0.0",
    description="REST API for Fireflies.ai clone (TechNova Workspace).",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

frontend_origin = os.environ.get("FRONTEND_ORIGIN", "http://localhost:3000")
allowed_origins = [
    origin.strip()
    for origin in frontend_origin.split(",")
    if origin.strip()
]
if "http://127.0.0.1:3000" not in allowed_origins:
    allowed_origins.append("http://127.0.0.1:3000")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://fireflies-ai-clone-nu.vercel.app", 
        
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, _exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected internal server error occurred."},
    )


@app.get("/api/health", tags=["health"])
def health_check() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(users.router, prefix="/api")
app.include_router(meetings.router, prefix="/api")
app.include_router(tasks.router, prefix="/api")
app.include_router(chats.router, prefix="/api")
app.include_router(search.router, prefix="/api")
app.include_router(channels.router, prefix="/api")
app.include_router(annotations.router, prefix="/api")
app.include_router(exports.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")
