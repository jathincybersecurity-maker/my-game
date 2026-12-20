import type { Metadata } from "next";
import { PlayRoom } from "@/components/PlayRoom";
export const metadata: Metadata = { title: "Play" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <PlayRoom id={(await params).id} />; }
