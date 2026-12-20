"use client";
import { MotionConfig } from "framer-motion";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { isCalm, onCalmChange } from "@/lib/calm";

/** Follows the player's own choice, or else the device's reduced-motion setting. */
export function Motion({ children }: { children: ReactNode }) {
  const calm = useSyncExternalStore(onCalmChange, isCalm, () => false);
  useEffect(() => { document.documentElement.dataset.calm = String(calm); }, [calm]);
  return <MotionConfig reducedMotion={calm ? "always" : "user"}>{children}</MotionConfig>;
}
