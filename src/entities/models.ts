import * as THREE from 'three';
import {
  getBronzeArmorTexture,
  getChitinTexture,
  getPharaohNemesTexture,
  getRangerClothTexture,
  getViperScaleTexture,
} from '../game/charTextures';
import { ENEMY_CONFIGS, PALETTE } from '../game/constants';
import {
  getContactShadowTexture,
  getGlowSpriteTexture,
} from '../game/textures';
import type { EnemyKind } from '../game/types';
import {
  cloneSkinnedTemplate,
  getCachedTemplate,
  loadGlbTemplate,
  type CachedGlbTemplate,
  type HumanoidModelKey,
} from './glbCache';

export interface CharacterRig {
  root: THREE.Group;
  updateAnim: (moveSpeed: number, dt: number, attackPulse?: number) => void;
  setHitFlash: (active: boolean) => void;
  setAimYawOffset?: (deltaYaw: number) => void;
  triggerAttack?: () => void;
  dispose: () => void;
}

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
    flatShading?: boolean;
    side?: THREE.Side;
  },
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    map: opts?.map ?? null,
    roughness: opts?.roughness ?? 0.68,
    metalness: opts?.metalness ?? 0.08,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    flatShading: opts?.flatShading ?? false,
    side: opts?.side ?? THREE.FrontSide,
  });
}

function enableShadows(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh && !child.userData.noShadow) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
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
      r.material.emissiveIntensity = 0.55;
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
 * Builds a curved ExtrudeGeometry blade (used for Raider scimitar and Warlord greataxes).
 */
function createScimitarGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.08, 0.25, 0.04, 0.55);
  shape.quadraticCurveTo(-0.02, 0.72, -0.14, 0.84);
  shape.quadraticCurveTo(-0.04, 0.55, -0.05, 0.24);
  shape.lineTo(-0.04, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createAxeBladeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.12);
  shape.quadraticCurveTo(0.32, -0.34, 0.44, -0.46);
  shape.quadraticCurveTo(0.56, 0, 0.44, 0.46);
  shape.quadraticCurveTo(0.32, 0.34, 0, 0.12);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.03);
  return geo;
}

function createTowerShieldGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.42, 0.62);
  shape.quadraticCurveTo(0, 0.76, 0.42, 0.62);
  shape.lineTo(0.38, -0.38);
  shape.quadraticCurveTo(0, -0.74, -0.38, -0.38);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.06);
  return geo;
}

/**
 * Regenerated Dune Ranger Hero:
 * Open-front sculpted desert hood & wrapped turban/keffiyeh framing a clearly
 * visible sculpted face (warm sunlit skin, brow, nose bridge, expressive eyes,
 * lower desert face-cloth), athletic LatheGeometry tunic, bronze shoulder guard,
 * sculpted TubeGeometry recurve Sun-Bow, arrow quiver, and 6-segment Journey scarf.
 */
export function buildDuneRangerRig(): CharacterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const clothTex = getRangerClothTexture();
  const crimsonClothMat = makeMat(0xffffff, {
    map: clothTex,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const shawlMat = makeMat(PALETTE.playerMantle, { roughness: 0.75 });
  const tunicMat = makeMat(PALETTE.playerTunic, { roughness: 0.8 });
  const leatherMat = makeMat(PALETTE.playerLeather, { roughness: 0.76 });
  const bronzeMat = makeMat(PALETTE.playerBronze, {
    roughness: 0.34,
    metalness: 0.52,
  });
  const goldGlowMat = makeMat(PALETTE.goldPickup, {
    emissive: 0xd99b26,
    emissiveIntensity: 0.65,
    roughness: 0.28,
    metalness: 0.45,
  });
  // Warm sunlit Mediterranean/desert skin tone so face reads vividly
  const skinMat = makeMat(0xd1946d, { roughness: 0.68, metalness: 0.02 });
  const hairMat = makeMat(0x2d1e1b, { roughness: 0.82 });
  const eyeWhiteMat = makeMat(0xfff7ea, {
    emissive: 0xffe4b5,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });
  const irisMat = makeMat(0x281c22, { roughness: 0.2 });
  const bowStringMat = makeMat(0xfff1c9, {
    emissive: 0xffc864,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  // --- Articulated Legs (thigh + shin + wrapped desert boot) ---
  const buildLeg = (side: number): THREE.Group => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.165, 0.64, 0);

    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.115, 0.24, 6, 12),
      tunicMat,
    );
    thigh.position.y = -0.17;
    hip.add(thigh);

    const kneeWrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.095, 0.14, 12),
      leatherMat,
    );
    kneeWrap.position.y = -0.34;
    hip.add(kneeWrap);

    const boot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.098, 0.115, 0.24, 12),
      leatherMat,
    );
    boot.position.y = -0.5;
    hip.add(boot);

    const foot = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.082, 0.13, 6, 10),
      leatherMat,
    );
    foot.rotation.x = Math.PI / 2;
    foot.position.set(0, -0.57, 0.065);
    hip.add(foot);

    return hip;
  };
  const leftLegPivot = buildLeg(-1);
  const rightLegPivot = buildLeg(1);
  bodyPivot.add(leftLegPivot, rightLegPivot);

  // --- Sculpted Athletic Tunic Torso (LatheGeometry) ---
  const tunicProfile = [
    new THREE.Vector2(0.36, 0.0),
    new THREE.Vector2(0.33, 0.16),
    new THREE.Vector2(0.24, 0.32),
    new THREE.Vector2(0.31, 0.56),
    new THREE.Vector2(0.28, 0.72),
    new THREE.Vector2(0.15, 0.78),
  ];
  const tunicGeo = new THREE.LatheGeometry(tunicProfile, 18);
  const torso = new THREE.Mesh(tunicGeo, tunicMat);
  torso.position.y = 0.52;
  bodyPivot.add(torso);

  // Crimson embroidered waist sash + leather utility belt + golden sun buckle
  const sash = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 0.22, 16),
    crimsonClothMat,
  );
  sash.position.y = 0.74;
  bodyPivot.add(sash);

  const belt = new THREE.Mesh(
    new THREE.TorusGeometry(0.265, 0.048, 8, 20),
    leatherMat,
  );
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.84;
  bodyPivot.add(belt);

  const buckle = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.095, 0),
    goldGlowMat,
  );
  buckle.scale.set(1.1, 1.1, 0.45);
  buckle.position.set(0, 0.84, 0.29);
  bodyPivot.add(buckle);

  // Leather chest baldric cross-strap
  const baldric = new THREE.Mesh(
    new THREE.TorusGeometry(0.31, 0.036, 6, 20),
    leatherMat,
  );
  baldric.position.set(0, 1.04, 0.02);
  baldric.rotation.y = Math.PI * 0.5;
  baldric.rotation.x = 0.65;
  bodyPivot.add(baldric);

  // Draped crimson shoulder shawl & sculpted bronze bow-shoulder pauldron
  const shawlCurve = [
    new THREE.Vector2(0.42, 0.0),
    new THREE.Vector2(0.36, 0.12),
    new THREE.Vector2(0.22, 0.24),
  ];
  const shawl = new THREE.Mesh(
    new THREE.LatheGeometry(shawlCurve, 18),
    crimsonClothMat,
  );
  shawl.position.y = 1.06;
  bodyPivot.add(shawl);

  const pauldron = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
    bronzeMat,
  );
  pauldron.position.set(-0.34, 1.22, 0.02);
  pauldron.rotation.z = 0.45;
  bodyPivot.add(pauldron);

  // Sculpted tapered cloak hanging behind back
  const cloakPivot = new THREE.Group();
  cloakPivot.position.set(0, 1.24, -0.2);
  const cloakShape = new THREE.Shape();
  cloakShape.moveTo(-0.22, 0);
  cloakShape.lineTo(0.22, 0);
  cloakShape.quadraticCurveTo(0.34, -0.4, 0.3, -0.78);
  cloakShape.quadraticCurveTo(0, -0.86, -0.3, -0.78);
  cloakShape.quadraticCurveTo(-0.34, -0.4, -0.22, 0);
  const cloakMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(cloakShape, { depth: 0.03, bevelEnabled: false }),
    crimsonClothMat,
  );
  cloakMesh.position.z = -0.02;
  cloakMesh.rotation.x = 0.16;
  cloakPivot.add(cloakMesh);
  bodyPivot.add(cloakPivot);

  // --- Regenerated Head, Open-Front Hood & Clearly Visible Face ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.48, 0.03);

  // Neck
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.1, 0.16, 12),
    skinMat,
  );
  neck.position.y = -0.14;
  headGroup.add(neck);

  // Smooth sculpted head
  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.215, 18, 16),
    skinMat,
  );
  headMesh.scale.set(0.95, 1.06, 0.98);
  headGroup.add(headMesh);

  // Sculpted brow ridge & nose bridge for real facial character
  const brow = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.032, 0.18, 4, 8),
    skinMat,
  );
  brow.rotation.z = Math.PI / 2;
  brow.position.set(0, 0.065, 0.182);
  headGroup.add(brow);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.085, 8), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.005, 0.215);
  headGroup.add(nose);

  // Expressive eyes (sclera + dark iris + subtle warm glint)
  const eyeGeo = new THREE.SphereGeometry(0.034, 10, 8);
  const pupilGeo = new THREE.SphereGeometry(0.02, 8, 8);
  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(eyeGeo, eyeWhiteMat);
    sclera.scale.set(1.15, 0.78, 0.6);
    sclera.position.set(side * 0.072, 0.03, 0.188);
    headGroup.add(sclera);

    const pupil = new THREE.Mesh(pupilGeo, irisMat);
    pupil.position.set(side * 0.072, 0.03, 0.205);
    headGroup.add(pupil);
  }

  // Dark swept desert hair fringe peeking above forehead
  const hairFringe = new THREE.Mesh(
    new THREE.SphereGeometry(0.218, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
    hairMat,
  );
  hairFringe.position.set(0, 0.035, 0.01);
  hairFringe.rotation.x = 0.15;
  headGroup.add(hairFringe);

  // Lower desert face-cloth wrapped cleanly over jaw/chin (leaves eyes/nose/forehead open!)
  const faceCloth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.195, 0.175, 0.135, 16),
    shawlMat,
  );
  faceCloth.position.set(0, -0.095, 0.015);
  headGroup.add(faceCloth);

  // Wrapped Desert Turban / Keffiyeh Crown & Gilded Agal Circlet (frames face cleanly!)
  const turbanWrap = new THREE.Mesh(
    new THREE.TorusGeometry(0.205, 0.068, 10, 22),
    tunicMat,
  );
  turbanWrap.rotation.x = Math.PI * 0.46;
  turbanWrap.position.set(0, 0.13, -0.01);
  headGroup.add(turbanWrap);

  const goldBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.222, 0.022, 8, 24),
    goldGlowMat,
  );
  goldBand.rotation.x = Math.PI * 0.46;
  goldBand.position.set(0, 0.135, 0.0);
  headGroup.add(goldBand);

  // Open-front sculpted desert hood framing ONLY the back & sides (never blocking face!)
  const openHood = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.275,
      16,
      14,
      Math.PI * 0.82,
      Math.PI * 1.36,
      0.08,
      Math.PI * 0.72,
    ),
    crimsonClothMat,
  );
  openHood.position.set(0, 0.055, -0.045);
  headGroup.add(openHood);

  const hoodTail = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.34, 10),
    crimsonClothMat,
  );
  hoodTail.position.set(0, 0.06, -0.27);
  hoodTail.rotation.x = -Math.PI * 0.42;
  headGroup.add(hoodTail);

  bodyPivot.add(headGroup);

  // --- Journey-style 6-segment flowing crimson & gold scarf ---
  const scarfSegments: THREE.Group[] = [];
  let scarfParent: THREE.Object3D = bodyPivot;
  for (let i = 0; i < 6; i++) {
    const segPivot = new THREE.Group();
    if (i === 0) {
      segPivot.position.set(0.09, 1.3, -0.22);
    } else {
      segPivot.position.set(0, -0.015, -0.25);
    }
    const width = 0.21 - i * 0.015;
    const isGold = i === 5 || i === 2;
    const segMesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.036, 0.27),
      isGold ? goldGlowMat : crimsonClothMat,
    );
    segMesh.position.z = -0.125;
    segPivot.add(segMesh);
    scarfParent.add(segPivot);
    scarfSegments.push(segPivot);
    scarfParent = segPivot;
  }

  // --- Back Leather Quiver with 3 Golden-Fletched Arrows ---
  const quiverGroup = new THREE.Group();
  quiverGroup.position.set(-0.14, 1.04, -0.28);
  quiverGroup.rotation.z = 0.42;
  quiverGroup.rotation.x = -0.14;
  const quiverTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.105, 0.082, 0.56, 12),
    leatherMat,
  );
  const quiverRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.105, 0.02, 6, 14),
    bronzeMat,
  );
  quiverRim.rotation.x = Math.PI / 2;
  quiverRim.position.y = 0.27;
  quiverGroup.add(quiverTube, quiverRim);
  for (let i = -1; i <= 1; i++) {
    const arrowShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.22, 6),
      bronzeMat,
    );
    arrowShaft.position.set(i * 0.045, 0.32, (i % 2) * 0.025);
    const fletch = new THREE.Mesh(
      new THREE.ConeGeometry(0.042, 0.14, 5),
      bowStringMat,
    );
    fletch.position.set(i * 0.045, 0.42, (i % 2) * 0.025);
    quiverGroup.add(arrowShaft, fletch);
  }
  bodyPivot.add(quiverGroup);

  // --- Left Arm + Sculpted TubeGeometry Recurve Sun-Bow ---
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.34, 1.18, 0.04);
  const upperArmGeo = new THREE.CapsuleGeometry(0.075, 0.2, 6, 10);
  const bracerGeo = new THREE.CylinderGeometry(0.072, 0.062, 0.22, 10);

  const lArm = new THREE.Mesh(upperArmGeo, tunicMat);
  lArm.rotation.x = Math.PI * 0.46;
  lArm.position.set(0, -0.04, 0.14);
  const lBracer = new THREE.Mesh(bracerGeo, leatherMat);
  lBracer.rotation.x = Math.PI * 0.48;
  lBracer.position.set(0.03, -0.05, 0.34);
  leftArmPivot.add(lArm, lBracer);

  const bowGroup = new THREE.Group();
  bowGroup.position.set(0.08, -0.04, 0.48);

  // True recurve S-profile Sun-Bow sculpted via TubeGeometry
  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.58, -0.04),
    new THREE.Vector3(0, -0.44, 0.16),
    new THREE.Vector3(0, -0.18, 0.24),
    new THREE.Vector3(0, 0, 0.18),
    new THREE.Vector3(0, 0.18, 0.24),
    new THREE.Vector3(0, 0.44, 0.16),
    new THREE.Vector3(0, 0.58, -0.04),
  ]);
  const bowLimbs = new THREE.Mesh(
    new THREE.TubeGeometry(bowCurve, 24, 0.034, 8, false),
    bronzeMat,
  );
  const bowGrip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.044, 0.18, 10),
    leatherMat,
  );
  bowGrip.position.z = 0.18;

  const bowString = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 1.14, 6),
    bowStringMat,
  );
  bowString.position.z = -0.04;

  const nockedArrow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6),
    bowStringMat,
  );
  nockedArrow.rotation.x = Math.PI / 2;
  nockedArrow.position.z = 0.28;

  const bowGlowMat = new THREE.SpriteMaterial({
    map: getGlowSpriteTexture(),
    color: 0xffd27a,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bowGlow = new THREE.Sprite(bowGlowMat);
  bowGlow.position.set(0, 0, 0.22);
  bowGlow.scale.set(0.95, 0.95, 1);

  bowGroup.add(bowLimbs, bowGrip, bowString, nockedArrow, bowGlow);
  leftArmPivot.add(bowGroup);
  bodyPivot.add(leftArmPivot);

  // --- Right Drawing Arm ---
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.34, 1.18, 0.02);
  const rArm = new THREE.Mesh(upperArmGeo, tunicMat);
  rArm.rotation.x = Math.PI * 0.42;
  rArm.position.set(-0.04, -0.05, 0.14);
  const rBracer = new THREE.Mesh(bracerGeo, leatherMat);
  rBracer.rotation.x = Math.PI * 0.44;
  rBracer.position.set(-0.1, -0.06, 0.32);
  rightArmPivot.add(rArm, rBracer);
  bodyPivot.add(rightArmPivot);

  addContactShadow(root, 0.8);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);

  let phase = 0;

  return {
    root,
    updateAnim(moveSpeed: number, dt: number, attackPulse = 0): void {
      const moving = moveSpeed > 0.2;
      phase += dt * (moving ? 11.5 : 3.2);

      if (moving) {
        const stride = Math.sin(phase) * 0.62;
        leftLegPivot.rotation.x = stride;
        rightLegPivot.rotation.x = -stride;
        bodyPivot.position.y = Math.abs(Math.sin(phase)) * 0.09;
        bodyPivot.rotation.x = 0.1;
        cloakPivot.rotation.x = 0.34 + Math.sin(phase * 1.3) * 0.14;
      } else {
        leftLegPivot.rotation.x *= Math.exp(-10 * dt);
        rightLegPivot.rotation.x *= Math.exp(-10 * dt);
        bodyPivot.position.y = Math.sin(phase) * 0.025;
        bodyPivot.rotation.x *= Math.exp(-10 * dt);
        cloakPivot.rotation.x = 0.08 + Math.sin(phase) * 0.05;
      }

      const flowFactor = moving ? 1.0 : 0.35;
      scarfSegments.forEach((seg, idx) => {
        const waveY =
          Math.sin(phase * 0.85 - idx * 0.75) *
          (0.14 + idx * 0.035) *
          flowFactor;
        const waveX = Math.cos(phase * 0.7 - idx * 0.65) * 0.11 * flowFactor;
        const basePitch =
          idx === 0 ? (moving ? -0.15 : -0.64) : moving ? 0.02 : -0.1;
        seg.rotation.x = basePitch + waveX;
        seg.rotation.y = waveY;
      });

      const recoil = Math.min(1, Math.max(0, attackPulse));
      leftArmPivot.rotation.x = -recoil * 0.2;
      rightArmPivot.position.z = 0.02 - recoil * 0.18;
      nockedArrow.visible = recoil < 0.45;
      bowGlow.scale.setScalar(0.85 + recoil * 0.65);
    },
    setHitFlash(active: boolean): void {
      applyFlash(flashRecords, active, PALETTE.player);
    },
    dispose(): void {
      bowGlowMat.dispose();
      disposeObjectTree(root);
    },
  };
}

/**
 * Instantiates a cached CC0 KayKit rigged .glb character with skeletal AnimationMixer,
 * desert-fantasy bone props (Sun-Bow + flowing scarf on Hero, Scimitar on Raider,
 * Tower Shield & Morningstar on Juggernaut, Staff + Wisp on Acolyte, Crown + Twin
 * Greataxes + Runic Rings on Pharaoh Warlord), and independent upper-spine aim twist.
 */
function instantiateKaykitRig(
  key: HumanoidModelKey,
  template: CachedGlbTemplate,
): CharacterRig {
  const root = new THREE.Group();
  const model = cloneSkinnedTemplate(template);

  // Target heights tuned so silhouettes read clearly from top-down camera
  const targetHeight =
    key === 'warlord'
      ? 3.35
      : key === 'juggernaut'
        ? 2.35
        : key === 'hero'
          ? 2.0
          : 1.95;

  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);
  const scale = targetHeight / Math.max(size.y, 0.01);
  model.scale.setScalar(scale);

  const scaledBox = new THREE.Box3().setFromObject(model);
  model.position.y -= scaledBox.min.y;
  root.add(model);

  // Desert Golden Hour tinting & subtle polish
  const tintMap: Record<HumanoidModelKey, number | null> = {
    hero: 0xffe4cf,
    raider: 0xd6c4ea,
    juggernaut: 0xe8c49a,
    acolyte: 0xb6d6f5,
    warlord: 0xffd1b8,
  };
  const tintHex = tintMap[key];
  if (tintHex !== null) {
    const tintColor = new THREE.Color(tintHex);
    model.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const mats = Array.isArray(child.material)
          ? child.material
          : [child.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            m.color.multiply(tintColor);
            m.roughness = Math.min(0.85, Math.max(0.42, m.roughness));
          }
        }
      }
    });
  }

  // Locate real KayKit skeleton bones for weapon/prop attachment & upper-body aiming
  const handLeft = model.getObjectByName('handslot.l') ?? model.getObjectByName('hand.l');
  const handRight = model.getObjectByName('handslot.r') ?? model.getObjectByName('hand.r');
  const chestBone = model.getObjectByName('chest');
  const spineBone = model.getObjectByName('spine');
  const headBone = model.getObjectByName('head');

  const extraDisposables: THREE.Material[] = [];
  const scarfSegments: THREE.Group[] = [];
  let warlordRing1: THREE.Mesh | null = null;
  let warlordRing2: THREE.Mesh | null = null;
  let acolyteWisp: THREE.Sprite | null = null;
  let heroBowGlow: THREE.Sprite | null = null;

  // Attach bespoke Desert Fantasy props directly onto the real skeleton bones!
  if (key === 'hero') {
    const bronzeMat = makeMat(PALETTE.playerBronze, { roughness: 0.32, metalness: 0.55 });
    const stringMat = makeMat(0xfff1c9, { emissive: 0xffc864, emissiveIntensity: 0.85 });
    const crimsonMat = makeMat(0xffffff, {
      map: getRangerClothTexture(),
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const goldMat = makeMat(PALETTE.goldPickup, {
      emissive: 0xd99b26,
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.45,
    });

    if (handLeft) {
      const bow = new THREE.Group();
      const bowCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.68, -0.05),
        new THREE.Vector3(0, -0.5, 0.2),
        new THREE.Vector3(0, 0, 0.24),
        new THREE.Vector3(0, 0.5, 0.2),
        new THREE.Vector3(0, 0.68, -0.05),
      ]);
      const limbs = new THREE.Mesh(
        new THREE.TubeGeometry(bowCurve, 20, 0.04, 8, false),
        bronzeMat,
      );
      const str = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, 1.32, 6),
        stringMat,
      );
      str.position.z = -0.05;
      const bowGlowMat = new THREE.SpriteMaterial({
        map: getGlowSpriteTexture(),
        color: 0xffd27a,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      extraDisposables.push(bowGlowMat);
      heroBowGlow = new THREE.Sprite(bowGlowMat);
      heroBowGlow.position.set(0, 0, 0.24);
      heroBowGlow.scale.set(1.1, 1.1, 1);
      bow.add(limbs, str, heroBowGlow);
      bow.rotation.set(0.2, 0, 0);
      handLeft.add(bow);
    }

    // Flowing 6-segment Journey-style crimson & gold desert scarf anchored on chest bone!
    if (chestBone) {
      let scarfParent: THREE.Object3D = chestBone;
      for (let i = 0; i < 6; i++) {
        const segPivot = new THREE.Group();
        if (i === 0) {
          segPivot.position.set(0.12, 0.36, -0.26);
        } else {
          segPivot.position.set(0, -0.02, -0.28);
        }
        const width = 0.24 - i * 0.018;
        const segMesh = new THREE.Mesh(
          new THREE.BoxGeometry(width, 0.04, 0.3),
          i === 5 || i === 2 ? goldMat : crimsonMat,
        );
        segMesh.position.z = -0.14;
        segPivot.add(segMesh);
        scarfParent.add(segPivot);
        scarfSegments.push(segPivot);
        scarfParent = segPivot;
      }
    }
  } else if (key === 'raider' && handRight) {
    const scimitar = new THREE.Mesh(
      createScimitarGeometry(),
      makeMat(0xe2b661, { roughness: 0.3, metalness: 0.55 }),
    );
    scimitar.scale.setScalar(1.25);
    scimitar.rotation.set(Math.PI * 0.45, 0, 0);
    scimitar.position.set(0, 0.1, 0.42);
    handRight.add(scimitar);
  } else if (key === 'juggernaut') {
    const bronzeMat = makeMat(0xffffff, {
      map: getBronzeArmorTexture(),
      roughness: 0.36,
      metalness: 0.52,
    });
    const goldMat = makeMat(PALETTE.goldPickup, {
      emissive: 0xa6701c,
      emissiveIntensity: 0.25,
      roughness: 0.3,
      metalness: 0.55,
    });
    if (handLeft) {
      const shield = new THREE.Mesh(createTowerShieldGeometry(), bronzeMat);
      shield.scale.setScalar(1.15);
      shield.rotation.y = Math.PI * 0.35;
      shield.position.set(-0.1, 0.1, 0.15);
      handLeft.add(shield);
    }
    if (handRight) {
      const mace = new THREE.Group();
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 1.1, 8),
        makeMat(0x3a2b25, { roughness: 0.65 }),
      );
      shaft.rotation.x = Math.PI * 0.48;
      shaft.position.z = 0.42;
      const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), goldMat);
      head.position.z = 0.92;
      mace.add(shaft, head);
      handRight.add(mace);
    }
  } else if (key === 'acolyte' && handRight) {
    const staff = new THREE.Group();
    const trimMat = makeMat(0xe8bd66, { roughness: 0.32, metalness: 0.5 });
    const orbMat = makeMat(0x9be2ff, {
      emissive: 0x52b6eb,
      emissiveIntensity: 1.0,
      roughness: 0.18,
    });
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 1.9, 8),
      trimMat,
    );
    shaft.rotation.x = Math.PI * 0.48;
    shaft.position.z = 0.48;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), orbMat);
    crystal.position.z = 1.48;
    const wispMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x72d1ff,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    extraDisposables.push(wispMat);
    acolyteWisp = new THREE.Sprite(wispMat);
    acolyteWisp.position.z = 1.48;
    acolyteWisp.scale.set(1.4, 1.4, 1);
    staff.add(shaft, crystal, acolyteWisp);
    handRight.add(staff);
  } else if (key === 'warlord') {
    const goldMat = makeMat(PALETTE.goldPickup, {
      roughness: 0.28,
      metalness: 0.58,
      emissive: 0xc28b28,
      emissiveIntensity: 0.32,
    });
    const darkMat = makeMat(0x2e1724, { roughness: 0.72 });
    const axeGeo = createAxeBladeGeometry();

    if (headBone) {
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.48, 6), goldMat);
      crown.position.y = 0.52;
      headBone.add(crown);
    }

    const mountAxe = (slot: THREE.Object3D | undefined, side: number): void => {
      if (!slot) return;
      const axe = new THREE.Group();
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 1.5, 8),
        darkMat,
      );
      pole.rotation.x = Math.PI * 0.48;
      pole.position.z = 0.48;
      const blade = new THREE.Mesh(axeGeo, goldMat);
      blade.scale.setScalar(0.95);
      blade.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      blade.position.z = 1.05;
      axe.add(pole, blade);
      slot.add(axe);
    };
    mountAxe(handLeft, -1);
    mountAxe(handRight, 1);

    // Orbiting golden runic rings + sun-wisps encircling the Pharaoh Warlord
    const ringMat = makeMat(PALETTE.goldPickup, {
      emissive: 0xe6a83a,
      emissiveIntensity: 0.78,
      roughness: 0.28,
    });
    warlordRing1 = new THREE.Mesh(
      new THREE.TorusGeometry(1.62, 0.075, 10, 32),
      ringMat,
    );
    warlordRing1.rotation.x = Math.PI / 2;
    warlordRing1.position.y = 1.75;
    warlordRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.32, 0.065, 10, 28),
      ringMat,
    );
    warlordRing2.rotation.x = Math.PI / 2.6;
    warlordRing2.position.y = 2.35;

    const wispMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xffce6b,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    extraDisposables.push(wispMat);
    for (const sx of [-1.62, 1.62]) {
      const wisp = new THREE.Sprite(wispMat);
      wisp.position.set(sx, 0, 0);
      wisp.scale.set(1.4, 1.4, 1);
      warlordRing1.add(wisp);
    }
    root.add(warlordRing1, warlordRing2);
  }

  const shadowRadius =
    key === 'warlord'
      ? 1.65
      : key === 'juggernaut'
        ? 1.15
        : key === 'hero'
          ? 0.85
          : 0.78;
  addContactShadow(root, shadowRadius);
  enableShadows(root);

  const flashRecords = collectFlashRecords(root);
  const flashColor =
    key === 'hero' ? PALETTE.player : ENEMY_CONFIGS[key].color;

  // Wire skeletal AnimationMixer
  const mixer = new THREE.AnimationMixer(model);
  const clips = template.animations;
  const findClip = (pattern: RegExp): THREE.AnimationClip | undefined =>
    clips.find((c) => pattern.test(c.name));

  const idleClip = findClip(/^Idle$/i) ?? clips[0];
  const runClip = findClip(/Running_A|Running_B|Walking_A/i) ?? idleClip;
  const attackClip =
    findClip(/2H_Ranged_Shoot|1H_Ranged_Shoot|Spellcast_Shoot|2H_Melee_Attack_Spin|1H_Melee_Attack/i) ??
    undefined;

  const idleAction = idleClip ? mixer.clipAction(idleClip) : null;
  const runAction = runClip ? mixer.clipAction(runClip) : null;
  const attackAction = attackClip ? mixer.clipAction(attackClip) : null;

  idleAction?.play();
  if (attackAction) {
    attackAction.setLoop(THREE.LoopOnce, 1);
    attackAction.clampWhenFinished = false;
  }

  let currentLocomotion: 'idle' | 'run' = 'idle';
  let lastAttackPulse = 0;
  let aimYawOffset = 0;
  let scarfPhase = 0;

  return {
    root,
    setAimYawOffset(deltaYaw: number): void {
      aimYawOffset = Math.max(-1.35, Math.min(1.35, deltaYaw));
    },
    triggerAttack(): void {
      if (attackAction) {
        attackAction.reset().setEffectiveWeight(1).fadeIn(0.06).play();
      }
    },
    updateAnim(moveSpeed: number, dt: number, attackPulse = 0): void {
      const moving = moveSpeed > 0.35;
      const nextLocomotion = moving ? 'run' : 'idle';

      if (nextLocomotion !== currentLocomotion && runAction && idleAction) {
        currentLocomotion = nextLocomotion;
        if (nextLocomotion === 'run') {
          runAction.reset().fadeIn(0.14).play();
          idleAction.fadeOut(0.14);
        } else {
          idleAction.reset().fadeIn(0.14).play();
          runAction.fadeOut(0.14);
        }
      }

      if (runAction && moving) {
        runAction.timeScale = Math.min(1.65, Math.max(0.75, moveSpeed / 5.2));
      }

      if (attackAction && attackPulse > 0.78 && lastAttackPulse <= 0.78) {
        attackAction.reset().setEffectiveWeight(0.95).play();
      }
      lastAttackPulse = attackPulse;

      mixer.update(dt);

      // Apply independent upper-body aim twist AFTER mixer.update so legs keep running cleanly!
      if (Math.abs(aimYawOffset) > 0.01) {
        if (spineBone) spineBone.rotation.y += aimYawOffset * 0.45;
        if (chestBone) chestBone.rotation.y += aimYawOffset * 0.55;
      }

      // Secondary motion on attached desert props
      if (scarfSegments.length > 0) {
        scarfPhase += dt * (moving ? 11.5 : 3.2);
        const flow = moving ? 1.0 : 0.35;
        scarfSegments.forEach((seg, idx) => {
          const waveY =
            Math.sin(scarfPhase * 0.85 - idx * 0.75) *
            (0.14 + idx * 0.035) *
            flow;
          const waveX =
            Math.cos(scarfPhase * 0.7 - idx * 0.65) * 0.11 * flow;
          const basePitch =
            idx === 0 ? (moving ? -0.15 : -0.62) : moving ? 0.02 : -0.1;
          seg.rotation.x = basePitch + waveX;
          seg.rotation.y = waveY;
        });
      }
      if (heroBowGlow) {
        heroBowGlow.scale.setScalar(0.95 + Math.min(1, attackPulse) * 0.65);
      }
      if (acolyteWisp) {
        acolyteWisp.scale.setScalar(1.25 + Math.sin(performance.now() * 0.008) * 0.22);
      }
      if (warlordRing1 && warlordRing2) {
        warlordRing1.rotation.z += dt * 1.4;
        warlordRing2.rotation.z -= dt * 2.1;
        warlordRing2.rotation.y += dt * 1.2;
      }
    },
    setHitFlash(active: boolean): void {
      applyFlash(flashRecords, active, flashColor);
    },
    dispose(): void {
      mixer.stopAllAction();
      for (const m of extraDisposables) m.dispose();
      disposeObjectTree(root);
    },
  };
}

/**
 * Loads the CC0 KayKit Dune Ranger hero GLB (or user drop-in override at
 * `public/assets/models/desert-warrior.glb`) with cached cloning.
 */
export async function loadHeroGlbModel(): Promise<CharacterRig | null> {
  const template = await loadGlbTemplate('hero');
  if (!template) return null;
  return instantiateKaykitRig('hero', template);
}

/**
 * Builds the enemy rig for any of the 7 desert enemies:
 * - Humanoids (`raider`, `juggernaut`, `acolyte`, `warlord`) instantiate the
 *   preloaded CC0 KayKit skeletal `.glb` via SkeletonUtils (instant clone!).
 * - Desert beasts (`jackal`, `viper`, `scorpion`) use our smooth sculpted
 *   organic procedural rigs.
 */
export function buildEnemyRig(kind: EnemyKind): CharacterRig {
  if (
    kind === 'raider' ||
    kind === 'juggernaut' ||
    kind === 'acolyte' ||
    kind === 'warlord'
  ) {
    const cached = getCachedTemplate(kind);
    if (cached) {
      return instantiateKaykitRig(kind, cached);
    }
  }

  const cfg = ENEMY_CONFIGS[kind];
  const baseColor = cfg.color;
  let rig: CharacterRig;
  switch (kind) {
    case 'raider':
      rig = buildRaiderRig(baseColor);
      break;
    case 'jackal':
      rig = buildJackalRig(baseColor);
      break;
    case 'viper':
      rig = buildViperRig(baseColor);
      break;
    case 'scorpion':
      rig = buildScorpionRig(baseColor);
      break;
    case 'juggernaut':
      rig = buildJuggernautRig(baseColor);
      break;
    case 'acolyte':
      rig = buildAcolyteRig(baseColor);
      break;
    case 'warlord':
      rig = buildWarlordRig(baseColor);
      break;
  }
  addContactShadow(rig.root, cfg.radius * 1.15);
  return rig;
}

/**
 * 1. Sand-Wraith Raider: Sculpted LatheGeometry desert cloak, wrapped cowl with glowing
 *    lavender eyes, leather sash, and a true curved ExtrudeGeometry bronze scimitar.
 */
function buildRaiderRig(color: number): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const robeMat = makeMat(color, { roughness: 0.78 });
  const darkWrapMat = makeMat(0x2d2240, { roughness: 0.84 });
  const sashMat = makeMat(0x8e4c5c, { roughness: 0.74 });
  const bronzeMat = makeMat(0xdcb05c, { roughness: 0.32, metalness: 0.55 });
  const eyeMat = makeMat(0xe8d9ff, {
    emissive: 0xc292ff,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });

  // Articulated legs
  const legGeo = new THREE.CapsuleGeometry(0.095, 0.28, 6, 10);
  const leftLeg = new THREE.Mesh(legGeo, darkWrapMat);
  leftLeg.position.set(-0.15, 0.28, 0);
  const rightLeg = new THREE.Mesh(legGeo, darkWrapMat);
  rightLeg.position.set(0.15, 0.28, 0);
  body.add(leftLeg, rightLeg);

  // Flared LatheGeometry desert raider coat
  const coatProfile = [
    new THREE.Vector2(0.42, 0.0),
    new THREE.Vector2(0.32, 0.26),
    new THREE.Vector2(0.24, 0.46),
    new THREE.Vector2(0.32, 0.72),
    new THREE.Vector2(0.24, 0.88),
  ];
  const coat = new THREE.Mesh(new THREE.LatheGeometry(coatProfile, 16), robeMat);
  coat.position.y = 0.28;
  body.add(coat);

  const sash = new THREE.Mesh(
    new THREE.TorusGeometry(0.25, 0.06, 8, 16),
    sashMat,
  );
  sash.rotation.x = Math.PI / 2;
  sash.position.y = 0.74;
  body.add(sash);

  // Shadowed head framed by an open desert cowl
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.32;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), darkWrapMat);
  const cowl = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.245,
      14,
      12,
      Math.PI * 0.78,
      Math.PI * 1.44,
      0.06,
      Math.PI * 0.76,
    ),
    robeMat,
  );
  cowl.position.set(0, 0.04, -0.04);
  const browWrap = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.048, 8, 18),
    sashMat,
  );
  browWrap.rotation.x = Math.PI * 0.45;
  browWrap.position.y = 0.09;

  const eyeGeo = new THREE.SphereGeometry(0.036, 8, 8);
  const lEye = new THREE.Mesh(eyeGeo, eyeMat);
  lEye.position.set(-0.068, 0.02, 0.175);
  const rEye = new THREE.Mesh(eyeGeo, eyeMat);
  rEye.position.set(0.068, 0.02, 0.175);
  headGroup.add(head, cowl, browWrap, lEye, rEye);
  body.add(headGroup);

  // Right arm swinging a curved ExtrudeGeometry Scimitar
  const weaponArm = new THREE.Group();
  weaponArm.position.set(0.32, 1.04, 0.04);
  const arm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.075, 0.26, 6, 10),
    darkWrapMat,
  );
  arm.rotation.x = Math.PI * 0.42;
  arm.position.set(0, -0.06, 0.18);

  const scimitar = new THREE.Mesh(createScimitarGeometry(), bronzeMat);
  scimitar.rotation.x = Math.PI * 0.44;
  scimitar.rotation.z = -0.2;
  scimitar.position.set(0.04, 0.06, 0.62);
  weaponArm.add(arm, scimitar);
  body.add(weaponArm);

  enableShadows(root);
  const flash = collectFlashRecords(root);
  let t = Math.random() * 6;

  return {
    root,
    updateAnim(moveSpeed: number, dt: number): void {
      t += dt * (moveSpeed > 0.2 ? 10.5 : 3);
      leftLeg.position.z = Math.sin(t) * 0.15;
      rightLeg.position.z = -Math.sin(t) * 0.15;
      body.position.y = Math.abs(Math.sin(t)) * 0.08;
      weaponArm.rotation.x = Math.sin(t * 1.35) * 0.42;
    },
    setHitFlash: (active) => applyFlash(flash, active, color),
    dispose: () => disposeObjectTree(root),
  };
}

/**
 * 2. Dune Jackal: Contoured organic quadruped hound with ribcage, tucked waist,
 *    muscular haunches, sculpted canine snout & swept ears, bushy curved tail,
 *    and 4 articulated 2-segment galloping legs with paws.
 */
function buildJackalRig(color: number): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const furMat = makeMat(color, { roughness: 0.78 });
  const darkFurMat = makeMat(0x4c2e1f, { roughness: 0.82 });
  const bellyMat = makeMat(0xd9b388, { roughness: 0.82 });
  const eyeMat = makeMat(0xffe184, {
    emissive: 0xffa62b,
    emissiveIntensity: 0.95,
  });

  // Contoured canine chest, tucked waist & rear haunches
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), furMat);
  chest.scale.set(0.9, 0.95, 1.35);
  chest.position.set(0, 0.58, 0.24);

  const waist = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.16, 0.34, 6, 12),
    bellyMat,
  );
  waist.rotation.x = Math.PI / 2;
  waist.position.set(0, 0.55, -0.05);

  const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), furMat);
  haunch.scale.set(0.9, 0.96, 1.2);
  haunch.position.set(0, 0.57, -0.34);

  const ruff = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.36, 12),
    darkFurMat,
  );
  ruff.rotation.x = Math.PI * 0.42;
  ruff.position.set(0, 0.68, 0.44);
  body.add(chest, waist, haunch, ruff);

  // Sculpted jackal head, tapered snout, lower jaw & tall pointed ears
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.78, 0.62);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), furMat);
  cranium.scale.set(0.9, 0.88, 1.15);

  const snout = new THREE.Mesh(
    new THREE.ConeGeometry(0.095, 0.34, 10),
    darkFurMat,
  );
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.03, 0.22);

  const noseTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.035, 8, 8),
    makeMat(0x1f1512, { roughness: 0.35 }),
  );
  noseTip.position.set(0, -0.02, 0.39);

  const earGeo = new THREE.ConeGeometry(0.06, 0.28, 8);
  const lEar = new THREE.Mesh(earGeo, darkFurMat);
  lEar.position.set(-0.085, 0.21, -0.03);
  lEar.rotation.z = 0.14;
  lEar.rotation.x = -0.15;
  const rEar = new THREE.Mesh(earGeo, darkFurMat);
  rEar.position.set(0.085, 0.21, -0.03);
  rEar.rotation.z = -0.14;
  rEar.rotation.x = -0.15;

  const eyeGeo = new THREE.SphereGeometry(0.034, 8, 8);
  const lEye = new THREE.Mesh(eyeGeo, eyeMat);
  lEye.position.set(-0.085, 0.045, 0.12);
  const rEye = new THREE.Mesh(eyeGeo, eyeMat);
  rEye.position.set(0.085, 0.045, 0.12);

  headGroup.add(cranium, snout, noseTip, lEar, rEar, lEye, rEye);
  body.add(headGroup);

  // Curved TubeGeometry bushy jackal tail
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.58, -0.52),
    new THREE.Vector3(0, 0.62, -0.78),
    new THREE.Vector3(0, 0.48, -0.96),
  ]);
  const tail = new THREE.Mesh(
    new THREE.TubeGeometry(tailCurve, 10, 0.065, 8, false),
    darkFurMat,
  );
  body.add(tail);

  // 4 articulated 2-segment galloping legs with paws
  const buildPawLeg = (x: number, z: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(x, 0.5, z);
    const upper = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.062, 0.18, 5, 8),
      furMat,
    );
    upper.position.y = -0.13;
    const lower = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.048, 0.2, 5, 8),
      darkFurMat,
    );
    lower.position.set(0, -0.34, 0.03);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), darkFurMat);
    paw.scale.set(1, 0.6, 1.35);
    paw.position.set(0, -0.46, 0.06);
    legPivot.add(upper, lower, paw);
    return legPivot;
  };

  const frontLeft = buildPawLeg(-0.17, 0.34);
  const frontRight = buildPawLeg(0.17, 0.34);
  const backLeft = buildPawLeg(-0.17, -0.36);
  const backRight = buildPawLeg(0.17, -0.36);
  body.add(frontLeft, frontRight, backLeft, backRight);

  enableShadows(root);
  const flash = collectFlashRecords(root);
  let t = Math.random() * 6;

  return {
    root,
    updateAnim(moveSpeed: number, dt: number): void {
      t += dt * (moveSpeed > 0.2 ? 15.5 : 4);
      const gallop = Math.sin(t) * 0.62;
      frontLeft.rotation.x = gallop;
      frontRight.rotation.x = gallop * 0.85 + 0.15;
      backLeft.rotation.x = -gallop;
      backRight.rotation.x = -gallop * 0.85 - 0.15;
      body.position.y = Math.abs(Math.sin(t)) * 0.12;
      tail.rotation.y = Math.sin(t * 1.2) * 0.25;
    },
    setHitFlash: (active) => applyFlash(flash, active, color),
    dispose: () => disposeObjectTree(root),
  };
}

/**
 * 3. Sand-Viper: Diamond-scaled emerald serpent with sculpted wide cobra hood,
 *    contoured head, twin white fangs, forked tongue, and 7 smooth undulating segments.
 */
function buildViperRig(color: number): CharacterRig {
  const root = new THREE.Group();

  const scaleTex = getViperScaleTexture();
  const scaleMat = makeMat(0xffffff, {
    map: scaleTex,
    roughness: 0.45,
    metalness: 0.12,
  });
  const bellyMat = makeMat(0xe5d09b, { roughness: 0.65 });
  const eyeMat = makeMat(0xffd466, {
    emissive: 0xf5a623,
    emissiveIntensity: 0.95,
  });
  const fangMat = makeMat(0xfff9ee, { roughness: 0.25 });
  const tongueMat = makeMat(PALETTE.player, { roughness: 0.45 });

  // Head & sculpted flared cobra hood (ExtrudeGeometry)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.62, 0.56);

  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(0, -0.34);
  hoodShape.bezierCurveTo(0.42, -0.2, 0.46, 0.22, 0, 0.34);
  hoodShape.bezierCurveTo(-0.46, 0.22, -0.42, -0.2, 0, -0.34);
  const hoodMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(hoodShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    }),
    scaleMat,
  );
  hoodMesh.position.set(0, -0.06, -0.06);
  headGroup.add(hoodMesh);

  // Contoured viper skull
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), scaleMat);
  head.scale.set(1.05, 0.72, 1.55);
  head.position.set(0, 0.16, 0.16);
  headGroup.add(head);

  // Twin curved fangs & glowing gold eyes
  const fangGeo = new THREE.ConeGeometry(0.025, 0.12, 6);
  const eyeGeo = new THREE.SphereGeometry(0.042, 8, 8);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.12, 0.21, 0.22);
    headGroup.add(eye);

    const fang = new THREE.Mesh(fangGeo, fangMat);
    fang.rotation.x = Math.PI;
    fang.position.set(side * 0.065, 0.06, 0.36);
    headGroup.add(fang);
  }

  const tongue = new THREE.Mesh(
    new THREE.BoxGeometry(0.035, 0.015, 0.28),
    tongueMat,
  );
  tongue.position.set(0, 0.1, 0.48);
  headGroup.add(tongue);
  root.add(headGroup);

  // 7 smooth overlapping tapered serpentine segments
  const segments: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const r = Math.max(0.075, 0.25 - i * 0.027);
    const seg = new THREE.Mesh(
      new THREE.SphereGeometry(r, 12, 10),
      i % 2 === 0 ? scaleMat : bellyMat,
    );
    seg.scale.set(1.0, 0.82, 1.45);
    const y = i === 0 ? 0.36 : Math.max(0.14, 0.3 - i * 0.025);
    seg.position.set(0, y, 0.22 - i * 0.27);
    root.add(seg);
    segments.push(seg);
  }

  enableShadows(root);
  const flash = collectFlashRecords(root);
  let t = Math.random() * 6;

  return {
    root,
    updateAnim(moveSpeed: number, dt: number): void {
      t += dt * (moveSpeed > 0.2 ? 12.5 : 4.5);
      headGroup.position.x = Math.sin(t) * 0.12;
      headGroup.rotation.y = Math.cos(t) * 0.22;
      tongue.scale.z = 0.6 + Math.abs(Math.sin(t * 2.2)) * 0.65;
      segments.forEach((seg, idx) => {
        seg.position.x = Math.sin(t - (idx + 1) * 0.72) * (0.17 + idx * 0.035);
      });
    },
    setHitFlash: (active) => applyFlash(flash, active, color),
    dispose: () => disposeObjectTree(root),
  };
}

/**
 * 4. Giant Desert Scorpion: Glossy striped chitin carapace plates, 6 curved
 *    TubeGeometry arachnid legs, twin articulated snapping pincer claws, and
 *    a gracefully arching 5-segment TubeGeometry tail with curved glowing stinger.
 */
function buildScorpionRig(color: number): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const chitinTex = getChitinTexture();
  const chitinMat = makeMat(0xffffff, {
    map: chitinTex,
    roughness: 0.36,
    metalness: 0.18,
  });
  const darkChitinMat = makeMat(0x541b1b, { roughness: 0.42, metalness: 0.16 });
  const venomMat = makeMat(0xffdc75, {
    emissive: 0xe6a83a,
    emissiveIntensity: 0.95,
    roughness: 0.22,
  });

  // Layered smooth segmented carapace
  for (let i = 0; i < 4; i++) {
    const plate = new THREE.Mesh(
      new THREE.SphereGeometry(0.42 - Math.abs(i - 1.3) * 0.06, 14, 10),
      i % 2 === 0 ? chitinMat : darkChitinMat,
    );
    plate.scale.set(1.18, 0.52, 0.85);
    plate.position.set(0, 0.42 + (i === 1 ? 0.05 : 0), 0.36 - i * 0.32);
    body.add(plate);
  }

  // 6 curved TubeGeometry arachnid legs (3 per side)
  const legPivots: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.38, 0.38, 0.3 - i * 0.3);
      const legCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.34, 0.2, 0.06 - i * 0.05),
        new THREE.Vector3(side * 0.56, -0.34, 0.08 - i * 0.08),
      ]);
      const legMesh = new THREE.Mesh(
        new THREE.TubeGeometry(legCurve, 10, 0.052, 7, false),
        darkChitinMat,
      );
      pivot.add(legMesh);
      body.add(pivot);
      legPivots.push(pivot);
    }
  }

  // Twin curved pincer arms with snapping upper/lower claw jaws
  const buildPincer = (side: number): THREE.Group => {
    const pincer = new THREE.Group();
    pincer.position.set(side * 0.4, 0.44, 0.52);

    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.28, 0.05, 0.26),
      new THREE.Vector3(side * 0.16, 0.06, 0.56),
    ]);
    const arm = new THREE.Mesh(
      new THREE.TubeGeometry(armCurve, 10, 0.085, 8, false),
      chitinMat,
    );
    const palm = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 10),
      chitinMat,
    );
    palm.scale.set(0.95, 0.72, 1.35);
    palm.position.set(side * 0.14, 0.06, 0.62);

    const outerJaw = new THREE.Mesh(
      new THREE.ConeGeometry(0.065, 0.34, 8),
      darkChitinMat,
    );
    outerJaw.rotation.x = Math.PI * 0.48;
    outerJaw.rotation.z = side * 0.25;
    outerJaw.position.set(side * 0.2, 0.06, 0.86);

    const innerJaw = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.28, 8),
      darkChitinMat,
    );
    innerJaw.rotation.x = Math.PI * 0.48;
    innerJaw.rotation.z = -side * 0.25;
    innerJaw.position.set(side * 0.06, 0.06, 0.84);

    pincer.add(arm, palm, outerJaw, innerJaw);
    return pincer;
  };
  const leftPincer = buildPincer(-1);
  const rightPincer = buildPincer(1);
  body.add(leftPincer, rightPincer);

  // Gracefully arching curved tail (TubeGeometry) + segmented rings + glowing stinger
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.48, -0.58);

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.28, -0.4),
    new THREE.Vector3(0, 0.82, -0.48),
    new THREE.Vector3(0, 1.16, -0.14),
    new THREE.Vector3(0, 1.06, 0.26),
  ]);
  const tailMesh = new THREE.Mesh(
    new THREE.TubeGeometry(tailCurve, 18, 0.11, 10, false),
    chitinMat,
  );
  const venomBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 10),
    venomMat,
  );
  venomBulb.position.set(0, 1.04, 0.3);
  const stingerTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.075, 0.32, 8),
    venomMat,
  );
  stingerTip.rotation.x = Math.PI * 0.72;
  stingerTip.position.set(0, 0.94, 0.48);

  tailPivot.add(tailMesh, venomBulb, stingerTip);
  body.add(tailPivot);

  enableShadows(root);
  const flash = collectFlashRecords(root);
  let t = Math.random() * 6;

  return {
    root,
    updateAnim(moveSpeed: number, dt: number): void {
      t += dt * (moveSpeed > 0.2 ? 13.5 : 3.5);
      legPivots.forEach((p, idx) => {
        p.rotation.y = Math.sin(t + idx * 1.4) * 0.26;
      });
      leftPincer.rotation.y = 0.12 + Math.sin(t * 0.8) * 0.16;
      rightPincer.rotation.y = -0.12 - Math.sin(t * 0.8) * 0.16;
      tailPivot.rotation.x = Math.sin(t * 0.65) * 0.14;
    },
    setHitFlash: (active) => applyFlash(flash, active, color),
    dispose: () => disposeObjectTree(root),
  };
}

/**
 * 5. Brass Juggernaut: Hulking riveted bronze desert knight with fluted domed helm,
 *    scarlet crest plume, layered pauldrons, curved ExtrudeGeometry engraved Tower
 *    Shield, and spiked morningstar mace.
 */
function buildJuggernautRig(color: number): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const armorTex = getBronzeArmorTexture();
  const bronzeMat = makeMat(0xffffff, {
    map: armorTex,
    roughness: 0.38,
    metalness: 0.52,
  });
  const darkIronMat = makeMat(0x3a2b25, { roughness: 0.65, metalness: 0.3 });
  const goldMat = makeMat(PALETTE.goldPickup, {
    roughness: 0.3,
    metalness: 0.55,
    emissive: 0xa6701c,
    emissiveIntensity: 0.22,
  });
  const plumeMat = makeMat(PALETTE.bannerCrimson, { roughness: 0.72 });

  // Heavy greaved legs
  const buildGreave = (side: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.32, 0.66, 0);
    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.18, 0.34, 12),
      darkIronMat,
    );
    thigh.position.y = -0.18;
    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 0.38, 12),
      bronzeMat,
    );
    shin.position.y = -0.48;
    leg.add(thigh, shin);
    return leg;
  };
  const leftLeg = buildGreave(-1);
  const rightLeg = buildGreave(1);
  body.add(leftLeg, rightLeg);

  // Sculpted barrel-chested LatheGeometry breastplate
  const chestProfile = [
    new THREE.Vector2(0.48, 0.0),
    new THREE.Vector2(0.42, 0.25),
    new THREE.Vector2(0.64, 0.72),
    new THREE.Vector2(0.56, 1.02),
    new THREE.Vector2(0.32, 1.14),
  ];
  const torso = new THREE.Mesh(
    new THREE.LatheGeometry(chestProfile, 16),
    bronzeMat,
  );
  torso.position.y = 0.6;
  body.add(torso);

  // Layered curved shoulder pauldrons
  const pauldronGeo = new THREE.SphereGeometry(
    0.36,
    14,
    10,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.65,
  );
  const lPauldron = new THREE.Mesh(pauldronGeo, bronzeMat);
  lPauldron.position.set(-0.68, 1.5, 0);
  lPauldron.rotation.z = 0.45;
  const rPauldron = new THREE.Mesh(pauldronGeo, bronzeMat);
  rPauldron.position.set(0.68, 1.5, 0);
  rPauldron.rotation.z = -0.45;
  body.add(lPauldron, rPauldron);

  // Fluted domed desert knight helmet + glowing visor + flowing scarlet plume
  const helmGroup = new THREE.Group();
  helmGroup.position.y = 1.9;
  const helmDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 16, 12),
    bronzeMat,
  );
  helmDome.scale.set(0.95, 1.08, 1.0);
  const helmRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.3, 0.045, 8, 18),
    goldMat,
  );
  helmRim.rotation.x = Math.PI / 2;
  helmRim.position.y = -0.06;
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.06, 0.06),
    makeMat(0xffd27a, { emissive: 0xffa62b, emissiveIntensity: 1.0 }),
  );
  visor.position.set(0, 0.02, 0.29);
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 8), goldMat);
  finial.position.y = 0.44;
  const plumeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.38, -0.02),
    new THREE.Vector3(0, 0.44, -0.3),
    new THREE.Vector3(0, 0.14, -0.5),
  ]);
  const plume = new THREE.Mesh(
    new THREE.TubeGeometry(plumeCurve, 10, 0.075, 8, false),
    plumeMat,
  );
  helmGroup.add(helmDome, helmRim, visor, finial, plume);
  body.add(helmGroup);

  // Left arm: curved ExtrudeGeometry engraved Tower Shield
  const shieldArm = new THREE.Group();
  shieldArm.position.set(-0.76, 1.18, 0.36);
  const shieldMesh = new THREE.Mesh(createTowerShieldGeometry(), bronzeMat);
  shieldMesh.rotation.y = Math.PI * 0.24;
  const shieldBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), goldMat);
  shieldBoss.position.set(0.08, 0.06, 0.12);
  shieldArm.add(shieldMesh, shieldBoss);
  body.add(shieldArm);

  // Right arm: spiked heavy Morningstar Mace
  const maceArm = new THREE.Group();
  maceArm.position.set(0.76, 1.24, 0.16);
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 1.05, 8),
    darkIronMat,
  );
  handle.rotation.x = Math.PI * 0.36;
  handle.position.set(0, -0.08, 0.42);
  const maceCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 10),
    goldMat,
  );
  maceCore.position.set(0, 0.08, 0.84);
  const spikeGeo = new THREE.ConeGeometry(0.055, 0.2, 6);
  for (let s = 0; s < 6; s++) {
    const a = (s / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(spikeGeo, darkIronMat);
    spike.position.set(
      Math.cos(a) * 0.24,
      0.08 + Math.sin(a) * 0.24,
      0.84,
    );
    spike.rotation.z = a - Math.PI / 2;
    maceArm.add(spike);
  }
  maceArm.add(handle, maceCore);
  body.add(maceArm);

  enableShadows(root);
  const flash = collectFlashRecords(root);
  let t = Math.random() * 6;

  return {
    root,
    updateAnim(moveSpeed: number, dt: number): void {
      t += dt * (moveSpeed > 0.2 ? 6.5 : 2.2);
      leftLeg.rotation.x = Math.sin(t) * 0.32;
      rightLeg.rotation.x = -Math.sin(t) * 0.32;
      body.rotation.z = Math.sin(t) * 0.055;
      body.position.y = Math.abs(Math.sin(t)) * 0.07;
      maceArm.rotation.x = Math.sin(t) * 0.26;
    },
    setHitFlash: (active) => applyFlash(flash, active, color),
    dispose: () => disposeObjectTree(root),
  };
}

/**
 * 6. Sun-Cult Acolyte: Sculpted LatheGeometry flowing sapphire-and-gold robe,
 *    gilded solar mask, sweeping curved TubeGeometry crescent horns, and ornate
 *    crook-staff crowned with a spinning arcane crystal & glowing wisp.
 */
function buildAcolyteRig(color: number): CharacterRig {
  const root = new THREE.Group();
  const hoverGroup = new THREE.Group();
  root.add(hoverGroup);

  const robeMat = makeMat(color, { roughness: 0.72 });
  const trimMat = makeMat(0xe8bd66, { roughness: 0.32, metalness: 0.5 });
  const maskMat = makeMat(0x212c3d, { roughness: 0.45, metalness: 0.25 });
  const orbMat = makeMat(0x9be2ff, {
    emissive: 0x52b6eb,
    emissiveIntensity: 1.0,
    roughness: 0.18,
  });

  // Sculpted flaring sorcerer robe (LatheGeometry)
  const robeProfile = [
    new THREE.Vector2(0.52, 0.0),
    new THREE.Vector2(0.38, 0.42),
    new THREE.Vector2(0.24, 0.85),
    new THREE.Vector2(0.34, 1.15),
    new THREE.Vector2(0.18, 1.32),
  ];
  const robe = new THREE.Mesh(new THREE.LatheGeometry(robeProfile, 18), robeMat);
  robe.position.y = 0.14;
  hoverGroup.add(robe);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.3, 0.06, 8, 20),
    trimMat,
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.32;
  hoverGroup.add(collar);

  // Gilded face mask + sweeping TubeGeometry crescent horns
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), maskMat);
  head.position.y = 1.56;
  hoverGroup.add(head);

  const hornCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 2.02, 0),
    new THREE.Vector3(-0.24, 1.74, 0),
    new THREE.Vector3(0, 1.66, 0),
    new THREE.Vector3(0.24, 1.74, 0),
    new THREE.Vector3(0.34, 2.02, 0),
  ]);
  const horns = new THREE.Mesh(
    new THREE.TubeGeometry(hornCurve, 18, 0.042, 8, false),
    trimMat,
  );
  hoverGroup.add(horns);

  const sunDisc = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), orbMat);
  sunDisc.position.set(0, 1.94, 0);
  hoverGroup.add(sunDisc);

  // Ornate curved crook-staff + glowing crystal + additive wisp
  const staffGroup = new THREE.Group();
  staffGroup.position.set(0.46, 0.96, 0.24);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 1.68, 8),
    trimMat,
  );
  const crookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.8, 0),
    new THREE.Vector3(0, 1.15, 0.12),
    new THREE.Vector3(0, 1.24, -0.14),
    new THREE.Vector3(0, 1.04, -0.2),
  ]);
  const crook = new THREE.Mesh(
    new THREE.TubeGeometry(crookCurve, 14, 0.034, 8, false),
    trimMat,
  );
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), orbMat);
  crystal.position.set(0, 1.02, -0.02);

  const wispMat = new THREE.SpriteMaterial({
    map: getGlowSpriteTexture(),
    color: 0x72d1ff,
    transparent: true,
    opacity: 0.76,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const staffWisp = new THREE.Sprite(wispMat);
  staffWisp.position.copy(crystal.position);
  staffWisp.scale.set(1.3, 1.3, 1);
  staffGroup.add(shaft, crook, crystal, staffWisp);
  hoverGroup.add(staffGroup);

  enableShadows(root);
  const flash = collectFlashRecords(root);
  let t = Math.random() * 6;

  return {
    root,
    updateAnim(_moveSpeed: number, dt: number): void {
      t += dt * 3.6;
      hoverGroup.position.y = 0.14 + Math.sin(t) * 0.11;
      crystal.rotation.y += dt * 3.2;
      sunDisc.rotation.y -= dt * 2.5;
      staffWisp.scale.setScalar(1.15 + Math.sin(t * 2.2) * 0.22);
    },
    setHitFlash: (active) => applyFlash(flash, active, color),
    dispose: () => {
      wispMat.dispose();
      disposeObjectTree(root);
    },
  };
}

/**
 * 7. Pharaoh Warlord (Mini-Boss): Towering desert sovereign with striped Nemes
 *    headdress, golden cobra uraeus crest, sculpted royal armor, twin curved
 *    ExtrudeGeometry crescent greataxes, and twin glowing runic rings with sun-wisps.
 */
function buildWarlordRig(color: number): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const nemesTex = getPharaohNemesTexture();
  const nemesMat = makeMat(0xffffff, {
    map: nemesTex,
    roughness: 0.45,
    metalness: 0.28,
  });
  const royalMat = makeMat(color, { roughness: 0.62, metalness: 0.14 });
  const goldMat = makeMat(PALETTE.goldPickup, {
    roughness: 0.28,
    metalness: 0.56,
    emissive: 0xc28b28,
    emissiveIntensity: 0.28,
  });
  const darkMat = makeMat(0x2e1724, { roughness: 0.72 });

  // Towering armored legs
  const legGeo = new THREE.CapsuleGeometry(0.24, 0.56, 6, 12);
  const leftLeg = new THREE.Mesh(legGeo, darkMat);
  leftLeg.position.set(-0.42, 0.48, 0);
  const rightLeg = new THREE.Mesh(legGeo, darkMat);
  rightLeg.position.set(0.42, 0.48, 0);
  body.add(leftLeg, rightLeg);

  // Sculpted heroic LatheGeometry armored torso + royal kilt
  const torsoProfile = [
    new THREE.Vector2(0.72, 0.0),
    new THREE.Vector2(0.56, 0.45),
    new THREE.Vector2(0.88, 1.15),
    new THREE.Vector2(0.74, 1.48),
    new THREE.Vector2(0.36, 1.62),
  ];
  const torso = new THREE.Mesh(
    new THREE.LatheGeometry(torsoProfile, 16),
    royalMat,
  );
  torso.position.y = 0.74;
  body.add(torso);

  const chestSun = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.34, 0),
    goldMat,
  );
  chestSun.scale.set(1.1, 1.1, 0.5);
  chestSun.position.set(0, 1.72, 0.78);
  body.add(chestSun);

  // Sculpted Pharaoh mask, striped Nemes headdress & golden uraeus crown
  const headGroup = new THREE.Group();
  headGroup.position.y = 2.58;
  const mask = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), goldMat);
  mask.scale.set(0.92, 1.12, 0.96);

  const pharaohBeard = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.04, 0.34, 8),
    goldMat,
  );
  pharaohBeard.position.set(0, -0.34, 0.22);

  // Flared striped Nemes wings
  const nemesShape = new THREE.Shape();
  nemesShape.moveTo(0, 0.48);
  nemesShape.quadraticCurveTo(0.68, 0.36, 0.78, -0.45);
  nemesShape.lineTo(0.32, -0.52);
  nemesShape.lineTo(-0.32, -0.52);
  nemesShape.lineTo(-0.78, -0.45);
  nemesShape.quadraticCurveTo(-0.68, 0.36, 0, 0.48);
  const nemes = new THREE.Mesh(
    new THREE.ExtrudeGeometry(nemesShape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 2,
    }),
    nemesMat,
  );
  nemes.position.set(0, 0.02, -0.2);

  const uraeus = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.52, 8),
    goldMat,
  );
  uraeus.position.set(0, 0.56, 0.22);
  headGroup.add(mask, pharaohBeard, nemes, uraeus);
  body.add(headGroup);

  // Twin curved ExtrudeGeometry Crescent Greataxes
  const axeBladeGeo = createAxeBladeGeometry();
  const makeAxe = (side: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 1.04, 1.82, 0.18);

    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 12, 10),
      goldMat,
    );
    arm.add(pauldron);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 1.75, 8),
      darkMat,
    );
    pole.rotation.x = Math.PI * 0.32;
    pole.position.set(0, -0.22, 0.48);

    const blade = new THREE.Mesh(axeBladeGeo, goldMat);
    blade.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    blade.position.set(0, 0.02, 1.15);

    arm.add(pole, blade);
    return arm;
  };
  const leftAxe = makeAxe(-1);
  const rightAxe = makeAxe(1);
  body.add(leftAxe, rightAxe);

  // Twin counter-rotating floating golden runic rings + orbiting sun-wisps
  const ringMat = makeMat(PALETTE.goldPickup, {
    emissive: 0xe6a83a,
    emissiveIntensity: 0.78,
    roughness: 0.28,
  });
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(1.56, 0.075, 10, 32),
    ringMat,
  );
  ring1.rotation.x = Math.PI / 2;
  ring1.position.y = 1.7;
  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(1.28, 0.065, 10, 28),
    ringMat,
  );
  ring2.rotation.x = Math.PI / 2.6;
  ring2.position.y = 2.25;

  const bossWispMat = new THREE.SpriteMaterial({
    map: getGlowSpriteTexture(),
    color: 0xffce6b,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const wisp1 = new THREE.Sprite(bossWispMat);
  wisp1.position.set(1.56, 0, 0);
  wisp1.scale.set(1.4, 1.4, 1);
  ring1.add(wisp1);

  const wisp2 = new THREE.Sprite(bossWispMat);
  wisp2.position.set(-1.56, 0, 0);
  wisp2.scale.set(1.4, 1.4, 1);
  ring1.add(wisp2);

  root.add(ring1, ring2);

  enableShadows(root);
  const flash = collectFlashRecords(root);
  let t = 0;

  return {
    root,
    updateAnim(moveSpeed: number, dt: number): void {
      t += dt * (moveSpeed > 0.2 ? 5.6 : 2.2);
      leftLeg.position.z = Math.sin(t) * 0.24;
      rightLeg.position.z = -Math.sin(t) * 0.24;
      body.position.y = Math.abs(Math.sin(t)) * 0.1;
      leftAxe.rotation.x = Math.sin(t) * 0.34;
      rightAxe.rotation.x = -Math.sin(t) * 0.34;
      ring1.rotation.z += dt * 1.4;
      ring2.rotation.z -= dt * 2.1;
      ring2.rotation.y += dt * 1.2;
    },
    setHitFlash: (active) => applyFlash(flash, active, color),
    dispose: () => {
      bossWispMat.dispose();
      disposeObjectTree(root);
    },
  };
}
