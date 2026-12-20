"use client";
import type { KeyboardEvent } from "react";
import { describe } from "@/engine/symbols";
import type { Tile } from "@/engine/types";
import { SymbolIcon } from "./SymbolIcon";

export type Tone = "lit" | "picked" | "marked" | "good" | "bad";

interface Props {
  cols: number;
  cells: number;
  /** Symbols facing up. Leave out to show every tile face down. */
  tiles?: Tile[];
  tones?: Record<number, Tone | undefined>;
  /** Order numbers for patterns, by tile. */
  badges?: Record<number, string>;
  shake?: number | null;
  onPick?: (i: number) => void;
  label: string;
}

/** Arrow keys move between tiles, as they would on a game board. */
function moveFocus(e: KeyboardEvent<HTMLDivElement>, cols: number) {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
  if (!step) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>(".tile")];
  const next = all[all.indexOf(document.activeElement as HTMLElement) + step];
  if (next) { e.preventDefault(); next.focus(); }
}

export function TileGrid({ cols, cells, tiles, tones = {}, badges = {}, shake = null, onPick, label }: Props) {
  return (
    <div
      role="group" aria-label={label} onKeyDown={(e) => moveFocus(e, cols)}
      className="mx-auto grid w-full gap-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: cells }, (_, i) => {
        const tile = tiles?.[i];
        const tone = tones[i] ?? (tiles && !tile ? "empty" : undefined);
        const place = `Row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}`;
        const state = tiles ? (tile ? describe(tile) : "empty") : "hidden";
        return (
          <button
            key={i} type="button" disabled={!onPick} onClick={() => onPick?.(i)}
            data-seen={!!tiles} data-tone={tone}
            aria-label={`${place}, ${state}${badges[i] ? `, step ${badges[i]}` : ""}${tone === "good" ? ", correct" : tone === "bad" ? ", wrong" : ""}`}
            className={`tile ${shake === i ? "animate-shake" : ""}`}
          >
            <span className="tile-body">
              <span className="tile-face tile-back text-[clamp(1.1rem,6vmin,2.6rem)]">{badges[i] ?? "?"}</span>
              <span className="tile-face tile-front">{tile && <SymbolIcon tile={tile} />}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
