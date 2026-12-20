"use client";
import { useEffect, useState } from "react";
import { prefersStill } from "@/lib/calm";
import { SYMBOLS } from "@/engine/symbols";
import { SymbolIcon } from "./SymbolIcon";

/** A brain, seen from the side, made of memory tiles. Thoughts fire as small clusters that turn up and hide again. */
const SHAPE = [
  "...xxxxxx...",
  ".xxxxxxxxxx.",
  "xxxxxxxxxxxx",
  "xxxxxxxxxxxx",
  "xxxxxxxxxxxx",
  ".xxxxxxxxxxx",
  "..xxxx..xxxx",
  "......xx.xx.",
  "......xx....",
];
const COLS = SHAPE[0].length;
const FIRST: Record<string, string> = {
  "7,0": "crown", "8,0": "key", "3,1": "robot", "7,1": "rocket", "8,1": "gift", "9,1": "pizza", "0,2": "cloud", "1,2": "magnet", "2,2": "lock",
  "3,2": "headphones", "4,2": "sun", "0,3": "shield", "1,3": "tree", "2,3": "moon", "3,3": "leaf", "0,4": "heart", "1,4": "flame", "2,4": "bomb",
};
const CELLS = SHAPE.flatMap((row, y) => [...row].flatMap((c, x) => (c === "x" ? [{ x, y, s: FIRST[`${x},${y}`] ?? SYMBOLS[(x * 7 + y * 13) % SYMBOLS.length] }] : [])));

const near = (a: number, spread: number) =>
  CELLS.flatMap((c, i) => (Math.hypot(c.x - CELLS[a].x, c.y - CELLS[a].y) <= spread ? [i] : []));
const START = new Set(CELLS.flatMap((c, i) => (`${c.x},${c.y}` in FIRST ? [i] : [])));

export function BrainBoard() {
  const [seen, setSeen] = useState(START);
  useEffect(() => {
    if (prefersStill()) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      const pick = () => Math.floor(Math.random() * CELLS.length);
      setSeen(new Set([...near(pick(), 1.5), ...near(pick(), 1), ...near(pick(), 1.5)]));
    }, 2600);
    return () => clearInterval(timer);
  }, []);
  return (
    <div aria-hidden className="grid w-full gap-[3px] lg:gap-1.5" style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`, filter: "drop-shadow(0 18px 26px #6d45dd40)" }}>
      {CELLS.map((c, i) => (
        <div key={i} className="tile" data-seen={seen.has(i)} style={{ gridColumn: c.x + 1, gridRow: c.y + 1, animation: `place 0.5s ${Math.round(Math.hypot(c.x - 5.5, c.y - 3.5) * 45)}ms cubic-bezier(0.2, 1.4, 0.4, 1) both` }}
          onPointerEnter={() => setSeen((s) => new Set(s).add(i))}>
          <div className="tile-body">
            <div className="tile-face tile-back" />
            <div className="tile-face tile-front"><SymbolIcon tile={{ s: c.s }} /></div>
          </div>
        </div>
      ))}
    </div>
  );
}
