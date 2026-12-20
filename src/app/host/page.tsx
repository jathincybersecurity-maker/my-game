import type { Metadata } from "next";
import { connection } from "next/server";
import { HostSetup } from "@/components/HostSetup";
export const metadata: Metadata = { title: "Host a game" };
export default async function Page() {
  await connection();
  return <HostSetup needsPasscode={!!process.env.HOST_PASSCODE} />;
}
