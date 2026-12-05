import base64

import pytest

from sanket import coach, signs
from sanket.coach import CoachError, Frame
from sanket.schema import CoachFeedback, PracticePlan
from tests.fakes import FakeClient

JPEG = "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8\xff fake jpeg").decode()
FEEDBACK = CoachFeedback(verdict="close", confidence="medium", what_i_see="x", fixes=["y"], encouragement="z")


def test_signs_file_is_consistent():
    data = signs.load()
    ids = [s["id"] for s in data["signs"]]
    assert len(ids) == len(set(ids))
    assert {s["category"] for s in data["signs"]} == {"alphabet", "number", "word"}
    assert len([i for i in ids if i.startswith("letter_")]) == 26
    assert signs.describe("letter_b") == "the fingerspelled letter B"
    assert signs.describe("word_thank_you") == 'the word "Thank you" (धन्यवाद)'


def test_frame_validation():
    assert Frame.from_data_url(JPEG).media_type == "image/jpeg"
    for bad in ["", "hello", "data:image/gif;base64,R0lG", "data:image/png;base64,***", "data:image/png;base64,"]:
        with pytest.raises(CoachError):
            Frame.from_data_url(bad)
    big = "data:image/png;base64," + base64.b64encode(b"0" * (coach.MAX_IMAGE_BYTES + 1)).decode()
    with pytest.raises(CoachError, match="5 MB"):
        Frame.from_data_url(big)


def test_coach_sends_reference_then_learner_frame():
    fake = FakeClient(FEEDBACK)
    out = coach.coach("letter_a", Frame.from_data_url(JPEG), Frame.from_data_url(JPEG), 0.42, "hinglish", client=fake)
    assert out == FEEDBACK
    call = fake.calls[0]
    assert call["model"] == "claude-opus-5-5"
    assert call["thinking"] == {"type": "adaptive"}
    assert call["output_format"] is CoachFeedback
    assert "temperature" not in call
    content = call["messages"][0]["content"]
    assert [b["type"] for b in content] == ["text", "image", "text", "image", "text"]
    assert content[0]["text"].startswith("Reference frame: the fingerspelled letter A")
    assert "42%" in content[-1]["text"] and "Hinglish" in content[-1]["text"]


def test_coach_without_reference_says_so():
    fake = FakeClient(FEEDBACK)
    coach.coach("number_3", Frame.from_data_url(JPEG), client=fake)
    content = fake.calls[0]["messages"][0]["content"]
    assert [b["type"] for b in content] == ["text", "image", "text"]
    assert "no reference frame" in content[-1]["text"]


def test_unknown_sign_and_refusal():
    with pytest.raises(CoachError):
        coach.coach("letter_zz", Frame.from_data_url(JPEG), client=FakeClient(FEEDBACK))
    with pytest.raises(CoachError, match="could not help"):
        coach.coach("letter_a", Frame.from_data_url(JPEG), client=FakeClient(None, stop_reason="refusal"))
    with pytest.raises(CoachError, match="could not be read"):
        coach.coach("letter_a", Frame.from_data_url(JPEG), client=FakeClient(None))


def test_plan_adds_labels_and_drops_unknown_signs():
    p = PracticePlan(headline="h", strengths=[], focus=[], warmup=[], challenge="c")
    fake = FakeClient(p)
    results = [{"sign_id": "word_water", "attempts": 3, "successes": 1, "avg_ms": 4000}, {"sign_id": "bogus", "attempts": 1, "successes": 1}]
    assert coach.plan(results, client=fake) == p
    text = fake.calls[0]["messages"][0]["content"][0]["text"]
    assert '"label": "Water"' in text and "bogus" not in text
    with pytest.raises(CoachError):
        coach.plan([{"sign_id": "bogus"}], client=fake)
