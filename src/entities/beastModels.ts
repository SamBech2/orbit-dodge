import * as THREE from 'three';
import { getChitinTexture, getViperScaleTexture } from '../game/charTextures';
import { PALETTE } from '../game/constants';
import { getContactShadowTexture, getGlowSpriteTexture } from '../game/textures';
import type { CharacterRig } from './models';

interface FlashRecord {
  material: THREE.MeshStandardMaterial;
  baseColor: number;
  baseEmissive: number;
  baseEmissiveIntensity: number;
}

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
  return new THREE.MeshStandardMaterial({
    color,
    map: opts?.map ?? null,
    roughness: opts?.roughness ?? 0.65,
    metalness: opts?.metalness ?? 0.12,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    side: opts?.side ?? THREE.FrontSide,
  });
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

function enableShadows(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh && !child.userData.noShadow) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function collectFlashRecords(root: THREE.Object3D): FlashRecord[] {
  const seen = new Set<THREE.MeshStandardMaterial>();
  const records: FlashRecord[] = [];
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      const mats = Array.isArray(child.material)
        ? child.material
        : [child.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial && !seen.has(m)) {
          seen.add(m);
          records.push({
            material: m,
            baseColor: m.color.getHex(),
            baseEmissive: m.emissive.getHex(),
            baseEmissiveIntensity: m.emissiveIntensity,
          });
        }
      }
    }
  });
  return records;
}

function applyFlash(
  records: FlashRecord[],
  active: boolean,
  tintColor: number,
): void {
  for (const r of records) {
    if (active) {
      r.material.color.setHex(PALETTE.hitFlash);
      r.material.emissive.setHex(tintColor);
      r.material.emissiveIntensity = 0.58;
    } else {
      r.material.color.setHex(r.baseColor);
      r.material.emissive.setHex(r.baseEmissive);
      r.material.emissiveIntensity = r.baseEmissiveIntensity;
    }
  }
}

function disposeObjectTree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      geos.add(child.geometry);
      const list = Array.isArray(child.material)
        ? child.material
        : [child.material];
      for (const m of list) mats.add(m);
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

/**
 * 2. DUNE JACKAL — Shadow-Jackal Spirit (Option B Journey Aesthetic)
 * Sleek obsidian-charcoal spirit hound with glowing golden-amber eyes,
 * luminous golden spine runes, tall Anubis ears, and trailing golden wisps.
 */
export function buildShadowJackalRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const obsidianMat = makeMat(0x231d2c, {
    roughness: 0.55,
    metalness: 0.18,
    emissive: 0x160f21,
    emissiveIntensity: 0.25,
  });
  const goldRuneMat = makeMat(0xffd578, {
    emissive: 0xffb342,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });
  const wispMat = new THREE.MeshBasicMaterial({
    color: 0xffd272,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Sleek contoured spirit-hound torso
  const torsoPts = [
    new THREE.Vector2(0.01, -0.52),
    new THREE.Vector2(0.16, -0.44),
    new THREE.Vector2(0.2, -0.22),
    new THREE.Vector2(0.15, 0.04),
    new THREE.Vector2(0.24, 0.3),
    new THREE.Vector2(0.19, 0.48),
    new THREE.Vector2(0.01, 0.54),
  ];
  const torso = new THREE.Mesh(
    new THREE.LatheGeometry(torsoPts, 14),
    obsidianMat,
  );
  torso.rotation.x = Math.PI / 2;
  torso.position.y = 0.64;
  body.add(torso);

  // Luminous golden rib/spine rune inlays along back
  for (let i = 0; i < 4; i++) {
    const rune = new THREE.Mesh(
      new THREE.TorusGeometry(0.18 - i * 0.015, 0.016, 6, 16, Math.PI * 1.15),
      goldRuneMat,
    );
    rune.rotation.z = -Math.PI * 0.08;
    rune.position.set(0, 0.66, 0.28 - i * 0.17);
    body.add(rune);
  }

  // Graceful neck + Anubis-style sculpted head
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.15, 0.34, 10),
    obsidianMat,
  );
  neck.position.set(0, 0.84, 0.42);
  neck.rotation.x = 0.48;
  body.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.96, 0.54);
  body.add(headPivot);

  const cranium = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 12, 10),
    obsidianMat,
  );
  cranium.scale.set(0.86, 0.88, 1.18);
  const snout = new THREE.Mesh(
    new THREE.ConeGeometry(0.085, 0.32, 8),
    obsidianMat,
  );
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.02, 0.24);
  headPivot.add(cranium, snout);

  // Tall pointed Anubis ears with golden inner rune edges
  const earGeo = new THREE.ConeGeometry(0.055, 0.3, 6);
  const earL = new THREE.Mesh(earGeo, obsidianMat);
  earL.position.set(-0.08, 0.22, -0.02);
  earL.rotation.z = 0.16;
  const earR = earL.clone();
  earR.position.x = 0.08;
  earR.rotation.z = -0.16;
  headPivot.add(earL, earR);

  // Glowing golden-amber spirit eyes
  const eyeGeo = new THREE.SphereGeometry(0.032, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, goldRuneMat);
  eyeL.position.set(-0.068, 0.03, 0.13);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.068;
  headPivot.add(eyeL, eyeR);

  // Slender athletic legs with golden ankle rings
  const legGeo = new THREE.CapsuleGeometry(0.044, 0.44, 4, 8);
  const cuffGeo = new THREE.TorusGeometry(0.05, 0.014, 6, 12);
  const legs: THREE.Group[] = [];
  const legCoords: Array<[number, number]> = [
    [-0.14, 0.3],
    [0.14, 0.3],
    [-0.13, -0.34],
    [0.13, -0.34],
  ];
  for (const [lx, lz] of legCoords) {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.56, lz);
    const legMesh = new THREE.Mesh(legGeo, obsidianMat);
    legMesh.position.y = -0.24;
    const cuff = new THREE.Mesh(cuffGeo, goldRuneMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.42;
    legPivot.add(legMesh, cuff);
    body.add(legPivot);
    legs.push(legPivot);
  }

  // Sweeping spirit tail + trailing golden aura wisps
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.66, -0.48);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.12, -0.24),
    new THREE.Vector3(0, 0.24, -0.48),
  ]);
  const tailMesh = new THREE.Mesh(
    new THREE.TubeGeometry(tailCurve, 10, 0.05, 8, false),
    obsidianMat,
  );
  tailPivot.add(tailMesh);
  body.add(tailPivot);

  // Trailing golden spirit-aura wisps (signature detail from Option B concept art)
  const wispGeo = new THREE.PlaneGeometry(0.14, 0.85);
  const wispL = new THREE.Mesh(wispGeo, wispMat);
  wispL.rotation.x = Math.PI / 2;
  wispL.position.set(-0.2, 0.68, -0.25);
  wispL.userData.noShadow = true;
  const wispR = wispL.clone();
  wispR.position.x = 0.2;
  body.add(wispL, wispR);

  const auraGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xffc864,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  auraGlow.position.set(0, 0.72, 0.05);
  auraGlow.scale.set(1.5, 1.1, 1);
  body.add(auraGlow);

  addContactShadow(root, 0.62);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;

  return {
    root,
    updateAnim(moveSpeed, dt) {
      phase += dt * (4 + moveSpeed * 2.4);
      const stride = Math.min(1, moveSpeed / 3.8);
      const s = Math.sin(phase) * stride;
      legs[0].rotation.x = s * 0.92;
      legs[1].rotation.x = -s * 0.92;
      legs[2].rotation.x = -s * 0.92;
      legs[3].rotation.x = s * 0.92;
      body.position.y = Math.abs(Math.cos(phase)) * 0.1 * stride;
      body.rotation.x = Math.sin(phase) * 0.09 * stride;
      tailPivot.rotation.y = Math.sin(phase * 1.3) * 0.35;
      wispL.rotation.z = Math.sin(phase * 1.1) * 0.22;
      wispR.rotation.z = -Math.sin(phase * 1.1) * 0.22;
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, PALETTE.goldPickup);
    },
    dispose() {
      disposeObjectTree(root);
      auraGlow.material.dispose();
    },
  };
}

/**
 * 3. SAND-VIPER — Gilded Mirage Wyrm (Option B Journey Aesthetic)
 * Sleek obsidian-teal serpent with ceremonial golden hood crest & luminous runes.
 */
export function buildGildedViperRig(): CharacterRig {
  const root = new THREE.Group();
  const scaleTex = getViperScaleTexture();

  const bodyMat = makeMat(0xffffff, {
    map: scaleTex,
    roughness: 0.45,
    metalness: 0.14,
  });
  const goldMat = makeMat(0xf5cb6e, {
    emissive: 0xd99626,
    emissiveIntensity: 0.72,
    roughness: 0.25,
    metalness: 0.55,
  });
  const cyanEyeMat = makeMat(0x9ffef5, {
    emissive: 0x4ae3d8,
    emissiveIntensity: 1.15,
    roughness: 0.15,
  });

  const segments: THREE.Group[] = [];
  const radii = [0.22, 0.2, 0.18, 0.16, 0.135, 0.11, 0.085, 0.06];
  for (let i = 0; i < radii.length; i++) {
    const seg = new THREE.Group();
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(radii[i], 12, 10),
      bodyMat,
    );
    sphere.scale.set(1.0, 0.82, 1.32);
    seg.add(sphere);

    // Golden geometric dorsal rune chevron on alternating segments
    if (i > 0 && i < 6) {
      const rune = new THREE.Mesh(
        new THREE.OctahedronGeometry(radii[i] * 0.42, 0),
        goldMat,
      );
      rune.scale.set(0.8, 0.35, 1.3);
      rune.position.y = radii[i] * 0.78;
      seg.add(rune);
    }

    seg.position.set(0, radii[i] * 0.85, 0.55 - i * 0.28);
    root.add(seg);
    segments.push(seg);
  }

  // Sculpted ceremonial flared cobra hood with golden sun-crest
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.56, 0.68);
  root.add(headPivot);

  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(0, -0.28);
  hoodShape.quadraticCurveTo(0.42, -0.05, 0.34, 0.24);
  hoodShape.quadraticCurveTo(0, 0.42, -0.34, 0.24);
  hoodShape.quadraticCurveTo(-0.42, -0.05, 0, -0.28);
  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  hoodGeo.center();
  const hood = new THREE.Mesh(hoodGeo, bodyMat);
  hood.rotation.x = -0.24;
  headPivot.add(hood);

  // Golden sun-diamond crest inlaid on the hood
  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldMat);
  crest.scale.set(0.75, 1.45, 0.4);
  crest.position.set(0, 0.24, 0.06);
  headPivot.add(crest);

  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 12, 10),
    bodyMat,
  );
  skull.scale.set(0.95, 0.78, 1.28);
  skull.position.set(0, 0.04, 0.14);
  headPivot.add(skull);

  const eyeGeo = new THREE.SphereGeometry(0.036, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, cyanEyeMat);
  eyeL.position.set(-0.09, 0.09, 0.25);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.09;
  headPivot.add(eyeL, eyeR);

  addContactShadow(root, 0.7);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;

  return {
    root,
    updateAnim(moveSpeed, dt) {
      phase += dt * (4.2 + moveSpeed * 1.85);
      for (let i = 0; i < segments.length; i++) {
        segments[i].position.x = Math.sin(phase - i * 0.7) * (0.13 + i * 0.022);
      }
      headPivot.position.x = Math.sin(phase + 0.4) * 0.11;
      headPivot.position.y = 0.56 + Math.sin(phase * 1.4) * 0.06;
      headPivot.rotation.y = Math.cos(phase + 0.4) * 0.24;
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x4ae3d8);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 4. GIANT DESERT SCORPION — Obsidian-Gold Relic Stalker (Option B Aesthetic)
 * Sleek obsidian-crimson geometric chitin inlaid with glowing golden filigree,
 * crescent gold-edged pincers, and a radiant golden-amber stinger orb.
 */
export function buildRelicScorpionRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const chitinTex = getChitinTexture();
  const shellMat = makeMat(0xffffff, {
    map: chitinTex,
    roughness: 0.34,
    metalness: 0.24,
  });
  const goldTrimMat = makeMat(0xf2c567, {
    emissive: 0xb8761c,
    emissiveIntensity: 0.42,
    roughness: 0.28,
    metalness: 0.65,
  });
  const amberCoreMat = makeMat(0xffd67a, {
    emissive: 0xff7b29,
    emissiveIntensity: 1.05,
    roughness: 0.18,
  });

  // Sculpted obsidian-crimson carapace
  const carapacePts = [
    new THREE.Vector2(0.01, -0.68),
    new THREE.Vector2(0.32, -0.58),
    new THREE.Vector2(0.56, -0.18),
    new THREE.Vector2(0.58, 0.22),
    new THREE.Vector2(0.42, 0.56),
    new THREE.Vector2(0.01, 0.68),
  ];
  const carapace = new THREE.Mesh(
    new THREE.LatheGeometry(carapacePts, 14),
    shellMat,
  );
  carapace.rotation.x = Math.PI / 2;
  carapace.scale.set(1.0, 1.0, 0.54);
  carapace.position.set(0, 0.46, 0);
  body.add(carapace);

  // Glowing golden geometric spine crest
  const spineCrest = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    amberCoreMat,
  );
  spineCrest.scale.set(0.6, 0.45, 2.2);
  spineCrest.position.set(0, 0.72, 0.04);
  body.add(spineCrest);

  // Glowing golden eyes
  const eyeGeo = new THREE.SphereGeometry(0.048, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, amberCoreMat);
  eyeL.position.set(-0.14, 0.55, 0.58);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.14;
  body.add(eyeL, eyeR);

  // 6 sleek curved legs
  const legCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.38, 0.12, 0),
    new THREE.Vector3(0.62, -0.34, 0),
  ]);
  const legGeo = new THREE.TubeGeometry(legCurve, 8, 0.048, 7, false);
  const legs: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const lp = new THREE.Group();
      lp.position.set(side * 0.46, 0.38, 0.28 - i * 0.3);
      const leg = new THREE.Mesh(legGeo, shellMat);
      if (side < 0) leg.scale.x = -1;
      lp.add(leg);
      body.add(lp);
      legs.push(lp);
    }
  }

  // Twin sweeping crescent gold-edged pincers
  const pincers: THREE.Group[] = [];
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.28, 0.04, 0.34),
    new THREE.Vector3(0.16, 0.06, 0.7),
  ]);
  const armGeo = new THREE.TubeGeometry(armCurve, 8, 0.078, 8, false);
  const clawGeo = new THREE.TorusGeometry(0.19, 0.045, 7, 14, Math.PI * 1.25);

  for (const side of [-1, 1]) {
    const pp = new THREE.Group();
    pp.position.set(side * 0.32, 0.46, 0.44);
    const arm = new THREE.Mesh(armGeo, shellMat);
    if (side < 0) arm.scale.x = -1;
    const claw = new THREE.Mesh(clawGeo, goldTrimMat);
    claw.position.set(side * 0.14, 0.06, 0.78);
    claw.rotation.x = Math.PI / 2;
    claw.rotation.z = side > 0 ? -0.9 : Math.PI + 0.9;
    pp.add(arm, claw);
    body.add(pp);
    pincers.push(pp);
  }

  // Arching segmented tail + glowing sun-amber venom stinger
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.5, -0.58);
  body.add(tailPivot);

  const tailSegs: Array<[number, number, number]> = [
    [0, 0.18, -0.22],
    [0, 0.48, -0.34],
    [0, 0.82, -0.26],
    [0, 1.08, -0.02],
    [0, 1.18, 0.28],
  ];
  tailSegs.forEach(([tx, ty, tz], idx) => {
    const seg = new THREE.Mesh(
      new THREE.SphereGeometry(0.16 - idx * 0.016, 10, 8),
      shellMat,
    );
    seg.position.set(tx, ty, tz);
    tailPivot.add(seg);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.15 - idx * 0.014, 0.02, 6, 12),
      goldTrimMat,
    );
    ring.position.set(tx, ty, tz);
    tailPivot.add(ring);
  });

  const stingerBulb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.17, 0),
    amberCoreMat,
  );
  stingerBulb.position.set(0, 1.12, 0.54);
  stingerBulb.rotation.x = Math.PI * 0.35;
  tailPivot.add(stingerBulb);

  const stingerGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xffa642,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  stingerGlow.position.set(0, 1.12, 0.54);
  stingerGlow.scale.set(1.1, 1.1, 1);
  tailPivot.add(stingerGlow);

  addContactShadow(root, 0.96);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;

  return {
    root,
    updateAnim(moveSpeed, dt) {
      phase += dt * (4 + moveSpeed * 2.1);
      const stride = Math.min(1, moveSpeed / 2.8);
      legs.forEach((lp, idx) => {
        lp.rotation.y =
          Math.sin(phase + (idx % 2 === 0 ? 0 : Math.PI)) * 0.3 * stride;
      });
      pincers[0].rotation.y = Math.sin(phase * 0.9) * 0.18;
      pincers[1].rotation.y = -Math.sin(phase * 0.9) * 0.18;
      tailPivot.rotation.x = Math.sin(phase * 0.75) * 0.14;
      body.position.y = Math.abs(Math.sin(phase)) * 0.05 * stride;
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0xff7b29);
    },
    dispose() {
      disposeObjectTree(root);
      stingerGlow.material.dispose();
    },
  };
}
