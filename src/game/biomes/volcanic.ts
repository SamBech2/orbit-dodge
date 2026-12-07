import { ARENA_RADIUS, PLAYER_RADIUS } from '../constants';
import type {
  ArenaArchway,
  ArenaObstacle,
  ArenaWall,
  OasisPool,
  SpawnGate,
} from '../types';
import type { BiomeConfig } from './types';

// Bubbling SW Magma Forge Vent tucked inside the obsidian caldera basin
const VOLCANIC_VENT: OasisPool = {
  x: -17,
  z: 16,
  radius: 5.4,
  slowMultiplier: 0.88,
};

// 4 towering obsidian caldera archways framing wide glowing ember lanes
const VOLCANIC_ARCH_DIST = 19.2;
const VOLCANIC_ARCH_SPAN = 7.0;
const VOLCANIC_ARCHWAYS: ArenaArchway[] = [
  Math.PI * 0.04,
  Math.PI * 0.54,
  Math.PI * 1.04,
  Math.PI * 1.54,
].map((angle) => ({
  x: Math.cos(angle) * VOLCANIC_ARCH_DIST,
  z: Math.sin(angle) * VOLCANIC_ARCH_DIST,
  rotationY: -angle + Math.PI * 0.5,
  span: VOLCANIC_ARCH_SPAN,
}));

// 6 fractured basalt caldera walls keeping wide (>= 2.8u) kiting passages
const VOLCANIC_WALLS: ArenaWall[] = [
  // Mid-ring NE fractured basalt wall
  {
    x: Math.cos(-Math.PI * 0.24) * 28.4,
    z: Math.sin(-Math.PI * 0.24) * 28.4,
    halfWidth: 4.5,
    halfDepth: 1.15,
    rotationY: Math.PI * 0.24 + Math.PI * 0.5,
  },
  // Mid-ring NW fractured basalt wall
  {
    x: Math.cos(-Math.PI * 0.74) * 28.4,
    z: Math.sin(-Math.PI * 0.74) * 28.4,
    halfWidth: 4.5,
    halfDepth: 1.15,
    rotationY: Math.PI * 0.74 + Math.PI * 0.5,
  },
  // Mid-ring SE fractured basalt wall
  {
    x: Math.cos(Math.PI * 0.26) * 28.4,
    z: Math.sin(Math.PI * 0.26) * 28.4,
    halfWidth: 4.5,
    halfDepth: 1.15,
    rotationY: -Math.PI * 0.26 + Math.PI * 0.5,
  },
  // Framing caldera wall behind the SW Magma Forge Vent
  {
    x: Math.cos(Math.PI * 0.76) * 37.5,
    z: Math.sin(Math.PI * 0.76) * 37.5,
    halfWidth: 4.4,
    halfDepth: 1.15,
    rotationY: -Math.PI * 0.76 + Math.PI * 0.5,
  },
  // Outer East basalt rampart
  {
    x: Math.cos(-Math.PI * 0.02) * 37.0,
    z: Math.sin(-Math.PI * 0.02) * 37.0,
    halfWidth: 4.0,
    halfDepth: 1.1,
    rotationY: Math.PI * 0.02 + Math.PI * 0.5,
  },
  // Outer North basalt rampart
  {
    x: Math.cos(-Math.PI * 0.52) * 37.0,
    z: Math.sin(-Math.PI * 0.52) * 37.0,
    halfWidth: 4.0,
    halfDepth: 1.1,
    rotationY: Math.PI * 0.52 + Math.PI * 0.5,
  },
];

// 6 jagged obsidian spire props (3 framing the SW Magma Forge Vent + 3 caldera monoliths)
const VOLCANIC_PROPS: Array<{
  x: number;
  z: number;
  height: number;
  lean: number;
}> = [
  {
    x: VOLCANIC_VENT.x - 6.1,
    z: VOLCANIC_VENT.z - 1.8,
    height: 6.0,
    lean: -0.14,
  },
  {
    x: VOLCANIC_VENT.x - 4.7,
    z: VOLCANIC_VENT.z + 4.4,
    height: 5.5,
    lean: 0.12,
  },
  {
    x: VOLCANIC_VENT.x + 1.6,
    z: VOLCANIC_VENT.z + 6.2,
    height: 5.8,
    lean: -0.11,
  },
  { x: 25.0, z: -9.5, height: 6.2, lean: 0.13 },
  { x: -24.5, z: -12.0, height: 5.7, lean: -0.13 },
  { x: 11.5, z: 27.5, height: 6.1, lean: 0.12 },
];

// 8 molten crucible braziers lining the inner forge plaza & outer caldera passes
const VOLCANIC_TORCHES: Array<{ x: number; z: number }> = [
  ...[Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75].map(
    (a) => ({
      x: Math.cos(a) * 9.8,
      z: Math.sin(a) * 9.8,
    }),
  ),
  ...[Math.PI * 0.12, Math.PI * 0.44, Math.PI * 1.12, Math.PI * 1.66].map(
    (a) => ({
      x: Math.cos(a) * 32.8,
      z: Math.sin(a) * 32.8,
    }),
  ),
];

// 8 carved obsidian rim portals rotated 22.5° off cardinal axes
const VOLCANIC_SPAWN_GATES: SpawnGate[] = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
  return {
    x: Math.cos(angle) * (ARENA_RADIUS - 1.15),
    z: Math.sin(angle) * (ARENA_RADIUS - 1.15),
    angle,
  };
});

// 100% solid circular colliders strictly matching EVERY archway pillar, crucible, obsidian spire & portal pillar
const VOLCANIC_OBSTACLES: ArenaObstacle[] = [
  ...VOLCANIC_ARCHWAYS.flatMap((arch) => {
    const halfSpan = arch.span * 0.5;
    const tx = Math.cos(arch.rotationY) * halfSpan;
    const tz = -Math.sin(arch.rotationY) * halfSpan;
    return [
      { x: arch.x + tx, z: arch.z + tz, radius: 1.48 },
      { x: arch.x - tx, z: arch.z - tz, radius: 1.48 },
    ];
  }),
  ...VOLCANIC_TORCHES.map((t) => ({ x: t.x, z: t.z, radius: 0.72 })),
  ...VOLCANIC_PROPS.map((p) => ({ x: p.x, z: p.z, radius: 0.85 })),
  ...VOLCANIC_SPAWN_GATES.flatMap((gate) => {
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

export const VOLCANIC_BIOME: BiomeConfig = {
  id: 'volcanic',
  order: 5,
  name: 'Volcanic Eruption',
  subtitle: 'Obsidian Magma Caldera',
  heroName: 'Ashen Forgemaster',
  heroRole: 'Ember-Mask Nomad • Magma Orbs',
  bossName: 'Obsidian Colossus',
  accentHex: '#FF6B3D',
  playerRadius: PLAYER_RADIUS,
  locomotion: 'biped',
  attackStyle: 'magmaSplash',
  defenseStyle: 'cinderAura',
  healingStyle: 'phoenixCinder',
  terrainMode: 'volcanic',
  kitSummary: {
    attack: 'Magma Orbs — AoE explosive splash + scorching lava pools',
    defense: 'Obsidian Bulwark — molten plates + scorching Cinder Aura',
    healing:
      'Phoenix Cinders — homing healing embers every 8 kills & Forge Vent',
    evolutionA: {
      name: 'Supernova Barrage',
      desc: 'Forge Haste Lv.3 + Magma Volley Lv.2 — +2 huge molten splash orbs',
    },
    evolutionB: {
      name: 'Inferno Crown',
      desc: 'Obsidian Bulwark Lv.2 + Caldera Nova Lv.2 — 2× damage blazing plates & wider scorch',
    },
  },
  atmosphere: {
    skyZenith: 0x1a0c16,
    skyMid: 0x6b221e,
    skyHorizon: 0xf27b3d,
    fogColor: 0x5c241e,
    fogNear: 64,
    fogFar: 188,
    sunCore: 0xffd27a,
    sunHalo: 0xff6229,
    hemiSky: 0xd68468,
    hemiGround: 0x3b2126,
    dirColor: 0xffbe7a,
    dirIntensity: 1.62,
    rimColor: 0x8f45d6,
    rimIntensity: 0.72,
    accentColor: 0xff6b3d,
    beaconColor: 0xffa63d,
    portalColor: 0x4fd6c8,
  },
  upgradeOverrides: {
    fireRate: {
      title: 'Forge Haste',
      description:
        '+22% Magma Orb cast speed for relentless molten caldera barrages.',
      icon: '⚡',
    },
    moveSpeed: {
      title: 'Ember Stride',
      description: '+14% footing speed across cracked volcanic basalt.',
      icon: '➤',
    },
    magnet: {
      title: 'Updraft Draw',
      description: '+45% shard pull range & faster phoenix cinder recovery.',
      icon: '◎',
    },
    vitality: {
      title: 'Cinder Heart',
      description: 'Restore +2 HP immediately and gain +1 Max HP.',
      icon: '♥',
    },
    multiShot: {
      title: 'Magma Volley',
      description: '+1 extra explosive Magma Orb hurled per forged volley.',
      icon: '✦',
    },
    piercing: {
      title: 'Molten Core',
      description:
        'Magma Orbs punch deeper through packs, expanding splash & lava pools.',
      icon: '»',
    },
    orbitShield: {
      title: 'Obsidian Bulwark',
      description:
        '+1 orbiting molten basalt plate & wider scorching Cinder Aura.',
      icon: '◈',
    },
    sunstoneNova: {
      title: 'Caldera Nova',
      description:
        'Periodically erupts a blazing volcanic shockwave around you.',
      icon: '✺',
    },
  },
  layout: {
    obstacles: VOLCANIC_OBSTACLES,
    walls: VOLCANIC_WALLS,
    archways: VOLCANIC_ARCHWAYS,
    hazardZone: VOLCANIC_VENT,
    props: VOLCANIC_PROPS,
    torches: VOLCANIC_TORCHES,
    spawnGates: VOLCANIC_SPAWN_GATES,
  },
};
