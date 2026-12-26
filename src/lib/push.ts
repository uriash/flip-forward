import Constants, { ExecutionEnvironment } from 'expo-constants';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { setPushToken } from './api';

// Push doesn't exist on web, and just importing the module fails in Expo Go on Android.
const supported = Platform.OS === 'ios' ||
  (Platform.OS === 'android' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient);
const load = () => import('expo-notifications');
let token: string | null = null;

/** ask: show the permission prompt. Without it, only re-registers someone who already agreed. */
export async function enablePush(ask: boolean) {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!supported || !projectId || token) return;
  try {
    const N = await load();
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync('default', { name: 'Activity', importance: N.AndroidImportance.DEFAULT });
    }
    let { granted } = await N.getPermissionsAsync();
    if (!granted && ask) granted = (await N.requestPermissionsAsync()).granted;
    if (!granted) return;
    const value = (await N.getExpoPushTokenAsync({ projectId })).data;
    await setPushToken(value, true);
    token = value;
  } catch (e) {
    console.warn('Push notifications are unavailable', e);
  }
}

export async function disablePush() {
  if (token) await setPushToken(token, false).catch(() => {});
  token = null;
}

/** Shows pushes while the app is open, and opens the right screen when one is tapped. */
export function listenForPushes() {
  if (!supported) return () => {};
  let remove = () => {};
  let handled = '';
  let stopped = false;
  load().then((N) => {
    if (stopped) return;
    N.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true,
      }),
    });
    const open = (r: import('expo-notifications').NotificationResponse | null) => {
      const url = r?.notification.request.content.data?.url;
      if (!r || r.notification.request.identifier === handled || typeof url !== 'string') return;
      handled = r.notification.request.identifier;
      if (/^\/(card|user)\/[\w-]+$/.test(url)) router.push(url as never);
    };
    open(N.getLastNotificationResponse());
    const sub = N.addNotificationResponseReceivedListener(open);
    remove = () => sub.remove();
  }).catch((e) => console.warn('Push notifications are unavailable', e));
  return () => { stopped = true; remove(); };
}
