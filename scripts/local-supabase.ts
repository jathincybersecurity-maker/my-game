/**
 * A small stand-in for a Supabase project, for development and tests without an account.
 * It runs the real migrations on real Postgres (PGlite) and speaks the two Supabase protocols the
 * game uses: REST function calls and Realtime broadcast. It is never part of a deployment.
 */
import { createServer, type IncomingMessage } from "node:http";
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { WebSocketServer, type WebSocket } from "ws";

const MIGRATIONS = new URL("../supabase/migrations/", import.meta.url);

/** The parts of a hosted project that exist before any migration runs. */
const PLATFORM = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  create schema realtime; grant usage on schema realtime to anon, authenticated, service_role;
  create table realtime.messages (id bigint generated always as identity, topic text, extension text, payload jsonb, event text, private boolean);
  alter table realtime.messages enable row level security;
  grant select, insert on realtime.messages to anon, authenticated;
  create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$;
  create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language plpgsql as $$
    begin perform pg_notify('realtime', jsonb_build_object('topic', topic, 'event', event, 'payload', payload)::text); end $$;
`;

export async function openDatabase() {
  const db = new PGlite();
  await db.exec(PLATFORM);
  for (const f of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(new URL(f, MIGRATIONS), "utf8"));
  }
  return db;
}

const body = async (req: IncomingMessage) => {
  const parts: Buffer[] = [];
  for await (const c of req) parts.push(c as Buffer);
  return Buffer.concat(parts).toString() || "{}";
};

export async function startLocalSupabase(o: { port: number; anonKey: string; serviceKey: string }) {
  const db = await openDatabase();
  const signatures = new Map<string, { name: string; type: string }[]>();
  const found = await db.query<{ proname: string; names: string[] | null; types: string[] }>(
    `select proname, proargnames names, array(select format_type(t, null) from unnest(proargtypes) t) types
     from pg_proc where pronamespace = 'public'::regnamespace`);
  for (const r of found.rows) signatures.set(r.proname, r.types.map((type, i) => ({ name: r.names![i], type })));

  const server = createServer(async (req, res) => {
    const send = (status: number, data: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(typeof data === "string" ? data : JSON.stringify(data ?? null));
    };
    const fn = /^\/rest\/v1\/rpc\/(\w+)$/.exec(req.url ?? "")?.[1];
    const params = fn && signatures.get(fn);
    if (req.method !== "POST" || !fn || !params) return send(404, { message: "not found" });
    const key = req.headers.apikey;
    const role = key === o.serviceKey ? "service_role" : key === o.anonKey ? "anon" : null;
    if (!role) return send(401, { message: "invalid key" });
    try {
      const args = JSON.parse(await body(req));
      const call = params.map((p, i) => `${p.name} => $${i + 1}::${p.type}`).join(", ");
      const out = await db.transaction(async (tx) => {
        await tx.exec(`set local role ${role}`);
        return tx.query<{ r: string }>(`select to_jsonb(public.${fn}(${call}))::text r`, params.map((p) => args[p.name] ?? null));
      });
      send(200, out.rows[0].r ?? "null");
    } catch (e) {
      const message = (e as Error).message;
      send(/permission denied/.test(message) ? 403 : 400, { message });
    }
  });

  const channels = new Map<string, Set<WebSocket>>();
  const oldProtocol = new WeakSet<WebSocket>();
  const stats = { delivered: 0, pushes: 0 };
  const wss = new WebSocketServer({ server, path: "/realtime/v1/websocket" });
  wss.on("connection", (ws, req) => {
    const query = new URL(req.url!, "http://x").searchParams;
    if (query.get("apikey") !== o.anonKey) return ws.close(4001, "invalid key");
    if (query.get("vsn") !== "2.0.0") oldProtocol.add(ws);
    ws.on("message", (raw) => {
      const m = JSON.parse(raw.toString());
      const [joinRef, ref, topic, event] = Array.isArray(m) ? m : [m.join_ref, m.ref, m.topic, m.event];
      const reply = { status: "ok", response: event === "phx_join" ? { postgres_changes: [] } : {} };
      if (event === "phx_join") {
        if (!channels.has(topic)) channels.set(topic, new Set());
        channels.get(topic)!.add(ws);
      } else if (event === "phx_leave") channels.get(topic)?.delete(ws);
      else if (event === "broadcast") return; // No insert policy exists, so browser messages go nowhere.
      ws.send(JSON.stringify(Array.isArray(m) ? [joinRef, ref, topic, "phx_reply", reply]
        : { join_ref: joinRef, ref, topic, event: "phx_reply", payload: reply }));
    });
    ws.on("close", () => channels.forEach((set) => set.delete(ws)));
  });
  await db.listen("realtime", (raw) => {
    const m = JSON.parse(raw);
    const topic = `realtime:${m.topic}`;
    const payload = { type: "broadcast", event: m.event, payload: m.payload };
    stats.pushes++;
    for (const ws of channels.get(topic) ?? []) {
      stats.delivered++;
      ws.send(JSON.stringify(oldProtocol.has(ws) ? { topic, event: "broadcast", payload, ref: null } : [null, null, topic, "broadcast", payload]));
    }
  });

  await new Promise<void>((done, fail) => server.once("error", fail).listen(o.port, "0.0.0.0", done));
  return { db, stats, close: async () => { wss.clients.forEach((c) => c.terminate()); wss.close(); server.close(); await db.close(); } };
}
