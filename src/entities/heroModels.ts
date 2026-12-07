import * as THREE from 'three';
import { PALETTE } from '../game/constants';
import { getContactShadowTexture, getGlowSpriteTexture } from '../game/textures';
import type { BiomeId } from '../game/types';
import {
  addCelOutline,
  applyCelFlash,
  collectCelFlashRecords,
  disposeCelObjectTree,
  enableCelShadows,
  makeCelMat,
} from './celMaterial';
import type { CharacterRig } from './models';

interface HeroThemeSpec {
  shawlColor: number;
  tunicColor: number;
  harnessColor: number;
  sashColor: number;
  pantsColor: number;
  bootColor: number;
  metalColor: number;
  accentGlow: number;
  furCollar: boolean;
  furColor: number;
  weaponKind: 'bow' | 'lance' | 'chakram' | 'spear' | 'staff';
  flashColor: number;
}

const HERO_THEMES: Record<Exclude<BiomeId, 'waterworld'>, HeroThemeSpec> = {
  desert: {
    shawlColor: 0xc92d34, // Concept 2B Crimson desert shawl
    tunicColor: 0xd9a87a, // Warm bronze-leather chest armor
    harnessColor: 0x5c3624,
    sashColor: 0x1e8c8e, // Concept 2B Turquoise-gold waist sash
    pantsColor: 0x4c4846,
    bootColor: 0x7a4c2d,
    metalColor: 0xf2c15a,
    accentGlow: 0xffd36b,
    furCollar: false,
    furColor: 0xffffff,
    weaponKind: 'bow',
    flashColor: PALETTE.player,
  },
  tundra: {
    shawlColor: 0x2b5e8f, // Concept 2B Tundra inset fur-mantled parka
    tunicColor: 0x3b6f9e,
    harnessColor: 0x4b3528,
    sashColor: 0x76d6f5,
    pantsColor: 0x2a3548,
    bootColor: 0x4c372a,
    metalColor: 0xdbeeff,
    accentGlow: 0x8ef2ff,
    furCollar: true,
    furColor: 0xe6d6c3,
    weaponKind: 'lance',
    flashColor: 0x7eeeff,
  },
  rainforest: {
    shawlColor: 0x287a52,
    tunicColor: 0x476b48,
    harnessColor: 0x543824,
    sashColor: 0xe6b84c,
    pantsColor: 0x354738,
    bootColor: 0x5e3e28,
    metalColor: 0xf0c45d,
    accentGlow: 0x62f5a8,
    furCollar: false,
    furColor: 0xffffff,
    weaponKind: 'chakram',
    flashColor: 0x46c992,
  },
  alpine: {
    shawlColor: 0x3478b8,
    tunicColor: 0xebe1cf,
    harnessColor: 0x6b472e,
    sashColor: 0xf4c862,
    pantsColor: 0x3d4959,
    bootColor: 0x66442c,
    metalColor: 0xf5cc6c,
    accentGlow: 0x8ce2ff,
    furCollar: true,
    furColor: 0xf4efe8,
    weaponKind: 'spear',
    flashColor: 0x6ec8ff,
  },
  volcanic: {
    shawlColor: 0x9c2420,
    tunicColor: 0x382a30,
    harnessColor: 0x24191e,
    sashColor: 0xff7733,
    pantsColor: 0x261d22,
    bootColor: 0x3a2824,
    metalColor: 0xff9a44,
    accentGlow: 0xff8033,
    furCollar: false,
    furColor: 0xffffff,
    weaponKind: 'staff',
    flashColor: 0xff6b3d,
  },
};

/**
 * Builds the expressive cel-shaded Hero Head (Concept 2B — Nomadic Warrior-Archer):
 * sculpted sunlit face, expressive eyes & determined brows, tousled windswept dark hair,
 * and either a golden brow band or Corsair Captain tricorn hat.
 */
export function buildConcept2BHeroHead(opts: {
  metalColor: number;
  tricornHat?: boolean;
  furHoodRim?: boolean;
  furColor?: number;
}): THREE.Group {
  const head = new THREE.Group();

  const skinMat = makeCelMat(0xdc9e72);
  const hairMat = makeCelMat(0x231922);
  const browMat = makeCelMat(0x1b1218);
  const eyeWhiteMat = makeCelMat(0xfff9ee, {
    emissive: 0xffe6bd,
    emissiveIntensity: 0.2,
  });
  const irisMat = makeCelMat(0x3a2114);
  const metalMat = makeCelMat(opts.metalColor, {
    emissive: opts.metalColor,
    emissiveIntensity: 0.25,
  });

  // Sculpted jawline & cranium
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), skinMat);
  cranium.scale.set(0.92, 1.04, 0.96);
  head.add(cranium);

  // Subtle nose bridge & chin taper
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.08, 6), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, -0.01, 0.215);
  head.add(nose);

  // Expressive eyes & angled heroic brows
  const eyeGeo = new THREE.SphereGeometry(0.036, 8, 8);
  const pupilGeo = new THREE.SphereGeometry(0.022, 8, 6);
  const browGeo = new THREE.BoxGeometry(0.085, 0.022, 0.03);
  for (const side of [-1, 1]) {
    const white = new THREE.Mesh(eyeGeo, eyeWhiteMat);
    white.scale.set(1.1, 0.85, 0.55);
    white.position.set(side * 0.072, 0.025, 0.188);
    const pupil = new THREE.Mesh(pupilGeo, irisMat);
    pupil.position.set(side * 0.072, 0.024, 0.206);
    const brow = new THREE.Mesh(browGeo, browMat);
    brow.position.set(side * 0.074, 0.078, 0.195);
    brow.rotation.z = side * -0.2;
    head.add(white, pupil, brow);
  }

  // Tousled windswept dark hair crown + swept locks (Concept 2B iconic silhouette!)
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.235, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat,
  );
  hairCap.position.set(0, 0.025, -0.025);
  hairCap.rotation.x = -0.22;
  head.add(hairCap);

  const lockSpecs: Array<[number, number, number, number, number, number]> = [
    [0, 0.16, -0.24, -0.75, 0, 1.15],
    [-0.14, 0.13, -0.2, -0.58, -0.38, 1.0],
    [0.14, 0.13, -0.2, -0.58, 0.38, 1.0],
    [-0.19, 0.04, -0.1, -0.25, -0.55, 0.85],
    [0.19, 0.04, -0.1, -0.25, 0.55, 0.85],
    [0.06, 0.17, 0.13, 0.72, 0.25, 0.62],
    [-0.08, 0.16, 0.12, 0.65, -0.3, 0.58],
  ];
  const lockGeo = new THREE.ConeGeometry(0.078, 0.32, 6);
  for (const [lx, ly, lz, rx, ry, sc] of lockSpecs) {
    const lock = new THREE.Mesh(lockGeo, hairMat);
    lock.position.set(lx, ly, lz);
    lock.rotation.set(rx, ry, 0);
    lock.scale.setScalar(sc);
    head.add(lock);
  }

  if (opts.tricornHat) {
    // Concept 2B Pirate Captain Tricorn Hat + Gold Trim + Plume!
    const hatMat = makeCelMat(0x1f2536);
    const plumeMat = makeCelMat(0xf2c15a, {
      emissive: 0xd98a22,
      emissiveIntensity: 0.25,
    });
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.23, 0.22, 10),
      hatMat,
    );
    crown.position.set(0, 0.2, -0.01);
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.36, 0.055, 3),
      hatMat,
    );
    brim.position.set(0, 0.14, 0.01);
    brim.rotation.y = Math.PI;
    const brimGold = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.022, 6, 18),
      metalMat,
    );
    brimGold.rotation.x = Math.PI / 2;
    brimGold.position.set(0, 0.16, 0.01);

    const plumeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.16, 0.22, 0.04),
      new THREE.Vector3(-0.28, 0.42, -0.06),
      new THREE.Vector3(-0.22, 0.38, -0.26),
    ]);
    const plume = new THREE.Mesh(
      new THREE.TubeGeometry(plumeCurve, 10, 0.048, 7, false),
      plumeMat,
    );
    head.add(crown, brim, brimGold, plume);
  } else {
    // Concept 2B Golden Forehead Brow Band + Sun Emblem
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.215, 0.024, 7, 22),
      metalMat,
    );
    band.rotation.x = Math.PI / 2 - 0.12;
    band.position.set(0, 0.11, -0.005);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), metalMat);
    gem.position.set(0, 0.115, 0.218);
    head.add(band, gem);
  }

  if (opts.furHoodRim) {
    const furMat = makeCelMat(opts.furColor ?? 0xe8d9c8);
    const furHood = new THREE.Mesh(
      new THREE.TorusGeometry(0.265, 0.072, 8, 20),
      furMat,
    );
    furHood.position.set(0, 0.02, -0.04);
    head.add(furHood);
  }

  return head;
}

/**
 * Builds the Concept 2B Cel-Shaded Nomadic Warrior-Archer hero customized cleanly
 * for Desert, Frozen Tundra, Dense Rainforest, Alpine Valley, or Volcanic Eruption.
 */
export function buildConcept2BHeroRig(
  biomeId: Exclude<BiomeId, 'waterworld'>,
): CharacterRig {
  const theme = HERO_THEMES[biomeId];
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const skinMat = makeCelMat(0xdc9e72);
  const shawlMat = makeCelMat(theme.shawlColor, { side: THREE.DoubleSide });
  const tunicMat = makeCelMat(theme.tunicColor);
  const harnessMat = makeCelMat(theme.harnessColor);
  const sashMat = makeCelMat(theme.sashColor, { side: THREE.DoubleSide });
  const pantsMat = makeCelMat(theme.pantsColor);
  const bootMat = makeCelMat(theme.bootColor);
  const metalMat = makeCelMat(theme.metalColor, {
    emissive: theme.metalColor,
    emissiveIntensity: 0.22,
  });
  const glowWeaponMat = makeCelMat(0xfff5d6, {
    emissive: theme.accentGlow,
    emissiveIntensity: 1.15,
  });

  // 1. Athletic Legs & Greave Boots
  const legGeo = new THREE.CapsuleGeometry(0.092, 0.36, 5, 10);
  const bootGeo = new THREE.CylinderGeometry(0.105, 0.095, 0.3, 10);
  const cuffGeo = new THREE.TorusGeometry(0.11, 0.022, 6, 14);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.15, 0.68, 0);
  const leftThigh = new THREE.Mesh(legGeo, pantsMat);
  leftThigh.position.y = -0.2;
  const leftBoot = new THREE.Mesh(bootGeo, bootMat);
  leftBoot.position.y = -0.5;
  const leftCuff = new THREE.Mesh(cuffGeo, metalMat);
  leftCuff.rotation.x = Math.PI / 2;
  leftCuff.position.y = -0.36;
  leftLegPivot.add(leftThigh, leftBoot, leftCuff);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.15, 0.68, 0);
  const rightThigh = new THREE.Mesh(legGeo, pantsMat);
  rightThigh.position.y = -0.2;
  const rightBoot = new THREE.Mesh(bootGeo, bootMat);
  rightBoot.position.y = -0.5;
  const rightCuff = leftCuff.clone();
  rightLegPivot.add(rightThigh, rightBoot, rightCuff);
  bodyPivot.add(leftLegPivot, rightLegPivot);

  // Pelvis & Concept 2B Turquoise-Gold Layered Waist Sash + Tassets
  const hipBelt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.27, 0.22, 12),
    sashMat,
  );
  hipBelt.position.y = 0.78;
  bodyPivot.add(hipBelt);

  const frontTabard = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.44, 0.06),
    sashMat,
  );
  frontTabard.position.set(0, 0.56, 0.2);
  frontTabard.rotation.x = -0.1;
  const backTabard = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.44, 0.06),
    shawlMat,
  );
  backTabard.position.set(0, 0.56, -0.2);
  backTabard.rotation.x = 0.14;
  bodyPivot.add(frontTabard, backTabard);

  // 2. Independent Upper-Body Aim Pivot (twists cleanly toward locked enemies!)
  const upperTorso = new THREE.Group();
  upperTorso.position.set(0, 0.88, 0);
  bodyPivot.add(upperTorso);

  // Sculpted athletic chest + crossed leather harness straps
  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.29, 0.21, 0.52, 12),
    tunicMat,
  );
  chest.position.y = 0.26;
  upperTorso.add(chest);

  const strapGeo = new THREE.BoxGeometry(0.46, 0.065, 0.34);
  const strapA = new THREE.Mesh(strapGeo, harnessMat);
  strapA.position.y = 0.28;
  strapA.rotation.z = 0.55;
  const strapB = strapA.clone();
  strapB.rotation.z = -0.55;
  upperTorso.add(strapA, strapB);

  // Concept 2B Draped Crimson Shoulder Shawl (or Fur-Mantled Collar in Tundra/Alpine!)
  const shawlPts = [
    new THREE.Vector2(0.44, 0.3),
    new THREE.Vector2(0.39, 0.44),
    new THREE.Vector2(0.26, 0.54),
    new THREE.Vector2(0.17, 0.57),
  ];
  const shawl = new THREE.Mesh(new THREE.LatheGeometry(shawlPts, 16), shawlMat);
  upperTorso.add(shawl);

  if (theme.furCollar) {
    const furMat = makeCelMat(theme.furColor);
    const furMantle = new THREE.Mesh(
      new THREE.TorusGeometry(0.33, 0.095, 8, 18),
      furMat,
    );
    furMantle.rotation.x = Math.PI / 2;
    furMantle.position.y = 0.48;
    upperTorso.add(furMantle);
  }

  // Quiver on back (for Desert/Rainforest/Alpine)
  if (theme.weaponKind === 'bow' || theme.weaponKind === 'spear') {
    const quiver = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.065, 0.48, 8),
      harnessMat,
    );
    quiver.position.set(0.16, 0.38, -0.25);
    quiver.rotation.z = -0.35;
    quiver.rotation.x = 0.16;
    upperTorso.add(quiver);
  }

  // 3. Expressive Concept 2B Head
  const head = buildConcept2BHeroHead({
    metalColor: theme.metalColor,
    furHoodRim: theme.furCollar,
    furColor: theme.furColor,
  });
  head.position.set(0, 0.73, 0.02);
  upperTorso.add(head);

  // 4. Arms with Gilded Forearm Bracers + Biome Signature Weapon
  const upperArmGeo = new THREE.CapsuleGeometry(0.072, 0.24, 4, 8);
  const bracerGeo = new THREE.CylinderGeometry(0.082, 0.072, 0.22, 8);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.34, 0.44, 0.04);
  const leftUpper = new THREE.Mesh(upperArmGeo, skinMat);
  leftUpper.rotation.x = Math.PI * 0.48;
  leftUpper.position.set(0.02, -0.02, 0.16);
  const leftBracer = new THREE.Mesh(bracerGeo, metalMat);
  leftBracer.rotation.x = Math.PI * 0.48;
  leftBracer.position.set(0.06, -0.03, 0.36);
  leftArm.add(leftUpper, leftBracer);

  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0.14, -0.02, 0.56);
  if (theme.weaponKind === 'bow') {
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.66, -0.24),
      new THREE.Vector3(0, 0.38, 0.08),
      new THREE.Vector3(0, 0, 0.18),
      new THREE.Vector3(0, -0.38, 0.08),
      new THREE.Vector3(0, -0.66, -0.24),
    ]);
    const bowArc = new THREE.Mesh(
      new THREE.TubeGeometry(bowCurve, 18, 0.038, 8, false),
      glowWeaponMat,
    );
    const stringMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 1.3, 6),
      glowWeaponMat,
    );
    stringMesh.position.z = -0.22;
    const sunCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075, 0),
      glowWeaponMat,
    );
    sunCore.position.z = 0.18;
    weaponGroup.add(bowArc, stringMesh, sunCore);
  } else if (theme.weaponKind === 'lance' || theme.weaponKind === 'spear') {
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.036, 1.75, 8),
      metalMat,
    );
    shaft.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.44, 6),
      glowWeaponMat,
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.96;
    weaponGroup.add(shaft, tip);
  } else if (theme.weaponKind === 'chakram') {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.055, 8, 18),
      glowWeaponMat,
    );
    ring.rotation.x = Math.PI / 2;
    const hub = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.1, 0),
      metalMat,
    );
    weaponGroup.add(ring, hub);
  } else {
    // Volcanic Magma Forge Staff
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.044, 1.85, 8),
      harnessMat,
    );
    shaft.rotation.x = Math.PI * 0.42;
    const crownRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.038, 8, 16),
      metalMat,
    );
    crownRing.position.set(0, 0.24, 0.86);
    const magmaOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.13, 0),
      glowWeaponMat,
    );
    magmaOrb.position.set(0, 0.24, 0.86);
    weaponGroup.add(shaft, crownRing, magmaOrb);
  }

  const weaponGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: theme.accentGlow,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  weaponGlow.scale.set(1.15, 1.15, 1);
  weaponGroup.add(weaponGlow);
  leftArm.add(weaponGroup);
  upperTorso.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 0.44, 0.04);
  const rightUpper = new THREE.Mesh(upperArmGeo, skinMat);
  rightUpper.rotation.x = Math.PI * 0.42;
  rightUpper.position.set(-0.04, -0.03, 0.14);
  const rightBracer = new THREE.Mesh(bracerGeo, metalMat);
  rightBracer.rotation.x = Math.PI * 0.42;
  rightBracer.position.set(-0.08, -0.04, 0.3);
  rightArm.add(rightUpper, rightBracer);
  upperTorso.add(rightArm);

  // 5. Concept 2B Flowing Shoulder Cape / Shawl Tail + Trailing Waist Ribbon
  const capeRoot = new THREE.Group();
  capeRoot.position.set(0, 0.46, -0.24);
  upperTorso.add(capeRoot);

  const capeSegments: THREE.Group[] = [];
  let capeParent: THREE.Object3D = capeRoot;
  for (let i = 0; i < 6; i++) {
    const segPivot = new THREE.Group();
    if (i > 0) segPivot.position.set(0, -0.03, -0.2);
    const width = 0.42 - i * 0.035;
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.025, 0.22),
      i === 5 ? metalMat : shawlMat,
    );
    seg.position.set(0, 0, -0.1);
    segPivot.add(seg);
    capeParent.add(segPivot);
    capeSegments.push(segPivot);
    capeParent = segPivot;
  }

  // Contact shadow & crisp cel-shaded dark ink outlines!
  const shadowGeo = new THREE.PlaneGeometry(1.75, 1.75);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.028;
  shadow.userData.noShadow = true;
  shadow.userData.noOutline = true;
  root.add(shadow);

  addCelOutline(root, 0.048, 0x1a111f);
  enableCelShadows(root);
  const flashRecords = collectCelFlashRecords(root);

  let phase = 0;
  let capePhase = 0;
  let aimYawOffset = 0;
  let shootAnim = 0;

  return {
    root,
    setAimYawOffset(deltaYaw: number) {
      aimYawOffset = THREE.MathUtils.clamp(deltaYaw, -1.65, 1.65);
    },
    triggerAttack() {
      shootAnim = 1.0;
    },
    updateAnim(moveSpeed, dt, attackPulse = 0) {
      const speedNorm = Math.min(1, moveSpeed / 6.5);
      phase += dt * (3.4 + moveSpeed * 1.6);
      capePhase += dt * (4.4 + moveSpeed * 1.3);
      shootAnim = Math.max(0, shootAnim - dt * 5.2);
      const firePulse = Math.max(attackPulse, shootAnim);

      const swing = Math.sin(phase) * 0.74 * speedNorm;
      leftLegPivot.rotation.x = swing;
      rightLegPivot.rotation.x = -swing;
      bodyPivot.position.y = Math.abs(Math.sin(phase)) * 0.09 * speedNorm;

      upperTorso.rotation.y +=
        (aimYawOffset - upperTorso.rotation.y) * Math.min(1, dt * 18);

      rightArm.position.z = 0.04 - firePulse * 0.22;
      weaponGroup.scale.setScalar(1 + firePulse * 0.16);
      if (theme.weaponKind === 'chakram') {
        weaponGroup.rotation.y += dt * (8 + firePulse * 14);
      }

      for (let i = 0; i < capeSegments.length; i++) {
        const seg = capeSegments[i];
        const lift = i === 0 ? 0.14 + speedNorm * 0.34 : 0.02;
        seg.rotation.x =
          lift + Math.sin(capePhase - i * 0.6) * (0.08 + speedNorm * 0.12);
        seg.rotation.y =
          Math.cos(capePhase * 0.85 - i * 0.5) * (0.07 + speedNorm * 0.12);
      }
    },
    setHitFlash(active) {
      applyCelFlash(flashRecords, active, theme.flashColor);
    },
    dispose() {
      disposeCelObjectTree(root);
    },
  };
}
