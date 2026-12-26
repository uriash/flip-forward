import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthForm } from '@/components/auth-form';
import { SideView } from '@/components/side-view';
import { SingleCard } from '@/components/single-card';
import { Button, Notice } from '@/components/ui';
import { openForward, previewForward, type Preview } from '@/lib/api';
import { useSession } from '@/lib/session';
import { c } from '@/theme';

/** Where forwarded links land. Signing in here swaps to <SingleCard>, whose load counts the forward. */
export default function ForwardScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const session = useSession();
  const load = useCallback(() => openForward(code), [code]);
  if (!session) return <Visitor code={code} />;
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <SingleCard key={code} load={load} />
      <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
        <Button kind="quiet" label="See more cards" onPress={() => router.replace('/')} />
      </View>
    </SafeAreaView>
  );
}

function Visitor({ code }: { code: string }) {
  const [preview, setPreview] = useState<Preview | null>();
  const [error, setError] = useState('');
  const load = useCallback(() => {
    setError('');
    previewForward(code).then(setPreview, (e) => setError(e.message));
  }, [code]);
  useEffect(load, [load]);

  if (error) return <Notice title="Couldn’t open this card" text={error} action="Try again" onAction={load} />;
  if (preview === undefined) return <Notice loading />;
  if (!preview) return <Notice title="This link is no longer valid" text="The card may have been deleted." action="Go to Flip Forward" onAction={() => router.replace('/')} />;
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
          <View style={{ height: 380, borderRadius: 24, overflow: 'hidden' }}>
            <SideView side={preview.front} playing />
          </View>
          <Text style={{ color: c.text, fontSize: 24, fontWeight: '800' }}>This card has a hidden side</Text>
          <Text style={{ color: c.muted, fontSize: 16, lineHeight: 23 }}>
            @{preview.sender} sent you a card by @{preview.author}. Join to help them unlock it and flip cards of your own.
          </Text>
          <AuthForm />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
