import * as THREE from 'three';
import { intersectsArenaStatics } from '../game/collision';
import { ARENA_RADIUS } from '../game/constants';
import { getGlowSpriteTexture } from '../game/textures';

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
 * Fires glowing golden Sun-Arrows with luminous ribbon trails from the Dune Ranger's Sun-Bow.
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
  private readonly glowMat: THREE.SpriteMaterial;
  private readonly solarTrailMat: THREE.MeshBasicMaterial;
  private readonly solarGlowMat: THREE.SpriteMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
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
      map: getGlowSpriteTexture(),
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
      map: getGlowSpriteTexture(),
      color: 0xff8c42,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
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

      const glow = new THREE.Sprite(solarRain ? this.solarGlowMat : this.glowMat);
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

      const blocked = intersectsArenaStatics(p.x, p.z, p.radius);

      if (blocked || p.life <= 0 || p.x * p.x + p.z * p.z > maxDistSq) {
        this.removeAt(i);
      }
    }
  }
}
