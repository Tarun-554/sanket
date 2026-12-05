import test from "node:test";
import assert from "node:assert/strict";
import { createGame, update, skip, isOver, timeLeft, holdProgress, summary, pointsFor, multiplier } from "../../static/js/game.js";

const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };

test("needs at least one sign", () => {
  assert.throws(() => createGame([], 0));
});

test("holding the sign long enough scores a hit and moves on", () => {
  const g = createGame(["a", "b", "c"], 0, { rng: seq(0) });
  assert.equal(g.target, "a");
  assert.equal(update(g, 1000, true), null); // hold starts
  assert.ok(holdProgress(g, 1350) > 0.4);
  const hit = update(g, 1700, true);
  assert.equal(hit.type, "hit");
  assert.equal(hit.sign, "a");
  assert.equal(hit.points, pointsFor(1000, 0));
  assert.notEqual(g.target, "a");
  assert.equal(g.streak, 1);
});

test("letting go resets the hold", () => {
  const g = createGame(["a", "b"], 0, { rng: seq(0) });
  update(g, 100, true);
  update(g, 500, false);
  assert.equal(holdProgress(g, 600), 0);
  assert.equal(update(g, 900, true), null);
});

test("faster answers and streaks are worth more", () => {
  assert.ok(pointsFor(0, 0) > pointsFor(4000, 0));
  assert.equal(pointsFor(10_000, 0), 100);
  assert.equal(multiplier(0), 1);
  assert.equal(multiplier(99), 2);
  assert.ok(pointsFor(0, 3) > pointsFor(0, 0));
});

test("skipping resets the streak and is counted", () => {
  const g = createGame(["a", "b"], 0, { rng: seq(0) });
  update(g, 0, true);
  update(g, 700, true);
  assert.equal(g.streak, 1);
  skip(g, 2000);
  assert.equal(g.streak, 0);
  assert.equal(g.bestStreak, 1);
  const s = Object.fromEntries(summary(g).map((r) => [r.sign_id, r]));
  assert.deepEqual(s.a, { sign_id: "a", attempts: 1, successes: 1, avg_ms: 0 });
  assert.equal(s.b.successes, 0);
  assert.equal(s.b.attempts, 1);
});

test("the game ends when time runs out", () => {
  const g = createGame(["a"], 0, { durationMs: 1000 });
  assert.equal(timeLeft(g, 400), 600);
  assert.ok(isOver(g, 1000));
  assert.equal(update(g, 1200, true), null);
});
