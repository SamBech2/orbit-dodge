import * as THREE from 'three';
import { getGlowSpriteTexture } from '../game/textures';

export interface ShardPickup {
  group: THREE.Group;
  crystal: THREE.Mesh;
  groundRing: THREE.Mesh;
  glowSprite: THREE.Sprite;
  orbitRing: THREE.Mesh | null;
  x: number;
  z: number;
  xpValue: number;
  scoreValue: number;
  isGold: boolean;
  isMega: boolean;
  mergedCount: number;
  age: number;
  magnetized: boolean;
}

export interface CollectedResult {
  xp: number;
  score: number;
  count: number;
  hasGold: boolean;
  hasMega: boolean;
}

const MERGE_CHECK_INTERVAL = 0.45;
const MERGE_RADIUS = 4.4;
const MERGE_RADIUS_SQ = MERGE_RADIUS * MERGE_RADIUS;
const MERGE_MIN_CLUSTER = 3;

/**
 * Manages luminous XP crystal pickups with bloom-ready emissive materials,
 * additive glow sprites, pulsing ground rings, and automatic Mega Shard
 * clustering so dropped XP stays unmistakably visible across all 6 biomes.
 */
export class PickupManager {
  private readonly scene: THREE.Scene;

  // Shared geometries
  private readonly crystalGeo: THREE.OctahedronGeometry;
  private readonly groundRingGeo: THREE.RingGeometry;
  private readonly orbitRingGeo: THREE.TorusGeometry;

  // High-contrast bloom-ready materials (distinct neon violet-magenta for XP,
  // hot solar gold for Gold Shards, radiant prism-gold for merged Mega Shards)
  private readonly xpMaterial: THREE.MeshStandardMaterial;
  private readonly goldMaterial: THREE.MeshStandardMaterial;
  private readonly megaMaterial: THREE.MeshStandardMaterial;
  private readonly xpRingMat: THREE.MeshBasicMaterial;
  private readonly goldRingMat: THREE.MeshBasicMaterial;
  private readonly megaRingMat: THREE.MeshBasicMaterial;
  private readonly xpGlowMat: THREE.SpriteMaterial;
  private readonly goldGlowMat: THREE.SpriteMaterial;
  private readonly megaGlowMat: THREE.SpriteMaterial;
  private readonly orbitRingMat: THREE.MeshBasicMaterial;

  private readonly pickups: ShardPickup[] = [];
  private mergeTimer = MERGE_CHECK_INTERVAL;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const glowTex = getGlowSpriteTexture();

    this.crystalGeo = new THREE.OctahedronGeometry(0.42, 0);
    this.groundRingGeo = new THREE.RingGeometry(0.42, 0.64, 24);
    this.orbitRingGeo = new THREE.TorusGeometry(0.72, 0.055, 8, 28);

    // Vivid electric magenta-violet stands out against all 6 biome floors
    // (Desert gold, Tundra ice, Rainforest green, Alpine meadow, Volcanic basalt, Ocean teal)
    this.xpMaterial = new THREE.MeshStandardMaterial({
      color: 0xf4a8ff,
      emissive: 0xd946ef,
      emissiveIntensity: 1.38,
      roughness: 0.22,
      metalness: 0.12,
    });
    this.goldMaterial = new THREE.MeshStandardMaterial({
      color: 0xfff099,
      emissive: 0xffb326,
      emissiveIntensity: 1.55,
      roughness: 0.2,
      metalness: 0.22,
    });
    this.megaMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xff4df0,
      emissiveIntensity: 1.85,
      roughness: 0.14,
      metalness: 0.25,
    });

    this.xpRingMat = new THREE.MeshBasicMaterial({
      color: 0xe879ff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.goldRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd152,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.megaRingMat = new THREE.MeshBasicMaterial({
      color: 0xff80ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.xpGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xe879ff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.goldGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffcc4d,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.megaGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffa6ff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.orbitRingMat = new THREE.MeshBasicMaterial({
      color: 0xffe47a,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  }

  public reset(): void {
    for (const p of this.pickups) {
      this.scene.remove(p.group);
    }
    this.pickups.length = 0;
    this.mergeTimer = MERGE_CHECK_INTERVAL;
  }

  public spawnShard(
    x: number,
    z: number,
    xpValue: number,
    isGold = false,
  ): void {
    this.createPickupEntity(
      x,
      z,
      isGold ? xpValue * 2 : xpValue,
      isGold ? 30 : 10,
      isGold,
      false,
      1,
    );
  }

  private createPickupEntity(
    x: number,
    z: number,
    xpValue: number,
    scoreValue: number,
    isGold: boolean,
    isMega: boolean,
    mergedCount: number,
  ): ShardPickup {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const crystalMat = isMega
      ? this.megaMaterial
      : isGold
        ? this.goldMaterial
        : this.xpMaterial;
    const crystal = new THREE.Mesh(this.crystalGeo, crystalMat);
    crystal.position.y = isMega ? 0.92 : 0.64;
    crystal.castShadow = true;
    crystal.scale.setScalar(0.1);
    group.add(crystal);

    const ringMat = isMega
      ? this.megaRingMat
      : isGold
        ? this.goldRingMat
        : this.xpRingMat;
    const groundRing = new THREE.Mesh(this.groundRingGeo, ringMat);
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.085;
    groundRing.scale.setScalar(isMega ? 1.85 : isGold ? 1.25 : 1.0);
    group.add(groundRing);

    const glowSprite = new THREE.Sprite(
      isMega ? this.megaGlowMat : isGold ? this.goldGlowMat : this.xpGlowMat,
    );
    glowSprite.position.y = crystal.position.y;
    const glowScale = isMega ? 3.2 : isGold ? 2.1 : 1.65;
    glowSprite.scale.set(glowScale, glowScale, 1);
    group.add(glowSprite);

    let orbitRing: THREE.Mesh | null = null;
    if (isMega) {
      orbitRing = new THREE.Mesh(this.orbitRingGeo, this.orbitRingMat);
      orbitRing.position.y = crystal.position.y;
      orbitRing.rotation.x = Math.PI * 0.35;
      group.add(orbitRing);
    }

    this.scene.add(group);

    const shard: ShardPickup = {
      group,
      crystal,
      groundRing,
      glowSprite,
      orbitRing,
      x,
      z,
      xpValue,
      scoreValue,
      isGold,
      isMega,
      mergedCount,
      age: 0,
      magnetized: false,
    };
    this.pickups.push(shard);
    return shard;
  }

  public updateAndCollect(
    playerX: number,
    playerZ: number,
    collectRadius: number,
    magnetRadius: number,
    magnetPullSpeed: number,
    dt: number,
  ): CollectedResult {
    const magnetRadiusSq = magnetRadius * magnetRadius;
    const collectRadiusSq = collectRadius * collectRadius;

    let xp = 0;
    let score = 0;
    let count = 0;
    let hasGold = false;
    let hasMega = false;

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.age += dt;

      const dx = playerX - p.x;
      const dz = playerZ - p.z;
      const distSq = dx * dx + dz * dz;

      if (distSq < collectRadiusSq) {
        xp += p.xpValue;
        score += p.scoreValue;
        count += 1;
        if (p.isGold) hasGold = true;
        if (p.isMega) hasMega = true;
        this.scene.remove(p.group);
        this.pickups.splice(i, 1);
        continue;
      }

      if (distSq < magnetRadiusSq) {
        p.magnetized = true;
        const dist = Math.sqrt(distSq) || 1;
        p.x += (dx / dist) * magnetPullSpeed * dt;
        p.z += (dz / dist) * magnetPullSpeed * dt;
      }

      const megaExtra = p.isMega
        ? Math.min(0.45, Math.max(0, p.mergedCount - 3) * 0.07)
        : 0;
      const targetScale = p.isMega
        ? 1.55 + megaExtra
        : p.isGold
          ? 1.24
          : 1.02;
      const curX = p.crystal.scale.x;
      const pop = Math.min(targetScale, curX + dt * 7.5);
      p.crystal.scale.set(pop * 0.9, pop * 1.42, pop * 0.9);

      const hoverY =
        (p.isMega ? 0.92 : 0.64) + Math.sin(p.age * 4.6) * (p.isMega ? 0.2 : 0.14);
      p.group.position.set(p.x, 0, p.z);
      p.crystal.position.y = hoverY;
      p.crystal.rotation.y += dt * (p.isMega ? 3.8 : 2.9);

      p.glowSprite.position.y = hoverY;
      const pulse = 1 + Math.sin(p.age * 5.4) * 0.14;
      const baseGlow = p.isMega ? 3.2 + megaExtra * 1.5 : p.isGold ? 2.1 : 1.65;
      p.glowSprite.scale.set(baseGlow * pulse, baseGlow * pulse, 1);

      const baseRing = p.isMega ? 1.85 + megaExtra * 0.6 : p.isGold ? 1.25 : 1.0;
      p.groundRing.scale.setScalar(baseRing * (0.94 + Math.sin(p.age * 4.8) * 0.1));
      p.groundRing.rotation.z += dt * (p.isMega ? 2.2 : 1.1);

      if (p.orbitRing) {
        p.orbitRing.position.y = hoverY;
        p.orbitRing.rotation.z += dt * 3.4;
        p.orbitRing.rotation.y += dt * 1.8;
        const ringScale = 1 + megaExtra * 0.45;
        p.orbitRing.scale.setScalar(ringScale);
      }
    }

    // Periodically merge clusters of uncollected shards into a bright Mega Shard
    this.mergeTimer -= dt;
    if (this.mergeTimer <= 0 && this.pickups.length >= MERGE_MIN_CLUSTER) {
      this.mergeTimer = MERGE_CHECK_INTERVAL;
      this.mergeNearbyClusters();
    }

    return { xp, score, count, hasGold, hasMega };
  }

  /**
   * Merges nearby un-magnetized shards (either into an existing Mega Shard or
   * whenever 3+ regular shards sit within MERGE_RADIUS) so leftover XP piles
   * consolidate into unmistakable high-value Mega Crystals.
   */
  private mergeNearbyClusters(): void {
    // 1. Absorb stray nearby shards into existing Mega Shards
    for (let i = 0; i < this.pickups.length; i++) {
      const mega = this.pickups[i];
      if (!mega.isMega || mega.magnetized) continue;
      for (let j = this.pickups.length - 1; j >= 0; j--) {
        if (j === i) continue;
        const other = this.pickups[j];
        if (other.magnetized || other.age < 0.35) continue;
        const dx = other.x - mega.x;
        const dz = other.z - mega.z;
        if (dx * dx + dz * dz <= MERGE_RADIUS_SQ) {
          mega.xpValue += other.xpValue;
          mega.scoreValue += other.scoreValue;
          mega.isGold = mega.isGold || other.isGold;
          mega.mergedCount += other.mergedCount;
          this.scene.remove(other.group);
          this.pickups.splice(j, 1);
          if (j < i) i -= 1;
        }
      }
    }

    // 2. Form new Mega Shards from clusters of 3+ un-magnetized shards
    for (let i = 0; i < this.pickups.length; i++) {
      const seed = this.pickups[i];
      if (seed.isMega || seed.magnetized || seed.age < 0.45) continue;

      const clusterIndices: number[] = [i];
      for (let j = i + 1; j < this.pickups.length; j++) {
        const cand = this.pickups[j];
        if (cand.isMega || cand.magnetized || cand.age < 0.35) continue;
        const dx = cand.x - seed.x;
        const dz = cand.z - seed.z;
        if (dx * dx + dz * dz <= MERGE_RADIUS_SQ) {
          clusterIndices.push(j);
        }
      }

      if (clusterIndices.length >= MERGE_MIN_CLUSTER) {
        let sumX = 0;
        let sumZ = 0;
        let totalXp = 0;
        let totalScore = 0;
        let anyGold = false;
        let totalMerged = 0;

        for (let k = clusterIndices.length - 1; k >= 0; k--) {
          const idx = clusterIndices[k];
          const s = this.pickups[idx];
          sumX += s.x;
          sumZ += s.z;
          totalXp += s.xpValue;
          totalScore += s.scoreValue;
          anyGold = anyGold || s.isGold;
          totalMerged += s.mergedCount;
          this.scene.remove(s.group);
          this.pickups.splice(idx, 1);
        }

        const n = clusterIndices.length;
        this.createPickupEntity(
          sumX / n,
          sumZ / n,
          totalXp,
          totalScore,
          anyGold,
          true,
          totalMerged,
        );
        // Merge at most one new cluster per tick for smooth frame pacing
        break;
      }
    }
  }

  public dispose(): void {
    this.reset();
    this.crystalGeo.dispose();
    this.groundRingGeo.dispose();
    this.orbitRingGeo.dispose();
    this.xpMaterial.dispose();
    this.goldMaterial.dispose();
    this.megaMaterial.dispose();
    this.xpRingMat.dispose();
    this.goldRingMat.dispose();
    this.megaRingMat.dispose();
    this.xpGlowMat.dispose();
    this.goldGlowMat.dispose();
    this.megaGlowMat.dispose();
    this.orbitRingMat.dispose();
  }
}
