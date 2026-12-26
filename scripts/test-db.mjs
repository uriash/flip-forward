// Runs the real migration in an in-memory Postgres and checks the rules that matter.
// Usage: npm test
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Just enough of Supabase for the migration to load.
export const STUBS = `
  create role anon; create role authenticated;
  create schema auth; create schema storage; create schema net;
  grant usage on schema auth, storage, public to anon, authenticated;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated;
  create table net.sent (body jsonb);
  create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql as
    $$ insert into net.sent values (body); select 1::bigint $$;`;

export async function createDb() {
  const db = new PGlite();
  await db.exec(STUBS);
  const sql = readFileSync(new URL('../supabase/migrations/20261226000000_init.sql', import.meta.url), 'utf8');
  await db.exec(sql.replace('create extension if not exists pg_net;', ''));
  return db;
}

if (import.meta.main) {
  const db = await createDb();
  // Run as a real client role, so grants and RLS are tested too.
  const as = async (uid, sql, params = []) => db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [uid ?? '']);
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
    return (await tx.query(sql, params)).rows;
  });
  const call = async (uid, fn, ...args) =>
    (await as(uid, `select ${fn}(${args.map((_, i) => `$${i + 1}`)}) as r`, args))[0].r;
  const user = async (name) => (await db.query(
    `insert into auth.users (raw_user_meta_data) values ($1) returning id`, [{ username: name }])).rows[0].id;
  const [ann, bob, cat, dan, eve] = await Promise.all(['ann', 'bob', 'cat', 'dan', 'eve'].map(user));
  const text = (body) => ({ kind: 'text', body, color: '#FFFFFF', bg: '#000000' });
  const media = (uid, f) => ({ kind: 'image', media_path: `${uid}/${f}` });
  const card = await call(ann, 'create_card', media(ann, 'front.jpg'), media(ann, 'secret.jpg'), 2);
  await db.exec(`insert into storage.objects values ('media','${ann}/front.jpg'),('media','${ann}/secret.jpg')`);
  const files = async (uid) => (await as(uid, `select name from storage.objects`)).length;

  // Locked: no back side, no reactions, no comments, no media, no direct table access.
  let c = await call(bob, 'get_card', card);
  assert.equal(c.back, null);
  assert.equal(c.unlocked, false);
  assert.ok(!JSON.stringify(c).includes('secret'));
  assert.equal(await files(bob), 1);
  await assert.rejects(call(bob, 'flip_card', card), /still locked/);
  await assert.rejects(call(bob, 'react', card, 1), /Flip the card first/);
  await assert.rejects(call(bob, 'add_comment', card, 'hi'), /Flip the card first/);
  await assert.rejects(call(bob, 'list_comments', card), /Flip the card first/);
  await assert.rejects(as(bob, 'select * from card_sides'), /permission denied/);
  await assert.rejects(as(bob, 'select private.card_json($1, $2)', [card, ann]), /permission denied/);
  await assert.rejects(call(bob, 'create_card', media(ann, 'secret.jpg'), text('x'), 0), /Invalid media/);

  // Sharing alone doesn't count, nor does opening your own link, nor the author, nor signed-out visits.
  const bobLink = await call(bob, 'forward_card', card);
  assert.equal(await call(bob, 'forward_card', card), bobLink);
  await call(bob, 'open_forward', bobLink);
  await call(ann, 'open_forward', bobLink);
  const preview = await call(null, 'preview_forward', bobLink);
  assert.equal(preview.author, 'ann');
  assert.ok(!JSON.stringify(preview).includes('secret'));
  await assert.rejects(call(null, 'open_forward', bobLink), /permission denied/);
  assert.equal((await call(bob, 'get_card', card)).forwards_done, 0);

  // Credit goes to the owner of the clicked link, and each person counts once per card.
  await call(cat, 'open_forward', bobLink);
  await call(cat, 'open_forward', bobLink);
  const eveLink = await call(eve, 'forward_card', card);
  await call(cat, 'open_forward', eveLink);
  assert.equal((await call(bob, 'get_card', card)).forwards_done, 1);
  assert.equal((await call(eve, 'get_card', card)).forwards_done, 0);
  await assert.rejects(call(bob, 'flip_card', card), /still locked/);

  // Second person unlocks it for Bob only.
  await call(bob, 'set_push_token', 'ExponentPushToken[x]', true);
  await call(dan, 'open_forward', bobLink);
  c = await call(bob, 'get_card', card);
  assert.deepEqual([c.unlocked, c.flipped, c.back], [true, false, null]);
  await assert.rejects(call(bob, 'react', card, 1), /Flip the card first/);
  c = await call(bob, 'flip_card', card);
  assert.equal(c.back.media_path, `${ann}/secret.jpg`);
  assert.equal(await files(bob), 2);
  assert.equal((await call(eve, 'get_card', card)).unlocked, false);
  assert.equal(await call(bob, 'unread_count'), 2);
  assert.match((await call(bob, 'list_notifications'))[0].body, /unlocked/);
  assert.equal(await call(bob, 'unread_count'), 0);
  assert.equal((await db.query('select * from net.sent')).rows.length, 1);

  // Reactions and comments after flipping. Others still see the counts.
  assert.equal((await call(bob, 'react', card, 1)).likes, 1);
  c = await call(bob, 'react', card, -1);
  assert.deepEqual([c.likes, c.dislikes, c.my_reaction], [0, 1, -1]);
  await call(bob, 'add_comment', card, 'wow');
  c = await call(eve, 'get_card', card);
  assert.deepEqual([c.dislikes, c.comments], [1, 1]);
  const [comment] = await call(ann, 'flip_card', card).then(() => call(ann, 'list_comments', card));
  await call(eve, 'delete_comment', comment.id); // not hers: no effect
  assert.equal((await call(eve, 'get_card', card)).comments, 1);
  await call(ann, 'delete_comment', comment.id);
  assert.equal((await call(eve, 'get_card', card)).comments, 0);

  // Zero forwards flips right away.
  const open = await call(ann, 'create_card', text('front'), text('back'), 0);
  assert.equal((await call(eve, 'flip_card', open)).back.body, 'back');

  // Feed: following filter, exclusion, seen cards sink, reports and blocks hide.
  const danCard = await call(dan, 'create_card', text('d'), text('d2'), 0);
  assert.equal((await call(eve, 'feed', false, [], 10)).length, 3);
  assert.equal((await call(eve, 'feed', false, [open], 10)).length, 2);
  await call(eve, 'mark_seen', open);
  await call(eve, 'mark_seen', card);
  assert.equal((await call(eve, 'feed', false, [], 10))[0].id, danCard);
  await call(eve, 'set_follow', ann, true);
  assert.equal((await call(eve, 'feed', true, [], 10)).length, 2);
  await call(eve, 'report', danCard, 'Spam', null);
  assert.equal((await call(eve, 'feed', false, [], 10)).length, 2);
  await call(ann, 'set_block', eve, true);
  assert.equal((await call(eve, 'feed', false, [], 10)).length, 0);
  await assert.rejects(call(eve, 'get_card', card), /no longer available/);
  await assert.rejects(call(eve, 'open_forward', bobLink), /no longer available/);

  // Bad input and account deletion.
  await assert.rejects(call(bob, 'create_card', text(' '), text('b'), 0), /check constraint/);
  await assert.rejects(call(bob, 'create_card', text('a'), text('b'), -1), /check constraint/);
  await call(ann, 'delete_card', danCard); // not hers: no effect
  await call(dan, 'get_card', danCard);
  await call(ann, 'delete_account');
  await assert.rejects(call(bob, 'get_card', card), /no longer available/);
  console.log('All database checks passed');
}
