import React, { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { useBackend } from './useBackend';

const POLICY = [
  'We receive your name, photo and account ID from SSE Accounts.',
  'We store these with your description, banner, settings, messages, photos and call history on our database server.',
  'Signed-in users can find you by name and see your photo and description. Only friends can message or call you, see your banner and see your stories.',
  'Calls can be screen recorded. The other person is shown a notice, and recordings stay on the phone that made them.',
  'Messages are not end-to-end encrypted. A copy of your chats is kept on this phone until you sign out.',
];

export function Onboarding({ api }: { api: ReturnType<typeof useBackend> }) {
  const [about, setAbout] = useState('');
  const [agreed, setAgreed] = useState(false);
  if (!api.me || api.me.acceptedAt) return null;
  return (
    <Modal visible animationType="slide" onRequestClose={() => {}}>
      <SafeAreaView className="flex-1 bg-white">
        <ScrollView contentContainerStyle={{ padding: 24, gap: 14 }}>
          <Text className="text-2xl font-bold text-[#18183B]">Set up your profile</Text>
          {!!api.me.picture && <Image source={{ uri: api.me.picture }} className="h-20 w-20 rounded-full" />}
          <Text className="text-lg font-semibold text-slate-900">{api.me.name}</Text>
          <Text className="text-slate-500">Your name and photo come from your SSE account.</Text>
          <TextInput value={about} onChangeText={setAbout} maxLength={200} placeholder="Add a description" placeholderTextColor="#94a3b8" className="rounded-xl border border-slate-200 p-3 text-slate-800" />
          {!!api.me.banner && <Image source={{ uri: api.me.banner }} className="h-24 w-full rounded-xl" />}
          <Pressable onPress={api.pickBanner} className="items-center rounded-xl border border-[#5B4BFF] p-3">
            <Text className="font-semibold text-[#5B4BFF]">Choose profile banner</Text>
          </Pressable>
          <Text className="mt-2 text-lg font-bold text-[#18183B]">Privacy policy</Text>
          {POLICY.map((line) => <Text key={line} className="text-slate-600">• {line}</Text>)}
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed(!agreed)} className="flex-row items-center gap-3 py-2">
            <Text className="text-2xl text-[#5B4BFF]">{agreed ? '☑' : '☐'}</Text>
            <Text className="flex-1 text-slate-800">I accept the privacy policy</Text>
          </Pressable>
          <Pressable disabled={!agreed} onPress={() => api.acceptPolicy(about.trim() || 'Available')} className={`items-center rounded-full bg-[#5B4BFF] p-4 ${agreed ? '' : 'opacity-40'}`}>
            <Text className="font-semibold text-white">Continue</Text>
          </Pressable>
          <Pressable onPress={api.logout} className="items-center p-2">
            <Text className="text-slate-500">Sign out</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
