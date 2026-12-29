import './global.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Image,
  ImageSourcePropType,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import * as Notifications from 'expo-notifications';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';
import * as I from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { ASSETS, BANNER, EMOJIS, INITIAL_SETTINGS } from './src/data';
import { useCalls, CallScreen } from './src/calls';
import { Stories } from './src/Stories';
import { Friends } from './src/Friends';
import { CALLS_ENABLED } from './src/config';
import { Onboarding } from './src/Onboarding';
import { sendTestNotification } from './src/push';
import {
  cancelDownload,
  checkForUpdate,
  downloadUpdate,
  fmtBytes,
  installUpdate,
  setAutoUpdateEnabled,
  startUpdates,
  useUpdate,
} from './src/updates';
import { useBackend, toContact } from './src/useBackend';
import type {
  CallState,
  GradientPair,
  HomeTab,
  MediaTab,
  Message,
  ScreenName,
  SettingsPrefs,
  SharedFile,
  SharedLink,
  SheetMode,
  Story,
  TrayMode,
} from './src/types';

const BRAND: GradientPair = ['#6355FF', '#5240F5'];

const formatDuration = (sec: number): string =>
  `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

const BrandLogo = React.memo(({ size = 84 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 88 88" fill="none">
    <Defs>
      <SvgGradient id="brandBubbleGrad" x1="12" y1="10" x2="76" y2="78" gradientUnits="userSpaceOnUse">
        <Stop offset="0" stopColor="#6D5BFF" />
        <Stop offset="1" stopColor="#4F3DF5" />
      </SvgGradient>
    </Defs>
    <Path
      d="M44 10C24.1 10 8 24.4 8 42.2C8 50.6 11.6 58.3 17.5 64L12.5 76.5C12.1 77.5 13.1 78.4 14.1 78L29.1 71.8C33.7 73.5 38.7 74.4 44 74.4C63.9 74.4 80 60 80 42.2C80 24.4 63.9 10 44 10Z"
      fill="url(#brandBubbleGrad)"
    />
    <Circle cx="30" cy="42.5" r="4.8" fill="#FFFFFF" />
    <Circle cx="44" cy="42.5" r="4.8" fill="#FFFFFF" />
    <Circle cx="58" cy="42.5" r="4.8" fill="#FFFFFF" />
  </Svg>
));

const WelcomeWaves = React.memo(() => (
  <View pointerEvents="none" className="absolute bottom-0 left-0 right-0 h-[52%]">
    <Svg width="100%" height="100%" viewBox="0 0 390 420" preserveAspectRatio="none">
      <Defs>
        <SvgGradient id="waveBack" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#DDD6FE" stopOpacity="0.85" />
          <Stop offset="1" stopColor="#C7D2FE" stopOpacity="0.95" />
        </SvgGradient>
        <SvgGradient id="waveFront" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#A5F3FC" stopOpacity="0.55" />
          <Stop offset="0.55" stopColor="#C4B5FD" stopOpacity="0.72" />
          <Stop offset="1" stopColor="#E9D5FF" stopOpacity="0.95" />
        </SvgGradient>
      </Defs>
      <Path
        d="M0 95 C 95 25, 195 155, 300 80 C 340 52, 370 60, 390 75 L 390 420 L 0 420 Z"
        fill="url(#waveBack)"
      />
      <Path
        d="M0 155 C 110 95, 225 180, 330 90 C 355 68, 378 72, 390 85 L 390 420 L 0 420 Z"
        fill="url(#waveFront)"
      />
    </Svg>
  </View>
));

interface BtnProps {
  icon: LucideIcon;
  onPress: () => void;
  label: string;
  color?: string;
  size?: number;
  cls?: string;
}

const Btn = React.memo(
  ({ icon: Ico, onPress, label, color = '#334155', size = 20, cls = 'w-10 h-10' }: BtnProps) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className={`${cls} rounded-full items-center justify-center active:opacity-60`}
    >
      <Ico size={size} color={color} />
    </Pressable>
  )
);

interface AvatarProps {
  uri?: string;
  initials: string;
  colors: GradientPair;
  isGroup?: boolean;
  size?: number;
  showOnline?: boolean;
  showAddBadge?: boolean;
}

const Avatar = React.memo(
  ({
    uri,
    initials,
    colors,
    isGroup = false,
    size = 48,
    showOnline = false,
    showAddBadge = false,
  }: AvatarProps) => {
    const dotSize = Math.max(12, Math.round(size * 0.25));
    return (
      <View style={{ width: size, height: size }}>
        <LinearGradient
          colors={[colors[0], colors[1]]}
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {uri ? (
            <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
          ) : isGroup ? (
            <I.Users size={size * 0.42} color="#FFFFFF" />
          ) : (
            <Text style={{ fontSize: Math.max(13, Math.round(size * 0.34)) }} className="text-white font-bold">
              {initials}
            </Text>
          )}
        </LinearGradient>
        {showAddBadge ? (
          <View
            style={{ width: dotSize + 6, height: dotSize + 6, borderRadius: (dotSize + 6) / 2 }}
            className="absolute -bottom-0.5 -right-0.5 bg-[#5B4BFF] border-2 border-white items-center justify-center"
          >
            <I.Plus size={11} color="#FFFFFF" strokeWidth={3} />
          </View>
        ) : showOnline ? (
          <View
            style={{ width: dotSize, height: dotSize, borderRadius: dotSize / 2 }}
            className="absolute bottom-0 right-0 bg-[#22C55E] border-2 border-white"
          />
        ) : null}
      </View>
    );
  }
);

const Primary = React.memo(({ title, onPress }: { title: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} className="self-stretch active:opacity-85">
    <LinearGradient
      colors={[BRAND[0], BRAND[1]]}
      style={{ borderRadius: 999, paddingVertical: 15, alignItems: 'center' }}
    >
      <Text className="text-white font-semibold text-base">{title}</Text>
    </LinearGradient>
  </Pressable>
));

interface HeaderProps {
  title: string;
  back?: () => void;
  left?: React.ReactNode;
  right?: React.ReactNode;
}

const Header = ({ title, back, left, right }: HeaderProps) => (
  <View className="flex-row items-center px-4 py-2.5 gap-2">
    {back && <Btn icon={I.ArrowLeft} label="Back" onPress={back} />}
    {left}
    <Text className="flex-1 text-[21px] font-bold text-[#18183B]">{title}</Text>
    {right}
  </View>
);

interface RowProps {
  left?: React.ReactNode;
  title: string;
  sub?: React.ReactNode;
  right?: React.ReactNode;
  onPress?: () => void;
}

const Row = ({ left, title, sub, right, onPress }: RowProps) => (
  <Pressable
    onPress={onPress}
    disabled={!onPress}
    className="flex-row items-center gap-3 px-5 py-3 active:bg-slate-50"
  >
    {left}
    <View className="flex-1">
      <Text numberOfLines={1} className="text-[15px] font-bold text-slate-900">
        {title}
      </Text>
      {typeof sub === 'string' ? (
        sub.length > 0 ? (
          <Text numberOfLines={1} className="text-[13px] text-slate-500 mt-0.5">
            {sub}
          </Text>
        ) : null
      ) : (
        sub
      )}
    </View>
    {right}
  </Pressable>
);

interface SheetProps {
  visible: boolean;
  close: () => void;
  children: React.ReactNode;
}

const Sheet = ({ visible, close, children }: SheetProps) => {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable className="flex-1 bg-black/40" onPress={close} />
      <View
        style={{ paddingBottom: Math.max(insets.bottom + 12, 24) }}
        className="bg-white rounded-t-[30px] px-6 pt-5 gap-3"
      >
        <View className="w-10 h-1 rounded-full bg-slate-200 self-center mb-1" />
        {children}
      </View>
    </Modal>
  );
};

interface MessageBubbleProps {
  m: Message;
  isGroup?: boolean;
  isMintTheme: boolean;
  onPhoto: (src: ImageSourcePropType) => void;
  onAttachment: (id: string, kind: string, name?: string) => void;
  onRetry: (m: Message) => void;
}

const MessageBubble = React.memo(
  ({ m, isGroup, isMintTheme, onPhoto, onAttachment, onRetry }: MessageBubbleProps) => {
    const mine = m.from === 'me';
    const isSending = m.status === 'sending';
    const isFailed = m.status === 'failed';
    const bubbleBg = mine
      ? isMintTheme
        ? 'self-end bg-[#DCF8C6]'
        : 'self-end bg-[#5B4BFF]'
      : 'self-start bg-white border border-slate-100';
    const bodyColor = mine && !isMintTheme ? 'text-white' : 'text-slate-800';
    const timeColor = mine
      ? isMintTheme
        ? 'text-emerald-700/70'
        : 'text-indigo-200'
      : 'text-slate-400';

    return (
      <View className={`max-w-[80%] rounded-2xl p-3 ${bubbleBg} ${isSending ? 'opacity-80' : ''}`}>
        {!mine && isGroup && !!m.sender && (
          <Text className="text-xs font-bold text-[#5B4BFF] mb-1">{m.sender}</Text>
        )}
        {m.src ? (
          <Pressable onPress={() => onPhoto(m.src!)}>
            <Image source={m.src} className="w-56 h-36 rounded-xl" resizeMode="cover" />
          </Pressable>
        ) : m.type === 'voice' ? (
          <Pressable
            onPress={() => onAttachment(m.id, 'voice', m.fileName)}
            className="flex-row items-center gap-2"
          >
            <I.Play size={15} color={mine && !isMintTheme ? '#FFFFFF' : '#5B4BFF'} />
            <Text className={bodyColor}>Voice message · {m.duration ?? '0:05'}</Text>
          </Pressable>
        ) : m.type === 'file' ? (
          <Pressable
            onPress={() => onAttachment(m.id, 'file', m.fileName)}
            className="flex-row items-center gap-2"
          >
            <I.FileText size={16} color={mine && !isMintTheme ? '#FFFFFF' : '#5B4BFF'} />
            <Text className={bodyColor}>
              {m.fileName ?? 'Attachment'}
              {m.fileSize ? ` (${m.fileSize})` : ''}
            </Text>
          </Pressable>
        ) : (
          <Text className={bodyColor}>{m.text}</Text>
        )}

        {isFailed ? (
          <Pressable onPress={() => onRetry(m)} className="flex-row items-center gap-1 self-end mt-1">
            <I.RotateCcw size={11} color="#FCA5A5" />
            <Text className="text-[10px] font-semibold text-red-200">Failed · Tap to retry</Text>
          </Pressable>
        ) : (
          <Text className={`text-[10px] self-end mt-1 ${timeColor}`}>
            {m.time}
            {mine ? (isSending ? ' ◷' : ' ✓✓') : ''}
          </Text>
        )}
      </View>
    );
  }
);

interface ChatInputBarProps {
  onSend: (extra: Omit<Message, 'id' | 'from' | 'time'>) => void;
}

// Isolated input bar keeps keystroke state local so typing never re-renders the message FlatList
const ChatInputBar = React.memo(({ onSend }: ChatInputBarProps) => {
  const [text, setText] = useState('');
  const [tray, setTray] = useState<TrayMode>('');

  const handlePrimarySend = () => {
    const trimmed = text.trim();
    if (trimmed) {
      setText('');
      setTray('');
      onSend({ type: 'text', text: trimmed });
    } else {
      setTray('');
      onSend({ type: 'voice', duration: '0:05' });
    }
  };

  return (
    <View>
      {tray === 'emoji' && (
        <View className="flex-row flex-wrap bg-white px-3 py-2 border-t border-slate-100">
          {EMOJIS.map((emoji) => (
            <Pressable key={emoji} className="p-2" onPress={() => setText((prev) => prev + emoji)}>
              <Text className="text-2xl">{emoji}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {tray === 'attach' && (
        <View className="flex-row bg-white py-3 gap-6 justify-center border-t border-slate-100">
          <Pressable
            onPress={() => {
              setTray('');
              onSend({ type: 'image', src: ASSETS.hunza });
            }}
            className="items-center gap-1 active:opacity-70"
          >
            <View className="w-11 h-11 rounded-full bg-indigo-50 items-center justify-center">
              <I.Image size={20} color="#5B4BFF" />
            </View>
            <Text className="text-xs text-slate-600">Photo</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setTray('');
              onSend({ type: 'file', fileName: 'project.pdf', fileSize: '2.4 MB' });
            }}
            className="items-center gap-1 active:opacity-70"
          >
            <View className="w-11 h-11 rounded-full bg-emerald-50 items-center justify-center">
              <I.FileText size={20} color="#10B981" />
            </View>
            <Text className="text-xs text-slate-600">Document</Text>
          </Pressable>
        </View>
      )}

      <View className="flex-row items-center bg-white px-2 py-2 gap-1 border-t border-slate-100">
        <Btn
          icon={I.Plus}
          label="Attach"
          onPress={() => setTray((prev) => (prev === 'attach' ? '' : 'attach'))}
        />
        <View className="flex-1 flex-row items-center rounded-full bg-slate-100 pl-4">
          <TextInput
            value={text}
            onChangeText={setText}
            onSubmitEditing={handlePrimarySend}
            returnKeyType="send"
            blurOnSubmit={false}
            placeholder="Type a message..."
            placeholderTextColor="#94a3b8"
            className="flex-1 py-2.5 text-slate-800"
          />
          <Btn
            icon={I.Smile}
            label="Emoji"
            onPress={() => setTray((prev) => (prev === 'emoji' ? '' : 'emoji'))}
          />
        </View>
        <Btn
          icon={text.trim() ? I.Send : I.Mic}
          label={text.trim() ? 'Send message' : 'Send voice message'}
          color="#FFFFFF"
          cls="w-11 h-11 bg-[#5B4BFF]"
          onPress={handlePrimarySend}
        />
      </View>
    </View>
  );
});

function Main() {
  const api = useBackend();
  const calls = useCalls(api);
  const CONTACTS = api.contacts;
  const self = useMemo(() => toContact(api.me), [api.me]);
  const PROFILE_DEFAULTS = useMemo(
    () => ({
      name: self.name,
      initials: self.initials,
      colors: self.colors,
      photo: self.photo,
      about: self.about,
    }),
    [self]
  );

  const [screen, setScreen] = useState<ScreenName>('welcome');
  const [prevScreen, setPrevScreen] = useState<ScreenName>('home');
  const [tab, setTab] = useState<HomeTab>('chats');
  const [id, setId] = useState<string>('');
  const { chats, setChats, callLogs } = api;
  const [q, setQ] = useState<string>('');
  const [sheet, setSheet] = useState<SheetMode>('');
  const [story, setStory] = useState<Story | null>(null);
  const [photo, setPhoto] = useState<ImageSourcePropType | null>(null);
  const [mediaTab, setMediaTab] = useState<MediaTab>('Media');
  const [call, setCall] = useState<CallState>({ sec: 0, video: false, mute: false, speaker: false });
  const [about, setAbout] = useState<string>('');
  const [editing, setEditing] = useState<boolean>(false);
  const [prefs, setPrefs] = useState<SettingsPrefs>(INITIAL_SETTINGS);
  const update = useUpdate();
  const [cacheSizeMb, setCacheSizeMb] = useState<number>(42.6);
  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');

  const feedRef = useRef<FlatList<Message>>(null);
  const prevMsgCountRef = useRef<number>(0);

  const c = CONTACTS[id] ?? toContact(null);
  const chat = useMemo(
    () => chats.find((x) => x.id === id) ?? { id, preview: '', time: '', unread: 0, messages: [] },
    [chats, id]
  );

  const MEDIA = useMemo(
    () => chat.messages.flatMap((m) => (m.src ? [m.src] : [])),
    [chat.messages]
  );

  const SHARED_FILES = useMemo<SharedFile[]>(
    () =>
      chat.messages
        .filter((m) => m.type === 'file')
        .map((m) => ({
          id: m.id,
          name: m.fileName ?? 'Attachment',
          size: m.fileSize ?? '',
          kind: (m.fileName ?? '').toLowerCase().endsWith('.mp3') ? 'audio' : 'pdf',
        })),
    [chat.messages]
  );

  const SHARED_LINKS = useMemo<SharedLink[]>(() => {
    const found: SharedLink[] = [];
    const urlRegex = /https?:\/\/[^\s]+/gi;
    for (const m of chat.messages) {
      if (!m.text) continue;
      const matches = m.text.match(urlRegex);
      if (!matches) continue;
      for (const url of matches) {
        found.push({
          id: `${m.id}-${found.length}`,
          title: url.replace(/^https?:\/\//i, '').slice(0, 48),
          url,
          domain: url.replace(/^https?:\/\//i, '').split('/')[0] ?? '',
        });
      }
    }
    return found;
  }, [chat.messages]);

  const totalUnread = useMemo(() => chats.reduce((sum, item) => sum + item.unread, 0), [chats]);
  const filteredChats = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return chats;
    return chats.filter((x) => {
      const contact = CONTACTS[x.id];
      return `${contact?.name ?? ''} ${x.preview}`.toLowerCase().includes(query);
    });
  }, [chats, q, CONTACTS]);

  // Smoothly scroll chat to bottom only when new messages arrive or when opening a chat
  useEffect(() => {
    if (screen !== 'chat') {
      prevMsgCountRef.current = 0;
      return;
    }
    const count = chat.messages.length;
    if (count > 0 && count !== prevMsgCountRef.current) {
      const animate = prevMsgCountRef.current > 0;
      prevMsgCountRef.current = count;
      requestAnimationFrame(() => {
        feedRef.current?.scrollToEnd({ animated: animate });
      });
    }
  }, [screen, id, chat.messages.length]);

  useEffect(() => {
    if (screen !== 'call') return;
    const interval = setInterval(() => {
      setCall((v) => ({ ...v, sec: v.sec + 1 }));
    }, 1000);
    return () => clearInterval(interval);
  }, [screen]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (story || photo) {
        setStory(null);
        setPhoto(null);
        return true;
      }
      if (sheet) {
        setSheet('');
        return true;
      }
      if (screen === 'welcome' || screen === 'home') return false;
      if (screen === 'call') {
        endCall();
        return true;
      }
      if (screen === 'profile' || screen === 'media') {
        setEditing(false);
        setScreen(prevScreen);
        return true;
      }
      setScreen('home');
      return true;
    });
    return () => sub.remove();
  }, [screen, prevScreen, sheet, story, photo, call.sec, call.video, id]);

  // Only switch between welcome/home when authentication state actually changes
  const loggedIn = Boolean(api.me?._id);
  useEffect(() => {
    setScreen(loggedIn ? 'home' : 'welcome');
    setSheet('');
  }, [loggedIn]);

  // Sync profile fields from server without kicking the user off their current screen
  useEffect(() => {
    if (!api.me) return;
    setAbout(api.me.about ?? '');
    setPrefs({ ...api.defaults, ...api.me.prefs });
  }, [api.me?._id, api.me?.about]);

  useEffect(() => {
    if (screen === 'home') api.close();
  }, [screen]);

  useEffect(() => startUpdates(), []);

  useEffect(() => {
    setAutoUpdateEnabled(prefs.autoUpdate);
  }, [prefs.autoUpdate]);

  // Open the relevant chat when the user taps a notification
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((res) => {
      const peer = res.notification.request.content.data?.peer;
      if (typeof peer === 'string' && peer.length > 0 && api.me) {
        openChat(peer);
      }
    });
    return () => sub.remove();
  }, [api.me]);

  // Save profile and settings shortly after they change
  useEffect(() => {
    if (!api.me) return;
    const t = setTimeout(() => api.saveProfile(about, prefs), 800);
    return () => clearTimeout(t);
  }, [about, prefs]);

  const [peerBanner, setPeerBanner] = useState<string | null>(null);
  useEffect(() => {
    setPeerBanner(null);
    if (screen === 'profile' && id) api.getBanner(id).then(setPeerBanner);
  }, [screen, id]);

  const navigateWithBack = useCallback(
    (target: ScreenName) => {
      setPrevScreen(screen);
      setScreen(target);
    },
    [screen]
  );

  const openChat = useCallback(
    (nextId: string) => {
      setId(nextId);
      api.open(nextId);
      setChats((list) => list.map((x) => (x.id === nextId ? { ...x, unread: 0 } : x)));
      setSheet('');
      setScreen('chat');
    },
    [api, setChats]
  );

  const sendMessage = useCallback(
    (extra: Omit<Message, 'id' | 'from' | 'time'>) => {
      if (!api.online) {
        Alert.alert('SSE Connect', 'You are offline. Reconnect to send messages.');
        return;
      }
      api.send(id, extra);
    },
    [api, id]
  );

  const handleRetryMessage = useCallback(
    (m: Message) => {
      api.retryMessage(id, m);
    },
    [api, id]
  );

  const handleOpenPhoto = useCallback((src: ImageSourcePropType) => {
    setPhoto(src);
  }, []);

  const handleOpenAttachment = useCallback(
    (msgId: string, kind: string, name?: string) => {
      api.openAttachment(msgId, kind, name);
    },
    [api]
  );

  const startCall = (nextId: string, video: boolean) => {
    calls.start(nextId, video);
  };

  const endCall = () => {
    api.logCall(id, call.video, formatDuration(call.sec));
    setScreen(prevScreen === 'call' ? 'home' : prevScreen);
  };

  const togglePref = (key: keyof SettingsPrefs) => {
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const isViewingSelfProfile = prevScreen === 'home' && tab === 'settings';

  const storiesHeader = useMemo(() => <Stories api={api} />, [api]);

  const pushStatusLabel =
    api.pushStatus === 'granted'
      ? 'Push & local notifications active'
      : api.pushStatus === 'denied'
        ? 'Permission denied — enable in Android Settings'
        : 'Local alerts active (add Firebase for killed-app push)';

  let body: React.ReactNode;

  if (screen === 'welcome') {
    body = (
      <View className="flex-1 bg-white">
        <WelcomeWaves />
        <View className="flex-1 px-7 pb-8 justify-between">
          <View className="flex-1 items-center justify-center gap-3 pt-8">
            <BrandLogo size={88} />
            <Text className="text-[33px] font-extrabold text-[#18183B] mt-2">
              SSE <Text className="text-[#5B4BFF]">Connect</Text>
            </Text>
            <Text className="text-[13.5px] font-medium text-indigo-500">
              Connect  •  Chat  •  Share
            </Text>
          </View>
          <View className="gap-2 pb-2">
            <Primary title="Get Started" onPress={api.login} />
          </View>
        </View>
      </View>
    );
  } else if (screen === 'home') {
    const tabItems: readonly (readonly [HomeTab, string, LucideIcon])[] = [
      ['chats', 'Chats', I.MessageCircle],
      ...(CALLS_ENABLED ? [['calls', 'Calls', I.Phone] as const] : []),
      ['people', 'People', I.Users],
      ['settings', 'Settings', I.Settings],
    ];

    body = (
      <View className="flex-1 bg-white">
        <Header
          title={tab === 'chats' ? 'SSE Connect' : tab[0].toUpperCase() + tab.slice(1)}
          left={tab === 'chats' ? <BrandLogo size={30} /> : undefined}
          right={
            <Btn
              icon={I.Plus}
              label="New chat"
              color="#FFFFFF"
              cls="w-10 h-10 bg-[#5B4BFF]"
              onPress={() => setSheet('new')}
            />
          }
        />

        {tab === 'chats' ? (
          <View className="flex-1">
            {(update.status === 'available' || update.status === 'downloading' || update.status === 'ready') && update.latest && (
              <Pressable
                onPress={() => setSheet('Updates')}
                className="mx-5 mb-3 flex-row items-center justify-between rounded-2xl bg-indigo-50 border border-indigo-100 px-4 py-2.5"
              >
                <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                  <I.Download size={16} color="#5B4BFF" />
                  <View className="flex-1">
                    <Text className="text-xs font-bold text-[#18183B]" numberOfLines={1}>
                      {update.status === 'ready'
                        ? `Update v${update.latest.version} ready to install`
                        : update.status === 'downloading'
                          ? `Updating to v${update.latest.version}...`
                          : `SSE Connect v${update.latest.version} available`}
                    </Text>
                    <Text className="text-[11px] text-slate-500" numberOfLines={1}>
                      {update.status === 'ready'
                        ? 'Tap to install in place (keeps your chats)'
                        : update.patch
                          ? `Small patch · ${fmtBytes(update.patch.size)} instead of ${fmtBytes(update.latest.apk.size)}`
                          : `Full APK · ${fmtBytes(update.latest.apk.size)}`}
                    </Text>
                  </View>
                </View>
                <Text className="text-xs font-bold text-[#5B4BFF]">
                  {update.status === 'ready' ? 'Install' : update.status === 'downloading' ? 'View' : 'Update'}
                </Text>
              </Pressable>
            )}
            <View className="mx-5 mb-3 flex-row items-center rounded-full bg-slate-100 px-4">
              <I.Search size={16} color="#94a3b8" />
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder="Search chats..."
                placeholderTextColor="#94a3b8"
                className="flex-1 py-2.5 px-3 text-slate-800"
              />
              {q.length > 0 && (
                <Pressable onPress={() => setQ('')} hitSlop={8}>
                  <I.X size={16} color="#94a3b8" />
                </Pressable>
              )}
            </View>
            <FlatList
              data={filteredChats}
              keyExtractor={(item) => item.id}
              ListHeaderComponent={storiesHeader}
              keyboardShouldPersistTaps="handled"
              removeClippedSubviews
              initialNumToRender={12}
              maxToRenderPerBatch={10}
              windowSize={7}
              ListEmptyComponent={
                <View className="items-center px-8 py-12 gap-2">
                  <Text className="text-slate-400 text-center">
                    {q.trim() ? 'No matching chats' : 'No chats yet. Add friends in the People tab to start chatting.'}
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const contact = CONTACTS[item.id];
                if (!contact) return null;
                return (
                  <Row
                    onPress={() => openChat(item.id)}
                    left={
                      <Avatar
                        initials={contact.initials}
                        colors={contact.colors}
                        uri={contact.photo}
                        isGroup={contact.isGroup}
                        showOnline={!contact.isGroup && contact.online}
                      />
                    }
                    title={contact.name}
                    sub={
                      item.isVoicePreview ? (
                        <View className="flex-row items-center gap-1 mt-0.5">
                          <I.Mic size={13} color="#5B4BFF" />
                          <Text className="text-[13px] text-slate-500">Voice message</Text>
                        </View>
                      ) : (
                        item.preview
                      )
                    }
                    right={
                      <View className="items-end gap-1.5">
                        <Text
                          className={`text-[11px] ${
                            item.unread > 0 ? 'text-[#5B4BFF] font-semibold' : 'text-slate-400'
                          }`}
                        >
                          {item.time}
                        </Text>
                        {item.unread > 0 ? (
                          <View className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#22C55E] items-center justify-center">
                            <Text className="text-white text-[11px] font-bold">{item.unread}</Text>
                          </View>
                        ) : item.hasCallIcon ? (
                          <I.Phone size={15} color="#94a3b8" />
                        ) : null}
                      </View>
                    }
                  />
                );
              }}
            />
          </View>
        ) : tab === 'calls' ? (
          <FlatList
            data={callLogs}
            keyExtractor={(item) => item.id}
            ListEmptyComponent={<Text className="text-center text-slate-400 py-10">No recent calls</Text>}
            renderItem={({ item }) => {
              const contact = CONTACTS[item.contactId];
              if (!contact) return null;
              return (
                <Row
                  left={
                    <Avatar
                      initials={contact.initials}
                      colors={contact.colors}
                      uri={contact.photo}
                      isGroup={contact.isGroup}
                      showOnline={!contact.isGroup && contact.online}
                    />
                  }
                  title={contact.name}
                  sub={`${item.direction}${item.duration ? ` (${item.duration})` : ''} · ${item.time}`}
                  right={
                    <Btn
                      icon={item.video ? I.Video : I.Phone}
                      label={`Call ${contact.name}`}
                      color="#5B4BFF"
                      onPress={() => startCall(item.contactId, item.video)}
                    />
                  }
                />
              );
            }}
          />
        ) : tab === 'people' ? (
          <Friends api={api} onChat={openChat} />
        ) : (
          <ScrollView className="flex-1">
            <Row
              left={
                <Avatar
                  initials={PROFILE_DEFAULTS.initials}
                  colors={PROFILE_DEFAULTS.colors}
                  uri={PROFILE_DEFAULTS.photo}
                  showOnline
                />
              }
              title={PROFILE_DEFAULTS.name}
              sub={about}
              right={<I.ChevronRight size={18} color="#94a3b8" />}
              onPress={() => navigateWithBack('profile')}
            />
            {(
              [
                ['notifications', 'Notifications'],
                ['callRingtone', 'Call ringtone'],
                ['readReceipts', 'Read receipts'],
                ['lastSeen', 'Last seen'],
              ] as readonly [keyof SettingsPrefs, string][]
            ).map(([k, label]) => (
              <Row
                key={k}
                title={label}
                right={
                  <Switch
                    value={prefs[k]}
                    onValueChange={() => togglePref(k)}
                    trackColor={{ false: '#CBD5E1', true: '#A5B4FC' }}
                    thumbColor={prefs[k] ? '#5B4BFF' : '#F8FAFC'}
                  />
                }
              />
            ))}
            <Row
              left={<I.Bell size={19} color="#5B4BFF" />}
              title="Notification diagnostics"
              sub={pushStatusLabel}
              right={<I.ChevronRight size={18} color="#94a3b8" />}
              onPress={() => setSheet('Notifications')}
            />
            <Row
              left={<I.Download size={19} color="#5B4BFF" />}
              title="App updates"
              sub={
                update.status === 'ready' && update.latest
                  ? `v${update.latest.version} ready to install`
                  : update.status === 'available' && update.latest
                    ? `v${update.latest.version} available${update.patch ? ` (${fmtBytes(update.patch.size)} patch)` : ''}`
                    : `Installed v${update.installed?.versionName ?? '1.1.1'}`
              }
              right={<I.ChevronRight size={18} color="#94a3b8" />}
              onPress={() => setSheet('Updates')}
            />
            <Row
              left={<I.LogOut size={19} color="#EF4444" />}
              title="Log out"
              onPress={() => {
                api.logout();
                setTab('chats');
              }}
            />
          </ScrollView>
        )}

        <View className="flex-row border-t border-slate-100 py-2 bg-white">
          {tabItems.map(([k, label, Ico]) => {
            const active = tab === k;
            return (
              <Pressable
                key={k}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setTab(k)}
                className="flex-1 items-center gap-1 py-0.5"
              >
                <View className="relative">
                  <Ico size={21} color={active ? '#5B4BFF' : '#94a3b8'} />
                  {k === 'chats' && totalUnread > 0 && (
                    <View className="w-2.5 h-2.5 rounded-full bg-[#EF4444] border border-white absolute -top-0.5 -right-1" />
                  )}
                </View>
                <Text className={`text-[11px] ${active ? 'text-[#5B4BFF] font-bold' : 'text-slate-400'}`}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  } else if (screen === 'chat') {
    const isMintTheme = c.bubbleTheme === 'mint';

    body = (
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 bg-[#F9F9FC]"
      >
        <View className="flex-row items-center px-2 py-2 bg-white border-b border-slate-100">
          <Btn icon={I.ArrowLeft} label="Back" onPress={() => setScreen('home')} />
          <Pressable
            className="flex-1 flex-row items-center gap-2.5"
            onPress={() => navigateWithBack('profile')}
          >
            <Avatar
              initials={c.initials}
              colors={c.colors}
              uri={c.photo}
              isGroup={c.isGroup}
              size={40}
              showOnline={!c.isGroup && c.online}
            />
            <View className="flex-1">
              <Text numberOfLines={1} className="font-bold text-slate-900 text-[15px]">
                {c.name}
              </Text>
              <Text className="text-xs text-emerald-500">{c.status}</Text>
            </View>
          </Pressable>
          {CALLS_ENABLED && !c.isGroup && (
            <Btn icon={I.Phone} label="Voice call" onPress={() => startCall(id, false)} />
          )}
          {CALLS_ENABLED && <Btn icon={I.Video} label="Video call" onPress={() => startCall(id, true)} />}
          <Btn icon={I.MoreVertical} label="Media and files" onPress={() => navigateWithBack('media')} />
        </View>

        <FlatList
          ref={feedRef}
          data={chat.messages}
          keyExtractor={(item) => item.clientId ?? item.id}
          contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          removeClippedSubviews
          initialNumToRender={20}
          maxToRenderPerBatch={12}
          windowSize={7}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-16">
              <Text className="text-slate-400 text-sm">Say hello to {c.shortName} 👋</Text>
            </View>
          }
          renderItem={({ item }) => (
            <MessageBubble
              m={item}
              isGroup={c.isGroup}
              isMintTheme={isMintTheme}
              onPhoto={handleOpenPhoto}
              onAttachment={handleOpenAttachment}
              onRetry={handleRetryMessage}
            />
          )}
        />

        <ChatInputBar onSend={sendMessage} />
      </KeyboardAvoidingView>
    );
  } else if (screen === 'call') {
    const controls: readonly [keyof Pick<CallState, 'mute' | 'video' | 'speaker'>, string, LucideIcon][] = [
      ['mute', 'Mute', I.MicOff],
      ['video', 'Video', I.Video],
      ['speaker', 'Speaker', I.Volume2],
    ];

    body = (
      <LinearGradient
        colors={['#1E222B', '#111318']}
        style={{ flex: 1, alignItems: 'center', padding: 28 }}
      >
        {call.video && (
          <Image source={ASSETS.hunza} className="absolute inset-0 w-full h-full opacity-35" resizeMode="cover" />
        )}
        <View className="flex-1 items-center justify-center gap-3">
          <View className="rounded-full border-4 border-white/20 p-1">
            <Avatar initials={c.initials} colors={c.colors} uri={c.photo} isGroup={c.isGroup} size={124} />
          </View>
          <Text className="text-2xl font-bold text-white mt-2">{c.name}</Text>
          <Text className="text-white/75 text-base font-medium">{formatDuration(call.sec)}</Text>
        </View>
        <View className="flex-row gap-7 mb-8">
          {controls.map(([k, label, Ico]) => {
            const active = call[k];
            return (
              <View key={k} className="items-center gap-2">
                <Btn
                  icon={Ico}
                  label={label}
                  color={active ? '#111318' : '#FFFFFF'}
                  cls={`w-14 h-14 ${active ? 'bg-white' : 'bg-white/15'}`}
                  onPress={() => setCall((prev) => ({ ...prev, [k]: !prev[k] }))}
                />
                <Text className="text-xs text-white/90">{label}</Text>
              </View>
            );
          })}
        </View>
        <Btn
          icon={I.PhoneOff}
          label="End call"
          color="#FFFFFF"
          cls="w-16 h-16 bg-red-500"
          onPress={endCall}
        />
      </LinearGradient>
    );
  } else if (screen === 'media') {
    const tabs: readonly MediaTab[] = ['Media', 'Files', 'Links'];
    body = (
      <View className="flex-1 bg-white">
        <Header title="Media & Files" back={() => setScreen(prevScreen)} />
        <View className="flex-row mx-5 p-1 rounded-full bg-slate-100 mb-2">
          {tabs.map((t) => (
            <Pressable
              key={t}
              onPress={() => setMediaTab(t)}
              className={`flex-1 py-2 items-center rounded-full ${mediaTab === t ? 'bg-[#E7E5FF]' : ''}`}
            >
              <Text className={mediaTab === t ? 'text-[#4C3AE8] font-semibold' : 'text-slate-500'}>
                {t}
              </Text>
            </Pressable>
          ))}
        </View>
        <ScrollView>
          {mediaTab === 'Media' &&
            (MEDIA.length > 0 ? (
              <View className="flex-row flex-wrap gap-2 p-4">
                {MEDIA.map((imgSrc, idx) => (
                  <Pressable key={idx} className="w-[31%] aspect-square" onPress={() => setPhoto(imgSrc)}>
                    <Image source={imgSrc} className="w-full h-full rounded-2xl" resizeMode="cover" />
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text className="text-center text-slate-400 py-12">No shared photos yet</Text>
            ))}
          {mediaTab === 'Files' &&
            (SHARED_FILES.length > 0 ? (
              SHARED_FILES.map((file) => (
                <Row
                  key={file.id}
                  onPress={() => api.openAttachment(file.id, 'file', file.name)}
                  left={
                    <View className="w-10 h-10 rounded-xl bg-indigo-50 items-center justify-center">
                      {file.kind === 'audio' ? (
                        <I.Music size={20} color="#EC4899" />
                      ) : (
                        <I.FileText size={20} color="#5B4BFF" />
                      )}
                    </View>
                  }
                  title={file.name}
                  sub={file.size}
                />
              ))
            ) : (
              <Text className="text-center text-slate-400 py-12">No shared files yet</Text>
            ))}
          {mediaTab === 'Links' &&
            (SHARED_LINKS.length > 0 ? (
              SHARED_LINKS.map((link) => (
                <Row
                  key={link.id}
                  onPress={() => Linking.openURL(link.url).catch(() => {})}
                  left={
                    <View className="w-10 h-10 rounded-xl bg-indigo-50 items-center justify-center">
                      <I.Link size={19} color="#5B4BFF" />
                    </View>
                  }
                  title={link.title}
                  sub={link.url}
                />
              ))
            ) : (
              <Text className="text-center text-slate-400 py-12">No shared links yet</Text>
            ))}
        </ScrollView>
      </View>
    );
  } else {
    const profileRows: readonly [SheetMode, LucideIcon, string, string][] = [
      ['Notifications', I.Bell, '#5B4BFF', 'bg-indigo-50'],
      ['Privacy', I.Lock, '#10B981', 'bg-emerald-50'],
      ['Data & Storage', I.Layers, '#0EA5E9', 'bg-sky-50'],
      ['Updates', I.Download, '#6366F1', 'bg-indigo-50'],
      ['Help & Support', I.HelpCircle, '#F59E0B', 'bg-amber-50'],
    ];

    body = (
      <ScrollView className="flex-1 bg-white">
        <View className="relative">
          <Image
            source={
              (isViewingSelfProfile ? api.me?.banner : peerBanner)
                ? { uri: isViewingSelfProfile ? api.me.banner : peerBanner! }
                : BANNER
            }
            className="w-full h-44"
            resizeMode="cover"
          />
          <View className="absolute top-3 left-3 right-3 flex-row justify-between items-center">
            <Btn
              icon={I.ArrowLeft}
              label="Back"
              color="#FFFFFF"
              cls="w-10 h-10 bg-black/40"
              onPress={() => {
                setEditing(false);
                setScreen(prevScreen);
              }}
            />
            <View className="flex-row gap-2">
              {isViewingSelfProfile && (
                <Btn
                  icon={I.Camera}
                  label="Change banner"
                  color="#FFFFFF"
                  cls="w-10 h-10 bg-black/40"
                  onPress={api.pickBanner}
                />
              )}
              <Btn
                icon={I.Settings}
                label="Settings"
                color="#FFFFFF"
                cls="w-10 h-10 bg-black/40"
                onPress={() => setSheet('Notifications')}
              />
            </View>
          </View>
        </View>

        <View className="-mt-7 rounded-t-[30px] bg-white items-center overflow-visible pb-4">
          <View className="-mt-12 rounded-full border-4 border-white shadow-sm">
            <Avatar
              initials={isViewingSelfProfile ? PROFILE_DEFAULTS.initials : c.initials}
              colors={isViewingSelfProfile ? PROFILE_DEFAULTS.colors : c.colors}
              uri={isViewingSelfProfile ? PROFILE_DEFAULTS.photo : c.photo}
              isGroup={!isViewingSelfProfile && c.isGroup}
              size={96}
            />
          </View>
          <Text className="text-xl font-bold text-slate-900 mt-2">
            {isViewingSelfProfile ? PROFILE_DEFAULTS.name : c.name}
          </Text>
          <Text className="text-emerald-500 font-medium text-sm">
            {isViewingSelfProfile ? 'Online' : c.status}
          </Text>
        </View>

        <View className="border-t border-slate-100">
          <Row
            title="About"
            sub={editing ? '' : isViewingSelfProfile ? about : c.about}
            right={
              isViewingSelfProfile ? (
                <Btn
                  icon={editing ? I.Check : I.Pencil}
                  label={editing ? 'Save about' : 'Edit about'}
                  onPress={() => setEditing((prev) => !prev)}
                />
              ) : undefined
            }
          />
          {editing && (
            <TextInput
              value={about}
              onChangeText={setAbout}
              placeholder="Write something about yourself..."
              className="mx-5 mb-3 border border-slate-200 rounded-xl p-3 text-slate-800"
            />
          )}
        </View>

        <View className="border-t border-slate-100 pt-1">
          {profileRows.map(([title, Ico, iconColor, iconBg]) => (
            <Row
              key={title}
              left={
                <View className={`w-10 h-10 rounded-xl ${iconBg} items-center justify-center`}>
                  <Ico size={20} color={iconColor} />
                </View>
              }
              title={title}
              right={<I.ChevronRight size={18} color="#94a3b8" />}
              onPress={() => setSheet(title)}
            />
          ))}
        </View>
      </ScrollView>
    );
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: screen === 'call' ? '#1E222B' : '#FFFFFF' }}
    >
      {api.me && !api.online && (
        <Text className="bg-amber-100 py-1 text-center text-xs font-medium text-amber-900">
          Offline — showing saved chats
        </Text>
      )}
      <Onboarding api={api} />
      <CallScreen calls={calls} api={api} />
      <Modal visible={api.signingIn} transparent animationType="fade" onRequestClose={api.logout}>
        <View className="flex-1 items-center justify-center bg-black/50 px-10">
          <View className="self-stretch items-center gap-3 rounded-3xl bg-white p-7">
            <ActivityIndicator size="large" color="#5B4BFF" />
            <Text className="text-lg font-bold text-[#18183B]">Signing you in…</Text>
            <Text className="text-center text-slate-500">
              The first sign-in can take a minute while the server wakes up.
            </Text>
            <Pressable onPress={api.logout} className="px-6 py-2">
              <Text className="font-semibold text-[#5B4BFF]">Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <StatusBar style={screen === 'call' ? 'light' : 'dark'} />
      {body}

      <Sheet visible={sheet !== ''} close={() => setSheet('')}>
        {sheet === 'login' ? (
          <>
            <Text className="text-xl font-bold text-[#18183B]">Log In to SSE Connect</Text>
            <TextInput
              value={loginEmail}
              onChangeText={setLoginEmail}
              placeholder="Email or phone"
              placeholderTextColor="#94a3b8"
              autoCapitalize="none"
              className="border border-slate-200 rounded-xl p-3 text-slate-800"
            />
            <TextInput
              value={loginPassword}
              onChangeText={setLoginPassword}
              placeholder="Password"
              placeholderTextColor="#94a3b8"
              secureTextEntry
              className="border border-slate-200 rounded-xl p-3 text-slate-800"
            />
            <Primary
              title="Log In"
              onPress={() => {
                setSheet('');
                api.login();
              }}
            />
          </>
        ) : sheet === 'new' ? (
          <>
            <Text className="text-lg font-bold text-[#18183B]">Start a New Chat</Text>
            {Object.values(CONTACTS).length === 0 ? (
              <View className="py-4 gap-3 items-center">
                <Text className="text-slate-500 text-center text-sm">
                  You haven&apos;t added any friends yet.
                </Text>
                <Primary
                  title="Find Friends"
                  onPress={() => {
                    setSheet('');
                    setTab('people');
                  }}
                />
              </View>
            ) : (
              <ScrollView className="max-h-72">
                {Object.values(CONTACTS).map((p) => (
                  <Row
                    key={p.id}
                    left={
                      <Avatar
                        initials={p.initials}
                        colors={p.colors}
                        uri={p.photo}
                        isGroup={p.isGroup}
                        size={38}
                        showOnline={!p.isGroup && p.online}
                      />
                    }
                    title={p.name}
                    sub={p.about}
                    onPress={() => openChat(p.id)}
                  />
                ))}
              </ScrollView>
            )}
          </>
        ) : sheet === 'Notifications' ? (
          <>
            <Text className="text-lg font-bold text-[#18183B]">Notifications</Text>
            <Text className="text-xs text-slate-500 -mt-1">{pushStatusLabel}</Text>
            <Row
              title="Message notifications"
              sub="Show alerts for new messages"
              right={
                <Switch
                  value={prefs.notifications}
                  onValueChange={() => togglePref('notifications')}
                  trackColor={{ false: '#CBD5E1', true: '#A5B4FC' }}
                  thumbColor={prefs.notifications ? '#5B4BFF' : '#F8FAFC'}
                />
              }
            />
            <Row
              title="Call ringtone"
              sub="Play sound for incoming calls"
              right={
                <Switch
                  value={prefs.callRingtone}
                  onValueChange={() => togglePref('callRingtone')}
                  trackColor={{ false: '#CBD5E1', true: '#A5B4FC' }}
                  thumbColor={prefs.callRingtone ? '#5B4BFF' : '#F8FAFC'}
                />
              }
            />
            <Primary
              title="Send Test Notification"
              onPress={async () => {
                await api.refreshPushToken();
                const ok = await sendTestNotification();
                if (!ok) {
                  Alert.alert(
                    'Notifications Disabled',
                    'Please allow notifications for SSE Connect in your phone Settings.'
                  );
                }
              }}
            />
          </>
        ) : sheet === 'Privacy' ? (
          <>
            <Text className="text-lg font-bold text-[#18183B]">Privacy</Text>
            <Row
              title="Read receipts"
              sub="Let contacts see when you've read messages"
              right={
                <Switch
                  value={prefs.readReceipts}
                  onValueChange={() => togglePref('readReceipts')}
                  trackColor={{ false: '#CBD5E1', true: '#A5B4FC' }}
                  thumbColor={prefs.readReceipts ? '#5B4BFF' : '#F8FAFC'}
                />
              }
            />
            <Row
              title="Last seen & online"
              sub="Share your active status"
              right={
                <Switch
                  value={prefs.lastSeen}
                  onValueChange={() => togglePref('lastSeen')}
                  trackColor={{ false: '#CBD5E1', true: '#A5B4FC' }}
                  thumbColor={prefs.lastSeen ? '#5B4BFF' : '#F8FAFC'}
                />
              }
            />
          </>
        ) : sheet === 'Data & Storage' ? (
          <>
            <Text className="text-lg font-bold text-[#18183B]">Data & Storage</Text>
            <Row
              title="Auto-download media"
              sub="Download photos over Wi-Fi automatically"
              right={
                <Switch
                  value={prefs.autoDownloadMedia}
                  onValueChange={() => togglePref('autoDownloadMedia')}
                  trackColor={{ false: '#CBD5E1', true: '#A5B4FC' }}
                  thumbColor={prefs.autoDownloadMedia ? '#5B4BFF' : '#F8FAFC'}
                />
              }
            />
            <Row
              title="Local media cache"
              sub={cacheSizeMb > 0 ? `${cacheSizeMb.toFixed(1)} MB used` : 'Cache cleared (0.0 MB)'}
            />
            <Primary
              title={cacheSizeMb > 0 ? 'Clear Media Cache' : 'Cache Cleared'}
              onPress={() => setCacheSizeMb(0)}
            />
          </>
        ) : sheet === 'Updates' ? (
          <>
            <Text className="text-lg font-bold text-[#18183B]">App Updates</Text>
            <View className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5 gap-1">
              <Text className="text-xs font-semibold text-slate-500">
                Installed: v{update.installed?.versionName ?? '1.1.1'}
                {update.latest ? `  ·  Latest: v${update.latest.version}` : ''}
              </Text>
              <Text className="text-sm font-semibold text-[#18183B]">
                {!update.available
                  ? 'In-app patch updates work on installed Android APK builds.'
                  : update.status === 'checking'
                    ? 'Checking for updates...'
                    : update.status === 'uptodate'
                      ? 'You are on the latest version.'
                      : update.status === 'available' && update.latest
                        ? update.patch
                          ? `Patch available: ${fmtBytes(update.patch.size)} (saves ${fmtBytes(
                              Math.max(0, update.latest.apk.size - update.patch.size)
                            )} vs full APK)`
                          : `Full update available: ${fmtBytes(update.latest.apk.size)}`
                        : update.status === 'downloading'
                          ? update.stage === 'patch'
                            ? 'Applying patch & verifying checksum...'
                            : update.stage === 'check'
                              ? 'Verifying installed APK...'
                              : update.total > 0
                                ? `Downloading ${fmtBytes(update.done)} / ${fmtBytes(update.total)}`
                                : 'Downloading update...'
                          : update.status === 'ready'
                            ? update.usedPatch
                              ? `Patched & verified (${fmtBytes(update.downloaded)} downloaded). Ready to install.`
                              : 'Downloaded & verified. Ready to install.'
                            : update.status === 'installing'
                              ? 'Handing update to Android installer...'
                              : update.status === 'error'
                                ? update.message || 'Update check failed.'
                                : 'Tap below to check for new versions and patches.'}
              </Text>
              {update.status === 'downloading' && update.total > 0 && (
                <View className="h-2 w-full rounded-full bg-slate-200 overflow-hidden mt-1.5">
                  <View
                    className="h-full rounded-full bg-[#5B4BFF]"
                    style={{ width: `${Math.min(100, Math.round((update.done / update.total) * 100))}%` }}
                  />
                </View>
              )}
              {update.needsPermission && (
                <Text className="text-xs text-amber-600 mt-1">
                  Enable "Allow from this source" in Android settings, then return and tap Install.
                </Text>
              )}
              {update.status === 'available' && !update.patch && update.patchNote === 'mismatch' && (
                <Text className="text-xs text-slate-500 mt-1">
                  Installed build differs from the published patch base, so the full APK will be used.
                </Text>
              )}
              {update.latest?.notes ? (
                <Text className="text-xs text-slate-600 mt-1.5 leading-4" numberOfLines={5}>
                  {update.latest.notes}
                </Text>
              ) : null}
            </View>
            <Row
              title="Auto-download on Wi-Fi"
              sub="Download small patches automatically on unmetered networks"
              right={
                <Switch
                  value={prefs.autoUpdate}
                  onValueChange={() => togglePref('autoUpdate')}
                  trackColor={{ false: '#CBD5E1', true: '#A5B4FC' }}
                  thumbColor={prefs.autoUpdate ? '#5B4BFF' : '#F8FAFC'}
                />
              }
            />
            {update.status === 'downloading' ? (
              <Primary title="Cancel Download" onPress={cancelDownload} />
            ) : update.status === 'ready' ? (
              <Primary title="Install Update" onPress={installUpdate} />
            ) : update.status === 'available' ? (
              <Primary
                title={update.patch ? `Download Patch (${fmtBytes(update.patch.size)})` : 'Download Update'}
                onPress={() => void downloadUpdate()}
              />
            ) : (
              <Primary
                title={update.status === 'checking' ? 'Checking...' : 'Check for Updates'}
                onPress={() => void checkForUpdate({ manual: true })}
              />
            )}
          </>
        ) : sheet === 'Help & Support' ? (
          <>
            <Text className="text-lg font-bold text-[#18183B]">Help & Support</Text>
            <Text className="text-slate-600 leading-5">
              SSE Connect v1.1.1 · Package: sse.world.connect
            </Text>
            <Text className="text-slate-500 text-sm leading-5">
              Need help with your account or want to report a bug? Reach out through the SSE World support portal.
            </Text>
            <Primary title="Got It" onPress={() => setSheet('')} />
          </>
        ) : null}
      </Sheet>

      <Modal
        visible={story !== null || photo !== null}
        animationType="fade"
        onRequestClose={() => {
          setStory(null);
          setPhoto(null);
        }}
      >
        <Pressable
          className="flex-1 bg-black justify-center"
          onPress={() => {
            setStory(null);
            setPhoto(null);
          }}
        >
          {(photo ?? story?.img) && (
            <Image
              source={photo ?? (story?.img as ImageSourcePropType)}
              className="w-full h-3/4"
              resizeMode="contain"
            />
          )}
          {story && (
            <Text className="text-white text-center text-base font-medium px-6 py-4">
              {story.name}: {story.caption}
            </Text>
          )}
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}
