/**
 * Plays a full game with many simulated players over HTTP and Realtime, exactly as browsers do.
 *   npm run test:load -- --players 100 [--url http://localhost:3000] [--minutes 10] [--no-realtime]
 * Each player has its own session, clock sync, memory (80% right) and reaction time.
 */
import { parseArgs } from "node:util";
import { phaseAt, SCHEDULE, GAME_MS, REVEAL_DELAY_MS } from "../src/engine/schedule.ts";
import type { Layout, Prompt, Results, Reveal, RoomState } from "../src/engine/types.ts";
import { WebSocket } from "ws";

const { values: o } = parseArgs({ options: {
  url: { type: "string", default: "http://localhost:3000" }, players: { type: "string", default: "100" },
  minutes: { type: "string", default: "10" }, passcode: { type: "string" }, "no-realtime": { type: "boolean" },
} });
const N = Number(o.players), STOP = Number(o.minutes) * 60_000;
const wait = (ms: number) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const timings: Record<string, number[]> = {};
const failures: Record<string, number> = {};
const problems: string[] = [];
const check = (ok: boolean, text: string) => { console.log(`${ok ? "PASS" : "FAIL"}  ${text}`); if (!ok) problems.push(text); };

class Client {
  cookie = "";
  offset = 0;
  async req<T>(kind: string, path: string, body?: unknown): Promise<{ status: number; data: T }> {
    const t = performance.now();
    const res = await fetch(`${o.url}/api/${path}`, {
      method: body ? "POST" : "GET", headers: { "content-type": "application/json", cookie: this.cookie }, body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    }).catch((e: Error & { cause?: { code?: string } }) => {
      const why = `${kind} ${e.cause?.code ?? e.name}`;
      failures[why] = (failures[why] ?? 0) + 1;
      return null;
    });
    if (!res) { return { status: 0, data: null as T }; }
    for (const c of res.headers.getSetCookie()) this.cookie += `${c.split(";")[0]}; `;
    const text = await res.text();
    (timings[kind] ??= []).push(performance.now() - t);
    if (res.status >= 500) failures[`${kind} ${res.status}`] = (failures[`${kind} ${res.status}`] ?? 0) + 1;
    return { status: res.status, data: (text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : text) as T };
  }
  async sync() {
    let best = Infinity;
    for (let i = 0; i < 3; i++) {
      const s = Date.now();
      const { data } = await this.req<{ now: number }>("time", "time");
      const trip = Date.now() - s;
      if (data && trip < best) { best = trip; this.offset = data.now - (s + trip / 2); }
    }
  }
  now() { return Date.now() + this.offset; }
}

interface Bot { c: Client; i: number; seat: number; score: number; startSeen: number; answered: number; lost: number }

async function released<T>(b: Bot, kind: string, path: string): Promise<T | null> {
  for (let n = 0; n < 20; n++) {
    const r = await b.c.req<T>(kind, path);
    if (r.status === 200) return r.data;
    await wait(150);
  }
  return null;
}

const solve = (p: Prompt, l: Layout, right: number[] | null): number[] => {
  if (right) return right;
  if (p.type === "sequence") return l.type === "sequence" ? l.steps : [0];
  if (l.type !== "grid") return [0];
  const same = (t: unknown, u: unknown) => JSON.stringify(t) === JSON.stringify(u);
  if (p.type === "tile") return [l.tiles.findIndex((t) => same(t, p.target))];
  if (p.mark !== undefined) return [p.options.findIndex((x) => same(x, l.tiles[p.mark!]))];
  return [p.options.findIndex((x) => l.tiles.some((t) => t?.s === x.s))];
};

async function playGame(b: Bot, room: string, startsAt: number) {
  const skill = 0.6 + (b.i / N) * 0.35;
  const heartbeat = setInterval(() => void b.c.req("me", `rooms/${room}/me`), 24_000 + Math.random() * 3000);
  for (const c of SCHEDULE.challenges) {
    if (c.releaseAt >= STOP) break;
    await wait(startsAt + c.releaseAt + Math.random() * 400 - b.c.now());
    const layout = await released<Layout>(b, "challenge", `rooms/${room}/challenge/${c.seq}`);
    let prompt: Prompt | null = null;
    for (const q of c.questions) {
      if (!prompt) {
        await wait(startsAt + q.releaseAt + Math.random() * 250 - b.c.now());
        prompt = await released<Prompt>(b, "question", `rooms/${room}/question/${q.seq}`);
      }
      const react = 700 + Math.random() * (q.closeAt - q.openAt - 1200);
      await wait(startsAt + q.openAt + react - b.c.now());
      if (layout && prompt && Math.random() > 0.03) {
        const right = solve(prompt, layout, null);
        const choice = Math.random() < skill ? right : right.map((x) => (x + 1) % (prompt!.type === "option" ? 4 : 16));
        const send = () => b.c.req<{ correct: boolean; score: number; duplicate: boolean }>("answer", `rooms/${room}/answer`, { q: q.seq, choice });
        // Every tenth answer is a double tap, sent twice at once.
        const replies = await Promise.all(b.answered % 10 === 0 ? [send(), send()] : [send()]);
        const good = replies.filter((r) => r.status === 200);
        if (!good.length) b.lost++; else {
          b.answered++;
          b.score = good[0].data.score;
          if (good.length === 2 && (good[0].data.score !== good[1].data.score || good[0].data.duplicate === good[1].data.duplicate)) problems.push("a double tap was counted twice");
        }
      }
      await wait(startsAt + q.closeAt + REVEAL_DELAY_MS + Math.random() * 200 - b.c.now());
      const reveal = await released<Reveal>(b, "reveal", `rooms/${room}/reveal/${q.seq}`);
      prompt = reveal?.next?.prompt ?? null;
    }
  }
  clearInterval(heartbeat);
}

const host = new Client();
const made = await host.req<{ id: string; code: string }>("create", "rooms", { maxPlayers: Math.min(200, N), passcode: o.passcode });
if (made.status !== 200) { console.error("Could not create a room:", made); process.exit(1); }
const { id: room, code } = made.data;
console.log(`Room ${code}, ${N} players, ${o.url}`);

const bots: Bot[] = Array.from({ length: N }, (_, i) => ({ c: new Client(), i, seat: 0, score: 0, startSeen: 0, answered: 0, lost: 0 }));
// Everyone scans the QR code within a few seconds.
await Promise.all(bots.map(async (b) => {
  await wait(Math.random() * 5000);
  const r = await b.c.req<{ seat: number }>("join", "rooms/join", { code, nickname: `Player ${b.i % 90}` });
  b.seat = r.data?.seat ?? 0;
  await b.c.sync();
  await b.c.req("me", `rooms/${room}/me`);
}));
check(new Set(bots.map((b) => b.seat)).size === N && bots.every((b) => b.seat > 0), `${N} players joined, each with their own seat`);
const extra = await new Client().req<{ error: string }>("join", "rooms/join", { code, nickname: "One more" });
check(extra.data.error === "room_full", "a full room refuses the next player");
const thief = await bots[0].c.req("host", `rooms/${room}/host`, { action: "start" });
check(thief.status === 403, "a player cannot start the game");

// Realtime: hold one listening connection per player, as the real pages do.
let heardStart = 0;
const sockets: WebSocket[] = [];
const rtUrl = process.env.NEXT_PUBLIC_SUPABASE_URL, rtKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const realtime = !o["no-realtime"] && rtUrl && rtKey;
if (realtime) {
  await Promise.all(bots.map(() => new Promise<void>((done) => {
    const ws = new WebSocket(`${rtUrl.replace(/^http/, "ws")}/realtime/v1/websocket?apikey=${rtKey}&vsn=1.0.0`);
    sockets.push(ws);
    const topic = `realtime:room:${room}`;
    const beat = setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ topic: "phoenix", event: "heartbeat", payload: {}, ref: "h" })), 25_000);
    ws.on("open", () => ws.send(JSON.stringify({ topic, event: "phx_join", ref: "1", join_ref: "1", payload: { config: { private: true, broadcast: { self: false }, presence: { key: "" }, postgres_changes: [] }, access_token: rtKey } })));
    ws.on("message", (m) => {
      const d = JSON.parse(m.toString());
      if (d.event === "phx_reply" && d.ref === "1") done();
      if (d.event === "broadcast" && d.payload.event === "state" && d.payload.payload.status === "live") heardStart++;
    });
    ws.on("close", () => clearInterval(beat));
    ws.on("error", () => done());
    setTimeout(done, 10_000);
  })));
}

const started = await host.req<{ startsAt: number; endsAt: number }>("host", `rooms/${room}/host`, { action: "start" });
const { startsAt, endsAt } = started.data;
check(endsAt - startsAt === GAME_MS, "the game is scheduled for exactly 600,000 ms");
const early = await bots[0].c.req("challenge", `rooms/${room}/challenge/0`);
const future = await bots[0].c.req("challenge", `rooms/${room}/challenge/20`);
check(early.status === 425 && future.status === 425, "boards are refused before their time");
await wait(1500);
if (realtime) check(heardStart === N, `all ${N} Realtime listeners heard the start (${heardStart})`);
const offsets = bots.map((b) => b.c.offset);
const spread = Math.max(...offsets) - Math.min(...offsets);
check(spread < 250, `player clocks agree to within ${Math.round(spread)} ms`);

const progress = setInterval(() => {
  const t = host.now() - startsAt;
  const p = phaseAt(t);
  console.log(`  ${Math.floor(Math.max(0, t) / 1000)}s  ${"round" in p ? p.round.title : p.name}, ${bots.reduce((n, b) => n + b.answered, 0)} answers`);
}, 30_000);
await host.sync();
await Promise.all(bots.map((b) => playGame(b, room, startsAt)));
clearInterval(progress);

if (STOP < GAME_MS) await host.req("host", `rooms/${room}/host`, { action: "end" });
else {
  await wait(endsAt - host.now() - 300);
  const before = await host.req<RoomState>("state", `rooms/${room}/state`);
  check(before.data.status === "live", "the game is still running just before ten minutes");
  await wait(endsAt - host.now() + 50);
  const late = await bots[0].c.req<{ error: string }>("answer", `rooms/${room}/answer`, { q: SCHEDULE.questionCount - 1, choice: [99 % 25, 1, 2] });
  check(late.status !== 200 || (late.data as { duplicate?: boolean }).duplicate === true, "answers are refused after ten minutes");
}
// As on the results screen: spread out, and try again if a request does not get through.
type Final = { results: Results; me: { rank: number; score: number; answered: number } };
const all = await Promise.all(bots.map(async (b) => {
  await wait(Math.random() * 900);
  let r = await b.c.req<Final>("results", `rooms/${room}/results`);
  for (let n = 0; n < 5 && r.status !== 200; n++) { await wait(1200); r = await b.c.req<Final>("results", `rooms/${room}/results`); }
  return r;
}));
check(all.every((r) => r.status === 200), "every player received final results, with no host action");
check(all.every((r, i) => r.data?.me?.score === bots[i].score && r.data?.me?.answered === bots[i].answered), "every final score and answer count matches what that player was told");
check(new Set(all.map((r) => r.data?.me?.rank)).size === N, "every player has a unique rank");
const csv = await host.req<string>("export", `rooms/${room}/export`);
check(typeof csv.data === "string" && csv.data.trim().split("\r\n").length === N + 1, "the CSV has one row per player");
const lost = bots.reduce((n, b) => n + b.lost, 0);
check(lost === 0, `${bots.reduce((n, b) => n + b.answered, 0)} answers accepted, ${lost} lost`);
check(Object.keys(failures).length === 0, `server errors: ${JSON.stringify(failures)}`);
sockets.forEach((s) => s.close());

console.log("\nResponse times in ms");
console.table(Object.fromEntries(Object.entries(timings).map(([k, v]) => {
  v.sort((a, b) => a - b);
  const at = (p: number) => Math.round(v[Math.min(v.length - 1, Math.floor(v.length * p))]);
  return [k, { requests: v.length, median: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1) }];
})));
console.log(problems.length ? `\n${problems.length} problems:\n${[...new Set(problems)].join("\n")}` : "\nAll checks passed");
process.exit(problems.length ? 1 : 0);
