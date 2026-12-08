import { ARENA_RADIUS, PLAYER_RADIUS } from '../constants';
import type {
  ArenaArchway,
  ArenaObstacle,
  ArenaWall,
  OasisPool,
  SpawnGate,
} from '../types';
import type { BiomeConfig } from './types';

// Steaming NE thermal hot-spring sanctuary that gently warms & heals the Tundra Hunter
const TUNDRA_THERMAL_SPRING: OasisPool = {
  x: 18.5,
  z: -16.5,
  radius: 5.5,
  slowMultiplier: 0.92,
};

// ONLY 2 crystalline glacier-bridge archways on opposite asymmetric flanks — wide open skating basin!
const TUNDRA_ARCHWAYS: ArenaArchway[] = [
  { x: -17.5, z: -14.5, rotationY: Math.PI * 0.28, span: 7.2 },
  { x: 15.5, z: 19.5, rotationY: -Math.PI * 0.22, span: 7.2 },
];

// 3 asymmetric glacial ice-shelf ridges forming a crescent along the West & South edges
const TUNDRA_WALLS: ArenaWall[] = [
  {
    x: -29.5,
    z: 6.5,
    halfWidth: 5.2,
    halfDepth: 1.25,
    rotationY: Math.PI * 0.44,
  },
  {
    x: -11.5,
    z: 30.5,
    halfWidth: 5.4,
    halfDepth: 1.25,
    rotationY: -Math.PI * 0.14,
  },
  {
    x: 29.5,
    z: -4.5,
    halfWidth: 4.5,
    halfDepth: 1.2,
    rotationY: Math.PI * 0.56,
  },
];

// 8 scattered snow-laden arctic pines & jagged glacier iceberg monoliths (unique organic distribution)
const TUNDRA_PROPS: Array<{ x: number; z: number; height: number; lean: number }> = [
  { x: TUNDRA_THERMAL_SPRING.x + 5.1, z: TUNDRA_THERMAL_SPRING.z - 2.2, height: 5.6, lean: 0.14 },
  { x: TUNDRA_THERMAL_SPRING.x + 1.4, z: TUNDRA_THERMAL_SPRING.z - 5.4, height: 4.8, lean: -0.12 },
  { x: TUNDRA_THERMAL_SPRING.x - 3.2, z: TUNDRA_THERMAL_SPRING.z - 4.7, height: 5.2, lean: 0.16 },
  { x: -24.0, z: -22.5, height: 6.0, lean: -0.15 },
  { x: -21.5, z: 18.0, height: 5.4, lean: 0.14 },
  { x: 2.5, z: -26.5, height: 5.8, lean: -0.1 },
  { x: 26.5, z: 11.5, height: 4.9, lean: 0.12 },
  { x: -3.5, z: 22.0, height: 5.1, lean: -0.11 },
];

// 6 glowing frost-fire braziers spaced asymmetrically along outer ice paths (center stays open!)
const TUNDRA_TORCHES: Array<{ x: number; z: number }> = [
  { x: -11.5, z: 4.0 },
  { x: 11.5, z: -4.5 },
  { x: -2.0, z: -13.5 },
  { x: 4.0, z: 14.0 },
  { x: -31.0, z: -12.0 },
  { x: 26.0, z: 24.5 },
];

// 8 grand rim frost portal archways rotated 22.5° off cardinal axes
const TUNDRA_SPAWN_GATES: SpawnGate[] = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
  return {
    x: Math.cos(angle) * (ARENA_RADIUS - 1.15),
    z: Math.sin(angle) * (ARENA_RADIUS - 1.15),
    angle,
  };
});

// 100% solid circular colliders strictly matching EVERY crystal pillar, brazier, pine/iceberg & portal pillar
const TUNDRA_OBSTACLES: ArenaObstacle[] = [
  ...TUNDRA_ARCHWAYS.flatMap((arch) => {
    const halfSpan = arch.span * 0.5;
    const tx = Math.cos(arch.rotationY) * halfSpan;
    const tz = -Math.sin(arch.rotationY) * halfSpan;
    return [
      { x: arch.x + tx, z: arch.z + tz, radius: 1.48 },
      { x: arch.x - tx, z: arch.z - tz, radius: 1.48 },
    ];
  }),
  ...TUNDRA_TORCHES.map((t) => ({ x: t.x, z: t.z, radius: 0.72 })),
  ...TUNDRA_PROPS.map((p) => ({ x: p.x, z: p.z, radius: 0.92 })),
  ...TUNDRA_SPAWN_GATES.flatMap((gate) => {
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

export const TUNDRA_BIOME: BiomeConfig = {
  id: 'tundra',
  order: 2,
  name: 'Frozen Tundra',
  subtitle: 'Cracked Glacial Lake & Aurora Pines',
  heroName: 'Tundra Hunter',
  heroRole: 'Fur-Mantled Skater • Crystalline Lance',
  bossName: 'Frost Giant Ymir',
  accentHex: '#6EE2F5',
  playerRadius: PLAYER_RADIUS,
  locomotion: 'skating',
  attackStyle: 'frostLances',
  defenseStyle: 'frostAegis',
  healingStyle: 'thermalSpring',
  terrainMode: 'tundra',
  kitSummary: {
    attack:
      'Crystalline Frost Lances — High-velocity glacial spears that chill and shatter encroaching foes.',
    defense:
      'Frost Aegis — Recharging cryo-ward that absorbs a hit and detonates a freezing ring.',
    healing:
      'Thermal Hot-Spring — Glide into the steaming NE spring to rapidly charge restorative warmth.',
    evolutionA: {
      name: 'Permafrost Barrage',
      desc: 'Glacial Cadence Lv.3 + Twin Icicles Lv.2 fires sweeping hyper-chilled lance fans.',
    },
    evolutionB: {
      name: 'Shatterstorm Aegis',
      desc: 'Frost Aegis Lv.2 + Blizzard Nova Lv.2 erupts razor ice shards on every block.',
    },
  },
  atmosphere: {
    skyZenith: 0x0f1d38,
    skyMid: 0x26547c,
    skyHorizon: 0x9fd8ec,
    fogColor: 0x9ecce0,
    fogNear: 64,
    fogFar: 185,
    sunCore: 0xeafaff,
    sunHalo: 0x7ce8ff,
    hemiSky: 0x9bd7f2,
    hemiGround: 0x4b6a88,
    dirColor: 0xd9f2ff,
    dirIntensity: 1.48,
    rimColor: 0x4ee2c4,
    rimIntensity: 0.68,
    accentColor: 0x6ee2f5,
    beaconColor: 0x78f0ff,
    portalColor: 0x48d1ff,
  },
  upgradeOverrides: {
    fireRate: {
      title: 'Glacial Cadence',
      description: '+22% Frost Lance hurl speed for relentless cryo volleys.',
      icon: '❄',
    },
    moveSpeed: {
      title: 'Razor Skates',
      description: '+14% skating glide speed and sharper momentum carving; −7% dash cooldown.',
      icon: '➤',
    },
    magnet: {
      title: 'Rime Pull',
      description: '+45% shard pull range & faster frost-crystal collection.',
      icon: '◎',
    },
    vitality: {
      title: 'Thermal Fortitude',
      description: 'Restore +2 HP immediately and gain +1 Max HP.',
      icon: '♥',
    },
    multiShot: {
      title: 'Twin Icicles',
      description: '+1 extra Frost Lance per cast in a crystalline fan.',
      icon: '✦',
    },
    piercing: {
      title: 'Deep Freeze Pierce',
      description: 'Frost Lances skewer +1 additional enemy and deepen chill.',
      icon: '»',
    },
    orbitShield: {
      title: 'Frost Aegis',
      description:
        'Accelerate Frost Aegis recharge and widen its cryo shatter blast.',
      icon: '◈',
    },
    sunstoneNova: {
      title: 'Blizzard Nova',
      description:
        'Periodically unleashes an arctic shockwave that chills & knocks back foes.',
      icon: '✺',
    },
  },
  layout: {
    obstacles: TUNDRA_OBSTACLES,
    walls: TUNDRA_WALLS,
    archways: TUNDRA_ARCHWAYS,
    hazardZone: TUNDRA_THERMAL_SPRING,
    props: TUNDRA_PROPS,
    torches: TUNDRA_TORCHES,
    spawnGates: TUNDRA_SPAWN_GATES,
  },
};
