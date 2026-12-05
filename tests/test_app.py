import base64

import pytest
from fastapi.testclient import TestClient

import app as webapp
from sanket.schema import CoachFeedback, PracticePlan

JPEG = "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8\xff fake").decode()


@pytest.fixture()
def demo(monkeypatch):
    monkeypatch.setenv("SANKET_DEMO_MODE", "1")
    return TestClient(webapp.app)


@pytest.fixture()
def live(monkeypatch):
    monkeypatch.setenv("SANKET_DEMO_MODE", "0")
    return TestClient(webapp.app)


def test_pages_and_config(demo):
    assert "Sanket" in demo.get("/").text
    assert demo.get("/static/signs.json").json()["signs"]
    assert demo.get("/static/js/features.js").status_code == 200
    cfg = demo.get("/api/config").json()
    assert cfg["demo_mode"] is True and cfg["model"] == "claude-opus-5-5"


def test_demo_coach_and_plan(demo):
    r = demo.post("/api/coach", json={"sign_id": "letter_c", "frame": JPEG, "match_score": 0.9})
    assert r.status_code == 200, r.text
    assert r.json()["verdict"] == "looks_right"
    assert demo.post("/api/coach", json={"sign_id": "letter_c", "frame": JPEG}).json()["fixes"]
    plan = demo.post("/api/plan", json={"results": [
        {"sign_id": "letter_a", "attempts": 2, "successes": 2, "avg_ms": 1200},
        {"sign_id": "word_help", "attempts": 3, "successes": 1, "avg_ms": 4800},
    ]}).json()
    assert plan["focus"][0]["sign_id"] == "word_help"


def test_bad_requests(demo):
    assert demo.post("/api/coach", json={"sign_id": "nope", "frame": JPEG}).status_code == 400
    assert demo.post("/api/coach", json={"sign_id": "letter_a", "frame": "not an image"}).status_code == 400
    assert demo.post("/api/coach", json={"sign_id": "letter_a", "frame": JPEG, "lang": "fr"}).status_code == 422
    assert demo.post("/api/plan", json={"results": []}).status_code == 400
    assert demo.post("/api/plan", json={"results": [{"sign_id": "letter_a", "attempts": -1, "successes": 0}]}).status_code == 422


def test_live_mode_calls_claude(live, monkeypatch):
    seen = {}

    def fake_coach(sign_id, frame, reference, score, lang):
        seen.update(sign_id=sign_id, has_ref=reference is not None, score=score, lang=lang)
        return CoachFeedback(verdict="not_yet", confidence="low", what_i_see="a", fixes=["b"], encouragement="c")

    monkeypatch.setattr(webapp.claude_coach, "coach", fake_coach)
    r = live.post("/api/coach", json={"sign_id": "word_yes", "frame": JPEG, "reference": JPEG, "match_score": 0.3, "lang": "hi"})
    assert r.status_code == 200 and r.json()["verdict"] == "not_yet"
    assert seen == {"sign_id": "word_yes", "has_ref": True, "score": 0.3, "lang": "hi"}

    monkeypatch.setattr(webapp.claude_coach, "plan", lambda rows, lang: PracticePlan(headline="h", strengths=[], focus=[], warmup=[], challenge="c"))
    assert live.post("/api/plan", json={"results": [{"sign_id": "letter_a", "attempts": 1, "successes": 1}]}).json()["headline"] == "h"


def test_missing_credentials_gives_friendly_error(live, monkeypatch):
    def boom(*a, **k):
        raise TypeError("Could not resolve authentication method")

    monkeypatch.setattr(webapp.claude_coach, "coach", boom)
    r = live.post("/api/coach", json={"sign_id": "word_yes", "frame": JPEG})
    assert r.status_code == 503 and "ant auth login" in r.json()["detail"]
