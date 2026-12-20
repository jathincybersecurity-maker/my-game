"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Flame, Trophy } from "lucide-react";
import type { BoardRow } from "@/engine/types";
import { accuracy, number } from "@/lib/format";

const BAR = ["#ffc02e", "#b9c4de", "#f0a070"];
const spring = { type: "spring", stiffness: 420, damping: 38 } as const;

/**
 * Top ten as a race: each bar is that player's score as a share of the leader's.
 * Rows slide to their new place when ranks change. `big` is for the projector.
 */
export function Leaderboard({ rows, mySeat, big = false, from = 1, final = false }: { rows: BoardRow[]; mySeat?: number; big?: boolean; from?: number; final?: boolean }) {
  const list = rows.filter((r) => r.rank >= from);
  if (!list.length) return from === 1 ? <p className="text-muted">Scores appear here after the first answers.</p> : null;
  const lead = Math.max(1, ...rows.map((r) => r.score));
  const cols = "grid grid-cols-[2.2em_minmax(0,1fr)_3.4em_4.6em] sm:grid-cols-[2.4em_minmax(0,1fr)_4em_5em_3.6em_5em] items-center gap-x-2 px-[0.8em]";
  return (
    <div role="table" aria-label="Leaderboard" className={`nums ${big ? "text-[clamp(1rem,2.5vh,2rem)]" : ""}`}>
      <div role="row" className={`${cols} whitespace-nowrap pb-1 text-muted [&>span]:text-[0.8em]`}>
        <span role="columnheader">Rank</span><span role="columnheader">Player</span>
        <span role="columnheader" className="hidden text-right sm:block">Correct</span><span role="columnheader" className="hidden text-right sm:block">Accuracy</span>
        <span role="columnheader" className="text-right">{final ? "Best run" : "Streak"}</span><span role="columnheader" className="text-right">Score</span>
      </div>
      <div role="rowgroup" className={`grid ${big ? "gap-[0.8vh]" : "gap-1.5"}`}>
        <AnimatePresence initial={false}>
          {list.map((r) => {
            const me = r.seat === mySeat;
            const color = BAR[r.rank - 1] ?? (me ? "#7b52ee" : "#b79ff8");
            return (
              <motion.div key={r.seat} role="row" layout="position" transition={spring} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className={`${cols} relative isolate overflow-hidden rounded-xl bg-white ${r.rank <= 3 ? "py-[0.55em]" : "py-[0.42em]"} ${me ? "ring-2 ring-grape" : ""}`}>
                <span aria-hidden className="absolute inset-0 -z-10 origin-left transition-transform duration-500 ease-out"
                  style={{ transform: `scaleX(${r.score / lead})`, background: `linear-gradient(90deg, color-mix(in srgb, ${color} 22%, transparent), color-mix(in srgb, ${color} 68%, transparent))` }} />
                <span role="cell" className={r.rank <= 3 ? "display grid size-[1.6em] place-items-center rounded-[22%] text-void shadow-[inset_0_-3px_0_#0003]" : "display pl-[0.45em] text-muted"}
                  style={r.rank <= 3 ? { background: color } : undefined}>{r.rank}</span>
                <span role="cell" className={`truncate font-semibold ${r.rank === 1 ? "text-[1.12em]" : ""}`}>{r.name}{me && <span className="font-normal text-grape"> (you)</span>}</span>
                <span role="cell" className="hidden text-right sm:block">{r.correct}</span>
                <span role="cell" className="hidden text-right sm:block">{accuracy(r.correct, r.answered)}</span>
                <span role="cell" className={`flex items-center justify-end gap-1 ${r.streak >= 3 ? "font-bold text-amber" : "text-muted"}`}>{r.streak >= 3 && <Flame aria-hidden size="1em" fill="currentColor" fillOpacity={0.35} />}{r.streak}</span>
                <span role="cell" className="display text-right">{number(r.score)}</span>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}

const STEP = [
  { h: "h-[clamp(8rem,26vh,17rem)]", c: "#ffc02e", order: "order-2", delay: 1.1 },
  { h: "h-[clamp(6.5rem,20vh,13rem)]", c: "#b9c4de", order: "order-1", delay: 0.6 },
  { h: "h-[clamp(5.5rem,16vh,10rem)]", c: "#f0a070", order: "order-3", delay: 0.1 },
];

/** Podium steps are stacked from tiles. */
const BLOCKS = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44'%3E%3Crect x='2' y='2' width='40' height='40' rx='8' fill='%23fff' fill-opacity='.28'/%3E%3C/svg%3E") center top`;

/** Third, then second, then first rises. */
export function Podium({ rows }: { rows: BoardRow[] }) {
  return (
    <ol className="grid grid-cols-3 items-end gap-2 sm:gap-4">
      {rows.slice(0, 3).map((r, i) => {
        const s = STEP[i];
        return (
          <li key={r.seat} className={`${s.order} min-w-0 text-center`}>
            <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: s.delay + 0.35, ...spring }}>
              {i === 0 && (
                <motion.div initial={{ scale: 0, rotate: -25 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 1.9, type: "spring", stiffness: 260, damping: 11 }}>
                  <Trophy aria-hidden className="mx-auto mb-2 size-[clamp(3rem,9vh,6rem)] text-[#e88f0c] drop-shadow-[0_10px_14px_#e58a1466]" fill="#ffc94d" strokeWidth={1.6} />
                </motion.div>
              )}
              <p className="line-clamp-2 px-1 pb-2 text-[clamp(1rem,2.6vh,1.9rem)] font-bold leading-tight break-words">{r.name}</p>
            </motion.div>
            <motion.div initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: s.delay, duration: 0.55, ease: [0.2, 0.9, 0.2, 1] }}
              className={`${s.h} flex origin-bottom flex-col items-center gap-2 rounded-t-2xl pt-4`}
              style={{ background: `${BLOCKS}, linear-gradient(color-mix(in srgb, ${s.c} 96%, white), color-mix(in srgb, ${s.c} 50%, white))`, boxShadow: `inset 0 4px 0 ${s.c}, 0 18px 40px -20px ${s.c}` }}>
              <span className="display text-[clamp(2.2rem,7vh,4.6rem)] text-ink">{r.rank}</span>
              <span className="display nums text-[clamp(1rem,2.8vh,2rem)]">{number(r.score)}</span>
            </motion.div>
          </li>
        );
      })}
    </ol>
  );
}
