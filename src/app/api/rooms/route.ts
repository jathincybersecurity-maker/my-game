import { AppError } from "@/lib/errors";
import { checkPasscode, hashToken, newToken, setToken } from "@/server/auth";
import { handle, ok, readJson } from "@/server/http";
import { createRoom } from "@/server/rooms";

/** Create a room. This device becomes its host. */
export const POST = (req: Request) => handle(async () => {
  const body = await readJson(req);
  checkPasscode(body.passcode);
  const max = body.maxPlayers;
  if (typeof max !== "number" || !Number.isInteger(max) || max < 2 || max > 200) throw new AppError("bad_request");
  const token = newToken();
  const room = await createRoom(max, hashToken(token));
  await setToken("host", room.id, token);
  return ok(room);
});
