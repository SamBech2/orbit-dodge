import * as THREE from 'three';
import {
  getOasisSpeedMultiplier,
  resolveArenaStaticCollisions,
} from '../game/collision';
import {
  ARENA_RADIUS,
  FEVER_FIRE_MULTIPLIER,
  LOTUS_SPEED_SURGE_DURATION,
  LOTUS_SPEED_SURGE_MULT,
  PALETTE,
  PLAYER_AUTO_AIM_RANGE,
  PLAYER_BASE_FIRE_INTERVAL,
  PLAYER_BASE_MAX_HP,
  PLAYER_BASE_SPEED,
  PLAYER_INVULN_DURATION,
  PLAYER_RADIUS,
} from '../game/constants';
import { getGlowSpriteTexture } from '../game/textures';
import type {
  InputVector,
  UpgradeId,
  UpgradeLevels,
  WeaponEvolutions,
} from '../game/types';
import {
  buildDuneRangerRig,
  loadHeroGlbModel,
  type CharacterRig,
} from './models';

export interface ShieldOrbPosition {
  x: number;
  z: number;
  radius: number;
  damage: number;
}

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(from: number, to: number, alpha: number): number {
  return from + normalizeAngle(to - from) * alpha;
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
  private readonly shieldOrbs: THREE.Object3D[] = [];
  private readonly shieldGeo: THREE.OctahedronGeometry;
  private readonly shieldMat: THREE.MeshStandardMaterial;
  private readonly chakramGeo: THREE.TorusGeometry;
  private readonly chakramMat: THREE.MeshStandardMaterial;
  private readonly chakramGlowMat: THREE.SpriteMaterial;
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

  private readonly baseShieldOrbitRadius = 2.15;
  private readonly baseShieldOrbRadius = 0.38;

  private vx = 0;
  private vz = 0;
  private facingAngle = 0;
  private aimYaw = 0;
  private currentAimOffset = 0;
  private bankRoll = 0;
  private stridePitch = 0;
  private hasActiveTarget = false;
  private chakramsEvolvedVisual = false;

  private invulnTimer = 0;
  private hitFlashTimer = 0;
  private speedSurgeTimer = 0;
  private muzzleTimer = 0;
  private attackPulse = 0;
  private dustSpawnTimer = 0;
  private popScale = 1;
  private shieldAngle = 0;
  private novaCooldown = 0;
  private novaAnimTimer = 0;
  private novaAnimRadius = 5.5;
  private wasFlashing = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.dustGeo = new THREE.SphereGeometry(0.18, 6, 6);
    // Procedural articulated Dune Ranger default rig (upgraded async to CC0 KayKit GLB)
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
    this.muzzleFlash.position.set(0, 1.05, 0.9);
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

    // Orbiting shield orbs + Blazing Chakrams evolution geometries
    this.shieldGeo = new THREE.OctahedronGeometry(0.32, 0);
    this.shieldMat = new THREE.MeshStandardMaterial({
      color: PALETTE.shield,
      emissive: 0xd99b26,
      emissiveIntensity: 0.32,
      roughness: 0.42,
      metalness: 0.16,
    });
    this.chakramGeo = new THREE.TorusGeometry(0.42, 0.09, 8, 22);
    this.chakramMat = new THREE.MeshStandardMaterial({
      color: 0xffd36e,
      emissive: 0xff6b2b,
      emissiveIntensity: 0.78,
      roughness: 0.22,
      metalness: 0.58,
    });
    this.chakramGlowMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xff9d3b,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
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

    // Seamless async upgrade to bundled CC0 KayKit GLB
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
    this.vx = 0;
    this.vz = 0;
    this.facingAngle = 0;
    this.aimYaw = 0;
    this.currentAimOffset = 0;
    this.bankRoll = 0;
    this.stridePitch = 0;
    this.hasActiveTarget = false;
    this.chakramsEvolvedVisual = false;

    this.maxHp = PLAYER_BASE_MAX_HP;
    this.hp = this.maxHp;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.speedSurgeTimer = 0;
    this.muzzleTimer = 0;
    this.attackPulse = 0;
    this.popScale = 1;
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
    this.rig.setAimYawOffset?.(0);
    this.wasFlashing = false;
    this.characterPivot.visible = true;
    this.characterPivot.rotation.set(0, 0, 0);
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
    if (id === 'orbitShield' || id === 'sunstoneNova') {
      if (id === 'sunstoneNova' && this.upgrades.sunstoneNova === 1) {
        this.novaCooldown = 0.4;
      }
      this.syncShieldOrbs();
    } else if (id === 'vitality') {
      this.maxHp += 1;
      this.hp = Math.min(this.maxHp, this.hp + 2);
    }
  }

  public hasSolarRain(): boolean {
    return this.upgrades.fireRate >= 3 && this.upgrades.multiShot >= 2;
  }

  public hasBlazingChakrams(): boolean {
    return this.upgrades.orbitShield >= 2 && this.upgrades.sunstoneNova >= 2;
  }

  public getEvolutions(): WeaponEvolutions {
    return {
      solarRain: this.hasSolarRain(),
      blazingChakrams: this.hasBlazingChakrams(),
    };
  }

  public heal(amount = 1): boolean {
    if (this.hp >= this.maxHp) return false;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    this.triggerPop(1.2);
    return true;
  }

  public triggerSpeedSurge(duration = LOTUS_SPEED_SURGE_DURATION): void {
    this.speedSurgeTimer = Math.max(this.speedSurgeTimer, duration);
    this.triggerPop(1.18);
  }

  public getMoveSpeed(): number {
    const surgeMult = this.speedSurgeTimer > 0 ? LOTUS_SPEED_SURGE_MULT : 1;
    return PLAYER_BASE_SPEED * (1 + this.upgrades.moveSpeed * 0.14) * surgeMult;
  }

  public getFireInterval(beaconBoost: boolean, feverActive = false): number {
    let rateMult = 1 + this.upgrades.fireRate * 0.22;
    if (feverActive) {
      rateMult *= FEVER_FIRE_MULTIPLIER;
    }
    const base = PLAYER_BASE_FIRE_INTERVAL / rateMult;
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
    this.muzzleTimer = 0.085;
    this.attackPulse = 1.0;
    this.rig.triggerAttack?.();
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

  /**
   * Smoothly aims the hero's upper torso & Sun-Bow toward the locked enemy
   * independently of lower-body stride direction (aim-while-running).
   */
  public updateAimTarget(
    target: { x: number; z: number } | null,
    dt: number,
  ): void {
    if (!target) {
      this.hasActiveTarget = false;
      this.currentAimOffset *= Math.exp(-10 * dt);
      this.rig.setAimYawOffset?.(this.currentAimOffset);
      this.muzzleFlash.position.set(0, 1.05, 0.9);
      return;
    }

    this.hasActiveTarget = true;
    const dx = target.x - this.position.x;
    const dz = target.z - this.position.z;
    if (dx * dx + dz * dz > 0.001) {
      const desiredAim = Math.atan2(dx, dz);
      this.aimYaw = lerpAngle(this.aimYaw, desiredAim, 1 - Math.exp(-18 * dt));
    }

    const desiredOffset = normalizeAngle(this.aimYaw - this.facingAngle);
    this.currentAimOffset +=
      (desiredOffset - this.currentAimOffset) * (1 - Math.exp(-16 * dt));
    this.rig.setAimYawOffset?.(this.currentAimOffset);

    // Keep muzzle flash aligned with upper-body aim direction
    this.muzzleFlash.position.set(
      Math.sin(this.currentAimOffset) * 0.9,
      1.05,
      Math.cos(this.currentAimOffset) * 0.9,
    );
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
      this.aimYaw = Math.atan2(dx, dz);
    }
  }

  public update(input: InputVector, dt: number): void {
    if (this.speedSurgeTimer > 0) {
      this.speedSurgeTimer = Math.max(0, this.speedSurgeTimer - dt);
    }

    const oasisMult = getOasisSpeedMultiplier(this.position.x, this.position.z);
    const maxSpeed = this.getMoveSpeed() * oasisMult;
    const inputMag = Math.hypot(input.x, input.z);

    // Fluid momentum: snappy acceleration + crisp deceleration
    const desiredVx = input.x * maxSpeed;
    const desiredVz = input.z * maxSpeed;
    const accelRate = inputMag > 0.05 ? 16.0 : 14.0;
    const velAlpha = 1 - Math.exp(-accelRate * dt);
    this.vx += (desiredVx - this.vx) * velAlpha;
    this.vz += (desiredVz - this.vz) * velAlpha;

    const actualSpeed = Math.hypot(this.vx, this.vz);
    if (actualSpeed < 0.03 && inputMag <= 0.05) {
      this.vx = 0;
      this.vz = 0;
    }

    this.position.x += this.vx * dt;
    this.position.z += this.vz * dt;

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

    // Smooth shortest-angle leg facing + subtle banking roll into turns
    const prevFacing = this.facingAngle;
    if (actualSpeed > 0.45) {
      const moveAngle = Math.atan2(this.vx, this.vz);
      this.facingAngle = lerpAngle(
        this.facingAngle,
        moveAngle,
        1 - Math.exp(-15 * dt),
      );
    } else if (this.hasActiveTarget) {
      // When standing still and shooting, gently align legs toward the target too
      this.facingAngle = lerpAngle(
        this.facingAngle,
        this.aimYaw,
        1 - Math.exp(-10 * dt),
      );
    }

    const turnRate =
      dt > 0.0001 ? normalizeAngle(this.facingAngle - prevFacing) / dt : 0;
    const speedRatio = Math.min(1, actualSpeed / Math.max(1, maxSpeed));
    const targetRoll = THREE.MathUtils.clamp(
      -turnRate * 0.035 * speedRatio,
      -0.22,
      0.22,
    );
    this.bankRoll += (targetRoll - this.bankRoll) * (1 - Math.exp(-12 * dt));

    const targetPitch = speedRatio * 0.095;
    this.stridePitch +=
      (targetPitch - this.stridePitch) * (1 - Math.exp(-10 * dt));

    this.group.position.set(this.position.x, 0, this.position.z);
    this.group.rotation.y = this.facingAngle;
    this.characterPivot.rotation.z = this.bankRoll;
    this.characterPivot.rotation.x = this.stridePitch;

    // Animate Dune Ranger rig (CC0 KayKit AnimationMixer or fallback rig)
    this.attackPulse = Math.max(0, this.attackPulse - dt * 5.2);
    this.rig.updateAnim(actualSpeed, dt, this.attackPulse);

    // Smooth scale-pop recovery
    this.popScale += (1 - this.popScale) * Math.min(1, dt * 14);
    this.characterPivot.scale.setScalar(this.popScale);

    // Muzzle flash fade
    if (this.muzzleTimer > 0) {
      this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
      const ratio = this.muzzleTimer / 0.085;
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

    // Orbiting shield / Blazing Chakrams rotation
    const evolved = this.hasBlazingChakrams();
    this.shieldAngle += dt * (evolved ? 4.8 : 3.2);
    this.shieldGroup.rotation.y = this.shieldAngle - this.facingAngle;
    for (const orb of this.shieldOrbs) {
      if (evolved) {
        orb.rotation.y += dt * 9.5;
      } else {
        orb.rotation.y += dt * 3.5;
        orb.rotation.x += dt * 2.1;
      }
    }

    // Sunlit desert dust puffs at feet while running (emerald-gold shimmer during speed surge)
    if (actualSpeed > 2.2) {
      this.dustSpawnTimer -= dt;
      if (this.dustSpawnTimer <= 0) {
        this.dustSpawnTimer = this.speedSurgeTimer > 0 ? 0.08 : 0.13;
        const mat = new THREE.MeshBasicMaterial({
          color: this.speedSurgeTimer > 0 ? 0x8ef2cf : 0xf4d2a0,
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
    const evolved = this.hasBlazingChakrams();
    const orbitR = evolved ? 2.5 : this.baseShieldOrbitRadius;
    const hitR = evolved ? 0.56 : this.baseShieldOrbRadius;
    const dmg = evolved ? 2 : 1;

    const result: ShieldOrbPosition[] = [];
    for (let i = 0; i < count; i++) {
      const a = this.shieldAngle + (i / count) * Math.PI * 2;
      result.push({
        x: this.position.x + Math.cos(a) * orbitR,
        z: this.position.z + Math.sin(a) * orbitR,
        radius: hitR,
        damage: dmg,
      });
    }
    return result;
  }

  private syncShieldOrbs(): void {
    const desired = this.upgrades.orbitShield;
    const evolved = this.hasBlazingChakrams();

    // If evolution state changed, rebuild meshes cleanly
    if (evolved !== this.chakramsEvolvedVisual) {
      for (const orb of this.shieldOrbs) {
        this.shieldGroup.remove(orb);
      }
      this.shieldOrbs.length = 0;
      this.chakramsEvolvedVisual = evolved;
    }

    while (this.shieldOrbs.length > desired) {
      const orb = this.shieldOrbs.pop();
      if (orb) this.shieldGroup.remove(orb);
    }
    while (this.shieldOrbs.length < desired) {
      if (evolved) {
        const chakramGroup = new THREE.Group();
        const ring = new THREE.Mesh(this.chakramGeo, this.chakramMat);
        ring.rotation.x = Math.PI / 2;
        ring.castShadow = true;
        const core = new THREE.Mesh(this.shieldGeo, this.shieldMat);
        core.scale.setScalar(0.55);
        const halo = new THREE.Sprite(this.chakramGlowMat);
        halo.scale.set(1.55, 1.55, 1);
        chakramGroup.add(ring, core, halo);
        this.shieldGroup.add(chakramGroup);
        this.shieldOrbs.push(chakramGroup);
      } else {
        const orb = new THREE.Mesh(this.shieldGeo, this.shieldMat);
        orb.castShadow = true;
        this.shieldGroup.add(orb);
        this.shieldOrbs.push(orb);
      }
    }

    const orbitR = evolved ? 2.5 : this.baseShieldOrbitRadius;
    const count = this.shieldOrbs.length;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.shieldOrbs[i].position.set(
        Math.cos(a) * orbitR,
        0.85,
        Math.sin(a) * orbitR,
      );
    }
  }
}
