import test from "node:test";
import assert from "node:assert/strict";
import { featurize, distance, classify, matchTarget, mirrorHands, scoreFromDistance, VECTOR_LENGTH } from "../../static/js/features.js";
import { hand, jitter } from "./helpers.mjs";

const OPEN = [true, true, true, true, true];
const FIST = [false, false, false, false, false];
const POINT = [false, true, false, false, false];
const VEE = [false, true, true, false, false];

function templatesFor(signId, shape, n = 6, opts = {}) {
  return Array.from({ length: n }, (_, i) => ({ signId, ...featurize([jitter(hand(shape, opts), 0.004, i + 7)]) }));
}

test("no hands gives no features", () => {
  assert.equal(featurize([]), null);
  assert.equal(featurize(null), null);
});

test("features ignore where the hand is and how big it is", () => {
  const a = featurize([hand(OPEN, { cx: 0.3, cy: 0.6, size: 0.08 })]);
  const b = featurize([hand(OPEN, { cx: 0.7, cy: 0.4, size: 0.2 })]);
  assert.equal(a.vec.length, VECTOR_LENGTH);
  assert.ok(distance(a, b) < 1e-9);
});

test("different handshapes are far apart", () => {
  const open = featurize([hand(OPEN)]);
  const fist = featurize([hand(FIST)]);
  assert.ok(distance(open, fist) > 0.3, `distance ${distance(open, fist)}`);
  assert.equal(scoreFromDistance(distance(open, open)), 1);
});

test("one hand never matches two hands", () => {
  const one = featurize([hand(OPEN)]);
  const two = featurize([hand(OPEN, { cx: 0.3 }), hand(OPEN, { cx: 0.7, handedness: "Left" })]);
  assert.equal(two.handCount, 2);
  assert.equal(distance(one, two), Infinity);
});

test("two-hand features do not depend on the order MediaPipe reports hands in", () => {
  const l = hand(FIST, { cx: 0.3 });
  const r = hand(POINT, { cx: 0.7 });
  assert.ok(distance(featurize([l, r]), featurize([r, l])) < 1e-9);
});

test("mirroring swaps handedness and flips x", () => {
  const [m] = mirrorHands([hand(OPEN, { cx: 0.2 })]);
  assert.equal(m.handedness, "Left");
  assert.ok(Math.abs(m.landmarks[0].x - 0.8) < 1e-9);
});

test("kNN picks the right sign for a noisy sample", () => {
  const templates = [...templatesFor("open", OPEN), ...templatesFor("fist", FIST), ...templatesFor("point", POINT), ...templatesFor("vee", VEE)];
  for (const [id, shape] of [["open", OPEN], ["fist", FIST], ["point", POINT], ["vee", VEE]]) {
    const sample = featurize([jitter(hand(shape, { cx: 0.4, size: 0.15 }), 0.006, 99)]);
    const r = classify(sample, templates);
    assert.equal(r.signId, id);
    assert.ok(r.score > 0.6, `${id} score ${r.score}`);
  }
});

test("matchTarget says correct only for the sign being shown", () => {
  const templates = [...templatesFor("point", POINT), ...templatesFor("vee", VEE)];
  const sample = featurize([hand(VEE)]);
  assert.equal(matchTarget(sample, templates, "vee").correct, true);
  const wrong = matchTarget(sample, templates, "point");
  assert.equal(wrong.correct, false);
  assert.equal(wrong.best, "vee");
  assert.equal(matchTarget(sample, templates, "never_recorded").score, 0);
  assert.equal(classify(sample, []), null);
});
