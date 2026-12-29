import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import * as Picker from 'expo-image-picker';
import type { useBackend } from './useBackend';

type StoryItem = { _id: string; author: string };

export const Stories = React.memo(function Stories({ api }: { api: ReturnType<typeof useBackend> }) {
  const [list, setList] = useState<StoryItem[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; author: string; image: string } | null>(null);
  const load = () => api.request('story:list', {}, true).then((d: StoryItem[] | null) => d && setList(d));

  useEffect(() => {
    if (api.online) load();
  }, [api.online]);

  useEffect(
    () =>
      api.listen((event) => {
        if (event === 'story:changed' || event === 'friend:changed') load();
      }),
    []
  );

  const add = async () => {
    const r = await Picker.launchImageLibraryAsync({ base64: true, quality: 0.2 });
    if (r.canceled) return;
    const image = `data:image/jpeg;base64,${r.assets[0].base64}`;
    if (image.length > 700_000) return Alert.alert('SSE Connect', 'That photo is too large.');
    await api.request('story:post', { image });
  };

  const view = async (s: StoryItem) => {
    if (loadingId) return;
    setLoadingId(s._id);
    try {
      const image = await api.request('story:get', { id: s._id });
      if (image) setOpen({ id: s._id, author: s.author, image });
    } finally {
      setLoadingId(null);
    }
  };

  const name = (id: string) => (id === api.me?._id ? 'You' : api.contacts[id]?.shortName ?? 'User');
  const photoOf = (id: string) => (id === api.me?._id ? api.me?.picture : api.contacts[id]?.photo);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 20, gap: 14, paddingBottom: 10 }}
    >
      <Pressable onPress={add} className="items-center gap-1 active:opacity-75">
        <View className="h-14 w-14 items-center justify-center rounded-full bg-[#5B4BFF]">
          <Text className="text-2xl text-white">+</Text>
        </View>
        <Text className="text-[11px] font-medium text-slate-600">Add story</Text>
      </Pressable>
      {list.map((s) => {
        const uri = photoOf(s.author);
        const busy = loadingId === s._id;
        return (
          <Pressable key={s._id} onPress={() => view(s)} className="items-center gap-1 active:opacity-75">
            <View className="h-14 w-14 items-center justify-center rounded-full border-2 border-[#7D6BFF] bg-indigo-50 overflow-hidden">
              {busy ? (
                <ActivityIndicator size="small" color="#5B4BFF" />
              ) : uri ? (
                <Image source={{ uri }} className="h-full w-full" resizeMode="cover" />
              ) : (
                <Text className="text-lg font-bold text-[#5B4BFF]">{name(s.author)[0]}</Text>
              )}
            </View>
            <Text numberOfLines={1} className="text-[11px] font-medium text-slate-600 max-w-[60px]">
              {name(s.author)}
            </Text>
          </Pressable>
        );
      })}
      <Modal visible={!!open} animationType="fade" onRequestClose={() => setOpen(null)}>
        {open && (
          <Pressable className="flex-1 justify-center bg-black" onPress={() => setOpen(null)}>
            <Text className="p-4 text-center font-semibold text-white text-base">{name(open.author)}</Text>
            <Image source={{ uri: open.image }} className="h-3/4 w-full" resizeMode="contain" />
            {open.author === api.me?._id && (
              <Pressable
                onPress={async () => {
                  await api.request('story:delete', { id: open.id });
                  setOpen(null);
                }}
                className="items-center p-4 active:opacity-70"
              >
                <Text className="text-red-400 font-semibold">Delete story</Text>
              </Pressable>
            )}
          </Pressable>
        )}
      </Modal>
    </ScrollView>
  );
});
