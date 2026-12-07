import * as THREE from 'three';
import {
  ARENA_OBSTACLES,
  ARENA_RADIUS,
  ENEMY_CONFIGS,
  PALETTE,
  SAFE_SPAWN_DISTANCE,
  SPAWN_GATES,
} from '../game/constants';
import type { EnemyKind } from '../game/types';
import { buildEnemyRig, type CharacterRig } from './models';

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  rig: CharacterRig;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  speed: number;
  hp: number;
  maxHp: number;
  score: number;
  xp: number;
  baseColor: number;
  hitFlashTimer: number;
  wasFlashing: boolean;
  popScale: number;
  shieldHitCooldown: number;
  behaviorPhase: number;
  lungeTimer: number;
  lungeCooldown: number;
  // Acolyte ranged telegraph state
  attackCooldown: number;
  telegraphTimer: number;
  aimDirX: number;
  aimDirZ: number;
  aimLine: THREE.Mesh | null;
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
  ringMesh: THREE.Mesh;
  fillMesh: THREE.Mesh;
  fillMat: THREE.MeshBasicMaterial;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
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

  private readonly scene: THREE.Scene;
  private readonly particleGeo: THREE.BoxGeometry;
  private readonly warningRingGeo: THREE.RingGeometry;
  private readonly warningFillGeo: THREE.CircleGeometry;
  private readonly impactRingGeo: THREE.RingGeometry;
  private readonly acolyteShotGeo: THREE.OctahedronGeometry;
  private readonly acolyteShotMat: THREE.MeshStandardMaterial;
  private readonly aimLineGeo: THREE.PlaneGeometry;

  private readonly pendingSpawns: PendingSpawn[] = [];
  private readonly particles: BurstParticle[] = [];
  private readonly impactRings: ImpactRing[] = [];
  private nextId = 1;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.particleGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    this.warningRingGeo = new THREE.RingGeometry(0.75, 0.96, 28);
    this.warningFillGeo = new THREE.CircleGeometry(0.78, 28);
    this.impactRingGeo = new THREE.RingGeometry(0.72, 1.0, 32);
    this.acolyteShotGeo = new THREE.OctahedronGeometry(0.26, 0);
    this.acolyteShotMat = new THREE.MeshStandardMaterial({
      color: 0x9bd3ff,
      emissive: 0x4b87c4,
      emissiveIntensity: 0.7,
      roughness: 0.25,
      metalness: 0.1,
    });
    this.aimLineGeo = new THREE.PlaneGeometry(0.15, 1);
  }

  public reset(): void {
    for (const enemy of this.enemies) {
      this.cleanupEnemy(enemy);
    }
    this.enemies.length = 0;

    for (const pending of this.pendingSpawns) {
      this.scene.remove(pending.ringMesh);
      this.scene.remove(pending.fillMesh);
      (pending.ringMesh.material as THREE.Material).dispose();
      pending.fillMat.dispose();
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
  }

  public getActiveAndPendingCount(): number {
    return this.enemies.length + this.pendingSpawns.length;
  }

  public queueSpawn(
    kind: EnemyKind,
    wave: number,
    playerX: number,
    playerZ: number,
    mode: 'gate' | 'ring',
    onGatePulse?: (gateIndex: number, duration: number) => void,
  ): void {
    // Dune Jackals hunt in coordinated packs of 2-3 from the same gate
    const packSize = kind === 'jackal' ? (wave >= 3 ? 3 : 2) : 1;
    const duration =
      kind === 'warlord' ? 1.4 : mode === 'gate' ? 0.95 : 1.15;

    let baseSpawnX = 0;
    let baseSpawnZ = 0;
    let tangentX = 1;
    let tangentZ = 0;

    if (mode === 'gate') {
      const candidates = SPAWN_GATES.map((gate, index) => ({
        gate,
        index,
        distSq:
          (gate.x - playerX) * (gate.x - playerX) +
          (gate.z - playerZ) * (gate.z - playerZ),
      })).filter(
        (c) => c.distSq >= SAFE_SPAWN_DISTANCE * SAFE_SPAWN_DISTANCE,
      );

      const pool =
        candidates.length > 0
          ? candidates
          : SPAWN_GATES.map((gate, index) => ({ gate, index, distSq: 0 }));
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      tangentX = -Math.sin(chosen.gate.angle);
      tangentZ = Math.cos(chosen.gate.angle);
      baseSpawnX = chosen.gate.x - Math.cos(chosen.gate.angle) * 0.7;
      baseSpawnZ = chosen.gate.z - Math.sin(chosen.gate.angle) * 0.7;
      onGatePulse?.(chosen.index, duration);
    } else {
      let found = false;
      for (let attempt = 0; attempt < 16; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 4.5 + Math.random() * (ARENA_RADIUS - 7.5);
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
        baseSpawnX = Math.cos(awayAngle) * (ARENA_RADIUS - 3);
        baseSpawnZ = Math.sin(awayAngle) * (ARENA_RADIUS - 3);
      }
    }

    const color =
      kind === 'warlord'
        ? PALETTE.warlord
        : kind === 'viper'
          ? PALETTE.viper
          : PALETTE.spawnWarning;
    const scale =
      kind === 'warlord'
        ? 1.9
        : kind === 'juggernaut' || kind === 'scorpion'
          ? 1.25
          : 0.92;

    for (let i = 0; i < packSize; i++) {
      const spread = (i - (packSize - 1) / 2) * 1.25;
      const sx = baseSpawnX + tangentX * spread;
      const sz = baseSpawnZ + tangentZ * spread;

      const ringMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      });
      const ringMesh = new THREE.Mesh(this.warningRingGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(sx, 0.04, sz);
      ringMesh.scale.setScalar(scale);
      this.scene.add(ringMesh);

      const fillMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      });
      const fillMesh = new THREE.Mesh(this.warningFillGeo, fillMat);
      fillMesh.rotation.x = -Math.PI / 2;
      fillMesh.position.set(sx, 0.035, sz);
      fillMesh.scale.setScalar(0.05);
      this.scene.add(fillMesh);

      this.pendingSpawns.push({
        kind,
        wave,
        x: sx,
        z: sz,
        timer: duration + i * 0.08,
        duration: duration + i * 0.08,
        ringMesh,
        fillMesh,
        fillMat,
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
    enemy.vx += knockbackX * kbResist;
    enemy.vz += knockbackZ * kbResist;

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
          enemy.kind === 'warlord' ? 4.5 : 2.3,
        );
      }
      this.removeEnemy(enemy);
      return true;
    }
    return false;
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
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.impactRingGeo, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.07, z);
    mesh.scale.setScalar(0.35);
    this.scene.add(mesh);

    this.impactRings.push({
      mesh,
      material,
      life: 0.32,
      maxLife: 0.32,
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

  public removeEnemyProjectileAt(index: number): void {
    const ep = this.enemyProjectiles[index];
    if (!ep) return;
    this.scene.remove(ep.mesh);
    this.enemyProjectiles.splice(index, 1);
  }

  public update(
    playerX: number,
    playerZ: number,
    beaconConverge: boolean,
    dt: number,
    onAcolyteFire?: () => void,
  ): void {
    // 1. Update telegraphed pending spawns
    for (let i = this.pendingSpawns.length - 1; i >= 0; i--) {
      const p = this.pendingSpawns[i];
      p.timer -= dt;
      const progress = Math.min(1, 1 - p.timer / p.duration);
      const targetScale =
        p.kind === 'warlord'
          ? 1.9
          : p.kind === 'juggernaut' || p.kind === 'scorpion'
            ? 1.25
            : 0.92;
      p.fillMesh.scale.setScalar(Math.max(0.05, progress * targetScale));
      p.fillMat.opacity = 0.22 + progress * 0.35;

      if (p.timer <= 0) {
        this.scene.remove(p.ringMesh);
        this.scene.remove(p.fillMesh);
        (p.ringMesh.material as THREE.Material).dispose();
        p.fillMat.dispose();
        this.pendingSpawns.splice(i, 1);
        this.materializeEnemy(p.kind, p.wave, p.x, p.z);
      }
    }

    // 2. Update active enemies
    const convergeBoost = beaconConverge ? 1.18 : 1.0;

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

      if (e.kind === 'viper') {
        // S-curve serpentine weaving perpendicular to pursuit vector
        const waveSide = Math.sin(e.behaviorPhase * 5.2) * 0.72;
        const perpX = -dirZ;
        const perpZ = dirX;
        targetVx = (dirX + perpX * waveSide) * e.speed * convergeBoost;
        targetVz = (dirZ + perpZ * waveSide) * e.speed * convergeBoost;
      } else if (e.kind === 'scorpion') {
        // Periodic short-range pincer lunge burst
        if (e.lungeTimer > 0) {
          e.lungeTimer -= dt;
          targetVx = dirX * e.speed * 2.15;
          targetVz = dirZ * e.speed * 2.15;
        } else {
          e.lungeCooldown -= dt;
          if (e.lungeCooldown <= 0 && dist < 6.8 && dist > 2.2) {
            e.lungeTimer = 0.38;
            e.lungeCooldown = 2.8;
            e.popScale = 1.2;
          }
        }
      } else if (e.kind === 'acolyte') {
        // Sun-Cult Acolyte keeps range & telegraphs aimed arcane bolts
        if (e.telegraphTimer > 0) {
          targetVx = 0;
          targetVz = 0;
          e.telegraphTimer -= dt;
          this.updateAcolyteLine(e, dist);
          if (e.telegraphTimer <= 0) {
            this.fireAcolyteShot(e);
            onAcolyteFire?.();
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
          if (e.attackCooldown <= 0 && dist < 16) {
            e.telegraphTimer = 1.05;
            e.aimDirX = dirX;
            e.aimDirZ = dirZ;
            if (e.aimLine) e.aimLine.visible = true;
          }
        }
      }

      const blend = 1 - Math.exp(-8 * dt);
      e.vx += (targetVx - e.vx) * blend;
      e.vz += (targetVz - e.vz) * blend;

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

      // Resolve arena cover pillar collisions
      for (const obs of ARENA_OBSTACLES) {
        const ox = e.x - obs.x;
        const oz = e.z - obs.z;
        const minDist = e.radius + obs.radius;
        const oDistSq = ox * ox + oz * oz;
        if (oDistSq < minDist * minDist) {
          const oDist = Math.sqrt(oDistSq) || 0.001;
          e.x = obs.x + (ox / oDist) * minDist;
          e.z = obs.z + (oz / oDist) * minDist;
        }
      }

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
      if (e.kind === 'acolyte' && e.telegraphTimer > 0) {
        e.rig.root.rotation.y = Math.atan2(e.aimDirX, e.aimDirZ);
      } else if (moveSpeed > 0.25) {
        e.rig.root.rotation.y = Math.atan2(e.vx, e.vz);
      }

      // Character-specific procedural animation
      e.rig.updateAnim(moveSpeed, dt);

      // Scale-pop recovery
      e.popScale += (1 - e.popScale) * Math.min(1, dt * 14);
      e.rig.root.scale.setScalar(e.popScale);

      // Hit-flash feedback
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
        if (!e.wasFlashing) {
          e.rig.setHitFlash(true);
          e.wasFlashing = true;
        }
      } else if (e.wasFlashing) {
        e.rig.setHitFlash(false);
        e.wasFlashing = false;
      }

      if (e.shieldHitCooldown > 0) {
        e.shieldHitCooldown = Math.max(0, e.shieldHitCooldown - dt);
      }
    }

    // 3. Update enemy arcane projectiles (blocked by sandstone cover pillars)
    const maxShotDistSq = (ARENA_RADIUS + 2) * (ARENA_RADIUS + 2);
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.life -= dt;
      ep.x += ep.vx * dt;
      ep.z += ep.vz * dt;
      ep.mesh.position.x = ep.x;
      ep.mesh.position.z = ep.z;
      ep.mesh.rotation.y += dt * 7;

      let blocked = false;
      for (const obs of ARENA_OBSTACLES) {
        const dx = ep.x - obs.x;
        const dz = ep.z - obs.z;
        const r = obs.radius + ep.radius;
        if (dx * dx + dz * dz <= r * r) {
          blocked = true;
          break;
        }
      }

      if (
        blocked ||
        ep.life <= 0 ||
        ep.x * ep.x + ep.z * ep.z > maxShotDistSq
      ) {
        this.removeEnemyProjectileAt(i);
      }
    }

    // 4. Update death burst particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 14 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.12, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.y += dt * 5;
      const ratio = p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.01, ratio));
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
      r.material.opacity = (1 - progress) * 0.65;
    }
  }

  private materializeEnemy(
    kind: EnemyKind,
    wave: number,
    x: number,
    z: number,
  ): void {
    const cfg = ENEMY_CONFIGS[kind];
    const rig = buildEnemyRig(kind);
    rig.root.position.set(x, 0, z);
    this.scene.add(rig.root);

    let aimLine: THREE.Mesh | null = null;
    if (kind === 'acolyte') {
      const lineMat = new THREE.MeshBasicMaterial({
        color: PALETTE.enemyProjectile,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      });
      aimLine = new THREE.Mesh(this.aimLineGeo, lineMat);
      aimLine.rotation.x = -Math.PI / 2;
      aimLine.position.y = 0.08;
      aimLine.visible = false;
      this.scene.add(aimLine);
    }

    const hpScale = 1 + Math.floor((wave - 1) / 3) * 0.36;
    const speedScale = 1 + Math.min(wave - 1, 12) * 0.038;
    const maxHp = Math.max(1, Math.round(cfg.hp * hpScale));

    this.enemies.push({
      id: this.nextId++,
      kind,
      rig,
      x,
      z,
      vx: 0,
      vz: 0,
      radius: cfg.radius,
      speed: cfg.speed * speedScale,
      hp: maxHp,
      maxHp,
      score: cfg.score,
      xp: cfg.xp,
      baseColor: cfg.color,
      hitFlashTimer: 0,
      wasFlashing: false,
      popScale: 0.22,
      shieldHitCooldown: 0,
      behaviorPhase: Math.random() * Math.PI * 2,
      lungeTimer: 0,
      lungeCooldown: 1.8 + Math.random() * 1.2,
      attackCooldown: 1.5 + Math.random() * 0.8,
      telegraphTimer: 0,
      aimDirX: 0,
      aimDirZ: 1,
      aimLine,
    });
  }

  private updateAcolyteLine(e: EnemyEntity, playerDist: number): void {
    if (!e.aimLine) return;
    const len = Math.min(16, Math.max(4, playerDist + 2));
    e.aimLine.scale.set(1, len, 1);
    e.aimLine.position.set(
      e.x + e.aimDirX * (len * 0.5),
      0.08,
      e.z + e.aimDirZ * (len * 0.5),
    );
    e.aimLine.rotation.z = -Math.atan2(e.aimDirX, e.aimDirZ);
  }

  private fireAcolyteShot(e: EnemyEntity): void {
    const speed = 11.5;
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
      life: 2.2,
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
    for (const obs of ARENA_OBSTACLES) {
      const ox = x - obs.x;
      const oz = z - obs.z;
      const minDist = obs.radius + 1.4;
      if (ox * ox + oz * oz < minDist * minDist) {
        return false;
      }
    }
    return true;
  }

  private cleanupEnemy(enemy: EnemyEntity): void {
    this.scene.remove(enemy.rig.root);
    enemy.rig.dispose();
    if (enemy.aimLine) {
      this.scene.remove(enemy.aimLine);
      (enemy.aimLine.material as THREE.Material).dispose();
    }
  }

  private removeEnemy(enemy: EnemyEntity): void {
    const idx = this.enemies.indexOf(enemy);
    if (idx !== -1) {
      this.enemies.splice(idx, 1);
    }
    this.cleanupEnemy(enemy);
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
      });
    }
  }
}
