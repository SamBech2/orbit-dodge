import * as THREE from 'three';
import {
  getArcaneVortexTexture,
  getRuneCircleTexture,
} from '../game/charTextures';
import { intersectsArenaStatics } from '../game/collision';
import { ARENA_RADIUS, PALETTE } from '../game/constants';
import { getGlowSpriteTexture } from '../game/textures';

interface OrbitingShard {
  mesh: THREE.Mesh;
  orbitRadius: number;
  baseY: number;
  baseAngle: number;
  orbitSpeed: number;
  bobSpeed: number;
  bobAmp: number;
  phase: number;
}

const TRIGGER_GRACE_SECONDS = 0.8;
const SPAWN_BLOOM_DURATION = 0.65;
const SHOCKWAVE_DURATION = 0.7;
const DEFAULT_PORTAL_COLOR = 0x62d4ff;
const WHITE = new THREE.Color(0xffffff);

/**
 * Dramatic 3D Wave 10 Biome Transition Portal that opens when a Biome Lord falls:
 * - Twin carved stone monolith archway with gilded trim and glowing runic inlays
 * - Counter-rotating vertical arcane vortex discs + luminous core halo
 * - Rotating floor summoning rune seal & clear playable threshold ring
 * - Tall translucent rising light beacon visible across the entire radius-48 arena
 * - Orbiting floating crystal shards drawn around the portal threshold
 */
export class RealmPortal {
  public active = false;
  public x = 0;
  public z = 0;
  public readonly radius = 2.6;
  public nextBiomeLabel = '';

  private readonly scene: THREE.Scene;
  private readonly group = new THREE.Group();
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private readonly vortexMesh: THREE.Mesh;
  private readonly vortexMat: THREE.MeshBasicMaterial;
  private readonly innerVortexMesh: THREE.Mesh;
  private readonly innerVortexMat: THREE.MeshBasicMaterial;

  private readonly runeSealMesh: THREE.Mesh;
  private readonly runeSealMat: THREE.MeshBasicMaterial;
  private readonly thresholdRingMesh: THREE.Mesh;
  private readonly thresholdRingMat: THREE.MeshStandardMaterial;
  private readonly groundGlowMesh: THREE.Mesh;
  private readonly groundGlowMat: THREE.MeshBasicMaterial;

  private readonly outerBeamMesh: THREE.Mesh;
  private readonly outerBeamMat: THREE.MeshBasicMaterial;
  private readonly innerBeamMesh: THREE.Mesh;
  private readonly innerBeamMat: THREE.MeshBasicMaterial;

  private readonly coreHaloSprite: THREE.Sprite;
  private readonly coreHaloMat: THREE.SpriteMaterial;
  private readonly apexHaloSprite: THREE.Sprite;
  private readonly apexHaloMat: THREE.SpriteMaterial;

  private readonly crownCrystalMesh: THREE.Mesh;
  private readonly crownCrystalMat: THREE.MeshStandardMaterial;
  private readonly runeTrimMat: THREE.MeshStandardMaterial;
  private readonly shardMat: THREE.MeshStandardMaterial;
  private readonly shardHaloMat: THREE.SpriteMaterial;
  private readonly shards: OrbitingShard[] = [];

  private readonly shockwaveMesh: THREE.Mesh;
  private readonly shockwaveMat: THREE.MeshBasicMaterial;

  private readonly tintColor = new THREE.Color(DEFAULT_PORTAL_COLOR);
  private readonly brightColor = new THREE.Color(0xffffff);

  private openElapsed = 0;
  private animTime = 0;
  private disposed = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Shared cached procedural textures (owned by texture caches — never disposed here)
    const vortexTex = getArcaneVortexTexture();
    const runeTex = getRuneCircleTexture();
    const glowTex = getGlowSpriteTexture();

    // --- Architectural Materials ---
    const monolithStoneMat = new THREE.MeshStandardMaterial({
      color: PALETTE.gateStone,
      roughness: 0.84,
      metalness: 0.08,
      flatShading: true,
    });
    const trimStoneMat = new THREE.MeshStandardMaterial({
      color: PALETTE.pillarCap,
      roughness: 0.8,
      metalness: 0.1,
      flatShading: true,
    });
    const goldAccentMat = new THREE.MeshStandardMaterial({
      color: PALETTE.goldInlay,
      emissive: 0xa66b1e,
      emissiveIntensity: 0.28,
      roughness: 0.34,
      metalness: 0.58,
      flatShading: true,
    });
    this.runeTrimMat = new THREE.MeshStandardMaterial({
      color: DEFAULT_PORTAL_COLOR,
      emissive: DEFAULT_PORTAL_COLOR,
      emissiveIntensity: 0.95,
      roughness: 0.25,
      metalness: 0.2,
    });
    this.disposables.push(
      monolithStoneMat,
      trimStoneMat,
      goldAccentMat,
      this.runeTrimMat,
    );

    // --- Stepped Carved Stone Threshold Dais (extends below y=0 to stay grounded on swells) ---
    const daisBaseGeo = new THREE.CylinderGeometry(2.72, 3.08, 0.52, 8);
    const daisBase = new THREE.Mesh(daisBaseGeo, trimStoneMat);
    daisBase.position.y = -0.22;
    daisBase.receiveShadow = true;
    this.group.add(daisBase);

    const daisStepGeo = new THREE.CylinderGeometry(2.38, 2.55, 0.16, 8);
    const daisStep = new THREE.Mesh(daisStepGeo, monolithStoneMat);
    daisStep.position.y = 0.02;
    daisStep.receiveShadow = true;
    this.group.add(daisStep);
    this.disposables.push(daisBaseGeo, daisStepGeo);

    // --- Twin Carved Monolith Pillars + Archway Frame ---
    const plinthGeo = new THREE.BoxGeometry(1.24, 0.58, 1.24);
    const shaftGeo = new THREE.CylinderGeometry(0.42, 0.58, 3.85, 6);
    const lowerBandGeo = new THREE.CylinderGeometry(0.55, 0.57, 0.18, 6);
    const upperBandGeo = new THREE.CylinderGeometry(0.47, 0.49, 0.18, 6);
    const capitalGeo = new THREE.BoxGeometry(1.16, 0.34, 1.16);
    const spireGeo = new THREE.ConeGeometry(0.44, 1.05, 6);
    this.disposables.push(
      plinthGeo,
      shaftGeo,
      lowerBandGeo,
      upperBandGeo,
      capitalGeo,
      spireGeo,
    );

    const pillarOffsetX = 2.18;
    for (const side of [-1, 1]) {
      const px = side * pillarOffsetX;

      const plinth = new THREE.Mesh(plinthGeo, trimStoneMat);
      plinth.position.set(px, 0.29, 0);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      this.group.add(plinth);

      const shaft = new THREE.Mesh(shaftGeo, monolithStoneMat);
      shaft.position.set(px, 2.45, 0);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      this.group.add(shaft);

      const lowerBand = new THREE.Mesh(lowerBandGeo, this.runeTrimMat);
      lowerBand.position.set(px, 1.55, 0);
      this.group.add(lowerBand);

      const upperBand = new THREE.Mesh(upperBandGeo, this.runeTrimMat);
      upperBand.position.set(px, 3.35, 0);
      this.group.add(upperBand);

      const capital = new THREE.Mesh(capitalGeo, trimStoneMat);
      capital.position.set(px, 4.5, 0);
      capital.castShadow = true;
      capital.receiveShadow = true;
      this.group.add(capital);

      const spire = new THREE.Mesh(spireGeo, goldAccentMat);
      spire.position.set(px, 5.18, 0);
      spire.castShadow = true;
      this.group.add(spire);
    }

    // Sweeping carved arch + inner luminous rune ring + keystone crest
    const archGeo = new THREE.TorusGeometry(pillarOffsetX, 0.34, 8, 24, Math.PI);
    const arch = new THREE.Mesh(archGeo, monolithStoneMat);
    arch.position.set(0, 2.95, 0);
    arch.castShadow = true;
    arch.receiveShadow = true;
    this.group.add(arch);

    const innerArchGeo = new THREE.TorusGeometry(
      pillarOffsetX - 0.26,
      0.09,
      8,
      28,
      Math.PI,
    );
    const innerArch = new THREE.Mesh(innerArchGeo, this.runeTrimMat);
    innerArch.position.set(0, 2.95, 0);
    this.group.add(innerArch);

    const keystoneGeo = new THREE.BoxGeometry(0.92, 0.72, 0.92);
    const keystone = new THREE.Mesh(keystoneGeo, goldAccentMat);
    keystone.position.set(0, 5.18, 0);
    keystone.rotation.z = Math.PI / 4;
    keystone.castShadow = true;
    this.group.add(keystone);
    this.disposables.push(archGeo, innerArchGeo, keystoneGeo);

    // --- Levitating Crown Crystal + Apex Glow Halo ---
    const crownCrystalGeo = new THREE.OctahedronGeometry(0.46, 0);
    this.crownCrystalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: DEFAULT_PORTAL_COLOR,
      emissiveIntensity: 1.25,
      roughness: 0.18,
      metalness: 0.22,
      flatShading: true,
    });
    this.crownCrystalMesh = new THREE.Mesh(crownCrystalGeo, this.crownCrystalMat);
    this.crownCrystalMesh.position.set(0, 6.05, 0);
    this.crownCrystalMesh.scale.set(0.85, 1.35, 0.85);
    this.group.add(this.crownCrystalMesh);

    this.apexHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: DEFAULT_PORTAL_COLOR,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.apexHaloSprite = new THREE.Sprite(this.apexHaloMat);
    this.apexHaloSprite.position.set(0, 6.05, 0);
    this.apexHaloSprite.scale.set(3.8, 3.8, 1);
    this.group.add(this.apexHaloSprite);
    this.disposables.push(crownCrystalGeo, this.crownCrystalMat, this.apexHaloMat);

    // --- Swirling Vertical Arcane Vortex Discs (Counter-Rotating Layers) ---
    const vortexGeo = new THREE.CircleGeometry(1.94, 36);
    this.vortexMat = new THREE.MeshBasicMaterial({
      map: vortexTex,
      color: DEFAULT_PORTAL_COLOR,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.vortexMesh = new THREE.Mesh(vortexGeo, this.vortexMat);
    this.vortexMesh.position.set(0, 2.55, 0.04);
    this.group.add(this.vortexMesh);

    const innerVortexGeo = new THREE.CircleGeometry(1.38, 32);
    this.innerVortexMat = new THREE.MeshBasicMaterial({
      map: vortexTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.innerVortexMesh = new THREE.Mesh(innerVortexGeo, this.innerVortexMat);
    this.innerVortexMesh.position.set(0, 2.55, -0.04);
    this.group.add(this.innerVortexMesh);

    this.coreHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: DEFAULT_PORTAL_COLOR,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.coreHaloSprite = new THREE.Sprite(this.coreHaloMat);
    this.coreHaloSprite.position.set(0, 2.55, 0.12);
    this.coreHaloSprite.scale.set(5.2, 5.8, 1);
    this.group.add(this.coreHaloSprite);
    this.disposables.push(
      vortexGeo,
      this.vortexMat,
      innerVortexGeo,
      this.innerVortexMat,
      this.coreHaloMat,
    );

    // --- Rotating Floor Summoning Seal + Playable Threshold Ring ---
    const runeSealGeo = new THREE.PlaneGeometry(this.radius * 2.45, this.radius * 2.45);
    this.runeSealMat = new THREE.MeshBasicMaterial({
      map: runeTex,
      color: DEFAULT_PORTAL_COLOR,
      transparent: true,
      opacity: 0.74,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.runeSealMesh = new THREE.Mesh(runeSealGeo, this.runeSealMat);
    this.runeSealMesh.rotation.x = -Math.PI / 2;
    this.runeSealMesh.position.y = 0.12;
    this.group.add(this.runeSealMesh);

    const thresholdRingGeo = new THREE.TorusGeometry(this.radius, 0.11, 10, 56);
    this.thresholdRingMat = new THREE.MeshStandardMaterial({
      color: DEFAULT_PORTAL_COLOR,
      emissive: DEFAULT_PORTAL_COLOR,
      emissiveIntensity: 0.95,
      roughness: 0.25,
      metalness: 0.2,
    });
    this.thresholdRingMesh = new THREE.Mesh(
      thresholdRingGeo,
      this.thresholdRingMat,
    );
    this.thresholdRingMesh.rotation.x = Math.PI / 2;
    this.thresholdRingMesh.position.y = 0.16;
    this.group.add(this.thresholdRingMesh);

    const groundGlowGeo = new THREE.CircleGeometry(this.radius - 0.08, 40);
    this.groundGlowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: DEFAULT_PORTAL_COLOR,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.groundGlowMesh = new THREE.Mesh(groundGlowGeo, this.groundGlowMat);
    this.groundGlowMesh.rotation.x = -Math.PI / 2;
    this.groundGlowMesh.position.y = 0.11;
    this.group.add(this.groundGlowMesh);
    this.disposables.push(
      runeSealGeo,
      this.runeSealMat,
      thresholdRingGeo,
      this.thresholdRingMat,
      groundGlowGeo,
      this.groundGlowMat,
    );

    // --- Tall Translucent Rising Light Beacon (Visible Across the Entire Arena) ---
    const outerBeamGeo = new THREE.CylinderGeometry(1.15, 2.05, 24, 24, 1, true);
    this.outerBeamMat = new THREE.MeshBasicMaterial({
      color: DEFAULT_PORTAL_COLOR,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.outerBeamMesh = new THREE.Mesh(outerBeamGeo, this.outerBeamMat);
    this.outerBeamMesh.position.y = 12.1;
    this.group.add(this.outerBeamMesh);

    const innerBeamGeo = new THREE.CylinderGeometry(0.32, 0.72, 26, 16, 1, true);
    this.innerBeamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.innerBeamMesh = new THREE.Mesh(innerBeamGeo, this.innerBeamMat);
    this.innerBeamMesh.position.y = 13.1;
    this.group.add(this.innerBeamMesh);
    this.disposables.push(
      outerBeamGeo,
      this.outerBeamMat,
      innerBeamGeo,
      this.innerBeamMat,
    );

    // --- Orbiting Floating Crystal Shards ---
    const shardGeo = new THREE.OctahedronGeometry(0.24, 0);
    this.shardMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: DEFAULT_PORTAL_COLOR,
      emissiveIntensity: 1.05,
      roughness: 0.2,
      metalness: 0.25,
      flatShading: true,
    });
    this.shardHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: DEFAULT_PORTAL_COLOR,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(shardGeo, this.shardMat, this.shardHaloMat);

    const shardCount = 6;
    for (let i = 0; i < shardCount; i++) {
      const mesh = new THREE.Mesh(shardGeo, this.shardMat);
      mesh.scale.set(0.68, 1.55, 0.68);
      const halo = new THREE.Sprite(this.shardHaloMat);
      halo.scale.set(1.5, 1.5, 1);
      mesh.add(halo);
      this.group.add(mesh);

      this.shards.push({
        mesh,
        orbitRadius: 2.85 + (i % 2) * 0.55,
        baseY: 1.55 + (i % 3) * 1.15,
        baseAngle: (i / shardCount) * Math.PI * 2,
        orbitSpeed: i % 2 === 0 ? 1.05 : -0.82,
        bobSpeed: 2.2 + (i % 3) * 0.55,
        bobAmp: 0.26 + (i % 2) * 0.12,
        phase: i * 1.15,
      });
    }

    // --- Expanding Opening Shockwave Ring (independent of portal scale-in) ---
    const shockwaveGeo = new THREE.RingGeometry(0.78, 1.0, 48);
    this.shockwaveMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.shockwaveMesh = new THREE.Mesh(shockwaveGeo, this.shockwaveMat);
    this.shockwaveMesh.rotation.x = -Math.PI / 2;
    this.shockwaveMesh.position.y = 0.16;
    this.shockwaveMesh.visible = false;
    this.disposables.push(shockwaveGeo, this.shockwaveMat);

    this.group.visible = false;
    this.scene.add(this.group);
    this.scene.add(this.shockwaveMesh);
  }

  public reset(): void {
    this.active = false;
    this.x = 0;
    this.z = 0;
    this.nextBiomeLabel = '';
    this.openElapsed = 0;
    this.animTime = 0;
    this.group.visible = false;
    this.group.scale.setScalar(1);
    this.shockwaveMesh.visible = false;
    this.shockwaveMat.opacity = 0;
  }

  public open(
    preferredX: number,
    preferredZ: number,
    portalColor: number,
    nextBiomeLabel: string,
  ): void {
    if (this.disposed) return;

    const spot = this.findSafePlacement(preferredX, preferredZ);
    this.x = spot.x;
    this.z = spot.z;
    this.nextBiomeLabel = nextBiomeLabel;
    this.active = true;
    this.openElapsed = 0;
    this.animTime = 0;

    this.applyPortalTint(portalColor);

    this.group.position.set(this.x, 0, this.z);
    this.group.scale.setScalar(0.05);
    this.group.visible = true;

    this.shockwaveMesh.position.set(this.x, 0.16, this.z);
    this.shockwaveMesh.scale.setScalar(0.6);
    this.shockwaveMat.opacity = 0.9;
    this.shockwaveMesh.visible = true;

    // Position orbiting shards cleanly on frame 0
    this.updateShardPositions(0);
  }

  public update(
    playerX: number,
    playerZ: number,
    playerRadius: number,
    dt: number,
  ): boolean {
    if (!this.active || this.disposed) {
      return false;
    }

    const step = Math.max(0, dt);
    this.openElapsed += step;
    this.animTime += step;

    // Crisp overshoot scale-in bloom animation
    if (this.openElapsed < SPAWN_BLOOM_DURATION) {
      const t = Math.min(1, this.openElapsed / SPAWN_BLOOM_DURATION);
      const c1 = 1.70158;
      const c3 = c1 + 1;
      const eased = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
      this.group.scale.setScalar(Math.max(0.05, eased));
    } else {
      this.group.scale.setScalar(1);
    }

    // Expanding opening shockwave ring
    if (this.shockwaveMesh.visible) {
      const shockProgress = Math.min(1, this.openElapsed / SHOCKWAVE_DURATION);
      this.shockwaveMesh.scale.setScalar(0.8 + shockProgress * 10.5);
      this.shockwaveMat.opacity = (1 - shockProgress) * 0.85;
      if (shockProgress >= 1) {
        this.shockwaveMesh.visible = false;
      }
    }

    // Distance to player drives subtle proximity excitement + entry trigger
    const dx = playerX - this.x;
    const dz = playerZ - this.z;
    const distSq = dx * dx + dz * dz;
    const dist = Math.sqrt(distSq);
    const nearFactor = Math.max(0, 1 - dist / (this.radius + 7.5));
    const openFlare = Math.max(0, 1 - this.openElapsed / 0.75);

    // Counter-rotating swirling arcane vortex discs
    this.vortexMesh.rotation.z -= step * (1.45 + nearFactor * 1.4);
    const vortexPulse = 1 + Math.sin(this.animTime * 3.8) * 0.045 + nearFactor * 0.06;
    this.vortexMesh.scale.setScalar(vortexPulse);
    this.vortexMat.opacity = Math.min(1, 0.82 + nearFactor * 0.15 + openFlare * 0.18);

    this.innerVortexMesh.rotation.z += step * (2.35 + nearFactor * 1.8);
    const innerPulse = 1 + Math.cos(this.animTime * 4.6) * 0.06;
    this.innerVortexMesh.scale.setScalar(innerPulse);
    this.innerVortexMat.opacity = Math.min(1, 0.64 + nearFactor * 0.22 + openFlare * 0.28);

    // Floor summoning rune seal & threshold ring pulse
    this.runeSealMesh.rotation.z += step * (0.68 + nearFactor * 0.9);
    const sealPulse = 1 + Math.sin(this.animTime * 3.2) * 0.03 + nearFactor * 0.05;
    this.runeSealMesh.scale.setScalar(sealPulse);
    this.runeSealMat.opacity =
      0.66 + Math.sin(this.animTime * 4.2) * 0.1 + nearFactor * 0.2;

    const ringPulse = 1 + Math.sin(this.animTime * 4.5) * 0.028;
    this.thresholdRingMesh.scale.set(ringPulse, ringPulse, 1);
    this.thresholdRingMat.emissiveIntensity =
      0.85 + Math.sin(this.animTime * 4.5) * 0.22 + nearFactor * 0.85 + openFlare * 0.9;

    this.groundGlowMat.opacity =
      0.28 + Math.sin(this.animTime * 3.5) * 0.06 + nearFactor * 0.22;
    this.groundGlowMesh.scale.setScalar(
      0.96 + Math.sin(this.animTime * 3.5) * 0.05 + nearFactor * 0.1,
    );

    // Rising light beacon & glow halos
    this.outerBeamMesh.rotation.y += step * 0.55;
    this.innerBeamMesh.rotation.y -= step * 1.1;
    const beamBreath = 1 + Math.sin(this.animTime * 2.8) * 0.06 + openFlare * 0.45;
    this.outerBeamMesh.scale.set(beamBreath, 1, beamBreath);
    this.outerBeamMat.opacity = 0.17 + Math.sin(this.animTime * 3.2) * 0.035 + openFlare * 0.24;
    this.innerBeamMat.opacity = 0.26 + Math.sin(this.animTime * 4.4) * 0.05 + openFlare * 0.34;

    const coreScale = 5.0 + Math.sin(this.animTime * 4.2) * 0.35 + openFlare * 2.8 + nearFactor * 0.9;
    this.coreHaloSprite.scale.set(coreScale, coreScale * 1.12, 1);
    this.coreHaloMat.opacity = Math.min(1, 0.72 + openFlare * 0.28 + nearFactor * 0.16);

    const apexScale = 3.6 + Math.sin(this.animTime * 3.6 + 1.2) * 0.3 + openFlare * 2.2;
    this.apexHaloSprite.scale.set(apexScale, apexScale, 1);

    // Levitating crown crystal
    this.crownCrystalMesh.rotation.y += step * (1.8 + nearFactor * 1.5);
    this.crownCrystalMesh.position.y = 6.05 + Math.sin(this.animTime * 2.8) * 0.22;
    this.apexHaloSprite.position.y = this.crownCrystalMesh.position.y;

    // Orbiting floating crystal shards
    this.updateShardPositions(step);

    // Respect 0.8s grace delay so players never trigger transition accidentally on spawn frame
    if (this.openElapsed >= TRIGGER_GRACE_SECONDS) {
      const triggerDist = this.radius + playerRadius;
      if (distSq <= triggerDist * triggerDist) {
        return true;
      }
    }

    return false;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.active = false;

    this.scene.remove(this.group);
    this.scene.remove(this.shockwaveMesh);

    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;
  }

  private applyPortalTint(portalColor: number): void {
    this.tintColor.setHex(portalColor);
    this.brightColor.copy(this.tintColor).lerp(WHITE, 0.45);

    this.vortexMat.color.copy(this.tintColor).lerp(WHITE, 0.18);
    this.innerVortexMat.color.copy(this.brightColor);

    this.runeSealMat.color.copy(this.tintColor);
    this.thresholdRingMat.color.copy(this.tintColor);
    this.thresholdRingMat.emissive.copy(this.tintColor);
    this.groundGlowMat.color.copy(this.tintColor);

    this.outerBeamMat.color.copy(this.tintColor);
    this.innerBeamMat.color.copy(this.brightColor);

    this.coreHaloMat.color.copy(this.tintColor);
    this.apexHaloMat.color.copy(this.brightColor);

    this.crownCrystalMat.color.copy(this.brightColor);
    this.crownCrystalMat.emissive.copy(this.tintColor);
    this.runeTrimMat.color.copy(this.tintColor);
    this.runeTrimMat.emissive.copy(this.tintColor);

    this.shardMat.color.copy(this.brightColor);
    this.shardMat.emissive.copy(this.tintColor);
    this.shardHaloMat.color.copy(this.tintColor);

    this.shockwaveMat.color.copy(this.brightColor);
  }

  private updateShardPositions(dt: number): void {
    for (const shard of this.shards) {
      const angle = shard.baseAngle + this.animTime * shard.orbitSpeed;
      const sx = Math.cos(angle) * shard.orbitRadius;
      const sz = Math.sin(angle) * shard.orbitRadius;
      const sy =
        shard.baseY +
        Math.sin(this.animTime * shard.bobSpeed + shard.phase) * shard.bobAmp;

      shard.mesh.position.set(sx, sy, sz);
      shard.mesh.rotation.y += dt * 2.4;
      shard.mesh.rotation.z = Math.sin(this.animTime * 1.9 + shard.phase) * 0.25;
    }
  }

  private findSafePlacement(
    preferredX: number,
    preferredZ: number,
  ): { x: number; z: number } {
    const maxDist = ARENA_RADIUS - this.radius - 3.5;
    const maxDistSq = maxDist * maxDist;

    const isClear = (cx: number, cz: number, clearance: number): boolean =>
      cx * cx + cz * cz <= maxDistSq && !intersectsArenaStatics(cx, cz, clearance);

    const primaryClearance = this.radius + 0.9;
    if (
      Number.isFinite(preferredX) &&
      Number.isFinite(preferredZ) &&
      isClear(preferredX, preferredZ, primaryClearance)
    ) {
      return { x: preferredX, z: preferredZ };
    }

    if (isClear(0, 0, primaryClearance)) {
      return { x: 0, z: 0 };
    }

    const searchRadii = [4, 7.5, 11, 14.5, 18, 22, 26, 30];
    const angleSteps = 16;

    for (const clearance of [primaryClearance, this.radius + 0.25]) {
      for (const r of searchRadii) {
        for (let i = 0; i < angleSteps; i++) {
          const a = (i / angleSteps) * Math.PI * 2;
          const cx = Math.cos(a) * r;
          const cz = Math.sin(a) * r;
          if (isClear(cx, cz, clearance)) {
            return { x: cx, z: cz };
          }
        }
      }
    }

    return { x: 0, z: 0 };
  }
}
