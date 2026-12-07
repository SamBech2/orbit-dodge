import * as THREE from 'three';
import { getContactShadowTexture, getGlowSpriteTexture } from '../game/textures';
import type { EnemyKind } from '../game/types';
import {
  addCelOutline,
  applyCelFlash,
  collectCelFlashRecords,
  disposeCelObjectTree,
  enableCelShadows,
  makeCelMat,
} from './celMaterial';
import type { CharacterRig } from './models';

function addContactShadow(root: THREE.Group, radius: number): void {
  const geo = new THREE.PlaneGeometry(radius * 2.4, radius * 2.4);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(geo, mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.028;
  shadow.userData.noShadow = true;
  root.add(shadow);
}

function finalizeRig(
  root: THREE.Group,
  shadowRadius: number,
  flashTint: number,
  outlineThickness: number,
  updateAnim: (moveSpeed: number, dt: number, attackPulse?: number) => void,
  triggerAttack?: () => void,
): CharacterRig {
  addContactShadow(root, shadowRadius);
  enableCelShadows(root);
  addCelOutline(root, outlineThickness, 0x101c2d);
  const flashRecords = collectCelFlashRecords(root);
  return {
    root,
    updateAnim,
    triggerAttack,
    setHitFlash(active) {
      applyCelFlash(flashRecords, active, flashTint);
    },
    dispose() {
      disposeCelObjectTree(root);
    },
  };
}

/**
 * 1. FROST GOBLIN (raider) — Hunched arctic goblin with oversized pointed ears,
 * furry loincloth, bulbous cold-red nose, and jagged icicle club.
 */
function buildFrostGoblinRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = makeCelMat(0x6fa8d6);
  const darkSkinMat = makeCelMat(0x4b7da8);
  const furMat = makeCelMat(0xdfd4c6);
  const leatherMat = makeCelMat(0x523b2c);
  const noseMat = makeCelMat(0xd46a6a);
  const eyeMat = makeCelMat(0xfff48c, {
    emissive: 0xffe066,
    emissiveIntensity: 1.4,
  });
  const iceClubMat = makeCelMat(0x9eeeff, {
    emissive: 0x4bc6e8,
    emissiveIntensity: 0.45,
  });

  // Short bow-legged stance
  const legGeo = new THREE.CapsuleGeometry(0.085, 0.24, 4, 8);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 0.34, 0);
  const ll = new THREE.Mesh(legGeo, darkSkinMat);
  ll.position.y = -0.16;
  leftLeg.add(ll);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.15, 0.34, 0);
  const rl = new THREE.Mesh(legGeo, darkSkinMat);
  rl.position.y = -0.16;
  rightLeg.add(rl);
  body.add(leftLeg, rightLeg);

  // Hunched pot-bellied goblin torso + ragged fur loincloth
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), skinMat);
  torso.scale.set(1.05, 1.0, 0.92);
  torso.position.set(0, 0.62, 0.04);
  body.add(torso);

  const tunic = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.34, 0.34, 10),
    furMat,
  );
  tunic.position.set(0, 0.46, 0.02);
  body.add(tunic);

  const belt = new THREE.Mesh(
    new THREE.TorusGeometry(0.27, 0.04, 6, 14),
    leatherMat,
  );
  belt.rotation.x = Math.PI / 2;
  belt.position.set(0, 0.56, 0.02);
  body.add(belt);

  // Oversized mischievous head with huge side ears
  const head = new THREE.Group();
  head.position.set(0, 1.0, 0.14);
  body.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), skinMat);
  cranium.scale.set(1.08, 0.92, 1.0);
  head.add(cranium);

  const earGeo = new THREE.ConeGeometry(0.09, 0.36, 6);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-0.34, 0.04, -0.02);
  earL.rotation.z = 1.25;
  const earR = new THREE.Mesh(earGeo, skinMat);
  earR.position.set(0.34, 0.04, -0.02);
  earR.rotation.z = -1.25;
  head.add(earL, earR);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 6), noseMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.02, 0.28);
  head.add(nose);

  const eyeGeo = new THREE.SphereGeometry(0.046, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.095, 0.05, 0.21);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.095;
  head.add(eyeL, eyeR);

  // Fur cap with icicle spike
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.25, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    furMat,
  );
  cap.position.y = 0.06;
  head.add(cap);

  // Arms & jagged icicle club
  const armGeo = new THREE.CapsuleGeometry(0.07, 0.28, 4, 8);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.31, 0.74, 0.04);
  const la = new THREE.Mesh(armGeo, skinMat);
  la.position.set(0, -0.16, 0.08);
  la.rotation.x = -0.5;
  leftArm.add(la);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.31, 0.74, 0.04);
  const ra = new THREE.Mesh(armGeo, skinMat);
  ra.position.set(0, -0.14, 0.12);
  ra.rotation.x = -0.8;
  const club = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.72, 6), iceClubMat);
  club.position.set(0.04, -0.12, 0.44);
  club.rotation.x = Math.PI * 0.45;
  rightArm.add(ra, club);
  body.add(leftArm, rightArm);

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.56, 0x8beeff, 0.05, (moveSpeed, dt) => {
    const stride = Math.min(1, moveSpeed / 4.2);
    phase += dt * (5.2 + moveSpeed * 2.2);
    leftLeg.rotation.x = Math.sin(phase) * 0.85 * stride;
    rightLeg.rotation.x = -Math.sin(phase) * 0.85 * stride;
    rightArm.rotation.x = -0.35 + Math.sin(phase) * 0.65 * stride;
    leftArm.rotation.x = -Math.sin(phase) * 0.45 * stride;
    body.position.y = Math.abs(Math.sin(phase)) * 0.14 * stride;
    body.rotation.z = Math.cos(phase) * 0.1 * stride;
  });
}

/**
 * 2. SNOWY OWL SWOOPER (jackal) — Fast airborne snowy owl with sweeping feathered
 * wings, golden talons, round facial disc, and glowing amber eyes.
 */
function buildSnowyOwlRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.05;
  root.add(body);

  const whiteFeather = makeCelMat(0xf4f8fc);
  const slateFeather = makeCelMat(0x5a6e82);
  const beakMat = makeCelMat(0x28323e);
  const talonMat = makeCelMat(0xe5a93c);
  const eyeMat = makeCelMat(0xffc93b, {
    emissive: 0xffa61a,
    emissiveIntensity: 1.5,
  });

  // Plump aerodynamic owl torso pitched forward into flight
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), whiteFeather);
  torso.scale.set(0.92, 0.88, 1.38);
  body.add(torso);

  // Dark speckled back plumage
  const backMantle = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 10),
    slateFeather,
  );
  backMantle.scale.set(0.95, 0.52, 1.15);
  backMantle.position.set(0, 0.16, -0.05);
  body.add(backMantle);

  // Owl head + round facial disc + ear tufts + hooked beak
  const head = new THREE.Group();
  head.position.set(0, 0.14, 0.42);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), whiteFeather);
  head.add(skull);

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
  eyeL.position.set(-0.095, 0.04, 0.2);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.095;
  head.add(eyeL, eyeR);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.15, 6), beakMat);
  beak.rotation.x = Math.PI * 0.6;
  beak.position.set(0, -0.03, 0.26);
  head.add(beak);

  const tuftGeo = new THREE.ConeGeometry(0.05, 0.18, 5);
  const tuftL = new THREE.Mesh(tuftGeo, slateFeather);
  tuftL.position.set(-0.15, 0.2, 0.02);
  tuftL.rotation.z = 0.4;
  const tuftR = new THREE.Mesh(tuftGeo, slateFeather);
  tuftR.position.set(0.15, 0.2, 0.02);
  tuftR.rotation.z = -0.4;
  head.add(tuftL, tuftR);

  // Broad flapping feathered wings
  const buildWing = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.28, 0.08, 0.04);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.42), whiteFeather);
    inner.position.set(side * 0.32, 0, 0);
    const outer = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.3), slateFeather);
    outer.position.set(side * 0.85, 0.02, -0.06);
    outer.rotation.y = -side * 0.18;
    pivot.add(inner, outer);
    return pivot;
  };
  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);
  body.add(leftWing, rightWing);

  // Fan tail feathers
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), slateFeather);
  tail.position.set(0, 0.02, -0.52);
  tail.rotation.x = -0.15;
  body.add(tail);

  // Tucked golden talons
  const talonGeo = new THREE.ConeGeometry(0.06, 0.18, 5);
  const talL = new THREE.Mesh(talonGeo, talonMat);
  talL.position.set(-0.12, -0.28, 0.08);
  talL.rotation.x = Math.PI * 0.8;
  const talR = talL.clone();
  talR.position.x = 0.12;
  body.add(talL, talR);

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.65, 0xc8f4ff, 0.045, (moveSpeed, dt) => {
    phase += dt * (7.5 + moveSpeed * 1.4);
    const flap = Math.sin(phase) * 0.62;
    leftWing.rotation.z = flap;
    rightWing.rotation.z = -flap;
    body.position.y = 1.05 + Math.cos(phase) * 0.18;
    body.rotation.x = 0.14 + Math.sin(phase) * 0.08;
  });
}

/**
 * 3. GLACIAL FROST-CENTIPEDE (viper) — Articulated icy carapace segments with
 * twin crystalline mandibles, glowing cyan segments, and scurrying legs.
 */
function buildFrostCentipedeRig(): CharacterRig {
  const root = new THREE.Group();
  const shellMat = makeCelMat(0x28567a);
  const frostPlateMat = makeCelMat(0x8be4ff, {
    emissive: 0x3aa8d6,
    emissiveIntensity: 0.35,
  });
  const eyeMat = makeCelMat(0xff4d6d, {
    emissive: 0xff2a55,
    emissiveIntensity: 1.5,
  });

  const segments: THREE.Group[] = [];
  const segCount = 6;
  for (let i = 0; i < segCount; i++) {
    const seg = new THREE.Group();
    const t = i / (segCount - 1);
    const radius = i === 0 ? 0.28 : 0.25 * (1 - t * 0.42);
    seg.position.set(0, 0.28, 0.62 - i * 0.36);

    const carapace = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 10, 8),
      i % 2 === 0 ? shellMat : frostPlateMat,
    );
    carapace.scale.set(1.18, 0.72, 1.05);
    seg.add(carapace);

    // Dorsal ice ridge spike
    const ridge = new THREE.Mesh(
      new THREE.ConeGeometry(radius * 0.35, radius * 1.1, 5),
      frostPlateMat,
    );
    ridge.position.y = radius * 0.72;
    ridge.rotation.x = -0.35;
    seg.add(ridge);

    // Pair of side legs
    const legGeo = new THREE.CapsuleGeometry(0.032, 0.22, 4, 6);
    for (const s of [-1, 1] as const) {
      const leg = new THREE.Mesh(legGeo, shellMat);
      leg.position.set(s * (radius + 0.12), -0.06, 0);
      leg.rotation.z = s * 1.05;
      seg.add(leg);
    }

    if (i === 0) {
      // Head mandibles & glowing eyes
      const mandGeo = new THREE.ConeGeometry(0.055, 0.32, 5);
      for (const s of [-1, 1] as const) {
        const mand = new THREE.Mesh(mandGeo, frostPlateMat);
        mand.position.set(s * 0.16, -0.02, 0.3);
        mand.rotation.x = Math.PI * 0.48;
        mand.rotation.z = -s * 0.32;
        seg.add(mand);

        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), eyeMat);
        eye.position.set(s * 0.15, 0.08, 0.22);
        seg.add(eye);
      }
    }

    root.add(seg);
    segments.push(seg);
  }

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.78, 0x8ef2ff, 0.045, (moveSpeed, dt) => {
    phase += dt * (6.2 + moveSpeed * 2.2);
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      seg.position.x = Math.sin(phase - i * 0.75) * (0.14 + i * 0.025);
      seg.rotation.y = Math.cos(phase - i * 0.75) * 0.34;
    }
  });
}

/**
 * 4. WOOLLY SNOW-YETI (scorpion) — Hulking white-furred mountain yeti with
 * massive gorilla arms, blue ice-ram horns, frosty beard, and glowing cyan eyes.
 */
function buildSnowYetiRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const furMat = makeCelMat(0xeaf3fa);
  const shadowFurMat = makeCelMat(0xb6cfe3);
  const faceMat = makeCelMat(0x5c7c9e);
  const hornMat = makeCelMat(0x3a6a9c);
  const eyeMat = makeCelMat(0x66f5ff, {
    emissive: 0x33ddff,
    emissiveIntensity: 1.6,
  });

  // Broad hunched fur torso
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.58, 14, 12), furMat);
  chest.scale.set(1.18, 1.05, 0.96);
  chest.position.set(0, 1.15, 0.05);
  body.add(chest);

  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.42, 0.5, 10), shadowFurMat);
  waist.position.set(0, 0.65, 0);
  body.add(waist);

  // Heavy stomping legs
  const legGeo = new THREE.CapsuleGeometry(0.18, 0.36, 4, 8);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.28, 0.5, 0);
  const ll = new THREE.Mesh(legGeo, shadowFurMat);
  ll.position.y = -0.24;
  leftLeg.add(ll);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.28, 0.5, 0);
  const rl = new THREE.Mesh(legGeo, shadowFurMat);
  rl.position.y = -0.24;
  rightLeg.add(rl);
  body.add(leftLeg, rightLeg);

  // Low-set snarling Yeti head with curled blue horns
  const head = new THREE.Group();
  head.position.set(0, 1.54, 0.32);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), furMat);
  head.add(skull);

  const face = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), faceMat);
  face.scale.set(1.05, 0.9, 0.65);
  face.position.set(0, -0.02, 0.2);
  head.add(face);

  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    eye.position.set(s * 0.095, 0.04, 0.31);
    head.add(eye);

    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.22, 0.14, 0.04),
      new THREE.Vector3(s * 0.44, 0.28, 0.12),
      new THREE.Vector3(s * 0.42, 0.12, 0.32),
    ]);
    const horn = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 8, 0.065, 6, false), hornMat);
    head.add(horn);
  }

  // Colossal ape-like smashing arms
  const buildArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.68, 1.32, 0.06);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.42, 4, 8), furMat);
    upper.position.set(side * 0.08, -0.28, 0.06);
    const forearm = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), shadowFurMat);
    forearm.scale.set(1.0, 1.35, 1.0);
    forearm.position.set(side * 0.12, -0.74, 0.16);
    arm.add(upper, forearm);
    return arm;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  body.add(leftArm, rightArm);

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.92, 0x99ecff, 0.045, (moveSpeed, dt) => {
    const stride = Math.min(1, moveSpeed / 3.4);
    phase += dt * (3.8 + moveSpeed * 1.5);
    leftLeg.rotation.x = Math.sin(phase) * 0.55 * stride;
    rightLeg.rotation.x = -Math.sin(phase) * 0.55 * stride;
    leftArm.rotation.x = -Math.sin(phase) * 0.65 * stride;
    rightArm.rotation.x = Math.sin(phase) * 0.65 * stride;
    body.position.y = Math.abs(Math.sin(phase)) * 0.1 * stride;
    body.rotation.z = Math.sin(phase) * 0.08 * stride;
  });
}

/**
 * 5. TUNDRA WOOLLY MAMMOTH (juggernaut) — Massive shaggy four-legged mammoth
 * with snow-dusted back, swinging trunk, flapping ears, and huge curved ivory tusks!
 */
function buildWoollyMammothRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const woolMat = makeCelMat(0x6e4a35);
  const darkWoolMat = makeCelMat(0x4a3022);
  const snowCapMat = makeCelMat(0xeef6fc);
  const tuskMat = makeCelMat(0xfbf1d8);
  const eyeMat = makeCelMat(0xffd266, {
    emissive: 0xffaa22,
    emissiveIntensity: 1.3,
  });

  // Massive barrel torso with high shoulder hump + snow drift on back
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.88, 16, 12), woolMat);
  torso.scale.set(0.92, 0.95, 1.32);
  torso.position.set(0, 1.24, -0.05);
  body.add(torso);

  const snowBlanket = new THREE.Mesh(
    new THREE.SphereGeometry(0.82, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
    snowCapMat,
  );
  snowBlanket.scale.set(0.88, 0.65, 1.22);
  snowBlanket.position.set(0, 1.68, -0.08);
  body.add(snowBlanket);

  // Four thick pillar legs
  const legGeo = new THREE.CylinderGeometry(0.22, 0.25, 0.9, 10);
  const legPositions: [number, number, number][] = [
    [-0.46, 0.62, 0.56],
    [0.46, 0.62, 0.56],
    [-0.46, 0.62, -0.62],
    [0.46, 0.62, -0.62],
  ];
  const legs: THREE.Group[] = [];
  for (const [x, y, z] of legPositions) {
    const lp = new THREE.Group();
    lp.position.set(x, y, z);
    const mesh = new THREE.Mesh(legGeo, darkWoolMat);
    mesh.position.y = -0.25;
    lp.add(mesh);
    body.add(lp);
    legs.push(lp);
  }

  // Domed mammoth head + ears + swinging trunk + colossal sweeping ivory tusks
  const head = new THREE.Group();
  head.position.set(0, 1.62, 0.92);
  body.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.54, 14, 12), woolMat);
  cranium.scale.set(0.95, 1.15, 0.96);
  head.add(cranium);

  const earGeo = new THREE.BoxGeometry(0.12, 0.42, 0.34);
  for (const s of [-1, 1] as const) {
    const ear = new THREE.Mesh(earGeo, darkWoolMat);
    ear.position.set(s * 0.54, 0.04, -0.05);
    ear.rotation.y = s * 0.35;
    head.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
    eye.position.set(s * 0.28, 0.08, 0.4);
    head.add(eye);

    const tuskCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.24, -0.24, 0.32),
      new THREE.Vector3(s * 0.46, -0.44, 0.88),
      new THREE.Vector3(s * 0.56, 0.06, 1.24),
      new THREE.Vector3(s * 0.42, 0.44, 1.12),
    ]);
    const tusk = new THREE.Mesh(new THREE.TubeGeometry(tuskCurve, 12, 0.085, 8, false), tuskMat);
    head.add(tusk);
  }

  // Swinging trunk
  const trunkPivot = new THREE.Group();
  trunkPivot.position.set(0, -0.18, 0.44);
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.42, 0.22),
    new THREE.Vector3(0, -0.86, 0.16),
    new THREE.Vector3(0, -1.04, 0.34),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 10, 0.13, 8, false), darkWoolMat);
  trunkPivot.add(trunk);
  head.add(trunkPivot);

  let phase = Math.random() * 6;
  return finalizeRig(root, 1.35, 0xffe6b8, 0.04, (moveSpeed, dt) => {
    const stride = Math.min(1, moveSpeed / 2.6);
    phase += dt * (3.0 + moveSpeed * 1.4);
    legs[0].rotation.x = Math.sin(phase) * 0.42 * stride;
    legs[3].rotation.x = Math.sin(phase) * 0.42 * stride;
    legs[1].rotation.x = -Math.sin(phase) * 0.42 * stride;
    legs[2].rotation.x = -Math.sin(phase) * 0.42 * stride;
    trunkPivot.rotation.x = Math.sin(phase * 1.1) * 0.22;
    body.position.y = Math.abs(Math.sin(phase)) * 0.07 * stride;
  });
}

/**
 * 6. FLOATING ICE-PRISM ELEMENTAL (acolyte) — Crystalline floating diamond core
 * orbited by razor crystal shards and a luminous glacial aurora ring.
 */
function buildIcePrismElementalRig(): CharacterRig {
  const root = new THREE.Group();
  const coreGroup = new THREE.Group();
  coreGroup.position.y = 1.38;
  root.add(coreGroup);

  const coreMat = makeCelMat(0x98f2ff, {
    emissive: 0x3ec8f2,
    emissiveIntensity: 0.9,
  });
  const deepIceMat = makeCelMat(0x286fa8, {
    emissive: 0x164470,
    emissiveIntensity: 0.45,
  });
  const eyeMat = makeCelMat(0xffffff, {
    emissive: 0xdcfaff,
    emissiveIntensity: 1.8,
  });

  // Tall octagonal central crystal
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), coreMat);
  crystal.scale.set(0.72, 1.62, 0.72);
  coreGroup.add(crystal);

  // Glowing elemental eye slit facing +Z
  const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), eyeMat);
  eye.scale.set(1.25, 0.55, 0.6);
  eye.position.set(0, 0.08, 0.28);
  coreGroup.add(eye);

  // Orbiting crystal shards
  const orbitRing = new THREE.Group();
  coreGroup.add(orbitRing);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), deepIceMat);
    shard.scale.set(0.65, 1.85, 0.65);
    shard.position.set(Math.cos(a) * 0.72, Math.sin(a * 2) * 0.14, Math.sin(a) * 0.72);
    orbitRing.add(shard);
  }

  // Glowing halo ring
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.032, 6, 20), coreMat);
  halo.rotation.x = Math.PI / 2;
  halo.userData.noOutline = true;
  coreGroup.add(halo);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x76e8ff,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.scale.set(1.6, 1.8, 1);
  coreGroup.add(glow);

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.65, 0x8ef5ff, 0.045, (_moveSpeed, dt, attackPulse = 0) => {
    phase += dt * 3.2;
    coreGroup.position.y = 1.38 + Math.sin(phase) * 0.18;
    orbitRing.rotation.y += dt * 1.9;
    orbitRing.rotation.z = Math.sin(phase * 0.7) * 0.22;
    crystal.scale.set(
      0.72 + attackPulse * 0.16,
      1.62 + attackPulse * 0.2,
      0.72 + attackPulse * 0.16,
    );
  });
}

/**
 * 7. ANCIENT FROST GIANT YMIR (warlord) — Towering Norse frost-giant boss with
 * jagged ice-crystal crown, thick white braided beard, fur-mantled armor, and colossal frost-greataxe.
 */
function buildFrostGiantYmirRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const frostSkin = makeCelMat(0x5d9ac7);
  const darkArmor = makeCelMat(0x223852);
  const furMat = makeCelMat(0xe8eff5);
  const beardMat = makeCelMat(0xf4f9ff);
  const iceBladeMat = makeCelMat(0x9cf4ff, {
    emissive: 0x4ad3ff,
    emissiveIntensity: 0.9,
  });
  const eyeMat = makeCelMat(0xffffff, {
    emissive: 0x80f2ff,
    emissiveIntensity: 1.8,
  });

  // Giant armored legs
  const legGeo = new THREE.CapsuleGeometry(0.24, 0.68, 4, 8);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.36, 0.95, 0);
  const ll = new THREE.Mesh(legGeo, darkArmor);
  ll.position.y = -0.45;
  leftLeg.add(ll);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.36, 0.95, 0);
  const rl = new THREE.Mesh(legGeo, darkArmor);
  rl.position.y = -0.45;
  rightLeg.add(rl);
  body.add(leftLeg, rightLeg);

  // Broad frost-giant chest + fur shoulder mantle
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.52, 1.25, 10), darkArmor);
  torso.position.y = 1.62;
  body.add(torso);

  const furMantle = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.22, 8, 16), furMat);
  furMantle.rotation.x = Math.PI / 2;
  furMantle.position.y = 2.18;
  body.add(furMantle);

  // Head + jagged ice crown + flowing braided beard
  const head = new THREE.Group();
  head.position.set(0, 2.58, 0.08);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), frostSkin);
  head.add(skull);

  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 7), beardMat);
  beard.rotation.x = Math.PI;
  beard.position.set(0, -0.34, 0.18);
  head.add(beard);

  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), eyeMat);
    eye.position.set(s * 0.12, 0.04, 0.3);
    head.add(eye);
  }

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, i % 2 === 0 ? 0.56 : 0.38, 5),
      iceBladeMat,
    );
    spike.position.set(Math.cos(a) * 0.26, 0.36, Math.sin(a) * 0.26);
    spike.rotation.z = -Math.cos(a) * 0.24;
    spike.rotation.x = Math.sin(a) * 0.24;
    head.add(spike);
  }

  // Left arm + frost buckler
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.88, 2.12, 0.06);
  const la = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.65, 4, 8), frostSkin);
  la.position.y = -0.38;
  leftArm.add(la);

  // Right arm wielding colossal frost-greataxe
  const rightArm = new THREE.Group();
  rightArm.position.set(0.88, 2.12, 0.06);
  const ra = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.65, 4, 8), frostSkin);
  ra.position.y = -0.38;
  const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.55, 8), darkArmor);
  haft.position.set(0.06, -0.25, 0.45);
  haft.rotation.x = Math.PI * 0.32;
  const axeBlade = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), iceBladeMat);
  axeBlade.scale.set(0.24, 1.35, 1.0);
  axeBlade.position.set(0.06, 0.34, 1.15);
  rightArm.add(ra, haft, axeBlade);
  body.add(leftArm, rightArm);

  let phase = 0;
  let slamAnim = 0;
  return finalizeRig(
    root,
    1.45,
    0x8ef2ff,
    0.04,
    (moveSpeed, dt) => {
      const stride = Math.min(1, moveSpeed / 2.6);
      phase += dt * (2.6 + moveSpeed * 1.25);
      slamAnim = Math.max(0, slamAnim - dt * 2.0);
      leftLeg.rotation.x = Math.sin(phase) * 0.48 * stride;
      rightLeg.rotation.x = -Math.sin(phase) * 0.48 * stride;
      leftArm.rotation.x = -Math.sin(phase) * 0.42 * stride;
      rightArm.rotation.x =
        Math.sin(phase) * 0.32 * stride - Math.sin(slamAnim * Math.PI) * 1.35;
      body.position.y = Math.abs(Math.sin(phase)) * 0.09 * stride;
    },
    () => {
      slamAnim = 1.0;
    },
  );
}

export function buildTundraEnemyRig(kind: EnemyKind): CharacterRig {
  switch (kind) {
    case 'raider':
      return buildFrostGoblinRig();
    case 'jackal':
      return buildSnowyOwlRig();
    case 'viper':
      return buildFrostCentipedeRig();
    case 'scorpion':
      return buildSnowYetiRig();
    case 'juggernaut':
      return buildWoollyMammothRig();
    case 'acolyte':
      return buildIcePrismElementalRig();
    case 'warlord':
      return buildFrostGiantYmirRig();
  }
}
