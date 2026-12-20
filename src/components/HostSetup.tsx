"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, errorText } from "@/lib/api";
import { FloatingTiles } from "./Backdrop";
import { ErrorLine, Logo } from "./ui";

export function HostSetup({ needsPasscode }: { needsPasscode: boolean }) {
  const router = useRouter();
  const [max, setMax] = useState(120);
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const room = await api<{ id: string }>("rooms", { maxPlayers: max, passcode });
      router.push(`/host/${room.id}`);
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
          <h1 className="text-4xl">Host a game</h1>
          <p className="mt-3 text-lg text-muted">You&apos;ll get a room code and QR code for your players. The game runs for exactly ten minutes.</p>
          <form onSubmit={submit} className="mt-8 grid gap-5">
            <label className="grid gap-3 font-semibold">
              <span className="flex items-baseline justify-between">Maximum players <output className="display nums text-4xl text-grape">{max}</output></span>
              <input type="range" min={2} max={200} value={max} onChange={(e) => setMax(Number(e.target.value))} className="h-8 w-full accent-grape" />
            </label>
            {needsPasscode && (
              <label className="grid gap-2 font-semibold">Host passcode
                <input className="field" type="password" required autoComplete="off" value={passcode} onChange={(e) => setPasscode(e.target.value)} />
              </label>
            )}
            <ErrorLine>{error}</ErrorLine>
            <button type="submit" className="btn btn-go min-h-14 text-xl" disabled={busy}>{busy ? "Creating the room" : "Create room"}</button>
          </form>
        </main>
      </div>
    </>
  );
}
