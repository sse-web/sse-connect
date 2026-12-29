import { Platform } from 'react-native';

export interface InstalledApkInfo {
  versionCode: number;
  versionName: string;
  size: number;
}

export interface NativeUpdateProgress {
  stage: string;
  done: number;
  total: number;
  error: string | null;
  usedPatch: boolean;
  patchProblem: string | null;
  downloaded: number;
}

export interface NativeInstallResult {
  state: string;
  message: string | null;
}

interface SseUpdaterNative {
  updateInfo(): string;
  installedSha(): Promise<string>;
  canInstallPackages(): boolean;
  openInstallSettings(): void;
  isMetered(): boolean;
  prepareUpdate(plan: string): Promise<string>;
  updateProgress(): string;
  cancelUpdate(): void;
  installUpdate(): void;
  updateResult(): string;
  clearUpdateFiles(): void;
}

let nativeMod: SseUpdaterNative | null = null;
if (Platform.OS === 'android') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { requireNativeModule } = require('expo-modules-core') as {
      requireNativeModule: <T>(name: string) => T;
    };
    nativeMod = requireNativeModule<SseUpdaterNative>('SseUpdater');
  } catch {
    nativeMod = null;
  }
}

export const SseUpdater = {
  available: nativeMod !== null,

  updateInfo(): InstalledApkInfo | null {
    if (!nativeMod) return null;
    try {
      return JSON.parse(nativeMod.updateInfo()) as InstalledApkInfo;
    } catch {
      return null;
    }
  },

  installedSha(): Promise<string> {
    if (!nativeMod) return Promise.reject(new Error('Native updater unavailable'));
    return nativeMod.installedSha();
  },

  canInstallPackages(): boolean {
    return nativeMod ? nativeMod.canInstallPackages() : false;
  },

  openInstallSettings(): void {
    nativeMod?.openInstallSettings();
  },

  isMetered(): boolean {
    return nativeMod ? nativeMod.isMetered() : true;
  },

  prepareUpdate(plan: string): Promise<string> {
    if (!nativeMod) return Promise.reject(new Error('Native updater unavailable'));
    return nativeMod.prepareUpdate(plan);
  },

  updateProgress(): NativeUpdateProgress {
    if (!nativeMod) {
      return {
        stage: 'idle',
        done: 0,
        total: 0,
        error: null,
        usedPatch: false,
        patchProblem: null,
        downloaded: 0,
      };
    }
    try {
      return JSON.parse(nativeMod.updateProgress()) as NativeUpdateProgress;
    } catch {
      return {
        stage: 'idle',
        done: 0,
        total: 0,
        error: null,
        usedPatch: false,
        patchProblem: null,
        downloaded: 0,
      };
    }
  },

  cancelUpdate(): void {
    nativeMod?.cancelUpdate();
  },

  installUpdate(): void {
    nativeMod?.installUpdate();
  },

  updateResult(): NativeInstallResult {
    if (!nativeMod) return { state: '', message: null };
    try {
      return JSON.parse(nativeMod.updateResult()) as NativeInstallResult;
    } catch {
      return { state: '', message: null };
    }
  },

  clearUpdateFiles(): void {
    nativeMod?.clearUpdateFiles();
  },
};
