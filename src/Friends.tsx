import React, { useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { useBackend } from './useBackend';

type Person = { _id: string; name: string; picture?: string };
type Lists = { friends: Person[]; incoming: Person[]; outgoing: Person[]; blocked: Person[] };
const EMPTY: Lists = { friends: [], incoming: [], outgoing: [], blocked: [] };

export function Friends({ api, onChat }: { api: ReturnType<typeof useBackend>; onChat: (id: string) => void }) {
  const [lists, setLists] = useState<Lists>(EMPTY);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Person[]>([]);
  const load = () => api.request('friend:list', {}, true).then((d: Lists | null) => d && setLists(d));

  useEffect(() => { if (api.online) load(); }, [api.online]);
  useEffect(() => api.listen((event) => { if (event === 'friend:changed') load(); }), []);

  const [group, setGroup] = useState<string | null>(null); // name while creating
  const [picked, setPicked] = useState<string[]>([]);
  const groups = Object.values(api.contacts).filter((c) => c.isGroup);
  const create = async () => {
    await api.request('group:create', { name: group, members: picked });
    setGroup(null); setPicked([]);
  };

  const search = async () => {
    if (q.trim().length < 2) return Alert.alert('Find friends', 'Type at least 2 letters of their name.');
    const d: Person[] | null = await api.request('friend:search', { q: q.trim() });
    if (!d) return;
    setFound(d);
    if (!d.length) Alert.alert('Find friends', 'No one new found with that name.');
  };
  const act = async (event: string, to: string) => {
    await api.request(event, { to });
    setFound((f) => f.filter((p) => p._id !== to));
  };
  const confirmBlock = (p: Person) => Alert.alert(`Block ${p.name}?`, 'They will not be able to message or call you.', [
    { text: 'Cancel', style: 'cancel' }, { text: 'Block', style: 'destructive', onPress: () => act('friend:block', p._id) },
  ]);

  const Button = ({ title, onPress, soft }: { title: string; onPress: () => void; soft?: boolean }) => (
    <Pressable onPress={onPress} className={`rounded-full px-3 py-2 ${soft ? 'bg-slate-100' : 'bg-[#5B4BFF]'}`}>
      <Text className={`text-xs font-semibold ${soft ? 'text-slate-700' : 'text-white'}`}>{title}</Text>
    </Pressable>
  );
  const section = (title: string, people: Person[], actions: (p: Person) => React.ReactNode) => !!people.length && (
    <View>
      <Text className="px-5 pb-1 pt-4 text-xs font-bold text-slate-400">{title}</Text>
      {people.map((p) => (
        <View key={p._id} className="flex-row items-center gap-3 px-5 py-2">
          {p.picture ? <Image source={{ uri: p.picture }} className="h-11 w-11 rounded-full" />
            : <View className="h-11 w-11 items-center justify-center rounded-full bg-indigo-100"><Text className="font-bold text-[#5B4BFF]">{p.name[0]}</Text></View>}
          <Text numberOfLines={1} className="flex-1 font-semibold text-slate-900">{p.name}</Text>
          {actions(p)}
        </View>
      ))}
    </View>
  );

  return (
    <ScrollView className="flex-1" keyboardShouldPersistTaps="handled">
      <View className="mx-5 flex-row items-center gap-2">
        <TextInput value={q} onChangeText={setQ} onSubmitEditing={search} placeholder="Find people by name" placeholderTextColor="#94a3b8" className="flex-1 rounded-full bg-slate-100 px-4 py-2.5 text-slate-800" />
        <Button title="Search" onPress={search} />
      </View>
      <View className="gap-2 px-5 pt-3">
        {group === null ? <Button title="New group" onPress={() => setGroup('')} /> : (
          <>
            <TextInput value={group} onChangeText={setGroup} placeholder="Group name" placeholderTextColor="#94a3b8" className="rounded-xl border border-slate-200 p-3 text-slate-800" />
            {lists.friends.map((p) => (
              <Pressable key={p._id} onPress={() => setPicked((l) => (l.includes(p._id) ? l.filter((x) => x !== p._id) : [...l, p._id]))} className="py-1">
                <Text className="text-slate-800">{picked.includes(p._id) ? '☑' : '☐'}  {p.name}</Text>
              </Pressable>
            ))}
            <Button title="Create group" onPress={create} />
            <Button soft title="Cancel" onPress={() => setGroup(null)} />
          </>
        )}
        {groups.map((g) => (
          <View key={g.id} className="flex-row items-center gap-2">
            <Text className="flex-1 font-semibold text-slate-900">{g.name}</Text>
            <Button title="Chat" onPress={() => onChat(g.id)} />
            <Button soft title="Leave" onPress={() => api.request('group:leave', { id: g.id })} />
          </View>
        ))}
      </View>
      {section('SEARCH RESULTS', found, (p) => <Button title="Add friend" onPress={() => act('friend:request', p._id)} />)}
      {section('REQUESTS', lists.incoming, (p) => <><Button title="Accept" onPress={() => act('friend:accept', p._id)} /><Button soft title="Decline" onPress={() => act('friend:remove', p._id)} /></>)}
      {section('FRIENDS', lists.friends, (p) => <><Button title="Chat" onPress={() => onChat(p._id)} /><Button soft title="Remove" onPress={() => act('friend:remove', p._id)} /><Button soft title="Block" onPress={() => confirmBlock(p)} /></>)}
      {section('SENT', lists.outgoing, (p) => <Button soft title="Cancel" onPress={() => act('friend:remove', p._id)} />)}
      {section('BLOCKED', lists.blocked, (p) => <Button soft title="Unblock" onPress={() => act('friend:unblock', p._id)} />)}
    </ScrollView>
  );
}
