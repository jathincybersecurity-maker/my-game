import { handle, roomId, shared } from "@/server/http";
import { getState } from "@/server/rooms";

export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => shared(await getState(roomId((await params).id)), 1));
