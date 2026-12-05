// "Sign Sprint" game rules: show a sign, hold it until the meter fills, score
// points with a speed bonus and a streak multiplier. Pure functions, no DOM.

export const DEFAULTS = { durationMs: 60_000, holdMs: 700, basePoints: 100, maxSpeedBonus: 100, speedWindowMs: 5_000 };

function pick(signIds, previous, rng) {
  const choices = signIds.length > 1 ? signIds.filter((s) => s !== previous) : signIds;
  return choices[Math.floor(rng() * choices.length) % choices.length];
}

export function multiplier(streak) {
  return 1 + Math.min(streak, 5) * 0.2;
}

export function pointsFor(elapsedMs, streak, opts = DEFAULTS) {
  const o = { ...DEFAULTS, ...opts };
  const speed = Math.max(0, 1 - elapsedMs / o.speedWindowMs);
  return Math.round((o.basePoints + o.maxSpeedBonus * speed) * multiplier(streak));
}

export function createGame(signIds, now, opts = {}) {
  if (!signIds || signIds.length === 0) throw new Error("Record at least one sign before playing.");
  const o = { ...DEFAULTS, ...opts };
  const rng = opts.rng || Math.random;
  const target = pick(signIds, null, rng);
  return {
    opts: o,
    rng,
    signIds: [...signIds],
    startedAt: now,
    target,
    shownAt: now,
    holdStart: null,
    score: 0,
    streak: 0,
    bestStreak: 0,
    stats: {},
  };
}

function stat(game, id) {
  return (game.stats[id] ||= { attempts: 0, successes: 0, totalMs: 0 });
}

function next(game, now) {
  game.target = pick(game.signIds, game.target, game.rng);
  game.shownAt = now;
  game.holdStart = null;
}

export function timeLeft(game, now) {
  return Math.max(0, game.opts.durationMs - (now - game.startedAt));
}

export function isOver(game, now) {
  return timeLeft(game, now) === 0;
}

/** Hold progress for the current target, 0 to 1. */
export function holdProgress(game, now) {
  return game.holdStart === null ? 0 : Math.min(1, (now - game.holdStart) / game.opts.holdMs);
}

/**
 * Call on every video frame with whether the target sign is matched.
 * Returns { type: "hit", sign, points } when the sign was held long enough, else null.
 */
export function update(game, now, matching) {
  if (isOver(game, now)) return null;
  if (!matching) {
    game.holdStart = null;
    return null;
  }
  if (game.holdStart === null) game.holdStart = now;
  if (now - game.holdStart < game.opts.holdMs) return null;
  const elapsed = game.holdStart - game.shownAt;
  const points = pointsFor(elapsed, game.streak, game.opts);
  const s = stat(game, game.target);
  s.attempts += 1;
  s.successes += 1;
  s.totalMs += elapsed;
  game.score += points;
  game.streak += 1;
  game.bestStreak = Math.max(game.bestStreak, game.streak);
  const sign = game.target;
  next(game, now);
  return { type: "hit", sign, points };
}

/** Give up on the current sign: the streak resets. */
export function skip(game, now) {
  const s = stat(game, game.target);
  s.attempts += 1;
  s.totalMs += now - game.shownAt;
  game.streak = 0;
  const sign = game.target;
  next(game, now);
  return { type: "skip", sign };
}

/** Results per sign, in the shape the /api/plan endpoint takes. */
export function summary(game) {
  return Object.entries(game.stats).map(([sign_id, s]) => ({
    sign_id,
    attempts: s.attempts,
    successes: s.successes,
    avg_ms: s.attempts ? Math.round(s.totalMs / s.attempts) : 0,
  }));
}
