import * as THREE from 'three';
import {
  getBronzeArmorTexture,
  getJourneyAcolyteRobeTexture,
  getJourneyPharaohRobeTexture,
  getJourneyRuneHaloTexture,
  getJourneyWraithAlphaTexture,
  getJourneyWraithCloakTexture,
} from '../game/charTextures';
import { PALETTE } from '../game/constants';
import {
  getContactShadowTexture,
  getGlowSpriteTexture,
} from '../game/textures';
import type { BiomeId, EnemyKind } from '../game/types';
import { buildAlpineEnemyRig } from './alpineModels';
import {
  buildGildedViperRig,
  buildRelicScorpionRig,
  buildShadowJackalRig,
} from './beastModels';
import {
  addCelOutline,
  applyCelFlash,
  type CelFlashRecord,
  collectCelFlashRecords,
  disposeCelObjectTree,
  enableCelShadows,
  makeCelMat,
} from './celMaterial';
import { createJourneyClothMaterial } from './clothShader';
import { buildGlbOrFallbackHeroRig } from './glbHeroLoader';
import { buildRainforestEnemyRig } from './rainforestModels';
import { buildPirateShipRig, buildWaterworldEnemyRig } from './shipModels';
import { buildTundraEnemyRig } from './tundraModels';
import { buildVolcanicEnemyRig } from './volcanicModels';

export interface CharacterRig {
  root: THREE.Group;
  updateAnim: (moveSpeed: number, dt: number, attackPulse?: number) => void;
  setHitFlash: (active: boolean) => void;
  setAimYawOffset?: (deltaYaw: number) => void;
  triggerAttack?: () => void;
  dispose: () => void;
}

type FlashRecord = CelFlashRecord;

function makeMat(
  color: number,
  opts?: {
    map?: THREE.Texture;
    roughness?: number;
    metalness?: number;
    emissive?: number;
    emissiveIntensity?: number;
    side?: THREE.Side;
  },
): THREE.MeshStandardMaterial {
  return makeCelMat(color, {
    map: opts?.map,
    roughness: opts?.roughness,
    metalness: opts?.metalness,
    emissive: opts?.emissive,
    emissiveIntensity: opts?.emissiveIntensity,
    side: opts?.side,
  });
}

function enableShadows(obj: THREE.Object3D): void {
  enableCelShadows(obj);
}

function addContactShadow(root: THREE.Group, radius: number): void {
  const geo = new THREE.PlaneGeometry(radius * 2.45, radius * 2.45);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(geo, mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.028;
  shadow.userData.noShadow = true;
  root.add(shadow);
}

function collectFlashRecords(root: THREE.Object3D): FlashRecord[] {
  return collectCelFlashRecords(root);
}

function applyFlash(
  records: FlashRecord[],
  active: boolean,
  tintColor: number,
): void {
  applyCelFlash(records, active, tintColor);
}

function disposeObjectTree(root: THREE.Object3D): void {
  disposeCelObjectTree(root);
}

/**
 * Builds a sleek, glowing symbolic ivory-and-gold mask (Journey aesthetic)
 * with subtle dark eye recesses and luminous pinpoint eyes.
 */
function buildSymbolicMask(
  maskMat: THREE.Material,
  goldMat: THREE.Material,
  eyeMat: THREE.Material,
  scale = 1,
): THREE.Group {
  const maskGroup = new THREE.Group();
  maskGroup.scale.setScalar(scale);

  // Sleek sculpted oval-shield faceplate
  const face = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 16, 14),
    maskMat,
  );
  face.scale.set(0.84, 1.15, 0.52);
  maskGroup.add(face);

  // Subtle recessed twilight shadow strip across eyes so glowing eyes pop
  const recessMat = makeMat(0x1b1322, { roughness: 0.9 });
  const recess = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.068, 0.04),
    recessMat,
  );
  recess.position.set(0, 0.025, 0.082);
  maskGroup.add(recess);

  // Luminous glowing eyes
  const eyeGeo = new THREE.SphereGeometry(0.027, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.scale.set(1.15, 0.72, 0.65);
  eyeL.position.set(-0.056, 0.028, 0.102);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.056;
  maskGroup.add(eyeL, eyeR);

  // Inlaid golden geometric brow diamond & vertical chin line
  const brow = new THREE.Mesh(new THREE.OctahedronGeometry(0.04, 0), goldMat);
  brow.scale.set(0.65, 1.35, 0.35);
  brow.position.set(0, 0.125, 0.095);
  maskGroup.add(brow);

  const noseLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.09, 0.02),
    goldMat,
  );
  noseLine.position.set(0, -0.055, 0.098);
  maskGroup.add(noseLine);

  return maskGroup;
}

/**
 * PLAYABLE HERO — CONCEPT 2B NOMADIC WARRIOR-ARCHER (Desert Variant)
 */
export function buildDuneRangerRig(): CharacterRig {
  return buildGlbOrFallbackHeroRig('desert');
}

/**
 * 1. SAND-WRAITH RAIDER — Twilight Wraith Nomad (Option B Journey Aesthetic)
 * Elongated hooded twilight-indigo wraith with jagged tattered billowing cloak,
 * dark shadowy hood cavity, two haunting luminous white pinpoint eyes,
 * and outstretched wispy shadow sleeves.
 */
function buildSandWraithRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const wraithCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getJourneyWraithCloakTexture(),
    alphaMap: getJourneyWraithAlphaTexture(),
    alphaTest: 0.44,
    rimColor: 0x9b8fe8,
    rimStrength: 0.55,
    roughness: 0.78,
    waveAmplitude: 0.145,
    hemAtZeroV: true,
  });
  const hoodMat = makeMat(0x2c2648, {
    roughness: 0.8,
    side: THREE.DoubleSide,
  });
  const voidMat = makeMat(0x0b0816, { roughness: 0.98 });
  const eyeMat = makeMat(0xffffff, {
    emissive: 0xe6e8ff,
    emissiveIntensity: 1.8,
    roughness: 0.1,
  });
  const clawMat = makeMat(0x1f1933, { roughness: 0.65 });

  // Flowing tattered full-length wraith cloak (gliding just above the sand)
  const cloakPts = [
    new THREE.Vector2(0.62, 0.1),
    new THREE.Vector2(0.5, 0.46),
    new THREE.Vector2(0.36, 0.92),
    new THREE.Vector2(0.24, 1.32),
    new THREE.Vector2(0.14, 1.46),
  ];
  const cloak = new THREE.Mesh(
    new THREE.LatheGeometry(cloakPts, 22),
    wraithCloth.material,
  );
  body.add(cloak);

  // Shadowed pointed wraith hood with deep void face & stark glowing eyes
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0.04);
  body.add(headGroup);

  const hoodSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.25, 16, 14),
    hoodMat,
  );
  hoodSphere.scale.set(0.95, 1.15, 1.12);
  headGroup.add(hoodSphere);

  // Sweeping pointed cowl tip
  const cowlTip = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.44, 10), hoodMat);
  cowlTip.position.set(0, 0.24, -0.14);
  cowlTip.rotation.x = -0.78;
  headGroup.add(cowlTip);

  // Deep shadowy hood opening + haunting pinpoint white eyes
  const faceVoid = new THREE.Mesh(
    new THREE.SphereGeometry(0.175, 12, 10),
    voidMat,
  );
  faceVoid.scale.set(0.86, 1.05, 0.62);
  faceVoid.position.set(0, -0.02, 0.13);
  headGroup.add(faceVoid);

  const eyeGeo = new THREE.SphereGeometry(0.028, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.058, 0.01, 0.235);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.058;
  headGroup.add(eyeL, eyeR);

  // Reaching wispy sleeves & shadow hands
  const sleeveGeo = new THREE.ConeGeometry(0.14, 0.56, 10, 1, true);
  const armL = new THREE.Group();
  armL.position.set(-0.28, 1.24, 0.08);
  const sleeveL = new THREE.Mesh(sleeveGeo, hoodMat);
  sleeveL.rotation.x = Math.PI * 0.62;
  sleeveL.position.set(-0.04, -0.06, 0.22);
  const handL = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 6), clawMat);
  handL.rotation.x = Math.PI * 0.5;
  handL.position.set(-0.05, -0.12, 0.48);
  armL.add(sleeveL, handL);

  const armR = new THREE.Group();
  armR.position.set(0.28, 1.24, 0.08);
  const sleeveR = new THREE.Mesh(sleeveGeo, hoodMat);
  sleeveR.rotation.x = Math.PI * 0.62;
  sleeveR.position.set(0.04, -0.06, 0.22);
  const handR = handL.clone();
  handR.position.x = 0.05;
  armR.add(sleeveR, handR);
  body.add(armL, armR);

  addContactShadow(root, 0.68);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;

  return {
    root,
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 3.8);
      phase += dt * (3.2 + moveSpeed * 1.4);
      wraithCloth.update(dt, 0.35 + speedNorm * 1.0);

      // Haunting gliding hover + forward lean
      body.position.y = 0.08 + Math.sin(phase * 0.9) * 0.08;
      body.rotation.x = 0.12 + speedNorm * 0.14;
      armL.rotation.x = Math.sin(phase) * 0.28;
      armR.rotation.x = -Math.sin(phase) * 0.28;
      headGroup.rotation.z = Math.sin(phase * 0.6) * 0.06;
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x9b8fe8);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 5. BRASS JUGGERNAUT — Sanctum Sentinel (Option B Journey Aesthetic)
 * Tall imposing robed sandstone-and-burnished-gold temple guardian wearing a
 * sleek geometric sanctuary mask with glowing slit visor, embossed golden
 * Sun-Shield, and ceremonial war-scepter.
 */
function buildSanctumSentinelRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const bronzeTex = getBronzeArmorTexture();
  const cloakCloth = createJourneyClothMaterial({
    color: 0x5c3f34,
    rimColor: 0xffcf78,
    rimStrength: 0.42,
    roughness: 0.76,
    waveAmplitude: 0.085,
    hemAtZeroV: true,
  });
  const bronzeMat = makeMat(0xffffff, {
    map: bronzeTex,
    roughness: 0.36,
    metalness: 0.56,
  });
  const goldMat = makeMat(0xf4c86a, {
    emissive: 0xbf801c,
    emissiveIntensity: 0.35,
    roughness: 0.26,
    metalness: 0.68,
  });
  const ivoryMat = makeMat(0xefe0c4, { roughness: 0.48 });
  const visorGlowMat = makeMat(0xffe9a6, {
    emissive: 0xffa836,
    emissiveIntensity: 1.45,
    roughness: 0.15,
  });

  // Heavy monumental robed lower silhouette
  const robePts = [
    new THREE.Vector2(0.76, 0.08),
    new THREE.Vector2(0.68, 0.55),
    new THREE.Vector2(0.56, 1.15),
    new THREE.Vector2(0.46, 1.56),
  ];
  const robe = new THREE.Mesh(
    new THREE.LatheGeometry(robePts, 20),
    cloakCloth.material,
  );
  body.add(robe);

  // Sculpted gilded chest armor & sweeping shoulder mantle
  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.42, 0.72, 12),
    bronzeMat,
  );
  chest.position.y = 1.42;
  body.add(chest);

  const pauldronGeo = new THREE.SphereGeometry(0.32, 12, 10);
  const pauldronL = new THREE.Mesh(pauldronGeo, goldMat);
  pauldronL.scale.set(1.15, 0.72, 1.05);
  pauldronL.position.set(-0.58, 1.72, 0);
  const pauldronR = pauldronL.clone();
  pauldronR.position.x = 0.58;
  body.add(pauldronL, pauldronR);

  // Tall geometric Sanctuary Mask + tiered golden crest
  const head = new THREE.Group();
  head.position.set(0, 2.02, 0.04);
  body.add(head);

  const helm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.27, 0.44, 10),
    ivoryMat,
  );
  const maskPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.4, 0.12),
    goldMat,
  );
  maskPlate.position.set(0, -0.01, 0.22);
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.058, 0.06),
    visorGlowMat,
  );
  visor.position.set(0, 0.04, 0.27);
  const crown = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    goldMat,
  );
  crown.scale.set(0.45, 1.65, 1.1);
  crown.position.set(0, 0.34, 0);
  head.add(helm, maskPlate, visor, crown);

  // Left arm: Monumental Embossed Golden Sun-Shield
  const shieldArm = new THREE.Group();
  shieldArm.position.set(-0.62, 1.46, 0.26);
  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(-0.46, 0.72);
  shieldShape.quadraticCurveTo(0, 0.9, 0.46, 0.72);
  shieldShape.lineTo(0.4, -0.46);
  shieldShape.quadraticCurveTo(0, -0.84, -0.4, -0.46);
  shieldShape.closePath();
  const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  shieldGeo.center();
  const shieldMesh = new THREE.Mesh(shieldGeo, bronzeMat);
  shieldMesh.rotation.y = 0.28;
  shieldMesh.position.set(-0.08, -0.18, 0.36);

  const shieldCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    visorGlowMat,
  );
  shieldCore.scale.set(0.85, 1.25, 0.4);
  shieldCore.position.set(-0.04, -0.14, 0.46);
  shieldArm.add(shieldMesh, shieldCore);
  body.add(shieldArm);

  // Right arm: Ceremonial Golden War-Scepter
  const maceArm = new THREE.Group();
  maceArm.position.set(0.64, 1.5, 0.14);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.056, 1.55, 8),
    bronzeMat,
  );
  shaft.rotation.x = Math.PI * 0.42;
  shaft.position.set(0, -0.18, 0.42);
  const headOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    goldMat,
  );
  headOrb.position.set(0, -0.02, 1.12);
  const coreRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.032, 8, 16),
    visorGlowMat,
  );
  coreRing.position.set(0, -0.02, 1.12);
  maceArm.add(shaft, headOrb, coreRing);
  body.add(maceArm);

  addContactShadow(root, 1.05);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;
  let bashAnim = 0;

  return {
    root,
    triggerAttack() {
      bashAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 2.6);
      phase += dt * (2.6 + moveSpeed * 1.3);
      bashAnim = Math.max(0, bashAnim - dt * 2.8);
      cloakCloth.update(dt, 0.25 + speedNorm * 0.75);

      body.position.y = Math.abs(Math.sin(phase)) * 0.06 * speedNorm;
      body.rotation.z = Math.sin(phase) * 0.045 * speedNorm;
      shieldArm.position.z = 0.26 + bashAnim * 0.42;
      maceArm.rotation.x = -0.25 + Math.sin(phase) * 0.22 - bashAnim * 0.75;
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, PALETTE.goldPickup);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 6. SUN-CULT ACOLYTE — Astral Seer (Option B Journey Aesthetic)
 * Elongated midnight-sapphire & gold robed mystic levitating over the sand,
 * crescent-horned ivory solar mask, glowing Solar Staff, and tilted astral halo.
 */
function buildAstralAcolyteRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const robeCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getJourneyAcolyteRobeTexture(),
    rimColor: 0x6ef0e8,
    rimStrength: 0.56,
    roughness: 0.65,
    waveAmplitude: 0.11,
    hemAtZeroV: true,
  });
  const goldMat = makeMat(0xf5cb6e, {
    emissive: 0xc28624,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.65,
  });
  const ivoryMat = makeMat(0xf8edd8, { roughness: 0.38 });
  const cyanGlowMat = makeMat(0x9ffef5, {
    emissive: 0x4ae3d8,
    emissiveIntensity: 1.5,
    roughness: 0.15,
  });

  // Elongated levitating sapphire-gold ceremonial robe
  const robePts = [
    new THREE.Vector2(0.54, 0.22),
    new THREE.Vector2(0.42, 0.64),
    new THREE.Vector2(0.28, 1.12),
    new THREE.Vector2(0.22, 1.46),
    new THREE.Vector2(0.14, 1.58),
  ];
  const robe = new THREE.Mesh(
    new THREE.LatheGeometry(robePts, 20),
    robeCloth.material,
  );
  body.add(robe);

  // Sweeping golden shoulder collar
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.038, 8, 20),
    goldMat,
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.5;
  body.add(collar);

  // Geometric horned solar mask
  const head = new THREE.Group();
  head.position.set(0, 1.72, 0.02);
  body.add(head);

  const hood = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 14, 12),
    makeMat(0x1b3459, { roughness: 0.72 }),
  );
  hood.scale.set(0.92, 1.1, 1.0);
  head.add(hood);

  const mask = buildSymbolicMask(ivoryMat, goldMat, cyanGlowMat, 0.9);
  mask.position.set(0, -0.01, 0.12);
  head.add(mask);

  // Twin sweeping golden crescent horns
  const hornCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.14, 0.12, 0),
    new THREE.Vector3(0.28, 0.28, 0),
    new THREE.Vector3(0.18, 0.5, 0.04),
  ]);
  const hornGeo = new THREE.TubeGeometry(hornCurve, 10, 0.028, 7, false);
  const hornR = new THREE.Mesh(hornGeo, goldMat);
  const hornL = hornR.clone();
  hornL.scale.x = -1;
  head.add(hornR, hornL);

  // Glowing tilted astral calligraphic halo behind shoulders
  const haloMat = new THREE.MeshBasicMaterial({
    map: getJourneyRuneHaloTexture(),
    color: 0x7df5ee,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const astralHalo = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.45), haloMat);
  astralHalo.position.set(0, 1.62, -0.26);
  astralHalo.userData.noShadow = true;
  body.add(astralHalo);

  // Tall gilded Solar Staff with hovering crystal orb
  const staffArm = new THREE.Group();
  staffArm.position.set(0.38, 1.3, 0.18);
  const staff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.036, 2.05, 8),
    goldMat,
  );
  staff.position.y = -0.1;
  const staffRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.026, 8, 18),
    goldMat,
  );
  staffRing.position.y = 1.02;
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), cyanGlowMat);
  orb.position.y = 1.02;
  const orbGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x62f2e8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  orbGlow.position.y = 1.02;
  orbGlow.scale.set(0.95, 0.95, 1);
  staffArm.add(staff, staffRing, orb, orbGlow);
  body.add(staffArm);

  addContactShadow(root, 0.68);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;
  let castAnim = 0;

  return {
    root,
    triggerAttack() {
      castAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 3.0);
      phase += dt * 3.2;
      castAnim = Math.max(0, castAnim - dt * 3.0);
      robeCloth.update(dt, 0.35 + speedNorm * 0.7);

      body.position.y = 0.14 + Math.sin(phase) * 0.12;
      astralHalo.rotation.z += dt * 0.95;
      orb.rotation.y += dt * 3.4;
      staffArm.rotation.x = -0.15 - castAnim * 0.55;
      orbGlow.scale.setScalar(0.95 + castAnim * 0.45);
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x62f2e8);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 7. PHARAOH WARLORD — Monumental Golden Sovereign Colossus (Option B Centerpiece!)
 * Towering sandstone-ivory & ornate gilded ceremonial monarch levitating gently
 * over a radiant sun-halo pedestal, crowned symbolic mask with glowing white eyes,
 * monumental glowing Sun-Scepter, and two huge counter-rotating glowing golden
 * calligraphic runic script rings (vertical shoulder halo + horizontal hem ring).
 */
function buildPharaohColossusRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const pharaohCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getJourneyPharaohRobeTexture(),
    rimColor: 0xffe28f,
    rimStrength: 0.62,
    roughness: 0.54,
    metalness: 0.16,
    waveAmplitude: 0.095,
    hemAtZeroV: true,
  });
  const goldMat = makeMat(0xf5c864, {
    emissive: 0xc9851e,
    emissiveIntensity: 0.42,
    roughness: 0.24,
    metalness: 0.72,
  });
  const ivoryVeilMat = makeMat(0xf2e2c4, {
    roughness: 0.62,
    side: THREE.DoubleSide,
  });
  const maskIvoryMat = makeMat(0xfcf4e3, {
    emissive: 0xffe6b3,
    emissiveIntensity: 0.22,
    roughness: 0.28,
  });
  const sunGlowMat = makeMat(0xfff5d1, {
    emissive: 0xffc84d,
    emissiveIntensity: 1.65,
    roughness: 0.12,
  });

  // Towering flared ceremonial ivory-and-gold sovereign robe
  const robePts = [
    new THREE.Vector2(1.18, 0.26),
    new THREE.Vector2(0.98, 0.92),
    new THREE.Vector2(0.76, 1.72),
    new THREE.Vector2(0.68, 2.38),
    new THREE.Vector2(0.42, 2.66),
  ];
  const robe = new THREE.Mesh(
    new THREE.LatheGeometry(robePts, 24),
    pharaohCloth.material,
  );
  body.add(robe);

  // Broad ornate gilded shoulder mantle
  const mantlePts = [
    new THREE.Vector2(1.06, 2.02),
    new THREE.Vector2(0.88, 2.36),
    new THREE.Vector2(0.56, 2.64),
    new THREE.Vector2(0.32, 2.74),
  ];
  const mantle = new THREE.Mesh(
    new THREE.LatheGeometry(mantlePts, 22),
    goldMat,
  );
  body.add(mantle);

  // Regal hooded veil + Symbolic Ivory Mask + Tall Golden Sovereign Crown
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.98, 0.04);
  body.add(headGroup);

  const veilPts = [
    new THREE.Vector2(0.52, -0.34),
    new THREE.Vector2(0.42, 0.04),
    new THREE.Vector2(0.32, 0.34),
    new THREE.Vector2(0.01, 0.44),
  ];
  const headVeil = new THREE.Mesh(
    new THREE.LatheGeometry(veilPts, 16),
    ivoryVeilMat,
  );
  headVeil.position.z = -0.05;
  headGroup.add(headVeil);

  const mask = buildSymbolicMask(maskIvoryMat, goldMat, sunGlowMat, 1.48);
  mask.position.set(0, 0.02, 0.24);
  headGroup.add(mask);

  // Iconic multi-spired golden Pharaoh Crown
  const crownBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.29, 0.32, 0.22, 12),
    goldMat,
  );
  crownBand.position.set(0, 0.36, 0.02);
  headGroup.add(crownBand);

  const spikeGeo = new THREE.ConeGeometry(0.075, 0.38, 6);
  const centerSpike = new THREE.Mesh(spikeGeo, goldMat);
  centerSpike.scale.set(1.15, 1.3, 1.15);
  centerSpike.position.set(0, 0.62, 0.12);
  const sideSpikeL = new THREE.Mesh(spikeGeo, goldMat);
  sideSpikeL.position.set(-0.22, 0.56, 0.04);
  sideSpikeL.rotation.z = 0.22;
  const sideSpikeR = sideSpikeL.clone();
  sideSpikeR.position.x = 0.22;
  sideSpikeR.rotation.z = -0.22;
  headGroup.add(centerSpike, sideSpikeL, sideSpikeR);

  // Draped colossal ceremonial sleeves & golden hands
  const sleeveGeo = new THREE.ConeGeometry(0.34, 1.05, 12, 1, true);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.88, 2.38, 0.06);
  const sleeveL = new THREE.Mesh(sleeveGeo, ivoryVeilMat);
  sleeveL.position.y = -0.42;
  const cuffL = new THREE.Mesh(
    new THREE.TorusGeometry(0.33, 0.04, 8, 16),
    goldMat,
  );
  cuffL.rotation.x = Math.PI / 2;
  cuffL.position.y = -0.92;
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), goldMat);
  handL.position.y = -1.0;
  leftArm.add(sleeveL, cuffL, handL);
  body.add(leftArm);

  // Right arm holding the Monumental Radiant Sun-Scepter (directly from Option B art!)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.92, 2.38, 0.14);
  const sleeveR = new THREE.Mesh(sleeveGeo, ivoryVeilMat);
  sleeveR.position.y = -0.42;
  const cuffR = cuffL.clone();
  const handR = handL.clone();
  rightArm.add(sleeveR, cuffR, handR);

  const scepter = new THREE.Group();
  scepter.position.set(0.12, -0.95, 0.18);
  const scepterShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.064, 3.25, 10),
    goldMat,
  );
  scepterShaft.position.y = 0.42;
  const lanternFrame = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.045, 8, 18),
    goldMat,
  );
  lanternFrame.scale.set(0.75, 1.35, 0.75);
  lanternFrame.position.y = 2.18;
  const lanternCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    sunGlowMat,
  );
  lanternCore.scale.set(0.85, 1.45, 0.85);
  lanternCore.position.y = 2.18;
  const scepterGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xffd66e,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  scepterGlow.position.y = 2.18;
  scepterGlow.scale.set(1.85, 1.85, 1);
  scepter.add(scepterShaft, lanternFrame, lanternCore, scepterGlow);
  rightArm.add(scepter);
  body.add(rightArm);

  // ICONIC VERTICAL GLOWING CALLIGRAPHIC RUNE HALO behind head & shoulders
  const runeTex = getJourneyRuneHaloTexture();
  const haloMatA = new THREE.MeshBasicMaterial({
    map: runeTex,
    color: 0xffdf82,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const verticalHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(3.15, 3.15),
    haloMatA,
  );
  verticalHalo.position.set(0, 2.75, -0.45);
  verticalHalo.userData.noShadow = true;
  body.add(verticalHalo);

  // ICONIC HORIZONTAL COUNTER-ROTATING CALLIGRAPHIC RUNE RING around lower robe
  const haloMatB = new THREE.MeshBasicMaterial({
    map: runeTex,
    color: 0xffcf64,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const horizontalHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(3.45, 3.45),
    haloMatB,
  );
  horizontalHalo.rotation.x = -Math.PI / 2;
  horizontalHalo.position.set(0, 0.68, 0);
  horizontalHalo.userData.noShadow = true;
  body.add(horizontalHalo);

  addContactShadow(root, 1.55);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;
  let slamAnim = 0;

  return {
    root,
    triggerAttack() {
      slamAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 2.4);
      phase += dt * 2.4;
      slamAnim = Math.max(0, slamAnim - dt * 1.9);
      pharaohCloth.update(dt, 0.3 + speedNorm * 0.75);

      // Majestic levitation hover
      body.position.y = 0.16 + Math.sin(phase) * 0.14;
      verticalHalo.rotation.z -= dt * 0.45;
      horizontalHalo.rotation.z += dt * 0.68;

      // Scepter raises & slams on radial shockwave
      rightArm.rotation.x = -0.12 - Math.sin(slamAnim * Math.PI) * 0.95;
      leftArm.rotation.x = Math.sin(phase * 0.8) * 0.14;
      scepterGlow.scale.setScalar(1.85 + slamAnim * 0.9);
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, PALETTE.goldPickup);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

export function buildEnemyRig(kind: EnemyKind): CharacterRig {
  let rig: CharacterRig;
  switch (kind) {
    case 'raider':
      rig = buildSandWraithRig();
      break;
    case 'jackal':
      rig = buildShadowJackalRig();
      break;
    case 'viper':
      rig = buildGildedViperRig();
      break;
    case 'scorpion':
      rig = buildRelicScorpionRig();
      break;
    case 'juggernaut':
      rig = buildSanctumSentinelRig();
      break;
    case 'acolyte':
      rig = buildAstralAcolyteRig();
      break;
    case 'warlord':
      rig = buildPharaohColossusRig();
      break;
  }
  addCelOutline(rig.root, 0.045);
  return rig;
}

export function buildHeroRigForBiome(biomeId: BiomeId): CharacterRig {
  if (biomeId === 'waterworld') {
    return buildPirateShipRig();
  }
  return buildGlbOrFallbackHeroRig(biomeId);
}

export function buildEnemyRigForBiome(
  biomeId: BiomeId,
  kind: EnemyKind,
): CharacterRig {
  switch (biomeId) {
    case 'desert':
      return buildEnemyRig(kind);
    case 'tundra':
      return buildTundraEnemyRig(kind);
    case 'rainforest':
      return buildRainforestEnemyRig(kind);
    case 'alpine':
      return buildAlpineEnemyRig(kind);
    case 'volcanic':
      return buildVolcanicEnemyRig(kind);
    case 'waterworld':
      return buildWaterworldEnemyRig(kind);
  }
}
