-- Flip Forward schema.
-- Every table has RLS on with NO policies: clients can't touch tables directly.
-- All reads and writes go through the functions in "API" below, which is what
-- keeps the locked side of a card secret until it has really been unlocked.

create extension if not exists pg_net;
create schema if not exists private;

-- ───────────────────────────── Tables ─────────────────────────────

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);

create table cards (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references profiles on delete cascade,
  forwards_required int not null check (forwards_required between 0 and 100),
  created_at timestamptz not null default now()
);
create index on cards (created_at desc);
create index on cards (author_id, created_at desc);

create table card_sides (
  card_id uuid not null references cards on delete cascade,
  side text not null check (side in ('front', 'back')),
  kind text not null check (kind in ('text', 'image', 'video')),
  body text,
  color text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  bg text check (bg ~ '^#[0-9A-Fa-f]{6}$'),
  media_path text,
  primary key (card_id, side),
  check (case when kind = 'text'
    then length(trim(body)) between 1 and 500 and color is not null and bg is not null and media_path is null
    else media_path is not null and body is null end is true)
);
create index on card_sides (media_path);

-- One personal link per (card, sender).
create table forwards (
  code text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  card_id uuid not null references cards on delete cascade,
  sender_id uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now(),
  unique (card_id, sender_id)
);
create index on forwards (sender_id);

-- A forward that counted. Credit goes to the owner of the link the viewer clicked.
-- The primary key means a viewer counts only once per card, even if they later click someone else's link.
create table referrals (
  card_id uuid not null references cards on delete cascade,
  viewer_id uuid not null references profiles on delete cascade,
  sender_id uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (card_id, viewer_id),
  check (viewer_id <> sender_id)
);
create index on referrals (card_id, sender_id);
create index on referrals (viewer_id);
create index on referrals (sender_id);

create table flips (
  card_id uuid not null references cards on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (card_id, user_id)
);
create index on flips (user_id);

create table views (
  card_id uuid not null references cards on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  primary key (card_id, user_id)
);
create index on views (user_id);

create table reactions (
  card_id uuid not null references cards on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  value smallint not null check (value in (-1, 1)),
  primary key (card_id, user_id)
);
create index on reactions (user_id);

create table comments (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references cards on delete cascade,
  author_id uuid not null references profiles on delete cascade,
  body text not null check (length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index on comments (card_id, created_at);
create index on comments (author_id);

create table follows (
  follower_id uuid not null references profiles on delete cascade,
  followee_id uuid not null references profiles on delete cascade,
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index on follows (followee_id);

create table blocks (
  blocker_id uuid not null references profiles on delete cascade,
  blocked_id uuid not null references profiles on delete cascade,
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index on blocks (blocked_id);

-- Review these in the Supabase dashboard (Table editor > reports).
create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references profiles on delete cascade,
  card_id uuid not null references cards on delete cascade,
  comment_id uuid references comments on delete cascade,
  reason text not null check (length(reason) between 1 and 200),
  created_at timestamptz not null default now(),
  unique nulls not distinct (reporter_id, card_id, comment_id)
);
create index on reports (card_id);
create index on reports (comment_id);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  actor_id uuid not null references profiles on delete cascade,
  card_id uuid references cards on delete cascade,
  body text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on notifications (user_id, created_at desc);
create index on notifications (actor_id);
create index on notifications (card_id);

create table push_tokens (
  token text primary key check (token ~ '^Expo(nent)?PushToken\[.+\]$'),
  user_id uuid not null references profiles on delete cascade
);
create index on push_tokens (user_id);

alter table profiles enable row level security;
alter table cards enable row level security;
alter table card_sides enable row level security;
alter table forwards enable row level security;
alter table referrals enable row level security;
alter table flips enable row level security;
alter table views enable row level security;
alter table reactions enable row level security;
alter table comments enable row level security;
alter table follows enable row level security;
alter table blocks enable row level security;
alter table reports enable row level security;
alter table notifications enable row level security;
alter table push_tokens enable row level security;

-- ──────────────────────── Private helpers ─────────────────────────

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, username) values (new.id, lower(new.raw_user_meta_data ->> 'username'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.me() returns uuid language plpgsql stable set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  return auth.uid();
end $$;

create function private.is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

create function private.side_json(p_card uuid, p_side text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('kind', kind, 'body', body, 'color', color, 'bg', bg, 'media_path', media_path)
  from card_sides where card_id = p_card and side = p_side;
$$;

-- The one place a card is turned into client data. "back" is null until flipped.
-- ponytail: counts are computed live; denormalise onto cards when the feed gets slow.
create function private.card_json(p_card uuid, p_me uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', c.id,
    'created_at', c.created_at,
    'author', jsonb_build_object('id', p.id, 'username', p.username),
    'is_mine', c.author_id = p_me,
    'following', exists (select 1 from follows where follower_id = p_me and followee_id = c.author_id),
    'forwards_required', c.forwards_required,
    'forwards_done', s.done,
    'unlocked', c.author_id = p_me or f.flipped or s.done >= c.forwards_required,
    'flipped', f.flipped,
    'front', private.side_json(c.id, 'front'),
    'back', case when f.flipped then private.side_json(c.id, 'back') end,
    'likes', (select count(*) from reactions where card_id = c.id and value = 1),
    'dislikes', (select count(*) from reactions where card_id = c.id and value = -1),
    'comments', (select count(*) from comments where card_id = c.id),
    'my_reaction', coalesce((select value from reactions where card_id = c.id and user_id = p_me), 0)
  )
  from cards c
  join profiles p on p.id = c.author_id
  cross join lateral (select count(*)::int as done from referrals where card_id = c.id and sender_id = p_me) s
  cross join lateral (select exists (select 1 from flips where card_id = c.id and user_id = p_me) as flipped) f
  where c.id = p_card;
$$;

-- Raises unless the card exists and neither side has blocked the other.
create function private.require_card(p_card uuid, p_me uuid) returns cards
language plpgsql stable security definer set search_path = public as $$
declare c cards;
begin
  select * into c from cards where id = p_card;
  if c.id is null or private.is_blocked(p_me, c.author_id) then
    raise exception 'This card is no longer available';
  end if;
  return c;
end $$;

create function private.require_flipped(p_card uuid, p_me uuid) returns cards
language plpgsql stable security definer set search_path = public as $$
declare c cards := private.require_card(p_card, p_me);
begin
  if not exists (select 1 from flips where card_id = p_card and user_id = p_me) then
    raise exception 'Flip the card first';
  end if;
  return c;
end $$;

create function private.add_side(p_card uuid, p_side text, s jsonb, p_me uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  -- Without this check, someone could "publish" another user's locked file to read it.
  if s ->> 'media_path' is not null and split_part(s ->> 'media_path', '/', 1) <> p_me::text then
    raise exception 'Invalid media';
  end if;
  insert into card_sides (card_id, side, kind, body, color, bg, media_path)
  values (p_card, p_side, s ->> 'kind', s ->> 'body', s ->> 'color', s ->> 'bg', s ->> 'media_path');
end $$;

create function private.notify(p_user uuid, p_actor uuid, p_card uuid, p_body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_user = p_actor or private.is_blocked(p_user, p_actor) then return; end if;
  insert into notifications (user_id, actor_id, card_id, body) values (p_user, p_actor, p_card, p_body);
end $$;

-- Every notification row is also pushed through Expo's push service.
create function private.send_push() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := jsonb_build_object('to', token, 'title', 'Flip Forward', 'body', new.body,
      'data', jsonb_build_object('url', case when new.card_id is null
        then '/user/' || new.actor_id else '/card/' || new.card_id end)),
    headers := '{"Content-Type": "application/json"}'::jsonb)
  from push_tokens where user_id = new.user_id;
  return new;
exception when others then
  return new; -- a push failure must never undo the like, comment or forward behind it
end $$;
create trigger on_notification after insert on notifications
  for each row execute function private.send_push();

-- ────────────────────────────── API ───────────────────────────────

create function username_available(p_username text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from profiles where username = lower(p_username));
$$;

-- For signed-out visitors on a forwarded link. Front side only.
create function preview_forward(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('front', private.side_json(c.id, 'front'),
    'author', a.username, 'sender', s.username, 'forwards_required', c.forwards_required)
  from forwards f join cards c on c.id = f.card_id
  join profiles a on a.id = c.author_id join profiles s on s.id = f.sender_id
  where f.code = p_code;
$$;

create function create_card(p_front jsonb, p_back jsonb, p_forwards int) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := private.me(); new_id uuid;
begin
  insert into cards (author_id, forwards_required) values (me, p_forwards) returning id into new_id;
  perform private.add_side(new_id, 'front', p_front, me);
  perform private.add_side(new_id, 'back', p_back, me);
  return new_id;
end $$;

create function get_card(p_card uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := private.me();
begin
  perform private.require_card(p_card, me);
  return private.card_json(p_card, me);
end $$;

-- Returns the card's file paths: SQL can't delete stored files, so the app does it next.
create function delete_card(p_card uuid) returns text[]
language plpgsql security definer set search_path = public as $$
declare paths text[];
begin
  select array_agg(s.media_path) filter (where s.media_path is not null) into paths
    from card_sides s join cards c on c.id = s.card_id where c.id = p_card and c.author_id = private.me();
  delete from cards where id = p_card and author_id = private.me();
  return coalesce(paths, '{}');
end $$;

create function forward_card(p_card uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := private.me(); result text;
begin
  perform private.require_card(p_card, me);
  insert into forwards (card_id, sender_id) values (p_card, me) on conflict do nothing;
  select code into result from forwards where card_id = p_card and sender_id = me;
  return result;
end $$;

-- Called when a signed-in user lands on a forwarded link. This is what counts a forward.
create function open_forward(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := private.me(); f forwards; c cards; done int; who text; counted int;
begin
  -- The row lock makes simultaneous opens count one after another.
  select * into f from forwards where code = p_code for update;
  if f.code is null then raise exception 'This link is no longer valid'; end if;
  c := private.require_card(f.card_id, me);

  if me <> f.sender_id and me <> c.author_id then
    insert into referrals (card_id, viewer_id, sender_id) values (c.id, me, f.sender_id)
      on conflict do nothing;
    get diagnostics counted = row_count;
    if counted > 0 and f.sender_id <> c.author_id then
      select count(*) into done from referrals where card_id = c.id and sender_id = f.sender_id;
      select username into who from profiles where id = me;
      if done < c.forwards_required then
        perform private.notify(f.sender_id, me, c.id,
          format('@%s opened your forward: %s of %s', who, done, c.forwards_required));
      elsif done = c.forwards_required then
        perform private.notify(f.sender_id, me, c.id,
          format('@%s opened your forward. The card is unlocked, flip it!', who));
      end if;
    end if;
  end if;
  return private.card_json(c.id, me);
end $$;

create function flip_card(p_card uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := private.me(); c cards := private.require_card(p_card, me); done int;
begin
  select count(*) into done from referrals where card_id = p_card and sender_id = me;
  if c.author_id <> me and done < c.forwards_required
     and not exists (select 1 from flips where card_id = p_card and user_id = me) then
    raise exception 'This card is still locked';
  end if;
  insert into flips (card_id, user_id) values (p_card, me) on conflict do nothing;
  return private.card_json(p_card, me);
end $$;

create function react(p_card uuid, p_value int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := private.me();
begin
  perform private.require_flipped(p_card, me);
  if p_value = 0 then
    delete from reactions where card_id = p_card and user_id = me;
  else
    insert into reactions (card_id, user_id, value) values (p_card, me, p_value)
      on conflict (card_id, user_id) do update set value = excluded.value;
  end if;
  return private.card_json(p_card, me);
end $$;

create function add_comment(p_card uuid, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := private.me(); c cards := private.require_flipped(p_card, me);
begin
  insert into comments (card_id, author_id, body) values (p_card, me, trim(p_body));
  perform private.notify(c.author_id, me, p_card,
    format('@%s commented on your card', (select username from profiles where id = me)));
end $$;

-- ponytail: newest 200 comments, add paging when threads get that long.
create function list_comments(p_card uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := private.me(); c cards := private.require_flipped(p_card, me);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'body', x.body, 'created_at', x.created_at,
      'author', jsonb_build_object('id', p.id, 'username', p.username),
      'can_delete', x.author_id = me or c.author_id = me) order by x.created_at desc)
    from (select * from comments where card_id = p_card and not private.is_blocked(me, author_id)
          order by created_at desc limit 200) x
    join profiles p on p.id = x.author_id), '[]');
end $$;

create function delete_comment(p_comment uuid) returns void
language sql security definer set search_path = public as $$
  delete from comments x using cards c
  where x.id = p_comment and c.id = x.card_id and private.me() in (x.author_id, c.author_id);
$$;

create function mark_seen(p_card uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into views (card_id, user_id) select id, private.me() from cards where id = p_card on conflict do nothing;
end $$;

-- p_exclude: ids already on screen. Scores drift between calls, so offsets would repeat cards.
create function feed(p_following boolean default false, p_exclude uuid[] default '{}', p_limit int default 10)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare me uuid := private.me();
begin
  return coalesce((
    select jsonb_agg(private.card_json(id, me) order by rank desc) from (
      select x.id, case when p_following then extract(epoch from x.created_at)::float8 else
          -- popularity: forwards weigh most, they are the point of the app
          ln(3 + greatest(0, 4 * x.forwarded + 3 * x.commented + 2 * x.liked + x.flipped - 2 * x.disliked))
          -- recency: loses about half its weight in the first day
          / power(extract(epoch from now() - x.created_at)::float8 / 3600 + 12, 0.7)
          * case when x.followed then 2.0 else 1.0 end
          -- affinity: authors whose cards I liked before
          * (1 + 0.2 * least(5, x.affinity))
          * case when x.seen then 0.15 else 1.0 end
          * case when x.author_id = me then 0.3 else 1.0 end
          -- shuffle a little so new cards get a chance
          * (0.8 + 0.4 * random()) end as rank
      from (
        -- ponytail: ranks only the 500 newest candidates, precompute scores when volume outgrows that.
        select c.*,
          (select count(*) from referrals where card_id = c.id) forwarded,
          (select count(*) from comments where card_id = c.id) commented,
          (select count(*) from flips where card_id = c.id) flipped,
          (select count(*) from reactions where card_id = c.id and value = 1) liked,
          (select count(*) from reactions where card_id = c.id and value = -1) disliked,
          exists (select 1 from follows where follower_id = me and followee_id = c.author_id) followed,
          exists (select 1 from views where card_id = c.id and user_id = me) seen,
          (select count(*) from reactions r join cards rc on rc.id = r.card_id
            where r.user_id = me and r.value = 1 and rc.author_id = c.author_id) affinity
        from cards c
        where c.id <> all (p_exclude)
          and not private.is_blocked(me, c.author_id)
          and not exists (select 1 from reports where reporter_id = me and card_id = c.id and comment_id is null)
          and (not p_following or exists
            (select 1 from follows where follower_id = me and followee_id = c.author_id))
        order by c.created_at desc limit 500
      ) x
      order by rank desc limit least(greatest(p_limit, 1), 30)
    ) ranked), '[]');
end $$;

create function get_profile(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := private.me(); result jsonb;
begin
  select jsonb_build_object('id', p.id, 'username', p.username, 'is_me', p.id = me,
    'blocked', exists (select 1 from blocks where blocker_id = me and blocked_id = p.id),
    'following', exists (select 1 from follows where follower_id = me and followee_id = p.id),
    'followers', (select count(*) from follows where followee_id = p.id),
    'followees', (select count(*) from follows where follower_id = p.id),
    -- ponytail: latest 60 cards, page when creators have more.
    'cards', case when private.is_blocked(me, p.id) then '[]'::jsonb else coalesce(
      (select jsonb_agg(private.card_json(c.id, me) order by c.created_at desc)
       from (select * from cards where author_id = p.id order by created_at desc limit 60) c), '[]') end)
  into result from profiles p
  where p.id = p_user and not exists (select 1 from blocks where blocker_id = p.id and blocked_id = me);
  if result is null then raise exception 'This profile is not available'; end if;
  return result;
end $$;

create function set_follow(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := private.me(); added int;
begin
  if not p_on then
    delete from follows where follower_id = me and followee_id = p_user;
    return;
  end if;
  if private.is_blocked(me, p_user) then raise exception 'This profile is not available'; end if;
  insert into follows values (me, p_user) on conflict do nothing;
  get diagnostics added = row_count;
  if added > 0 then
    perform private.notify(p_user, me, null,
      format('@%s started following you', (select username from profiles where id = me)));
  end if;
end $$;

create function set_block(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := private.me();
begin
  if not p_on then
    delete from blocks where blocker_id = me and blocked_id = p_user;
    return;
  end if;
  insert into blocks values (me, p_user) on conflict do nothing;
  delete from follows where (follower_id, followee_id) in ((me, p_user), (p_user, me));
end $$;

create function list_blocked() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username) order by p.username), '[]')
  from blocks b join profiles p on p.id = b.blocked_id where b.blocker_id = private.me();
$$;

create function report(p_card uuid, p_reason text, p_comment uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_comment is not null and not exists (select 1 from comments where id = p_comment and card_id = p_card) then
    raise exception 'This comment is no longer available';
  end if;
  insert into reports (reporter_id, card_id, comment_id, reason)
    values (private.me(), p_card, p_comment, p_reason) on conflict do nothing;
end $$;

-- Returns the list, and marks it read.
create function list_notifications() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := private.me(); result jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(n) - 'user_id' order by n.created_at desc), '[]') into result
    from (select * from notifications where user_id = me and not private.is_blocked(me, actor_id)
          order by created_at desc limit 50) n;
  update notifications set read = true where user_id = me and not read;
  return result;
end $$;

create function unread_count() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from notifications where user_id = private.me() and not read;
$$;

create function set_push_token(p_token text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := private.me();
begin
  if p_on then
    insert into push_tokens values (p_token, me) on conflict (token) do update set user_id = me;
  else
    delete from push_tokens where token = p_token and user_id = me;
  end if;
end $$;

-- Required by both app stores. Cascades to everything the user owns.
create function delete_account() returns void
language sql security definer set search_path = public as $$
  delete from auth.users where id = private.me();
$$;

-- ─────────────────────────── Media files ──────────────────────────
-- Private bucket. Files live at <user id>/<random>.<ext>.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 52428800, array['image/*', 'video/*'])
on conflict (id) do nothing;

create function private.can_read_media(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select split_part(p_path, '/', 1) = auth.uid()::text or exists (
    select 1 from card_sides s where s.media_path = p_path and (s.side = 'front'
      or exists (select 1 from flips where card_id = s.card_id and user_id = auth.uid())));
$$;

create policy "read visible media" on storage.objects for select to anon, authenticated
  using (bucket_id = 'media' and private.can_read_media(name));
create policy "upload own media" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and split_part(name, '/', 1) = auth.uid()::text);
create policy "delete own media" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and split_part(name, '/', 1) = auth.uid()::text);

-- ─────────────────────────── Permissions ──────────────────────────

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.can_read_media(text) to anon, authenticated;
grant execute on function username_available(text), preview_forward(text) to anon, authenticated;
grant execute on function create_card(jsonb, jsonb, int), get_card(uuid), delete_card(uuid),
  forward_card(uuid), open_forward(text), flip_card(uuid), react(uuid, int),
  add_comment(uuid, text), list_comments(uuid), delete_comment(uuid), mark_seen(uuid),
  feed(boolean, uuid[], int), get_profile(uuid), set_follow(uuid, boolean), set_block(uuid, boolean),
  list_blocked(), report(uuid, text, uuid), list_notifications(), unread_count(), set_push_token(text, boolean),
  delete_account() to authenticated;
