import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { type Card } from '@/lib/api';
import { CardView } from './card-view';
import { Notice } from './ui';

export const goHome = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** Loads and shows one card. `load` must be stable. */
export function SingleCard({ load }: { load: () => Promise<Card> }) {
  const [card, setCard] = useState<Card>();
  const [error, setError] = useState('');
  const start = useCallback(() => {
    setError('');
    load().then(setCard, (e) => setError(e.message));
  }, [load]);
  useEffect(start, [start]);
  if (error) return <Notice title="Couldn’t open this card" text={error} action="Go to cards" onAction={() => router.replace('/')} />;
  if (!card) return <Notice loading />;
  return <CardView card={card} active onChange={setCard} onRemove={goHome} />;
}
