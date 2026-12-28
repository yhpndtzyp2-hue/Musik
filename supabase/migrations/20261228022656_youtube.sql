-- YouTube als Musikquelle: Der Song läuft im sichtbaren YouTube-Player auf dem Handy des DJs.

alter table private.song_sources drop constraint song_sources_service_check;
alter table private.song_sources drop constraint song_sources_check;
alter table private.song_sources add constraint song_sources_service_check
  check (service in ('youtube', 'spotify', 'apple'));
-- Die Startzeit im Link ist erlaubt, damit lange Vorspänne übersprungen werden können.
alter table private.song_sources add constraint song_sources_check check (
  (service = 'youtube' and url ~ '^https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}(&t=[0-9]{1,3}s)?$')
  or (service = 'spotify' and url like 'https://open.spotify.com/track/%')
  or (service = 'apple' and url like 'https://music.apple.com/%')
);
-- Wie oft ein DJ gemeldet hat, dass der Song nicht läuft. Nur zum Nachsehen.
alter table private.song_sources add column problems integer not null default 0;

-- Nur DJ. Die Ratezeit läuft, sobald die Musik wirklich spielt. Der Zuschlag für den
-- Wechsel in eine andere App entfällt, weil der Player in unserer App steckt.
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
  if v_round.status <> 'waiting' then
    return;
  end if;
  update private.rounds
  set status = 'guessing', started_at = now(),
      ends_at = now() + make_interval(secs => v_room.guess_seconds)
  where id = v_round.id;
  perform private.touch(p_room);
end $$;

-- Nur DJ: Das Video läuft nicht oder passt nicht. Derselbe DJ bekommt einen anderen Song,
-- schon abgegebene Antworten dieser Runde verfallen.
create function public.replace_song(p_room uuid, p_round integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_room private.rooms := private.lock_room(p_room);
  v_round private.rounds;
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

  update private.song_sources set problems = problems + 1
  where service = 'youtube'
    and song_id = (select song_id from private.round_secrets where round_id = v_round.id);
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

revoke all on function public.replace_song(uuid, integer) from public, anon;
grant execute on function public.replace_song(uuid, integer) to authenticated;
