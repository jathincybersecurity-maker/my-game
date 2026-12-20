import { requireHash } from "@/server/auth";
import { handle, ok, readJson, roomId, seqNumber } from "@/server/http";
import { cleanChoice, submitAnswer } from "@/server/rooms";

/** Takes only the question and the choice. Time, correctness and points are decided in the database. */
export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const id = roomId((await params).id);
    const hash = await requireHash("player", id);
    const body = await readJson(req);
    return ok(await submitAnswer(id, hash, seqNumber(body.q), cleanChoice(body.choice)));
  });
