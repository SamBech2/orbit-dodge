import type {
  ArenaArchway,
  ArenaObstacle,
  ArenaWall,
  CharacterShowcaseEntry,
  EliteAffix,
  EnemyKind,
  OasisPool,
  SpawnGate,
  UpgradeId,
  UpgradeLevels,
  UpgradeRarity,
} from './types';

export const PALETTE = {
  backdrop: 0x3b324e,
  skyZenith: 0x363052,
  skyMid: 0xb86b68,
  skyHorizon: 0xf4be82,
  sunCore: 0xfff1c4,
  fogWarm: 0xe7ad79,
  arena: 0xe6d3b7,
  arenaRim: 0xcfb492,
  arenaAccent: 0xd9c19f,
  arenaMosaic: 0xc9ab84,
  goldInlay: 0xe8b85a,
  duneSand: 0xe2b886,
  pillar: 0xd1b390,
  pillarCap: 0xbe9a74,
  gateStone: 0xc29e78,
  gateCrystal: 0xff8c52,
  bannerCrimson: 0xb8383b,
  palmTrunk: 0x7b563c,
  palmFrond: 0x4f8c78,
  torchFlame: 0xffae42,
  // Hero: vivid scarlet-crimson & burnished gold
  player: 0xe84a43,
  playerMantle: 0xc42d34,
  playerTunic: 0xfbf1e2,
  playerLeather: 0x5c3c2a,
  playerBronze: 0xe6b455,
  playerAccent: 0xfff6e5,
  // 7 Enemies: deep obsidian-indigo, tarnished bronze & turquoise-glint contrast
  raider: 0x4b3a6e,
  jackal: 0x8f5236,
  viper: 0x2f8f8b,
  scorpion: 0x8c2e2c,
  juggernaut: 0x5c4a3d,
  acolyte: 0x2e4c73,
  warlord: 0x5a2342,
  mintPickup: 0x5ec7a8,
  goldPickup: 0xf7cf78,
  projectile: 0xffc15e,
  enemyProjectile: 0x62b8e8,
  shield: 0xf7cf78,
  beacon: 0xf7cf78,
  spawnWarning: 0xff7e47,
  hitFlash: 0xffffff,
} as const;

export const HERO_MODEL_URL = './assets/models/desert-warrior.glb';
export const DRACO_DECODER_PATH =
  'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

export const ARENA_RADIUS = 48;
export const PLAYER_RADIUS = 0.68;
export const PLAYER_BASE_MAX_HP = 5;
export const PLAYER_INVULN_DURATION = 1.05;
export const PLAYER_BASE_SPEED = 8.6;
export const PLAYER_BASE_FIRE_INTERVAL = 0.54;
export const PLAYER_AUTO_AIM_RANGE = 16.5;
export const SAFE_SPAWN_DISTANCE = 11.0;

export const BEACON_INTERVAL = 15;
export const BEACON_DURATION = 9.5;
export const BEACON_RADIUS = 4.4;
export const BEACON_CHARGE_TIME = 4.2;
export const BEACON_FIRE_MULTIPLIER = 1.65;
export const BEACON_SCORE_MULTIPLIER = 2;

export const COMBO_DECAY_SECONDS = 4.2;
export const FEVER_COMBO_THRESHOLD = 12;
export const FEVER_FIRE_MULTIPLIER = 1.22;
export const URN_BLAST_RADIUS = 6.2;
export const URN_BLAST_DAMAGE = 5;
export const LOTUS_SPEED_SURGE_DURATION = 3.6;
export const LOTUS_SPEED_SURGE_MULT = 1.24;

export const BEST_SCORE_STORAGE_KEY = 'sunstone-arena-best-score';
export const MUTED_STORAGE_KEY = 'sunstone-arena-muted';

// --- Sprint 1: Combat Feel tuning ---------------------------------------
/** Dash / roll: short burst of speed with brief invulnerability frames. */
export const DASH_SPEED = 31;
export const DASH_DURATION = 0.17;
export const DASH_IFRAME_DURATION = 0.3;
export const DASH_BASE_COOLDOWN = 2.1;
export const DASH_MIN_COOLDOWN = 1.15;
/** Each Move Speed level shortens the dash cooldown by this fraction. */
export const DASH_COOLDOWN_PER_MOVE_LEVEL = 0.07;

/** Damage & crit scaling. */
export const POWER_DAMAGE_PER_LEVEL = 0.2;
export const BASE_CRIT_CHANCE = 0.05;
export const CRIT_CHANCE_PER_LEVEL = 0.09;
export const CRIT_MULTIPLIER = 2;
/** Extra damage per cleared realm (offsets the +45% enemy HP per realm). */
export const MASTERY_DAMAGE_PER_STACK = 0.15;

/** Weighted level-up card rolls (relative per-card weights). */
export const UPGRADE_RARITY_WEIGHTS: Record<UpgradeRarity, number> = {
  common: 1,
  rare: 0.62,
  epic: 0.34,
};
/** Rare/Epic weight bonus gained per player level (simple luck curve). */
export const UPGRADE_LUCK_PER_LEVEL = 0.025;
export const REROLLS_PER_REALM = 2;
export const BANISHES_PER_REALM = 1;

/** Elite enemy affixes. */
export const ELITE_MIN_WAVE = 4;
export const ELITE_BASE_CHANCE = 0.05;
export const ELITE_CHANCE_PER_WAVE = 0.008;
export const ELITE_CHANCE_PER_REALM = 0.015;
export const ELITE_MAX_CHANCE = 0.14;
export const ELITE_REWARD_MULTIPLIER = 2.5;
/** Slaying this many elites in a realm drops at most 1 bonus Relic Chest. */
export const ELITE_RELIC_KILLS_REQUIRED = 8;
export const MAX_ELITE_RELIC_CHESTS_PER_REALM = 1;
export const VOLATILE_BLAST_RADIUS = 3.8;
export const VOLATILE_FUSE_SECONDS = 0.8;

export interface EliteAffixMeta {
  label: string;
  color: number;
  hpMult: number;
  speedMult: number;
}

export const ELITE_AFFIXES: Record<EliteAffix, EliteAffixMeta> = {
  hasted: { label: 'HASTED', color: 0x5ef0ff, hpMult: 1.6, speedMult: 1.45 },
  armored: { label: 'ARMORED', color: 0xffc94a, hpMult: 2.6, speedMult: 0.9 },
  volatile: { label: 'VOLATILE', color: 0xff4d2e, hpMult: 1.8, speedMult: 1.05 },
  splitting: { label: 'SPLITTING', color: 0xc77dff, hpMult: 1.7, speedMult: 1 },
};

export const ELITE_AFFIX_IDS: EliteAffix[] = [
  'hasted',
  'armored',
  'volatile',
  'splitting',
];

export function createEmptyUpgradeLevels(): UpgradeLevels {
  return {
    fireRate: 0,
    moveSpeed: 0,
    multiShot: 0,
    orbitShield: 0,
    piercing: 0,
    magnet: 0,
    vitality: 0,
    sunstoneNova: 0,
    power: 0,
    critChance: 0,
    desertMirage: 0,
    desertSunburn: 0,
    tundraShatter: 0,
    tundraFrostbite: 0,
    rainforestContagion: 0,
    rainforestThorns: 0,
    alpineOverload: 0,
    alpineGale: 0,
    volcanicTrail: 0,
    volcanicEruption: 0,
    waterworldBroadside: 0,
    waterworldTide: 0,
  };
}

// --- Sprint 2: Living Arenas tuning -------------------------------------
/** Dynamic wave events begin at Wave 3 and recur periodically. */
export const ARENA_EVENT_MIN_WAVE = 3;
export const ARENA_EVENT_INITIAL_DELAY = 5.5;
export const ARENA_EVENT_BASE_COOLDOWN = 19.0;
export const ARENA_EVENT_MIN_COOLDOWN = 13.5;
export const ARENA_EVENT_TELEGRAPH_DURATION = 2.2;

/** Encroaching outer hazard ring (Waves 8–10). */
export const ARENA_SHRINK_START_WAVE = 8;
export const ARENA_SHRINK_RADII: Record<number, number> = {
  8: 41.5,
  9: 36.5,
  10: 32.5,
};
export const ARENA_SHRINK_SPEED = 1.65;
export const ARENA_OUTSIDE_DAMAGE_INTERVAL = 1.4;

/** Volcanic Forge Vent overheat threshold (seconds inside before burn). */
export const VOLCANIC_VENT_OVERHEAT_SECONDS = 1.85;
export const VOLCANIC_VENT_DAMAGE_MULT = 1.35;

/** Desert Oasis & Waterworld Coral tactical bonuses. */
export const OASIS_FIRE_RATE_MULT = 1.15;
export const CORAL_FIRE_RATE_MULT = 1.2;
export const ALPINE_SPRING_SPEED_MULT = 1.22;
export const ALPINE_SPRING_DASH_RECHARGE_MULT = 1.4;

// 4 grand broken sandstone archways encircling the central sun-dial plaza
const ARCH_DIST = 18.5;
const ARCH_SPAN = 6.2;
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

// Expanded shallow desert oasis sanctuary tucked into the northwest quadrant
export const OASIS_POOL: OasisPool = {
  x: -18.5,
  z: -17.5,
  radius: 5.4,
  slowMultiplier: 0.86,
};

// Oasis date palm placements (shared with scene rendering AND solid colliders)
export const OASIS_PALMS: Array<{
  x: number;
  z: number;
  height: number;
  lean: number;
}> = [
  { x: OASIS_POOL.x - OASIS_POOL.radius + 0.1, z: OASIS_POOL.z - 1.7, height: 5.0, lean: 0.18 },
  { x: OASIS_POOL.x - 1.5, z: OASIS_POOL.z - OASIS_POOL.radius + 0.15, height: 4.1, lean: -0.16 },
  { x: OASIS_POOL.x + 2.8, z: OASIS_POOL.z - OASIS_POOL.radius + 0.4, height: 4.5, lean: 0.12 },
];

// 8 flickering bronze torch braziers flanking the sun-dial plaza and outer avenues
export const TORCH_POSITIONS: Array<{ x: number; z: number }> = [
  ...[Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75].map(
    (a) => ({
      x: Math.cos(a) * 9.2,
      z: Math.sin(a) * 9.2,
    }),
  ),
  ...[0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].map((a) => ({
    x: Math.cos(a) * 32.5,
    z: Math.sin(a) * 32.5,
  })),
];

// 8 grand rim Portal Archways around the expanded radius-48 perimeter
export const SPAWN_GATES: SpawnGate[] = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2;
  return {
    x: Math.cos(angle) * (ARENA_RADIUS - 1.15),
    z: Math.sin(angle) * (ARENA_RADIUS - 1.15),
    angle,
  };
});

// 100% solid watertight circular colliders matching EVERY column, brazier, palm trunk & portal pillar
export const ARENA_OBSTACLES: ArenaObstacle[] = [
  // Archway twin plinths/columns (radius 1.48 encloses the full 2.1x2.1 plinth cleanly)
  ...ARENA_ARCHWAYS.flatMap((arch) => {
    const halfSpan = arch.span * 0.5;
    const tx = Math.cos(arch.rotationY) * halfSpan;
    const tz = -Math.sin(arch.rotationY) * halfSpan;
    return [
      { x: arch.x + tx, z: arch.z + tz, radius: 1.48 },
      { x: arch.x - tx, z: arch.z - tz, radius: 1.48 },
    ];
  }),
  // Torch brazier bronze bases
  ...TORCH_POSITIONS.map((t) => ({ x: t.x, z: t.z, radius: 0.72 })),
  // Oasis date palm trunks
  ...OASIS_PALMS.map((p) => ({ x: p.x, z: p.z, radius: 0.65 })),
  // Flanking obelisk pillars of the 8 rim Portal Archways
  ...SPAWN_GATES.flatMap((gate) => {
    const rimX = Math.cos(gate.angle) * (ARENA_RADIUS + 0.05);
    const rimZ = Math.sin(gate.angle) * (ARENA_RADIUS + 0.05);
    const tx = -Math.sin(gate.angle) * 1.65;
    const tz = Math.cos(gate.angle) * 1.65;
    return [
      { x: rimX + tx, z: rimZ + tz, radius: 0.85 },
      { x: rimX - tx, z: rimZ - tz, radius: 0.85 },
    ];
  }),
];

// 6 crumbling low sandstone temple walls across mid & outer rings (OBB encloses walls + base rubble)
export const ARENA_WALLS: ArenaWall[] = [
  // Mid-ring tactical ruin walls (3 quadrants; NW holds the Oasis Sanctuary)
  {
    x: Math.cos(Math.PI * 0.25) * 28.0,
    z: Math.sin(Math.PI * 0.25) * 28.0,
    halfWidth: 4.5,
    halfDepth: 1.15,
    rotationY: -Math.PI * 0.25 + Math.PI * 0.5,
  },
  {
    x: Math.cos(Math.PI * 0.75) * 28.0,
    z: Math.sin(Math.PI * 0.75) * 28.0,
    halfWidth: 4.5,
    halfDepth: 1.15,
    rotationY: -Math.PI * 0.75 + Math.PI * 0.5,
  },
  {
    x: Math.cos(Math.PI * 1.75) * 28.0,
    z: Math.sin(Math.PI * 1.75) * 28.0,
    halfWidth: 4.5,
    halfDepth: 1.15,
    rotationY: -Math.PI * 1.75 + Math.PI * 0.5,
  },
  // Framing ruin wall behind the northwest oasis sanctuary
  {
    x: Math.cos(Math.PI * 1.25) * 36.2,
    z: Math.sin(Math.PI * 1.25) * 36.2,
    halfWidth: 4.2,
    halfDepth: 1.15,
    rotationY: -Math.PI * 1.25 + Math.PI * 0.5,
  },
  // 2 outer courtyard flank walls for deeper kiting loops
  {
    x: Math.cos(Math.PI * 0.08) * 37.0,
    z: Math.sin(Math.PI * 0.08) * 37.0,
    halfWidth: 3.8,
    halfDepth: 1.1,
    rotationY: -Math.PI * 0.08 + Math.PI * 0.5,
  },
  {
    x: Math.cos(Math.PI * 0.92) * 37.0,
    z: Math.sin(Math.PI * 0.92) * 37.0,
    halfWidth: 3.8,
    halfDepth: 1.1,
    rotationY: -Math.PI * 0.92 + Math.PI * 0.5,
  },
];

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
    role: 'Nomadic Warrior-Archer • Ethereal Sun-Bow',
    faction: 'Hero',
    accent: '#E84A43',
    description:
      'Cel-shaded nomadic warrior-archer with windswept dark hair, golden brow band, crimson shoulder shawl, turquoise-gold sash, and glowing Sun-Bow. Twists smoothly to loose luminous golden arrows while striding.',
    stats: 'HP 5  •  Speed 8.6  •  Aim-While-Running Sun-Bow',
  },
  {
    id: 'raider',
    name: 'Sand-Wraith Raider',
    role: 'Twilight Wraith • Billowing Tattered Cloak',
    faction: 'Desert Foe',
    accent: '#7B5EA7',
    description:
      'Hooded twilight-indigo phantom gliding over the sand in tattered wind-rippled robes with haunting white pinpoint eyes.',
    stats: 'HP 2  •  Speed 3.4  •  Wave 1+',
  },
  {
    id: 'jackal',
    name: 'Dune Jackal',
    role: 'Shadow-Jackal Spirit • Pack Flanker',
    faction: 'Desert Beast',
    accent: '#D9A441',
    description:
      'Sleek obsidian spirit hound marked with glowing golden spine runes and trailing golden wisps. Hunts in coordinated packs of 2–3.',
    stats: 'HP 1  •  Speed 5.3  •  Packs of 2–3',
  },
  {
    id: 'viper',
    name: 'Sand-Viper',
    role: 'Gilded Mirage Wyrm • S-Curve Slither',
    faction: 'Desert Beast',
    accent: '#4EA8A1',
    description:
      'Obsidian-turquoise spirit serpent crowned with a ceremonial golden sun-crest hood. Erupts from ambush runes in swift S-curves.',
    stats: 'HP 2  •  Speed 4.6  •  Ambush Rings',
  },
  {
    id: 'scorpion',
    name: 'Giant Desert Scorpion',
    role: 'Obsidian Relic Stalker • Telegraphed Lunge',
    faction: 'Desert Beast',
    accent: '#B85C48',
    description:
      'Gold-inlaid obsidian arachnid guardian with crescent pincers and a radiant amber stinger. Paints a crimson lunge stripe before dashing.',
    stats: 'HP 5  •  Speed 3.1  •  Telegraphed Lunge',
  },
  {
    id: 'juggernaut',
    name: 'Brass Juggernaut',
    role: 'Sanctum Sentinel • Shield-Bash Charge',
    faction: 'Desert Foe',
    accent: '#C9923B',
    description:
      'Imposing robed temple sentinel behind a geometric golden mask and towering embossed Sun-Shield. Winds up a glowing shield-bash charge.',
    stats: 'HP 8  •  Speed 2.4  •  Shield-Bash Charge',
  },
  {
    id: 'acolyte',
    name: 'Sun-Cult Acolyte',
    role: 'Astral Seer • Solar Staff & Halo',
    faction: 'Desert Foe',
    accent: '#5B7FA6',
    description:
      'Levitating sapphire-and-gold mystic wearing a horned ivory solar mask and spinning calligraphic halo. Fires telegraphed astral bolts.',
    stats: 'HP 3  •  Speed 2.8  •  Telegraphed Bolts',
  },
  {
    id: 'warlord',
    name: 'Pharaoh Warlord',
    role: 'Golden Sovereign Colossus • Runic Halos',
    faction: 'Mini-Boss',
    accent: '#D9A441',
    description:
      'Monumental levitating sandstone-and-gold monarch encircled by glowing calligraphic script rings. Slams its Sun-Scepter for radial shockwaves, summons Shadow-Jackals at 50% HP, and drops a Relic Chest.',
    stats: 'HP 30+  •  Every 5 Waves  •  Drops Relic Chest',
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
    description: '+14% stride speed and −7% dash cooldown for sharper kiting.',
    icon: '➤',
    accent: '#4EA8A1',
    rarity: 'common',
    maxLevel: 5,
  },
  {
    id: 'power',
    title: 'Sunfire Might',
    description: '+20% damage to every attack, aura and shockwave.',
    icon: '✷',
    accent: '#F28C38',
    rarity: 'common',
    maxLevel: 5,
  },
  {
    id: 'critChance',
    title: 'Keen Eye',
    description: '+9% critical hit chance. Crits deal double damage.',
    icon: '✧',
    accent: '#F25C8C',
    rarity: 'rare',
    maxLevel: 4,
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
