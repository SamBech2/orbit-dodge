import * as THREE from 'three';
import { intersectsArenaStatics } from '../game/collision';
import {
  ARENA_RADIUS,
  BEACON_CHARGE_TIME,
  BEACON_DURATION,
  BEACON_INTERVAL,
  BEACON_RADIUS,
  PALETTE,
} from '../game/constants';
import { getGlowSpriteTexture } from '../game/textures';
import { loadSunstonePillarModel } from './models';

export interface BeaconUpdateResult {
  playerInside: boolean;
  justCharged: boolean;
}

export class SunstoneBeacon {
  public active = false;
  public remaining = 0;
  public charge = 0;
  public triggered = false;
  public x = 0;
  public z = 0;
  public readonly radius = BEACON_RADIUS;

  private readonly group = new THREE.Group();
  private readonly outerRing: THREE.Mesh;
  private readonly outerRingMat: THREE.MeshStandardMaterial;
  private readonly innerDiscMat: THREE.MeshBasicMaterial;
  private readonly chargeFill: THREE.Mesh;
  private readonly chargeFillMat: THREE.MeshBasicMaterial;
  private readonly beamMesh: THREE.Mesh;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly crystal: THREE.Mesh;
  private readonly crystalHalo: THREE.Sprite;
  private readonly pillarAnchor = new THREE.Group();
  private pillarLoaded = false;
  private readonly shockwaveMesh: THREE.Mesh;
  private readonly shockwaveMat: THREE.MeshBasicMaterial;

  private cooldownTimer = BEACON_INTERVAL;
  private pulseTime = 0;
  private shockwaveTimer = 0;

  constructor(scene: THREE.Scene) {
    const outerGeo = new THREE.TorusGeometry(BEACON_RADIUS, 0.18, 12, 64);
    this.outerRingMat = new THREE.MeshStandardMaterial({
      color: PALETTE.beacon,
      emissive: 0xe6a83a,
      emissiveIntensity: 0.7,
      roughness: 0.35,
      metalness: 0.1,
    });
    this.outerRing = new THREE.Mesh(outerGeo, this.outerRingMat);
    this.outerRing.rotation.x = Math.PI / 2;
    this.outerRing.position.y = 0.16;
    this.group.add(this.outerRing);

    const discGeo = new THREE.CircleGeometry(BEACON_RADIUS - 0.12, 48);
    this.innerDiscMat = new THREE.MeshBasicMaterial({
      color: PALETTE.beacon,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
    });
    const innerDisc = new THREE.Mesh(discGeo, this.innerDiscMat);
    innerDisc.rotation.x = -Math.PI / 2;
    innerDisc.position.y = 0.04;
    this.group.add(innerDisc);

    // Growing charge progress disc inside beacon
    const chargeGeo = new THREE.CircleGeometry(BEACON_RADIUS - 0.18, 48);
    this.chargeFillMat = new THREE.MeshBasicMaterial({
      color: 0xffd782,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    this.chargeFill = new THREE.Mesh(chargeGeo, this.chargeFillMat);
    this.chargeFill.rotation.x = -Math.PI / 2;
    this.chargeFill.position.y = 0.055;
    this.chargeFill.scale.setScalar(0.01);
    this.group.add(this.chargeFill);

    // Tall translucent golden light beam
    const beamGeo = new THREE.CylinderGeometry(
      BEACON_RADIUS * 0.42,
      BEACON_RADIUS * 0.65,
      10,
      24,
      1,
      true,
    );
    this.beamMat = new THREE.MeshBasicMaterial({
      color: PALETTE.beacon,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.beamMesh = new THREE.Mesh(beamGeo, this.beamMat);
    this.beamMesh.position.y = 5;
    this.group.add(this.beamMesh);

    // Fallback floating sunstone crystal + luminous golden bloom aura
    const crystalGeo = new THREE.OctahedronGeometry(0.55, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xffeba8,
      emissive: 0xe6a83a,
      emissiveIntensity: 1.0,
      roughness: 0.22,
      metalness: 0.18,
    });
    this.crystal = new THREE.Mesh(crystalGeo, crystalMat);
    this.crystal.position.y = 2.6;

    const crystalHaloMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xffce6b,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.crystalHalo = new THREE.Sprite(crystalHaloMat);
    this.crystalHalo.scale.set(3.4, 3.4, 1);
    this.crystal.add(this.crystalHalo);

    this.group.add(this.crystal);
    this.group.add(this.pillarAnchor);

    // Load custom Blender Sunstone Beacon Pillar GLB prop cleanly
    void loadSunstonePillarModel().then((pillarModel) => {
      if (!pillarModel) return;
      this.pillarAnchor.add(pillarModel);
      this.pillarLoaded = true;
      this.crystal.visible = false;
      this.crystal.remove(this.crystalHalo);
      this.crystalHalo.position.set(0, 2.32, 0);
      this.crystalHalo.scale.set(2.4, 2.4, 1);
      this.pillarAnchor.add(this.crystalHalo);
    });

    // Shockwave ring triggered on full charge
    const shockGeo = new THREE.RingGeometry(0.84, 1.0, 48);
    this.shockwaveMat = new THREE.MeshBasicMaterial({
      color: 0xffe099,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    this.shockwaveMesh = new THREE.Mesh(shockGeo, this.shockwaveMat);
    this.shockwaveMesh.rotation.x = -Math.PI / 2;
    this.shockwaveMesh.position.y = 0.12;
    this.shockwaveMesh.visible = false;
    scene.add(this.shockwaveMesh);

    this.group.visible = false;
    scene.add(this.group);
  }

  public reset(): void {
    this.active = false;
    this.remaining = 0;
    this.charge = 0;
    this.triggered = false;
    this.cooldownTimer = BEACON_INTERVAL;
    this.pulseTime = 0;
    this.shockwaveTimer = 0;
    this.group.visible = false;
    this.shockwaveMesh.visible = false;
  }

  public isPlayerInside(playerX: number, playerZ: number): boolean {
    if (!this.active) return false;
    const dx = playerX - this.x;
    const dz = playerZ - this.z;
    return dx * dx + dz * dz <= this.radius * this.radius;
  }

  public update(playerX: number, playerZ: number, dt: number): BeaconUpdateResult {
    // Update shockwave animation even if beacon expires
    if (this.shockwaveTimer > 0) {
      this.shockwaveTimer = Math.max(0, this.shockwaveTimer - dt);
      const progress = 1 - this.shockwaveTimer / 0.55;
      this.shockwaveMesh.scale.setScalar(1 + progress * 11.5);
      this.shockwaveMat.opacity = (1 - progress) * 0.82;
      if (this.shockwaveTimer <= 0) {
        this.shockwaveMesh.visible = false;
      }
    }

    if (!this.active) {
      this.cooldownTimer -= dt;
      if (this.cooldownTimer <= 0) {
        this.spawn();
      }
      return { playerInside: false, justCharged: false };
    }

    this.remaining -= dt;
    this.pulseTime += dt;

    if (this.remaining <= 0) {
      this.active = false;
      this.remaining = 0;
      this.charge = 0;
      this.triggered = false;
      this.cooldownTimer = BEACON_INTERVAL;
      this.group.visible = false;
      return { playerInside: false, justCharged: false };
    }

    const inside = this.isPlayerInside(playerX, playerZ);
    let justCharged = false;

    if (inside && !this.triggered) {
      this.charge = Math.min(1, this.charge + dt / BEACON_CHARGE_TIME);
      if (this.charge >= 1) {
        this.triggered = true;
        justCharged = true;
        this.shockwaveTimer = 0.55;
        this.shockwaveMesh.position.set(this.x, 0.12, this.z);
        this.shockwaveMesh.visible = true;
      }
    }

    const pulse = 1 + Math.sin(this.pulseTime * 5) * 0.04;
    this.outerRing.scale.set(pulse, pulse, 1);
    this.outerRingMat.emissiveIntensity = inside ? 1.25 : 0.65;
    this.innerDiscMat.opacity = inside
      ? 0.28 + Math.sin(this.pulseTime * 8) * 0.05
      : 0.16 + Math.sin(this.pulseTime * 4) * 0.04;
    this.beamMat.opacity = inside ? 0.24 : 0.12;
    this.chargeFill.scale.setScalar(Math.max(0.01, this.charge));
    this.chargeFillMat.opacity = this.triggered ? 0.5 : 0.36;

    if (this.pillarLoaded) {
      const haloScale = (inside ? 2.85 : 2.35) + Math.sin(this.pulseTime * 4.2) * 0.22;
      this.crystalHalo.scale.set(haloScale, haloScale, 1);
    } else {
      this.crystal.rotation.y += dt * (inside ? 3.5 : 1.5);
      this.crystal.position.y = 2.6 + Math.sin(this.pulseTime * 3.2) * 0.28;
    }

    return { playerInside: inside, justCharged };
  }

  private spawn(): void {
    let bx = 0;
    let bz = 0;
    for (let attempt = 0; attempt < 24; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 4.5 + Math.random() * (ARENA_RADIUS - BEACON_RADIUS - 6.5);
      const cx = Math.cos(angle) * dist;
      const cz = Math.sin(angle) * dist;
      if (!intersectsArenaStatics(cx, cz, BEACON_RADIUS + 0.6)) {
        bx = cx;
        bz = cz;
        break;
      }
    }

    this.x = bx;
    this.z = bz;
    this.group.position.set(this.x, 0, this.z);
    this.group.visible = true;
    this.active = true;
    this.remaining = BEACON_DURATION;
    this.charge = 0;
    this.triggered = false;
    this.pulseTime = 0;
  }
}
