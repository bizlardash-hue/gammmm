export type GameScreen = 'title' | 'playing' | 'paused' | 'garage';

export type PlayMode = 'solo' | 'coop';

export type WeatherStage = 'flurry' | 'steady' | 'gusts' | 'blizzard';

export type TimePreset = 'auto' | 'morning' | 'dusk' | 'night';

export interface PlowSkin {
  id: string;
  name: string;
  subtitle: string;
  cost: number;
  bodyHex: string;
  trimHex: string;
  bladeHex: string;
  bedHex: string;
  beaconHex: string;
}

export type UpgradeKey = 'bladeWidth' | 'enginePower' | 'tireGrip' | 'hearthMagnet';

export interface UpgradeDef {
  key: UpgradeKey;
  name: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costScale: number;
}

export interface UpgradeLevels {
  bladeWidth: number;
  enginePower: number;
  tireGrip: number;
  hearthMagnet: number;
}

export interface AudioSettings {
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  fireplaceVolume: number;
}

export interface PersistedProfile {
  coins: number;
  bestScore: number;
  totalSnowCleared: number;
  unlockedSkins: string[];
  p1SkinId: string;
  p2SkinId: string;
  upgrades: UpgradeLevels;
  audio: AudioSettings;
}

export interface ZoneStatus {
  id: string;
  name: string;
  clearedPct: number;
  isCleared: boolean;
  bonusAwarded: boolean;
}

export interface FloatingCallout {
  id: number;
  text: string;
  subtext?: string;
  x: number;
  y: number;
  tone: 'amber' | 'mint' | 'ice';
}

export interface HudSnapshot {
  score: number;
  coins: number;
  p1Score: number;
  p2Score: number;
  combo: number;
  comboProgress: number; // 0..1 remaining timer
  roadClearedPct: number;
  weather: WeatherStage;
  weatherLabel: string;
  timeOfDay: number; // 0..1 (0=dawn, 0.25=noon, 0.55=dusk, 0.78=night)
  timeLabel: string;
  shiftNumber: number;
  p1Boost: number; // 0..1
  p2Boost: number; // 0..1
  zones: ZoneStatus[];
  nearFireplace: boolean;
  recentBanner: string | null;
}

export const PLOW_SKINS: PlowSkin[] = [
  {
    id: 'hearth-red',
    name: 'Hearthstone Red',
    subtitle: 'Enamel crimson with brass blade edge',
    cost: 0,
    bodyHex: '#b8332a',
    trimHex: '#d4a359',
    bladeHex: '#d6a449',
    bedHex: '#7a4b2c',
    beaconHex: '#ffb347',
  },
  {
    id: 'nordic-pine',
    name: 'Nordic Spruce',
    subtitle: 'Deep alpine green with copper V-blade',
    cost: 180,
    bodyHex: '#255243',
    trimHex: '#d9d0be',
    bladeHex: '#c87344',
    bedHex: '#8d6442',
    beaconHex: '#ffd166',
  },
  {
    id: 'golden-retro',
    name: 'Amber Utility',
    subtitle: '1968 municipal ochre with chrome grille',
    cost: 320,
    bodyHex: '#d98a2b',
    trimHex: '#e8e4dc',
    bladeHex: '#4f5a65',
    bedHex: '#4c382a',
    beaconHex: '#ff9233',
  },
  {
    id: 'glacier-mint',
    name: 'Glacier Express',
    subtitle: 'Frosted celadon enamel with brushed steel',
    cost: 480,
    bodyHex: '#488b8f',
    trimHex: '#f1f5f7',
    bladeHex: '#b8c7d4',
    bedHex: '#596b75',
    beaconHex: '#7ce8ff',
  },
  {
    id: 'midnight-aurora',
    name: 'Midnight Aurora',
    subtitle: 'Deep slate indigo with luminous teal accents',
    cost: 680,
    bodyHex: '#22314d',
    trimHex: '#5ec9be',
    bladeHex: '#7ea4c4',
    bedHex: '#2f3d52',
    beaconHex: '#69f0df',
  },
  {
    id: 'royal-plum',
    name: 'Solstice Plum',
    subtitle: 'Rich winter berry lacquer with gold trim',
    cost: 950,
    bodyHex: '#632b48',
    trimHex: '#e3b857',
    bladeHex: '#dfb152',
    bedHex: '#4d2b3a',
    beaconHex: '#ffbe66',
  },
];

export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    key: 'bladeWidth',
    name: 'Wide-Arc Steel Blade',
    description: 'Widens your plow sweep and throws snow further off cleared lanes.',
    maxLevel: 5,
    baseCost: 110,
    costScale: 1.65,
  },
  {
    key: 'enginePower',
    name: 'Twin-Turbo Diesel',
    description: 'Higher top speed and effortless torque through deep blizzard drifts.',
    maxLevel: 5,
    baseCost: 120,
    costScale: 1.65,
  },
  {
    key: 'tireGrip',
    name: 'Heated Snow Chains',
    description: 'Sharper cornering traction on ice and faster turbo boost recharge.',
    maxLevel: 5,
    baseCost: 100,
    costScale: 1.6,
  },
  {
    key: 'hearthMagnet',
    name: 'Hearth Combo Resonance',
    description: 'Extends combo streak duration and increases coin yield per sweep.',
    maxLevel: 5,
    baseCost: 135,
    costScale: 1.7,
  },
];

export function getUpgradeCost(def: UpgradeDef, currentLevel: number): number {
  return Math.round(def.baseCost * Math.pow(def.costScale, currentLevel));
}
