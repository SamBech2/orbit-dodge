export type GamePhase =
  | 'start'
  | 'playing'
  | 'paused'
  | 'levelup'
  | 'biomeClear'
  | 'gameover'
  | 'victory';

export type BiomeId =
  | 'desert'
  | 'tundra'
  | 'rainforest'
  | 'alpine'
  | 'volcanic'
  | 'waterworld';

export type AttackStyle =
  | 'sunArrows'
  | 'frostLances'
  | 'ricochetChakrams'
  | 'chainLightning'
  | 'magmaSplash'
  | 'shipBroadsides';

export type DefenseStyle =
  | 'orbitShield'
  | 'frostAegis'
  | 'thornVines'
  | 'zephyrDeflect'
  | 'cinderAura'
  | 'whirlpoolMines';

export type HealingStyle =
  | 'oasisLotus'
  | 'thermalSpring'
  | 'nectarOrchid'
  | 'windShrine'
  | 'phoenixCinder'
  | 'salvageBarrel';

export type LocomotionMode = 'biped' | 'skating' | 'ship';

export type TerrainMode =
  | 'desert'
  | 'tundra'
  | 'rainforest'
  | 'alpine'
  | 'volcanic'
  | 'ocean';

export type EnemyKind =
  | 'raider'
  | 'jackal'
  | 'viper'
  | 'scorpion'
  | 'juggernaut'
  | 'acolyte'
  | 'warlord';

export type ShowcaseCharacterId = 'hero' | EnemyKind;

/** Elite enemy modifiers rolled onto regular spawns from Wave 4 onward. */
export type EliteAffix = 'hasted' | 'armored' | 'volatile' | 'splitting';

/** Biome-exclusive signature upgrades (2 per biome, max Lv.3 each). */
export type BiomeUpgradeId =
  | 'desertMirage'
  | 'desertSunburn'
  | 'tundraShatter'
  | 'tundraFrostbite'
  | 'rainforestContagion'
  | 'rainforestThorns'
  | 'alpineOverload'
  | 'alpineGale'
  | 'volcanicTrail'
  | 'volcanicEruption'
  | 'waterworldBroadside'
  | 'waterworldTide';

export type UniversalUpgradeId =
  | 'fireRate'
  | 'moveSpeed'
  | 'multiShot'
  | 'orbitShield'
  | 'piercing'
  | 'magnet'
  | 'vitality'
  | 'sunstoneNova'
  | 'power'
  | 'critChance';

export type UpgradeId = UniversalUpgradeId | BiomeUpgradeId;

export type UpgradeRarity = 'common' | 'rare' | 'epic';

/** Run-wide passive relics kept across all 6 realms. */
export type RelicId =
  | 'cinderGreaves'
  | 'glassSunstone'
  | 'twinQuiver'
  | 'vampiricScarab'
  | 'chronoCompass'
  | 'beaconHeart'
  | 'executionerSeal'
  | 'stormMagnet'
  | 'aegisCrest'
  | 'volatileSigil';

export interface RelicOption {
  id: RelicId;
  name: string;
  icon: string;
  accent: string;
  tags: string[];
  description: string;
}

/** Remaining per-realm level-up modal actions. */
export interface UpgradeModalActions {
  rerollsLeft: number;
  banishesLeft: number;
}

export interface UpgradeOption {
  id: UpgradeId;
  title: string;
  description: string;
  icon: string;
  accent: string;
  rarity: UpgradeRarity;
  level: number;
  maxLevel: number;
  /** Non-null when this card is a biome-exclusive signature upgrade. */
  biomeTag?: string;
}

export interface CharacterShowcaseEntry {
  id: ShowcaseCharacterId;
  name: string;
  role: string;
  faction: 'Hero' | 'Desert Foe' | 'Desert Beast' | 'Mini-Boss';
  accent: string;
  description: string;
  stats: string;
}

export interface InputVector {
  x: number;
  z: number;
}

export interface ArenaObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface ArenaWall {
  x: number;
  z: number;
  halfWidth: number;
  halfDepth: number;
  rotationY: number;
}

export interface ArenaArchway {
  x: number;
  z: number;
  rotationY: number;
  span: number;
}

export interface OasisPool {
  x: number;
  z: number;
  radius: number;
  slowMultiplier: number;
}

export interface SpawnGate {
  x: number;
  z: number;
  angle: number;
}

export type UpgradeLevels = Record<UpgradeId, number>;

export interface ScreenPoint {
  x: number;
  y: number;
  inFront: boolean;
  onScreen: boolean;
}

export interface WeaponEvolutions {
  solarRain: boolean;
  blazingChakrams: boolean;
  biomeApex: boolean;
}

export type ShrineBlessingId =
  | 'merchantsDice'
  | 'solarEdge'
  | 'sandsOfSwiftness'
  | 'sunstoneFortune';

export interface ShrineBonuses {
  extraRerolls: number;
  bonusCritChance: number;
  speedAndDashMult: number;
  xpAndScoreMult: number;
}

export interface MetaProgress {
  essence: number;
  totalRuns: number;
  totalKills: number;
  totalBossesSlain: number;
  realmsClearedTotal: number;
  highestAscension: number;
  bestCombo: number;
  blessings: Record<ShrineBlessingId, number>;
}

export interface RunSummary {
  kills: number;
  bossesSlain: number;
  realmsCleared: number;
  peakCombo: number;
  ascensionCycle: number;
  essenceEarned: number;
}

export interface BossHudState {
  name: string;
  subtitle: string;
  hp: number;
  maxHp: number;
  phase2: boolean;
  isRealmBoss: boolean;
  signatureAttack: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  wave: number;
  score: number;
  bestScore: number;
  elapsedSeconds: number;
  beaconActive: boolean;
  beaconRemaining: number;
  beaconCharge: number;
  beaconTriggered: boolean;
  playerInBeacon: boolean;
  beaconScreenPos: ScreenPoint | null;
  gateWarningScreenPos: ScreenPoint | null;
  comboCount: number;
  comboTimer: number;
  comboMaxTimer: number;
  feverActive: boolean;
  evolutions: WeaponEvolutions;
  muted: boolean;
  upgrades: UpgradeLevels;
  relics: RelicId[];
  biomeId: BiomeId;
  biomeName: string;
  biomeAccent: string;
  biomeIndex: number;
  totalBiomes: number;
  nextBiomeId: BiomeId | null;
  randomBiomeOrder: boolean;
  wave10BossActive: boolean;
  activeBoss: BossHudState | null;
  ascensionCycle: number;
  realmPortalOpen: boolean;
  portalScreenPos: ScreenPoint | null;
  aegisVisible: boolean;
  aegisReady: boolean;
  aegisCharge: number;
  dashReady: boolean;
  dashCharge: number;
  healingZoneCharge: number;
  arenaEventBanner: string | null;
  arenaEventUrgent: boolean;
  arenaZoneBadge: string | null;
  arenaZoneDanger: boolean;
  clearedBiomes: BiomeId[];
  metaProgress: MetaProgress;
  runSummary: RunSummary;
}
