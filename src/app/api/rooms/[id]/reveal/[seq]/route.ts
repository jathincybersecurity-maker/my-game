import { handle, roomId, seqNumber, shared } from "@/server/http";
import { getReveal } from "@/server/rooms";

/** Answers 425 until the database clock says this may be seen. After that it never changes. */
export const GET = (_: Request, { params }: { params: Promise<{ id: string; seq: string }> }) =>
  handle(async () => {
    const { id, seq } = await params;
    return shared(await getReveal(roomId(id), seqNumber(seq)), 900);
  });
