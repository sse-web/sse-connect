export const CLIENT_ID = process.env.EXPO_PUBLIC_CLIENT_ID || 'YOUR_SSE_CLIENT_ID';
export const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL || 'https://YOUR-SERVER.onrender.com/chat';
export const ISSUER = 'https://sse-account.vercel.app/api/auth/oauth2';
export const REDIRECT = 'sse.world.connect://oauth/callback';

// Calls are suspended. Set to true here and in server/module.mjs to bring them back.
export const CALLS_ENABLED = false;
