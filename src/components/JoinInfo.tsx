"use client";
import QRCode from "qrcode";
import { useEffect, useState, useSyncExternalStore } from "react";

const noop = () => () => {};
/** The address phones should open: the configured one, or wherever this page is. */
export function useJoinUrl(code: string) {
  const origin = useSyncExternalStore(noop, () => process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || window.location.origin, () => "");
  return origin && `${origin}/join/${code}`;
}

export function JoinQr({ code, className = "" }: { code: string; className?: string }) {
  const url = useJoinUrl(code);
  const [svg, setSvg] = useState("");
  useEffect(() => {
    if (url) void QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M", color: { dark: "#2b1749", light: "#ffffff" } }).then(setSvg);
  }, [url]);
  return (
    <div role="img" aria-label={`QR code to join room ${code}`} className={`aspect-square overflow-hidden rounded-2xl bg-white ${className}`}
      dangerouslySetInnerHTML={{ __html: svg }} />
  );
}

/** A room code as six separate tiles, easy to read across a hall. */
export function CodeTiles({ code, className = "text-4xl" }: { code: string; className?: string }) {
  return (
    <p aria-label={`Room code ${[...code].join(" ")}`} className={`display flex gap-[0.14em] ${className}`}>
      {[...code].map((c, i) => (
        <span key={i} aria-hidden className="grid h-[1.45em] w-[1.15em] place-items-center rounded-[0.22em] bg-navy text-white shadow-[inset_0_0_0_2.5px_#7be6ff,0_0_16px_-2px_var(--color-glow)]">{c}</span>
      ))}
    </p>
  );
}

export const isLocalUrl = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1)/.test(url);
