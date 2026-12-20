import type { SupabaseClient } from "@supabase/supabase-js";

type Handler = (event: string, payload: Record<string, unknown>) => void;
let client: Promise<SupabaseClient | null> | null = null;

async function connect() {
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !key) return null;
  const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
  // With the local database, a phone has to reach the computer by its network address.
  if (["localhost", "127.0.0.1"].includes(url.hostname)) url.hostname = window.location.hostname;
  const { createClient } = await import("@supabase/supabase-js");
  const c = createClient(url.origin, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  await c.realtime.setAuth();
  return c;
}

/**
 * Listens to a private Supabase Realtime channel. Browsers can only receive on it.
 * The game stays correct without it: pages also check the server now and then.
 */
export function listen(topic: string, onEvent: Handler, onStatus?: (live: boolean) => void) {
  let closed = false;
  let stop = () => {};
  client ??= connect().catch(() => null);
  void client.then((c) => {
    if (!c || closed) return;
    const channel = c.channel(topic, { config: { private: true } });
    channel
      .on("broadcast", { event: "*" }, (m) => onEvent(m.event, (m.payload ?? {}) as Record<string, unknown>))
      .subscribe((status) => { if (!closed) onStatus?.(status === "SUBSCRIBED"); });
    stop = () => void c.removeChannel(channel);
  });
  return () => { closed = true; stop(); };
}
