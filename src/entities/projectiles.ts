import * as THREE from 'three';
import { intersectsArenaStatics } from '../game/collision';
import { ARENA_RADIUS } from '../game/constants';
import { getGlowSpriteTexture } from '../game/textures';
import type { AttackStyle } from '../game/types';

export interface Projectile {
  group: THREE.Group;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  damage: number;
  life: number;
  pierceLeft: number;
  hitEnemyIds: Set<number>;
  style: AttackStyle;
  splashRadius: number;
  appliesChill: boolean;
  shatterOnKill: boolean;
  ricochetLeft: number;
  appliesVenom: boolean;
  chainLightningCount: number;
  leavesLavaPool: boolean;
  spinMesh?: THREE.Object3D;
}

interface ActiveLightningArc {
  line: THREE.Line;
  geometry: THREE.BufferGeometry;
  material: THREE.LineBasicMaterial;
  secondaryLine: THREE.Line;
  secondaryGeometry: THREE.BufferGeometry;
  secondaryMaterial: THREE.LineBasicMaterial;
  life: number;
  maxLife: number;
}

interface ActiveLavaPool {
  group: THREE.Group;
  outerMat: THREE.MeshBasicMaterial;
  innerMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  innerMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  x: number;
  z: number;
  radius: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  phase: number;
}

export interface FireBiomeVolleyOptions {
  style: AttackStyle;
  originX: number;
  originZ: number;
  targetX: number;
  targetZ: number;
  facingAngle: number;
  count: number;
  pierceCount: number;
  evolved: boolean;
  nearbyEnemies?: Array<{ x: number; z: number }>;
  bonusRicochets?: number;
  bonusChainTargets?: number;
  bonusSplashScale?: number;
}

const LIGHTNING_ARC_DURATION = 0.18;
const LIGHTNING_ARC_VERTICES = 6;
const CHAKRAM_SPIN_SPEED = 16.5;
const MAX_ACTIVE_LAVA_POOLS = 8;
const LAVA_POOL_TICK_INTERVAL = 0.55;

/**
 * Manages biome-specific hero projectiles using shared per-style geometries & materials:
 *  - Desert (`sunArrows`): Golden Sun-Arrows & Solar Rain blazing volleys
 *  - Tundra (`frostLances`): High-velocity crystalline Frost Lances & radial ice splinters
 *  - Rainforest (`ricochetChakrams`): Spinning emerald-gold Thorn Chakrams with Venom & ricochets
 *  - Alpine (`chainLightning`): Blazing sky-gold Storm Spears with 3D Chain Lightning arcs
 *  - Volcanic (`magmaSplash`): Explosive molten Magma Orbs leaving scorching Lava Pools
 *  - Waterworld (`shipBroadsides`): Port/Starboard naval broadside cannonballs + Swivel Bow-Chaser
 */
export class ProjectileManager {
  public readonly projectiles: Projectile[] = [];

  private readonly scene: THREE.Scene;
  private readonly lightningArcs: ActiveLightningArc[] = [];
  private readonly lavaPools: ActiveLavaPool[] = [];

  // Sun-Arrow shared geometries & materials (Desert)
  private readonly shaftGeo: THREE.CylinderGeometry;
  private readonly tipGeo: THREE.ConeGeometry;
  private readonly fletchGeo: THREE.ConeGeometry;
  private readonly trailGeo: THREE.ConeGeometry;
  private readonly shaftMat: THREE.MeshStandardMaterial;
  private readonly tipMat: THREE.MeshStandardMaterial;
  private readonly fletchMat: THREE.MeshStandardMaterial;
  private readonly trailMat: THREE.MeshBasicMaterial;
  private readonly glowMat: THREE.SpriteMaterial;
  private readonly solarTrailMat: THREE.MeshBasicMaterial;
  private readonly solarGlowMat: THREE.SpriteMaterial;

  // Frost Lance & Splinter shared geometries & materials (Tundra)
  private readonly lanceShaftGeo: THREE.CylinderGeometry;
  private readonly lanceTipGeo: THREE.ConeGeometry;
  private readonly lanceCollarGeo: THREE.OctahedronGeometry;
  private readonly lanceTrailGeo: THREE.ConeGeometry;
  private readonly splinterGeo: THREE.OctahedronGeometry;
  private readonly splinterTrailGeo: THREE.ConeGeometry;
  private readonly frostCoreMat: THREE.MeshStandardMaterial;
  private readonly frostCrystalMat: THREE.MeshStandardMaterial;
  private readonly frostTrailMat: THREE.MeshBasicMaterial;
  private readonly frostEvolvedTrailMat: THREE.MeshBasicMaterial;
  private readonly frostGlowMat: THREE.SpriteMaterial;
  private readonly frostEvolvedGlowMat: THREE.SpriteMaterial;

  // Naval Broadside Cannonball shared geometries & materials (Waterworld)
  private readonly cannonBallGeo: THREE.SphereGeometry;
  private readonly cannonBandGeo: THREE.TorusGeometry;
  private readonly cannonTrailGeo: THREE.ConeGeometry;
  private readonly cannonIronMat: THREE.MeshStandardMaterial;
  private readonly cannonEvolvedIronMat: THREE.MeshStandardMaterial;
  private readonly cannonBronzeMat: THREE.MeshStandardMaterial;
  private readonly cannonTrailMat: THREE.MeshBasicMaterial;
  private readonly cannonEvolvedTrailMat: THREE.MeshBasicMaterial;
  private readonly cannonGlowMat: THREE.SpriteMaterial;
  private readonly cannonEvolvedGlowMat: THREE.SpriteMaterial;

  // Thorn Chakram shared geometries & materials (Rainforest)
  private readonly chakramRingGeo: THREE.TorusGeometry;
  private readonly chakramInnerRingGeo: THREE.TorusGeometry;
  private readonly chakramThornGeo: THREE.ConeGeometry;
  private readonly chakramCoreGeo: THREE.OctahedronGeometry;
  private readonly chakramTrailGeo: THREE.ConeGeometry;
  private readonly chakramBladeMat: THREE.MeshStandardMaterial;
  private readonly chakramGoldMat: THREE.MeshStandardMaterial;
  private readonly chakramVenomCoreMat: THREE.MeshStandardMaterial;
  private readonly chakramEvolvedCoreMat: THREE.MeshStandardMaterial;
  private readonly chakramTrailMat: THREE.MeshBasicMaterial;
  private readonly chakramEvolvedTrailMat: THREE.MeshBasicMaterial;
  private readonly chakramGlowMat: THREE.SpriteMaterial;
  private readonly chakramEvolvedGlowMat: THREE.SpriteMaterial;

  // Storm Spear shared geometries & materials (Alpine)
  private readonly stormShaftGeo: THREE.CylinderGeometry;
  private readonly stormTipGeo: THREE.ConeGeometry;
  private readonly stormCollarGeo: THREE.TorusGeometry;
  private readonly stormFinGeo: THREE.OctahedronGeometry;
  private readonly stormTrailGeo: THREE.ConeGeometry;
  private readonly stormCoreMat: THREE.MeshStandardMaterial;
  private readonly stormGoldMat: THREE.MeshStandardMaterial;
  private readonly stormTrailMat: THREE.MeshBasicMaterial;
  private readonly stormEvolvedTrailMat: THREE.MeshBasicMaterial;
  private readonly stormGlowMat: THREE.SpriteMaterial;
  private readonly stormEvolvedGlowMat: THREE.SpriteMaterial;

  // Magma Orb & Scorching Lava Pool shared geometries & materials (Volcanic)
  private readonly magmaCoreGeo: THREE.DodecahedronGeometry;
  private readonly magmaRingGeo: THREE.TorusGeometry;
  private readonly magmaTrailGeo: THREE.ConeGeometry;
  private readonly lavaPoolDiscGeo: THREE.CircleGeometry;
  private readonly lavaPoolInnerGeo: THREE.CircleGeometry;
  private readonly lavaPoolRingGeo: THREE.RingGeometry;
  private readonly magmaCoreMat: THREE.MeshStandardMaterial;
  private readonly magmaEvolvedCoreMat: THREE.MeshStandardMaterial;
  private readonly magmaCrustMat: THREE.MeshStandardMaterial;
  private readonly magmaTrailMat: THREE.MeshBasicMaterial;
  private readonly magmaEvolvedTrailMat: THREE.MeshBasicMaterial;
  private readonly magmaGlowMat: THREE.SpriteMaterial;
  private readonly magmaEvolvedGlowMat: THREE.SpriteMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const glowTex = getGlowSpriteTexture();

    // 1. Desert Sun-Arrows
    this.shaftGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.96, 6);
    this.tipGeo = new THREE.ConeGeometry(0.11, 0.34, 5);
    this.fletchGeo = new THREE.ConeGeometry(0.085, 0.22, 4);
    this.trailGeo = new THREE.ConeGeometry(0.145, 1.95, 6);

    this.shaftMat = new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: 0xffd570,
      emissiveIntensity: 1.15,
      roughness: 0.2,
    });
    this.tipMat = new THREE.MeshStandardMaterial({
      color: 0xfff6d4,
      emissive: 0xffc652,
      emissiveIntensity: 1.35,
      roughness: 0.18,
      metalness: 0.2,
    });
    this.fletchMat = new THREE.MeshStandardMaterial({
      color: 0xffd778,
      emissive: 0xffa842,
      emissiveIntensity: 0.95,
      roughness: 0.35,
    });
    this.trailMat = new THREE.MeshBasicMaterial({
      color: 0xffdf82,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffda78,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.solarTrailMat = new THREE.MeshBasicMaterial({
      color: 0xff7b42,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.solarGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff8c42,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // 2. Tundra Frost Lances & Ice Splinters
    this.lanceShaftGeo = new THREE.CylinderGeometry(0.052, 0.024, 1.12, 6);
    this.lanceTipGeo = new THREE.ConeGeometry(0.125, 0.42, 6);
    this.lanceCollarGeo = new THREE.OctahedronGeometry(0.13, 0);
    this.lanceTrailGeo = new THREE.ConeGeometry(0.16, 2.05, 6);
    this.splinterGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.splinterTrailGeo = new THREE.ConeGeometry(0.095, 0.9, 5);

    this.frostCoreMat = new THREE.MeshStandardMaterial({
      color: 0xf0fdff,
      emissive: 0x8af4ff,
      emissiveIntensity: 1.3,
      roughness: 0.14,
      metalness: 0.18,
    });
    this.frostCrystalMat = new THREE.MeshStandardMaterial({
      color: 0x9cf3ff,
      emissive: 0x32d4f5,
      emissiveIntensity: 1.05,
      roughness: 0.16,
      metalness: 0.25,
    });
    this.frostTrailMat = new THREE.MeshBasicMaterial({
      color: 0x70ecff,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.frostEvolvedTrailMat = new THREE.MeshBasicMaterial({
      color: 0x9cfffa,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.frostGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x6beeff,
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.frostEvolvedGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xb2ffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // 3. Waterworld Naval Broadside Cannonballs
    this.cannonBallGeo = new THREE.SphereGeometry(0.28, 10, 10);
    this.cannonBandGeo = new THREE.TorusGeometry(0.26, 0.045, 6, 12);
    this.cannonTrailGeo = new THREE.ConeGeometry(0.22, 1.75, 7);

    this.cannonIronMat = new THREE.MeshStandardMaterial({
      color: 0x3b3532,
      emissive: 0xb8511c,
      emissiveIntensity: 0.62,
      roughness: 0.34,
      metalness: 0.78,
    });
    this.cannonEvolvedIronMat = new THREE.MeshStandardMaterial({
      color: 0x4d3428,
      emissive: 0xff6e24,
      emissiveIntensity: 1.05,
      roughness: 0.25,
      metalness: 0.72,
    });
    this.cannonBronzeMat = new THREE.MeshStandardMaterial({
      color: 0xe6ad52,
      emissive: 0xff852e,
      emissiveIntensity: 0.85,
      roughness: 0.24,
      metalness: 0.82,
    });
    this.cannonTrailMat = new THREE.MeshBasicMaterial({
      color: 0xff8b36,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.cannonEvolvedTrailMat = new THREE.MeshBasicMaterial({
      color: 0xffb342,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.cannonGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff8d3a,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.cannonEvolvedGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffc65c,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // 4. Rainforest Thorn Chakrams
    this.chakramRingGeo = new THREE.TorusGeometry(0.32, 0.068, 7, 18);
    this.chakramInnerRingGeo = new THREE.TorusGeometry(0.19, 0.032, 6, 12);
    this.chakramThornGeo = new THREE.ConeGeometry(0.068, 0.24, 4);
    this.chakramCoreGeo = new THREE.OctahedronGeometry(0.14, 0);
    this.chakramTrailGeo = new THREE.ConeGeometry(0.24, 1.45, 6);

    this.chakramBladeMat = new THREE.MeshStandardMaterial({
      color: 0x38d892,
      emissive: 0x168a58,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.65,
    });
    this.chakramGoldMat = new THREE.MeshStandardMaterial({
      color: 0xf7cf74,
      emissive: 0xd99b26,
      emissiveIntensity: 0.68,
      roughness: 0.22,
      metalness: 0.78,
    });
    this.chakramVenomCoreMat = new THREE.MeshStandardMaterial({
      color: 0xd8ff78,
      emissive: 0x7aff3d,
      emissiveIntensity: 1.45,
      roughness: 0.14,
    });
    this.chakramEvolvedCoreMat = new THREE.MeshStandardMaterial({
      color: 0xfff8b5,
      emissive: 0xa6ff42,
      emissiveIntensity: 1.65,
      roughness: 0.12,
    });
    this.chakramTrailMat = new THREE.MeshBasicMaterial({
      color: 0x52f29c,
      transparent: true,
      opacity: 0.54,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.chakramEvolvedTrailMat = new THREE.MeshBasicMaterial({
      color: 0xbef85a,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.chakramGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x52f29c,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.chakramEvolvedGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xc2ff5e,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // 5. Alpine Storm Spears (Chain Lightning)
    this.stormShaftGeo = new THREE.CylinderGeometry(0.044, 0.024, 1.18, 6);
    this.stormTipGeo = new THREE.ConeGeometry(0.12, 0.44, 5);
    this.stormCollarGeo = new THREE.TorusGeometry(0.145, 0.026, 6, 12);
    this.stormFinGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.stormTrailGeo = new THREE.ConeGeometry(0.165, 2.25, 6);

    this.stormCoreMat = new THREE.MeshStandardMaterial({
      color: 0xf4fcff,
      emissive: 0x7ad8ff,
      emissiveIntensity: 1.45,
      roughness: 0.12,
      metalness: 0.2,
    });
    this.stormGoldMat = new THREE.MeshStandardMaterial({
      color: 0xffec99,
      emissive: 0xffc440,
      emissiveIntensity: 1.25,
      roughness: 0.16,
      metalness: 0.72,
    });
    this.stormTrailMat = new THREE.MeshBasicMaterial({
      color: 0x6cd4ff,
      transparent: true,
      opacity: 0.74,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.stormEvolvedTrailMat = new THREE.MeshBasicMaterial({
      color: 0xffe482,
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.stormGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x78dcff,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.stormEvolvedGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffe88c,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // 6. Volcanic Magma Orbs & Scorching Lava Pools
    this.magmaCoreGeo = new THREE.DodecahedronGeometry(0.29, 0);
    this.magmaRingGeo = new THREE.TorusGeometry(0.31, 0.048, 6, 12);
    this.magmaTrailGeo = new THREE.ConeGeometry(0.24, 1.85, 7);
    this.lavaPoolDiscGeo = new THREE.CircleGeometry(1.0, 28);
    this.lavaPoolInnerGeo = new THREE.CircleGeometry(0.62, 22);
    this.lavaPoolRingGeo = new THREE.RingGeometry(0.84, 1.04, 32);

    this.magmaCoreMat = new THREE.MeshStandardMaterial({
      color: 0xff922e,
      emissive: 0xff4512,
      emissiveIntensity: 1.45,
      roughness: 0.22,
    });
    this.magmaEvolvedCoreMat = new THREE.MeshStandardMaterial({
      color: 0xffd269,
      emissive: 0xff621a,
      emissiveIntensity: 1.75,
      roughness: 0.16,
    });
    this.magmaCrustMat = new THREE.MeshStandardMaterial({
      color: 0x3b1e1c,
      emissive: 0xb82e0a,
      emissiveIntensity: 0.55,
      roughness: 0.65,
      metalness: 0.35,
    });
    this.magmaTrailMat = new THREE.MeshBasicMaterial({
      color: 0xff6e24,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.magmaEvolvedTrailMat = new THREE.MeshBasicMaterial({
      color: 0xffb845,
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.magmaGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff7b2e,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.magmaEvolvedGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffc652,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  }

  public reset(): void {
    for (const p of this.projectiles) {
      this.scene.remove(p.group);
    }
    this.projectiles.length = 0;

    for (const arc of this.lightningArcs) {
      this.scene.remove(arc.line);
      this.scene.remove(arc.secondaryLine);
      arc.geometry.dispose();
      arc.material.dispose();
      arc.secondaryGeometry.dispose();
      arc.secondaryMaterial.dispose();
    }
    this.lightningArcs.length = 0;

    for (let i = this.lavaPools.length - 1; i >= 0; i--) {
      this.disposeLavaPoolAt(i);
    }
  }

  /**
   * Fires a biome-styled attack volley matching the active hero's weapon kit.
   */
  public fireBiomeVolley(opts: FireBiomeVolleyOptions): void {
    switch (opts.style) {
      case 'frostLances':
        this.fireFrostLanceVolley(
          opts.originX,
          opts.originZ,
          opts.targetX,
          opts.targetZ,
          opts.count,
          opts.pierceCount,
          opts.evolved,
        );
        return;
      case 'ricochetChakrams':
        this.fireRicochetChakramVolley(
          opts.originX,
          opts.originZ,
          opts.targetX,
          opts.targetZ,
          opts.count,
          opts.pierceCount,
          opts.evolved,
          opts.bonusRicochets ?? 0,
        );
        return;
      case 'chainLightning':
        this.fireChainLightningVolley(
          opts.originX,
          opts.originZ,
          opts.targetX,
          opts.targetZ,
          opts.count,
          opts.pierceCount,
          opts.evolved,
          opts.bonusChainTargets ?? 0,
        );
        return;
      case 'magmaSplash':
        this.fireMagmaSplashVolley(
          opts.originX,
          opts.originZ,
          opts.targetX,
          opts.targetZ,
          opts.count,
          opts.pierceCount,
          opts.evolved,
        );
        return;
      case 'shipBroadsides':
        this.fireShipBroadsideVolley(
          opts.originX,
          opts.originZ,
          opts.targetX,
          opts.targetZ,
          opts.facingAngle,
          opts.count,
          opts.pierceCount,
          opts.evolved,
          opts.bonusSplashScale ?? 1,
        );
        return;
      case 'sunArrows':
      default:
        this.fireVolley(
          opts.originX,
          opts.originZ,
          opts.targetX,
          opts.targetZ,
          opts.count,
          opts.pierceCount,
          opts.evolved,
        );
        return;
    }
  }

  /**
   * Fires golden Sun-Arrows (Desert baseline & Solar Rain evolution).
   */
  public fireVolley(
    originX: number,
    originZ: number,
    targetX: number,
    targetZ: number,
    count: number,
    pierceCount = 0,
    solarRain = false,
  ): void {
    const baseAngle = Math.atan2(targetZ - originZ, targetX - originX);
    const totalCount = solarRain ? count + 2 : count;
    const spreadStep = solarRain ? 0.145 : 0.13;
    const speed = solarRain ? 24.5 : 22;

    for (let i = 0; i < totalCount; i++) {
      const offset = (i - (totalCount - 1) / 2) * spreadStep;
      const angle = baseAngle + offset;

      const group = new THREE.Group();

      const shaft = new THREE.Mesh(this.shaftGeo, this.shaftMat);
      shaft.rotation.x = Math.PI / 2;
      group.add(shaft);

      const tip = new THREE.Mesh(this.tipGeo, this.tipMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.5;
      group.add(tip);

      const fletch = new THREE.Mesh(this.fletchGeo, this.fletchMat);
      fletch.rotation.x = Math.PI / 2;
      fletch.position.z = -0.35;
      group.add(fletch);

      const trail = new THREE.Mesh(
        this.trailGeo,
        solarRain ? this.solarTrailMat : this.trailMat,
      );
      trail.rotation.x = -Math.PI / 2;
      trail.position.z = -0.96;
      if (solarRain) {
        trail.scale.set(1.25, 1.35, 1.25);
      }
      group.add(trail);

      const glow = new THREE.Sprite(
        solarRain ? this.solarGlowMat : this.glowMat,
      );
      glow.position.z = 0.25;
      const glowScale = solarRain ? 1.45 : 1.05;
      glow.scale.set(glowScale, glowScale, 1);
      group.add(glow);

      group.position.set(originX, 0.96, originZ);
      group.rotation.y = Math.atan2(Math.cos(angle), Math.sin(angle));
      this.scene.add(group);

      this.projectiles.push({
        group,
        x: originX,
        z: originZ,
        vx: Math.cos(angle) * speed,
        vz: Math.sin(angle) * speed,
        radius: solarRain ? 0.31 : 0.26,
        damage: 1,
        life: 1.5,
        pierceLeft: pierceCount,
        hitEnemyIds: new Set<number>(),
        style: 'sunArrows',
        splashRadius: 0,
        appliesChill: false,
        shatterOnKill: false,
        ricochetLeft: 0,
        appliesVenom: false,
        chainLightningCount: 0,
        leavesLavaPool: false,
      });
    }
  }

  /**
   * Spawns radial fast crystalline ice splinters when a chilled/lanced Tundra foe shatters.
   * Splinters apply chill but set `shatterOnKill: false` to avoid recursive shatter chains.
   */
  public fireFrostSplinters(originX: number, originZ: number, count = 3): void {
    const shardCount = Math.max(1, count);
    const baseAngle = Math.random() * Math.PI * 2;
    const speed = 23;

    for (let i = 0; i < shardCount; i++) {
      const angle = baseAngle + (i / shardCount) * Math.PI * 2;
      const vx = Math.cos(angle) * speed;
      const vz = Math.sin(angle) * speed;

      const group = new THREE.Group();

      const shard = new THREE.Mesh(this.splinterGeo, this.frostCoreMat);
      shard.scale.set(0.75, 0.75, 1.65);
      group.add(shard);

      const trail = new THREE.Mesh(this.splinterTrailGeo, this.frostTrailMat);
      trail.rotation.x = -Math.PI / 2;
      trail.position.z = -0.5;
      group.add(trail);

      const glow = new THREE.Sprite(this.frostGlowMat);
      glow.scale.set(0.85, 0.85, 1);
      group.add(glow);

      group.position.set(originX, 0.9, originZ);
      group.rotation.y = Math.atan2(vx, vz);
      this.scene.add(group);

      this.projectiles.push({
        group,
        x: originX,
        z: originZ,
        vx,
        vz,
        radius: 0.24,
        damage: 1,
        life: 0.45,
        pierceLeft: 0,
        hitEnemyIds: new Set<number>(),
        style: 'frostLances',
        splashRadius: 0,
        appliesChill: true,
        shatterOnKill: false,
        ricochetLeft: 0,
        appliesVenom: false,
        chainLightningCount: 0,
        leavesLavaPool: false,
      });
    }
  }

  private fireFrostLanceVolley(
    originX: number,
    originZ: number,
    targetX: number,
    targetZ: number,
    count: number,
    pierceCount: number,
    evolved: boolean,
  ): void {
    const baseAngle = Math.atan2(targetZ - originZ, targetX - originX);
    const totalCount = evolved ? count + 2 : count;
    const spreadStep = evolved ? 0.135 : 0.12;
    const speed = evolved ? 27 : 25;

    for (let i = 0; i < totalCount; i++) {
      const offset = (i - (totalCount - 1) / 2) * spreadStep;
      const angle = baseAngle + offset;
      const vx = Math.cos(angle) * speed;
      const vz = Math.sin(angle) * speed;

      const group = new THREE.Group();

      const shaft = new THREE.Mesh(this.lanceShaftGeo, this.frostCrystalMat);
      shaft.rotation.x = Math.PI / 2;
      if (evolved) {
        shaft.scale.set(1.22, 1.08, 1.22);
      }
      group.add(shaft);

      const tip = new THREE.Mesh(this.lanceTipGeo, this.frostCoreMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.62;
      if (evolved) {
        tip.scale.setScalar(1.2);
      }
      group.add(tip);

      const collar = new THREE.Mesh(this.lanceCollarGeo, this.frostCoreMat);
      collar.position.z = -0.22;
      collar.scale.set(evolved ? 1.35 : 1.05, 0.72, 1.2);
      group.add(collar);

      const trail = new THREE.Mesh(
        this.lanceTrailGeo,
        evolved ? this.frostEvolvedTrailMat : this.frostTrailMat,
      );
      trail.rotation.x = -Math.PI / 2;
      trail.position.z = -1.02;
      if (evolved) {
        trail.scale.set(1.38, 1.35, 1.38);
      }
      group.add(trail);

      const glow = new THREE.Sprite(
        evolved ? this.frostEvolvedGlowMat : this.frostGlowMat,
      );
      glow.position.z = 0.28;
      const glowScale = evolved ? 1.55 : 1.15;
      glow.scale.set(glowScale, glowScale, 1);
      group.add(glow);

      group.position.set(originX, 0.98, originZ);
      group.rotation.y = Math.atan2(vx, vz);
      this.scene.add(group);

      this.projectiles.push({
        group,
        x: originX,
        z: originZ,
        vx,
        vz,
        radius: evolved ? 0.32 : 0.27,
        damage: 1,
        life: 1.55,
        pierceLeft: pierceCount,
        hitEnemyIds: new Set<number>(),
        style: 'frostLances',
        splashRadius: 0,
        appliesChill: true,
        shatterOnKill: true,
        ricochetLeft: 0,
        appliesVenom: false,
        chainLightningCount: 0,
        leavesLavaPool: false,
      });
    }
  }

  private fireShipBroadsideVolley(
    originX: number,
    originZ: number,
    targetX: number,
    targetZ: number,
    facingAngle: number,
    count: number,
    pierceCount: number,
    evolved: boolean,
    splashScale = 1,
  ): void {
    // Ship basis vectors in world XZ plane (+Z forward rotated by facingAngle)
    const fwdX = Math.sin(facingAngle);
    const fwdZ = Math.cos(facingAngle);
    const starboardX = Math.cos(facingAngle);
    const starboardZ = -Math.sin(facingAngle);
    const portX = -starboardX;
    const portZ = -starboardZ;

    const perSide = Math.max(1, Math.ceil(count / 2)) + (evolved ? 1 : 0);
    const broadsideSpeed = evolved ? 19.5 : 17.5;
    const spreadStep = evolved ? 0.13 : 0.11;

    // Fire Starboard & Port broadside barrages perpendicular to ship hull
    const flanks: Array<{ dx: number; dz: number; fanSign: number }> = [
      { dx: starboardX, dz: starboardZ, fanSign: 1 },
      { dx: portX, dz: portZ, fanSign: -1 },
    ];

    for (const flank of flanks) {
      const baseAngle = Math.atan2(flank.dz, flank.dx);
      for (let i = 0; i < perSide; i++) {
        const centered = i - (perSide - 1) / 2;
        const shotAngle = baseAngle + centered * spreadStep * flank.fanSign;

        let spawnX = originX + flank.dx * 0.76 + fwdX * (centered * 0.56);
        let spawnZ = originZ + flank.dz * 0.76 + fwdZ * (centered * 0.56);
        if (intersectsArenaStatics(spawnX, spawnZ, 0.34)) {
          spawnX = originX;
          spawnZ = originZ;
        }

        this.spawnCannonball(
          spawnX,
          spawnZ,
          Math.cos(shotAngle) * broadsideSpeed,
          Math.sin(shotAngle) * broadsideSpeed,
          pierceCount,
          evolved,
          splashScale,
        );
      }
    }

    // Swivel Bow-Chaser aimed directly at the locked target
    const toTargetX = targetX - originX;
    const toTargetZ = targetZ - originZ;
    const hasTargetDir = toTargetX * toTargetX + toTargetZ * toTargetZ > 0.0001;
    const chaserAngle = hasTargetDir
      ? Math.atan2(toTargetZ, toTargetX)
      : Math.atan2(fwdZ, fwdX);
    const chaserSpeed = evolved ? 21.5 : 19.5;

    let bowX = originX + fwdX * 0.88;
    let bowZ = originZ + fwdZ * 0.88;
    if (intersectsArenaStatics(bowX, bowZ, 0.34)) {
      bowX = originX;
      bowZ = originZ;
    }

    this.spawnCannonball(
      bowX,
      bowZ,
      Math.cos(chaserAngle) * chaserSpeed,
      Math.sin(chaserAngle) * chaserSpeed,
      pierceCount,
      evolved,
      splashScale,
    );
  }

  private spawnCannonball(
    originX: number,
    originZ: number,
    vx: number,
    vz: number,
    pierceCount: number,
    evolved: boolean,
    splashScale = 1,
  ): void {
    const group = new THREE.Group();
    const scale = evolved ? 1.18 : 1.0;

    const ball = new THREE.Mesh(
      this.cannonBallGeo,
      evolved ? this.cannonEvolvedIronMat : this.cannonIronMat,
    );
    ball.scale.setScalar(scale);
    group.add(ball);

    const band = new THREE.Mesh(this.cannonBandGeo, this.cannonBronzeMat);
    band.rotation.x = Math.PI / 2;
    band.scale.setScalar(scale);
    group.add(band);

    const trail = new THREE.Mesh(
      this.cannonTrailGeo,
      evolved ? this.cannonEvolvedTrailMat : this.cannonTrailMat,
    );
    trail.rotation.x = -Math.PI / 2;
    trail.position.z = -0.92 * scale;
    trail.scale.set(
      evolved ? 1.28 : 1.0,
      evolved ? 1.32 : 1.0,
      evolved ? 1.28 : 1.0,
    );
    group.add(trail);

    const glow = new THREE.Sprite(
      evolved ? this.cannonEvolvedGlowMat : this.cannonGlowMat,
    );
    glow.position.z = 0.05;
    const glowScale = evolved ? 1.75 : 1.35;
    glow.scale.set(glowScale, glowScale, 1);
    group.add(glow);

    group.position.set(originX, 0.84, originZ);
    group.rotation.y = Math.atan2(vx, vz);
    this.scene.add(group);

    this.projectiles.push({
      group,
      x: originX,
      z: originZ,
      vx,
      vz,
      radius: evolved ? 0.37 : 0.32,
      damage: evolved ? 2 : 1,
      life: 1.25,
      pierceLeft: pierceCount,
      hitEnemyIds: new Set<number>(),
      style: 'shipBroadsides',
      splashRadius: (evolved ? 3.2 : 2.5) * splashScale,
      appliesChill: false,
      shatterOnKill: false,
      ricochetLeft: 0,
      appliesVenom: false,
      chainLightningCount: 0,
      leavesLavaPool: false,
    });
  }

  /**
   * Fires glowing emerald-gold spinning Thorn Chakrams (Rainforest).
   * Swarm Tempest evolution adds +2 chakrams in a wider fan and doubles base bounces.
   */
  private fireRicochetChakramVolley(
    originX: number,
    originZ: number,
    targetX: number,
    targetZ: number,
    count: number,
    pierceCount: number,
    evolved: boolean,
    bonusRicochets = 0,
  ): void {
    const baseAngle = Math.atan2(targetZ - originZ, targetX - originX);
    const totalCount = evolved ? count + 2 : count;
    const spreadStep = evolved ? 0.21 : 0.145;
    const speed = evolved ? 25 : 22;
    const ricochetLeft = (evolved ? 4 : 2) + pierceCount + bonusRicochets;

    for (let i = 0; i < totalCount; i++) {
      const offset = (i - (totalCount - 1) / 2) * spreadStep;
      const angle = baseAngle + offset;
      const vx = Math.cos(angle) * speed;
      const vz = Math.sin(angle) * speed;

      const group = new THREE.Group();
      const spinGroup = new THREE.Group();

      const outerRing = new THREE.Mesh(
        this.chakramRingGeo,
        this.chakramBladeMat,
      );
      outerRing.rotation.x = Math.PI / 2;
      spinGroup.add(outerRing);

      const innerRing = new THREE.Mesh(
        this.chakramInnerRingGeo,
        this.chakramGoldMat,
      );
      innerRing.rotation.x = Math.PI / 2;
      spinGroup.add(innerRing);

      for (let t = 0; t < 4; t++) {
        const thornAngle = (t / 4) * Math.PI * 2;
        const thorn = new THREE.Mesh(
          this.chakramThornGeo,
          t % 2 === 0 ? this.chakramGoldMat : this.chakramBladeMat,
        );
        thorn.position.set(
          Math.cos(thornAngle) * 0.4,
          0,
          Math.sin(thornAngle) * 0.4,
        );
        thorn.rotation.set(0, -thornAngle + 0.28, -Math.PI / 2);
        spinGroup.add(thorn);
      }

      const venomCore = new THREE.Mesh(
        this.chakramCoreGeo,
        evolved ? this.chakramEvolvedCoreMat : this.chakramVenomCoreMat,
      );
      spinGroup.add(venomCore);

      if (evolved) {
        spinGroup.scale.setScalar(1.16);
      }
      group.add(spinGroup);

      const trail = new THREE.Mesh(
        this.chakramTrailGeo,
        evolved ? this.chakramEvolvedTrailMat : this.chakramTrailMat,
      );
      trail.rotation.x = -Math.PI / 2;
      trail.position.z = -0.86;
      if (evolved) {
        trail.scale.set(1.25, 1.3, 1.25);
      }
      group.add(trail);

      const glow = new THREE.Sprite(
        evolved ? this.chakramEvolvedGlowMat : this.chakramGlowMat,
      );
      const glowScale = evolved ? 1.55 : 1.22;
      glow.scale.set(glowScale, glowScale, 1);
      group.add(glow);

      group.position.set(originX, 0.98, originZ);
      group.rotation.y = Math.atan2(vx, vz);
      this.scene.add(group);

      this.projectiles.push({
        group,
        x: originX,
        z: originZ,
        vx,
        vz,
        radius: evolved ? 0.36 : 0.31,
        damage: 1,
        life: 2.1,
        pierceLeft: 0,
        hitEnemyIds: new Set<number>(),
        style: 'ricochetChakrams',
        splashRadius: 0,
        appliesChill: false,
        shatterOnKill: false,
        ricochetLeft,
        appliesVenom: true,
        chainLightningCount: 0,
        leavesLavaPool: false,
        spinMesh: spinGroup,
      });
    }
  }

  /**
   * Fires blazing sky-gold Storm Spears (Alpine Valley) that arc Chain Lightning across foes.
   * Tempest Arc evolution adds +1 extra spear and triples base lightning jumps.
   */
  private fireChainLightningVolley(
    originX: number,
    originZ: number,
    targetX: number,
    targetZ: number,
    count: number,
    pierceCount: number,
    evolved: boolean,
    bonusChainTargets = 0,
  ): void {
    const baseAngle = Math.atan2(targetZ - originZ, targetX - originX);
    const totalCount = evolved ? count + 1 : count;
    const spreadStep = evolved ? 0.14 : 0.12;
    const speed = evolved ? 29 : 26;
    const chainLightningCount =
      (evolved ? 3 : 1) + Math.floor(pierceCount / 2) + bonusChainTargets;

    for (let i = 0; i < totalCount; i++) {
      const offset = (i - (totalCount - 1) / 2) * spreadStep;
      const angle = baseAngle + offset;
      const vx = Math.cos(angle) * speed;
      const vz = Math.sin(angle) * speed;

      const group = new THREE.Group();

      const shaft = new THREE.Mesh(this.stormShaftGeo, this.stormCoreMat);
      shaft.rotation.x = Math.PI / 2;
      if (evolved) {
        shaft.scale.set(1.2, 1.1, 1.2);
      }
      group.add(shaft);

      const tip = new THREE.Mesh(this.stormTipGeo, this.stormGoldMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.65;
      if (evolved) {
        tip.scale.setScalar(1.22);
      }
      group.add(tip);

      const collar = new THREE.Mesh(this.stormCollarGeo, this.stormGoldMat);
      collar.position.z = 0.16;
      if (evolved) {
        collar.scale.setScalar(1.22);
      }
      group.add(collar);

      const fin = new THREE.Mesh(this.stormFinGeo, this.stormCoreMat);
      fin.position.z = -0.34;
      fin.scale.set(evolved ? 1.85 : 1.5, 0.45, 1.1);
      group.add(fin);

      const trail = new THREE.Mesh(
        this.stormTrailGeo,
        evolved ? this.stormEvolvedTrailMat : this.stormTrailMat,
      );
      trail.rotation.x = -Math.PI / 2;
      trail.position.z = -1.1;
      if (evolved) {
        trail.scale.set(1.36, 1.35, 1.36);
      }
      group.add(trail);

      const glow = new THREE.Sprite(
        evolved ? this.stormEvolvedGlowMat : this.stormGlowMat,
      );
      glow.position.z = 0.28;
      const glowScale = evolved ? 1.62 : 1.22;
      glow.scale.set(glowScale, glowScale, 1);
      group.add(glow);

      group.position.set(originX, 1.0, originZ);
      group.rotation.y = Math.atan2(vx, vz);
      this.scene.add(group);

      this.projectiles.push({
        group,
        x: originX,
        z: originZ,
        vx,
        vz,
        radius: evolved ? 0.32 : 0.27,
        damage: 1,
        life: 1.55,
        pierceLeft: pierceCount,
        hitEnemyIds: new Set<number>(),
        style: 'chainLightning',
        splashRadius: 0,
        appliesChill: false,
        shatterOnKill: false,
        ricochetLeft: 0,
        appliesVenom: false,
        chainLightningCount,
        leavesLavaPool: false,
      });
    }
  }

  /**
   * Fires glowing molten Magma Orbs (Volcanic Eruption) with explosive splash & scorching Lava Pools.
   * Supernova Barrage evolution adds +2 huge molten splash orbs in a wide arc.
   */
  private fireMagmaSplashVolley(
    originX: number,
    originZ: number,
    targetX: number,
    targetZ: number,
    count: number,
    pierceCount: number,
    evolved: boolean,
  ): void {
    const baseAngle = Math.atan2(targetZ - originZ, targetX - originX);
    const totalCount = evolved ? count + 2 : count;
    const spreadStep = evolved ? 0.22 : 0.15;
    const speed = evolved ? 20.5 : 18.5;

    for (let i = 0; i < totalCount; i++) {
      const offset = (i - (totalCount - 1) / 2) * spreadStep;
      const angle = baseAngle + offset;
      const vx = Math.cos(angle) * speed;
      const vz = Math.sin(angle) * speed;

      const group = new THREE.Group();
      const spinGroup = new THREE.Group();
      const scale = evolved ? 1.24 : 1.0;

      const core = new THREE.Mesh(
        this.magmaCoreGeo,
        evolved ? this.magmaEvolvedCoreMat : this.magmaCoreMat,
      );
      core.scale.setScalar(scale);
      spinGroup.add(core);

      const crustRing = new THREE.Mesh(this.magmaRingGeo, this.magmaCrustMat);
      crustRing.rotation.x = Math.PI * 0.36;
      crustRing.rotation.z = 0.4;
      crustRing.scale.setScalar(scale);
      spinGroup.add(crustRing);

      group.add(spinGroup);

      const trail = new THREE.Mesh(
        this.magmaTrailGeo,
        evolved ? this.magmaEvolvedTrailMat : this.magmaTrailMat,
      );
      trail.rotation.x = -Math.PI / 2;
      trail.position.z = -0.95 * scale;
      if (evolved) {
        trail.scale.set(1.32, 1.35, 1.32);
      }
      group.add(trail);

      const glow = new THREE.Sprite(
        evolved ? this.magmaEvolvedGlowMat : this.magmaGlowMat,
      );
      glow.position.z = 0.08;
      const glowScale = evolved ? 1.95 : 1.48;
      glow.scale.set(glowScale, glowScale, 1);
      group.add(glow);

      group.position.set(originX, 0.94, originZ);
      group.rotation.y = Math.atan2(vx, vz);
      this.scene.add(group);

      this.projectiles.push({
        group,
        x: originX,
        z: originZ,
        vx,
        vz,
        radius: evolved ? 0.39 : 0.33,
        damage: evolved ? 2 : 1,
        life: 1.75,
        pierceLeft: pierceCount,
        hitEnemyIds: new Set<number>(),
        style: 'magmaSplash',
        splashRadius: evolved ? 3.5 : 2.7,
        appliesChill: false,
        shatterOnKill: false,
        ricochetLeft: 0,
        appliesVenom: false,
        chainLightningCount: 0,
        leavesLavaPool: true,
        spinMesh: spinGroup,
      });
    }
  }

  /**
   * Spawns a lingering scorching Lava Pool on the arena floor (capped at 8 active pools,
   * evicting the oldest when full). Reuses shared geometries; disposes per-pool materials cleanly.
   */
  public spawnLavaPool(
    x: number,
    z: number,
    radius = 2.4,
    duration = 2.6,
  ): void {
    while (this.lavaPools.length >= MAX_ACTIVE_LAVA_POOLS) {
      this.disposeLavaPoolAt(0);
    }

    const group = new THREE.Group();

    const outerMat = new THREE.MeshBasicMaterial({
      color: 0xd93814,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outerMesh = new THREE.Mesh(this.lavaPoolDiscGeo, outerMat);
    outerMesh.rotation.x = -Math.PI / 2;
    outerMesh.scale.setScalar(radius);
    group.add(outerMesh);

    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xff9a2e,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerMesh = new THREE.Mesh(this.lavaPoolInnerGeo, innerMat);
    innerMesh.rotation.x = -Math.PI / 2;
    innerMesh.position.y = 0.01;
    innerMesh.scale.setScalar(radius);
    group.add(innerMesh);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffcc54,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this.lavaPoolRingGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.018;
    ringMesh.scale.setScalar(radius);
    group.add(ringMesh);

    const yOffset = 0.045 + (this.lavaPools.length % 4) * 0.004;
    group.position.set(x, yOffset, z);
    this.scene.add(group);

    this.lavaPools.push({
      group,
      outerMat,
      innerMat,
      ringMat,
      innerMesh,
      ringMesh,
      x,
      z,
      radius,
      life: duration,
      maxLife: duration,
      tickTimer: 0.45,
      phase: Math.random() * Math.PI * 2,
    });
  }

  /**
   * Updates all active scorching Lava Pools, fading and disposing expired pools cleanly,
   * and firing `onScorchTick` every 0.55s for enemies standing inside an active pool.
   */
  public updateLavaPools(
    dt: number,
    enemies: Array<{ id: number; x: number; z: number; radius: number }>,
    onScorchTick: (enemyId: number, x: number, z: number) => void,
  ): void {
    const pendingTicks: Array<{ id: number; x: number; z: number }> = [];

    for (let i = this.lavaPools.length - 1; i >= 0; i--) {
      const pool = this.lavaPools[i];
      pool.life -= dt;
      if (pool.life <= 0) {
        this.disposeLavaPoolAt(i);
        continue;
      }

      pool.phase += dt;
      const fade = Math.min(1, pool.life / 0.5);
      const pulse = 1 + Math.sin(pool.phase * 6.5) * 0.06;
      pool.outerMat.opacity = 0.62 * fade;
      pool.innerMat.opacity = (0.64 + Math.sin(pool.phase * 8.0) * 0.14) * fade;
      pool.ringMat.opacity = (0.68 + Math.cos(pool.phase * 5.2) * 0.16) * fade;
      pool.innerMesh.scale.setScalar(pool.radius * pulse);
      pool.ringMesh.scale.setScalar(
        pool.radius * (0.98 + Math.sin(pool.phase * 4.5) * 0.04),
      );
      pool.ringMesh.rotation.z += dt * 0.85;

      pool.tickTimer -= dt;
      if (pool.tickTimer <= 0) {
        pool.tickTimer = LAVA_POOL_TICK_INTERVAL;
        for (const e of enemies) {
          const dx = e.x - pool.x;
          const dz = e.z - pool.z;
          const hitDist = pool.radius + e.radius;
          if (dx * dx + dz * dz <= hitDist * hitDist) {
            pendingTicks.push({ id: e.id, x: e.x, z: e.z });
          }
        }
      }
    }

    for (const tick of pendingTicks) {
      onScorchTick(tick.id, tick.x, tick.z);
    }
  }

  private disposeLavaPoolAt(index: number): void {
    const pool = this.lavaPools[index];
    if (!pool) return;
    this.scene.remove(pool.group);
    pool.outerMat.dispose();
    pool.innerMat.dispose();
    pool.ringMat.dispose();
    this.lavaPools.splice(index, 1);
  }

  /**
   * Cleanly retargets a ricocheting projectile's velocity & heading toward (targetX, targetZ),
   * preserving its current flight speed and refreshing remaining lifetime.
   */
  public redirectProjectile(
    p: Projectile,
    targetX: number,
    targetZ: number,
  ): void {
    const dx = targetX - p.x;
    const dz = targetZ - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.0001) return;

    const speed = Math.hypot(p.vx, p.vz) || 22;
    p.vx = (dx / dist) * speed;
    p.vz = (dz / dist) * speed;
    p.group.rotation.y = Math.atan2(p.vx, p.vz);
    p.life = Math.max(p.life, 0.9);
  }

  /**
   * Spawns a jagged glowing sky-cyan & gold 3D electric bolt between two world points
   * at y = 1.0 that fades out over 0.18s and disposes cleanly on completion or reset.
   */
  public spawnLightningArc(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
  ): void {
    const primaryPoints = this.buildLightningPoints(x1, z1, x2, z2, 1.0);
    const geometry = new THREE.BufferGeometry().setFromPoints(primaryPoints);
    const material = new THREE.LineBasicMaterial({
      color: 0x7ae2ff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geometry, material);
    this.scene.add(line);

    const secondaryPoints = this.buildLightningPoints(x1, z1, x2, z2, 0.58);
    const secondaryGeometry = new THREE.BufferGeometry().setFromPoints(
      secondaryPoints,
    );
    const secondaryMaterial = new THREE.LineBasicMaterial({
      color: 0xffe680,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const secondaryLine = new THREE.Line(secondaryGeometry, secondaryMaterial);
    this.scene.add(secondaryLine);

    this.lightningArcs.push({
      line,
      geometry,
      material,
      secondaryLine,
      secondaryGeometry,
      secondaryMaterial,
      life: LIGHTNING_ARC_DURATION,
      maxLife: LIGHTNING_ARC_DURATION,
    });
  }

  private buildLightningPoints(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    jitterScale: number,
  ): THREE.Vector3[] {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz) || 1;
    const perpX = -dz / len;
    const perpZ = dx / len;
    const maxJitter =
      Math.min(0.85, Math.max(0.22, len * 0.14)) * jitterScale;

    const points: THREE.Vector3[] = [];
    for (let i = 0; i < LIGHTNING_ARC_VERTICES; i++) {
      const t = i / (LIGHTNING_ARC_VERTICES - 1);
      if (i === 0 || i === LIGHTNING_ARC_VERTICES - 1) {
        points.push(new THREE.Vector3(x1 + dx * t, 1.0, z1 + dz * t));
      } else {
        const sign = i % 2 === 0 ? 1 : -1;
        const offset = sign * (0.45 + Math.random() * 0.55) * maxJitter;
        const yOffset = (Math.random() - 0.5) * 0.18 * jitterScale;
        points.push(
          new THREE.Vector3(
            x1 + dx * t + perpX * offset,
            1.0 + yOffset,
            z1 + dz * t + perpZ * offset,
          ),
        );
      }
    }
    return points;
  }

  public removeAt(index: number): void {
    const p = this.projectiles[index];
    if (!p) return;
    this.scene.remove(p.group);
    this.projectiles.splice(index, 1);
  }

  public update(dt: number): void {
    const maxDistSq = (ARENA_RADIUS + 2) * (ARENA_RADIUS + 2);
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.group.position.x = p.x;
      p.group.position.z = p.z;

      if (p.spinMesh) {
        p.spinMesh.rotation.y += dt * CHAKRAM_SPIN_SPEED;
      }

      const blocked = intersectsArenaStatics(p.x, p.z, p.radius);

      if (blocked || p.life <= 0 || p.x * p.x + p.z * p.z > maxDistSq) {
        this.removeAt(i);
      }
    }

    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      const arc = this.lightningArcs[i];
      arc.life -= dt;
      if (arc.life <= 0) {
        this.scene.remove(arc.line);
        this.scene.remove(arc.secondaryLine);
        arc.geometry.dispose();
        arc.material.dispose();
        arc.secondaryGeometry.dispose();
        arc.secondaryMaterial.dispose();
        this.lightningArcs.splice(i, 1);
        continue;
      }
      const alpha = arc.life / arc.maxLife;
      arc.material.opacity = alpha * 0.96;
      arc.secondaryMaterial.opacity = alpha * 0.88;
    }
  }
}
