import { Brain } from "lucide-react";

const DEPTH = [8, 6, 4, 2];

/** The slanted, raised game logo. Drawn as vectors, so it is sharp on a phone and on a projector. */
export function LogoMark({ className = "" }: { className?: string }) {
  const memory = (
    <text x="66" y="258" fontSize="120" textLength="600" lengthAdjust="spacing"><tspan fontSize="146">M</tspan>EMORY</text>
  );
  const flash = <text x="88" y="392" fontSize="158" textLength="592" lengthAdjust="spacing">FLASH</text>;
  return (
    <svg aria-hidden viewBox="0 0 760 440" className={className} style={{ fontFamily: "var(--font-logo)", fontWeight: 900, fontStyle: "italic", overflow: "visible" }}>
      <defs>
        <linearGradient id="mf-flash" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9a75ff" /><stop offset=".52" stopColor="#7b52ee" /><stop offset=".54" stopColor="#6a40e2" /><stop offset="1" stopColor="#5a31d0" />
        </linearGradient>
        <linearGradient id="mf-sun" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffd774" /><stop offset="1" stopColor="#ffac27" /></linearGradient>
      </defs>
      <g fill="url(#mf-sun)">
        <path d="M74 330C2 372 0 432 84 438C136 441 190 434 226 420C172 424 118 424 88 412C42 394 48 356 98 322Z" />
        <path d="M640 186C716 176 762 204 742 246C730 272 700 290 664 302C696 276 716 250 708 226C700 204 672 194 640 194Z" />
        <path d="M30 252Q34 270 50 274Q34 278 30 296Q26 278 10 274Q26 270 30 252Z" /><path d="M712 308Q717 332 738 338Q717 344 712 368Q707 344 686 338Q707 332 712 308Z" />
        <rect x="244" y="4" width="15" height="36" rx="7" transform="rotate(-14 251 22)" /><rect x="208" y="26" width="15" height="38" rx="7" transform="rotate(-42 215 45)" /><rect x="186" y="66" width="15" height="34" rx="7" transform="rotate(-76 193 83)" />
      </g>
      <g transform="rotate(-3 380 300)">
        <Brain x={268} y={-4} width={142} height={142} color="#5a2fc4" fill="#cdb6ff" strokeWidth={1.7} />
        <g strokeLinejoin="round" strokeWidth="5">
          {DEPTH.map((d) => <g key={d} transform={`translate(${-d / 3} ${d})`} fill="#231140" stroke="#231140">{memory}</g>)}
          <g fill="#43286f" stroke="#43286f">{memory}</g>
          {DEPTH.map((d) => <g key={d} transform={`translate(${-d / 3} ${d})`} fill="#3c1da0" stroke="#3c1da0">{flash}</g>)}
          <g fill="url(#mf-flash)" stroke="url(#mf-flash)">{flash}</g>
        </g>
      </g>
    </svg>
  );
}
