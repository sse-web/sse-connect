import { Alert } from 'react-native';
import { Audio } from 'expo-av';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

const B64 = { encoding: FileSystem.EncodingType.Base64 };
let busy = false;
let playing: Audio.Sound | null = null;

export async function recordVoice(): Promise<{ audio: string; duration: string } | null> {
  if (busy) return null;
  busy = true;
  try {
    if (!(await Audio.requestPermissionsAsync()).granted) return null;
    await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
    const base = Audio.RecordingOptionsPresets.HIGH_QUALITY;
    const { recording } = await Audio.Recording.createAsync({ ...base, android: { ...base.android, numberOfChannels: 1, bitRate: 32000 } });
    let status: any;
    const stop = async () => { status ??= await recording.stopAndUnloadAsync(); };
    const limit = setTimeout(stop, 60000);
    const send = await new Promise<boolean>((done) => Alert.alert('Recording…', 'Up to 60 seconds. Tap Send when you finish.', [
      { text: 'Cancel', style: 'cancel', onPress: () => done(false) }, { text: 'Send', onPress: () => done(true) },
    ], { cancelable: false }));
    clearTimeout(limit);
    await stop();
    if (!send) return null;
    const sec = Math.max(1, Math.round((status?.durationMillis || 0) / 1000));
    const audio = await FileSystem.readAsStringAsync(recording.getURI()!, B64);
    return { audio, duration: `0:${String(Math.min(sec, 59)).padStart(2, '0')}` };
  } catch {
    Alert.alert('SSE Connect', 'Could not record.');
    return null;
  } finally {
    busy = false;
  }
}

export async function pickFile(): Promise<{ file: string; fileName: string; fileSize: string } | null> {
  const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
  if (r.canceled) return null;
  const a = r.assets[0];
  if ((a.size ?? 0) > 500_000) { Alert.alert('SSE Connect', 'Files must be under 500 KB.'); return null; }
  const file = await FileSystem.readAsStringAsync(a.uri, B64);
  return { file, fileName: a.name, fileSize: `${Math.ceil((a.size ?? 0) / 1024)} KB` };
}

export async function openBlob(data: string, kind: string, name = 'file') {
  const safe = kind === 'voice' ? 'voice.m4a' : name.replace(/[^\w.\- ]/g, '_');
  const path = `${FileSystem.cacheDirectory}${safe}`;
  await FileSystem.writeAsStringAsync(path, data, B64);
  if (kind !== 'voice') return Sharing.shareAsync(path);
  await playing?.unloadAsync();
  await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
  playing = (await Audio.Sound.createAsync({ uri: path }, { shouldPlay: true })).sound;
}
