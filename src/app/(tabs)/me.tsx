import { router } from 'expo-router';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProfileView } from '@/components/profile-view';
import { toast } from '@/components/toast';
import { Menu } from '@/components/ui';
import { deleteAccount } from '@/lib/api';
import { disablePush } from '@/lib/push';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

export default function MeScreen() {
  const id = useSession()?.user.id;
  const [confirm, setConfirm] = useState(false);
  if (!id) return null;
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ProfileView id={id} ownMenu={[
        { label: 'Blocked people', onPress: () => router.push('/blocked') },
        { label: 'Sign out', onPress: async () => { await disablePush(); await supabase.auth.signOut({ scope: 'local' }); } },
        { label: 'Delete account', danger: true, onPress: () => setConfirm(true) },
      ]} />
      <Menu title="This permanently deletes your cards, comments and forwards." items={confirm ? [
        { label: 'Delete my account', danger: true, onPress: () => { deleteAccount(id).catch(toast); } },
      ] : null} onClose={() => setConfirm(false)} />
    </SafeAreaView>
  );
}
