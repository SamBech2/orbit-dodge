import type {
  ArenaObstacle,
  EnemyKind,
  SpawnGate,
  UpgradeId,
  UpgradeRarity,
} from './types';

export const PALETTE = {
  backdrop: 0xf4efe6,
  arena: 0xeae2d3,
  arenaRim: 0xd9cebc,
  arenaAccent: 0xdfd3be,
  arenaMosaic: 0xd5c7b0,
  pillar: 0xd6c7b0,
  pillarCap: 0xc8b69b,
  gateStone: 0xcab99f,
  gateCrystal: 0xe88d67,
  player: 0xff6b6b,
  playerMantle: 0xe85a5a,
  playerAccent: 0xfff5ec,
  chaser: 0x7b5ea7,
  flanker: 0x4ea8a1,
  brute: 0xe07a5f,
  sniper: 0x5b7fa6,
  boss: 0x9b4d6a,
  mintPickup: 0x81b29a,
  goldPickup: 0xf2cc8f,
  projectile: 0xff8c6b,
  enemyProjectile: 0x5b7fa6,
  shield: 0xf2cc8f,
  beacon: 0xf2cc8f,
  spawnWarning: 0xe88d67,
  hitFlash: 0xffffff,
} as const;

export const ARENA_RADIUS = 20;
export const PLAYER_RADIUS = 0.65;
export const PLAYER_BASE_MAX_HP = 5;
export const PLAYER_INVULN_DURATION = 1.05;
export const PLAYER_BASE_SPEED = 7.6;
export const PLAYER_BASE_FIRE_INTERVAL = 0.54;
export const PLAYER_AUTO_AIM_RANGE = 14.5;
export const SAFE_SPAWN_DISTANCE = 6.8;

export const BEACON_INTERVAL = 15;
export const BEACON_DURATION = 8.5;
export const BEACON_RADIUS = 3.7;
export const BEACON_CHARGE_TIME = 4.2;
export const BEACON_FIRE_MULTIPLIER = 2;
export const BEACON_SCORE_MULTIPLIER = 2;

export const BEST_SCORE_STORAGE_KEY = 'sunstone-arena-best-score';
export const MUTED_STORAGE_KEY = 'sunstone-arena-muted';

// 4 symmetrically spaced low-poly sandstone cover pillars
const PILLAR_DIST = 9.4;
export const ARENA_OBSTACLES: ArenaObstacle[] = [
  Math.PI * 0.25,
  Math.PI * 0.75,
  Math.PI * 1.25,
  Math.PI * 1.75,
].map((angle) => ({
  x: Math.cos(angle) * PILLAR_DIST,
  z: Math.sin(angle) * PILLAR_DIST,
  radius: 1.4,
}));

// 6 fixed rim spawn gates around the arena perimeter
export const SPAWN_GATES: SpawnGate[] = Array.from({ length: 6 }, (_, i) => {
  const angle = (i / 6) * Math.PI * 2;
  return {
    x: Math.cos(angle) * (ARENA_RADIUS - 0.75),
    z: Math.sin(angle) * (ARENA_RADIUS - 0.75),
    angle,
  };
});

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
    speed: 3.35,
    hp: 2,
    score: 15,
    xp: 12,
  },
  flanker: {
    color: PALETTE.flanker,
    radius: 0.52,
    speed: 5.25,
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
  sniper: {
    color: PALETTE.sniper,
    radius: 0.64,
    speed: 2.8,
    hp: 3,
    score: 35,
    xp: 22,
  },
  boss: {
    color: PALETTE.boss,
    radius: 1.45,
    speed: 2.2,
    hp: 28,
    score: 220,
    xp: 110,
  },
};

export interface UpgradeMeta {
  id: UpgradeId;
  title: string;
  description: string;
  icon: string;
  accent: string;
  rarity: UpgradeRarity;
  maxLevel: number;
}

export const UPGRADE_CATALOG: UpgradeMeta[] = [
  {
    id: 'fireRate',
    title: 'Faster Fire Rate',
    description: '+22% auto-fire cadence to melt incoming waves.',
    icon: '⚡',
    accent: '#FF6B6B',
    rarity: 'common',
    maxLevel: 6,
  },
  {
    id: 'moveSpeed',
    title: 'Faster Move Speed',
    description: '+14% movement speed for sharper kiting and dodges.',
    icon: '➤',
    accent: '#4EA8A1',
    rarity: 'common',
    maxLevel: 5,
  },
  {
    id: 'magnet',
    title: 'Shard Magnet',
    description: '+45% shard pull range & faster collection speed.',
    icon: '◎',
    accent: '#81B29A',
    rarity: 'common',
    maxLevel: 4,
  },
  {
    id: 'vitality',
    title: 'Sunstone Vitality',
    description: 'Heal +2 HP immediately and gain +1 Max HP.',
    icon: '♥',
    accent: '#E07A5F',
    rarity: 'common',
    maxLevel: 4,
  },
  {
    id: 'multiShot',
    title: 'Multi-Shot',
    description: '+1 extra projectile per volley in a crisp spread.',
    icon: '✦',
    accent: '#7B5EA7',
    rarity: 'rare',
    maxLevel: 4,
  },
  {
    id: 'piercing',
    title: 'Piercing Bolts',
    description: 'Projectiles pierce +1 additional enemy per hit.',
    icon: '»',
    accent: '#5B7FA6',
    rarity: 'rare',
    maxLevel: 4,
  },
  {
    id: 'orbitShield',
    title: 'Orbiting Shield',
    description: '+1 golden orbiting barrier that damages & knocks back.',
    icon: '◈',
    accent: '#D9A441',
    rarity: 'epic',
    maxLevel: 4,
  },
  {
    id: 'sunstoneNova',
    title: 'Sunstone Nova',
    description: 'Periodically unleashes a golden shockwave around you.',
    icon: '☀',
    accent: '#C9923B',
    rarity: 'epic',
    maxLevel: 4,
  },
];
