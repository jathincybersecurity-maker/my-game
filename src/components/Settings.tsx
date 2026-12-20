"use client";
import { Settings as Gear } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isCalm, onCalmChange, setCalm } from "@/lib/calm";
import { isMuted, onMuteChange, setMuted, unlockSound } from "@/lib/sound";

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-12 w-full items-center justify-between gap-6 rounded-xl px-3 text-left font-semibold hover:bg-[#f6f0ff]">
      {label}
      <span aria-hidden className={`flex h-7 w-12 items-center rounded-full p-1 transition-colors ${on ? "bg-grape" : "bg-[#cfc2e6]"}`}>
        <span className={`size-5 rounded-full bg-white transition-transform ${on ? "translate-x-5" : ""}`} />
      </span>
    </button>
  );
}

export function SettingsMenu() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const muted = useSyncExternalStore(onMuteChange, isMuted, () => false);
  const calm = useSyncExternalStore(onCalmChange, isCalm, () => false);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); box.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button type="button" className="btn-round" aria-label="Settings" aria-expanded={open} onClick={() => setOpen(!open)}><Gear aria-hidden size={22} /></button>
      {open && (
        <div role="group" aria-label="Settings" className="absolute right-0 top-full mt-3 w-72 origin-top-right animate-pop rounded-2xl bg-white p-2 shadow-[0_18px_50px_-12px_#5b35b055]">
          <Switch label="Sound effects" on={!muted} onChange={(on) => { unlockSound(); setMuted(!on); }} />
          <Switch label="Reduce animations" on={calm} onChange={setCalm} />
        </div>
      )}
    </div>
  );
}
