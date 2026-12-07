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

/**
 * Fires glowing golden Sun-Arrows from the Dune Ranger's recurve Sun-Bow.
 */
export class ProjectileManager {
  public readonly projectiles: Projectile[] = [];

  private readonly scene: THREE.Scene;
  private readonly shaftGeo: THREE.CylinderGeometry;
  private readonly tipGeo: THREE.ConeGeometry;
  private readonly fletchGeo: THREE.ConeGeometry;
  private readonly trailGeo: THREE.ConeGeometry;
  private readonly shaftMat: THREE.MeshStandardMaterial;
  private readonly tipMat: THREE.MeshStandardMaterial;
  private readonly fletchMat: THREE.MeshStandardMaterial;
  private readonly trailMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.shaftGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.78, 6);
    this.tipGeo = new THREE.ConeGeometry(0.11, 0.28, 5);
    this.fletchGeo = new THREE.ConeGeometry(0.095, 0.22, 4);
    this.trailGeo = new THREE.ConeGeometry(0.11, 0.65, 6);

    this.shaftMat = new THREE.MeshStandardMaterial({
      color: 0xffe4a8,
      emissive: 0xe6a83a,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    this.tipMat = new THREE.MeshStandardMaterial({
      color: PALETTE.goldPickup,
      emissive: 0xffb347,
      emissiveIntensity: 0.7,
      roughness: 0.28,
      metalness: 0.3,
    });
    this.fletchMat = new THREE.MeshStandardMaterial({
      color: PALETTE.player,
      emissive: PALETTE.player,
      emissiveIntensity: 0.3,
      roughness: 0.6,
    });
    this.trailMat = new THREE.MeshBasicMaterial({
      color: 0xffd78a,
      transparent: true,
      opacity: 0.48,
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
    const spreadStep = 0.13;
    const speed = 21.5;

    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * spreadStep;
      const angle = baseAngle + offset;

      const group = new THREE.Group();

      const shaft = new THREE.Mesh(this.shaftGeo, this.shaftMat);
      shaft.rotation.x = Math.PI / 2;
      group.add(shaft);

      const tip = new THREE.Mesh(this.tipGeo, this.tipMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.48;
      group.add(tip);

      const fletch = new THREE.Mesh(this.fletchGeo, this.fletchMat);
      fletch.rotation.x = Math.PI / 2;
      fletch.position.z = -0.34;
      group.add(fletch);

      const trail = new THREE.Mesh(this.trailGeo, this.trailMat);
      trail.rotation.x = -Math.PI / 2;
      trail.position.z = -0.68;
      group.add(trail);

      group.position.set(originX, 0.96, originZ);
      group.rotation.y = Math.atan2(Math.cos(angle), Math.sin(angle));
      this.scene.add(group);

      this.projectiles.push({
        group,
        x: originX,
        z: originZ,
        vx: Math.cos(angle) * speed,
        vz: Math.sin(angle) * speed,
        radius: 0.26,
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
