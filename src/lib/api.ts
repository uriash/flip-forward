import * as Clipboard from 'expo-clipboard';
import { File } from 'expo-file-system';
import * as Linking from 'expo-linking';
import { Platform, Share } from 'react-native';
import { toast } from '@/components/toast';
import { supabase } from './supabase';

export type Side = {
  kind: 'text' | 'image' | 'video';
  body: string | null;
  color: string | null;
  bg: string | null;
  media_path: string | null;
  uri?: string; // signed URL, added by withMedia
};
export type User = { id: string; username: string };
export type Card = {
  id: string;
  created_at: string;
  author: User;
  is_mine: boolean;
  following: boolean;
  forwards_required: number;
  forwards_done: number;
  unlocked: boolean;
  flipped: boolean;
  front: Side;
  back: Side | null;
  likes: number;
  dislikes: number;
  comments: number;
  my_reaction: -1 | 0 | 1;
};
export type Comment = { id: string; body: string; created_at: string; author: User; can_delete: boolean };
export type Notice = {
  id: string; body: string; read: boolean; created_at: string; card_id: string | null; actor_id: string;
};
export type Profile = User & {
  is_me: boolean; blocked: boolean; following: boolean; followers: number; followees: number; cards: Card[];
};
export type Preview = { front: Side; author: string; sender: string; forwards_required: number };
export type Draft = Omit<Side, 'media_path' | 'uri'> & { file?: { uri: string; mimeType: string } };

async function rpc<T>(fn: string, args?: object): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

const HOUR = 3600;
const urls = new Map<string, { url: string; expires: number }>();

async function withMedia(sides: (Side | null)[]) {
  const wanted = sides.filter((s): s is Side => !!s?.media_path);
  const missing = wanted.map((s) => s.media_path!).filter((p) => (urls.get(p)?.expires ?? 0) < Date.now());
  if (missing.length) {
    const { data, error } = await supabase.storage.from('media').createSignedUrls([...new Set(missing)], 24 * HOUR);
    if (error) throw error;
    for (const d of data) {
      if (d.path && d.signedUrl) urls.set(d.path, { url: d.signedUrl, expires: Date.now() + 20 * HOUR * 1000 });
    }
  }
  for (const s of wanted) s.uri = urls.get(s.media_path!)?.url;
}
async function cards(list: Card[]) {
  await withMedia(list.flatMap((x) => [x.front, x.back]));
  return list;
}
const card = async (p: Promise<Card>) => (await cards([await p]))[0];

export const getFeed = async (following: boolean, exclude: string[]) =>
  cards(await rpc<Card[]>('feed', { p_following: following, p_exclude: exclude }));
export const getCard = (id: string) => card(rpc('get_card', { p_card: id }));
export const openForward = (code: string) => card(rpc('open_forward', { p_code: code }));
export const flipCard = (id: string) => card(rpc('flip_card', { p_card: id }));
export const react = (id: string, value: number) => card(rpc('react', { p_card: id, p_value: value }));
export const markSeen = (id: string) => rpc('mark_seen', { p_card: id });
export const listComments = (id: string) => rpc<Comment[]>('list_comments', { p_card: id });
export const addComment = (id: string, body: string) => rpc('add_comment', { p_card: id, p_body: body });
export const deleteComment = (id: string) => rpc('delete_comment', { p_comment: id });
export const setFollow = (user: string, on: boolean) => rpc('set_follow', { p_user: user, p_on: on });
export const setBlock = (user: string, on: boolean) => rpc('set_block', { p_user: user, p_on: on });
export const listBlocked = () => rpc<User[]>('list_blocked');
export const report = (id: string, reason: string, comment: string | null = null) =>
  rpc('report', { p_card: id, p_reason: reason, p_comment: comment });
export const listNotices = () => rpc<Notice[]>('list_notifications');
export const unreadCount = () => rpc<number>('unread_count');
export const setPushToken = (token: string, on: boolean) => rpc('set_push_token', { p_token: token, p_on: on });
export const usernameAvailable = (name: string) => rpc<boolean>('username_available', { p_username: name });

export async function getProfile(id: string) {
  const p = await rpc<Profile>('get_profile', { p_user: id });
  await cards(p.cards);
  return p;
}
export async function previewForward(code: string) {
  const p = await rpc<Preview | null>('preview_forward', { p_code: code });
  if (p) await withMedia([p.front]);
  return p;
}

const removeFiles = async (paths: string[]) => {
  if (paths.length) await supabase.storage.from('media').remove(paths);
};
export const deleteCard = async (id: string) => removeFiles(await rpc<string[]>('delete_card', { p_card: id }));

export async function deleteAccount(userId: string) {
  for (;;) {
    const { data, error } = await supabase.storage.from('media').list(userId, { limit: 100 });
    if (error) throw error;
    if (!data.length) break;
    const removed = await supabase.storage.from('media').remove(data.map((f) => `${userId}/${f.name}`));
    if (removed.error) throw removed.error;
    if (!removed.data.length) break;
  }
  await rpc('delete_account');
  await supabase.auth.signOut({ scope: 'local' });
}

export async function createCard(userId: string, front: Draft, back: Draft, forwards: number) {
  const uploaded: string[] = [];
  const save = async ({ file, ...side }: Draft) => {
    if (side.kind === 'text') return side;
    if (!file) throw new Error('Choose a photo or video');
    const ext = file.mimeType.split('/')[1].replace(/[^a-z0-9]/g, '');
    const path = `${userId}/${Date.now().toString(36)}${Math.random().toString(36).slice(2)}.${ext}`;
    const data = Platform.OS === 'web'
      ? await (await fetch(file.uri)).arrayBuffer()
      : await new File(file.uri).arrayBuffer();
    const { error } = await supabase.storage.from('media').upload(path, data, { contentType: file.mimeType });
    if (error) throw error;
    uploaded.push(path);
    return { kind: side.kind, media_path: path };
  };
  try {
    const p_front = await save(front);
    const p_back = await save(back);
    return await rpc<string>('create_card', { p_front, p_back, p_forwards: forwards });
  } catch (e) {
    await removeFiles(uploaded);
    throw e;
  }
}

/** Public address of a path, for links that leave the app. */
export function publicUrl(path: string) {
  const base = process.env.EXPO_PUBLIC_WEB_URL || (Platform.OS === 'web' ? window.location.origin : '');
  return base ? base.replace(/\/$/, '') + path : Linking.createURL(path);
}

export async function shareForward(cardId: string) {
  const url = publicUrl(`/f/${await rpc<string>('forward_card', { p_card: cardId })}`);
  const message = `This card has a hidden side. Take a look: ${url}`;
  if (Platform.OS !== 'web') {
    await Share.share({ message });
    return;
  }
  try {
    if (navigator.share) return await navigator.share({ text: message });
  } catch (e) {
    if ((e as Error).name === 'AbortError') return; // closed the share sheet
  }
  await Clipboard.setStringAsync(url);
  toast('Link copied. Send it to someone!');
}
