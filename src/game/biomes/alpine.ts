import { ARENA_RADIUS, PLAYER_RADIUS } from '../constants';
import type {
  ArenaArchway,
  ArenaObstacle,
  ArenaWall,
  OasisPool,
  SpawnGate,
} from '../types';
import type { BiomeConfig } from './types';

// Crisp NW alpine mountain spring tucked beneath the summit ridge
const ALPINE_SPRING: OasisPool = {
  x: -18.5,
  z: -16.0,
  radius: 5.4,
  slowMultiplier: 0.92,
};

// ONLY 2 weathered mountain pass stone arches on diagonal NE & SW trails
const ALPINE_ARCHWAYS: ArenaArchway[] = [
  { x: 18.0, z: -15.5, rotationY: -Math.PI * 0.26, span: 7.4 },
  { x: -16.0, z: 19.5, rotationY: Math.PI * 0.24, span: 7.4 },
];

// 3 low alpine dry-stone meadow walls keeping sweeping high-speed mountain sightlines
const ALPINE_WALLS: ArenaWall[] = [
  { x: 27.5, z: 14.0, halfWidth: 4.6, halfDepth: 1.15, rotationY: -0.95 },
  { x: -2.0, z: -31.0, halfWidth: 5.0, halfDepth: 1.15, rotationY: 0.12 },
  { x: 5.5, z: 31.0, halfWidth: 4.8, halfDepth: 1.15, rotationY: -0.18 },
];

// 10 scattered alpine evergreen pine copses & granite outcrops across the wildflower meadow
const ALPINE_PROPS: Array<{
  x: number;
  z: number;
  height: number;
  lean: number;
}> = [
  { x: ALPINE_SPRING.x - 5.1, z: ALPINE_SPRING.z - 2.4, height: 6.0, lean: -0.12 },
  { x: ALPINE_SPRING.x - 1.6, z: ALPINE_SPRING.z - 5.4, height: 5.2, lean: 0.1 },
  { x: ALPINE_SPRING.x + 2.8, z: ALPINE_SPRING.z - 4.8, height: 5.6, lean: -0.11 },
  { x: 14.5, z: 12.5, height: 5.8, lean: 0.11 },
  { x: -29.0, z: 5.0, height: 6.2, lean: -0.1 },
  { x: 29.5, z: -4.0, height: 5.6, lean: 0.13 },
  { x: -12.0, z: -29.0, height: 5.9, lean: -0.09 },
  { x: 19.5, z: 26.0, height: 5.5, lean: 0.12 },
  { x: -25.0, z: 24.5, height: 6.1, lean: -0.11 },
  { x: 2.0, z: -15.5, height: 5.2, lean: 0.08 },
];

// 6 golden alpine trail lanterns
const ALPINE_TORCHES: Array<{ x: number; z: number }> = [
  { x: -10.5, z: 2.5 },
  { x: 11.5, z: -2.0 },
  { x: -1.5, z: 13.5 },
  { x: 24.5, z: -24.0 },
  { x: -31.5, z: -14.0 },
  { x: 31.5, z: 20.0 },
];

// 8 rim storm-gate portals rotated 22.5° off cardinal axes
const ALPINE_SPAWN_GATES: SpawnGate[] = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
  return {
    x: Math.cos(angle) * (ARENA_RADIUS - 1.15),
    z: Math.sin(angle) * (ARENA_RADIUS - 1.15),
    angle,
  };
});

// 100% solid circular colliders strictly matching EVERY wind-arch pillar, brazier, alpine pine & portal pillar
const ALPINE_OBSTACLES: ArenaObstacle[] = [
  ...ALPINE_ARCHWAYS.flatMap((arch) => {
    const halfSpan = arch.span * 0.5;
    const tx = Math.cos(arch.rotationY) * halfSpan;
    const tz = -Math.sin(arch.rotationY) * halfSpan;
    return [
      { x: arch.x + tx, z: arch.z + tz, radius: 1.48 },
      { x: arch.x - tx, z: arch.z - tz, radius: 1.48 },
    ];
  }),
  ...ALPINE_TORCHES.map((t) => ({ x: t.x, z: t.z, radius: 0.72 })),
  ...ALPINE_PROPS.map((p) => ({ x: p.x, z: p.z, radius: 0.85 })),
  ...ALPINE_SPAWN_GATES.flatMap((gate) => {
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

export const ALPINE_BIOME: BiomeConfig = {
  id: 'alpine',
  order: 4,
  name: 'Alpine Valley',
  subtitle: 'Wildflower Meadows & Snowy Summit Peaks',
  heroName: 'Gale Strider',
  heroRole: 'Highland Scout • Chain Lightning Spear',
  bossName: 'Royal Storm Griffin',
  accentHex: '#6EC8FF',
  playerRadius: PLAYER_RADIUS,
  locomotion: 'biped',
  attackStyle: 'chainLightning',
  defenseStyle: 'zephyrDeflect',
  healingStyle: 'windShrine',
  terrainMode: 'alpine',
  kitSummary: {
    attack:
      'Storm Spears — Electrified lances that arc Chain Lightning across nearby foes.',
    defense:
      'Zephyr Gust Barrier — Cyclone aura that deflects enemy shots & pushes foes back.',
    healing:
      'Wind Shrines — Chime 3 golden mountain wind gates for +1 HP & a tailwind gale.',
    evolutionA: {
      name: 'Tempest Arc',
      desc: 'Gale Cadence Lv.3 + Forked Bolts Lv.2 unleashes multi-chain lightning storm volleys.',
    },
    evolutionB: {
      name: 'Cyclone Ward',
      desc: 'Zephyr Gust Barrier Lv.2 + Cyclone Pulse Lv.2 surrounds you in a relentless gale.',
    },
  },
  atmosphere: {
    skyZenith: 0x234678,
    skyMid: 0x6798c7,
    skyHorizon: 0xf4dec0,
    fogColor: 0xc8daec,
    fogNear: 70,
    fogFar: 205,
    sunCore: 0xfffbe0,
    sunHalo: 0xffe29e,
    hemiSky: 0x9ec8f2,
    hemiGround: 0x6e8570,
    dirColor: 0xfff2cc,
    dirIntensity: 1.64,
    rimColor: 0x7ac8ff,
    rimIntensity: 0.66,
    accentColor: 0x6ec8ff,
    beaconColor: 0xffe07d,
    portalColor: 0xff7b42,
  },
  upgradeOverrides: {
    fireRate: {
      title: 'Gale Cadence',
      description:
        '+22% Storm Spear cast speed for crackling sky-lightning volleys.',
      icon: '⚡',
    },
    moveSpeed: {
      title: 'Tailwind Dash',
      description: '+14% summit stride speed carried by mountain updrafts; −7% dash cooldown.',
      icon: '➤',
    },
    magnet: {
      title: 'Updraft Pull',
      description: '+45% shard draw radius & faster wind-borne collection.',
      icon: '◎',
    },
    vitality: {
      title: 'Summit Breath',
      description: 'Restore +2 HP immediately and gain +1 Max HP.',
      icon: '♥',
    },
    multiShot: {
      title: 'Forked Bolts',
      description: '+1 extra Storm Spear loosed per lightning volley.',
      icon: '✦',
    },
    piercing: {
      title: 'Extended Lightning Chain',
      description:
        'Storm Spears arc Chain Lightning to +1 additional nearby enemy.',
      icon: '»',
    },
    orbitShield: {
      title: 'Zephyr Gust Barrier',
      description:
        'Strengthens your cyclone aura to deflect shots & hurl foes back.',
      icon: '◈',
    },
    sunstoneNova: {
      title: 'Cyclone Pulse',
      description:
        'Periodically unleashes a radial mountain gale shockwave around you.',
      icon: '✺',
    },
  },
  layout: {
    obstacles: ALPINE_OBSTACLES,
    walls: ALPINE_WALLS,
    archways: ALPINE_ARCHWAYS,
    hazardZone: ALPINE_SPRING,
    props: ALPINE_PROPS,
    torches: ALPINE_TORCHES,
    spawnGates: ALPINE_SPAWN_GATES,
  },
};
