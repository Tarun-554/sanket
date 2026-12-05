"""What Claude returns. These models are the contract with the browser (static/js/app.js)."""

from __future__ import annotations

from typing import List, Literal

from pydantic import BaseModel, Field


class CoachFeedback(BaseModel):
    """Claude's feedback on one webcam frame of the learner signing."""

    verdict: Literal["looks_right", "close", "not_yet", "cant_see_hands"] = Field(
        description="looks_right: matches the reference. close: right idea, one or two details off. "
        "not_yet: a different handshape or position. cant_see_hands: hands missing, cut off or too blurry."
    )
    confidence: Literal["low", "medium", "high"] = Field(
        description="How sure you are, given one still frame. Use low when there is no reference picture."
    )
    what_i_see: str = Field(description="One or two sentences describing the learner's hands as they are in the frame.")
    fixes: List[str] = Field(
        description="Up to three concrete, physical corrections, most important first (finger, thumb, palm direction, "
        "position, which hand). Empty if it looks right."
    )
    encouragement: str = Field(description="One short, warm sentence.")


class FocusSign(BaseModel):
    sign_id: str = Field(description="The sign_id exactly as given in the results.")
    why: str = Field(description="What the numbers show about this sign, in one sentence.")
    drill: str = Field(description="A short practice exercise for this sign, two minutes or less.")


class PracticePlan(BaseModel):
    """A practice plan from one game's results."""

    headline: str = Field(description="One encouraging sentence that sums up the game.")
    strengths: List[str] = Field(description="One to three things that went well, naming signs.")
    focus: List[FocusSign] = Field(description="The two to four signs to practise next, weakest first.")
    warmup: List[str] = Field(description="Three quick warm-up steps for the next session.")
    challenge: str = Field(description="One fun goal for the next game, such as a score or streak to beat.")
