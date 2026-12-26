import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { REPORT_REASONS } from '@/components/card-view';
import { toast } from '@/components/toast';
import { IconButton, Menu, Notice, type MenuItem } from '@/components/ui';
import { addComment, deleteComment, listComments, report, type Comment } from '@/lib/api';
import { ago } from '@/lib/time';
import { c } from '@/theme';

export default function CommentsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [items, setItems] = useState<Comment[]>();
  const [error, setError] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const load = useCallback(() => {
    setError('');
    return listComments(id).then(setItems, (e) => setError(e.message));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const send = async () => {
    if (!body.trim() || busy) return;
    setBusy(true);
    try {
      await addComment(id, body);
      setBody('');
      await load();
    } catch (e) {
      toast(e);
    } finally {
      setBusy(false);
    }
  };
  const options = (x: Comment): MenuItem[] => x.can_delete
    ? [{ label: 'Delete comment', danger: true, onPress: () => { deleteComment(x.id).then(load, toast); } }]
    : REPORT_REASONS.map((reason) => ({ label: `Report: ${reason}`,
        onPress: () => { report(id, reason, x.id).then(() => toast('Reported. Thank you.'), toast); } }));

  if (error) return <Notice title="Couldn’t load comments" text={error} action="Try again" onAction={load} />;
  if (!items) return <Notice loading />;
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={100}>
        <FlatList data={items} keyExtractor={(x) => x.id} contentContainerStyle={{ flexGrow: 1, padding: 16, gap: 18 }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Notice title="No comments yet" text="Only people who flipped the card can read these." />}
          renderItem={({ item }) => (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.author}>@{item.author.username} <Text style={{ color: c.muted, fontWeight: '400' }}>{ago(item.created_at)}</Text></Text>
                <Text style={s.body}>{item.body}</Text>
              </View>
              <IconButton icon="ellipsis-horizontal" size={18} color={c.muted} label="Comment options" onPress={() => setMenu(options(item))} />
            </View>
          )} />
        <View style={s.composer}>
          <TextInput style={s.input} value={body} onChangeText={setBody} maxLength={500} multiline
            placeholder="Add a comment" placeholderTextColor={c.muted} aria-label="Add a comment" />
          <IconButton icon="arrow-up-circle" size={34} label="Send" color={body.trim() && !busy ? c.accent : c.muted} onPress={send} />
        </View>
      </KeyboardAvoidingView>
      <Menu items={menu} onClose={() => setMenu(null)} />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  author: { color: c.text, fontSize: 14, fontWeight: '700' },
  body: { color: c.text, fontSize: 16, lineHeight: 22 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: c.line },
  input: { flex: 1, backgroundColor: c.surface, color: c.text, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 11, fontSize: 16, maxHeight: 120 },
});
