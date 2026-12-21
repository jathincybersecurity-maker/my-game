# Memory Flash: AI Brain Battle

A live memory competition for a hall of up to 200 people. Players join with a room code or QR code, with no sign-up. The game lasts exactly ten minutes over five rounds, with a live leaderboard, a host dashboard and a projector display. There is also a solo practice mode.

Built with Next.js (App Router), TypeScript, Tailwind CSS, Framer Motion, Supabase Postgres and Supabase Realtime.

## Run it locally

You need Node.js 20.9 or newer.

### Without a Supabase account

```bash
npm install
```

```bash
npm run dev:local
```

This starts the game with a local Postgres (PGlite) that runs the same migrations as production, plus a small stand-in for Supabase's API. Rooms are forgotten when you stop it. Open http://localhost:3000.

### With your Supabase project

Copy `.env.example` to `.env.local`, fill it in, then:

```bash
npm run dev
```

## Set up Supabase

1. Create a project at supabase.com. Pick a region close to your event, such as Mumbai for India.
2. Open **SQL Editor** and run the two files in `supabase/migrations/`, in order:
   1. `20261220000001_tables.sql`
   2. `20261220000002_functions.sql`
3. Open **Project Settings**, then **API Keys**, and copy the values below.

If you use the Supabase CLI, `supabase link` and then `supabase db push` does step 2.

| Variable | Value | Who can see it |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL | Everyone |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key, or the legacy `anon` key. `NEXT_PUBLIC_SUPABASE_ANON_KEY` also works | Everyone. It can only listen to live updates |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key, or the legacy `service_role` key | Server only. Never share it |
| `NEXT_PUBLIC_SITE_URL` | Optional. Public address for QR codes, such as `https://memory-flash.vercel.app` | Everyone |
| `HOST_PASSCODE` | Optional. If set, people need it to create a room | Server only |

### Which Supabase plan?

The Free plan allows 200 Realtime connections and 100 messages a second across the project. One message to 100 players counts as 100 messages, so the start signal alone reaches that limit. Use the **Pro plan for an event with more than about 80 players**. Check [Supabase's current limits](https://supabase.com/docs/guides/realtime/limits) before the day.

The game does not depend on Realtime to be correct. If messages are lost, pages check the server every few seconds and carry on.

### Example to-do page

`/todos` is Supabase's starter example and is not part of the game. To fill it, run `supabase/examples/todos.sql` in the SQL Editor. Until then the page says the list couldn't be loaded.

## Deploy on Vercel

1. Push the code to GitHub.
2. In Vercel, choose **Add New, Project** and import the repository.
3. If this folder is inside a larger repository, set **Root Directory** to `memory-flash`.
4. Add the environment variables from the table above for Production and Preview.
5. Under **Settings, Functions**, pick the region closest to your Supabase project. Each answer makes one round trip between the two.
6. Deploy. Set `NEXT_PUBLIC_SITE_URL` to the final address and deploy again, because `NEXT_PUBLIC_` values are fixed at build time.

## How it works

```
Phones, host, projector
   |  GET  shared content (cached by Vercel's CDN)      POST answers, joins, host actions
   v
Next.js API routes  -- server key -->  Postgres functions: clock, rules, scores
                                                |
Phones, host, projector  <-- Supabase Realtime --+  start, end, removals, live scores
```

- **One clock.** The database clock decides when the game starts, when content is released and how fast an answer was. Browsers measure their offset from it and use it only for display.
- **Fixed timetable.** `src/engine/schedule.ts` holds every phase to the millisecond. No timer or worker has to run on the server: each request compares the database time with the timetable.
- **Nothing early.** Boards, questions and answers sit in the database. Each is refused with status 425 until its moment. Correct answers are released 500 ms after a question closes, and late answers are accepted for only 400 ms.
- **Cheap for a crowd.** Boards, questions and answers are the same for everyone, so the CDN serves most of the requests. Live scores are pushed at most once a second, and only to the host and projector. Phones get standings with each answer.
- **No trust in browsers.** Every table denies browser access. Players and hosts hold a random token in an httpOnly cookie, and the database stores only its hash. The answer API accepts a question number and a choice, nothing else.

One limit to know: a board has to be sent to a phone to be shown, so a skilled player could record it, just as they could take a photo of the screen.

### Scoring

| Event | Points |
|---|---|
| Correct answer | +100 |
| Fast correct answer | up to +50. Answers in the first 0.3 s of the window get all of it |
| Wrong answer | -25. Totals never go below zero |
| Every third correct answer in a row | +100. Missing a question ends the streak |
| Perfect challenge, every question right | +200 |
| Final round | All gains doubled. The wrong-answer penalty stays at -25 |

Ties are settled by accuracy, then by total response time.

### Folders

| Path | Contents |
|---|---|
| `src/engine` | Timetable, challenge generator, scoring, shared types. No UI and no network |
| `src/server` | Database access, sessions, caching, CSV. Server only |
| `src/app/api` | API routes |
| `src/realtime`, `src/hooks` | Clock sync, Realtime channels, room and play state |
| `src/components` | Screens and parts |
| `supabase/migrations` | Tables, row level security, game functions |
| `scripts` | Local database, load test |
| `tests` | Engine and database tests |

## Testing

```bash
npm test
```

Runs the engine tests and the database tests. The database tests run the real migrations and cover joining, host security, table access, secrecy, duplicate and late answers, scoring, ties, automatic finish and results.

```bash
npm run lint
```

```bash
npm run typecheck
```

### Load test with 100 players

Start a production build with the local database:

```bash
LOCAL_ANON_KEY=local npm run start:local
```

Then, in a second terminal:

```bash
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54421 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=local npm run test:load -- --players 100
```

It plays a full ten-minute game. Add `--minutes 2` for a short one. Every simulated player joins, syncs its clock, fetches each board, answers at human speed and sometimes double taps. At the end it compares every final score with what that player was told.

To test your deployment and its Realtime limits, put your Supabase values in the environment and point the test at your site. This uses your Supabase and Vercel quotas.

```bash
node --env-file=.env.local --import tsx scripts/load-test.ts --players 100 --url https://your-site.vercel.app
```

Before an event, look for: no failed checks, no lost answers, and a 95th percentile for `answer` under 500 ms.

### Test with several phones

1. Put the computer and phones on the same Wi-Fi.
2. Run `npm run dev:local`. It prints an address for phones, such as `http://192.168.1.20:3000`.
3. Open **that** address on the computer too, not localhost, so the QR code works. Host a game and scan it.
4. Try these: lock a phone and unlock it, refresh in the middle of a question, turn Wi-Fi off and on, use the same nickname twice, and remove a player.

If phones can't connect, the network may block devices from seeing each other, which is common on campus Wi-Fi. Use a phone hotspot or test on Vercel.

## Run a competition for 100 people

**The day before**

- Run the load test against the deployed site.
- Set `HOST_PASSCODE` so only your team can create rooms.
- Check the hall's Wi-Fi with a few phones, and have mobile data as a fallback.

**On the day**

1. Open `/host`, set the maximum number of players and create the room. Rooms expire after six hours if they aren't started.
2. Choose **Open projector display**, move that window to the projector and choose **Full screen**. Click it once to allow sound.
3. Choose **Copy host link** and open it on a second laptop. If the first one fails, the second has full control. Treat the link like a password.
4. Ask people to scan the QR code. Remove unsuitable nicknames from the dashboard.
5. Press **Start game**. Everyone gets the same ten-second countdown.
6. The game runs and ends by itself, even if the host laptop disconnects. People can still join late, starting from zero.
7. After the winners appear, choose **Export results as CSV**.

Rooms are deleted 30 days after they are created.
