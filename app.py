"""Sanket web app.

Run:  uvicorn app:app --reload   then open http://localhost:8000
Webcam frames are sent to Claude only when you press "Ask the coach". Hand
tracking runs entirely in your browser.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import List, Literal, Optional

import anthropic
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from sanket import coach as claude_coach
from sanket import signs
from sanket.coach import CoachError, Frame
from sanket.demo import demo_coach, demo_plan
from sanket.prompts import LANGUAGES

STATIC = Path(__file__).resolve().parent / "static"

app = FastAPI(title="Sanket")
app.mount("/static", StaticFiles(directory=STATIC), name="static")


def demo_mode() -> bool:
    return os.environ.get("SANKET_DEMO_MODE", "0") == "1"


def _api_error(exc: Exception) -> HTTPException:
    if isinstance(exc, CoachError):
        return HTTPException(400, str(exc))
    if isinstance(exc, anthropic.AuthenticationError) or (isinstance(exc, TypeError) and "auth" in str(exc).lower()):
        return HTTPException(503, "No valid Claude API credentials. Run `ant auth login` or set ANTHROPIC_API_KEY, or start with SANKET_DEMO_MODE=1.")
    if isinstance(exc, anthropic.RateLimitError):
        return HTTPException(429, "Too many requests right now. Please wait a minute and try again.")
    if isinstance(exc, anthropic.APIConnectionError):
        return HTTPException(502, "Could not reach the Claude API. Check your internet connection.")
    if isinstance(exc, anthropic.APIStatusError):
        return HTTPException(502, f"The Claude API returned an error: {exc.message}")
    raise exc


@app.get("/")
def index():
    return FileResponse(STATIC / "index.html")


@app.get("/api/config")
def config():
    return {"demo_mode": demo_mode(), "model": claude_coach.MODEL, "languages": LANGUAGES}


class CoachRequest(BaseModel):
    sign_id: str
    frame: str = Field(description="data: URL of a JPEG/PNG/WEBP webcam frame")
    reference: Optional[str] = None
    match_score: Optional[float] = Field(default=None, ge=0, le=1)
    lang: Literal["en", "hi", "hinglish"] = "en"


@app.post("/api/coach")
def coach(req: CoachRequest):
    if req.sign_id not in signs.by_id():
        raise HTTPException(400, "Unknown sign.")
    try:
        frame = Frame.from_data_url(req.frame, "webcam frame")
        reference = Frame.from_data_url(req.reference, "reference picture") if req.reference else None
        if demo_mode():
            return demo_coach(req.sign_id, req.match_score).model_dump()
        return claude_coach.coach(req.sign_id, frame, reference, req.match_score, req.lang).model_dump()
    except Exception as exc:  # noqa: BLE001 - mapped to a friendly HTTP error
        raise _api_error(exc)


class SignResult(BaseModel):
    sign_id: str
    attempts: int = Field(ge=0)
    successes: int = Field(ge=0)
    avg_ms: int = Field(default=0, ge=0)


class PlanRequest(BaseModel):
    results: List[SignResult] = Field(max_length=100)
    lang: Literal["en", "hi", "hinglish"] = "en"


@app.post("/api/plan")
def plan(req: PlanRequest):
    rows = [r.model_dump() for r in req.results]
    try:
        if not any(r["sign_id"] in signs.by_id() for r in rows):
            raise CoachError("Play a round first: there are no results to plan from.")
        if demo_mode():
            return demo_plan(rows).model_dump()
        return claude_coach.plan(rows, req.lang).model_dump()
    except Exception as exc:  # noqa: BLE001
        raise _api_error(exc)
