import type { ImageSourcePropType } from 'react-native';

export type GradientPair = readonly [string, string];

export type ScreenName = 'welcome' | 'home' | 'chat' | 'call' | 'media' | 'profile';
export type HomeTab = 'chats' | 'calls' | 'people' | 'settings';
export type MediaTab = 'Media' | 'Files' | 'Links';
export type TrayMode = '' | 'emoji' | 'attach';
export type SheetMode =
  | ''
  | 'login'
  | 'new'
  | 'Notifications'
  | 'Privacy'
  | 'Data & Storage'
  | 'Updates'
  | 'Help & Support';

export type MessageType = 'text' | 'image' | 'voice' | 'file';
export type MessageStatus = 'sending' | 'sent' | 'failed';

export interface Contact {
  id: string;
  name: string;
  shortName: string;
  initials: string;
  colors: GradientPair;
  status: string;
  online: boolean;
  about: string;
  photo?: string;
  isGroup?: boolean;
  bubbleTheme?: 'brand' | 'mint';
}

export interface Story {
  id: string;
  name: string;
  initials: string;
  colors: GradientPair;
  img: ImageSourcePropType;
  caption: string;
  isMine?: boolean;
  online?: boolean;
}

export interface Message {
  id: string;
  clientId?: string;
  status?: MessageStatus;
  from: 'me' | 'them';
  sender?: string;
  time: string;
  type?: MessageType;
  text?: string;
  src?: ImageSourcePropType;
  duration?: string;
  fileName?: string;
  fileSize?: string;
}

export interface ChatThread {
  id: string;
  preview: string;
  time: string;
  unread: number;
  isVoicePreview?: boolean;
  hasCallIcon?: boolean;
  messages: Message[];
}

export interface CallLog {
  id: string;
  contactId: string;
  direction: 'Incoming' | 'Outgoing' | 'Missed';
  video: boolean;
  time: string;
  duration?: string;
}

export interface SettingsPrefs {
  notifications: boolean;
  callRingtone: boolean;
  readReceipts: boolean;
  lastSeen: boolean;
  autoDownloadMedia: boolean;
  autoUpdate: boolean;
}

export interface CallState {
  sec: number;
  video: boolean;
  mute: boolean;
  speaker: boolean;
}

export interface SharedFile {
  id: string;
  name: string;
  size: string;
  kind: 'pdf' | 'audio' | 'doc';
}

export interface SharedLink {
  id: string;
  title: string;
  url: string;
  domain: string;
}
