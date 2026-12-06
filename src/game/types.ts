export type GamePhase = 'start' | 'playing' | 'levelup' | 'gameover';

export type EnemyKind = 'chaser' | 'flanker' | 'brute';

export type UpgradeId = 'fireRate' | 'moveSpeed' | 'multiShot' | 'orbitShield';

export interface UpgradeOption {
  id: UpgradeId;
  title: string;
  description: string;
  accent: string;
  level: number;
}

export interface InputVector {
  x: number;
  z: number;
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
  playerInBeacon: boolean;
}

export interface UpgradeLevels {
  fireRate: number;
  moveSpeed: number;
  multiShot: number;
  orbitShield: number;
}
