import * as THREE from 'three';
import {
  ARENA_RADIUS,
  BEACON_DURATION,
  BEACON_INTERVAL,
  BEACON_RADIUS,
  PALETTE,
} from '../game/constants';

export class SunstoneBeacon {
  public active = false;
  public remaining = 0;
  public x = 0;
  public z = 0;
  public readonly radius = BEACON_RADIUS;

  private readonly group = new THREE.Group();
  private readonly outerRing: THREE.Mesh;
  private readonly innerDisc: THREE.Mesh;
  private readonly innerDiscMat: THREE.MeshBasicMaterial;
  private readonly outerRingMat: THREE.MeshStandardMaterial;
  private cooldownTimer = BEACON_INTERVAL;
  private pulseTime = 0;

  constructor(scene: THREE.Scene) {
    const outerGeo = new THREE.TorusGeometry(BEACON_RADIUS, 0.16, 12, 64);
    this.outerRingMat = new THREE.MeshStandardMaterial({
      color: PALETTE.beacon,
      emissive: 0xe6a83a,
      emissiveIntensity: 0.65,
      roughness: 0.35,
      metalness: 0.1,
    });
    this.outerRing = new THREE.Mesh(outerGeo, this.outerRingMat);
    this.outerRing.rotation.x = Math.PI / 2;
    this.outerRing.position.y = 0.14;
    this.group.add(this.outerRing);

    const discGeo = new THREE.CircleGeometry(BEACON_RADIUS - 0.1, 48);
    this.innerDiscMat = new THREE.MeshBasicMaterial({
      color: PALETTE.beacon,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
    });
    this.innerDisc = new THREE.Mesh(discGeo, this.innerDiscMat);
    this.innerDisc.rotation.x = -Math.PI / 2;
    this.innerDisc.position.y = 0.04;
    this.group.add(this.innerDisc);

    this.group.visible = false;
    scene.add(this.group);
  }

  public reset(): void {
    this.active = false;
    this.remaining = 0;
    this.cooldownTimer = BEACON_INTERVAL;
    this.pulseTime = 0;
    this.group.visible = false;
  }

  public isPlayerInside(playerX: number, playerZ: number): boolean {
    if (!this.active) return false;
    const dx = playerX - this.x;
    const dz = playerZ - this.z;
    return dx * dx + dz * dz <= this.radius * this.radius;
  }

  public update(playerX: number, playerZ: number, dt: number): boolean {
    if (!this.active) {
      this.cooldownTimer -= dt;
      if (this.cooldownTimer <= 0) {
        this.spawn();
      }
      return false;
    }

    this.remaining -= dt;
    this.pulseTime += dt;

    if (this.remaining <= 0) {
      this.active = false;
      this.remaining = 0;
      this.cooldownTimer = BEACON_INTERVAL;
      this.group.visible = false;
      return false;
    }

    const inside = this.isPlayerInside(playerX, playerZ);
    const pulse = 1 + Math.sin(this.pulseTime * 5) * 0.04;
    this.outerRing.scale.set(pulse, pulse, 1);
    this.outerRingMat.emissiveIntensity = inside ? 1.15 : 0.6;
    this.innerDiscMat.opacity = inside
      ? 0.34 + Math.sin(this.pulseTime * 8) * 0.06
      : 0.18 + Math.sin(this.pulseTime * 4) * 0.04;

    return inside;
  }

  private spawn(): void {
    const angle = Math.random() * Math.PI * 2;
    const dist = 3.5 + Math.random() * (ARENA_RADIUS - BEACON_RADIUS - 5.5);
    this.x = Math.cos(angle) * dist;
    this.z = Math.sin(angle) * dist;

    this.group.position.set(this.x, 0, this.z);
    this.group.visible = true;
    this.active = true;
    this.remaining = BEACON_DURATION;
    this.pulseTime = 0;
  }
}
