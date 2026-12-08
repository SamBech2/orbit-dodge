import type {
  BiomeId,
  BiomeUpgradeId,
  RelicId,
  RelicOption,
  UniversalUpgradeId,
  UpgradeLevels,
  UpgradeRarity,
} from './types';

export interface BiomeUpgradeMeta {
  id: BiomeUpgradeId;
  biomeId: BiomeId;
  biomeTag: string;
  title: string;
  description: string;
  icon: string;
  accent: string;
  rarity: UpgradeRarity;
  maxLevel: number;
}

export interface BiomeApexMeta {
  name: string;
  desc: string;
}

/** Max universal upgrades carried across each Realm Portal and their level cap. */
export const REALM_CARRYOVER_MAX_SLOTS = 3;
export const REALM_CARRYOVER_MAX_LEVEL = 2;

export const UNIVERSAL_UPGRADE_IDS: UniversalUpgradeId[] = [
  'fireRate',
  'moveSpeed',
  'multiShot',
  'orbitShield',
  'piercing',
  'magnet',
  'vitality',
  'sunstoneNova',
  'power',
  'critChance',
];

/**
 * 12 biome-exclusive signature upgrades (2 per realm). Only appear in that
 * realm's level-up drafts, giving every biome distinct mechanical builds.
 */
export const BIOME_UPGRADE_CATALOG: BiomeUpgradeMeta[] = [
  // Desert
  {
    id: 'desertMirage',
    biomeId: 'desert',
    biomeTag: 'DESERT',
    title: 'Mirage Afterimage',
    description:
      'Dashing unleashes a golden solar blast at your launch spot that damages & knocks back foes.',
    icon: '✶',
    accent: '#F5CA73',
    rarity: 'rare',
    maxLevel: 3,
  },
  {
    id: 'desertSunburn',
    biomeId: 'desert',
    biomeTag: 'DESERT',
    title: 'Solar Flare',
    description:
      'Critical hits detonate a fiery solar burst around the target for heavy AoE splash.',
    icon: '✺',
    accent: '#FF8C42',
    rarity: 'epic',
    maxLevel: 3,
  },
  // Tundra
  {
    id: 'tundraShatter',
    biomeId: 'tundra',
    biomeTag: 'TUNDRA',
    title: 'Glacial Shatter',
    description:
      'Slaying Chilled foes shatters them into +3 (+1/lv) piercing Frost Splinters.',
    icon: '❄',
    accent: '#7EEBFF',
    rarity: 'rare',
    maxLevel: 3,
  },
  {
    id: 'tundraFrostbite',
    biomeId: 'tundra',
    biomeTag: 'TUNDRA',
    title: 'Permafrost Execution',
    description:
      'Chilled enemies take +25% bonus damage per level from every hit.',
    icon: '❖',
    accent: '#52B8FF',
    rarity: 'epic',
    maxLevel: 3,
  },
  // Rainforest
  {
    id: 'rainforestContagion',
    biomeId: 'rainforest',
    biomeTag: 'RAINFOREST',
    title: 'Spore Contagion',
    description:
      'Venomed foes burst on death, damaging and spreading Venom across nearby enemies.',
    icon: '❀',
    accent: '#52F28E',
    rarity: 'rare',
    maxLevel: 3,
  },
  {
    id: 'rainforestThorns',
    biomeId: 'rainforest',
    biomeTag: 'RAINFOREST',
    title: 'Razor Canopy',
    description:
      'Thorn Chakrams gain +1 extra ricochet bounce per level between targets.',
    icon: '✣',
    accent: '#28D17C',
    rarity: 'epic',
    maxLevel: 3,
  },
  // Alpine
  {
    id: 'alpineOverload',
    biomeId: 'alpine',
    biomeTag: 'ALPINE',
    title: 'Storm Conduit',
    description:
      'Storm Spears chain to +1 extra enemy per level and deal +35% more arc damage.',
    icon: '⚡',
    accent: '#7CD4FF',
    rarity: 'epic',
    maxLevel: 3,
  },
  {
    id: 'alpineGale',
    biomeId: 'alpine',
    biomeTag: 'ALPINE',
    title: 'Tailwind Surge',
    description:
      'Dashing unleashes a cyclone gust that knocks enemies back and clears enemy shots.',
    icon: '〰',
    accent: '#A8E4FF',
    rarity: 'rare',
    maxLevel: 3,
  },
  // Volcanic
  {
    id: 'volcanicTrail',
    biomeId: 'volcanic',
    biomeTag: 'VOLCANIC',
    title: 'Blazing Stride',
    description:
      'Dashing scorches the earth with burning lava pools along your dash path.',
    icon: '🜂',
    accent: '#FF6B3D',
    rarity: 'rare',
    maxLevel: 3,
  },
  {
    id: 'volcanicEruption',
    biomeId: 'volcanic',
    biomeTag: 'VOLCANIC',
    title: 'Pyroclastic Core',
    description:
      'Slaying enemies has a 30% (+15%/lv) chance to trigger an explosive magma blast.',
    icon: '☄',
    accent: '#FF472E',
    rarity: 'epic',
    maxLevel: 3,
  },
  // Waterworld
  {
    id: 'waterworldBroadside',
    biomeId: 'waterworld',
    biomeTag: 'WATERWORLD',
    title: 'Grapeshot Salvo',
    description:
      'Broadsides fire +1 extra cannonball per volley & +20% splash radius per level.',
    icon: '✹',
    accent: '#45E8D8',
    rarity: 'epic',
    maxLevel: 3,
  },
  {
    id: 'waterworldTide',
    biomeId: 'waterworld',
    biomeTag: 'WATERWORLD',
    title: 'Riptide Wake',
    description:
      'Dashing drops a live Whirlpool Mine behind your hull (+25% mine blast damage/lv).',
    icon: '◉',
    accent: '#63D6FF',
    rarity: 'rare',
    maxLevel: 3,
  },
];

export const BIOME_UPGRADE_MAP: Record<BiomeUpgradeId, BiomeUpgradeMeta> =
  Object.fromEntries(
    BIOME_UPGRADE_CATALOG.map((meta) => [meta.id, meta]),
  ) as Record<BiomeUpgradeId, BiomeUpgradeMeta>;

export const BIOME_SIGNATURE_PAIRS: Record<
  BiomeId,
  [BiomeUpgradeId, BiomeUpgradeId]
> = {
  desert: ['desertMirage', 'desertSunburn'],
  tundra: ['tundraShatter', 'tundraFrostbite'],
  rainforest: ['rainforestContagion', 'rainforestThorns'],
  alpine: ['alpineOverload', 'alpineGale'],
  volcanic: ['volcanicTrail', 'volcanicEruption'],
  waterworld: ['waterworldBroadside', 'waterworldTide'],
};

export const BIOME_APEX_EVOLUTIONS: Record<BiomeId, BiomeApexMeta> = {
  desert: {
    name: 'Sun-King Ascension',
    desc: 'Mirage Afterimage + Solar Flare Lv.2: +25% crit & dash blast power',
  },
  tundra: {
    name: 'Absolute Zero',
    desc: 'Glacial Shatter + Permafrost Execution Lv.2: +25% shatter & frost power',
  },
  rainforest: {
    name: 'Blight Monarch',
    desc: 'Spore Contagion + Razor Canopy Lv.2: +25% venom & ricochet power',
  },
  alpine: {
    name: 'Tempest Sovereign',
    desc: 'Storm Conduit + Tailwind Surge Lv.2: +25% lightning & gale power',
  },
  volcanic: {
    name: 'Caldera Titan',
    desc: 'Blazing Stride + Pyroclastic Core Lv.2: +25% lava & eruption power',
  },
  waterworld: {
    name: 'Leviathan Dreadnought',
    desc: 'Grapeshot Salvo + Riptide Wake Lv.2: +25% broadside & mine power',
  },
};

export function getBiomeUpgradesFor(biomeId: BiomeId): BiomeUpgradeMeta[] {
  return BIOME_UPGRADE_CATALOG.filter((u) => u.biomeId === biomeId);
}

/**
 * 10 run-wide Passive Relics kept permanently across all 6 realms.
 * Drafted from Wave 5 Relic Chests and every 3rd Elite kill.
 */
export const RELIC_CATALOG: RelicOption[] = [
  {
    id: 'cinderGreaves',
    name: 'Cinder Greaves',
    icon: '🔥',
    accent: '#FF7043',
    tags: ['DASH', 'FIRE'],
    description: 'Dashing erupts in a flame nova at your arrival spot.',
  },
  {
    id: 'glassSunstone',
    name: 'Glass Sunstone',
    icon: '💎',
    accent: '#FF5C8C',
    tags: ['RISK', 'CRIT'],
    description: '+45% all damage & +12% crit chance, but −1 Max HP (min 2).',
  },
  {
    id: 'twinQuiver',
    name: 'Twin Quiver',
    icon: '🏹',
    accent: '#9C7CE8',
    tags: ['VOLLEY'],
    description: '+1 extra projectile per volley; −14% fire rate.',
  },
  {
    id: 'vampiricScarab',
    name: 'Vampiric Scarab',
    icon: '🪲',
    accent: '#E05A6D',
    tags: ['SUSTAIN'],
    description: 'Restore +1 HP automatically every 25 kills.',
  },
  {
    id: 'chronoCompass',
    name: 'Chrono Compass',
    icon: '🧭',
    accent: '#5EEAD4',
    tags: ['DASH', 'TEMPO'],
    description: '−30% dash cooldown; dashing grants +25% fire rate for 2.2s.',
  },
  {
    id: 'beaconHeart',
    name: 'Beacon Heart',
    icon: '☀',
    accent: '#F5CA73',
    tags: ['BEACON'],
    description: 'Realm Beacons charge 60% faster & Beacon blasts deal 2× damage.',
  },
  {
    id: 'executionerSeal',
    name: "Executioner's Seal",
    icon: '⚔',
    accent: '#F59E0B',
    tags: ['CRIT', 'HEAVY'],
    description: 'Enemies below 35% HP take +60% bonus damage.',
  },
  {
    id: 'stormMagnet',
    name: 'Storm Magnet',
    icon: '🧲',
    accent: '#38BDF8',
    tags: ['SHARD', 'SPEED'],
    description: '+75% shard pull range; Gold Shards grant a 1.8s speed surge.',
  },
  {
    id: 'aegisCrest',
    name: 'Aegis Crest',
    icon: '🛡',
    accent: '#60A5FA',
    tags: ['DEFENSE'],
    description: '+1 Max HP, full heal immediately, & +0.45s longer invulnerability.',
  },
  {
    id: 'volatileSigil',
    name: 'Volatile Sigil',
    icon: '💥',
    accent: '#FB7185',
    tags: ['BLAST'],
    description: 'Every 5th kill unleashes a shockwave around the slain enemy.',
  },
];

export const RELIC_MAP: Record<RelicId, RelicOption> = Object.fromEntries(
  RELIC_CATALOG.map((r) => [r.id, r]),
) as Record<RelicId, RelicOption>;

/** Samples up to `count` distinct unowned Relics uniformly. */
export function rollRelicOptions(
  owned: ReadonlySet<RelicId>,
  count = 3,
): RelicOption[] {
  const pool = RELIC_CATALOG.filter((r) => !owned.has(r.id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, count);
}

/**
 * Selects the top 3 highest-leveled universal upgrades (each capped at Lv.2)
 * to carry over across the Realm Portal into the next biome.
 */
export function computeCarriedUpgrades(
  upgrades: UpgradeLevels,
): Array<{ id: UniversalUpgradeId; level: number }> {
  return UNIVERSAL_UPGRADE_IDS.filter((id) => upgrades[id] > 0)
    .sort((a, b) => upgrades[b] - upgrades[a])
    .slice(0, REALM_CARRYOVER_MAX_SLOTS)
    .map((id) => ({
      id,
      level: Math.min(REALM_CARRYOVER_MAX_LEVEL, upgrades[id]),
    }));
}
