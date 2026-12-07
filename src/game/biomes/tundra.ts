import { ARENA_RADIUS, PLAYER_RADIUS } from '../constants';
import type {
  ArenaArchway,
  ArenaObstacle,
  ArenaWall,
  OasisPool,
  SpawnGate,
} from '../types';
import type { BiomeConfig } from './types';

// Steaming NE thermal hot-spring sanctuary that gently warms & heals the Frost Warden
const TUNDRA_THERMAL_SPRING: OasisPool = {
  x: 17.5,
  z: -16.5,
  radius: 5.4,
  slowMultiplier: 0.92,
};

// 4 crystalline ice archways rotated 15° from cardinal axes for distinct glacial sightlines
const TUNDRA_ARCH_DIST = 18.0;
const TUNDRA_ARCH_SPAN = 6.6;
const TUNDRA_ARCHWAYS: ArenaArchway[] = [
  Math.PI / 12,
  (7 * Math.PI) / 12,
  (13 * Math.PI) / 12,
  (19 * Math.PI) / 12,
].map((angle) => ({
  x: Math.cos(angle) * TUNDRA_ARCH_DIST,
  z: Math.sin(angle) * TUNDRA_ARCH_DIST,
  rotationY: -angle + Math.PI * 0.5,
  span: TUNDRA_ARCH_SPAN,
}));

// 6 sculpted glacier ice walls built for smooth high-speed skating loops
const TUNDRA_WALLS: ArenaWall[] = [
  // Mid-ring NW glacier ridge
  {
    x: Math.cos(-Math.PI * 0.72) * 28.5,
    z: Math.sin(-Math.PI * 0.72) * 28.5,
    halfWidth: 4.6,
    halfDepth: 1.15,
    rotationY: Math.PI * 0.72 + Math.PI * 0.5,
  },
  // Mid-ring SW glacier ridge
  {
    x: Math.cos(Math.PI * 0.78) * 27.5,
    z: Math.sin(Math.PI * 0.78) * 27.5,
    halfWidth: 4.6,
    halfDepth: 1.15,
    rotationY: -Math.PI * 0.78 + Math.PI * 0.5,
  },
  // Mid-ring SE glacier ridge
  {
    x: Math.cos(Math.PI * 0.3) * 28.5,
    z: Math.sin(Math.PI * 0.3) * 28.5,
    halfWidth: 4.6,
    halfDepth: 1.15,
    rotationY: -Math.PI * 0.3 + Math.PI * 0.5,
  },
  // Framing glacier ridge cradling the NE Thermal Hot-Spring
  {
    x: Math.cos(-Math.PI * 0.24) * 37.2,
    z: Math.sin(-Math.PI * 0.24) * 37.2,
    halfWidth: 4.4,
    halfDepth: 1.15,
    rotationY: Math.PI * 0.24 + Math.PI * 0.5,
  },
  // Outer W glacier ridge
  {
    x: Math.cos(Math.PI * 0.96) * 37.0,
    z: Math.sin(Math.PI * 0.96) * 37.0,
    halfWidth: 3.9,
    halfDepth: 1.1,
    rotationY: -Math.PI * 0.96 + Math.PI * 0.5,
  },
  // Outer E glacier ridge
  {
    x: Math.cos(-Math.PI * 0.02) * 36.5,
    z: Math.sin(-Math.PI * 0.02) * 36.5,
    halfWidth: 3.9,
    halfDepth: 1.1,
    rotationY: Math.PI * 0.02 + Math.PI * 0.5,
  },
];

// Snow-laden frost pines & crystalline ice spires (3 framing the NE spring + 3 scenic spires)
const TUNDRA_PROPS: Array<{ x: number; z: number; height: number; lean: number }> = [
  {
    x: TUNDRA_THERMAL_SPRING.x + 4.9,
    z: TUNDRA_THERMAL_SPRING.z - 2.3,
    height: 5.4,
    lean: 0.14,
  },
  {
    x: TUNDRA_THERMAL_SPRING.x + 1.8,
    z: TUNDRA_THERMAL_SPRING.z - 5.1,
    height: 4.6,
    lean: -0.12,
  },
  {
    x: TUNDRA_THERMAL_SPRING.x - 2.5,
    z: TUNDRA_THERMAL_SPRING.z - 4.8,
    height: 5.0,
    lean: 0.16,
  },
  { x: -24.5, z: -11.5, height: 4.8, lean: -0.15 },
  { x: -12.0, z: 27.5, height: 5.2, lean: 0.14 },
  { x: 25.0, z: 14.0, height: 4.4, lean: -0.11 },
];

// 8 glowing frost-fire braziers flanking the inner frozen rink & outer glacial avenues
const TUNDRA_TORCHES: Array<{ x: number; z: number }> = [
  ...[0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].map((a) => ({
    x: Math.cos(a) * 9.6,
    z: Math.sin(a) * 9.6,
  })),
  ...[Math.PI * 0.14, Math.PI * 0.54, Math.PI * 1.18, Math.PI * 1.54].map(
    (a) => ({
      x: Math.cos(a) * 32.5,
      z: Math.sin(a) * 32.5,
    }),
  ),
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

// 100% solid circular colliders strictly matching EVERY crystal pillar, brazier, pine/spire & portal pillar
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
  ...TUNDRA_PROPS.map((p) => ({ x: p.x, z: p.z, radius: 0.72 })),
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
  subtitle: 'Aurora Glacial Basin & Thermal Springs',
  heroName: 'Frost Warden',
  heroRole: 'Ice-Blade Skater • Crystalline Lance',
  bossName: 'Glacier Jotunn',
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
      description: '+14% skating glide speed and sharper momentum carving.',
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
