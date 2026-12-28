-- Zugang: Die Seite ist privat. Wer mitspielen will, fragt mit seinem Namen an, und der
-- Besitzer entscheidet über jedes Gerät einzeln. Er selbst meldet sich mit einem eigenen
-- Passwort an. Solange er keines festgelegt hat, steht die Tür für alle offen.

-- ---------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------

-- Genau eine Zeile
create table private.door (
  id boolean primary key default true check (id),
  -- Gesetzt: Die Tür ist zu.
  password_hash text,
  -- Einmal-Code, mit dem der Besitzer sein Passwort festlegt, siehe new_setup_code
  setup_hash text,
  setup_until timestamptz
);
insert into private.door default values;

-- Ein Eintrag je Gerät, denn die Anmeldung steckt im Browser.
create table private.access (
  user_id uuid primary key,
  name text not null check (char_length(name) between 1 and 16),
  status text not null default 'waiting' check (status in ('waiting', 'allowed', 'denied')),
  is_owner boolean not null default false,
  -- Letzter Besuch. Wer nicht rein darf: Zeitpunkt der Anfrage oder der Absage.
  last_seen timestamptz not null default now(),
  check (status = 'allowed' or not is_owner)
);

-- Fehlversuche, damit niemand Passwörter durchprobiert
create table private.wrong_passwords (
  user_id uuid not null,
  tried_at timestamptz not null default now()
);
create index wrong_passwords_tried_at on private.wrong_passwords (tried_at);

alter table private.door enable row level security;
alter table private.access enable row level security;
alter table private.wrong_passwords enable row level security;

-- ---------------------------------------------------------------------------
-- Interne Helfer
-- ---------------------------------------------------------------------------

create function private.caller() returns uuid
language plpgsql stable set search_path = '' as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    perform private.fail('not_signed_in');
  end if;
  return v_user;
end $$;

create function private.is_closed() returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from private.door where password_hash is not null);
$$;

create function private.has_access(p_user uuid) returns boolean
language sql stable set search_path = '' as $$
  select not private.is_closed() or exists (
    select 1 from private.access where user_id = p_user and status = 'allowed'
  );
$$;

-- Alle Spielfunktionen fragen hier, wer sie aufruft. Dadurch gilt die Tür für das ganze Spiel.
create or replace function private.me() returns uuid
language plpgsql stable set search_path = '' as $$
declare
  v_user uuid := private.caller();
begin
  if not private.has_access(v_user) then
    perform private.fail('no_access');
  end if;
  return v_user;
end $$;

create function private.require_owner() returns uuid
language plpgsql stable set search_path = '' as $$
declare
  v_me uuid := private.caller();
begin
  if not exists (select 1 from private.access where user_id = v_me and is_owner) then
    perform private.fail('owner_only');
  end if;
  return v_me;
end $$;

create function private.make_owner(p_user uuid) returns void
language sql set search_path = '' as $$
  insert into private.access (user_id, name, status, is_owner)
  values (p_user, 'Besitzer', 'allowed', true)
  on conflict (user_id) do update set status = 'allowed', is_owner = true, last_seen = now();
$$;

-- Prüft ein Passwort oder einen Einmal-Code und zählt Fehlversuche. Wer das aufruft, muss
-- vorher die Zeile in "door" sperren, sonst ließe sich die Grenze gleichzeitig umgehen.
create function private.matches(p_input text, p_hash text) returns boolean
language plpgsql set search_path = '' as $$
declare
  v_me uuid := private.caller();
begin
  delete from private.wrong_passwords where tried_at < now() - interval '1 hour';
  if (select count(*) from private.wrong_passwords where user_id = v_me) >= 10
    or (select count(*) from private.wrong_passwords) >= 100
  then
    perform private.fail('too_many_tries');
  end if;
  if p_hash = extensions.crypt(p_input, p_hash) then
    return true;
  end if;
  insert into private.wrong_passwords (user_id) values (v_me);
  return false;
end $$;

-- Nur von Hand in der Datenbank aufrufen, für die erste Einrichtung und wenn der Besitzer
-- sein Passwort vergessen hat. Der Code gilt einmal und höchstens drei Tage.
create function private.new_setup_code() returns text
language plpgsql set search_path = '' as $$
declare
  v_bytes bytea := extensions.gen_random_bytes(8);
  v_code text;
begin
  select string_agg(substr('BCDFGHJKLMNPQRTVWXYZ', 1 + get_byte(v_bytes, i) % 20, 1), '' order by i)
  into v_code from generate_series(0, 7) i;
  update private.door
  set setup_hash = extensions.crypt(v_code, extensions.gen_salt('bf', 10)),
      setup_until = now() + interval '3 days'
  where id;
  return left(v_code, 4) || '-' || right(v_code, 4);
end $$;

-- Nimmt jemanden aus einem Raum, egal ob er selbst geht oder seinen Zugang verliert.
create function private.remove_player(p_room uuid, p_user uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_room private.rooms;
  v_round private.rounds;
  v_left integer;
begin
  select * into v_room from private.rooms where id = p_room for update;
  if v_room.kind = 'tisch' then
    -- Ohne Tablet gibt es keinen Tisch. Ohne Musik-Handy wartet er auf ein neues.
    perform private.touch(p_room);
    if p_user = v_room.host_id then
      delete from private.rooms where id = p_room;
    else
      update private.players set left_at = now() where room_id = p_room and user_id = p_user;
      update private.rooms set music_user = null where id = p_room and music_user = p_user;
    end if;
    return;
  end if;

  update private.players set left_at = now() where room_id = p_room and user_id = p_user;
  select count(*) into v_left from private.players where room_id = p_room and left_at is null;
  if v_left = 0 then
    delete from private.rooms where id = p_room;
    return;
  end if;

  if v_room.host_id = p_user then
    update private.rooms set host_id = (
      select user_id from private.players where room_id = p_room and left_at is null
      order by private.is_online(p_room, user_id) desc, joined_at limit 1
    ) where id = p_room;
  end if;
  -- Ohne festes Musik-Handy legt reihum jemand anderes auf.
  if v_room.music_user = p_user then
    update private.rooms set music_mode = 'wechsel', music_user = null where id = p_room;
  end if;

  if v_room.status = 'playing' then
    select * into v_round from private.rounds
    where room_id = p_room and number = v_room.current_round;
    if v_left < 2 then
      perform private.finish_game(p_room);
    elsif v_round.dj_id = p_user and v_round.status = 'waiting' then
      perform private.restart_round(p_room);
    else
      perform private.close_if_due(p_room);
    end if;
  end if;
  perform private.touch(p_room);
end $$;

-- ---------------------------------------------------------------------------
-- Anfragen
-- ---------------------------------------------------------------------------

-- Was darf dieses Gerät? Geht auch ohne Anmeldung, damit nicht jeder Besucher, der nur
-- vor der Tür steht, ein neues Konto anlegt.
create function public.access_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_closed boolean := private.is_closed();
  v_mine private.access;
begin
  select * into v_mine from private.access where user_id = auth.uid();
  if v_mine.status = 'allowed' and v_mine.last_seen < now() - interval '1 hour' then
    update private.access set last_seen = now() where user_id = v_mine.user_id;
  end if;
  return jsonb_build_object(
    'closed', v_closed,
    'status', case when v_closed then coalesce(v_mine.status, 'none') else 'allowed' end,
    'owner', coalesce(v_mine.is_owner, false),
    'name', v_mine.name,
    'waiting', case when v_mine.is_owner then (
      select coalesce(
        jsonb_agg(jsonb_build_object('id', user_id, 'name', name) order by last_seen), '[]'::jsonb
      )
      from private.access where status = 'waiting'
    ) else '[]'::jsonb end
  );
end $$;

create function public.request_access(p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.caller();
  v_name text := private.clean_name(p_name);
begin
  delete from private.access
  where last_seen < now() - case when status = 'allowed' then interval '90 days' else interval '7 days' end;
  if not exists (select 1 from private.access where user_id = v_me)
    and (select count(*) from private.access where status = 'waiting') >= 50
  then
    perform private.fail('too_many_requests');
  end if;
  -- Eine Absage bleibt eine Absage. Ändern kann sie nur der Besitzer.
  insert into private.access as a (user_id, name) values (v_me, v_name)
  on conflict (user_id) do update set name = excluded.name, last_seen = now()
  where a.status = 'waiting';
end $$;

-- ---------------------------------------------------------------------------
-- Besitzer
-- ---------------------------------------------------------------------------

-- Liefert false, wenn das Passwort nicht stimmt. Ein Fehler würde den gezählten Versuch
-- wieder löschen.
create function public.become_owner(p_password text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.caller();
  v_door private.door;
begin
  select * into v_door from private.door where id for update;
  if v_door.password_hash is null then
    perform private.fail('no_password_yet');
  end if;
  if not private.matches(p_password, v_door.password_hash) then
    return false;
  end if;
  perform private.make_owner(v_me);
  return true;
end $$;

-- Mit Einmal-Code oder vom Gerät des Besitzers aus. Danach ist die Tür zu. Liefert false,
-- wenn der Code falsch oder abgelaufen ist.
create function public.set_owner_password(p_password text, p_setup text default null)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.caller();
  v_door private.door;
begin
  -- Mehr als 72 Byte wertet das Verfahren nicht aus.
  if p_password is null or char_length(p_password) < 8 or octet_length(p_password) > 72 then
    perform private.fail('bad_password');
  end if;
  select * into v_door from private.door where id for update;
  if p_setup is null then
    perform private.require_owner();
  elsif not private.matches(
    upper(regexp_replace(p_setup, '[^A-Za-z]', '', 'g')),
    case when v_door.setup_until > now() then v_door.setup_hash end
  ) then
    return false;
  end if;

  update private.door
  set password_hash = extensions.crypt(p_password, extensions.gen_salt('bf', 10)),
      setup_hash = null, setup_until = null
  where id;
  -- Andere Geräte des Besitzers brauchen das neue Passwort.
  delete from private.access where is_owner and user_id <> v_me;
  perform private.make_owner(v_me);
  return true;
end $$;

create function public.list_access() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := private.require_owner();
begin
  return (
    select jsonb_agg(jsonb_build_object(
      'id', user_id, 'name', name, 'status', status, 'owner', is_owner, 'me', user_id = v_me,
      'last_seen', last_seen
    ) order by user_id = v_me desc, last_seen desc)
    from private.access
  );
end $$;

-- Erlauben, ablehnen oder wieder entziehen. Wer den Zugang verliert, fliegt auch aus dem Raum.
create function public.decide_access(p_users uuid[], p_allow boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.require_owner();
  v_status text := case when p_allow then 'allowed' else 'denied' end;
  v_player private.players;
begin
  update private.access
  set status = v_status, is_owner = is_owner and v_status = 'allowed', last_seen = now()
  where user_id = any (p_users) and user_id <> v_me and status <> v_status;
  if v_status = 'allowed' then
    return;
  end if;
  for v_player in
    select * from private.players
    where user_id = any (p_users) and user_id <> v_me and left_at is null
  loop
    perform private.remove_player(v_player.room_id, v_player.user_id);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Vorhandene Funktionen, an die Tür angepasst
-- ---------------------------------------------------------------------------

create or replace function public.leave_room(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_room(p_room);
  perform private.remove_player(p_room, private.me());
end $$;

create or replace function private.can_listen(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_access(auth.uid()) and exists (
    select 1 from private.players
    where user_id = auth.uid() and left_at is null and 'room:' || room_id = p_topic
  );
$$;

-- ---------------------------------------------------------------------------
-- Rechte
-- ---------------------------------------------------------------------------

revoke all on private.door, private.access, private.wrong_passwords from public, anon, authenticated;
revoke all on function
  private.caller(),
  private.is_closed(),
  private.has_access(uuid),
  private.require_owner(),
  private.make_owner(uuid),
  private.matches(text, text),
  private.new_setup_code(),
  private.remove_player(uuid, uuid)
from public, anon, authenticated;

revoke all on function
  public.access_state(),
  public.request_access(text),
  public.become_owner(text),
  public.set_owner_password(text, text),
  public.list_access(),
  public.decide_access(uuid[], boolean)
from public, anon;

grant execute on function
  public.access_state(),
  public.request_access(text),
  public.become_owner(text),
  public.set_owner_password(text, text),
  public.list_access(),
  public.decide_access(uuid[], boolean)
to authenticated;
grant execute on function public.access_state() to anon;
