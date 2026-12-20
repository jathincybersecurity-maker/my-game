"use client";
import { Flame, WifiOff } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { SYMBOLS } from "@/engine/symbols";
import { phaseKey, SCHEDULE, type Phase } from "@/engine/schedule";
import { useClockSync, usePhase, useRemaining } from "@/hooks/useGameClock";
import { usePlay, type MyAnswer } from "@/hooks/usePlay";
import { useRoom } from "@/hooks/useRoom";
import { AppError } from "@/lib/errors";
import { accuracy, clock, number, ordinal, plural } from "@/lib/format";
import { play } from "@/lib/sound";
import { serverNow } from "@/realtime/clock";
import { MemorizeView, PromptLine, QuestionView } from "./ChallengeView";
import { JoinQr } from "./JoinInfo";
import { Leaderboard } from "./Leaderboard";
import { FinalResults } from "./FinalResults";
import { FloatingTiles } from "./Backdrop";
import { RoundIntro, RoundTiles } from "./RoundIntro";
import { SymbolIcon } from "./SymbolIcon";
import { BigCount, Logo, MuteButton, Notice, TimeBar } from "./ui";

const onNet = (l: () => void) => { addEventListener("online", l); addEventListener("offline", l); return () => { removeEventListener("online", l); removeEventListener("offline", l); }; };

function OfflineBar() {
  const online = useSyncExternalStore(onNet, () => navigator.onLine, () => true);
  if (online) return null;
  return <p role="alert" className="flex items-center justify-center gap-2 bg-bad py-2 font-semibold text-white"><WifiOff aria-hidden size={18} />You&apos;re offline. Your score is safe, and the game continues when you reconnect.</p>;
}

/** Plays the right sound as the game moves from phase to phase. */
export function PhaseSounds({ phase }: { phase: Phase }) {
  const { name } = phase;
  const key = phaseKey(phase);
  useEffect(() => {
    if (name === "intro") play("round");
    if (name === "show") play("flash");
  }, [name, key]);
  return null;
}

function Feedback({ phase, mine, offline }: { phase: Extract<Phase, { name: "question" | "reveal" }>; mine: MyAnswer | null; offline: boolean }) {
  const r = mine?.result;
  if (mine?.problem) return <p className="font-semibold text-bad">{mine.problem}</p>;
  if (!mine) return phase.name === "reveal" ? <p className="text-xl text-muted">No answer this time</p> : offline ? <p className="text-muted">Loading the question</p> : null;
  if (!r) return <p className="text-xl text-muted">Answer sent</p>;
  const extras = [r.speed && `speed +${r.speed}`, r.streakBonus && `streak +${r.streakBonus}`, r.perfectBonus && `perfect +${r.perfectBonus}`].filter(Boolean);
  return (
    <div className="animate-pop">
      <p className={`display text-3xl ${r.correct ? "text-good" : "text-bad"}`}>{r.correct ? `+${number(r.points)}` : `Wrong, ${r.points}`}</p>
      {extras.length > 0 && <p className="mt-1 text-muted">Includes {extras.join(", ")}</p>}
    </div>
  );
}

/** Five tiles that take turns showing a symbol while the room fills. */
function WaitingTiles() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setN((v) => v + 1), 900);
    return () => clearInterval(timer);
  }, []);
  return [0, 1, 2, 3, 4].map((i) => (
    <span key={i} className="tile w-14 sm:w-16" data-seen={n % 5 === i}>
      <span className="tile-body">
        <span className="tile-face tile-back text-xl">?</span>
        <span className="tile-face tile-front"><SymbolIcon tile={{ s: SYMBOLS[(Math.floor(n / 5) * 5 + i) % SYMBOLS.length] }} /></span>
      </span>
    </span>
  ));
}

function Lobby({ code, count, names, nickname }: { code: string; count: number; names: string[]; nickname?: string }) {
  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 content-center gap-10 px-5 py-8 md:grid-cols-[1fr_auto]">
      <div>
        <h1 className="text-4xl leading-tight sm:text-5xl">{nickname ? `You're in, ${nickname}` : "You're in"}</h1>
        <p className="mt-4 text-xl text-muted">The game starts for everyone at once. Keep this page open and your sound on.</p>
        <div aria-hidden className="mt-8 flex gap-2">
          <WaitingTiles />
        </div>
        <p className="mt-3 text-muted">Waiting for the host to start</p>
        <h2 className="nums mt-9 text-2xl">{plural(count, "player")} here</h2>
        <ul className="mt-4 flex max-h-52 flex-wrap gap-2 overflow-y-auto">
          {names.map((n) => <li key={n} className={`rounded-full px-3.5 py-1.5 ${n === nickname ? "bg-grape text-white" : "bg-panel"}`}>{n}</li>)}
        </ul>
      </div>
      <div className="flex items-center gap-5 md:flex-col md:items-start">
        <JoinQr code={code} className="w-32 md:w-56" />
        <p className="text-lg">Friends can join with<span className="display mt-1 block text-3xl tracking-wider text-grape">{code}</span></p>
      </div>
    </main>
  );
}

export function PlayRoom({ id }: { id: string }) {
  const synced = useClockSync();
  const [removed, setRemoved] = useState<number | null>(null);
  const onRemoved = useCallback((seat: number) => setRemoved(seat), []);
  const { room, error } = useRoom(id, { onRemoved });
  const live = room?.status === "live";
  const startsAt = live ? room.startsAt : null;
  const phase = usePhase(startsAt, synced);
  const { me, problem, layout, prompts, reveal, board, mine, answer } = usePlay(id, startsAt, phase);
  const remaining = useRemaining(live ? room.endsAt : null, synced);
  const now = useCallback(() => (phase && startsAt !== null ? serverNow() - startsAt - phase.from : 0), [phase, startsAt]);

  if (problem === "removed" || (removed !== null && removed === me?.seat)) return <Notice title="You've left this room">The host removed you from this game.</Notice>;
  if (problem === "not_joined" && room?.status !== "finished") {
    return <Notice title="Join first" action={<Link className="btn btn-go" href={room ? `/join/${room.code}` : "/join"}>Join this game</Link>}>This device doesn&apos;t have a place in this room yet.</Notice>;
  }
  if (error instanceof AppError && error.code === "room_not_found") return <Notice title="Room not found">{error.message}</Notice>;
  if (room?.status === "cancelled") return <Notice title="Game cancelled">The host cancelled this room. Ask for a new code.</Notice>;
  if (room?.status === "expired") return <Notice title="Room expired">This room was open too long without starting. Ask the host for a new code.</Notice>;
  if (room?.status === "finished" || phase?.name === "finished") return <FinalResults id={id} />;
  if (!room || (live && !phase)) return <main className="grid min-h-dvh place-items-center text-xl text-muted">{error ? error.message : "Connecting to the game"}</main>;

  const standings = board ?? room.board;
  // Before anyone scores, places are only joining order, so say nothing.
  const rank = me && standings?.top[0]?.score ? standings.order.indexOf(me.seat) + 1 : 0;

  if (!phase || phase.name === "countdown") {
    return (
      <>
        <FloatingTiles />
        <div className="flex min-h-dvh flex-col">
          <OfflineBar />
          <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-4"><Logo /><MuteButton /></header>
          {phase && startsAt !== null ? (
            <main className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
              <p className="text-2xl">Get ready</p>
              <BigCount tiles to={startsAt} className="my-6 justify-center text-[clamp(9rem,46vw,17rem)] text-[#7b52ee]" />
              <p className="text-muted">Ten minutes, five rounds</p>
            </main>
          ) : <Lobby code={room.code} count={room.count} names={room.names} nickname={me?.nickname} />}
        </div>
      </>
    );
  }
  if (startsAt === null) return null;

  const { round } = phase;
  const final = round.multiplier > 1;
  const question = phase.name === "question" || phase.name === "reveal" ? phase.question : null;
  const prompt = question && prompts[question.seq];
  const myTurn = question && mine?.q === question.seq ? mine : null;
  const shownReveal = question && phase.name === "reveal" && reveal?.q === question.seq ? reveal : null;
  // The reveal brings the next question with it, so keep this one on screen until the phase moves on.
  return (
    <div className={`flex min-h-dvh flex-col ${final ? "bg-[radial-gradient(60rem_40rem_at_50%_110%,#ffd27a,transparent)]" : ""}`}>
      <OfflineBar />
      <PhaseSounds phase={phase} />
      {myTurn?.result && phase.name === "question" && (
        <div key={question!.seq} className="flash" style={{ boxShadow: `inset 0 0 90px 6px ${myTurn.result.correct ? "#2fcb82cc" : "#ff5c7acc"}` }} />
      )}
      <header className="mx-auto w-full max-w-3xl px-4 pt-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <RoundTiles round={round.no} className="h-2.5 w-6 sm:w-8" />
            <p className="nums mt-1.5 text-muted">{round.title}{final && <span className="font-bold text-amber"> x2</span>}</p>
          </div>
          <p className="display nums text-2xl" aria-label="Time left in the game">{remaining === null ? "" : clock(remaining)}</p>
          <MuteButton />
        </div>
        <div className="nums mt-3 flex items-baseline justify-between gap-3 whitespace-nowrap rounded-xl bg-panel px-4 shadow-[0_8px_22px_-12px_#6d45dd66] py-2.5">
          <p><span className="display text-2xl">{number(me?.score ?? 0)}</span> <span className="text-muted">points</span></p>
          {(me?.streak ?? 0) >= 2 && <p key={me!.streak} className="flex animate-pop items-center gap-1 font-bold text-amber"><Flame aria-hidden size={18} className="self-center" />{me!.streak}<span className="max-sm:sr-only"> in a row</span></p>}
          <p>{rank ? <><span className="display text-2xl">{ordinal(rank)}</span> <span className="text-muted">of {standings!.count}</span></> : null}</p>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-4 px-4 py-4">
        {phase.name === "intro" && <RoundIntro round={round} />}

        {phase.name === "break" && (
          <div>
            <h1 className="mb-4 text-3xl">{round.no === SCHEDULE.rounds.length ? "Answers are in" : `After round ${round.no}`}</h1>
            <Leaderboard rows={standings?.top ?? []} mySeat={me?.seat} />
            {rank > 10 && <p className="mt-3 rounded-xl bg-grape px-4 text-white py-3">You&apos;re {ordinal(rank)} with {number(me!.score)} points and {accuracy(me!.correct, me!.answered)} accuracy.</p>}
            {round.no === SCHEDULE.rounds.length && <p className="mt-5 text-center text-xl">Final results in <BigCount tiles to={startsAt + phase.to} className="mt-4 justify-center text-[6rem] text-[#f79a12]" /></p>}
          </div>
        )}

        {(phase.name === "ready" || phase.name === "show" || phase.name === "gap") && (
          <>
            <h1 className="text-center text-[clamp(1.5rem,6vw,2.2rem)]">
              {phase.name === "ready" ? "Get ready" : phase.name === "gap" ? "Now remember" : phase.challenge.kind === "sequence" ? "Watch the pattern" : "Memorise these"}
            </h1>
            <MemorizeView layout={phase.name === "show" && layout?.seq === phase.challenge.seq ? layout.data : null} now={now} />
            {phase.name === "show" && !layout && <p role="status" className="text-center text-muted">Loading the board</p>}
            <TimeBar key={phaseKey(phase)} from={startsAt + phase.from} to={startsAt + phase.to} />
          </>
        )}

        {question && (
          <>
            {prompt ? (
              <>
                <PromptLine prompt={prompt} />
                <QuestionView key={question.seq} prompt={prompt} choice={myTurn?.choice ?? null} correct={myTurn?.result?.correct ?? null}
                  answer={shownReveal?.answer ?? null} open={phase.name === "question"} onAnswer={answer} />
              </>
            ) : <p role="status" className="py-24 text-center text-xl text-muted">{phase.name === "question" ? "Loading the question" : "The next question is coming up"}</p>}
            {phase.name === "question" ? <TimeBar key={phaseKey(phase)} from={startsAt + phase.from} to={startsAt + phase.to} urgent={final} /> : <div className="h-2.5" />}
            <div role="status" className="min-h-16 text-center"><Feedback phase={phase as Extract<Phase, { name: "question" }>} mine={myTurn} offline={false} /></div>
          </>
        )}
      </main>
    </div>
  );
}
