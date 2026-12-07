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
  x: -17,
  z: -15.5,
  radius: 5.2,
  slowMultiplier: 0.92,
};

// 4 towering granite wind-arches framing breezy summit lanes
const ALPINE_ARCH_DIST = 19.2;
const ALPINE_ARCH_SPAN = 7.0;
const ALPINE_ARCHWAYS: ArenaArchway[] = [
  Math.PI * 0.08,
  Math.PI * 0.58,
  Math.PI * 1.08,
  Math.PI * 1.58,
].map((angle) => ({
  x: Math.cos(angle) * ALPINE_ARCH_DIST,
  z: Math.sin(angle) * ALPINE_ARCH_DIST,
  rotationY: -angle + Math.PI * 0.5,
  span: ALPINE_ARCH_SPAN,
}));

// 5 weathered granite summit walls keeping wide (>= 3.0u) open wind-swept passages
const ALPINE_WALLS: ArenaWall[] = [
  // NE mid-summit granite wall
  {
    x: Math.cos(-Math.PI * 0.24) * 28.5,
    z: Math.sin(-Math.PI * 0.24) * 28.5,
    halfWidth: 4.5,
    halfDepth: 1.15,
    rotationY: Math.PI * 0.24 + Math.PI * 0.5,
  },
  // SE mid-summit granite wall
  {
    x: Math.cos(Math.PI * 0.28) * 29.0,
    z: Math.sin(Math.PI * 0.28) * 29.0,
    halfWidth: 4.5,
    halfDepth: 1.15,
    rotationY: -Math.PI * 0.28 + Math.PI * 0.5,
  },
  // SW mid-summit granite wall
  {
    x: Math.cos(Math.PI * 0.76) * 28.5,
    z: Math.sin(Math.PI * 0.76) * 28.5,
    halfWidth: 4.5,
    halfDepth: 1.15,
    rotationY: -Math.PI * 0.76 + Math.PI * 0.5,
  },
  // Framing summit wall behind the NW alpine mountain spring
  {
    x: Math.cos(-Math.PI * 0.76) * 37.2,
    z: Math.sin(-Math.PI * 0.76) * 37.2,
    halfWidth: 4.3,
    halfDepth: 1.15,
    rotationY: Math.PI * 0.76 + Math.PI * 0.5,
  },
  // Outer East granite parapet wall
  {
    x: Math.cos(Math.PI * 0.02) * 37.0,
    z: Math.sin(Math.PI * 0.02) * 37.0,
    halfWidth: 4.0,
    halfDepth: 1.1,
    rotationY: -Math.PI * 0.02 + Math.PI * 0.5,
  },
];

// 6 wind-swept alpine pine trees (3 framing the NW spring + 3 sunlit summit pines)
const ALPINE_PROPS: Array<{
  x: number;
  z: number;
  height: number;
  lean: number;
}> = [
  {
    x: ALPINE_SPRING.x - 4.9,
    z: ALPINE_SPRING.z - 2.3,
    height: 5.6,
    lean: -0.12,
  },
  {
    x: ALPINE_SPRING.x - 1.9,
    z: ALPINE_SPRING.z - 5.1,
    height: 5.0,
    lean: 0.1,
  },
  {
    x: ALPINE_SPRING.x + 2.4,
    z: ALPINE_SPRING.z - 4.9,
    height: 5.3,
    lean: -0.11,
  },
  { x: 25.5, z: -9.5, height: 5.4, lean: 0.11 },
  { x: 6.8, z: 26.2, height: 5.8, lean: -0.1 },
  { x: -26.5, z: 9.5, height: 5.2, lean: 0.13 },
];

// 8 golden wind-braziers lining the inner summit plaza & outer ridge passes
const ALPINE_TORCHES: Array<{ x: number; z: number }> = [
  ...[Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75].map(
    (a) => ({
      x: Math.cos(a) * 9.8,
      z: Math.sin(a) * 9.8,
    }),
  ),
  ...[Math.PI * 0.42, Math.PI * 0.94, Math.PI * 1.44, Math.PI * 1.88].map(
    (a) => ({
      x: Math.cos(a) * 33.0,
      z: Math.sin(a) * 33.0,
    }),
  ),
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
  ...ALPINE_PROPS.map((p) => ({ x: p.x, z: p.z, radius: 0.72 })),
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
  subtitle: 'Sunlit Summit Sanctuary',
  heroName: 'Gale Strider',
  heroRole: 'Wind-Ribbon Nomad • Chain Lightning',
  bossName: 'Sky Sovereign',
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
      description: '+14% summit stride speed carried by mountain updrafts.',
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
