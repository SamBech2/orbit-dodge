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
  x: -17,
  z: 17,
  radius: 5.8,
  slowMultiplier: 0.88,
};

// ZERO land archways in Waterworld — open tropical high-seas battleground!
const WATERWORLD_ARCHWAYS: ArenaArchway[] = [];

// 3 half-sunken shipwreck galleon hulls creating asymmetric naval cover channels
const WATERWORLD_WALLS: ArenaWall[] = [
  { x: 24.5, z: -15.5, halfWidth: 5.0, halfDepth: 1.35, rotationY: -0.68 },
  { x: -24.0, z: -12.5, halfWidth: 4.8, halfDepth: 1.35, rotationY: 0.72 },
  { x: 16.5, z: 24.5, halfWidth: 5.0, halfDepth: 1.35, rotationY: 0.42 },
];

// 3 Palm-Topped Sandy Mini-Atoll Islands (solid circular colliders, rendered as tropical mini-islands!)
export const WATERWORLD_MINI_ATOLLS: Array<{ x: number; z: number; radius: number }> = [
  { x: -12.5, z: -20.5, radius: 3.1 },
  { x: 21.5, z: 5.5, radius: 3.2 },
  { x: -4.5, z: 26.5, radius: 3.0 },
];

// Coral sea-stacks & reef markers framing the SW coral shoal and outer swells
const WATERWORLD_PROPS: Array<{
  x: number;
  z: number;
  height: number;
  lean: number;
}> = [
  { x: WATERWORLD_CORAL_REEF.x - 5.6, z: WATERWORLD_CORAL_REEF.z + 1.8, height: 4.8, lean: -0.18 },
  { x: WATERWORLD_CORAL_REEF.x - 2.0, z: WATERWORLD_CORAL_REEF.z + 5.6, height: 5.2, lean: 0.14 },
  { x: WATERWORLD_CORAL_REEF.x + 3.0, z: WATERWORLD_CORAL_REEF.z + 5.2, height: 4.1, lean: -0.12 },
  { x: 4.5, z: -31.5, height: 4.6, lean: 0.15 },
  { x: -32.0, z: 2.5, height: 4.9, lean: -0.14 },
  { x: 32.5, z: -4.5, height: 4.2, lean: 0.12 },
];

// 6 bobbing harbor channel beacon buoys marking open sea lanes
const WATERWORLD_TORCHES: Array<{ x: number; z: number }> = [
  { x: 11.5, z: -10.5 },
  { x: -12.0, z: 4.5 },
  { x: 8.5, z: 12.5 },
  { x: -28.0, z: -24.5 },
  { x: 29.0, z: 21.0 },
  { x: -18.5, z: 31.5 },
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

// 100% solid circular colliders strictly matching EVERY Mini-Atoll Island, harbor buoy, sea-stack & portal pillar
const WATERWORLD_OBSTACLES: ArenaObstacle[] = [
  ...WATERWORLD_MINI_ATOLLS.map((isl) => ({
    x: isl.x,
    z: isl.z,
    radius: isl.radius,
  })),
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
  subtitle: 'Tropical Atolls, Coral Shoals & Sunken Wrecks',
  heroName: 'Corsair Captain',
  heroRole: 'Gilded Sloop Helmsman • Broadside Cannons',
  bossName: 'Abyssal Kraken',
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
      description: '+14% galleon cruising speed and tighter rudder turns; −7% dash cooldown.',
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
