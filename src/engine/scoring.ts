/**
 * Scoring rules. Competition scores are computed in Postgres (submit_answer in the migration);
 * this copy scores solo practice, and a test checks that the two always agree.
 */
export const POINTS = { correct: 100, wrong: -25, maxSpeed: 50, streak: 100, streakEvery: 3, perfect: 200 } as const;
/** Answers inside this window earn the whole speed bonus, which absorbs normal network delay. */
export const SPEED_FREE_MS = 300;

export interface ScoreInput {
  correct: boolean;
  elapsedMs: number;
  windowMs: number;
  /** Correct answers in a row before this one. */
  streak: number;
  /** True when this answer completes a challenge with every question right. */
  perfect: boolean;
  multiplier: number;
  score: number;
}

export function speedBonus(elapsedMs: number, windowMs: number) {
  const used = Math.max(0, elapsedMs - SPEED_FREE_MS) / (windowMs - SPEED_FREE_MS);
  return Math.round(POINTS.maxSpeed * Math.max(0, 1 - used));
}

export function scoreAnswer(i: ScoreInput) {
  if (!i.correct) {
    const score = Math.max(0, i.score + POINTS.wrong);
    return { points: POINTS.wrong, speed: 0, streakBonus: 0, perfectBonus: 0, streak: 0, score };
  }
  const streak = i.streak + 1;
  const speed = speedBonus(i.elapsedMs, i.windowMs) * i.multiplier;
  const streakBonus = streak % POINTS.streakEvery === 0 ? POINTS.streak * i.multiplier : 0;
  const perfectBonus = i.perfect ? POINTS.perfect * i.multiplier : 0;
  const points = POINTS.correct * i.multiplier + speed + streakBonus + perfectBonus;
  return { points, speed, streakBonus, perfectBonus, streak, score: i.score + points };
}
