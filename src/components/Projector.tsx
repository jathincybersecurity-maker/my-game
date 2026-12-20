"use client";
import { Maximize } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { GAME_MS, phaseKey, SCHEDULE } from "@/engine/schedule";
import { useClockSync, usePhase, useRemaining } from "@/hooks/useGameClock";
import { useRoom } from "@/hooks/useRoom";
import { clock, plural } from "@/lib/format";
import { Totals, useResults } from "./FinalResults";
import { CodeTiles, JoinQr, useJoinUrl } from "./JoinInfo";
import { Leaderboard, Podium } from "./Leaderboard";
import { FloatingTiles } from "./Backdrop";
import { Confetti } from "./Confetti";
import { LogoMark } from "./LogoMark";
import { PhaseSounds } from "./PlayRoom";
import { RoundIntro, RoundTiles } from "./RoundIntro";
import { BigCount, Notice, TimeBar } from "./ui";

/** Stops the projector laptop from going to sleep in the middle of a game. */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const get = async () => { if (document.visibilityState === "visible") lock = await navigator.wakeLock?.request("screen").catch(() => null) ?? null; };
    void get();
    document.addEventListener("visibilitychange", get);
    return () => { document.removeEventListener("visibilitychange", get); void lock?.release(); };
  }, []);
}

function FullscreenButton() {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  if (full) return null;
  return <button type="button" className="btn fixed bottom-4 right-4 z-50" onClick={() => void document.documentElement.requestFullscreen?.()}><Maximize aria-hidden size={18} />Full screen</button>;
}

const Frame = ({ children, tiles = false }: { children: ReactNode; tiles?: boolean }) => (
  <>{tiles && <FloatingTiles />}<FullscreenButton /><main className="mx-auto flex h-dvh min-h-[34rem] max-w-[120rem] flex-col px-[4vw] py-[4vh]">{children}</main></>
);

function Winners({ id }: { id: string }) {
  const data = useResults(id, 0);
  if (!data) return <p className="m-auto text-[4vh] text-muted">Adding up the final scores</p>;
  const { results } = data;
  return (
    <>
      <Confetti />
      <h1 className="wide text-[7vh]">{results.top[0] ? `${results.top[0].name} wins` : "Game over"}</h1>
      <div className="mt-[4vh] grid flex-1 items-end gap-[4vw] lg:grid-cols-2">
        <Podium rows={results.top} />
        <div className="grid gap-[3vh] self-center"><Leaderboard final rows={results.top} from={4} big /><Totals results={results} big /></div>
      </div>
    </>
  );
}

const CUE = { ready: "Get ready", show: "Memorise", gap: "Now remember", question: "Answer now", reveal: "Time's up" } as const;

export function Projector({ id }: { id: string }) {
  useWakeLock();
  const synced = useClockSync();
  const { room, error } = useRoom(id, { stage: true });
  const phase = usePhase(room?.status === "live" ? room.startsAt : null, synced);
  const remaining = useRemaining(room?.status === "live" ? room.endsAt : null, synced);
  const url = useJoinUrl(room?.code ?? "");

  if (error?.code === "room_not_found") return <Notice title="Room not found">{error.message}</Notice>;
  if (room?.status === "cancelled" || room?.status === "expired") return <Notice title={room.status === "expired" ? "Room expired" : "Game cancelled"}>Open a new room from the host page.</Notice>;
  if (!room || (room.status === "live" && !phase)) return <Frame><p className="m-auto text-[4vh] text-muted">{error ? error.message : "Connecting to the game"}</p></Frame>;
  if (room.status === "finished" || phase?.name === "finished") return <Frame><Winners id={id} /></Frame>;

  if (!phase) {
    return (
      <Frame tiles>
        <div className="grid flex-1 items-center gap-[5vw] lg:grid-cols-[1fr_auto]">
          <div>
            <h1><span className="sr-only">Memory Flash</span><LogoMark className="w-[min(40vw,78vh)]" /></h1>
            <p className="slogan mt-[1vh] text-[3.6vh]">AI Brain Battle</p>
            <p className="mt-[3vh] text-[2.8vh] text-muted">Scan the code, or go to <b className="text-ink">{url.replace(/^https?:\/\/|\/join.*$/g, "")}</b> and enter</p>
            <CodeTiles code={room.code} className="mt-[1.5vh] text-[clamp(2.2rem,8vh,5.5rem)]" />
          </div>
          <JoinQr code={room.code} className="w-[min(60vh,38vw)] rotate-2 shadow-[0_30px_70px_-24px_#6d45dd88]" />
        </div>
        <div className="flex items-baseline gap-[2vw] pt-[3vh] pr-40">
          <p className="display nums shrink-0 text-[5vh] text-grape">{plural(room.count, "player")}</p>
          <p className="truncate text-[2.8vh]">{room.names.slice(0, 16).join(", ")}</p>
        </div>
      </Frame>
    );
  }

  if (phase.name === "countdown") {
    return <Frame><div className="m-auto text-center"><p className="text-[5vh]">{plural(room.count, "brain")}, ten minutes</p><BigCount tiles to={room.startsAt!} className="mt-[6vh] justify-center text-[56vh] text-[#7b52ee]" /></div></Frame>;
  }

  const { round } = phase;
  const start = room.startsAt!;
  const cue = phase.name in CUE ? CUE[phase.name as keyof typeof CUE] : null;
  const closing = remaining !== null && remaining <= 10_000;
  return (
    <Frame>
      <PhaseSounds phase={phase} />
      <header className="flex items-center justify-between gap-8">
        <div><RoundTiles round={round.no} className="h-[2vh] w-[5vh]" /><p className="mt-[1.2vh] text-[3.4vh] font-bold">{round.title}{round.multiplier > 1 && <span className="text-amber">, double points</span>}</p></div>
        <p className="nums text-right text-[2.6vh] text-muted"><b className="display text-[4vh] text-ink">{room.board?.active ?? room.count}</b> active {(room.board?.active ?? room.count) === 1 ? "player" : "players"}</p>
        <p className={`display wide nums text-[9vh] ${closing ? "text-bad" : ""}`} aria-label="Time left">{remaining === null ? "" : clock(remaining)}</p>
      </header>
      <div className="my-[2.5vh]"><TimeBar from={start} to={start + GAME_MS} urgent={closing} /></div>
      {phase.name === "intro" ? <div className="m-auto"><RoundIntro round={round} big /></div> : (
        <div className="grid flex-1 gap-[3vw] lg:grid-cols-[1fr_2.2fr]">
          <div className="flex flex-col justify-center gap-[3vh]">
            {cue ? (
              <>
                <p key={cue} className={`display animate-pop text-[clamp(2.4rem,8vh,6rem)] ${phase.name === "question" ? "text-grape" : phase.name === "show" ? "text-amber" : "text-ink"}`}>{cue}</p>
                <TimeBar key={phaseKey(phase)} from={start + phase.from} to={start + phase.to} />
                <p className="text-[2.6vh] text-muted">{round.rule}</p>
              </>
            ) : (
              <>
                <p className="display text-[clamp(2.4rem,7vh,5rem)]">{round.no === SCHEDULE.rounds.length ? "Final results in" : "Next round in"}</p>
                <BigCount tiles to={start + phase.to} className="text-[30vh] text-[#f79a12]" />
              </>
            )}
          </div>
          <div className="self-center"><Leaderboard rows={room.board?.top ?? []} big /></div>
        </div>
      )}
    </Frame>
  );
}
