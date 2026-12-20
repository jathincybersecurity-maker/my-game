import { AppError } from "@/lib/errors";
import { hashToken, readToken, requireHash, setToken } from "@/server/auth";
import { handle, ok, readJson, roomId, seqNumber } from "@/server/http";
import { cancelRoom, endGame, hostView, removePlayer, startGame } from "@/server/rooms";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = (_: Request, { params }: Ctx) =>
  handle(async () => {
    const id = roomId((await params).id);
    return ok(await hostView(id, await requireHash("host", id)));
  });

export const POST = (req: Request, { params }: Ctx) =>
  handle(async () => {
    const id = roomId((await params).id);
    const body = await readJson(req);

    // Open the dashboard on a second device, using the private link from the first.
    if (body.action === "claim") {
      if (typeof body.key !== "string") throw new AppError("bad_request");
      const view = await hostView(id, hashToken(body.key));
      await setToken("host", id, body.key);
      return ok(view);
    }

    const hash = await requireHash("host", id);
    switch (body.action) {
      case "start": return ok(await startGame(id, hash));
      case "end": return ok(await endGame(id, hash));
      case "cancel": return ok(await cancelRoom(id, hash));
      case "remove": return ok(await removePlayer(id, hash, seqNumber(body.seat)));
      case "link":
        await hostView(id, hash);
        return ok({ key: await readToken("host", id) });
      default: throw new AppError("bad_request");
    }
  });
