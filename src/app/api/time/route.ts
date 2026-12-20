import { handle, ok } from "@/server/http";
import { databaseNow } from "@/server/rooms";

export const dynamic = "force-dynamic";
export const GET = () => handle(async () => ok({ now: await databaseNow() }));
