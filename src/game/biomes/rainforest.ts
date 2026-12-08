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
  x: 17.5,
  z: 16.5,
  radius: 5.5,
  slowMultiplier: 0.87,
};

// ONLY 2 overgrown Mayan temple archways on the North & West edges of the clearing
const RAINFOREST_ARCHWAYS: ArenaArchway[] = [
  { x: -3.5, z: -21.5, rotationY: 0.16, span: 7.0 },
  { x: -21.5, z: 5.5, rotationY: Math.PI * 0.44, span: 7.0 },
];

// 4 organic fallen giant jungle logs & mossy stone terraces angled asymmetrically
const RAINFOREST_WALLS: ArenaWall[] = [
  { x: 20.0, z: -13.5, halfWidth: 5.2, halfDepth: 1.15, rotationY: -0.58 },
  { x: -13.0, z: 24.5, halfWidth: 4.8, halfDepth: 1.15, rotationY: 0.42 },
  { x: 29.0, z: 2.5, halfWidth: 4.4, halfDepth: 1.15, rotationY: 1.38 },
  { x: -28.0, z: -15.0, halfWidth: 4.6, halfDepth: 1.15, rotationY: 0.72 },
];

// 9 massive buttress-rooted giant banyans forming organic jungle clearings & sightlines
const RAINFOREST_PROPS: Array<{
  x: number;
  z: number;
  height: number;
  lean: number;
}> = [
  { x: RAINFOREST_POOL.x + 5.6, z: RAINFOREST_POOL.z + 1.5, height: 6.6, lean: 0.14 },
  { x: RAINFOREST_POOL.x + 1.8, z: RAINFOREST_POOL.z + 5.5, height: 6.0, lean: -0.13 },
  { x: RAINFOREST_POOL.x - 3.2, z: RAINFOREST_POOL.z + 5.0, height: 6.2, lean: 0.15 },
  { x: -15.0, z: -10.5, height: 6.8, lean: -0.14 },
  { x: 11.5, z: -25.0, height: 6.4, lean: 0.12 },
  { x: 2.5, z: 26.5, height: 6.2, lean: -0.12 },
  { x: -29.0, z: 18.0, height: 6.5, lean: 0.15 },
  { x: 30.5, z: -20.0, height: 6.0, lean: -0.11 },
  { x: 13.0, z: 2.0, height: 5.8, lean: 0.1 },
];

// 6 jade spirit fireflies/braziers scattered organically near trail bends
const RAINFOREST_TORCHES: Array<{ x: number; z: number }> = [
  { x: 9.5, z: -7.5 },
  { x: -9.5, z: 8.5 },
  { x: 1.5, z: 13.5 },
  { x: -13.5, z: -25.0 },
  { x: 27.5, z: 24.0 },
  { x: -32.0, z: -2.0 },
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
  ...RAINFOREST_PROPS.map((p) => ({ x: p.x, z: p.z, radius: 0.95 })),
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
  subtitle: 'Mossy Canopy Clearings & Mayan Ruins',
  heroName: 'Canopy Stalker',
  heroRole: 'Jungle Archer • Ricochet Chakrams',
  bossName: 'Quetzal Canopy Dragon',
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
      description: '+14% footing speed for nimble weaving through canopy ruins; −7% dash cooldown.',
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
