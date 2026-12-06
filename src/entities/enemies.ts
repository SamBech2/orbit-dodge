import * as THREE from 'three';
import { ARENA_RADIUS, ENEMY_CONFIGS, PALETTE } from '../game/constants';
import type { EnemyKind } from '../game/types';

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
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
  popScale: number;
  shieldHitCooldown: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class EnemyManager {
  public readonly enemies: EnemyEntity[] = [];

  private readonly scene: THREE.Scene;
  private readonly geometries: Record<EnemyKind, THREE.BufferGeometry>;
  private readonly particleGeo: THREE.BoxGeometry;
  private readonly particles: BurstParticle[] = [];
  private nextId = 1;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.geometries = {
      chaser: new THREE.BoxGeometry(0.95, 0.95, 0.95),
      flanker: new THREE.ConeGeometry(0.5, 1.15, 6),
      brute: new THREE.CylinderGeometry(0.82, 0.9, 1.25, 10),
    };
    this.particleGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
  }

  public reset(): void {
    for (const enemy of this.enemies) {
      this.scene.remove(enemy.mesh);
      enemy.material.dispose();
    }
    this.enemies.length = 0;

    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles.length = 0;
  }

  public spawn(kind: EnemyKind, wave: number): EnemyEntity {
    const cfg = ENEMY_CONFIGS[kind];
    const angle = Math.random() * Math.PI * 2;
    const spawnDist = ARENA_RADIUS - 0.8;
    const x = Math.cos(angle) * spawnDist;
    const z = Math.sin(angle) * spawnDist;

    const material = new THREE.MeshStandardMaterial({
      color: cfg.color,
      roughness: 0.78,
      metalness: 0.04,
    });
    const mesh = new THREE.Mesh(this.geometries[kind], material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const yHeight = kind === 'brute' ? 0.65 : kind === 'flanker' ? 0.62 : 0.5;
    mesh.position.set(x, yHeight, z);
    if (kind === 'flanker') {
      mesh.rotation.x = Math.PI / 2;
    }

    this.scene.add(mesh);

    const hpScale = 1 + Math.floor((wave - 1) / 3) * 0.4;
    const speedScale = 1 + Math.min(wave - 1, 12) * 0.045;
    const maxHp = Math.max(1, Math.round(cfg.hp * hpScale));

    const enemy: EnemyEntity = {
      id: this.nextId++,
      kind,
      mesh,
      material,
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
      popScale: 0.25,
      shieldHitCooldown: 0,
    };

    this.enemies.push(enemy);
    return enemy;
  }

  public damageEnemy(
    enemy: EnemyEntity,
    amount: number,
    knockbackX = 0,
    knockbackZ = 0,
  ): boolean {
    enemy.hp -= amount;
    enemy.hitFlashTimer = 0.11;
    enemy.popScale = 1.28;
    enemy.vx += knockbackX;
    enemy.vz += knockbackZ;

    if (enemy.hp <= 0) {
      this.spawnDeathBurst(enemy.x, enemy.z, enemy.baseColor);
      this.removeEnemy(enemy);
      return true;
    }
    return false;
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

  public update(
    playerX: number,
    playerZ: number,
    beaconConverge: boolean,
    dt: number,
  ): void {
    const convergeBoost = beaconConverge ? 1.24 : 1.0;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const dx = playerX - e.x;
      const dz = playerZ - e.z;
      const dist = Math.hypot(dx, dz) || 1;

      const targetVx = (dx / dist) * e.speed * convergeBoost;
      const targetVz = (dz / dist) * e.speed * convergeBoost;

      // Blend knockback velocity back to pursuit velocity
      const blend = 1 - Math.exp(-8 * dt);
      e.vx += (targetVx - e.vx) * blend;
      e.vz += (targetVz - e.vz) * blend;

      e.x += e.vx * dt;
      e.z += e.vz * dt;

      // Soft separation between enemies so they don't stack into one point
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

      // Clamp to arena
      const maxDist = ARENA_RADIUS - e.radius;
      const rSq = e.x * e.x + e.z * e.z;
      if (rSq > maxDist * maxDist) {
        const r = Math.sqrt(rSq);
        e.x = (e.x / r) * maxDist;
        e.z = (e.z / r) * maxDist;
      }

      e.mesh.position.x = e.x;
      e.mesh.position.z = e.z;

      if (e.kind === 'flanker') {
        e.mesh.rotation.set(Math.PI / 2, 0, -Math.atan2(e.vx, e.vz));
      } else if (e.kind === 'chaser') {
        e.mesh.rotation.y += dt * 1.8;
      } else {
        e.mesh.rotation.y += dt * 0.7;
      }

      // Scale-pop recovery
      e.popScale += (1 - e.popScale) * Math.min(1, dt * 14);
      e.mesh.scale.setScalar(e.popScale);

      // Hit-flash feedback
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
        e.material.color.setHex(PALETTE.hitFlash);
        e.material.emissive.setHex(e.baseColor);
        e.material.emissiveIntensity = 0.4;
      } else {
        e.material.color.setHex(e.baseColor);
        e.material.emissive.setHex(0x000000);
        e.material.emissiveIntensity = 0;
      }

      if (e.shieldHitCooldown > 0) {
        e.shieldHitCooldown = Math.max(0, e.shieldHitCooldown - dt);
      }
    }

    // Update lightweight death burst particles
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
  }

  private removeEnemy(enemy: EnemyEntity): void {
    const idx = this.enemies.indexOf(enemy);
    if (idx !== -1) {
      this.enemies.splice(idx, 1);
    }
    this.scene.remove(enemy.mesh);
    enemy.material.dispose();
  }

  private spawnDeathBurst(x: number, z: number, color: number): void {
    const count = 5;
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
      const speed = 2.6 + Math.random() * 2.8;
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * speed,
        vy: 3.4 + Math.random() * 2.2,
        vz: Math.sin(angle) * speed,
        life: 0.38,
        maxLife: 0.38,
      });
    }
  }
}
