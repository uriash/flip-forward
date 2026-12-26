import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CardView } from '@/components/card-view';
import { Notice } from '@/components/ui';
import { getFeed, type Card } from '@/lib/api';
import { c } from '@/theme';

export default function FeedScreen() {
  const [following, setFollowing] = useState(false);
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <View style={s.tabs} role="tablist">
        {[false, true].map((value) => (
          <Pressable key={String(value)} role="tab" aria-selected={following === value} style={s.tab} onPress={() => setFollowing(value)}>
            <Text style={[s.tabText, following === value && { color: c.text }]}>{value ? 'Following' : 'For you'}</Text>
          </Pressable>
        ))}
      </View>
      <Feed key={String(following)} following={following} />
    </SafeAreaView>
  );
}

function Feed({ following }: { following: boolean }) {
  const [cards, setCards] = useState<Card[]>();
  const [error, setError] = useState('');
  const [height, setHeight] = useState(0);
  const [activeId, setActiveId] = useState<string>();
  const [refreshing, setRefreshing] = useState(false);
  const loading = useRef(false);
  const ended = useRef(false);

  const load = useCallback(async (current: Card[]) => {
    if (loading.current) return;
    loading.current = true;
    setError('');
    try {
      const more = await getFeed(following, current.map((x) => x.id));
      ended.current = more.length === 0;
      setCards((now) => {
        const kept = current.length ? now ?? [] : [];
        const ids = new Set(kept.map((x) => x.id));
        return [...kept, ...more.filter((x) => !ids.has(x.id))];
      });
      if (!current.length) setActiveId(more[0]?.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      loading.current = false;
    }
  }, [following]);
  useEffect(() => { load([]); }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load([]);
    setRefreshing(false);
  };
  const onViewable = useRef(({ viewableItems }: { viewableItems: { item: Card }[] }) => {
    if (viewableItems[0]) setActiveId(viewableItems[0].item.id);
  }).current;

  if (error && !cards?.length) return <Notice title="Couldn’t load cards" text={error} action="Try again" onAction={() => load([])} />;
  if (!cards) return <Notice loading />;
  if (!cards.length) {
    return following
      ? <Notice title="Nothing here yet" text="Follow people from their cards, and what they publish shows up here." action="Refresh" onAction={refresh} />
      : <Notice title="No cards yet" text="Be the first to hide something on the back of one." action="Make a card" onAction={() => router.push('/create')} />;
  }
  return (
    <View style={{ flex: 1 }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {height > 0 && (
        <FlatList data={cards} keyExtractor={(x) => x.id} pagingEnabled showsVerticalScrollIndicator={false}
          getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
          windowSize={3} initialNumToRender={2} maxToRenderPerBatch={2}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }} onViewableItemsChanged={onViewable}
          onEndReachedThreshold={2} onEndReached={() => { if (!ended.current) load(cards); }}
          refreshing={refreshing} onRefresh={refresh}
          renderItem={({ item }) => (
            <View style={{ height }}>
              <CardView card={item} active={item.id === activeId}
                onChange={(next) => setCards((all) => all?.map((x) => (x.id === next.id ? next : x)))}
                onRemove={(gone, wholeAuthor) => setCards((all) =>
                  all?.filter((x) => (wholeAuthor ? x.author.id !== gone.author.id : x.id !== gone.id)))} />
            </View>
          )} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', justifyContent: 'center', gap: 24 },
  tab: { minHeight: 44, justifyContent: 'center' },
  tabText: { color: c.muted, fontSize: 17, fontWeight: '700' },
});
