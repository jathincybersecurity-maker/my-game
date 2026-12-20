"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ANSWER_GRACE_MS, REVEAL_DELAY_MS, type Phase } from "@/engine/schedule";
import type { AnswerResult, Board, Layout, Me, Prompt, Reveal } from "@/engine/types";
import { api, sleep } from "@/lib/api";
import { AppError, type ErrorCode } from "@/lib/errors";
import { play } from "@/lib/sound";
import { serverNow } from "@/realtime/clock";

export interface MyAnswer { q: number; choice: number[]; result?: AnswerResult; problem?: string }

/** Keeps asking until the server releases the content, the moment passes, or the page moves on. */
async function fetchReleased<T>(path: string, until: number, signal: AbortSignal): Promise<T | null> {
  while (!signal.aborted && serverNow() < until) {
    try {
      return await api<T>(path, undefined, signal);
    } catch (e) {
      const code = (e as AppError).code;
      if (code === "not_available") return null;
      await sleep(code === "too_early" ? 150 : 500);
    }
  }
  return null;
}

/** Fetches each piece of the game as it is released, sends answers, and tracks the player's score. */
export function usePlay(id: string, startsAt: number | null, phase: Phase | null) {
  const [me, setMe] = useState<Me | null>(null);
  const [problem, setProblem] = useState<ErrorCode | null>(null);
  const [layout, setLayout] = useState<{ seq: number; data: Layout } | null>(null);
  const [prompts, setPrompts] = useState<Record<number, Prompt>>({});
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
  const [mine, setMine] = useState<MyAnswer | null>(null);
  const sending = useRef<number | null>(null);

  const loadMe = useCallback(async () => {
    try {
      const m = await api<Me>(`rooms/${id}/me`);
      setMe(m);
      if (m.last) setMine((old) => (old && old.q >= m.last!.q ? old : m.last));
    } catch (e) {
      const { code } = e as AppError;
      if (code === "removed" || code === "not_joined") setProblem(code);
    }
  }, [id]);

  // Restores the score after a refresh, then tells the server now and then that we are still here.
  useEffect(() => {
    const first = setTimeout(loadMe, 0);
    const timer = setInterval(loadMe, 24_000 + Math.random() * 3000);
    const wake = () => { if (document.visibilityState === "visible") void loadMe(); };
    document.addEventListener("visibilitychange", wake);
    return () => { clearTimeout(first); clearInterval(timer); document.removeEventListener("visibilitychange", wake); };
  }, [loadMe]);

  const looking = phase?.name === "ready" || phase?.name === "show";
  const cSeq = looking ? phase.challenge.seq : null;
  const cHide = looking ? phase.challenge.hideAt : 0;
  const cShow = looking ? phase.challenge.showAt : 0;
  useEffect(() => {
    if (cSeq === null || startsAt === null) return;
    const stop = new AbortController();
    // Spread a whole hall's requests over "get ready", but never delay someone who arrives late.
    const early = serverNow() < startsAt + cShow - 800;
    void sleep(early ? Math.random() * 400 : 0)
      .then(() => fetchReleased<Layout>(`rooms/${id}/challenge/${cSeq}`, startsAt + cHide, stop.signal))
      .then((data) => { if (data && !stop.signal.aborted) setLayout({ seq: cSeq, data }); });
    // Leaving "show" clears the layout: the page does not keep what it just hid.
    return () => { stop.abort(); setLayout(null); };
  }, [id, startsAt, cSeq, cHide, cShow]);

  const q = phase?.name === "gap" ? phase.challenge.questions[0] : phase?.name === "question" ? phase.question : null;
  const missing = q && !prompts[q.seq] ? q.seq : null;
  const qClose = q?.closeAt ?? 0;
  useEffect(() => {
    if (missing === null || startsAt === null) return;
    const stop = new AbortController();
    void sleep(Math.random() * 250)
      .then(() => fetchReleased<Prompt>(`rooms/${id}/question/${missing}`, startsAt + qClose, stop.signal))
      .then((data) => { if (data && !stop.signal.aborted) setPrompts({ [missing]: data }); });
    return () => stop.abort();
  }, [id, startsAt, missing, qClose]);

  const rq = phase?.name === "reveal" ? phase.question : null;
  const rSeq = rq?.seq ?? null;
  const rClose = rq?.closeAt ?? 0;
  useEffect(() => {
    if (rSeq === null || startsAt === null) return;
    const stop = new AbortController();
    const wait = startsAt + rClose + REVEAL_DELAY_MS - serverNow();
    void sleep(Math.max(0, wait) + Math.random() * 200)
      .then(() => fetchReleased<Reveal>(`rooms/${id}/reveal/${rSeq}`, startsAt + rClose + 5000, stop.signal))
      .then((data) => {
        if (!data || stop.signal.aborted) return;
        setReveal(data);
        setBoard(data.board);
        // Keep the current question too: it stays on screen to show the right answer.
        const { next } = data;
        if (next) setPrompts((p) => ({ ...(p[rSeq] && { [rSeq]: p[rSeq] }), [next.q]: next.prompt }));
      });
    return () => stop.abort();
  }, [id, startsAt, rSeq, rClose]);

  const answer = useCallback(async (choice: number[]) => {
    if (startsAt === null || phase?.name !== "question") return;
    const { seq, closeAt } = phase.question;
    if (sending.current === seq || mine?.q === seq) return;
    sending.current = seq;
    setMine({ q: seq, choice });
    for (;;) {
      try {
        const result = await api<AnswerResult>(`rooms/${id}/answer`, { q: seq, choice });
        setMine((m) => (m?.q === seq ? { ...m, result } : m));
        setMe((m) => m && {
          ...m, score: result.score, streak: result.streak, bestStreak: Math.max(m.bestStreak, result.streak),
          correct: m.correct + (result.correct ? 1 : 0), answered: m.answered + 1,
        });
        play(!result.correct ? "wrong" : result.streakBonus || result.perfectBonus ? "streak" : "correct");
        return;
      } catch (e) {
        const { code, message } = e as AppError;
        if (code === "removed" || code === "not_joined") return setProblem(code);
        // Sending again is safe: the server counts each question once.
        if ((code === "offline" || code === "database") && serverNow() < startsAt + closeAt + ANSWER_GRACE_MS) { await sleep(400); continue; }
        setMine((m) => (m?.q === seq ? { ...m, problem: message } : m));
        return;
      }
    }
  }, [id, startsAt, phase, mine?.q]);

  return { me, problem, setProblem, layout, prompts, reveal, board, mine, answer };
}
