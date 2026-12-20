import assert from "node:assert/strict";
import { test } from "node:test";
import { makeChallenge, makePlan } from "../src/engine/generator.ts";
import { seededRng } from "../src/engine/random.ts";
import { ANSWER_GRACE_MS, GAME_MS, REVEAL_DELAY_MS, SCHEDULE, phaseAt } from "../src/engine/schedule.ts";
import { scoreAnswer, speedBonus } from "../src/engine/scoring.ts";
import type { Tile } from "../src/engine/types.ts";

const on = (b: Tile[], s: string) => b.some((t) => t?.s === s);

test("the game is five rounds of two minutes, exactly ten minutes", () => {
  assert.equal(GAME_MS, 600_000);
  assert.deepEqual(SCHEDULE.rounds.map((r) => [r.startAt, r.endAt]), [0, 1, 2, 3, 4].map((i) => [i * 120_000, (i + 1) * 120_000]));
  for (const r of SCHEDULE.rounds) assert.ok(r.breakAt <= r.endAt);
});

test("every millisecond belongs to one phase, and phases follow on without gaps", () => {
  let t = 0, count = 0;
  while (t < GAME_MS) {
    const p = phaseAt(t);
    assert.equal(p.from, t, `${p.name} starts where the last phase ended`);
    assert.equal(phaseAt(p.to - 1).from, p.from);
    assert.ok(p.to > t);
    t = p.to; count++;
  }
  assert.equal(t, GAME_MS);
  assert.equal(phaseAt(GAME_MS).name, "finished");
  assert.equal(phaseAt(-1).name, "countdown");
  assert.ok(count > 100);
});

test("answers are never released while anyone can still answer", () => {
  assert.ok(REVEAL_DELAY_MS > ANSWER_GRACE_MS);
  for (const c of SCHEDULE.challenges) for (const q of c.questions) {
    assert.ok(q.releaseAt >= c.hideAt, "questions stay secret while the board is visible");
    assert.ok(q.endAt - q.closeAt > REVEAL_DELAY_MS);
  }
});

test("generated challenges are valid and fair", () => {
  const rng = seededRng(7);
  for (let run = 0; run < 200; run++) for (const slot of SCHEDULE.challenges) {
    const { layout, questions } = makeChallenge(slot, rng);
    assert.equal(questions.length, slot.questions.length);
    if (layout.type === "sequence") {
      assert.deepEqual(questions[0].answer, layout.steps);
      assert.equal(layout.steps.length, slot.length);
      layout.steps.forEach((s, i) => assert.notEqual(s, layout.steps[i - 1]));
      continue;
    }
    const keys = layout.tiles.filter(Boolean).map((t) => `${t!.s}:${t!.c ?? ""}`);
    assert.equal(new Set(keys).size, keys.length, "no two tiles look the same");
    if (slot.kind === "find") assert.equal(keys.length, 16);
    for (const { prompt, answer } of questions) {
      if (prompt.type === "tile") {
        assert.deepEqual(layout.tiles[answer[0]], prompt.target);
        if (prompt.board) assert.notDeepEqual(prompt.board[answer[0]], prompt.target, "the symbol really moved");
      } else if (prompt.type === "option") {
        assert.equal(new Set(prompt.options.map((x) => JSON.stringify(x))).size, 4);
        const right = prompt.options[answer[0]];
        if (prompt.mark !== undefined) assert.deepEqual(layout.tiles[prompt.mark], right);
        else {
          prompt.options.forEach((x) => assert.ok(!on(prompt.board!, x.s), "no option can be ruled out from the new board"));
          assert.deepEqual(prompt.options.map((x): boolean => on(layout.tiles, x.s)), prompt.options.map((_, i) => i === answer[0]));
        }
      }
    }
  }
});

test("prompts carry no answer field", () => {
  for (const c of makePlan(seededRng(1)).challenges) for (const q of c.questions) {
    assert.ok(!JSON.stringify(q.prompt).includes("answer"));
    if (q.prompt.type === "sequence") assert.deepEqual(Object.keys(q.prompt).sort(), ["cells", "cols", "length", "text", "type"]);
  }
});

test("scoring follows the published rules", () => {
  const base = { correct: true, elapsedMs: 5000, windowMs: 5000, streak: 0, perfect: false, multiplier: 1, score: 0 };
  assert.equal(scoreAnswer(base).points, 100);
  assert.equal(scoreAnswer({ ...base, elapsedMs: 100 }).points, 150);
  assert.equal(scoreAnswer({ ...base, streak: 2 }).points, 200);
  assert.equal(scoreAnswer({ ...base, streak: 3 }).points, 100);
  assert.equal(scoreAnswer({ ...base, perfect: true }).points, 300);
  assert.equal(scoreAnswer({ ...base, elapsedMs: 0, streak: 2, perfect: true, multiplier: 2 }).points, 900);
  assert.deepEqual(scoreAnswer({ ...base, correct: false, streak: 5, score: 10 }), { points: -25, speed: 0, streakBonus: 0, perfectBonus: 0, streak: 0, score: 0 });
  assert.equal(speedBonus(99_999, 5000), 0);
});
