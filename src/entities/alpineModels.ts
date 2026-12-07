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

type Vec3Tuple = [number, number, number];

/* ============================================================================
 * CACHED PROCEDURAL ALPINE CANVAS TEXTURES
 * Shared across all Alpine rigs; NEVER disposed by per-rig dispose().
 * ========================================================================== */

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts?: { repeatX?: number; repeatY?: number; srgb?: boolean; clampV?: boolean },
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  if (opts?.srgb !== false) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = opts?.clampV ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(opts?.repeatX ?? 1, opts?.repeatY ?? 1);
  tex.needsUpdate = true;
  return tex;
}

function fillVGrad(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  stops: Array<[number, string]>,
  diagonal = false,
): void {
  const grad = ctx.createLinearGradient(0, 0, diagonal ? w : 0, h);
  for (const [t, col] of stops) grad.addColorStop(t, col);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

/** Slate-ivory & sky-gold wind-swept ceremonial cloak for Gale Strider. */
let galeRobeCache: THREE.CanvasTexture | null = null;
function getGaleRobeTexture(): THREE.CanvasTexture {
  if (galeRobeCache) return galeRobeCache;
  galeRobeCache = makeCanvasTex(512, 512, (ctx, s) => {
    fillVGrad(ctx, s, s, [
      [0.0, '#f3efe4'],
      [0.42, '#c7d3df'],
      [0.78, '#4e6884'],
      [1.0, '#2a3d55'],
    ]);
    ctx.fillStyle = 'rgba(255, 246, 224, 0.06)';
    for (let i = 0; i < s; i += 6) {
      ctx.fillRect(0, i, s, 1);
      ctx.fillRect(i, 0, 1, s);
    }
    // Sky-gold & bronze geometric hem band (y near s -> uv.y = 0)
    ctx.fillStyle = '#f2cc74';
    ctx.fillRect(0, s - 82, s, 8);
    ctx.fillRect(0, s - 22, s, 10);
    ctx.fillStyle = '#1f2f45';
    ctx.fillRect(0, s - 74, s, 52);

    ctx.strokeStyle = '#9ce0ff';
    ctx.fillStyle = '#fae09a';
    ctx.lineWidth = 3;
    for (let x = 16; x < s; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, s - 48);
      ctx.lineTo(x + 14, s - 66);
      ctx.lineTo(x + 28, s - 48);
      ctx.lineTo(x + 14, s - 30);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 28, s - 48);
      ctx.quadraticCurveTo(x + 38, s - 60, x + 48, s - 48);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + 14, s - 48, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(244, 210, 128, 0.9)';
    ctx.fillRect(s * 0.5 - 6, 0, 12, s - 82);
    ctx.fillStyle = '#3c5674';
    ctx.fillRect(s * 0.5 - 2, 0, 4, s - 82);
    ctx.fillStyle = '#f2cc74';
    ctx.fillRect(0, 18, s, 7);
    ctx.fillStyle = '#9ce0ff';
    ctx.fillRect(0, 32, s, 3.5);
  });
  return galeRobeCache;
}

/** Radiant ivory-to-sky-gold billowing wind ribbon texture. */
let windRibbonCache: THREE.CanvasTexture | null = null;
function getWindRibbonTexture(): THREE.CanvasTexture {
  if (windRibbonCache) return windRibbonCache;
  windRibbonCache = makeCanvasTex(128, 512, (ctx, w, h) => {
    fillVGrad(ctx, w, h, [
      [0.0, '#f5efe2'],
      [0.45, '#e6c576'],
      [0.82, '#86d6ff'],
      [1.0, '#ebfbff'],
    ]);
    ctx.fillStyle = '#f8df96';
    ctx.fillRect(0, 0, 11, h);
    ctx.fillRect(w - 11, 0, 11, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    for (let y = 26; y < h - 36; y += 54) {
      ctx.beginPath();
      ctx.moveTo(w * 0.24, y + 20);
      ctx.lineTo(w * 0.5, y);
      ctx.lineTo(w * 0.76, y + 20);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w * 0.5, y + 28, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  return windRibbonCache;
}

/** Tattered storm-slate & silver-gold billowing cloak color + alpha cutout. */
let cloudWraithCloakCache: THREE.CanvasTexture | null = null;
let cloudWraithAlphaCache: THREE.CanvasTexture | null = null;

function getCloudWraithCloakTexture(): THREE.CanvasTexture {
  if (cloudWraithCloakCache) return cloudWraithCloakCache;
  cloudWraithCloakCache = makeCanvasTex(512, 512, (ctx, s) => {
    fillVGrad(ctx, s, s, [
      [0.0, '#9db2c8'],
      [0.4, '#5e748d'],
      [0.76, '#364961'],
      [1.0, '#1e2c3e'],
    ]);
    for (let x = 0; x < s; x += 28) {
      const fold = ctx.createLinearGradient(x, 0, x + 28, 0);
      fold.addColorStop(0, 'rgba(18, 28, 44, 0.36)');
      fold.addColorStop(0.5, 'rgba(220, 232, 244, 0.22)');
      fold.addColorStop(1, 'rgba(18, 28, 44, 0.36)');
      ctx.fillStyle = fold;
      ctx.fillRect(x, 0, 28, s);
    }
    ctx.strokeStyle = 'rgba(232, 206, 138, 0.65)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, s - 118);
    ctx.lineTo(s, s - 118);
    ctx.stroke();
  });
  return cloudWraithCloakCache;
}

function getCloudWraithAlphaTexture(): THREE.CanvasTexture {
  if (cloudWraithAlphaCache) return cloudWraithAlphaCache;
  cloudWraithAlphaCache = makeCanvasTex(
    512,
    512,
    (ctx, s) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.moveTo(0, s);
      const teeth = 18;
      for (let i = 0; i <= teeth; i++) {
        const depth =
          i % 2 === 0
            ? 18 + Math.sin(i * 2.1) * 12
            : 108 + Math.cos(i * 1.7) * 34;
        ctx.lineTo((i / teeth) * s, s - depth);
      }
      ctx.lineTo(s, s);
      ctx.closePath();
      ctx.fill();
    },
    { srgb: false, clampV: true },
  );
  return cloudWraithAlphaCache;
}

/** Hammered alpine granite & burnished bronze armor texture. */
let alpineArmorCache: THREE.CanvasTexture | null = null;
function getAlpineArmorTexture(): THREE.CanvasTexture {
  if (alpineArmorCache) return alpineArmorCache;
  alpineArmorCache = makeCanvasTex(256, 256, (ctx, s) => {
    fillVGrad(
      ctx,
      s,
      s,
      [
        [0.0, '#8d96a1'],
        [0.5, '#616b78'],
        [1.0, '#3a4350'],
      ],
      true,
    );
    ctx.strokeStyle = 'rgba(242, 206, 122, 0.9)';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(14, 14, s - 28, s - 28);
    ctx.beginPath();
    ctx.moveTo(s * 0.5, 28);
    ctx.lineTo(s - 34, s * 0.52);
    ctx.lineTo(s * 0.5, s - 28);
    ctx.lineTo(34, s * 0.52);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(136, 222, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(34, s * 0.34);
    ctx.lineTo(s - 34, s * 0.34);
    ctx.moveTo(34, s * 0.68);
    ctx.lineTo(s - 34, s * 0.68);
    ctx.stroke();
  });
  return alpineArmorCache;
}

/** Sky-blue & sunlit gold ceremonial robe for the Storm-Chime Seer. */
let alpineMysticRobeCache: THREE.CanvasTexture | null = null;
function getAlpineMysticRobeTexture(): THREE.CanvasTexture {
  if (alpineMysticRobeCache) return alpineMysticRobeCache;
  alpineMysticRobeCache = makeCanvasTex(512, 512, (ctx, s) => {
    fillVGrad(ctx, s, s, [
      [0.0, '#3675ad'],
      [0.5, '#245485'],
      [0.86, '#173a61'],
      [1.0, '#0f2744'],
    ]);
    ctx.strokeStyle = 'rgba(246, 214, 132, 0.28)';
    ctx.lineWidth = 8;
    for (let b = 0; b < 3; b++) {
      ctx.beginPath();
      for (let x = 0; x <= s; x += 16) {
        const y = 148 + b * 78 + Math.sin((x / s) * Math.PI * 4 + b) * 16;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#f2cc74';
    ctx.fillRect(0, s - 72, s, 6);
    ctx.fillRect(0, s - 16, s, 7);
    ctx.strokeStyle = '#9ce4ff';
    ctx.lineWidth = 3;
    for (let x = 24; x < s; x += 48) {
      ctx.beginPath();
      ctx.arc(x, s - 44, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, s - 57);
      ctx.lineTo(x, s - 31);
      ctx.stroke();
    }
  });
  return alpineMysticRobeCache;
}

/** Gilded-feather ivory & sky-azure sovereign robe for Sky Sovereign. */
let skySovereignRobeCache: THREE.CanvasTexture | null = null;
function getSkySovereignRobeTexture(): THREE.CanvasTexture {
  if (skySovereignRobeCache) return skySovereignRobeCache;
  skySovereignRobeCache = makeCanvasTex(512, 512, (ctx, s) => {
    fillVGrad(ctx, s, s, [
      [0.0, '#f7f2e4'],
      [0.42, '#ded2b8'],
      [0.8, '#557da6'],
      [1.0, '#274263'],
    ]);
    ctx.strokeStyle = 'rgba(232, 186, 86, 0.44)';
    ctx.lineWidth = 2.6;
    for (let row = 96; row < s - 64; row += 34) {
      const shift = ((row / 34) % 2) * 24;
      for (let x = -24; x < s + 24; x += 48) {
        ctx.beginPath();
        ctx.arc(x + shift, row, 24, 0, Math.PI);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#254873';
    ctx.fillRect(0, 0, s, 90);
    ctx.fillRect(s * 0.5 - 38, 90, 76, s - 90);
    ctx.fillRect(0, s - 56, s, 56);
    ctx.fillStyle = '#f5d074';
    ctx.fillRect(0, 12, s, 10);
    ctx.fillRect(0, 74, s, 12);
    ctx.fillRect(s * 0.5 - 43, 90, 8, s - 90);
    ctx.fillRect(s * 0.5 + 35, 90, 8, s - 90);
    ctx.fillRect(0, s - 62, s, 8);
    ctx.fillStyle = '#9be8ff';
    ctx.fillRect(0, s - 14, s, 8);
    ctx.strokeStyle = '#9be8ff';
    ctx.lineWidth = 3.4;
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
  return skySovereignRobeCache;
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
    roughness: opts?.roughness ?? 0.58,
    metalness: opts?.metalness ?? 0.14,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    side: opts?.side ?? THREE.FrontSide,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
  });
}

function makeMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos?: Vec3Tuple,
  rot?: Vec3Tuple,
  scale?: Vec3Tuple,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  return m;
}

function makeLathe(
  pts: Array<[number, number]>,
  segs: number,
  mat: THREE.Material,
): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.LatheGeometry(
      pts.map(([x, y]) => new THREE.Vector2(x, y)),
      segs,
    ),
    mat,
  );
}

function makeGlow(color: number, scale: number, opacity: number): THREE.Sprite {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  sprite.scale.set(scale, scale, 1);
  return sprite;
}

function makeRuneHalo(size: number, color: number, opacity: number): THREE.Mesh {
  const m = new THREE.Mesh(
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
      const list = Array.isArray(child.material)
        ? child.material
        : [child.material];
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
  const shadow = makeMesh(
    new THREE.PlaneGeometry(shadowRadius * 2.45, shadowRadius * 2.45),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.72,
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
      const mats = Array.isArray(child.material)
        ? child.material
        : [child.material];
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
          r.material.emissiveIntensity = 0.58;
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

/**
 * Winged bronze-and-ivory Journey symbolic mask with deep slate eye recess,
 * glowing sky-white eyes (or visor), and sweeping gilded temple wings.
 */
function buildWingedMask(
  ivoryMat: THREE.Material,
  bronzeMat: THREE.Material,
  eyeMat: THREE.Material,
  scale = 1,
  useVisor = false,
): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);
  g.add(
    makeMesh(
      new THREE.SphereGeometry(0.19, 14, 12),
      ivoryMat,
      undefined,
      undefined,
      [0.84, 1.15, 0.52],
    ),
    makeMesh(
      new THREE.BoxGeometry(0.23, 0.068, 0.04),
      makeMat(0x142030, { roughness: 0.92 }),
      [0, 0.026, 0.082],
    ),
    makeMesh(
      new THREE.OctahedronGeometry(0.042, 0),
      bronzeMat,
      [0, 0.132, 0.095],
      undefined,
      [0.62, 1.45, 0.35],
    ),
    makeMesh(new THREE.BoxGeometry(0.016, 0.095, 0.022), bronzeMat, [
      0, -0.054, 0.098,
    ]),
  );
  if (useVisor) {
    g.add(
      makeMesh(new THREE.BoxGeometry(0.21, 0.046, 0.045), eyeMat, [
        0, 0.026, 0.104,
      ]),
    );
  } else {
    const eyeGeo = new THREE.SphereGeometry(0.027, 8, 8);
    for (const s of [-1, 1]) {
      g.add(
        makeMesh(
          eyeGeo,
          eyeMat,
          [s * 0.058, 0.028, 0.102],
          undefined,
          [1.22, 0.72, 0.65],
        ),
      );
    }
  }
  const wingGeo = new THREE.ConeGeometry(0.048, 0.24, 4);
  for (const s of [-1, 1]) {
    g.add(
      makeMesh(
        wingGeo,
        bronzeMat,
        [s * 0.2, 0.09, 0.01],
        [-0.35, s * 0.28, s * -1.08],
        [0.5, 1, 0.35],
      ),
    );
  }
  return g;
}

/** Builds an N-segment UV-sliced billowing wind ribbon chain trailing toward -Z. */
function buildWindRibbonChain(
  parent: THREE.Object3D,
  mat: THREE.Material,
  segCount: number,
  segLen: number,
  baseWidth: number,
): THREE.Group[] {
  const segs: THREE.Group[] = [];
  let node = parent;
  for (let i = 0; i < segCount; i++) {
    const pivot = new THREE.Group();
    if (i > 0) pivot.position.set(0, -0.012, -segLen);
    const geo = new THREE.PlaneGeometry(
      baseWidth * (1 - i * 0.055),
      segLen * 1.18,
    );
    const uv = geo.attributes.uv;
    const v0 = i / segCount;
    const v1 = (i + 1) / segCount;
    uv.setXY(0, 0, 1 - v0);
    uv.setXY(1, 1, 1 - v0);
    uv.setXY(2, 0, 1 - v1);
    uv.setXY(3, 1, 1 - v1);
    uv.needsUpdate = true;
    pivot.add(
      makeMesh(geo, mat, [0, 0, -segLen * 0.5], [Math.PI / 2, 0, 0]),
    );
    node.add(pivot);
    segs.push(pivot);
    node = pivot;
  }
  return segs;
}

/* ============================================================================
 * PLAYABLE HERO — GALE STRIDER
 * ========================================================================== */

export function buildGaleStriderRig(): CharacterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const robeCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getGaleRobeTexture(),
    rimColor: 0x9ce0ff,
    rimStrength: 0.54,
    roughness: 0.6,
    waveAmplitude: 0.09,
    hemAtZeroV: true,
  });
  const mantleCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getGaleRobeTexture(),
    rimColor: 0x9ce0ff,
    rimStrength: 0.6,
    roughness: 0.56,
    waveAmplitude: 0.065,
    hemAtZeroV: true,
  });

  const slateHoodMat = makeMat(0x3a4f69, { roughness: 0.62, side: THREE.DoubleSide });
  const bootMat = makeMat(0x233042, { roughness: 0.78 });
  const bronzeMat = makeMat(0xe8bd66, {
    emissive: 0x6b4d1a,
    emissiveIntensity: 0.26,
    roughness: 0.25,
    metalness: 0.74,
  });
  const ivoryMat = makeMat(0xf7f2e6, {
    emissive: 0xd0c29e,
    emissiveIntensity: 0.18,
    roughness: 0.28,
  });
  const skyWhiteMat = makeMat(0xf4fdff, {
    emissive: 0x8ce4ff,
    emissiveIntensity: 1.7,
    roughness: 0.1,
  });
  const stormGoldMat = makeMat(0xfff3bc, {
    emissive: 0xffe074,
    emissiveIntensity: 1.35,
    roughness: 0.14,
    metalness: 0.28,
  });
  const ribbonMat = makeMat(0xffffff, {
    map: getWindRibbonTexture(),
    emissive: 0x84c8f2,
    emissiveIntensity: 0.42,
    roughness: 0.48,
    side: THREE.DoubleSide,
  });

  // Agile mountain strider legs with bronze ankle greave cuffs
  const legGeo = new THREE.CapsuleGeometry(0.064, 0.34, 4, 8);
  const cuffGeo = new THREE.TorusGeometry(0.072, 0.015, 6, 12);
  const leftLegPivot = new THREE.Group();
  const rightLegPivot = new THREE.Group();
  const legPairs: Array<[THREE.Group, number]> = [
    [leftLegPivot, -0.12],
    [rightLegPivot, 0.12],
  ];
  for (const [p, lx] of legPairs) {
    p.position.set(lx, 0.5, 0);
    p.add(
      makeMesh(legGeo, bootMat, [0, -0.22, 0]),
      makeMesh(cuffGeo, bronzeMat, [0, -0.35, 0], [Math.PI / 2, 0, 0]),
    );
    bodyPivot.add(p);
  }

  // Flared slate-ivory & sky-gold lower ceremonial cloak (bottom-to-top)
  bodyPivot.add(
    makeLathe(
      [
        [0.56, 0.16],
        [0.45, 0.44],
        [0.31, 0.74],
        [0.22, 0.96],
      ],
      22,
      robeCloth.material,
    ),
    makeMesh(
      new THREE.TorusGeometry(0.23, 0.036, 8, 20),
      bronzeMat,
      [0, 0.96, 0],
      [Math.PI / 2, 0, 0],
    ),
    makeMesh(
      new THREE.OctahedronGeometry(0.054, 0),
      skyWhiteMat,
      [0, 0.96, 0.24],
      undefined,
      [0.75, 1.25, 0.45],
    ),
  );

  // Independent Upper-Body Aim Pivot
  const upperTorso = new THREE.Group();
  upperTorso.position.set(0, 0.96, 0);
  bodyPivot.add(upperTorso);
  upperTorso.add(
    makeLathe(
      [
        [0.46, 0.05],
        [0.38, 0.24],
        [0.27, 0.42],
        [0.16, 0.52],
      ],
      20,
      mantleCloth.material,
    ),
    makeMesh(
      new THREE.TorusGeometry(0.175, 0.028, 8, 20),
      bronzeMat,
      [0, 0.52, 0],
      [Math.PI / 2, 0, 0],
    ),
  );

  // Swept wind-hood + winged bronze-and-ivory symbolic mask
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.68, 0.01);
  const mask = buildWingedMask(ivoryMat, bronzeMat, skyWhiteMat, 0.96);
  mask.position.set(0, 0.01, 0.14);
  headGroup.add(
    makeMesh(
      new THREE.SphereGeometry(0.235, 16, 14),
      slateHoodMat,
      [0, 0.02, -0.02],
      undefined,
      [0.96, 1.08, 1.06],
    ),
    new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.14, -0.06),
          new THREE.Vector3(0, 0.28, -0.24),
          new THREE.Vector3(0, 0.2, -0.44),
        ]),
        8,
        0.085,
        8,
        false,
      ),
      slateHoodMat,
    ),
    makeMesh(
      new THREE.TorusGeometry(0.205, 0.022, 8, 20),
      bronzeMat,
      [0, 0.01, 0.12],
      undefined,
      [0.88, 1.13, 1],
    ),
    mask,
  );
  upperTorso.add(headGroup);

  // Twin 8-segment billowing wind ribbons streaming from bronze shoulder clasps
  const claspGeo = new THREE.OctahedronGeometry(0.055, 0);
  const leftRibbonRoot = new THREE.Group();
  leftRibbonRoot.position.set(-0.26, 0.44, -0.14);
  const rightRibbonRoot = new THREE.Group();
  rightRibbonRoot.position.set(0.26, 0.44, -0.14);
  leftRibbonRoot.add(new THREE.Mesh(claspGeo, bronzeMat));
  rightRibbonRoot.add(new THREE.Mesh(claspGeo, bronzeMat));
  upperTorso.add(leftRibbonRoot, rightRibbonRoot);
  const leftRibbon = buildWindRibbonChain(leftRibbonRoot, ribbonMat, 8, 0.22, 0.17);
  const rightRibbon = buildWindRibbonChain(rightRibbonRoot, ribbonMat, 8, 0.22, 0.17);

  // Left arm (wind-balance stance) + Right arm wielding the Storm Spear (+Z)
  const sleeveGeo = new THREE.CapsuleGeometry(0.062, 0.34, 4, 8);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.26, 0.36, 0.04);
  leftArm.add(
    makeMesh(sleeveGeo, slateHoodMat, [-0.04, -0.06, 0.18], [Math.PI * 0.42, 0, 0.22]),
    makeMesh(cuffGeo, bronzeMat, [-0.08, -0.1, 0.34]),
  );

  const rightArm = new THREE.Group();
  rightArm.position.set(0.28, 0.36, 0.06);
  rightArm.add(
    makeMesh(sleeveGeo, slateHoodMat, [-0.02, -0.02, 0.2], [Math.PI / 2, 0, 0]),
    makeMesh(cuffGeo, bronzeMat, [-0.02, -0.02, 0.38]),
  );

  const spearGroup = new THREE.Group();
  spearGroup.position.set(-0.02, -0.02, 0.36);
  const tempestGuard = new THREE.Group();
  tempestGuard.position.z = 0.74;
  tempestGuard.add(new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.018, 6, 14), bronzeMat));
  const prongGeo = new THREE.OctahedronGeometry(0.042, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    tempestGuard.add(
      makeMesh(
        prongGeo,
        stormGoldMat,
        [Math.cos(a) * 0.125, Math.sin(a) * 0.125, 0.06],
        undefined,
        [0.45, 0.45, 1.85],
      ),
    );
  }
  const stormArc = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.06, 0.04, 0.8),
        new THREE.Vector3(-0.07, 0.08, 1.02),
        new THREE.Vector3(0.07, -0.06, 1.24),
        new THREE.Vector3(-0.04, 0.03, 1.48),
        new THREE.Vector3(0, 0, 1.72),
      ]),
      10,
      0.014,
      5,
      false,
    ),
    skyWhiteMat,
  );
  const spearGlow = makeGlow(0x9ce8ff, 1.2, 0.74);
  spearGlow.position.z = 1.22;
  spearGroup.add(
    makeMesh(new THREE.CylinderGeometry(0.024, 0.032, 1.62, 8), bronzeMat, [0, 0, 0.16], [Math.PI / 2, 0, 0]),
    makeMesh(new THREE.ConeGeometry(0.038, 0.18, 6), stormGoldMat, [0, 0, -0.72], [-Math.PI / 2, 0, 0]),
    tempestGuard,
    makeMesh(new THREE.ConeGeometry(0.082, 0.92, 6), stormGoldMat, [0, 0, 1.28], [Math.PI / 2, 0, 0]),
    stormArc,
    spearGlow,
  );
  rightArm.add(spearGroup);
  upperTorso.add(leftArm, rightArm);

  let phase = 0;
  let windPhase = 0;
  let aimYawOffset = 0;
  let thrustAnim = 0;

  return finalizeRig(root, 0.72, 0x9ce0ff, {
    setAimYawOffset(deltaYaw: number) {
      aimYawOffset = THREE.MathUtils.clamp(deltaYaw, -1.65, 1.65);
    },
    triggerAttack() {
      thrustAnim = 1.0;
    },
    updateAnim(moveSpeed, dt, attackPulse = 0) {
      const speedNorm = Math.min(1, moveSpeed / 6.5);
      phase += dt * (3.2 + moveSpeed * 1.45);
      windPhase += dt * (4.8 + moveSpeed * 1.35);
      thrustAnim = Math.max(0, thrustAnim - dt * 5.0);
      const firePulse = Math.max(attackPulse, thrustAnim);

      robeCloth.update(dt, 0.3 + speedNorm * 1.05);
      mantleCloth.update(dt, 0.25 + speedNorm * 0.95);

      const stride = Math.sin(phase) * 0.62 * speedNorm;
      leftLegPivot.rotation.x = stride;
      rightLegPivot.rotation.x = -stride;
      bodyPivot.rotation.z = -Math.sin(phase) * 0.07 * speedNorm;
      bodyPivot.rotation.x = 0.08 * speedNorm;
      bodyPivot.position.y =
        Math.abs(Math.sin(phase)) * 0.065 * speedNorm +
        Math.sin(windPhase * 0.6) * 0.024 * (1 - speedNorm);

      upperTorso.rotation.y +=
        (aimYawOffset - upperTorso.rotation.y) * Math.min(1, dt * 18);

      rightArm.position.z = 0.06 + firePulse * 0.36;
      leftArm.position.z = 0.04 - firePulse * 0.14;
      tempestGuard.rotation.z += dt * (2.6 + firePulse * 12);
      stormArc.rotation.z -= dt * (4.5 + firePulse * 14);
      spearGroup.scale.setScalar(1 + firePulse * 0.13);
      spearGlow.material.opacity = 0.6 + firePulse * 0.38;
      spearGlow.scale.setScalar(1.2 + firePulse * 0.56);

      const updateRibbon = (segs: THREE.Group[], offset: number, side: number) => {
        for (let i = 0; i < segs.length; i++) {
          const seg = segs[i];
          const lift = i === 0 ? 0.18 + speedNorm * 0.36 : 0.02 + speedNorm * 0.045;
          seg.rotation.x =
            lift + Math.sin(windPhase + offset - i * 0.56) * (0.1 + speedNorm * 0.13);
          seg.rotation.y =
            (i === 0 ? side * 0.22 - upperTorso.rotation.y * 0.24 : 0) +
            Math.cos(windPhase * 0.88 + offset - i * 0.5) * (0.09 + speedNorm * 0.14);
        }
      };
      updateRibbon(leftRibbon, 0, -1);
      updateRibbon(rightRibbon, 1.45, 1);
    },
  });
}

/* ============================================================================
 * ALPINE VALLEY ENEMIES (7 DISTINCT OPTION-B JOURNEY ALPINE FOES)
 * ========================================================================== */

/** 1. RAIDER -> CLOUD-WRAITH */
function buildCloudWraithRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const wraithCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getCloudWraithCloakTexture(),
    alphaMap: getCloudWraithAlphaTexture(),
    alphaTest: 0.44,
    rimColor: 0xaadfff,
    rimStrength: 0.64,
    roughness: 0.66,
    waveAmplitude: 0.16,
    hemAtZeroV: true,
  });
  const hoodMat = makeMat(0x52677f, { roughness: 0.64, side: THREE.DoubleSide });
  const silverGoldMat = makeMat(0xe5d094, {
    emissive: 0x6f6034,
    emissiveIntensity: 0.3,
    roughness: 0.28,
    metalness: 0.66,
  });
  const eyeMat = makeMat(0xffffff, {
    emissive: 0xb2f0ff,
    emissiveIntensity: 2.0,
    roughness: 0.08,
  });
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xd4f0ff,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  body.add(
    makeLathe(
      [
        [0.62, 0.1],
        [0.5, 0.48],
        [0.35, 0.94],
        [0.24, 1.32],
        [0.14, 1.46],
      ],
      22,
      wraithCloth.material,
    ),
  );

  const head = new THREE.Group();
  head.position.set(0, 1.54, 0.04);
  head.add(
    makeMesh(new THREE.SphereGeometry(0.25, 14, 12), hoodMat, undefined, undefined, [0.95, 1.14, 1.12]),
    makeMesh(new THREE.ConeGeometry(0.17, 0.46, 10), hoodMat, [0, 0.24, -0.15], [-0.82, 0, 0]),
    makeMesh(new THREE.TorusGeometry(0.19, 0.018, 6, 18), silverGoldMat, [0, -0.01, 0.13], undefined, [0.9, 1.12, 1]),
    makeMesh(new THREE.SphereGeometry(0.175, 12, 10), makeMat(0x0b121e, { roughness: 0.98 }), [0, -0.02, 0.13], undefined, [0.86, 1.05, 0.62]),
  );
  const eyeGeo = new THREE.SphereGeometry(0.03, 8, 8);
  for (const s of [-1, 1]) head.add(makeMesh(eyeGeo, eyeMat, [s * 0.058, 0.012, 0.238]));
  body.add(head);

  const sleeveGeo = new THREE.ConeGeometry(0.15, 0.56, 10, 1, true);
  const mistGeo = new THREE.PlaneGeometry(0.24, 0.62);
  const arms: THREE.Group[] = [];
  const mists: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.28, 1.24, 0.08);
    const mist = makeMesh(mistGeo, mistMat, [s * 0.05, -0.32, 0.28], [0, Math.PI / 2, 0]);
    mist.userData.noShadow = true;
    arm.add(
      makeMesh(sleeveGeo, hoodMat, [s * 0.04, -0.06, 0.22], [Math.PI * 0.62, 0, 0]),
      makeMesh(new THREE.ConeGeometry(0.04, 0.22, 6), silverGoldMat, [s * 0.05, -0.12, 0.5], [Math.PI * 0.5, 0, 0]),
      mist,
    );
    body.add(arm);
    arms.push(arm);
    mists.push(mist);
  }

  let phase = Math.random() * 6;
  let lungeAnim = 0;
  return finalizeRig(root, 0.68, 0xa8e8ff, {
    triggerAttack() {
      lungeAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 3.8);
      phase += dt * (3.3 + moveSpeed * 1.4);
      lungeAnim = Math.max(0, lungeAnim - dt * 3.8);
      wraithCloth.update(dt, 0.4 + speedNorm * 1.1);
      body.position.y = 0.1 + Math.sin(phase * 0.9) * 0.09;
      body.rotation.x = 0.12 + speedNorm * 0.14 + lungeAnim * 0.2;
      arms[0].rotation.x = Math.sin(phase) * 0.28 - lungeAnim * 0.48;
      arms[1].rotation.x = -Math.sin(phase) * 0.28 - lungeAnim * 0.48;
      mists[0].rotation.z = Math.sin(phase * 1.3) * 0.22;
      mists[1].rotation.z = -Math.sin(phase * 1.3) * 0.22;
      head.rotation.z = Math.sin(phase * 0.65) * 0.06;
    },
  });
}

/** 2. JACKAL -> GALE WOLF SPIRIT */
function buildGaleWolfRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const slateMat = makeMat(0x5b6e84, {
    roughness: 0.46,
    metalness: 0.22,
    emissive: 0x22364d,
    emissiveIntensity: 0.22,
  });
  const silverManeMat = makeMat(0xe6eef6, {
    roughness: 0.42,
    emissive: 0x7cb8de,
    emissiveIntensity: 0.18,
  });
  const skyStreakMat = makeMat(0xc4f2ff, {
    emissive: 0x56cbff,
    emissiveIntensity: 1.3,
    roughness: 0.12,
  });
  const goldAccentMat = makeMat(0xf2cf7a, {
    emissive: 0x997328,
    emissiveIntensity: 0.45,
    roughness: 0.24,
    metalness: 0.65,
  });
  const wispMat = new THREE.MeshBasicMaterial({
    color: 0xaee8ff,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const torso = makeLathe(
    [
      [0.01, -0.54],
      [0.16, -0.45],
      [0.21, -0.2],
      [0.16, 0.05],
      [0.25, 0.3],
      [0.19, 0.5],
      [0.01, 0.56],
    ],
    14,
    slateMat,
  );
  torso.rotation.x = Math.PI / 2;
  torso.position.y = 0.64;
  body.add(
    torso,
    makeMesh(new THREE.SphereGeometry(0.24, 12, 10), silverManeMat, [0, 0.72, 0.31], undefined, [1.0, 0.94, 1.12]),
    makeMesh(new THREE.CylinderGeometry(0.11, 0.15, 0.34, 10), silverManeMat, [0, 0.84, 0.42], [0.48, 0, 0]),
  );

  // Swept wind-crest shoulder fins + glowing sky-blue spine streaks
  const finGeo = new THREE.ConeGeometry(0.085, 0.46, 4);
  for (const s of [-1, 1]) {
    body.add(
      makeMesh(finGeo, silverManeMat, [s * 0.24, 0.76, 0.12], [-Math.PI * 0.46, s * -0.18, s * 0.38], [0.42, 1, 0.8]),
      makeMesh(finGeo, skyStreakMat, [s * 0.25, 0.84, 0.04], [-Math.PI * 0.42, s * -0.18, s * 0.46], [0.24, 0.78, 0.5]),
    );
  }
  for (let i = 0; i < 5; i++) {
    body.add(
      makeMesh(
        new THREE.OctahedronGeometry(0.085 * (1 - i * 0.1), 0),
        skyStreakMat,
        [0, 0.86 - i * 0.02, 0.3 - i * 0.18],
        [-0.52, 0, 0],
        [0.32, 1.45, 1.35],
      ),
    );
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.96, 0.54);
  headPivot.add(
    makeMesh(new THREE.SphereGeometry(0.15, 12, 10), slateMat, undefined, undefined, [0.88, 0.86, 1.2]),
    makeMesh(new THREE.ConeGeometry(0.085, 0.34, 8), silverManeMat, [0, -0.02, 0.24], [Math.PI / 2, 0, 0]),
  );
  const earGeo = new THREE.ConeGeometry(0.052, 0.3, 6);
  const eyeGeo = new THREE.SphereGeometry(0.032, 8, 6);
  for (const s of [-1, 1]) {
    headPivot.add(
      makeMesh(earGeo, slateMat, [s * 0.082, 0.21, -0.04], [-0.24, 0, s * -0.2]),
      makeMesh(eyeGeo, goldAccentMat, [s * 0.068, 0.032, 0.132]),
    );
  }
  body.add(headPivot);

  // 4 slender bounding legs with gilded wind-cuffs
  const legGeo = new THREE.CapsuleGeometry(0.045, 0.44, 4, 8);
  const cuffGeo = new THREE.TorusGeometry(0.052, 0.013, 6, 12);
  const legs: THREE.Group[] = [];
  for (const [lx, lz] of [
    [-0.145, 0.31],
    [0.145, 0.31],
    [-0.135, -0.34],
    [0.135, -0.34],
  ]) {
    const lp = new THREE.Group();
    lp.position.set(lx, 0.56, lz);
    lp.add(
      makeMesh(legGeo, slateMat, [0, -0.24, 0]),
      makeMesh(cuffGeo, goldAccentMat, [0, -0.42, 0], [Math.PI / 2, 0, 0]),
    );
    body.add(lp);
    legs.push(lp);
  }

  // Sweeping wind-plume tail + trailing wind wisps
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.66, -0.49);
  tailPivot.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 0.16, -0.26),
          new THREE.Vector3(0, 0.32, -0.54),
        ]),
        10,
        0.052,
        8,
        false,
      ),
      silverManeMat,
    ),
    makeMesh(new THREE.ConeGeometry(0.062, 0.24, 6), skyStreakMat, [0, 0.36, -0.6], [-Math.PI * 0.4, 0, 0]),
  );
  body.add(tailPivot);

  const wispGeo = new THREE.PlaneGeometry(0.16, 0.96);
  const wisps: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const wisp = makeMesh(wispGeo, wispMat, [s * 0.22, 0.7, -0.28], [Math.PI / 2, 0, 0]);
    wisp.userData.noShadow = true;
    body.add(wisp);
    wisps.push(wisp);
  }
  const aura = makeGlow(0x88dcff, 1.45, 0.34);
  aura.position.set(0, 0.74, 0.05);
  body.add(aura);

  let phase = Math.random() * 6;
  let biteAnim = 0;
  return finalizeRig(root, 0.64, 0x7cd8ff, {
    triggerAttack() {
      biteAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      phase += dt * (4.2 + moveSpeed * 2.4);
      biteAnim = Math.max(0, biteAnim - dt * 4.2);
      const stride = Math.min(1, moveSpeed / 3.8);
      const s = Math.sin(phase) * stride;
      legs[0].rotation.x = s * 0.94;
      legs[1].rotation.x = -s * 0.94;
      legs[2].rotation.x = -s * 0.94;
      legs[3].rotation.x = s * 0.94;
      body.position.y = Math.abs(Math.cos(phase)) * 0.11 * stride;
      body.rotation.x = Math.sin(phase) * 0.09 * stride + biteAnim * 0.18;
      headPivot.position.z = 0.54 + biteAnim * 0.18;
      tailPivot.rotation.y = Math.sin(phase * 1.3) * 0.38;
      wisps[0].rotation.z = Math.sin(phase * 1.15) * 0.26;
      wisps[1].rotation.z = -Math.sin(phase * 1.15) * 0.26;
    },
  });
}

/** 3. VIPER -> ZEPHYR SKY-SERPENT */
function buildZephyrSerpentRig(): CharacterRig {
  const root = new THREE.Group();
  const azureMat = makeMat(0x4b93c9, {
    roughness: 0.26,
    metalness: 0.42,
    emissive: 0x1b4c78,
    emissiveIntensity: 0.26,
  });
  const silverMat = makeMat(0xddecf8, {
    roughness: 0.3,
    metalness: 0.46,
    side: THREE.DoubleSide,
  });
  const goldFinMat = makeMat(0xf4ce74, {
    emissive: 0x9c7224,
    emissiveIntensity: 0.42,
    roughness: 0.22,
    metalness: 0.72,
    side: THREE.DoubleSide,
  });
  const eyeMat = makeMat(0xfffbe0, {
    emissive: 0x9cecff,
    emissiveIntensity: 1.75,
    roughness: 0.1,
  });

  // 8 streamlined azure-silver serpentine segments with gilded dorsal fins
  const segments: THREE.Group[] = [];
  const radii = [0.21, 0.19, 0.17, 0.15, 0.13, 0.105, 0.082, 0.058];
  for (let i = 0; i < radii.length; i++) {
    const seg = new THREE.Group();
    const r = radii[i];
    seg.add(
      makeMesh(
        new THREE.SphereGeometry(r, 12, 10),
        i % 2 === 0 ? azureMat : silverMat,
        undefined,
        undefined,
        [0.95, 0.8, 1.38],
      ),
    );
    if (i > 0 && i < 7) {
      seg.add(
        makeMesh(
          new THREE.ConeGeometry(r * 0.42, r * 1.5, 4),
          goldFinMat,
          [0, r * 0.88, 0],
          [-0.58, 0, 0],
          [0.35, 1, 1.3],
        ),
      );
    }
    if (i === radii.length - 1) {
      seg.add(
        makeMesh(
          new THREE.ConeGeometry(0.11, 0.32, 4),
          goldFinMat,
          [0, 0, -0.16],
          [-Math.PI / 2, 0, 0],
          [1.2, 1, 0.25],
        ),
      );
    }
    seg.position.set(0, 0.2 + r * 0.85, 0.54 - i * 0.27);
    root.add(seg);
    segments.push(seg);
  }

  // Swept horizontal azure-silver & gold mountain-wyrm wings on segment 1
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.08);
  wingShape.quadraticCurveTo(0.45, 0.18, 0.88, -0.18);
  wingShape.quadraticCurveTo(0.52, -0.34, 0.32, -0.44);
  wingShape.quadraticCurveTo(0.16, -0.24, 0, -0.22);
  wingShape.closePath();
  const wingGeo = new THREE.ShapeGeometry(wingShape);
  const wyrmWings: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const wp = new THREE.Group();
    wp.position.set(s * 0.15, 0.1, 0.04);
    wp.add(
      makeMesh(wingGeo, silverMat, undefined, [Math.PI / 2, 0, 0]),
      makeMesh(
        new THREE.BoxGeometry(0.84, 0.032, 0.034),
        goldFinMat,
        [0.42, 0.01, -0.05],
        [0, 0.26, 0],
      ),
    );
    if (s < 0) wp.scale.x = -1;
    segments[1].add(wp);
    wyrmWings.push(wp);
  }

  // Raised head with gilded wind-fin hood
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.66, 0.68);
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(0, -0.26);
  hoodShape.lineTo(0.42, -0.02);
  hoodShape.lineTo(0.36, 0.28);
  hoodShape.lineTo(0, 0.42);
  hoodShape.lineTo(-0.36, 0.28);
  hoodShape.lineTo(-0.42, -0.02);
  hoodShape.closePath();
  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  hoodGeo.center();
  headPivot.add(
    makeMesh(hoodGeo, azureMat, undefined, [-0.26, 0, 0]),
    makeMesh(new THREE.OctahedronGeometry(0.1, 0), goldFinMat, [0, 0.28, 0.05], undefined, [0.6, 1.55, 0.35]),
    makeMesh(new THREE.SphereGeometry(0.16, 12, 10), azureMat, [0, 0.04, 0.14], undefined, [0.92, 0.76, 1.34]),
  );
  const crestGeo = new THREE.ConeGeometry(0.06, 0.36, 4);
  const eyeGeo = new THREE.SphereGeometry(0.036, 8, 6);
  for (const s of [-1, 1]) {
    headPivot.add(
      makeMesh(crestGeo, goldFinMat, [s * 0.34, 0.2, 0.02], [0, 0, s * -0.68], [0.42, 1, 0.35]),
      makeMesh(eyeGeo, eyeMat, [s * 0.088, 0.085, 0.25]),
    );
  }
  const headGlow = makeGlow(0x8ae0ff, 1.15, 0.32);
  headGlow.position.set(0, 0.12, 0.06);
  headPivot.add(headGlow);
  root.add(headPivot);

  let phase = Math.random() * 6;
  let strikeAnim = 0;
  return finalizeRig(root, 0.7, 0x8ce0ff, {
    triggerAttack() {
      strikeAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      phase += dt * (4.6 + moveSpeed * 1.9);
      strikeAnim = Math.max(0, strikeAnim - dt * 4.2);
      for (let i = 0; i < segments.length; i++) {
        segments[i].position.x = Math.sin(phase - i * 0.68) * (0.14 + i * 0.02);
        segments[i].position.y =
          0.2 + radii[i] * 0.85 + Math.cos(phase * 0.9 - i * 0.5) * 0.055;
      }
      const flap = Math.sin(phase * 1.35) * 0.42 + strikeAnim * 0.35;
      wyrmWings[0].rotation.z = -flap;
      wyrmWings[1].rotation.z = flap;
      headPivot.position.x = Math.sin(phase + 0.4) * 0.12;
      headPivot.position.y = 0.66 + Math.sin(phase * 1.4) * 0.07;
      headPivot.position.z = 0.68 + Math.sin(strikeAnim * Math.PI) * 0.3;
      headPivot.rotation.y = Math.cos(phase + 0.4) * 0.26;
    },
  });
}

/** 4. SCORPION -> CRAG RAM-BEHEMOTH */
function buildCragRamRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const graniteMat = makeMat(0xffffff, {
    map: getAlpineArmorTexture(),
    roughness: 0.42,
    metalness: 0.34,
  });
  const bronzeMat = makeMat(0xe5b85c, {
    emissive: 0x6b4a16,
    emissiveIntensity: 0.28,
    roughness: 0.24,
    metalness: 0.76,
  });
  const stormOrbMat = makeMat(0xecfbff, {
    emissive: 0x6cd8ff,
    emissiveIntensity: 1.75,
    roughness: 0.1,
  });
  const eyeGoldMat = makeMat(0xfff0aa, {
    emissive: 0xffb838,
    emissiveIntensity: 1.45,
    roughness: 0.14,
  });

  const carapace = makeLathe(
    [
      [0.01, -0.66],
      [0.36, -0.55],
      [0.58, -0.15],
      [0.6, 0.24],
      [0.45, 0.56],
      [0.01, 0.68],
    ],
    14,
    graniteMat,
  );
  carapace.rotation.x = Math.PI / 2;
  carapace.scale.set(1, 1, 0.58);
  carapace.position.y = 0.48;
  body.add(carapace);

  for (let i = 0; i < 3; i++) {
    body.add(
      makeMesh(
        new THREE.CylinderGeometry(0.24 - i * 0.03, 0.34 - i * 0.03, 0.12, 6),
        bronzeMat,
        [0, 0.74 - i * 0.02, 0.24 - i * 0.26],
        undefined,
        [1.2, 1, 0.75],
      ),
    );
  }

  // Horned prow head with sweeping curved golden ram horns
  const head = new THREE.Group();
  head.position.set(0, 0.54, 0.58);
  head.add(new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.26), graniteMat));
  const hornGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.14, 0.08, 0.04),
      new THREE.Vector3(0.44, 0.24, -0.06),
      new THREE.Vector3(0.62, 0.04, 0.16),
      new THREE.Vector3(0.48, -0.06, 0.48),
    ]),
    14,
    0.066,
    8,
    false,
  );
  const hornTipGeo = new THREE.ConeGeometry(0.062, 0.2, 7);
  const eyeGeo = new THREE.SphereGeometry(0.046, 8, 6);
  for (const s of [-1, 1]) {
    const horn = new THREE.Mesh(hornGeo, bronzeMat);
    if (s < 0) horn.scale.x = -1;
    head.add(
      horn,
      makeMesh(hornTipGeo, bronzeMat, [s * 0.45, -0.08, 0.56], [Math.PI * 0.52, s * -0.32, 0]),
      makeMesh(eyeGeo, eyeGoldMat, [s * 0.15, 0.02, 0.13]),
    );
  }
  body.add(head);

  // 6 sturdy articulated granite-and-bronze legs
  const femurGeo = new THREE.CapsuleGeometry(0.056, 0.34, 4, 7);
  const kneeGeo = new THREE.OctahedronGeometry(0.072, 0);
  const tibiaGeo = new THREE.ConeGeometry(0.058, 0.54, 7);
  const legs: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const lp = new THREE.Group();
      lp.position.set(side * 0.46, 0.42, 0.28 - i * 0.3);
      lp.add(
        makeMesh(femurGeo, graniteMat, [side * 0.2, 0.08, 0], [0, 0, side * -1.16]),
        makeMesh(kneeGeo, bronzeMat, [side * 0.4, 0.14, 0]),
        makeMesh(tibiaGeo, graniteMat, [side * 0.5, -0.1, 0], [0, 0, side * -2.74]),
      );
      body.add(lp);
      legs.push(lp);
    }
  }

  // Arching 5-segment armored tail + crackling lightning-orb
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.52, -0.58);
  const tailCoords: Vec3Tuple[] = [
    [0, 0.18, -0.22],
    [0, 0.48, -0.34],
    [0, 0.82, -0.24],
    [0, 1.08, 0.0],
    [0, 1.18, 0.28],
  ];
  tailCoords.forEach((pos, idx) => {
    tailPivot.add(
      makeMesh(new THREE.SphereGeometry(0.16 - idx * 0.015, 10, 8), graniteMat, pos),
      makeMesh(new THREE.TorusGeometry(0.15 - idx * 0.014, 0.022, 6, 12), bronzeMat, pos),
    );
  });

  const orbGroup = new THREE.Group();
  orbGroup.position.set(0, 1.16, 0.54);
  const arcRingA = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 6, 14), eyeGoldMat);
  const arcRingB = makeMesh(new THREE.TorusGeometry(0.27, 0.018, 6, 14), stormOrbMat, undefined, [Math.PI / 2, 0, 0]);
  const orbGlow = makeGlow(0x7ee0ff, 1.25, 0.75);
  orbGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 1), stormOrbMat), arcRingA, arcRingB, orbGlow);
  tailPivot.add(orbGroup);
  body.add(tailPivot);

  let phase = Math.random() * 6;
  let lashAnim = 0;
  return finalizeRig(root, 0.98, 0x8ce0ff, {
    triggerAttack() {
      lashAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      phase += dt * (4 + moveSpeed * 2.1);
      lashAnim = Math.max(0, lashAnim - dt * 3.2);
      const stride = Math.min(1, moveSpeed / 2.8);
      legs.forEach((lp, idx) => {
        const wave = Math.sin(phase + (idx % 2 === 0 ? 0 : Math.PI));
        lp.rotation.y = wave * 0.28 * stride;
        lp.rotation.z = Math.abs(wave) * 0.08 * stride;
      });
      head.rotation.x = Math.sin(phase * 0.8) * 0.06 + lashAnim * 0.22;
      tailPivot.rotation.x =
        Math.sin(phase * 0.75) * 0.14 + Math.sin(lashAnim * Math.PI) * 0.54;
      arcRingA.rotation.y += dt * (3.6 + lashAnim * 8);
      arcRingB.rotation.z -= dt * (4.2 + lashAnim * 9);
      orbGlow.scale.setScalar(1.25 + lashAnim * 0.55);
      body.position.y = Math.abs(Math.sin(phase)) * 0.05 * stride;
    },
  });
}

/** 5. JUGGERNAUT -> SUMMIT WARDEN */
function buildSummitWardenRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const cloakCloth = createJourneyClothMaterial({
    color: 0x394b63,
    rimColor: 0xffe292,
    rimStrength: 0.48,
    roughness: 0.7,
    waveAmplitude: 0.085,
    hemAtZeroV: true,
  });
  const graniteMat = makeMat(0xffffff, {
    map: getAlpineArmorTexture(),
    roughness: 0.34,
    metalness: 0.56,
  });
  const goldMat = makeMat(0xebc166, {
    emissive: 0x6e4e18,
    emissiveIntensity: 0.3,
    roughness: 0.24,
    metalness: 0.76,
  });
  const ivoryMat = makeMat(0xf5efe2, { roughness: 0.3 });
  const skyVisorMat = makeMat(0xecfbff, {
    emissive: 0x6ad8ff,
    emissiveIntensity: 1.75,
    roughness: 0.1,
  });

  body.add(
    makeLathe(
      [
        [0.76, 0.08],
        [0.68, 0.55],
        [0.56, 1.15],
        [0.46, 1.56],
      ],
      20,
      cloakCloth.material,
    ),
    makeMesh(new THREE.CylinderGeometry(0.5, 0.42, 0.76, 8), graniteMat, [0, 1.42, 0]),
  );

  const pauldronGeo = new THREE.SphereGeometry(0.32, 10, 8);
  const wingCrestGeo = new THREE.ConeGeometry(0.11, 0.46, 4);
  for (const s of [-1, 1]) {
    body.add(
      makeMesh(pauldronGeo, graniteMat, [s * 0.58, 1.72, 0], undefined, [1.16, 0.72, 1.05]),
      makeMesh(wingCrestGeo, goldMat, [s * 0.66, 2.0, -0.04], [0, 0, s * -0.42], [0.45, 1, 0.8]),
    );
  }

  // Granite helm + winged bronze-ivory mask + glowing sky visor
  const head = new THREE.Group();
  head.position.set(0, 2.06, 0.04);
  const mask = buildWingedMask(ivoryMat, goldMat, skyVisorMat, 1.18, true);
  mask.position.set(0, 0, 0.19);
  head.add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.46, 6), graniteMat),
    makeMesh(new THREE.ConeGeometry(0.1, 0.42, 4), goldMat, [0, 0.36, 0], undefined, [0.5, 1, 1.2]),
    mask,
  );
  body.add(head);

  // Left arm: Embossed Winged Kite Shield
  const shieldArm = new THREE.Group();
  shieldArm.position.set(-0.64, 1.44, 0.26);
  const kiteShape = new THREE.Shape();
  kiteShape.moveTo(0, 0.96);
  kiteShape.lineTo(0.48, 0.66);
  kiteShape.lineTo(0.42, -0.18);
  kiteShape.lineTo(0, -0.96);
  kiteShape.lineTo(-0.42, -0.18);
  kiteShape.lineTo(-0.48, 0.66);
  kiteShape.closePath();
  const kiteGeo = new THREE.ExtrudeGeometry(kiteShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.028,
    bevelSegments: 2,
  });
  kiteGeo.center();

  const shieldPivot = new THREE.Group();
  shieldPivot.position.set(-0.08, -0.18, 0.36);
  shieldPivot.rotation.y = 0.26;
  shieldPivot.add(
    new THREE.Mesh(kiteGeo, graniteMat),
    makeMesh(new THREE.OctahedronGeometry(0.17, 0), skyVisorMat, [0, 0.12, 0.1], undefined, [0.72, 1.35, 0.36]),
  );
  const shieldWingGeo = new THREE.ConeGeometry(0.14, 0.56, 4);
  for (const s of [-1, 1]) {
    shieldPivot.add(
      makeMesh(shieldWingGeo, goldMat, [s * 0.28, 0.22, 0.09], [0, 0, s * -0.92], [0.45, 1, 0.3]),
    );
  }
  shieldArm.add(shieldPivot);
  body.add(shieldArm);

  // Right arm: Axis-aligned Storm Halberd
  const halberdArm = new THREE.Group();
  halberdArm.position.set(0.64, 1.5, 0.14);
  const halberd = new THREE.Group();
  halberd.position.set(0, -0.18, 0.52);
  halberd.rotation.x = Math.PI * 0.42;
  const halberdRing = makeMesh(new THREE.TorusGeometry(0.24, 0.026, 6, 16), skyVisorMat, [0, 0.88, 0]);
  halberd.add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.054, 2.1, 8), goldMat),
    makeMesh(
      new THREE.CylinderGeometry(0.34, 0.34, 0.05, 12, 1, false, -0.85, 1.7),
      goldMat,
      [0, 0.82, 0.12],
      [0, 0, Math.PI / 2],
    ),
    makeMesh(new THREE.ConeGeometry(0.075, 0.38, 6), goldMat, [0, 0.82, -0.22], [-Math.PI / 2, 0, 0]),
    makeMesh(new THREE.ConeGeometry(0.095, 0.56, 6), skyVisorMat, [0, 1.28, 0]),
    halberdRing,
  );
  halberdArm.add(halberd);
  body.add(halberdArm);

  let phase = Math.random() * 6;
  let chargeAnim = 0;
  return finalizeRig(root, 1.05, 0x8ae0ff, {
    triggerAttack() {
      chargeAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 2.6);
      phase += dt * (2.6 + moveSpeed * 1.3);
      chargeAnim = Math.max(0, chargeAnim - dt * 2.6);
      cloakCloth.update(dt, 0.25 + speedNorm * 0.8);

      const surge = Math.sin(chargeAnim * Math.PI);
      body.position.y = Math.abs(Math.sin(phase)) * 0.06 * speedNorm;
      body.rotation.x = surge * 0.2;
      body.rotation.z = Math.sin(phase) * 0.045 * speedNorm;
      shieldArm.position.z = 0.26 + surge * 0.52;
      shieldArm.rotation.y = -surge * 0.26;
      halberdArm.rotation.x = -0.2 + Math.sin(phase) * 0.2 - surge * 0.72;
      halberdArm.position.z = 0.14 + surge * 0.34;
      halberdRing.rotation.z += dt * (2.0 + chargeAnim * 7.5);
    },
  });
}

/** 6. ACOLYTE -> STORM-CHIME SEER */
function buildStormChimeSeerRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const robeCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getAlpineMysticRobeTexture(),
    rimColor: 0x9ce0ff,
    rimStrength: 0.62,
    roughness: 0.6,
    waveAmplitude: 0.12,
    hemAtZeroV: true,
  });
  const goldMat = makeMat(0xf2cb72, {
    emissive: 0x7d5a1c,
    emissiveIntensity: 0.34,
    roughness: 0.24,
    metalness: 0.74,
  });
  const ivoryMat = makeMat(0xf6f2e8, {
    emissive: 0xbcd4e6,
    emissiveIntensity: 0.18,
    roughness: 0.26,
  });
  const skyGlowMat = makeMat(0xf2fdff, {
    emissive: 0x78dcff,
    emissiveIntensity: 1.65,
    roughness: 0.1,
  });

  body.add(
    makeLathe(
      [
        [0.54, 0.22],
        [0.42, 0.66],
        [0.28, 1.14],
        [0.22, 1.46],
        [0.14, 1.58],
      ],
      20,
      robeCloth.material,
    ),
    makeMesh(new THREE.TorusGeometry(0.24, 0.036, 8, 20), goldMat, [0, 1.5, 0], [Math.PI / 2, 0, 0]),
  );

  // Head with crescent wind-mask
  const head = new THREE.Group();
  head.position.set(0, 1.72, 0.02);
  const mask = buildWingedMask(ivoryMat, goldMat, skyGlowMat, 0.9);
  mask.position.set(0, -0.01, 0.12);
  head.add(
    makeMesh(new THREE.SphereGeometry(0.22, 14, 12), makeMat(0x1f4b78, { roughness: 0.66 }), undefined, undefined, [0.92, 1.1, 1]),
    mask,
    makeMesh(
      new THREE.TorusGeometry(0.23, 0.028, 8, 18, Math.PI * 1.18),
      goldMat,
      [0, 0.36, 0.08],
      [0, 0, Math.PI * 0.91],
    ),
    makeMesh(new THREE.OctahedronGeometry(0.065, 0), skyGlowMat, [0, 0.36, 0.08]),
  );
  body.add(head);

  // Spinning sky-gold calligraphic rune halo
  const runeHalo = makeRuneHalo(1.56, 0xffe494, 0.84);
  runeHalo.position.set(0, 1.62, -0.26);
  body.add(runeHalo);

  // Resonant golden Wind-Chime Staff
  const staffArm = new THREE.Group();
  staffArm.position.set(0.4, 1.32, 0.18);
  const chimePivot = new THREE.Group();
  chimePivot.position.y = 1.12;
  const chimeGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.3, 6);
  [-0.12, 0, 0.12].forEach((cx, idx) => {
    chimePivot.add(
      makeMesh(chimeGeo, idx === 1 ? skyGlowMat : goldMat, [cx, -0.14, 0], undefined, [1, idx === 1 ? 1.2 : 0.85, 1]),
    );
  });
  const chimeOrb = makeMesh(new THREE.OctahedronGeometry(0.11, 0), skyGlowMat, [0, 1.12, 0]);
  const chimeGlow = makeGlow(0x8ce2ff, 1.05, 0.78);
  chimeGlow.position.y = 1.12;
  staffArm.add(
    makeMesh(new THREE.CylinderGeometry(0.028, 0.036, 2.08, 8), goldMat, [0, -0.08, 0]),
    makeMesh(new THREE.TorusGeometry(0.23, 0.024, 8, 20), goldMat, [0, 1.12, 0]),
    chimePivot,
    chimeOrb,
    chimeGlow,
  );
  body.add(staffArm);

  let phase = Math.random() * 6;
  let castAnim = 0;
  return finalizeRig(root, 0.68, 0xffe084, {
    triggerAttack() {
      castAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 3.0);
      phase += dt * 3.3;
      castAnim = Math.max(0, castAnim - dt * 2.9);
      robeCloth.update(dt, 0.36 + speedNorm * 0.75);
      body.position.y = 0.15 + Math.sin(phase) * 0.12;
      runeHalo.rotation.z += dt * (1.05 + castAnim * 2.6);
      chimeOrb.rotation.y += dt * (3.6 + castAnim * 5);
      chimePivot.rotation.z = Math.sin(phase * 2.2) * (0.14 + castAnim * 0.32);
      staffArm.rotation.x = -0.14 - Math.sin(castAnim * Math.PI) * 0.62;
      chimeGlow.scale.setScalar(1.05 + castAnim * 0.6);
    },
  });
}

/** 7. WARLORD -> SKY SOVEREIGN (TEMPEST ROC COLOSSUS) */
function buildSkySovereignRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const sovereignCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getSkySovereignRobeTexture(),
    rimColor: 0xffe290,
    rimStrength: 0.7,
    roughness: 0.48,
    metalness: 0.2,
    waveAmplitude: 0.1,
    hemAtZeroV: true,
  });
  const goldMat = makeMat(0xf5cd6e, {
    emissive: 0x87601c,
    emissiveIntensity: 0.38,
    roughness: 0.2,
    metalness: 0.8,
  });
  const ivoryVeilMat = makeMat(0xf7f1e3, { roughness: 0.52, side: THREE.DoubleSide });
  const featherLightMat = makeMat(0xfae29c, {
    emissive: 0xa67c2c,
    emissiveIntensity: 0.32,
    roughness: 0.28,
    metalness: 0.62,
    side: THREE.DoubleSide,
  });
  const lightningMat = makeMat(0xf4feff, {
    emissive: 0x7ae2ff,
    emissiveIntensity: 1.85,
    roughness: 0.08,
  });

  // Towering flared gilded-feather sovereign robe & mantle
  body.add(
    makeLathe(
      [
        [1.18, 0.26],
        [0.98, 0.94],
        [0.76, 1.74],
        [0.68, 2.38],
        [0.42, 2.66],
      ],
      24,
      sovereignCloth.material,
    ),
    makeLathe(
      [
        [1.08, 2.04],
        [0.9, 2.38],
        [0.56, 2.64],
        [0.32, 2.74],
      ],
      22,
      goldMat,
    ),
  );

  // Regal veil + Winged Symbolic Mask + 5-ray Sunlit Tempest Crown
  const head = new THREE.Group();
  head.position.set(0, 2.98, 0.04);
  const veil = makeLathe(
    [
      [0.52, -0.34],
      [0.42, 0.04],
      [0.32, 0.34],
      [0.01, 0.44],
    ],
    16,
    ivoryVeilMat,
  );
  veil.position.z = -0.05;
  const mask = buildWingedMask(ivoryVeilMat, goldMat, lightningMat, 1.5);
  mask.position.set(0, 0.02, 0.24);
  head.add(
    veil,
    mask,
    makeMesh(new THREE.CylinderGeometry(0.31, 0.34, 0.2, 10), goldMat, [0, 0.36, 0.02]),
    makeMesh(new THREE.OctahedronGeometry(0.11, 0), lightningMat, [0, 1.06, 0.14], undefined, [0.75, 1.3, 0.75]),
  );
  const rayGeo = new THREE.ConeGeometry(0.075, 0.54, 5);
  [
    [0, 0.74, 0.14, 0, 1.2],
    [-0.23, 0.64, 0.06, 0.26, 1.0],
    [0.23, 0.64, 0.06, -0.26, 1.0],
    [-0.38, 0.5, -0.06, 0.58, 0.82],
    [0.38, 0.5, -0.06, -0.58, 0.82],
  ].forEach(([rx, ry, rz, rotZ, sc], idx) => {
    head.add(
      makeMesh(
        rayGeo,
        idx % 2 === 0 ? lightningMat : goldMat,
        [rx, ry, rz],
        [0, 0, rotZ],
        [sc * 0.72, sc * 1.25, sc * 0.6],
      ),
    );
  });
  body.add(head);

  // Sweeping animated golden wings (6 outward-fanned layered gilded feathers per wing)
  const wingArmGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.75, 0.42, -0.14),
      new THREE.Vector3(1.55, 0.62, -0.34),
      new THREE.Vector3(2.2, 0.28, -0.5),
    ]),
    12,
    0.075,
    8,
    false,
  );
  const featherGeo = new THREE.ConeGeometry(0.16, 1.45, 4);
  const leftWing = new THREE.Group();
  const rightWing = new THREE.Group();
  const wingPairs: Array<[THREE.Group, number]> = [
    [leftWing, -1],
    [rightWing, 1],
  ];
  for (const [wing, sign] of wingPairs) {
    wing.position.set(sign * 0.66, 2.48, -0.22);
    const arm = new THREE.Mesh(wingArmGeo, goldMat);
    if (sign < 0) arm.scale.x = -1;
    wing.add(arm);
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const fLen = 0.74 + (1 - Math.abs(t - 0.35)) * 0.55;
      wing.add(
        makeMesh(
          featherGeo,
          i % 2 === 0 ? featherLightMat : goldMat,
          [
            sign * (0.48 + t * 1.65),
            0.04 + Math.sin(t * Math.PI) * 0.34 - t * 0.25,
            -0.1 - t * 0.38,
          ],
          [0.22, sign * -0.16, sign * (-2.68 + t * 0.68)],
          [0.9, fLen, 0.16],
        ),
      );
    }
    body.add(wing);
  }

  // Ceremonial arms + crackling Lightning Scepter
  const sleeveGeo = new THREE.ConeGeometry(0.32, 1.02, 12, 1, true);
  const cuffGeo = new THREE.TorusGeometry(0.31, 0.04, 8, 16);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.88, 2.38, 0.06);
  leftArm.add(
    makeMesh(sleeveGeo, ivoryVeilMat, [0, -0.42, 0]),
    makeMesh(cuffGeo, goldMat, [0, -0.9, 0], [Math.PI / 2, 0, 0]),
  );

  const rightArm = new THREE.Group();
  rightArm.position.set(0.92, 2.38, 0.14);
  rightArm.add(
    makeMesh(sleeveGeo, ivoryVeilMat, [0, -0.42, 0]),
    makeMesh(cuffGeo, goldMat, [0, -0.9, 0], [Math.PI / 2, 0, 0]),
  );

  const scepter = new THREE.Group();
  scepter.position.set(0.1, -0.94, 0.18);
  const scepterArc = makeMesh(new THREE.TorusGeometry(0.46, 0.026, 6, 18), lightningMat, [0, 2.35, 0]);
  const scepterGlow = makeGlow(0x9ce8ff, 2.25, 0.88);
  scepterGlow.position.set(0, 2.35, 0.1);
  scepter.add(
    makeMesh(new THREE.CylinderGeometry(0.05, 0.064, 3.4, 10), goldMat, [0, 0.5, 0]),
    makeMesh(new THREE.TorusGeometry(0.34, 0.045, 8, 20), goldMat, [0, 2.35, 0]),
    makeMesh(new THREE.OctahedronGeometry(0.24, 1), lightningMat, [0, 2.35, 0]),
    scepterArc,
    scepterGlow,
  );
  const scepterProngGeo = new THREE.ConeGeometry(0.08, 0.82, 5);
  for (const s of [-1, 1]) {
    scepter.add(makeMesh(scepterProngGeo, goldMat, [s * 0.36, 2.58, 0], [0, 0, s * -0.34]));
  }
  rightArm.add(scepter);
  body.add(leftArm, rightArm);

  // Two monumental counter-rotating sky-gold calligraphic runic halos
  const verticalHalo = makeRuneHalo(3.45, 0xffe494, 0.92);
  verticalHalo.position.set(0, 2.75, -0.52);
  const horizontalHalo = makeRuneHalo(3.75, 0x8ce2ff, 0.84);
  horizontalHalo.rotation.x = -Math.PI / 2;
  horizontalHalo.position.set(0, 0.66, 0);
  body.add(verticalHalo, horizontalHalo);

  let phase = Math.random() * 6;
  let slamAnim = 0;
  return finalizeRig(root, 1.58, 0xffe288, {
    triggerAttack() {
      slamAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 2.4);
      phase += dt * 2.5;
      slamAnim = Math.max(0, slamAnim - dt * 1.85);
      sovereignCloth.update(dt, 0.34 + speedNorm * 0.8);

      verticalHalo.rotation.z -= dt * (0.52 + slamAnim * 1.15);
      horizontalHalo.rotation.z += dt * (0.76 + slamAnim * 1.35);
      scepterArc.rotation.y += dt * (3.2 + slamAnim * 8.5);
      scepterArc.rotation.x += dt * 1.9;

      // 3-stage Wing-Spread & Cyclone Slam animation
      let armPitch = -0.14;
      let scepterPitch = 0.08;
      let torsoPitch = 0;
      let wingSpreadBack = Math.sin(phase * 1.2) * 0.22;
      let wingBeatZ = Math.cos(phase * 1.2) * 0.14;
      let hoverLift = 0;

      if (slamAnim > 0) {
        const t = 1 - slamAnim;
        if (t < 0.36) {
          const w = Math.sin((t / 0.36) * (Math.PI / 2));
          armPitch = -0.14 - w * 0.66;
          scepterPitch = 0.08 - w * 0.42;
          torsoPitch = -w * 0.1;
          wingSpreadBack = w * 0.62;
          wingBeatZ = w * 0.44;
          hoverLift = w * 0.34;
        } else if (t < 0.66) {
          const u = (t - 0.36) / 0.3;
          const s = u * u * (3 - 2 * u);
          armPitch = -0.8 + s * 1.22;
          scepterPitch = -0.34 + s * 1.48;
          torsoPitch = -0.1 + s * 0.28;
          wingSpreadBack = 0.62 - s * 1.1;
          wingBeatZ = 0.44 - s * 0.62;
          hoverLift = 0.34 - s * 0.42;
        } else {
          const r = (t - 0.66) / 0.34;
          const s = r * r * (3 - 2 * r);
          armPitch = 0.42 - s * 0.56;
          scepterPitch = 1.14 - s * 1.06;
          torsoPitch = 0.18 - s * 0.18;
          wingSpreadBack = -0.48 * (1 - s);
          wingBeatZ = -0.18 * (1 - s);
          hoverLift = -0.08 * (1 - s);
        }
      }

      body.position.y = 0.18 + Math.sin(phase) * 0.14 + hoverLift;
      body.rotation.x = torsoPitch;
      rightArm.rotation.x = armPitch;
      scepter.rotation.x = scepterPitch;
      leftArm.rotation.x =
        Math.sin(phase * 0.8) * 0.14 - Math.sin(slamAnim * Math.PI) * 0.48;
      rightWing.rotation.y = wingSpreadBack;
      leftWing.rotation.y = -wingSpreadBack;
      rightWing.rotation.z = wingBeatZ;
      leftWing.rotation.z = -wingBeatZ;
      scepterGlow.scale.setScalar(2.25 + Math.sin(slamAnim * Math.PI) * 1.35);
    },
  });
}

export function buildAlpineEnemyRig(kind: EnemyKind): CharacterRig {
  switch (kind) {
    case 'raider':
      return buildCloudWraithRig();
    case 'jackal':
      return buildGaleWolfRig();
    case 'viper':
      return buildZephyrSerpentRig();
    case 'scorpion':
      return buildCragRamRig();
    case 'juggernaut':
      return buildSummitWardenRig();
    case 'acolyte':
      return buildStormChimeSeerRig();
    case 'warlord':
      return buildSkySovereignRig();
  }
}
