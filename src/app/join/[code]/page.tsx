import type { Metadata } from "next";
import { JoinForm } from "@/components/JoinForm";
export const metadata: Metadata = { title: "Join a game" };
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  return <JoinForm initialCode={(await params).code.slice(0, 6).toUpperCase()} />;
}
