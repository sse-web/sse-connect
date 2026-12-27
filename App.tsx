import { useEffect, useState, ComponentType, ReactNode } from 'react';
import { BackHandler, FlatList, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

const C = { bg: '#F6FAF8', white: '#FFFFFF', ink: '#102A27', dim: '#5B716D', teal: '#0B6B5D', mint: '#DCEFE9', apricot: '#FFB98A', red: '#C73E36' };

type IconName = keyof typeof Ionicons.glyphMap;
type Person = { id: string; name: string; group?: boolean };
type ChatItem = Person & { last: string; time: string; unread?: number };
type Message = { id: string; text: string; me?: boolean; from?: string; icon?: 'image' | 'play' };
type ScreenName = 'welcome' | 'chats' | 'chat' | 'voice' | 'video' | 'media' | 'calls' | 'profile';
type Props = { go: (name: ScreenName, person?: Person) => void; who?: Person; video?: boolean };

// Sample data: replace with your backend
const CHATS: ChatItem[] = [
  { id: '1', name: 'Nida', last: 'Are we still on for tonight?', time: '10:42', unread: 2 },
  { id: '2', name: 'Weekend Crew', last: 'Omar: I’ll bring snacks', time: '09:15', unread: 5, group: true },
  { id: '3', name: 'Daniel', last: 'Voice message', time: 'Yesterday' },
  { id: '4', name: 'Project Team', last: 'Lena shared a file', time: 'Friday', group: true },
];
const START: Message[] = [
  { id: 'a', from: 'Nida', text: 'Are we still on for tonight?' },
  { id: 'b', me: true, text: 'Yes, 7 at the usual place.' },
  { id: 'c', from: 'Nida', text: 'Photo', icon: 'image' },
  { id: 'd', me: true, text: 'Voice message, 0:14', icon: 'play' },
];

const Btn = ({ icon, label, onPress, color = C.ink, bg }: { icon: IconName; label: string; onPress: () => void; color?: string; bg?: string }) => (
  <Pressable accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.btn, bg && { backgroundColor: bg }, pressed && { opacity: 0.5 }]}>
    <Ionicons name={icon} size={23} color={color} />
  </Pressable>
);
const Avatar = ({ name, size = 52, group }: { name: string; size?: number; group?: boolean }) => (
  <View style={[s.center, { width: size, height: size, borderRadius: 16, backgroundColor: group ? C.apricot : C.mint }]}>
    <Text style={{ fontSize: size * 0.4, fontWeight: '800', color: C.teal }}>{name[0]}</Text>
  </View>
);
const Row = ({ left, title, sub, right, onPress }: { left?: ReactNode; title: string; sub?: string; right?: ReactNode; onPress?: () => void }) => (
  <Pressable onPress={onPress} style={({ pressed }) => [s.row, s.item, pressed && { opacity: 0.6 }]}>
    {left}
    <View style={s.fill}><Text style={s.name}>{title}</Text>{!!sub && <Text numberOfLines={1} style={s.dim}>{sub}</Text>}</View>
    {right}
  </Pressable>
);
const Big = ({ title, onPress }: { title: string; onPress: () => void }) => (
  <Pressable onPress={onPress} style={s.big}><Text style={s.bigText}>{title}</Text></Pressable>
);

function Welcome({ go }: Props) {
  return (
    <View style={[s.fill, { padding: 28, justifyContent: 'space-between' }]}>
      <View style={[s.center, s.logo]}><Text style={s.logoText}>SSE</Text></View>
      <View style={{ gap: 14 }}>
        <Text style={s.hero}>Your people, one tap away.</Text>
        <Text style={s.dim}>Messages and calls with your SSE account.</Text>
      </View>
      <Big title="Continue with SSE" onPress={() => go('chats')} />
    </View>
  );
}

function Chats({ go }: Props) {
  const [filter, setFilter] = useState('All');
  const [q, setQ] = useState('');
  const data = CHATS.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()) && (filter === 'All' || (filter === 'Unread' ? c.unread : c.group)));
  return (
    <View style={s.fill}>
      <Text style={s.title}>Messages</Text>
      <TextInput value={q} onChangeText={setQ} placeholder="Search by name" placeholderTextColor={C.dim} style={s.search} />
      <View style={s.row}>
        {['All', 'Unread', 'Groups'].map((f) => (
          <Pressable key={f} onPress={() => setFilter(f)} style={[s.chip, filter === f && { backgroundColor: C.teal }]}>
            <Text style={{ color: filter === f ? C.white : C.ink, fontWeight: '600' }}>{f}</Text>
          </Pressable>
        ))}
      </View>
      <FlatList data={data} keyExtractor={(c) => c.id} ListEmptyComponent={<Text style={[s.dim, { padding: 20 }]}>No chats match.</Text>}
        renderItem={({ item: c }) => (
          <Row onPress={() => go('chat', c)} left={<Avatar name={c.name} group={c.group} />} title={c.name} sub={c.last}
            right={<View style={{ alignItems: 'flex-end', gap: 4 }}><Text style={s.dim}>{c.time}</Text>{!!c.unread && <Text style={s.badge}>{c.unread}</Text>}</View>} />
        )} />
    </View>
  );
}

function Chat({ go, who: person }: Props) {
  const who = person!;
  const [list, setList] = useState(START);
  const [text, setText] = useState('');
  const send = () => { if (text.trim()) { setList([...list, { id: String(Date.now()), me: true, text }]); setText(''); } };
  return (
    <KeyboardAvoidingView behavior="padding" style={s.fill}>
      <View style={[s.row, { backgroundColor: C.white }]}>
        <Btn icon="arrow-back" label="Back" onPress={() => go('chats')} />
        <Pressable style={[s.row, s.fill, { padding: 0 }]} onPress={() => go('profile', who)}>
          <Avatar name={who.name} size={40} group={who.group} />
          <Text numberOfLines={1} style={[s.name, s.fill]}>{who.name}</Text>
        </Pressable>
        <Btn icon="call-outline" label="Voice call" onPress={() => go('voice', who)} />
        <Btn icon="videocam-outline" label="Video call" onPress={() => go('video', who)} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
        {list.map((m) => (
          <View key={m.id} style={[s.bubble, m.me ? s.mine : s.theirs]}>
            {who.group && !m.me && <Text style={{ color: C.teal, fontWeight: '700' }}>{m.from}</Text>}
            {m.icon === 'image' ? <View style={[s.center, s.media]}><Ionicons name="image" size={40} color={C.teal} /></View>
              : <Text style={{ fontSize: 16, color: m.me ? C.white : C.ink }}>{m.icon ? '▶  ' : ''}{m.text}</Text>}
          </View>
        ))}
      </ScrollView>
      <View style={s.row}>
        <Btn icon="add" label="Attach" onPress={() => go('media', who)} bg={C.mint} />
        <TextInput value={text} onChangeText={setText} placeholder="Message" placeholderTextColor={C.dim} style={[s.search, s.fill, { margin: 0 }]} />
        <Btn icon={text ? 'send' : 'mic'} label={text ? 'Send' : 'Voice message'} onPress={send} color={C.white} bg={C.teal} />
      </View>
    </KeyboardAvoidingView>
  );
}

function Call({ go, who: person, video }: Props) {
  const who = person!;
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [sec, setSec] = useState(0);
  const [done, setDone] = useState(false);
  useEffect(() => { if (done) return; const t = setInterval(() => setSec((n) => n + 1), 1000); return () => clearInterval(t); }, [done]);
  const clock = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  if (done) return (
    <View style={[s.fill, s.center, { padding: 28, gap: 16 }]}>
      <Ionicons name={on.rec ? 'checkmark-circle' : 'call'} size={72} color={C.teal} />
      <Text style={s.title}>{on.rec ? 'Recording saved' : 'Call ended'}</Text>
      <Text style={s.dim}>{on.rec ? 'Saved on this phone (demo).' : clock}</Text>
      <Big title="Back to chat" onPress={() => go('chat', who)} />
    </View>
  );
  return (
    <View style={[s.fill, { backgroundColor: C.ink, justifyContent: 'space-between', alignItems: 'center', padding: 24 }]}>
      <Text style={[s.rec, !on.rec && { opacity: 0 }]}>● Recording, everyone is notified</Text>
      <View style={{ alignItems: 'center', gap: 14 }}>
        <Avatar name={who.name} size={video ? 220 : 130} group={who.group} />
        <Text style={[s.title, { color: C.white, margin: 0 }]}>{who.name}</Text>
        <Text style={{ color: C.mint }}>{video ? 'Video' : 'Voice'} call, {clock}</Text>
      </View>
      <View style={[s.row, { flexWrap: 'wrap', justifyContent: 'center' }]}>
        {([['mute', 'mic-off', 'Mute'], ['speaker', 'volume-high', 'Speaker'], ['rec', 'radio-button-on', 'Record']] as const).map(([k, i, l]) => (
          <Btn key={k} icon={i} label={l} onPress={() => setOn({ ...on, [k]: !on[k] })} color={on[k] ? C.ink : C.white} bg={on[k] ? C.apricot : '#24433F'} />
        ))}
        <Btn icon="call" label="End call" onPress={() => setDone(true)} color={C.white} bg={C.red} />
      </View>
    </View>
  );
}

function Media({ go, who: person }: Props) {
  const who = person!;
  return (
    <View style={s.fill}>
      <View style={s.row}><Btn icon="arrow-back" label="Back" onPress={() => go('chat', who)} /><Text style={s.name}>Shared in this chat</Text></View>
      <View style={[s.row, { flexWrap: 'wrap' }]}>
        {(['image', 'videocam', 'image', 'image', 'videocam', 'image'] as const).map((i, n) => (
          <View key={n} style={[s.center, s.tile]}><Ionicons name={i} size={30} color={C.teal} /></View>
        ))}
      </View>
      {['Trip plan.pdf', 'Notes.docx'].map((f) => <Row key={f} left={<Ionicons name="document-text" size={28} color={C.teal} />} title={f} />)}
    </View>
  );
}

function Calls({ go }: Props) {
  return (
    <View style={s.fill}>
      <Text style={s.title}>Calls</Text>
      {CHATS.slice(0, 3).map((c) => <Row key={c.id} left={<Avatar name={c.name} group={c.group} />} title={c.name} sub={c.time}
        right={<Btn icon="call-outline" label={`Call ${c.name}`} onPress={() => go('voice', c)} />} />)}
    </View>
  );
}

function Profile({ go, who }: Props) {
  const [set, setSet] = useState<Record<string, boolean>>({ Notifications: true, 'Auto-save recordings': true, 'App lock': false });
  return (
    <ScrollView>
      {who && <Btn icon="arrow-back" label="Back" onPress={() => go('chat', who)} />}
      <Text style={s.title}>{who ? 'Contact' : 'Settings'}</Text>
      <Row left={<Avatar name={who?.name || 'You'} size={72} />} title={who?.name || 'You'} sub="Available" />
      {Object.keys(set).map((k) => <Row key={k} title={k} right={<Switch value={set[k]} trackColor={{ true: C.teal }} onValueChange={(v) => setSet({ ...set, [k]: v })} />} />)}
      {!who && <Row title="Sign out" onPress={() => go('welcome')} />}
    </ScrollView>
  );
}

export default function App() {
  const [[screen, who], setRoute] = useState<[ScreenName, Person?]>(['welcome']);
  const go: Props['go'] = (name, person) => setRoute([name, person]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'welcome' || screen === 'chats') return false;
      if (screen === 'chat' || !who) go('chats'); else go('chat', who);
      return true;
    });
    return () => sub.remove();
  }, [screen, who]);
  const screens: Record<ScreenName, ComponentType<Props>> = { welcome: Welcome, chats: Chats, chat: Chat, voice: Call, video: Call, media: Media, calls: Calls, profile: Profile };
  const Screen = screens[screen];
  return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.bg }]}>
        <Screen key={screen} go={go} who={who} video={screen === 'video'} />
        {(screen === 'chats' || screen === 'calls' || (screen === 'profile' && !who)) && (
          <View style={[s.row, { backgroundColor: C.white, justifyContent: 'space-around' }]}>
            {([['chats', 'chatbubbles', 'Chats'], ['calls', 'call', 'Calls'], ['profile', 'settings', 'Settings']] as const).map(([k, i, l]) => (
              <Pressable key={k} onPress={() => go(k)} style={[s.tab, screen === k && { backgroundColor: C.mint }]}>
                <Ionicons name={i} size={22} color={C.teal} /><Text style={{ color: C.ink, fontSize: 12 }}>{l}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8 },
  item: { paddingVertical: 12, paddingHorizontal: 20, gap: 14 },
  btn: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 76, height: 76, borderRadius: 24, backgroundColor: C.teal },
  logoText: { color: C.white, fontSize: 24, fontWeight: '900' },
  hero: { fontSize: 48, lineHeight: 52, fontWeight: '900', color: C.ink, letterSpacing: -1.5 },
  title: { fontSize: 32, fontWeight: '900', color: C.ink, marginHorizontal: 20, marginVertical: 12 },
  name: { fontSize: 17, fontWeight: '700', color: C.ink },
  dim: { fontSize: 14, color: C.dim },
  search: { marginHorizontal: 16, paddingHorizontal: 18, height: 48, borderRadius: 16, backgroundColor: C.white, color: C.ink, fontSize: 16 },
  chip: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, backgroundColor: C.mint },
  badge: { backgroundColor: C.apricot, color: C.ink, fontWeight: '800', paddingHorizontal: 8, borderRadius: 8, overflow: 'hidden' },
  big: { alignSelf: 'stretch', backgroundColor: C.teal, borderRadius: 18, padding: 18, alignItems: 'center' },
  bigText: { color: C.white, fontSize: 17, fontWeight: '700' },
  bubble: { maxWidth: '80%', padding: 13, borderRadius: 18, gap: 3 },
  mine: { alignSelf: 'flex-end', backgroundColor: C.teal },
  theirs: { alignSelf: 'flex-start', backgroundColor: C.white },
  media: { width: 200, height: 140, borderRadius: 12, backgroundColor: C.mint },
  tile: { width: '31%', aspectRatio: 1, borderRadius: 14, backgroundColor: C.mint },
  rec: { color: C.white, backgroundColor: C.red, padding: 8, borderRadius: 10, overflow: 'hidden' },
  tab: { alignItems: 'center', paddingHorizontal: 22, paddingVertical: 6, borderRadius: 14 },
});
