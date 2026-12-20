"use client";
import { Undo2 } from "lucide-react";
import { useEffect, useState } from "react";
import { describe } from "@/engine/symbols";
import type { Layout, Prompt } from "@/engine/types";
import { play } from "@/lib/sound";
import { SymbolIcon } from "./SymbolIcon";
import { TileGrid, type Tone } from "./TileGrid";

const FRAME = "mx-auto w-full max-w-[min(94vw,54dvh,36rem)]";

/** Plays a pattern in time with the game clock: `now` says how far into the pattern we are. */
function Sequence({ layout, now }: { layout: Extract<Layout, { type: "sequence" }>; now: () => number }) {
  const [lit, setLit] = useState<number | null>(null);
  useEffect(() => {
    let shown = -1;
    const timer = setInterval(() => {
      const t = now();
      const i = Math.floor(t / layout.stepMs);
      const on = t >= 0 && i < layout.steps.length && t % layout.stepMs < layout.stepMs * 0.72;
      setLit(on ? layout.steps[i] : null);
      if (on && i !== shown) { shown = i; play("tap"); }
    }, 30);
    return () => clearInterval(timer);
  }, [layout, now]);
  return <TileGrid label="Pattern" cols={layout.cols} cells={layout.cells} tones={lit === null ? {} : { [lit]: "lit" }} />;
}

export function MemorizeView({ layout, cols = 4, cells = 16, now }: { layout: Layout | null; cols?: number; cells?: number; now: () => number }) {
  return (
    <div className={FRAME}>
      {!layout ? <TileGrid label="Hidden board" cols={cols} cells={cells} />
        : layout.type === "sequence" ? <Sequence layout={layout} now={now} />
          : <TileGrid label="Board to memorise" cols={layout.cols} cells={layout.tiles.length} tiles={layout.tiles} />}
    </div>
  );
}

interface QuestionProps {
  prompt: Prompt;
  /** What this player chose, once they have answered. */
  choice: number[] | null;
  /** Whether that was right, as soon as the server says. */
  correct: boolean | null;
  /** The real answer, after the question closes. */
  answer: number[] | null;
  open: boolean;
  onAnswer: (choice: number[]) => void;
}

/** Give it a `key` per question, so a half-entered pattern never carries over. */
export function QuestionView({ prompt, choice, correct, answer, open, onAnswer }: QuestionProps) {
  const [steps, setSteps] = useState<number[]>([]);
  const canPick = open && !choice;
  const pick = (i: number) => { play("tap"); onAnswer([i]); };
  const mark = (i: number): Tone | undefined => {
    if (answer?.[0] === i) return "good";
    if (choice?.[0] !== i) return undefined;
    return correct === null ? "picked" : correct ? "good" : "bad";
  };
  const wrongPick = correct === false && choice ? choice[0] : null;

  if (prompt.type === "sequence") {
    const entered = answer ?? choice ?? steps;
    const tones: Record<number, Tone> = {};
    const badges: Record<number, string> = {};
    entered.forEach((cell, i) => {
      tones[cell] = answer ? "good" : correct === null ? "picked" : correct ? "good" : "bad";
      badges[cell] = badges[cell] ? `${badges[cell]},${i + 1}` : String(i + 1);
    });
    const add = (i: number) => {
      play("tap");
      const next = [...steps, i];
      setSteps(next);
      if (next.length === prompt.length) onAnswer(next);
    };
    return (
      <div className={`${FRAME} ${wrongPick !== null && !answer ? "animate-shake" : ""}`}>
        <TileGrid label="Repeat the pattern" cols={prompt.cols} cells={prompt.cells} tones={tones} badges={badges}
          onPick={canPick && steps.length < prompt.length ? add : undefined} />
        <div className="mt-4 flex items-center justify-between">
          <p className="nums text-lg text-muted">{answer ? "The right order" : `${entered.length} of ${prompt.length} tiles`}</p>
          <button type="button" className="btn" disabled={!canPick || !steps.length} onClick={() => setSteps(steps.slice(0, -1))}>
            <Undo2 aria-hidden size={18} />Undo
          </button>
        </div>
      </div>
    );
  }

  if (prompt.type === "tile") {
    const tones: Record<number, Tone | undefined> = {};
    for (let i = 0; i < prompt.cells; i++) tones[i] = mark(i);
    const shown = answer && !prompt.board
      ? undefined : prompt.board;
    return (
      <div className={FRAME}>
        <TileGrid label={prompt.text} cols={prompt.cols} cells={prompt.cells} tiles={shown} tones={tones} shake={answer ? null : wrongPick}
          badges={prompt.board ? {} : answer ? { [answer[0]]: "✓" } : correct && choice ? { [choice[0]]: "✓" } : {}} onPick={canPick ? pick : undefined} />
      </div>
    );
  }

  return (
    <div className={FRAME}>
      <div className="mx-auto w-[min(100%,36dvh)]">
        <TileGrid label="Board" cols={prompt.cols} cells={prompt.cells} tiles={prompt.board}
          tones={prompt.mark === undefined ? {} : { [prompt.mark]: "marked" }} badges={prompt.mark === undefined ? {} : { [prompt.mark]: "?" }} />
      </div>
      <div role="group" aria-label={prompt.text} className="mt-5 grid grid-cols-4 gap-2 sm:gap-3">
        {prompt.options.map((o, i) => {
          const tone = mark(i);
          const look = tone === "good" ? "bg-[#c6f6dd] ring-3 ring-[#2fcb82]" : tone === "bad" ? "bg-[#ffdde4] ring-3 ring-bad"
            : tone === "picked" ? "bg-[#e6dafd] ring-3 ring-ink" : "bg-panel ring-2 ring-line shadow-[0_10px_20px_-12px_#6d45dd77] enabled:hover:ring-violet";
          return (
            <button key={i} type="button" disabled={!canPick} onClick={() => pick(i)}
              className={`flex flex-col items-center gap-1.5 rounded-2xl px-1 py-3 ${look} ${tone === "bad" && !answer ? "animate-shake" : ""}`}>
              <span className="rounded-xl bg-navy p-2 shadow-[inset_0_0_0_2px_#7be6ff]"><SymbolIcon tile={o} className="size-8 sm:size-10" /></span>
              <span className="text-sm leading-tight first-letter:uppercase">{describe(o)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The question, with a large picture of the symbol being asked about. */
export function PromptLine({ prompt }: { prompt: Prompt }) {
  return (
    <div className="flex items-center justify-center gap-4">
      {prompt.type === "tile" && (
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-navy shadow-[inset_0_0_0_2.5px_#7be6ff,0_0_14px_-1px_var(--color-glow)] sm:size-16">
          <SymbolIcon tile={prompt.target} className="size-9" />
        </span>
      )}
      <h2 className={`text-[clamp(1.3rem,5.4vw,2.1rem)] leading-tight ${prompt.type === "tile" ? "" : "text-center"}`}>{prompt.text}</h2>
    </div>
  );
}
