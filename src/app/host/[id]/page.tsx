import type { Metadata } from "next";
import { HostDashboard } from "@/components/HostDashboard";
export const metadata: Metadata = { title: "Host controls" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <HostDashboard id={(await params).id} />; }
