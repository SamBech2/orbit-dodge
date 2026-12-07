import * as THREE from 'three';
import { DESERT_BIOME } from '../game/biomes/desert';
import type { BiomeConfig } from '../game/biomes/types';
import {
  intersectsArenaStatics,
  isInsideHazardZone,
} from '../game/collision';
import {
  ARENA_RADIUS,
  PALETTE,
  URN_BLAST_DAMAGE,
  URN_BLAST_RADIUS,
} from '../game/constants';
import { getGlowSpriteTexture } from '../game/textures';

export type BlastKind = 'fire' | 'frost' | 'naval';

export interface UrnBlastEvent {
  x: number;
  z: number;
  radius: number;
  damage: number;
  kind: BlastKind;
  label: string;
}

export interface InteractablePickupResult {
  healedEvent: boolean;
  healSpeedSurge: boolean;
  healPos: { x: number; z: number } | null;
  healLabel: string;
  healingZoneCharge: number;
  /** Backwards-compatible alias mirroring healedEvent */
  healedLotus: boolean;
  /** Backwards-compatible alias mirroring healPos */
  lotusPos: { x: number; z: number } | null;
  collectedRelic: boolean;
  relicPos: { x: number; z: number } | null;
}

interface ExplosiveProp {
  group: THREE.Group;
  visual: THREE.Group;
  halo: THREE.Sprite;
  ring: THREE.Mesh;
  coreMesh: THREE.Mesh;
  x: number;
  z: number;
  radius: number;
  phase: number;
  kind: BlastKind;
}

interface OasisLotus {
  group: THREE.Group;
  x: number;
  z: number;
  phase: number;
}

interface SalvageBarrel {
  group: THREE.Group;
  visual: THREE.Group;
  crossGroup: THREE.Group;
  ring: THREE.Mesh;
  x: number;
  z: number;
  phase: number;
}

interface RelicChest {
  group: THREE.Group;
  x: number;
  z: number;
  phase: number;
}

interface SteamPuffParticle {
  mesh: THREE.Mesh;
  offsetX: number;
  offsetZ: number;
  riseSpeed: number;
  phase: number;
}

interface ThermalSpringVisual {
  group: THREE.Group;
  outerRing: THREE.Mesh;
  outerRingMat: THREE.MeshBasicMaterial;
  chargeDisc: THREE.Mesh;
  chargeDiscMat: THREE.MeshBasicMaterial;
  centerHalo: THREE.Sprite;
  centerHaloMat: THREE.SpriteMaterial;
  steamPuffMat: THREE.MeshBasicMaterial;
  puffs: SteamPuffParticle[];
  pulseTime: number;
}

interface BlastEffect {
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  particles: Array<{
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    gravity: number;
  }>;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface Disposable {
  dispose(): void;
}

const THERMAL_CHARGE_DURATION = 2.8;
const THERMAL_DRAIN_RATE = 0.35;
const THERMAL_COOLDOWN_SECONDS = 16;
const SALVAGE_MAX_ACTIVE = 2;
const SALVAGE_RESPAWN_INTERVAL = 19;

/**
 * Manages biome-adaptive interactive arena props, healing mechanics, and relic drops:
 *  - Explosive Props: Sunstone Urns (Desert), Cryo Crystals (Tundra), Floating Powder Kegs (Waterworld)
 *  - Biome Healing: Oasis Lotus (Desert), Thermal Hot-Spring (Tundra), Salvage Repair Barrels (Waterworld)
 *  - Boss Relic Chests (tinted subtly with the active biome's accent palette)
 */
export class InteractableManager {
  private readonly scene: THREE.Scene;
  private biome: BiomeConfig = DESERT_BIOME;

  private readonly props: ExplosiveProp[] = [];
  private readonly relics: RelicChest[] = [];
  private readonly salvageBarrels: SalvageBarrel[] = [];
  private readonly effects: BlastEffect[] = [];
  private lotus: OasisLotus | null = null;
  private thermalSpringVisual: ThermalSpringVisual | null = null;

  private propSpawnTimer = 12;
  private lotusSpawnTimer = 20;
  private salvageSpawnTimer = 15;
  private springCharge = 0;
  private springCooldown = 0;

  // Core shared geometries & materials (persisted across biome switches)
  private readonly propRingGeo: THREE.RingGeometry;
  private readonly blastRingGeo: THREE.RingGeometry;
  private readonly emberGeo: THREE.OctahedronGeometry;
  private readonly steamGeo: THREE.SphereGeometry;
  private readonly fireEmberMat: THREE.MeshBasicMaterial;
  private readonly frostShardMat: THREE.MeshBasicMaterial;
  private readonly waterPlumeMat: THREE.MeshBasicMaterial;
  private readonly healSparkMat: THREE.MeshBasicMaterial;
  private readonly steamBurstMat: THREE.MeshBasicMaterial;

  // Shared Relic Chest geometries & biome-tinted materials
  private readonly relicBaseGeo: THREE.BoxGeometry;
  private readonly relicLidGeo: THREE.CylinderGeometry;
  private readonly relicBandGeo: THREE.BoxGeometry;
  private readonly relicClaspGeo: THREE.OctahedronGeometry;
  private readonly relicBeamGeo: THREE.CylinderGeometry;
  private readonly relicRingGeo: THREE.RingGeometry;
  private readonly relicBodyMat: THREE.MeshStandardMaterial;
  private readonly relicGoldMat: THREE.MeshStandardMaterial;
  private readonly relicGemMat: THREE.MeshStandardMaterial;
  private readonly relicBeamMat: THREE.MeshBasicMaterial;
  private readonly relicRingMat: THREE.MeshBasicMaterial;
  private readonly relicGlowMat: THREE.SpriteMaterial;

  // Per-biome geometries & materials (disposed cleanly on setBiome)
  private readonly biomeDisposables: Disposable[] = [];
  private propGlowMat: THREE.SpriteMaterial | null = null;
  private propRingMat: THREE.MeshBasicMaterial | null = null;

  // Desert resources
  private urnBodyGeo: THREE.LatheGeometry | null = null;
  private urnBandGeo: THREE.TorusGeometry | null = null;
  private urnCoreGeo: THREE.OctahedronGeometry | null = null;
  private urnTerraMat: THREE.MeshStandardMaterial | null = null;
  private urnGoldMat: THREE.MeshStandardMaterial | null = null;
  private urnEmberMat: THREE.MeshStandardMaterial | null = null;
  private lotusPetalGeo: THREE.ConeGeometry | null = null;
  private lotusCoreGeo: THREE.OctahedronGeometry | null = null;
  private lotusBeamGeo: THREE.CylinderGeometry | null = null;
  private lotusOuterPetalMat: THREE.MeshStandardMaterial | null = null;
  private lotusInnerPetalMat: THREE.MeshStandardMaterial | null = null;
  private lotusBeamMat: THREE.MeshBasicMaterial | null = null;
  private lotusGlowMat: THREE.SpriteMaterial | null = null;

  // Tundra resources
  private cryoBaseGeo: THREE.CylinderGeometry | null = null;
  private cryoMainGeo: THREE.ConeGeometry | null = null;
  private cryoSideGeo: THREE.ConeGeometry | null = null;
  private cryoCoreGeo: THREE.OctahedronGeometry | null = null;
  private cryoBaseMat: THREE.MeshStandardMaterial | null = null;
  private cryoCrystalMat: THREE.MeshStandardMaterial | null = null;
  private cryoCoreMat: THREE.MeshStandardMaterial | null = null;

  // Waterworld resources
  private kegBodyGeo: THREE.LatheGeometry | null = null;
  private kegHoopGeo: THREE.TorusGeometry | null = null;
  private kegStripeGeo: THREE.CylinderGeometry | null = null;
  private kegFuseGeo: THREE.CylinderGeometry | null = null;
  private kegSparkGeo: THREE.OctahedronGeometry | null = null;
  private kegOakMat: THREE.MeshStandardMaterial | null = null;
  private kegIronMat: THREE.MeshStandardMaterial | null = null;
  private kegDangerMat: THREE.MeshStandardMaterial | null = null;
  private kegSparkMat: THREE.MeshStandardMaterial | null = null;

  private salvageCrateGeo: THREE.BoxGeometry | null = null;
  private salvageTrimXGeo: THREE.BoxGeometry | null = null;
  private salvageTrimZGeo: THREE.BoxGeometry | null = null;
  private salvageCrossVGeo: THREE.BoxGeometry | null = null;
  private salvageCrossHGeo: THREE.BoxGeometry | null = null;
  private salvageBeamGeo: THREE.CylinderGeometry | null = null;
  private salvageWoodMat: THREE.MeshStandardMaterial | null = null;
  private salvageGoldMat: THREE.MeshStandardMaterial | null = null;
  private salvageCrossMat: THREE.MeshStandardMaterial | null = null;
  private salvageBeamMat: THREE.MeshBasicMaterial | null = null;
  private salvageGlowMat: THREE.SpriteMaterial | null = null;
  private salvageRingMat: THREE.MeshBasicMaterial | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.propRingGeo = new THREE.RingGeometry(0.62, 0.82, 24);
    this.blastRingGeo = new THREE.RingGeometry(0.7, 1.0, 36);
    this.emberGeo = new THREE.OctahedronGeometry(0.18, 0);
    this.steamGeo = new THREE.SphereGeometry(0.28, 7, 7);

    this.fireEmberMat = new THREE.MeshBasicMaterial({ color: 0xffad42 });
    this.frostShardMat = new THREE.MeshBasicMaterial({ color: 0x9ef6ff });
    this.waterPlumeMat = new THREE.MeshBasicMaterial({ color: 0xc2f8ff });
    this.healSparkMat = new THREE.MeshBasicMaterial({ color: 0x72f5c8 });
    this.steamBurstMat = new THREE.MeshBasicMaterial({
      color: 0xe6fbff,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });

    // Shared Relic Chest geometries & materials
    this.relicBaseGeo = new THREE.BoxGeometry(1.12, 0.56, 0.78);
    this.relicLidGeo = new THREE.CylinderGeometry(
      0.39,
      0.39,
      1.12,
      10,
      1,
      false,
      0,
      Math.PI,
    );
    this.relicBandGeo = new THREE.BoxGeometry(0.11, 0.96, 0.84);
    this.relicClaspGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.relicBeamGeo = new THREE.CylinderGeometry(0.32, 0.85, 8.0, 16, 1, true);
    this.relicRingGeo = new THREE.RingGeometry(0.95, 1.22, 28);

    this.relicBodyMat = new THREE.MeshStandardMaterial({
      color: 0x452c3e,
      roughness: 0.45,
      metalness: 0.35,
    });
    this.relicGoldMat = new THREE.MeshStandardMaterial({
      color: 0xf7cf78,
      emissive: 0xd18a1f,
      emissiveIntensity: 0.42,
      roughness: 0.25,
      metalness: 0.72,
    });
    this.relicGemMat = new THREE.MeshStandardMaterial({
      color: 0x7df5d4,
      emissive: 0x3ecfb0,
      emissiveIntensity: 0.85,
      roughness: 0.18,
    });
    this.relicBeamMat = new THREE.MeshBasicMaterial({
      color: 0xffd56b,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.relicRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd56b,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.relicGlowMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xffd56b,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.applyRelicBiomeTint(this.biome);
    this.buildBiomeResources();
  }

  /**
   * Switches the active biome, cleanly disposing temporary per-biome geometries/materials,
   * rebuilding biome-specific props & healing visuals, and resetting arena interactables.
   */
  public setBiome(config: BiomeConfig): void {
    this.clearDynamicEntities();
    this.disposeBiomeResources();
    this.biome = config;
    this.applyRelicBiomeTint(config);
    this.buildBiomeResources();
    this.reset();
  }

  public reset(): void {
    this.clearDynamicEntities();

    this.propSpawnTimer = 12;
    this.lotusSpawnTimer = 20;
    this.salvageSpawnTimer = 15;
    this.springCharge = 0;
    this.springCooldown = 0;

    if (this.thermalSpringVisual) {
      this.thermalSpringVisual.chargeDisc.scale.setScalar(0.01);
      this.thermalSpringVisual.chargeDiscMat.opacity = 0;
      this.thermalSpringVisual.pulseTime = 0;
    }

    // Seed 4 biome-specific explosive props cleanly at run start
    for (let i = 0; i < 4; i++) {
      this.trySpawnExplosiveProp(0, 0);
    }
  }

  public spawnRelicChest(x: number, z: number): void {
    const group = new THREE.Group();

    const base = new THREE.Mesh(this.relicBaseGeo, this.relicBodyMat);
    base.position.y = 0.28;
    base.castShadow = true;

    const lid = new THREE.Mesh(this.relicLidGeo, this.relicBodyMat);
    lid.rotation.z = Math.PI / 2;
    lid.rotation.y = Math.PI / 2;
    lid.position.y = 0.56;
    lid.castShadow = true;

    const bandL = new THREE.Mesh(this.relicBandGeo, this.relicGoldMat);
    bandL.position.set(-0.36, 0.48, 0);
    const bandR = new THREE.Mesh(this.relicBandGeo, this.relicGoldMat);
    bandR.position.set(0.36, 0.48, 0);

    const clasp = new THREE.Mesh(this.relicClaspGeo, this.relicGemMat);
    clasp.position.set(0, 0.56, 0.42);

    const beam = new THREE.Mesh(this.relicBeamGeo, this.relicBeamMat);
    beam.position.y = 4.0;

    const halo = new THREE.Sprite(this.relicGlowMat);
    halo.position.y = 0.9;
    halo.scale.set(2.8, 2.8, 1);

    const ring = new THREE.Mesh(this.relicRingGeo, this.relicRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;

    group.add(base, lid, bandL, bandR, clasp, beam, halo, ring);
    group.position.set(x, 0, z);
    this.scene.add(group);

    this.relics.push({
      group,
      x,
      z,
      phase: 0,
    });
  }

  /**
   * Checks whether a projectile at (x, z) strikes an explosive biome prop.
   * Returns the blast payload (including kind & label) if detonated.
   */
  public checkProjectileHit(
    x: number,
    z: number,
    projRadius: number,
  ): UrnBlastEvent | null {
    for (let i = this.props.length - 1; i >= 0; i--) {
      const p = this.props[i];
      const dx = p.x - x;
      const dz = p.z - z;
      const hitDist = p.radius + projRadius;
      if (dx * dx + dz * dz <= hitDist * hitDist) {
        return this.detonatePropAt(i);
      }
    }
    return null;
  }

  /**
   * Detonates any explosive props caught inside a shockwave radius
   * (enables chain reactions across urns, cryo crystals, and powder kegs).
   */
  public detonateUrnsInRadius(
    cx: number,
    cz: number,
    radius: number,
  ): UrnBlastEvent[] {
    const blasts: UrnBlastEvent[] = [];
    const rSq = radius * radius;
    for (let i = this.props.length - 1; i >= 0; i--) {
      const p = this.props[i];
      const dx = p.x - cx;
      const dz = p.z - cz;
      if (dx * dx + dz * dz <= rSq) {
        blasts.push(this.detonatePropAt(i));
      }
    }
    return blasts;
  }

  public update(
    playerX: number,
    playerZ: number,
    playerRadius: number,
    dt: number,
  ): InteractablePickupResult {
    // 1. Periodic explosive prop respawns (up to 5 active, ~13.5s interval)
    if (this.props.length < 5) {
      this.propSpawnTimer -= dt;
      if (this.propSpawnTimer <= 0) {
        this.trySpawnExplosiveProp(playerX, playerZ);
        this.propSpawnTimer = 13.5;
      }
    }

    for (const p of this.props) {
      p.phase += dt;
      const pulse = 1 + Math.sin(p.phase * 4.2) * 0.14;
      p.halo.scale.set(1.7 * pulse, 1.7 * pulse, 1);
      p.ring.scale.setScalar(0.95 + Math.sin(p.phase * 3.5) * 0.08);
      p.ring.rotation.z += dt * 0.9;

      if (p.kind === 'naval') {
        // Floating naval powder keg bobs & pitches naturally on waves
        p.visual.position.y = Math.sin(p.phase * 2.7) * 0.13;
        p.visual.rotation.z = Math.sin(p.phase * 2.1) * 0.11;
        p.visual.rotation.x = Math.cos(p.phase * 1.7) * 0.08;
        const sparkPulse = 0.85 + Math.sin(p.phase * 14) * 0.25;
        p.coreMesh.scale.setScalar(sparkPulse);
        p.coreMesh.rotation.y += dt * 5;
      } else if (p.kind === 'frost') {
        p.coreMesh.rotation.y += dt * 2.6;
        p.coreMesh.position.y = 1.62 + Math.sin(p.phase * 3.6) * 0.09;
      } else {
        p.coreMesh.rotation.y += dt * 2.0;
      }
    }

    // 2. Biome-specific healing mechanic
    let healedEvent = false;
    let healSpeedSurge = false;
    let healPos: { x: number; z: number } | null = null;
    let healLabel = '';
    let healingZoneCharge = 0;

    if (this.biome.healingStyle === 'thermalSpring') {
      const springRes = this.updateThermalSpring(playerX, playerZ, dt);
      healedEvent = springRes.healed;
      healSpeedSurge = springRes.healed;
      healPos = springRes.pos;
      healLabel = springRes.label;
      healingZoneCharge = springRes.charge;
    } else if (this.biome.healingStyle === 'salvageBarrel') {
      const salvageRes = this.updateSalvageBarrels(
        playerX,
        playerZ,
        playerRadius,
        dt,
      );
      healedEvent = salvageRes.healed;
      healSpeedSurge = salvageRes.healed;
      healPos = salvageRes.pos;
      healLabel = salvageRes.label;
    } else {
      const lotusRes = this.updateOasisLotus(
        playerX,
        playerZ,
        playerRadius,
        dt,
      );
      healedEvent = lotusRes.healed;
      healSpeedSurge = lotusRes.healed;
      healPos = lotusRes.pos;
      healLabel = lotusRes.label;
    }

    // 3. Boss Relic Chest collection
    let collectedRelic = false;
    let relicPos: { x: number; z: number } | null = null;
    const isOcean = this.biome.terrainMode === 'ocean';
    for (let i = this.relics.length - 1; i >= 0; i--) {
      const r = this.relics[i];
      r.phase += dt;
      r.group.position.y = isOcean
        ? 0.16 + Math.sin(r.phase * 3.0) * 0.12
        : Math.sin(r.phase * 3.2) * 0.08;
      r.group.rotation.y += dt * 0.7;

      const dx = playerX - r.x;
      const dz = playerZ - r.z;
      const collectDist = playerRadius + 1.25;
      if (dx * dx + dz * dz <= collectDist * collectDist) {
        relicPos = { x: r.x, z: r.z };
        this.scene.remove(r.group);
        this.relics.splice(i, 1);
        collectedRelic = true;
        break;
      }
    }

    // 4. Update blast rings, shatter shards, water plumes & steam bursts
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.scene.remove(fx.ring);
        fx.ringMat.dispose();
        for (const pt of fx.particles) {
          this.scene.remove(pt.mesh);
        }
        this.effects.splice(i, 1);
        continue;
      }
      const progress = 1 - fx.life / fx.maxLife;
      fx.ring.scale.setScalar(0.5 + progress * fx.maxRadius);
      fx.ringMat.opacity = (1 - progress) * 0.82;
      for (const pt of fx.particles) {
        pt.vy -= pt.gravity * dt;
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y = Math.max(0.1, pt.mesh.position.y + pt.vy * dt);
        pt.mesh.position.z += pt.vz * dt;
        pt.mesh.rotation.x += dt * 7;
        pt.mesh.rotation.y += dt * 5;
        pt.mesh.scale.setScalar(Math.max(0.01, 1 - progress));
      }
    }

    return {
      healedEvent,
      healSpeedSurge,
      healPos,
      healLabel,
      healingZoneCharge,
      healedLotus: healedEvent,
      lotusPos: healPos,
      collectedRelic,
      relicPos,
    };
  }

  private getActiveBlastMeta(): { kind: BlastKind; label: string } {
    if (this.biome.id === 'tundra') {
      return { kind: 'frost', label: 'CRYO SHATTER!' };
    }
    if (this.biome.id === 'waterworld') {
      return { kind: 'naval', label: 'KEG BLAST!' };
    }
    return { kind: 'fire', label: 'URN BLAST!' };
  }

  private trackDisposable<T extends Disposable>(resource: T): T {
    this.biomeDisposables.push(resource);
    return resource;
  }

  private disposeBiomeResources(): void {
    if (this.thermalSpringVisual) {
      this.scene.remove(this.thermalSpringVisual.group);
      this.thermalSpringVisual = null;
    }

    for (const resource of this.biomeDisposables) {
      resource.dispose();
    }
    this.biomeDisposables.length = 0;

    this.propGlowMat = null;
    this.propRingMat = null;

    this.urnBodyGeo = null;
    this.urnBandGeo = null;
    this.urnCoreGeo = null;
    this.urnTerraMat = null;
    this.urnGoldMat = null;
    this.urnEmberMat = null;
    this.lotusPetalGeo = null;
    this.lotusCoreGeo = null;
    this.lotusBeamGeo = null;
    this.lotusOuterPetalMat = null;
    this.lotusInnerPetalMat = null;
    this.lotusBeamMat = null;
    this.lotusGlowMat = null;

    this.cryoBaseGeo = null;
    this.cryoMainGeo = null;
    this.cryoSideGeo = null;
    this.cryoCoreGeo = null;
    this.cryoBaseMat = null;
    this.cryoCrystalMat = null;
    this.cryoCoreMat = null;

    this.kegBodyGeo = null;
    this.kegHoopGeo = null;
    this.kegStripeGeo = null;
    this.kegFuseGeo = null;
    this.kegSparkGeo = null;
    this.kegOakMat = null;
    this.kegIronMat = null;
    this.kegDangerMat = null;
    this.kegSparkMat = null;

    this.salvageCrateGeo = null;
    this.salvageTrimXGeo = null;
    this.salvageTrimZGeo = null;
    this.salvageCrossVGeo = null;
    this.salvageCrossHGeo = null;
    this.salvageBeamGeo = null;
    this.salvageWoodMat = null;
    this.salvageGoldMat = null;
    this.salvageCrossMat = null;
    this.salvageBeamMat = null;
    this.salvageGlowMat = null;
    this.salvageRingMat = null;
  }

  private clearDynamicEntities(): void {
    for (const p of this.props) {
      this.scene.remove(p.group);
    }
    this.props.length = 0;

    if (this.lotus) {
      this.scene.remove(this.lotus.group);
      this.lotus = null;
    }

    for (const b of this.salvageBarrels) {
      this.scene.remove(b.group);
    }
    this.salvageBarrels.length = 0;

    for (const r of this.relics) {
      this.scene.remove(r.group);
    }
    this.relics.length = 0;

    for (const fx of this.effects) {
      this.scene.remove(fx.ring);
      fx.ringMat.dispose();
      for (const pt of fx.particles) {
        this.scene.remove(pt.mesh);
      }
    }
    this.effects.length = 0;
  }

  private applyRelicBiomeTint(config: BiomeConfig): void {
    const accent = new THREE.Color(config.atmosphere.accentColor);
    const gold = new THREE.Color(0xffd56b);
    const blendedGlow = gold.clone().lerp(accent, 0.32);
    const gemColor = accent.clone().lerp(new THREE.Color(0xffffff), 0.25);

    this.relicGemMat.color.copy(gemColor);
    this.relicGemMat.emissive.copy(accent);
    this.relicBeamMat.color.copy(blendedGlow);
    this.relicRingMat.color.copy(blendedGlow);
    this.relicGlowMat.color.copy(blendedGlow);
  }

  private buildBiomeResources(): void {
    const blastKind = this.getActiveBlastMeta().kind;

    // 1. Explosive prop resources for the active biome
    if (blastKind === 'frost') {
      this.cryoBaseGeo = this.trackDisposable(
        new THREE.CylinderGeometry(0.46, 0.62, 0.24, 6),
      );
      this.cryoMainGeo = this.trackDisposable(
        new THREE.ConeGeometry(0.32, 1.48, 6),
      );
      this.cryoSideGeo = this.trackDisposable(
        new THREE.ConeGeometry(0.18, 0.94, 5),
      );
      this.cryoCoreGeo = this.trackDisposable(
        new THREE.OctahedronGeometry(0.2, 0),
      );

      this.cryoBaseMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: 0x365b78,
          emissive: 0x163854,
          emissiveIntensity: 0.35,
          roughness: 0.55,
          metalness: 0.18,
        }),
      );
      this.cryoCrystalMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: 0x9ef4ff,
          emissive: 0x35c9f0,
          emissiveIntensity: 0.72,
          roughness: 0.16,
          metalness: 0.22,
        }),
      );
      this.cryoCoreMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: 0xeaffff,
          emissive: 0x70f0ff,
          emissiveIntensity: 1.2,
          roughness: 0.12,
        }),
      );
      this.propGlowMat = this.trackDisposable(
        new THREE.SpriteMaterial({
          map: getGlowSpriteTexture(),
          color: 0x6ceeff,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      this.propRingMat = this.trackDisposable(
        new THREE.MeshBasicMaterial({
          color: 0x78f0ff,
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
    } else if (blastKind === 'naval') {
      // Bulged naval oak gunpowder barrel profile
      const kegPts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.37, 0.03),
        new THREE.Vector2(0.47, 0.28),
        new THREE.Vector2(0.5, 0.54),
        new THREE.Vector2(0.47, 0.8),
        new THREE.Vector2(0.37, 1.05),
        new THREE.Vector2(0.0, 1.08),
      ];
      this.kegBodyGeo = this.trackDisposable(new THREE.LatheGeometry(kegPts, 14));
      this.kegHoopGeo = this.trackDisposable(
        new THREE.TorusGeometry(0.47, 0.04, 7, 18),
      );
      this.kegStripeGeo = this.trackDisposable(
        new THREE.CylinderGeometry(0.505, 0.505, 0.19, 14, 1, true),
      );
      this.kegFuseGeo = this.trackDisposable(
        new THREE.CylinderGeometry(0.032, 0.042, 0.34, 6),
      );
      this.kegSparkGeo = this.trackDisposable(
        new THREE.OctahedronGeometry(0.19, 0),
      );

      this.kegOakMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: 0x6e472b,
          emissive: 0x261206,
          emissiveIntensity: 0.22,
          roughness: 0.78,
          metalness: 0.08,
        }),
      );
      this.kegIronMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: 0x3b3d42,
          emissive: 0x16171a,
          emissiveIntensity: 0.2,
          roughness: 0.4,
          metalness: 0.72,
        }),
      );
      this.kegDangerMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: 0xd9382e,
          emissive: 0x8a1a14,
          emissiveIntensity: 0.55,
          roughness: 0.45,
          metalness: 0.12,
        }),
      );
      this.kegSparkMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: 0xffe285,
          emissive: 0xff5a26,
          emissiveIntensity: 1.25,
          roughness: 0.18,
        }),
      );
      this.propGlowMat = this.trackDisposable(
        new THREE.SpriteMaterial({
          map: getGlowSpriteTexture(),
          color: 0xff7a36,
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      this.propRingMat = this.trackDisposable(
        new THREE.MeshBasicMaterial({
          color: 0xff9445,
          transparent: true,
          opacity: 0.44,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
    } else {
      // Sculpted terracotta Sunstone amphora urn profile
      const urnPts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.32, 0.02),
        new THREE.Vector2(0.46, 0.34),
        new THREE.Vector2(0.5, 0.68),
        new THREE.Vector2(0.36, 0.96),
        new THREE.Vector2(0.24, 1.12),
        new THREE.Vector2(0.34, 1.26),
        new THREE.Vector2(0.28, 1.28),
      ];
      this.urnBodyGeo = this.trackDisposable(new THREE.LatheGeometry(urnPts, 14));
      this.urnBandGeo = this.trackDisposable(
        new THREE.TorusGeometry(0.49, 0.045, 7, 18),
      );
      this.urnCoreGeo = this.trackDisposable(
        new THREE.OctahedronGeometry(0.22, 0),
      );
      this.urnTerraMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: 0xb85237,
          emissive: 0x5c1a0c,
          emissiveIntensity: 0.35,
          roughness: 0.72,
          metalness: 0.08,
        }),
      );
      this.urnGoldMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: PALETTE.goldInlay,
          emissive: 0x8f5510,
          emissiveIntensity: 0.35,
          roughness: 0.32,
          metalness: 0.65,
        }),
      );
      this.urnEmberMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: 0xffd175,
          emissive: 0xff7029,
          emissiveIntensity: 1.05,
          roughness: 0.2,
        }),
      );
      this.propGlowMat = this.trackDisposable(
        new THREE.SpriteMaterial({
          map: getGlowSpriteTexture(),
          color: 0xff8a3d,
          transparent: true,
          opacity: 0.68,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      this.propRingMat = this.trackDisposable(
        new THREE.MeshBasicMaterial({
          color: 0xff8b45,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
    }

    // 2. Healing mechanic resources for the active biome
    if (this.biome.healingStyle === 'thermalSpring') {
      this.buildThermalSpringVisual();
    } else if (this.biome.healingStyle === 'salvageBarrel') {
      this.salvageCrateGeo = this.trackDisposable(
        new THREE.BoxGeometry(0.96, 0.72, 0.96),
      );
      this.salvageTrimXGeo = this.trackDisposable(
        new THREE.BoxGeometry(1.02, 0.14, 1.02),
      );
      this.salvageTrimZGeo = this.trackDisposable(
        new THREE.BoxGeometry(0.16, 0.78, 1.02),
      );
      this.salvageCrossVGeo = this.trackDisposable(
        new THREE.BoxGeometry(0.16, 0.56, 0.14),
      );
      this.salvageCrossHGeo = this.trackDisposable(
        new THREE.BoxGeometry(0.56, 0.16, 0.14),
      );
      this.salvageBeamGeo = this.trackDisposable(
        new THREE.CylinderGeometry(0.24, 0.62, 5.2, 14, 1, true),
      );

      this.salvageWoodMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: 0x875c36,
          emissive: 0x2b1909,
          emissiveIntensity: 0.25,
          roughness: 0.68,
          metalness: 0.1,
        }),
      );
      this.salvageGoldMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: 0xf7cf78,
          emissive: 0xb87e1c,
          emissiveIntensity: 0.42,
          roughness: 0.28,
          metalness: 0.68,
        }),
      );
      this.salvageCrossMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: 0x76f7b5,
          emissive: 0x2bd68a,
          emissiveIntensity: 1.05,
          roughness: 0.18,
          metalness: 0.18,
        }),
      );
      this.salvageBeamMat = this.trackDisposable(
        new THREE.MeshBasicMaterial({
          color: 0x6ff5c0,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      this.salvageGlowMat = this.trackDisposable(
        new THREE.SpriteMaterial({
          map: getGlowSpriteTexture(),
          color: 0x72f7be,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      this.salvageRingMat = this.trackDisposable(
        new THREE.MeshBasicMaterial({
          color: 0x6ef0be,
          transparent: true,
          opacity: 0.56,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
    } else {
      // Oasis Healing Lotus (default / Desert)
      this.lotusPetalGeo = this.trackDisposable(
        new THREE.ConeGeometry(0.24, 0.68, 5),
      );
      this.lotusCoreGeo = this.trackDisposable(
        new THREE.OctahedronGeometry(0.24, 0),
      );
      this.lotusBeamGeo = this.trackDisposable(
        new THREE.CylinderGeometry(0.26, 0.65, 5.2, 14, 1, true),
      );
      this.lotusOuterPetalMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: 0x4fd1a5,
          emissive: 0x1b7a5e,
          emissiveIntensity: 0.55,
          roughness: 0.35,
        }),
      );
      this.lotusInnerPetalMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: 0xffe49e,
          emissive: 0xe6a637,
          emissiveIntensity: 0.72,
          roughness: 0.28,
        }),
      );
      this.lotusBeamMat = this.trackDisposable(
        new THREE.MeshBasicMaterial({
          color: 0x7df5cf,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      this.lotusGlowMat = this.trackDisposable(
        new THREE.SpriteMaterial({
          map: getGlowSpriteTexture(),
          color: 0x6ef0c5,
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
    }
  }

  private buildThermalSpringVisual(): void {
    const hz = this.biome.layout.hazardZone;
    const group = new THREE.Group();
    group.position.set(hz.x, 0, hz.z);

    const outerGeo = this.trackDisposable(
      new THREE.RingGeometry(hz.radius - 0.52, hz.radius - 0.18, 48),
    );
    const outerRingMat = this.trackDisposable(
      new THREE.MeshBasicMaterial({
        color: 0x78ffe4,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const outerRing = new THREE.Mesh(outerGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.08;
    group.add(outerRing);

    const chargeGeo = this.trackDisposable(
      new THREE.CircleGeometry(hz.radius - 0.45, 44),
    );
    const chargeDiscMat = this.trackDisposable(
      new THREE.MeshBasicMaterial({
        color: 0xffd782,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const chargeDisc = new THREE.Mesh(chargeGeo, chargeDiscMat);
    chargeDisc.rotation.x = -Math.PI / 2;
    chargeDisc.position.y = 0.065;
    chargeDisc.scale.setScalar(0.01);
    group.add(chargeDisc);

    const centerHaloMat = this.trackDisposable(
      new THREE.SpriteMaterial({
        map: getGlowSpriteTexture(),
        color: 0x8efce8,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const centerHalo = new THREE.Sprite(centerHaloMat);
    centerHalo.position.y = 1.35;
    centerHalo.scale.set(4.2, 4.2, 1);
    group.add(centerHalo);

    const steamPuffMat = this.trackDisposable(
      new THREE.MeshBasicMaterial({
        color: 0xe8fbff,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      }),
    );

    const puffs: SteamPuffParticle[] = [];
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + 0.4;
      const dist = (0.28 + (i % 3) * 0.22) * (hz.radius - 0.9);
      const mesh = new THREE.Mesh(this.steamGeo, steamPuffMat);
      const offsetX = Math.cos(angle) * dist;
      const offsetZ = Math.sin(angle) * dist;
      mesh.position.set(offsetX, 0.2 + (i / 6) * 2.6, offsetZ);
      group.add(mesh);
      puffs.push({
        mesh,
        offsetX,
        offsetZ,
        riseSpeed: 0.72 + (i % 3) * 0.18,
        phase: i / 6,
      });
    }

    this.scene.add(group);
    this.thermalSpringVisual = {
      group,
      outerRing,
      outerRingMat,
      chargeDisc,
      chargeDiscMat,
      centerHalo,
      centerHaloMat,
      steamPuffMat,
      puffs,
      pulseTime: 0,
    };
  }

  private updateThermalSpring(
    playerX: number,
    playerZ: number,
    dt: number,
  ): {
    healed: boolean;
    pos: { x: number; z: number } | null;
    label: string;
    charge: number;
  } {
    const hz = this.biome.layout.hazardZone;
    let healed = false;
    let pos: { x: number; z: number } | null = null;
    let label = '';

    if (this.springCooldown > 0) {
      this.springCooldown = Math.max(0, this.springCooldown - dt);
      this.springCharge = 0;
    } else {
      const inside = isInsideHazardZone(playerX, playerZ);
      if (inside) {
        this.springCharge = Math.min(
          1,
          this.springCharge + dt / THERMAL_CHARGE_DURATION,
        );
        if (this.springCharge >= 1) {
          healed = true;
          pos = { x: hz.x, z: hz.z };
          label = 'THERMAL THAW • +1 HP!';
          this.springCharge = 0;
          this.springCooldown = THERMAL_COOLDOWN_SECONDS;
          this.spawnThermalSteamBurst(hz.x, hz.z, hz.radius);
        }
      } else if (this.springCharge > 0) {
        this.springCharge = Math.max(
          0,
          this.springCharge - dt * THERMAL_DRAIN_RATE,
        );
      }
    }

    if (this.thermalSpringVisual) {
      const vis = this.thermalSpringVisual;
      vis.pulseTime += dt;
      const ready = this.springCooldown <= 0;
      const pulse = 1 + Math.sin(vis.pulseTime * (ready ? 3.2 : 1.4)) * 0.03;
      vis.outerRing.scale.setScalar(pulse);
      vis.outerRingMat.opacity = ready
        ? 0.48 + this.springCharge * 0.36 + Math.sin(vis.pulseTime * 3.8) * 0.08
        : 0.14;
      vis.outerRingMat.color.setHex(
        this.springCharge > 0.02 ? 0xffcf78 : 0x78ffe4,
      );

      vis.chargeDisc.scale.setScalar(Math.max(0.01, this.springCharge));
      vis.chargeDiscMat.opacity =
        this.springCharge > 0.01 ? 0.18 + this.springCharge * 0.34 : 0;

      vis.centerHaloMat.opacity = ready
        ? 0.42 + Math.sin(vis.pulseTime * 2.8) * 0.12
        : 0.08;
      const haloScale = ready ? 4.0 + this.springCharge * 1.4 : 2.6;
      vis.centerHalo.scale.set(haloScale, haloScale, 1);

      vis.steamPuffMat.opacity = ready ? 0.36 + this.springCharge * 0.18 : 0.1;
      for (const puff of vis.puffs) {
        puff.phase = (puff.phase + dt * (ready ? 0.32 : 0.12) * puff.riseSpeed) % 1;
        const height = 0.2 + puff.phase * 2.8;
        const sway = Math.sin(vis.pulseTime * 1.8 + puff.offsetX) * 0.22;
        puff.mesh.position.set(
          puff.offsetX + sway,
          height,
          puff.offsetZ + Math.cos(vis.pulseTime * 1.6 + puff.offsetZ) * 0.22,
        );
        const s = (0.55 + puff.phase * 0.95) * (1 - puff.phase * 0.55);
        puff.mesh.scale.setScalar(Math.max(0.05, s));
      }
    }

    return {
      healed,
      pos,
      label,
      charge: this.springCharge,
    };
  }

  private updateOasisLotus(
    playerX: number,
    playerZ: number,
    playerRadius: number,
    dt: number,
  ): {
    healed: boolean;
    pos: { x: number; z: number } | null;
    label: string;
  } {
    if (!this.lotus) {
      this.lotusSpawnTimer -= dt;
      if (this.lotusSpawnTimer <= 0) {
        this.spawnOasisLotus();
      }
      return { healed: false, pos: null, label: '' };
    }

    this.lotus.phase += dt;
    this.lotus.group.rotation.y += dt * 1.1;
    this.lotus.group.position.y = 0.14 + Math.sin(this.lotus.phase * 3.0) * 0.1;

    const dx = playerX - this.lotus.x;
    const dz = playerZ - this.lotus.z;
    const collectDist = playerRadius + 1.05;
    if (dx * dx + dz * dz <= collectDist * collectDist) {
      const pos = { x: this.lotus.x, z: this.lotus.z };
      this.scene.remove(this.lotus.group);
      this.lotus = null;
      this.lotusSpawnTimer = 26;
      this.spawnHealPickupBurst(pos.x, pos.z, 0x6ef0c5);
      return {
        healed: true,
        pos,
        label: 'OASIS LOTUS • +1 HP & SURGE!',
      };
    }

    return { healed: false, pos: null, label: '' };
  }

  private updateSalvageBarrels(
    playerX: number,
    playerZ: number,
    playerRadius: number,
    dt: number,
  ): {
    healed: boolean;
    pos: { x: number; z: number } | null;
    label: string;
  } {
    if (this.salvageBarrels.length < SALVAGE_MAX_ACTIVE) {
      this.salvageSpawnTimer -= dt;
      if (this.salvageSpawnTimer <= 0) {
        this.trySpawnSalvageBarrel(playerX, playerZ);
        this.salvageSpawnTimer = SALVAGE_RESPAWN_INTERVAL;
      }
    }

    for (let i = this.salvageBarrels.length - 1; i >= 0; i--) {
      const b = this.salvageBarrels[i];
      b.phase += dt;
      b.visual.position.y = 0.24 + Math.sin(b.phase * 2.6) * 0.14;
      b.visual.rotation.z = Math.sin(b.phase * 2.0) * 0.1;
      b.visual.rotation.x = Math.cos(b.phase * 1.6) * 0.08;
      b.crossGroup.rotation.y += dt * 2.2;
      b.crossGroup.position.y = 1.15 + Math.sin(b.phase * 3.6) * 0.08;
      b.ring.scale.setScalar(0.95 + Math.sin(b.phase * 3.2) * 0.08);

      const dx = playerX - b.x;
      const dz = playerZ - b.z;
      const collectDist = playerRadius + 1.25;
      if (dx * dx + dz * dz <= collectDist * collectDist) {
        const pos = { x: b.x, z: b.z };
        this.scene.remove(b.group);
        this.salvageBarrels.splice(i, 1);
        this.spawnHealPickupBurst(pos.x, pos.z, 0x72f7be);
        return {
          healed: true,
          pos,
          label: 'HULL REPAIRED • +1 HP!',
        };
      }
    }

    return { healed: false, pos: null, label: '' };
  }

  private detonatePropAt(index: number): UrnBlastEvent {
    const p = this.props[index];
    this.scene.remove(p.group);
    this.props.splice(index, 1);

    const label =
      p.kind === 'frost'
        ? 'CRYO SHATTER!'
        : p.kind === 'naval'
          ? 'KEG BLAST!'
          : 'URN BLAST!';
    this.spawnBlastEffect(p.x, p.z, URN_BLAST_RADIUS, p.kind);
    return {
      x: p.x,
      z: p.z,
      radius: URN_BLAST_RADIUS,
      damage: URN_BLAST_DAMAGE,
      kind: p.kind,
      label,
    };
  }

  private spawnBlastEffect(
    x: number,
    z: number,
    maxRadius: number,
    kind: BlastKind,
  ): void {
    const ringColor =
      kind === 'frost' ? 0x78f0ff : kind === 'naval' ? 0xff9438 : 0xff8c3b;
    const ringMat = new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.blastRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.1, z);
    ring.scale.setScalar(0.5);
    this.scene.add(ring);

    const particles: BlastEffect['particles'] = [];
    const count = kind === 'naval' ? 16 : kind === 'frost' ? 14 : 12;

    for (let i = 0; i < count; i++) {
      const isWaterPlume = kind === 'naval' && i % 2 === 0;
      const mat =
        kind === 'frost'
          ? this.frostShardMat
          : isWaterPlume
            ? this.waterPlumeMat
            : this.fireEmberMat;
      const mesh = new THREE.Mesh(this.emberGeo, mat);
      mesh.position.set(x, 0.65, z);
      if (isWaterPlume) {
        mesh.scale.setScalar(1.25);
      }
      this.scene.add(mesh);

      const a = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const spd = isWaterPlume
        ? 2.8 + Math.random() * 3.4
        : 4.2 + Math.random() * 4.5;
      const vy = isWaterPlume
        ? 7.2 + Math.random() * 3.8
        : 4.5 + Math.random() * 3.5;

      particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy,
        vz: Math.sin(a) * spd,
        gravity: isWaterPlume ? 16 : 14,
      });
    }

    this.effects.push({
      ring,
      ringMat,
      particles,
      life: 0.5,
      maxLife: 0.5,
      maxRadius,
    });
  }

  private spawnThermalSteamBurst(x: number, z: number, radius: number): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x8efce8,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.blastRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.14, z);
    ring.scale.setScalar(0.6);
    this.scene.add(ring);

    const particles: BlastEffect['particles'] = [];
    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(this.steamGeo, this.steamBurstMat);
      const a = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
      const r = Math.random() * (radius * 0.55);
      mesh.position.set(x + Math.cos(a) * r, 0.35, z + Math.sin(a) * r);
      this.scene.add(mesh);
      particles.push({
        mesh,
        vx: Math.cos(a) * (1.2 + Math.random() * 1.8),
        vy: 3.4 + Math.random() * 2.4,
        vz: Math.sin(a) * (1.2 + Math.random() * 1.8),
        gravity: 2.2,
      });
    }

    this.effects.push({
      ring,
      ringMat,
      particles,
      life: 0.85,
      maxLife: 0.85,
      maxRadius: radius * 1.25,
    });
  }

  private spawnHealPickupBurst(x: number, z: number, colorHex: number): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.blastRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.12, z);
    ring.scale.setScalar(0.45);
    this.scene.add(ring);

    const particles: BlastEffect['particles'] = [];
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(this.emberGeo, this.healSparkMat);
      mesh.position.set(x, 0.65, z);
      this.scene.add(mesh);
      const a = (i / 8) * Math.PI * 2;
      const spd = 2.6 + Math.random() * 2.2;
      particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 3.8 + Math.random() * 2.2,
        vz: Math.sin(a) * spd,
        gravity: 9.5,
      });
    }

    this.effects.push({
      ring,
      ringMat,
      particles,
      life: 0.45,
      maxLife: 0.45,
      maxRadius: 3.6,
    });
  }

  private trySpawnExplosiveProp(playerX: number, playerZ: number): void {
    if (!this.propGlowMat || !this.propRingMat) return;
    const hz = this.biome.layout.hazardZone;
    const blastKind = this.getActiveBlastMeta().kind;

    for (let attempt = 0; attempt < 24; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 10 + Math.random() * (ARENA_RADIUS - 17);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      // Avoid player, active biome hazardZone, static walls/pillars, and other props
      if ((x - playerX) ** 2 + (z - playerZ) ** 2 < 8.5 * 8.5) continue;
      if ((x - hz.x) ** 2 + (z - hz.z) ** 2 < (hz.radius + 2.5) ** 2) continue;
      if (intersectsArenaStatics(x, z, 2.0)) continue;
      if (this.props.some((u) => (u.x - x) ** 2 + (u.z - z) ** 2 < 9.5 * 9.5)) {
        continue;
      }

      const group = new THREE.Group();
      const visual = new THREE.Group();
      let coreMesh: THREE.Mesh;

      if (
        blastKind === 'frost' &&
        this.cryoBaseGeo &&
        this.cryoMainGeo &&
        this.cryoSideGeo &&
        this.cryoCoreGeo &&
        this.cryoBaseMat &&
        this.cryoCrystalMat &&
        this.cryoCoreMat
      ) {
        const base = new THREE.Mesh(this.cryoBaseGeo, this.cryoBaseMat);
        base.position.y = 0.12;
        base.receiveShadow = true;

        const mainSpire = new THREE.Mesh(this.cryoMainGeo, this.cryoCrystalMat);
        mainSpire.position.y = 0.84;
        mainSpire.castShadow = true;
        visual.add(base, mainSpire);

        for (let s = 0; s < 3; s++) {
          const sa = (s / 3) * Math.PI * 2 + 0.45;
          const side = new THREE.Mesh(this.cryoSideGeo, this.cryoCrystalMat);
          side.position.set(Math.cos(sa) * 0.32, 0.48, Math.sin(sa) * 0.32);
          side.rotation.z = -Math.cos(sa) * 0.42;
          side.rotation.x = Math.sin(sa) * 0.42;
          side.castShadow = true;
          visual.add(side);
        }

        coreMesh = new THREE.Mesh(this.cryoCoreGeo, this.cryoCoreMat);
        coreMesh.position.y = 1.62;
        visual.add(coreMesh);
      } else if (
        blastKind === 'naval' &&
        this.kegBodyGeo &&
        this.kegHoopGeo &&
        this.kegStripeGeo &&
        this.kegFuseGeo &&
        this.kegSparkGeo &&
        this.kegOakMat &&
        this.kegIronMat &&
        this.kegDangerMat &&
        this.kegSparkMat
      ) {
        const body = new THREE.Mesh(this.kegBodyGeo, this.kegOakMat);
        body.castShadow = true;
        body.receiveShadow = true;

        const hoopLow = new THREE.Mesh(this.kegHoopGeo, this.kegIronMat);
        hoopLow.rotation.x = Math.PI / 2;
        hoopLow.position.y = 0.28;

        const hoopHigh = new THREE.Mesh(this.kegHoopGeo, this.kegIronMat);
        hoopHigh.rotation.x = Math.PI / 2;
        hoopHigh.position.y = 0.8;

        const dangerStripe = new THREE.Mesh(
          this.kegStripeGeo,
          this.kegDangerMat,
        );
        dangerStripe.position.y = 0.54;

        const fuse = new THREE.Mesh(this.kegFuseGeo, this.kegIronMat);
        fuse.position.set(0.05, 1.18, 0);
        fuse.rotation.z = -0.26;

        coreMesh = new THREE.Mesh(this.kegSparkGeo, this.kegSparkMat);
        coreMesh.position.set(0.11, 1.38, 0);

        visual.add(body, hoopLow, hoopHigh, dangerStripe, fuse, coreMesh);
      } else if (
        this.urnBodyGeo &&
        this.urnBandGeo &&
        this.urnCoreGeo &&
        this.urnTerraMat &&
        this.urnGoldMat &&
        this.urnEmberMat
      ) {
        const body = new THREE.Mesh(this.urnBodyGeo, this.urnTerraMat);
        body.castShadow = true;
        body.receiveShadow = true;

        const band = new THREE.Mesh(this.urnBandGeo, this.urnGoldMat);
        band.rotation.x = Math.PI / 2;
        band.position.y = 0.66;

        coreMesh = new THREE.Mesh(this.urnCoreGeo, this.urnEmberMat);
        coreMesh.position.y = 1.38;

        visual.add(body, band, coreMesh);
      } else {
        return;
      }

      const halo = new THREE.Sprite(this.propGlowMat);
      halo.position.y = blastKind === 'frost' ? 1.4 : 1.35;
      halo.scale.set(1.7, 1.7, 1);
      visual.add(halo);

      const ring = new THREE.Mesh(this.propRingGeo, this.propRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;

      group.add(visual, ring);
      group.position.set(x, 0, z);
      this.scene.add(group);

      this.props.push({
        group,
        visual,
        halo,
        ring,
        coreMesh,
        x,
        z,
        radius: 0.78,
        phase: Math.random() * Math.PI * 2,
        kind: blastKind,
      });
      return;
    }
  }

  private spawnOasisLotus(): void {
    if (
      !this.lotusPetalGeo ||
      !this.lotusCoreGeo ||
      !this.lotusBeamGeo ||
      !this.lotusOuterPetalMat ||
      !this.lotusInnerPetalMat ||
      !this.lotusBeamMat ||
      !this.lotusGlowMat
    ) {
      return;
    }

    const group = new THREE.Group();

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const p = new THREE.Mesh(this.lotusPetalGeo, this.lotusOuterPetalMat);
      p.position.set(Math.cos(a) * 0.42, 0.22, Math.sin(a) * 0.42);
      p.rotation.z = -Math.cos(a) * 0.95;
      p.rotation.x = Math.sin(a) * 0.95;
      group.add(p);
    }

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.25;
      const p = new THREE.Mesh(this.lotusPetalGeo, this.lotusInnerPetalMat);
      p.scale.setScalar(0.72);
      p.position.set(Math.cos(a) * 0.24, 0.36, Math.sin(a) * 0.24);
      p.rotation.z = -Math.cos(a) * 0.52;
      p.rotation.x = Math.sin(a) * 0.52;
      group.add(p);
    }

    const core = new THREE.Mesh(this.lotusCoreGeo, this.lotusInnerPetalMat);
    core.position.y = 0.46;

    const beam = new THREE.Mesh(this.lotusBeamGeo, this.lotusBeamMat);
    beam.position.y = 2.6;

    const halo = new THREE.Sprite(this.lotusGlowMat);
    halo.position.y = 0.55;
    halo.scale.set(2.3, 2.3, 1);

    group.add(core, beam, halo);
    const hz = this.biome.layout.hazardZone;
    const x = hz.x + 0.3;
    const z = hz.z + 0.3;
    group.position.set(x, 0.14, z);
    this.scene.add(group);

    this.lotus = {
      group,
      x,
      z,
      phase: 0,
    };
  }

  private trySpawnSalvageBarrel(playerX: number, playerZ: number): void {
    if (
      !this.salvageCrateGeo ||
      !this.salvageTrimXGeo ||
      !this.salvageTrimZGeo ||
      !this.salvageCrossVGeo ||
      !this.salvageCrossHGeo ||
      !this.salvageBeamGeo ||
      !this.salvageWoodMat ||
      !this.salvageGoldMat ||
      !this.salvageCrossMat ||
      !this.salvageBeamMat ||
      !this.salvageGlowMat ||
      !this.salvageRingMat
    ) {
      return;
    }

    for (let attempt = 0; attempt < 24; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 9 + Math.random() * (ARENA_RADIUS - 16);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      if ((x - playerX) ** 2 + (z - playerZ) ** 2 < 9.0 * 9.0) continue;
      if (intersectsArenaStatics(x, z, 2.2)) continue;
      if (this.props.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 5.5 * 5.5)) {
        continue;
      }
      if (
        this.salvageBarrels.some(
          (b) => (b.x - x) ** 2 + (b.z - z) ** 2 < 10.5 * 10.5,
        )
      ) {
        continue;
      }

      const group = new THREE.Group();
      const visual = new THREE.Group();

      const crate = new THREE.Mesh(this.salvageCrateGeo, this.salvageWoodMat);
      crate.position.y = 0.36;
      crate.castShadow = true;

      const trimBottom = new THREE.Mesh(
        this.salvageTrimXGeo,
        this.salvageGoldMat,
      );
      trimBottom.position.y = 0.08;
      const trimTop = new THREE.Mesh(this.salvageTrimXGeo, this.salvageGoldMat);
      trimTop.position.y = 0.64;
      const strap = new THREE.Mesh(this.salvageTrimZGeo, this.salvageGoldMat);
      strap.position.y = 0.36;

      const crossGroup = new THREE.Group();
      const crossV = new THREE.Mesh(
        this.salvageCrossVGeo,
        this.salvageCrossMat,
      );
      const crossH = new THREE.Mesh(
        this.salvageCrossHGeo,
        this.salvageCrossMat,
      );
      crossGroup.add(crossV, crossH);
      crossGroup.position.y = 1.15;

      const halo = new THREE.Sprite(this.salvageGlowMat);
      halo.position.y = 1.1;
      halo.scale.set(2.4, 2.4, 1);

      visual.add(crate, trimBottom, trimTop, strap, crossGroup, halo);

      const beam = new THREE.Mesh(this.salvageBeamGeo, this.salvageBeamMat);
      beam.position.y = 2.6;

      const ring = new THREE.Mesh(this.propRingGeo, this.salvageRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      ring.scale.setScalar(1.25);

      group.add(visual, beam, ring);
      group.position.set(x, 0, z);
      this.scene.add(group);

      this.salvageBarrels.push({
        group,
        visual,
        crossGroup,
        ring,
        x,
        z,
        phase: Math.random() * Math.PI * 2,
      });
      return;
    }
  }
}
