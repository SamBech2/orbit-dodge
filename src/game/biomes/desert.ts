import {
  ARENA_ARCHWAYS,
  ARENA_OBSTACLES,
  ARENA_WALLS,
  OASIS_PALMS,
  OASIS_POOL,
  PALETTE,
  PLAYER_RADIUS,
  SPAWN_GATES,
  TORCH_POSITIONS,
} from '../constants';
import type { BiomeConfig } from './types';

export const DESERT_BIOME: BiomeConfig = {
  id: 'desert',
  order: 1,
  name: 'Sunstone Desert',
  subtitle: 'Golden Hour Ruins of the Endless Dunes',
  heroName: 'Dune Ranger',
  heroRole: 'Sun-Cloak Nomad • Ethereal Sun-Bow',
  bossName: 'Pharaoh Warlord',
  accentHex: '#E8B85A',
  playerRadius: PLAYER_RADIUS,
  locomotion: 'biped',
  attackStyle: 'sunArrows',
  defenseStyle: 'orbitShield',
  healingStyle: 'oasisLotus',
  terrainMode: 'desert',
  kitSummary: {
    attack:
      'Ethereal Sun-Bow — Auto-aiming golden solar arrows loosed seamlessly while striding.',
    defense:
      'Orbiting Sun-Shields — Spinning radiant wards that damage and knock back encroaching foes.',
    healing:
      'Oasis Lotus — Harvest glowing lotus blooms in the NW oasis for +1 HP and a swift dune surge.',
    evolutionA: {
      name: 'Solar Rain Volley',
      desc: 'Fire Rate Lv.3 + Multi-Shot Lv.2 unleashes blazing golden fan storms.',
    },
    evolutionB: {
      name: 'Blazing Orbit Chakrams',
      desc: 'Orbit Shield Lv.2 + Sunstone Nova Lv.2 ignites hyper-spinning solar blades.',
    },
  },
  atmosphere: {
    skyZenith: PALETTE.skyZenith,
    skyMid: PALETTE.skyMid,
    skyHorizon: PALETTE.skyHorizon,
    fogColor: PALETTE.fogWarm,
    fogNear: 68,
    fogFar: 195,
    sunCore: PALETTE.sunCore,
    sunHalo: 0xffc66e,
    hemiSky: 0xa390c4,
    hemiGround: 0xd49b6a,
    dirColor: 0xffd28f,
    dirIntensity: 1.58,
    rimColor: 0x8884cc,
    rimIntensity: 0.54,
    accentColor: PALETTE.goldInlay,
    beaconColor: PALETTE.beacon,
    portalColor: PALETTE.gateCrystal,
  },
  upgradeOverrides: {
    fireRate: {
      title: 'Faster Fire Rate',
      description: '+22% Sun-Bow draw speed to loose rapid arrow volleys.',
      icon: '⚡',
    },
    moveSpeed: {
      title: 'Faster Move Speed',
      description: '+14% stride speed for sharper dune kiting and dodges; −7% dash cooldown.',
      icon: '➤',
    },
    magnet: {
      title: 'Shard Magnet',
      description: '+45% shard pull range & faster collection speed.',
      icon: '◎',
    },
    vitality: {
      title: 'Sunstone Vitality',
      description: 'Heal +2 HP immediately and gain +1 Max HP.',
      icon: '♥',
    },
    multiShot: {
      title: 'Multi-Shot',
      description: '+1 extra Sun-Arrow per volley in a crisp fan spread.',
      icon: '✦',
    },
    piercing: {
      title: 'Piercing Arrows',
      description: 'Sun-Arrows pierce +1 additional enemy per hit.',
      icon: '»',
    },
    orbitShield: {
      title: 'Orbiting Shield',
      description: '+1 golden orbiting barrier that damages & knocks back.',
      icon: '◈',
    },
    sunstoneNova: {
      title: 'Sunstone Nova',
      description: 'Periodically unleashes a golden shockwave around you.',
      icon: '☀',
    },
  },
  layout: {
    obstacles: ARENA_OBSTACLES,
    walls: ARENA_WALLS,
    archways: ARENA_ARCHWAYS,
    hazardZone: OASIS_POOL,
    props: OASIS_PALMS,
    torches: TORCH_POSITIONS,
    spawnGates: SPAWN_GATES,
  },
};
