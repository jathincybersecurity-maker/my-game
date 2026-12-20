"use client";
import { useEffect, useRef } from "react";
import { prefersStill } from "@/lib/calm";

const CONFETTI = ["#35c9f5", "#7b52ee", "#ffb62e", "#2fcb82", "#ff6fa8"];

/** Confetti for the winners: small tiles, since that is what the game is made of. */
export function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (prefersStill()) return;
    const canvas = ref.current!, g = canvas.getContext("2d")!;
    canvas.width = innerWidth; canvas.height = innerHeight;
    const n = innerWidth < 640 ? 70 : 160;
    const bits = Array.from({ length: n }, (_, i) => ({
      x: Math.random() * canvas.width, y: -20 - Math.random() * canvas.height, vx: (Math.random() - 0.5) * 0.08, vy: 0.14 + Math.random() * 0.16,
      s: 6 + Math.random() * 9, a: Math.random() * 6, c: CONFETTI[i % CONFETTI.length],
    }));
    let frame = 0, last = performance.now();
    const began = last;
    const draw = (t: number) => {
      const dt = Math.min(50, t - last);
      last = t;
      g.clearRect(0, 0, canvas.width, canvas.height);
      for (const b of bits) {
        b.x += b.vx * dt; b.y += b.vy * dt; b.a += 0.004 * dt;
        if (b.y > canvas.height + 20 && t - began < 9000) b.y = -20;
        g.save();
        g.translate(b.x, b.y); g.rotate(b.a); g.scale(1, Math.cos(b.a * 2));
        g.fillStyle = b.c;
        g.beginPath(); g.roundRect(-b.s / 2, -b.s / 2, b.s, b.s, b.s * 0.2); g.fill();
        g.restore();
      }
      if (t - began < 15_000) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-40" />;
}
