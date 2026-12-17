import * as THREE from 'three';
import { DESERT_BIOME } from '../game/biomes/desert';
import type { BiomeConfig } from '../game/biomes/types';
import { getRuneCircleTexture } from '../game/charTextures';
import {
  getHazardZoneSpeedMultiplier,
  resolveArenaStaticCollisions,
} from '../game/collision';
import {
  ARENA_RADIUS,
  BASE_CRIT_CHANCE,
  BEACON_FIRE_MULTIPLIER,
  CRIT_CHANCE_PER_LEVEL,
  CRIT_MULTIPLIER,
  DASH_BASE_COOLDOWN,
  DASH_COOLDOWN_PER_MOVE_LEVEL,
  DASH_DURATION,
  DASH_IFRAME_DURATION,
  DASH_MIN_COOLDOWN,
  DASH_SPEED,
  FEVER_FIRE_MULTIPLIER,
  LOTUS_SPEED_SURGE_DURATION,
  LOTUS_SPEED_SURGE_MULT,
  MASTERY_DAMAGE_PER_STACK,
  PALETTE,
  PLAYER_AUTO_AIM_RANGE,
  PLAYER_BASE_FIRE_INTERVAL,
  PLAYER_BASE_MAX_HP,
  PLAYER_BASE_SPEED,
  PLAYER_INVULN_DURATION,
  PLAYER_RADIUS,
  POWER_DAMAGE_PER_LEVEL,
  createEmptyUpgradeLevels,
} from '../game/constants';
import {
  BIOME_SIGNATURE_PAIRS,
  computeCarriedUpgrades,
} from '../game/relics';
import { getGlowSpriteTexture } from '../game/textures';
import type {
  DefenseStyle,
  InputVector,
  RelicId,
  ShrineBonuses,
  UpgradeId,
  UpgradeLevels,
  WeaponEvolutions,
} from '../game/types';
import { buildHeroRigForBiome, type CharacterRig } from './models';

export interface DamageRoll {
  damage: number;
  crit: boolean;
}

export interface DashState {
  ready: boolean;
  /** 0 → just used, 1 → fully recharged. */
  charge: number;
  active: boolean;
}

export interface ShieldOrbPosition {
  x: number;
  z: number;
  radius: number;
  damage: number;
  appliesVenom: boolean;
}

export interface WhirlpoolMineBlast {
  x: number;
  z: number;
  radius: number;
  damage: number;
}

export interface ZephyrDeflectPulse {
  radius: number;
  pushForce: number;
}

export interface CinderAuraPulse {
  radius: number;
  damage: number;
}

export interface AegisState {
  visible: boolean;
  ready: boolean;
  charge: number;
}

export interface AegisAbsorbResult {
  absorbed: boolean;
  kind: 'frost' | 'hull';
  radius: number;
}

export interface NovaPulseResult {
  radius: number;
  damage: number;
  kind: 'sun' | 'frost' | 'naval' | 'venom' | 'lightning' | 'magma';
}

interface ActiveDustPuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  vy: number;
  vx: number;
  vz: number;
}

interface ActiveWhirlpoolMine {
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  swirlMesh: THREE.Mesh;
  swirlMat: THREE.MeshBasicMaterial;
  coreMesh: THREE.Mesh;
  x: number;
  z: number;
  life: number;
  maxLife: number;
  bobPhase: number;
}

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(from: number, to: number, alpha: number): number {
  return from + normalizeAngle(to - from) * alpha;
}

export class Player {
  public readonly group = new THREE.Group();
  public readonly position = new THREE.Vector3(0, 0, 0);
  public radius = PLAYER_RADIUS;

  public hp = PLAYER_BASE_MAX_HP;
  public maxHp = PLAYER_BASE_MAX_HP;
  public upgrades: UpgradeLevels = createEmptyUpgradeLevels();
  public readonly relics = new Set<RelicId>();

  private biomeConfig: BiomeConfig = DESERT_BIOME;
  private realmMasteryStacks = 0;

  private readonly scene: THREE.Scene;
  private readonly characterPivot = new THREE.Group();
  private rig: CharacterRig;
  private readonly muzzleFlash: THREE.Mesh;
  private readonly muzzleFlashMat: THREE.MeshBasicMaterial;
  private readonly baseRing: THREE.Mesh;
  private readonly baseRingMat: THREE.MeshBasicMaterial;
  private readonly rangeRing: THREE.Mesh;
  private readonly rangeRingMat: THREE.MeshBasicMaterial;
  private readonly targetReticle: THREE.Mesh;
  private readonly targetReticleMat: THREE.MeshBasicMaterial;

  // Desert / Rainforest / Alpine / Volcanic: Orbiting Shields / Vines / Cyclone / Obsidian Bulwark
  private readonly shieldGroup = new THREE.Group();
  private readonly shieldOrbs: THREE.Object3D[] = [];
  private readonly shieldGeo: THREE.OctahedronGeometry;
  private readonly shieldMat: THREE.MeshStandardMaterial;
  private readonly chakramGeo: THREE.TorusGeometry;
  private readonly chakramMat: THREE.MeshStandardMaterial;
  private readonly chakramGlowMat: THREE.SpriteMaterial;

  // Rainforest: Bramble Vines / Venom Crown shared geometries & materials
  private readonly vineRingGeo: THREE.TorusGeometry;
  private readonly vineThornGeo: THREE.ConeGeometry;
  private readonly vineMat: THREE.MeshStandardMaterial;
  private readonly vineThornMat: THREE.MeshStandardMaterial;
  private readonly vineGlowMat: THREE.SpriteMaterial;

  // Alpine: Zephyr Gust Barrier / Cyclone Ward shared geometries, aura & pulse ring
  private readonly zephyrRingGeo: THREE.TorusGeometry;
  private readonly zephyrInnerGeo: THREE.TorusGeometry;
  private readonly zephyrMat: THREE.MeshStandardMaterial;
  private readonly zephyrGoldMat: THREE.MeshStandardMaterial;
  private readonly zephyrGlowMat: THREE.SpriteMaterial;
  private readonly zephyrAuraGroup = new THREE.Group();
  private readonly zephyrAuraRing: THREE.Mesh;
  private readonly zephyrAuraMat: THREE.MeshBasicMaterial;
  private readonly zephyrBandMesh: THREE.Mesh;
  private readonly zephyrBandMat: THREE.MeshBasicMaterial;
  private readonly zephyrPulseRing: THREE.Mesh;
  private readonly zephyrPulseMat: THREE.MeshBasicMaterial;

  // Volcanic: Obsidian Bulwark plates + continuous Scorching Cinder Aura
  private readonly obsidianPlateGeo: THREE.BoxGeometry;
  private readonly obsidianTrimGeo: THREE.OctahedronGeometry;
  private readonly obsidianMat: THREE.MeshStandardMaterial;
  private readonly cinderEmberMat: THREE.MeshStandardMaterial;
  private readonly cinderGlowMat: THREE.SpriteMaterial;
  private readonly cinderAuraGroup = new THREE.Group();
  private readonly cinderAuraDisc: THREE.Mesh;
  private readonly cinderAuraDiscMat: THREE.MeshBasicMaterial;
  private readonly cinderAuraRing: THREE.Mesh;
  private readonly cinderAuraRingMat: THREE.MeshBasicMaterial;
  private readonly cinderPulseRing: THREE.Mesh;
  private readonly cinderPulseMat: THREE.MeshBasicMaterial;

  // Tundra: Permafrost Aegis faceted crystal dome
  private readonly frostDomeGroup = new THREE.Group();
  private readonly frostDomeMesh: THREE.Mesh;
  private readonly frostDomeMat: THREE.MeshStandardMaterial;
  private readonly frostWireMesh: THREE.Mesh;
  private readonly frostWireMat: THREE.MeshBasicMaterial;
  private readonly frostChargeRing: THREE.Mesh;
  private readonly frostChargeRingMat: THREE.MeshBasicMaterial;

  // Waterworld: Ironclad Hull Shield ring + Whirlpool Mines
  private readonly hullShieldGroup = new THREE.Group();
  private readonly hullRingMesh: THREE.Mesh;
  private readonly hullRingMat: THREE.MeshStandardMaterial;
  private readonly hullInnerBand: THREE.Mesh;
  private readonly hullInnerBandMat: THREE.MeshBasicMaterial;
  private readonly mineSwirlGeo: THREE.PlaneGeometry;
  private readonly mineRingGeo: THREE.RingGeometry;
  private readonly mineCoreGeo: THREE.OctahedronGeometry;
  private readonly mineCoreMat: THREE.MeshStandardMaterial;
  private readonly whirlpoolMines: ActiveWhirlpoolMine[] = [];

  // Aegis shatter & Nova expanding rings
  private readonly aegisShatterRing: THREE.Mesh;
  private readonly aegisShatterMat: THREE.MeshBasicMaterial;
  private readonly novaRing: THREE.Mesh;
  private readonly novaRingMat: THREE.MeshBasicMaterial;

  private readonly dustGeo: THREE.SphereGeometry;
  private readonly dustPuffs: ActiveDustPuff[] = [];

  private readonly baseShieldOrbitRadius = 2.15;
  private readonly baseShieldOrbRadius = 0.38;

  private vx = 0;
  private vz = 0;
  private facingAngle = 0;
  private aimYaw = 0;
  private currentAimOffset = 0;
  private bankRoll = 0;
  private stridePitch = 0;
  private hasActiveTarget = false;
  private chakramsEvolvedVisual = false;
  private shieldVisualStyle: DefenseStyle = 'orbitShield';

  private invulnTimer = 0;
  private hitFlashTimer = 0;

  // Dash / roll state (i-frames are tracked separately from post-hit invulnerability)
  private dashTimer = 0;
  private dashCooldownTimer = 0;
  private dashIFrameTimer = 0;
  private dashDirX = 0;
  private dashDirZ = 1;
  private dashTrailTimer = 0;
  private dashFireBoostTimer = 0;
  private dashArrived = false;
  private speedSurgeTimer = 0;
  private muzzleTimer = 0;
  private attackPulse = 0;
  private dustSpawnTimer = 0;
  private popScale = 1;
  private shieldAngle = 0;
  private defenseAnimPhase = 0;

  // Recharging Aegis (Tundra Frost Aegis / Waterworld Ironclad Hull Plating)
  private aegisReady = true;
  private aegisTimer = 0;
  private aegisShatterTimer = 0;
  private aegisShatterRadius = 6.8;

  // Whirlpool Mine dropper cooldown (Waterworld)
  private mineDropCooldown = 1.6;

  // Periodic Cyclone Deflect Pulse (Alpine Valley)
  private zephyrDeflectCooldown = 2.4;
  private zephyrPulseTimer = 0;
  private zephyrPulseRadius = 4.6;

  // Continuous Scorching Cinder Aura (Volcanic Eruption)
  private cinderAuraTimer = 0.65;
  private cinderPulseTimer = 0;
  private cinderPulseRadius = 3.5;

  // Radial Nova pulse
  private novaCooldown = 2.5;
  private novaAnimTimer = 0;
  private novaAnimRadius = 5.5;
  private wasFlashing = false;
  private shrineBonuses: ShrineBonuses = {
    extraRerolls: 0,
    bonusCritChance: 0,
    speedAndDashMult: 1,
    xpAndScoreMult: 1,
  };

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.dustGeo = new THREE.SphereGeometry(0.18, 6, 6);
    this.rig = buildHeroRigForBiome(this.biomeConfig.id);
    this.characterPivot.add(this.rig.root);

    // Muzzle flash glow at weapon tip
    const flashGeo = new THREE.SphereGeometry(0.24, 10, 10);
    this.muzzleFlashMat = new THREE.MeshBasicMaterial({
      color: 0xffe9b5,
      transparent: true,
      opacity: 0,
    });
    this.muzzleFlash = new THREE.Mesh(flashGeo, this.muzzleFlashMat);
    this.muzzleFlash.position.set(0, 1.05, 0.9);
    this.characterPivot.add(this.muzzleFlash);

    this.group.add(this.characterPivot);

    // Subtle ground ring under player (rescaled dynamically with biome playerRadius)
    const baseRingGeo = new THREE.RingGeometry(0.66, 0.8, 32);
    this.baseRingMat = new THREE.MeshBasicMaterial({
      color: PALETTE.player,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
    });
    this.baseRing = new THREE.Mesh(baseRingGeo, this.baseRingMat);
    this.baseRing.rotation.x = -Math.PI / 2;
    this.baseRing.position.y = 0.03;
    this.group.add(this.baseRing);

    // Subtle auto-aim firing range indicator ring
    const rangeRingGeo = new THREE.RingGeometry(
      PLAYER_AUTO_AIM_RANGE - 0.09,
      PLAYER_AUTO_AIM_RANGE,
      72,
    );
    this.rangeRingMat = new THREE.MeshBasicMaterial({
      color: PALETTE.player,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
    });
    this.rangeRing = new THREE.Mesh(rangeRingGeo, this.rangeRingMat);
    this.rangeRing.rotation.x = -Math.PI / 2;
    this.rangeRing.position.y = 0.02;
    this.group.add(this.rangeRing);

    // Orbiting shield orbs + Blazing Chakrams evolution geometries (Desert)
    this.shieldGeo = new THREE.OctahedronGeometry(0.32, 0);
    this.shieldMat = new THREE.MeshStandardMaterial({
      color: PALETTE.shield,
      emissive: 0xd99b26,
      emissiveIntensity: 0.32,
      roughness: 0.42,
      metalness: 0.16,
    });
    this.chakramGeo = new THREE.TorusGeometry(0.42, 0.09, 8, 22);
    this.chakramMat = new THREE.MeshStandardMaterial({
      color: 0xffd36e,
      emissive: 0xff6b2b,
      emissiveIntensity: 0.78,
      roughness: 0.22,
      metalness: 0.58,
    });
    this.chakramGlowMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xff9d3b,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Rainforest: Bramble Vines / Venom Crown shared geometries & materials
    this.vineRingGeo = new THREE.TorusGeometry(0.34, 0.065, 7, 18);
    this.vineThornGeo = new THREE.ConeGeometry(0.065, 0.22, 5);
    this.vineMat = new THREE.MeshStandardMaterial({
      color: 0x3be082,
      emissive: 0x1ea85a,
      emissiveIntensity: 0.55,
      roughness: 0.34,
      metalness: 0.25,
    });
    this.vineThornMat = new THREE.MeshStandardMaterial({
      color: 0xd8ff72,
      emissive: 0x76e842,
      emissiveIntensity: 0.65,
      roughness: 0.26,
      metalness: 0.45,
    });
    this.vineGlowMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x52f28e,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Alpine: Zephyr Gust Barrier / Cyclone Ward shared geometries & materials
    this.zephyrRingGeo = new THREE.TorusGeometry(0.36, 0.055, 8, 22);
    this.zephyrInnerGeo = new THREE.TorusGeometry(0.22, 0.032, 6, 16);
    this.zephyrMat = new THREE.MeshStandardMaterial({
      color: 0x8ce8ff,
      emissive: 0x46b8ff,
      emissiveIntensity: 0.72,
      roughness: 0.2,
      metalness: 0.45,
    });
    this.zephyrGoldMat = new THREE.MeshStandardMaterial({
      color: 0xffe48f,
      emissive: 0xffbf47,
      emissiveIntensity: 0.68,
      roughness: 0.22,
      metalness: 0.62,
    });
    this.zephyrGlowMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x7ae2ff,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.group.add(this.shieldGroup);

    // Alpine: Ambient swirling wind aura around hero
    this.zephyrAuraMat = new THREE.MeshBasicMaterial({
      map: getRuneCircleTexture(),
      color: 0x7ae2ff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.zephyrAuraRing = new THREE.Mesh(
      new THREE.PlaneGeometry(2.65, 2.65),
      this.zephyrAuraMat,
    );
    this.zephyrAuraRing.rotation.x = -Math.PI / 2;
    this.zephyrAuraRing.position.y = 0.06;

    this.zephyrBandMat = new THREE.MeshBasicMaterial({
      color: 0xffe08a,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.zephyrBandMesh = new THREE.Mesh(
      new THREE.RingGeometry(1.02, 1.18, 36),
      this.zephyrBandMat,
    );
    this.zephyrBandMesh.rotation.x = -Math.PI / 2;
    this.zephyrBandMesh.position.y = 0.075;

    this.zephyrAuraGroup.add(this.zephyrAuraRing, this.zephyrBandMesh);
    this.zephyrAuraGroup.visible = false;
    this.group.add(this.zephyrAuraGroup);

    // Alpine: Expanding Cyclone Deflect Pulse visual ring
    this.zephyrPulseMat = new THREE.MeshBasicMaterial({
      color: 0x7ee6ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.zephyrPulseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.74, 1.0, 48),
      this.zephyrPulseMat,
    );
    this.zephyrPulseRing.rotation.x = -Math.PI / 2;
    this.zephyrPulseRing.position.y = 0.11;
    this.zephyrPulseRing.visible = false;
    scene.add(this.zephyrPulseRing);

    // Volcanic: Obsidian Bulwark shared geometries & materials
    this.obsidianPlateGeo = new THREE.BoxGeometry(0.46, 0.36, 0.14);
    this.obsidianTrimGeo = new THREE.OctahedronGeometry(0.22, 0);
    this.obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x261a20,
      emissive: 0x8f2408,
      emissiveIntensity: 0.42,
      roughness: 0.42,
      metalness: 0.52,
    });
    this.cinderEmberMat = new THREE.MeshStandardMaterial({
      color: 0xffb347,
      emissive: 0xff5a1f,
      emissiveIntensity: 1.05,
      roughness: 0.2,
      metalness: 0.35,
    });
    this.cinderGlowMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xff6b2b,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Volcanic: Continuous glowing Scorching Cinder Aura around player
    this.cinderAuraDiscMat = new THREE.MeshBasicMaterial({
      map: getRuneCircleTexture(),
      color: 0xff6229,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.cinderAuraDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 2.0),
      this.cinderAuraDiscMat,
    );
    this.cinderAuraDisc.rotation.x = -Math.PI / 2;
    this.cinderAuraDisc.position.y = 0.055;

    this.cinderAuraRingMat = new THREE.MeshBasicMaterial({
      color: 0xff9a3d,
      transparent: true,
      opacity: 0.54,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.cinderAuraRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.0, 48),
      this.cinderAuraRingMat,
    );
    this.cinderAuraRing.rotation.x = -Math.PI / 2;
    this.cinderAuraRing.position.y = 0.065;

    this.cinderAuraGroup.add(this.cinderAuraDisc, this.cinderAuraRing);
    this.cinderAuraGroup.visible = false;
    this.group.add(this.cinderAuraGroup);

    // Volcanic: Expanding Cinder Aura pulse ring
    this.cinderPulseMat = new THREE.MeshBasicMaterial({
      color: 0xff7b33,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.cinderPulseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 1.0, 48),
      this.cinderPulseMat,
    );
    this.cinderPulseRing.rotation.x = -Math.PI / 2;
    this.cinderPulseRing.position.y = 0.1;
    this.cinderPulseRing.visible = false;
    scene.add(this.cinderPulseRing);

    // Permafrost Aegis faceted crystal dome (Tundra)
    const domeGeo = new THREE.IcosahedronGeometry(1.12, 1);
    this.frostDomeMat = new THREE.MeshStandardMaterial({
      color: 0xbef6ff,
      emissive: 0x4ee2ff,
      emissiveIntensity: 0.52,
      roughness: 0.14,
      metalness: 0.24,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.frostDomeMesh = new THREE.Mesh(domeGeo, this.frostDomeMat);
    this.frostDomeMesh.position.y = 0.96;

    const wireGeo = new THREE.IcosahedronGeometry(1.15, 1);
    this.frostWireMat = new THREE.MeshBasicMaterial({
      color: 0x9beeff,
      wireframe: true,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.frostWireMesh = new THREE.Mesh(wireGeo, this.frostWireMat);
    this.frostWireMesh.position.y = 0.96;

    this.frostChargeRingMat = new THREE.MeshBasicMaterial({
      color: 0x7ef2ff,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.frostChargeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.08, 32),
      this.frostChargeRingMat,
    );
    this.frostChargeRing.rotation.x = -Math.PI / 2;
    this.frostChargeRing.position.y = 0.055;

    this.frostDomeGroup.add(
      this.frostDomeMesh,
      this.frostWireMesh,
      this.frostChargeRing,
    );
    this.frostDomeGroup.visible = false;
    this.group.add(this.frostDomeGroup);

    // Ironclad Hull Plating ring (Waterworld Pirate Ship)
    this.hullRingMat = new THREE.MeshStandardMaterial({
      color: 0xffe28a,
      emissive: 0x38d6c4,
      emissiveIntensity: 0.65,
      roughness: 0.24,
      metalness: 0.62,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.hullRingMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.062, 8, 32),
      this.hullRingMat,
    );
    this.hullRingMesh.rotation.x = Math.PI / 2;
    this.hullRingMesh.scale.set(0.84, 1.32, 1);
    this.hullRingMesh.position.y = 0.44;

    this.hullInnerBandMat = new THREE.MeshBasicMaterial({
      color: 0x52f2dc,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hullInnerBand = new THREE.Mesh(
      new THREE.RingGeometry(1.18, 1.4, 32),
      this.hullInnerBandMat,
    );
    this.hullInnerBand.rotation.x = -Math.PI / 2;
    this.hullInnerBand.scale.set(0.84, 1.32, 1);
    this.hullInnerBand.position.y = 0.07;

    this.hullShieldGroup.add(this.hullRingMesh, this.hullInnerBand);
    this.hullShieldGroup.visible = false;
    this.group.add(this.hullShieldGroup);

    // Shared geometries & core material for Waterworld Whirlpool Mines
    this.mineSwirlGeo = new THREE.PlaneGeometry(2.5, 2.5);
    this.mineRingGeo = new THREE.RingGeometry(0.82, 1.08, 28);
    this.mineCoreGeo = new THREE.OctahedronGeometry(0.28, 0);
    this.mineCoreMat = new THREE.MeshStandardMaterial({
      color: 0xffd572,
      emissive: 0x2ecfc4,
      emissiveIntensity: 0.72,
      roughness: 0.28,
      metalness: 0.65,
    });

    // Aegis Shatter visual ring
    this.aegisShatterMat = new THREE.MeshBasicMaterial({
      color: 0x7ef2ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.aegisShatterRing = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 1.0, 48),
      this.aegisShatterMat,
    );
    this.aegisShatterRing.rotation.x = -Math.PI / 2;
    this.aegisShatterRing.position.y = 0.12;
    this.aegisShatterRing.visible = false;
    scene.add(this.aegisShatterRing);

    // Radial Nova visual ring
    const novaGeo = new THREE.RingGeometry(0.82, 1.0, 48);
    this.novaRingMat = new THREE.MeshBasicMaterial({
      color: PALETTE.goldPickup,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    this.novaRing = new THREE.Mesh(novaGeo, this.novaRingMat);
    this.novaRing.rotation.x = -Math.PI / 2;
    this.novaRing.position.y = 0.08;
    this.novaRing.visible = false;
    scene.add(this.novaRing);

    // Auto-aim target lock reticle
    const reticleGeo = new THREE.RingGeometry(0.75, 0.96, 24);
    this.targetReticleMat = new THREE.MeshBasicMaterial({
      color: PALETTE.player,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    });
    this.targetReticle = new THREE.Mesh(reticleGeo, this.targetReticleMat);
    this.targetReticle.rotation.x = -Math.PI / 2;
    this.targetReticle.position.y = 0.05;
    this.targetReticle.visible = false;
    scene.add(this.targetReticle);

    scene.add(this.group);
  }

  public getBiomeConfig(): BiomeConfig {
    return this.biomeConfig;
  }

  public getFacingAngle(): number {
    return this.facingAngle;
  }

  /**
   * Swaps hero rig, hitbox radius, ring accent colors, and active biome defense
   * visuals cleanly with zero GPU resource leaks.
   */
  public setBiome(config: BiomeConfig): void {
    this.biomeConfig = config;

    // Swap hero rig cleanly and dispose previous per-rig meshes/materials
    this.characterPivot.remove(this.rig.root);
    this.rig.dispose();
    this.rig = buildHeroRigForBiome(config.id);
    this.characterPivot.add(this.rig.root);

    // Update collider radius and ground ring scale
    this.radius = config.playerRadius;
    const radiusRatio = config.playerRadius / PLAYER_RADIUS;
    this.baseRing.scale.setScalar(radiusRatio);

    // Sync ground rings, reticle, nova ring & muzzle flash tints to biome theme
    const ringColor =
      config.id === 'desert' ? PALETTE.player : config.atmosphere.accentColor;
    this.baseRingMat.color.setHex(ringColor);
    this.rangeRingMat.color.setHex(ringColor);
    this.targetReticleMat.color.setHex(ringColor);

    if (config.defenseStyle === 'frostAegis') {
      this.novaRingMat.color.setHex(0x78eeff);
      this.muzzleFlashMat.color.setHex(0xc4f8ff);
    } else if (config.defenseStyle === 'whirlpoolMines') {
      this.novaRingMat.color.setHex(0x4ef0dc);
      this.muzzleFlashMat.color.setHex(0xffb554);
    } else if (config.defenseStyle === 'thornVines') {
      this.novaRingMat.color.setHex(0x52f28e);
      this.muzzleFlashMat.color.setHex(0xb8ff9e);
    } else if (config.defenseStyle === 'zephyrDeflect') {
      this.novaRingMat.color.setHex(0x7ae2ff);
      this.muzzleFlashMat.color.setHex(0xfff0b5);
    } else if (config.defenseStyle === 'cinderAura') {
      this.novaRingMat.color.setHex(0xff6b3d);
      this.muzzleFlashMat.color.setHex(0xffb563);
    } else {
      this.novaRingMat.color.setHex(PALETTE.goldPickup);
      this.muzzleFlashMat.color.setHex(0xffe9b5);
    }

    // Reset velocity, banking & active particles/mines
    this.vx = 0;
    this.vz = 0;
    this.bankRoll = 0;
    this.stridePitch = 0;
    this.wasFlashing = false;
    this.rig.setHitFlash(false);
    this.rig.setAimYawOffset?.(this.currentAimOffset);
    this.clearDustPuffs();
    this.clearWhirlpoolMines();

    // Configure defense visuals & reset Aegis / Zephyr / Cinder state ready
    this.aegisReady = true;
    this.aegisTimer = 0;
    this.mineDropCooldown = 1.6;
    this.zephyrDeflectCooldown = 2.4;
    this.zephyrPulseTimer = 0;
    this.zephyrPulseRing.visible = false;
    this.cinderAuraTimer = 0.65;
    this.cinderPulseTimer = 0;
    this.cinderPulseRing.visible = false;
    this.shieldGroup.visible = this.usesOrbitingShields();
    this.frostDomeGroup.visible = config.defenseStyle === 'frostAegis';
    this.hullShieldGroup.visible = config.defenseStyle === 'whirlpoolMines';
    this.zephyrAuraGroup.visible = config.defenseStyle === 'zephyrDeflect';
    this.cinderAuraGroup.visible = config.defenseStyle === 'cinderAura';
    this.syncShieldOrbs();
    this.updateDefenseVisuals(0);
  }

  /**
   * Sprint 3 Cross-Realm Carryover + Realm Mastery:
   * Retains your top 3 universal upgrades (each capped at Lv.2) plus ALL
   * collected Passive Relics, adds +1 permanent Max HP (cap 9) and +1 Realm
   * Mastery stack (+10% fire rate, +6% speed, +15% damage per cleared realm).
   */
  public carryOverRankAndSwapBiome(config: BiomeConfig): void {
    const carried = computeCarriedUpgrades(this.upgrades);
    this.realmMasteryStacks += 1;
    const relicHpDelta =
      (this.relics.has('aegisCrest') ? 1 : 0) -
      (this.relics.has('glassSunstone') ? 1 : 0);
    this.maxHp = Math.max(
      2,
      Math.min(8, PLAYER_BASE_MAX_HP + this.realmMasteryStacks) + relicHpDelta,
    );
    this.hp = this.maxHp;
    this.position.set(0, 0, 0);
    this.group.position.set(0, 0, 0);
    this.facingAngle = 0;
    this.aimYaw = 0;
    this.currentAimOffset = 0;
    this.hasActiveTarget = false;
    this.chakramsEvolvedVisual = false;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.resetDashState();
    this.speedSurgeTimer = 0;
    this.muzzleTimer = 0;
    this.attackPulse = 0;
    this.popScale = 1;
    this.aegisReady = true;
    this.aegisTimer = 0;
    this.aegisShatterTimer = 0;
    this.aegisShatterRing.visible = false;
    this.mineDropCooldown = 1.6;
    this.zephyrDeflectCooldown = 2.4;
    this.zephyrPulseTimer = 0;
    this.zephyrPulseRing.visible = false;
    this.cinderAuraTimer = 0.65;
    this.cinderPulseTimer = 0;
    this.cinderPulseRing.visible = false;
    this.novaCooldown = 2.5;
    this.novaAnimTimer = 0;
    this.novaRing.visible = false;
    this.targetReticle.visible = false;

    const nextUpgrades = createEmptyUpgradeLevels();
    for (const item of carried) {
      nextUpgrades[item.id] = item.level;
    }
    this.upgrades = nextUpgrades;
    if (this.upgrades.vitality > 0) {
      this.maxHp += this.upgrades.vitality;
      this.hp = this.maxHp;
    }

    this.characterPivot.visible = true;
    this.characterPivot.rotation.set(0, 0, 0);
    this.dustSpawnTimer = 0;
    this.clearDustPuffs();
    this.clearWhirlpoolMines();

    this.setBiome(config);
  }

  public reset(): void {
    this.position.set(0, 0, 0);
    this.group.position.set(0, 0, 0);
    this.vx = 0;
    this.vz = 0;
    this.facingAngle = 0;
    this.aimYaw = 0;
    this.currentAimOffset = 0;
    this.bankRoll = 0;
    this.stridePitch = 0;
    this.hasActiveTarget = false;
    this.chakramsEvolvedVisual = false;

    this.realmMasteryStacks = 0;
    this.relics.clear();
    this.maxHp = PLAYER_BASE_MAX_HP;
    this.hp = this.maxHp;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.resetDashState();
    this.speedSurgeTimer = 0;
    this.muzzleTimer = 0;
    this.attackPulse = 0;
    this.popScale = 1;
    this.aegisReady = true;
    this.aegisTimer = 0;
    this.aegisShatterTimer = 0;
    this.aegisShatterRing.visible = false;
    this.mineDropCooldown = 1.6;
    this.zephyrDeflectCooldown = 2.4;
    this.zephyrPulseTimer = 0;
    this.zephyrPulseRing.visible = false;
    this.cinderAuraTimer = 0.65;
    this.cinderPulseTimer = 0;
    this.cinderPulseRing.visible = false;
    this.novaCooldown = 2.5;
    this.novaAnimTimer = 0;
    this.novaRing.visible = false;
    this.targetReticle.visible = false;
    this.upgrades = createEmptyUpgradeLevels();
    this.rig.setHitFlash(false);
    this.rig.setAimYawOffset?.(0);
    this.wasFlashing = false;
    this.characterPivot.visible = true;
    this.characterPivot.rotation.set(0, 0, 0);
    this.dustSpawnTimer = 0;
    this.clearDustPuffs();
    this.clearWhirlpoolMines();
    this.syncShieldOrbs();
    this.updateDefenseVisuals(0);
  }

  public addRelic(id: RelicId): void {
    if (this.relics.has(id)) return;
    this.relics.add(id);
    this.triggerPop(1.26);
    if (id === 'glassSunstone') {
      this.maxHp = Math.max(2, this.maxHp - 1);
      this.hp = Math.min(this.hp, this.maxHp);
    } else if (id === 'aegisCrest') {
      this.maxHp += 1;
      this.hp = this.maxHp;
    }
  }

  public hasRelic(id: RelicId): boolean {
    return this.relics.has(id);
  }

  public getRelics(): RelicId[] {
    return Array.from(this.relics);
  }

  public applyUpgrade(id: UpgradeId): void {
    this.upgrades[id] += 1;
    this.triggerPop(1.24);
    if (id === 'orbitShield' || id === 'sunstoneNova') {
      if (id === 'sunstoneNova' && this.upgrades.sunstoneNova === 1) {
        this.novaCooldown = 0.4;
      } else if (
        id === 'orbitShield' &&
        this.biomeConfig.defenseStyle === 'frostAegis' &&
        this.upgrades.orbitShield === 1 &&
        this.upgrades.sunstoneNova === 0
      ) {
        this.novaCooldown = Math.min(this.novaCooldown, 1.0);
      }
      if (
        id === 'orbitShield' &&
        this.biomeConfig.defenseStyle === 'whirlpoolMines' &&
        this.upgrades.orbitShield === 1
      ) {
        this.mineDropCooldown = Math.min(this.mineDropCooldown, 0.45);
      }
      if (
        id === 'orbitShield' &&
        this.biomeConfig.defenseStyle === 'zephyrDeflect'
      ) {
        this.zephyrDeflectCooldown = Math.min(
          this.zephyrDeflectCooldown,
          this.upgrades.orbitShield === 1
            ? 0.65
            : this.getZephyrDeflectInterval(),
        );
      }
      this.syncShieldOrbs();
    } else if (id === 'vitality') {
      this.maxHp += 1;
      this.hp = Math.min(this.maxHp, this.hp + 2);
    }
  }

  public hasSolarRain(): boolean {
    return this.upgrades.fireRate >= 3 && this.upgrades.multiShot >= 2;
  }

  public hasBlazingChakrams(): boolean {
    return this.upgrades.orbitShield >= 2 && this.upgrades.sunstoneNova >= 2;
  }

  public hasBiomeApex(): boolean {
    const [a, b] = BIOME_SIGNATURE_PAIRS[this.biomeConfig.id];
    return this.upgrades[a] >= 2 && this.upgrades[b] >= 2;
  }

  public getEvolutions(): WeaponEvolutions {
    return {
      solarRain: this.hasSolarRain(),
      blazingChakrams: this.hasBlazingChakrams(),
      biomeApex: this.hasBiomeApex(),
    };
  }

  public heal(amount = 1): boolean {
    if (this.hp >= this.maxHp) return false;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    this.triggerPop(1.2);
    return true;
  }

  public triggerSpeedSurge(duration = LOTUS_SPEED_SURGE_DURATION): void {
    this.speedSurgeTimer = Math.max(this.speedSurgeTimer, duration);
    this.triggerPop(1.18);
  }

  public setShrineBonuses(bonuses: ShrineBonuses): void {
    this.shrineBonuses = { ...bonuses };
  }

  /** Gently pulls the player (e.g. Abyssal Kraken vortex) unless currently dashing. */
  public applyExternalPull(dx: number, dz: number): void {
    if (this.dashTimer > 0) return;
    this.position.x += dx;
    this.position.z += dz;
    resolveArenaStaticCollisions(this.position, this.radius);
    const maxR = ARENA_RADIUS - this.radius;
    const distSq =
      this.position.x * this.position.x + this.position.z * this.position.z;
    if (distSq > maxR * maxR) {
      const dist = Math.sqrt(distSq);
      this.position.x = (this.position.x / dist) * maxR;
      this.position.z = (this.position.z / dist) * maxR;
    }
    this.group.position.x = this.position.x;
    this.group.position.z = this.position.z;
  }

  public getMoveSpeed(): number {
    const surgeMult = this.speedSurgeTimer > 0 ? LOTUS_SPEED_SURGE_MULT : 1;
    const masteryMult = 1 + this.realmMasteryStacks * 0.06;
    return (
      PLAYER_BASE_SPEED *
      (1 + this.upgrades.moveSpeed * 0.14) *
      masteryMult *
      this.shrineBonuses.speedAndDashMult *
      surgeMult
    );
  }

  public getFireInterval(
    beaconBoost: boolean,
    feverActive = false,
    zoneFireMult = 1,
  ): number {
    let rateMult =
      (1 + this.upgrades.fireRate * 0.22) *
      (1 + this.realmMasteryStacks * 0.1) *
      zoneFireMult;
    if (feverActive) {
      rateMult *= FEVER_FIRE_MULTIPLIER;
    }
    if (this.relics.has('twinQuiver')) {
      rateMult *= 0.86;
    }
    if (this.dashFireBoostTimer > 0) {
      rateMult *= 1.25;
    }
    const base = PLAYER_BASE_FIRE_INTERVAL / rateMult;
    return beaconBoost ? base / BEACON_FIRE_MULTIPLIER : base;
  }

  public getProjectileCount(): number {
    const relicBonus = this.relics.has('twinQuiver') ? 1 : 0;
    const broadsideBonus =
      this.biomeConfig.attackStyle === 'shipBroadsides'
        ? this.upgrades.waterworldBroadside
        : 0;
    return 1 + this.upgrades.multiShot + relicBonus + broadsideBonus;
  }

  public getPierceCount(): number {
    return this.upgrades.piercing;
  }

  /** Multiplier applied to every source of player damage (Power + Mastery + Relics + Zone). */
  public getDamageMultiplier(zoneDamageMult = 1): number {
    const glassMult = this.relics.has('glassSunstone') ? 1.45 : 1;
    const apexMult = this.hasBiomeApex() ? 1.15 : 1;
    return (
      (1 + this.upgrades.power * POWER_DAMAGE_PER_LEVEL) *
      (1 + this.realmMasteryStacks * MASTERY_DAMAGE_PER_STACK) *
      glassMult *
      apexMult *
      zoneDamageMult
    );
  }

  public getCritChance(): number {
    const relicBonus = this.relics.has('glassSunstone') ? 0.12 : 0;
    return Math.min(
      0.8,
      BASE_CRIT_CHANCE +
        this.upgrades.critChance * CRIT_CHANCE_PER_LEVEL +
        relicBonus +
        this.shrineBonuses.bonusCritChance,
    );
  }

  /** Scales a base hit by the damage multiplier and rolls for a critical strike. */
  public rollDamage(baseDamage: number, zoneDamageMult = 1): DamageRoll {
    const crit = Math.random() < this.getCritChance();
    const damage =
      baseDamage *
      this.getDamageMultiplier(zoneDamageMult) *
      (crit ? CRIT_MULTIPLIER : 1);
    return { damage, crit };
  }

  public getDashCooldown(): number {
    const relicMult = this.relics.has('chronoCompass') ? 0.7 : 1;
    const shrineMult = 1 / Math.max(1, this.shrineBonuses.speedAndDashMult);
    return Math.max(
      DASH_MIN_COOLDOWN * relicMult * shrineMult,
      DASH_BASE_COOLDOWN *
        (1 - this.upgrades.moveSpeed * DASH_COOLDOWN_PER_MOVE_LEVEL) *
        relicMult *
        shrineMult,
    );
  }

  public getDashState(): DashState {
    const cooldown = this.getDashCooldown();
    return {
      ready: this.dashCooldownTimer <= 0 && this.dashTimer <= 0,
      charge: 1 - Math.min(1, this.dashCooldownTimer / cooldown),
      active: this.dashTimer > 0,
    };
  }

  /** True while dash i-frames are active: enemies and shots pass through. */
  public isDashInvulnerable(): boolean {
    return this.dashIFrameTimer > 0;
  }

  public getDashDirection(): { x: number; z: number } {
    return { x: this.dashDirX, z: this.dashDirZ };
  }

  /** Consumes a one-shot flag set on the frame a dash finishes (for Cinder Greaves). */
  public consumeDashArrival(): boolean {
    if (!this.dashArrived) return false;
    this.dashArrived = false;
    return true;
  }

  /**
   * Starts a dash in the input direction (or current facing when idle).
   * Returns false if the dash is still on cooldown.
   */
  public tryDash(input: InputVector): boolean {
    if (this.hp <= 0 || this.dashTimer > 0 || this.dashCooldownTimer > 0) {
      return false;
    }
    const mag = Math.hypot(input.x, input.z);
    if (mag > 0.15) {
      this.dashDirX = input.x / mag;
      this.dashDirZ = input.z / mag;
    } else {
      this.dashDirX = Math.sin(this.facingAngle);
      this.dashDirZ = Math.cos(this.facingAngle);
    }
    this.dashTimer = DASH_DURATION;
    this.dashIFrameTimer = DASH_IFRAME_DURATION;
    this.dashCooldownTimer = this.getDashCooldown();
    this.dashTrailTimer = 0;
    this.dashArrived = false;
    if (this.relics.has('chronoCompass')) {
      this.dashFireBoostTimer = 2.2;
    }
    this.facingAngle = Math.atan2(this.dashDirX, this.dashDirZ);
    this.triggerPop(1.16);
    return true;
  }

  private resetDashState(): void {
    this.dashTimer = 0;
    this.dashCooldownTimer = 0;
    this.dashIFrameTimer = 0;
    this.dashTrailTimer = 0;
    this.dashFireBoostTimer = 0;
    this.dashArrived = false;
  }

  /** Short-lived biome-accent afterimage puff left along the dash path. */
  private spawnDashTrailPuff(): void {
    const mat = new THREE.MeshBasicMaterial({
      color: this.biomeConfig.atmosphere.accentColor,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.dustGeo, mat);
    mesh.position.set(this.position.x, 0.55, this.position.z);
    mesh.scale.set(1.25, 1.9, 1.25);
    this.scene.add(mesh);
    this.dustPuffs.push({
      mesh,
      mat,
      life: 0.3,
      maxLife: 0.3,
      vy: 0.4,
      vx: -this.dashDirX * 1.2,
      vz: -this.dashDirZ * 1.2,
    });
  }

  public getMagnetRadius(): number {
    const relicMult = this.relics.has('stormMagnet') ? 1.75 : 1;
    return 3.9 * (1 + this.upgrades.magnet * 0.45) * relicMult;
  }

  public getMagnetPullSpeed(): number {
    return 12.5 + this.upgrades.magnet * 2.5;
  }

  public triggerMuzzleFlash(): void {
    this.muzzleTimer = 0.085;
    this.attackPulse = 1.0;
    this.rig.triggerAttack?.();
  }

  public triggerPop(scale = 1.18): void {
    this.popScale = Math.max(this.popScale, scale);
  }

  public triggerNovaVisual(radius: number): void {
    this.novaAnimRadius = radius;
    this.novaAnimTimer = 0.42;
    this.novaRing.position.set(this.position.x, 0.09, this.position.z);
    this.novaRing.visible = true;
  }

  private getAegisRechargeDuration(): number {
    return Math.max(4.5, 10.5 - this.upgrades.orbitShield * 1.4);
  }

  private hasAegisDefense(): boolean {
    return (
      this.biomeConfig.defenseStyle === 'frostAegis' ||
      this.biomeConfig.defenseStyle === 'whirlpoolMines'
    );
  }

  /**
   * Returns HUD state for the Tundra Frost Aegis or Waterworld Ironclad Hull shield.
   */
  public getAegisState(): AegisState {
    if (!this.hasAegisDefense()) {
      return { visible: false, ready: false, charge: 0 };
    }
    const duration = this.getAegisRechargeDuration();
    const charge = this.aegisReady
      ? 1
      : THREE.MathUtils.clamp(1 - this.aegisTimer / duration, 0, 1);
    return {
      visible: true,
      ready: this.aegisReady,
      charge,
    };
  }

  /**
   * Attempts to absorb an incoming hit using Tundra's Frost Aegis or Waterworld's
   * Ironclad Hull Plating. When absorbed, sets brief invulnerability, plays a
   * shatter visual ring, and begins recharging.
   */
  public tryAbsorbWithAegis(): AegisAbsorbResult {
    const kind: 'frost' | 'hull' =
      this.biomeConfig.defenseStyle === 'whirlpoolMines' ? 'hull' : 'frost';
    if (
      this.invulnTimer > 0 ||
      this.dashIFrameTimer > 0 ||
      !this.hasAegisDefense() ||
      !this.aegisReady
    ) {
      return { absorbed: false, kind, radius: 0 };
    }

    this.aegisReady = false;
    this.aegisTimer = this.getAegisRechargeDuration();
    this.invulnTimer = 0.7;
    this.triggerPop(1.22);

    const blastRadius = 6.8 + this.upgrades.orbitShield * 0.45;
    this.aegisShatterRadius = blastRadius;
    this.aegisShatterTimer = 0.44;
    this.aegisShatterMat.color.setHex(kind === 'frost' ? 0x7ef2ff : 0xffd56e);
    this.aegisShatterRing.position.set(this.position.x, 0.12, this.position.z);
    this.aegisShatterRing.scale.setScalar(0.6);
    this.aegisShatterRing.visible = true;

    return { absorbed: true, kind, radius: blastRadius };
  }

  private usesOrbitingShields(): boolean {
    const style = this.biomeConfig.defenseStyle;
    return (
      style === 'orbitShield' ||
      style === 'thornVines' ||
      style === 'zephyrDeflect' ||
      style === 'cinderAura'
    );
  }

  private getZephyrDeflectInterval(): number {
    if (this.upgrades.orbitShield <= 0) {
      return 6.2;
    }
    return Math.max(2.6, 5.8 - this.upgrades.orbitShield * 0.7);
  }

  private triggerZephyrPulseVisual(radius: number): void {
    this.zephyrPulseRadius = radius;
    this.zephyrPulseTimer = 0.38;
    this.zephyrPulseRing.position.set(this.position.x, 0.11, this.position.z);
    this.zephyrPulseRing.scale.setScalar(0.6);
    this.zephyrPulseRing.visible = true;
  }

  private getCinderAuraRadius(): number {
    return (
      3.5 +
      this.upgrades.orbitShield * 0.45 +
      (this.hasBlazingChakrams() ? 0.9 : 0)
    );
  }

  private triggerCinderPulseVisual(radius: number): void {
    this.cinderPulseRadius = radius;
    this.cinderPulseTimer = 0.36;
    this.cinderPulseRing.position.set(this.position.x, 0.1, this.position.z);
    this.cinderPulseRing.scale.setScalar(0.6);
    this.cinderPulseRing.visible = true;
  }

  /**
   * Periodic radial Nova pulse adapted to the active biome defense style:
   * - Desert: Sunstone Nova (`kind: 'sun'`)
   * - Tundra: Glacial Ring (`kind: 'frost'`, also fires a free slow pulse every 6.5s once orbitShield >= 1)
   * - Rainforest: Spore Burst (`kind: 'venom'`)
   * - Alpine: Cyclone Pulse (`kind: 'lightning'`)
   * - Volcanic: Caldera Nova (`kind: 'magma'`)
   * - Waterworld: Tidal Surge (`kind: 'naval'`)
   */
  public updateNovaReady(dt: number): NovaPulseResult | null {
    let kind: NovaPulseResult['kind'] = 'sun';
    switch (this.biomeConfig.defenseStyle) {
      case 'frostAegis':
        kind = 'frost';
        break;
      case 'whirlpoolMines':
        kind = 'naval';
        break;
      case 'thornVines':
        kind = 'venom';
        break;
      case 'zephyrDeflect':
        kind = 'lightning';
        break;
      case 'cinderAura':
        kind = 'magma';
        break;
      default:
        kind = 'sun';
        break;
    }

    if (this.upgrades.sunstoneNova > 0) {
      this.novaCooldown -= dt;
      if (this.novaCooldown <= 0) {
        const lvl = this.upgrades.sunstoneNova;
        this.novaCooldown = Math.max(2.6, 5.4 - (lvl - 1) * 0.75);
        const radius = 5.4 + (lvl - 1) * 1.05;
        const damage = 2 + Math.floor(lvl / 2);
        this.triggerNovaVisual(radius);
        return { radius, damage, kind };
      }
      return null;
    }

    // Light free glacial slow pulse in Tundra once Frost Aegis has at least 1 rank
    if (
      this.biomeConfig.defenseStyle === 'frostAegis' &&
      this.upgrades.orbitShield >= 1
    ) {
      this.novaCooldown -= dt;
      if (this.novaCooldown <= 0) {
        this.novaCooldown = 6.5;
        const radius = 4.8 + this.upgrades.orbitShield * 0.4;
        this.triggerNovaVisual(radius);
        return { radius, damage: 1, kind: 'frost' };
      }
    }

    return null;
  }

  /**
   * Alpine Valley Defense: periodically expands a shimmering sky-cyan wind ring
   * around the hero so `engine.ts` can deflect/destroy enemy projectiles and shove
   * swarming foes back. Triggers even at Lv 0 (6.2s) and gets faster & wider with
   * `orbitShield` ranks and Cyclone Ward evolution.
   */
  public updateZephyrDeflect(dt: number): ZephyrDeflectPulse | null {
    if (this.biomeConfig.defenseStyle !== 'zephyrDeflect') {
      return null;
    }

    this.zephyrDeflectCooldown -= dt;
    if (this.zephyrDeflectCooldown > 0) {
      return null;
    }

    const evolved = this.hasBlazingChakrams();
    this.zephyrDeflectCooldown = this.getZephyrDeflectInterval();
    const radius =
      4.6 + this.upgrades.orbitShield * 0.65 + (evolved ? 1.1 : 0);
    const pushForce =
      9.5 + this.upgrades.orbitShield * 1.6 + (evolved ? 2.5 : 0);
    this.triggerZephyrPulseVisual(radius);
    return { radius, pushForce };
  }

  /**
   * Volcanic Eruption Defense: continuous pulsing Scorching Cinder Aura around
   * the hero every 0.95s, scorching nearby enemies and scaling in radius & damage
   * with Obsidian Bulwark ranks and Inferno Crown evolution.
   */
  public updateCinderAura(dt: number): CinderAuraPulse | null {
    if (this.biomeConfig.defenseStyle !== 'cinderAura') {
      return null;
    }

    this.cinderAuraTimer -= dt;
    if (this.cinderAuraTimer > 0) {
      return null;
    }

    this.cinderAuraTimer = 0.95;
    const radius = this.getCinderAuraRadius();
    const damage = this.hasBlazingChakrams() ? 2 : 1;
    this.triggerCinderPulseVisual(radius);
    return { radius, damage };
  }

  /**
   * Waterworld Defense: periodically drops swirling Whirlpool Mines behind the
   * Pirate Ship, gently pulls nearby sea foes toward the vortex, and detonates
   * on contact or expiry.
   */
  /** Drops an immediate bonus Whirlpool Mine behind the hull (Waterworld Riptide Wake). */
  public dropBonusWhirlpoolMine(): void {
    if (this.biomeConfig.defenseStyle !== 'whirlpoolMines') return;
    if (this.whirlpoolMines.length < 7) {
      this.spawnWhirlpoolMine();
    }
  }

  public updateWhirlpoolMines(
    dt: number,
    enemies: Array<{
      x: number;
      z: number;
      vx: number;
      vz: number;
      radius: number;
    }>,
  ): WhirlpoolMineBlast[] {
    if (this.biomeConfig.defenseStyle !== 'whirlpoolMines') {
      return [];
    }

    const blasts: WhirlpoolMineBlast[] = [];
    const minesUnlocked =
      this.upgrades.orbitShield > 0 || this.upgrades.sunstoneNova > 0;

    if (minesUnlocked) {
      this.mineDropCooldown -= dt;
      if (this.mineDropCooldown <= 0 && this.whirlpoolMines.length < 5) {
        this.spawnWhirlpoolMine();
        this.mineDropCooldown = Math.max(
          2.2,
          5.2 - this.upgrades.orbitShield * 0.65,
        );
      }
    }

    const evolved = this.hasBlazingChakrams();
    const blastRadius = evolved ? 5.6 : 4.2;
    const tideMult = 1 + this.upgrades.waterworldTide * 0.25;
    const blastDamage = (evolved ? 4 : 2) * tideMult;
    const pullRadius = evolved ? 5.8 : 4.6;
    const pullRadiusSq = pullRadius * pullRadius;

    for (let i = this.whirlpoolMines.length - 1; i >= 0; i--) {
      const mine = this.whirlpoolMines[i];
      mine.life -= dt;
      mine.bobPhase += dt * 3.8;

      // Swirling turquoise-gold vortex animation
      mine.swirlMesh.rotation.z += dt * (evolved ? 4.4 : 2.9);
      mine.ringMesh.rotation.z -= dt * 1.8;
      mine.coreMesh.rotation.y += dt * 3.5;
      mine.group.position.y = 0.06 + Math.sin(mine.bobPhase) * 0.07;

      const lifeRatio = Math.max(0, mine.life / mine.maxLife);
      const warnPulse =
        mine.life < 1.5 ? 0.55 + Math.sin(mine.bobPhase * 5.0) * 0.45 : 1;
      mine.swirlMat.opacity = (0.58 + (1 - lifeRatio) * 0.25) * warnPulse;
      mine.ringMat.opacity = 0.72 * warnPulse;

      let triggered = mine.life <= 0;
      for (const e of enemies) {
        const dx = mine.x - e.x;
        const dz = mine.z - e.z;
        const distSq = dx * dx + dz * dz;
        const triggerDist = 1.15 + e.radius;
        if (distSq <= triggerDist * triggerDist) {
          triggered = true;
          break;
        }
        if (distSq < pullRadiusSq && distSq > 0.01) {
          const dist = Math.sqrt(distSq);
          const pullStrength = (1 - dist / pullRadius) * (evolved ? 14 : 9.5);
          e.vx += (dx / dist) * pullStrength * dt;
          e.vz += (dz / dist) * pullStrength * dt;
        }
      }

      if (triggered) {
        this.scene.remove(mine.group);
        mine.ringMat.dispose();
        mine.swirlMat.dispose();
        this.whirlpoolMines.splice(i, 1);
        blasts.push({
          x: mine.x,
          z: mine.z,
          radius: blastRadius,
          damage: blastDamage,
        });
      }
    }

    return blasts;
  }

  public setTargetReticle(
    target: { x: number; z: number; radius: number } | null,
    dt: number,
  ): void {
    if (!target) {
      this.targetReticle.visible = false;
      return;
    }
    this.targetReticle.visible = true;
    this.targetReticle.position.x = target.x;
    this.targetReticle.position.z = target.z;
    this.targetReticle.rotation.z += dt * 3.2;
    const s = Math.max(0.9, target.radius * 1.35);
    this.targetReticle.scale.setScalar(s);
  }

  /**
   * Smoothly aims the hero's upper torso / weapon turret toward the locked enemy
   * independently of lower-body stride or ship heading (aim-while-moving).
   */
  public updateAimTarget(
    target: { x: number; z: number } | null,
    dt: number,
  ): void {
    const flashReach = this.biomeConfig.locomotion === 'ship' ? 1.25 : 0.9;
    const flashY = this.biomeConfig.locomotion === 'ship' ? 1.12 : 1.05;

    if (!target) {
      this.hasActiveTarget = false;
      this.currentAimOffset *= Math.exp(-10 * dt);
      this.rig.setAimYawOffset?.(this.currentAimOffset);
      this.muzzleFlash.position.set(0, flashY, flashReach);
      return;
    }

    this.hasActiveTarget = true;
    const dx = target.x - this.position.x;
    const dz = target.z - this.position.z;
    if (dx * dx + dz * dz > 0.001) {
      const desiredAim = Math.atan2(dx, dz);
      this.aimYaw = lerpAngle(this.aimYaw, desiredAim, 1 - Math.exp(-18 * dt));
    }

    const desiredOffset = normalizeAngle(this.aimYaw - this.facingAngle);
    this.currentAimOffset +=
      (desiredOffset - this.currentAimOffset) * (1 - Math.exp(-16 * dt));
    this.rig.setAimYawOffset?.(this.currentAimOffset);

    // Keep muzzle flash aligned with upper-body aim direction
    this.muzzleFlash.position.set(
      Math.sin(this.currentAimOffset) * flashReach,
      flashY,
      Math.cos(this.currentAimOffset) * flashReach,
    );
  }

  public takeDamage(amount = 1): boolean {
    if (this.invulnTimer > 0 || this.dashIFrameTimer > 0 || this.hp <= 0) {
      return false;
    }
    this.hp = Math.max(0, this.hp - amount);
    const crestBonus = this.relics.has('aegisCrest') ? 0.45 : 0;
    this.invulnTimer = PLAYER_INVULN_DURATION + crestBonus;
    this.hitFlashTimer = 0.18;
    this.triggerPop(1.28);
    return true;
  }

  public faceTowards(targetX: number, targetZ: number): void {
    const dx = targetX - this.position.x;
    const dz = targetZ - this.position.z;
    if (dx * dx + dz * dz > 0.001) {
      this.aimYaw = Math.atan2(dx, dz);
    }
  }

  public update(
    input: InputVector,
    dt: number,
    env?: {
      windX: number;
      windZ: number;
      speedMult: number;
      frictionMult: number;
      dashRechargeMult: number;
    },
  ): void {
    if (this.speedSurgeTimer > 0) {
      this.speedSurgeTimer = Math.max(0, this.speedSurgeTimer - dt);
    }
    if (this.dashFireBoostTimer > 0) {
      this.dashFireBoostTimer = Math.max(0, this.dashFireBoostTimer - dt);
    }

    // Recharge Frost Aegis / Ironclad Hull Plating
    if (this.hasAegisDefense() && !this.aegisReady) {
      this.aegisTimer = Math.max(0, this.aegisTimer - dt);
      if (this.aegisTimer <= 0) {
        this.aegisReady = true;
        this.triggerPop(1.12);
      }
    }

    const zoneMult = getHazardZoneSpeedMultiplier(
      this.position.x,
      this.position.z,
    );
    const envSpeed = env ? env.speedMult : 1;
    const envFriction = env ? env.frictionMult : 1;
    const envDashRecharge = env ? env.dashRechargeMult : 1;
    const maxSpeed = this.getMoveSpeed() * zoneMult * envSpeed;
    const inputMag = Math.hypot(input.x, input.z);
    const locomotion = this.biomeConfig.locomotion;

    // Biome-specific locomotion acceleration & deceleration profiles
    let accel = 16.0;
    let decel = 14.0;
    let turnLerp = 15.0;
    if (locomotion === 'skating') {
      accel = 11.0;
      decel = 7.2;
      turnLerp = 12.0;
    } else if (locomotion === 'ship') {
      accel = 9.8;
      decel = 5.4;
      turnLerp = 8.8;
    }
    accel *= envFriction;
    decel *= envFriction;

    if (this.dashCooldownTimer > 0) {
      this.dashCooldownTimer = Math.max(
        0,
        this.dashCooldownTimer - dt * envDashRecharge,
      );
    }
    if (this.dashIFrameTimer > 0) {
      this.dashIFrameTimer = Math.max(0, this.dashIFrameTimer - dt);
    }

    if (this.dashTimer > 0) {
      // Dash burst overrides steering; exit at cruising speed for a crisp stop
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      if (this.dashTimer <= 0) {
        this.dashArrived = true;
      }
      const dashSpeed = this.dashTimer > 0 ? DASH_SPEED : maxSpeed;
      this.vx = this.dashDirX * dashSpeed;
      this.vz = this.dashDirZ * dashSpeed;
      this.dashTrailTimer -= dt;
      if (this.dashTrailTimer <= 0) {
        this.dashTrailTimer = 0.028;
        this.spawnDashTrailPuff();
      }
    } else {
      const desiredVx = input.x * maxSpeed + (env ? env.windX : 0);
      const desiredVz = input.z * maxSpeed + (env ? env.windZ : 0);
      const accelRate = inputMag > 0.05 ? accel : decel;
      const velAlpha = 1 - Math.exp(-accelRate * dt);
      this.vx += (desiredVx - this.vx) * velAlpha;
      this.vz += (desiredVz - this.vz) * velAlpha;
    }

    const actualSpeed = Math.hypot(this.vx, this.vz);
    if (actualSpeed < 0.03 && inputMag <= 0.05) {
      this.vx = 0;
      this.vz = 0;
    }

    this.position.x += this.vx * dt;
    this.position.z += this.vz * dt;

    // Resolve collisions against active biome pillars, walls & props
    resolveArenaStaticCollisions(this.position, this.radius);

    // Clamp inside circular arena
    const maxDist = ARENA_RADIUS - this.radius - 0.15;
    const distSq =
      this.position.x * this.position.x + this.position.z * this.position.z;
    if (distSq > maxDist * maxDist) {
      const dist = Math.sqrt(distSq);
      this.position.x = (this.position.x / dist) * maxDist;
      this.position.z = (this.position.z / dist) * maxDist;
    }

    // Smooth shortest-angle heading + locomotion-tailored roll & pitch
    const prevFacing = this.facingAngle;
    if (actualSpeed > 0.45) {
      const moveAngle = Math.atan2(this.vx, this.vz);
      this.facingAngle = lerpAngle(
        this.facingAngle,
        moveAngle,
        1 - Math.exp(-turnLerp * dt),
      );
    } else if (this.hasActiveTarget && locomotion !== 'ship') {
      // Biped & skating heroes turn toward locked target when standing still
      this.facingAngle = lerpAngle(
        this.facingAngle,
        this.aimYaw,
        1 - Math.exp(-10 * dt),
      );
    }

    const turnRate =
      dt > 0.0001 ? normalizeAngle(this.facingAngle - prevFacing) / dt : 0;
    const speedRatio = Math.min(1, actualSpeed / Math.max(1, maxSpeed));

    let targetRoll: number;
    let targetPitch: number;
    if (locomotion === 'ship') {
      // Pronounced nautical hull heel into rudder turns & gentle bow-lift at cruising speed
      targetRoll = THREE.MathUtils.clamp(
        -turnRate * 0.055 * speedRatio,
        -0.28,
        0.28,
      );
      targetPitch = -speedRatio * 0.085;
    } else if (locomotion === 'skating') {
      targetRoll = THREE.MathUtils.clamp(
        -turnRate * 0.044 * speedRatio,
        -0.24,
        0.24,
      );
      targetPitch = speedRatio * 0.105;
    } else {
      targetRoll = THREE.MathUtils.clamp(
        -turnRate * 0.035 * speedRatio,
        -0.22,
        0.22,
      );
      targetPitch = speedRatio * 0.095;
    }

    this.bankRoll += (targetRoll - this.bankRoll) * (1 - Math.exp(-12 * dt));
    this.stridePitch +=
      (targetPitch - this.stridePitch) * (1 - Math.exp(-10 * dt));

    this.group.position.set(this.position.x, 0, this.position.z);
    this.group.rotation.y = this.facingAngle;
    this.characterPivot.rotation.z = this.bankRoll;
    this.characterPivot.rotation.x = this.stridePitch;

    // Animate active biome hero rig
    this.attackPulse = Math.max(0, this.attackPulse - dt * 5.2);
    this.rig.updateAnim(actualSpeed, dt, this.attackPulse);

    // Smooth scale-pop recovery
    this.popScale += (1 - this.popScale) * Math.min(1, dt * 14);
    this.characterPivot.scale.setScalar(this.popScale);

    // Muzzle flash fade
    if (this.muzzleTimer > 0) {
      this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
      const ratio = this.muzzleTimer / 0.085;
      this.muzzleFlashMat.opacity = ratio * 0.9;
      this.muzzleFlash.scale.setScalar(0.8 + ratio * 0.7);
    } else {
      this.muzzleFlashMat.opacity = 0;
    }

    // Nova ring expansion
    if (this.novaAnimTimer > 0) {
      this.novaAnimTimer = Math.max(0, this.novaAnimTimer - dt);
      const progress = 1 - this.novaAnimTimer / 0.42;
      const currentR = 0.6 + progress * this.novaAnimRadius;
      this.novaRing.scale.setScalar(currentR);
      this.novaRingMat.opacity = (1 - progress) * 0.72;
      if (this.novaAnimTimer <= 0) {
        this.novaRing.visible = false;
      }
    }

    // Aegis shatter shockwave expansion
    if (this.aegisShatterTimer > 0) {
      this.aegisShatterTimer = Math.max(0, this.aegisShatterTimer - dt);
      const progress = 1 - this.aegisShatterTimer / 0.44;
      const currentR = 0.6 + progress * this.aegisShatterRadius;
      this.aegisShatterRing.scale.setScalar(currentR);
      this.aegisShatterMat.opacity = (1 - progress) * 0.85;
      if (this.aegisShatterTimer <= 0) {
        this.aegisShatterRing.visible = false;
      }
    }

    // Alpine Cyclone Deflect Pulse shimmering wind ring expansion
    if (this.zephyrPulseTimer > 0) {
      this.zephyrPulseTimer = Math.max(0, this.zephyrPulseTimer - dt);
      const progress = 1 - this.zephyrPulseTimer / 0.38;
      const currentR = 0.6 + progress * this.zephyrPulseRadius;
      this.zephyrPulseRing.scale.setScalar(currentR);
      this.zephyrPulseRing.rotation.z += dt * 4.5;
      this.zephyrPulseMat.opacity = (1 - progress) * 0.84;
      if (this.zephyrPulseTimer <= 0) {
        this.zephyrPulseRing.visible = false;
      }
    }

    // Volcanic Scorching Cinder Aura ember pulse ring expansion
    if (this.cinderPulseTimer > 0) {
      this.cinderPulseTimer = Math.max(0, this.cinderPulseTimer - dt);
      const progress = 1 - this.cinderPulseTimer / 0.36;
      const currentR = 0.6 + progress * this.cinderPulseRadius;
      this.cinderPulseRing.scale.setScalar(currentR);
      this.cinderPulseRing.rotation.z -= dt * 3.2;
      this.cinderPulseMat.opacity = (1 - progress) * 0.78;
      if (this.cinderPulseTimer <= 0) {
        this.cinderPulseRing.visible = false;
      }
    }

    // Hit flash & invulnerability blink
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      if (!this.wasFlashing) {
        this.rig.setHitFlash(true);
        this.wasFlashing = true;
      }
    } else if (this.wasFlashing) {
      this.rig.setHitFlash(false);
      this.wasFlashing = false;
    }

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      this.characterPivot.visible = Math.floor(this.invulnTimer * 18) % 2 === 0;
    } else {
      this.characterPivot.visible = true;
    }

    // Update active biome defense visuals
    this.updateDefenseVisuals(dt);

    // Biome-tailored locomotion trail particles (sand dust / frost puffs / sea-foam wake / volcanic sparks)
    this.updateLocomotionPuffs(actualSpeed, dt);
  }

  public getShieldOrbPositions(): ShieldOrbPosition[] {
    if (!this.usesOrbitingShields()) {
      return [];
    }
    const count = this.shieldOrbs.length;
    if (count === 0) return [];
    const evolved = this.hasBlazingChakrams();
    const orbitR = evolved ? 2.5 : this.baseShieldOrbitRadius;
    const hitR = evolved ? 0.56 : this.baseShieldOrbRadius;
    const dmg = evolved ? 2 : 1;
    const appliesVenom = this.biomeConfig.defenseStyle === 'thornVines';

    const result: ShieldOrbPosition[] = [];
    for (let i = 0; i < count; i++) {
      const a = this.shieldAngle + (i / count) * Math.PI * 2;
      result.push({
        x: this.position.x + Math.cos(a) * orbitR,
        z: this.position.z + Math.sin(a) * orbitR,
        radius: hitR,
        damage: dmg,
        appliesVenom,
      });
    }
    return result;
  }

  public dispose(): void {
    this.characterPivot.remove(this.rig.root);
    this.rig.dispose();
    this.clearDustPuffs();
    this.clearWhirlpoolMines();

    this.scene.remove(this.group);
    this.scene.remove(this.novaRing);
    this.scene.remove(this.aegisShatterRing);
    this.scene.remove(this.zephyrPulseRing);
    this.scene.remove(this.cinderPulseRing);
    this.scene.remove(this.targetReticle);

    this.muzzleFlash.geometry.dispose();
    this.muzzleFlashMat.dispose();
    this.baseRing.geometry.dispose();
    this.baseRingMat.dispose();
    this.rangeRing.geometry.dispose();
    this.rangeRingMat.dispose();
    this.targetReticle.geometry.dispose();
    this.targetReticleMat.dispose();

    this.shieldGeo.dispose();
    this.shieldMat.dispose();
    this.chakramGeo.dispose();
    this.chakramMat.dispose();
    this.chakramGlowMat.dispose();

    this.vineRingGeo.dispose();
    this.vineThornGeo.dispose();
    this.vineMat.dispose();
    this.vineThornMat.dispose();
    this.vineGlowMat.dispose();

    this.zephyrRingGeo.dispose();
    this.zephyrInnerGeo.dispose();
    this.zephyrMat.dispose();
    this.zephyrGoldMat.dispose();
    this.zephyrGlowMat.dispose();
    this.zephyrAuraRing.geometry.dispose();
    this.zephyrAuraMat.dispose();
    this.zephyrBandMesh.geometry.dispose();
    this.zephyrBandMat.dispose();
    this.zephyrPulseRing.geometry.dispose();
    this.zephyrPulseMat.dispose();

    this.obsidianPlateGeo.dispose();
    this.obsidianTrimGeo.dispose();
    this.obsidianMat.dispose();
    this.cinderEmberMat.dispose();
    this.cinderGlowMat.dispose();
    this.cinderAuraDisc.geometry.dispose();
    this.cinderAuraDiscMat.dispose();
    this.cinderAuraRing.geometry.dispose();
    this.cinderAuraRingMat.dispose();
    this.cinderPulseRing.geometry.dispose();
    this.cinderPulseMat.dispose();

    this.frostDomeMesh.geometry.dispose();
    this.frostDomeMat.dispose();
    this.frostWireMesh.geometry.dispose();
    this.frostWireMat.dispose();
    this.frostChargeRing.geometry.dispose();
    this.frostChargeRingMat.dispose();

    this.hullRingMesh.geometry.dispose();
    this.hullRingMat.dispose();
    this.hullInnerBand.geometry.dispose();
    this.hullInnerBandMat.dispose();

    this.mineSwirlGeo.dispose();
    this.mineRingGeo.dispose();
    this.mineCoreGeo.dispose();
    this.mineCoreMat.dispose();

    this.aegisShatterRing.geometry.dispose();
    this.aegisShatterMat.dispose();
    this.novaRing.geometry.dispose();
    this.novaRingMat.dispose();
    this.dustGeo.dispose();
  }

  private updateDefenseVisuals(dt: number): void {
    this.defenseAnimPhase += dt * 2.4;

    if (this.usesOrbitingShields()) {
      const style = this.biomeConfig.defenseStyle;
      const evolved = this.hasBlazingChakrams();
      const orbitSpeed =
        style === 'zephyrDeflect'
          ? evolved
            ? 5.6
            : 3.9
          : evolved
            ? 4.8
            : 3.2;
      this.shieldAngle += dt * orbitSpeed;
      this.shieldGroup.rotation.y = this.shieldAngle - this.facingAngle;
      for (const orb of this.shieldOrbs) {
        if (
          evolved ||
          style === 'thornVines' ||
          style === 'zephyrDeflect' ||
          style === 'cinderAura'
        ) {
          orb.rotation.y += dt * (evolved ? 9.5 : 5.2);
          if (style === 'zephyrDeflect') {
            orb.rotation.z = Math.sin(this.defenseAnimPhase * 1.6) * 0.24;
          }
        } else {
          orb.rotation.y += dt * 3.5;
          orb.rotation.x += dt * 2.1;
        }
      }

      if (style === 'zephyrDeflect') {
        const interval = this.getZephyrDeflectInterval();
        const charge = THREE.MathUtils.clamp(
          1 - this.zephyrDeflectCooldown / interval,
          0,
          1,
        );
        this.zephyrAuraRing.rotation.z += dt * (1.8 + charge * 2.6);
        const s =
          0.86 + charge * 0.24 + Math.sin(this.defenseAnimPhase * 2.2) * 0.04;
        this.zephyrAuraRing.scale.setScalar(s);
        this.zephyrAuraMat.opacity = 0.22 + charge * 0.34;
        this.zephyrBandMesh.rotation.z -= dt * (2.2 + charge * 1.8);
        this.zephyrBandMat.opacity = 0.26 + charge * 0.32;
      } else if (style === 'cinderAura') {
        const auraR = this.getCinderAuraRadius();
        const pulse = 1 + Math.sin(this.defenseAnimPhase * 2.8) * 0.045;
        this.cinderAuraDisc.scale.setScalar(auraR * pulse);
        this.cinderAuraDisc.rotation.z -= dt * 1.45;
        this.cinderAuraDiscMat.opacity =
          (evolved ? 0.42 : 0.28) +
          Math.sin(this.defenseAnimPhase * 3.1) * 0.08;
        this.cinderAuraRing.scale.setScalar(auraR * (0.98 + pulse * 0.02));
        this.cinderAuraRing.rotation.z += dt * 1.9;
        this.cinderAuraRingMat.opacity =
          (evolved ? 0.68 : 0.48) +
          Math.cos(this.defenseAnimPhase * 2.6) * 0.1;
      }
      return;
    }

    if (this.biomeConfig.defenseStyle === 'frostAegis') {
      const state = this.getAegisState();
      this.frostDomeMesh.visible = state.ready;
      this.frostWireMesh.visible = state.ready;
      if (state.ready) {
        const pulse = 1 + Math.sin(this.defenseAnimPhase * 1.4) * 0.03;
        this.frostDomeMesh.scale.setScalar(pulse);
        this.frostWireMesh.scale.setScalar(pulse);
        this.frostDomeMesh.rotation.y += dt * 0.55;
        this.frostWireMesh.rotation.y -= dt * 0.4;
        this.frostDomeMat.opacity =
          0.19 + Math.sin(this.defenseAnimPhase * 2.1) * 0.05;
        this.frostChargeRing.scale.setScalar(1.0);
        this.frostChargeRingMat.opacity = 0.52;
      } else {
        this.frostChargeRing.scale.setScalar(0.35 + state.charge * 0.65);
        this.frostChargeRingMat.opacity = 0.16 + state.charge * 0.28;
      }
      return;
    }

    if (this.biomeConfig.defenseStyle === 'whirlpoolMines') {
      const state = this.getAegisState();
      this.hullRingMesh.visible = state.ready;
      if (state.ready) {
        const pulse = 1 + Math.sin(this.defenseAnimPhase * 1.6) * 0.025;
        this.hullRingMesh.scale.set(0.84 * pulse, 1.32 * pulse, 1);
        this.hullRingMat.opacity =
          0.56 + Math.sin(this.defenseAnimPhase * 2.2) * 0.12;
        this.hullInnerBand.scale.set(0.84, 1.32, 1);
        this.hullInnerBandMat.opacity = 0.34;
      } else {
        const s = 0.45 + state.charge * 0.55;
        this.hullInnerBand.scale.set(0.84 * s, 1.32 * s, 1);
        this.hullInnerBandMat.opacity = 0.12 + state.charge * 0.18;
      }
    }
  }

  private updateLocomotionPuffs(actualSpeed: number, dt: number): void {
    const locomotion = this.biomeConfig.locomotion;
    const minSpeed = locomotion === 'ship' ? 1.4 : 2.2;

    if (actualSpeed > minSpeed) {
      this.dustSpawnTimer -= dt;
      if (this.dustSpawnTimer <= 0) {
        if (locomotion === 'ship') {
          this.dustSpawnTimer = this.speedSurgeTimer > 0 ? 0.055 : 0.08;
          const backX = -Math.sin(this.facingAngle);
          const backZ = -Math.cos(this.facingAngle);
          const rightX = Math.cos(this.facingAngle);
          const rightZ = -Math.sin(this.facingAngle);

          // Twin port & starboard white-turquoise foamy wake puffs trailing off stern
          for (const side of [-1, 1]) {
            const mat = new THREE.MeshBasicMaterial({
              color:
                this.speedSurgeTimer > 0
                  ? 0x9efce8
                  : side > 0
                    ? 0xe8fcff
                    : 0x82ede2,
              transparent: true,
              opacity: 0.58,
              depthWrite: false,
            });
            const mesh = new THREE.Mesh(this.dustGeo, mat);
            mesh.position.set(
              this.position.x +
                backX * 1.18 +
                rightX * side * (0.42 + Math.random() * 0.16),
              0.09,
              this.position.z +
                backZ * 1.18 +
                rightZ * side * (0.42 + Math.random() * 0.16),
            );
            mesh.scale.set(0.85, 0.35, 0.85);
            this.scene.add(mesh);
            this.dustPuffs.push({
              mesh,
              mat,
              life: 0.52,
              maxLife: 0.52,
              vy: 0.18 + Math.random() * 0.14,
              vx: rightX * side * 0.75 + backX * 0.55,
              vz: rightZ * side * 0.75 + backZ * 0.55,
            });
          }
        } else if (locomotion === 'skating') {
          this.dustSpawnTimer = this.speedSurgeTimer > 0 ? 0.07 : 0.11;
          const mat = new THREE.MeshBasicMaterial({
            color:
              this.speedSurgeTimer > 0
                ? 0x7ef8d6
                : Math.random() > 0.45
                  ? 0xdff8ff
                  : 0x9beeff,
            transparent: true,
            opacity: 0.58,
            depthWrite: false,
          });
          const mesh = new THREE.Mesh(this.dustGeo, mat);
          mesh.position.set(
            this.position.x + (Math.random() - 0.5) * 0.38,
            0.14,
            this.position.z + (Math.random() - 0.5) * 0.38,
          );
          mesh.scale.setScalar(0.6);
          this.scene.add(mesh);
          this.dustPuffs.push({
            mesh,
            mat,
            life: 0.4,
            maxLife: 0.4,
            vy: 0.95 + Math.random() * 0.45,
            vx: -this.vx * 0.08,
            vz: -this.vz * 0.08,
          });
        } else {
          this.dustSpawnTimer = this.speedSurgeTimer > 0 ? 0.08 : 0.13;
          let dustColor: number;
          if (this.speedSurgeTimer > 0) {
            dustColor =
              this.biomeConfig.id === 'alpine'
                ? 0x9ce8ff
                : this.biomeConfig.id === 'rainforest'
                  ? 0x7eff9e
                  : this.biomeConfig.id === 'volcanic'
                    ? 0xffc864
                    : 0x8ef2cf;
          } else if (this.biomeConfig.id === 'rainforest') {
            dustColor = Math.random() > 0.42 ? 0x62d884 : 0xd8c46a;
          } else if (this.biomeConfig.id === 'alpine') {
            dustColor = Math.random() > 0.45 ? 0xeef6ff : 0x9ad4ff;
          } else if (this.biomeConfig.id === 'volcanic') {
            dustColor = Math.random() > 0.38 ? 0xff7b33 : 0x5c4743;
          } else {
            dustColor = 0xf4d2a0;
          }
          const mat = new THREE.MeshBasicMaterial({
            color: dustColor,
            transparent: true,
            opacity: 0.55,
            depthWrite: false,
          });
          const mesh = new THREE.Mesh(this.dustGeo, mat);
          mesh.position.set(
            this.position.x + (Math.random() - 0.5) * 0.36,
            0.16,
            this.position.z + (Math.random() - 0.5) * 0.36,
          );
          mesh.scale.setScalar(0.65);
          this.scene.add(mesh);
          this.dustPuffs.push({
            mesh,
            mat,
            life: 0.42,
            maxLife: 0.42,
            vy: 0.85 + Math.random() * 0.45,
            vx: 0,
            vz: 0,
          });
        }
      }
    }

    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const puff = this.dustPuffs[i];
      puff.life -= dt;
      if (puff.life <= 0) {
        this.scene.remove(puff.mesh);
        puff.mat.dispose();
        this.dustPuffs.splice(i, 1);
        continue;
      }
      const progress = 1 - puff.life / puff.maxLife;
      puff.mesh.position.x += puff.vx * dt;
      puff.mesh.position.y += puff.vy * dt;
      puff.mesh.position.z += puff.vz * dt;
      if (locomotion === 'ship') {
        const s = 0.85 + progress * 1.95;
        puff.mesh.scale.set(s, 0.32, s);
      } else {
        puff.mesh.scale.setScalar(0.65 + progress * 1.45);
      }
      puff.mat.opacity = (1 - progress) * 0.52;
    }
  }

  private spawnWhirlpoolMine(): void {
    const backX = -Math.sin(this.facingAngle);
    const backZ = -Math.cos(this.facingAngle);
    let mx = this.position.x + backX * 1.45;
    let mz = this.position.z + backZ * 1.45;
    const dist = Math.hypot(mx, mz);
    if (dist > ARENA_RADIUS - 2.0) {
      mx = (mx / dist) * (ARENA_RADIUS - 2.0);
      mz = (mz / dist) * (ARENA_RADIUS - 2.0);
    }

    const group = new THREE.Group();
    group.position.set(mx, 0.06, mz);

    const swirlMat = new THREE.MeshBasicMaterial({
      map: getRuneCircleTexture(),
      color: 0x38e8d8,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const swirlMesh = new THREE.Mesh(this.mineSwirlGeo, swirlMat);
    swirlMesh.rotation.x = -Math.PI / 2;

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd572,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this.mineRingGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.02;

    const coreMesh = new THREE.Mesh(this.mineCoreGeo, this.mineCoreMat);
    coreMesh.position.y = 0.24;
    coreMesh.castShadow = true;

    group.add(swirlMesh, ringMesh, coreMesh);
    this.scene.add(group);

    this.whirlpoolMines.push({
      group,
      ringMesh,
      ringMat,
      swirlMesh,
      swirlMat,
      coreMesh,
      x: mx,
      z: mz,
      life: 8.0,
      maxLife: 8.0,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  private clearDustPuffs(): void {
    for (const puff of this.dustPuffs) {
      this.scene.remove(puff.mesh);
      puff.mat.dispose();
    }
    this.dustPuffs.length = 0;
  }

  private clearWhirlpoolMines(): void {
    for (const mine of this.whirlpoolMines) {
      this.scene.remove(mine.group);
      mine.ringMat.dispose();
      mine.swirlMat.dispose();
    }
    this.whirlpoolMines.length = 0;
  }

  private buildShieldOrbVisual(
    style: DefenseStyle,
    evolved: boolean,
  ): THREE.Object3D {
    if (style === 'thornVines') {
      const vineGroup = new THREE.Group();
      const ring = new THREE.Mesh(
        evolved ? this.chakramGeo : this.vineRingGeo,
        this.vineMat,
      );
      ring.rotation.x = Math.PI / 2;
      ring.castShadow = true;
      vineGroup.add(ring);

      const thornCount = evolved ? 6 : 4;
      const thornDist = evolved ? 0.5 : 0.4;
      for (let k = 0; k < thornCount; k++) {
        const angle = (k / thornCount) * Math.PI * 2;
        const thorn = new THREE.Mesh(this.vineThornGeo, this.vineThornMat);
        thorn.position.set(
          Math.cos(angle) * thornDist,
          0,
          Math.sin(angle) * thornDist,
        );
        thorn.rotation.set(0, -angle, -Math.PI / 2);
        if (evolved) {
          thorn.scale.setScalar(1.22);
        }
        vineGroup.add(thorn);
      }

      if (evolved) {
        const core = new THREE.Mesh(this.shieldGeo, this.vineThornMat);
        core.scale.setScalar(0.54);
        vineGroup.add(core);
      }

      const halo = new THREE.Sprite(this.vineGlowMat);
      halo.scale.setScalar(evolved ? 1.65 : 1.18);
      vineGroup.add(halo);
      return vineGroup;
    }

    if (style === 'zephyrDeflect') {
      const zephyrGroup = new THREE.Group();
      const outerRing = new THREE.Mesh(
        evolved ? this.chakramGeo : this.zephyrRingGeo,
        this.zephyrMat,
      );
      outerRing.rotation.x = Math.PI / 2;
      outerRing.castShadow = true;
      zephyrGroup.add(outerRing);

      const innerHoop = new THREE.Mesh(
        evolved ? this.zephyrRingGeo : this.zephyrInnerGeo,
        this.zephyrGoldMat,
      );
      innerHoop.rotation.set(Math.PI * 0.34, 0, evolved ? Math.PI * 0.18 : 0);
      zephyrGroup.add(innerHoop);

      if (evolved) {
        const core = new THREE.Mesh(this.shieldGeo, this.zephyrGoldMat);
        core.scale.setScalar(0.48);
        zephyrGroup.add(core);
      }

      const halo = new THREE.Sprite(this.zephyrGlowMat);
      halo.scale.setScalar(evolved ? 1.65 : 1.22);
      zephyrGroup.add(halo);
      return zephyrGroup;
    }

    if (style === 'cinderAura') {
      const cinderGroup = new THREE.Group();
      if (evolved) {
        const ring = new THREE.Mesh(this.chakramGeo, this.cinderEmberMat);
        ring.rotation.x = Math.PI / 2;
        ring.castShadow = true;
        cinderGroup.add(ring);

        const plateA = new THREE.Mesh(this.obsidianPlateGeo, this.obsidianMat);
        plateA.castShadow = true;
        const plateB = new THREE.Mesh(this.obsidianPlateGeo, this.obsidianMat);
        plateB.rotation.y = Math.PI / 2;
        plateB.castShadow = true;
        const core = new THREE.Mesh(this.shieldGeo, this.cinderEmberMat);
        core.scale.setScalar(0.52);
        cinderGroup.add(plateA, plateB, core);
      } else {
        const plate = new THREE.Mesh(this.obsidianPlateGeo, this.obsidianMat);
        plate.castShadow = true;
        const emberCore = new THREE.Mesh(
          this.obsidianTrimGeo,
          this.cinderEmberMat,
        );
        emberCore.scale.setScalar(0.68);
        cinderGroup.add(plate, emberCore);
      }

      const halo = new THREE.Sprite(this.cinderGlowMat);
      halo.scale.setScalar(evolved ? 1.7 : 1.24);
      cinderGroup.add(halo);
      return cinderGroup;
    }

    if (evolved) {
      const chakramGroup = new THREE.Group();
      const ring = new THREE.Mesh(this.chakramGeo, this.chakramMat);
      ring.rotation.x = Math.PI / 2;
      ring.castShadow = true;
      const core = new THREE.Mesh(this.shieldGeo, this.shieldMat);
      core.scale.setScalar(0.55);
      const halo = new THREE.Sprite(this.chakramGlowMat);
      halo.scale.set(1.55, 1.55, 1);
      chakramGroup.add(ring, core, halo);
      return chakramGroup;
    }

    const orb = new THREE.Mesh(this.shieldGeo, this.shieldMat);
    orb.castShadow = true;
    return orb;
  }

  private syncShieldOrbs(): void {
    if (!this.usesOrbitingShields()) {
      for (const orb of this.shieldOrbs) {
        this.shieldGroup.remove(orb);
      }
      this.shieldOrbs.length = 0;
      this.shieldGroup.visible = false;
      return;
    }

    this.shieldGroup.visible = true;
    const style = this.biomeConfig.defenseStyle;
    const desired = this.upgrades.orbitShield;
    const evolved = this.hasBlazingChakrams();

    // If evolution state or defense style changed, rebuild meshes cleanly
    if (
      evolved !== this.chakramsEvolvedVisual ||
      style !== this.shieldVisualStyle
    ) {
      for (const orb of this.shieldOrbs) {
        this.shieldGroup.remove(orb);
      }
      this.shieldOrbs.length = 0;
      this.chakramsEvolvedVisual = evolved;
      this.shieldVisualStyle = style;
    }

    while (this.shieldOrbs.length > desired) {
      const orb = this.shieldOrbs.pop();
      if (orb) this.shieldGroup.remove(orb);
    }
    while (this.shieldOrbs.length < desired) {
      const orbVisual = this.buildShieldOrbVisual(style, evolved);
      this.shieldGroup.add(orbVisual);
      this.shieldOrbs.push(orbVisual);
    }

    const orbitR = evolved ? 2.5 : this.baseShieldOrbitRadius;
    const count = this.shieldOrbs.length;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.shieldOrbs[i].position.set(
        Math.cos(a) * orbitR,
        0.85,
        Math.sin(a) * orbitR,
      );
    }
  }
}
