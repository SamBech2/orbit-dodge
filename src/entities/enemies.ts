import * as THREE from 'three';
import { getRuneCircleTexture } from '../game/charTextures';
import {
  computeObstacleAvoidanceSteer,
  getActiveArenaLayout,
  getHazardZoneSpeedMultiplier,
  intersectsArenaStatics,
  resolveArenaStaticCollisions,
} from '../game/collision';
import {
  ARENA_RADIUS,
  ELITE_AFFIXES,
  ELITE_REWARD_MULTIPLIER,
  ENEMY_CONFIGS,
  PALETTE,
  SAFE_SPAWN_DISTANCE,
  VOLATILE_BLAST_RADIUS,
  VOLATILE_FUSE_SECONDS,
} from '../game/constants';
import type { BiomeId, EliteAffix, EnemyKind } from '../game/types';
import { buildEnemyRigForBiome, type CharacterRig } from './models';

function lerpAngle(from: number, to: number, alpha: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return from + diff * alpha;
}

export interface EnemyUpdateCallbacks {
  onAcolyteFire?: () => void;
  onBossMaterialize?: () => void;
  onWarlordSlam?: (x: number, z: number, radius: number) => void;
  onWarlordSummon?: (x: number, z: number) => void;
  onBossVortexPull?: (x: number, z: number, dt: number) => void;
  onBossVolley?: (biomeId: BiomeId, phase2: boolean) => void;
  onVenomTick?: (enemy: EnemyEntity, damage: number) => void;
  onEliteMaterialize?: (x: number, z: number, affix: EliteAffix) => void;
  onVolatileDetonate?: (x: number, z: number, radius: number) => void;
  getEnvModifier?: (
    x: number,
    z: number,
  ) => {
    speedMult: number;
    pushX: number;
    pushZ: number;
    frictionMult: number;
  };
}

/** Emitted when an elite dies so the engine can grant bonus rewards. */
export interface EliteKillEvent {
  x: number;
  z: number;
  affix: EliteAffix;
}

interface VolatileBlast {
  x: number;
  z: number;
  timer: number;
  duration: number;
  radius: number;
  ring: THREE.Mesh;
  fill: THREE.Mesh;
}

interface PendingSplit {
  kind: EnemyKind;
  wave: number;
  x: number;
  z: number;
}

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  rig: CharacterRig;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facingAngle: number;
  radius: number;
  speed: number;
  hp: number;
  maxHp: number;
  score: number;
  xp: number;
  baseColor: number;
  isRealmBoss: boolean;
  chillTimer: number;
  isChillTinted: boolean;
  chillRing: THREE.Mesh | null;
  venomTimer: number;
  venomTickTimer: number;
  isVenomTinted: boolean;
  venomRing: THREE.Mesh | null;
  venomRingPulse: number;
  statusTint: 'none' | 'chill' | 'venom' | 'both';
  hitFlashTimer: number;
  wasFlashing: boolean;
  popScale: number;
  shieldHitCooldown: number;
  behaviorPhase: number;
  // Lunge / Shield-Bash Charge / Telegraph state
  lungeTimer: number;
  lungeCooldown: number;
  attackCooldown: number;
  telegraphTimer: number;
  telegraphDuration: number;
  aimDirX: number;
  aimDirZ: number;
  aimLine: THREE.Mesh | null;
  // Biome Warlord radial slam & 50% HP summon state
  slamCircle: THREE.Mesh | null;
  slamFill: THREE.Mesh | null;
  summonTriggered: boolean;
  // Diegetic world-space HP bar for tough enemies (scorpion, juggernaut, warlord)
  hpBarGroup: THREE.Group | null;
  hpBarFill: THREE.Mesh | null;
  hpBarHeight: number;
  // Elite affix state
  elite: EliteAffix | null;
  eliteAura: THREE.Mesh | null;
  sizeScale: number;
}

export interface EnemyProjectile {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  life: number;
}

interface PendingSpawn {
  kind: EnemyKind;
  wave: number;
  x: number;
  z: number;
  timer: number;
  duration: number;
  isBoss: boolean;
  isRealmBoss: boolean;
  elite: EliteAffix | null;
  runeMesh: THREE.Mesh;
  runeMat: THREE.MeshBasicMaterial;
  outerSeal: THREE.Mesh;
  outerSealMat: THREE.MeshBasicMaterial;
  beamMesh: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  expand: boolean;
}

interface ImpactRing {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  maxRadius: number;
}

export class EnemyManager {
  public readonly enemies: EnemyEntity[] = [];
  public readonly enemyProjectiles: EnemyProjectile[] = [];

  private biomeId: BiomeId = 'desert';
  private biomeDifficultyScale = 1;
  private biomeSpeedScale = 1;

  private readonly scene: THREE.Scene;
  private readonly particleGeo: THREE.BoxGeometry;
  private readonly sandPuffGeo: THREE.SphereGeometry;
  private readonly runePlaneGeo: THREE.PlaneGeometry;
  private readonly beamGeo: THREE.CylinderGeometry;
  private readonly impactRingGeo: THREE.RingGeometry;
  private readonly chillRingGeo: THREE.RingGeometry;
  private readonly chillRingMat: THREE.MeshBasicMaterial;
  private readonly venomRingMat: THREE.MeshBasicMaterial;
  private readonly statusBaseEmissive = new WeakMap<
    THREE.MeshStandardMaterial | THREE.MeshToonMaterial,
    { emissive: number; intensity: number }
  >();
  private readonly acolyteShotGeo: THREE.OctahedronGeometry;
  private readonly acolyteShotMat: THREE.MeshStandardMaterial;
  private readonly aimLineGeo: THREE.PlaneGeometry;
  private readonly slamRingGeo: THREE.RingGeometry;
  private readonly slamFillGeo: THREE.CircleGeometry;
  private readonly hpBgGeo: THREE.PlaneGeometry;
  private readonly hpFillGeo: THREE.PlaneGeometry;
  private readonly hpBgMat: THREE.MeshBasicMaterial;

  private readonly pendingSpawns: PendingSpawn[] = [];
  private readonly particles: BurstParticle[] = [];
  private readonly impactRings: ImpactRing[] = [];
  private readonly volatileBlasts: VolatileBlast[] = [];
  private readonly pendingSplits: PendingSplit[] = [];
  private readonly eliteKills: EliteKillEvent[] = [];
  private nextId = 1;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.particleGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    this.sandPuffGeo = new THREE.SphereGeometry(0.28, 7, 7);
    this.runePlaneGeo = new THREE.PlaneGeometry(2.6, 2.6);
    this.beamGeo = new THREE.CylinderGeometry(0.45, 1.05, 8.5, 18, 1, true);
    this.impactRingGeo = new THREE.RingGeometry(0.72, 1.0, 32);
    this.chillRingGeo = new THREE.RingGeometry(0.84, 1.06, 20);
    this.chillRingMat = new THREE.MeshBasicMaterial({
      color: 0x7ef2ff,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.venomRingMat = new THREE.MeshBasicMaterial({
      color: 0x52f57c,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.acolyteShotGeo = new THREE.OctahedronGeometry(0.26, 0);
    this.acolyteShotMat = new THREE.MeshStandardMaterial({
      color: 0x9bd3ff,
      emissive: 0x4b87c4,
      emissiveIntensity: 0.78,
      roughness: 0.25,
      metalness: 0.1,
    });
    this.aimLineGeo = new THREE.PlaneGeometry(0.18, 1);
    this.slamRingGeo = new THREE.RingGeometry(0.88, 1.0, 40);
    this.slamFillGeo = new THREE.CircleGeometry(1.0, 36);
    this.hpBgGeo = new THREE.PlaneGeometry(1.5, 0.22);
    this.hpFillGeo = new THREE.PlaneGeometry(1.4, 0.14);
    this.hpBgMat = new THREE.MeshBasicMaterial({
      color: 0x241822,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });
  }

  public setBiome(biomeId: BiomeId, stageIndex = 0, ascensionCycle = 1): void {
    this.biomeId = biomeId;
    const ascBoost = Math.max(0, ascensionCycle - 1);
    this.biomeDifficultyScale =
      (1 + Math.max(0, stageIndex) * 0.45) * (1 + ascBoost * 0.35);
    this.biomeSpeedScale =
      (1 + Math.max(0, stageIndex) * 0.08) * (1 + ascBoost * 0.06);

    if (biomeId === 'tundra') {
      this.acolyteShotMat.color.setHex(0x9effed);
      this.acolyteShotMat.emissive.setHex(0x2fd6b8);
    } else if (biomeId === 'rainforest') {
      this.acolyteShotMat.color.setHex(0x8eff9c);
      this.acolyteShotMat.emissive.setHex(0x2ad665);
    } else if (biomeId === 'alpine') {
      this.acolyteShotMat.color.setHex(0xa8e6ff);
      this.acolyteShotMat.emissive.setHex(0x3ea8f5);
    } else if (biomeId === 'volcanic') {
      this.acolyteShotMat.color.setHex(0xffb36b);
      this.acolyteShotMat.emissive.setHex(0xff4d1f);
    } else if (biomeId === 'waterworld') {
      this.acolyteShotMat.color.setHex(0x8ef7ff);
      this.acolyteShotMat.emissive.setHex(0x22b5cf);
    } else {
      this.acolyteShotMat.color.setHex(0x9bd3ff);
      this.acolyteShotMat.emissive.setHex(0x4b87c4);
    }
  }

  public reset(): void {
    for (const enemy of this.enemies) {
      this.cleanupEnemy(enemy);
    }
    this.enemies.length = 0;

    for (const pending of this.pendingSpawns) {
      this.cleanupPendingSpawn(pending);
    }
    this.pendingSpawns.length = 0;

    for (const ep of this.enemyProjectiles) {
      this.scene.remove(ep.mesh);
    }
    this.enemyProjectiles.length = 0;

    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles.length = 0;

    for (const r of this.impactRings) {
      this.scene.remove(r.mesh);
      r.material.dispose();
    }
    this.impactRings.length = 0;

    for (const blast of this.volatileBlasts) {
      this.cleanupVolatileBlast(blast);
    }
    this.volatileBlasts.length = 0;
    this.pendingSplits.length = 0;
    this.eliteKills.length = 0;
  }

  /** Returns and clears elite deaths recorded since the last call. */
  public drainEliteKills(): EliteKillEvent[] {
    if (this.eliteKills.length === 0) return [];
    return this.eliteKills.splice(0, this.eliteKills.length);
  }

  public getActiveAndPendingCount(): number {
    return this.enemies.length + this.pendingSpawns.length;
  }

  public hasActiveRealmBoss(): boolean {
    for (const enemy of this.enemies) {
      if (enemy.isRealmBoss) return true;
    }
    for (const pending of this.pendingSpawns) {
      if (pending.isRealmBoss) return true;
    }
    return false;
  }

  /** Returns the primary active boss entity (Realm Boss preferred over Wave 5 Mini-Boss). */
  public getActiveBoss(): EnemyEntity | null {
    let fallback: EnemyEntity | null = null;
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      if (enemy.isRealmBoss) return enemy;
      if (enemy.kind === 'warlord') fallback = enemy;
    }
    return fallback;
  }

  /** Human-readable signature attack name for the active biome's Lord. */
  public getBossSignatureAttackName(biomeId = this.biomeId): string {
    switch (biomeId) {
      case 'tundra':
        return 'Glacial Frost Fan';
      case 'rainforest':
        return 'Venom Spiral Barrage';
      case 'alpine':
        return 'Diving Cyclone Charge';
      case 'volcanic':
        return 'Caldera Magma Eruption';
      case 'waterworld':
        return 'Abyssal Vortex & Ink Sweep';
      default:
        return 'Solar Ring Axe-Slam';
    }
  }

  public applyChill(enemy: EnemyEntity, duration = 2.8): void {
    enemy.chillTimer = Math.max(enemy.chillTimer, duration);
    if (!enemy.chillRing) {
      const ring = new THREE.Mesh(this.chillRingGeo, this.chillRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(enemy.x, 0.065, enemy.z);
      ring.scale.setScalar(enemy.radius * 1.45);
      this.scene.add(ring);
      enemy.chillRing = ring;
    } else {
      enemy.chillRing.visible = true;
    }
    if (enemy.hitFlashTimer <= 0 && !enemy.wasFlashing) {
      this.syncEnemyStatusTint(enemy);
    }
  }

  public chillEnemiesInRadius(
    cx: number,
    cz: number,
    radius: number,
    duration = 3.2,
  ): void {
    for (const enemy of this.enemies) {
      const dx = enemy.x - cx;
      const dz = enemy.z - cz;
      const hitDist = radius + enemy.radius;
      if (dx * dx + dz * dz <= hitDist * hitDist) {
        this.applyChill(enemy, duration);
      }
    }
  }

  public applyVenom(enemy: EnemyEntity, duration = 3.2): void {
    const wasVenomed = enemy.venomTimer > 0;
    enemy.venomTimer = Math.max(enemy.venomTimer, duration);
    if (!wasVenomed) {
      enemy.venomTickTimer = 0.65;
    }
    if (!enemy.venomRing) {
      const ring = new THREE.Mesh(this.chillRingGeo, this.venomRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(enemy.x, 0.07, enemy.z);
      ring.scale.setScalar(enemy.radius * 1.32);
      this.scene.add(ring);
      enemy.venomRing = ring;
    } else {
      enemy.venomRing.visible = true;
    }
    if (enemy.hitFlashTimer <= 0 && !enemy.wasFlashing) {
      this.syncEnemyStatusTint(enemy);
    }
  }

  public venomEnemiesInRadius(
    cx: number,
    cz: number,
    radius: number,
    duration = 3.4,
  ): void {
    for (const enemy of this.enemies) {
      const dx = enemy.x - cx;
      const dz = enemy.z - cz;
      const hitDist = radius + enemy.radius;
      if (dx * dx + dz * dz <= hitDist * hitDist) {
        this.applyVenom(enemy, duration);
      }
    }
  }

  public queueSpawn(
    kind: EnemyKind,
    wave: number,
    playerX: number,
    playerZ: number,
    mode: 'gate' | 'ring',
    onGatePulse?: (gateIndex: number, duration: number) => void,
    isRealmBoss = false,
    elite: EliteAffix | null = null,
  ): void {
    const packSize = !isRealmBoss && kind === 'jackal' ? (wave >= 3 ? 3 : 2) : 1;
    const isBoss = kind === 'warlord' || isRealmBoss;
    const duration = isRealmBoss ? 1.9 : isBoss ? 1.8 : mode === 'gate' ? 1.05 : 1.25;

    let baseSpawnX = 0;
    let baseSpawnZ = 0;
    let tangentX = 1;
    let tangentZ = 0;

    if (mode === 'gate') {
      const gates = getActiveArenaLayout().spawnGates;
      const candidates = gates
        .map((gate, index) => ({
          gate,
          index,
          distSq:
            (gate.x - playerX) * (gate.x - playerX) +
            (gate.z - playerZ) * (gate.z - playerZ),
        }))
        .filter(
          (c) => c.distSq >= SAFE_SPAWN_DISTANCE * SAFE_SPAWN_DISTANCE,
        );

      const pool =
        candidates.length > 0
          ? candidates
          : gates.map((gate, index) => ({ gate, index, distSq: 0 }));
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      tangentX = -Math.sin(chosen.gate.angle);
      tangentZ = Math.cos(chosen.gate.angle);
      baseSpawnX = chosen.gate.x - Math.cos(chosen.gate.angle) * 1.4;
      baseSpawnZ = chosen.gate.z - Math.sin(chosen.gate.angle) * 1.4;
      onGatePulse?.(chosen.index, duration + 0.35);
    } else {
      let found = false;
      for (let attempt = 0; attempt < 20; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 5.5 + Math.random() * (ARENA_RADIUS - 10.5);
        const cx = Math.cos(angle) * dist;
        const cz = Math.sin(angle) * dist;
        if (this.isSafeSpawnPoint(cx, cz, playerX, playerZ)) {
          baseSpawnX = cx;
          baseSpawnZ = cz;
          found = true;
          break;
        }
      }
      if (!found) {
        const awayAngle =
          Math.atan2(-playerZ, -playerX) + (Math.random() - 0.5) * 0.8;
        baseSpawnX = Math.cos(awayAngle) * (ARENA_RADIUS - 5);
        baseSpawnZ = Math.sin(awayAngle) * (ARENA_RADIUS - 5);
      }
    }

    const runeTex = getRuneCircleTexture();
    const color = isBoss
      ? 0xff5a6e
      : elite
        ? ELITE_AFFIXES[elite].color
        : kind === 'viper'
        ? 0x4fd1c5
        : PALETTE.spawnWarning;
    const baseScale = isRealmBoss
      ? 2.65
      : isBoss
        ? 2.35
        : kind === 'juggernaut' || kind === 'scorpion'
          ? 1.32
          : 0.96;

    for (let i = 0; i < packSize; i++) {
      const spread = (i - (packSize - 1) / 2) * 1.35;
      const sx = baseSpawnX + tangentX * spread;
      const sz = baseSpawnZ + tangentZ * spread;

      // Rotating inner geometric runic summoning seal
      const runeMat = new THREE.MeshBasicMaterial({
        map: runeTex,
        color,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const runeMesh = new THREE.Mesh(this.runePlaneGeo, runeMat);
      runeMesh.rotation.x = -Math.PI / 2;
      runeMesh.position.set(sx, 0.045, sz);
      runeMesh.scale.setScalar(0.25);
      this.scene.add(runeMesh);

      // Counter-rotating outer golden summoning halo seal
      const outerSealMat = new THREE.MeshBasicMaterial({
        map: runeTex,
        color: isBoss ? PALETTE.goldPickup : color,
        transparent: true,
        opacity: isBoss ? 0.85 : 0.45,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const outerSeal = new THREE.Mesh(this.runePlaneGeo, outerSealMat);
      outerSeal.rotation.x = -Math.PI / 2;
      outerSeal.position.set(sx, 0.04, sz);
      outerSeal.scale.setScalar(baseScale * 1.25);
      this.scene.add(outerSeal);

      // Rising translucent vertical summoning light beam (dramatic pillar for Boss Ritual!)
      const beamMat = new THREE.MeshBasicMaterial({
        color: isBoss ? 0xff9254 : color,
        transparent: true,
        opacity: 0.05,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beamMesh = new THREE.Mesh(this.beamGeo, beamMat);
      const beamHeightScale = isBoss ? 1.85 : mode === 'ring' ? 0.9 : 0.65;
      beamMesh.scale.set(
        baseScale * 0.72,
        beamHeightScale,
        baseScale * 0.72,
      );
      beamMesh.position.set(sx, 4.25 * beamHeightScale, sz);
      this.scene.add(beamMesh);

      this.pendingSpawns.push({
        kind,
        wave,
        x: sx,
        z: sz,
        timer: duration + i * 0.09,
        duration: duration + i * 0.09,
        isBoss,
        isRealmBoss,
        elite: i === 0 ? elite : null,
        runeMesh,
        runeMat,
        outerSeal,
        outerSealMat,
        beamMesh,
        beamMat,
      });
    }
  }

  public damageEnemy(
    enemy: EnemyEntity,
    amount: number,
    knockbackX = 0,
    knockbackZ = 0,
  ): boolean {
    enemy.hp -= amount;
    enemy.hitFlashTimer = 0.11;
    enemy.popScale = 1.22;
    const kbResist =
      enemy.kind === 'warlord'
        ? 0.15
        : enemy.kind === 'juggernaut'
          ? 0.3
          : enemy.kind === 'scorpion'
            ? 0.55
            : 1;
    const eliteResist = enemy.elite === 'armored' ? 0.35 : 1;
    enemy.vx += knockbackX * kbResist * eliteResist;
    enemy.vz += knockbackZ * kbResist * eliteResist;

    if (enemy.hpBarGroup && enemy.hpBarFill) {
      enemy.hpBarGroup.visible = true;
      const ratio = Math.max(0.001, enemy.hp / enemy.maxHp);
      enemy.hpBarFill.scale.x = ratio;
      enemy.hpBarFill.position.x = -(1 - ratio) * 0.7;
    }

    if (enemy.hp <= 0) {
      this.spawnDeathBurst(
        enemy.x,
        enemy.z,
        enemy.baseColor,
        enemy.kind === 'warlord' ? 14 : 6,
      );
      if (
        enemy.kind === 'juggernaut' ||
        enemy.kind === 'scorpion' ||
        enemy.kind === 'warlord'
      ) {
        this.spawnImpactRing(
          enemy.x,
          enemy.z,
          enemy.baseColor,
          enemy.kind === 'warlord' ? 5.2 : 2.5,
        );
      }
      if (enemy.elite) {
        this.handleEliteDeath(enemy);
      }
      this.removeEnemy(enemy);
      return true;
    }
    return false;
  }

  private handleEliteDeath(enemy: EnemyEntity): void {
    const affix = enemy.elite;
    if (!affix) return;
    this.eliteKills.push({ x: enemy.x, z: enemy.z, affix });
    this.spawnImpactRing(enemy.x, enemy.z, ELITE_AFFIXES[affix].color, 3.2);

    if (affix === 'volatile') {
      this.armVolatileBlast(enemy.x, enemy.z);
    } else if (affix === 'splitting') {
      // Deferred to the next update so callers iterating enemies stay safe
      const tangentX = -Math.sin(enemy.facingAngle);
      const tangentZ = Math.cos(enemy.facingAngle);
      for (const side of [-1, 1]) {
        this.pendingSplits.push({
          kind: enemy.kind,
          wave: 1,
          x: enemy.x + tangentX * side * (enemy.radius + 0.5),
          z: enemy.z + tangentZ * side * (enemy.radius + 0.5),
        });
      }
    }
  }

  private armVolatileBlast(x: number, z: number): void {
    const color = ELITE_AFFIXES.volatile.color;
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.slamRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.09, z);
    ring.scale.setScalar(VOLATILE_BLAST_RADIUS);
    this.scene.add(ring);

    const fillMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const fill = new THREE.Mesh(this.slamFillGeo, fillMat);
    fill.rotation.x = -Math.PI / 2;
    fill.position.set(x, 0.08, z);
    fill.scale.setScalar(0.1);
    this.scene.add(fill);

    this.volatileBlasts.push({
      x,
      z,
      timer: VOLATILE_FUSE_SECONDS,
      duration: VOLATILE_FUSE_SECONDS,
      radius: VOLATILE_BLAST_RADIUS,
      ring,
      fill,
    });
  }

  private cleanupVolatileBlast(blast: VolatileBlast): void {
    this.scene.remove(blast.ring);
    this.scene.remove(blast.fill);
    (blast.ring.material as THREE.Material).dispose();
    (blast.fill.material as THREE.Material).dispose();
  }

  public spawnImpactRing(
    x: number,
    z: number,
    color: number,
    maxRadius = 2.0,
  ): void {
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.impactRingGeo, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.07, z);
    mesh.scale.setScalar(0.35);
    this.scene.add(mesh);

    this.impactRings.push({
      mesh,
      material,
      life: 0.36,
      maxLife: 0.36,
      maxRadius,
    });
  }

  public findNearest(
    fromX: number,
    fromZ: number,
    maxRange: number,
  ): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDistSq = maxRange * maxRange;

    for (const enemy of this.enemies) {
      const dx = enemy.x - fromX;
      const dz = enemy.z - fromZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        best = enemy;
      }
    }
    return best;
  }

  public findEnemiesInRange(
    fromX: number,
    fromZ: number,
    maxRange: number,
  ): Array<{ x: number; z: number }> {
    const maxDistSq = maxRange * maxRange;
    const matches: Array<{ x: number; z: number; distSq: number }> = [];
    for (const enemy of this.enemies) {
      const dx = enemy.x - fromX;
      const dz = enemy.z - fromZ;
      const distSq = dx * dx + dz * dz;
      if (distSq <= maxDistSq) {
        matches.push({ x: enemy.x, z: enemy.z, distSq });
      }
    }
    matches.sort((a, b) => a.distSq - b.distSq);
    return matches.map(({ x, z }) => ({ x, z }));
  }

  public findNearestExcluding(
    fromX: number,
    fromZ: number,
    maxRange: number,
    excludeIds: Set<number>,
  ): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDistSq = maxRange * maxRange;

    for (const enemy of this.enemies) {
      if (enemy.hp <= 0 || excludeIds.has(enemy.id)) continue;
      const dx = enemy.x - fromX;
      const dz = enemy.z - fromZ;
      const distSq = dx * dx + dz * dz;
      if (distSq <= bestDistSq) {
        bestDistSq = distSq;
        best = enemy;
      }
    }
    return best;
  }

  public findNearbyExcluding(
    fromX: number,
    fromZ: number,
    maxRange: number,
    excludeIds: Set<number>,
    maxCount: number,
  ): EnemyEntity[] {
    if (maxCount <= 0) return [];
    const maxDistSq = maxRange * maxRange;
    const candidates: Array<{ enemy: EnemyEntity; distSq: number }> = [];

    for (const enemy of this.enemies) {
      if (enemy.hp <= 0 || excludeIds.has(enemy.id)) continue;
      const dx = enemy.x - fromX;
      const dz = enemy.z - fromZ;
      const distSq = dx * dx + dz * dz;
      if (distSq <= maxDistSq) {
        candidates.push({ enemy, distSq });
      }
    }
    candidates.sort((a, b) => a.distSq - b.distSq);
    return candidates.slice(0, maxCount).map((c) => c.enemy);
  }

  public removeEnemyProjectileAt(index: number): void {
    const ep = this.enemyProjectiles[index];
    if (!ep) return;
    this.scene.remove(ep.mesh);
    this.enemyProjectiles.splice(index, 1);
  }

  /**
   * Summons a flanking pack around a world coordinate (used by Pharaoh Warlord at 50% HP).
   */
  public queuePackAt(
    kind: EnemyKind,
    wave: number,
    cx: number,
    cz: number,
    count: number,
  ): void {
    const runeTex = getRuneCircleTexture();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      let sx = cx + Math.cos(a) * 3.8;
      let sz = cz + Math.sin(a) * 3.8;
      const clampedDist = Math.hypot(sx, sz);
      if (clampedDist > ARENA_RADIUS - 2.5) {
        sx = (sx / clampedDist) * (ARENA_RADIUS - 2.5);
        sz = (sz / clampedDist) * (ARENA_RADIUS - 2.5);
      }

      const runeMat = new THREE.MeshBasicMaterial({
        map: runeTex,
        color: PALETTE.goldPickup,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const runeMesh = new THREE.Mesh(this.runePlaneGeo, runeMat);
      runeMesh.rotation.x = -Math.PI / 2;
      runeMesh.position.set(sx, 0.045, sz);
      runeMesh.scale.setScalar(0.25);
      this.scene.add(runeMesh);

      const outerSealMat = new THREE.MeshBasicMaterial({
        map: runeTex,
        color: PALETTE.spawnWarning,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const outerSeal = new THREE.Mesh(this.runePlaneGeo, outerSealMat);
      outerSeal.rotation.x = -Math.PI / 2;
      outerSeal.position.set(sx, 0.04, sz);
      outerSeal.scale.setScalar(1.1);
      this.scene.add(outerSeal);

      const beamMat = new THREE.MeshBasicMaterial({
        color: PALETTE.goldPickup,
        transparent: true,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beamMesh = new THREE.Mesh(this.beamGeo, beamMat);
      beamMesh.scale.set(0.65, 0.85, 0.65);
      beamMesh.position.set(sx, 4.25 * 0.85, sz);
      this.scene.add(beamMesh);

      const dur = 0.95 + i * 0.1;
      this.pendingSpawns.push({
        kind,
        wave,
        x: sx,
        z: sz,
        timer: dur,
        duration: dur,
        isBoss: false,
        isRealmBoss: false,
        elite: null,
        runeMesh,
        runeMat,
        outerSeal,
        outerSealMat,
        beamMesh,
        beamMat,
      });
    }
  }

  public update(
    playerX: number,
    playerZ: number,
    beaconConverge: boolean,
    dt: number,
    cameraQuat?: THREE.Quaternion,
    callbacks?: EnemyUpdateCallbacks,
  ): void {
    // 0. Materialize deferred Splitting-elite offspring
    if (this.pendingSplits.length > 0) {
      const splits = this.pendingSplits.splice(0, this.pendingSplits.length);
      for (const split of splits) {
        this.spawnImpactRing(split.x, split.z, ELITE_AFFIXES.splitting.color, 1.6);
        this.materializeEnemy(split.kind, split.wave, split.x, split.z, false, null, 0.72, 0.5);
      }
    }

    // 0b. Tick Volatile-elite death fuses and detonate
    for (let i = this.volatileBlasts.length - 1; i >= 0; i--) {
      const blast = this.volatileBlasts[i];
      blast.timer -= dt;
      const progress = Math.min(1, 1 - blast.timer / blast.duration);
      blast.fill.scale.setScalar(Math.max(0.1, blast.radius * progress));
      const ringMat = blast.ring.material as THREE.MeshBasicMaterial;
      ringMat.opacity = 0.55 + Math.sin(progress * Math.PI * 8) * 0.35;
      if (blast.timer <= 0) {
        this.cleanupVolatileBlast(blast);
        this.volatileBlasts.splice(i, 1);
        this.spawnImpactRing(blast.x, blast.z, ELITE_AFFIXES.volatile.color, blast.radius + 0.8);
        this.spawnDeathBurst(blast.x, blast.z, ELITE_AFFIXES.volatile.color, 12);
        callbacks?.onVolatileDetonate?.(blast.x, blast.z, blast.radius);
      }
    }

    // 1. Update dramatic telegraphed summoning circles & beams
    for (let i = this.pendingSpawns.length - 1; i >= 0; i--) {
      const p = this.pendingSpawns[i];
      p.timer -= dt;
      const progress = Math.min(1, 1 - p.timer / p.duration);
      const targetScale = p.isRealmBoss
        ? 2.65
        : p.isBoss
          ? 2.35
          : p.kind === 'juggernaut' || p.kind === 'scorpion'
            ? 1.32
            : 0.96;

      p.runeMesh.scale.setScalar(0.25 + progress * targetScale);
      p.runeMesh.rotation.z += dt * (p.isBoss ? 3.8 : 2.6);
      p.runeMat.opacity = 0.45 + progress * 0.5;

      p.outerSeal.rotation.z -= dt * (p.isBoss ? 2.4 : 1.5);
      p.outerSealMat.opacity = (p.isBoss ? 0.55 : 0.3) + progress * 0.45;

      // Surge light beam right before eruption
      p.beamMat.opacity = Math.pow(progress, 1.8) * (p.isBoss ? 0.48 : 0.26);
      const beamPulse = 0.65 + progress * 0.45;
      p.beamMesh.scale.x = targetScale * 0.72 * beamPulse;
      p.beamMesh.scale.z = targetScale * 0.72 * beamPulse;

      if (p.timer <= 0) {
        this.cleanupPendingSpawn(p);
        this.pendingSpawns.splice(i, 1);
        this.spawnSandEruption(p.x, p.z, p.isBoss ? 14 : 6);
        this.spawnImpactRing(
          p.x,
          p.z,
          p.isBoss ? PALETTE.goldPickup : PALETTE.spawnWarning,
          p.isBoss ? 5.6 : 2.1,
        );
        this.materializeEnemy(p.kind, p.wave, p.x, p.z, p.isRealmBoss, p.elite);
        if (p.isBoss) {
          callbacks?.onBossMaterialize?.();
        }
        if (p.elite) {
          callbacks?.onEliteMaterialize?.(p.x, p.z, p.elite);
        }
      }
    }

    // 2. Update active enemies
    const convergeBoost = beaconConverge ? 1.18 : 1.0;
    const venomTickTargets: EnemyEntity[] = [];

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      e.behaviorPhase += dt;

      const dx = playerX - e.x;
      const dz = playerZ - e.z;
      const dist = Math.hypot(dx, dz) || 1;
      const dirX = dx / dist;
      const dirZ = dz / dist;

      let targetVx = dirX * e.speed * convergeBoost;
      let targetVz = dirZ * e.speed * convergeBoost;
      let applyObstacleSteer = true;
      let faceAimDir = false;

      if (e.kind === 'viper') {
        const waveSide = Math.sin(e.behaviorPhase * 5.2) * 0.72;
        const perpX = -dirZ;
        const perpZ = dirX;
        targetVx = (dirX + perpX * waveSide) * e.speed * convergeBoost;
        targetVz = (dirZ + perpZ * waveSide) * e.speed * convergeBoost;
      } else if (e.kind === 'scorpion') {
        // Telegraphed crimson lunge stripe -> rapid forward dash
        if (e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          targetVx = 0;
          targetVz = 0;
          applyObstacleSteer = false;
          faceAimDir = true;
          this.updateTelegraphStripe(e, 7.2, 1.35);
          if (e.telegraphTimer <= 0) {
            e.lungeTimer = 0.42;
            e.lungeCooldown = 3.2;
            e.popScale = 1.24;
            if (e.aimLine) e.aimLine.visible = false;
            this.spawnImpactRing(e.x, e.z, 0xff4d4d, 1.8);
          }
        } else if (e.lungeTimer > 0) {
          e.lungeTimer -= dt;
          applyObstacleSteer = false;
          faceAimDir = true;
          targetVx = e.aimDirX * e.speed * 2.4;
          targetVz = e.aimDirZ * e.speed * 2.4;
        } else {
          e.lungeCooldown -= dt;
          if (e.lungeCooldown <= 0 && dist < 7.8 && dist > 2.2) {
            e.telegraphDuration = 0.55;
            e.telegraphTimer = 0.55;
            e.aimDirX = dirX;
            e.aimDirZ = dirZ;
            if (e.aimLine) e.aimLine.visible = true;
          }
        }
      } else if (e.kind === 'juggernaut') {
        // Telegraphed golden shield-bash charge
        if (e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          targetVx = 0;
          targetVz = 0;
          applyObstacleSteer = false;
          faceAimDir = true;
          this.updateTelegraphStripe(e, 8.5, 2.2);
          if (e.telegraphTimer <= 0) {
            e.lungeTimer = 0.52;
            e.attackCooldown = 4.6;
            e.popScale = 1.25;
            e.rig.triggerAttack?.();
            if (e.aimLine) e.aimLine.visible = false;
            this.spawnImpactRing(e.x, e.z, PALETTE.goldPickup, 2.4);
          }
        } else if (e.lungeTimer > 0) {
          e.lungeTimer -= dt;
          applyObstacleSteer = false;
          faceAimDir = true;
          targetVx = e.aimDirX * e.speed * 2.75;
          targetVz = e.aimDirZ * e.speed * 2.75;
        } else {
          e.attackCooldown -= dt;
          if (e.attackCooldown <= 0 && dist < 10.5 && dist > 2.4) {
            e.telegraphDuration = 0.65;
            e.telegraphTimer = 0.65;
            e.aimDirX = dirX;
            e.aimDirZ = dirZ;
            if (e.aimLine) e.aimLine.visible = true;
          }
        }
      } else if (e.kind === 'acolyte') {
        if (e.telegraphTimer > 0) {
          targetVx = 0;
          targetVz = 0;
          applyObstacleSteer = false;
          faceAimDir = true;
          e.telegraphTimer -= dt;
          this.updateTelegraphStripe(e, Math.min(18, Math.max(4, dist + 2)), 1.0);
          if (e.telegraphTimer <= 0) {
            e.rig.triggerAttack?.();
            this.fireAcolyteShot(e);
            callbacks?.onAcolyteFire?.();
            e.attackCooldown = 3.1;
            if (e.aimLine) e.aimLine.visible = false;
          }
        } else {
          if (dist < 8.4) {
            targetVx = -dirX * e.speed * 0.7;
            targetVz = -dirZ * e.speed * 0.7;
          } else if (dist < 12.6) {
            targetVx = -dirZ * e.speed * 0.65;
            targetVz = dirX * e.speed * 0.65;
          }
          e.attackCooldown -= dt;
          if (e.attackCooldown <= 0 && dist < 17) {
            e.telegraphDuration = 1.05;
            e.telegraphTimer = 1.05;
            e.aimDirX = dirX;
            e.aimDirZ = dirZ;
            if (e.aimLine) e.aimLine.visible = true;
          }
        }
      } else if (e.kind === 'warlord') {
        const phase2 = e.hp <= e.maxHp * 0.5;
        // Phase 2 trigger at 50% HP: summon a flanking squad & enrage cadence
        if (!e.summonTriggered && phase2) {
          e.summonTriggered = true;
          e.popScale = 1.35;
          this.spawnImpactRing(e.x, e.z, PALETTE.goldPickup, 6.8);
          callbacks?.onWarlordSummon?.(e.x, e.z);
        }

        const cooldownScale = phase2 ? 0.78 : 1.0;

        if (this.biomeId === 'alpine') {
          // Royal Storm Griffin: telegraphed Diving Cyclone Charge + lightning cross-burst
          if (e.telegraphTimer > 0) {
            e.telegraphTimer -= dt;
            targetVx = 0;
            targetVz = 0;
            applyObstacleSteer = false;
            faceAimDir = true;
            this.updateTelegraphStripe(e, 13.5, 2.3);
            if (e.telegraphTimer <= 0) {
              if (e.aimLine) e.aimLine.visible = false;
              e.lungeTimer = 0.62;
              e.attackCooldown = 4.9 * cooldownScale;
              e.popScale = 1.3;
              e.rig.triggerAttack?.();
              this.spawnImpactRing(e.x, e.z, 0x72d4ff, 4.6);
              callbacks?.onBossVolley?.('alpine', phase2);
            }
          } else if (e.lungeTimer > 0) {
            e.lungeTimer -= dt;
            applyObstacleSteer = false;
            faceAimDir = true;
            targetVx = e.aimDirX * e.speed * 4.4;
            targetVz = e.aimDirZ * e.speed * 4.4;
            if (e.lungeTimer <= 0) {
              // Lightning star burst at the end of the dive
              const boltCount = phase2 ? 8 : 4;
              const baseAngle = Math.atan2(e.aimDirZ, e.aimDirX) + Math.PI / 4;
              for (let k = 0; k < boltCount; k++) {
                const a = baseAngle + (k / boltCount) * Math.PI * 2;
                this.fireBossBolt(e.x, e.z, Math.cos(a), Math.sin(a), 12.6, 2.2);
              }
              this.spawnImpactRing(e.x, e.z, 0x72d4ff, 5.4);
              callbacks?.onWarlordSlam?.(e.x, e.z, 4.8);
            }
          } else {
            e.attackCooldown -= dt;
            if (e.attackCooldown <= 0 && dist < 17.5) {
              e.telegraphDuration = phase2 ? 0.85 : 1.0;
              e.telegraphTimer = e.telegraphDuration;
              e.aimDirX = dirX;
              e.aimDirZ = dirZ;
              if (e.aimLine) e.aimLine.visible = true;
            }
          }
        } else {
          // Radial/Signature telegraph + biome-specific payoff
          const slamRadius =
            this.biomeId === 'volcanic'
              ? 7.4
              : this.biomeId === 'rainforest'
                ? 5.8
                : 6.8;
          if (e.telegraphTimer > 0) {
            e.telegraphTimer -= dt;
            targetVx = 0;
            targetVz = 0;
            applyObstacleSteer = false;
            faceAimDir = true;
            const progress = Math.min(
              1,
              1 - e.telegraphTimer / Math.max(0.01, e.telegraphDuration),
            );
            if (e.slamCircle && e.slamFill) {
              e.slamCircle.visible = true;
              e.slamFill.visible = true;
              e.slamCircle.position.set(e.x, 0.08, e.z);
              e.slamFill.position.set(e.x, 0.07, e.z);
              e.slamCircle.scale.setScalar(slamRadius);
              e.slamFill.scale.setScalar(Math.max(0.15, slamRadius * progress));
            }

            // Waterworld Abyssal Kraken pulls the player inward during windup (dash breaks free)
            if (this.biomeId === 'waterworld') {
              callbacks?.onBossVortexPull?.(e.x, e.z, dt);
            }

            if (e.telegraphTimer <= 0) {
              if (e.slamCircle) e.slamCircle.visible = false;
              if (e.slamFill) e.slamFill.visible = false;
              e.rig.triggerAttack?.();
              e.popScale = 1.28;
              e.attackCooldown = 5.8 * cooldownScale;

              const aimAngle = Math.atan2(dirZ, dirX);
              if (this.biomeId === 'tundra') {
                // Ancient Frost Giant Ymir: Glacial Stomp + aimed 5/7-shard Frost Spike Fan
                const fanCount = phase2 ? 7 : 5;
                const spread = phase2 ? 0.96 : 0.78;
                for (let k = 0; k < fanCount; k++) {
                  const t = fanCount > 1 ? k / (fanCount - 1) - 0.5 : 0;
                  const a = aimAngle + t * spread;
                  this.fireBossBolt(e.x, e.z, Math.cos(a), Math.sin(a), 12.8, 2.3);
                }
                this.spawnImpactRing(e.x, e.z, 0x8ef5ff, slamRadius + 0.6);
              } else if (this.biomeId === 'rainforest') {
                // Quetzal Canopy Dragon: Venom Spiral Barrage (dual-speed toxic burst)
                const boltCount = phase2 ? 14 : 10;
                const spinOffset = e.behaviorPhase * 1.4;
                for (let k = 0; k < boltCount; k++) {
                  const a = spinOffset + (k / boltCount) * Math.PI * 2;
                  const spd = k % 2 === 0 ? 11.4 : 8.6;
                  this.fireBossBolt(e.x, e.z, Math.cos(a), Math.sin(a), spd, 2.5);
                }
                this.spawnImpactRing(e.x, e.z, 0x52f28e, slamRadius + 0.5);
              } else if (this.biomeId === 'volcanic') {
                // Inferno Magma Dragon: Caldera Eruption + aimed magma fan + outer ring
                const boltCount = phase2 ? 10 : 6;
                for (let k = 0; k < boltCount; k++) {
                  const a = aimAngle + (k / boltCount) * Math.PI * 2;
                  this.fireBossBolt(e.x, e.z, Math.cos(a), Math.sin(a), 11.2, 2.4);
                }
                this.spawnImpactRing(e.x, e.z, 0xff5a2a, slamRadius + 1.0);
              } else if (this.biomeId === 'waterworld') {
                // Abyssal Kraken: Rotating Ink Sweep volley + tidal slam
                const boltCount = phase2 ? 12 : 8;
                const twist = e.behaviorPhase * 0.9;
                for (let k = 0; k < boltCount; k++) {
                  const a = twist + (k / boltCount) * Math.PI * 2;
                  this.fireBossBolt(e.x, e.z, Math.cos(a), Math.sin(a), 10.6, 2.6);
                }
                this.spawnImpactRing(e.x, e.z, 0x4df0e2, slamRadius + 0.8);
              } else {
                // Desert Pharaoh Warlord: Solar Axe-Slam + 8/12-way Sun-Ring Volley
                const boltCount = phase2 ? 12 : 8;
                for (let k = 0; k < boltCount; k++) {
                  const a = aimAngle + (k / boltCount) * Math.PI * 2;
                  this.fireBossBolt(e.x, e.z, Math.cos(a), Math.sin(a), 10.8, 2.4);
                }
                this.spawnImpactRing(e.x, e.z, 0xff5a54, slamRadius + 0.6);
              }

              this.spawnImpactRing(e.x, e.z, PALETTE.goldPickup, slamRadius * 0.72);
              callbacks?.onBossVolley?.(this.biomeId, phase2);
              callbacks?.onWarlordSlam?.(e.x, e.z, slamRadius);
            }
          } else {
            e.attackCooldown -= dt;
            const triggerRange =
              this.biomeId === 'tundra' || this.biomeId === 'rainforest'
                ? 14.5
                : 11.5;
            if (e.attackCooldown <= 0 && dist < triggerRange) {
              e.telegraphDuration = phase2 ? 0.95 : 1.15;
              e.telegraphTimer = e.telegraphDuration;
              e.aimDirX = dirX;
              e.aimDirZ = dirZ;
              if (e.slamCircle) e.slamCircle.visible = true;
              if (e.slamFill) e.slamFill.visible = true;
            }
          }
        }
      }

      // Smart tangential obstacle-avoidance steering around walls, pillars & oasis palms
      if (applyObstacleSteer) {
        const targetMag = Math.hypot(targetVx, targetVz);
        if (targetMag > 0.1) {
          const steer = computeObstacleAvoidanceSteer(
            e.x,
            e.z,
            targetVx / targetMag,
            targetVz / targetMag,
            e.radius,
          );
          if (steer.x !== 0 || steer.z !== 0) {
            const bx = targetVx / targetMag + steer.x;
            const bz = targetVz / targetMag + steer.z;
            const bLen = Math.hypot(bx, bz) || 1;
            targetVx = (bx / bLen) * targetMag;
            targetVz = (bz / bLen) * targetMag;
          }
        }
      }

      if (e.chillTimer > 0) {
        e.chillTimer = Math.max(0, e.chillTimer - dt);
      }

      if (e.venomTimer > 0) {
        e.venomTimer = Math.max(0, e.venomTimer - dt);
        e.venomTickTimer -= dt;
        if (e.venomTickTimer <= 0) {
          e.venomTickTimer = Math.max(0.05, e.venomTickTimer + 0.65);
          e.venomRingPulse = 1;
          venomTickTargets.push(e);
        }
        if (e.venomTimer <= 0) {
          e.venomTickTimer = 0;
        }
      }

      const zoneMult = getHazardZoneSpeedMultiplier(e.x, e.z);
      const chillMult = e.chillTimer > 0 ? 0.65 : 1.0;
      const env = callbacks?.getEnvModifier?.(e.x, e.z);
      const envSpeed = env ? env.speedMult : 1;
      const envFriction = env ? env.frictionMult : 1;
      const envPushX = env ? env.pushX : 0;
      const envPushZ = env ? env.pushZ : 0;
      const blend = 1 - Math.exp(-8.5 * envFriction * dt);
      e.vx +=
        (targetVx * zoneMult * chillMult * envSpeed + envPushX - e.vx) * blend;
      e.vz +=
        (targetVz * zoneMult * chillMult * envSpeed + envPushZ - e.vz) * blend;

      e.x += e.vx * dt;
      e.z += e.vz * dt;

      // Soft separation between enemies
      for (let j = i + 1; j < this.enemies.length; j++) {
        const other = this.enemies[j];
        const sx = e.x - other.x;
        const sz = e.z - other.z;
        const minDist = e.radius + other.radius;
        const sDistSq = sx * sx + sz * sz;
        if (sDistSq > 0.0001 && sDistSq < minDist * minDist) {
          const sDist = Math.sqrt(sDistSq);
          const push = (minDist - sDist) * 0.5;
          const nx = sx / sDist;
          const nz = sz / sDist;
          e.x += nx * push;
          e.z += nz * push;
          other.x -= nx * push;
          other.z -= nz * push;
        }
      }

      // Watertight solid structure collision resolution
      resolveArenaStaticCollisions(e, e.radius);

      // Clamp to arena
      const maxDist = ARENA_RADIUS - e.radius;
      const rSq = e.x * e.x + e.z * e.z;
      if (rSq > maxDist * maxDist) {
        const r = Math.sqrt(rSq);
        e.x = (e.x / r) * maxDist;
        e.z = (e.z / r) * maxDist;
      }

      e.rig.root.position.set(e.x, 0, e.z);

      const moveSpeed = Math.hypot(e.vx, e.vz);
      if (faceAimDir) {
        const targetYaw = Math.atan2(e.aimDirX, e.aimDirZ);
        e.facingAngle = lerpAngle(e.facingAngle, targetYaw, 1 - Math.exp(-16 * dt));
      } else if (moveSpeed > 0.25) {
        const targetYaw = Math.atan2(e.vx, e.vz);
        e.facingAngle = lerpAngle(e.facingAngle, targetYaw, 1 - Math.exp(-12 * dt));
      }
      e.rig.root.rotation.y = e.facingAngle;

      e.rig.updateAnim(moveSpeed, dt * chillMult);

      // Update chill frost ring overlay
      if (e.chillRing) {
        if (e.chillTimer > 0) {
          e.chillRing.visible = true;
          e.chillRing.position.set(e.x, 0.065, e.z);
          e.chillRing.rotation.z += dt * 1.8;
        } else {
          e.chillRing.visible = false;
        }
      }

      // Update venom bioluminescent ring overlay
      if (e.venomRing) {
        if (e.venomTimer > 0) {
          e.venomRing.visible = true;
          e.venomRing.position.set(e.x, 0.07, e.z);
          e.venomRing.rotation.z -= dt * 2.2;
          if (e.venomRingPulse > 0) {
            e.venomRingPulse = Math.max(0, e.venomRingPulse - dt * 4.5);
          }
          e.venomRing.scale.setScalar(
            e.radius * (1.32 + e.venomRingPulse * 0.32),
          );
        } else {
          e.venomRing.visible = false;
        }
      }

      // Update diegetic world-space HP bar billboarding above heavy enemies
      if (e.hpBarGroup) {
        e.hpBarGroup.position.set(e.x, e.hpBarHeight, e.z);
        if (cameraQuat) {
          e.hpBarGroup.quaternion.copy(cameraQuat);
        }
      }

      e.popScale += (1 - e.popScale) * Math.min(1, dt * 14);
      e.rig.root.scale.setScalar(e.popScale * e.sizeScale);

      // Pulsing elite affix aura ring
      if (e.eliteAura) {
        e.eliteAura.position.set(e.x, 0.075, e.z);
        e.eliteAura.rotation.z += dt * 2.4;
        const pulse = 1 + Math.sin(e.behaviorPhase * 6) * 0.08;
        e.eliteAura.scale.setScalar(e.radius * 1.75 * pulse);
      }

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
        if (!e.wasFlashing) {
          e.statusTint = 'none';
          e.isChillTinted = false;
          e.isVenomTinted = false;
          e.rig.setHitFlash(true);
          e.wasFlashing = true;
        }
      } else {
        if (e.wasFlashing) {
          e.rig.setHitFlash(false);
          e.wasFlashing = false;
          e.statusTint = 'none';
          e.isChillTinted = false;
          e.isVenomTinted = false;
        }
        this.syncEnemyStatusTint(e);
      }

      if (e.shieldHitCooldown > 0) {
        e.shieldHitCooldown = Math.max(0, e.shieldHitCooldown - dt);
      }
    }

    // Dispatch Venom DoT ticks safely outside enemy iteration so kills/removals cannot skip enemies
    if (venomTickTargets.length > 0 && callbacks?.onVenomTick) {
      for (const enemy of venomTickTargets) {
        if (enemy.hp > 0 && this.enemies.includes(enemy)) {
          callbacks.onVenomTick(enemy, 1);
        }
      }
    }

    // 3. Update enemy arcane projectiles (blocked by pillars & temple walls)
    const maxShotDistSq = (ARENA_RADIUS + 2) * (ARENA_RADIUS + 2);
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.life -= dt;
      ep.x += ep.vx * dt;
      ep.z += ep.vz * dt;
      ep.mesh.position.x = ep.x;
      ep.mesh.position.z = ep.z;
      ep.mesh.rotation.y += dt * 7;

      const blocked = intersectsArenaStatics(ep.x, ep.z, ep.radius);
      if (
        blocked ||
        ep.life <= 0 ||
        ep.x * ep.x + ep.z * ep.z > maxShotDistSq
      ) {
        this.removeEnemyProjectileAt(i);
      }
    }

    // 4. Update death shards & erupting sand-cloud bursts
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.12, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const ratio = p.life / p.maxLife;
      if (p.expand) {
        const s = 0.6 + (1 - ratio) * 1.9;
        p.mesh.scale.setScalar(s);
        const m = p.mesh.material as THREE.MeshBasicMaterial;
        m.opacity = ratio * 0.58;
      } else {
        p.mesh.rotation.x += dt * 6;
        p.mesh.rotation.y += dt * 5;
        p.mesh.scale.setScalar(Math.max(0.01, ratio));
      }
    }

    // 5. Update expanding impact rings
    for (let i = this.impactRings.length - 1; i >= 0; i--) {
      const r = this.impactRings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.material.dispose();
        this.impactRings.splice(i, 1);
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(0.35 + progress * r.maxRadius);
      r.material.opacity = (1 - progress) * 0.68;
    }
  }

  private materializeEnemy(
    kind: EnemyKind,
    wave: number,
    x: number,
    z: number,
    isRealmBoss = false,
    elite: EliteAffix | null = null,
    sizeScale = 1,
    hpMult = 1,
  ): void {
    const cfg = ENEMY_CONFIGS[kind];
    const eliteMeta = elite ? ELITE_AFFIXES[elite] : null;
    const finalSizeScale = sizeScale * (eliteMeta ? 1.16 : 1);
    const rig = buildEnemyRigForBiome(this.biomeId, kind);
    rig.root.position.set(x, 0, z);
    this.scene.add(rig.root);

    // Directional ground telegraph stripe for Acolyte, Scorpion, Juggernaut & Warlord
    let aimLine: THREE.Mesh | null = null;
    if (
      kind === 'acolyte' ||
      kind === 'scorpion' ||
      kind === 'juggernaut' ||
      kind === 'warlord'
    ) {
      const acolyteColor =
        this.biomeId === 'rainforest'
          ? 0x52f28e
          : this.biomeId === 'alpine'
            ? 0x72d4ff
            : this.biomeId === 'volcanic'
              ? 0xff7338
              : PALETTE.enemyProjectile;
      const lineColor =
        kind === 'acolyte'
          ? acolyteColor
          : kind === 'warlord'
            ? 0x72d4ff
            : kind === 'scorpion'
              ? 0xff4942
              : PALETTE.goldPickup;
      const lineMat = new THREE.MeshBasicMaterial({
        color: lineColor,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      aimLine = new THREE.Mesh(this.aimLineGeo, lineMat);
      aimLine.rotation.x = -Math.PI / 2;
      aimLine.position.y = 0.08;
      aimLine.visible = false;
      this.scene.add(aimLine);
    }

    // Radial slam telegraph rings for Biome Warlord / Realm Boss
    let slamCircle: THREE.Mesh | null = null;
    let slamFill: THREE.Mesh | null = null;
    if (kind === 'warlord') {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xff5a52,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      slamCircle = new THREE.Mesh(this.slamRingGeo, ringMat);
      slamCircle.rotation.x = -Math.PI / 2;
      slamCircle.position.set(x, 0.08, z);
      slamCircle.visible = false;
      this.scene.add(slamCircle);

      const fillMat = new THREE.MeshBasicMaterial({
        color: 0xff8a47,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      slamFill = new THREE.Mesh(this.slamFillGeo, fillMat);
      slamFill.rotation.x = -Math.PI / 2;
      slamFill.position.set(x, 0.07, z);
      slamFill.visible = false;
      this.scene.add(slamFill);
    }

    // Diegetic HP bar above tough enemies (Scorpion, Juggernaut, Warlord, Realm Boss)
    let hpBarGroup: THREE.Group | null = null;
    let hpBarFill: THREE.Mesh | null = null;
    const hpBarHeight =
      kind === 'warlord' || isRealmBoss
        ? 3.85
        : kind === 'juggernaut'
          ? 2.7
          : 1.95;

    if (
      kind === 'scorpion' ||
      kind === 'juggernaut' ||
      kind === 'warlord' ||
      isRealmBoss ||
      eliteMeta
    ) {
      hpBarGroup = new THREE.Group();
      const bg = new THREE.Mesh(this.hpBgGeo, this.hpBgMat);
      bg.renderOrder = 20;

      const fillMat = new THREE.MeshBasicMaterial({
        color: isRealmBoss
          ? 0x6ef5ff
          : kind === 'warlord'
            ? PALETTE.goldPickup
            : eliteMeta
              ? eliteMeta.color
              : PALETTE.player,
        depthTest: false,
      });
      hpBarFill = new THREE.Mesh(this.hpFillGeo, fillMat);
      hpBarFill.position.z = 0.01;
      hpBarFill.renderOrder = 21;

      hpBarGroup.add(bg, hpBarFill);
      if (isRealmBoss) {
        hpBarGroup.scale.setScalar(1.65);
      } else if (kind === 'warlord') {
        hpBarGroup.scale.setScalar(1.45);
      }
      hpBarGroup.position.set(x, hpBarHeight * finalSizeScale, z);
      hpBarGroup.visible = kind === 'warlord' || isRealmBoss || eliteMeta !== null;
      this.scene.add(hpBarGroup);
    }

    const hpScale =
      (1 + Math.floor((wave - 1) / 3) * 0.36) *
      this.biomeDifficultyScale *
      (isRealmBoss ? 1.65 : 1);
    const speedScale =
      (1 + Math.min(wave - 1, 12) * 0.038) * this.biomeSpeedScale;
    const maxHp = Math.max(
      1,
      Math.round(cfg.hp * hpScale * hpMult * (eliteMeta ? eliteMeta.hpMult : 1)),
    );
    const rewardMult = eliteMeta ? ELITE_REWARD_MULTIPLIER : hpMult < 1 ? 0.5 : 1;

    let eliteAura: THREE.Mesh | null = null;
    if (eliteMeta) {
      const auraMat = new THREE.MeshBasicMaterial({
        color: eliteMeta.color,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      eliteAura = new THREE.Mesh(this.chillRingGeo, auraMat);
      eliteAura.rotation.x = -Math.PI / 2;
      eliteAura.position.set(x, 0.075, z);
      eliteAura.scale.setScalar(cfg.radius * finalSizeScale * 1.75);
      this.scene.add(eliteAura);
    }

    this.enemies.push({
      id: this.nextId++,
      kind,
      rig,
      x,
      z,
      vx: 0,
      vz: 0,
      facingAngle: 0,
      radius: cfg.radius * finalSizeScale,
      speed: cfg.speed * speedScale * (eliteMeta ? eliteMeta.speedMult : 1),
      hp: maxHp,
      maxHp,
      score: Math.round(
        (isRealmBoss ? cfg.score * 1.5 : cfg.score) * rewardMult,
      ),
      xp: Math.max(
        1,
        Math.round((isRealmBoss ? cfg.xp * 1.4 : cfg.xp) * rewardMult),
      ),
      baseColor: cfg.color,
      isRealmBoss,
      chillTimer: 0,
      isChillTinted: false,
      chillRing: null,
      venomTimer: 0,
      venomTickTimer: 0,
      isVenomTinted: false,
      venomRing: null,
      venomRingPulse: 0,
      statusTint: 'none',
      hitFlashTimer: 0,
      wasFlashing: false,
      popScale: 0.22,
      shieldHitCooldown: 0,
      behaviorPhase: Math.random() * Math.PI * 2,
      lungeTimer: 0,
      lungeCooldown: 1.8 + Math.random() * 1.2,
      attackCooldown:
        kind === 'warlord'
          ? 4.2
          : kind === 'juggernaut'
            ? 2.8 + Math.random() * 1.2
            : 1.5 + Math.random() * 0.8,
      telegraphTimer: 0,
      telegraphDuration: 1,
      aimDirX: 0,
      aimDirZ: 1,
      aimLine,
      slamCircle,
      slamFill,
      summonTriggered: false,
      hpBarGroup,
      hpBarFill,
      hpBarHeight: hpBarHeight * finalSizeScale,
      elite,
      eliteAura,
      sizeScale: finalSizeScale,
    });
  }

  private getDesiredStatusTint(
    enemy: EnemyEntity,
  ): 'none' | 'chill' | 'venom' | 'both' {
    const chilled = enemy.chillTimer > 0;
    const venomed = enemy.venomTimer > 0;
    if (chilled && venomed) return 'both';
    if (venomed) return 'venom';
    if (chilled) return 'chill';
    return 'none';
  }

  private syncEnemyStatusTint(enemy: EnemyEntity): void {
    const desired = this.getDesiredStatusTint(enemy);
    if (desired === enemy.statusTint) return;
    enemy.statusTint = desired;
    enemy.isChillTinted = desired === 'chill' || desired === 'both';
    enemy.isVenomTinted = desired === 'venom' || desired === 'both';

    enemy.rig.root.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || child.userData.isOutline) return;
      const mats = Array.isArray(child.material)
        ? child.material
        : [child.material];
      for (const m of mats) {
        if (
          !(
            m instanceof THREE.MeshStandardMaterial ||
            m instanceof THREE.MeshToonMaterial
          )
        ) {
          continue;
        }
        if (desired !== 'none') {
          let orig = this.statusBaseEmissive.get(m);
          if (!orig) {
            orig = {
              emissive: m.emissive.getHex(),
              intensity: m.emissiveIntensity,
            };
            this.statusBaseEmissive.set(m, orig);
          }
          if (desired === 'chill') {
            m.emissive.setHex(0x46d8ff);
            m.emissiveIntensity = Math.max(orig.intensity, 0.36);
          } else if (desired === 'venom') {
            m.emissive.setHex(0x44f078);
            m.emissiveIntensity = Math.max(orig.intensity, 0.42);
          } else {
            m.emissive.setHex(0x36ebbd);
            m.emissiveIntensity = Math.max(orig.intensity, 0.42);
          }
        } else {
          const orig = this.statusBaseEmissive.get(m);
          if (orig) {
            m.emissive.setHex(orig.emissive);
            m.emissiveIntensity = orig.intensity;
          }
        }
      }
    });
  }

  private updateTelegraphStripe(
    e: EnemyEntity,
    length: number,
    widthScale: number,
  ): void {
    if (!e.aimLine) return;
    e.aimLine.scale.set(widthScale, length, 1);
    e.aimLine.position.set(
      e.x + e.aimDirX * (length * 0.5),
      0.08,
      e.z + e.aimDirZ * (length * 0.5),
    );
    e.aimLine.rotation.z = -Math.atan2(e.aimDirX, e.aimDirZ);
  }

  private fireAcolyteShot(e: EnemyEntity): void {
    const speed = 11.8;
    const mesh = new THREE.Mesh(this.acolyteShotGeo, this.acolyteShotMat);
    mesh.position.set(e.x, 1.05, e.z);
    mesh.castShadow = true;
    this.scene.add(mesh);

    this.enemyProjectiles.push({
      mesh,
      x: e.x,
      z: e.z,
      vx: e.aimDirX * speed,
      vz: e.aimDirZ * speed,
      radius: 0.28,
      life: 2.3,
    });
  }

  private fireBossBolt(
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
    speed: number,
    life: number,
  ): void {
    const mesh = new THREE.Mesh(this.acolyteShotGeo, this.acolyteShotMat);
    mesh.position.set(x, 1.15, z);
    mesh.scale.setScalar(1.32);
    mesh.castShadow = true;
    this.scene.add(mesh);

    this.enemyProjectiles.push({
      mesh,
      x,
      z,
      vx: dirX * speed,
      vz: dirZ * speed,
      radius: 0.34,
      life,
    });
  }

  private isSafeSpawnPoint(
    x: number,
    z: number,
    playerX: number,
    playerZ: number,
  ): boolean {
    const pdx = x - playerX;
    const pdz = z - playerZ;
    if (pdx * pdx + pdz * pdz < SAFE_SPAWN_DISTANCE * SAFE_SPAWN_DISTANCE) {
      return false;
    }
    return !intersectsArenaStatics(x, z, 1.8);
  }

  private cleanupPendingSpawn(pending: PendingSpawn): void {
    this.scene.remove(pending.runeMesh);
    this.scene.remove(pending.outerSeal);
    this.scene.remove(pending.beamMesh);
    pending.runeMat.dispose();
    pending.outerSealMat.dispose();
    pending.beamMat.dispose();
  }

  private cleanupEnemy(enemy: EnemyEntity): void {
    this.scene.remove(enemy.rig.root);
    enemy.rig.dispose();
    if (enemy.chillRing) {
      this.scene.remove(enemy.chillRing);
    }
    if (enemy.venomRing) {
      this.scene.remove(enemy.venomRing);
    }
    if (enemy.eliteAura) {
      this.scene.remove(enemy.eliteAura);
      (enemy.eliteAura.material as THREE.Material).dispose();
    }
    if (enemy.aimLine) {
      this.scene.remove(enemy.aimLine);
      (enemy.aimLine.material as THREE.Material).dispose();
    }
    if (enemy.slamCircle) {
      this.scene.remove(enemy.slamCircle);
      (enemy.slamCircle.material as THREE.Material).dispose();
    }
    if (enemy.slamFill) {
      this.scene.remove(enemy.slamFill);
      (enemy.slamFill.material as THREE.Material).dispose();
    }
    if (enemy.hpBarGroup) {
      this.scene.remove(enemy.hpBarGroup);
      if (enemy.hpBarFill) {
        (enemy.hpBarFill.material as THREE.Material).dispose();
      }
    }
  }

  private removeEnemy(enemy: EnemyEntity): void {
    const idx = this.enemies.indexOf(enemy);
    if (idx !== -1) {
      this.enemies.splice(idx, 1);
    }
    this.cleanupEnemy(enemy);
  }

  private spawnSandEruption(x: number, z: number, count: number): void {
    let primaryColor = 0xffd28a;
    let secondaryColor = 0xe3be8d;
    if (this.biomeId === 'tundra') {
      primaryColor = 0xdcf8ff;
      secondaryColor = 0x8ce2ff;
    } else if (this.biomeId === 'rainforest') {
      primaryColor = 0x7ef2a2;
      secondaryColor = 0x2f8f54;
    } else if (this.biomeId === 'alpine') {
      primaryColor = 0xe6f6ff;
      secondaryColor = 0x78c8ff;
    } else if (this.biomeId === 'volcanic') {
      primaryColor = 0xff8238;
      secondaryColor = 0x5c403c;
    } else if (this.biomeId === 'waterworld') {
      primaryColor = 0xd8fbff;
      secondaryColor = 0x62e2d6;
    }

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? primaryColor : secondaryColor,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sandPuffGeo, mat);
      mesh.position.set(x, 0.25, z);
      this.scene.add(mesh);

      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 1.6 + Math.random() * 2.8;
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * speed,
        vy: 2.2 + Math.random() * 2.2,
        vz: Math.sin(angle) * speed,
        life: 0.52,
        maxLife: 0.52,
        gravity: 4.5,
        expand: true,
      });
    }
  }

  private spawnDeathBurst(
    x: number,
    z: number,
    color: number,
    count: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.8,
        metalness: 0.04,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, 0.55, z);
      mesh.castShadow = true;
      this.scene.add(mesh);

      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const speed = 2.6 + Math.random() * 3.1;
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * speed,
        vy: 3.4 + Math.random() * 2.4,
        vz: Math.sin(angle) * speed,
        life: 0.4,
        maxLife: 0.4,
        gravity: 14,
        expand: false,
      });
    }
  }
}
