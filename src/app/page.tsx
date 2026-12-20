import { ChevronRight, Play, Trophy } from "lucide-react";
import Link from "next/link";
import { FloatingTiles } from "@/components/Backdrop";
import { BrainBoard } from "@/components/BrainBoard";
import { LogoMark } from "@/components/LogoMark";
import { SettingsMenu } from "@/components/Settings";
import { MuteButton, TileGlyph } from "@/components/ui";

const BOARD = ["xxx", "xxx", "xxx"];

export default function Home() {
  return (
    <>
      <FloatingTiles />
      <div className="fixed right-4 top-4 z-20 flex gap-3 lg:right-10 lg:top-8 lg:gap-5"><MuteButton /><SettingsMenu /></div>
      <main className="mx-auto grid min-h-dvh max-w-[94rem] content-center justify-items-center gap-x-10 gap-y-4 px-5 pb-8 pt-16 sm:px-8 lg:grid-cols-[1fr_1.06fr] lg:py-8">
        <div className="w-full max-w-[18rem] sm:max-w-md lg:col-start-1 lg:row-start-1 lg:max-w-[min(38rem,74dvh)] lg:self-end">
          <h1><span className="sr-only">Memory Flash</span><LogoMark className="w-full" /></h1>
          <p className="slogan mt-1 text-center text-[1.15rem] sm:text-2xl lg:text-[1.7rem]">Train Your Brain. Beat the Crowd.
            <svg aria-hidden viewBox="0 0 240 18" className="mx-auto mt-1 w-2/5"><path d="M2 14C70 2 160 0 238 7C160 5 80 9 4 17Z" fill="#ffb02e" /></svg>
          </p>
        </div>
        <div className="w-[min(66vw,30dvh,20rem)] self-center lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:w-full lg:max-w-[min(44rem,92dvh)]"><BrainBoard /></div>
        <nav aria-label="Play" className="grid w-full max-w-md gap-3 lg:col-start-1 lg:row-start-2 lg:max-w-[42rem] lg:grid-cols-2 lg:gap-4 lg:self-start">
          <Link href="/join" className="key key-sun relative max-lg:!gap-4 max-lg:!px-6 lg:col-span-2 lg:mx-3 lg:!gap-8 lg:!px-16 lg:!py-6">
            <svg aria-hidden viewBox="0 0 60 70" className="absolute -left-9 -top-6 hidden w-12 lg:block" fill="#ffb62e"><rect x="38" y="2" width="11" height="26" rx="5" transform="rotate(-24 43 15)" /><rect x="15" y="20" width="11" height="28" rx="5" transform="rotate(-54 20 34)" /><rect x="6" y="48" width="11" height="26" rx="5" transform="rotate(-92 11 61)" /></svg>
            <Play aria-hidden fill="currentColor" strokeLinejoin="round" className="size-9 shrink-0 lg:size-14" />
            <span aria-hidden className="h-10 w-0.5 shrink-0 rounded bg-[#8a4b12]/60 lg:h-16" />
            <span><span className="display block text-xl lg:text-4xl">Join Multiplayer</span><span className="mt-1 block whitespace-nowrap text-[0.85rem] lg:text-xl">Enter the code on the big screen</span></span>
          </Link>
          <Link href="/solo" className="key key-white whitespace-nowrap lg:!gap-3.5 lg:!px-5">
            <TileGlyph rows={BOARD} className="w-10 text-grape xl:w-12" />
            <span className="flex-1"><span className="display block text-lg xl:text-xl">Solo Practice</span><span className="mt-1 block text-[0.95rem] text-muted">Five quick questions</span></span>
            <ChevronRight aria-hidden strokeWidth={3} size={22} className="shrink-0" />
          </Link>
          <Link href="/host" className="key key-white whitespace-nowrap lg:!gap-3.5 lg:!px-5">
            <Trophy aria-hidden className="size-10 shrink-0 text-[#f09a12] xl:size-12" fill="#ffc94d" strokeWidth={1.8} />
            <span className="flex-1"><span className="display block text-lg xl:text-xl">Host Game</span><span className="mt-1 block text-[0.95rem] text-muted">Up to 200 players</span></span>
            <ChevronRight aria-hidden strokeWidth={3} size={22} className="shrink-0" />
          </Link>
        </nav>
      </main>
      <p className="fixed bottom-7 right-14 hidden -rotate-3 text-3xl [font-family:var(--font-script)] xl:block">Sharpen • Remember • Win
        <svg aria-hidden viewBox="0 0 160 12" className="ml-[34%] w-2/5"><path d="M2 10C50 2 110 0 158 4C108 4 56 7 4 12Z" fill="#ffb02e" /></svg>
      </p>
    </>
  );
}
