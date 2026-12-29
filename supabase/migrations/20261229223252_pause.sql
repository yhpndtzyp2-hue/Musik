-- Pause: Jeder im Raum kann das Spiel anhalten und weiterlaufen lassen. So lange läuft
-- keine Zeit, und nichts wird ausgewertet.
-- Gesperrte Videos: Was sich nicht abspielen lässt, wird gemerkt und nicht mehr gezogen.
-- Der Besitzer kann alle Videos auf seinem eigenen Gerät durchprüfen lassen.

alter table private.rooms
  -- Gesetzt: Seit wann und von wem das Spiel angehalten ist.
  add column paused_at timestamptz,
  add column paused_by uuid;

-- Ergebnis der Prüfung je Video. Bekommt ein Song ein anderes Video, gilt es als ungeprüft.
create table private.song_checks (
  song_id uuid not null references private.songs on delete cascade,
  url text not null,
  -- Leer: Das Video läuft. Sonst die Fehlernummer des YouTube-Players, 0: startet nicht.
  error integer,
  -- Zweiter Versuch über die normale statt der datensparsamen YouTube-Adresse
  plain_ok boolean,
  checked_at timestamptz not null default now(),
  primary key (song_id, url)
);
alter table private.song_checks enable row level security;

-- Songs, die gezogen werden dürfen: eingeschaltet und mit einem Video, das nicht gesperrt ist.
create view private.playable_songs with (security_invoker = true) as
  select s.id from private.songs s
  where s.active and exists (
    select 1 from private.song_sources q
    left join private.song_checks k on k.song_id = q.song_id and k.url = q.url
    where q.song_id = s.id and k.error is null
  );

create function private.save_check(p_song uuid, p_url text, p_error integer, p_plain_ok boolean)
returns void
language sql set search_path = '' as $$
  insert into private.song_checks (song_id, url, error, plain_ok)
  values (p_song, p_url, p_error, p_plain_ok)
  on conflict (song_id, url) do update
  set error = excluded.error, plain_ok = excluded.plain_ok, checked_at = now();
$$;

revoke all on private.song_checks, private.playable_songs from public, anon, authenticated;
revoke all on function private.save_check(uuid, text, integer, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Pause
-- ---------------------------------------------------------------------------

create function public.pause_game(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room private.rooms := private.lock_room(p_room);
begin
  if v_room.status <> 'playing' or v_room.paused_at is not null then
    return;
  end if;
  -- War die Zeit gerade um, wird erst noch ausgewertet.
  perform private.close_if_due(p_room);
  update private.rooms set paused_at = now(), paused_by = private.me() where id = p_room;
  perform private.touch(p_room);
end $$;

-- Weiter geht es mit genau der Restzeit, die beim Anhalten übrig war.
create function public.resume_game(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room private.rooms := private.lock_room(p_room);
  v_pause interval := now() - v_room.paused_at;
begin
  if v_room.paused_at is null then
    return;
  end if;
  if v_room.kind = 'tisch' and v_room.music_user is null then
    perform private.fail('no_music_phone');
  end if;
  update private.rounds set started_at = started_at + v_pause, ends_at = ends_at + v_pause
  where room_id = p_room and number = v_room.current_round and status = 'guessing';
  -- In einer langen Pause schlafen Handys ein. Niemand soll deshalb gleich als weg gelten.
  update private.players set last_seen = now() where room_id = p_room and left_at is null;
  update private.rooms set paused_at = null, paused_by = null where id = p_room;
  perform private.touch(p_room);
end $$;

-- ---------------------------------------------------------------------------
-- Videos prüfen, nur Besitzer
-- ---------------------------------------------------------------------------

-- Was noch zu prüfen ist. Titel und Jahr bleiben geheim, der Besitzer spielt ja mit.
create function public.song_check() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_owner();
  return (
    select jsonb_build_object(
      'total', count(*),
      'blocked', count(*) filter (where k.error is not null),
      'open', coalesce(
        jsonb_agg(jsonb_build_object('id', q.song_id, 'url', q.url) order by q.song_id)
          filter (where k.song_id is null), '[]'::jsonb
      ),
      'retry', coalesce(
        jsonb_agg(jsonb_build_object('id', q.song_id, 'url', q.url, 'error', k.error) order by q.song_id)
          filter (where k.error is not null and k.plain_ok is null), '[]'::jsonb
      )
    )
    from private.song_sources q
    join private.songs s on s.id = q.song_id and s.active
    left join private.song_checks k on k.song_id = q.song_id and k.url = q.url
    where q.service = 'youtube'
  );
end $$;

-- Hat der Song inzwischen ein anderes Video, zählt das Ergebnis nicht mehr.
create function public.report_song(
  p_song uuid, p_url text, p_error integer, p_plain_ok boolean default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  if exists (
    select 1 from private.song_sources
    where song_id = p_song and service = 'youtube' and url = p_url
  ) then
    perform private.save_check(p_song, p_url, p_error, p_plain_ok);
  end if;
end $$;

-- Danach gelten die gesperrten oder gleich alle Videos wieder als ungeprüft.
create function public.recheck_songs(p_only_blocked boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  delete from private.song_checks where error is not null or p_only_blocked is not true;
end $$;

-- ---------------------------------------------------------------------------
-- Vorhandene Funktionen, erweitert um Pause und gesperrte Videos
-- ---------------------------------------------------------------------------

create or replace function private.finish_game(p_room uuid) returns void
language sql set search_path = '' as $$
  update private.rooms set status = 'finished', paused_at = null, paused_by = null
  where id = p_room;
$$;

-- Zieht einen Song, der in diesem Raum noch nicht vorkam. Null, wenn keiner übrig ist.
create or replace function private.draw_song(p_room uuid) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_song uuid;
begin
  select s.id into v_song from private.playable_songs s
  where not exists (
    select 1 from private.used_songs u where u.room_id = p_room and u.song_id = s.id
  )
  order by random() limit 1;
  if v_song is not null then
    insert into private.used_songs (room_id, song_id) values (p_room, v_song);
  end if;
  return v_song;
end $$;

-- Räumt das letzte Spiel weg und prüft, ob genug Songs da sind.
create or replace function private.prepare_songs(p_room uuid, p_needed integer) returns void
language plpgsql set search_path = '' as $$
begin
  delete from private.rounds where room_id = p_room;
  delete from private.timeline_cards where room_id = p_room;
  -- Reichen die unbenutzten Songs nicht mehr, dürfen alte wiederkommen.
  if p_needed > (
    select count(*) from private.playable_songs s
    where not exists (
      select 1 from private.used_songs u where u.room_id = p_room and u.song_id = s.id
    )
  ) then
    delete from private.used_songs where room_id = p_room;
  end if;
  if p_needed > (select count(*) from private.playable_songs) then
    perform private.fail('not_enough_songs');
  end if;
end $$;

-- Wertet die Runde aus, wenn alle geantwortet haben oder die Zeit um ist, aber nicht in
-- der Pause. Weitere Aufrufe ändern nichts. Liefert true, wenn gerade ausgewertet wurde.
create or replace function private.close_if_due(p_room uuid) returns boolean
language plpgsql set search_path = '' as $$
declare
  v_round private.rounds;
  v_song uuid;
  v_year integer;
begin
  select r.* into v_round from private.rounds r
  join private.rooms m on m.id = r.room_id and m.current_round = r.number
  where r.room_id = p_room and m.status = 'playing' and r.status = 'guessing'
    and m.paused_at is null;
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

-- Nur DJ. Die Ratezeit läuft, sobald die Musik wirklich spielt.
create or replace function public.start_round(p_room uuid, p_round integer) returns void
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
  if v_round.status <> 'waiting' or v_room.paused_at is not null then
    return;
  end if;
  update private.rounds
  set status = 'guessing', started_at = now(),
      ends_at = now() + make_interval(secs => v_room.guess_seconds)
  where id = v_round.id;
  perform private.touch(p_room);
end $$;

-- Nur DJ: Das Video läuft nicht oder passt nicht. Derselbe DJ bekommt einen anderen Song,
-- schon abgegebene Antworten dieser Runde verfallen. Mit Fehlernummer kommt ein gesperrtes
-- Video nie wieder dran. Mit Ersatz statt "or replace", weil die Angaben dazu neu sind.
-- Ältere App-Fassungen dürfen sie weglassen.
drop function public.replace_song(uuid, integer);
create function public.replace_song(
  p_room uuid, p_round integer, p_error integer default null, p_url text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room private.rooms := private.lock_room(p_room);
  v_round private.rounds;
  v_source private.song_sources;
  v_song uuid;
begin
  select * into v_round from private.rounds
  where room_id = p_room and number = v_room.current_round;
  if v_room.status <> 'playing' or v_round.number is distinct from p_round
    or v_round.status = 'closed'
  then
    perform private.fail('round_over');
  end if;
  if v_round.dj_id <> private.me() then
    perform private.fail('dj_only');
  end if;

  select q.* into v_source from private.song_sources q
  join private.round_secrets x on x.song_id = q.song_id
  where x.round_id = v_round.id and q.service = 'youtube';
  -- Die Meldung gehört zu einem Video, das inzwischen schon ausgetauscht ist.
  if p_url <> v_source.url then
    return;
  end if;
  update private.song_sources set problems = problems + 1
  where song_id = v_source.song_id and service = 'youtube';
  -- 100: Video gelöscht. 101 und 150: Der Rechteinhaber erlaubt es hier nicht.
  if p_error in (100, 101, 150) then
    perform private.save_check(v_source.song_id, v_source.url, p_error, null);
  end if;

  v_song := private.draw_song(p_room);
  if v_song is null then
    perform private.finish_game(p_room);
  else
    delete from private.answers where round_id = v_round.id;
    update private.round_secrets set song_id = v_song where round_id = v_round.id;
    update private.rounds set status = 'waiting', started_at = null, ends_at = null
    where id = v_round.id;
  end if;
  perform private.touch(p_room);
end $$;

-- Genau eine Antwort pro Runde, die erste zählt. Liefert true, wenn sie angenommen wurde.
-- Am Tisch antwortet das Tablet für die Person, die dran ist.
create or replace function public.submit_answer(p_room uuid, p_round integer, p_position integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_player uuid := private.me();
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
  if v_room.paused_at is not null then
    perform private.fail('paused');
  end if;
  if v_round.status = 'waiting' then
    perform private.fail('round_not_started');
  end if;
  if v_round.turn_id is not null and v_player = v_room.host_id then
    v_player := v_round.turn_id;
  end if;
  if v_player not in (select private.guessers(v_round)) then
    perform private.fail('not_guessing');
  end if;
  select count(*) into v_cards from private.timeline_cards
  where room_id = p_room and user_id = v_player;
  if p_position is null or p_position not between 0 and v_cards then
    perform private.fail('invalid_position');
  end if;

  insert into private.answers (round_id, user_id, position)
  values (v_round.id, v_player, p_position) on conflict do nothing;
  get diagnostics v_added = row_count;
  if v_added = 0 then
    return false;
  end if;
  perform private.close_if_due(p_room);
  perform private.touch(p_room);
  return true;
end $$;

-- Host oder DJ gehen nach der Auflösung weiter. Doppeltes Tippen überspringt nichts.
create or replace function public.next_round(p_room uuid, p_round integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.me();
  v_room private.rooms := private.lock_room(p_room);
  v_round private.rounds;
begin
  if v_room.status <> 'playing' or v_room.current_round is distinct from p_round
    or v_room.paused_at is not null
  then
    return;
  end if;
  select * into v_round from private.rounds where room_id = p_room and number = p_round;
  if v_me not in (v_room.host_id, v_round.dj_id) then
    perform private.fail('host_only');
  end if;
  if v_round.status <> 'closed' then
    perform private.fail('round_running');
  end if;
  if private.is_decided(v_room, p_round) then
    perform private.finish_game(p_room);
  elsif v_room.kind = 'tisch' and v_room.music_user is null then
    perform private.fail('no_music_phone');
  else
    perform private.open_round(p_room, p_round + 1);
  end if;
  perform private.touch(p_room);
end $$;

-- Nur Host: Der DJ kommt nicht zurück oder das Video geht nicht. Beendet auch eine Pause.
create or replace function public.skip_round(p_room uuid, p_round integer) returns void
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
  if v_room.kind = 'tisch' and v_room.music_user is null then
    perform private.fail('no_music_phone');
  end if;
  perform private.restart_round(p_room);
  update private.rooms set paused_at = null, paused_by = null where id = p_room;
  perform private.touch(p_room);
end $$;

-- Ist der Host weg, übernimmt der am längsten anwesende Spieler, egal wer das meldet.
-- Den Spieltisch kann kein Handy übernehmen, und in der Pause bleibt alles, wie es ist.
create or replace function public.claim_host(p_room uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.me();
  v_room private.rooms := private.lock_room(p_room);
begin
  update private.players set last_seen = now() where room_id = p_room and user_id = v_me;
  if v_room.kind = 'tisch' or v_room.paused_at is not null
    or private.is_online(p_room, v_room.host_id)
  then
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
  public.pause_game(uuid),
  public.resume_game(uuid),
  public.song_check(),
  public.report_song(uuid, text, integer, boolean),
  public.recheck_songs(boolean),
  public.replace_song(uuid, integer, integer, text)
from public, anon;

grant execute on function
  public.pause_game(uuid),
  public.resume_game(uuid),
  public.song_check(),
  public.report_song(uuid, text, integer, boolean),
  public.recheck_songs(boolean),
  public.replace_song(uuid, integer, integer, text)
to authenticated;
