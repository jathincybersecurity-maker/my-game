import { requireHash } from "@/server/auth";
import { handle, ok, roomId } from "@/server/http";
import { getMe } from "@/server/rooms";

export const dynamic = "force-dynamic";
export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const id = roomId((await params).id);
    return ok(await getMe(id, await requireHash("player", id)));
  });
