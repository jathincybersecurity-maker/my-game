import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, before, test } from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { openDatabase } from "../scripts/local-supabase.ts";
import { makePlan } from "../src/engine/generator.ts";
import { seededRng } from "../src/engine/random.ts";
import { SCHEDULE } from "../src/engine/schedule.ts";
import { scoreAnswer } from "../src/engine/scoring.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
let db: PGlite;
before(async () => { db = await openDatabase(); });
after(() => db.close());

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const call = async (fn: string, ...args: unknown[]): Promise<any> =>
  (await db.query<{ r: any }>(`select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(", ")}) r`, args)).rows[0].r;
const HOST = hash("host");
const plan = makePlan(seededRng(42));
const questions = plan.challenges.flatMap((c) => c.questions);
let n = 0;

async function room(players: string[], max = 200) {
  const r = await call("create_room", max, HOST);
  const tokens: string[] = [];
  for (const name of players) {
    const t = hash(`p${n++}`);
    const j = await call("join_room", r.code, name, t, null);
    assert.ok(j.roomId, JSON.stringify(j));
    tokens.push(t);
  }
  return { ...r, tokens } as { id: string; code: string; tokens: string[] };
}
/** Moves the game so that `ms` have passed since its official start. */
const at = (id: string, ms: number) =>
  db.query(`update rooms set starts_at = clock_timestamp() - make_interval(secs => $2::float8 / 1000), ends_at = clock_timestamp() - make_interval(secs => $2::float8 / 1000) + interval '10 minutes' where id = $1`, [id, ms]);
const start = (id: string) => call("start_game", id, HOST, plan, 10_000);

test("joining: duplicate names, full rooms, bad codes, returning players", async () => {
  const r = await room(["Asha", "asha"], 3);
  const state = await call("room_state", r.id);
  assert.deepEqual(state.names, ["asha 2", "Asha"]);
  assert.match(r.code, /^[A-HJ-NP-Z2-9]{6}$/);
  const back = await call("join_room", r.code.toLowerCase(), "Other", hash("new"), r.tokens[0]);
  assert.equal(back.nickname, "Asha");
  assert.equal(back.returning, true);
  await call("join_room", r.code, "Third", hash("third"), null);
  assert.equal((await call("join_room", r.code, "Fourth", hash("fourth"), null)).error, "room_full");
  assert.equal((await call("join_room", "ZZZZZZ", "X", hash("x"), null)).error, "room_not_found");
});

test("expired and cancelled rooms refuse players; late joining works until the end", async () => {
  const a = await room([]);
  await db.query("update rooms set expires_at = now() - interval '1 second' where id = $1", [a.id]);
  assert.equal((await call("join_room", a.code, "X", hash("e1"), null)).error, "room_expired");
  assert.equal((await call("room_state", a.id)).status, "expired");
  const b = await room(["A"]);
  await call("cancel_room", b.id, HOST);
  assert.equal((await call("join_room", b.code, "X", hash("e2"), null)).error, "room_cancelled");
  const c = await room(["A"]);
  await start(c.id);
  await at(c.id, 300_000);
  assert.ok((await call("join_room", c.code, "Late", hash("late"), null)).roomId);
  await at(c.id, 600_001);
  assert.equal((await call("join_room", c.code, "Too late", hash("later"), null)).error, "game_over");
});

test("only the host can control a room", async () => {
  const r = await room(["A"]);
  const no = hash("not the host");
  assert.equal((await call("start_game", r.id, no, plan, 1)).error, "not_host");
  assert.equal((await call("remove_player", r.id, no, 1)).error, "not_host");
  assert.equal((await call("host_view", r.id, no)).error, "not_host");
  assert.equal((await call("export_results", r.id, no)).error, "not_host");
  assert.ok((await call("cancel_room", r.id, no)).error);
  const empty = await room([]);
  assert.equal((await start(empty.id)).error, "no_players");
  const s = await start(r.id);
  assert.equal(s.endsAt - s.startsAt, 600_000);
  assert.equal((await start(r.id)).error, "already_started");
});

test("browser roles cannot read tables or call functions", async () => {
  for (const role of ["anon", "authenticated"]) {
    for (const t of ["rooms", "players", "game_rounds", "challenges", "challenge_questions", "player_answers", "leaderboard", "game_results", "room_pulse"]) {
      await assert.rejects(db.transaction(async (tx) => { await tx.exec(`set local role ${role}`); await tx.query(`select * from ${t}`); }), /permission denied/, t);
    }
    for (const f of ["mf_now()", "room_state(gen_random_uuid())", "submit_answer(gen_random_uuid(), 'x', 0, '{0}')"]) {
      await assert.rejects(db.transaction(async (tx) => { await tx.exec(`set local role ${role}`); await tx.query(`select ${f}`); }), /permission denied/, f);
    }
    await assert.rejects(db.transaction(async (tx) => {
      await tx.exec(`set local role ${role}`);
      await tx.query("insert into realtime.messages (topic, extension, event) values ('room:x', 'broadcast', 'board')");
    }), /row-level security/);
  }
});

test("nothing secret is released before its time", async () => {
  const r = await room(["A"]);
  await start(r.id);
  for (const c of SCHEDULE.challenges) {
    await at(r.id, c.releaseAt - 200);
    assert.equal((await call("get_challenge", r.id, c.seq)).error, "too_early");
    for (const q of c.questions) {
      await at(r.id, q.releaseAt - 200);
      assert.equal((await call("get_question", r.id, q.seq)).error, "too_early");
      await at(r.id, q.closeAt + 300);
      assert.equal((await call("get_reveal", r.id, q.seq)).error, "too_early");
      await at(r.id, q.closeAt + 500);
      const reveal = await call("get_reveal", r.id, q.seq);
      assert.deepEqual(reveal.answer, questions[q.seq].answer);
      assert.equal(reveal.next?.q, c.questions[q.idx + 1]?.seq);
    }
  }
  await at(r.id, SCHEDULE.challenges[0].releaseAt);
  assert.deepEqual(await call("get_challenge", r.id, 0), plan.challenges[0].layout);
});

test("answers count once, only while the question is open", async () => {
  const r = await room(["A", "B"]);
  const [a, b] = r.tokens;
  await start(r.id);
  const q = SCHEDULE.challenges[0].questions[0];
  const right = questions[0].answer;
  await at(r.id, q.openAt - 200);
  assert.equal((await call("submit_answer", r.id, a, 0, right)).error, "too_early");
  await at(r.id, q.openAt + 100);
  const first = await call("submit_answer", r.id, a, 0, right);
  assert.deepEqual([first.correct, first.points, first.duplicate], [true, 150, false]);
  const again = await call("submit_answer", r.id, a, 0, [15]);
  assert.deepEqual([again.correct, again.score, again.duplicate], [true, 150, true]);
  await at(r.id, q.closeAt + 250);
  assert.equal((await call("submit_answer", r.id, b, 0, right)).points, 100, "inside the grace period");
  const r2 = await room(["C"]);
  await start(r2.id);
  await at(r2.id, q.closeAt + 450);
  assert.equal((await call("submit_answer", r2.id, r2.tokens[0], 0, right)).error, "too_late");
  assert.equal((await call("submit_answer", r.id, hash("stranger"), 0, right)).error, "not_joined");
  assert.equal((await call("submit_answer", r2.id, a, 0, right)).error, "not_joined", "a seat works in its own room only");
});

test("database scoring matches the published rules over whole random games", async () => {
  for (let g = 0; g < 3; g++) {
    const rng = seededRng(100 + g);
    const r = await room(["A"]);
    await start(r.id);
    let score = 0, streak = 0, last = -1;
    for (const c of SCHEDULE.challenges) {
      let run = 0;
      for (const q of c.questions) {
        const roll = rng();
        if (roll < 0.1) continue; // skipped question
        const correct = roll < 0.8;
        const windowMs = q.closeAt - q.openAt;
        await at(r.id, q.openAt + Math.floor(rng() * windowMs));
        const res = await call("submit_answer", r.id, r.tokens[0], q.seq, correct ? questions[q.seq].answer : [24]);
        const row = (await db.query<any>("select response_ms from player_answers where room_id = $1 and question_seq = $2", [r.id, q.seq])).rows[0];
        if (correct) run++;
        const want = scoreAnswer({
          correct, elapsedMs: row.response_ms, windowMs, streak: last === q.seq - 1 ? streak : 0,
          perfect: run === c.questions.length, multiplier: c.round === 5 ? 2 : 1, score,
        });
        assert.deepEqual([res.points, res.speed, res.streakBonus, res.perfectBonus, res.score, res.streak],
          [want.points, want.speed, want.streakBonus, want.perfectBonus, want.score, want.streak]);
        ({ score, streak } = want);
        last = q.seq;
      }
    }
  }
});

test("ranking breaks ties by accuracy, then response time", async () => {
  const r = await room(["Slow", "Fast", "Sharp", "Idle"]);
  await start(r.id);
  await at(r.id, 60_000);
  const set = (i: number, correct: number, answered: number, ms: number, score: number) => db.query(
    "update leaderboard set score = $2, correct = $3, answered = $4, response_ms = $5 where player_id = (select id from players where token_hash = $1)", [r.tokens[i], score, correct, answered, ms]);
  await set(0, 4, 8, 9000, 500); await set(1, 4, 8, 5000, 500); await set(2, 5, 6, 20_000, 500);
  const board = (await call("room_state", r.id)).board;
  assert.deepEqual(board.top.map((p: any) => p.name), ["Sharp", "Fast", "Slow", "Idle"]);
  assert.deepEqual(board.order, [3, 2, 1, 4]);
});

test("the game closes itself at ten minutes and results stay fixed", async () => {
  const r = await room(["A", "B", "Gone"]);
  await start(r.id);
  const asked = SCHEDULE.challenges[0].questions.length;
  for (const q of SCHEDULE.challenges[0].questions) {
    await at(r.id, q.openAt + 1000);
    await call("submit_answer", r.id, r.tokens[1], q.seq, questions[q.seq].answer);
  }
  await call("remove_player", r.id, HOST, 3);
  assert.equal((await call("player_me", r.id, r.tokens[2])).error, "removed");
  assert.equal((await call("submit_answer", r.id, r.tokens[2], 3, [0])).error, "removed");
  assert.equal((await call("join_room", r.code, "Gone", hash("g"), r.tokens[2])).error, "removed");
  assert.equal((await call("room_results", r.id)).error, "not_finished");
  await at(r.id, 600_000);
  assert.equal((await call("submit_answer", r.id, r.tokens[0], SCHEDULE.questionCount - 1, [0])).error, "not_live");
  const res = await call("room_results", r.id);
  assert.deepEqual(res.top.map((p: any) => p.name), ["B", "A"]);
  assert.deepEqual([res.participants, res.challengesCompleted], [2, 1]);
  assert.equal((await call("room_state", r.id)).status, "finished");
  const mine = await call("player_result", r.id, r.tokens[1]);
  assert.deepEqual([mine.rank, mine.correct, mine.perfects, mine.rounds.length, mine.rounds[0].correct], [1, asked, 1, 5, asked]);
  assert.equal((await call("export_results", r.id, HOST)).rows.length, 2);
});

test("the host can end a game early", async () => {
  const r = await room(["A"]);
  await start(r.id);
  await at(r.id, 50_000);
  assert.equal((await call("end_game", r.id, HOST)).ok, true);
  assert.equal((await call("room_state", r.id)).status, "finished");
  assert.equal((await call("room_results", r.id)).participants, 1);
});
