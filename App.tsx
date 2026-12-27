import './global.css';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Image, KeyboardAvoidingView, Modal, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as I from 'lucide-react-native';
import * as D from './data';

const { CONTACTS, STORIES, state, AUTO_REPLIES, EMOJIS, BANNER, MEDIA } = D as any;
const BRAND = ['#6355FF', '#5240F5'] as const;
const now = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

const Btn = ({ icon: Ico, onPress, label, color = '#334155', size = 20, cls = 'w-10 h-10' }: any) => (
  <Pressable accessibilityLabel={label} onPress={onPress} className={`${cls} rounded-full items-center justify-center active:opacity-50`}>
    <Ico size={size} color={color} />
  </Pressable>
);
const Avatar = ({ c, size = 48 }: any) => (
  <LinearGradient colors={c.colors} style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
    {c.isGroup ? <I.Users size={size * 0.42} color="white" /> : <Text className="text-white font-bold">{c.initials}</Text>}
  </LinearGradient>
);
const Primary = ({ title, onPress }: any) => (
  <Pressable onPress={onPress} className="self-stretch active:opacity-80">
    <LinearGradient colors={BRAND} style={{ borderRadius: 99, paddingVertical: 15, alignItems: 'center' }}>
      <Text className="text-white font-semibold text-base">{title}</Text>
    </LinearGradient>
  </Pressable>
);
const Header = ({ title, back, right }: any) => (
  <View className="flex-row items-center px-3 py-2 gap-2">
    {back && <Btn icon={I.ArrowLeft} label="Back" onPress={back} />}
    <Text className="flex-1 text-[21px] font-bold text-[#18183B] px-2">{title}</Text>
    {right}
  </View>
);
const Row = ({ left, title, sub, right, onPress }: any) => (
  <Pressable onPress={onPress} className="flex-row items-center gap-3 px-5 py-3 active:bg-slate-50">
    {left}
    <View className="flex-1">
      <Text className="text-[15px] font-bold text-slate-900">{title}</Text>
      {!!sub && <Text numberOfLines={1} className="text-[13px] text-slate-500">{sub}</Text>}
    </View>
    {right}
  </Pressable>
);
const Sheet = ({ visible, close, children }: any) => (
  <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
    <Pressable className="flex-1 bg-black/40" onPress={close} />
    <View className="bg-white rounded-t-[30px] p-6 gap-3">{children}</View>
  </Modal>
);

function Main() {
  const [screen, setScreen] = useState('welcome');
  const [tab, setTab] = useState('chats');
  const [id, setId] = useState('ayesha');
  const [chats, setChats] = useState<any[]>(state.chats);
  const [q, setQ] = useState('');
  const [text, setText] = useState('');
  const [tray, setTray] = useState('');
  const [sheet, setSheet] = useState('');
  const [story, setStory] = useState<any>(null);
  const [photo, setPhoto] = useState('');
  const [mediaTab, setMediaTab] = useState('Media');
  const [call, setCall] = useState<any>({ sec: 0 });
  const [about, setAbout] = useState(state.profileAbout);
  const [editing, setEditing] = useState(false);
  const [prefs, setPrefs] = useState<any>(state.settings);
  const feed = useRef<ScrollView>(null);
  const c = CONTACTS[id];
  const chat = chats.find((x) => x.id === id) || { id, messages: [] };

  const open = (next: string) => { setId(next); setChats((l) => l.map((x) => (x.id === next ? { ...x, unread: 0 } : x))); setTray(''); setSheet(''); setScreen('chat'); };
  const push = (to: string, m: any) => setChats((l) => {
    const old = l.find((x) => x.id === to) || { id: to, messages: [], unread: 0 };
    return [{ ...old, preview: m.text || 'Photo', time: m.time, isVoicePreview: false, messages: [...old.messages, m] }, ...l.filter((x) => x.id !== to)];
  });
  const send = (extra: any) => {
    const to = id;
    push(to, { id: String(Date.now()), from: 'me', time: now(), ...extra });
    setText(''); setTray('');
    setTimeout(() => push(to, { id: `r${Date.now()}`, from: 'them', sender: CONTACTS[to].shortName, time: now(), text: AUTO_REPLIES[Math.floor(Math.random() * AUTO_REPLIES.length)] }), 1500);
  };
  const startCall = (next: string, video: boolean) => { setId(next); setCall({ sec: 0, video }); setScreen('call'); };

  useEffect(() => { if (screen !== 'call') return; const t = setInterval(() => setCall((v: any) => ({ ...v, sec: v.sec + 1 })), 1000); return () => clearInterval(t); }, [screen]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'welcome' || screen === 'home') return false;
      setScreen(screen === 'chat' || screen === 'profile' && tab === 'settings' ? 'home' : 'chat'); return true;
    });
    return () => sub.remove();
  }, [screen, tab]);

  let body;
  if (screen === 'welcome') body = (
    <LinearGradient colors={['#FFFFFF', '#FFFFFF', '#E7E5FF']} style={{ flex: 1, padding: 28 }}>
      <View className="flex-1 items-center justify-center gap-3">
        <LinearGradient colors={BRAND} style={{ padding: 22, borderRadius: 32 }}><I.MessageCircle size={52} color="white" /></LinearGradient>
        <Text className="text-[32px] font-extrabold text-[#18183B]">SSE <Text className="text-[#5B4BFF]">Connect</Text></Text>
        <Text className="text-[13.5px] font-medium text-indigo-500">Connect  •  Chat  •  Share</Text>
      </View>
      <Primary title="Get Started" onPress={() => setScreen('home')} />
      <Pressable className="py-4 items-center" onPress={() => setSheet('login')}><Text className="text-[#4F40E8] font-semibold">Log In</Text></Pressable>
    </LinearGradient>
  );
  else if (screen === 'home') body = (
    <View className="flex-1">
      <Header title={tab === 'chats' ? 'SSE Connect' : tab[0].toUpperCase() + tab.slice(1)} right={<Btn icon={I.Plus} label="New chat" color="white" cls="w-10 h-10 bg-[#5B4BFF] mr-2" onPress={() => setSheet('new')} />} />
      <ScrollView className="flex-1">
        {tab === 'chats' && <>
          <View className="mx-5 mb-3 flex-row items-center rounded-full bg-slate-100 px-4">
            <I.Search size={16} color="#94a3b8" />
            <TextInput value={q} onChangeText={setQ} placeholder="Search chats..." placeholderTextColor="#94a3b8" className="flex-1 py-2.5 px-3 text-slate-800" />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}>
            {STORIES.map((st: any) => (
              <Pressable key={st.id} onPress={() => setStory(st)} className="items-center gap-1">
                <View className="rounded-full border-2 border-[#7D6BFF] p-0.5"><Avatar c={st} /></View>
                <Text className="text-[11px] text-slate-600">{st.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {chats.filter((x) => `${CONTACTS[x.id].name} ${x.preview}`.toLowerCase().includes(q.toLowerCase())).map((x) => (
            <Row key={x.id} onPress={() => open(x.id)} left={<Avatar c={CONTACTS[x.id]} />} title={CONTACTS[x.id].name} sub={x.isVoicePreview ? '🎤 Voice message' : x.preview}
              right={<View className="items-end gap-1"><Text className="text-[11px] text-slate-400">{x.time}</Text>{x.unread > 0 && <View className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#22C55E] items-center justify-center"><Text className="text-white text-[11px] font-bold">{x.unread}</Text></View>}</View>} />
          ))}
        </>}
        {tab === 'calls' && state.callLogs.map((l: any, n: number) => (
          <Row key={n} left={<Avatar c={CONTACTS[l.contactId]} />} title={CONTACTS[l.contactId].name} sub={`${l.direction} · ${l.time || ''}`} right={<Btn icon={I.Phone} label="Call" color="#5B4BFF" onPress={() => startCall(l.contactId, false)} />} />
        ))}
        {tab === 'people' && Object.values(CONTACTS).map((p: any) => <Row key={p.id} left={<Avatar c={p} />} title={p.name} sub={p.about} onPress={() => open(p.id)} />)}
        {tab === 'settings' && <>
          <Row title="My profile" sub={about} onPress={() => setScreen('profile')} />
          {Object.keys(prefs).map((k) => <Row key={k} title={{ notifications: 'Notifications', callRingtone: 'Call ringtone', readReceipts: 'Read receipts', lastSeen: 'Last seen' }[k] || k} right={<Switch value={prefs[k]} onValueChange={(v) => setPrefs({ ...prefs, [k]: v })} />} />)}
          <Row title="Log out" onPress={() => { setScreen('welcome'); setTab('chats'); }} />
        </>}
      </ScrollView>
      <View className="flex-row border-t border-slate-100 py-2">
        {[['chats', 'Chats', I.MessageCircle], ['calls', 'Calls', I.Phone], ['people', 'People', I.Users], ['settings', 'Settings', I.Settings]].map(([k, l, Ico]: any) => (
          <Pressable key={k} onPress={() => setTab(k)} className="flex-1 items-center gap-1"><Ico size={21} color={tab === k ? '#5B4BFF' : '#94a3b8'} /><Text className={`text-[11px] ${tab === k ? 'text-[#5B4BFF] font-bold' : 'text-slate-400'}`}>{l}</Text></Pressable>
        ))}
      </View>
    </View>
  );
  else if (screen === 'chat') body = (
    <KeyboardAvoidingView behavior="padding" className="flex-1 bg-[#F9F9FC]">
      <View className="flex-row items-center px-2 py-2 bg-white border-b border-slate-100">
        <Btn icon={I.ArrowLeft} label="Back" onPress={() => setScreen('home')} />
        <Pressable className="flex-1 flex-row items-center gap-2" onPress={() => setScreen('profile')}>
          <Avatar c={c} size={40} />
          <View className="flex-1"><Text numberOfLines={1} className="font-bold text-slate-900">{c.name}</Text><Text className="text-xs text-emerald-500">{c.status}</Text></View>
        </Pressable>
        {!c.isGroup && <Btn icon={I.Phone} label="Voice call" onPress={() => startCall(id, false)} />}
        <Btn icon={I.Video} label="Video call" onPress={() => startCall(id, true)} />
        <Btn icon={I.MoreVertical} label="Media and files" onPress={() => setScreen('media')} />
      </View>
      <ScrollView ref={feed} onContentSizeChange={() => feed.current?.scrollToEnd()} contentContainerStyle={{ padding: 16, gap: 10 }}>
        {chat.messages.map((m: any) => {
          const mine = m.from === 'me';
          return (
            <View key={m.id} className={`max-w-[80%] rounded-2xl p-3 ${mine ? 'self-end bg-[#5B4BFF]' : 'self-start bg-white border border-slate-100'}`}>
              {!mine && c.isGroup && <Text className="text-xs font-bold text-[#5B4BFF]">{m.sender}</Text>}
              {m.src ? <Pressable onPress={() => setPhoto(m.src)}><Image source={{ uri: m.src }} className="w-56 h-36 rounded-xl" /></Pressable>
                : <Text className={mine ? 'text-white' : 'text-slate-800'}>{m.text || (m.type === 'voice' ? `▶ Voice message ${m.duration || ''}` : m.fileName || 'Attachment')}</Text>}
              <Text className={`text-[10px] self-end ${mine ? 'text-indigo-200' : 'text-slate-400'}`}>{m.time}</Text>
            </View>
          );
        })}
      </ScrollView>
      {tray === 'emoji' && <View className="flex-row flex-wrap bg-white p-2">{EMOJIS.map((e: string) => <Pressable key={e} className="p-2" onPress={() => setText((t) => t + e)}><Text className="text-2xl">{e}</Text></Pressable>)}</View>}
      {tray === 'attach' && <View className="flex-row bg-white p-2 gap-4 justify-center">
        <Btn icon={I.Image} label="Send sample photo" onPress={() => send({ type: 'image', src: MEDIA[0] })} />
        <Btn icon={I.FileText} label="Send sample file" onPress={() => send({ type: 'file', text: '📄 project.pdf' })} />
      </View>}
      <View className="flex-row items-center bg-white px-2 py-2 gap-1">
        <Btn icon={I.Plus} label="Attach" onPress={() => setTray(tray === 'attach' ? '' : 'attach')} />
        <View className="flex-1 flex-row items-center rounded-full bg-slate-100 pl-4">
          <TextInput value={text} onChangeText={setText} placeholder="Type a message..." placeholderTextColor="#94a3b8" className="flex-1 py-2 text-slate-800" />
          <Btn icon={I.Smile} label="Emoji" onPress={() => setTray(tray === 'emoji' ? '' : 'emoji')} />
        </View>
        <Btn icon={text.trim() ? I.Send : I.Mic} label="Send" color="white" cls="w-11 h-11 bg-[#5B4BFF]" onPress={() => send(text.trim() ? { text: text.trim() } : { type: 'voice', duration: '0:05' })} />
      </View>
    </KeyboardAvoidingView>
  );
  else if (screen === 'call') body = (
    <LinearGradient colors={['#1E222B', '#111318']} style={{ flex: 1, alignItems: 'center', padding: 28 }}>
      {call.video && <Image source={{ uri: MEDIA[0] }} className="absolute inset-0 opacity-40" />}
      <View className="flex-1 items-center justify-center gap-3">
        <Avatar c={c} size={128} />
        <Text className="text-2xl font-bold text-white">{c.name}</Text>
        <Text className="text-white/70">{String(Math.floor(call.sec / 60)).padStart(2, '0')}:{String(call.sec % 60).padStart(2, '0')}</Text>
      </View>
      <View className="flex-row gap-7 mb-8">
        {[['mute', 'Mute', I.MicOff], ['video', 'Video', I.Video], ['speaker', 'Speaker', I.Volume2]].map(([k, l, Ico]: any) => (
          <View key={k} className="items-center gap-2">
            <Btn icon={Ico} label={l} color={call[k] ? '#111318' : 'white'} cls={`w-14 h-14 ${call[k] ? 'bg-white' : 'bg-white/10'}`} onPress={() => setCall({ ...call, [k]: !call[k] })} />
            <Text className="text-xs text-white">{l}</Text>
          </View>
        ))}
      </View>
      <Btn icon={I.PhoneOff} label="End call" color="white" cls="w-16 h-16 bg-red-500" onPress={() => setScreen('chat')} />
    </LinearGradient>
  );
  else if (screen === 'media') body = (
    <View className="flex-1">
      <Header title="Media & Files" back={() => setScreen('chat')} />
      <View className="flex-row mx-5 p-1 rounded-full bg-slate-50">
        {['Media', 'Files', 'Links'].map((t) => <Pressable key={t} onPress={() => setMediaTab(t)} className={`flex-1 py-2 items-center rounded-full ${mediaTab === t ? 'bg-[#E7E5FF]' : ''}`}><Text className={mediaTab === t ? 'text-[#4C3AE8] font-semibold' : 'text-slate-500'}>{t}</Text></Pressable>)}
      </View>
      <ScrollView>
        {mediaTab === 'Media' && <View className="flex-row flex-wrap gap-2 p-4">{MEDIA.map((u: string, n: number) => <Pressable key={n} className="w-[31%] aspect-square" onPress={() => setPhoto(u)}><Image source={{ uri: u }} className="w-full h-full rounded-2xl" /></Pressable>)}</View>}
        {mediaTab === 'Files' && ['project.pdf', 'song.mp3', 'design.pdf'].map((f) => <Row key={f} left={<I.FileText color="#5B4BFF" />} title={f} />)}
        {mediaTab === 'Links' && <Row left={<I.Link color="#5B4BFF" />} title="Trip itinerary" sub="example.com/trip" />}
      </ScrollView>
    </View>
  );
  else body = (
    <ScrollView>
      <Image source={{ uri: BANNER || MEDIA[0] }} className="w-full h-44" />
      <View className="absolute top-2 left-3"><Btn icon={I.ArrowLeft} label="Back" color="white" cls="w-10 h-10 bg-black/30" onPress={() => setScreen(tab === 'settings' ? 'home' : 'chat')} /></View>
      <View className="-mt-7 rounded-t-[30px] bg-white items-center">
        <View className="-mt-12 rounded-full border-4 border-white"><Avatar c={tab === 'settings' ? { initials: 'AK', colors: ['#8B5CF6', '#EC4899'] } : c} size={96} /></View>
        <Text className="text-xl font-bold mt-2">{tab === 'settings' ? state.profileName : c.name}</Text>
        <Text className="text-emerald-500">Online</Text>
      </View>
      <Row title="About" sub={editing ? '' : tab === 'settings' ? about : c.about} right={tab === 'settings' && <Btn icon={editing ? I.Check : I.Pencil} label="Edit about" onPress={() => setEditing(!editing)} />} />
      {editing && <TextInput value={about} onChangeText={setAbout} className="mx-5 border border-slate-200 rounded-xl p-3" />}
      {[['Notifications', I.Bell], ['Privacy', I.Lock], ['Data & Storage', I.Layers], ['Help & Support', I.HelpCircle]].map(([t, Ico]: any) => <Row key={t} left={<Ico size={20} color="#334155" />} title={t} right={<I.ChevronRight size={18} color="#94a3b8" />} onPress={() => setSheet(t)} />)}
    </ScrollView>
  );

  return (
    <SafeAreaView className="flex-1 bg-white">
      {body}
      <Sheet visible={!!sheet} close={() => setSheet('')}>
        {sheet === 'login' ? <>
          <TextInput placeholder="Email or phone" className="border border-slate-200 rounded-xl p-3" />
          <TextInput placeholder="Password" secureTextEntry className="border border-slate-200 rounded-xl p-3" />
          <Primary title="Log In" onPress={() => { setSheet(''); setScreen('home'); }} />
        </> : sheet === 'new' ? Object.values(CONTACTS).map((p: any) => <Row key={p.id} left={<Avatar c={p} size={36} />} title={p.name} onPress={() => open(p.id)} />)
          : <><Text className="text-lg font-bold">{sheet}</Text><Text className="text-slate-500">Demo setting. Connect your backend here.</Text></>}
      </Sheet>
      <Modal visible={!!story || !!photo} onRequestClose={() => { setStory(null); setPhoto(''); }}>
        <Pressable className="flex-1 bg-black justify-center" onPress={() => { setStory(null); setPhoto(''); }}>
          {(photo || story) && <Image source={{ uri: photo || story.img }} className="w-full h-3/4" resizeMode="contain" />}
          {story && <Text className="text-white text-center p-4">{story.name}: {story.caption}</Text>}
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

export default function App() {
  return <SafeAreaProvider><Main /></SafeAreaProvider>;
}
