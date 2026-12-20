import type { Metadata } from "next";
import { Projector } from "@/components/Projector";
export const metadata: Metadata = { title: "Projector display" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <Projector id={(await params).id} />; }
