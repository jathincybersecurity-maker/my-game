"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { makeFind, type SecretChallenge } from "@/engine/generator";
import { scoreAnswer } from "@/engine/scoring";
import { accuracy, number } from "@/lib/format";
import { play } from "@/lib/sound";
import { MemorizeView, PromptLine, QuestionView } from "./ChallengeView";
import { Logo, MuteButton } from "./ui";

const LEVELS = {
  easy: { name: "Easy", cols: 3, seconds: 12 },
  medium: { name: "Medium", cols: 4, seconds: 10 },
  hard: { name: "Hard", cols: 5, seconds: 8 },
} as const;
type Level = keyof typeof LEVELS;
const QUESTIONS = 5;
const SPEED_WINDOW = 8000;

type Stage =
  | { name: "menu" }
  | { name: "show" }
  | { name: "ask"; q: number; choice: number[] | null; points: number }
  | { name: "done" };

const idle = () => 0;

export function SoloGame() {
  const [level, setLevel] = useState<Level>("medium");
  const [game, setGame] = useState<SecretChallenge | null>(null);
  const [stage, setStage] = useState<Stage>({ name: "menu" });
  const [score, setScore] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [streak, setStreak] = useState(0);
  const askedAt = useRef(0);
  const bar = useRef<HTMLDivElement>(null);
  const { cols, seconds } = LEVELS[level];

  const begin = () => {
    setGame(makeFind(cols, QUESTIONS));
    setScore(0); setCorrect(0); setStreak(0);
    setStage({ name: "show" });
    play("flash");
  };

  useEffect(() => {
    if (stage.name !== "show") return;
    const anim = bar.current?.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: seconds * 1000, fill: "forwards" });
    const timer = setTimeout(() => { askedAt.current = performance.now(); setStage({ name: "ask", q: 0, choice: null, points: 0 }); }, seconds * 1000);
    return () => { clearTimeout(timer); anim?.cancel(); };
  }, [stage.name, seconds]);

  const answered = stage.name === "ask" && stage.choice !== null;
  const q = stage.name === "ask" ? stage.q : 0;
  useEffect(() => {
    if (!answered) return;
    const timer = setTimeout(() => {
      askedAt.current = performance.now();
      if (q + 1 < QUESTIONS) setStage({ name: "ask", q: q + 1, choice: null, points: 0 });
      else { setStage({ name: "done" }); play("win"); }
    }, 1400);
    return () => clearTimeout(timer);
  }, [answered, q]);

  const onAnswer = useCallback((choice: number[]) => {
    if (!game) return;
    const right = game.questions[q].answer[0] === choice[0];
    const s = scoreAnswer({
      correct: right, elapsedMs: performance.now() - askedAt.current, windowMs: SPEED_WINDOW, streak, score,
      perfect: right && correct === QUESTIONS - 1, multiplier: 1,
    });
    setScore(s.score); setStreak(s.streak); setCorrect(correct + (right ? 1 : 0));
    setStage({ name: "ask", q, choice, points: s.points });
    play(!right ? "wrong" : s.streakBonus || s.perfectBonus ? "streak" : "correct");
  }, [game, q, streak, score, correct]);

  const question = game?.questions[q];
  const right = stage.name === "ask" && stage.choice ? question!.answer[0] === stage.choice[0] : null;

  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col px-5 py-4">
      <header className="flex items-center justify-between"><Logo /><MuteButton /></header>
      <main className="flex flex-1 flex-col justify-center gap-6 py-6">
        {stage.name === "menu" && (
          <>
            <div>
              <h1 className="text-4xl sm:text-5xl">Solo practice</h1>
              <p className="mt-3 text-lg text-muted">Memorise the board before it hides. Then find five symbols.</p>
            </div>
            <fieldset className="grid gap-3 sm:grid-cols-3">
              <legend className="mb-3 font-semibold">Difficulty</legend>
              {(Object.keys(LEVELS) as Level[]).map((k) => {
                const l = LEVELS[k];
                return (
                  <label key={k} className="flex cursor-pointer items-center gap-4 rounded-3xl bg-panel p-4 sm:gap-3 ring-2 ring-line has-checked:bg-[#f1e9ff] has-checked:ring-grape has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-grape">
                    <input type="radio" name="level" className="sr-only" checked={level === k} onChange={() => setLevel(k)} />
                    <span aria-hidden className="grid size-14 shrink-0 sm:size-12 gap-[3px]" style={{ gridTemplateColumns: `repeat(${l.cols}, 1fr)` }}>
                      {Array.from({ length: l.cols ** 2 }, (_, i) => <span key={i} className="rounded-[25%] bg-violet" />)}
                    </span>
                    <span><span className="display block text-xl">{l.name}</span><span className="whitespace-nowrap text-muted sm:text-sm">{l.cols ** 2} tiles, {l.seconds} seconds</span></span>
                  </label>
                );
              })}
            </fieldset>
            <button type="button" className="btn btn-go self-start text-lg" onClick={begin}>Start Practice</button>
          </>
        )}

        {stage.name === "show" && game && (
          <>
            <h1 className="text-center text-3xl">Memorise these</h1>
            <MemorizeView layout={game.layout} now={idle} />
            <div className="mx-auto h-2.5 w-full max-w-md overflow-hidden rounded-full bg-track"><div ref={bar} className="h-full origin-left rounded-full bg-grape" /></div>
          </>
        )}

        {stage.name === "ask" && question && (
          <>
            <div className="nums flex justify-between text-lg text-muted"><span>Question {q + 1} of {QUESTIONS}</span><span>Score <b className="text-ink">{number(score)}</b></span></div>
            <PromptLine prompt={question.prompt} />
            <QuestionView key={q} prompt={question.prompt} choice={stage.choice} correct={right} answer={answered ? question.answer : null} open onAnswer={onAnswer} />
            <p role="status" className={`display h-8 text-center text-2xl ${right ? "text-good" : "text-bad"}`}>
              {right !== null && <span className="inline-block animate-pop">{right ? `Correct, +${stage.points}` : `Wrong, ${stage.points}`}</span>}
            </p>
          </>
        )}

        {stage.name === "done" && (
          <>
            <div>
              <h1 className="text-4xl sm:text-5xl">{correct === QUESTIONS ? "Perfect recall" : correct >= 3 ? "Good memory" : "Keep training"}</h1>
              <p className="display wide nums mt-6 text-7xl text-grape sm:text-8xl">{number(score)}</p>
              <p className="mt-4 text-xl">You found {correct} of {QUESTIONS} symbols on {LEVELS[level].name.toLowerCase()}. Accuracy: {accuracy(correct, QUESTIONS)}.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" autoFocus className="btn btn-go" onClick={begin}>Play again</button>
              <button type="button" className="btn" onClick={() => setStage({ name: "menu" })}>Change difficulty</button>
              <Link href="/join" className="btn">Join Multiplayer</Link>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
