import * as THREE from 'three';
import {
  getOasisSpeedMultiplier,
  resolveArenaStaticCollisions,
} from '../game/collision';
import {
  ARENA_RADIUS,
  PALETTE,
  PLAYER_AUTO_AIM_RANGE,
  PLAYER_BASE_FIRE_INTERVAL,
  PLAYER_BASE_MAX_HP,
  PLAYER_BASE_SPEED,
  PLAYER_INVULN_DURATION,
  PLAYER_RADIUS,
} from '../game/constants';
import type { InputVector, UpgradeId, UpgradeLevels } from '../game/types';
import {
  buildDuneRangerRig,
  loadHeroGlbModel,
  type CharacterRig,
} from './models';

export interface ShieldOrbPosition {
  x: number;
  z: number;
  radius: number;
}

export class Player {
  public readonly group = new THREE.Group();
  public readonly position = new THREE.Vector3(0, 0, 0);
  public readonly radius = PLAYER_RADIUS;

  public hp = PLAYER_BASE_MAX_HP;
  public maxHp = PLAYER_BASE_MAX_HP;
  public upgrades: UpgradeLevels = {
    fireRate: 0,
    moveSpeed: 0,
    multiShot: 0,
    orbitShield: 0,
    piercing: 0,
    magnet: 0,
    vitality: 0,
    sunstoneNova: 0,
  };

  private readonly scene: THREE.Scene;
  private readonly characterPivot = new THREE.Group();
  private rig: CharacterRig;
  private readonly muzzleFlash: THREE.Mesh;
  private readonly muzzleFlashMat: THREE.MeshBasicMaterial;
  private readonly targetReticle: THREE.Mesh;
  private readonly shieldGroup = new THREE.Group();
  private readonly shieldOrbs: THREE.Mesh[] = [];
  private readonly shieldGeo: THREE.OctahedronGeometry;
  private readonly shieldMat: THREE.MeshStandardMaterial;
  private readonly novaRing: THREE.Mesh;
  private readonly novaRingMat: THREE.MeshBasicMaterial;
  private readonly dustGeo: THREE.SphereGeometry;
  private readonly dustPuffs: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    life: number;
    maxLife: number;
    vy: number;
  }> = [];

  private readonly shieldOrbitRadius = 2.15;
  private readonly shieldOrbRadius = 0.38;

  private invulnTimer = 0;
  private hitFlashTimer = 0;
  private muzzleTimer = 0;
  private attackPulse = 0;
  private dustSpawnTimer = 0;
  private popScale = 1;
  private shieldAngle = 0;
  private facingAngle = 0;
  private novaCooldown = 0;
  private novaAnimTimer = 0;
  private novaAnimRadius = 5.5;
  private wasFlashing = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.dustGeo = new THREE.SphereGeometry(0.18, 6, 6);
    // Procedural articulated Dune Ranger default rig
    this.rig = buildDuneRangerRig();
    this.characterPivot.add(this.rig.root);

    // Muzzle flash glow at bow tip
    const flashGeo = new THREE.SphereGeometry(0.24, 10, 10);
    this.muzzleFlashMat = new THREE.MeshBasicMaterial({
      color: 0xffe9b5,
      transparent: true,
      opacity: 0,
    });
    this.muzzleFlash = new THREE.Mesh(flashGeo, this.muzzleFlashMat);
    this.muzzleFlash.position.set(0, 1.02, 0.85);
    this.characterPivot.add(this.muzzleFlash);

    this.group.add(this.characterPivot);

    // Subtle ground ring under player
    const baseRingGeo = new THREE.RingGeometry(0.66, 0.8, 32);
    const baseRingMat = new THREE.MeshBasicMaterial({
      color: PALETTE.player,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
    });
    const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.03;
    this.group.add(baseRing);

    // Subtle auto-aim firing range indicator ring
    const rangeRingGeo = new THREE.RingGeometry(
      PLAYER_AUTO_AIM_RANGE - 0.09,
      PLAYER_AUTO_AIM_RANGE,
      72,
    );
    const rangeRingMat = new THREE.MeshBasicMaterial({
      color: PALETTE.player,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
    });
    const rangeRing = new THREE.Mesh(rangeRingGeo, rangeRingMat);
    rangeRing.rotation.x = -Math.PI / 2;
    rangeRing.position.y = 0.02;
    this.group.add(rangeRing);

    // Orbiting shield group
    this.shieldGeo = new THREE.OctahedronGeometry(0.32, 0);
    this.shieldMat = new THREE.MeshStandardMaterial({
      color: PALETTE.shield,
      emissive: 0xd99b26,
      emissiveIntensity: 0.28,
      roughness: 0.45,
      metalness: 0.12,
    });
    this.group.add(this.shieldGroup);

    // Sunstone Nova visual ring
    const novaGeo = new THREE.RingGeometry(0.82, 1.0, 48);
    this.novaRingMat = new THREE.MeshBasicMaterial({
      color: PALETTE.goldPickup,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    this.novaRing = new THREE.Mesh(novaGeo, this.novaRingMat);
    this.novaRing.rotation.x = -Math.PI / 2;
    this.novaRing.position.y = 0.08;
    this.novaRing.visible = false;
    scene.add(this.novaRing);

    // Auto-aim target lock reticle
    const reticleGeo = new THREE.RingGeometry(0.75, 0.96, 24);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: PALETTE.player,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    });
    this.targetReticle = new THREE.Mesh(reticleGeo, reticleMat);
    this.targetReticle.rotation.x = -Math.PI / 2;
    this.targetReticle.position.y = 0.05;
    this.targetReticle.visible = false;
    scene.add(this.targetReticle);

    scene.add(this.group);

    // Seamless async upgrade to custom .glb if present in public/assets/models/desert-warrior.glb
    void this.tryLoadCustomGlb();
  }

  private async tryLoadCustomGlb(): Promise<void> {
    const customRig = await loadHeroGlbModel();
    if (!customRig) return;
    this.characterPivot.remove(this.rig.root);
    this.rig.dispose();
    this.rig = customRig;
    this.characterPivot.add(this.rig.root);
  }

  public reset(): void {
    this.position.set(0, 0, 0);
    this.group.position.set(0, 0, 0);
    this.maxHp = PLAYER_BASE_MAX_HP;
    this.hp = this.maxHp;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.muzzleTimer = 0;
    this.attackPulse = 0;
    this.popScale = 1;
    this.facingAngle = 0;
    this.novaCooldown = 2.5;
    this.novaAnimTimer = 0;
    this.novaRing.visible = false;
    this.targetReticle.visible = false;
    this.upgrades = {
      fireRate: 0,
      moveSpeed: 0,
      multiShot: 0,
      orbitShield: 0,
      piercing: 0,
      magnet: 0,
      vitality: 0,
      sunstoneNova: 0,
    };
    this.rig.setHitFlash(false);
    this.wasFlashing = false;
    this.characterPivot.visible = true;
    this.dustSpawnTimer = 0;
    for (const puff of this.dustPuffs) {
      this.scene.remove(puff.mesh);
      puff.mat.dispose();
    }
    this.dustPuffs.length = 0;
    this.syncShieldOrbs();
  }

  public applyUpgrade(id: UpgradeId): void {
    this.upgrades[id] += 1;
    this.triggerPop(1.24);
    if (id === 'orbitShield') {
      this.syncShieldOrbs();
    } else if (id === 'vitality') {
      this.maxHp += 1;
      this.hp = Math.min(this.maxHp, this.hp + 2);
    } else if (id === 'sunstoneNova' && this.upgrades.sunstoneNova === 1) {
      this.novaCooldown = 0.4;
    }
  }

  public heal(amount = 1): boolean {
    if (this.hp >= this.maxHp) return false;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    this.triggerPop(1.2);
    return true;
  }

  public getMoveSpeed(): number {
    return PLAYER_BASE_SPEED * (1 + this.upgrades.moveSpeed * 0.14);
  }

  public getFireInterval(beaconBoost: boolean): number {
    const base = PLAYER_BASE_FIRE_INTERVAL / (1 + this.upgrades.fireRate * 0.22);
    return beaconBoost ? base * 0.5 : base;
  }

  public getProjectileCount(): number {
    return 1 + this.upgrades.multiShot;
  }

  public getPierceCount(): number {
    return this.upgrades.piercing;
  }

  public getMagnetRadius(): number {
    return 3.9 * (1 + this.upgrades.magnet * 0.45);
  }

  public getMagnetPullSpeed(): number {
    return 12.5 + this.upgrades.magnet * 2.5;
  }

  public triggerMuzzleFlash(): void {
    this.muzzleTimer = 0.08;
    this.attackPulse = 1.0;
  }

  public triggerPop(scale = 1.18): void {
    this.popScale = Math.max(this.popScale, scale);
  }

  public triggerNovaVisual(radius: number): void {
    this.novaAnimRadius = radius;
    this.novaAnimTimer = 0.42;
    this.novaRing.position.set(this.position.x, 0.09, this.position.z);
    this.novaRing.visible = true;
  }

  public updateNovaReady(dt: number): { radius: number; damage: number } | null {
    if (this.upgrades.sunstoneNova <= 0) return null;
    this.novaCooldown -= dt;
    if (this.novaCooldown <= 0) {
      const lvl = this.upgrades.sunstoneNova;
      this.novaCooldown = Math.max(2.6, 5.4 - (lvl - 1) * 0.75);
      const radius = 5.4 + (lvl - 1) * 1.05;
      const damage = 2 + Math.floor(lvl / 2);
      this.triggerNovaVisual(radius);
      return { radius, damage };
    }
    return null;
  }

  public setTargetReticle(
    target: { x: number; z: number; radius: number } | null,
    dt: number,
  ): void {
    if (!target) {
      this.targetReticle.visible = false;
      return;
    }
    this.targetReticle.visible = true;
    this.targetReticle.position.x = target.x;
    this.targetReticle.position.z = target.z;
    this.targetReticle.rotation.z += dt * 3.2;
    const s = Math.max(0.9, target.radius * 1.35);
    this.targetReticle.scale.setScalar(s);
  }

  public takeDamage(amount = 1): boolean {
    if (this.invulnTimer > 0 || this.hp <= 0) {
      return false;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = PLAYER_INVULN_DURATION;
    this.hitFlashTimer = 0.18;
    this.triggerPop(1.28);
    return true;
  }

  public faceTowards(targetX: number, targetZ: number): void {
    const dx = targetX - this.position.x;
    const dz = targetZ - this.position.z;
    if (dx * dx + dz * dz > 0.001) {
      this.facingAngle = Math.atan2(dx, dz);
    }
  }

  public update(input: InputVector, dt: number): void {
    const oasisMult = getOasisSpeedMultiplier(this.position.x, this.position.z);
    const speed = this.getMoveSpeed() * oasisMult;
    const moveMag = Math.hypot(input.x, input.z);
    this.position.x += input.x * speed * dt;
    this.position.z += input.z * speed * dt;

    // Resolve collisions against archway columns, torch braziers & crumbling temple walls
    resolveArenaStaticCollisions(this.position, this.radius);

    // Clamp inside circular arena
    const maxDist = ARENA_RADIUS - this.radius - 0.15;
    const distSq =
      this.position.x * this.position.x + this.position.z * this.position.z;
    if (distSq > maxDist * maxDist) {
      const dist = Math.sqrt(distSq);
      this.position.x = (this.position.x / dist) * maxDist;
      this.position.z = (this.position.z / dist) * maxDist;
    }

    if (moveMag > 0.06) {
      this.facingAngle = Math.atan2(input.x, input.z);
    }

    this.group.position.set(this.position.x, 0, this.position.z);
    this.group.rotation.y = this.facingAngle;

    // Animate Dune Ranger rig (or custom GLB AnimationMixer)
    this.attackPulse = Math.max(0, this.attackPulse - dt * 5.2);
    this.rig.updateAnim(moveMag * speed, dt, this.attackPulse);

    // Smooth scale-pop recovery
    this.popScale += (1 - this.popScale) * Math.min(1, dt * 14);
    this.characterPivot.scale.setScalar(this.popScale);

    // Muzzle flash fade
    if (this.muzzleTimer > 0) {
      this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
      const ratio = this.muzzleTimer / 0.08;
      this.muzzleFlashMat.opacity = ratio * 0.9;
      this.muzzleFlash.scale.setScalar(0.8 + ratio * 0.7);
    } else {
      this.muzzleFlashMat.opacity = 0;
    }

    // Nova ring expansion
    if (this.novaAnimTimer > 0) {
      this.novaAnimTimer = Math.max(0, this.novaAnimTimer - dt);
      const progress = 1 - this.novaAnimTimer / 0.42;
      const currentR = 0.6 + progress * this.novaAnimRadius;
      this.novaRing.scale.setScalar(currentR);
      this.novaRingMat.opacity = (1 - progress) * 0.72;
      if (this.novaAnimTimer <= 0) {
        this.novaRing.visible = false;
      }
    }

    // Hit flash & invulnerability blink
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      if (!this.wasFlashing) {
        this.rig.setHitFlash(true);
        this.wasFlashing = true;
      }
    } else if (this.wasFlashing) {
      this.rig.setHitFlash(false);
      this.wasFlashing = false;
    }

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      this.characterPivot.visible = Math.floor(this.invulnTimer * 18) % 2 === 0;
    } else {
      this.characterPivot.visible = true;
    }

    // Orbiting shield rotation
    this.shieldAngle += dt * 3.2;
    this.shieldGroup.rotation.y = this.shieldAngle - this.facingAngle;
    for (const orb of this.shieldOrbs) {
      orb.rotation.y += dt * 3.5;
      orb.rotation.x += dt * 2.1;
    }

    // Sunlit desert dust puffs at feet while running
    if (moveMag > 0.2) {
      this.dustSpawnTimer -= dt;
      if (this.dustSpawnTimer <= 0) {
        this.dustSpawnTimer = 0.14;
        const mat = new THREE.MeshBasicMaterial({
          color: 0xf4d2a0,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(this.dustGeo, mat);
        mesh.position.set(
          this.position.x + (Math.random() - 0.5) * 0.36,
          0.16,
          this.position.z + (Math.random() - 0.5) * 0.36,
        );
        mesh.scale.setScalar(0.65);
        this.scene.add(mesh);
        this.dustPuffs.push({
          mesh,
          mat,
          life: 0.42,
          maxLife: 0.42,
          vy: 0.85 + Math.random() * 0.45,
        });
      }
    }

    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const puff = this.dustPuffs[i];
      puff.life -= dt;
      if (puff.life <= 0) {
        this.scene.remove(puff.mesh);
        puff.mat.dispose();
        this.dustPuffs.splice(i, 1);
        continue;
      }
      const progress = 1 - puff.life / puff.maxLife;
      puff.mesh.position.y += puff.vy * dt;
      puff.mesh.scale.setScalar(0.65 + progress * 1.45);
      puff.mat.opacity = (1 - progress) * 0.5;
    }
  }

  public getShieldOrbPositions(): ShieldOrbPosition[] {
    const count = this.shieldOrbs.length;
    if (count === 0) return [];
    const result: ShieldOrbPosition[] = [];
    for (let i = 0; i < count; i++) {
      const a = this.shieldAngle + (i / count) * Math.PI * 2;
      result.push({
        x: this.position.x + Math.cos(a) * this.shieldOrbitRadius,
        z: this.position.z + Math.sin(a) * this.shieldOrbitRadius,
        radius: this.shieldOrbRadius,
      });
    }
    return result;
  }

  private syncShieldOrbs(): void {
    const desired = this.upgrades.orbitShield;
    while (this.shieldOrbs.length > desired) {
      const orb = this.shieldOrbs.pop();
      if (orb) this.shieldGroup.remove(orb);
    }
    while (this.shieldOrbs.length < desired) {
      const orb = new THREE.Mesh(this.shieldGeo, this.shieldMat);
      orb.castShadow = true;
      this.shieldGroup.add(orb);
      this.shieldOrbs.push(orb);
    }

    const count = this.shieldOrbs.length;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.shieldOrbs[i].position.set(
        Math.cos(a) * this.shieldOrbitRadius,
        0.82,
        Math.sin(a) * this.shieldOrbitRadius,
      );
    }
  }
}
