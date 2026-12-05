"""Canned answers for demo mode (SANKET_DEMO_MODE=1), so the app can be tried without an API key."""

from __future__ import annotations

from typing import List, Optional

from . import signs
from .schema import CoachFeedback, FocusSign, PracticePlan


def demo_coach(sign_id: str, match_score: Optional[float]) -> CoachFeedback:
    label = signs.by_id()[sign_id]["label"]
    score = match_score or 0
    if score >= 0.75:
        return CoachFeedback(
            verdict="looks_right",
            confidence="medium",
            what_i_see=f"(Demo answer) Your hands are clearly visible and the shape is close to your reference for {label}.",
            fixes=[],
            encouragement="Nicely done! Try it a little faster next time.",
        )
    return CoachFeedback(
        verdict="close",
        confidence="low",
        what_i_see=f"(Demo answer) I can see your hands, but the shape differs from your reference for {label}.",
        fixes=[
            "Compare your thumb with the reference picture: it is often the thumb that is off.",
            "Turn your palm so it faces the same way as in the reference.",
            "Keep both hands inside the frame, about chest height.",
        ],
        encouragement="You're almost there. Hold it steady for a second.",
    )


def demo_plan(results: List[dict]) -> PracticePlan:
    known = signs.by_id()
    rows = [r for r in results if r.get("sign_id") in known]
    def weakness(r):
        return (r["successes"] / max(r["attempts"], 1), -r.get("avg_ms", 0))
    weakest = sorted(rows, key=weakness)[:3]
    best = sorted(rows, key=weakness, reverse=True)[:2]
    return PracticePlan(
        headline="(Demo answer) Good game! You're building a solid base.",
        strengths=[f"You got {known[r['sign_id']]['label']} quickly." for r in best],
        focus=[
            FocusSign(
                sign_id=r["sign_id"],
                why=f"{r['successes']} of {r['attempts']} right, about {round(r.get('avg_ms', 0) / 1000, 1)} s each.",
                drill="Watch your reference, then sign it slowly five times, then five times at normal speed.",
            )
            for r in weakest
        ],
        warmup=["Shake out your hands and wrists.", "Sign your three easiest signs once each.", "Check your camera shows both hands."],
        challenge="Beat your best streak by two in the next game.",
    )
