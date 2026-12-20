import type { Metadata } from "next";
import { JoinForm } from "@/components/JoinForm";
export const metadata: Metadata = { title: "Join a game" };
export default function Page() { return <JoinForm />; }
