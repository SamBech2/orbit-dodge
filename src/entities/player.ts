import * as THREE from 'three';
import {
  ARENA_RADIUS,
  PALETTE,
  PLAYER_BASE_FIRE_INTERVAL,
  PLAYER_BASE_SPEED,
  PLAYER_INVULN_DURATION,
  PLAYER_MAX_HP,
  PLAYER_RADIUS,
} from '../game/constants';
import type { InputVector, UpgradeId, UpgradeLevels } from '../game/types';

export interface ShieldOrbPosition {
  x: number;
  z: number;
  radius: number;
}

export class Player {
  public readonly group = new THREE.Group();
  public readonly position = new THREE.Vector3(0, 0, 0);
  public readonly radius = PLAYER_RADIUS;

  public hp = PLAYER_MAX_HP;
  public readonly maxHp = PLAYER_MAX_HP;
  public upgrades: UpgradeLevels = {
    fireRate: 0,
    moveSpeed: 0,
    multiShot: 0,
    orbitShield: 0,
  };

  private readonly bodyMesh: THREE.Mesh;
  private readonly bodyMaterial: THREE.MeshStandardMaterial;
  private readonly shieldGroup = new THREE.Group();
  private readonly shieldOrbs: THREE.Mesh[] = [];
  private readonly shieldGeo: THREE.OctahedronGeometry;
  private readonly shieldMat: THREE.MeshStandardMaterial;
  private readonly shieldOrbitRadius = 2.05;
  private readonly shieldOrbRadius = 0.36;

  private invulnTimer = 0;
  private hitFlashTimer = 0;
  private popScale = 1;
  private shieldAngle = 0;
  private facingAngle = 0;

  constructor(scene: THREE.Scene) {
    const bodyGeo = new THREE.CapsuleGeometry(0.45, 0.42, 8, 16);
    this.bodyMaterial = new THREE.MeshStandardMaterial({
      color: PALETTE.player,
      roughness: 0.72,
      metalness: 0.05,
    });
    this.bodyMesh = new THREE.Mesh(bodyGeo, this.bodyMaterial);
    this.bodyMesh.position.y = 0.68;
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.group.add(this.bodyMesh);

    // Small cream visor/nose accent to show facing direction
    const noseGeo = new THREE.SphereGeometry(0.18, 12, 12);
    const noseMat = new THREE.MeshStandardMaterial({
      color: PALETTE.playerAccent,
      roughness: 0.6,
      metalness: 0.05,
    });
    const noseMesh = new THREE.Mesh(noseGeo, noseMat);
    noseMesh.position.set(0, 0.78, 0.38);
    noseMesh.castShadow = true;
    this.group.add(noseMesh);

    // Subtle ground ring under player
    const baseRingGeo = new THREE.RingGeometry(0.58, 0.72, 32);
    const baseRingMat = new THREE.MeshBasicMaterial({
      color: PALETTE.player,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });
    const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.03;
    this.group.add(baseRing);

    this.shieldGeo = new THREE.OctahedronGeometry(0.32, 0);
    this.shieldMat = new THREE.MeshStandardMaterial({
      color: PALETTE.shield,
      emissive: 0xd99b26,
      emissiveIntensity: 0.25,
      roughness: 0.5,
      metalness: 0.12,
    });
    this.group.add(this.shieldGroup);

    scene.add(this.group);
  }

  public reset(): void {
    this.position.set(0, 0, 0);
    this.group.position.set(0, 0, 0);
    this.hp = this.maxHp;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.popScale = 1;
    this.facingAngle = 0;
    this.upgrades = {
      fireRate: 0,
      moveSpeed: 0,
      multiShot: 0,
      orbitShield: 0,
    };
    this.bodyMaterial.color.setHex(PALETTE.player);
    this.bodyMaterial.emissive.setHex(0x000000);
    this.bodyMesh.visible = true;
    this.syncShieldOrbs();
  }

  public applyUpgrade(id: UpgradeId): void {
    this.upgrades[id] += 1;
    this.triggerPop(1.28);
    if (id === 'orbitShield') {
      this.syncShieldOrbs();
    }
  }

  public getMoveSpeed(): number {
    return PLAYER_BASE_SPEED * (1 + this.upgrades.moveSpeed * 0.15);
  }

  public getFireInterval(beaconBoost: boolean): number {
    const base = PLAYER_BASE_FIRE_INTERVAL / (1 + this.upgrades.fireRate * 0.22);
    return beaconBoost ? base * 0.5 : base;
  }

  public getProjectileCount(): number {
    return 1 + this.upgrades.multiShot;
  }

  public triggerPop(scale = 1.2): void {
    this.popScale = Math.max(this.popScale, scale);
  }

  public takeDamage(amount = 1): boolean {
    if (this.invulnTimer > 0 || this.hp <= 0) {
      return false;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = PLAYER_INVULN_DURATION;
    this.hitFlashTimer = 0.18;
    this.triggerPop(1.32);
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
    const speed = this.getMoveSpeed();
    this.position.x += input.x * speed * dt;
    this.position.z += input.z * speed * dt;

    // Clamp inside circular arena
    const maxDist = ARENA_RADIUS - this.radius - 0.15;
    const distSq = this.position.x * this.position.x + this.position.z * this.position.z;
    if (distSq > maxDist * maxDist) {
      const dist = Math.sqrt(distSq);
      this.position.x = (this.position.x / dist) * maxDist;
      this.position.z = (this.position.z / dist) * maxDist;
    }

    if (Math.abs(input.x) > 0.05 || Math.abs(input.z) > 0.05) {
      this.facingAngle = Math.atan2(input.x, input.z);
    }

    this.group.position.set(this.position.x, 0, this.position.z);
    this.group.rotation.y = this.facingAngle;

    // Smooth scale-pop recovery
    this.popScale += (1 - this.popScale) * Math.min(1, dt * 14);
    this.bodyMesh.scale.setScalar(this.popScale);

    // Hit flash & invulnerability blink
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      this.bodyMaterial.color.setHex(PALETTE.hitFlash);
      this.bodyMaterial.emissive.setHex(PALETTE.player);
      this.bodyMaterial.emissiveIntensity = 0.55;
    } else {
      this.bodyMaterial.color.setHex(PALETTE.player);
      this.bodyMaterial.emissive.setHex(0x000000);
      this.bodyMaterial.emissiveIntensity = 0;
    }

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      this.bodyMesh.visible = Math.floor(this.invulnTimer * 18) % 2 === 0;
    } else {
      this.bodyMesh.visible = true;
    }

    // Orbiting shield rotation (counter-rotate player facing so orbit stays world-smooth)
    this.shieldAngle += dt * 3.1;
    this.shieldGroup.rotation.y = this.shieldAngle - this.facingAngle;
    for (const orb of this.shieldOrbs) {
      orb.rotation.y += dt * 3.5;
      orb.rotation.x += dt * 2.1;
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
        0.7,
        Math.sin(a) * this.shieldOrbitRadius,
      );
    }
  }
}
