import * as THREE from 'three';
import { getJourneyRuneHaloTexture } from '../game/charTextures';
import { PALETTE } from '../game/constants';
import {
  getContactShadowTexture,
  getGlowSpriteTexture,
} from '../game/textures';
import type { EnemyKind } from '../game/types';
import { createJourneyClothMaterial } from './clothShader';
import type { CharacterRig } from './models';

interface FlashRecord {
  material: THREE.MeshStandardMaterial;
  baseColor: number;
  baseEmissive: number;
  baseEmissiveIntensity: number;
}

type V3 = [number, number, number];

/* ============================================================================
 * CACHED PROCEDURAL VOLCANIC CANVAS TEXTURES
 * Shared across all Volcanic rigs; NEVER disposed by per-rig dispose().
 * ========================================================================== */

function makeTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts?: { srgb?: boolean; clampV?: boolean },
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const tex = new THREE.CanvasTexture(c);
  if (opts?.srgb !== false) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = opts?.clampV ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function gradFill(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  stops: Array<[number, string]>,
  diag = false,
): void {
  const g = ctx.createLinearGradient(0, 0, diag ? w : 0, h);
  for (const [t, col] of stops) g.addColorStop(t, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

let forgeRobeTex: THREE.CanvasTexture | null = null;
function getForgemasterRobeTexture(): THREE.CanvasTexture {
  if (forgeRobeTex) return forgeRobeTex;
  forgeRobeTex = makeTex(512, 512, (ctx, s) => {
    gradFill(ctx, s, s, [[0, '#2f2228'], [0.48, '#1f151b'], [0.82, '#150d12'], [1, '#260e0b']]);
    ctx.fillStyle = 'rgba(255, 165, 92, 0.05)';
    for (let i = 0; i < s; i += 6) {
      ctx.fillRect(0, i, s, 1);
      ctx.fillRect(i, 0, 1, s);
    }
    ctx.fillStyle = '#f5b852';
    ctx.fillRect(0, s - 82, s, 8);
    ctx.fillRect(0, s - 20, s, 10);
    ctx.fillStyle = '#240b09';
    ctx.fillRect(0, s - 74, s, 54);
    ctx.strokeStyle = '#ff7226';
    ctx.fillStyle = '#ffd573';
    ctx.lineWidth = 3.2;
    for (let x = 16; x < s; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, s - 47);
      ctx.lineTo(x + 14, s - 66);
      ctx.lineTo(x + 28, s - 47);
      ctx.lineTo(x + 14, s - 28);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + 14, s - 47, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(245, 184, 82, 0.9)';
    ctx.fillRect(s * 0.5 - 6, 0, 12, s - 82);
    ctx.fillStyle = '#ff6a22';
    ctx.fillRect(s * 0.5 - 2, 0, 4, s - 82);
    ctx.fillStyle = '#f5b852';
    ctx.fillRect(0, 18, s, 7);
  });
  return forgeRobeTex;
}

let cinderScarfTex: THREE.CanvasTexture | null = null;
function getCinderScarfTexture(): THREE.CanvasTexture {
  if (cinderScarfTex) return cinderScarfTex;
  cinderScarfTex = makeTex(128, 512, (ctx, w, h) => {
    gradFill(ctx, w, h, [[0, '#2a161a'], [0.5, '#6e1e14'], [0.84, '#f05e1e'], [1, '#ffe07a']]);
    ctx.fillStyle = '#ffba52';
    ctx.fillRect(0, 0, 11, h);
    ctx.fillRect(w - 11, 0, 11, h);
    ctx.strokeStyle = '#ffe28c';
    ctx.lineWidth = 3.6;
    for (let y = 28; y < h - 38; y += 52) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5, y);
      ctx.lineTo(w * 0.74, y + 18);
      ctx.lineTo(w * 0.5, y + 36);
      ctx.lineTo(w * 0.26, y + 18);
      ctx.closePath();
      ctx.stroke();
    }
  });
  return cinderScarfTex;
}

let cinderWraithTex: THREE.CanvasTexture | null = null;
let cinderWraithAlpha: THREE.CanvasTexture | null = null;
function getCinderWraithCloakTexture(): THREE.CanvasTexture {
  if (cinderWraithTex) return cinderWraithTex;
  cinderWraithTex = makeTex(512, 512, (ctx, s) => {
    gradFill(ctx, s, s, [[0, '#292227'], [0.55, '#191318'], [0.78, '#5e1a0c'], [0.92, '#ff641c'], [1, '#ffcf5c']]);
    for (let x = 0; x < s; x += 28) {
      const f = ctx.createLinearGradient(x, 0, x + 28, 0);
      f.addColorStop(0, 'rgba(8, 5, 8, 0.44)');
      f.addColorStop(0.5, 'rgba(255, 132, 62, 0.14)');
      f.addColorStop(1, 'rgba(8, 5, 8, 0.44)');
      ctx.fillStyle = f;
      ctx.fillRect(x, 0, 28, s);
    }
  });
  return cinderWraithTex;
}

function getCinderWraithAlphaTexture(): THREE.CanvasTexture {
  if (cinderWraithAlpha) return cinderWraithAlpha;
  cinderWraithAlpha = makeTex(
    512,
    512,
    (ctx, s) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.moveTo(0, s);
      for (let i = 0; i <= 18; i++) {
        const depth = i % 2 === 0 ? 18 + Math.sin(i * 2.2) * 12 : 112 + Math.cos(i * 1.8) * 34;
        ctx.lineTo((i / 18) * s, s - depth);
      }
      ctx.lineTo(s, s);
      ctx.closePath();
      ctx.fill();
    },
    { srgb: false, clampV: true },
  );
  return cinderWraithAlpha;
}

let obsidianArmorTex: THREE.CanvasTexture | null = null;
function getObsidianArmorTexture(): THREE.CanvasTexture {
  if (obsidianArmorTex) return obsidianArmorTex;
  obsidianArmorTex = makeTex(256, 256, (ctx, s) => {
    gradFill(ctx, s, s, [[0, '#362e38'], [0.5, '#1e1921'], [1, '#100d12']], true);
    ctx.strokeStyle = 'rgba(255, 118, 38, 0.88)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(20, 44);
    ctx.lineTo(94, 116);
    ctx.lineTo(164, 92);
    ctx.lineTo(234, 188);
    ctx.moveTo(94, 116);
    ctx.lineTo(68, 224);
    ctx.moveTo(164, 92);
    ctx.lineTo(192, 26);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(248, 198, 92, 0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(12, 12, s - 24, s - 24);
  });
  return obsidianArmorTex;
}

let pyreRobeTex: THREE.CanvasTexture | null = null;
function getPyreMysticRobeTexture(): THREE.CanvasTexture {
  if (pyreRobeTex) return pyreRobeTex;
  pyreRobeTex = makeTex(512, 512, (ctx, s) => {
    gradFill(ctx, s, s, [[0, '#2a1d24'], [0.55, '#1c1218'], [0.88, '#130b10'], [1, '#2c100a']]);
    ctx.strokeStyle = 'rgba(255, 152, 60, 0.34)';
    ctx.lineWidth = 8;
    for (let b = 0; b < 3; b++) {
      ctx.beginPath();
      for (let x = 0; x <= s; x += 16) {
        const y = 148 + b * 76 + Math.sin((x / s) * Math.PI * 4 + b) * 16;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#f5bc58';
    ctx.fillRect(0, s - 72, s, 6);
    ctx.fillRect(0, s - 16, s, 7);
    ctx.strokeStyle = '#ff7b29';
    ctx.lineWidth = 3;
    for (let x = 24; x < s; x += 48) {
      ctx.beginPath();
      ctx.arc(x, s - 44, 13, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  return pyreRobeTex;
}

let colossusRobeTex: THREE.CanvasTexture | null = null;
function getColossusRobeTexture(): THREE.CanvasTexture {
  if (colossusRobeTex) return colossusRobeTex;
  colossusRobeTex = makeTex(512, 512, (ctx, s) => {
    gradFill(ctx, s, s, [[0, '#2c1b22'], [0.45, '#1b1117'], [0.82, '#2d1210'], [1, '#52190c']]);
    ctx.fillStyle = '#3b1514';
    ctx.fillRect(0, 0, s, 90);
    ctx.fillRect(s * 0.5 - 38, 90, 76, s - 90);
    ctx.fillRect(0, s - 56, s, 56);
    ctx.fillStyle = '#f8c45e';
    ctx.fillRect(0, 12, s, 10);
    ctx.fillRect(0, 74, s, 12);
    ctx.fillRect(s * 0.5 - 43, 90, 8, s - 90);
    ctx.fillRect(s * 0.5 + 35, 90, 8, s - 90);
    ctx.fillRect(0, s - 62, s, 8);
    ctx.fillStyle = '#ff6d24';
    ctx.fillRect(0, s - 14, s, 8);
    ctx.strokeStyle = '#ff9238';
    ctx.lineWidth = 3.5;
    for (let y = 120; y < s - 84; y += 52) {
      ctx.beginPath();
      ctx.moveTo(s * 0.5, y);
      ctx.lineTo(s * 0.5 + 22, y + 20);
      ctx.lineTo(s * 0.5, y + 40);
      ctx.lineTo(s * 0.5 - 22, y + 20);
      ctx.closePath();
      ctx.stroke();
    }
  });
  return colossusRobeTex;
}

/* ============================================================================
 * SHARED RIG CONSTRUCTION UTILITIES
 * ========================================================================== */

function makeMat(
  color: number,
  opts?: {
    map?: THREE.Texture;
    roughness?: number;
    metalness?: number;
    emissive?: number;
    emissiveIntensity?: number;
    side?: THREE.Side;
    transparent?: boolean;
    opacity?: number;
  },
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    map: opts?.map ?? null,
    roughness: opts?.roughness ?? 0.56,
    metalness: opts?.metalness ?? 0.18,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    side: opts?.side ?? THREE.FrontSide,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
  });
}

function mesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos?: V3,
  rot?: V3,
  scale?: V3,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  return m;
}

function lathe(pts: Array<[number, number]>, segs: number, mat: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs),
    mat,
  );
}

function glow(color: number, scale: number, opacity: number, pos?: V3): THREE.Sprite {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  s.scale.set(scale, scale, 1);
  if (pos) s.position.set(pos[0], pos[1], pos[2]);
  return s;
}

function runeHalo(size: number, color: number, opacity: number, pos: V3, rotX = 0): THREE.Mesh {
  const m = mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({
      map: getJourneyRuneHaloTexture(),
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    pos,
    [rotX, 0, 0],
  );
  m.userData.noShadow = true;
  return m;
}

/** Disposes per-rig geometries & materials without touching shared cached textures. */
function disposeObjectTree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.Sprite) {
      if (child instanceof THREE.Mesh) geos.add(child.geometry);
      const list = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of list) mats.add(m);
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

function finalizeRig(
  root: THREE.Group,
  shadowRadius: number,
  flashTint: number,
  handlers: {
    updateAnim: CharacterRig['updateAnim'];
    triggerAttack?: () => void;
    setAimYawOffset?: (deltaYaw: number) => void;
  },
): CharacterRig {
  const shadow = mesh(
    new THREE.PlaneGeometry(shadowRadius * 2.45, shadowRadius * 2.45),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
    }),
    [0, 0.028, 0],
    [-Math.PI / 2, 0, 0],
  );
  shadow.userData.noShadow = true;
  root.add(shadow);

  const seen = new Set<THREE.MeshStandardMaterial>();
  const flashRecords: FlashRecord[] = [];
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (!child.userData.noShadow) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial && !seen.has(m)) {
          seen.add(m);
          flashRecords.push({
            material: m,
            baseColor: m.color.getHex(),
            baseEmissive: m.emissive.getHex(),
            baseEmissiveIntensity: m.emissiveIntensity,
          });
        }
      }
    }
  });

  return {
    root,
    updateAnim: handlers.updateAnim,
    triggerAttack: handlers.triggerAttack,
    setAimYawOffset: handlers.setAimYawOffset,
    setHitFlash(active) {
      for (const r of flashRecords) {
        if (active) {
          r.material.color.setHex(PALETTE.hitFlash);
          r.material.emissive.setHex(flashTint);
          r.material.emissiveIntensity = 0.6;
        } else {
          r.material.color.setHex(r.baseColor);
          r.material.emissive.setHex(r.baseEmissive);
          r.material.emissiveIntensity = r.baseEmissiveIntensity;
        }
      }
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/** Dark volcanic symbolic mask with molten-gold trim & glowing ember eye slits. */
function buildVolcanicMask(
  maskMat: THREE.Material,
  goldMat: THREE.Material,
  emberMat: THREE.Material,
  scale = 1,
  visor = false,
): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);
  g.add(
    mesh(new THREE.SphereGeometry(0.19, 14, 12), maskMat, undefined, undefined, [0.85, 1.15, 0.54]),
    mesh(new THREE.BoxGeometry(0.23, 0.068, 0.04), makeMat(0x090608, { roughness: 0.96 }), [0, 0.025, 0.084]),
    mesh(new THREE.OctahedronGeometry(0.044, 0), goldMat, [0, 0.132, 0.096], undefined, [0.6, 1.5, 0.35]),
    mesh(new THREE.BoxGeometry(0.018, 0.095, 0.022), goldMat, [0, -0.055, 0.098]),
  );
  if (visor) {
    g.add(mesh(new THREE.BoxGeometry(0.22, 0.044, 0.046), emberMat, [0, 0.026, 0.105]));
  } else {
    const slitGeo = new THREE.BoxGeometry(0.068, 0.024, 0.032);
    for (const s of [-1, 1]) {
      g.add(mesh(slitGeo, emberMat, [s * 0.058, 0.028, 0.104], [0, 0, s * -0.14]));
    }
  }
  return g;
}

/* ============================================================================
 * PLAYABLE HERO — ASHEN FORGEMASTER
 * ========================================================================== */

export function buildAshenForgemasterRig(): CharacterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const robeCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getForgemasterRobeTexture(),
    rimColor: 0xff7a38,
    rimStrength: 0.6,
    roughness: 0.62,
    waveAmplitude: 0.088,
    hemAtZeroV: true,
  });
  const mantleCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getForgemasterRobeTexture(),
    rimColor: 0xff7a38,
    rimStrength: 0.64,
    roughness: 0.58,
    waveAmplitude: 0.062,
    hemAtZeroV: true,
  });

  const hoodMat = makeMat(0x21171d, { roughness: 0.68, side: THREE.DoubleSide });
  const bootMat = makeMat(0x161015, { roughness: 0.8 });
  const obsidianMaskMat = makeMat(0x251c24, { roughness: 0.24, metalness: 0.52 });
  const moltenGoldMat = makeMat(0xf5bf5a, {
    emissive: 0x994a14,
    emissiveIntensity: 0.36,
    roughness: 0.24,
    metalness: 0.78,
  });
  const emberMat = makeMat(0xffe69c, {
    emissive: 0xff6e1a,
    emissiveIntensity: 1.85,
    roughness: 0.1,
  });
  const scarfMat = makeMat(0xffffff, {
    map: getCinderScarfTexture(),
    emissive: 0xff641c,
    emissiveIntensity: 0.48,
    roughness: 0.48,
    side: THREE.DoubleSide,
  });

  // Boots + flared charred-obsidian & molten-gold ceremonial cloak
  const legGeo = new THREE.CapsuleGeometry(0.064, 0.34, 4, 8);
  const cuffGeo = new THREE.TorusGeometry(0.072, 0.015, 6, 12);
  const leftLegPivot = new THREE.Group();
  const rightLegPivot = new THREE.Group();
  const legs: Array<[THREE.Group, number]> = [[leftLegPivot, -0.12], [rightLegPivot, 0.12]];
  for (const [p, lx] of legs) {
    p.position.set(lx, 0.5, 0);
    p.add(
      mesh(legGeo, bootMat, [0, -0.22, 0]),
      mesh(cuffGeo, moltenGoldMat, [0, -0.35, 0], [Math.PI / 2, 0, 0]),
    );
    bodyPivot.add(p);
  }
  bodyPivot.add(
    lathe([[0.56, 0.16], [0.46, 0.44], [0.32, 0.74], [0.22, 0.96]], 22, robeCloth.material),
    mesh(new THREE.TorusGeometry(0.23, 0.036, 8, 20), moltenGoldMat, [0, 0.96, 0], [Math.PI / 2, 0, 0]),
    mesh(new THREE.OctahedronGeometry(0.056, 0), emberMat, [0, 0.96, 0.24], undefined, [0.75, 1.2, 0.45]),
  );

  // Independent Upper-Body Aim Pivot
  const upperTorso = new THREE.Group();
  upperTorso.position.set(0, 0.96, 0);
  bodyPivot.add(upperTorso);
  upperTorso.add(
    lathe([[0.46, 0.05], [0.38, 0.24], [0.27, 0.42], [0.16, 0.52]], 20, mantleCloth.material),
    mesh(new THREE.TorusGeometry(0.175, 0.028, 8, 20), moltenGoldMat, [0, 0.52, 0], [Math.PI / 2, 0, 0]),
  );

  // Hood + dark volcanic symbolic mask with glowing molten-amber eye slits
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.68, 0.01);
  const mask = buildVolcanicMask(obsidianMaskMat, moltenGoldMat, emberMat, 0.96);
  mask.position.set(0, 0.01, 0.14);
  headGroup.add(
    mesh(new THREE.SphereGeometry(0.24, 14, 12), hoodMat, [0, 0.02, -0.02], undefined, [0.96, 1.08, 1.05]),
    new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.15, -0.06),
          new THREE.Vector3(0, 0.27, -0.22),
          new THREE.Vector3(0, 0.19, -0.4),
        ]),
        8,
        0.09,
        8,
        false,
      ),
      hoodMat,
    ),
    mesh(new THREE.TorusGeometry(0.206, 0.022, 8, 20), moltenGoldMat, [0, 0.01, 0.12], undefined, [0.88, 1.13, 1]),
    mesh(new THREE.OctahedronGeometry(0.052, 0), emberMat, [0, 0.24, 0.1], undefined, [0.55, 1.4, 0.55]),
    mask,
  );
  upperTorso.add(headGroup);

  // 10-segment burning cinder-rune scarf trailing toward -Z
  const scarfRoot = new THREE.Group();
  scarfRoot.position.set(0, 0.44, -0.2);
  upperTorso.add(scarfRoot);
  const scarfSegs: THREE.Group[] = [];
  let parentNode: THREE.Object3D = scarfRoot;
  for (let i = 0; i < 10; i++) {
    const segPivot = new THREE.Group();
    if (i > 0) segPivot.position.set(0, -0.015, -0.2);
    const segGeo = new THREE.PlaneGeometry(0.28 * (1 - i * 0.042), 0.23);
    const uv = segGeo.attributes.uv;
    uv.setXY(0, 0, 1 - i / 10);
    uv.setXY(1, 1, 1 - i / 10);
    uv.setXY(2, 0, 1 - (i + 1) / 10);
    uv.setXY(3, 1, 1 - (i + 1) / 10);
    uv.needsUpdate = true;
    segPivot.add(mesh(segGeo, scarfMat, [0, 0, -0.1], [Math.PI / 2, 0, 0]));
    parentNode.add(segPivot);
    scarfSegs.push(segPivot);
    parentNode = segPivot;
  }

  // Left arm + Right arm wielding radiant Magma Forge Staff (+Z)
  const sleeveGeo = new THREE.CapsuleGeometry(0.064, 0.34, 4, 8);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.26, 0.36, 0.04);
  leftArm.add(
    mesh(sleeveGeo, hoodMat, [-0.04, -0.06, 0.18], [Math.PI * 0.42, 0, 0.22]),
    mesh(cuffGeo, moltenGoldMat, [-0.08, -0.1, 0.34]),
  );

  const rightArm = new THREE.Group();
  rightArm.position.set(0.28, 0.36, 0.06);
  rightArm.add(
    mesh(sleeveGeo, hoodMat, [-0.02, -0.02, 0.2], [Math.PI / 2, 0, 0]),
    mesh(cuffGeo, moltenGoldMat, [-0.02, -0.02, 0.38]),
  );

  const staffGroup = new THREE.Group();
  staffGroup.position.set(-0.02, -0.02, 0.36);
  const forgeRing = mesh(new THREE.TorusGeometry(0.17, 0.024, 8, 16), moltenGoldMat, [0, 0, 1.05]);
  const magmaCore = mesh(new THREE.OctahedronGeometry(0.115, 1), emberMat, [0, 0, 1.05]);
  const staffGlow = glow(0xff7e2e, 1.25, 0.82, [0, 0, 1.08]);
  staffGroup.add(
    mesh(new THREE.CylinderGeometry(0.028, 0.036, 1.56, 8), moltenGoldMat, [0, 0, 0.16], [Math.PI / 2, 0, 0]),
    mesh(new THREE.ConeGeometry(0.042, 0.18, 6), emberMat, [0, 0, -0.68], [-Math.PI / 2, 0, 0]),
    forgeRing,
    magmaCore,
    staffGlow,
  );
  for (const s of [-1, 1]) {
    staffGroup.add(
      mesh(new THREE.ConeGeometry(0.035, 0.32, 5), obsidianMaskMat, [s * 0.17, 0, 1.02], [Math.PI * 0.42, 0, s * -0.24]),
    );
  }
  rightArm.add(staffGroup);
  upperTorso.add(leftArm, rightArm);

  let phase = 0;
  let scarfPhase = 0;
  let aimYawOffset = 0;
  let castAnim = 0;

  return finalizeRig(root, 0.72, 0xff7a38, {
    setAimYawOffset(deltaYaw: number) {
      aimYawOffset = THREE.MathUtils.clamp(deltaYaw, -1.65, 1.65);
    },
    triggerAttack() {
      castAnim = 1.0;
    },
    updateAnim(moveSpeed, dt, attackPulse = 0) {
      const speedNorm = Math.min(1, moveSpeed / 6.5);
      phase += dt * (3.0 + moveSpeed * 1.4);
      scarfPhase += dt * (4.4 + moveSpeed * 1.3);
      castAnim = Math.max(0, castAnim - dt * 4.8);
      const firePulse = Math.max(attackPulse, castAnim);

      robeCloth.update(dt, 0.28 + speedNorm * 1.02);
      mantleCloth.update(dt, 0.24 + speedNorm * 0.92);

      const stride = Math.sin(phase) * 0.6 * speedNorm;
      leftLegPivot.rotation.x = stride;
      rightLegPivot.rotation.x = -stride;
      bodyPivot.rotation.z = -Math.sin(phase) * 0.07 * speedNorm;
      bodyPivot.rotation.x = 0.07 * speedNorm;
      bodyPivot.position.y =
        Math.abs(Math.sin(phase)) * 0.06 * speedNorm +
        Math.sin(scarfPhase * 0.55) * 0.025 * (1 - speedNorm);

      upperTorso.rotation.y += (aimYawOffset - upperTorso.rotation.y) * Math.min(1, dt * 18);

      rightArm.position.z = 0.06 + firePulse * 0.34;
      leftArm.position.z = 0.04 - firePulse * 0.14;
      forgeRing.rotation.z += dt * (2.5 + firePulse * 11);
      magmaCore.rotation.y += dt * (3.2 + firePulse * 10);
      staffGroup.scale.setScalar(1 + firePulse * 0.14);
      staffGlow.material.opacity = 0.66 + firePulse * 0.34;
      staffGlow.scale.setScalar(1.25 + firePulse * 0.6);

      for (let i = 0; i < scarfSegs.length; i++) {
        const seg = scarfSegs[i];
        const lift = i === 0 ? 0.16 + speedNorm * 0.34 : 0.02 + speedNorm * 0.04;
        seg.rotation.x = lift + Math.sin(scarfPhase - i * 0.52) * (0.09 + speedNorm * 0.12);
        seg.rotation.y =
          Math.cos(scarfPhase * 0.85 - i * 0.48) * (0.08 + speedNorm * 0.14) -
          (i === 0 ? upperTorso.rotation.y * 0.25 : 0);
      }
    },
  });
}

/* ============================================================================
 * VOLCANIC ERUPTION ENEMIES (7 DISTINCT OPTION-B JOURNEY OBSIDIAN FOES)
 * ========================================================================== */

/** 1. RAIDER -> CINDER-WRAITH */
function buildCinderWraithRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const wraithCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getCinderWraithCloakTexture(),
    alphaMap: getCinderWraithAlphaTexture(),
    alphaTest: 0.44,
    emissive: 0x3b1206,
    emissiveIntensity: 0.34,
    rimColor: 0xff7024,
    rimStrength: 0.72,
    roughness: 0.68,
    waveAmplitude: 0.16,
    hemAtZeroV: true,
  });
  const ashMat = makeMat(0x1f191e, { roughness: 0.74, side: THREE.DoubleSide });
  const emberMat = makeMat(0xfff0a6, { emissive: 0xff6614, emissiveIntensity: 2.1, roughness: 0.08 });
  const wispMat = new THREE.MeshBasicMaterial({
    color: 0xff7b28,
    transparent: true,
    opacity: 0.46,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  body.add(lathe([[0.62, 0.1], [0.5, 0.48], [0.35, 0.94], [0.24, 1.32], [0.14, 1.46]], 22, wraithCloth.material));

  const head = new THREE.Group();
  head.position.set(0, 1.54, 0.04);
  head.add(
    mesh(new THREE.SphereGeometry(0.25, 14, 12), ashMat, undefined, undefined, [0.95, 1.15, 1.12]),
    mesh(new THREE.ConeGeometry(0.18, 0.46, 10), ashMat, [0, 0.25, -0.14], [-0.8, 0, 0]),
    mesh(new THREE.TorusGeometry(0.19, 0.018, 6, 18), emberMat, [0, -0.01, 0.13], undefined, [0.9, 1.12, 1]),
    mesh(new THREE.SphereGeometry(0.175, 12, 10), makeMat(0x070406, { roughness: 0.98 }), [0, -0.02, 0.13], undefined, [0.86, 1.05, 0.62]),
  );
  const eyeGeo = new THREE.SphereGeometry(0.032, 8, 8);
  for (const s of [-1, 1]) head.add(mesh(eyeGeo, emberMat, [s * 0.058, 0.01, 0.238]));
  body.add(head);

  const sleeveGeo = new THREE.ConeGeometry(0.15, 0.56, 10, 1, true);
  const wispGeo = new THREE.PlaneGeometry(0.22, 0.56);
  const arms: THREE.Group[] = [];
  const wisps: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.28, 1.24, 0.08);
    const w = mesh(wispGeo, wispMat, [s * 0.05, -0.3, 0.28], [0, Math.PI / 2, 0]);
    w.userData.noShadow = true;
    arm.add(
      mesh(sleeveGeo, ashMat, [s * 0.04, -0.06, 0.22], [Math.PI * 0.62, 0, 0]),
      mesh(new THREE.ConeGeometry(0.042, 0.22, 6), emberMat, [s * 0.05, -0.12, 0.49], [Math.PI * 0.5, 0, 0]),
      w,
    );
    body.add(arm);
    arms.push(arm);
    wisps.push(w);
  }

  let phase = Math.random() * 6;
  let lungeAnim = 0;
  return finalizeRig(root, 0.68, 0xff7024, {
    triggerAttack() { lungeAnim = 1.0; },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 3.8);
      phase += dt * (3.3 + moveSpeed * 1.4);
      lungeAnim = Math.max(0, lungeAnim - dt * 3.8);
      wraithCloth.update(dt, 0.4 + speedNorm * 1.08);
      body.position.y = 0.09 + Math.sin(phase * 0.9) * 0.09;
      body.rotation.x = 0.12 + speedNorm * 0.14 + lungeAnim * 0.2;
      arms[0].rotation.x = Math.sin(phase) * 0.28 - lungeAnim * 0.48;
      arms[1].rotation.x = -Math.sin(phase) * 0.28 - lungeAnim * 0.48;
      wisps[0].rotation.z = Math.sin(phase * 1.25) * 0.2;
      wisps[1].rotation.z = -Math.sin(phase * 1.25) * 0.2;
      head.rotation.z = Math.sin(phase * 0.65) * 0.06;
    },
  });
}

/** 2. JACKAL -> MAGMA HOUND SPIRIT */
function buildMagmaHoundRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const obsidianMat = makeMat(0x231b24, { roughness: 0.34, metalness: 0.42, emissive: 0x260b06, emissiveIntensity: 0.28 });
  const ashManeMat = makeMat(0x3b2626, { roughness: 0.56, emissive: 0x5c1c0a, emissiveIntensity: 0.26 });
  const lavaMat = makeMat(0xffe288, { emissive: 0xff6414, emissiveIntensity: 1.65, roughness: 0.12 });
  const wispMat = new THREE.MeshBasicMaterial({
    color: 0xff7c2e,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const torso = lathe([[0.01, -0.54], [0.16, -0.45], [0.21, -0.22], [0.16, 0.04], [0.25, 0.3], [0.2, 0.49], [0.01, 0.56]], 14, obsidianMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.y = 0.64;
  body.add(
    torso,
    mesh(new THREE.SphereGeometry(0.25, 12, 10), ashManeMat, [0, 0.72, 0.32], undefined, [1.02, 0.96, 1.12]),
    mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.34, 10), ashManeMat, [0, 0.84, 0.42], [0.48, 0, 0]),
  );

  // Glowing lava spine fissures
  for (let i = 0; i < 5; i++) {
    body.add(
      mesh(
        new THREE.OctahedronGeometry(0.092 * (1 - i * 0.1), 0),
        lavaMat,
        [0, 0.86 - i * 0.02, 0.3 - i * 0.17],
        [-0.42, 0, 0],
        [0.42, 1.55, 1.1],
      ),
    );
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.96, 0.54);
  headPivot.add(
    mesh(new THREE.SphereGeometry(0.155, 12, 10), obsidianMat, undefined, undefined, [0.88, 0.88, 1.18]),
    mesh(new THREE.ConeGeometry(0.088, 0.33, 8), ashManeMat, [0, -0.02, 0.24], [Math.PI / 2, 0, 0]),
  );
  const earGeo = new THREE.ConeGeometry(0.056, 0.32, 6);
  const eyeGeo = new THREE.SphereGeometry(0.034, 8, 6);
  for (const s of [-1, 1]) {
    headPivot.add(
      mesh(earGeo, obsidianMat, [s * 0.082, 0.23, -0.02], [0, 0, s * -0.16]),
      mesh(eyeGeo, lavaMat, [s * 0.068, 0.032, 0.132]),
    );
  }
  body.add(headPivot);

  const legGeo = new THREE.CapsuleGeometry(0.045, 0.44, 4, 8);
  const cuffGeo = new THREE.TorusGeometry(0.052, 0.014, 6, 12);
  const legs: THREE.Group[] = [];
  for (const [lx, lz] of [[-0.145, 0.31], [0.145, 0.31], [-0.135, -0.34], [0.135, -0.34]]) {
    const lp = new THREE.Group();
    lp.position.set(lx, 0.56, lz);
    lp.add(mesh(legGeo, obsidianMat, [0, -0.24, 0]), mesh(cuffGeo, lavaMat, [0, -0.42, 0], [Math.PI / 2, 0, 0]));
    body.add(lp);
    legs.push(lp);
  }

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.66, -0.49);
  tailPivot.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 0.14, -0.25),
          new THREE.Vector3(0, 0.28, -0.5),
        ]),
        10,
        0.054,
        8,
        false,
      ),
      ashManeMat,
    ),
    mesh(new THREE.OctahedronGeometry(0.072, 0), lavaMat, [0, 0.3, -0.55], undefined, [0.7, 0.7, 1.5]),
  );
  body.add(tailPivot);

  const wispGeo = new THREE.PlaneGeometry(0.16, 0.92);
  const wisps: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const w = mesh(wispGeo, wispMat, [s * 0.22, 0.69, -0.26], [Math.PI / 2, 0, 0]);
    w.userData.noShadow = true;
    body.add(w);
    wisps.push(w);
  }
  body.add(glow(0xff6b26, 1.5, 0.36, [0, 0.74, 0.05]));

  let phase = Math.random() * 6;
  let biteAnim = 0;
  return finalizeRig(root, 0.64, 0xff7024, {
    triggerAttack() { biteAnim = 1.0; },
    updateAnim(moveSpeed, dt) {
      phase += dt * (4.1 + moveSpeed * 2.4);
      biteAnim = Math.max(0, biteAnim - dt * 4.2);
      const stride = Math.min(1, moveSpeed / 3.8);
      const s = Math.sin(phase) * stride;
      legs[0].rotation.x = s * 0.92;
      legs[1].rotation.x = -s * 0.92;
      legs[2].rotation.x = -s * 0.92;
      legs[3].rotation.x = s * 0.92;
      body.position.y = Math.abs(Math.cos(phase)) * 0.1 * stride;
      body.rotation.x = Math.sin(phase) * 0.09 * stride + biteAnim * 0.16;
      headPivot.position.z = 0.54 + biteAnim * 0.18;
      tailPivot.rotation.y = Math.sin(phase * 1.3) * 0.36;
      wisps[0].rotation.z = Math.sin(phase * 1.1) * 0.24;
      wisps[1].rotation.z = -Math.sin(phase * 1.1) * 0.24;
    },
  });
}

/** 3. VIPER -> LAVA WYRM */
function buildLavaWyrmRig(): CharacterRig {
  const root = new THREE.Group();
  const basaltMat = makeMat(0x281f26, { roughness: 0.34, metalness: 0.38, emissive: 0x3b1206, emissiveIntensity: 0.26 });
  const magmaMat = makeMat(0xffa642, { emissive: 0xff5a12, emissiveIntensity: 1.45, roughness: 0.14 });
  const eyeMat = makeMat(0xfff6c2, { emissive: 0xffb832, emissiveIntensity: 1.9, roughness: 0.08 });

  const segments: THREE.Group[] = [];
  const radii = [0.22, 0.2, 0.18, 0.16, 0.135, 0.11, 0.085, 0.06];
  for (let i = 0; i < radii.length; i++) {
    const seg = new THREE.Group();
    const r = radii[i];
    seg.add(mesh(new THREE.SphereGeometry(r, 12, 10), i % 2 === 0 ? basaltMat : magmaMat, undefined, undefined, [1.0, 0.82, 1.34]));
    if (i > 0 && i < 7) {
      seg.add(mesh(new THREE.OctahedronGeometry(r * 0.48, 0), magmaMat, [0, r * 0.86, 0], [-0.42, 0, 0], [0.4, 1.1, 1.4]));
    }
    if (i === radii.length - 1) {
      seg.add(mesh(new THREE.ConeGeometry(0.056, 0.28, 6), magmaMat, [0, 0, -0.15], [-Math.PI / 2, 0, 0]));
    }
    seg.position.set(0, r * 0.85, 0.55 - i * 0.28);
    root.add(seg);
    segments.push(seg);
  }

  // Raised head with flared ember hood
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.58, 0.68);
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(0, -0.3);
  hoodShape.lineTo(0.44, -0.02);
  hoodShape.lineTo(0.36, 0.28);
  hoodShape.lineTo(0, 0.45);
  hoodShape.lineTo(-0.36, 0.28);
  hoodShape.lineTo(-0.44, -0.02);
  hoodShape.closePath();
  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  hoodGeo.center();
  headPivot.add(
    mesh(hoodGeo, basaltMat, undefined, [-0.24, 0, 0]),
    mesh(new THREE.OctahedronGeometry(0.12, 0), magmaMat, [0, 0.28, 0.06], undefined, [0.7, 1.55, 0.36]),
    mesh(new THREE.SphereGeometry(0.17, 12, 10), basaltMat, [0, 0.04, 0.14], undefined, [0.95, 0.78, 1.28]),
    glow(0xff6b20, 1.28, 0.38, [0, 0.12, 0.05]),
  );
  const sideGeo = new THREE.ConeGeometry(0.065, 0.34, 4);
  const eyeGeo = new THREE.SphereGeometry(0.038, 8, 6);
  for (const s of [-1, 1]) {
    headPivot.add(
      mesh(sideGeo, magmaMat, [s * 0.32, 0.18, 0.04], [0, 0, s * -0.58], [0.45, 1, 0.36]),
      mesh(eyeGeo, eyeMat, [s * 0.09, 0.09, 0.25]),
    );
  }
  root.add(headPivot);

  let phase = Math.random() * 6;
  let strikeAnim = 0;
  return finalizeRig(root, 0.7, 0xff7024, {
    triggerAttack() { strikeAnim = 1.0; },
    updateAnim(moveSpeed, dt) {
      phase += dt * (4.3 + moveSpeed * 1.85);
      strikeAnim = Math.max(0, strikeAnim - dt * 4.0);
      for (let i = 0; i < segments.length; i++) {
        segments[i].position.x = Math.sin(phase - i * 0.7) * (0.13 + i * 0.022);
      }
      headPivot.position.x = Math.sin(phase + 0.4) * 0.11;
      headPivot.position.y = 0.58 + Math.sin(phase * 1.4) * 0.06;
      headPivot.position.z = 0.68 + Math.sin(strikeAnim * Math.PI) * 0.28;
      headPivot.rotation.y = Math.cos(phase + 0.4) * 0.24;
    },
  });
}

/** 4. SCORPION -> OBSIDIAN SCORCH-STALKER */
function buildObsidianStalkerRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const glassMat = makeMat(0xffffff, { map: getObsidianArmorTexture(), roughness: 0.16, metalness: 0.48 });
  const moltenGoldMat = makeMat(0xffbd4f, { emissive: 0xc24c10, emissiveIntensity: 0.62, roughness: 0.2, metalness: 0.64 });
  const magmaOrbMat = makeMat(0xffe696, { emissive: 0xff5a12, emissiveIntensity: 1.8, roughness: 0.1 });

  const carapace = lathe([[0.01, -0.68], [0.32, -0.58], [0.56, -0.18], [0.58, 0.22], [0.42, 0.56], [0.01, 0.68]], 14, glassMat);
  carapace.rotation.x = Math.PI / 2;
  carapace.scale.set(1, 1, 0.54);
  carapace.position.y = 0.46;
  body.add(carapace);

  for (const [r, sy, sz, tilt] of [[0.14, 0.72, 0.24, 0.18], [0.18, 0.78, -0.02, -0.08], [0.13, 0.7, -0.28, -0.32]]) {
    body.add(mesh(new THREE.OctahedronGeometry(r, 0), magmaOrbMat, [0, sy, sz], [tilt, 0, 0], [0.56, 1.45, 0.92]));
  }
  const eyeGeo = new THREE.SphereGeometry(0.048, 8, 6);
  for (const s of [-1, 1]) body.add(mesh(eyeGeo, magmaOrbMat, [s * 0.14, 0.55, 0.58]));

  // 6 articulated obsidian legs
  const femurGeo = new THREE.CapsuleGeometry(0.046, 0.34, 4, 7);
  const kneeGeo = new THREE.OctahedronGeometry(0.062, 0);
  const tibiaGeo = new THREE.ConeGeometry(0.048, 0.54, 7);
  const legs: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const lp = new THREE.Group();
      lp.position.set(side * 0.45, 0.4, 0.28 - i * 0.3);
      lp.add(
        mesh(femurGeo, glassMat, [side * 0.2, 0.08, 0], [0, 0, side * -1.18]),
        mesh(kneeGeo, moltenGoldMat, [side * 0.4, 0.15, 0]),
        mesh(tibiaGeo, glassMat, [side * 0.5, -0.09, 0], [0, 0, side * -2.72]),
      );
      body.add(lp);
      legs.push(lp);
    }
  }

  // Twin molten crescent pincers
  const armGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.28, 0.04, 0.34), new THREE.Vector3(0.16, 0.06, 0.7)]),
    8,
    0.078,
    8,
    false,
  );
  const clawGeo = new THREE.TorusGeometry(0.2, 0.046, 7, 14, Math.PI * 1.28);
  const pincers: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const pp = new THREE.Group();
    pp.position.set(side * 0.32, 0.46, 0.44);
    const arm = new THREE.Mesh(armGeo, glassMat);
    if (side < 0) arm.scale.x = -1;
    pp.add(
      arm,
      mesh(clawGeo, moltenGoldMat, [side * 0.14, 0.06, 0.78], [Math.PI / 2, 0, side > 0 ? -0.9 : Math.PI + 0.9]),
    );
    body.add(pp);
    pincers.push(pp);
  }

  // Arching basalt tail + glowing magma stinger orb
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.5, -0.58);
  const tailSegs: V3[] = [[0, 0.18, -0.22], [0, 0.48, -0.34], [0, 0.82, -0.26], [0, 1.08, -0.02], [0, 1.18, 0.28]];
  tailSegs.forEach((pos, idx) => {
    tailPivot.add(
      mesh(new THREE.SphereGeometry(0.16 - idx * 0.016, 10, 8), glassMat, pos),
      mesh(new THREE.TorusGeometry(0.15 - idx * 0.014, 0.022, 6, 12), moltenGoldMat, pos),
    );
  });
  const stingerGlow = glow(0xff6b20, 1.22, 0.78, [0, 1.14, 0.52]);
  tailPivot.add(
    mesh(new THREE.OctahedronGeometry(0.18, 1), magmaOrbMat, [0, 1.14, 0.52]),
    mesh(new THREE.ConeGeometry(0.052, 0.28, 6), moltenGoldMat, [0, 1.02, 0.7], [Math.PI * 0.62, 0, 0]),
    stingerGlow,
  );
  body.add(tailPivot);

  let phase = Math.random() * 6;
  let stingAnim = 0;
  return finalizeRig(root, 0.96, 0xff6b24, {
    triggerAttack() { stingAnim = 1.0; },
    updateAnim(moveSpeed, dt) {
      phase += dt * (4 + moveSpeed * 2.1);
      stingAnim = Math.max(0, stingAnim - dt * 3.2);
      const stride = Math.min(1, moveSpeed / 2.8);
      legs.forEach((lp, idx) => {
        const wave = Math.sin(phase + (idx % 2 === 0 ? 0 : Math.PI));
        lp.rotation.y = wave * 0.3 * stride;
        lp.rotation.z = Math.abs(wave) * 0.08 * stride;
      });
      pincers[0].rotation.y = Math.sin(phase * 0.9) * 0.2;
      pincers[1].rotation.y = -Math.sin(phase * 0.9) * 0.2;
      tailPivot.rotation.x = Math.sin(phase * 0.75) * 0.14 + Math.sin(stingAnim * Math.PI) * 0.52;
      stingerGlow.scale.setScalar(1.22 + stingAnim * 0.52);
      body.position.y = Math.abs(Math.sin(phase)) * 0.05 * stride;
    },
  });
}

/** 5. JUGGERNAUT -> BASALT BULWARK */
function buildBasaltBulwarkRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const cloakCloth = createJourneyClothMaterial({
    color: 0x241a20,
    rimColor: 0xff7a2e,
    rimStrength: 0.56,
    roughness: 0.74,
    waveAmplitude: 0.085,
    hemAtZeroV: true,
  });
  const armorMat = makeMat(0xffffff, { map: getObsidianArmorTexture(), roughness: 0.3, metalness: 0.56 });
  const bronzeMat = makeMat(0xe8af4e, { emissive: 0x7c3e10, emissiveIntensity: 0.34, roughness: 0.24, metalness: 0.76 });
  const magmaMat = makeMat(0xffe492, { emissive: 0xff6218, emissiveIntensity: 1.75, roughness: 0.1 });

  body.add(
    lathe([[0.76, 0.08], [0.68, 0.55], [0.56, 1.15], [0.46, 1.56]], 20, cloakCloth.material),
    mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.76, 8), armorMat, [0, 1.42, 0]),
  );

  const pauldronGeo = new THREE.SphereGeometry(0.32, 10, 8);
  const spikeGeo = new THREE.OctahedronGeometry(0.14, 0);
  for (const s of [-1, 1]) {
    body.add(
      mesh(pauldronGeo, armorMat, [s * 0.58, 1.72, 0], undefined, [1.16, 0.72, 1.05]),
      mesh(spikeGeo, magmaMat, [s * 0.62, 1.98, 0], [0, 0, s * -0.25], [0.55, 1.4, 0.8]),
    );
  }

  const head = new THREE.Group();
  head.position.set(0, 2.04, 0.04);
  const mask = buildVolcanicMask(armorMat, bronzeMat, magmaMat, 1.16, true);
  mask.position.set(0, 0, 0.18);
  head.add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.46, 6), armorMat),
    mesh(new THREE.OctahedronGeometry(0.18, 0), magmaMat, [0, 0.36, 0], undefined, [0.42, 1.7, 1.0]),
    mask,
  );
  body.add(head);

  // Left arm: Towering Magma Tower Shield
  const shieldArm = new THREE.Group();
  shieldArm.position.set(-0.64, 1.44, 0.26);
  const sh = new THREE.Shape();
  sh.moveTo(0, 0.96);
  sh.lineTo(0.49, 0.72);
  sh.lineTo(0.46, -0.58);
  sh.lineTo(0, -0.94);
  sh.lineTo(-0.46, -0.58);
  sh.lineTo(-0.49, 0.72);
  sh.closePath();
  const shieldGeo = new THREE.ExtrudeGeometry(sh, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.032,
    bevelSegments: 2,
  });
  shieldGeo.center();
  shieldArm.add(
    mesh(shieldGeo, armorMat, [-0.08, -0.18, 0.36], [0, 0.28, 0]),
    mesh(new THREE.OctahedronGeometry(0.19, 0), magmaMat, [-0.04, -0.14, 0.48], undefined, [0.8, 1.45, 0.38]),
  );
  body.add(shieldArm);

  // Right arm: Heavy Volcanic Forge-Hammer
  const hammerArm = new THREE.Group();
  hammerArm.position.set(0.66, 1.5, 0.14);
  const hammer = new THREE.Group();
  hammer.position.set(0, -0.16, 0.48);
  hammer.rotation.x = Math.PI * 0.44;
  hammer.add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.06, 1.76, 8), bronzeMat),
    mesh(new THREE.BoxGeometry(0.36, 0.34, 0.68), armorMat, [0, 0.86, 0]),
    mesh(new THREE.BoxGeometry(0.38, 0.22, 0.72), magmaMat, [0, 0.86, 0]),
  );
  hammerArm.add(hammer);
  body.add(hammerArm);

  let phase = Math.random() * 6;
  let bashAnim = 0;
  return finalizeRig(root, 1.06, 0xff7024, {
    triggerAttack() { bashAnim = 1.0; },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 2.6);
      phase += dt * (2.6 + moveSpeed * 1.3);
      bashAnim = Math.max(0, bashAnim - dt * 2.7);
      cloakCloth.update(dt, 0.25 + speedNorm * 0.78);
      const surge = Math.sin(bashAnim * Math.PI);
      body.position.y = Math.abs(Math.sin(phase)) * 0.06 * speedNorm;
      body.rotation.z = Math.sin(phase) * 0.045 * speedNorm;
      shieldArm.position.z = 0.26 + surge * 0.48;
      shieldArm.rotation.y = -surge * 0.24;
      hammerArm.rotation.x = -0.22 + Math.sin(phase) * 0.22 - surge * 0.88;
    },
  });
}

/** 6. ACOLYTE -> PYRE SEER */
function buildPyreSeerRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const robeCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getPyreMysticRobeTexture(),
    rimColor: 0xff822e,
    rimStrength: 0.68,
    roughness: 0.64,
    waveAmplitude: 0.12,
    hemAtZeroV: true,
  });
  const goldMat = makeMat(0xf4be58, { emissive: 0x8c4610, emissiveIntensity: 0.36, roughness: 0.24, metalness: 0.76 });
  const obsidianMat = makeMat(0x211820, { roughness: 0.26, metalness: 0.48 });
  const pyreGlowMat = makeMat(0xffe89c, { emissive: 0xff6a18, emissiveIntensity: 1.75, roughness: 0.1 });

  body.add(
    lathe([[0.54, 0.22], [0.42, 0.64], [0.28, 1.12], [0.22, 1.46], [0.14, 1.58]], 20, robeCloth.material),
    mesh(new THREE.TorusGeometry(0.24, 0.038, 8, 20), goldMat, [0, 1.5, 0], [Math.PI / 2, 0, 0]),
  );

  // Horned obsidian mask head
  const head = new THREE.Group();
  head.position.set(0, 1.72, 0.02);
  const mask = buildVolcanicMask(obsidianMat, goldMat, pyreGlowMat, 0.92);
  mask.position.set(0, -0.01, 0.12);
  head.add(
    mesh(new THREE.SphereGeometry(0.22, 14, 12), makeMat(0x1b1218, { roughness: 0.7 }), undefined, undefined, [0.92, 1.1, 1]),
    mask,
  );
  const hornGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([new THREE.Vector3(0.14, 0.12, 0), new THREE.Vector3(0.32, 0.32, -0.02), new THREE.Vector3(0.2, 0.56, 0.05)]),
    10,
    0.028,
    6,
    false,
  );
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(hornGeo, obsidianMat);
    if (s < 0) h.scale.x = -1;
    head.add(h, mesh(new THREE.OctahedronGeometry(0.044, 0), pyreGlowMat, [s * 0.2, 0.57, 0.05]));
  }
  body.add(head);

  // Spinning molten-orange calligraphic halo
  const pyreHalo = runeHalo(1.56, 0xff822e, 0.86, [0, 1.62, -0.26]);
  body.add(pyreHalo);

  // Volcanic Fire-Staff
  const staffArm = new THREE.Group();
  staffArm.position.set(0.38, 1.3, 0.18);
  const prongGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.86, 0), new THREE.Vector3(0.16, 1.0, 0), new THREE.Vector3(0.09, 1.2, 0)]),
    8,
    0.022,
    6,
    false,
  );
  const orb = mesh(new THREE.OctahedronGeometry(0.125, 0), pyreGlowMat, [0, 1.06, 0]);
  const orbRing = mesh(new THREE.TorusGeometry(0.19, 0.022, 6, 18), pyreGlowMat, [0, 1.06, 0], [Math.PI * 0.35, 0, 0]);
  const orbGlow = glow(0xff7422, 1.04, 0.82, [0, 1.06, 0]);
  staffArm.add(mesh(new THREE.CylinderGeometry(0.03, 0.036, 2.08, 8), goldMat, [0, -0.1, 0]), orb, orbRing, orbGlow);
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(prongGeo, goldMat);
    if (s < 0) p.scale.x = -1;
    staffArm.add(p);
  }
  body.add(staffArm);

  let phase = Math.random() * 6;
  let castAnim = 0;
  return finalizeRig(root, 0.68, 0xff7b28, {
    triggerAttack() { castAnim = 1.0; },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 3.0);
      phase += dt * 3.2;
      castAnim = Math.max(0, castAnim - dt * 3.0);
      robeCloth.update(dt, 0.36 + speedNorm * 0.72);
      body.position.y = 0.14 + Math.sin(phase) * 0.12;
      pyreHalo.rotation.z += dt * (1.05 + castAnim * 2.4);
      orb.rotation.y += dt * 3.8;
      orbRing.rotation.y -= dt * 3.0;
      staffArm.rotation.x = -0.15 - castAnim * 0.6;
      orbGlow.scale.setScalar(1.04 + castAnim * 0.56);
    },
  });
}

/** 7. WARLORD -> OBSIDIAN COLOSSUS */
function buildObsidianColossusRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const sovereignCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getColossusRobeTexture(),
    rimColor: 0xff8030,
    rimStrength: 0.72,
    roughness: 0.5,
    metalness: 0.24,
    waveAmplitude: 0.095,
    hemAtZeroV: true,
  });
  const obsidianMat = makeMat(0xffffff, { map: getObsidianArmorTexture(), roughness: 0.24, metalness: 0.64 });
  const goldMat = makeMat(0xf7c058, { emissive: 0x994812, emissiveIntensity: 0.4, roughness: 0.22, metalness: 0.8 });
  const veilMat = makeMat(0x28151b, { roughness: 0.6, side: THREE.DoubleSide });
  const magmaGlowMat = makeMat(0xffea9c, { emissive: 0xff6214, emissiveIntensity: 1.9, roughness: 0.08 });

  body.add(
    lathe([[1.18, 0.26], [0.98, 0.92], [0.76, 1.72], [0.68, 2.38], [0.42, 2.66]], 24, sovereignCloth.material),
    lathe([[1.08, 2.02], [0.9, 2.36], [0.56, 2.64], [0.32, 2.74]], 22, obsidianMat),
  );
  const spireGeo = new THREE.ConeGeometry(0.15, 0.66, 6);
  for (const s of [-1, 1]) {
    body.add(mesh(spireGeo, magmaGlowMat, [s * 0.94, 2.68, 0], [0, 0, s * -0.44]));
  }

  // Regal veil + blazing ember mask + jagged 5-spire molten crown
  const head = new THREE.Group();
  head.position.set(0, 2.98, 0.04);
  const veil = lathe([[0.52, -0.34], [0.42, 0.04], [0.32, 0.34], [0.01, 0.44]], 16, veilMat);
  veil.position.z = -0.05;
  const mask = buildVolcanicMask(obsidianMat, goldMat, magmaGlowMat, 1.5);
  mask.position.set(0, 0.02, 0.24);
  head.add(veil, mask, mesh(new THREE.CylinderGeometry(0.3, 0.33, 0.22, 8), goldMat, [0, 0.36, 0.02]));

  const crownSpireGeo = new THREE.ConeGeometry(0.08, 0.52, 5);
  [
    [0, 0.74, 0.14, 0, 1.25],
    [-0.22, 0.62, 0.06, 0.24, 1.0],
    [0.22, 0.62, 0.06, -0.24, 1.0],
    [-0.36, 0.5, -0.06, 0.54, 0.82],
    [0.36, 0.5, -0.06, -0.54, 0.82],
  ].forEach(([cx, cy, cz, rz, sc], idx) => {
    head.add(mesh(crownSpireGeo, idx % 2 === 0 ? magmaGlowMat : goldMat, [cx, cy, cz], [0, 0, rz], [sc * 0.9, sc * 1.25, sc * 0.9]));
  });
  body.add(head);

  // Colossal sleeves + Meteor Forge Scepter
  const sleeveGeo = new THREE.ConeGeometry(0.34, 1.05, 12, 1, true);
  const cuffGeo = new THREE.TorusGeometry(0.33, 0.04, 8, 16);
  const handGeo = new THREE.SphereGeometry(0.14, 10, 8);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.88, 2.38, 0.06);
  leftArm.add(
    mesh(sleeveGeo, veilMat, [0, -0.42, 0]),
    mesh(cuffGeo, goldMat, [0, -0.92, 0], [Math.PI / 2, 0, 0]),
    mesh(handGeo, goldMat, [0, -1.0, 0]),
  );

  const rightArm = new THREE.Group();
  rightArm.position.set(0.94, 2.38, 0.14);
  rightArm.add(
    mesh(sleeveGeo, veilMat, [0, -0.42, 0]),
    mesh(cuffGeo, goldMat, [0, -0.92, 0], [Math.PI / 2, 0, 0]),
    mesh(handGeo, goldMat, [0, -1.0, 0]),
  );

  const scepter = new THREE.Group();
  scepter.position.set(0.12, -0.95, 0.18);
  const meteorOrb = mesh(new THREE.DodecahedronGeometry(0.32, 0), magmaGlowMat, [0, 2.28, 0]);
  const meteorRingA = mesh(new THREE.TorusGeometry(0.46, 0.036, 8, 18), goldMat, [0, 2.28, 0]);
  const meteorRingB = mesh(new THREE.TorusGeometry(0.52, 0.028, 6, 18), magmaGlowMat, [0, 2.28, 0], [Math.PI / 2, 0, 0]);
  const scepterGlow = glow(0xff6b20, 2.3, 0.9, [0, 2.28, 0.12]);
  scepter.add(
    mesh(new THREE.CylinderGeometry(0.056, 0.068, 3.45, 10), goldMat, [0, 0.48, 0]),
    mesh(new THREE.ConeGeometry(0.12, 0.72, 6), goldMat, [0, 2.86, 0]),
    meteorOrb,
    meteorRingA,
    meteorRingB,
    scepterGlow,
  );
  rightArm.add(scepter);
  body.add(leftArm, rightArm);

  // Two monumental counter-rotating molten-gold calligraphic runic halos
  const verticalHalo = runeHalo(3.4, 0xffbe54, 0.92, [0, 2.75, -0.46]);
  const horizontalHalo = runeHalo(3.7, 0xff6a24, 0.84, [0, 0.68, 0], -Math.PI / 2);
  body.add(verticalHalo, horizontalHalo);

  let phase = Math.random() * 6;
  let slamAnim = 0;
  return finalizeRig(root, 1.58, 0xff7b28, {
    triggerAttack() { slamAnim = 1.0; },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 2.4);
      phase += dt * 2.4;
      slamAnim = Math.max(0, slamAnim - dt * 1.85);
      sovereignCloth.update(dt, 0.34 + speedNorm * 0.8);

      body.position.y = 0.16 + Math.sin(phase) * 0.14;
      verticalHalo.rotation.z -= dt * (0.5 + slamAnim * 1.1);
      horizontalHalo.rotation.z += dt * (0.74 + slamAnim * 1.25);
      meteorOrb.rotation.y += dt * (2.6 + slamAnim * 7);
      meteorRingA.rotation.x += dt * (2.2 + slamAnim * 6);
      meteorRingB.rotation.y -= dt * (3.1 + slamAnim * 8);

      // 3-stage Meteor Forge Scepter slam
      let armPitch = -0.14;
      let scepterPitch = 0.08;
      let torsoPitch = 0;
      if (slamAnim > 0) {
        const t = 1 - slamAnim;
        if (t < 0.35) {
          const w = Math.sin((t / 0.35) * (Math.PI / 2));
          armPitch = -0.14 - w * 0.64;
          scepterPitch = 0.08 - w * 0.45;
          torsoPitch = -w * 0.09;
        } else if (t < 0.65) {
          const u = (t - 0.35) / 0.3;
          const s = u * u * (3 - 2 * u);
          armPitch = -0.78 + s * 1.2;
          scepterPitch = -0.37 + s * 1.5;
          torsoPitch = -0.09 + s * 0.27;
        } else {
          const r = (t - 0.65) / 0.35;
          const s = r * r * (3 - 2 * r);
          armPitch = 0.42 - s * 0.56;
          scepterPitch = 1.13 - s * 1.05;
          torsoPitch = 0.18 - s * 0.18;
        }
      }
      body.rotation.x = torsoPitch;
      rightArm.rotation.x = armPitch;
      scepter.rotation.x = scepterPitch;
      leftArm.rotation.x = Math.sin(phase * 0.8) * 0.14 + Math.sin(slamAnim * Math.PI) * 0.28;
      scepterGlow.scale.setScalar(2.3 + Math.sin(slamAnim * Math.PI) * 1.35);
    },
  });
}

export function buildVolcanicEnemyRig(kind: EnemyKind): CharacterRig {
  switch (kind) {
    case 'raider':
      return buildCinderWraithRig();
    case 'jackal':
      return buildMagmaHoundRig();
    case 'viper':
      return buildLavaWyrmRig();
    case 'scorpion':
      return buildObsidianStalkerRig();
    case 'juggernaut':
      return buildBasaltBulwarkRig();
    case 'acolyte':
      return buildPyreSeerRig();
    case 'warlord':
      return buildObsidianColossusRig();
  }
}
