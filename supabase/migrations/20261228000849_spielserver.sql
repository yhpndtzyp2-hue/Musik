-- Spielserver: Tabellen, Regeln und Funktionen.
--
-- Alle Tabellen liegen im Schema "private". Das ist über die Schnittstelle nicht
-- erreichbar, Handys können die Tabellen also weder lesen noch beschreiben. Sie rufen
-- nur die Funktionen im Schema "public" auf, und die prüfen jede Eingabe.
--
-- Fehler kommen als kurze Schlüssel zurück (zum Beispiel "room_not_found"). Die App
-- übersetzt sie in verständliche Sätze.

create schema if not exists private;
revoke all on schema private from public;
-- Nötig für die Zugriffsregel der Live-Nachrichten ganz unten, nicht für Tabellen.
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------

create table private.songs (
  id uuid primary key default gen_random_uuid(),
  title text not null check (title <> ''),
  artist text not null check (artist <> ''),
  -- Jahr der Erstveröffentlichung, nicht von Remaster oder Best-of
  year integer not null check (year between 1900 and 2100),
  genre text,
  region text,
  active boolean not null default true,
  unique (title, artist)
);

create table private.song_sources (
  song_id uuid not null references private.songs on delete cascade,
  service text not null check (service in ('spotify', 'apple')),
  url text not null,
  primary key (song_id, service),
  check (
    (service = 'spotify' and url like 'https://open.spotify.com/track/%')
    or (service = 'apple' and url like 'https://music.apple.com/%')
  )
);

create table private.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-HJ-NP-Z]{4}$'),
  host_id uuid not null,
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'finished')),
  -- "wechsel": jede Runde ein anderer DJ, "fest": ein Handy spielt alle Songs
  music_mode text not null check (music_mode in ('wechsel', 'fest')),
  music_user uuid,
  rounds_total integer not null default 12 check (rounds_total between 1 and 60),
  guess_seconds integer not null default 45 check (guess_seconds between 15 and 180),
  current_round integer not null default 0,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (music_mode = 'wechsel' or music_user is not null)
);
create index rooms_updated_at on private.rooms (updated_at);

create table private.players (
  room_id uuid not null references private.rooms on delete cascade,
  user_id uuid not null,
  name text not null check (char_length(name) between 1 and 16),
  color smallint not null,
  joined_at timestamptz not null default clock_timestamp(),
  last_seen timestamptz not null default now(),
  left_at timestamptz,
  -- Wer später dazukommt, rät erst ab dieser Runde mit.
  active_from integer not null default 1,
  primary key (room_id, user_id)
);
create index players_user on private.players (user_id);

create table private.rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references private.rooms on delete cascade,
  number integer not null,
  dj_id uuid not null,
  -- "waiting": DJ muss den Song noch öffnen, "guessing": es wird geraten
  status text not null default 'waiting' check (status in ('waiting', 'guessing', 'closed')),
  started_at timestamptz,
  ends_at timestamptz,
  unique (room_id, number)
);

-- Eigene Tabelle, damit der Song nie versehentlich mit der Runde ausgeliefert wird.
create table private.round_secrets (
  round_id uuid primary key references private.rounds on delete cascade,
  song_id uuid not null references private.songs
);
create index round_secrets_song on private.round_secrets (song_id);

create table private.answers (
  round_id uuid not null references private.rounds on delete cascade,
  user_id uuid not null,
  position integer not null check (position >= 0),
  correct boolean,
  created_at timestamptz not null default now(),
  primary key (round_id, user_id)
);

create table private.timeline_cards (
  room_id uuid not null,
  user_id uuid not null,
  song_id uuid not null references private.songs,
  -- 0 ist die Startkarte
  round_number integer not null,
  primary key (room_id, user_id, song_id),
  foreign key (room_id, user_id) references private.players on delete cascade
);
create index timeline_cards_song on private.timeline_cards (song_id);

-- Songs, die in diesem Raum schon vorkamen
create table private.used_songs (
  room_id uuid not null references private.rooms on delete cascade,
  song_id uuid not null references private.songs on delete cascade,
  primary key (room_id, song_id)
);
create index used_songs_song on private.used_songs (song_id);

-- Zweite Sicherung, falls das Schema je freigegeben würde: ohne Regel kein Zugriff.
alter table private.songs enable row level security;
alter table private.song_sources enable row level security;
alter table private.rooms enable row level security;
alter table private.players enable row level security;
alter table private.rounds enable row level security;
alter table private.round_secrets enable row level security;
alter table private.answers enable row level security;
alter table private.timeline_cards enable row level security;
alter table private.used_songs enable row level security;

-- ---------------------------------------------------------------------------
-- Interne Helfer
-- ---------------------------------------------------------------------------

create function private.fail(p_key text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = p_key;
end $$;

create function private.me() returns uuid
language plpgsql stable set search_path = '' as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    perform private.fail('not_signed_in');
  end if;
  return v_user;
end $$;

create function private.clean_name(p_name text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if char_length(v_name) not between 1 and 16 then
    perform private.fail('invalid_name');
  end if;
  return v_name;
end $$;

-- Sperrt den Raum für diese Änderung und prüft, ob der Aufrufer mitspielt.
-- Gleichzeitige Aufrufe laufen dadurch nacheinander.
create function private.lock_room(p_room uuid) returns private.rooms
language plpgsql set search_path = '' as $$
declare
  v_me uuid := private.me();
  v_room private.rooms;
begin
  select * into v_room from private.rooms where id = p_room for update;
  if not found then
    perform private.fail('room_not_found');
  end if;
  if not exists (
    select 1 from private.players
    where room_id = p_room and user_id = v_me and left_at is null
  ) then
    perform private.fail('not_a_member');
  end if;
  return v_room;
end $$;

-- Neuer Stand: Alle Handys im Raum bekommen eine kurze Nachricht und laden neu.
create function private.touch(p_room uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_version bigint;
begin
  update private.rooms set version = version + 1, updated_at = now()
  where id = p_room returning version into v_version;
  perform realtime.send(
    jsonb_build_object('version', v_version), 'changed', 'room:' || p_room, true
  );
end $$;

-- Der DJ ist beim Raten in seiner Streaming-App und meldet sich so lange nicht.
create function private.is_online(p_room uuid, p_user uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from private.players p
    where p.room_id = p_room and p.user_id = p_user and p.left_at is null
      and (
        p.last_seen > now() - interval '45 seconds'
        or exists (
          select 1 from private.rounds r
          join private.rooms m on m.id = r.room_id and m.current_round = r.number
          where r.room_id = p_room and r.dj_id = p_user and r.status = 'guessing'
            and now() < r.ends_at + interval '30 seconds'
        )
      )
  );
$$;

-- Zieht einen Song, der in diesem Raum noch nicht vorkam. Null, wenn keiner übrig ist.
create function private.draw_song(p_room uuid) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_song uuid;
begin
  select s.id into v_song from private.songs s
  where s.active
    and exists (select 1 from private.song_sources q where q.song_id = s.id)
    and not exists (
      select 1 from private.used_songs u where u.room_id = p_room and u.song_id = s.id
    )
  order by random() limit 1;
  if v_song is not null then
    insert into private.used_songs (room_id, song_id) values (p_room, v_song);
  end if;
  return v_song;
end $$;

create function private.deal_start_card(p_room uuid, p_user uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_song uuid := private.draw_song(p_room);
begin
  if v_song is not null then
    insert into private.timeline_cards (room_id, user_id, song_id, round_number)
    values (p_room, p_user, v_song, 0);
  end if;
end $$;

-- Dran ist, wer am längsten nicht aufgelegt hat. Wer gerade weg ist, kommt zuletzt.
create function private.pick_dj(p_room private.rooms, p_skip uuid) returns uuid
language sql stable set search_path = '' as $$
  select case
    when p_room.music_mode = 'fest' then p_room.music_user
    else (
      select p.user_id from private.players p
      where p.room_id = p_room.id and p.left_at is null
      order by
        (p.user_id is not distinct from p_skip),
        private.is_online(p_room.id, p.user_id) desc,
        (
          select max(r.number) from private.rounds r
          where r.room_id = p_room.id and r.dj_id = p.user_id
        ) nulls first,
        p.joined_at
      limit 1
    )
  end;
$$;

-- Wer in dieser Runde rät: alle außer dem DJ, Nachzügler erst ab ihrer ersten Runde.
create function private.guessers(p_round private.rounds) returns setof uuid
language sql stable set search_path = '' as $$
  select p.user_id from private.players p
  where p.room_id = p_round.room_id and p.left_at is null
    and p.user_id <> p_round.dj_id and p.active_from <= p_round.number;
$$;

create function private.finish_game(p_room uuid) returns void
language sql set search_path = '' as $$
  update private.rooms set status = 'finished' where id = p_room;
$$;

-- Legt die nächste Runde an. Ist kein Song übrig, endet das Spiel.
create function private.open_round(p_room uuid, p_number integer) returns void
language plpgsql set search_path = '' as $$
declare
  v_room private.rooms;
  v_song uuid := private.draw_song(p_room);
  v_round uuid;
begin
  if v_song is null then
    perform private.finish_game(p_room);
    return;
  end if;
  select * into v_room from private.rooms where id = p_room;
  insert into private.rounds (room_id, number, dj_id)
  values (p_room, p_number, private.pick_dj(v_room, null))
  returning id into v_round;
  insert into private.round_secrets (round_id, song_id) values (v_round, v_song);
  update private.rooms set current_round = p_number where id = p_room;
end $$;

-- Setzt die laufende Runde mit einem anderen DJ und einem neuen Song neu auf.
create function private.restart_round(p_room uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_room private.rooms;
  v_round private.rounds;
  v_song uuid := private.draw_song(p_room);
begin
  if v_song is null then
    perform private.finish_game(p_room);
    return;
  end if;
  select * into v_room from private.rooms where id = p_room;
  select * into v_round from private.rounds
  where room_id = p_room and number = v_room.current_round;
  delete from private.answers where round_id = v_round.id;
  update private.round_secrets set song_id = v_song where round_id = v_round.id;
  update private.rounds
  set dj_id = private.pick_dj(v_room, v_round.dj_id),
      status = 'waiting', started_at = null, ends_at = null
  where id = v_round.id;
end $$;

-- Wertet die Runde aus, wenn alle geantwortet haben oder die Zeit um ist.
-- Weitere Aufrufe ändern nichts. Liefert true, wenn gerade ausgewertet wurde.
create function private.close_if_due(p_room uuid) returns boolean
language plpgsql set search_path = '' as $$
declare
  v_round private.rounds;
  v_song uuid;
  v_year integer;
begin
  select r.* into v_round from private.rounds r
  join private.rooms m on m.id = r.room_id and m.current_round = r.number
  where r.room_id = p_room and m.status = 'playing' and r.status = 'guessing';
  if not found then
    return false;
  end if;
  if now() < v_round.ends_at + interval '2 seconds' and exists (
    select 1 from private.guessers(v_round) g
    where not exists (
      select 1 from private.answers a where a.round_id = v_round.id and a.user_id = g
    )
  ) then
    return false;
  end if;

  select s.id, s.year into v_song, v_year
  from private.round_secrets x join private.songs s on s.id = x.song_id
  where x.round_id = v_round.id;

  -- Richtig, wenn davor nichts Neueres und danach nichts Älteres liegt.
  -- Bei gleichem Jahr zählen dadurch beide Seiten.
  with cards as (
    select c.user_id, s.year,
      row_number() over (
        partition by c.user_id order by s.year, c.round_number, c.song_id
      ) - 1 as slot
    from private.timeline_cards c join private.songs s on s.id = c.song_id
    where c.room_id = p_room
  )
  update private.answers a set correct = not exists (
    select 1 from cards c
    where c.user_id = a.user_id
      and ((c.slot < a.position and c.year > v_year) or (c.slot >= a.position and c.year < v_year))
  )
  where a.round_id = v_round.id;

  insert into private.timeline_cards (room_id, user_id, song_id, round_number)
  select p_room, a.user_id, v_song, v_round.number from private.answers a
  where a.round_id = v_round.id and a.correct;

  update private.rounds set status = 'closed' where id = v_round.id;
  return true;
end $$;

-- ---------------------------------------------------------------------------
-- Funktionen für die App
-- ---------------------------------------------------------------------------

create function public.server_time() returns timestamptz
language sql volatile set search_path = '' as $$
  select clock_timestamp();
$$;

create function public.create_room(p_name text, p_music_mode text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.me();
  v_name text := private.clean_name(p_name);
  v_room uuid;
  v_code text;
begin
  if p_music_mode is null or p_music_mode not in ('wechsel', 'fest') then
    perform private.fail('invalid_settings');
  end if;

  -- Alte Räume aufräumen, damit die kostenlose Datenbank klein bleibt.
  delete from private.rooms where updated_at < now() - interval '2 days';

  -- Nur Mitlaute und keine doppelten Buchstaben, so entstehen keine Wörter.
  for i in 1..50 loop
    select string_agg(letter, '') into v_code from (
      select letter from regexp_split_to_table('BCDFGHJKLMNPQRTVWXYZ', '') as letter
      order by random() limit 4
    ) as letters;
    insert into private.rooms (code, host_id, music_mode, music_user)
    values (v_code, v_me, p_music_mode, case when p_music_mode = 'fest' then v_me end)
    on conflict (code) do nothing
    returning id into v_room;
    exit when v_room is not null;
  end loop;
  if v_room is null then
    perform private.fail('try_again');
  end if;

  insert into private.players (room_id, user_id, name, color) values (v_room, v_me, v_name, 0);
  return jsonb_build_object('room_id', v_room, 'code', v_code);
end $$;

-- Beitreten oder nach einem Abbruch zurückkehren. Der alte Platz bleibt erhalten.
create function public.join_room(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.me();
  v_name text := private.clean_name(p_name);
  v_room private.rooms;
  v_player private.players;
  v_color smallint;
begin
  select * into v_room from private.rooms where code = upper(btrim(p_code)) for update;
  if not found then
    perform private.fail('room_not_found');
  end if;

  select * into v_player from private.players where room_id = v_room.id and user_id = v_me;
  if found and v_player.left_at is null then
    update private.players set last_seen = now() where room_id = v_room.id and user_id = v_me;
    return jsonb_build_object('room_id', v_room.id, 'code', v_room.code);
  end if;

  if (
    select count(*) from private.players where room_id = v_room.id and left_at is null
  ) >= 16 then
    perform private.fail('room_full');
  end if;
  if exists (
    select 1 from private.players
    where room_id = v_room.id and left_at is null and lower(name) = lower(v_name)
  ) then
    perform private.fail('name_taken');
  end if;

  if v_player.user_id is not null then
    update private.players
    set name = v_name, left_at = null, last_seen = now(),
        active_from = case when v_room.status = 'playing' then v_room.current_round + 1 else 1 end
    where room_id = v_room.id and user_id = v_me;
  else
    select min(c) into v_color from generate_series(0, 255) c
    where not exists (
      select 1 from private.players where room_id = v_room.id and color = c
    );
    insert into private.players (room_id, user_id, name, color, active_from)
    values (
      v_room.id, v_me, v_name, coalesce(v_color, 0),
      case when v_room.status = 'playing' then v_room.current_round + 1 else 1 end
    );
  end if;

  if v_room.status = 'playing' and not exists (
    select 1 from private.timeline_cards where room_id = v_room.id and user_id = v_me
  ) then
    perform private.deal_start_card(v_room.id, v_me);
  end if;
  perform private.touch(v_room.id);
  return jsonb_build_object('room_id', v_room.id, 'code', v_room.code);
end $$;

create function public.leave_room(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.me();
  v_room private.rooms := private.lock_room(p_room);
  v_round private.rounds;
  v_left integer;
begin
  update private.players set left_at = now() where room_id = p_room and user_id = v_me;
  select count(*) into v_left from private.players where room_id = p_room and left_at is null;
  if v_left = 0 then
    delete from private.rooms where id = p_room;
    return;
  end if;

  if v_room.host_id = v_me then
    update private.rooms set host_id = (
      select user_id from private.players where room_id = p_room and left_at is null
      order by private.is_online(p_room, user_id) desc, joined_at limit 1
    ) where id = p_room;
  end if;
  -- Ohne festes Musik-Handy legt reihum jemand anderes auf.
  if v_room.music_user = v_me then
    update private.rooms set music_mode = 'wechsel', music_user = null where id = p_room;
  end if;

  if v_room.status = 'playing' then
    select * into v_round from private.rounds
    where room_id = p_room and number = v_room.current_round;
    if v_left < 2 then
      perform private.finish_game(p_room);
    elsif v_round.dj_id = v_me and v_round.status = 'waiting' then
      perform private.restart_round(p_room);
    else
      perform private.close_if_due(p_room);
    end if;
  end if;
  perform private.touch(p_room);
end $$;

-- Nur Host, nicht während des Spiels.
create function public.update_settings(
  p_room uuid, p_rounds integer, p_seconds integer, p_music_mode text, p_music_user uuid default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room private.rooms := private.lock_room(p_room);
  v_user uuid := case when p_music_mode = 'fest' then coalesce(p_music_user, v_room.host_id) end;
begin
  if v_room.host_id <> private.me() then
    perform private.fail('host_only');
  end if;
  if v_room.status = 'playing' then
    perform private.fail('game_running');
  end if;
  if p_rounds is null or p_rounds not between 1 and 60
    or p_seconds is null or p_seconds not between 15 and 180
    or p_music_mode is null or p_music_mode not in ('wechsel', 'fest')
    or (v_user is not null and not exists (
      select 1 from private.players
      where room_id = p_room and user_id = v_user and left_at is null
    ))
  then
    perform private.fail('invalid_settings');
  end if;
  update private.rooms
  set rounds_total = p_rounds, guess_seconds = p_seconds,
      music_mode = p_music_mode, music_user = v_user
  where id = p_room;
  perform private.touch(p_room);
end $$;

-- Nur Host. Startet auch eine Revanche nach einem beendeten Spiel.
create function public.start_game(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room private.rooms := private.lock_room(p_room);
  v_needed integer;
  v_player uuid;
begin
  if v_room.host_id <> private.me() then
    perform private.fail('host_only');
  end if;
  if v_room.status = 'playing' then
    perform private.fail('game_running');
  end if;

  select count(*) + v_room.rounds_total into v_needed
  from private.players where room_id = p_room and left_at is null;
  if v_needed - v_room.rounds_total < 2 then
    perform private.fail('not_enough_players');
  end if;

  delete from private.rounds where room_id = p_room;
  delete from private.timeline_cards where room_id = p_room;
  -- Reichen die unbenutzten Songs nicht mehr, dürfen alte wiederkommen.
  if v_needed > (
    select count(*) from private.songs s
    where s.active
      and exists (select 1 from private.song_sources q where q.song_id = s.id)
      and not exists (
        select 1 from private.used_songs u where u.room_id = p_room and u.song_id = s.id
      )
  ) then
    delete from private.used_songs where room_id = p_room;
  end if;
  if v_needed > (
    select count(*) from private.songs s
    where s.active and exists (select 1 from private.song_sources q where q.song_id = s.id)
  ) then
    perform private.fail('not_enough_songs');
  end if;

  update private.players set active_from = 1 where room_id = p_room;
  update private.rooms set status = 'playing', current_round = 0 where id = p_room;
  for v_player in
    select user_id from private.players
    where room_id = p_room and left_at is null and user_id is distinct from v_room.music_user
  loop
    perform private.deal_start_card(p_room, v_player);
  end loop;
  perform private.open_round(p_room, 1);
  perform private.touch(p_room);
end $$;

-- Nur der DJ der laufenden Runde bekommt die Links zum Song.
create function public.get_dj_song(p_room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_room private.rooms := private.lock_room(p_room);
  v_links jsonb;
begin
  select jsonb_object_agg(q.service, q.url) into v_links
  from private.rounds r
  join private.round_secrets x on x.round_id = r.id
  join private.song_sources q on q.song_id = x.song_id
  where r.room_id = p_room and r.number = v_room.current_round
    and r.dj_id = private.me() and v_room.status = 'playing';
  if v_links is null then
    perform private.fail('dj_only');
  end if;
  return v_links;
end $$;

-- Nur DJ. Die Ratezeit läuft ab jetzt, plus 5 Sekunden für den Wechsel in die Musik-App.
create function public.start_round(p_room uuid, p_round integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room private.rooms := private.lock_room(p_room);
  v_round private.rounds;
begin
  select * into v_round from private.rounds
  where room_id = p_room and number = v_room.current_round;
  if v_room.status <> 'playing' or v_round.number is distinct from p_round then
    perform private.fail('round_over');
  end if;
  if v_round.dj_id <> private.me() then
    perform private.fail('dj_only');
  end if;
  if v_round.status <> 'waiting' then
    return;
  end if;
  update private.rounds
  set status = 'guessing', started_at = now(),
      ends_at = now() + make_interval(secs => v_room.guess_seconds + 5)
  where id = v_round.id;
  perform private.touch(p_room);
end $$;

-- Genau eine Antwort pro Runde, die erste zählt. Liefert true, wenn sie angenommen wurde.
create function public.submit_answer(p_room uuid, p_round integer, p_position integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.me();
  v_room private.rooms := private.lock_room(p_room);
  v_round private.rounds;
  v_cards integer;
  v_added integer;
begin
  select * into v_round from private.rounds
  where room_id = p_room and number = v_room.current_round;
  if v_room.status <> 'playing' or v_round.number is distinct from p_round
    or v_round.status = 'closed'
    or (v_round.status = 'guessing' and now() >= v_round.ends_at + interval '2 seconds')
  then
    perform private.fail('round_over');
  end if;
  if v_round.status = 'waiting' then
    perform private.fail('round_not_started');
  end if;
  if v_me not in (select private.guessers(v_round)) then
    perform private.fail('not_guessing');
  end if;
  select count(*) into v_cards from private.timeline_cards
  where room_id = p_room and user_id = v_me;
  if p_position is null or p_position not between 0 and v_cards then
    perform private.fail('invalid_position');
  end if;

  insert into private.answers (round_id, user_id, position)
  values (v_round.id, v_me, p_position) on conflict do nothing;
  get diagnostics v_added = row_count;
  if v_added = 0 then
    return false;
  end if;
  perform private.close_if_due(p_room);
  perform private.touch(p_room);
  return true;
end $$;

-- Darf jedes Handy im Raum anstoßen. Der Server prüft selbst, ob es so weit ist.
create function public.close_round(p_room uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_room private.rooms := private.lock_room(p_room);
  v_closed boolean := private.close_if_due(v_room.id);
begin
  if v_closed then
    perform private.touch(p_room);
  end if;
  return v_closed;
end $$;

-- Host oder DJ gehen nach der Auflösung weiter. Doppeltes Tippen überspringt nichts.
create function public.next_round(p_room uuid, p_round integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.me();
  v_room private.rooms := private.lock_room(p_room);
  v_round private.rounds;
begin
  if v_room.status <> 'playing' or v_room.current_round is distinct from p_round then
    return;
  end if;
  select * into v_round from private.rounds where room_id = p_room and number = p_round;
  if v_me not in (v_room.host_id, v_round.dj_id) then
    perform private.fail('host_only');
  end if;
  if v_round.status <> 'closed' then
    perform private.fail('round_running');
  end if;
  if p_round >= v_room.rounds_total then
    perform private.finish_game(p_room);
  else
    perform private.open_round(p_room, p_round + 1);
  end if;
  perform private.touch(p_room);
end $$;

-- Nur Host: Der DJ kommt nicht zurück oder der Link geht nicht.
create function public.skip_round(p_room uuid, p_round integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room private.rooms := private.lock_room(p_room);
begin
  if v_room.host_id <> private.me() then
    perform private.fail('host_only');
  end if;
  if v_room.status <> 'playing' or v_room.current_round is distinct from p_round
    or not exists (
      select 1 from private.rounds
      where room_id = p_room and number = p_round and status <> 'closed'
    )
  then
    return;
  end if;
  perform private.restart_round(p_room);
  perform private.touch(p_room);
end $$;

-- Ist der Host weg, übernimmt der am längsten anwesende Spieler, egal wer das meldet.
create function public.claim_host(p_room uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.me();
  v_room private.rooms := private.lock_room(p_room);
begin
  update private.players set last_seen = now() where room_id = p_room and user_id = v_me;
  if private.is_online(p_room, v_room.host_id) then
    return false;
  end if;
  update private.rooms set host_id = (
    select user_id from private.players
    where room_id = p_room and private.is_online(p_room, user_id)
    order by joined_at limit 1
  ) where id = p_room;
  perform private.touch(p_room);
  return true;
end $$;

-- „Ich bin noch da“. Beendet nebenbei abgelaufene Runden, damit nichts hängen bleibt.
create function public.heartbeat(p_room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.me();
  v_room private.rooms := private.lock_room(p_room);
begin
  update private.players set last_seen = now() where room_id = p_room and user_id = v_me;
  if private.close_if_due(p_room) then
    perform private.touch(p_room);
  end if;
  return (
    select jsonb_build_object('version', version, 'server_time', clock_timestamp())
    from private.rooms where id = p_room
  );
end $$;

-- Der ganze Raumstand, wie ihn der Aufrufer sehen darf. Song und Ergebnisse der
-- laufenden Runde sind erst nach der Auswertung dabei.
create function public.get_room_state(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := private.me();
  v_room private.rooms;
  v_round private.rounds;
  v_players jsonb;
  v_best bigint;
begin
  select * into v_room from private.rooms where id = p_room;
  if not found then
    perform private.fail('room_not_found');
  end if;
  if not exists (
    select 1 from private.players where room_id = p_room and user_id = v_me and left_at is null
  ) then
    perform private.fail('not_a_member');
  end if;
  select * into v_round from private.rounds
  where room_id = p_room and number = v_room.current_round;

  select jsonb_agg(to_jsonb(p) order by p.joined_at), max(p.cards) filter (where p.in_ranking)
  into v_players, v_best
  from (
    select p.user_id as id, p.name, p.color, p.joined_at,
      private.is_online(p_room, p.user_id) as online,
      p.user_id is distinct from v_room.music_user as in_ranking,
      (
        select count(*) from private.timeline_cards c
        where c.room_id = p_room and c.user_id = p.user_id
      ) as cards,
      exists (
        select 1 from private.answers a where a.round_id = v_round.id and a.user_id = p.user_id
      ) as answered,
      p.active_from <= greatest(v_room.current_round, 1) as active
    from private.players p
    where p.room_id = p_room and p.left_at is null
  ) p;

  return jsonb_build_object(
    'server_time', clock_timestamp(),
    'me', v_me,
    'room', jsonb_build_object(
      'id', v_room.id, 'code', v_room.code, 'status', v_room.status,
      'host_id', v_room.host_id, 'music_mode', v_room.music_mode,
      'music_user', v_room.music_user, 'rounds_total', v_room.rounds_total,
      'guess_seconds', v_room.guess_seconds, 'current_round', v_room.current_round,
      'version', v_room.version
    ),
    'players', v_players,
    'winners', case when v_room.status = 'finished' then (
      select jsonb_agg(p -> 'id') from jsonb_array_elements(v_players) p
      where (p ->> 'in_ranking')::boolean and (p ->> 'cards')::bigint = v_best
    ) end,
    'timeline', (
      select coalesce(jsonb_agg(
        jsonb_build_object('year', s.year, 'title', s.title, 'artist', s.artist, 'round', c.round_number)
        order by s.year, c.round_number, c.song_id
      ), '[]'::jsonb)
      from private.timeline_cards c join private.songs s on s.id = c.song_id
      where c.room_id = p_room and c.user_id = v_me
    ),
    'round', case when v_round.id is not null then jsonb_build_object(
      'number', v_round.number, 'dj_id', v_round.dj_id, 'status', v_round.status,
      'started_at', v_round.started_at, 'ends_at', v_round.ends_at,
      'my_position', (
        select a.position from private.answers a
        where a.round_id = v_round.id and a.user_id = v_me
      ),
      'song', case when v_round.status = 'closed' then (
        select jsonb_build_object('year', s.year, 'title', s.title, 'artist', s.artist)
        from private.round_secrets x join private.songs s on s.id = x.song_id
        where x.round_id = v_round.id
      ) end,
      'results', case when v_round.status = 'closed' then (
        select coalesce(jsonb_object_agg(a.user_id, a.correct), '{}'::jsonb)
        from private.answers a where a.round_id = v_round.id
      ) end
    ) end
  );
end $$;

-- ---------------------------------------------------------------------------
-- Rechte
-- ---------------------------------------------------------------------------

revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

revoke all on function
  public.server_time(),
  public.create_room(text, text),
  public.join_room(text, text),
  public.leave_room(uuid),
  public.update_settings(uuid, integer, integer, text, uuid),
  public.start_game(uuid),
  public.get_dj_song(uuid),
  public.start_round(uuid, integer),
  public.submit_answer(uuid, integer, integer),
  public.close_round(uuid),
  public.next_round(uuid, integer),
  public.skip_round(uuid, integer),
  public.claim_host(uuid),
  public.heartbeat(uuid),
  public.get_room_state(uuid)
from public, anon;

grant execute on function
  public.server_time(),
  public.create_room(text, text),
  public.join_room(text, text),
  public.leave_room(uuid),
  public.update_settings(uuid, integer, integer, text, uuid),
  public.start_game(uuid),
  public.get_dj_song(uuid),
  public.start_round(uuid, integer),
  public.submit_answer(uuid, integer, integer),
  public.close_round(uuid),
  public.next_round(uuid, integer),
  public.skip_round(uuid, integer),
  public.claim_host(uuid),
  public.heartbeat(uuid),
  public.get_room_state(uuid)
to authenticated;

-- ---------------------------------------------------------------------------
-- Live-Nachrichten: Nur wer im Raum ist, darf dessen Kanal hören. Senden darf
-- kein Handy, das macht nur der Server.
-- ---------------------------------------------------------------------------

create function private.can_listen(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.players
    where user_id = auth.uid() and left_at is null and 'room:' || room_id = p_topic
  );
$$;
revoke all on function private.can_listen(text) from public, anon;
grant execute on function private.can_listen(text) to authenticated;

create policy "Mitspieler hören ihren Raum"
on realtime.messages for select to authenticated
using (extension = 'broadcast' and private.can_listen((select realtime.topic())));
