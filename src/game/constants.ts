import type {
  ArenaArchway,
  ArenaObstacle,
  ArenaWall,
  CharacterShowcaseEntry,
  EnemyKind,
  OasisPool,
  SpawnGate,
  UpgradeId,
  UpgradeRarity,
} from './types';

export const PALETTE = {
  backdrop: 0xf4efe6,
  skyHorizon: 0xf6dfc0,
  arena: 0xeae2d3,
  arenaRim: 0xd9cebc,
  arenaAccent: 0xdfd3be,
  arenaMosaic: 0xd5c7b0,
  duneSand: 0xe8d7ba,
  pillar: 0xd6c7b0,
  pillarCap: 0xc8b69b,
  gateStone: 0xcab99f,
  gateCrystal: 0xe88d67,
  palmTrunk: 0x8e6b4f,
  palmFrond: 0x6ea388,
  torchFlame: 0xffb347,
  player: 0xff6b6b,
  playerMantle: 0xe85a5a,
  playerTunic: 0xf7efe4,
  playerLeather: 0x6f4e37,
  playerBronze: 0xd4a259,
  playerAccent: 0xfff5ec,
  // 7 Fantasy/Medieval/Desert enemy palettes
  raider: 0x7b5ea7,
  jackal: 0xc98a5b,
  viper: 0x4ea8a1,
  scorpion: 0xb85c48,
  juggernaut: 0x8f6b4e,
  acolyte: 0x5b7fa6,
  warlord: 0x8c3b58,
  mintPickup: 0x81b29a,
  goldPickup: 0xf2cc8f,
  projectile: 0xffb35c,
  enemyProjectile: 0x5b7fa6,
  shield: 0xf2cc8f,
  beacon: 0xf2cc8f,
  spawnWarning: 0xe88d67,
  hitFlash: 0xffffff,
} as const;

export const HERO_MODEL_URL = './assets/models/desert-warrior.glb';
export const DRACO_DECODER_PATH =
  'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

export const ARENA_RADIUS = 34;
export const PLAYER_RADIUS = 0.68;
export const PLAYER_BASE_MAX_HP = 5;
export const PLAYER_INVULN_DURATION = 1.05;
export const PLAYER_BASE_SPEED = 8.2;
export const PLAYER_BASE_FIRE_INTERVAL = 0.54;
export const PLAYER_AUTO_AIM_RANGE = 16;
export const SAFE_SPAWN_DISTANCE = 9.0;

export const BEACON_INTERVAL = 15;
export const BEACON_DURATION = 9.0;
export const BEACON_RADIUS = 4.0;
export const BEACON_CHARGE_TIME = 4.2;
export const BEACON_FIRE_MULTIPLIER = 2;
export const BEACON_SCORE_MULTIPLIER = 2;

export const BEST_SCORE_STORAGE_KEY = 'sunstone-arena-best-score';
export const MUTED_STORAGE_KEY = 'sunstone-arena-muted';

// 4 broken sandstone archways encircling the central sun-dial plaza
const ARCH_DIST = 14.5;
const ARCH_SPAN = 5.4;
export const ARENA_ARCHWAYS: ArenaArchway[] = [
  0,
  Math.PI * 0.5,
  Math.PI,
  Math.PI * 1.5,
].map((angle) => ({
  x: Math.cos(angle) * ARCH_DIST,
  z: Math.sin(angle) * ARCH_DIST,
  rotationY: -angle + Math.PI * 0.5,
  span: ARCH_SPAN,
}));

// Shallow desert oasis pool tucked into the northwest quadrant
export const OASIS_POOL: OasisPool = {
  x: -13.2,
  z: -12.6,
  radius: 4.3,
  slowMultiplier: 0.86,
};

// 8 flickering bronze torch braziers flanking plaza and outer ring
export const TORCH_POSITIONS: Array<{ x: number; z: number }> = [
  // Inner sun-dial plaza corners
  ...[Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75].map(
    (a) => ({
      x: Math.cos(a) * 7.8,
      z: Math.sin(a) * 7.8,
    }),
  ),
  // Outer cardinal approach braziers
  ...[0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].map((a) => ({
    x: Math.cos(a) * 24.5,
    z: Math.sin(a) * 24.5,
  })),
];

// Circular collision obstacles: archway twin columns + torch brazier bases
export const ARENA_OBSTACLES: ArenaObstacle[] = [
  ...ARENA_ARCHWAYS.flatMap((arch) => {
    const halfSpan = arch.span * 0.5;
    const tx = Math.cos(arch.rotationY) * halfSpan;
    const tz = -Math.sin(arch.rotationY) * halfSpan;
    return [
      { x: arch.x + tx, z: arch.z + tz, radius: 1.05 },
      { x: arch.x - tx, z: arch.z - tz, radius: 1.05 },
    ];
  }),
  ...TORCH_POSITIONS.map((t) => ({ x: t.x, z: t.z, radius: 0.58 })),
];

// 4 crumbling low sandstone temple walls for tactical kiting routes
export const ARENA_WALLS: ArenaWall[] = [
  {
    x: Math.cos(Math.PI * 0.25) * 21.8,
    z: Math.sin(Math.PI * 0.25) * 21.8,
    halfWidth: 3.7,
    halfDepth: 0.85,
    rotationY: -Math.PI * 0.25 + Math.PI * 0.5,
  },
  {
    x: Math.cos(Math.PI * 0.75) * 21.8,
    z: Math.sin(Math.PI * 0.75) * 21.8,
    halfWidth: 3.7,
    halfDepth: 0.85,
    rotationY: -Math.PI * 0.75 + Math.PI * 0.5,
  },
  {
    x: Math.cos(Math.PI * 1.75) * 21.8,
    z: Math.sin(Math.PI * 1.75) * 21.8,
    halfWidth: 3.7,
    halfDepth: 0.85,
    rotationY: -Math.PI * 1.75 + Math.PI * 0.5,
  },
  {
    // Framing wall behind the northwest oasis sanctuary
    x: Math.cos(Math.PI * 1.25) * 26.2,
    z: Math.sin(Math.PI * 1.25) * 26.2,
    halfWidth: 3.4,
    halfDepth: 0.85,
    rotationY: -Math.PI * 1.25 + Math.PI * 0.5,
  },
];

// 8 fixed rim spawn gates around the expanded arena perimeter
export const SPAWN_GATES: SpawnGate[] = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2;
  return {
    x: Math.cos(angle) * (ARENA_RADIUS - 0.85),
    z: Math.sin(angle) * (ARENA_RADIUS - 0.85),
    angle,
  };
});

export interface EnemyConfig {
  name: string;
  role: string;
  color: number;
  radius: number;
  speed: number;
  hp: number;
  score: number;
  xp: number;
}

export const ENEMY_CONFIGS: Record<EnemyKind, EnemyConfig> = {
  raider: {
    name: 'Sand-Wraith Raider',
    role: 'Relentless Chaser',
    color: PALETTE.raider,
    radius: 0.64,
    speed: 3.4,
    hp: 2,
    score: 15,
    xp: 12,
  },
  jackal: {
    name: 'Dune Jackal',
    role: 'Pack Flanker',
    color: PALETTE.jackal,
    radius: 0.52,
    speed: 5.3,
    hp: 1,
    score: 18,
    xp: 12,
  },
  viper: {
    name: 'Sand-Viper',
    role: 'Ambush Serpent',
    color: PALETTE.viper,
    radius: 0.56,
    speed: 4.55,
    hp: 2,
    score: 24,
    xp: 16,
  },
  scorpion: {
    name: 'Giant Desert Scorpion',
    role: 'Armored Lunger',
    color: PALETTE.scorpion,
    radius: 0.88,
    speed: 3.05,
    hp: 5,
    score: 40,
    xp: 26,
  },
  juggernaut: {
    name: 'Brass Juggernaut',
    role: 'Shielded Brute',
    color: PALETTE.juggernaut,
    radius: 1.0,
    speed: 2.35,
    hp: 8,
    score: 55,
    xp: 34,
  },
  acolyte: {
    name: 'Sun-Cult Acolyte',
    role: 'Ranged Sorcerer',
    color: PALETTE.acolyte,
    radius: 0.64,
    speed: 2.75,
    hp: 3,
    score: 38,
    xp: 24,
  },
  warlord: {
    name: 'Pharaoh Warlord',
    role: 'Wave Mini-Boss',
    color: PALETTE.warlord,
    radius: 1.48,
    speed: 2.25,
    hp: 30,
    score: 250,
    xp: 120,
  },
};

export const SHOWCASE_ROSTER: CharacterShowcaseEntry[] = [
  {
    id: 'hero',
    name: 'Dune Ranger',
    role: 'Playable Hero • Sun-Bow Archer',
    faction: 'Hero',
    accent: '#FF6B6B',
    description:
      'Hooded desert nomad armed with a gilded recurve Sun-Bow and quiver of radiant arrows. Supports custom .glb drop-in at public/assets/models/desert-warrior.glb.',
    stats: 'HP 5  •  Speed 7.6  •  Auto-Aim Sun-Arrows',
  },
  {
    id: 'raider',
    name: 'Sand-Wraith Raider',
    role: 'Chaser • Curved Dagger',
    faction: 'Desert Foe',
    accent: '#7B5EA7',
    description:
      'Tattered desert bandit wrapped in dusty plum robes, relentlessly closing distance with a curved bronze dagger.',
    stats: 'HP 2  •  Speed 3.4  •  Wave 1+',
  },
  {
    id: 'jackal',
    name: 'Dune Jackal',
    role: 'Pack Flanker • Coordinated Packs',
    faction: 'Desert Beast',
    accent: '#C98A5B',
    description:
      'Lean, swift desert hound with glowing amber eyes. Hunts in coordinated packs of 2–3 to cut off your escape.',
    stats: 'HP 1  •  Speed 5.3  •  Packs of 2–3',
  },
  {
    id: 'viper',
    name: 'Sand-Viper',
    role: 'Ambush Serpent • S-Curve Slither',
    faction: 'Desert Beast',
    accent: '#4EA8A1',
    description:
      'Multi-segmented emerald dune serpent that erupts from mid-arena ambush rings and weaves in unpredictable S-curves.',
    stats: 'HP 2  •  Speed 4.6  •  Ambush Rings',
  },
  {
    id: 'scorpion',
    name: 'Giant Desert Scorpion',
    role: 'Bruiser • Pincer Lunge',
    faction: 'Desert Beast',
    accent: '#B85C48',
    description:
      'Chitin-armored arachnid with twin pincers and a venomous stinger tail. Bursts forward with sudden short-range lunges.',
    stats: 'HP 5  •  Speed 3.1  •  Wave 3+',
  },
  {
    id: 'juggernaut',
    name: 'Brass Juggernaut',
    role: 'Heavy Brute • Tower Shield & Mace',
    faction: 'Desert Foe',
    accent: '#8F6B4E',
    description:
      'Hulking sandstone-and-brass desert sentinel marching behind a bronze tower shield and spiked mace.',
    stats: 'HP 8  •  Speed 2.4  •  High Knockback Resist',
  },
  {
    id: 'acolyte',
    name: 'Sun-Cult Acolyte',
    role: 'Ranged Sniper • Solar Staff',
    faction: 'Desert Foe',
    accent: '#5B7FA6',
    description:
      'Robed desert sorcerer wearing a horned solar headdress. Keeps distance, telegraphs a target beam, and fires arcane bolts.',
    stats: 'HP 3  •  Speed 2.8  •  Telegraphed Bolts',
  },
  {
    id: 'warlord',
    name: 'Pharaoh Warlord',
    role: 'Mini-Boss • Twin Greataxes',
    faction: 'Mini-Boss',
    accent: '#8C3B58',
    description:
      'Towering crowned desert sovereign wielding twin bronze greataxes encircled by floating golden runic rings.',
    stats: 'HP 30+  •  Every 5 Waves  •  Golden Shard Hoard',
  },
];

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
    description: '+22% Sun-Bow draw speed to loose rapid arrow volleys.',
    icon: '⚡',
    accent: '#FF6B6B',
    rarity: 'common',
    maxLevel: 6,
  },
  {
    id: 'moveSpeed',
    title: 'Faster Move Speed',
    description: '+14% stride speed for sharper dune kiting and dodges.',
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
    description: '+1 extra Sun-Arrow per volley in a crisp fan spread.',
    icon: '✦',
    accent: '#7B5EA7',
    rarity: 'rare',
    maxLevel: 4,
  },
  {
    id: 'piercing',
    title: 'Piercing Arrows',
    description: 'Sun-Arrows pierce +1 additional enemy per hit.',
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
