/** Every expected problem, with its HTTP status and the words people see. */
const ERRORS = {
  room_not_found: [404, "No room has that code. Check the code on the big screen."],
  room_full: [409, "This room is full. Ask the host to open another room."],
  room_cancelled: [410, "The host cancelled this room."],
  room_expired: [410, "This room has expired. Ask the host for a new code."],
  game_over: [410, "This game has already finished."],
  removed: [403, "The host removed you from this room."],
  not_joined: [401, "You haven't joined this room on this device. Join with the room code."],
  not_host: [403, "This device isn't the host of this room."],
  bad_passcode: [403, "That host passcode is wrong."],
  already_started: [409, "This game has already started."],
  no_players: [409, "Wait for at least one player to join before you start."],
  not_live: [409, "The game isn't running."],
  not_finished: [409, "Results are ready when the game ends."],
  not_available: [404, "That isn't part of this game."],
  player_not_found: [404, "That player has already left."],
  too_early: [425, "Not yet."],
  too_late: [409, "Time was up before your answer arrived."],
  bad_request: [400, "Something in that request wasn't valid."],
  bad_nickname: [400, "Enter a nickname between 1 and 16 characters."],
  bad_code: [400, "A room code has 6 letters or numbers."],
  not_configured: [503, "The game isn't connected to its database yet. Add the Supabase settings from the README."],
  not_installed: [503, "The database is connected but the game isn't installed in it yet. Run the two files in supabase/migrations in Supabase's SQL Editor."],
  database: [503, "The game server didn't respond. Try again in a moment."],
  offline: [0, "You're offline. Check your connection and try again."],
} as const;

export type ErrorCode = keyof typeof ERRORS;

export class AppError extends Error {
  readonly status: number;
  constructor(readonly code: ErrorCode) {
    super(ERRORS[code]?.[1] ?? ERRORS.database[1]);
    this.status = ERRORS[code]?.[0] ?? 500;
  }
}
export const isErrorCode = (c: unknown): c is ErrorCode => typeof c === "string" && c in ERRORS;
