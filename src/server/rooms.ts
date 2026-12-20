import "server-only";
import { makePlan } from "@/engine/generator";
import type { AnswerResult, Layout, Me, PersonalResult, Prompt, Results, Reveal, RoomState } from "@/engine/types";
import { AppError } from "@/lib/errors";
import { cached } from "./cache";
import { rpc } from "./db";

export const START_COUNTDOWN_MS = 10_000;

/* Reads that are the same for everyone */
export const getState = (room: string) => cached(`state:${room}`, 1000, () => rpc<RoomState>("room_state", { p_room: room }));
export const findRoom = (code: string) => cached(`code:${code}`, 1000, () => rpc<RoomState>("find_room", { p_code: code }));
export const getLayout = (room: string, seq: number) =>
  cached(`layout:${room}:${seq}`, 60_000, () => rpc<Layout>("get_challenge", { p_room: room, p_seq: seq }));
export const getPrompt = (room: string, seq: number) =>
  cached(`prompt:${room}:${seq}`, 60_000, () => rpc<Prompt>("get_question", { p_room: room, p_seq: seq }));
export const getReveal = (room: string, seq: number) =>
  cached(`reveal:${room}:${seq}`, 60_000, () => rpc<Reveal>("get_reveal", { p_room: room, p_seq: seq }));
export const getResults = (room: string) => cached(`results:${room}`, 60_000, () => rpc<Results>("room_results", { p_room: room }));

/* Players */
export const joinRoom = (code: string, nickname: string, hash: string, oldHash: string | null) =>
  rpc<{ roomId: string; nickname: string; seat: number; returning: boolean }>("join_room", {
    p_code: code, p_nickname: nickname, p_token_hash: hash, p_old_hash: oldHash,
  });
export const getMe = (room: string, hash: string) => rpc<Me>("player_me", { p_room: room, p_token_hash: hash });
export const getMyResult = (room: string, hash: string) => rpc<PersonalResult>("player_result", { p_room: room, p_token_hash: hash });
export const submitAnswer = (room: string, hash: string, seq: number, choice: number[]) =>
  rpc<AnswerResult>("submit_answer", { p_room: room, p_token_hash: hash, p_seq: seq, p_choice: choice });

/* Host */
export const createRoom = (max: number, hash: string) => rpc<{ id: string; code: string }>("create_room", { p_max: max, p_host_hash: hash });
export const startGame = (room: string, hash: string) =>
  rpc<{ startsAt: number; endsAt: number }>("start_game", { p_room: room, p_host_hash: hash, p_plan: makePlan(), p_countdown_ms: START_COUNTDOWN_MS });
export const endGame = (room: string, hash: string) => rpc("end_game", { p_room: room, p_host_hash: hash });
export const cancelRoom = (room: string, hash: string) => rpc("cancel_room", { p_room: room, p_host_hash: hash });
export const removePlayer = (room: string, hash: string, seat: number) => rpc("remove_player", { p_room: room, p_host_hash: hash, p_seat: seat });
export const hostView = (room: string, hash: string) =>
  rpc<{ state: RoomState; players: { seat: number; name: string; score: number; online: boolean }[] }>("host_view", { p_room: room, p_host_hash: hash });
export type ResultRow = {
  rank: number; nickname: string; score: number; correct: number; answered: number; best_streak: number;
  perfects: number; response_ms: number; challenges_completed: number;
};
export const exportRows = (room: string, hash: string) => rpc<{ rows: ResultRow[] }>("export_results", { p_room: room, p_host_hash: hash });

/* Input rules */
export function cleanNickname(v: unknown) {
  // Drop control and invisible characters so names cannot hide or break the projector layout.
  const name = typeof v === "string" ? v.normalize("NFC").replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "").replace(/\s+/g, " ").trim() : "";
  if (!name || name.length > 16) throw new AppError("bad_nickname");
  return name;
}
export function cleanCode(v: unknown) {
  const code = typeof v === "string" ? v.replace(/[\s-]/g, "").toUpperCase() : "";
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new AppError("bad_code");
  return code;
}
export function cleanChoice(v: unknown) {
  if (!Array.isArray(v) || v.length < 1 || v.length > 12 || !v.every((n) => Number.isInteger(n) && n >= 0 && n < 25)) throw new AppError("bad_request");
  return v as number[];
}

let clock: { offset: number; until: number } | null = null;
/** The database clock, without asking the database every time. */
export async function databaseNow() {
  if (!clock || clock.until < Date.now()) {
    let best = Infinity, offset = 0;
    for (let i = 0; i < 3; i++) {
      const sent = Date.now();
      const now = await rpc<number>("mf_now", {});
      const trip = Date.now() - sent;
      if (trip < best) { best = trip; offset = now - (sent + trip / 2); }
    }
    clock = { offset, until: Date.now() + 60_000 };
  }
  return Math.round(Date.now() + clock.offset);
}
