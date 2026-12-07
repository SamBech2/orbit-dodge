import * as THREE from 'three';
import { ARENA_OBSTACLES, ARENA_RADIUS, PALETTE } from '../game/constants';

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
}

export class ProjectileManager {
  public readonly projectiles: Projectile[] = [];

  private readonly scene: THREE.Scene;
  private readonly headGeo: THREE.SphereGeometry;
  private readonly tailGeo: THREE.ConeGeometry;
  private readonly headMat: THREE.MeshStandardMaterial;
  private readonly tailMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.headGeo = new THREE.SphereGeometry(0.2, 10, 10);
    this.tailGeo = new THREE.ConeGeometry(0.14, 0.72, 6);
    this.headMat = new THREE.MeshStandardMaterial({
      color: PALETTE.projectile,
      emissive: PALETTE.player,
      emissiveIntensity: 0.42,
      roughness: 0.4,
      metalness: 0.05,
    });
    this.tailMat = new THREE.MeshBasicMaterial({
      color: 0xffc6a8,
      transparent: true,
      opacity: 0.55,
    });
  }

  public reset(): void {
    for (const p of this.projectiles) {
      this.scene.remove(p.group);
    }
    this.projectiles.length = 0;
  }

  public fireVolley(
    originX: number,
    originZ: number,
    targetX: number,
    targetZ: number,
    count: number,
    pierceCount = 0,
  ): void {
    const baseAngle = Math.atan2(targetZ - originZ, targetX - originX);
    const spreadStep = 0.14;
    const speed = 19.5;

    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * spreadStep;
      const angle = baseAngle + offset;

      const group = new THREE.Group();
      const head = new THREE.Mesh(this.headGeo, this.headMat);
      head.castShadow = true;
      group.add(head);

      const tail = new THREE.Mesh(this.tailGeo, this.tailMat);
      tail.rotation.x = -Math.PI / 2;
      tail.position.z = -0.38;
      group.add(tail);

      group.position.set(originX, 0.75, originZ);
      group.rotation.y = Math.atan2(Math.cos(angle), Math.sin(angle));
      this.scene.add(group);

      this.projectiles.push({
        group,
        x: originX,
        z: originZ,
        vx: Math.cos(angle) * speed,
        vz: Math.sin(angle) * speed,
        radius: 0.24,
        damage: 1,
        life: 1.45,
        pierceLeft: pierceCount,
        hitEnemyIds: new Set<number>(),
      });
    }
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

      let blocked = false;
      for (const obs of ARENA_OBSTACLES) {
        const dx = p.x - obs.x;
        const dz = p.z - obs.z;
        const r = obs.radius + p.radius;
        if (dx * dx + dz * dz <= r * r) {
          blocked = true;
          break;
        }
      }

      if (blocked || p.life <= 0 || p.x * p.x + p.z * p.z > maxDistSq) {
        this.removeAt(i);
      }
    }
  }
}
