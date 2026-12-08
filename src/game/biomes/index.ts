import type { BiomeId } from '../types';
import { ALPINE_BIOME } from './alpine';
import { DESERT_BIOME } from './desert';
import { RAINFOREST_BIOME } from './rainforest';
import { TUNDRA_BIOME } from './tundra';
import type { BiomeConfig } from './types';
import { VOLCANIC_BIOME } from './volcanic';
import { WATERWORLD_BIOME } from './waterworld';

export { ALPINE_BIOME } from './alpine';
export { DESERT_BIOME } from './desert';
export { RAINFOREST_BIOME } from './rainforest';
export { TUNDRA_BIOME } from './tundra';
export { VOLCANIC_BIOME } from './volcanic';
export { WATERWORLD_BIOME } from './waterworld';
export type {
  BiomeArenaLayout,
  BiomeAtmosphere,
  BiomeConfig,
  BiomeUpgradeOverride,
} from './types';

export const CLEARED_BIOMES_STORAGE_KEY = 'sunstone-arena-cleared-biomes';

export const ACTIVE_BIOMES: BiomeConfig[] = [
  DESERT_BIOME,
  TUNDRA_BIOME,
  RAINFOREST_BIOME,
  ALPINE_BIOME,
  VOLCANIC_BIOME,
  WATERWORLD_BIOME,
];

export const BIOME_MAP: Record<BiomeId, BiomeConfig> = {
  desert: DESERT_BIOME,
  tundra: TUNDRA_BIOME,
  rainforest: RAINFOREST_BIOME,
  alpine: ALPINE_BIOME,
  volcanic: VOLCANIC_BIOME,
  waterworld: WATERWORLD_BIOME,
};

const VALID_BIOME_IDS = new Set<BiomeId>([
  'desert',
  'tundra',
  'rainforest',
  'alpine',
  'volcanic',
  'waterworld',
]);

function isBiomeId(value: unknown): value is BiomeId {
  return typeof value === 'string' && VALID_BIOME_IDS.has(value as BiomeId);
}

export function getBiomeConfig(id: BiomeId): BiomeConfig {
  return BIOME_MAP[id] ?? DESERT_BIOME;
}

export function getNextBiome(id: BiomeId): BiomeConfig | null {
  const index = ACTIVE_BIOMES.findIndex((biome) => biome.id === id);
  if (index === -1 || index + 1 >= ACTIVE_BIOMES.length) {
    return null;
  }
  return ACTIVE_BIOMES[index + 1];
}

/**
 * Returns a freshly shuffled 6-realm run order. If `firstBiomeId` is provided,
 * places that biome first and randomly shuffles the remaining 5 realms.
 */
export function createShuffledBiomeOrder(
  firstBiomeId?: BiomeId | null,
): BiomeConfig[] {
  const pool = firstBiomeId
    ? ACTIVE_BIOMES.filter((b) => b.id !== firstBiomeId)
    : [...ACTIVE_BIOMES];

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  if (firstBiomeId) {
    return [getBiomeConfig(firstBiomeId), ...pool];
  }
  return pool;
}

export function loadClearedBiomes(): BiomeId[] {
  try {
    const raw = window.localStorage.getItem(CLEARED_BIOMES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<BiomeId>();
    const result: BiomeId[] = [];
    for (const item of parsed) {
      if (isBiomeId(item) && !seen.has(item)) {
        seen.add(item);
        result.push(item);
      }
    }
    return result;
  } catch {
    return [];
  }
}

export function markBiomeCleared(id: BiomeId): BiomeId[] {
  const cleared = loadClearedBiomes();
  if (!cleared.includes(id)) {
    cleared.push(id);
    try {
      window.localStorage.setItem(
        CLEARED_BIOMES_STORAGE_KEY,
        JSON.stringify(cleared),
      );
    } catch {
      // Ignore storage quota or private-browsing errors
    }
  }
  return cleared;
}
