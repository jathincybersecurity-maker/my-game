import "server-only";
import { AppError } from "@/lib/errors";

const NO_STORE = { "cache-control": "private, no-store" };
export const ok = (data: unknown) => Response.json(data, { headers: NO_STORE });

/** The same answer for everyone, so Vercel's CDN can serve a whole hall from one database read. */
export const shared = (data: unknown, seconds: number) =>
  Response.json(data, { headers: { "cache-control": `public, max-age=0, s-maxage=${seconds}` } });

export async function handle(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (e) {
    if (!(e instanceof AppError)) console.error(e);
    const err = e instanceof AppError ? e : new AppError("database");
    return Response.json({ error: err.code, message: err.message }, { status: err.status, headers: NO_STORE });
  }
}

/** Accepting only JSON also blocks plain cross-site form posts. */
export async function readJson(req: Request): Promise<Record<string, unknown>> {
  if (!req.headers.get("content-type")?.startsWith("application/json")) throw new AppError("bad_request");
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new AppError("bad_request");
  return body as Record<string, unknown>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function roomId(id: string) {
  if (!UUID.test(id)) throw new AppError("room_not_found");
  return id;
}
export function seqNumber(v: unknown) {
  const n = typeof v === "string" && /^\d{1,3}$/.test(v) ? Number(v) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 999) throw new AppError("bad_request");
  return n;
}
