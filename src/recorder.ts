import { Alert } from 'react-native';
import * as MediaLibrary from 'expo-media-library';
import { requestScreenRecordingConsent, startGlobalRecording, stopGlobalRecording } from 'react-native-nitro-screen-recorder';

export async function startRecording(onError: () => void): Promise<boolean> {
  try {
    if (!(await MediaLibrary.requestPermissionsAsync(true)).granted) {
      Alert.alert('SSE Connect', 'Allow access to save recordings on this phone.');
      return false;
    }
    if (!(await requestScreenRecordingConsent())) return false;
    startGlobalRecording({
      options: { enableMic: true, usePreparedConsent: true },
      onRecordingError: (e) => { Alert.alert('Recording failed', e.message); onError(); },
    });
    return true;
  } catch {
    Alert.alert('SSE Connect', 'Could not start recording.');
    return false;
  }
}

// Stops and saves to the phone's gallery. Nothing is uploaded.
export async function saveRecording() {
  try {
    const file = await stopGlobalRecording({ settledTimeMs: 1000 });
    if (!file) throw new Error('No file');
    await MediaLibrary.saveToLibraryAsync(file.path.startsWith('file:') ? file.path : `file://${file.path}`);
    Alert.alert('Recording saved', 'You can find it in your gallery.');
  } catch {
    Alert.alert('SSE Connect', 'The recording could not be saved.');
  }
}
