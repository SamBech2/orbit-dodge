import type {
  ArenaArchway,
  ArenaObstacle,
  ArenaWall,
  AttackStyle,
  BiomeId,
  DefenseStyle,
  HealingStyle,
  LocomotionMode,
  OasisPool,
  SpawnGate,
  TerrainMode,
  UpgradeId,
} from '../types';

export interface BiomeArenaLayout {
  obstacles: ArenaObstacle[];
  walls: ArenaWall[];
  archways: ArenaArchway[];
  hazardZone: OasisPool;
  props: Array<{ x: number; z: number; height: number; lean: number }>;
  torches: Array<{ x: number; z: number }>;
  spawnGates: SpawnGate[];
}

export interface BiomeUpgradeOverride {
  title: string;
  description: string;
  icon: string;
}

export interface BiomeAtmosphere {
  skyZenith: number;
  skyMid: number;
  skyHorizon: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  sunCore: number;
  sunHalo: number;
  hemiSky: number;
  hemiGround: number;
  dirColor: number;
  dirIntensity: number;
  rimColor: number;
  rimIntensity: number;
  accentColor: number;
  beaconColor: number;
  portalColor: number;
}

export interface BiomeConfig {
  id: BiomeId;
  order: number;
  name: string;
  subtitle: string;
  heroName: string;
  heroRole: string;
  bossName: string;
  accentHex: string;
  playerRadius: number;
  locomotion: LocomotionMode;
  attackStyle: AttackStyle;
  defenseStyle: DefenseStyle;
  healingStyle: HealingStyle;
  terrainMode: TerrainMode;
  kitSummary: {
    attack: string;
    defense: string;
    healing: string;
    evolutionA: { name: string; desc: string };
    evolutionB: { name: string; desc: string };
  };
  atmosphere: BiomeAtmosphere;
  upgradeOverrides: Partial<Record<UpgradeId, BiomeUpgradeOverride>>;
  layout: BiomeArenaLayout;
}
