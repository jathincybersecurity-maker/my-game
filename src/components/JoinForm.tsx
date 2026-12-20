"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, errorText } from "@/lib/api";
import { unlockSound } from "@/lib/sound";
import { FloatingTiles } from "./Backdrop";
import { ErrorLine, Logo } from "./ui";

export function JoinForm({ initialCode = "" }: { initialCode?: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    unlockSound();
    setBusy(true);
    setError("");
    try {
      const seat = await api<{ roomId: string }>("rooms/join", { code, nickname: name });
      router.push(`/play/${seat.roomId}`);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <>
      <FloatingTiles />
      <div className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-5">
        <Logo />
        <main className="flex flex-1 flex-col justify-center py-8">
          <h1 className="text-4xl">Join a game</h1>
          <form onSubmit={submit} className="mt-8 grid gap-5">
            <label className="grid gap-3 font-semibold">Room code
              <span className="group relative grid grid-cols-6 gap-2">
                {Array.from({ length: 6 }, (_, i) => (
                  <span key={i} aria-hidden className={`tile ${i === Math.min(code.length, 5) ? "rounded-[22%] group-focus-within:outline-3 group-focus-within:outline-offset-3 group-focus-within:outline-grape" : ""}`} data-seen={!!code[i]}>
                    <span className="tile-body">
                      <span className="tile-face tile-back" />
                      <span className="tile-face tile-front display text-3xl">{code[i]}</span>
                    </span>
                  </span>
                ))}
              <input className="absolute inset-0 size-full cursor-text text-2xl opacity-0" onSelect={(e) => { const n = e.currentTarget.value.length; if (e.currentTarget.selectionStart !== n && e.currentTarget.selectionEnd !== n) e.currentTarget.setSelectionRange(n, n); }} value={code} autoFocus={!initialCode} required maxLength={7} autoComplete="off" autoCapitalize="characters" spellCheck={false}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))} />
              </span>
            </label>
            <label className="grid gap-2 font-semibold">Nickname
              <input className="field" value={name} autoFocus={!!initialCode} required maxLength={16} autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
              <span className="font-normal text-muted">Everyone in the hall will see this.</span>
            </label>
            <ErrorLine>{error}</ErrorLine>
            <button type="submit" className="btn btn-go min-h-14 text-xl" disabled={busy || code.length !== 6 || !name.trim()}>{busy ? "Joining" : "Join game"}</button>
          </form>
        </main>
      </div>
    </>
  );
}
