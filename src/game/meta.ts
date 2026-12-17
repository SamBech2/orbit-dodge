import type {
  MetaProgress,
  RunSummary,
  ShrineBlessingId,
  ShrineBonuses,
} from './types';

export const META_STORAGE_KEY = 'sunstone-arena-meta-v1';

export interface ShrineBlessingMeta {
  id: ShrineBlessingId;
  name: string;
  icon: string;
  accent: string;
  maxRank: number;
  costs: readonly [number, number, number];
  effectSummary: (rank: number) => string;
  description: string;
}

export const SHRINE_BLESSINGS: readonly ShrineBlessingMeta[] = [
  {
    id: 'merchantsDice',
    name: "Merchant's Dice",
    icon: '🎲',
    accent: '#F59E0B',
    maxRank: 3,
    costs: [60, 140, 260],
    effectSummary: (rank) => `+${rank} Reroll${rank === 1 ? '' : 's'} / Realm`,
    description:
      'Start every realm with +1 additional upgrade reroll per rank.',
  },
  {
    id: 'solarEdge',
    name: 'Solar Edge',
    icon: '✦',
    accent: '#FB7185',
    maxRank: 3,
    costs: [75, 165, 300],
    effectSummary: (rank) => `+${rank * 4}% Base Crit`,
    description: 'Permanently adds +4% critical strike chance per rank.',
  },
  {
    id: 'sandsOfSwiftness',
    name: 'Sands of Swiftness',
    icon: '💨',
    accent: '#38BDF8',
    maxRank: 3,
    costs: [70, 155, 280],
    effectSummary: (rank) => `+${rank * 4}% Speed & Dash`,
    description:
      'Permanently increases move speed and dash recharge by +4% per rank.',
  },
  {
    id: 'sunstoneFortune',
    name: 'Sunstone Fortune',
    icon: '☀',
    accent: '#A78BFA',
    maxRank: 3,
    costs: [80, 175, 320],
    effectSummary: (rank) => `+${rank * 10}% XP & Score`,
    description:
      'Permanently boosts XP crystal value and score gains by +10% per rank.',
  },
] as const;

export function createDefaultMetaProgress(): MetaProgress {
  return {
    essence: 0,
    totalRuns: 0,
    totalKills: 0,
    totalBossesSlain: 0,
    realmsClearedTotal: 0,
    highestAscension: 1,
    bestCombo: 0,
    blessings: {
      merchantsDice: 0,
      solarEdge: 0,
      sandsOfSwiftness: 0,
      sunstoneFortune: 0,
    },
  };
}

function clampInt(val: unknown, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.floor(val)));
}

export function loadMetaProgress(): MetaProgress {
  const fallback = createDefaultMetaProgress();
  try {
    const raw = window.localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<MetaProgress>;
    const rawBlessings = (parsed.blessings ?? {}) as Partial<
      Record<ShrineBlessingId, unknown>
    >;
    return {
      essence: clampInt(parsed.essence, 0, 9_999_999),
      totalRuns: clampInt(parsed.totalRuns, 0, 999_999),
      totalKills: clampInt(parsed.totalKills, 0, 99_999_999),
      totalBossesSlain: clampInt(parsed.totalBossesSlain, 0, 999_999),
      realmsClearedTotal: clampInt(parsed.realmsClearedTotal, 0, 999_999),
      highestAscension: clampInt(parsed.highestAscension, 1, 999),
      bestCombo: clampInt(parsed.bestCombo, 0, 99_999),
      blessings: {
        merchantsDice: clampInt(rawBlessings.merchantsDice, 0, 3),
        solarEdge: clampInt(rawBlessings.solarEdge, 0, 3),
        sandsOfSwiftness: clampInt(rawBlessings.sandsOfSwiftness, 0, 3),
        sunstoneFortune: clampInt(rawBlessings.sunstoneFortune, 0, 3),
      },
    };
  } catch {
    return fallback;
  }
}

export function saveMetaProgress(meta: MetaProgress): void {
  try {
    window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function getShrineBonuses(meta: MetaProgress): ShrineBonuses {
  return {
    extraRerolls: meta.blessings.merchantsDice,
    bonusCritChance: meta.blessings.solarEdge * 0.04,
    speedAndDashMult: 1 + meta.blessings.sandsOfSwiftness * 0.04,
    xpAndScoreMult: 1 + meta.blessings.sunstoneFortune * 0.1,
  };
}

export function getNextBlessingCost(
  meta: MetaProgress,
  id: ShrineBlessingId,
): number | null {
  const spec = SHRINE_BLESSINGS.find((b) => b.id === id);
  if (!spec) return null;
  const rank = meta.blessings[id];
  if (rank >= spec.maxRank) return null;
  return spec.costs[rank];
}

export function purchaseShrineBlessing(
  meta: MetaProgress,
  id: ShrineBlessingId,
): { updated: MetaProgress; purchased: boolean } {
  const cost = getNextBlessingCost(meta, id);
  if (cost === null || meta.essence < cost) {
    return { updated: meta, purchased: false };
  }
  const updated: MetaProgress = {
    ...meta,
    essence: meta.essence - cost,
    blessings: {
      ...meta.blessings,
      [id]: meta.blessings[id] + 1,
    },
  };
  saveMetaProgress(updated);
  return { updated, purchased: true };
}

export function computeRunEssence(
  score: number,
  realmsCleared: number,
  bossesSlain: number,
  ascensionCycle: number,
): number {
  const fromScore = Math.floor(score / 180);
  const fromRealms = realmsCleared * 28;
  const fromBosses = bossesSlain * 18;
  const ascensionBonus = Math.max(0, ascensionCycle - 1) * 45;
  return Math.max(8, fromScore + fromRealms + fromBosses + ascensionBonus);
}

export function recordCompletedRun(
  meta: MetaProgress,
  summary: Omit<RunSummary, 'essenceEarned'>,
  score: number,
): { updated: MetaProgress; essenceEarned: number } {
  const essenceEarned = computeRunEssence(
    score,
    summary.realmsCleared,
    summary.bossesSlain,
    summary.ascensionCycle,
  );
  const updated: MetaProgress = {
    ...meta,
    essence: meta.essence + essenceEarned,
    totalRuns: meta.totalRuns + 1,
    totalKills: meta.totalKills + summary.kills,
    totalBossesSlain: meta.totalBossesSlain + summary.bossesSlain,
    realmsClearedTotal: meta.realmsClearedTotal + summary.realmsCleared,
    highestAscension: Math.max(meta.highestAscension, summary.ascensionCycle),
    bestCombo: Math.max(meta.bestCombo, summary.peakCombo),
  };
  saveMetaProgress(updated);
  return { updated, essenceEarned };
}
