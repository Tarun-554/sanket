"""The signs Sanket teaches. static/signs.json is shared with the browser."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Dict

SIGNS_FILE = Path(__file__).resolve().parent.parent / "static" / "signs.json"


@lru_cache(maxsize=1)
def load() -> dict:
    return json.loads(SIGNS_FILE.read_text(encoding="utf-8"))


def by_id() -> Dict[str, dict]:
    return {s["id"]: s for s in load()["signs"]}


def describe(sign_id: str) -> str:
    """A short human description, such as 'the letter B' or 'the word "Thank you" (धन्यवाद)'."""
    s = by_id()[sign_id]
    hindi = f" ({s['hindi']})" if s.get("hindi") else ""
    kind = {"alphabet": "the fingerspelled letter", "number": "the number", "word": "the word"}[s["category"]]
    label = f'"{s["label"]}"' if s["category"] == "word" else s["label"]
    return f"{kind} {label}{hindi}"
