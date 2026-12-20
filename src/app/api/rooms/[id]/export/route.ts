import { requireHash } from "@/server/auth";
import { resultsCsv } from "@/server/csv";
import { handle, roomId } from "@/server/http";
import { exportRows } from "@/server/rooms";

export const dynamic = "force-dynamic";
export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const id = roomId((await params).id);
    const { rows } = await exportRows(id, await requireHash("host", id));
    return new Response(resultsCsv(rows), {
      headers: {
        "content-type": "text/csv; charset=utf-8", "cache-control": "private, no-store",
        "content-disposition": 'attachment; filename="memory-flash-results.csv"',
      },
    });
  });
