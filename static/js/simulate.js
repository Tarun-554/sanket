// Synthetic hands, for tests and for trying the app without a camera
// (open http://localhost:8000/?simulate and press keys 1 to 6 to change shape).
// These shapes are simple test patterns, not real ISL signs.

export const SHAPES = {
  1: { name: "open hand", fingers: [true, true, true, true, true] },
  2: { name: "fist", fingers: [false, false, false, false, false] },
  3: { name: "index up", fingers: [false, true, false, false, false] },
  4: { name: "two fingers", fingers: [false, true, true, false, false] },
  5: { name: "thumb and little finger", fingers: [true, false, false, false, true] },
  6: { name: "two open hands", fingers: [true, true, true, true, true], twoHands: true },
};

/** A wrist at (cx, cy) and five fingers, each straight or folded towards the palm. */
export function hand(extended = [true, true, true, true, true], { cx = 0.5, cy = 0.7, size = 0.1, handedness = "Right" } = {}) {
  const lm = [{ x: cx, y: cy, z: 0 }];
  const angles = [-1.1, -0.35, 0, 0.3, 0.6]; // thumb .. little finger, radians from straight up
  extended.forEach((up, f) => {
    const a = angles[f];
    for (let j = 1; j <= 4; j++) {
      const r = up ? size * (0.6 + 0.35 * j) : size * (0.9 - 0.12 * j);
      lm.push({ x: cx + Math.sin(a) * r, y: cy - Math.cos(a) * r, z: up ? 0 : -0.02 * j });
    }
  });
  return { landmarks: lm, handedness };
}

/** Add a little noise, like a real hand that is never perfectly still. */
export function jitter(h, amount, seed = 1) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * amount;
  return { ...h, landmarks: h.landmarks.map((p) => ({ x: p.x + rnd(), y: p.y + rnd(), z: p.z })) };
}

/** Hands for one simulated video frame. */
export function simulatedHands(shapeKey, t) {
  const shape = SHAPES[shapeKey];
  if (!shape) return [];
  const seed = Math.floor(t) % 100000 + 1;
  const sway = Math.sin(t / 700) * 0.02;
  if (shape.twoHands) {
    return [
      jitter(hand(shape.fingers, { cx: 0.35 + sway, cy: 0.72, size: 0.13, handedness: "Right" }), 0.003, seed),
      jitter(hand(shape.fingers, { cx: 0.65 + sway, cy: 0.72, size: 0.13, handedness: "Left" }), 0.003, seed + 7),
    ];
  }
  return [jitter(hand(shape.fingers, { cx: 0.5 + sway, cy: 0.75, size: 0.16 }), 0.003, seed)];
}
