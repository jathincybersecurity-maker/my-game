import type { Metadata } from "next";
import { SoloGame } from "@/components/SoloGame";
export const metadata: Metadata = { title: "Solo practice" };
export default function Page() { return <SoloGame />; }
