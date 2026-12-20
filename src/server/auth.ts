import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { AppError } from "@/lib/errors";

/**
 * Identity without accounts. Each player and host gets a random 256-bit token in an httpOnly cookie,
 * so page scripts cannot read it. The database stores only its SHA-256 hash.
 */
type Role = "player" | "host";
const cookieName = (role: Role, roomId: string) => `mf_${role}_${roomId}`;
const MAX_AGE = 60 * 60 * 24;

export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function setToken(role: Role, roomId: string, token: string) {
  const secure = (await headers()).get("x-forwarded-proto") === "https";
  (await cookies()).set(cookieName(role, roomId), token, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: MAX_AGE });
}
export async function readToken(role: Role, roomId: string) {
  return (await cookies()).get(cookieName(role, roomId))?.value ?? null;
}
export async function requireHash(role: Role, roomId: string) {
  const token = await readToken(role, roomId);
  if (!token) throw new AppError(role === "host" ? "not_host" : "not_joined");
  return hashToken(token);
}

export function checkPasscode(given: unknown) {
  const wanted = process.env.HOST_PASSCODE;
  if (!wanted) return;
  const same = typeof given === "string" && timingSafeEqual(Buffer.from(hashToken(given)), Buffer.from(hashToken(wanted)));
  if (!same) throw new AppError("bad_passcode");
}
