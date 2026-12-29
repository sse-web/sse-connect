import * as Notifications from 'expo-notifications';

// Returns this phone's Firebase token, or null if notifications are off or not set up
export async function getPushToken(): Promise<string | null> {
  try {
    for (const [id, name] of [['messages', 'Messages'], ['calls', 'Calls']]) {
      await Notifications.setNotificationChannelAsync(id, { name, importance: Notifications.AndroidImportance.MAX, sound: 'default', vibrationPattern: [0, 400, 200, 400] });
    }
    if (!(await Notifications.requestPermissionsAsync()).granted) return null;
    return String((await Notifications.getDevicePushTokenAsync()).data);
  } catch {
    return null;
  }
}
