import { AppError, isErrorCode } from "./errors";

/** Calls our own API. Every failure arrives as an AppError with words ready to show. */
export async function api<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  const timeout = AbortSignal.timeout(10_000);
  try {
    res = await fetch(`/api/${path}`, {
      ...(body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch {
    throw new AppError("offline");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw new AppError(isErrorCode(data?.error) ? data.error : "database");
  return data as T;
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
