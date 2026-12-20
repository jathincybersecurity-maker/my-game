import { api, sleep } from "@/lib/api";

/**
 * The game clock: this device's steady timer, corrected to the server's time.
 * performance.now() is used because it ignores changes to the device's own clock.
 */
let offset: number | null = null;
let running: Promise<void> | null = null;

export const isSynced = () => offset !== null;
export const serverNow = () => performance.now() + (offset ?? performance.timeOrigin);

async function measure() {
  let best = Infinity;
  for (let i = 0; i < 5; i++) {
    const sent = performance.now();
    try {
      const { now } = await api<{ now: number }>("time");
      const trip = performance.now() - sent;
      // The quickest round trip has the least room for error.
      if (trip < best) { best = trip; offset = now - (sent + trip / 2); }
    } catch { await sleep(500); }
  }
}

export async function syncClock() {
  running ??= measure().finally(() => { running = null; });
  await running;
  if (offset === null) { await sleep(1500); return syncClock(); }
}
