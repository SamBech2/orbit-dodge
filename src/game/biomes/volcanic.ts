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
  x: -18.0,
  z: 16.5,
  radius: 5.5,
  slowMultiplier: 0.88,
};

// ONLY 2 towering obsidian forge archways framing the East & North caldera ridges
const VOLCANIC_ARCHWAYS: ArenaArchway[] = [
  { x: 20.5, z: 3.5, rotationY: Math.PI * 0.46, span: 7.2 },
  { x: -6.5, z: -21.0, rotationY: -0.22, span: 7.2 },
];

// 4 jagged asymmetric cooled-lava ridge walls forming volcanic choke-points
const VOLCANIC_WALLS: ArenaWall[] = [
  { x: 16.5, z: -22.5, halfWidth: 4.8, halfDepth: 1.25, rotationY: -0.78 },
  { x: -27.5, z: -8.5, halfWidth: 5.0, halfDepth: 1.25, rotationY: 1.24 },
  { x: 8.5, z: 27.5, halfWidth: 5.2, halfDepth: 1.25, rotationY: -0.28 },
  { x: -31.0, z: 24.0, halfWidth: 4.2, halfDepth: 1.2, rotationY: 0.85 },
];

// 9 jagged obsidian basalt spire clusters scattered asymmetrically across the crater
const VOLCANIC_PROPS: Array<{
  x: number;
  z: number;
  height: number;
  lean: number;
}> = [
  { x: VOLCANIC_VENT.x - 6.0, z: VOLCANIC_VENT.z - 2.0, height: 6.2, lean: -0.14 },
  { x: VOLCANIC_VENT.x - 4.4, z: VOLCANIC_VENT.z + 4.8, height: 5.6, lean: 0.12 },
  { x: VOLCANIC_VENT.x + 2.2, z: VOLCANIC_VENT.z + 6.0, height: 5.9, lean: -0.11 },
  { x: 14.5, z: -8.5, height: 6.4, lean: 0.14 },
  { x: -16.5, z: -15.5, height: 5.8, lean: -0.13 },
  { x: 28.0, z: 18.5, height: 6.5, lean: 0.12 },
  { x: -1.5, z: 18.5, height: 5.4, lean: -0.1 },
  { x: 29.5, z: -15.5, height: 6.2, lean: 0.15 },
  { x: -24.5, z: 5.0, height: 5.7, lean: -0.12 },
];

// 6 blazing molten forge crucibles
const VOLCANIC_TORCHES: Array<{ x: number; z: number }> = [
  { x: -11.0, z: -4.0 },
  { x: 10.5, z: 9.5 },
  { x: 5.0, z: -13.0 },
  { x: -7.5, z: 28.0 },
  { x: 32.5, z: -4.0 },
  { x: -21.0, z: -28.0 },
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
  ...VOLCANIC_PROPS.map((p) => ({ x: p.x, z: p.z, radius: 0.92 })),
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
  subtitle: 'Cracked Basalt Caldera & Molten Veins',
  heroName: 'Ashen Forgemaster',
  heroRole: 'Obsidian Warrior • Magma Orbs',
  bossName: 'Inferno Magma Dragon',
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
      description: '+14% footing speed across cracked volcanic basalt; −7% dash cooldown.',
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
