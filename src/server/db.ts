import "server-only";
import { AppError, type ErrorCode } from "@/lib/errors";

/**
 * Calls a Postgres function through Supabase's REST API with the server key.
 * Plain fetch keeps the server bundle small; nothing here needs the full client library.
 */
export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new AppError("not_configured");

  const headers: Record<string, string> = { "content-type": "application/json", apikey: key };
  // Legacy keys are JWTs and carry the role themselves. New secret keys must only be sent as apikey.
  if (key.startsWith("eyJ")) headers.authorization = `Bearer ${key}`;

  let res: Response;
  try {
    res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: "POST", headers, body: JSON.stringify(args), cache: "no-store", signal: AbortSignal.timeout(8000),
    });
  } catch (cause) {
    console.error(`Database call ${fn} did not complete`, cause);
    throw new AppError("database");
  }
  if (!res.ok) {
    const text = await res.text();
    console.error(`Database call ${fn} failed`, res.status, text.slice(0, 500));
    // PostgREST's code for a function that does not exist.
    throw new AppError(text.includes("PGRST202") ? "not_installed" : "database");
  }
  const data = (await res.json()) as T & { error?: ErrorCode };
  if (data && typeof data === "object" && data.error) throw new AppError(data.error);
  return data;
}
