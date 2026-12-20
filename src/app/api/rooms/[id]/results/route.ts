import { hashToken, readToken } from "@/server/auth";
import { handle, ok, roomId } from "@/server/http";
import { getMyResult, getResults } from "@/server/rooms";

export const dynamic = "force-dynamic";
/** Final standings, plus the caller's own summary if they played. */
export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const id = roomId((await params).id);
    const token = await readToken("player", id);
    const [results, me] = await Promise.all([getResults(id), token ? getMyResult(id, hashToken(token)).catch(() => null) : null]);
    return ok({ results, me });
  });
