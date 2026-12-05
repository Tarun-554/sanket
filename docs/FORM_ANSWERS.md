# Claude Student Builds: draft form answers

These are drafts. Rewrite them in your own words, especially "How did you build it?", because it should describe what you actually did.

**Your name / Your email / Your school**
Fill in yourself (the school is a dropdown; pick "My school isn't listed" if yours isn't there).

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

**Names of any other students you built this with (optional)**
Leave blank if you built it alone.

**Photos or video (optional, links)**
A 60 second screen recording works best: record five signs, show the meter going green in Learn mode, make one sign slightly wrong and press "Ask the coach", then play a round of Sign Sprint and show the practice plan. The screenshots in `docs/screenshots/` were taken in simulator mode, with no camera, so a recording with your real webcam is much better.

**What other Claude features have you used, beyond this build? (optional)**
Tick only the ones you've really used, for example Projects or Voice mode.

**Any product or usability suggestions for Anthropic?** (required, "N/A" is allowed)
Draft: "It would help if Claude could see a live webcam stream during development, not just still frames, so testing a vision app like this didn't need a simulator. A quick way to measure accuracy with real users would also help student projects."
