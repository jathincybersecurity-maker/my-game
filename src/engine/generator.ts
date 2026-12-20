/** Builds the secret content of a game. Multiplayer runs this on the server only. */
import { int, sample, secureRng, shuffle, type Rng } from "./random";
import { SCHEDULE, type ChallengeSlot } from "./schedule";
import { COLORS, SYMBOLS, describe } from "./symbols";
import type { Layout, Prompt, Tile } from "./types";

export interface SecretQuestion { prompt: Prompt; answer: number[] }
export interface SecretChallenge { layout: Layout; questions: SecretQuestion[] }
type Sym = NonNullable<Tile>;

const COLS = 4;
const CELLS = 16;

export function makeFind(cols: number, questions: number, rng: Rng = secureRng): SecretChallenge {
  const cells = cols * cols;
  const tiles: Sym[] = sample(SYMBOLS, cells, rng).map((s) => ({ s }));
  return {
    layout: { type: "grid", cols, tiles },
    questions: sample(tiles.map((_, i) => i), questions, rng).map((i) => ({
      prompt: { type: "tile", text: `Where was the ${tiles[i].s}?`, cols, cells, target: tiles[i] },
      answer: [i],
    })),
  };
}

/** Eight symbols, each shown in two different colours, so shape alone is not enough. */
function makeRecall(questions: number, rng: Rng): SecretChallenge {
  const tiles = shuffle(
    sample(SYMBOLS, CELLS / 2, rng).flatMap((s) => sample(COLORS.map((_, c) => c), 2, rng).map((c): Sym => ({ s, c }))),
    rng,
  );
  const picks = sample(tiles.map((_, i) => i), questions, rng);
  return {
    layout: { type: "grid", cols: COLS, tiles },
    questions: picks.map((i, k): SecretQuestion => {
      if (k % 2 === 1) {
        return {
          prompt: { type: "tile", text: `Where was the ${describe(tiles[i])}?`, cols: COLS, cells: CELLS, target: tiles[i] },
          answer: [i],
        };
      }
      const twin = tiles.findIndex((t, j) => j !== i && t.s === tiles[i].s);
      const others = sample(tiles.map((_, j) => j).filter((j) => j !== i && j !== twin), 2, rng);
      const order = shuffle([i, twin, ...others], rng);
      return {
        prompt: { type: "option", text: "What was on the marked tile?", cols: COLS, cells: CELLS, mark: i, options: order.map((j) => tiles[j]) },
        answer: [order.indexOf(i)],
      };
    }),
  };
}

function makeSequence(length: number, stepMs: number, rng: Rng): SecretChallenge {
  const steps: number[] = [];
  while (steps.length < length) {
    const next = int(rng, CELLS);
    if (next !== steps[steps.length - 1]) steps.push(next);
  }
  return {
    layout: { type: "sequence", cols: COLS, cells: CELLS, steps, stepMs },
    questions: [{ prompt: { type: "sequence", text: "Repeat the pattern in order", cols: COLS, cells: CELLS, length }, answer: steps }],
  };
}

/** Twelve symbols and four gaps. Question one moves symbols, question two removes one. */
function makeShift(rng: Rng): SecretChallenge {
  const pool = shuffle(SYMBOLS, rng);
  const tiles: Tile[] = shuffle([...pool.slice(0, 12).map((s): Tile => ({ s })), null, null, null, null], rng);
  const filled = tiles.flatMap((t, i) => (t ? [i] : []));

  // Rotate five symbols through each other's places, so all five end up somewhere new.
  const moving = sample(filled, 5, rng);
  const moved = [...tiles];
  moving.forEach((from, k) => { moved[moving[(k + 1) % moving.length]] = tiles[from]; });
  const origin = moving[int(rng, moving.length)];

  // Every wrong option was never on the board, so the new board alone cannot give the answer away.
  const gone = sample(filled.filter((i) => i !== origin), 1, rng)[0];
  const options = shuffle([tiles[gone]!.s, ...pool.slice(12, 15)], rng);
  const thinned = shuffle(tiles.map((t, i) => (i === gone ? null : t)), rng);

  return {
    layout: { type: "grid", cols: COLS, tiles },
    questions: [
      {
        prompt: { type: "tile", text: `The board moved. Where was the ${tiles[origin]!.s} before?`, cols: COLS, cells: CELLS, target: tiles[origin]!, board: moved },
        answer: [origin],
      },
      {
        prompt: { type: "option", text: "One symbol is gone. Which one?", cols: COLS, cells: CELLS, board: thinned, options: options.map((s) => ({ s })) },
        answer: [options.indexOf(tiles[gone]!.s)],
      },
    ],
  };
}

export function makeChallenge(slot: ChallengeSlot, rng: Rng = secureRng): SecretChallenge {
  switch (slot.kind) {
    case "find": return makeFind(COLS, slot.questions.length, rng);
    case "recall": return makeRecall(slot.questions.length, rng);
    case "sequence": return makeSequence(slot.length, slot.stepMs, rng);
    case "shift": return makeShift(rng);
  }
}

/** The full game, in the shape the start_game database function stores. */
export function makePlan(rng: Rng = secureRng) {
  return {
    rounds: SCHEDULE.rounds.map((r) => ({ no: r.no, title: r.title, multiplier: r.multiplier, start_ms: r.startAt, end_ms: r.endAt })),
    challenges: SCHEDULE.challenges.map((c) => {
      const made = makeChallenge(c, rng);
      return {
        seq: c.seq, round_no: c.round, kind: c.kind, release_ms: c.releaseAt, show_ms: c.showAt, hide_ms: c.hideAt, end_ms: c.endAt,
        layout: made.layout,
        questions: c.questions.map((q, i) => ({
          seq: q.seq, idx: q.idx, release_ms: q.releaseAt, open_ms: q.openAt, close_ms: q.closeAt,
          prompt: made.questions[i].prompt, answer: made.questions[i].answer,
        })),
      };
    }),
  };
}
export type GamePlan = ReturnType<typeof makePlan>;
