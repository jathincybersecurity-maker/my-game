import { hashToken, newToken, readToken, setToken } from "@/server/auth";
import { handle, ok, readJson } from "@/server/http";
import { cleanCode, cleanNickname, findRoom, joinRoom } from "@/server/rooms";

export const POST = (req: Request) => handle(async () => {
  const body = await readJson(req);
  const code = cleanCode(body.code);
  const nickname = cleanNickname(body.nickname);
  // A device that already has a seat gets it back instead of a second one.
  const old = await readToken("player", (await findRoom(code)).id);
  const token = newToken();
  const seat = await joinRoom(code, nickname, hashToken(token), old && hashToken(old));
  if (!seat.returning) await setToken("player", seat.roomId, token);
  return ok(seat);
});
