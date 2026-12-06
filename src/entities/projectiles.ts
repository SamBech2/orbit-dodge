import * as THREE from 'three';
import { ARENA_RADIUS, PALETTE } from '../game/constants';

export interface Projectile {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  damage: number;
  life: number;
}

export class ProjectileManager {
  public readonly projectiles: Projectile[] = [];

  private readonly scene: THREE.Scene;
  private readonly geometry: THREE.SphereGeometry;
  private readonly material: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.geometry = new THREE.SphereGeometry(0.2, 10, 10);
    this.material = new THREE.MeshStandardMaterial({
      color: PALETTE.projectile,
      emissive: PALETTE.player,
      emissiveIntensity: 0.35,
      roughness: 0.45,
      metalness: 0.05,
    });
  }

  public reset(): void {
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles.length = 0;
  }

  public fireVolley(
    originX: number,
    originZ: number,
    targetX: number,
    targetZ: number,
    count: number,
  ): void {
    const baseAngle = Math.atan2(targetZ - originZ, targetX - originX);
    const spreadStep = 0.14;
    const speed = 19;

    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * spreadStep;
      const angle = baseAngle + offset;

      const mesh = new THREE.Mesh(this.geometry, this.material);
      mesh.position.set(originX, 0.72, originZ);
      mesh.castShadow = true;
      this.scene.add(mesh);

      this.projectiles.push({
        mesh,
        x: originX,
        z: originZ,
        vx: Math.cos(angle) * speed,
        vz: Math.sin(angle) * speed,
        radius: 0.24,
        damage: 1,
        life: 1.4,
      });
    }
  }

  public removeAt(index: number): void {
    const p = this.projectiles[index];
    if (!p) return;
    this.scene.remove(p.mesh);
    this.projectiles.splice(index, 1);
  }

  public update(dt: number): void {
    const maxDistSq = (ARENA_RADIUS + 2) * (ARENA_RADIUS + 2);
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.x = p.x;
      p.mesh.position.z = p.z;

      if (p.life <= 0 || p.x * p.x + p.z * p.z > maxDistSq) {
        this.removeAt(i);
      }
    }
  }
}
