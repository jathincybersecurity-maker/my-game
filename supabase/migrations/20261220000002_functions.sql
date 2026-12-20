-- Memory Flash: game logic. The database clock is the only clock that decides anything.
-- Expected problems come back as {"error": "..."}; the API turns them into messages.

create function public.mf_ms(t timestamptz) returns bigint language sql immutable
as $$ select floor(extract(epoch from t) * 1000)::bigint $$;

create function public.mf_now() returns bigint language sql volatile
as $$ select public.mf_ms(clock_timestamp()) $$;

-- Realtime is a convenience here. If it fails, the game must carry on.
create function public.mf_push(p_topic text, p_event text, p_payload jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform realtime.send(p_payload, p_event, p_topic, true);
exception when others then
  raise warning 'realtime push failed: %', sqlerrm;
end $$;

-- Order: score, then accuracy, then total response time. Players who never answered sort below those who tried.
create function public.mf_ranked(p_room uuid)
returns table (player_id uuid, seat int, nickname text, score int, correct int, answered int, streak int,
               best_streak int, perfects int, response_ms bigint, last_question int, rank int)
language sql stable security definer set search_path = public, pg_temp as $$
  select l.player_id, p.seat, p.nickname, l.score, l.correct, l.answered, l.streak, l.best_streak, l.perfects,
         l.response_ms, l.last_question,
         (row_number() over (order by l.score desc, l.correct::numeric / greatest(l.answered, 1) desc,
                                      (l.answered = 0), l.response_ms, p.seat))::int
  from leaderboard l join players p on p.id = l.player_id
  where l.room_id = p_room and p.removed_at is null
$$;

create function public.mf_board(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_start timestamptz;
  v_closed int;
  v_out jsonb;
begin
  select starts_at into v_start from rooms where id = p_room;
  -- A streak is over once its owner has let a question close unanswered.
  select coalesce(max(seq), -1) into v_closed from challenge_questions
    where room_id = p_room and mf_ms(v_start) + close_ms + 400 < mf_now();
  select jsonb_build_object(
    'top', coalesce(jsonb_agg(jsonb_build_object('rank', r.rank, 'seat', r.seat, 'name', r.nickname, 'score', r.score,
             'correct', r.correct, 'answered', r.answered,
             'streak', case when r.last_question >= v_closed then r.streak else 0 end) order by r.rank)
             filter (where r.rank <= 10), '[]'::jsonb),
    'order', coalesce(jsonb_agg(r.seat order by r.rank), '[]'::jsonb),
    'count', count(*),
    'active', (select count(*) from players where room_id = p_room and removed_at is null
                and last_seen_at > now() - interval '60 seconds'))
  into v_out from mf_ranked(p_room) r;
  return v_out;
end $$;

create function public.create_room(p_max int, p_host_hash text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  c_letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_id uuid;
begin
  delete from rooms where created_at < now() - interval '30 days';
  loop
    select string_agg(substr(c_letters, 1 + floor(random() * 32)::int, 1), '') into v_code from generate_series(1, 6);
    insert into rooms (code, host_token_hash, max_players) values (v_code, p_host_hash, p_max)
      on conflict (code) do nothing returning id into v_id;
    exit when v_id is not null;
  end loop;
  insert into room_pulse (room_id) values (v_id);
  return jsonb_build_object('id', v_id, 'code', v_code);
end $$;

-- Writes final standings once. Safe to call any number of times.
create function public.mf_finalize(p_room uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v rooms;
begin
  select * into v from rooms where id = p_room for update;
  if v.status <> 'live' or clock_timestamp() < v.ends_at then return; end if;
  insert into game_results (room_id, player_id, rank, nickname, score, correct, answered, best_streak, perfects,
                            response_ms, challenges_completed)
  select p_room, r.player_id, r.rank, r.nickname, r.score, r.correct, r.answered, r.best_streak, r.perfects, r.response_ms,
         (select count(*) from (
            select q.challenge_seq from player_answers a
              join challenge_questions q on q.room_id = a.room_id and q.seq = a.question_seq
              join challenges c on c.room_id = q.room_id and c.seq = q.challenge_seq
            where a.player_id = r.player_id
            group by q.challenge_seq, c.question_count having count(*) = c.question_count) done)
  from mf_ranked(p_room) r;
  update rooms set status = 'finished' where id = p_room;
  perform mf_push('room:' || p_room, 'state', '{"status":"finished"}');
end $$;

create function public.room_state(p_room uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v rooms;
begin
  select * into v from rooms where id = p_room;
  if not found then return '{"error":"room_not_found"}'; end if;
  if v.status = 'live' and clock_timestamp() >= v.ends_at then
    perform mf_finalize(p_room);
    select * into v from rooms where id = p_room;
  end if;
  return jsonb_build_object(
    'id', v.id, 'code', v.code, 'maxPlayers', v.max_players,
    'status', case when v.status = 'lobby' and v.expires_at < now() then 'expired' else v.status end,
    'startsAt', mf_ms(v.starts_at), 'endsAt', mf_ms(v.ends_at),
    'count', (select count(*) from players where room_id = p_room and removed_at is null),
    'names', case when v.status = 'lobby' then
      (select coalesce(jsonb_agg(nickname order by seat desc), '[]'::jsonb) from players where room_id = p_room and removed_at is null)
      else '[]'::jsonb end,
    'board', case when v.status in ('live', 'finished') then mf_board(p_room) end);
end $$;

create function public.find_room(p_code text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  select id into v_id from rooms where code = upper(p_code);
  if v_id is null then return '{"error":"room_not_found"}'; end if;
  return room_state(v_id);
end $$;

create function public.join_room(p_code text, p_nickname text, p_token_hash text, p_old_hash text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v rooms;
  v_old players;
  v_count int;
  v_seat int;
  v_name text := p_nickname;
  v_try int := 1;
  v_id uuid;
begin
  -- Locking the room makes joins take turns, so the player limit is exact.
  select * into v from rooms where code = upper(p_code) for update;
  if not found then return '{"error":"room_not_found"}'; end if;

  if p_old_hash is not null then
    select * into v_old from players where token_hash = p_old_hash and room_id = v.id;
    if found then
      if v_old.removed_at is not null then return '{"error":"removed"}'; end if;
      return jsonb_build_object('roomId', v.id, 'nickname', v_old.nickname, 'seat', v_old.seat, 'returning', true);
    end if;
  end if;

  if v.status = 'cancelled' then return '{"error":"room_cancelled"}'; end if;
  if v.status = 'finished' or v.ends_at <= clock_timestamp() then return '{"error":"game_over"}'; end if;
  if v.status = 'lobby' and v.expires_at < now() then return '{"error":"room_expired"}'; end if;

  select count(*) filter (where removed_at is null), coalesce(max(seat), 0) + 1 into v_count, v_seat
    from players where room_id = v.id;
  if v_count >= v.max_players then return '{"error":"room_full"}'; end if;

  while exists (select 1 from players where room_id = v.id and lower(nickname) = lower(v_name)) loop
    v_try := v_try + 1;
    v_name := rtrim(left(p_nickname, 20 - length(v_try::text) - 1)) || ' ' || v_try;
  end loop;

  insert into players (room_id, seat, nickname, token_hash) values (v.id, v_seat, v_name, p_token_hash) returning id into v_id;
  insert into leaderboard (player_id, room_id) values (v_id, v.id);

  if v.status = 'lobby' then
    perform mf_push('stage:' || v.id, 'joined', jsonb_build_object('name', v_name, 'count', v_count + 1));
  end if;
  return jsonb_build_object('roomId', v.id, 'nickname', v_name, 'seat', v_seat, 'returning', false);
end $$;

create function public.start_game(p_room uuid, p_host_hash text, p_plan jsonb, p_countdown_ms int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v rooms;
begin
  select * into v from rooms where id = p_room and host_token_hash = p_host_hash for update;
  if not found then return '{"error":"not_host"}'; end if;
  if v.status = 'lobby' and v.expires_at < now() then return '{"error":"room_expired"}'; end if;
  if v.status <> 'lobby' then return '{"error":"already_started"}'; end if;
  if not exists (select 1 from players where room_id = p_room and removed_at is null) then return '{"error":"no_players"}'; end if;

  insert into game_rounds (room_id, round_no, title, multiplier, start_ms, end_ms)
    select p_room, r.no, r.title, r.multiplier, r.start_ms, r.end_ms
    from jsonb_to_recordset(p_plan -> 'rounds') r(no int, title text, multiplier int, start_ms int, end_ms int);
  insert into challenges (room_id, seq, round_no, kind, release_ms, show_ms, hide_ms, end_ms, question_count, layout)
    select p_room, c.seq, c.round_no, c.kind, c.release_ms, c.show_ms, c.hide_ms, c.end_ms, jsonb_array_length(c.questions), c.layout
    from jsonb_to_recordset(p_plan -> 'challenges')
      c(seq int, round_no int, kind text, release_ms int, show_ms int, hide_ms int, end_ms int, layout jsonb, questions jsonb);
  insert into challenge_questions (room_id, seq, challenge_seq, idx, release_ms, open_ms, close_ms, prompt, answer)
    select p_room, q.seq, (c.value ->> 'seq')::int, q.idx, q.release_ms, q.open_ms, q.close_ms, q.prompt,
           array(select x::int from jsonb_array_elements_text(q.answer) with ordinality e(x, n) order by n)
    from jsonb_array_elements(p_plan -> 'challenges') c,
         jsonb_to_recordset(c.value -> 'questions')
           q(seq int, idx int, release_ms int, open_ms int, close_ms int, prompt jsonb, answer jsonb);

  update rooms set status = 'live',
      starts_at = clock_timestamp() + make_interval(secs => p_countdown_ms / 1000.0),
      ends_at = clock_timestamp() + make_interval(secs => p_countdown_ms / 1000.0 + 600)
    where id = p_room;
  -- The two clock reads above can differ by a microsecond; the game is exactly ten minutes.
  update rooms set ends_at = starts_at + interval '10 minutes' where id = p_room returning * into v;
  perform mf_push('room:' || p_room, 'state',
    jsonb_build_object('status', 'live', 'startsAt', mf_ms(v.starts_at), 'endsAt', mf_ms(v.ends_at)));
  return jsonb_build_object('startsAt', mf_ms(v.starts_at), 'endsAt', mf_ms(v.ends_at));
end $$;

create function public.end_game(p_room uuid, p_host_hash text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v rooms;
begin
  select * into v from rooms where id = p_room and host_token_hash = p_host_hash for update;
  if not found then return '{"error":"not_host"}'; end if;
  if v.status <> 'live' then return '{"error":"not_live"}'; end if;
  update rooms set ends_at = least(ends_at, clock_timestamp()) where id = p_room;
  perform mf_finalize(p_room);
  return '{"ok":true}';
end $$;

create function public.cancel_room(p_room uuid, p_host_hash text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update rooms set status = 'cancelled' where id = p_room and host_token_hash = p_host_hash and status in ('lobby', 'live');
  if not found then return '{"error":"not_live"}'; end if;
  perform mf_push('room:' || p_room, 'state', '{"status":"cancelled"}');
  return '{"ok":true}';
end $$;

create function public.remove_player(p_room uuid, p_host_hash text, p_seat int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from rooms where id = p_room and host_token_hash = p_host_hash) then return '{"error":"not_host"}'; end if;
  update players set removed_at = now() where room_id = p_room and seat = p_seat and removed_at is null;
  if not found then return '{"error":"player_not_found"}'; end if;
  perform mf_push('room:' || p_room, 'removed', jsonb_build_object('seat', p_seat));
  return '{"ok":true}';
end $$;

create function public.host_view(p_room uuid, p_host_hash text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from rooms where id = p_room and host_token_hash = p_host_hash) then return '{"error":"not_host"}'; end if;
  return jsonb_build_object('state', room_state(p_room), 'players', (
    select coalesce(jsonb_agg(jsonb_build_object('seat', p.seat, 'name', p.nickname, 'score', l.score,
             'online', p.last_seen_at > now() - interval '60 seconds') order by p.seat), '[]'::jsonb)
    from players p join leaderboard l on l.player_id = p.id where p.room_id = p_room and p.removed_at is null));
end $$;

create function public.export_results(p_room uuid, p_host_hash text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from rooms where id = p_room and host_token_hash = p_host_hash) then return '{"error":"not_host"}'; end if;
  perform room_state(p_room);
  if not exists (select 1 from rooms where id = p_room and status = 'finished') then return '{"error":"not_finished"}'; end if;
  return jsonb_build_object('rows', (select coalesce(jsonb_agg(to_jsonb(g) - 'room_id' - 'player_id' order by g.rank), '[]'::jsonb)
    from game_results g where g.room_id = p_room));
end $$;

-- What players see on the board. Refused until its moment arrives.
create function public.get_challenge(p_room uuid, p_seq int) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_at bigint; v_layout jsonb;
begin
  select mf_ms(r.starts_at) + c.release_ms, c.layout into v_at, v_layout
    from challenges c join rooms r on r.id = c.room_id where c.room_id = p_room and c.seq = p_seq and r.status = 'live';
  if not found then return '{"error":"not_available"}'; end if;
  if mf_now() < v_at then return '{"error":"too_early"}'; end if;
  return v_layout;
end $$;

create function public.get_question(p_room uuid, p_seq int) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_at bigint; v_prompt jsonb;
begin
  select mf_ms(r.starts_at) + q.release_ms, q.prompt into v_at, v_prompt
    from challenge_questions q join rooms r on r.id = q.room_id where q.room_id = p_room and q.seq = p_seq and r.status = 'live';
  if not found then return '{"error":"not_available"}'; end if;
  if mf_now() < v_at then return '{"error":"too_early"}'; end if;
  return v_prompt;
end $$;

-- After a question closes: its answer, the standings, and the challenge's next question.
create function public.get_reveal(p_room uuid, p_seq int) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_start bigint; v_q challenge_questions; v_next jsonb;
begin
  select mf_ms(starts_at) into v_start from rooms where id = p_room and status = 'live';
  select * into v_q from challenge_questions where room_id = p_room and seq = p_seq;
  if v_start is null or v_q.seq is null then return '{"error":"not_available"}'; end if;
  if mf_now() < v_start + v_q.close_ms + 500 then return '{"error":"too_early"}'; end if;
  select jsonb_build_object('q', seq, 'prompt', prompt) into v_next from challenge_questions
    where room_id = p_room and seq = p_seq + 1 and challenge_seq = v_q.challenge_seq;
  return jsonb_build_object('q', p_seq, 'answer', to_jsonb(v_q.answer), 'next', v_next, 'board', mf_board(p_room));
end $$;

create function public.mf_answer_json(a player_answers, p_score int, p_streak int, p_duplicate boolean) returns jsonb
language sql immutable as $$
  select jsonb_build_object('correct', a.correct, 'points', a.points, 'speed', a.speed, 'streakBonus', a.streak_bonus,
    'perfectBonus', a.perfect_bonus, 'score', p_score, 'streak', p_streak, 'duplicate', p_duplicate)
$$;

create function public.submit_answer(p_room uuid, p_token_hash text, p_seq int, p_choice int[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_now bigint := mf_now();
  v_room rooms;
  v_player players;
  v_q challenge_questions;
  v_count int;
  v_mult int;
  v_l leaderboard;
  v_a player_answers;
  v_open bigint;
  v_ms int;
  v_window int;
  v_streak int;
  v_run int;
begin
  select * into v_player from players where token_hash = p_token_hash and room_id = p_room;
  if not found then return '{"error":"not_joined"}'; end if;
  if v_player.removed_at is not null then return '{"error":"removed"}'; end if;
  select * into v_room from rooms where id = p_room;

  -- The row lock makes one player's requests take turns, so a double tap can never score twice.
  select * into v_l from leaderboard where player_id = v_player.id for update;
  select * into v_a from player_answers where player_id = v_player.id and question_seq = p_seq;
  if found then return mf_answer_json(v_a, v_l.score, v_l.streak, true); end if;

  if v_room.status <> 'live' or v_now >= mf_ms(v_room.ends_at) then return '{"error":"not_live"}'; end if;
  select * into v_q from challenge_questions where room_id = p_room and seq = p_seq;
  if not found then return '{"error":"not_available"}'; end if;
  v_open := mf_ms(v_room.starts_at) + v_q.open_ms;
  v_window := v_q.close_ms - v_q.open_ms;
  if v_now < v_open then return '{"error":"too_early"}'; end if;
  if v_now > v_open + v_window + 400 then return '{"error":"too_late"}'; end if;

  select c.question_count, g.multiplier into v_count, v_mult from challenges c
    join game_rounds g on g.room_id = c.room_id and g.round_no = c.round_no
    where c.room_id = p_room and c.seq = v_q.challenge_seq;

  v_ms := least(v_now - v_open, v_window)::int;
  v_a.room_id := p_room;
  v_a.player_id := v_player.id;
  v_a.question_seq := p_seq;
  v_a.choice := p_choice;
  v_a.response_ms := v_ms;
  v_a.answered_at := clock_timestamp();
  v_a.correct := p_choice = v_q.answer;
  v_a.speed := 0;
  v_a.streak_bonus := 0;
  v_a.perfect_bonus := 0;

  if v_a.correct then
    -- Skipping a question breaks the streak.
    v_streak := case when v_l.last_question = p_seq - 1 then v_l.streak else 0 end + 1;
    v_run := case when v_l.challenge_seq = v_q.challenge_seq then v_l.challenge_correct else 0 end + 1;
    v_a.speed := round(50 * greatest(0, 1 - greatest(0, v_ms - 300)::numeric / (v_window - 300))) * v_mult;
    if v_streak % 3 = 0 then v_a.streak_bonus := 100 * v_mult; end if;
    if v_run = v_count then v_a.perfect_bonus := 200 * v_mult; end if;
    v_a.points := 100 * v_mult + v_a.speed + v_a.streak_bonus + v_a.perfect_bonus;
  else
    v_streak := 0;
    v_run := case when v_l.challenge_seq = v_q.challenge_seq then v_l.challenge_correct else 0 end;
    v_a.points := -25;
  end if;

  insert into player_answers select v_a.*;
  update leaderboard set
      score = greatest(0, score + v_a.points),
      correct = correct + v_a.correct::int,
      answered = answered + 1,
      streak = v_streak,
      best_streak = greatest(best_streak, v_streak),
      perfects = perfects + (v_a.perfect_bonus > 0)::int,
      response_ms = response_ms + v_ms,
      last_question = p_seq,
      challenge_seq = v_q.challenge_seq,
      challenge_correct = v_run
    where player_id = v_player.id returning * into v_l;

  -- Push live scores to the projector and host at most once a second. Nobody waits for this lock.
  perform 1 from room_pulse where room_id = p_room and pushed_at < clock_timestamp() - interval '1 second' for update skip locked;
  if found then
    update room_pulse set pushed_at = clock_timestamp() where room_id = p_room;
    perform mf_push('stage:' || p_room, 'board', mf_board(p_room));
  end if;

  return mf_answer_json(v_a, v_l.score, v_l.streak, false);
end $$;

-- A player's own standing. Also marks them as connected.
create function public.player_me(p_room uuid, p_token_hash text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_p players; v_l leaderboard; v_a player_answers;
begin
  select * into v_p from players where token_hash = p_token_hash and room_id = p_room;
  if not found then return '{"error":"not_joined"}'; end if;
  if v_p.removed_at is not null then return '{"error":"removed"}'; end if;
  update players set last_seen_at = now() where id = v_p.id;
  select * into v_l from leaderboard where player_id = v_p.id;
  select * into v_a from player_answers where player_id = v_p.id and question_seq = v_l.last_question;
  return jsonb_build_object('seat', v_p.seat, 'nickname', v_p.nickname, 'score', v_l.score, 'correct', v_l.correct,
    'answered', v_l.answered, 'streak', v_l.streak, 'bestStreak', v_l.best_streak,
    'last', case when v_a.player_id is not null then jsonb_build_object('q', v_a.question_seq, 'choice', to_jsonb(v_a.choice),
              'result', mf_answer_json(v_a, v_l.score, v_l.streak, true)) end);
end $$;

create function public.room_results(p_room uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform room_state(p_room);
  if not exists (select 1 from rooms where id = p_room and status = 'finished') then return '{"error":"not_finished"}'; end if;
  return (select jsonb_build_object(
      'top', coalesce(jsonb_agg(jsonb_build_object('rank', g.rank, 'seat', p.seat, 'name', g.nickname, 'score', g.score,
               'correct', g.correct, 'answered', g.answered, 'streak', 0, 'bestStreak', g.best_streak) order by g.rank)
               filter (where g.rank <= 10), '[]'::jsonb),
      'participants', count(*), 'highestScore', coalesce(max(g.score), 0),
      'challengesCompleted', coalesce(sum(g.challenges_completed), 0), 'correctAnswers', coalesce(sum(g.correct), 0))
    from game_results g join players p on p.id = g.player_id where g.room_id = p_room);
end $$;

create function public.player_result(p_room uuid, p_token_hash text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g game_results;
begin
  perform room_state(p_room);
  select g.* into v_g from game_results g join players p on p.id = g.player_id
    where g.room_id = p_room and p.token_hash = p_token_hash;
  if not found then return '{"error":"not_joined"}'; end if;
  return jsonb_build_object('rank', v_g.rank, 'nickname', v_g.nickname, 'score', v_g.score, 'correct', v_g.correct,
    'answered', v_g.answered, 'bestStreak', v_g.best_streak, 'perfects', v_g.perfects,
    'avgMs', round(v_g.response_ms::numeric / greatest(v_g.answered, 1)),
    'rounds', (select jsonb_agg(jsonb_build_object('round', r.round_no, 'correct', coalesce(s.correct, 0),
                 'answered', coalesce(s.answered, 0), 'points', coalesce(s.points, 0)) order by r.round_no)
       from game_rounds r left join (
         select c.round_no, count(*) filter (where a.correct) correct, count(*) answered, sum(a.points) points
         from player_answers a join challenge_questions q on q.room_id = a.room_id and q.seq = a.question_seq
           join challenges c on c.room_id = q.room_id and c.seq = q.challenge_seq
         where a.player_id = v_g.player_id group by c.round_no) s on s.round_no = r.round_no
       where r.room_id = p_room));
end $$;

-- Only the server may call these.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and (p.proname like 'mf\_%' or p.proname in ('create_room', 'room_state', 'find_room',
             'join_room', 'start_game', 'end_game', 'cancel_room', 'remove_player', 'host_view', 'export_results',
             'get_challenge', 'get_question', 'get_reveal', 'submit_answer', 'player_me', 'room_results', 'player_result')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
