-- Memory Flash: tables, constraints, indexes and row level security.
-- Every table is closed to browsers. Only the server (service role) reaches them, through the
-- functions in the next migration.

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  host_token_hash text not null check (length(host_token_hash) = 64),
  status text not null default 'lobby' check (status in ('lobby', 'live', 'finished', 'cancelled')),
  max_players int not null default 200 check (max_players between 2 and 200),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '6 hours',
  starts_at timestamptz,
  ends_at timestamptz,
  check ((starts_at is null) = (ends_at is null)),
  check (status <> 'live' or starts_at is not null)
);
create index rooms_created_at_idx on public.rooms (created_at);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  seat int not null,
  nickname text not null check (length(nickname) between 1 and 20),
  token_hash text not null unique check (length(token_hash) = 64),
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  removed_at timestamptz,
  unique (room_id, seat)
);
create unique index players_nickname_idx on public.players (room_id, lower(nickname));

create table public.game_rounds (
  room_id uuid not null references public.rooms (id) on delete cascade,
  round_no int not null check (round_no between 1 and 5),
  title text not null,
  multiplier int not null check (multiplier between 1 and 2),
  start_ms int not null,
  end_ms int not null check (end_ms > start_ms),
  primary key (room_id, round_no)
);

create table public.challenges (
  room_id uuid not null references public.rooms (id) on delete cascade,
  seq int not null,
  round_no int not null,
  kind text not null check (kind in ('find', 'recall', 'sequence', 'shift')),
  release_ms int not null,
  show_ms int not null,
  hide_ms int not null,
  end_ms int not null,
  question_count int not null check (question_count > 0),
  layout jsonb not null,
  primary key (room_id, seq),
  foreign key (room_id, round_no) references public.game_rounds (room_id, round_no) on delete cascade,
  check (release_ms <= show_ms and show_ms < hide_ms and hide_ms < end_ms)
);

-- Each challenge asks one or more timed questions. `answer` never leaves the database early.
create table public.challenge_questions (
  room_id uuid not null,
  seq int not null,
  challenge_seq int not null,
  idx int not null,
  release_ms int not null,
  open_ms int not null,
  close_ms int not null check (close_ms > open_ms),
  prompt jsonb not null,
  answer int[] not null,
  primary key (room_id, seq),
  foreign key (room_id, challenge_seq) references public.challenges (room_id, seq) on delete cascade
);

create table public.player_answers (
  room_id uuid not null,
  player_id uuid not null references public.players (id) on delete cascade,
  question_seq int not null,
  choice int[] not null,
  correct boolean not null,
  points int not null,
  speed int not null,
  streak_bonus int not null,
  perfect_bonus int not null,
  response_ms int not null check (response_ms >= 0),
  answered_at timestamptz not null default clock_timestamp(),
  primary key (player_id, question_seq),
  foreign key (room_id, question_seq) references public.challenge_questions (room_id, seq) on delete cascade
);
create index player_answers_room_idx on public.player_answers (room_id, question_seq);

-- One running total per player, updated with each answer, so ranking never re-reads the answers.
create table public.leaderboard (
  player_id uuid primary key references public.players (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  score int not null default 0 check (score >= 0),
  correct int not null default 0,
  answered int not null default 0 check (answered >= correct),
  streak int not null default 0,
  best_streak int not null default 0,
  perfects int not null default 0,
  response_ms bigint not null default 0,
  last_question int not null default -1,
  challenge_seq int not null default -1,
  challenge_correct int not null default 0
);
create index leaderboard_room_idx on public.leaderboard (room_id, score desc);

-- Final standings, written once when a game ends.
create table public.game_results (
  room_id uuid not null references public.rooms (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  rank int not null,
  nickname text not null,
  score int not null,
  correct int not null,
  answered int not null,
  best_streak int not null,
  perfects int not null,
  response_ms bigint not null,
  challenges_completed int not null,
  created_at timestamptz not null default now(),
  primary key (room_id, player_id),
  unique (room_id, rank)
);

-- Remembers when a room last pushed live scores, so a burst of answers sends one update.
create table public.room_pulse (
  room_id uuid primary key references public.rooms (id) on delete cascade,
  pushed_at timestamptz not null default 'epoch'
);

do $$
declare t text;
begin
  foreach t in array array['rooms', 'players', 'game_rounds', 'challenges', 'challenge_questions',
                           'player_answers', 'leaderboard', 'game_results', 'room_pulse'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "No browser access" on public.%I for all to anon, authenticated using (false) with check (false)', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Realtime: browsers may listen to game channels. With no insert policy, they can never send on them.
create policy "Listen to Memory Flash rooms" on realtime.messages
  for select to anon, authenticated
  using (extension = 'broadcast' and ((select realtime.topic()) like 'room:%' or (select realtime.topic()) like 'stage:%'));
