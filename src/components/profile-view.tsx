import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { getProfile, setBlock, setFollow, type Profile } from '@/lib/api';
import { c } from '@/theme';
import { SideView } from './side-view';
import { toast } from './toast';
import { Button, IconButton, Menu, Notice, type MenuItem } from './ui';

export function ProfileView({ id, ownMenu }: { id: string; ownMenu?: MenuItem[] }) {
  const [profile, setProfile] = useState<Profile>();
  const [error, setError] = useState('');
  const [menu, setMenu] = useState(false);

  const load = useCallback(() => {
    setError('');
    return getProfile(id).then(setProfile, (e) => setError(e.message));
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (error) return <Notice title="Couldn’t open this profile" text={error} action="Try again" onAction={load} />;
  if (!profile) return <Notice loading />;
  const act = (p: Promise<unknown>) => p.then(load, toast);
  const items = ownMenu ?? [{
    label: `${profile.blocked ? 'Unblock' : 'Block'} @${profile.username}`, danger: !profile.blocked,
    onPress: () => act(setBlock(id, !profile.blocked)),
  }];

  return (
    <>
      <FlatList data={profile.cards} numColumns={3} keyExtractor={(x) => x.id} columnWrapperStyle={{ gap: 4 }}
        contentContainerStyle={{ gap: 4, padding: 12, flexGrow: 1 }}
        ListHeaderComponent={
          <View style={s.header}>
            <View style={s.row}>
              <Text style={s.name} numberOfLines={1}>@{profile.username}</Text>
              {(ownMenu || !profile.is_me) && <IconButton icon="ellipsis-horizontal" label="More options" onPress={() => setMenu(true)} />}
            </View>
            <Text style={s.counts}>
              <Text style={s.number}>{profile.followers}</Text> followers   <Text style={s.number}>{profile.followees}</Text> following
            </Text>
            {!profile.is_me && (profile.blocked
              ? <Button kind="quiet" label="Unblock" onPress={() => act(setBlock(id, false))} />
              : <Button kind={profile.following ? 'quiet' : 'primary'} label={profile.following ? 'Following' : 'Follow'}
                  onPress={() => act(setFollow(id, !profile.following))} />)}
          </View>
        }
        ListEmptyComponent={profile.blocked ? undefined : (
          <Notice title="No cards yet" text={profile.is_me ? 'Cards you publish show up here.' : undefined}
            action={profile.is_me ? 'Make a card' : undefined} onAction={() => router.push('/create')} />
        )}
        renderItem={({ item }) => (
          <Pressable style={s.tile} role="link" aria-label="Open card"
            onPress={() => router.push({ pathname: '/card/[id]', params: { id: item.id } })}>
            <SideView side={item.front} small />
          </Pressable>
        )} />
      <Menu items={menu ? items : null} onClose={() => setMenu(false)} />
    </>
  );
}

const s = StyleSheet.create({
  header: { gap: 12, paddingBottom: 16, paddingHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { color: c.text, fontSize: 26, fontWeight: '800', flexShrink: 1 },
  counts: { color: c.muted, fontSize: 15 },
  number: { color: c.text, fontWeight: '700' },
  tile: { width: '32.6%', aspectRatio: 3 / 4, borderRadius: 10, overflow: 'hidden' },
});
