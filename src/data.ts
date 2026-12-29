import type { ImageSourcePropType } from 'react-native';
import type {
  CallLog,
  ChatThread,
  Contact,
  SettingsPrefs,
  SharedFile,
  SharedLink,
  Story,
} from './types';

export const ASSETS = {
  hunza: require('../assets/hunza.jpg') as ImageSourcePropType,
  sunset: require('../assets/sunset.jpg') as ImageSourcePropType,
  flower: require('../assets/flower.jpg') as ImageSourcePropType,
} as const;

export const BANNER: ImageSourcePropType = ASSETS.sunset;

export const MEDIA: readonly ImageSourcePropType[] = [
  ASSETS.hunza,
  ASSETS.sunset,
  ASSETS.flower,
  ASSETS.sunset,
  ASSETS.hunza,
  ASSETS.flower,
];

export const CONTACTS: Record<string, Contact> = {
  ayesha: {
    id: 'ayesha',
    name: 'Ayesha Khan',
    shortName: 'Ayesha',
    initials: 'AK',
    colors: ['#8B5CF6', '#EC4899'],
    status: 'Online',
    online: true,
    about: 'Good vibes only ✨',
  },
  family: {
    id: 'family',
    name: 'Family Group',
    shortName: 'Family',
    initials: 'FG',
    colors: ['#10B981', '#0EA5E9'],
    status: '6 members, 3 online',
    online: false,
    isGroup: true,
    about: 'Sunday dinners & weekend plans',
  },
  hammad: {
    id: 'hammad',
    name: 'Hammad Ali',
    shortName: 'Hammad',
    initials: 'HA',
    colors: ['#3B82F6', '#6366F1'],
    status: 'Online',
    online: true,
    about: 'Building cool mobile apps 🚀',
  },
  sara: {
    id: 'sara',
    name: 'Sara Fatima',
    shortName: 'Sara',
    initials: 'SF',
    colors: ['#F59E0B', '#EF4444'],
    status: 'Online',
    online: true,
    about: 'Coffee, travel & photography ☕',
  },
  office: {
    id: 'office',
    name: 'Office Team',
    shortName: 'Office',
    initials: 'OT',
    colors: ['#6366F1', '#1E293B'],
    status: '8 members, 5 online',
    online: false,
    isGroup: true,
    about: 'Sprint standups & release notes',
  },
  besties: {
    id: 'besties',
    name: 'Besties Forever',
    shortName: 'Besties',
    initials: 'BF',
    colors: ['#EC4899', '#8B5CF6'],
    status: '4 members, online',
    online: true,
    isGroup: true,
    bubbleTheme: 'mint',
    about: 'Next trip: Northern valleys 🏔️',
  },
  ali: {
    id: 'ali',
    name: 'Ali Raza',
    shortName: 'Ali',
    initials: 'AR',
    colors: ['#14B8A6', '#2563EB'],
    status: 'Online',
    online: true,
    about: 'Always up for a road trip 🚗',
  },
};

export const STORIES: readonly Story[] = [
  {
    id: 'me',
    name: 'Your Story',
    initials: 'ME',
    colors: ['#7C3AED', '#4F46E5'],
    img: ASSETS.sunset,
    caption: 'Golden hour by the lake ✨',
    isMine: true,
  },
  {
    id: 'ayesha',
    name: 'Ayesha',
    initials: 'AK',
    colors: ['#8B5CF6', '#EC4899'],
    img: ASSETS.flower,
    caption: 'Morning blooms in the garden 🌼',
    online: true,
  },
  {
    id: 'hammad',
    name: 'Hammad',
    initials: 'HA',
    colors: ['#3B82F6', '#6366F1'],
    img: ASSETS.hunza,
    caption: 'Dreaming of this mountain view 🏔️',
    online: true,
  },
  {
    id: 'sara',
    name: 'Sara',
    initials: 'SF',
    colors: ['#F59E0B', '#EF4444'],
    img: ASSETS.sunset,
    caption: 'Evening skies never disappoint 🌅',
    online: true,
  },
  {
    id: 'ali',
    name: 'Ali',
    initials: 'AR',
    colors: ['#14B8A6', '#2563EB'],
    img: ASSETS.hunza,
    caption: 'Weekend road trip prep 🚗',
    online: true,
  },
];

export const INITIAL_CHATS: ChatThread[] = [
  {
    id: 'ayesha',
    preview: 'Hey! How are you? 😊',
    time: '9:24 AM',
    unread: 2,
    messages: [
      { id: 'a1', from: 'them', sender: 'Ayesha', time: '9:12 AM', type: 'text', text: 'Hey! How are you? 😊' },
      {
        id: 'a2',
        from: 'me',
        time: '9:15 AM',
        type: 'text',
        text: "I'm good! Just working on some stuff. How about you?",
      },
      {
        id: 'a3',
        from: 'them',
        sender: 'Ayesha',
        time: '9:18 AM',
        type: 'text',
        text: "All good! Let's catch up this weekend? ❤️",
      },
      { id: 'a4', from: 'me', time: '9:20 AM', type: 'text', text: 'Yes! Definitely. 🎉' },
    ],
  },
  {
    id: 'family',
    preview: 'Ali: See you all tomorrow!',
    time: '8:53 AM',
    unread: 5,
    messages: [
      { id: 'f1', from: 'them', sender: 'Mom', time: '8:40 AM', type: 'text', text: 'Dinner is at 8 PM tomorrow!' },
      { id: 'f2', from: 'them', sender: 'Ali', time: '8:53 AM', type: 'text', text: 'See you all tomorrow!' },
    ],
  },
  {
    id: 'hammad',
    preview: 'Voice message',
    time: '8:12 AM',
    unread: 0,
    isVoicePreview: true,
    hasCallIcon: true,
    messages: [
      { id: 'h1', from: 'them', sender: 'Hammad', time: '8:10 AM', type: 'text', text: 'Check out this quick update' },
      { id: 'h2', from: 'them', sender: 'Hammad', time: '8:12 AM', type: 'voice', duration: '0:18' },
    ],
  },
  {
    id: 'sara',
    preview: "That's amazing! ✨",
    time: 'Yesterday',
    unread: 0,
    messages: [
      { id: 's1', from: 'me', time: 'Yesterday', type: 'text', text: 'Just wrapped up the new app prototype!' },
      { id: 's2', from: 'them', sender: 'Sara', time: 'Yesterday', type: 'text', text: "That's amazing! ✨" },
    ],
  },
  {
    id: 'office',
    preview: 'Rizwan: File attached',
    time: 'Yesterday',
    unread: 0,
    messages: [
      {
        id: 'o1',
        from: 'them',
        sender: 'Rizwan',
        time: 'Yesterday',
        type: 'file',
        fileName: 'project.pdf',
        fileSize: '2.4 MB',
      },
    ],
  },
  {
    id: 'besties',
    preview: 'You: Haha 😂',
    time: 'Yesterday',
    unread: 0,
    messages: [
      { id: 'b1', from: 'them', sender: 'Sara', time: '10:15 AM', type: 'text', text: "Let's plan a trip! ✈️" },
      { id: 'b2', from: 'me', time: '10:17 AM', type: 'text', text: 'Yesss! Where to? 🤔' },
      { id: 'b3', from: 'them', sender: 'Hammad', time: '10:18 AM', type: 'text', text: 'Maybe Hunza? 😍' },
      { id: 'b4', from: 'me', time: '10:19 AM', type: 'image', src: ASSETS.hunza },
      { id: 'b5', from: 'them', sender: 'Ayesha', time: '10:20 AM', type: 'text', text: 'Wow! That looks amazing! 😍' },
    ],
  },
];

export const INITIAL_CALL_LOGS: CallLog[] = [
  { id: 'cl1', contactId: 'ayesha', direction: 'Incoming', video: false, time: 'Today, 9:05 AM', duration: '04:12' },
  { id: 'cl2', contactId: 'hammad', direction: 'Outgoing', video: true, time: 'Yesterday, 6:40 PM', duration: '11:30' },
  { id: 'cl3', contactId: 'sara', direction: 'Missed', video: false, time: 'Yesterday, 2:15 PM' },
];

export const INITIAL_SETTINGS: SettingsPrefs = {
  notifications: true,
  callRingtone: true,
  readReceipts: true,
  lastSeen: true,
  autoDownloadMedia: true,
  autoUpdate: true,
};

export const PROFILE_DEFAULTS = {
  name: 'Ayesha Khan',
  initials: 'AK',
  colors: ['#8B5CF6', '#EC4899'] as readonly [string, string],
  about: 'Good vibes only ✨',
} as const;

export const SHARED_FILES: readonly SharedFile[] = [
  { id: 'sf1', name: 'project.pdf', size: '2.4 MB', kind: 'pdf' },
  { id: 'sf2', name: 'song.mp3', size: '4.1 MB', kind: 'audio' },
  { id: 'sf3', name: 'design-brief.pdf', size: '1.8 MB', kind: 'pdf' },
];

export const SHARED_LINKS: readonly SharedLink[] = [
  { id: 'sl1', title: 'Hunza Valley Trip Itinerary', url: 'https://example.com/hunza-trip', domain: 'example.com' },
  { id: 'sl2', title: 'SSE Connect Release Checklist', url: 'https://example.com/sse-connect', domain: 'example.com' },
];

export const AUTO_REPLIES: readonly string[] = [
  'Sounds great! 🙌',
  'Haha totally agree 😂',
  'Let me check and get back to you!',
  'Awesome, see you soon ✨',
  'On it! 👍',
];

export const EMOJIS: readonly string[] = [
  '😊', '❤️', '😂', '🎉', '🔥', '👍', '🙌', '✨',
  '😍', '🤔', '🚀', '☕', '🏔️', '✈️', '🎵', '😎',
];
