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
  addCelOutline(root, outlineThickness, 0x102216);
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
 * 1. GIANT POISON DART-FROG (raider) — Vibrant cobalt-and-gold toxic rainforest
 * frog bounding forward on muscular haunches with a pulsing vocal sac.
 */
function buildPoisonDartFrogRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const cobaltMat = makeCelMat(0x2176ff);
  const spotMat = makeCelMat(0xffd426);
  const bellyMat = makeCelMat(0x88f5ff);
  const eyeMat = makeCelMat(0xff3855, {
    emissive: 0xff1e44,
    emissiveIntensity: 1.4,
  });

  // Plump sloped frog body
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), cobaltMat);
  torso.scale.set(1.08, 0.78, 1.24);
  torso.position.set(0, 0.44, 0);
  torso.rotation.x = -0.22;
  body.add(torso);

  // Bright gold warning spots on back
  for (const [x, y, z] of [
    [-0.16, 0.74, -0.05],
    [0.18, 0.72, -0.1],
    [0, 0.78, -0.24],
    [0, 0.72, 0.14],
  ] as [number, number, number][]) {
    const spot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), spotMat);
    spot.scale.set(1.1, 0.45, 1.1);
    spot.position.set(x, y, z);
    body.add(spot);
  }

  // Pulsing throat vocal sac
  const vocalSac = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), bellyMat);
  vocalSac.position.set(0, 0.34, 0.42);
  body.add(vocalSac);

  // Bulging frog eyes perched on top of snout
  for (const s of [-1, 1] as const) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), cobaltMat);
    socket.position.set(s * 0.22, 0.68, 0.34);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), eyeMat);
    eye.position.set(s * 0.24, 0.7, 0.41);
    body.add(socket, eye);
  }

  // Muscular folded hind legs & splayed front feet
  const hindLegs: THREE.Group[] = [];
  for (const s of [-1, 1] as const) {
    const hl = new THREE.Group();
    hl.position.set(s * 0.42, 0.28, -0.22);
    const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), cobaltMat);
    thigh.scale.set(0.82, 0.9, 1.38);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.34), spotMat);
    foot.position.set(s * 0.06, -0.22, 0.16);
    hl.add(thigh, foot);
    body.add(hl);
    hindLegs.push(hl);

    const frontLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.24, 4, 6), cobaltMat);
    frontLeg.position.set(s * 0.34, 0.22, 0.32);
    frontLeg.rotation.z = s * 0.28;
    body.add(frontLeg);
  }

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.68, 0x42d6ff, 0.05, (moveSpeed, dt) => {
    const hop = Math.min(1, moveSpeed / 3.8);
    phase += dt * (4.6 + moveSpeed * 1.6);
    const arc = Math.max(0, Math.sin(phase));
    body.position.y = arc * 0.44 * hop;
    body.rotation.x = (arc - 0.3) * 0.32 * hop;
    for (const hl of hindLegs) {
      hl.rotation.x = arc * 0.65 * hop;
    }
    vocalSac.scale.setScalar(1 + Math.sin(phase * 1.5) * 0.18);
  });
}

/**
 * 2. SPOTTED JUNGLE JAGUAR (jackal) — Sleek golden-ochre predatory big cat
 * with dark rosette spots, emerald eyes, prowling stride, and lashing tail.
 */
function buildJungleJaguarRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const coatMat = makeCelMat(0xe5a438);
  const spotMat = makeCelMat(0x2b1d12);
  const bellyMat = makeCelMat(0xf7dfb0);
  const eyeMat = makeCelMat(0x6aff85, {
    emissive: 0x26e656,
    emissiveIntensity: 1.5,
  });

  // Lithe muscular feline torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.72, 6, 12), coatMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 0.66, 0);
  body.add(torso);

  // Dark rosette spots along flank & spine
  for (const [x, y, z] of [
    [-0.22, 0.72, 0.18],
    [0.22, 0.72, -0.04],
    [-0.22, 0.68, -0.22],
    [0.22, 0.68, 0.24],
    [0, 0.88, 0.05],
    [0, 0.86, -0.26],
  ] as [number, number, number][]) {
    const spot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), spotMat);
    spot.position.set(x, y, z);
    body.add(spot);
  }

  // Feline head with rounded ears & muzzle
  const head = new THREE.Group();
  head.position.set(0, 0.84, 0.6);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), coatMat);
  skull.scale.set(1.02, 0.92, 1.12);
  head.add(skull);

  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.22), bellyMat);
  muzzle.position.set(0, -0.06, 0.22);
  head.add(muzzle);

  for (const s of [-1, 1] as const) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), coatMat);
    ear.scale.set(1, 1.1, 0.5);
    ear.position.set(s * 0.17, 0.18, -0.02);
    head.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), eyeMat);
    eye.position.set(s * 0.1, 0.05, 0.21);
    head.add(eye);
  }

  // Agile bounding legs
  const legGeo = new THREE.CapsuleGeometry(0.08, 0.42, 4, 8);
  const legCoords: [number, number, number][] = [
    [-0.19, 0.52, 0.38],
    [0.19, 0.52, 0.38],
    [-0.19, 0.52, -0.38],
    [0.19, 0.52, -0.38],
  ];
  const legs: THREE.Group[] = [];
  for (const [x, y, z] of legCoords) {
    const lp = new THREE.Group();
    lp.position.set(x, y, z);
    const l = new THREE.Mesh(legGeo, coatMat);
    l.position.y = -0.24;
    lp.add(l);
    body.add(lp);
    legs.push(lp);
  }

  // Long curved tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.72, -0.52);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.12, -0.34),
    new THREE.Vector3(0, 0.38, -0.58),
  ]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 8, 0.052, 6, false), coatMat);
  tailPivot.add(tail);
  body.add(tailPivot);

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.76, 0xffe484, 0.045, (moveSpeed, dt) => {
    const stride = Math.min(1, moveSpeed / 5.0);
    phase += dt * (6.2 + moveSpeed * 2.1);
    legs[0].rotation.x = Math.sin(phase) * 0.75 * stride;
    legs[1].rotation.x = Math.sin(phase + 0.5) * 0.75 * stride;
    legs[2].rotation.x = -Math.sin(phase) * 0.75 * stride;
    legs[3].rotation.x = -Math.sin(phase + 0.5) * 0.75 * stride;
    tailPivot.rotation.y = Math.sin(phase * 0.9) * 0.45;
    body.position.y = Math.abs(Math.sin(phase)) * 0.12 * stride;
  });
}

/**
 * 3. EMERALD TREE-PYTHON (viper) — Vivid emerald vine-snake with leaf-frill
 * hood, golden belly rings, forked crimson tongue, and undulating coils.
 */
function buildEmeraldPythonRig(): CharacterRig {
  const root = new THREE.Group();
  const emeraldMat = makeCelMat(0x28b85c);
  const goldRingMat = makeCelMat(0xeed24e);
  const tongueMat = makeCelMat(0xff3858);
  const eyeMat = makeCelMat(0xffe042, {
    emissive: 0xffba1a,
    emissiveIntensity: 1.5,
  });

  const segments: THREE.Group[] = [];
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Group();
    const r = i === 0 ? 0.25 : 0.22 * (1 - i * 0.1);
    const lift = i === 0 ? 0.62 : i === 1 ? 0.42 : 0.22;
    seg.position.set(0, lift, 0.68 - i * 0.34);

    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(r, 10, 8),
      i % 2 === 0 ? emeraldMat : goldRingMat,
    );
    mesh.scale.set(1.0, 0.9, 1.3);
    seg.add(mesh);

    if (i === 0) {
      // Flared leafy jungle hood & forked tongue
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), emeraldMat);
      hood.scale.set(1.32, 0.95, 0.38);
      hood.position.set(0, -0.02, -0.08);
      seg.add(hood);

      const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.28), tongueMat);
      tongue.position.set(0, -0.06, 0.34);
      seg.add(tongue);

      for (const s of [-1, 1] as const) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), eyeMat);
        eye.position.set(s * 0.14, 0.08, 0.22);
        seg.add(eye);
      }
    }

    root.add(seg);
    segments.push(seg);
  }

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.74, 0x58ff9a, 0.045, (moveSpeed, dt) => {
    phase += dt * (5.6 + moveSpeed * 2.0);
    for (let i = 0; i < segments.length; i++) {
      segments[i].position.x = Math.sin(phase - i * 0.72) * (0.12 + i * 0.035);
      segments[i].rotation.y = Math.cos(phase - i * 0.72) * 0.38;
    }
  });
}

/**
 * 4. GIANT JUNGLE TARANTULA (scorpion) — 8-legged fuzzy obsidian-and-orange
 * spider with huge bulbous striped abdomen, 4 glowing eyes, and chittering fangs.
 */
function buildJungleTarantulaRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const furBlack = makeCelMat(0x28212b);
  const orangeBand = makeCelMat(0xf06d24);
  const fangMat = makeCelMat(0xeff5e6);
  const eyeMat = makeCelMat(0xff3344, {
    emissive: 0xff1122,
    emissiveIntensity: 1.6,
  });

  // Cephalothorax + massive bulbous abdomen
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), furBlack);
  thorax.scale.set(1.08, 0.78, 1.05);
  thorax.position.set(0, 0.56, 0.26);
  body.add(thorax);

  const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.58, 14, 12), furBlack);
  abdomen.scale.set(1.08, 0.92, 1.24);
  abdomen.position.set(0, 0.72, -0.45);
  body.add(abdomen);

  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.08, 6, 14), orangeBand);
  stripe.rotation.y = Math.PI / 2;
  stripe.position.set(0, 0.74, -0.45);
  body.add(stripe);

  // Cluster of 4 glowing ruby eyes + curved fangs
  for (const [x, y, z, r] of [
    [-0.12, 0.66, 0.62, 0.055],
    [0.12, 0.66, 0.62, 0.055],
    [-0.22, 0.62, 0.56, 0.038],
    [0.22, 0.62, 0.56, 0.038],
  ] as [number, number, number, number][]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), eyeMat);
    eye.position.set(x, y, z);
    body.add(eye);
  }
  for (const s of [-1, 1] as const) {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 5), fangMat);
    fang.position.set(s * 0.14, 0.42, 0.68);
    fang.rotation.x = Math.PI * 0.78;
    body.add(fang);
  }

  // 8 articulated spider legs with orange knee bands
  const legs: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const zOff = 0.42 - i * 0.24;
    const yawSpread = 0.52 - i * 0.34;
    for (const s of [-1, 1] as const) {
      const lp = new THREE.Group();
      lp.position.set(s * 0.34, 0.56, zOff);
      lp.rotation.y = s * yawSpread;

      const femur = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.44, 4, 6), furBlack);
      femur.position.set(s * 0.26, 0.16, 0);
      femur.rotation.z = -s * 0.95;

      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), orangeBand);
      knee.position.set(s * 0.48, 0.3, 0);

      const tibia = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.58, 4, 6), furBlack);
      tibia.position.set(s * 0.66, -0.06, 0);
      tibia.rotation.z = s * 0.45;

      lp.add(femur, knee, tibia);
      body.add(lp);
      legs.push(lp);
    }
  }

  let phase = Math.random() * 6;
  return finalizeRig(root, 1.05, 0xff7b33, 0.045, (moveSpeed, dt) => {
    const stride = Math.min(1, moveSpeed / 3.4);
    phase += dt * (6.4 + moveSpeed * 2.2);
    for (let i = 0; i < legs.length; i++) {
      const alt = i % 2 === 0 ? 0 : Math.PI;
      legs[i].rotation.z = Math.sin(phase + alt) * 0.22 * stride;
    }
    body.position.y = Math.abs(Math.sin(phase)) * 0.06 * stride;
  });
}

/**
 * 5. ANCIENT LIVING TREANT (juggernaut) — Towering bark-skinned tree colossus
 * with gnarled root legs, glowing emerald knot-eyes, leafy canopy crown & orchid blossoms.
 */
function buildLivingTreantRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const barkMat = makeCelMat(0x5a3d28);
  const mossMat = makeCelMat(0x2e8b47);
  const brightLeafMat = makeCelMat(0x4cc460);
  const orchidMat = makeCelMat(0xff5ea8);
  const eyeMat = makeCelMat(0x7aff8c, {
    emissive: 0x36ff66,
    emissiveIntensity: 1.8,
  });

  // Trunk body
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.64, 1.5, 9), barkMat);
  trunk.position.y = 1.35;
  body.add(trunk);

  // Glowing face bark knot
  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyeMat);
    eye.position.set(s * 0.2, 1.62, 0.48);
    body.add(eye);
  }

  // Lush leafy tree crown with bright orchid blooms
  const canopyOffsets: [number, number, number, number, boolean][] = [
    [0, 2.42, 0, 0.78, false],
    [-0.56, 2.22, 0.14, 0.56, true],
    [0.58, 2.26, -0.1, 0.58, true],
    [0, 2.34, -0.45, 0.54, false],
  ];
  for (const [x, y, z, r, bright] of canopyOffsets) {
    const puff = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 1),
      bright ? brightLeafMat : mossMat,
    );
    puff.position.set(x, y, z);
    body.add(puff);
  }
  for (const [x, y, z] of [
    [-0.44, 2.62, 0.42],
    [0.48, 2.52, 0.36],
    [0.05, 2.95, 0.24],
  ] as [number, number, number][]) {
    const flower = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), orchidMat);
    flower.position.set(x, y, z);
    body.add(flower);
  }

  // Gnarled root legs
  const legGeo = new THREE.CylinderGeometry(0.18, 0.28, 0.85, 7);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.34, 0.72, 0);
  const ll = new THREE.Mesh(legGeo, barkMat);
  ll.position.y = -0.35;
  leftLeg.add(ll);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.34, 0.72, 0);
  const rl = new THREE.Mesh(legGeo, barkMat);
  rl.position.y = -0.35;
  rightLeg.add(rl);
  body.add(leftLeg, rightLeg);

  // Heavy branch arms
  const buildBranchArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.64, 1.75, 0.08);
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.05, 7), barkMat);
    limb.position.set(side * 0.14, -0.46, 0.14);
    limb.rotation.z = side * 0.22;
    const mossFist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), mossMat);
    mossFist.position.set(side * 0.22, -0.92, 0.22);
    arm.add(limb, mossFist);
    return arm;
  };
  const leftArm = buildBranchArm(-1);
  const rightArm = buildBranchArm(1);
  body.add(leftArm, rightArm);

  let phase = Math.random() * 6;
  return finalizeRig(root, 1.25, 0x66ff88, 0.04, (moveSpeed, dt) => {
    const stride = Math.min(1, moveSpeed / 2.4);
    phase += dt * (2.6 + moveSpeed * 1.25);
    leftLeg.rotation.x = Math.sin(phase) * 0.45 * stride;
    rightLeg.rotation.x = -Math.sin(phase) * 0.45 * stride;
    leftArm.rotation.x = -Math.sin(phase) * 0.55 * stride;
    rightArm.rotation.x = Math.sin(phase) * 0.55 * stride;
    body.position.y = Math.abs(Math.sin(phase)) * 0.08 * stride;
  });
}

/**
 * 6. CARNIVOROUS SPORE PITCHER-PLANT (acolyte) — Hovering/vine-stalked tropical
 * predator flower with flared crimson petals, glowing acid nectar, and orbiting pollen spores.
 */
function buildSporePitcherRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.1;
  root.add(body);

  const stemMat = makeCelMat(0x2fa84f);
  const petalMat = makeCelMat(0xd9345a);
  const nectarMat = makeCelMat(0xb8ff3b, {
    emissive: 0x92ff24,
    emissiveIntensity: 1.2,
  });

  // Bulbous pitcher cup
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), stemMat);
  cup.scale.set(0.95, 1.32, 0.95);
  body.add(cup);

  // Glowing venomous nectar rim facing forward/up
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), nectarMat);
  mouth.position.set(0, 0.36, 0.12);
  body.add(mouth);

  // 5 flared crimson carnivorous petals
  const petalGroup = new THREE.Group();
  petalGroup.position.set(0, 0.38, 0.04);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.56, 5), petalMat);
    petal.position.set(Math.cos(a) * 0.34, 0.08, Math.sin(a) * 0.34);
    petal.rotation.z = -Math.cos(a) * 0.95;
    petal.rotation.x = Math.sin(a) * 0.95;
    petalGroup.add(petal);
  }
  body.add(petalGroup);

  // Hanging roots beneath pitcher
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const vine = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.65, 5), stemMat);
    vine.rotation.x = Math.PI;
    vine.position.set(Math.cos(a) * 0.16, -0.68, Math.sin(a) * 0.16);
    body.add(vine);
  }

  // Orbiting glowing spore pods
  const sporeOrbit = new THREE.Group();
  body.add(sporeOrbit);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), nectarMat);
    pod.position.set(Math.cos(a) * 0.78, 0.12, Math.sin(a) * 0.78);
    sporeOrbit.add(pod);
  }

  let phase = Math.random() * 6;
  return finalizeRig(root, 0.66, 0xa8ff44, 0.045, (_moveSpeed, dt, attackPulse = 0) => {
    phase += dt * 3.4;
    body.position.y = 1.12 + Math.sin(phase) * 0.18;
    sporeOrbit.rotation.y += dt * 2.0;
    petalGroup.scale.setScalar(1 + Math.sin(phase * 1.4) * 0.08 + attackPulse * 0.24);
  });
}

/**
 * 7. QUETZAL CANOPY DRAGON (warlord) — Majestic feathered jade-and-gold winged
 * Mesoamerican serpent dragon boss with broad turquoise-crimson feathered wings and golden sun crest.
 */
function buildQuetzalDragonRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.75;
  root.add(body);

  const jadeMat = makeCelMat(0x1db885);
  const goldMat = makeCelMat(0xf5c84c, {
    emissive: 0xc28a14,
    emissiveIntensity: 0.3,
  });
  const crimsonFeather = makeCelMat(0xe63b4e);
  const eyeMat = makeCelMat(0xfff078, {
    emissive: 0xffd226,
    emissiveIntensity: 1.8,
  });

  // Muscular serpentine dragon torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 1.3, 8, 12), jadeMat);
  torso.rotation.x = Math.PI * 0.42;
  body.add(torso);

  // Golden belly plates
  const chestPlate = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), goldMat);
  chestPlate.scale.set(0.92, 0.7, 1.35);
  chestPlate.position.set(0, -0.14, 0.25);
  body.add(chestPlate);

  // Dragon head + radiant golden sun-feather crest
  const head = new THREE.Group();
  head.position.set(0, 0.42, 1.05);
  body.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.72), jadeMat);
  snout.position.z = 0.2;
  head.add(snout);

  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), eyeMat);
    eye.position.set(s * 0.22, 0.1, 0.32);
    head.add(eye);
  }

  for (let i = -3; i <= 3; i++) {
    const plume = new THREE.Mesh(
      new THREE.ConeGeometry(0.085, 0.68, 5),
      i % 2 === 0 ? goldMat : crimsonFeather,
    );
    plume.position.set(i * 0.11, 0.34, -0.06);
    plume.rotation.z = -i * 0.22;
    plume.rotation.x = -0.32;
    head.add(plume);
  }

  // Sweeping feathered wings
  const buildWing = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.44, 0.25, 0.16);
    const primary = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.1, 0.75), jadeMat);
    primary.position.set(side * 0.74, 0.04, -0.05);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 0.56), crimsonFeather);
    tip.position.set(side * 1.72, 0.08, -0.2);
    tip.rotation.y = -side * 0.22;
    const goldEdge = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.16), goldMat);
    goldEdge.position.set(side * 0.76, 0.06, 0.32);
    pivot.add(primary, tip, goldEdge);
    return pivot;
  };
  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);
  body.add(leftWing, rightWing);

  // Flowing feathered tail segments
  const tailSegments: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const ts = new THREE.Group();
    ts.position.set(0, -0.15 - i * 0.08, -0.82 - i * 0.46);
    const seg = new THREE.Mesh(
      new THREE.SphereGeometry(0.32 - i * 0.055, 8, 8),
      i === 3 ? crimsonFeather : jadeMat,
    );
    seg.scale.set(1.0, 0.85, 1.45);
    ts.add(seg);
    body.add(ts);
    tailSegments.push(ts);
  }

  const auraGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xffe066,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  auraGlow.scale.set(2.4, 2.4, 1);
  head.add(auraGlow);

  let phase = 0;
  let roarAnim = 0;
  return finalizeRig(
    root,
    1.55,
    0x66ffaa,
    0.04,
    (_moveSpeed, dt) => {
      phase += dt * 4.2;
      roarAnim = Math.max(0, roarAnim - dt * 1.8);
      const flap = Math.sin(phase) * 0.52 + roarAnim * 0.3;
      leftWing.rotation.z = flap;
      rightWing.rotation.z = -flap;
      body.position.y = 1.75 + Math.cos(phase) * 0.22;
      head.rotation.x = -roarAnim * 0.45;
      for (let i = 0; i < tailSegments.length; i++) {
        tailSegments[i].position.x = Math.sin(phase - i * 0.7) * (0.14 + i * 0.08);
      }
    },
    () => {
      roarAnim = 1.0;
    },
  );
}

export function buildRainforestEnemyRig(kind: EnemyKind): CharacterRig {
  switch (kind) {
    case 'raider':
      return buildPoisonDartFrogRig();
    case 'jackal':
      return buildJungleJaguarRig();
    case 'viper':
      return buildEmeraldPythonRig();
    case 'scorpion':
      return buildJungleTarantulaRig();
    case 'juggernaut':
      return buildLivingTreantRig();
    case 'acolyte':
      return buildSporePitcherRig();
    case 'warlord':
      return buildQuetzalDragonRig();
  }
}
