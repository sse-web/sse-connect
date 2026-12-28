import React, { useEffect, useState } from 'react';
import { Alert, Image, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import * as Picker from 'expo-image-picker';
import type { useBackend } from './useBackend';

type Story = { _id: string; author: string };

export function Stories({ api }: { api: ReturnType<typeof useBackend> }) {
  const [list, setList] = useState<Story[]>([]);
  const [open, setOpen] = useState<{ id: string; author: string; image: string } | null>(null);
  const load = () => api.request('story:list', {}, true).then((d: Story[] | null) => d && setList(d));

  useEffect(() => { if (api.online) load(); }, [api.online]);
  useEffect(() => api.listen((event) => { if (event === 'story:changed' || event === 'friend:changed') load(); }), []);

  const add = async () => {
    const r = await Picker.launchImageLibraryAsync({ base64: true, quality: 0.2 });
    if (r.canceled) return;
    const image = `data:image/jpeg;base64,${r.assets[0].base64}`;
    if (image.length > 700_000) return Alert.alert('SSE Connect', 'That photo is too large.');
    await api.request('story:post', { image });
  };
  const view = async (s: Story) => {
    const image = await api.request('story:get', { id: s._id });
    if (image) setOpen({ id: s._id, author: s.author, image });
  };
  const name = (id: string) => (id === api.me?._id ? 'You' : api.contacts[id]?.shortName ?? 'User');

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 14, paddingBottom: 10 }}>
      <Pressable onPress={add} className="items-center gap-1">
        <View className="h-14 w-14 items-center justify-center rounded-full bg-[#5B4BFF]"><Text className="text-2xl text-white">+</Text></View>
        <Text className="text-[11px] text-slate-600">Add story</Text>
      </Pressable>
      {list.map((s) => (
        <Pressable key={s._id} onPress={() => view(s)} className="items-center gap-1">
          <View className="h-14 w-14 items-center justify-center rounded-full border-2 border-[#7D6BFF] bg-indigo-50">
            <Text className="text-lg font-bold text-[#5B4BFF]">{name(s.author)[0]}</Text>
          </View>
          <Text className="text-[11px] text-slate-600">{name(s.author)}</Text>
        </Pressable>
      ))}
      <Modal visible={!!open} onRequestClose={() => setOpen(null)}>
        {open && (
          <Pressable className="flex-1 justify-center bg-black" onPress={() => setOpen(null)}>
            <Text className="p-4 text-center font-semibold text-white">{name(open.author)}</Text>
            <Image source={{ uri: open.image }} className="h-3/4 w-full" resizeMode="contain" />
            {open.author === api.me?._id && (
              <Pressable onPress={async () => { await api.request('story:delete', { id: open.id }); setOpen(null); }} className="items-center p-4">
                <Text className="text-red-400">Delete story</Text>
              </Pressable>
            )}
          </Pressable>
        )}
      </Modal>
    </ScrollView>
  );
}
