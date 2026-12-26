import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SingleCard } from '@/components/single-card';
import { getCard } from '@/lib/api';

export default function CardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['bottom']}>
      <SingleCard load={useCallback(() => getCard(id), [id])} />
    </SafeAreaView>
  );
}
