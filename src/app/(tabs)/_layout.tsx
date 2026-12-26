import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import type { IconName } from '@/components/ui';
import { unreadCount } from '@/lib/api';
import { c } from '@/theme';

const icon = (name: IconName) => ({ color }: { color: unknown }) => <Ionicons name={name} size={25} color={color as string} />;

export default function TabLayout() {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (pathname === '/activity') return setUnread(0);
    const check = () => unreadCount().then(setUnread, () => {});
    check();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') check(); });
    return () => sub.remove();
  }, [pathname]);

  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarShowLabel: false, tabBarActiveTintColor: c.text, tabBarInactiveTintColor: c.muted,
      tabBarStyle: { backgroundColor: c.bg, borderTopColor: c.line },
      tabBarBadgeStyle: { backgroundColor: c.accent, color: c.onAccent },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Cards', tabBarAccessibilityLabel: 'Cards', tabBarIcon: icon('albums') }} />
      <Tabs.Screen name="create" options={{ title: 'New card', tabBarAccessibilityLabel: 'New card', tabBarIcon: icon('add-circle') }} />
      <Tabs.Screen name="activity" options={{ title: 'Activity', tabBarAccessibilityLabel: 'Activity', tabBarIcon: icon('notifications'), tabBarBadge: unread || undefined }} />
      <Tabs.Screen name="me" options={{ title: 'Me', tabBarAccessibilityLabel: 'Me', tabBarIcon: icon('person') }} />
    </Tabs>
  );
}
