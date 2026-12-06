import type { EnemyKind, UpgradeId } from './types';

export const PALETTE = {
  backdrop: 0xf4efe6,
  arena: 0xeae2d3,
  arenaRim: 0xd9cebc,
  arenaAccent: 0xe1d7c6,
  player: 0xff6b6b,
  playerAccent: 0xffe3dc,
  chaser: 0x7b5ea7,
  flanker: 0x4ea8a1,
  brute: 0xe07a5f,
  mintPickup: 0x81b29a,
  goldPickup: 0xf2cc8f,
  projectile: 0xff8c6b,
  shield: 0xf2cc8f,
  beacon: 0xf2cc8f,
  hitFlash: 0xffffff,
} as const;

export const ARENA_RADIUS = 19;
export const PLAYER_RADIUS = 0.65;
export const PLAYER_MAX_HP = 5;
export const PLAYER_INVULN_DURATION = 1.05;
export const PLAYER_BASE_SPEED = 7.4;
export const PLAYER_BASE_FIRE_INTERVAL = 0.56;
export const PLAYER_AUTO_AIM_RANGE = 14.5;

export const BEACON_INTERVAL = 15;
export const BEACON_DURATION = 8;
export const BEACON_RADIUS = 3.6;
export const BEACON_FIRE_MULTIPLIER = 2;
export const BEACON_SCORE_MULTIPLIER = 2;

export const BEST_SCORE_STORAGE_KEY = 'sunstone-arena-best-score';

export interface EnemyConfig {
  color: number;
  radius: number;
  speed: number;
  hp: number;
  score: number;
  xp: number;
}

export const ENEMY_CONFIGS: Record<EnemyKind, EnemyConfig> = {
  chaser: {
    color: PALETTE.chaser,
    radius: 0.62,
    speed: 3.4,
    hp: 2,
    score: 15,
    xp: 12,
  },
  flanker: {
    color: PALETTE.flanker,
    radius: 0.52,
    speed: 5.4,
    hp: 1,
    score: 20,
    xp: 14,
  },
  brute: {
    color: PALETTE.brute,
    radius: 0.92,
    speed: 2.35,
    hp: 6,
    score: 45,
    xp: 30,
  },
};

export interface UpgradeMeta {
  id: UpgradeId;
  title: string;
  description: string;
  accent: string;
}

export const UPGRADE_CATALOG: UpgradeMeta[] = [
  {
    id: 'fireRate',
    title: 'Faster Fire Rate',
    description: '+22% auto-fire cadence to melt incoming waves.',
    accent: '#FF6B6B',
  },
  {
    id: 'moveSpeed',
    title: 'Faster Move Speed',
    description: '+15% movement speed for sharper kiting and dodges.',
    accent: '#4EA8A1',
  },
  {
    id: 'multiShot',
    title: 'Multi-Shot',
    description: '+1 extra projectile per volley in a tight spread.',
    accent: '#7B5EA7',
  },
  {
    id: 'orbitShield',
    title: 'Orbiting Shield',
    description: '+1 golden orbiting barrier that damages & knocks enemies back.',
    accent: '#D9A441',
  },
];
