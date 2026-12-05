# Sanket: notes for Claude Code

- Python 3.10+ backend (FastAPI) in `app.py` and `sanket/`; the game itself is plain ES modules in `static/js/` with no build step.
- Tests: `pytest` (fake Claude client, no API key needed) and `npm test` (Node 18+ built-in test runner, no dependencies).
- Run: `uvicorn app:app --reload`. `SANKET_DEMO_MODE=1` makes the coach return example answers. `http://localhost:8000/?simulate` replaces the webcam with synthetic hands (keys 1 to 6).
- `static/js/features.js` and `static/js/game.js` must stay pure (no DOM) so the Node tests can import them. DOM code goes in `static/js/app.js`.
- `sanket/schema.py` is the contract with the browser: if you change it, update `askCoach` / `getPlan` in `static/js/app.js` and `sanket/demo.py`.
- `static/signs.json` is shared by the browser and the server. Don't add handshape descriptions unless they are checked against an official ISLRTC source; Sanket learns signs from recordings on purpose.
- Default model is `claude-opus-5-5` (override with `SANKET_MODEL`). Don't add `temperature` or thinking budgets: the model rejects them.
- Webcam frames leave the browser only when the learner presses "Ask the coach". Keep it that way.
