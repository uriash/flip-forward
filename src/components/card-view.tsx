import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { deleteCard, flipCard, getCard, markSeen, react, report, setBlock, setFollow, shareForward, type Card } from '@/lib/api';
import { enablePush } from '@/lib/push';
import { c } from '@/theme';
import { FlipCard } from './flip-card';
import { SideView } from './side-view';
import { toast } from './toast';
import { Button, IconButton, Menu, type IconName, type MenuItem } from './ui';

export const REPORT_REASONS = ['Spam', 'Nudity or sexual content', 'Hate or harassment', 'Violence', 'Something else'];
const haptic = () => { if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); };

export function CardView({ card, active, onChange, onRemove }: {
  card: Card; active: boolean; onChange: (card: Card) => void; onRemove: (card: Card, wholeAuthor: boolean) => void;
}) {
  const [showBack, setShowBack] = useState(false);
  const [nudge, setNudge] = useState(0);
  const [muted, setMuted] = useState(true);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<{ title: string; items: MenuItem[] } | null>(null);
  const focused = useIsFocused();
  const live = active && focused;
  const version = useRef(0); // stops a slow refresh from overwriting a newer change
  const latest = useRef(onChange);
  useEffect(() => { latest.current = onChange; });

  // Forwards get opened by other people, so re-check whenever the card comes back into view.
  useEffect(() => {
    if (!live) return;
    const refresh = async () => {
      const started = version.current;
      const next = await getCard(card.id).catch(() => null);
      if (next && started === version.current) latest.current(next);
    };
    refresh();
    const seen = setTimeout(() => markSeen(card.id).catch(() => {}), 1000);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => { clearTimeout(seen); sub.remove(); };
  }, [live, card.id]);

  const run = async (action: () => Promise<Card | void>) => {
    if (busy) return false;
    setBusy(true);
    version.current++;
    try {
      const next = await action();
      version.current++;
      if (next) onChange(next);
      return true;
    } catch (e) {
      toast(e);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const left = card.forwards_required - card.forwards_done;
  const flip = async () => {
    haptic();
    if (card.flipped) return setShowBack(!showBack);
    if (!card.unlocked) {
      setNudge(nudge + 1);
      return toast(`Locked. ${left} more ${left === 1 ? 'person needs' : 'people need'} to open your forward.`);
    }
    if (await run(() => flipCard(card.id))) setShowBack(true);
  };
  const forward = async () => {
    if (await run(() => shareForward(card.id))) enablePush(true);
  };
  const vote = (value: number) => {
    if (!card.flipped) return toast('Flip the card first to react.');
    haptic();
    run(() => react(card.id, card.my_reaction === value ? 0 : value));
  };
  const comments = () => {
    if (!card.flipped) return toast('Flip the card first to see comments.');
    router.push({ pathname: '/comments/[id]', params: { id: card.id } });
  };

  const openMenu = () => setMenu({
    title: `Card by @${card.author.username}`,
    items: card.is_mine
      ? [{ label: 'Delete card', danger: true, onPress: () => setMenu({ title: 'Delete this card for everyone?', items: [
          { label: 'Delete', danger: true, onPress: async () => {
            if (await run(() => deleteCard(card.id))) onRemove(card, false);
          } }] }) }]
      : [
          { label: 'Report card', onPress: () => setMenu({ title: 'What is wrong with it?', items: REPORT_REASONS.map((reason) => ({
            label: reason, onPress: async () => {
              if (await run(async () => { await report(card.id, reason); })) {
                toast('Reported. You won’t see this card again.');
                onRemove(card, false);
              }
            } })) }) },
          { label: `Block @${card.author.username}`, danger: true, onPress: async () => {
            if (await run(async () => { await setBlock(card.author.id, true); })) {
              toast(`Blocked @${card.author.username}`);
              onRemove(card, true);
            }
          } },
        ],
  });

  const visible = showBack ? card.back : card.front;
  return (
    <View style={s.page}>
      <View style={s.header}>
        <Pressable role="link" style={s.author}
          onPress={() => router.push({ pathname: '/user/[id]', params: { id: card.author.id } })}>
          <Text style={s.username} numberOfLines={1}>@{card.author.username}</Text>
        </Pressable>
        {!card.is_mine && !card.following && (
          <Pressable role="button" hitSlop={10} onPress={() => run(async () => {
            await setFollow(card.author.id, true);
            return { ...card, following: true };
          })}>
            <Text style={s.follow}>Follow</Text>
          </Pressable>
        )}
        <View style={{ flex: 1 }} />
        {visible?.kind === 'video' && (
          <IconButton icon={muted ? 'volume-mute' : 'volume-high'} label={muted ? 'Unmute' : 'Mute'} onPress={() => setMuted(!muted)} />
        )}
        <IconButton icon="ellipsis-horizontal" label="More options" onPress={openMenu} />
      </View>

      <Pressable style={{ flex: 1 }} onPress={flip} role="button" testID="card"
        aria-label={card.unlocked ? 'Flip card' : `Locked card, ${left} more forwards needed`}>
        <FlipCard showBack={showBack} nudge={nudge}
          front={<SideView side={card.front} playing={live && !showBack} muted={muted} />}
          back={card.back && <SideView side={card.back} playing={live && showBack} muted={muted} />} />
      </Pressable>

      {!card.unlocked && (
        <View style={s.progress} role="progressbar" aria-valuenow={card.forwards_done} aria-valuemax={card.forwards_required}>
          <View style={s.track}>
            <View style={[s.bar, { width: `${(100 * card.forwards_done) / card.forwards_required}%` }]} />
          </View>
          <Text style={s.progressText}>{card.forwards_done} of {card.forwards_required} opened</Text>
        </View>
      )}

      <View style={s.actions}>
        <Stat icon={card.my_reaction === 1 ? 'thumbs-up' : 'thumbs-up-outline'} label="Like" count={card.likes}
          on={card.my_reaction === 1} dim={!card.flipped} onPress={() => vote(1)} />
        <Stat icon={card.my_reaction === -1 ? 'thumbs-down' : 'thumbs-down-outline'} label="Dislike" count={card.dislikes}
          on={card.my_reaction === -1} dim={!card.flipped} onPress={() => vote(-1)} />
        <Stat icon="chatbubble-outline" label="Comments" count={card.comments} dim={!card.flipped} onPress={comments} />
        <View style={{ flex: 1 }}>
          {card.unlocked && !card.flipped
            ? <Button label="Flip" icon="sync" busy={busy} onPress={flip} />
            : <Button label={card.unlocked ? 'Forward' : 'Forward to flip'} icon="arrow-redo" busy={busy}
                kind={card.unlocked ? 'quiet' : 'primary'} onPress={forward} />}
        </View>
      </View>
      <Menu title={menu?.title} items={menu?.items ?? null} onClose={() => setMenu(null)} />
    </View>
  );
}

function Stat({ icon, label, count, on, dim, onPress }: {
  icon: IconName; label: string; count: number; on?: boolean; dim: boolean; onPress: () => void;
}) {
  const color = on ? c.accent : dim ? c.muted : c.text;
  return (
    <Pressable role="button" aria-label={`${label}, ${count}`} onPress={onPress} style={s.stat} hitSlop={4}>
      <Ionicons name={icon} size={22} color={color} />
      <Text style={[s.count, { color }]}>{count}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 12, paddingBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'center', height: 48, gap: 10, paddingLeft: 4 },
  author: { flexShrink: 1, justifyContent: 'center', minHeight: 44 },
  username: { color: c.text, fontSize: 16, fontWeight: '700' },
  follow: { color: c.accent, fontSize: 15, fontWeight: '700' },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 14, paddingHorizontal: 4 },
  track: { flex: 1, height: 4, borderRadius: 2, backgroundColor: c.line, overflow: 'hidden' },
  bar: { height: 4, borderRadius: 2, backgroundColor: c.accent },
  progressText: { color: c.muted, fontSize: 14, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 12, paddingLeft: 4 },
  stat: { alignItems: 'center', justifyContent: 'center', minWidth: 34, minHeight: 44, gap: 2 },
  count: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
