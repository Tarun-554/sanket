"""Talks to the Claude API: coach one webcam frame, and plan the next practice session."""

from __future__ import annotations

import base64
import binascii
import json
import os
import re
from dataclasses import dataclass
from typing import List, Optional

import anthropic

from . import signs
from .prompts import COACH_SYSTEM, PLAN_SYSTEM, language_instruction
from .schema import CoachFeedback, PracticePlan

MODEL = os.environ.get("SANKET_MODEL", "claude-opus-5-5")
# If a safety classifier declines a request, the API retries it on a
# suitable fallback model inside the same call.
FALLBACK_BETA = "server-side-fallback-2026-07-01"

IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024
DATA_URL = re.compile(r"^data:(image/[a-z]+);base64,(.+)$", re.DOTALL)


class CoachError(Exception):
    """A problem worth showing to the user as-is."""


@dataclass
class Frame:
    media_type: str
    data: bytes

    @classmethod
    def from_data_url(cls, url: str, what: str = "frame") -> "Frame":
        m = DATA_URL.match(url or "")
        if not m:
            raise CoachError(f"The {what} is not an image.")
        media_type, b64 = m.groups()
        if media_type not in IMAGE_TYPES:
            raise CoachError(f"The {what} must be a JPEG, PNG or WEBP image.")
        try:
            data = base64.b64decode(b64, validate=True)
        except (binascii.Error, ValueError):
            raise CoachError(f"The {what} could not be read.")
        if not data:
            raise CoachError(f"The {what} is empty.")
        if len(data) > MAX_IMAGE_BYTES:
            raise CoachError(f"The {what} is larger than 5 MB.")
        return cls(media_type, data)

    def to_block(self) -> dict:
        return {
            "type": "image",
            "source": {"type": "base64", "media_type": self.media_type, "data": base64.standard_b64encode(self.data).decode("ascii")},
        }


def _client() -> anthropic.Anthropic:
    # Credentials come from ANTHROPIC_API_KEY or an `ant auth login` profile.
    return anthropic.Anthropic()


def _structured(system: str, content: List[dict], output_format, effort: str, client=None):
    client = client or _client()
    with client.beta.messages.stream(
        model=MODEL,
        max_tokens=16000,
        system=system,
        thinking={"type": "adaptive"},
        output_config={"effort": effort},
        output_format=output_format,
        betas=[FALLBACK_BETA],
        fallbacks="default",
        messages=[{"role": "user", "content": content}],
    ) as stream:
        message = stream.get_final_message()
    if message.stop_reason == "refusal":
        raise CoachError("Claude could not help with this request.")
    if message.stop_reason == "max_tokens":
        raise CoachError("Claude's answer was cut off. Please try again.")
    parsed = message.parsed_output
    if parsed is None:
        raise CoachError("Claude's answer could not be read. Please try again.")
    return parsed


def coach(
    sign_id: str,
    frame: Frame,
    reference: Optional[Frame] = None,
    match_score: Optional[float] = None,
    lang: str = "en",
    client=None,
) -> CoachFeedback:
    """Ask Claude whether the learner's frame shows the sign, and how to fix it."""
    if sign_id not in signs.by_id():
        raise CoachError("Unknown sign.")
    target = signs.describe(sign_id)
    content: List[dict] = []
    if reference is not None:
        content += [{"type": "text", "text": f"Reference frame: {target}, signed correctly."}, reference.to_block()]
    content += [{"type": "text", "text": f"The learner trying {target}:"}, frame.to_block()]
    notes = [] if reference is not None else ["There is no reference frame for this sign."]
    if match_score is not None:
        notes.append(
            f"Sanket's hand-tracking matcher scored this frame {round(match_score * 100)}% similar to the learner's recorded "
            "examples (a rough geometric score; trust your own eyes over it)."
        )
    notes.append("How is my sign? " + language_instruction(lang))
    content.append({"type": "text", "text": "\n".join(notes)})
    return _structured(COACH_SYSTEM, content, CoachFeedback, "low", client)


def plan(results: List[dict], lang: str = "en", client=None) -> PracticePlan:
    """Turn one game's per-sign results into a practice plan."""
    known = signs.by_id()
    rows = []
    for r in results:
        if r.get("sign_id") in known:
            rows.append({**r, "label": known[r["sign_id"]]["label"], "category": known[r["sign_id"]]["category"]})
    if not rows:
        raise CoachError("Play a round first: there are no results to plan from.")
    content = [
        {
            "type": "text",
            "text": "My results from one game of Sign Sprint (avg_ms is the average time to get each sign right):\n"
            + json.dumps(rows, ensure_ascii=False, indent=1)
            + "\n\nWhat should I practise next? "
            + language_instruction(lang),
        }
    ]
    return _structured(PLAN_SYSTEM, content, PracticePlan, "medium", client)
