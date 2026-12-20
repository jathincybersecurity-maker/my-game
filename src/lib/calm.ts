/** "Reduce animations", chosen in settings or by the device itself. */
const KEY = "mf-calm";
const listeners = new Set<() => void>();

export const isCalm = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
export function setCalm(on: boolean) {
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* private browsing */ }
  listeners.forEach((l) => l());
}
export const onCalmChange = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const prefersStill = () => isCalm() || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
