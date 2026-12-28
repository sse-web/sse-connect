import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import * as Auth from 'expo-auth-session';
import * as Web from 'expo-web-browser';
import * as Secure from 'expo-secure-store';
import * as Picker from 'expo-image-picker';
import { io, Socket } from 'socket.io-client';
import { CLIENT_ID, ISSUER, REDIRECT, SOCKET_URL } from './config';
import { INITIAL_SETTINGS } from './data';
import type { CallLog, ChatThread, Contact, Message, SettingsPrefs } from './types';

Web.maybeCompleteAuthSession();
const discovery = { authorizationEndpoint: `${ISSUER}/authorize`, tokenEndpoint: `${ISSUER}/token` };
const COLORS = [['#8B5CF6', '#EC4899'], ['#3B82F6', '#6366F1'], ['#10B981', '#0EA5E9'], ['#F59E0B', '#EF4444']] as const;
const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const toContact = (u: any): Contact => {
  const name: string = u?.name || 'User';
  return {
    id: u?._id || '', name, shortName: name.split(' ')[0], initials: name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase(),
    colors: COLORS[(name.charCodeAt(0) || 0) % 4], status: 'SSE user', online: false, about: u?.about || '',
  };
};

export function useBackend() {
  const [me, setMe] = useState<any>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [contacts, setContacts] = useState<Record<string, Contact>>({});
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [callLogs, setCallLogs] = useState<CallLog[]>([]);
  const socket = useRef<Socket | null>(null);
  const token = useRef<Auth.TokenResponse | null>(null);
  const active = useRef('');
  const myId = useRef('');
  const [request, response, prompt] = Auth.useAuthRequest(
    { clientId: CLIENT_ID, redirectUri: REDIRECT, scopes: ['openid', 'profile', 'email', 'offline_access'] }, discovery);

  const toMessage = (m: any): Message => ({
    id: m._id, from: m.from === myId.current ? 'me' : 'them', time: clock(m.at),
    ...(m.image ? { type: 'image', src: { uri: m.image } } : m.hasImage ? { type: 'image' } : { type: 'text', text: m.text }),
  });
  const thread = (peer: string, m: any, unread: number): ChatThread => ({
    id: peer, preview: m.image || m.hasImage ? '📷 Photo' : m.text, time: clock(m.at), unread, messages: [toMessage(m)],
  });

  const call = async (event: string, body: object = {}) => {
    try {
      if (!socket.current?.connected) throw new Error('Not connected. Try again in a moment.');
      const r = await socket.current.timeout(15000).emitWithAck(event, body);
      if (!r.ok) throw new Error(r.error);
      return r.data;
    } catch (e: any) {
      Alert.alert('SSE Connect', e.message);
      return null;
    }
  };

  const sync = async () => {
    const d = await call('sync');
    setSigningIn(false);
    if (!d) return;
    const people = Object.fromEntries(d.users.map((u: any) => [u._id, toContact(u)]));
    setContacts(people);
    setMe(d.me);
    setChats(d.chats
      .map((c: any) => ({ peer: c.last.from === myId.current ? c.last.to : c.last.from, ...c }))
      .filter((c: any) => people[c.peer])
      .sort((a: any, b: any) => b.last.at - a.last.at)
      .map((c: any) => thread(c.peer, c.last, c.unread)));
    setCallLogs(d.calls.filter((l: any) => people[l.peer]).map((l: any) => ({
      id: l._id, contactId: l.peer, direction: 'Outgoing', video: l.video, duration: l.duration,
      time: new Date(l.at).toLocaleDateString() + ', ' + clock(l.at),
    })));
    if (active.current) open(active.current);
  };

  const connect = () => {
    socket.current?.disconnect();
    const s = io(SOCKET_URL, {
      transports: ['websocket'],
      auth: async (cb) => {
        try {
          if (token.current?.shouldRefresh()) {
            token.current = await token.current.refreshAsync({ clientId: CLIENT_ID }, discovery);
            await Secure.setItemAsync('token', JSON.stringify(token.current.getRequestConfig()));
          }
        } catch {}
        cb({ accessToken: token.current?.accessToken });
      },
    });
    socket.current = s;
    s.on('connect', async () => {
      // the ID must be known before messages are mapped
      try {
        const u = await (await fetch(`${ISSUER}/userinfo`, { headers: { Authorization: `Bearer ${token.current?.accessToken}` } })).json();
        myId.current = String(u.sub);
        sync();
      } catch { setSigningIn(false); Alert.alert('SSE Connect', 'Could not load your account.'); }
    });
    s.on('connect_error', (e) => {
      if (e.message === 'UNAUTHORIZED_SOCKET') logout();
      else if (!s.active) {
        // the server refused and socket.io will not retry by itself
        setSigningIn(false);
        Alert.alert('SSE Connect', 'The server is unavailable. Try again shortly.');
      }
    });
    s.on('message:new', (m) => {
      const peer = m.from === myId.current ? m.to : m.from;
      const viewing = active.current === peer;
      setContacts((c) => { if (!c[peer]) sync(); return c; });
      setChats((list) => {
        const old = list.find((x) => x.id === peer);
        const next = thread(peer, m, m.from === myId.current || viewing ? 0 : (old?.unread || 0) + 1);
        next.messages = [...(old?.messages || []), toMessage(m)];
        return [next, ...list.filter((x) => x.id !== peer)];
      });
      if (viewing && m.from !== myId.current) call('read', { peer });
    });
  };

  const open = async (peer: string) => {
    active.current = peer;
    const h = await call('history', { peer });
    if (h) setChats((list) => list.some((x) => x.id === peer)
      ? list.map((x) => (x.id === peer ? { ...x, unread: 0, messages: h.map(toMessage) } : x))
      : list);
  };

  const logout = async () => {
    socket.current?.disconnect();
    token.current = null; active.current = '';
    await Secure.deleteItemAsync('token');
    setSigningIn(false); setMe(null); setContacts({}); setChats([]); setCallLogs([]);
  };

  useEffect(() => {
    Secure.getItemAsync('token').then((v) => { if (v) { setSigningIn(true); token.current = new Auth.TokenResponse(JSON.parse(v)); connect(); } });
    return () => { socket.current?.disconnect(); };
  }, []);

  useEffect(() => {
    if (response?.type !== 'success' || !request) return;
    Auth.exchangeCodeAsync({ clientId: CLIENT_ID, redirectUri: REDIRECT, code: response.params.code, extraParams: { code_verifier: request.codeVerifier! } }, discovery)
      .then(async (t) => { token.current = t; await Secure.setItemAsync('token', JSON.stringify(t.getRequestConfig())); connect(); })
      .catch(() => { setSigningIn(false); Alert.alert('SSE Connect', 'Login failed. Try again.'); });
  }, [response]);

  const send = async (to: string, extra: Partial<Message>) => {
    if (extra.type === 'image') {
      const r = await Picker.launchImageLibraryAsync({ base64: true, quality: 0.2 });
      if (!r.canceled) await call('message:send', { to, image: `data:image/jpeg;base64,${r.assets[0].base64}` });
    } else if (extra.text) await call('message:send', { to, text: extra.text });
    else Alert.alert('Coming soon', 'Voice messages and files are not connected yet.');
  };

  return {
    me, contacts, chats, setChats, callLogs, open, send, logout,
    close: () => { active.current = ''; },
    signingIn,
    login: async () => {
      if (!request || signingIn) return;
      setSigningIn(true);
      try {
        const r = await prompt();
        if (r.type !== 'success') setSigningIn(false);
        if (r.type === 'error') Alert.alert('SSE Connect', r.error?.message || 'Login failed.');
      } catch {
        setSigningIn(false);
      }
    },
    saveProfile: (about: string, prefs: SettingsPrefs) => call('profile:save', { about, prefs }),
    logCall: async (peer: string, video: boolean, duration: string) => { await call('call:log', { peer, video, duration }); sync(); },
    defaults: INITIAL_SETTINGS,
  };
}
