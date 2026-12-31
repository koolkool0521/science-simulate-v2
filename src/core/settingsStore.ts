export type LightingPreset = 'sunny' | 'warm' | 'evening' | 'focus';

export interface AppSettings {
  sfxEnabled: boolean;
  sfxVolume: number; // 0..1
  bgmEnabled: boolean;
  bgmVolume: number; // 0..1
  lightingPreset: LightingPreset;
  shadowsEnabled: boolean;
  particlesEnabled: boolean;
  cameraSensitivity: number; // 0.5..2.0
  moveSpeed: number; // 0.6..1.6
  showShortcutHints: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  sfxEnabled: true,
  sfxVolume: 0.7,
  bgmEnabled: true,
  bgmVolume: 0.25,
  lightingPreset: 'sunny',
  shadowsEnabled: true,
  particlesEnabled: true,
  cameraSensitivity: 1.0,
  moveSpeed: 1.0,
  showShortcutHints: true
};

const STORAGE_KEY = 'science-sim-v2-settings';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class SettingsStore {
  private settings: AppSettings;
  private listeners = new Set<(s: AppSettings) => void>();

  constructor() {
    this.settings = this.load();
  }

  private load(): AppSettings {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_APP_SETTINGS };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_APP_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      const validPresets: LightingPreset[] = ['sunny', 'warm', 'evening', 'focus'];
      return {
        sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : DEFAULT_APP_SETTINGS.sfxEnabled,
        sfxVolume: typeof parsed.sfxVolume === 'number' ? clamp(parsed.sfxVolume, 0, 1) : DEFAULT_APP_SETTINGS.sfxVolume,
        bgmEnabled: typeof parsed.bgmEnabled === 'boolean' ? parsed.bgmEnabled : DEFAULT_APP_SETTINGS.bgmEnabled,
        bgmVolume: typeof parsed.bgmVolume === 'number' ? clamp(parsed.bgmVolume, 0, 1) : DEFAULT_APP_SETTINGS.bgmVolume,
        lightingPreset:
          parsed.lightingPreset && validPresets.includes(parsed.lightingPreset)
            ? parsed.lightingPreset
            : DEFAULT_APP_SETTINGS.lightingPreset,
        shadowsEnabled:
          typeof parsed.shadowsEnabled === 'boolean' ? parsed.shadowsEnabled : DEFAULT_APP_SETTINGS.shadowsEnabled,
        particlesEnabled:
          typeof parsed.particlesEnabled === 'boolean'
            ? parsed.particlesEnabled
            : DEFAULT_APP_SETTINGS.particlesEnabled,
        cameraSensitivity:
          typeof parsed.cameraSensitivity === 'number'
            ? clamp(parsed.cameraSensitivity, 0.5, 2.0)
            : DEFAULT_APP_SETTINGS.cameraSensitivity,
        moveSpeed:
          typeof parsed.moveSpeed === 'number'
            ? clamp(parsed.moveSpeed, 0.6, 1.6)
            : DEFAULT_APP_SETTINGS.moveSpeed,
        showShortcutHints:
          typeof parsed.showShortcutHints === 'boolean'
            ? parsed.showShortcutHints
            : DEFAULT_APP_SETTINGS.showShortcutHints
      };
    } catch {
      return { ...DEFAULT_APP_SETTINGS };
    }
  }

  private save(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore storage quota
    }
  }

  get(): AppSettings {
    return { ...this.settings };
  }

  update(patch: Partial<AppSettings>): AppSettings {
    this.settings = {
      ...this.settings,
      ...patch,
      sfxVolume: clamp(patch.sfxVolume ?? this.settings.sfxVolume, 0, 1),
      bgmVolume: clamp(patch.bgmVolume ?? this.settings.bgmVolume, 0, 1),
      cameraSensitivity: clamp(patch.cameraSensitivity ?? this.settings.cameraSensitivity, 0.5, 2.0),
      moveSpeed: clamp(patch.moveSpeed ?? this.settings.moveSpeed, 0.6, 1.6)
    };
    this.save();
    const snap = this.get();
    for (const cb of this.listeners) cb(snap);
    return snap;
  }

  reset(): AppSettings {
    this.settings = { ...DEFAULT_APP_SETTINGS };
    this.save();
    const snap = this.get();
    for (const cb of this.listeners) cb(snap);
    return snap;
  }

  subscribe(cb: (s: AppSettings) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}
