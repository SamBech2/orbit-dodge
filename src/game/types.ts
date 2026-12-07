export type GamePhase = 'start' | 'playing' | 'paused' | 'levelup' | 'gameover';

export type EnemyKind =
  | 'raider'
  | 'jackal'
  | 'viper'
  | 'scorpion'
  | 'juggernaut'
  | 'acolyte'
  | 'warlord';

export type ShowcaseCharacterId = 'hero' | EnemyKind;

export type UpgradeId =
  | 'fireRate'
  | 'moveSpeed'
  | 'multiShot'
  | 'orbitShield'
  | 'piercing'
  | 'magnet'
  | 'vitality'
  | 'sunstoneNova';

export type UpgradeRarity = 'common' | 'rare' | 'epic';

export interface UpgradeOption {
  id: UpgradeId;
  title: string;
  description: string;
  icon: string;
  accent: string;
  rarity: UpgradeRarity;
  level: number;
  maxLevel: number;
}

export interface CharacterShowcaseEntry {
  id: ShowcaseCharacterId;
  name: string;
  role: string;
  faction: 'Hero' | 'Desert Foe' | 'Desert Beast' | 'Mini-Boss';
  accent: string;
  description: string;
  stats: string;
}

export interface InputVector {
  x: number;
  z: number;
}

export interface ArenaObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface ArenaWall {
  x: number;
  z: number;
  halfWidth: number;
  halfDepth: number;
  rotationY: number;
}

export interface ArenaArchway {
  x: number;
  z: number;
  rotationY: number;
  span: number;
}

export interface OasisPool {
  x: number;
  z: number;
  radius: number;
  slowMultiplier: number;
}

export interface SpawnGate {
  x: number;
  z: number;
  angle: number;
}

export interface UpgradeLevels {
  fireRate: number;
  moveSpeed: number;
  multiShot: number;
  orbitShield: number;
  piercing: number;
  magnet: number;
  vitality: number;
  sunstoneNova: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
  inFront: boolean;
  onScreen: boolean;
}

export interface WeaponEvolutions {
  solarRain: boolean;
  blazingChakrams: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  wave: number;
  score: number;
  bestScore: number;
  elapsedSeconds: number;
  beaconActive: boolean;
  beaconRemaining: number;
  beaconCharge: number;
  beaconTriggered: boolean;
  playerInBeacon: boolean;
  beaconScreenPos: ScreenPoint | null;
  gateWarningScreenPos: ScreenPoint | null;
  comboCount: number;
  comboTimer: number;
  comboMaxTimer: number;
  feverActive: boolean;
  evolutions: WeaponEvolutions;
  muted: boolean;
  upgrades: UpgradeLevels;
}
