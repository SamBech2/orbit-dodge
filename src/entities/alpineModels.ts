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
  addCelOutline(root, outlineThickness, 0x1a2230);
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
 * 1. WINGED STONE GARGOYLE (raider) — Crouched granite sentinel with swept
 * bat-wings, twin curved stone horns, clawed hands, and glowing sky-blue eyes.
 */
function buildStoneGargoyleRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.25;
  root.add(body);

  const stoneMat = makeCelMat(0x7d8a96);
  const darkStone = makeCelMat(0x525d69);
  const mossTrim = makeCelMat(0x5c8c58);
  const eyeMat = makeCelMat(0x66e6ff, {
    emissive: 0x33ccff,
    emissiveIntensity: 1.7,
  });

  // Crouched stone torso
  const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), stoneMat);
  torso.scale.set(1.05, 1.15, 0.92);
  torso.position.set(0, 0.72, 0.06);
  body.add(torso);

  const mossShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), mossTrim);
  mossShoulder.scale.set(1.2, 0.45, 0.85);
  mossShoulder.position.set(0, 1.0, -0.02);
  body.add(mossShoulder);

  // Horned gargoyle head
  const head = new THREE.Group();
  head.position.set(0, 1.12, 0.2);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), stoneMat);
  head.add(skull);

  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeMat);
    eye.position.set(s * 0.085, 0.04, 0.19);
    head.add(eye);

    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 5), darkStone);
    horn.position.set(s * 0.16, 0.2, -0.02);
    horn.rotation.z = -s * 0.42;
    horn.rotation.x = -0.35;
    head.add(horn);
  }

  // Bat-like sculpted stone wings
  const buildWing = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.25, 0.92, -0.14);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.07), darkStone);
    blade.position.set(side * 0.34, 0.12, -0.06);
    blade.rotation.y = -side * 0.35;
    blade.rotation.z = side * 0.28;
    pivot.add(blade);
    return pivot;
  };
  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);
  body.add(leftWing, rightWing);

  // Clawed arms & crouched legs
  const legGeo = new THREE.CapsuleGeometry(0.09, 0.28, 4, 6);
  const leftLeg = new THREE.Mesh(legGeo, darkStone);
  leftLeg.position.set(-0.18, 0.32, -0.04);
  const rightLeg = new THREE.Mesh(legGeo, darkStone);
  rightLeg.position.set(0.18, 0.32, -0.04);
  body.add(leftLeg, rightLeg);

  const armGeo = new THREE.CapsuleGeometry(0.08, 0.34, 4, 6);
  const leftArm = new THREE.Mesh(armGeo, stoneMat);
  leftArm.position.set(-0.34, 0.72, 0.22);
  leftArm.rotation.x = -0.85;
  const rightArm = new THREE.Mesh(armGeo, stoneMat);
  rightArm.position.set(0.34, 0.72, 0.22);
  rightArm.rotation.x = -0.85;
  body.add(leftArm, rightArm);

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.62, 0x8ee8ff, 0.048, (moveSpeed, dt) => {
    phase += dt * (6.2 + moveSpeed * 1.4);
    const flap = Math.sin(phase) * 0.55;
    leftWing.rotation.y = flap;
    rightWing.rotation.y = -flap;
    body.position.y = 0.36 + Math.cos(phase) * 0.16;
  });
}

/**
 * 2. GOLDEN MOUNTAIN EAGLE (jackal) — Fast swooping golden-brown alpine eagle
 * with crisp white crown plumage, huge sweeping wings, and hooked yellow beak.
 */
function buildGoldenEagleRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.15;
  root.add(body);

  const brownPlume = makeCelMat(0x7c4f2b);
  const goldPlume = makeCelMat(0xd9a243);
  const whiteCrown = makeCelMat(0xf5f2ea);
  const beakMat = makeCelMat(0xffc933);
  const eyeMat = makeCelMat(0xfff078, {
    emissive: 0xffc824,
    emissiveIntensity: 1.5,
  });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), brownPlume);
  torso.scale.set(0.88, 0.84, 1.55);
  body.add(torso);

  // White eagle head + golden nape + hooked yellow beak
  const head = new THREE.Group();
  head.position.set(0, 0.12, 0.46);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), whiteCrown);
  skull.scale.set(0.92, 0.92, 1.15);
  head.add(skull);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 6), beakMat);
  beak.rotation.x = Math.PI * 0.55;
  beak.position.set(0, -0.04, 0.26);
  head.add(beak);

  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), eyeMat);
    eye.position.set(s * 0.11, 0.05, 0.16);
    head.add(eye);
  }

  // Broad soaring eagle wings with gold tips
  const buildWing = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.24, 0.08, 0.06);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.44), brownPlume);
    inner.position.set(side * 0.38, 0, 0);
    const outer = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.32), goldPlume);
    outer.position.set(side * 1.02, 0.04, -0.08);
    outer.rotation.y = -side * 0.22;
    pivot.add(inner, outer);
    return pivot;
  };
  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);
  body.add(leftWing, rightWing);

  // Fan tail
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.48), whiteCrown);
  tail.position.set(0, 0.04, -0.58);
  body.add(tail);

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.72, 0xffdc78, 0.045, (moveSpeed, dt) => {
    phase += dt * (6.8 + moveSpeed * 1.3);
    const flap = Math.sin(phase) * 0.55;
    leftWing.rotation.z = flap;
    rightWing.rotation.z = -flap;
    body.position.y = 1.15 + Math.cos(phase) * 0.18;
    body.rotation.z = Math.sin(phase * 0.5) * 0.16;
  });
}

/**
 * 3. ALPINE WIND-WISP RIBBON (viper) — Ethereal gale-spirit serpent made of
 * glowing sky-blue storm clouds, a brass wind-chime collar, and fluttering air-ribbon segments.
 */
function buildWindWispRibbonRig(): CharacterRig {
  const root = new THREE.Group();
  const skyMat = makeCelMat(0x7be0ff, {
    emissive: 0x3eb8e8,
    emissiveIntensity: 0.55,
  });
  const cloudMat = makeCelMat(0xeef8ff);
  const brassMat = makeCelMat(0xf0c252);
  const eyeMat = makeCelMat(0xffffff, {
    emissive: 0xc2f6ff,
    emissiveIntensity: 1.8,
  });

  const segments: THREE.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Group();
    const r = i === 0 ? 0.28 : 0.22 * (1 - i * 0.12);
    seg.position.set(0, 0.78 + Math.sin(i * 0.6) * 0.08, 0.64 - i * 0.36);

    const mesh = new THREE.Mesh(
      i === 0 ? new THREE.SphereGeometry(r, 12, 10) : new THREE.OctahedronGeometry(r, 0),
      i % 2 === 0 ? cloudMat : skyMat,
    );
    mesh.scale.set(1.15, 0.65, 1.35);
    seg.add(mesh);

    if (i === 0) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 6, 14), brassMat);
      collar.position.z = -0.14;
      seg.add(collar);
      for (const s of [-1, 1] as const) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), eyeMat);
        eye.position.set(s * 0.11, 0.04, 0.26);
        seg.add(eye);
      }
    }

    root.add(seg);
    segments.push(seg);
  }

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.65, 0x99f0ff, 0.04, (moveSpeed, dt) => {
    phase += dt * (6.0 + moveSpeed * 2.0);
    for (let i = 0; i < segments.length; i++) {
      segments[i].position.x = Math.sin(phase - i * 0.75) * (0.14 + i * 0.045);
      segments[i].position.y = 0.78 + Math.cos(phase * 1.1 - i * 0.6) * 0.12;
      segments[i].rotation.y = Math.cos(phase - i * 0.75) * 0.4;
    }
  });
}

/**
 * 4. ARMORED MOUNTAIN IBEX (scorpion) — Cliff-charging alpine ram with enormous
 * ridged backward-sweeping horns, bronze breastplate, bearded chin, and nimble hooves.
 */
function buildMountainIbexRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const woolMat = makeCelMat(0xd9ceb8);
  const darkCoat = makeCelMat(0x6b5a4a);
  const armorMat = makeCelMat(0xdba844);
  const hornMat = makeCelMat(0x473a32);
  const eyeMat = makeCelMat(0xffe46b, {
    emissive: 0xffb824,
    emissiveIntensity: 1.4,
  });

  // Sturdy quadrupedal ram body + bronze saddle harness
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.68, 6, 12), woolMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 0.86, 0);
  body.add(torso);

  const barding = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.46, 0.48), armorMat);
  barding.position.set(0, 0.92, 0.12);
  body.add(barding);

  // Head + beard + colossal curved ibex horns
  const head = new THREE.Group();
  head.position.set(0, 1.14, 0.56);
  body.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.42), darkCoat);
  snout.position.z = 0.1;
  head.add(snout);

  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 5), darkCoat);
  beard.rotation.x = Math.PI;
  beard.position.set(0, -0.2, 0.18);
  head.add(beard);

  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), eyeMat);
    eye.position.set(s * 0.14, 0.06, 0.2);
    head.add(eye);

    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.1, 0.14, 0.08),
      new THREE.Vector3(s * 0.24, 0.54, -0.14),
      new THREE.Vector3(s * 0.34, 0.46, -0.58),
      new THREE.Vector3(s * 0.3, 0.16, -0.74),
    ]);
    const horn = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 10, 0.065, 6, false), hornMat);
    head.add(horn);
  }

  // Four sturdy hooved legs
  const legGeo = new THREE.CapsuleGeometry(0.08, 0.48, 4, 8);
  const legCoords: [number, number, number][] = [
    [-0.22, 0.62, 0.36],
    [0.22, 0.62, 0.36],
    [-0.22, 0.62, -0.36],
    [0.22, 0.62, -0.36],
  ];
  const legs: THREE.Group[] = [];
  for (const [x, y, z] of legCoords) {
    const lp = new THREE.Group();
    lp.position.set(x, y, z);
    const l = new THREE.Mesh(legGeo, darkCoat);
    l.position.y = -0.28;
    lp.add(l);
    body.add(lp);
    legs.push(lp);
  }

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.85, 0xffe488, 0.045, (moveSpeed, dt) => {
    const stride = Math.min(1, moveSpeed / 3.8);
    phase += dt * (5.2 + moveSpeed * 1.9);
    legs[0].rotation.x = Math.sin(phase) * 0.62 * stride;
    legs[3].rotation.x = Math.sin(phase) * 0.62 * stride;
    legs[1].rotation.x = -Math.sin(phase) * 0.62 * stride;
    legs[2].rotation.x = -Math.sin(phase) * 0.62 * stride;
    head.rotation.x = 0.25 + Math.sin(phase * 0.5) * 0.12;
    body.position.y = Math.abs(Math.sin(phase)) * 0.1 * stride;
  });
}

/**
 * 5. CRAG STONE TROLL (juggernaut) — Hulking granite mountain troll with a
 * mossy boulder hunchback, jaw tusks, and a massive uprooted pine-trunk club!
 */
function buildCragStoneTrollRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const rockMat = makeCelMat(0x7c848c);
  const darkRock = makeCelMat(0x4f5761);
  const mossMat = makeCelMat(0x4d9954);
  const pineLogMat = makeCelMat(0x6e472b);
  const eyeMat = makeCelMat(0x6effc8, {
    emissive: 0x26e69c,
    emissiveIntensity: 1.7,
  });

  // Massive boulder hunchback torso
  const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.76, 0), rockMat);
  torso.scale.set(1.12, 1.05, 0.96);
  torso.position.set(0, 1.38, 0);
  body.add(torso);

  const mossCap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), mossMat);
  mossCap.scale.set(1.15, 0.45, 1.0);
  mossCap.position.set(0, 1.98, -0.06);
  body.add(mossCap);

  // Small craggy head tucked into shoulders
  const head = new THREE.Group();
  head.position.set(0, 1.68, 0.62);
  body.add(head);

  const cragSkull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), darkRock);
  head.add(cragSkull);

  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), eyeMat);
    eye.position.set(s * 0.12, 0.06, 0.26);
    head.add(eye);
  }

  // Thick stumpy rock legs
  const legGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.85, 7);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.38, 0.72, 0);
  const ll = new THREE.Mesh(legGeo, darkRock);
  ll.position.y = -0.32;
  leftLeg.add(ll);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.38, 0.72, 0);
  const rl = new THREE.Mesh(legGeo, darkRock);
  rl.position.y = -0.32;
  rightLeg.add(rl);
  body.add(leftLeg, rightLeg);

  // Giant troll arms + uprooted pine-trunk club
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.84, 1.56, 0.08);
  const la = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.68, 4, 7), rockMat);
  la.position.y = -0.44;
  leftArm.add(la);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.84, 1.56, 0.08);
  const ra = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.68, 4, 7), rockMat);
  ra.position.y = -0.44;
  const logClub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 1.75, 7), pineLogMat);
  logClub.position.set(0.1, -0.78, 0.56);
  logClub.rotation.x = Math.PI * 0.42;
  const pineTuft = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.55, 6), mossMat);
  pineTuft.position.set(0.1, -0.58, 1.24);
  pineTuft.rotation.x = Math.PI * 0.42;
  rightArm.add(ra, logClub, pineTuft);
  body.add(leftArm, rightArm);

  let phase = Math.random() * 6;
  return finalizeRig(root, 1.28, 0x80ffd4, 0.04, (moveSpeed, dt) => {
    const stride = Math.min(1, moveSpeed / 2.4);
    phase += dt * (2.8 + moveSpeed * 1.3);
    leftLeg.rotation.x = Math.sin(phase) * 0.44 * stride;
    rightLeg.rotation.x = -Math.sin(phase) * 0.44 * stride;
    leftArm.rotation.x = -Math.sin(phase) * 0.48 * stride;
    rightArm.rotation.x = Math.sin(phase) * 0.52 * stride;
    body.position.y = Math.abs(Math.sin(phase)) * 0.08 * stride;
  });
}

/**
 * 6. FLOATING STORM-BELL SHRINE (acolyte) — Levitating gilded bronze storm bell
 * beneath an alpine timber pagoda roof, orbited by crackling sky-blue storm orbs.
 */
function buildStormBellShrineRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.35;
  root.add(body);

  const goldBell = makeCelMat(0xe8bc4c);
  const slateRoof = makeCelMat(0x3a526e);
  const boltOrb = makeCelMat(0x88f2ff, {
    emissive: 0x42d6ff,
    emissiveIntensity: 1.5,
  });

  // Ornate bell body
  const bellPts = [
    new THREE.Vector2(0.42, -0.34),
    new THREE.Vector2(0.32, -0.1),
    new THREE.Vector2(0.28, 0.22),
    new THREE.Vector2(0.12, 0.36),
    new THREE.Vector2(0, 0.38),
  ];
  const bell = new THREE.Mesh(new THREE.LatheGeometry(bellPts, 14), goldBell);
  body.add(bell);

  // Glowing clapper inside bell
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), boltOrb);
  clapper.position.y = -0.36;
  body.add(clapper);

  // Miniature alpine peaked pagoda roof over bell
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.36, 4), slateRoof);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 0.58;
  body.add(roof);

  // Orbiting storm spheres
  const orbit = new THREE.Group();
  body.add(orbit);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), boltOrb);
    orb.position.set(Math.cos(a) * 0.72, -0.04, Math.sin(a) * 0.72);
    orbit.add(orb);
  }

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.65, 0x8ef2ff, 0.045, (_moveSpeed, dt, attackPulse = 0) => {
    phase += dt * 3.4;
    body.position.y = 1.35 + Math.sin(phase) * 0.16;
    bell.rotation.z = Math.sin(phase * 1.4) * (0.14 + attackPulse * 0.28);
    orbit.rotation.y += dt * 2.2;
  });
}

/**
 * 7. ROYAL STORM GRIFFIN (warlord) — Majestic winged alpine boss combining
 * golden lion hindquarters, crisp white feathered eagle chest/head, and massive sky-blue & gold wings!
 */
function buildRoyalStormGriffinRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const lionGold = makeCelMat(0xdca442);
  const whiteFeather = makeCelMat(0xf4f7fa);
  const stormBlue = makeCelMat(0x2f7ac7);
  const beakGold = makeCelMat(0xffd242);
  const eyeMat = makeCelMat(0x7ef5ff, {
    emissive: 0x38d8ff,
    emissiveIntensity: 1.8,
  });

  // Lion hindquarters + proud feathered eagle chest
  const hind = new THREE.Mesh(new THREE.SphereGeometry(0.58, 12, 10), lionGold);
  hind.scale.set(0.95, 0.92, 1.35);
  hind.position.set(0, 1.12, -0.34);
  body.add(hind);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.64, 14, 12), whiteFeather);
  chest.scale.set(1.02, 1.08, 1.05);
  chest.position.set(0, 1.32, 0.44);
  body.add(chest);

  // Regal eagle head + lightning crown + hooked golden beak
  const head = new THREE.Group();
  head.position.set(0, 1.94, 0.88);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), whiteFeather);
  head.add(skull);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.44, 6), beakGold);
  beak.rotation.x = Math.PI * 0.56;
  beak.position.set(0, -0.06, 0.42);
  head.add(beak);

  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), eyeMat);
    eye.position.set(s * 0.18, 0.08, 0.28);
    head.add(eye);

    const earTuft = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 5), stormBlue);
    earTuft.position.set(s * 0.24, 0.28, -0.08);
    earTuft.rotation.z = -s * 0.45;
    earTuft.rotation.x = -0.45;
    head.add(earTuft);
  }

  // Huge sweeping storm-blue & white wings
  const buildWing = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.56, 1.54, 0.22);
    const primary = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.12, 0.82), whiteFeather);
    primary.position.set(side * 0.78, 0.12, -0.1);
    const tips = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.62), stormBlue);
    tips.position.set(side * 1.85, 0.18, -0.25);
    tips.rotation.y = -side * 0.22;
    pivot.add(primary, tips);
    return pivot;
  };
  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);
  body.add(leftWing, rightWing);

  // Four muscular legs (front talons + rear lion legs)
  const legGeo = new THREE.CapsuleGeometry(0.14, 0.62, 4, 8);
  const legCoords: [number, number, number, boolean][] = [
    [-0.36, 0.78, 0.52, true],
    [0.36, 0.78, 0.52, true],
    [-0.36, 0.78, -0.58, false],
    [0.36, 0.78, -0.58, false],
  ];
  const legs: THREE.Group[] = [];
  for (const [x, y, z, front] of legCoords) {
    const lp = new THREE.Group();
    lp.position.set(x, y, z);
    const l = new THREE.Mesh(legGeo, front ? beakGold : lionGold);
    l.position.y = -0.36;
    lp.add(l);
    body.add(lp);
    legs.push(lp);
  }

  // Tufted lion tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 1.15, -0.95);
  const tailShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.85, 6), lionGold);
  tailShaft.rotation.x = -Math.PI * 0.35;
  tailShaft.position.set(0, 0.16, -0.34);
  const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), stormBlue);
  tuft.position.set(0, 0.35, -0.74);
  tailPivot.add(tailShaft, tuft);
  body.add(tailPivot);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x76e8ff,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.scale.set(2.4, 2.4, 1);
  head.add(glow);

  let phase = 0;
  let slamAnim = 0;
  return finalizeRig(
    root,
    1.55,
    0x8ef2ff,
    0.04,
    (moveSpeed, dt) => {
      const stride = Math.min(1, moveSpeed / 3.0);
      phase += dt * (3.6 + moveSpeed * 1.4);
      slamAnim = Math.max(0, slamAnim - dt * 1.9);
      const flap = 0.25 + Math.sin(phase) * 0.48 + slamAnim * 0.42;
      leftWing.rotation.z = flap;
      rightWing.rotation.z = -flap;
      legs[0].rotation.x = Math.sin(phase) * 0.55 * stride;
      legs[3].rotation.x = Math.sin(phase) * 0.55 * stride;
      legs[1].rotation.x = -Math.sin(phase) * 0.55 * stride;
      legs[2].rotation.x = -Math.sin(phase) * 0.55 * stride;
      tailPivot.rotation.y = Math.sin(phase * 0.9) * 0.35;
      body.position.y = Math.abs(Math.sin(phase)) * 0.14 * stride + slamAnim * 0.28;
    },
    () => {
      slamAnim = 1.0;
    },
  );
}

export function buildAlpineEnemyRig(kind: EnemyKind): CharacterRig {
  switch (kind) {
    case 'raider':
      return buildStoneGargoyleRig();
    case 'jackal':
      return buildGoldenEagleRig();
    case 'viper':
      return buildWindWispRibbonRig();
    case 'scorpion':
      return buildMountainIbexRig();
    case 'juggernaut':
      return buildCragStoneTrollRig();
    case 'acolyte':
      return buildStormBellShrineRig();
    case 'warlord':
      return buildRoyalStormGriffinRig();
  }
}
