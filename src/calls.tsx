import React, { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { mediaDevices, RTCIceCandidate, RTCPeerConnection, RTCSessionDescription, RTCView } from 'react-native-webrtc';
import { saveRecording, startRecording } from './recorder';
import type { useBackend } from './useBackend';

type Api = ReturnType<typeof useBackend>;
type Call = { peer: string; video: boolean; status: 'incoming' | 'calling' | 'connecting' | 'active'; outgoing: boolean };

export function useCalls(api: Api) {
  const [call, setCall] = useState<Call | null>(null);
  const [local, setLocal] = useState<any>(null);
  const [remote, setRemote] = useState<any>(null);
  const [muted, setMuted] = useState(false);
  const [sec, setSec] = useState(0);
  const [recording, setRecording] = useState(false);
  const [peerRecording, setPeerRecording] = useState(false);
  const isRecording = useRef(false);
  const ref = useRef<Call | null>(null);
  const pc = useRef<any>(null);
  const media = useRef<any>(null);
  const ice = useRef<any[]>([]);
  const seconds = useRef(0);

  const update = (c: Call | null) => { ref.current = c; setCall(c); };
  const signal = (to: string, data: object) => api.request('call', { to, data }, true);

  const finish = (tell: boolean) => {
    const c = ref.current;
    if (!c) return;
    if (tell) signal(c.peer, { type: 'end' });
    // auto-save when the call ends, whoever ends it
    if (isRecording.current) { isRecording.current = false; saveRecording(); }
    setRecording(false); setPeerRecording(false);
    if (c.outgoing) api.logCall(c.peer, c.video, `${Math.floor(seconds.current / 60)}:${String(seconds.current % 60).padStart(2, '0')}`);
    pc.current?.close(); pc.current = null;
    media.current?.getTracks().forEach((t: any) => t.stop()); media.current = null;
    ice.current = []; setLocal(null); setRemote(null); setMuted(false);
    update(null);
  };

  const prepare = async (c: Call) => {
    const stream: any = await mediaDevices.getUserMedia({ audio: true, video: c.video ? { facingMode: 'user' } : false });
    if (ref.current !== c) { stream.getTracks().forEach((t: any) => t.stop()); return false; }
    media.current = stream; setLocal(stream);
    return true;
  };

  const peerConnection = async (c: Call) => {
    const iceServers = (await api.request('call:ice', {}, true)) || [{ urls: 'stun:stun.l.google.com:19302' }];
    const p: any = new RTCPeerConnection({ iceServers });
    media.current.getTracks().forEach((t: any) => p.addTrack(t, media.current));
    p.onicecandidate = (e: any) => e.candidate && signal(c.peer, { type: 'ice', candidate: e.candidate });
    p.ontrack = (e: any) => setRemote(e.streams[0]);
    p.onconnectionstatechange = () => {
      if (p.connectionState === 'connected' && ref.current) update({ ...ref.current, status: 'active' });
      if (p.connectionState === 'failed') { Alert.alert('Call failed', 'Could not connect on this network.'); finish(true); }
    };
    pc.current = p;
    return p;
  };

  const flush = async () => { for (const x of ice.current.splice(0)) await pc.current.addIceCandidate(new RTCIceCandidate(x)); };

  const start = async (peer: string, video: boolean) => {
    if (ref.current || api.contacts[peer] === undefined) return;
    if (api.contacts[peer].isGroup) return Alert.alert('SSE Connect', 'Group calls are not available yet.');
    if (!api.online) return Alert.alert('SSE Connect', 'You are offline.');
    const c: Call = { peer, video, status: 'calling', outgoing: true };
    seconds.current = 0; setSec(0); update(c);
    try {
      if (!(await prepare(c))) return;
      if ((await api.request('call', { to: peer, data: { type: 'invite', video } })) === null) finish(false);
    } catch { Alert.alert('SSE Connect', 'Allow camera and microphone access to call.'); finish(false); }
  };

  const accept = async () => {
    const c = ref.current;
    if (!c) return;
    const next: Call = { ...c, status: 'connecting' };
    update(next);
    try {
      if (!(await prepare(next))) return;
      await peerConnection(next);
      signal(next.peer, { type: 'accept' });
    } catch { Alert.alert('SSE Connect', 'Could not start the call.'); finish(true); }
  };

  const handle = async (from: string, d: any) => {
    const c = ref.current;
    if (d.type === 'invite') {
      if (c) return signal(from, { type: 'end' });
      seconds.current = 0; setSec(0);
      return update({ peer: from, video: !!d.video, status: 'incoming', outgoing: false });
    }
    if (!c || c.peer !== from) return;
    if (d.type === 'end') return finish(false);
    if (d.type === 'recording') return setPeerRecording(!!d.on);
    if (d.type === 'ice') { ice.current.push(d.candidate); if (pc.current?.remoteDescription) await flush(); return; }
    if (d.type === 'accept') {
      const next: Call = { ...c, status: 'connecting' };
      update(next);
      const p = await peerConnection(next);
      const offer = await p.createOffer({});
      await p.setLocalDescription(offer);
      signal(from, { type: 'offer', sdp: offer });
    } else if (pc.current) {
      await pc.current.setRemoteDescription(new RTCSessionDescription(d.sdp));
      await flush();
      if (d.type === 'offer') {
        const answer = await pc.current.createAnswer();
        await pc.current.setLocalDescription(answer);
        signal(from, { type: 'answer', sdp: answer });
      }
    }
  };

  const setRec = (on: boolean) => {
    isRecording.current = on; setRecording(on);
    if (ref.current) signal(ref.current.peer, { type: 'recording', on });
  };
  const toggleRecording = async () => {
    if (isRecording.current) { setRec(false); return saveRecording(); }
    const current = ref.current?.peer;
    if (!(await startRecording(() => setRec(false)))) return;
    // the call may have ended while Android was asking for permission
    if (ref.current?.peer !== current) return saveRecording();
    setRec(true);
  };

  const handler = useRef(handle);
  handler.current = handle;
  useEffect(() => api.listen((event, m) => { if (event === 'call') handler.current(m.from, m.data).catch(() => finish(true)); }), []);

  useEffect(() => {
    if (!call) return;
    if (call.status === 'active') {
      const t = setInterval(() => setSec((seconds.current += 1)), 1000);
      return () => clearInterval(t);
    }
    const t = setTimeout(() => finish(true), 45000); // no answer
    return () => clearTimeout(t);
  }, [call?.status]);

  return {
    call, local, remote, muted, sec, start, accept, recording, peerRecording, toggleRecording,
    end: () => finish(true),
    mute: () => { media.current?.getAudioTracks().forEach((t: any) => (t.enabled = muted)); setMuted(!muted); },
    flip: () => media.current?.getVideoTracks()[0]?._switchCamera(),
  };
}

const Round = ({ label, color, onPress }: { label: string; color: string; onPress: () => void }) => (
  <Pressable onPress={onPress} className={`h-20 w-20 items-center justify-center rounded-full ${color}`}>
    <Text className="font-semibold text-white">{label}</Text>
  </Pressable>
);

export function CallScreen({ calls, api }: { calls: ReturnType<typeof useCalls>; api: Api }) {
  const c = calls.call;
  if (!c) return null;
  const status = { incoming: `Incoming ${c.video ? 'video' : 'voice'} call`, calling: 'Ringing…', connecting: 'Connecting…',
    active: `${Math.floor(calls.sec / 60)}:${String(calls.sec % 60).padStart(2, '0')}` }[c.status];
  return (
    <Modal visible animationType="slide" onRequestClose={calls.end}>
      <View className="flex-1 bg-[#111318]">
        {c.video && calls.remote && <RTCView streamURL={calls.remote.toURL()} objectFit="cover" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />}
        <View className="items-center gap-2 pt-20">
          <Text className="text-3xl font-bold text-white">{api.contacts[c.peer]?.name ?? 'SSE user'}</Text>
          <Text className="text-white/70">{status}</Text>
          {(calls.recording || calls.peerRecording) && (
            <Text className="rounded-full bg-red-600 px-3 py-1 text-xs font-semibold text-white">
              ● {calls.recording ? 'You are recording' : 'The other person is recording'}
            </Text>
          )}
        </View>
        {c.video && calls.local && <RTCView streamURL={calls.local.toURL()} mirror zOrder={1} objectFit="cover" style={{ position: 'absolute', right: 16, bottom: 160, width: 110, height: 160 }} />}
        <View className="absolute bottom-12 left-0 right-0 flex-row justify-center gap-3">
          {c.status === 'incoming' ? <Round label="Accept" color="bg-green-600" onPress={calls.accept} /> : (
            <>
              <Round label={calls.muted ? 'Unmute' : 'Mute'} color="bg-white/20" onPress={calls.mute} />
              {c.video && <Round label="Flip" color="bg-white/20" onPress={calls.flip} />}
              {c.status === 'active' && <Round label={calls.recording ? 'Stop' : 'Record'} color={calls.recording ? 'bg-amber-600' : 'bg-white/20'} onPress={calls.toggleRecording} />}
            </>
          )}
          <Round label={c.status === 'incoming' ? 'Decline' : 'End'} color="bg-red-600" onPress={calls.end} />
        </View>
      </View>
    </Modal>
  );
}
