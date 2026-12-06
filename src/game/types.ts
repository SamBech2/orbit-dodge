export type GamePhase = 'start' | 'playing' | 'paused' | 'levelup' | 'gameover';

export type EnemyKind = 'chaser' | 'flanker' | 'brute' | 'sniper' | 'boss';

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

export interface InputVector {
  x: number;
  z: number;
}

export interface ArenaObstacle {
  x: number;
  z: number;
  radius: number;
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
  muted: boolean;
  upgrades: UpgradeLevels;
}
