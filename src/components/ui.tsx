"use client";
import { Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { isMuted, onMuteChange, play, setMuted, unlockSound } from "@/lib/sound";
import { serverNow } from "@/realtime/clock";

export function Logo({ className = "" }: { className?: string }) {
  return <Link href="/" className={`wide text-2xl leading-none tracking-tight text-grape ${className}`}>Memory Flash</Link>;
}

export function MuteButton() {
  const muted = useSyncExternalStore(onMuteChange, isMuted, () => false);
  return (
    <button type="button" className="btn-round" aria-pressed={muted} aria-label={muted ? "Turn sound on" : "Turn sound off"}
      onClick={() => { unlockSound(); setMuted(!muted); }}>
      {muted ? <VolumeX aria-hidden size={22} /> : <Volume2 aria-hidden size={22} />}
    </button>
  );
}

export function SoundUnlock() {
  useEffect(() => {
    const on = () => unlockSound();
    window.addEventListener("pointerdown", on);
    window.addEventListener("keydown", on);
    return () => { window.removeEventListener("pointerdown", on); window.removeEventListener("keydown", on); };
  }, []);
  return null;
}

/** A bar that empties between two server times. It starts part-way if the page opened late. */
export function TimeBar({ from, to, urgent = false }: { from: number; to: number; urgent?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const a = ref.current!.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: to - from, fill: "forwards" });
    a.currentTime = Math.max(0, serverNow() - from);
    return () => a.cancel();
  }, [from, to]);
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-track">
      <div ref={ref} className={`h-full origin-left rounded-full ${urgent ? "bg-[#f0541e]" : "bg-violet"}`} />
    </div>
  );
}

/** Counts whole seconds down to a server time, with a tick for each. `tiles` draws it as a board. */
export function BigCount({ to, className = "", tiles = false }: { to: number; className?: string; tiles?: boolean }) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setN(Math.max(0, Math.ceil((to - serverNow()) / 1000)));
    tick();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [to]);
  useEffect(() => { if (n) play("tick"); }, [n]);
  if (tiles) return <span role="timer" aria-label={n ? String(n) : ""} className={`flex ${className}`}>{n !== null && <TileNumber value={n} />}</span>;
  return <span key={n} role="timer" className={`display wide nums inline-block animate-slam ${className}`}>{n ? n : ""}</span>;
}

const DIGITS = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001", "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111"];

/** A number on a small board of tiles, three wide and five high for each digit. Height follows the font size. */
export function TileNumber({ value }: { value: number }) {
  return (
    <span aria-hidden className="flex gap-[0.13em]">
      {[...String(value)].map((d, i, all) => (
        <span key={all.length - i} className="grid w-[0.58em] grid-cols-3 gap-[0.02em]">
          {[...DIGITS[Number(d)]].map((on, k) => <span key={k} className="dot" data-on={on === "1"} />)}
        </span>
      ))}
    </span>
  );
}

/** A small picture made of tiles. `x` is lit, `o` is dim. */
export function TileGlyph({ rows, className = "" }: { rows: string[]; className?: string }) {
  return (
    <span aria-hidden className={`grid shrink-0 gap-[3px] ${className}`} style={{ gridTemplateColumns: `repeat(${rows[0].length}, 1fr)` }}>
      {rows.flatMap((r, y) => [...r].map((c, x) => <span key={`${x}${y}`} className={`aspect-square rounded-[22%] ${c === "x" ? "bg-current" : c === "o" ? "bg-current opacity-25" : ""}`} />))}
    </span>
  );
}

export function Notice({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-6">
      <h1 className="text-4xl">{title}</h1>
      <div className="text-lg text-muted">{children}</div>
      <div className="flex flex-wrap gap-3">{action ?? <Link href="/" className="btn btn-go">Go to the start page</Link>}</div>
    </main>
  );
}

export function ErrorLine({ children }: { children: ReactNode }) {
  return <p role="alert" className="min-h-6 font-semibold text-bad">{children}</p>;
}

/** Asks once more, in place, before doing something that cannot be undone. */
export function ConfirmButton({ label, icon, question, yes, no, onConfirm, disabled }: {
  label: string; icon?: ReactNode; question: string; yes: string; no: string; onConfirm: () => void; disabled?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className="btn btn-stop" disabled={disabled} onClick={() => setAsking(true)}>{icon}{label}</button>;
  return (
    <div role="alertdialog" aria-label={question} className="flex flex-wrap items-center gap-3">
      <p className="w-full font-semibold">{question}</p>
      <button type="button" autoFocus className="btn btn-stop" onClick={() => { setAsking(false); onConfirm(); }}>{yes}</button>
      <button type="button" className="btn" onClick={() => setAsking(false)}>{no}</button>
    </div>
  );
}
