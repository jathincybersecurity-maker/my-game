"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SCHEDULE } from "@/engine/schedule";
import type { PersonalResult, Results } from "@/engine/types";
import { api, sleep } from "@/lib/api";
import { accuracy, number, ordinal, plural } from "@/lib/format";
import { play } from "@/lib/sound";
import { Leaderboard, Podium } from "./Leaderboard";
import { Confetti } from "./Confetti";
import { Logo, MuteButton } from "./ui";

/** Fetches final results, spreading requests out because a whole hall asks at the same moment. */
export function useResults(id: string, spread = 900) {
  const [data, setData] = useState<{ results: Results; me: PersonalResult | null } | null>(null);
  useEffect(() => {
    let on = true;
    void (async () => {
      await sleep(Math.random() * spread);
      while (on) {
        try {
          const d = await api<{ results: Results; me: PersonalResult | null }>(`rooms/${id}/results`);
          if (on) { setData({ ...d, results: { ...d.results, top: d.results.top.map((r) => ({ ...r, streak: r.bestStreak })) } }); play("win"); }
          return;
        } catch { await sleep(1200); }
      }
    })();
    return () => { on = false; };
  }, [id, spread]);
  return data;
}

export function Totals({ results, big = false }: { results: Results; big?: boolean }) {
  const items = [["Players", results.participants], ["Highest score", results.highestScore], ["Challenges completed", results.challengesCompleted], ["Correct answers", results.correctAnswers]] as const;
  return (
    <dl className={`nums grid grid-cols-2 gap-x-8 gap-y-4 ${big ? "text-[2.2vh]" : ""}`}>
      {items.map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className={`display ${big ? "text-[4.4vh]" : "text-3xl"}`}>{number(v)}</dd></div>)}
    </dl>
  );
}

function summary(me: PersonalResult) {
  const played = me.rounds.filter((r) => r.answered);
  if (!played.length) return "You didn't answer any questions this time.";
  const best = played.reduce((a, b) => (b.points > a.points ? b : a));
  const title = SCHEDULE.rounds[best.round - 1].title;
  const lead = best.points > 0 ? `Your best round was ${title}, worth ${number(best.points)} points. ` : "";
  return `${lead}You answered in ${(me.avgMs / 1000).toFixed(1)} seconds on average, with ${plural(me.perfects, "perfect challenge")} and a best streak of ${me.bestStreak}.`;
}

export function FinalResults({ id }: { id: string }) {
  const data = useResults(id);
  if (!data) return <main className="grid min-h-dvh place-items-center text-xl text-muted">Adding up the final scores</main>;
  const { results, me } = data;
  return (
    <div className="mx-auto max-w-5xl px-5 py-4">
      <Confetti />
      <header className="flex items-center justify-between"><Logo /><MuteButton /></header>
      <main className="grid gap-12 py-8">
        {me && (
          <section className="grid items-end gap-6 sm:grid-cols-[auto_1fr] sm:gap-12">
            <div>
              <h1 className="text-2xl">{me.rank === 1 ? `${me.nickname}, you won` : `${me.nickname}, you finished`}</h1>
              <p className={`display wide mt-3 origin-left animate-slam text-[clamp(3.2rem,17vw,8rem)] ${["text-[#e08600]", "text-silver", "text-bronze"][me.rank - 1] ?? "text-grape"}`}>{ordinal(me.rank)}</p>
            </div>
            <div>
              <dl className="nums flex flex-wrap gap-x-10 gap-y-4">
                {[["Score", number(me.score)], ["Accuracy", accuracy(me.correct, me.answered)], ["Correct", `${me.correct} of ${SCHEDULE.questionCount}`]].map(([k, v]) => (
                  <div key={k}><dt className="text-muted">{k}</dt><dd className="display text-3xl">{v}</dd></div>
                ))}
              </dl>
              <p className="mt-5 max-w-[60ch] text-lg">{summary(me)}</p>
            </div>
            <table className="nums w-full text-left sm:col-span-2">
              <caption className="sr-only">Your rounds</caption>
              <thead className="text-muted"><tr><th className="font-normal">Round</th><th className="text-right font-normal">Correct</th><th className="text-right font-normal">Points</th></tr></thead>
              <tbody>{me.rounds.map((r) => (
                <tr key={r.round} className="[&>td]:border-t [&>td]:border-line [&>td]:py-2"><td>{SCHEDULE.rounds[r.round - 1].title}</td><td className="text-right">{r.correct} of {r.answered}</td><td className="text-right font-bold">{number(r.points)}</td></tr>
              ))}</tbody>
            </table>
          </section>
        )}
        <section>
          <h2 className="mb-8 text-3xl">Winners</h2>
          <Podium rows={results.top} />
          <div className="mt-4"><Leaderboard final rows={results.top} from={4} mySeat={results.top.find((r) => r.rank === me?.rank)?.seat} /></div>
        </section>
        <Totals results={results} />
        <div className="flex flex-wrap gap-3"><Link href="/solo" className="btn btn-go">Solo Practice</Link><Link href="/" className="btn">Start page</Link></div>
      </main>
    </div>
  );
}
