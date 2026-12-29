import { useEffect, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { getPushToken } from './push';
import * as Auth from 'expo-auth-session';
import * as Web from 'expo-web-browser';
import * as Secure from 'expo-secure-store';
import * as FileSystem from 'expo-file-system';
import * as Picker from 'expo-image-picker';
import { io, Socket } from 'socket.io-client';
import { CLIENT_ID, ISSUER, REDIRECT, SOCKET_URL } from './config';
import { openBlob, pickFile, recordVoice } from './attachments';
import { INITIAL_SETTINGS } from './data';
import type { CallLog, ChatThread, Contact, Message, SettingsPrefs } from './types';

Web.maybeCompleteAuthSession();
const CACHE = `${FileSystem.documentDirectory}cache.json`; // offline copy
const discovery = { authorizationEndpoint: `${ISSUER}/authorize`, tokenEndpoint: `${ISSUER}/token` };
const COLORS = [['#8B5CF6', '#EC4899'], ['#3B82F6', '#6366F1'], ['#10B981', '#0EA5E9'], ['#F59E0B', '#EF4444']] as const;
const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const toContact = (u: any): Contact => {
  const name: string = u?.name || 'User';
  return {
    id: u?._id || '', name, shortName: name.split(' ')[0], initials: name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase(),
    photo: u?.picture as string | undefined, colors: COLORS[(name.charCodeAt(0) || 0) % 4], status: 'SSE user', online: false, about: u?.about || '',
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
  const pushToken = useRef<string | null>(null);
  const [online, setOnline] = useState(false);
  const listeners = useRef(new Set<(event: string, data: any) => void>());
  const stale = useRef(false); // token refresh failed for network reasons
  const [request, response, prompt] = Auth.useAuthRequest(
    { clientId: CLIENT_ID, redirectUri: REDIRECT, scopes: ['openid', 'profile', 'email', 'offline_access'] }, discovery);

  const label = (m: any) => (m.image || m.hasImage ? '📷 Photo' : m.kind === 'voice' ? '🎤 Voice message' : m.kind === 'file' ? `📄 ${m.fileName}` : m.text);
  const peerOf = (m: any): string => (m.to.startsWith('g:') || m.from === myId.current ? m.to : m.from);
  const toMessage = (m: any): Message => ({
    sender: m.fromName,
    id: m._id, from: m.from === myId.current ? 'me' : 'them', time: clock(m.at),
    ...(m.image ? { type: 'image', src: { uri: m.image } } : m.hasImage ? { type: 'image' } : m.kind ? { type: m.kind, duration: m.duration, fileName: m.fileName, fileSize: m.fileSize } : { type: 'text', text: m.text }),
  });
  const thread = (peer: string, m: any, unread: number): ChatThread => ({
    id: peer, preview: label(m), time: clock(m.at), unread, messages: [toMessage(m)],
  });

  const call = async (event: string, body: object = {}, quiet = false) => {
    try {
      if (!socket.current?.connected) throw new Error('Not connected. Try again in a moment.');
      const r = await socket.current.timeout(15000).emitWithAck(event, body);
      if (!r.ok) throw new Error(r.error);
      return r.data;
    } catch (e: any) {
      if (!quiet) Alert.alert('SSE Connect', e.message);
      return null;
    }
  };

  const sync = async () => {
    const d = await call('sync', {}, true);
    setSigningIn(false);
    if (!d) return;
    myId.current = d.me._id;
    const people = Object.fromEntries(d.users.map((u: any) => [u._id, toContact(u)]));
    for (const g of d.groups) {
      people[g._id] = { ...toContact(g), isGroup: true, status: `${g.members.length} members`, about: 'Group' };
    }
    setContacts(people);
    setMe(d.me);
    setChats((old) => d.chats
      .map((c: any) => ({ peer: peerOf(c.last), ...c }))
      .filter((c: any) => people[c.peer])
      .sort((a: any, b: any) => b.last.at - a.last.at)
      .map((c: any) => {
        // keep saved history so it is still there offline
        const next = thread(c.peer, c.last, c.unread);
        const saved = old.find((x) => x.id === c.peer)?.messages ?? [];
        next.messages = saved.some((m) => m.id === c.last._id) ? saved : [...saved, ...next.messages];
        return next;
      })
      .concat(d.groups
        .filter((g: any) => !d.chats.some((c: any) => c._id === g._id))
        .map((g: any) => ({ id: g._id, preview: 'New group', time: '', unread: 0, messages: [] }))));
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
          stale.current = false;
        } catch (e) {
          stale.current = !(e instanceof Auth.TokenError);
        }
        cb({ accessToken: token.current?.accessToken, active: AppState.currentState === 'active' });
      },
    });
    socket.current = s;
    s.onAny((event, data) => listeners.current.forEach((fn) => fn(event, data)));
    s.on('connect', async () => {
      setOnline(true);
      sync();
      s.emit('presence', AppState.currentState === 'active');
      pushToken.current = await getPushToken();
      if (pushToken.current) call('push:register', { token: pushToken.current }, true);
    });
    s.on('disconnect', () => setOnline(false));
    s.on('connect_error', (e) => {
      setOnline(false);
      if (e.message === 'UNAUTHORIZED_SOCKET' && !stale.current) return logout();
      if (!s.active) {
        // the server refused, so socket.io will not retry by itself
        setSigningIn(false);
        setTimeout(() => { if (socket.current === s) s.connect(); }, 10000);
      }
    });
    s.on('friend:changed', () => sync());
    s.on('message:new', (m) => {
      const peer = peerOf(m);
      const viewing = active.current === peer;
      setContacts((c) => { if (!c[peer]) sync(); return c; });
      setChats((list) => {
        const old = list.find((x) => x.id === peer);
        const next = thread(peer, m, m.from === myId.current || viewing ? 0 : (old?.unread || 0) + 1);
        next.messages = [...(old?.messages || []), toMessage(m)];
        return [next, ...list.filter((x) => x.id !== peer)];
      });
      if (viewing && m.from !== myId.current) call('read', { peer }, true);
    });
  };

  const open = async (peer: string) => {
    active.current = peer;
    const h = await call('history', { peer }, true);
    if (h) setChats((list) => list.some((x) => x.id === peer)
      ? list.map((x) => (x.id === peer ? { ...x, unread: 0, messages: h.map(toMessage) } : x))
      : list);
  };

  const logout = async () => {
    if (pushToken.current) await call('push:unregister', { token: pushToken.current }, true);
    socket.current?.disconnect();
    token.current = null; active.current = '';
    await Secure.deleteItemAsync('token');
    await FileSystem.deleteAsync(CACHE, { idempotent: true });
    setOnline(false); setSigningIn(false); setMe(null); setContacts({}); setChats([]); setCallLogs([]);
  };

  useEffect(() => {
    (async () => {
      const v = await Secure.getItemAsync('token');
      if (!v) return;
      token.current = new Auth.TokenResponse(JSON.parse(v));
      try {
        // open straight into the saved chats, with or without a network
        const c = JSON.parse(await FileSystem.readAsStringAsync(CACHE));
        myId.current = c.me._id;
        setContacts(c.contacts); setChats(c.chats); setCallLogs(c.callLogs); setMe(c.me);
      } catch {
        setSigningIn(true);
      }
      connect();
    })();
    return () => { socket.current?.disconnect(); };
  }, []);

  useEffect(() => {
    if (!me) return;
    const t = setTimeout(() => {
      FileSystem.writeAsStringAsync(CACHE, JSON.stringify({ me, contacts, chats, callLogs })).catch(() => {});
    }, 500);
    return () => clearTimeout(t);
  }, [me, contacts, chats, callLogs]);

  useEffect(() => {
    if (response?.type !== 'success' || !request) return;
    Auth.exchangeCodeAsync({ clientId: CLIENT_ID, redirectUri: REDIRECT, code: response.params.code, extraParams: { code_verifier: request.codeVerifier! } }, discovery)
      .then(async (t) => { token.current = t; await Secure.setItemAsync('token', JSON.stringify(t.getRequestConfig())); connect(); })
      .catch(() => { setSigningIn(false); Alert.alert('SSE Connect', 'Login failed. Try again.'); });
  }, [response]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { socket.current?.emit('presence', state === 'active'); });
    return () => sub.remove();
  }, []);

  const send = async (to: string, extra: Partial<Message>) => {
    if (extra.type === 'image') {
      const r = await Picker.launchImageLibraryAsync({ base64: true, quality: 0.2 });
      if (!r.canceled) await call('message:send', { to, image: `data:image/jpeg;base64,${r.assets[0].base64}` });
    } else if (extra.type === 'voice' || extra.type === 'file') {
      const body = extra.type === 'voice' ? await recordVoice() : await pickFile();
      if (body) await call('message:send', { to, ...body });
    } else if (extra.text) await call('message:send', { to, text: extra.text });
  };

  const openAttachment = async (id: string, kind: string, name?: string) => {
    const data = await call('message:get', { id });
    if (data) openBlob(data, kind, name).catch(() => Alert.alert('SSE Connect', 'Could not open this.'));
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
    saveProfile: (about: string, prefs: SettingsPrefs) => call('profile:save', { about, prefs }, true),
    online,
    openAttachment,
    request: call,
    listen: (fn: (event: string, data: any) => void) => {
      listeners.current.add(fn);
      return () => { listeners.current.delete(fn); };
    },
    acceptPolicy: async (about: string) => { if ((await call('profile:save', { about, accept: true })) !== null) await sync(); },
    pickBanner: async () => {
      const r = await Picker.launchImageLibraryAsync({ base64: true, quality: 0.2, allowsEditing: true, aspect: [3, 1] });
      if (r.canceled) return;
      const banner = `data:image/jpeg;base64,${r.assets[0].base64}`;
      if (banner.length > 300_000) return Alert.alert('SSE Connect', 'That picture is too large.');
      if ((await call('profile:save', { banner })) !== null) await sync();
    },
    getBanner: (peer: string) => call('profile:get', { peer }, true),
    logCall: async (peer: string, video: boolean, duration: string) => { await call('call:log', { peer, video, duration }); sync(); },
    defaults: INITIAL_SETTINGS,
  };
}
