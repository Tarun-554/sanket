// Turns MediaPipe hand landmarks into a feature vector and matches it
// against recorded examples with k-nearest neighbours.
//
// Pure functions only (no DOM), so they run in the browser and in `node --test`.

export const POINTS_PER_HAND = 21;
export const DIMS_PER_HAND = (POINTS_PER_HAND - 1) * 3; // wrist is the origin, so it is dropped
export const VECTOR_LENGTH = DIMS_PER_HAND * 2 + 2; // two hands + where hand 2 is relative to hand 1
const Z_WEIGHT = 0.5; // depth from a single webcam is noisy, so it counts for less
const RELATIVE_WEIGHT = 0.5;

// A distance this big or bigger scores 0%. Tuned by hand on a laptop webcam:
// the same sign held twice is usually 0.05 to 0.15 apart, different signs 0.3 or more.
export const ZERO_SCORE_DISTANCE = 0.5;
export const MATCH_THRESHOLD = 0.6;

function dist2d(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Mirror hands left to right, for left-handed signers. */
export function mirrorHands(hands) {
  return hands.map((h) => ({
    handedness: h.handedness === "Left" ? "Right" : h.handedness === "Right" ? "Left" : h.handedness,
    landmarks: h.landmarks.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z })),
  }));
}

/** The size of a hand: wrist to the base of the middle finger. */
export function handScale(landmarks) {
  return dist2d(landmarks[0], landmarks[9]) || 1e-6;
}

/** One hand's shape, independent of where it is in the frame and how big it is. */
export function normaliseHand(landmarks) {
  if (!landmarks || landmarks.length !== POINTS_PER_HAND) {
    throw new Error(`expected ${POINTS_PER_HAND} landmarks, got ${landmarks ? landmarks.length : 0}`);
  }
  const o = landmarks[0];
  const s = handScale(landmarks);
  const out = [];
  for (let i = 1; i < POINTS_PER_HAND; i++) {
    const p = landmarks[i];
    out.push((p.x - o.x) / s, (p.y - o.y) / s, ((p.z - o.z) / s) * Z_WEIGHT);
  }
  return out;
}

/**
 * Feature vector for up to two hands.
 * hands: [{ landmarks: [{x,y,z} x 21], handedness: "Left" | "Right" }]
 * Returns { handCount, vec } or null when no hand is visible.
 */
export function featurize(hands, { mirror = false } = {}) {
  if (!hands || hands.length === 0) return null;
  let hs = mirror ? mirrorHands(hands) : hands;
  // Order by position in the frame rather than by MediaPipe's handedness
  // label, which flips easily when hands overlap.
  hs = [...hs].sort((a, b) => a.landmarks[0].x - b.landmarks[0].x).slice(0, 2);
  const vec = new Array(VECTOR_LENGTH).fill(0);
  hs.forEach((h, i) => {
    normaliseHand(h.landmarks).forEach((v, j) => (vec[i * DIMS_PER_HAND + j] = v));
  });
  if (hs.length === 2) {
    const [a, b] = hs.map((h) => h.landmarks);
    const s = (handScale(a) + handScale(b)) / 2;
    vec[DIMS_PER_HAND * 2] = ((b[0].x - a[0].x) / s) * RELATIVE_WEIGHT;
    vec[DIMS_PER_HAND * 2 + 1] = ((b[0].y - a[0].y) / s) * RELATIVE_WEIGHT;
  }
  return { handCount: hs.length, vec };
}

/** Root-mean-square distance. Infinity when one sample has one hand and the other two. */
export function distance(a, b) {
  if (!a || !b || a.handCount !== b.handCount) return Infinity;
  const n = a.handCount === 2 ? VECTOR_LENGTH : DIMS_PER_HAND;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const d = a.vec[i] - b.vec[i];
    sum += d * d;
  }
  return Math.sqrt(sum / n);
}

/** 0 to 1, where 1 is a perfect match. */
export function scoreFromDistance(d) {
  if (!Number.isFinite(d)) return 0;
  return Math.max(0, Math.min(1, 1 - d / ZERO_SCORE_DISTANCE));
}

/**
 * Classify a sample against recorded examples.
 * templates: [{ signId, handCount, vec }]
 * Returns { signId, score, nearest: {signId: distance} } or null.
 */
export function classify(sample, templates, k = 5) {
  if (!sample || !templates || templates.length === 0) return null;
  const nearest = {};
  const scored = [];
  for (const t of templates) {
    const d = distance(sample, t);
    if (!Number.isFinite(d)) continue;
    scored.push([d, t.signId]);
    if (!(t.signId in nearest) || d < nearest[t.signId]) nearest[t.signId] = d;
  }
  if (scored.length === 0) return null;
  scored.sort((x, y) => x[0] - y[0]);
  const votes = {};
  for (const [d, id] of scored.slice(0, k)) votes[id] = (votes[id] || 0) + 1 / (d + 1e-3);
  const signId = Object.keys(votes).reduce((x, y) => (votes[x] >= votes[y] ? x : y));
  return { signId, score: scoreFromDistance(nearest[signId]), nearest };
}

/**
 * How well the sample matches one target sign: its score, and whether it
 * counts as correct (the target is the best guess and the score is high enough).
 */
export function matchTarget(sample, templates, targetId, threshold = MATCH_THRESHOLD) {
  const result = classify(sample, templates);
  if (!result || !(targetId in result.nearest)) return { score: 0, correct: false, best: result ? result.signId : null };
  const score = scoreFromDistance(result.nearest[targetId]);
  return { score, correct: result.signId === targetId && score >= threshold, best: result.signId };
}
