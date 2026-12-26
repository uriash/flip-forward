import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { ToastHost } from '@/components/toast';
import { Notice } from '@/components/ui';
import { enablePush, listenForPushes } from '@/lib/push';
import { SessionProvider, useSession } from '@/lib/session';
import { isConfigured } from '@/lib/supabase';
import { c } from '@/theme';

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: c.bg, card: c.bg, text: c.text, border: c.line, primary: c.accent } };

export default function RootLayout() {
  return (
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <View style={s.outer}>
        <View style={s.app}>
          {isConfigured
            ? <SessionProvider><Screens /></SessionProvider>
            : <Notice title="Connect Supabase" text="Copy .env.example to .env.local, fill in your project’s two values, then restart the dev server." />}
          <ToastHost />
        </View>
      </View>
    </ThemeProvider>
  );
}

function Screens() {
  const session = useSession();
  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    enablePush(false);
    return listenForPushes();
  }, [userId]);

  if (session === undefined) return <Notice loading />;
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal', headerShadowVisible: false,
      headerTransparent: false, headerStyle: { backgroundColor: c.bg } }}>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="card/[id]" options={{ title: 'Card' }} />
        <Stack.Screen name="user/[id]" options={{ title: 'Profile' }} />
        <Stack.Screen name="blocked" options={{ title: 'Blocked people' }} />
        <Stack.Screen name="comments/[id]" options={{ title: 'Comments', presentation: 'modal' }} />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
      {/* Forwarded links work in both states. */}
      <Stack.Screen name="f/[code]" options={{ headerShown: false }} />
    </Stack>
  );
}

const s = StyleSheet.create({
  outer: { flex: 1, backgroundColor: c.bg },
  app: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
});
