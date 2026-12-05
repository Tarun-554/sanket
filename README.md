# 🤟 Sanket (संकेत)

**Learn Indian Sign Language with your webcam, a scoring game and a Claude coach.**

Millions of Indians are Deaf or hard of hearing, yet very few hearing people know even basic Indian Sign Language (ISL), and classes are hard to find outside big cities. Sanket turns practice into a game you can play in a browser:

- **Webcam hand tracking in the browser.** MediaPipe finds 21 points on each hand, 30 times a second, on your own device.
- **Learn mode.** Pick a letter, number or word, hold the sign, and a meter shows how close you are. Three green holds earn three stars.
- **Sign Sprint game.** Signs appear one after another; hold each one until the ring fills. Faster answers score more, and streaks multiply your points.
- **Claude as your coach.** Press *Ask the coach* and Claude looks at a photo of your hands next to your reference picture and tells you exactly what to fix ("bend your thumb across your palm"), in English, Hindi or Hinglish.
- **A practice plan after every game.** Claude reads your results (which signs you skipped, which were slow) and writes a short plan with drills for your weakest signs.
- **Teacher packs.** A teacher records the signs once and shares a file; the whole class imports it.

> Sanket is a practice tool, not a replacement for a Deaf ISL teacher. Signs vary between regions. Always learn the sign itself from an official source such as [ISLRTC](https://islrtc.nic.in/).

| Learn, with Claude's feedback | Sign Sprint | Recording your reference signs | Results and practice plan |
|---|---|---|---|
| ![Learn](docs/screenshots/1-learn-coach.png) | ![Play](docs/screenshots/2-play.png) | ![Record](docs/screenshots/3-record.png) | ![Plan](docs/screenshots/4-results-plan.png) |

*These screenshots were taken in simulator mode, with synthetic hands and no camera, and with demo coach answers.*

---

## How it works

```
 webcam ──► MediaPipe Hand Landmarker (in the browser, 21 points per hand)
                    │
                    ▼
        features.js: normalise each hand (position and size removed),
        order hands left to right, add where hand 2 is relative to hand 1
                    │
                    ▼
        k-nearest neighbours against YOUR recorded examples ──► match % ──► game.js (score, streak, timer)
                    │
     "Ask the coach" │ one JPEG frame + your reference frame
                    ▼
        FastAPI ──► Claude API (claude-opus-5-5, vision + structured output) ──► verdict, what I see, up to 3 fixes
        game results ──► Claude API ──► practice plan
```

### Why Sanket learns signs from recordings instead of shipping a model

There is no large, openly licensed ISL dataset I could train on and check properly, and a model that is confidently wrong would teach people the wrong signs. So Sanket does something simpler and more honest:

1. You (or your teacher) watch the official ISLRTC video for a sign and **record it** in Sanket for about 4 seconds. Sanket stores about 36 frames of hand positions and one reference photo, in your browser only.
2. Sanket then scores you against those recordings using k-nearest neighbours on normalised hand landmarks. This works for one-handed and two-handed signs and needs no training step.
3. **Claude compares your photo with your reference photo**, so it doesn't have to rely on its own memory of ISL. When there's no reference, Claude says its confidence is low and points you to ISLRTC.

### What is recognised, and how accurately

Please read this before relying on the scores:

- **The starter list has 54 signs**: the alphabet A to Z, the numbers 1 to 10, and 18 common words (Hello, Thank you, Sorry, Please, Yes, No, Good, Help, Water, Food, Friend, Family, Teacher, Name, Home, School, Doctor, Happy). A sign is scored only after it has been recorded.
- **It matches handshapes, not movement.** Many ISL words move (for example, a sign might be tapped or circled). Sanket compares still poses, so for moving signs it checks the key handshape only, and Claude also sees only one still frame.
- **Accuracy hasn't been measured on real signers yet.** The automated tests use synthetic hands. Handshapes that look clearly different should separate well, but signs that differ only by a small finger contact or by movement are likely to be confused, and results depend on lighting, camera angle and how carefully the references were recorded. The pass mark is "Sanket's best guess *and* at least 60% similar"; you can tune `MATCH_THRESHOLD` and `ZERO_SCORE_DISTANCE` in `static/js/features.js`.
- **Claude's feedback is a coach's opinion from one photo**, not a certified assessment. It reports its own confidence (low, medium or high).

---

## Quick start

You need Python 3.10 or newer, a webcam, and Chrome, Edge or Firefox. The page loads MediaPipe from a CDN, so you need internet the first time.

```bash
git clone https://github.com/Tarun-554/sanket.git
cd sanket
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### Try it without an API key (demo mode)

```bash
SANKET_DEMO_MODE=1 uvicorn app:app        # Windows PowerShell: $env:SANKET_DEMO_MODE=1; uvicorn app:app
```

Open http://localhost:8000 and press **Start camera**. Hand tracking, recording, Learn mode and the game all work fully; the coach gives example answers.

No webcam? Open **http://localhost:8000/?simulate** and press keys 1 to 6 to switch between synthetic hand shapes. (These are test patterns, not real ISL signs.)

### Run it with the Claude coach

Sign in to the Claude API with `ant auth login` (no key to copy), or create an API key at [platform.claude.com](https://platform.claude.com) and set it:

```bash
export ANTHROPIC_API_KEY=sk-ant-...   # Windows PowerShell: $env:ANTHROPIC_API_KEY="sk-ant-..."
uvicorn app:app
```

### A 2-minute demo

1. Go to **Record signs**. For five or six signs (for example A, B, C, Hello and Thank you), watch the ISLRTC video, press **● Record** and hold the sign. Sanket moves to the next sign automatically.
2. Go to **Learn**, pick one of them and make the sign: the meter turns green and you earn a star. Make it slightly wrong and press **Ask the coach** to see Claude's fixes.
3. Go to **Play**, press **Start** and sign as many as you can in 60 seconds. Then press **Get my practice plan**.

---

## Project layout

- **`static/js/features.js`**: turns landmarks into a feature vector (each hand translated to its wrist and scaled by palm size; depth counts for half because one webcam measures it badly), and runs k-nearest-neighbour matching. Pure functions, tested with Node.
- **`static/js/game.js`**: Sign Sprint rules: hold time, speed bonus, streak multiplier, skips and per-sign results. Pure functions, tested with Node.
- **`static/js/app.js`**: the webcam, MediaPipe, drawing, and the Learn, Record and Play screens. Recordings and stars are stored in `localStorage`.
- **`static/js/simulate.js`**: synthetic hands for tests and for `?simulate`.
- **`static/signs.json`**: the 54 signs, shared by the browser and the server.
- **`sanket/coach.py`**: the Claude API calls. It sends the reference and the learner frame as image blocks and asks for a `CoachFeedback` or `PracticePlan` (Pydantic models in `sanket/schema.py`) using structured outputs, with adaptive thinking, streaming and server-side refusal fallback.
- **`sanket/prompts.py`**: the coach's instructions: compare against the reference, judge only what's visible, say when movement can't be checked, never comment on appearance, and keep it kind.
- **`app.py`**: the FastAPI server: `/api/coach`, `/api/plan` and the static files.

## Tests

```bash
pip install -r requirements-dev.txt
pytest        # server and Claude calls, with a fake Claude client (no API key needed)
npm test      # hand features and game rules, with Node's built-in test runner (no npm install needed)
```

## Privacy

- Hand tracking runs entirely in your browser. Video is never uploaded.
- A single photo (and your reference photo for that sign) is sent to the Claude API **only when you press *Ask the coach***. The server doesn't store it.
- Recordings stay in your browser's storage. Exported sign packs contain hand-position numbers, and pictures only if you tick "include pictures".

## Built with

- **Claude Code**: used to design, write and test the whole project, including the browser test runs
- **Claude API**: vision (comparing two webcam frames), structured outputs, adaptive thinking, streaming and server-side refusal fallback, with `claude-opus-5-5`
- **MediaPipe Hand Landmarker** (Apache 2.0) for hand tracking in the browser

## Ideas for later

- Measure accuracy with a group of Deaf signers and publish the confusion matrix
- Movement-aware matching (compare short sequences of frames) for word signs
- Ready-made sign packs recorded by Deaf ISL teachers

## Licence

MIT. See [LICENSE](LICENSE).
