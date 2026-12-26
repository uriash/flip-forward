import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Notice as Message } from '@/components/ui';
import { listNotices, type Notice } from '@/lib/api';
import { ago } from '@/lib/time';
import { c } from '@/theme';

export default function ActivityScreen() {
  const [items, setItems] = useState<Notice[]>();
  const [error, setError] = useState('');
  const load = useCallback(() => {
    setError('');
    listNotices().then(setItems, (e) => setError(e.message));
  }, []);
  useFocusEffect(load);

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Text style={s.title}>Activity</Text>
      {error ? <Message title="Couldn’t load activity" text={error} action="Try again" onAction={load} />
        : !items ? <Message loading />
        : (
          <FlatList data={items} keyExtractor={(x) => x.id} contentContainerStyle={{ flexGrow: 1 }}
            ListEmptyComponent={<Message title="Quiet so far" text="When someone opens a card you forwarded, it shows up here." />}
            renderItem={({ item }) => (
              <Pressable role="link" style={({ pressed }) => [s.row, pressed && { backgroundColor: c.surface }]}
                onPress={() => router.push(item.card_id
                  ? { pathname: '/card/[id]', params: { id: item.card_id } }
                  : { pathname: '/user/[id]', params: { id: item.actor_id } })}>
                <Text style={[s.body, !item.read && { color: c.text, fontWeight: '600' }]}>{item.body}</Text>
                <Text style={s.time}>{ago(item.created_at)}</Text>
              </Pressable>
            )} />
        )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  title: { color: c.text, fontSize: 26, fontWeight: '800', padding: 16 },
  row: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 14, minHeight: 50 },
  body: { flex: 1, color: c.muted, fontSize: 16, lineHeight: 22 },
  time: { color: c.muted, fontSize: 14, lineHeight: 22 },
});
