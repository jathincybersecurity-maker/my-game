import type { ResultRow } from "./rooms";

/** Quotes every cell and stops nicknames like "=1+1" from running as spreadsheet formulas. */
const cell = (v: string | number) => {
  const s = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return `"${s.replace(/"/g, '""')}"`;
};

export function resultsCsv(rows: ResultRow[]) {
  const head = ["Rank", "Nickname", "Score", "Accuracy %", "Correct", "Answered", "Best streak", "Perfect challenges", "Challenges completed", "Average answer time (s)"];
  const body = rows.map((r) => [
    r.rank, r.nickname, r.score, r.answered ? Math.round((r.correct / r.answered) * 1000) / 10 : 0, r.correct, r.answered,
    r.best_streak, r.perfects, r.challenges_completed, r.answered ? (r.response_ms / r.answered / 1000).toFixed(2) : "",
  ]);
  return "\ufeff" + [head, ...body].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
