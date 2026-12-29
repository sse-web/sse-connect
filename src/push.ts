import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

// Ensure notifications always display a banner and play sound even when the app is open
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export type PushRegistrationResult = {
  token: string | null;
  status: 'granted' | 'denied' | 'missing-project-id' | 'local-only';
};

let channelsReady = false;

export async function ensureNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android' || channelsReady) return;
  try {
    await Notifications.setNotificationChannelAsync('messages', {
      name: 'Messages',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [0, 250, 150, 250],
      lightColor: '#5B4BFF',
      enableVibrate: true,
      showBadge: true,
    });
    await Notifications.setNotificationChannelAsync('calls', {
      name: 'Calls',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [0, 400, 200, 400],
      lightColor: '#5B4BFF',
      enableVibrate: true,
      showBadge: true,
    });
    channelsReady = true;
  } catch (e) {
    console.warn('Notification channel setup failed', e);
  }
}

export async function registerForPushNotifications(): Promise<PushRegistrationResult> {
  try {
    await ensureNotificationChannels();
    const existing = await Notifications.getPermissionsAsync();
    let granted = existing.granted;
    if (!granted) {
      const requested = await Notifications.requestPermissionsAsync();
      granted = requested.granted;
    }
    if (!granted) return { token: null, status: 'denied' };

    const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
    if (!projectId) return { token: null, status: 'missing-project-id' };

    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    return { token, status: 'granted' };
  } catch (e) {
    console.warn('Push token registration failed (local notifications remain active)', e);
    return { token: null, status: 'local-only' };
  }
}

// Backwards-compatible helper
export async function getPushToken(): Promise<string | null> {
  const res = await registerForPushNotifications();
  return res.token;
}

export async function showLocalMessageNotification(
  title: string,
  body: string,
  peer: string
): Promise<void> {
  try {
    await ensureNotificationChannels();
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
        data: { peer },
        ...(Platform.OS === 'android' ? { channelId: 'messages' } : {}),
      },
      trigger: null,
    });
  } catch (e) {
    console.warn('Local notification failed', e);
  }
}

export async function sendTestNotification(): Promise<boolean> {
  try {
    await ensureNotificationChannels();
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) {
      const req = await Notifications.requestPermissionsAsync();
      if (!req.granted) return false;
    }
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'SSE Connect',
        body: 'Notifications are working on this device.',
        sound: 'default',
        ...(Platform.OS === 'android' ? { channelId: 'messages' } : {}),
      },
      trigger: null,
    });
    return true;
  } catch (e) {
    console.warn('Test notification failed', e);
    return false;
  }
}
