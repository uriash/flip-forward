import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { toast } from '@/components/toast';
import { Button, Notice } from '@/components/ui';
import { listBlocked, setBlock, type User } from '@/lib/api';
import { c } from '@/theme';

export default function BlockedScreen() {
  const [users, setUsers] = useState<User[]>();
  const load = useCallback(() => { listBlocked().then(setUsers, toast); }, []);
  useEffect(load, [load]);
  if (!users) return <Notice loading />;
  return (
    <FlatList data={users} keyExtractor={(u) => u.id} contentContainerStyle={{ flexGrow: 1, padding: 16, gap: 12 }}
      ListEmptyComponent={<Notice text="You haven’t blocked anyone." />}
      renderItem={({ item }) => (
        <View style={s.row}>
          <Text style={s.name}>@{item.username}</Text>
          <Button kind="quiet" label="Unblock" onPress={() => { setBlock(item.id, false).then(load, toast); }} />
        </View>
      )} />
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { color: c.text, fontSize: 17, fontWeight: '600' },
});
