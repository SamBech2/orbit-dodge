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
    opacity: 0.68,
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
  addCelOutline(root, outlineThickness, 0x1c0b12);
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
 * 1. CACKLING FIRE IMP (raider) — Agile crimson devil-imp with swept obsidian horns,
 * glowing ember belly, barbed tail, and blazing volcanic trident.
 */
function buildFireImpRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = makeCelMat(0xd43528);
  const hornMat = makeCelMat(0x2a1d24);
  const emberMat = makeCelMat(0xffae33, {
    emissive: 0xff6a14,
    emissiveIntensity: 1.35,
  });
  const eyeMat = makeCelMat(0xfff48c, {
    emissive: 0xffd226,
    emissiveIntensity: 1.7,
  });

  // Agile imp legs
  const legGeo = new THREE.CapsuleGeometry(0.075, 0.26, 4, 8);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.14, 0.36, 0);
  const ll = new THREE.Mesh(legGeo, skinMat);
  ll.position.y = -0.18;
  leftLeg.add(ll);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.14, 0.36, 0);
  const rl = new THREE.Mesh(legGeo, skinMat);
  rl.position.y = -0.18;
  rightLeg.add(rl);
  body.add(leftLeg, rightLeg);

  // Wiry torso + glowing molten core belly
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skinMat);
  torso.scale.set(0.95, 1.15, 0.9);
  torso.position.set(0, 0.66, 0.04);
  body.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), emberMat);
  belly.position.set(0, 0.62, 0.16);
  body.add(belly);

  // Devilish horned head
  const head = new THREE.Group();
  head.position.set(0, 1.04, 0.1);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), skinMat);
  head.add(skull);

  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeMat);
    eye.position.set(s * 0.085, 0.04, 0.19);
    head.add(eye);

    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 6), hornMat);
    horn.position.set(s * 0.16, 0.24, -0.02);
    horn.rotation.z = -s * 0.38;
    horn.rotation.x = -0.25;
    head.add(horn);
  }

  // Barbed devil tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.52, -0.18);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.08, -0.26),
    new THREE.Vector3(0, 0.34, -0.38),
  ]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 8, 0.036, 6, false), skinMat);
  const spade = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), emberMat);
  spade.position.set(0, 0.38, -0.4);
  tailPivot.add(tail, spade);
  body.add(tailPivot);

  // Arms + fiery pitchfork trident
  const armGeo = new THREE.CapsuleGeometry(0.065, 0.28, 4, 6);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.26, 0.78, 0.04);
  const la = new THREE.Mesh(armGeo, skinMat);
  la.position.y = -0.16;
  leftArm.add(la);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.26, 0.78, 0.04);
  const ra = new THREE.Mesh(armGeo, skinMat);
  ra.position.y = -0.14;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 6), hornMat);
  shaft.position.set(0.04, -0.12, 0.32);
  shaft.rotation.x = Math.PI * 0.45;
  const prong = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 5), emberMat);
  prong.position.set(0.04, -0.05, 0.84);
  prong.rotation.x = Math.PI * 0.45;
  rightArm.add(ra, shaft, prong);
  body.add(leftArm, rightArm);

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.55, 0xff8833, 0.05, (moveSpeed, dt) => {
    const stride = Math.min(1, moveSpeed / 4.2);
    phase += dt * (5.6 + moveSpeed * 2.2);
    leftLeg.rotation.x = Math.sin(phase) * 0.85 * stride;
    rightLeg.rotation.x = -Math.sin(phase) * 0.85 * stride;
    rightArm.rotation.x = -0.25 + Math.sin(phase) * 0.65 * stride;
    tailPivot.rotation.y = Math.sin(phase * 1.2) * 0.45;
    body.position.y = Math.abs(Math.sin(phase)) * 0.16 * stride;
  });
}

/**
 * 2. BOUNCING LAVA-SLIME (jackal) — Squishy glowing molten magma blob
 * with floating charred basalt crust chunks and bright expressive eyes!
 */
function buildLavaSlimeRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const magmaMat = makeCelMat(0xff6b1a, {
    emissive: 0xff4500,
    emissiveIntensity: 0.95,
  });
  const basaltMat = makeCelMat(0x2e2329);
  const eyeMat = makeCelMat(0xfff6a6, {
    emissive: 0xffe44d,
    emissiveIntensity: 1.8,
  });

  // Squishy dome blob
  const blob = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 12), magmaMat);
  blob.scale.set(1.12, 0.84, 1.12);
  blob.position.y = 0.38;
  body.add(blob);

  // Floating volcanic crust chunks embedded in dome
  for (const [x, y, z, r] of [
    [-0.24, 0.66, -0.1, 0.16],
    [0.26, 0.62, -0.18, 0.14],
    [0, 0.72, -0.28, 0.18],
    [0.14, 0.74, 0.06, 0.12],
  ] as [number, number, number, number][]) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), basaltMat);
    rock.position.set(x, y, z);
    body.add(rock);
  }

  // Expressive glowing eyes facing +Z
  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyeMat);
    eye.position.set(s * 0.16, 0.46, 0.44);
    body.add(eye);
  }

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.68, 0xffaa33, 0.048, (moveSpeed, dt) => {
    phase += dt * (5.2 + moveSpeed * 1.6);
    const bounce = Math.max(0, Math.sin(phase));
    body.position.y = bounce * 0.46;
    const stretch = 1 + bounce * 0.28 - (1 - bounce) * 0.14;
    const squash = 1 / Math.sqrt(stretch);
    body.scale.set(squash, stretch, squash);
  });
}

/**
 * 3. MAGMA SALAMANDER (viper) — Low charcoal-scaled volcanic fire-lizard with
 * glowing magma dorsal crest, four scurrying claws, and flame-tipped whipping tail!
 */
function buildMagmaSalamanderRig(): CharacterRig {
  const root = new THREE.Group();
  const scaleMat = makeCelMat(0x36242b);
  const lavaMat = makeCelMat(0xff7722, {
    emissive: 0xff4800,
    emissiveIntensity: 1.1,
  });
  const eyeMat = makeCelMat(0xfff078, {
    emissive: 0xffcc22,
    emissiveIntensity: 1.7,
  });

  const segments: THREE.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Group();
    const r = i === 0 ? 0.26 : 0.24 * (1 - i * 0.11);
    seg.position.set(0, 0.3, 0.65 - i * 0.36);

    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), scaleMat);
    mesh.scale.set(1.12, 0.72, 1.28);
    seg.add(mesh);

    // Molten dorsal fin spike
    const fin = new THREE.Mesh(new THREE.ConeGeometry(r * 0.36, r * 1.15, 5), lavaMat);
    fin.position.y = r * 0.72;
    fin.rotation.x = -0.35;
    seg.add(fin);

    if (i === 0) {
      for (const s of [-1, 1] as const) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), eyeMat);
        eye.position.set(s * 0.15, 0.08, 0.22);
        seg.add(eye);
      }
    }
    if (i === 1 || i === 3) {
      for (const s of [-1, 1] as const) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.26, 4, 6), scaleMat);
        leg.position.set(s * (r + 0.16), -0.06, 0);
        leg.rotation.z = s * 1.05;
        seg.add(leg);
      }
    }

    root.add(seg);
    segments.push(seg);
  }

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.8, 0xff8833, 0.045, (moveSpeed, dt) => {
    phase += dt * (6.2 + moveSpeed * 2.1);
    for (let i = 0; i < segments.length; i++) {
      segments[i].position.x = Math.sin(phase - i * 0.75) * (0.14 + i * 0.03);
      segments[i].rotation.y = Math.cos(phase - i * 0.75) * 0.35;
    }
  });
}

/**
 * 4. OBSIDIAN RHINOCEROS-BEETLE (scorpion) — Heavily armored glossy volcanic
 * scarab tank with a colossal curved flaming rhino horn and molten wing seams!
 */
function buildObsidianBeetleRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const shellMat = makeCelMat(0x281e2c);
  const lavaSeamMat = makeCelMat(0xff6f22, {
    emissive: 0xff4400,
    emissiveIntensity: 1.2,
  });
  const eyeMat = makeCelMat(0xffe45e, {
    emissive: 0xffb81c,
    emissiveIntensity: 1.6,
  });

  // Domed armored carapace + glowing wing-split seam
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.58, 14, 10), shellMat);
  shell.scale.set(1.1, 0.78, 1.32);
  shell.position.set(0, 0.62, -0.1);
  body.add(shell);

  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 1.25), lavaSeamMat);
  seam.position.set(0, 0.82, -0.14);
  body.add(seam);

  // Armored beetle head + colossal curved flaming horn
  const head = new THREE.Group();
  head.position.set(0, 0.56, 0.64);
  body.add(head);

  const shield = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), shellMat);
  shield.scale.set(1.1, 0.8, 0.9);
  head.add(shield);

  const hornCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0.22),
    new THREE.Vector3(0, 0.14, 0.64),
    new THREE.Vector3(0, 0.62, 0.78),
  ]);
  const horn = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 10, 0.09, 6, false), lavaSeamMat);
  head.add(horn);

  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), eyeMat);
    eye.position.set(s * 0.24, 0.04, 0.18);
    head.add(eye);
  }

  // 6 sturdy insect legs
  const legs: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const zOff = 0.34 - i * 0.42;
    for (const s of [-1, 1] as const) {
      const lp = new THREE.Group();
      lp.position.set(s * 0.54, 0.48, zOff);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.45, 4, 6), shellMat);
      leg.position.set(s * 0.22, -0.18, 0);
      leg.rotation.z = s * 0.65;
      lp.add(leg);
      body.add(lp);
      legs.push(lp);
    }
  }

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.98, 0xff8833, 0.045, (moveSpeed, dt) => {
    const stride = Math.min(1, moveSpeed / 3.4);
    phase += dt * (5.6 + moveSpeed * 2.0);
    for (let i = 0; i < legs.length; i++) {
      const alt = i % 2 === 0 ? 0 : Math.PI;
      legs[i].rotation.y = Math.sin(phase + alt) * 0.34 * stride;
    }
    head.rotation.x = -0.1 + Math.sin(phase * 0.6) * 0.12;
  });
}

/**
 * 5. MOLTEN MAGMA GOLEM (juggernaut) — Colossal volcanic titan built from cracked
 * basalt boulders fused around a blinding white-hot molten magma furnace core!
 */
function buildMoltenMagmaGolemRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const basaltMat = makeCelMat(0x2a2026);
  const lavaCoreMat = makeCelMat(0xff8c24, {
    emissive: 0xff5500,
    emissiveIntensity: 1.5,
  });

  // Glowing molten furnace core visible between floating basalt armor plates
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.64, 1), lavaCoreMat);
  core.position.set(0, 1.5, 0);
  body.add(core);

  // Heavy cracked basalt shoulder & chest boulders
  for (const [x, y, z, r] of [
    [-0.58, 1.94, 0.06, 0.44],
    [0.58, 1.94, 0.06, 0.44],
    [0, 1.65, -0.32, 0.48],
    [0, 1.15, 0.24, 0.38],
  ] as [number, number, number, number][]) {
    const plate = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), basaltMat);
    plate.position.set(x, y, z);
    body.add(plate);
  }

  // Craggy horned golem head
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), basaltMat);
  head.position.set(0, 2.22, 0.28);
  body.add(head);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.14), lavaCoreMat);
  visor.position.set(0, 2.24, 0.56);
  body.add(visor);

  // Stomping pillar legs
  const legGeo = new THREE.CylinderGeometry(0.24, 0.3, 0.92, 7);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.42, 0.78, 0);
  const ll = new THREE.Mesh(legGeo, basaltMat);
  ll.position.y = -0.34;
  leftLeg.add(ll);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.42, 0.78, 0);
  const rl = new THREE.Mesh(legGeo, basaltMat);
  rl.position.y = -0.34;
  rightLeg.add(rl);
  body.add(leftLeg, rightLeg);

  // Giant lava-veined slam fists
  const buildFistArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.92, 1.82, 0.08);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.72, 7), basaltMat);
    upper.position.y = -0.36;
    const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), basaltMat);
    fist.position.set(side * 0.08, -0.88, 0.16);
    const knuckleGlow = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), lavaCoreMat);
    knuckleGlow.position.set(side * 0.08, -0.94, 0.34);
    arm.add(upper, fist, knuckleGlow);
    return arm;
  };
  const leftArm = buildFistArm(-1);
  const rightArm = buildFistArm(1);
  body.add(leftArm, rightArm);

  let phase = Math.random() * 6;
  return finalizeRig(root, 1.32, 0xffaa33, 0.04, (moveSpeed, dt) => {
    const stride = Math.min(1, moveSpeed / 2.4);
    phase += dt * (2.6 + moveSpeed * 1.25);
    leftLeg.rotation.x = Math.sin(phase) * 0.45 * stride;
    rightLeg.rotation.x = -Math.sin(phase) * 0.45 * stride;
    leftArm.rotation.x = -Math.sin(phase) * 0.55 * stride;
    rightArm.rotation.x = Math.sin(phase) * 0.55 * stride;
    core.scale.setScalar(1 + Math.sin(phase * 2.1) * 0.08);
    body.position.y = Math.abs(Math.sin(phase)) * 0.08 * stride;
  });
}

/**
 * 6. FLOATING EMBER-EYE BEHOLDER (acolyte) — Levitating volcanic basalt sphere
 * with a gigantic blazing central eye and 5 writhing flame-tipped eyestalks!
 */
function buildEmberEyeBeholderRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.4;
  root.add(body);

  const shellMat = makeCelMat(0x3a232b);
  const irisMat = makeCelMat(0xffae22, {
    emissive: 0xff6600,
    emissiveIntensity: 1.6,
  });
  const pupilMat = makeCelMat(0x160a10);

  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 12), shellMat);
  body.add(orb);

  // Huge blazing central eye facing +Z
  const iris = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), irisMat);
  iris.scale.set(1.0, 1.0, 0.45);
  iris.position.set(0, 0.04, 0.38);
  const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.1), pupilMat);
  pupil.position.set(0, 0.04, 0.48);
  body.add(iris, pupil);

  // 5 writhing eyestalks crowning the beholder
  const stalks: THREE.Group[] = [];
  for (let i = 0; i < 5; i++) {
    const a = -1.1 + (i / 4) * 2.2;
    const stalk = new THREE.Group();
    stalk.position.set(Math.sin(a) * 0.36, 0.34, Math.cos(a) * 0.14 - 0.08);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.46, 6), shellMat);
    stem.position.y = 0.22;
    const tipEye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), irisMat);
    tipEye.position.y = 0.48;
    stalk.add(stem, tipEye);
    stalk.rotation.z = -Math.sin(a) * 0.55;
    body.add(stalk);
    stalks.push(stalk);
  }

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.68, 0xff8833, 0.045, (_moveSpeed, dt, attackPulse = 0) => {
    phase += dt * 3.4;
    body.position.y = 1.4 + Math.sin(phase) * 0.18;
    iris.scale.set(1 + attackPulse * 0.25, 1 + attackPulse * 0.25, 0.45);
    for (let i = 0; i < stalks.length; i++) {
      stalks[i].rotation.x = Math.sin(phase * 1.4 + i * 1.2) * 0.28;
    }
  });
}

/**
 * 7. INFERNO MAGMA DRAGON (warlord) — Colossal horned volcanic dragon boss with
 * jagged obsidian-and-lava bat wings, glowing furnace chest, horned skull, and spiked tail!
 */
function buildInfernoDragonRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.72;
  root.add(body);

  const obsidianMat = makeCelMat(0x281b24);
  const crimsonScale = makeCelMat(0xb82822);
  const magmaMat = makeCelMat(0xff9224, {
    emissive: 0xff5200,
    emissiveIntensity: 1.5,
  });

  // Massive draconic body + glowing furnace chest
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.54, 1.35, 8, 12), obsidianMat);
  torso.rotation.x = Math.PI * 0.42;
  body.add(torso);

  const furnace = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), magmaMat);
  furnace.scale.set(0.92, 0.8, 1.25);
  furnace.position.set(0, -0.18, 0.28);
  body.add(furnace);

  // Horned dragon head + blazing jaws
  const head = new THREE.Group();
  head.position.set(0, 0.48, 1.12);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.84), crimsonScale);
  skull.position.z = 0.22;
  head.add(skull);

  const jawGlow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.62), magmaMat);
  jawGlow.position.set(0, -0.16, 0.3);
  head.add(jawGlow);

  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), magmaMat);
    eye.position.set(s * 0.24, 0.12, 0.36);
    head.add(eye);

    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.2, 0.2, -0.05),
      new THREE.Vector3(s * 0.42, 0.56, -0.35),
      new THREE.Vector3(s * 0.36, 0.72, -0.78),
    ]);
    const horn = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 8, 0.085, 6, false), obsidianMat);
    head.add(horn);
  }

  // Gigantic jagged obsidian & lava-membrane dragon wings
  const buildWing = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.5, 0.3, 0.16);
    const spar = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.18), obsidianMat);
    spar.position.set(side * 0.88, 0.12, 0.22);
    const membrane = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, 0.92), crimsonScale);
    membrane.position.set(side * 0.86, 0.06, -0.2);
    const outerMem = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.07, 0.68), magmaMat);
    outerMem.position.set(side * 1.98, 0.1, -0.36);
    outerMem.rotation.y = -side * 0.26;
    pivot.add(spar, membrane, outerMem);
    return pivot;
  };
  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);
  body.add(leftWing, rightWing);

  // Spiked undulating volcanic tail
  const tailSegments: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const ts = new THREE.Group();
    ts.position.set(0, -0.18 - i * 0.08, -0.88 - i * 0.48);
    const seg = new THREE.Mesh(new THREE.SphereGeometry(0.34 - i * 0.06, 8, 8), obsidianMat);
    seg.scale.set(1.0, 0.85, 1.45);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.36, 5), magmaMat);
    spike.position.y = 0.28;
    ts.add(seg, spike);
    body.add(ts);
    tailSegments.push(ts);
  }

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xff7722,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.scale.set(2.6, 2.6, 1);
  head.add(glow);

  let phase = 0;
  let roarAnim = 0;
  return finalizeRig(
    root,
    1.6,
    0xff9933,
    0.04,
    (_moveSpeed, dt) => {
      phase += dt * 3.8;
      roarAnim = Math.max(0, roarAnim - dt * 1.8);
      const flap = Math.sin(phase) * 0.52 + roarAnim * 0.34;
      leftWing.rotation.z = flap;
      rightWing.rotation.z = -flap;
      body.position.y = 1.72 + Math.cos(phase) * 0.22;
      head.rotation.x = -roarAnim * 0.42;
      for (let i = 0; i < tailSegments.length; i++) {
        tailSegments[i].position.x = Math.sin(phase - i * 0.72) * (0.16 + i * 0.08);
      }
    },
    () => {
      roarAnim = 1.0;
    },
  );
}

export function buildVolcanicEnemyRig(kind: EnemyKind): CharacterRig {
  switch (kind) {
    case 'raider':
      return buildFireImpRig();
    case 'jackal':
      return buildLavaSlimeRig();
    case 'viper':
      return buildMagmaSalamanderRig();
    case 'scorpion':
      return buildObsidianBeetleRig();
    case 'juggernaut':
      return buildMoltenMagmaGolemRig();
    case 'acolyte':
      return buildEmberEyeBeholderRig();
    case 'warlord':
      return buildInfernoDragonRig();
  }
}
