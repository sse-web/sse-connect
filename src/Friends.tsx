import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { useBackend } from './useBackend';

type Person = { _id: string; name: string; picture?: string };
type Lists = { friends: Person[]; incoming: Person[]; outgoing: Person[]; blocked: Person[] };
const EMPTY: Lists = { friends: [], incoming: [], outgoing: [], blocked: [] };

const PillBtn = ({
  title,
  onPress,
  soft,
  danger,
}: {
  title: string;
  onPress: () => void;
  soft?: boolean;
  danger?: boolean;
}) => (
  <Pressable
    onPress={onPress}
    className={`rounded-full px-3.5 py-2 active:opacity-70 ${
      danger ? 'bg-red-50' : soft ? 'bg-slate-100' : 'bg-[#5B4BFF]'
    }`}
  >
    <Text
      className={`text-xs font-semibold ${
        danger ? 'text-red-600' : soft ? 'text-slate-700' : 'text-white'
      }`}
    >
      {title}
    </Text>
  </Pressable>
);

export function Friends({ api, onChat }: { api: ReturnType<typeof useBackend>; onChat: (id: string) => void }) {
  const [lists, setLists] = useState<Lists>(EMPTY);
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<Person[]>([]);
  const load = () => api.request('friend:list', {}, true).then((d: Lists | null) => d && setLists(d));

  useEffect(() => {
    if (api.online) load();
  }, [api.online]);

  useEffect(
    () =>
      api.listen((event) => {
        if (event === 'friend:changed') load();
      }),
    []
  );

  const [group, setGroup] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const groups = Object.values(api.contacts).filter((c) => c.isGroup);

  const create = async () => {
    await api.request('group:create', { name: group, members: picked });
    setGroup(null);
    setPicked([]);
  };

  const search = async () => {
    if (q.trim().length < 2) return Alert.alert('Find friends', 'Type at least 2 letters of their name.');
    setSearching(true);
    try {
      const d: Person[] | null = await api.request('friend:search', { q: q.trim() });
      if (!d) return;
      setFound(d);
      if (!d.length) Alert.alert('Find friends', 'No one new found with that name.');
    } finally {
      setSearching(false);
    }
  };

  const act = async (event: string, to: string) => {
    await api.request(event, { to });
    setFound((f) => f.filter((p) => p._id !== to));
  };

  const confirmFriendOptions = (p: Person) =>
    Alert.alert(p.name, 'Manage friend', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove friend', onPress: () => act('friend:remove', p._id) },
      {
        text: 'Block',
        style: 'destructive',
        onPress: () => act('friend:block', p._id),
      },
    ]);

  const section = (title: string, people: Person[], actions: (p: Person) => React.ReactNode) =>
    !!people.length && (
      <View className="mt-2">
        <Text className="px-5 pb-1.5 pt-3 text-xs font-bold tracking-wide text-slate-400">{title}</Text>
        {people.map((p) => (
          <View key={p._id} className="flex-row items-center gap-3 px-5 py-2.5">
            {p.picture ? (
              <Image source={{ uri: p.picture }} className="h-11 w-11 rounded-full" />
            ) : (
              <View className="h-11 w-11 items-center justify-center rounded-full bg-indigo-100">
                <Text className="font-bold text-[#5B4BFF]">{p.name[0]}</Text>
              </View>
            )}
            <Text numberOfLines={1} className="flex-1 text-[15px] font-semibold text-slate-900">
              {p.name}
            </Text>
            <View className="flex-row items-center gap-2">{actions(p)}</View>
          </View>
        ))}
      </View>
    );

  return (
    <ScrollView className="flex-1" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>
      <View className="mx-5 mt-1 flex-row items-center gap-2">
        <TextInput
          value={q}
          onChangeText={setQ}
          onSubmitEditing={search}
          returnKeyType="search"
          placeholder="Find people by name"
          placeholderTextColor="#94a3b8"
          className="flex-1 rounded-full bg-slate-100 px-4 py-2.5 text-slate-800"
        />
        {searching ? (
          <View className="px-4 py-2">
            <ActivityIndicator size="small" color="#5B4BFF" />
          </View>
        ) : (
          <PillBtn title="Search" onPress={search} />
        )}
      </View>

      <View className="px-5 pt-4">
        {group === null ? (
          <View className="flex-row items-center justify-between">
            <Text className="text-xs font-bold tracking-wide text-slate-400">GROUPS</Text>
            <PillBtn title="+ New group" onPress={() => setGroup('')} />
          </View>
        ) : (
          <View className="gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <Text className="text-sm font-bold text-slate-800">Create a Group</Text>
            <TextInput
              value={group}
              onChangeText={setGroup}
              placeholder="Group name"
              placeholderTextColor="#94a3b8"
              className="rounded-xl border border-slate-200 bg-white p-3 text-slate-800"
            />
            {lists.friends.length === 0 ? (
              <Text className="text-xs text-slate-500">Add friends first to include them in a group.</Text>
            ) : (
              lists.friends.map((p) => (
                <Pressable
                  key={p._id}
                  onPress={() =>
                    setPicked((l) => (l.includes(p._id) ? l.filter((x) => x !== p._id) : [...l, p._id]))
                  }
                  className="py-1.5"
                >
                  <Text className="text-slate-800">
                    {picked.includes(p._id) ? '☑' : '☐'}  {p.name}
                  </Text>
                </Pressable>
              ))
            )}
            <View className="flex-row gap-2 pt-1">
              <PillBtn title="Create group" onPress={create} />
              <PillBtn soft title="Cancel" onPress={() => setGroup(null)} />
            </View>
          </View>
        )}

        {groups.map((g) => (
          <View key={g.id} className="flex-row items-center gap-2 py-2.5">
            <Text numberOfLines={1} className="flex-1 text-[15px] font-semibold text-slate-900">
              {g.name}
            </Text>
            <PillBtn title="Chat" onPress={() => onChat(g.id)} />
            <PillBtn soft title="Leave" onPress={() => api.request('group:leave', { id: g.id })} />
          </View>
        ))}
      </View>

      {section('SEARCH RESULTS', found, (p) => (
        <PillBtn title="Add friend" onPress={() => act('friend:request', p._id)} />
      ))}
      {section('REQUESTS', lists.incoming, (p) => (
        <>
          <PillBtn title="Accept" onPress={() => act('friend:accept', p._id)} />
          <PillBtn soft title="Decline" onPress={() => act('friend:remove', p._id)} />
        </>
      ))}
      {section('FRIENDS', lists.friends, (p) => (
        <>
          <PillBtn title="Chat" onPress={() => onChat(p._id)} />
          <PillBtn soft title="More" onPress={() => confirmFriendOptions(p)} />
        </>
      ))}
      {section('SENT', lists.outgoing, (p) => (
        <PillBtn soft title="Cancel" onPress={() => act('friend:remove', p._id)} />
      ))}
      {section('BLOCKED', lists.blocked, (p) => (
        <PillBtn danger title="Unblock" onPress={() => act('friend:unblock', p._id)} />
      ))}
    </ScrollView>
  );
}
