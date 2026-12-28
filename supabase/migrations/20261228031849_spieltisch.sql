-- Spieltisch: Ein Tablet liegt in der Mitte, ein Handy spielt die Musik. Reihum ordnet
-- immer die Person ein, die dran ist. Dazu für beide Spielarten ein zweites Spielende:
-- Es gewinnt, wer zuerst eine bestimmte Zahl an Karten hat.

alter table private.rooms
  -- "handys": jeder am eigenen Handy, "tisch": alle an einem Tablet
  add column kind text not null default 'handys' check (kind in ('handys', 'tisch')),
  -- Gesetzt: Wer zuerst so viele Karten hat, gewinnt. Leer: feste Rundenzahl.
  add column target_cards integer check (target_cards between 3 and 30),
  -- Wer beginnt, wird bei jedem Spiel ausgelost.
  add column first_seat smallint not null default 0;

-- Am Spieltisch darf das Musik-Handy fehlen, bis es sich verbindet.
alter table private.rooms drop constraint rooms_check;
alter table private.rooms add constraint rooms_music_user_check
  check (kind = 'tisch' or music_mode = 'wechsel' or music_user is not null);

-- Plätze am Tisch sind Spieler ohne eigenes Gerät. Tablet und Musik-Handy haben keinen Platz.
alter table private.players add column seat smallint;
create unique index players_seat on private.players (room_id, seat) where seat is not null;

-- Am Tisch: wer in dieser Runde einordnet. Jede "Runde" ist dort ein Zug.
alter table private.rounds add column turn_id uuid;

-- ---------------------------------------------------------------------------
-- Interne Helfer
-- ---------------------------------------------------------------------------

create function private.insert_room(p_kind text, p_music_mode text, p_music_user uuid)
returns private.rooms
language plpgsql set search_path = '' as $$
declare
  v_room private.rooms;
  v_code text;
begin
  -- Alte Räume aufräumen, damit die kostenlose Datenbank klein bleibt.
  delete from private.rooms where updated_at < now() - interval '2 days';

  -- Nur Mitlaute und keine doppelten Buchstaben, so entstehen keine Wörter.
  for i in 1..50 loop
    select string_agg(letter, '') into v_code from (
      select letter from regexp_split_to_table('BCDFGHJKLMNPQRTVWXYZ', '') as letter
      order by random() limit 4
    ) as letters;
    insert into private.rooms (code, host_id, kind, music_mode, music_user)
    values (v_code, private.me(), p_kind, p_music_mode, p_music_user)
    on conflict (code) do nothing
    returning * into v_room;
    exit when v_room.id is not null;
  end loop;
  if v_room.id is null then
    perform private.fail('try_again');
  end if;
  return v_room;
end $$;

create function private.seat_count(p_room uuid) returns integer
language sql stable set search_path = '' as $$
  select count(*)::integer from private.players where room_id = p_room and seat is not null;
$$;

-- Am Tisch geht es reihum, im Uhrzeigersinn.
create function private.turn_player(p_room private.rooms, p_number integer) returns uuid
language sql stable set search_path = '' as $$
  select p.user_id from private.players p
  where p.room_id = p_room.id and p_room.kind = 'tisch'
    and p.seat = (p_room.first_seat + p_number - 1) % private.seat_count(p_room.id);
$$;

-- Ist das Spiel nach dieser ausgewerteten Runde entschieden?
create function private.is_decided(p_room private.rooms, p_number integer) returns boolean
language sql stable set search_path = '' as $$
  select case
    when p_room.target_cards is not null then exists (
      select 1 from private.timeline_cards c
      join private.players p on p.room_id = c.room_id and p.user_id = c.user_id
      where c.room_id = p_room.id and p.left_at is null
      group by c.user_id having count(*) >= p_room.target_cards
    )
    when p_room.kind = 'tisch' then
      p_number >= p_room.rounds_total * private.seat_count(p_room.id)
    else p_number >= p_room.rounds_total
  end;
$$;

-- Räumt das letzte Spiel weg und prüft, ob genug Songs da sind.
create function private.prepare_songs(p_room uuid, p_needed integer) returns void
language plpgsql set search_path = '' as $$
begin
  delete from private.rounds where room_id = p_room;
  delete from private.timeline_cards where room_id = p_room;
  -- Reichen die unbenutzten Songs nicht mehr, dürfen alte wiederkommen.
  if p_needed > (
    select count(*) from private.songs s
    where s.active
      and exists (select 1 from private.song_sources q where q.song_id = s.id)
      and not exists (
        select 1 from private.used_songs u where u.room_id = p_room and u.song_id = s.id
      )
  ) then
    delete from private.used_songs where room_id = p_room;
  end if;
  if p_needed > (
    select count(*) from private.songs s
    where s.active and exists (select 1 from private.song_sources q where q.song_id = s.id)
  ) then
    perform private.fail('not_enough_songs');
  end if;
end $$;

-- Wer in dieser Runde rät. Am Tisch nur, wer dran ist. Sonst alle außer dem DJ,
-- Nachzügler erst ab ihrer ersten Runde.
create or replace function private.guessers(p_round private.rounds) returns setof uuid
language sql stable set search_path = '' as $$
  select p.user_id from private.players p
  where p.room_id = p_round.room_id and p.left_at is null
    and case
      when p_round.turn_id is not null then p.user_id = p_round.turn_id
      else p.user_id <> p_round.dj_id and p.active_from <= p_round.number
    end;
$$;

create or replace function private.open_round(p_room uuid, p_number integer) returns void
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
  insert into private.rounds (room_id, number, dj_id, turn_id)
  values (p_room, p_number, private.pick_dj(v_room, null), private.turn_player(v_room, p_number))
  returning id into v_round;
  insert into private.round_secrets (round_id, song_id) values (v_round, v_song);
  update private.rooms set current_round = p_number where id = p_room;
end $$;

revoke all on function
  private.insert_room(text, text, uuid),
  private.seat_count(uuid),
  private.turn_player(private.rooms, integer),
  private.is_decided(private.rooms, integer),
  private.prepare_songs(uuid, integer)
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Spieltisch
-- ---------------------------------------------------------------------------

-- Das Tablet öffnet den Tisch. Die Namen kommen erst beim Start dazu.
create function public.create_table() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_room private.rooms := private.insert_room('tisch', 'fest', null);
begin
  insert into private.players (room_id, user_id, name, color)
  values (v_room.id, private.me(), 'Spieltisch', 0);
  return jsonb_build_object('room_id', v_room.id, 'code', v_room.code);
end $$;

-- Verbindet ein Handy als Musik-Handy. Das zuletzt verbundene gilt, so lässt es sich
-- auch mitten im Spiel austauschen.
create function public.join_table(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.me();
  v_room private.rooms;
begin
  select * into v_room from private.rooms where code = upper(btrim(p_code)) for update;
  if not found then
    perform private.fail('room_not_found');
  end if;
  if v_room.kind <> 'tisch' then
    perform private.fail('not_a_table');
  end if;
  if v_room.host_id = v_me then
    perform private.fail('same_device');
  end if;

  update private.players set left_at = now()
  where room_id = v_room.id and user_id = v_room.music_user and user_id <> v_me;
  insert into private.players (room_id, user_id, name, color)
  values (v_room.id, v_me, 'Musik-Handy', 0)
  on conflict (room_id, user_id) do update set left_at = null, last_seen = now();
  update private.rooms set music_user = v_me where id = v_room.id;
  update private.rounds set dj_id = v_me
  where room_id = v_room.id and number = v_room.current_round;
  perform private.touch(v_room.id);
  return jsonb_build_object('room_id', v_room.id, 'code', v_room.code);
end $$;

-- Nur das Tablet. Legt die Plätze in Sitzreihenfolge an und startet, auch zur Revanche.
create function public.start_table(
  p_room uuid, p_names text[], p_rounds integer, p_seconds integer, p_target integer default null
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
  then
    perform private.fail('invalid_settings');
  end if;
  if v_room.music_user is null then
    perform private.fail('no_music_phone');
  end if;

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

-- ---------------------------------------------------------------------------
-- Vorhandene Funktionen, erweitert um Tisch und Kartenziel
-- ---------------------------------------------------------------------------

create or replace function public.create_room(p_name text, p_music_mode text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.me();
  v_name text := private.clean_name(p_name);
  v_room private.rooms;
begin
  if p_music_mode is null or p_music_mode not in ('wechsel', 'fest') then
    perform private.fail('invalid_settings');
  end if;
  v_room := private.insert_room(
    'handys', p_music_mode, case when p_music_mode = 'fest' then v_me end
  );
  insert into private.players (room_id, user_id, name, color) values (v_room.id, v_me, v_name, 0);
  return jsonb_build_object('room_id', v_room.id, 'code', v_room.code);
end $$;

-- Beitreten oder nach einem Abbruch zurückkehren. Der alte Platz bleibt erhalten.
create or replace function public.join_room(p_code text, p_name text) returns jsonb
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
  if v_room.kind = 'tisch' then
    perform private.fail('is_table');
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

create or replace function public.leave_room(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.me();
  v_room private.rooms := private.lock_room(p_room);
  v_round private.rounds;
  v_left integer;
begin
  if v_room.kind = 'tisch' then
    -- Ohne Tablet gibt es keinen Tisch. Ohne Musik-Handy wartet er auf ein neues.
    perform private.touch(p_room);
    if v_me = v_room.host_id then
      delete from private.rooms where id = p_room;
    else
      update private.players set left_at = now() where room_id = p_room and user_id = v_me;
      update private.rooms set music_user = null where id = p_room and music_user = v_me;
    end if;
    return;
  end if;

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

-- Nur Host, nicht während des Spiels. Mit Ersatz statt "or replace", weil das Kartenziel
-- dazukommt. Ältere App-Fassungen dürfen es weglassen.
drop function public.update_settings(uuid, integer, integer, text, uuid);
create function public.update_settings(
  p_room uuid, p_rounds integer, p_seconds integer, p_music_mode text,
  p_music_user uuid default null, p_target integer default null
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
  then
    perform private.fail('invalid_settings');
  end if;
  update private.rooms
  set rounds_total = p_rounds, guess_seconds = p_seconds, target_cards = p_target,
      music_mode = p_music_mode, music_user = v_user
  where id = p_room;
  perform private.touch(p_room);
end $$;

-- Nur Host. Startet auch eine Revanche nach einem beendeten Spiel.
create or replace function public.start_game(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room private.rooms := private.lock_room(p_room);
  v_players integer;
  v_player uuid;
begin
  if v_room.host_id <> private.me() then
    perform private.fail('host_only');
  end if;
  if v_room.status = 'playing' then
    perform private.fail('game_running');
  end if;
  if v_room.kind <> 'handys' then
    perform private.fail('invalid_settings');
  end if;
  select count(*) into v_players
  from private.players where room_id = p_room and left_at is null;
  if v_players < 2 then
    perform private.fail('not_enough_players');
  end if;

  perform private.prepare_songs(p_room, v_players + coalesce(v_room.target_cards, v_room.rounds_total));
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
  if private.is_decided(v_room, p_round) then
    perform private.finish_game(p_room);
  elsif v_room.kind = 'tisch' and v_room.music_user is null then
    perform private.fail('no_music_phone');
  else
    perform private.open_round(p_room, p_round + 1);
  end if;
  perform private.touch(p_room);
end $$;

-- Nur Host: Der DJ kommt nicht zurück oder das Video geht nicht.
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
  perform private.touch(p_room);
end $$;

-- Ist der Host weg, übernimmt der am längsten anwesende Spieler, egal wer das meldet.
-- Den Spieltisch kann kein Handy übernehmen.
create or replace function public.claim_host(p_room uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.me();
  v_room private.rooms := private.lock_room(p_room);
begin
  update private.players set last_seen = now() where room_id = p_room and user_id = v_me;
  if v_room.kind = 'tisch' or private.is_online(p_room, v_room.host_id) then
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

create function private.timeline_of(p_room uuid, p_user uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(
    jsonb_build_object('year', s.year, 'title', s.title, 'artist', s.artist, 'round', c.round_number)
    order by s.year, c.round_number, c.song_id
  ), '[]'::jsonb)
  from private.timeline_cards c join private.songs s on s.id = c.song_id
  where c.room_id = p_room and c.user_id = p_user;
$$;
revoke all on function private.timeline_of(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Rechte
-- ---------------------------------------------------------------------------

revoke all on function
  public.create_table(),
  public.join_table(text),
  public.start_table(uuid, text[], integer, integer, integer),
  public.update_settings(uuid, integer, integer, text, uuid, integer)
from public, anon;

grant execute on function
  public.create_table(),
  public.join_table(text),
  public.start_table(uuid, text[], integer, integer, integer),
  public.update_settings(uuid, integer, integer, text, uuid, integer)
to authenticated;
