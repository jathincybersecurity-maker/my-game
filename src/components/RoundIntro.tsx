"use client";
import { motion } from "framer-motion";
import { SCHEDULE, type RoundSlot } from "@/engine/schedule";

/** Round progress as five tiles: done, current, still hidden. */
export function RoundTiles({ round, className = "h-3 w-8" }: { round: number; className?: string }) {
  return (
    <div role="img" aria-label={`Round ${round} of ${SCHEDULE.rounds.length}`} className="flex gap-1.5">
      {SCHEDULE.rounds.map((r) => (
        <span key={r.no} className={`rounded-[4px] ${className} ${r.no === round ? "bg-grape " : r.no < round ? "bg-ink" : "bg-violet/35"}`} />
      ))}
    </div>
  );
}

export function RoundIntro({ round, big = false }: { round: RoundSlot; big?: boolean }) {
  const final = round.multiplier > 1;
  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <p className={big ? "text-[4vh]" : "text-2xl"}>{final ? "Final round" : `Round ${round.no} of ${SCHEDULE.rounds.length}`}</p>
      <motion.h1 initial={{ scale: 0.6, rotate: -8, opacity: 0 }} animate={{ scale: 1, rotate: -2, opacity: 1 }} transition={{ duration: 0.7, ease: [0.2, 0.9, 0.2, 1] }}
        className={`wide ${big ? "text-[clamp(3rem,13vh,9rem)]" : "text-[clamp(2.6rem,12vw,5rem)]"} ${final ? "text-amber" : "text-grape"}`}>{round.title}</motion.h1>
      <p className={`max-w-[34ch] text-muted ${big ? "text-[3.4vh]" : "text-xl"}`}>{round.rule}</p>
    </div>
  );
}
