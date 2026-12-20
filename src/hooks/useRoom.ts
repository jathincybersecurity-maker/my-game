"use client";
import { useCallback, useEffect, useState } from "react";
import type { Board, RoomState } from "@/engine/types";
import { api } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { listen } from "@/realtime/channel";

/**
 * Room state, from Realtime pushes plus a slow check that covers missed messages.
 * `stage` also receives live scores and joins: only the projector and host ask for it.
 */
export function useRoom(id: string, { stage = false, onRemoved }: { stage?: boolean; onRemoved?: (seat: number) => void } = {}) {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [live, setLive] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const next = await api<RoomState>(`rooms/${id}/state`);
      // A cached reply can be a second old. Never go back to the lobby after a start message.
      setRoom((old) => (old?.status === "live" && next.status === "lobby" ? old : next));
      setError(null);
    } catch (e) {
      if (e instanceof AppError) setError(e);
    }
  }, [id]);

  useEffect(() => {
    const stops = [listen(`room:${id}`, (event, p) => {
      if (event === "removed") return onRemoved?.(p.seat as number);
      if (event !== "state") return;
      setRoom((old) => old && { ...old, ...(p as Partial<RoomState>) });
      if (p.status !== "live") setTimeout(refresh, 1200);
    }, setLive)];
    if (stage) stops.push(listen(`stage:${id}`, (event, p) => {
      if (event === "board") setRoom((old) => old && { ...old, board: p as unknown as Board, count: (p as unknown as Board).count });
      if (event === "joined") setRoom((old) => old && { ...old, count: p.count as number, names: [p.name as string, ...old.names] });
    }));
    return () => stops.forEach((s) => s());
  }, [id, stage, refresh, onRemoved]);

  const status = room?.status;
  const over = status === "finished" || status === "cancelled" || status === "expired";
  useEffect(() => {
    if (over) return;
    const first = setTimeout(refresh, 0);
    const every = status === "live" ? (stage ? 8000 : live ? 20_000 : 6000) : stage ? 5000 : live ? 8000 : 3000;
    const timer = setInterval(refresh, every + Math.random() * 1000);
    const wake = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", wake);
    return () => { clearTimeout(first); clearInterval(timer); document.removeEventListener("visibilitychange", wake); };
  }, [refresh, over, status, stage, live]);

  return { room, error, refresh };
}
