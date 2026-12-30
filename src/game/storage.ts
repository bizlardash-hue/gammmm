import { PersistedProfile } from './types';

const STORAGE_KEY = 'hearthplow_profile_v1';

export const DEFAULT_PROFILE: PersistedProfile = {
  coins: 120,
  bestScore: 0,
  totalSnowCleared: 0,
  unlockedSkins: ['hearth-red', 'nordic-pine'],
  p1SkinId: 'hearth-red',
  p2SkinId: 'nordic-pine',
  upgrades: {
    bladeWidth: 0,
    enginePower: 0,
    tireGrip: 0,
    hearthMagnet: 0,
  },
  audio: {
    muted: false,
    musicVolume: 0.55,
    sfxVolume: 0.72,
    fireplaceVolume: 0.65,
  },
};

export function loadProfile(): PersistedProfile {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PROFILE);
    const parsed = JSON.parse(raw) as Partial<PersistedProfile>;
    return {
      coins: typeof parsed.coins === 'number' ? parsed.coins : DEFAULT_PROFILE.coins,
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : DEFAULT_PROFILE.bestScore,
      totalSnowCleared:
        typeof parsed.totalSnowCleared === 'number'
          ? parsed.totalSnowCleared
          : DEFAULT_PROFILE.totalSnowCleared,
      unlockedSkins: Array.isArray(parsed.unlockedSkins)
        ? Array.from(new Set(['hearth-red', ...parsed.unlockedSkins]))
        : [...DEFAULT_PROFILE.unlockedSkins],
      p1SkinId: parsed.p1SkinId || DEFAULT_PROFILE.p1SkinId,
      p2SkinId: parsed.p2SkinId || DEFAULT_PROFILE.p2SkinId,
      upgrades: {
        ...DEFAULT_PROFILE.upgrades,
        ...(parsed.upgrades || {}),
      },
      audio: {
        ...DEFAULT_PROFILE.audio,
        ...(parsed.audio || {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_PROFILE);
  }
}

export function saveProfile(profile: PersistedProfile): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
