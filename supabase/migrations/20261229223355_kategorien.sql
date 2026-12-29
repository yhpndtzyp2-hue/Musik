-- Musikrichtungen: Vor dem Spiel wählt der Host, welche Musik läuft. Voreingestellt ist die
-- bunte Mischung. Für eine neue Richtung reichen eine Zeile in private.categories und Songs.

create table private.categories (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  title text not null check (title <> ''),
  position smallint not null unique
);
alter table private.categories enable row level security;

insert into private.categories (id, title, position) values
  ('mix', 'Bunt gemischt', 1),
  ('deutschrap', 'Deutschrap', 2),
  ('hiphop', 'Hip-Hop und Rap auf Englisch', 3);

-- Ein Song darf zu mehreren Richtungen gehören, ein Raum darf mehrere spielen.
alter table private.songs
  add column categories text[] not null default '{mix}' check (cardinality(categories) > 0);
alter table private.rooms
  add column categories text[] not null default '{mix}' check (cardinality(categories) > 0);

-- Wann der Song in diesem Raum zuletzt dran war
alter table private.used_songs add column used_at timestamptz not null default clock_timestamp();

-- Songs, die gezogen werden dürfen: eingeschaltet und mit einem Video, das nicht gesperrt ist.
create or replace view private.playable_songs with (security_invoker = true) as
  select s.id, s.year, s.categories from private.songs s
  where s.active and exists (
    select 1 from private.song_sources q
    left join private.song_checks k on k.song_id = q.song_id and k.url = q.url
    where q.song_id = s.id and k.error is null
  );

-- Gibt es alle diese Musikrichtungen? Eine leere Auswahl gilt nicht.
create function private.are_categories(p_categories text[]) returns boolean
language sql stable set search_path = '' as $$
  select cardinality(p_categories) between 1 and (select count(*) from private.categories)
    and not exists (
      select 1 from unnest(p_categories) k
      where not exists (select 1 from private.categories c where c.id = k)
    );
$$;

-- Die Auswahl für die App, mit Zahl und Jahren der Songs, die es dazu wirklich gibt.
create function private.category_list(p_chosen text[]) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_agg(jsonb_build_object(
    'id', c.id, 'title', c.title, 'songs', x.songs, 'from', x.first_year, 'to', x.last_year,
    'chosen', c.id = any(p_chosen)
  ) order by c.position)
  from private.categories c
  cross join lateral (
    select count(*) as songs, min(p.year) as first_year, max(p.year) as last_year
    from private.playable_songs p where c.id = any(p.categories)
  ) x
  where x.songs > 0;
$$;

revoke all on private.categories, private.playable_songs from public, anon, authenticated;
revoke all on function
  private.are_categories(text[]),
  private.category_list(text[])
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Vorhandene Funktionen, erweitert um die Musikrichtungen
-- ---------------------------------------------------------------------------

-- Zieht einen Song aus den gewählten Richtungen: zuerst, was in diesem Raum noch nicht lief,
-- danach, was am längsten her ist. Was gerade in einer Reihe liegt, kommt nicht noch mal.
-- Null, wenn keiner übrig ist.
create or replace function private.draw_song(p_room uuid) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_song uuid;
begin
  select s.id into v_song from private.rooms r
  join private.playable_songs s on s.categories && r.categories
  left join private.used_songs u on u.room_id = r.id and u.song_id = s.id
  where r.id = p_room and not exists (
    select 1 from private.timeline_cards c where c.room_id = r.id and c.song_id = s.id
  )
  order by u.used_at nulls first, random() limit 1;
  if v_song is not null then
    insert into private.used_songs (room_id, song_id) values (p_room, v_song)
    on conflict (room_id, song_id) do update set used_at = excluded.used_at;
  end if;
  return v_song;
end $$;

-- Räumt das letzte Spiel weg und prüft, ob genug Songs da sind.
create or replace function private.prepare_songs(p_room uuid, p_needed integer) returns void
language plpgsql set search_path = '' as $$
begin
  delete from private.rounds where room_id = p_room;
  delete from private.timeline_cards where room_id = p_room;
  if p_needed > (
    select count(*) from private.rooms r
    join private.playable_songs s on s.categories && r.categories
    where r.id = p_room
  ) then
    perform private.fail('not_enough_songs');
  end if;
end $$;

-- Nur Host, nicht während des Spiels. Mit Ersatz statt "or replace", weil die Musikrichtungen
-- dazukommen. Ältere App-Fassungen dürfen sie weglassen, dann bleibt die Auswahl, wie sie ist.
drop function public.update_settings(uuid, integer, integer, text, uuid, integer);
create function public.update_settings(
  p_room uuid, p_rounds integer, p_seconds integer, p_music_mode text,
  p_music_user uuid default null, p_target integer default null,
  p_categories text[] default null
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
  if v_room.kind <> 'handys'
    or p_rounds is null or p_rounds not between 1 and 60
    or p_seconds is null or p_seconds not between 15 and 180
    or p_target not between 3 and 30
    or p_music_mode is null or p_music_mode not in ('wechsel', 'fest')
    or (v_user is not null and not exists (
      select 1 from private.players
      where room_id = p_room and user_id = v_user and left_at is null
    ))
    or not private.are_categories(coalesce(p_categories, v_room.categories))
  then
    perform private.fail('invalid_settings');
  end if;
  update private.rooms
  set rounds_total = p_rounds, guess_seconds = p_seconds, target_cards = p_target,
      music_mode = p_music_mode, music_user = v_user,
      categories = coalesce(p_categories, categories)
  where id = p_room;
  perform private.touch(p_room);
end $$;

-- Nur das Tablet. Legt die Plätze in Sitzreihenfolge an und startet, auch zur Revanche.
drop function public.start_table(uuid, text[], integer, integer, integer);
create function public.start_table(
  p_room uuid, p_names text[], p_rounds integer, p_seconds integer, p_target integer default null,
  p_categories text[] default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room private.rooms := private.lock_room(p_room);
  v_count integer := coalesce(cardinality(p_names), 0);
  v_name text;
  v_player uuid;
begin
  if v_room.host_id <> private.me() then
    perform private.fail('host_only');
  end if;
  if v_room.status = 'playing' then
    perform private.fail('game_running');
  end if;
  if v_room.kind <> 'tisch'
    or v_count not between 2 and 8
    or p_rounds is null or p_rounds not between 1 and 60
    or p_seconds is null or p_seconds not between 15 and 180
    or p_target not between 3 and 30
    or not private.are_categories(coalesce(p_categories, v_room.categories))
  then
    perform private.fail('invalid_settings');
  end if;
  if v_room.music_user is null then
    perform private.fail('no_music_phone');
  end if;

  -- Zuerst, denn danach richtet sich, welche Songs zählen.
  update private.rooms set categories = coalesce(p_categories, categories) where id = p_room;
  perform private.prepare_songs(p_room, v_count + coalesce(p_target, p_rounds * v_count));
  delete from private.players where room_id = p_room and seat is not null;
  update private.rooms
  set status = 'playing', current_round = 0, rounds_total = p_rounds,
      guess_seconds = p_seconds, target_cards = p_target,
      first_seat = floor(random() * v_count)
  where id = p_room;

  for i in 1..v_count loop
    v_name := private.clean_name(p_names[i]);
    if exists (
      select 1 from private.players
      where room_id = p_room and seat is not null and lower(name) = lower(v_name)
    ) then
      perform private.fail('name_taken');
    end if;
    insert into private.players (room_id, user_id, name, color, seat)
    values (p_room, gen_random_uuid(), v_name, i - 1, i - 1) returning user_id into v_player;
    perform private.deal_start_card(p_room, v_player);
  end loop;
  perform private.open_round(p_room, 1);
  perform private.touch(p_room);
end $$;

-- Der ganze Raumstand, wie ihn der Aufrufer sehen darf. Song und Ergebnisse der
-- laufenden Runde sind erst nach der Auswertung dabei.
create or replace function public.get_room_state(p_room uuid) returns jsonb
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

  select jsonb_agg(to_jsonb(p) order by p.seat nulls first, p.joined_at),
    max(p.cards) filter (where p.in_ranking)
  into v_players, v_best
  from (
    select p.user_id as id, p.name, p.color, p.joined_at, p.seat,
      p.seat is not null or private.is_online(p_room, p.user_id) as online,
      case
        when v_room.kind = 'tisch' then p.seat is not null
        else p.user_id is distinct from v_room.music_user
      end as in_ranking,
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
      'id', v_room.id, 'code', v_room.code, 'kind', v_room.kind, 'status', v_room.status,
      'host_id', v_room.host_id, 'music_mode', v_room.music_mode,
      'music_user', v_room.music_user, 'rounds_total', v_room.rounds_total,
      'target_cards', v_room.target_cards,
      'guess_seconds', v_room.guess_seconds, 'current_round', v_room.current_round,
      'paused_at', v_room.paused_at, 'paused_by', v_room.paused_by,
      'version', v_room.version
    ),
    -- Während des Spiels lässt sich daran nichts ändern.
    'categories', case when v_room.status <> 'playing' then
      private.category_list(v_room.categories)
    end,
    'players', v_players,
    'winners', case when v_room.status = 'finished' then (
      select jsonb_agg(p -> 'id') from jsonb_array_elements(v_players) p
      where (p ->> 'in_ranking')::boolean and (p ->> 'cards')::bigint = v_best
    ) end,
    'timeline', private.timeline_of(p_room, v_me),
    -- Am Tisch liegen alle Reihen offen.
    'timelines', case when v_room.kind = 'tisch' then (
      select jsonb_object_agg(p.user_id, private.timeline_of(p_room, p.user_id))
      from private.players p where p.room_id = p_room and p.seat is not null
    ) end,
    'round', case when v_round.id is not null then jsonb_build_object(
      'number', v_round.number, 'dj_id', v_round.dj_id, 'turn_id', v_round.turn_id,
      'status', v_round.status,
      'started_at', v_round.started_at, 'ends_at', v_round.ends_at,
      'is_last', v_round.status = 'closed' and private.is_decided(v_room, v_round.number),
      'my_position', (
        select a.position from private.answers a
        where a.round_id = v_round.id and a.user_id = coalesce(v_round.turn_id, v_me)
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

revoke all on function
  public.update_settings(uuid, integer, integer, text, uuid, integer, text[]),
  public.start_table(uuid, text[], integer, integer, integer, text[])
from public, anon;

grant execute on function
  public.update_settings(uuid, integer, integer, text, uuid, integer, text[]),
  public.start_table(uuid, text[], integer, integer, integer, text[])
to authenticated;
