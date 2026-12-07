import * as THREE from 'three';
import { intersectsArenaStatics } from '../game/collision';
import { ARENA_RADIUS } from '../game/constants';
import { getGlowSpriteTexture } from '../game/textures';
import type { AttackStyle } from '../game/types';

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
  style: AttackStyle;
  splashRadius: number;
  appliesChill: boolean;
  shatterOnKill: boolean;
}

export interface FireBiomeVolleyOptions {
  style: AttackStyle;
  originX: number;
  originZ: number;
  targetX: number;
  targetZ: number;
  facingAngle: number;
  count: number;
  pierceCount: number;
  evolved: boolean;
  nearbyEnemies?: Array<{ x: number; z: number }>;
}

/**
 * Manages biome-specific hero projectiles using shared per-style geometries & materials:
 *  - Desert (`sunArrows`): Golden Sun-Arrows & Solar Rain blazing volleys
 *  - Tundra (`frostLances`): High-velocity crystalline Frost Lances & radial ice splinters
 *  - Waterworld (`shipBroadsides`): Port/Starboard naval broadside cannonballs + Swivel Bow-Chaser
 */
export class ProjectileManager {
  public readonly projectiles: Projectile[] = [];

  private readonly scene: THREE.Scene;

  // Sun-Arrow shared geometries & materials (Desert)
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

  // Frost Lance & Splinter shared geometries & materials (Tundra)
  private readonly lanceShaftGeo: THREE.CylinderGeometry;
  private readonly lanceTipGeo: THREE.ConeGeometry;
  private readonly lanceCollarGeo: THREE.OctahedronGeometry;
  private readonly lanceTrailGeo: THREE.ConeGeometry;
  private readonly splinterGeo: THREE.OctahedronGeometry;
  private readonly splinterTrailGeo: THREE.ConeGeometry;
  private readonly frostCoreMat: THREE.MeshStandardMaterial;
  private readonly frostCrystalMat: THREE.MeshStandardMaterial;
  private readonly frostTrailMat: THREE.MeshBasicMaterial;
  private readonly frostEvolvedTrailMat: THREE.MeshBasicMaterial;
  private readonly frostGlowMat: THREE.SpriteMaterial;
  private readonly frostEvolvedGlowMat: THREE.SpriteMaterial;

  // Naval Broadside Cannonball shared geometries & materials (Waterworld)
  private readonly cannonBallGeo: THREE.SphereGeometry;
  private readonly cannonBandGeo: THREE.TorusGeometry;
  private readonly cannonTrailGeo: THREE.ConeGeometry;
  private readonly cannonIronMat: THREE.MeshStandardMaterial;
  private readonly cannonEvolvedIronMat: THREE.MeshStandardMaterial;
  private readonly cannonBronzeMat: THREE.MeshStandardMaterial;
  private readonly cannonTrailMat: THREE.MeshBasicMaterial;
  private readonly cannonEvolvedTrailMat: THREE.MeshBasicMaterial;
  private readonly cannonGlowMat: THREE.SpriteMaterial;
  private readonly cannonEvolvedGlowMat: THREE.SpriteMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const glowTex = getGlowSpriteTexture();

    // 1. Desert Sun-Arrows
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
      map: glowTex,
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
      map: glowTex,
      color: 0xff8c42,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // 2. Tundra Frost Lances & Ice Splinters
    this.lanceShaftGeo = new THREE.CylinderGeometry(0.052, 0.024, 1.12, 6);
    this.lanceTipGeo = new THREE.ConeGeometry(0.125, 0.42, 6);
    this.lanceCollarGeo = new THREE.OctahedronGeometry(0.13, 0);
    this.lanceTrailGeo = new THREE.ConeGeometry(0.16, 2.05, 6);
    this.splinterGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.splinterTrailGeo = new THREE.ConeGeometry(0.095, 0.9, 5);

    this.frostCoreMat = new THREE.MeshStandardMaterial({
      color: 0xf0fdff,
      emissive: 0x8af4ff,
      emissiveIntensity: 1.3,
      roughness: 0.14,
      metalness: 0.18,
    });
    this.frostCrystalMat = new THREE.MeshStandardMaterial({
      color: 0x9cf3ff,
      emissive: 0x32d4f5,
      emissiveIntensity: 1.05,
      roughness: 0.16,
      metalness: 0.25,
    });
    this.frostTrailMat = new THREE.MeshBasicMaterial({
      color: 0x70ecff,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.frostEvolvedTrailMat = new THREE.MeshBasicMaterial({
      color: 0x9cfffa,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.frostGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x6beeff,
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.frostEvolvedGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xb2ffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // 3. Waterworld Naval Broadside Cannonballs
    this.cannonBallGeo = new THREE.SphereGeometry(0.28, 10, 10);
    this.cannonBandGeo = new THREE.TorusGeometry(0.26, 0.045, 6, 12);
    this.cannonTrailGeo = new THREE.ConeGeometry(0.22, 1.75, 7);

    this.cannonIronMat = new THREE.MeshStandardMaterial({
      color: 0x3b3532,
      emissive: 0xb8511c,
      emissiveIntensity: 0.62,
      roughness: 0.34,
      metalness: 0.78,
    });
    this.cannonEvolvedIronMat = new THREE.MeshStandardMaterial({
      color: 0x4d3428,
      emissive: 0xff6e24,
      emissiveIntensity: 1.05,
      roughness: 0.25,
      metalness: 0.72,
    });
    this.cannonBronzeMat = new THREE.MeshStandardMaterial({
      color: 0xe6ad52,
      emissive: 0xff852e,
      emissiveIntensity: 0.85,
      roughness: 0.24,
      metalness: 0.82,
    });
    this.cannonTrailMat = new THREE.MeshBasicMaterial({
      color: 0xff8b36,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.cannonEvolvedTrailMat = new THREE.MeshBasicMaterial({
      color: 0xffb342,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.cannonGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff8d3a,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.cannonEvolvedGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffc65c,
      transparent: true,
      opacity: 0.94,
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

  /**
   * Fires a biome-styled attack volley matching the active hero's weapon kit.
   */
  public fireBiomeVolley(opts: FireBiomeVolleyOptions): void {
    switch (opts.style) {
      case 'frostLances':
        this.fireFrostLanceVolley(
          opts.originX,
          opts.originZ,
          opts.targetX,
          opts.targetZ,
          opts.count,
          opts.pierceCount,
          opts.evolved,
        );
        return;
      case 'shipBroadsides':
        this.fireShipBroadsideVolley(
          opts.originX,
          opts.originZ,
          opts.targetX,
          opts.targetZ,
          opts.facingAngle,
          opts.count,
          opts.pierceCount,
          opts.evolved,
        );
        return;
      case 'sunArrows':
      default:
        this.fireVolley(
          opts.originX,
          opts.originZ,
          opts.targetX,
          opts.targetZ,
          opts.count,
          opts.pierceCount,
          opts.evolved,
        );
        return;
    }
  }

  /**
   * Fires golden Sun-Arrows (Desert baseline & Solar Rain evolution).
   */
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

      const glow = new THREE.Sprite(
        solarRain ? this.solarGlowMat : this.glowMat,
      );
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
        style: 'sunArrows',
        splashRadius: 0,
        appliesChill: false,
        shatterOnKill: false,
      });
    }
  }

  /**
   * Spawns radial fast crystalline ice splinters when a chilled/lanced Tundra foe shatters.
   * Splinters apply chill but set `shatterOnKill: false` to avoid recursive shatter chains.
   */
  public fireFrostSplinters(originX: number, originZ: number, count = 3): void {
    const shardCount = Math.max(1, count);
    const baseAngle = Math.random() * Math.PI * 2;
    const speed = 23;

    for (let i = 0; i < shardCount; i++) {
      const angle = baseAngle + (i / shardCount) * Math.PI * 2;
      const vx = Math.cos(angle) * speed;
      const vz = Math.sin(angle) * speed;

      const group = new THREE.Group();

      const shard = new THREE.Mesh(this.splinterGeo, this.frostCoreMat);
      shard.scale.set(0.75, 0.75, 1.65);
      group.add(shard);

      const trail = new THREE.Mesh(this.splinterTrailGeo, this.frostTrailMat);
      trail.rotation.x = -Math.PI / 2;
      trail.position.z = -0.5;
      group.add(trail);

      const glow = new THREE.Sprite(this.frostGlowMat);
      glow.scale.set(0.85, 0.85, 1);
      group.add(glow);

      group.position.set(originX, 0.9, originZ);
      group.rotation.y = Math.atan2(vx, vz);
      this.scene.add(group);

      this.projectiles.push({
        group,
        x: originX,
        z: originZ,
        vx,
        vz,
        radius: 0.24,
        damage: 1,
        life: 0.45,
        pierceLeft: 0,
        hitEnemyIds: new Set<number>(),
        style: 'frostLances',
        splashRadius: 0,
        appliesChill: true,
        shatterOnKill: false,
      });
    }
  }

  private fireFrostLanceVolley(
    originX: number,
    originZ: number,
    targetX: number,
    targetZ: number,
    count: number,
    pierceCount: number,
    evolved: boolean,
  ): void {
    const baseAngle = Math.atan2(targetZ - originZ, targetX - originX);
    const totalCount = evolved ? count + 2 : count;
    const spreadStep = evolved ? 0.135 : 0.12;
    const speed = evolved ? 27 : 25;

    for (let i = 0; i < totalCount; i++) {
      const offset = (i - (totalCount - 1) / 2) * spreadStep;
      const angle = baseAngle + offset;
      const vx = Math.cos(angle) * speed;
      const vz = Math.sin(angle) * speed;

      const group = new THREE.Group();

      const shaft = new THREE.Mesh(this.lanceShaftGeo, this.frostCrystalMat);
      shaft.rotation.x = Math.PI / 2;
      if (evolved) {
        shaft.scale.set(1.22, 1.08, 1.22);
      }
      group.add(shaft);

      const tip = new THREE.Mesh(this.lanceTipGeo, this.frostCoreMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.62;
      if (evolved) {
        tip.scale.setScalar(1.2);
      }
      group.add(tip);

      const collar = new THREE.Mesh(this.lanceCollarGeo, this.frostCoreMat);
      collar.position.z = -0.22;
      collar.scale.set(evolved ? 1.35 : 1.05, 0.72, 1.2);
      group.add(collar);

      const trail = new THREE.Mesh(
        this.lanceTrailGeo,
        evolved ? this.frostEvolvedTrailMat : this.frostTrailMat,
      );
      trail.rotation.x = -Math.PI / 2;
      trail.position.z = -1.02;
      if (evolved) {
        trail.scale.set(1.38, 1.35, 1.38);
      }
      group.add(trail);

      const glow = new THREE.Sprite(
        evolved ? this.frostEvolvedGlowMat : this.frostGlowMat,
      );
      glow.position.z = 0.28;
      const glowScale = evolved ? 1.55 : 1.15;
      glow.scale.set(glowScale, glowScale, 1);
      group.add(glow);

      group.position.set(originX, 0.98, originZ);
      group.rotation.y = Math.atan2(vx, vz);
      this.scene.add(group);

      this.projectiles.push({
        group,
        x: originX,
        z: originZ,
        vx,
        vz,
        radius: evolved ? 0.32 : 0.27,
        damage: 1,
        life: 1.55,
        pierceLeft: pierceCount,
        hitEnemyIds: new Set<number>(),
        style: 'frostLances',
        splashRadius: 0,
        appliesChill: true,
        shatterOnKill: true,
      });
    }
  }

  private fireShipBroadsideVolley(
    originX: number,
    originZ: number,
    targetX: number,
    targetZ: number,
    facingAngle: number,
    count: number,
    pierceCount: number,
    evolved: boolean,
  ): void {
    // Ship basis vectors in world XZ plane (+Z forward rotated by facingAngle)
    const fwdX = Math.sin(facingAngle);
    const fwdZ = Math.cos(facingAngle);
    const starboardX = Math.cos(facingAngle);
    const starboardZ = -Math.sin(facingAngle);
    const portX = -starboardX;
    const portZ = -starboardZ;

    const perSide = Math.max(1, Math.ceil(count / 2)) + (evolved ? 1 : 0);
    const broadsideSpeed = evolved ? 19.5 : 17.5;
    const spreadStep = evolved ? 0.13 : 0.11;

    // Fire Starboard & Port broadside barrages perpendicular to ship hull
    const flanks: Array<{ dx: number; dz: number; fanSign: number }> = [
      { dx: starboardX, dz: starboardZ, fanSign: 1 },
      { dx: portX, dz: portZ, fanSign: -1 },
    ];

    for (const flank of flanks) {
      const baseAngle = Math.atan2(flank.dz, flank.dx);
      for (let i = 0; i < perSide; i++) {
        const centered = i - (perSide - 1) / 2;
        const shotAngle = baseAngle + centered * spreadStep * flank.fanSign;

        let spawnX = originX + flank.dx * 0.76 + fwdX * (centered * 0.56);
        let spawnZ = originZ + flank.dz * 0.76 + fwdZ * (centered * 0.56);
        if (intersectsArenaStatics(spawnX, spawnZ, 0.34)) {
          spawnX = originX;
          spawnZ = originZ;
        }

        this.spawnCannonball(
          spawnX,
          spawnZ,
          Math.cos(shotAngle) * broadsideSpeed,
          Math.sin(shotAngle) * broadsideSpeed,
          pierceCount,
          evolved,
        );
      }
    }

    // Swivel Bow-Chaser aimed directly at the locked target
    const toTargetX = targetX - originX;
    const toTargetZ = targetZ - originZ;
    const hasTargetDir = toTargetX * toTargetX + toTargetZ * toTargetZ > 0.0001;
    const chaserAngle = hasTargetDir
      ? Math.atan2(toTargetZ, toTargetX)
      : Math.atan2(fwdZ, fwdX);
    const chaserSpeed = evolved ? 21.5 : 19.5;

    let bowX = originX + fwdX * 0.88;
    let bowZ = originZ + fwdZ * 0.88;
    if (intersectsArenaStatics(bowX, bowZ, 0.34)) {
      bowX = originX;
      bowZ = originZ;
    }

    this.spawnCannonball(
      bowX,
      bowZ,
      Math.cos(chaserAngle) * chaserSpeed,
      Math.sin(chaserAngle) * chaserSpeed,
      pierceCount,
      evolved,
    );
  }

  private spawnCannonball(
    originX: number,
    originZ: number,
    vx: number,
    vz: number,
    pierceCount: number,
    evolved: boolean,
  ): void {
    const group = new THREE.Group();
    const scale = evolved ? 1.18 : 1.0;

    const ball = new THREE.Mesh(
      this.cannonBallGeo,
      evolved ? this.cannonEvolvedIronMat : this.cannonIronMat,
    );
    ball.scale.setScalar(scale);
    group.add(ball);

    const band = new THREE.Mesh(this.cannonBandGeo, this.cannonBronzeMat);
    band.rotation.x = Math.PI / 2;
    band.scale.setScalar(scale);
    group.add(band);

    const trail = new THREE.Mesh(
      this.cannonTrailGeo,
      evolved ? this.cannonEvolvedTrailMat : this.cannonTrailMat,
    );
    trail.rotation.x = -Math.PI / 2;
    trail.position.z = -0.92 * scale;
    trail.scale.set(
      evolved ? 1.28 : 1.0,
      evolved ? 1.32 : 1.0,
      evolved ? 1.28 : 1.0,
    );
    group.add(trail);

    const glow = new THREE.Sprite(
      evolved ? this.cannonEvolvedGlowMat : this.cannonGlowMat,
    );
    glow.position.z = 0.05;
    const glowScale = evolved ? 1.75 : 1.35;
    glow.scale.set(glowScale, glowScale, 1);
    group.add(glow);

    group.position.set(originX, 0.84, originZ);
    group.rotation.y = Math.atan2(vx, vz);
    this.scene.add(group);

    this.projectiles.push({
      group,
      x: originX,
      z: originZ,
      vx,
      vz,
      radius: evolved ? 0.37 : 0.32,
      damage: evolved ? 2 : 1,
      life: 1.25,
      pierceLeft: pierceCount,
      hitEnemyIds: new Set<number>(),
      style: 'shipBroadsides',
      splashRadius: evolved ? 3.2 : 2.5,
      appliesChill: false,
      shatterOnKill: false,
    });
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
