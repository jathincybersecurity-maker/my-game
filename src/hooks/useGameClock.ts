"use client";
import { useEffect, useState } from "react";
import { phaseAt, phaseKey, type Phase } from "@/engine/schedule";
import { isSynced, serverNow, syncClock } from "@/realtime/clock";

/** Keeps this device on the server's time, and says when the first sync is done. */
export function useClockSync() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    const sync = () => void syncClock().then(() => { if (on) setReady(isSynced()); });
    const wake = () => { if (document.visibilityState === "visible") sync(); };
    sync();
    const timer = setInterval(sync, 60_000);
    document.addEventListener("visibilitychange", wake);
    return () => { on = false; clearInterval(timer); document.removeEventListener("visibilitychange", wake); };
  }, []);
  return ready;
}

/** The current phase. Re-renders only when the phase changes. */
export function usePhase(startsAt: number | null, ready: boolean): Phase | null {
  const [phase, setPhase] = useState<Phase | null>(null);
  useEffect(() => {
    if (!ready || startsAt === null) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const elapsed = serverNow() - startsAt;
      const next = phaseAt(elapsed);
      setPhase((old) => (old && phaseKey(old) === phaseKey(next) ? old : next));
      if (next.name !== "finished") timer = setTimeout(tick, Math.min(250, Math.max(8, next.to - elapsed)));
    };
    tick();
    return () => clearTimeout(timer);
  }, [startsAt, ready]);
  return ready && startsAt !== null ? phase : null;
}

/** Milliseconds left until a server time, to the nearest second. */
export function useRemaining(until: number | null, ready = true) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (until === null || !ready) return;
    const tick = () => setLeft(Math.max(0, Math.ceil((until - serverNow()) / 1000) * 1000));
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [until, ready]);
  return until === null || !ready ? null : left;
}
