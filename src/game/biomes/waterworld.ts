import { ARENA_RADIUS } from '../constants';
import type {
  ArenaArchway,
  ArenaObstacle,
  ArenaWall,
  OasisPool,
  SpawnGate,
} from '../types';
import type { BiomeConfig } from './types';

// Rocky shallow coral reef shoal tucked into the southwest ocean quadrant
const WATERWORLD_CORAL_REEF: OasisPool = {
  x: -16,
  z: 17,
  radius: 5.8,
  slowMultiplier: 0.88,
};

// 4 colossal Sea-Stack Archways with wide sailing channels for the Corsair galleon (radius 0.96)
const WATER_ARCH_DIST = 20.5;
const WATER_ARCH_SPAN = 7.4;
const WATERWORLD_ARCHWAYS: ArenaArchway[] = [
  -Math.PI * 0.03,
  Math.PI * 0.47,
  Math.PI * 0.97,
  Math.PI * 1.47,
].map((angle) => ({
  x: Math.cos(angle) * WATER_ARCH_DIST,
  z: Math.sin(angle) * WATER_ARCH_DIST,
  rotationY: -angle + Math.PI * 0.5,
  span: WATER_ARCH_SPAN,
}));

// 5 sunken shipwreck hulls creating open tactical sea lanes & naval cover
const WATERWORLD_WALLS: ArenaWall[] = [
  // NE mid-ocean sunken galleon
  {
    x: Math.cos(-Math.PI * 0.25) * 29.5,
    z: Math.sin(-Math.PI * 0.25) * 29.5,
    halfWidth: 4.8,
    halfDepth: 1.25,
    rotationY: Math.PI * 0.25 + Math.PI * 0.5,
  },
  // NW mid-ocean sunken brigantine
  {
    x: Math.cos(-Math.PI * 0.75) * 29.5,
    z: Math.sin(-Math.PI * 0.75) * 29.5,
    halfWidth: 4.8,
    halfDepth: 1.25,
    rotationY: Math.PI * 0.75 + Math.PI * 0.5,
  },
  // SE mid-ocean sunken frigate
  {
    x: Math.cos(Math.PI * 0.25) * 29.5,
    z: Math.sin(Math.PI * 0.25) * 29.5,
    halfWidth: 4.8,
    halfDepth: 1.25,
    rotationY: -Math.PI * 0.25 + Math.PI * 0.5,
  },
  // SW reef-backing sunken hull framing behind the coral shoal
  {
    x: Math.cos(Math.PI * 0.74) * 36.8,
    z: Math.sin(Math.PI * 0.74) * 36.8,
    halfWidth: 4.6,
    halfDepth: 1.25,
    rotationY: -Math.PI * 0.74 + Math.PI * 0.5,
  },
  // North-northwest outer shoal wreck
  {
    x: Math.cos(-Math.PI * 0.56) * 37.5,
    z: Math.sin(-Math.PI * 0.56) * 37.5,
    halfWidth: 4.4,
    halfDepth: 1.2,
    rotationY: Math.PI * 0.56 + Math.PI * 0.5,
  },
];

// Jagged coral sea-stacks & floating channel buoys (3 framing the SW reef + 3 open-water markers)
const WATERWORLD_PROPS: Array<{
  x: number;
  z: number;
  height: number;
  lean: number;
}> = [
  {
    x: WATERWORLD_CORAL_REEF.x - 5.5,
    z: WATERWORLD_CORAL_REEF.z + 1.9,
    height: 4.6,
    lean: -0.18,
  },
  {
    x: WATERWORLD_CORAL_REEF.x - 2.2,
    z: WATERWORLD_CORAL_REEF.z + 5.4,
    height: 5.2,
    lean: 0.14,
  },
  {
    x: WATERWORLD_CORAL_REEF.x + 2.8,
    z: WATERWORLD_CORAL_REEF.z + 5.1,
    height: 3.9,
    lean: -0.12,
  },
  { x: 26.5, z: -7.5, height: 4.4, lean: 0.15 },
  { x: -27.0, z: -8.5, height: 4.8, lean: -0.14 },
  { x: 8.0, z: 33.0, height: 4.1, lean: 0.12 },
];

// 8 floating ocean beacon lanterns marking the central lagoon & outer compass channels
const WATERWORLD_TORCHES: Array<{ x: number; z: number }> = [
  ...[Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75].map(
    (a) => ({
      x: Math.cos(a) * 10.5,
      z: Math.sin(a) * 10.5,
    }),
  ),
  ...[Math.PI * 0.06, Math.PI * 0.56, Math.PI * 1.06, Math.PI * 1.56].map(
    (a) => ({
      x: Math.cos(a) * 33.5,
      z: Math.sin(a) * 33.5,
    }),
  ),
];

// 8 rim sea-maelstrom portals encircling the open ocean arena
const WATERWORLD_SPAWN_GATES: SpawnGate[] = Array.from(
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

// 100% solid circular colliders strictly matching EVERY sea-stack arch pillar, lantern, sea-stack/buoy & portal pillar
const WATERWORLD_OBSTACLES: ArenaObstacle[] = [
  ...WATERWORLD_ARCHWAYS.flatMap((arch) => {
    const halfSpan = arch.span * 0.5;
    const tx = Math.cos(arch.rotationY) * halfSpan;
    const tz = -Math.sin(arch.rotationY) * halfSpan;
    return [
      { x: arch.x + tx, z: arch.z + tz, radius: 1.55 },
      { x: arch.x - tx, z: arch.z - tz, radius: 1.55 },
    ];
  }),
  ...WATERWORLD_TORCHES.map((t) => ({ x: t.x, z: t.z, radius: 0.78 })),
  ...WATERWORLD_PROPS.map((p) => ({ x: p.x, z: p.z, radius: 0.82 })),
  ...WATERWORLD_SPAWN_GATES.flatMap((gate) => {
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

export const WATERWORLD_BIOME: BiomeConfig = {
  id: 'waterworld',
  order: 6,
  name: 'Waterworld',
  subtitle: 'Sunlit Coral Shoals & Sunken Shipwrecks',
  heroName: 'Corsair Captain',
  heroRole: 'Galleon Helmsman • Twin Broadside Cannons',
  bossName: 'Abyssal Kraken Sovereign',
  accentHex: '#38D6C4',
  playerRadius: 0.96,
  locomotion: 'ship',
  attackStyle: 'shipBroadsides',
  defenseStyle: 'whirlpoolMines',
  healingStyle: 'salvageBarrel',
  terrainMode: 'ocean',
  kitSummary: {
    attack:
      'Twin Broadside Cannons — Thundering port & starboard naval salvos loosed as your ship carves the waves.',
    defense:
      'Whirlpool Sea Mines — Tethered aquatic mines orbiting your hull that erupt in tidal blasts on impact.',
    healing:
      'Salvage Barrels — Scoop bobbing supply kegs drifting across the surf and coral reef to patch +1 Hull HP.',
    evolutionA: {
      name: 'Armada Broadside',
      desc: 'Rapid Reload Lv.3 + Extra Gunports Lv.2 unleashes devastating heavy chain-shot cannon salvos.',
    },
    evolutionB: {
      name: 'Maelstrom Barrage',
      desc: 'Whirlpool Mines Lv.2 + Tidal Maelstrom Lv.2 arms vortex depth charges that shred swarms.',
    },
  },
  atmosphere: {
    skyZenith: 0x0d3b66,
    skyMid: 0x2589bd,
    skyHorizon: 0x9ce8ee,
    fogColor: 0x6ec9d8,
    fogNear: 72,
    fogFar: 205,
    sunCore: 0xfff8d6,
    sunHalo: 0xffe494,
    hemiSky: 0x8be0f0,
    hemiGround: 0x165e73,
    dirColor: 0xfff0c8,
    dirIntensity: 1.62,
    rimColor: 0x2de0c8,
    rimIntensity: 0.62,
    accentColor: 0x38d6c4,
    beaconColor: 0x52f2dc,
    portalColor: 0x29c9e0,
  },
  upgradeOverrides: {
    fireRate: {
      title: 'Rapid Reload',
      description:
        '+22% broadside cannon reload speed for continuous naval salvos.',
      icon: '⚡',
    },
    moveSpeed: {
      title: 'Full Sails',
      description: '+14% galleon cruising speed and tighter rudder turns.',
      icon: '⛵',
    },
    magnet: {
      title: 'Tidal Undertow',
      description: '+45% salvage & shard pull radius across the waves.',
      icon: '◎',
    },
    vitality: {
      title: 'Oak Hull Plating',
      description: 'Repair +2 Hull HP immediately and gain +1 Max HP.',
      icon: '♥',
    },
    multiShot: {
      title: 'Extra Gunports',
      description: '+1 additional cannonball per broadside volley.',
      icon: '✦',
    },
    piercing: {
      title: 'Iron Chain-Shot',
      description: 'Cannonballs punch through +1 extra target in heavy wakes.',
      icon: '»',
    },
    orbitShield: {
      title: 'Whirlpool Mines',
      description:
        '+1 tethered sea mine that detonates on contact with sea foes.',
      icon: '◈',
    },
    sunstoneNova: {
      title: 'Tidal Maelstrom',
      description:
        'Periodically unleashes a crushing ocean shockwave around your hull.',
      icon: '〰',
    },
  },
  layout: {
    obstacles: WATERWORLD_OBSTACLES,
    walls: WATERWORLD_WALLS,
    archways: WATERWORLD_ARCHWAYS,
    hazardZone: WATERWORLD_CORAL_REEF,
    props: WATERWORLD_PROPS,
    torches: WATERWORLD_TORCHES,
    spawnGates: WATERWORLD_SPAWN_GATES,
  },
};
