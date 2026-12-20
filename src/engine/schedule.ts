/**
 * The fixed ten-minute timetable. Offsets are milliseconds from the official start.
 * It is the same for every game and holds no secrets, so the browser and the server both use it.
 */
import type { ChallengeKind } from "./types";

export const GAME_MS = 600_000;
export const ROUND_MS = 120_000;
export const INTRO_MS = 4_000;
/** Late answers are accepted this long after a question closes, to be fair to slow networks. */
export const ANSWER_GRACE_MS = 400;
/** Correct answers are released this long after a question closes: always later than the grace period. */
export const REVEAL_DELAY_MS = 500;

export interface QuestionSlot { seq: number; idx: number; releaseAt: number; openAt: number; closeAt: number; endAt: number }
export interface ChallengeSlot {
  seq: number;
  round: number;
  kind: ChallengeKind;
  /** Steps to repeat, for sequence challenges. */
  length: number;
  stepMs: number;
  /** The layout may be fetched from here, while "get ready" is on screen. */
  releaseAt: number;
  showAt: number;
  hideAt: number;
  endAt: number;
  questions: QuestionSlot[];
}
export interface RoundSlot { no: number; title: string; rule: string; multiplier: number; startAt: number; playAt: number; breakAt: number; endAt: number }

interface Pace { lead: number; show: number; gap: number; answer: number; reveal: number; questions: number }
type Spec = { kind: ChallengeKind; length?: number; pace: Pace; stepMs?: number };

const times = (n: number, s: Spec) => Array.from({ length: n }, () => s);
const seq = (length: number, stepMs: number, pace: Omit<Pace, "show" | "questions">): Spec => ({
  kind: "sequence", length, stepMs, pace: { ...pace, show: length * stepMs + 300, questions: 1 },
});
/** Ten full seconds to study a board in the main rounds. */
const LOOK = { lead: 1200, show: 10_000, gap: 700, reveal: 1300 };
const PATTERN = { lead: 1500, gap: 800, answer: 8000, reveal: 1500 };
const RUSH_SEQ = { lead: 1200, gap: 700, answer: 5500, reveal: 1200 };
const RUSH = { lead: 1200, show: 6000, gap: 700, answer: 4500, reveal: 1200, questions: 2 };

const ROUNDS: { title: string; rule: string; multiplier: number; specs: Spec[] }[] = [
  {
    title: "Memory Flash", multiplier: 1,
    rule: "You get ten seconds with 16 symbols. Then tap where each one was.",
    specs: times(3, { kind: "find", pace: { ...LOOK, answer: 5000, questions: 4 } }),
  },
  {
    title: "Symbol Recall", multiplier: 1,
    rule: "Colours count now. Remember what was on each tile, and where.",
    specs: times(3, { kind: "recall", pace: { ...LOOK, answer: 5000, questions: 4 } }),
  },
  {
    title: "Pattern Memory", multiplier: 1,
    rule: "Tiles light up one by one. Repeat them in the same order.",
    specs: [4, 5, 5, 6, 6, 7, 7].map((n) => seq(n, 650, PATTERN)),
  },
  {
    title: "Position Challenge", multiplier: 1,
    rule: "The board changes behind your back. Work out what moved or went missing.",
    specs: times(4, { kind: "shift", pace: { ...LOOK, answer: 6000, questions: 2 } }),
  },
  {
    title: "Ultimate Memory Rush", multiplier: 2,
    rule: "Everything at once, less time to look, and double points.",
    specs: [
      { kind: "find", pace: RUSH }, seq(5, 450, RUSH_SEQ), { kind: "recall", pace: RUSH }, seq(6, 450, RUSH_SEQ),
      { kind: "shift", pace: RUSH }, seq(7, 450, RUSH_SEQ), { kind: "find", pace: RUSH },
    ],
  },
];

function build() {
  const rounds: RoundSlot[] = [];
  const challenges: ChallengeSlot[] = [];
  let qSeq = 0;
  ROUNDS.forEach((r, i) => {
    const startAt = i * ROUND_MS;
    let t = startAt + INTRO_MS;
    for (const spec of r.specs) {
      const p = spec.pace;
      const releaseAt = t;
      const showAt = releaseAt + p.lead;
      const hideAt = showAt + p.show;
      const questions: QuestionSlot[] = [];
      let openAt = hideAt + p.gap;
      for (let k = 0; k < p.questions; k++) {
        const closeAt = openAt + p.answer;
        const prev = questions[k - 1];
        questions.push({
          seq: qSeq++, idx: k, openAt, closeAt, endAt: closeAt + p.reveal,
          releaseAt: prev ? prev.closeAt + REVEAL_DELAY_MS : hideAt,
        });
        openAt = closeAt + p.reveal;
      }
      challenges.push({
        seq: challenges.length, round: i + 1, kind: spec.kind, length: spec.length ?? 0, stepMs: spec.stepMs ?? 0,
        releaseAt, showAt, hideAt, endAt: openAt, questions,
      });
      t = openAt;
    }
    const endAt = startAt + ROUND_MS;
    if (t > endAt) throw new Error(`Round ${i + 1} runs past its two minutes`);
    rounds.push({ no: i + 1, title: r.title, rule: r.rule, multiplier: r.multiplier, startAt, playAt: startAt + INTRO_MS, breakAt: t, endAt });
  });
  return { rounds, challenges, questionCount: qSeq };
}

export const SCHEDULE = build();

export type Phase =
  | { name: "countdown"; from: number; to: number }
  | { name: "intro" | "break"; from: number; to: number; round: RoundSlot }
  | { name: "ready" | "show" | "gap"; from: number; to: number; round: RoundSlot; challenge: ChallengeSlot }
  | { name: "question" | "reveal"; from: number; to: number; round: RoundSlot; challenge: ChallengeSlot; question: QuestionSlot }
  | { name: "finished"; from: number; to: number };

/** Which moment of the game is it, `elapsed` ms after the official start? */
export function phaseAt(elapsed: number): Phase {
  if (elapsed < 0) return { name: "countdown", from: -10_000, to: 0 };
  if (elapsed >= GAME_MS) return { name: "finished", from: GAME_MS, to: GAME_MS };
  const round = SCHEDULE.rounds[Math.floor(elapsed / ROUND_MS)];
  if (elapsed < round.playAt) return { name: "intro", from: round.startAt, to: round.playAt, round };
  if (elapsed >= round.breakAt) return { name: "break", from: round.breakAt, to: round.endAt, round };
  const challenge = SCHEDULE.challenges.find((c) => elapsed >= c.releaseAt && elapsed < c.endAt)!;
  const base = { round, challenge };
  if (elapsed < challenge.showAt) return { name: "ready", from: challenge.releaseAt, to: challenge.showAt, ...base };
  if (elapsed < challenge.hideAt) return { name: "show", from: challenge.showAt, to: challenge.hideAt, ...base };
  const question = challenge.questions.find((q) => elapsed < q.endAt)!;
  if (elapsed < question.openAt) return { name: "gap", from: challenge.hideAt, to: question.openAt, ...base };
  if (elapsed < question.closeAt) return { name: "question", from: question.openAt, to: question.closeAt, ...base, question };
  return { name: "reveal", from: question.closeAt, to: question.endAt, ...base, question };
}

export const phaseKey = (p: Phase) => `${p.name}:${p.from}`;
