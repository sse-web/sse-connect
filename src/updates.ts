import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { SseUpdater } from '../modules/sse-updater';

/**
 * In-app differential APK updater for SSE Connect (FocusFlow-style BSDIFF40).
 *
 * Checks the SSE APK website first and falls back automatically to the GitHub Releases
 * `sse-connect-update.json` manifest. Picks a small bsdiff patch matching the installed APK's
 * SHA-256 when available; otherwise downloads the full signed APK.
 */
export const UPDATE_BASE = (process.env.EXPO_PUBLIC_UPDATE_URL || 'https://sse-apk.vercel.app').replace(/\/+$/, '');
export const UPDATE_SLUG = process.env.EXPO_PUBLIC_UPDATE_SLUG || 'sse-connect';
export const RELEASES_URL = (
  process.env.EXPO_PUBLIC_RELEASES_URL || 'https://github.com/sse-web/sse-connect/releases'
).replace(/\/+$/, '');

export type PatchNote = 'none' | 'mismatch' | null;

export interface FileRef {
  url: string;
  size: number;
  sha256: string;
}

export interface PatchRef extends FileRef {
  fromVersion: string;
  fromSha256: string;
  algo: string;
}

export interface LatestRelease {
  version: string;
  versionCode: number;
  notes: string;
  apk: FileRef;
  patches: PatchRef[];
}

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'uptodate'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'installing'
  | 'error';

export interface UpdateState {
  available: boolean;
  status: UpdateStatus;
  installed: { versionCode: number; versionName: string } | null;
  latest: LatestRelease | null;
  patch: PatchRef | null;
  stage: string;
  done: number;
  total: number;
  usedPatch: boolean | null;
  downloaded: number;
  patchNote: PatchNote;
  message: string | null;
  needsPermission: boolean;
  checkedAt: number;
}

let state: UpdateState = {
  available: SseUpdater.available,
  status: 'idle',
  installed: SseUpdater.updateInfo(),
  latest: null,
  patch: null,
  stage: 'idle',
  done: 0,
  total: 0,
  usedPatch: null,
  downloaded: 0,
  patchNote: null,
  message: null,
  needsPermission: false,
  checkedAt: 0,
};

const listeners = new Set<() => void>();
let autoDownloadEnabled = true;

function setState(partial: Partial<UpdateState>): void {
  state = { ...state, ...partial };
  listeners.forEach((fn) => fn());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useUpdate(): UpdateState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export function setAutoUpdateEnabled(enabled: boolean): void {
  autoDownloadEnabled = enabled;
}

export function fmtBytes(n: number): string {
  return n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function pickPatch(latest: LatestRelease, installedSha: string): PatchRef | null {
  const fit = latest.patches.filter(
    (p) =>
      p.algo === 'bsdiff-bz2' &&
      p.fromSha256.toLowerCase() === installedSha.toLowerCase() &&
      p.size < latest.apk.size * 0.9
  );
  return fit.sort((a, b) => a.size - b.size)[0] ?? null;
}

async function getJson(url: string): Promise<any> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error(`Update server answered HTTP ${r.status}.`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchManifestFromReleases(): Promise<LatestRelease | null> {
  try {
    const m = await getJson(`${RELEASES_URL}/latest/download/sse-connect-update.json`);
    if (!m?.version || !m?.apk?.name || !m?.apk?.sha256) return null;
    const base = `${RELEASES_URL}/download/v${encodeURIComponent(String(m.version))}`;
    const patches: PatchRef[] = Array.isArray(m.patches)
      ? m.patches.map((p: PatchRef & { name: string }) => ({
          fromVersion: String(p.fromVersion),
          fromSha256: String(p.fromSha256),
          algo: String(p.algo || 'bsdiff-bz2'),
          size: Number(p.size),
          sha256: String(p.sha256),
          url: p.url || `${base}/${encodeURIComponent(p.name)}`,
        }))
      : [];
    return {
      version: String(m.version),
      versionCode: Number(m.versionCode || 0),
      notes: String(m.notes || ''),
      apk: {
        url: m.apk.url || `${base}/${encodeURIComponent(String(m.apk.name))}`,
        size: Number(m.apk.size),
        sha256: String(m.apk.sha256),
      },
      patches,
    };
  } catch {
    return null;
  }
}

export async function releasePatches(latest: LatestRelease): Promise<PatchRef[]> {
  try {
    const base = `${RELEASES_URL}/download/v${encodeURIComponent(latest.version)}`;
    const m = await getJson(`${base}/sse-connect-update.json`);
    if (String(m?.apk?.sha256).toLowerCase() !== latest.apk.sha256.toLowerCase() || !Array.isArray(m.patches)) {
      return [];
    }
    return m.patches.map((p: PatchRef & { name: string }) => ({
      ...p,
      url: p.url || `${base}/${encodeURIComponent(p.name)}`,
    }));
  } catch {
    return [];
  }
}

export async function checkForUpdate(opts: { manual?: boolean } = {}): Promise<void> {
  const busy = state.status;
  if (!SseUpdater.available || busy === 'checking' || busy === 'downloading' || busy === 'installing') return;
  const info = SseUpdater.updateInfo();
  if (!info) return;
  setState({ installed: info, status: 'checking', message: null });

  try {
    let latest: LatestRelease | null = null;
    try {
      const q = `edition=default&version=${encodeURIComponent(info.versionName)}`;
      const res = await getJson(`${UPDATE_BASE}/api/updates/${encodeURIComponent(UPDATE_SLUG)}?${q}`);
      if (res?.latest?.version && res?.latest?.apk?.sha256) {
        latest = res.latest as LatestRelease;
      }
    } catch {
      latest = null;
    }

    if (!latest) {
      latest = await fetchManifestFromReleases();
    }

    setState({ checkedAt: Date.now() });
    if (!latest) {
      if (opts.manual) {
        setState({ status: 'error', message: 'Could not reach the update server or GitHub Releases.' });
      } else {
        setState({ status: state.latest ? 'available' : 'idle' });
      }
      return;
    }

    if (compareSemver(latest.version, info.versionName) <= 0) {
      setState({ status: 'uptodate', latest, patch: null, patchNote: null });
      return;
    }

    let patch: PatchRef | null = null;
    let patchNote: PatchNote = null;
    try {
      const sha = await SseUpdater.installedSha();
      if (sha.toLowerCase() === latest.apk.sha256.toLowerCase()) {
        setState({ status: 'uptodate', latest, patch: null, patchNote: null });
        return;
      }
      const offered = latest.patches ?? [];
      patch = pickPatch({ ...latest, patches: offered }, sha);
      if (!patch) {
        const published = await releasePatches(latest);
        patch = pickPatch({ ...latest, patches: published }, sha);
        if (!patch) patchNote = offered.length + published.length > 0 ? 'mismatch' : 'none';
      }
    } catch {
      patch = null;
    }

    setState({ status: 'available', latest, patch, patchNote });
    if (autoDownloadEnabled && !SseUpdater.isMetered()) {
      void downloadUpdate();
    }
  } catch (e) {
    setState(
      opts.manual
        ? { status: 'error', message: (e as Error).message || 'Could not check for updates.' }
        : { status: state.latest ? 'available' : 'idle' }
    );
  }
}

export async function downloadUpdate(): Promise<void> {
  const { latest, patch, status } = state;
  if (!latest || status === 'downloading') return;
  setState({ status: 'downloading', message: null, stage: 'check', done: 0, total: 0, usedPatch: null, downloaded: 0 });
  const poll = setInterval(() => {
    const p = SseUpdater.updateProgress();
    setState({ stage: p.stage, done: p.done, total: p.total, downloaded: p.downloaded });
  }, 300);
  try {
    const plan = JSON.stringify({
      apk: latest.apk,
      ...(patch
        ? {
            patch: { url: patch.url, size: patch.size, sha256: patch.sha256 },
            fromSha256: patch.fromSha256,
          }
        : {}),
    });
    await SseUpdater.prepareUpdate(plan);
    const p = SseUpdater.updateProgress();
    setState({
      status: 'ready',
      usedPatch: p.usedPatch,
      downloaded: p.downloaded,
      message: p.patchProblem && !p.usedPatch ? p.patchProblem : null,
    });
  } catch (e) {
    const m = (e as Error).message || 'The download failed.';
    setState(/cancel/i.test(m) ? { status: 'available' } : { status: 'error', message: m });
  } finally {
    clearInterval(poll);
  }
}

export function cancelDownload(): void {
  SseUpdater.cancelUpdate();
}

export function installUpdate(): void {
  if (!SseUpdater.canInstallPackages()) {
    setState({ needsPermission: true });
    SseUpdater.openInstallSettings();
    return;
  }
  setState({ status: 'installing', needsPermission: false, message: null });
  try {
    SseUpdater.installUpdate();
  } catch (e) {
    setState({ status: 'ready', message: (e as Error).message });
  }
}

export function startUpdates(): () => void {
  if (!SseUpdater.available) return () => {};
  if (SseUpdater.updateResult().state === 'installing') {
    SseUpdater.clearUpdateFiles();
  }
  const first = setTimeout(() => {
    void checkForUpdate();
  }, 5000);
  const sub = AppState.addEventListener('change', (s) => {
    if (s !== 'active') return;
    if (state.status === 'installing') {
      const r = SseUpdater.updateResult();
      setState({ status: 'ready', message: r.state === 'failed' ? r.message : null });
    } else if (state.needsPermission && SseUpdater.canInstallPackages()) {
      setState({ needsPermission: false });
    } else if (Date.now() - state.checkedAt > 30 * 60 * 1000) {
      void checkForUpdate();
    }
  });
  return () => {
    clearTimeout(first);
    sub.remove();
  };
}
