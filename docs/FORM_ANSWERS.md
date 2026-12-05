# Claude Student Builds: draft form answers

These are drafts. Rewrite them in your own words, especially "How did you build it?", because it should describe what you actually did.

**Title**
Sanket: learn Indian Sign Language with your webcam and a Claude coach

**Category**
Games (Education and Social impact also fit)

**How did you build it?** (a few sentences)
Very few hearing people in India know even basic Indian Sign Language, and classes are hard to find, so I built Sanket with Claude Code: a browser game that watches your hands through the webcam and scores your ISL signs. MediaPipe tracks 21 points on each hand in the browser, and a k-nearest-neighbour matcher compares your hands with reference signs that you or a teacher record from the official ISLRTC videos, so it works for two-handed signs and never teaches a made-up version of a sign. You can practise letters, numbers and common words for stars, or play a 60-second Sign Sprint with speed bonuses and streaks. When you're stuck, Claude acts as a coach: it uses vision to compare a photo of your hands with your reference photo and tells you exactly what to fix, in English, Hindi or Hinglish. After each game it reads your results and writes a practice plan for your weakest signs. I chose the problem, decided to learn from recordings instead of shipping an untested model, and wrote down honestly what it can and can't recognise (it checks handshapes, not movement).

**Which Claude products did you use?**
Claude Code, Claude API

**Repo link**
https://github.com/Tarun-554/sanket

**Photos or video (optional)**
A 60 second screen recording works best: record five signs, show the meter going green in Learn mode, make one sign slightly wrong and press "Ask the coach", then play a round of Sign Sprint and show the practice plan. The screenshots in `docs/screenshots/` were taken in simulator mode, with no camera, so a recording with your real webcam is much better.
