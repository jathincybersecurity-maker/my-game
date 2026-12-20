"use client";
import { Download, KeyRound, MonitorPlay, Play, Square, UserX, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { RoomState } from "@/engine/types";
import { useClockSync, usePhase, useRemaining } from "@/hooks/useGameClock";
import { useRoom } from "@/hooks/useRoom";
import { api, errorText } from "@/lib/api";
import { clock, number, plural } from "@/lib/format";
import { AppError } from "@/lib/errors";
import { CodeTiles, isLocalUrl, JoinQr, useJoinUrl } from "./JoinInfo";
import { Leaderboard } from "./Leaderboard";
import { RoundTiles } from "./RoundIntro";
import { ConfirmButton, ErrorLine, Logo, Notice } from "./ui";

interface View { state: RoomState; players: { seat: number; name: string; score: number; online: boolean }[] }
const DOING = { countdown: "Starting", intro: "Round introduction", ready: "Get ready", show: "Players are memorising", gap: "Board hidden", question: "Players are answering", reveal: "Showing the answer", break: "Between rounds", finished: "Finished" } as const;

export function HostDashboard({ id }: { id: string }) {
  const synced = useClockSync();
  const { room, refresh } = useRoom(id, { stage: true });
  const [view, setView] = useState<View | null>(null);
  const [denied, setDenied] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const phase = usePhase(room?.status === "live" ? room.startsAt : null, synced);
  const remaining = useRemaining(room?.status === "live" ? room.endsAt : null, synced);
  const url = useJoinUrl(room?.code ?? "");

  const load = useCallback(async () => {
    try {
      // A private host link carries its key after the #, which browsers never send to servers or logs.
      const key = window.location.hash.slice(1);
      if (key) {
        window.history.replaceState(null, "", window.location.pathname);
        setView(await api<View>(`rooms/${id}/host`, { action: "claim", key }));
      } else setView(await api<View>(`rooms/${id}/host`));
    } catch (e) {
      if (e instanceof AppError && (e.code === "not_host" || e.code === "room_not_found")) setDenied(e.message);
    }
  }, [id]);

  const status = room?.status;
  const count = room?.count;
  // Reload the player list when someone joins, and every few seconds for who is connected.
  useEffect(() => {
    const first = setTimeout(load, 250);
    const timer = setInterval(load, 6000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [load, status, count]);

  const act = async (action: string, extra: object = {}) => {
    setBusy(true);
    setMessage("");
    try { await api(`rooms/${id}/host`, { action, ...extra }); await Promise.all([refresh(), load()]); } catch (e) { setMessage(errorText(e)); }
    setBusy(false);
  };
  const copyLink = async () => {
    try {
      const { key } = await api<{ key: string }>(`rooms/${id}/host`, { action: "link" });
      await navigator.clipboard.writeText(`${window.location.origin}/host/${id}#${key}`);
      setMessage("Host link copied. Anyone with it can control this game.");
    } catch (e) { setMessage(e instanceof AppError ? e.message : "This browser blocked copying. Open this page over https or on localhost, then try again."); }
  };

  if (denied) return <Notice title="Not your room" action={<Link href="/host" className="btn btn-go">Host a new game</Link>}>{denied}</Notice>;
  if (!room || !view) return <main className="grid min-h-dvh place-items-center text-xl text-muted">Opening host controls</main>;

  const lobby = status === "lobby", live = status === "live", finished = status === "finished";
  const online = view.players.filter((p) => p.online).length;
  const round = phase && "round" in phase ? phase.round : null;
  return (
    <div className="mx-auto max-w-7xl px-5 py-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Logo />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={copyLink}><KeyRound aria-hidden size={18} />Copy host link</button>
          <a className="btn" href={`/screen/${id}`} target="_blank" rel="noopener"><MonitorPlay aria-hidden size={18} />Open projector display</a>
        </div>
      </header>

      <main className="grid gap-8 py-7 lg:grid-cols-[22rem_1fr]">
        <section className="grid content-start gap-5">
          <h1 className="sr-only">Host controls for room {room.code}</h1>
          <CodeTiles code={room.code} className="text-[2.5rem]" />
          {lobby && <JoinQr code={room.code} className="w-full max-w-64" />}
          {lobby && url && (isLocalUrl(url)
            ? <p className="text-amber">Phones can&apos;t open a localhost address. Open this page using your computer&apos;s network address instead.</p>
            : <p className="break-all text-muted">{url}</p>)}

          {live && (
            <div className="grid gap-3 rounded-3xl bg-panel p-5 shadow-[0_14px_34px_-16px_#6d45dd66]">
              <p className="display nums text-6xl" aria-label="Time left">{phase?.name === "countdown" ? "10:00" : remaining === null ? "" : clock(remaining)}</p>
              {round && <RoundTiles round={round.no} />}
              <p className="text-xl font-semibold">{round ? `Round ${round.no}, ${round.title}` : "Starting"}</p>
              <p className="text-muted">{phase ? DOING[phase.name] : ""}</p>
            </div>
          )}

          {lobby && (
            <button type="button" className="btn btn-go min-h-16 text-2xl" disabled={busy || !room.count} onClick={() => act("start")}>
              <Play aria-hidden />{room.count ? `Start game with ${plural(room.count, "player")}` : "Waiting for players"}
            </button>
          )}
          {live && <ConfirmButton label="End game" icon={<Square aria-hidden size={18} />} question="End the game now? Current scores become the final results." yes="End game" no="Keep playing" onConfirm={() => act("end")} disabled={busy} />}
          {(lobby || live) && <ConfirmButton label="Cancel room" icon={<X aria-hidden size={18} />} question="Cancel this room? Everyone is sent out and no results are saved." yes="Cancel room" no="Keep the room" onConfirm={() => act("cancel")} disabled={busy} />}
          {finished && <a className="btn btn-go min-h-14 text-lg" href={`/api/rooms/${id}/export`} download><Download aria-hidden size={20} />Export results as CSV</a>}
          {!lobby && !live && <Link href="/host" className="btn">Host another game</Link>}
          {finished && <p className="text-lg">The game is finished. Final results are on the projector display.</p>}
          {status === "cancelled" && <p className="text-lg">This room is cancelled.</p>}
          {status === "expired" && <p className="text-lg">This room expired before it started.</p>}
          {message.startsWith("Host link") ? <p role="status" className="text-good">{message}</p> : <ErrorLine>{message}</ErrorLine>}
        </section>

        <div className="grid content-start gap-9">
          {!lobby && status !== "cancelled" && status !== "expired" && (
            <section><h2 className="mb-3 text-2xl">{finished ? "Final top 10" : "Live leaderboard"}</h2><Leaderboard rows={room.board?.top ?? []} /></section>
          )}
          <section>
            <h2 className="nums text-2xl">{view.players.length} of {room.maxPlayers} players</h2>
            <p className="mt-2 text-muted">{online} connected in the last minute</p>
            {view.players.length === 0 ? <p className="mt-5 max-w-[46ch] text-lg">Open the projector display so people can scan the QR code. They&apos;ll appear here as they join.</p> : (
              <ul className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {view.players.map((p) => (
                  <li key={p.seat} className="flex items-center gap-3 rounded-xl bg-panel py-1.5 pl-3 pr-1.5">
                    <span title={p.online ? "Connected" : "Disconnected"} className={`size-2.5 shrink-0 rounded-[3px] ${p.online ? "bg-good" : "bg-muted/40"}`}><span className="sr-only">{p.online ? "Connected" : "Disconnected"}</span></span>
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    {!lobby && <span className="nums text-muted">{number(p.score)}</span>}
                    {(lobby || live) && (
                      <button type="button" className="grid size-10 place-items-center rounded-lg text-muted hover:bg-bad hover:text-white" aria-label={`Remove ${p.name}`} title={`Remove ${p.name}`}
                        onClick={() => { if (window.confirm(`Remove ${p.name} from this game?`)) void act("remove", { seat: p.seat }); }}><UserX aria-hidden size={18} /></button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
