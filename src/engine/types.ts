/** Shapes shared by the engine, the API and the UI. Nothing here contains a secret. */

export type ChallengeKind = "find" | "recall" | "sequence" | "shift";

/** One tile on a board. `null` means an empty tile. */
export type Tile = { s: string; c?: number } | null;

/** What players memorise. Sent only once the challenge is on screen. */
export type Layout =
  | { type: "grid"; cols: number; tiles: Tile[] }
  | { type: "sequence"; cols: number; cells: number; steps: number[]; stepMs: number };

/** A question, without its answer. */
export type Prompt =
  | { type: "tile"; text: string; cols: number; cells: number; target: NonNullable<Tile>; board?: Tile[] }
  | { type: "option"; text: string; cols: number; cells: number; mark?: number; board?: Tile[]; options: NonNullable<Tile>[] }
  | { type: "sequence"; text: string; cols: number; cells: number; length: number };

export interface BoardRow {
  rank: number;
  seat: number;
  name: string;
  score: number;
  correct: number;
  answered: number;
  streak: number;
}

export interface Board {
  top: BoardRow[];
  /** Seat numbers from first place to last, so any player can find their own rank. */
  order: number[];
  count: number;
  active: number;
}

export type RoomStatus = "lobby" | "live" | "finished" | "cancelled" | "expired";

export interface RoomState {
  id: string;
  code: string;
  status: RoomStatus;
  maxPlayers: number;
  startsAt: number | null;
  endsAt: number | null;
  count: number;
  names: string[];
  board: Board | null;
}

export interface AnswerResult {
  correct: boolean;
  points: number;
  speed: number;
  streakBonus: number;
  perfectBonus: number;
  score: number;
  streak: number;
  duplicate: boolean;
}

export interface Me {
  seat: number;
  nickname: string;
  score: number;
  correct: number;
  answered: number;
  streak: number;
  bestStreak: number;
  last: { q: number; choice: number[]; result: AnswerResult } | null;
}

export interface Reveal {
  q: number;
  answer: number[];
  next: { q: number; prompt: Prompt } | null;
  board: Board;
}

export interface PersonalResult {
  rank: number;
  score: number;
  correct: number;
  answered: number;
  bestStreak: number;
  perfects: number;
  avgMs: number;
  nickname: string;
  rounds: { round: number; correct: number; answered: number; points: number }[];
}

export interface Results {
  top: (BoardRow & { bestStreak: number })[];
  participants: number;
  highestScore: number;
  challengesCompleted: number;
  correctAnswers: number;
}
