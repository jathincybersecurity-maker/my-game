/** Soft ribbons in the corners of every page. */
export function Ribbons() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-20 overflow-hidden">
      <svg className="absolute left-0 top-0 w-[min(60vw,22rem)]" viewBox="0 0 350 250">
        <path d="M0 110C90 95 130 60 170 0H330C250 20 190 70 140 130C100 178 50 200 0 235Z" fill="#e3d5fb" />
        <path d="M0 0H170C130 60 90 95 0 110Z" fill="#fbe9e6" />
      </svg>
      <svg className="absolute left-1/2 top-0 hidden w-[34rem] -translate-x-[18%] lg:block" viewBox="0 0 540 170" fill="none">
        <path d="M6 0C40 90 130 152 250 152S480 90 520 0" stroke="#d5c6f7" strokeWidth="4" />
      </svg>
      <svg className="absolute bottom-0 left-0 w-[min(85vw,36rem)]" viewBox="0 0 560 170">
        <path d="M0 40C40 5 80 0 120 20C230 70 330 60 420 130L450 170H0Z" fill="#f0e3f8" />
        <path d="M0 62C130 40 260 70 360 112C430 141 490 150 560 170H0Z" fill="#bfa5f5" />
        <path d="M0 92C110 78 220 112 330 170H0Z" fill="#a887f0" />
      </svg>
      <svg className="absolute bottom-0 right-0 w-[min(80vw,42rem)]" viewBox="0 0 680 240">
        <path d="M0 240C110 130 260 110 400 118C520 124 610 80 680 20V240Z" fill="#fde3bb" />
        <path d="M470 138C560 110 620 50 680 14V96C610 96 540 112 470 138Z" fill="#8d64ee" />
        <path d="M90 240C200 160 330 138 470 138C560 138 630 108 680 96V240Z" fill="#fff6ee" />
      </svg>
    </div>
  );
}

const TILES = [
  { at: "left-[52%] top-[8%] hidden lg:block", size: "5rem", turn: 18, gold: false, s: 7 },
  { at: "right-[3%] top-[24%] hidden sm:block", size: "3.6rem", turn: 12, gold: true, s: 8 },
  { at: "max-sm:-right-2 top-[13%] sm:left-[66%]", size: "1.7rem", turn: 14, gold: true, s: 6 },
  { at: "-left-2 top-[24%] sm:left-[4%] sm:top-[20%]", size: "1.5rem", turn: 14, gold: false, s: 7.5 },
  { at: "left-[53%] top-[70%] hidden sm:block", size: "2.7rem", turn: 16, gold: false, s: 6.5 },
  { at: "left-[58%] top-[80%] hidden lg:block", size: "4.3rem", turn: -26, gold: true, s: 8.5 },
  { at: "max-sm:hidden left-[1.5%] top-[78%]", size: "2rem", turn: 14, gold: true, s: 7 },
];

/** Loose tiles drifting around the calmer pages. */
export function FloatingTiles() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {TILES.map((t) => (
        <span key={t.at} className={`absolute ${t.at}`} style={{ rotate: `${t.turn}deg` }}>
          <span className="loose" style={{ width: t.size, animationDuration: `${t.s}s`, background: t.gold ? "linear-gradient(150deg,#ffd978,#ffb63a)" : "linear-gradient(150deg,#c8b2ff,#9b7af3)", boxShadow: `inset 0 2px 0 #fff8, 0 14px 22px -10px ${t.gold ? "#e0901a99" : "#6d45dd88"}` }} />
        </span>
      ))}
    </div>
  );
}
