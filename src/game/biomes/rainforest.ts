import { ARENA_RADIUS, PLAYER_RADIUS } from '../constants';
import type {
  ArenaArchway,
  ArenaObstacle,
  ArenaWall,
  OasisPool,
  SpawnGate,
} from '../types';
import type { BiomeConfig } from './types';

// Glowing emerald jungle pool tucked into the southeast canopy quadrant
const RAINFOREST_POOL: OasisPool = {
  x: 16.5,
  z: 16.5,
  radius: 5.4,
  slowMultiplier: 0.87,
};

// 4 mossy temple archways encircling the central emerald sanctuary
const RAINFOREST_ARCH_DIST = 19.0;
const RAINFOREST_ARCH_SPAN = 6.8;
const RAINFOREST_ARCHWAYS: ArenaArchway[] = [
  -Math.PI * 0.02,
  Math.PI * 0.48,
  Math.PI * 0.98,
  Math.PI * 1.48,
].map((angle) => ({
  x: Math.cos(angle) * RAINFOREST_ARCH_DIST,
  z: Math.sin(angle) * RAINFOREST_ARCH_DIST,
  rotationY: -angle + Math.PI * 0.5,
  span: RAINFOREST_ARCH_SPAN,
}));

// 6 overgrown stepped ruin walls with wide (>= 2.8u) kiting passages
const RAINFOREST_WALLS: ArenaWall[] = [
  // Mid-ring NE overgrown temple terrace
  {
    x: Math.cos(-Math.PI * 0.26) * 28.2,
    z: Math.sin(-Math.PI * 0.26) * 28.2,
    halfWidth: 4.5,
    halfDepth: 1.15,
    rotationY: Math.PI * 0.26 + Math.PI * 0.5,
  },
  // Mid-ring NW overgrown temple terrace
  {
    x: Math.cos(-Math.PI * 0.74) * 28.2,
    z: Math.sin(-Math.PI * 0.74) * 28.2,
    halfWidth: 4.5,
    halfDepth: 1.15,
    rotationY: Math.PI * 0.74 + Math.PI * 0.5,
  },
  // Mid-ring SW overgrown temple terrace
  {
    x: Math.cos(Math.PI * 0.76) * 28.2,
    z: Math.sin(Math.PI * 0.76) * 28.2,
    halfWidth: 4.5,
    halfDepth: 1.15,
    rotationY: -Math.PI * 0.76 + Math.PI * 0.5,
  },
  // Framing stepped ruin wall behind the SE jungle pool
  {
    x: Math.cos(Math.PI * 0.25) * 37.4,
    z: Math.sin(Math.PI * 0.25) * 37.4,
    halfWidth: 4.3,
    halfDepth: 1.15,
    rotationY: -Math.PI * 0.25 + Math.PI * 0.5,
  },
  // Outer W mossy monolith wall
  {
    x: Math.cos(Math.PI * 1.06) * 36.8,
    z: Math.sin(Math.PI * 1.06) * 36.8,
    halfWidth: 3.9,
    halfDepth: 1.1,
    rotationY: -Math.PI * 1.06 + Math.PI * 0.5,
  },
  // Outer N mossy monolith wall
  {
    x: Math.cos(-Math.PI * 0.52) * 36.8,
    z: Math.sin(-Math.PI * 0.52) * 36.8,
    halfWidth: 3.9,
    halfDepth: 1.1,
    rotationY: Math.PI * 0.52 + Math.PI * 0.5,
  },
];

// 6 giant banyan tree props (3 framing the SE jungle pool + 3 canopy guardians)
const RAINFOREST_PROPS: Array<{
  x: number;
  z: number;
  height: number;
  lean: number;
}> = [
  {
    x: RAINFOREST_POOL.x + 5.4,
    z: RAINFOREST_POOL.z + 1.6,
    height: 6.2,
    lean: 0.14,
  },
  {
    x: RAINFOREST_POOL.x + 2.1,
    z: RAINFOREST_POOL.z + 5.3,
    height: 5.6,
    lean: -0.13,
  },
  {
    x: RAINFOREST_POOL.x - 2.6,
    z: RAINFOREST_POOL.z + 5.1,
    height: 5.9,
    lean: 0.15,
  },
  { x: -24.5, z: -9.0, height: 6.4, lean: -0.14 },
  { x: -9.5, z: 26.5, height: 5.8, lean: 0.12 },
  { x: 25.5, z: -8.5, height: 6.0, lean: -0.13 },
];

// 8 glowing jade spirit braziers flanking the inner temple ring & outer canopy avenues
const RAINFOREST_TORCHES: Array<{ x: number; z: number }> = [
  ...[Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75].map(
    (a) => ({
      x: Math.cos(a) * 9.4,
      z: Math.sin(a) * 9.4,
    }),
  ),
  ...[Math.PI * 0.05, Math.PI * 0.48, Math.PI * 0.92, Math.PI * 1.62].map(
    (a) => ({
      x: Math.cos(a) * 32.5,
      z: Math.sin(a) * 32.5,
    }),
  ),
];

// 8 vine-draped rim temple portals encircling the rainforest arena
const RAINFOREST_SPAWN_GATES: SpawnGate[] = Array.from(
  { length: 8 },
  (_, i) => {
    const angle = (i / 8) * Math.PI * 2;
    return {
      x: Math.cos(angle) * (ARENA_RADIUS - 1.15),
      z: Math.sin(angle) * (ARENA_RADIUS - 1.15),
      angle,
    };
  },
);

// 100% solid circular colliders strictly matching EVERY archway pillar, brazier, banyan trunk & portal pillar
const RAINFOREST_OBSTACLES: ArenaObstacle[] = [
  ...RAINFOREST_ARCHWAYS.flatMap((arch) => {
    const halfSpan = arch.span * 0.5;
    const tx = Math.cos(arch.rotationY) * halfSpan;
    const tz = -Math.sin(arch.rotationY) * halfSpan;
    return [
      { x: arch.x + tx, z: arch.z + tz, radius: 1.48 },
      { x: arch.x - tx, z: arch.z - tz, radius: 1.48 },
    ];
  }),
  ...RAINFOREST_TORCHES.map((t) => ({ x: t.x, z: t.z, radius: 0.72 })),
  ...RAINFOREST_PROPS.map((p) => ({ x: p.x, z: p.z, radius: 0.85 })),
  ...RAINFOREST_SPAWN_GATES.flatMap((gate) => {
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

export const RAINFOREST_BIOME: BiomeConfig = {
  id: 'rainforest',
  order: 3,
  name: 'Dense Rainforest',
  subtitle: 'Emerald Canopy Ruins',
  heroName: 'Canopy Stalker',
  heroRole: 'Jade Mask Nomad • Ricochet Chakrams',
  bossName: 'Overgrowth Titan',
  accentHex: '#46C992',
  playerRadius: PLAYER_RADIUS,
  locomotion: 'biped',
  attackStyle: 'ricochetChakrams',
  defenseStyle: 'thornVines',
  healingStyle: 'nectarOrchid',
  terrainMode: 'rainforest',
  kitSummary: {
    attack:
      'Ricochet Thorn Chakrams — Razor jade blades that bounce between foes and inflict Venom DoT.',
    defense:
      'Bramble Vines — Orbiting thorny vine barbs paired with toxic Spore Bursts.',
    healing:
      'Nectar Orchids — Harvest sunbeam-lit canopy blooms for +1 HP & a swift jungle surge.',
    evolutionA: {
      name: 'Swarm Tempest',
      desc: 'Canopy Haste Lv.3 + Twin Chakrams Lv.2 unleashes rapid ricocheting chakram storms.',
    },
    evolutionB: {
      name: 'Venom Crown',
      desc: 'Bramble Vines Lv.2 + Spore Burst Lv.2 crowns you in lethal venom-thorn blades.',
    },
  },
  atmosphere: {
    skyZenith: 0x163834,
    skyMid: 0x2d6b56,
    skyHorizon: 0xc2d99b,
    fogColor: 0x7cb088,
    fogNear: 64,
    fogFar: 185,
    sunCore: 0xfff5c7,
    sunHalo: 0xb8f29e,
    hemiSky: 0x8cd9a8,
    hemiGround: 0x3b5c42,
    dirColor: 0xffe8a8,
    dirIntensity: 1.54,
    rimColor: 0x5be89e,
    rimIntensity: 0.62,
    accentColor: 0x46c992,
    beaconColor: 0x7ef2a8,
    portalColor: 0x7ac7ff,
  },
  upgradeOverrides: {
    fireRate: {
      title: 'Canopy Haste',
      description:
        '+22% Thorn Chakram throw cadence for relentless jungle volleys.',
      icon: '⚡',
    },
    moveSpeed: {
      title: 'Panther Stride',
      description: '+14% footing speed for nimble weaving through canopy ruins.',
      icon: '➤',
    },
    magnet: {
      title: 'Pollen Drift',
      description: '+45% shard pull range & faster spirit-nectar collection.',
      icon: '◎',
    },
    vitality: {
      title: 'Heartwood Vitality',
      description: 'Restore +2 HP immediately and gain +1 Max HP.',
      icon: '♥',
    },
    multiShot: {
      title: 'Twin Chakrams',
      description: '+1 extra Ricochet Thorn Chakram thrown per volley.',
      icon: '✦',
    },
    piercing: {
      title: 'Extra Ricochet',
      description:
        'Thorn Chakrams bounce to +1 additional enemy and deepen Venom DoT.',
      icon: '»',
    },
    orbitShield: {
      title: 'Bramble Vines',
      description:
        '+1 orbiting thorny vine barb that slashes, knocks back & poisons foes.',
      icon: '◈',
    },
    sunstoneNova: {
      title: 'Spore Burst',
      description:
        'Periodically erupts a toxic emerald spore shockwave around you.',
      icon: '✿',
    },
  },
  layout: {
    obstacles: RAINFOREST_OBSTACLES,
    walls: RAINFOREST_WALLS,
    archways: RAINFOREST_ARCHWAYS,
    hazardZone: RAINFOREST_POOL,
    props: RAINFOREST_PROPS,
    torches: RAINFOREST_TORCHES,
    spawnGates: RAINFOREST_SPAWN_GATES,
  },
};
