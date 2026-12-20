import { handle, shared } from "@/server/http";
import { cleanCode, findRoom } from "@/server/rooms";

export const GET = (_: Request, { params }: { params: Promise<{ code: string }> }) =>
  handle(async () => shared(await findRoom(cleanCode((await params).code)), 1));
