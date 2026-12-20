import { handle, roomId, seqNumber, shared } from "@/server/http";
import { getLayout } from "@/server/rooms";

/** Answers 425 until the database clock says this may be seen. After that it never changes. */
export const GET = (_: Request, { params }: { params: Promise<{ id: string; seq: string }> }) =>
  handle(async () => {
    const { id, seq } = await params;
    return shared(await getLayout(roomId(id), seqNumber(seq)), 900);
  });
