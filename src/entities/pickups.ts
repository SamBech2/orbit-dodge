import * as THREE from 'three';
import { PALETTE } from '../game/constants';

export interface ShardPickup {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  xpValue: number;
  scoreValue: number;
  isGold: boolean;
  age: number;
}

export interface CollectedResult {
  xp: number;
  score: number;
  count: number;
  hasGold: boolean;
}

export class PickupManager {
  private readonly scene: THREE.Scene;
  private readonly geometry: THREE.OctahedronGeometry;
  private readonly mintMaterial: THREE.MeshStandardMaterial;
  private readonly goldMaterial: THREE.MeshStandardMaterial;
  private readonly pickups: ShardPickup[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.geometry = new THREE.OctahedronGeometry(0.32, 0);
    this.mintMaterial = new THREE.MeshStandardMaterial({
      color: PALETTE.mintPickup,
      emissive: 0x3b7a5e,
      emissiveIntensity: 0.22,
      roughness: 0.42,
      metalness: 0.08,
    });
    this.goldMaterial = new THREE.MeshStandardMaterial({
      color: PALETTE.goldPickup,
      emissive: 0xd49c3d,
      emissiveIntensity: 0.34,
      roughness: 0.36,
      metalness: 0.14,
    });
  }

  public reset(): void {
    for (const p of this.pickups) {
      this.scene.remove(p.mesh);
    }
    this.pickups.length = 0;
  }

  public spawnShard(
    x: number,
    z: number,
    xpValue: number,
    isGold = false,
  ): void {
    const mesh = new THREE.Mesh(
      this.geometry,
      isGold ? this.goldMaterial : this.mintMaterial,
    );
    mesh.position.set(x, 0.5, z);
    mesh.castShadow = true;
    mesh.scale.setScalar(0.1);
    this.scene.add(mesh);

    this.pickups.push({
      mesh,
      x,
      z,
      xpValue: isGold ? xpValue * 2 : xpValue,
      scoreValue: isGold ? 30 : 10,
      isGold,
      age: 0,
    });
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
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
        continue;
      }

      if (distSq < magnetRadiusSq) {
        const dist = Math.sqrt(distSq) || 1;
        p.x += (dx / dist) * magnetPullSpeed * dt;
        p.z += (dz / dist) * magnetPullSpeed * dt;
      }

      const targetScale = p.isGold ? 1.22 : 1.0;
      const pop = Math.min(targetScale, p.mesh.scale.x + dt * 7);
      p.mesh.scale.setScalar(pop);

      p.mesh.position.x = p.x;
      p.mesh.position.z = p.z;
      p.mesh.position.y = 0.5 + Math.sin(p.age * 4.5) * 0.14;
      p.mesh.rotation.y += dt * 2.8;
    }

    return { xp, score, count, hasGold };
  }
}
