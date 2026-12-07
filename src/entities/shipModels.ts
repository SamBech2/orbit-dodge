import * as THREE from 'three';
import {
  getJourneyCrimsonRobeTexture,
  getJourneyRuneHaloTexture,
  getJourneyScarfTexture,
  getJourneyWraithAlphaTexture,
  getJourneyWraithCloakTexture,
  getViperScaleTexture,
} from '../game/charTextures';
import { PALETTE } from '../game/constants';
import {
  getContactShadowTexture,
  getGlowSpriteTexture,
} from '../game/textures';
import type { EnemyKind } from '../game/types';
import { createJourneyClothMaterial } from './clothShader';
import type { CharacterRig } from './models';

// ============================================================================
// Shared Rig Helpers (Material, Flash, Shadows, Disposal, Symbolic Mask)
// ============================================================================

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
    alphaMap?: THREE.Texture;
    alphaTest?: number;
    transparent?: boolean;
    opacity?: number;
    roughness?: number;
    metalness?: number;
    emissive?: number;
    emissiveIntensity?: number;
    side?: THREE.Side;
    depthWrite?: boolean;
  },
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    map: opts?.map ?? null,
    alphaMap: opts?.alphaMap ?? null,
    alphaTest: opts?.alphaTest ?? 0,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
    roughness: opts?.roughness ?? 0.62,
    metalness: opts?.metalness ?? 0.12,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    side: opts?.side ?? THREE.FrontSide,
    depthWrite: opts?.depthWrite ?? true,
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

function addContactShadow(root: THREE.Group, radius: number, opacity = 0.6): void {
  const geo = new THREE.PlaneGeometry(radius * 2.45, radius * 2.45);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(geo, mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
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
      r.material.emissiveIntensity = 0.58;
    } else {
      r.material.color.setHex(r.baseColor);
      r.material.emissive.setHex(r.baseEmissive);
      r.material.emissiveIntensity = r.baseEmissiveIntensity;
    }
  }
}

/**
 * Frees every per-rig BufferGeometry and Material while leaving module-cached
 * shared CanvasTextures untouched so respawning rigs never leak or break textures.
 */
function disposeObjectTree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((child) => {
    if (
      child instanceof THREE.Mesh ||
      child instanceof THREE.Line ||
      child instanceof THREE.LineSegments ||
      child instanceof THREE.Points
    ) {
      geos.add(child.geometry);
      const list = Array.isArray(child.material)
        ? child.material
        : [child.material];
      for (const m of list) mats.add(m);
    } else if (child instanceof THREE.Sprite) {
      mats.add(child.material);
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Journey-style sleek symbolic ivory-and-gold mask with recessed eye band
 * and luminous pinpoint eyes.
 */
function buildSymbolicMask(
  maskMat: THREE.Material,
  goldMat: THREE.Material,
  eyeMat: THREE.Material,
  scale = 1,
): THREE.Group {
  const maskGroup = new THREE.Group();
  maskGroup.scale.setScalar(scale);

  const face = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 14, 12),
    maskMat,
  );
  face.scale.set(0.84, 1.14, 0.52);
  maskGroup.add(face);

  const recessMat = makeMat(0x161224, { roughness: 0.9 });
  const recess = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.068, 0.04),
    recessMat,
  );
  recess.position.set(0, 0.024, 0.082);
  maskGroup.add(recess);

  const eyeGeo = new THREE.SphereGeometry(0.028, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.scale.set(1.15, 0.72, 0.65);
  eyeL.position.set(-0.056, 0.028, 0.102);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.056;
  maskGroup.add(eyeL, eyeR);

  const brow = new THREE.Mesh(new THREE.OctahedronGeometry(0.04, 0), goldMat);
  brow.scale.set(0.65, 1.35, 0.35);
  brow.position.set(0, 0.125, 0.095);
  maskGroup.add(brow);

  const noseLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.085, 0.02),
    goldMat,
  );
  noseLine.position.set(0, -0.052, 0.098);
  maskGroup.add(noseLine);

  return maskGroup;
}

// ============================================================================
// Procedural Waterworld Canvas Textures (Module-Cached)
// ============================================================================

function createCanvas2D(
  width: number,
  height: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context for shipModels');
  }
  return { canvas, ctx };
}

function finalizeCanvasTexture(
  canvas: HTMLCanvasElement,
  opts?: {
    repeatX?: number;
    repeatY?: number;
    clamp?: boolean;
    srgb?: boolean;
  },
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (opts?.srgb !== false) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  const wrap = opts?.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(opts?.repeatX ?? 1, opts?.repeatY ?? 1);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Carved salt-weathered cedar/mahogany hull planking with dark caulking seams,
 * brass rivets, and an upper gilded gold-leaf wave-scroll trim band.
 */
let weatheredTimberCache: THREE.CanvasTexture | null = null;
function getWeatheredTimberTexture(): THREE.CanvasTexture {
  if (weatheredTimberCache) return weatheredTimberCache;
  const s = 512;
  const { canvas, ctx } = createCanvas2D(s, s);

  const bg = ctx.createLinearGradient(0, 0, 0, s);
  bg.addColorStop(0.0, '#6a3c24');
  bg.addColorStop(0.35, '#542e1b');
  bg.addColorStop(0.72, '#3d2014');
  bg.addColorStop(1.0, '#27140d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);

  // Horizontal strake planks & fine carved wood grain
  const planks = 8;
  const plankH = s / planks;
  let seed = 7121;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let p = 0; p < planks; p++) {
    const y = p * plankH;
    const toneShift = (rand() - 0.5) * 18;
    const r = Math.max(25, Math.min(130, 82 - p * 5 + toneShift));
    const g = Math.max(16, Math.min(82, 46 - p * 3 + toneShift * 0.6));
    const b = Math.max(10, Math.min(54, 28 - p * 2 + toneShift * 0.4));
    ctx.fillStyle = `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
    ctx.fillRect(0, y + 3, s, plankH - 5);

    // Subtle sunlit top bevel & dark tar caulking seam
    ctx.fillStyle = 'rgba(255, 214, 158, 0.14)';
    ctx.fillRect(0, y + 3, s, 3);
    ctx.fillStyle = '#180c08';
    ctx.fillRect(0, y, s, 4);

    // Fine wood grain fibers
    for (let gLine = 0; gLine < 14; gLine++) {
      const gy = y + 6 + rand() * (plankH - 12);
      ctx.fillStyle =
        rand() > 0.45
          ? 'rgba(24, 11, 7, 0.18)'
          : 'rgba(182, 122, 74, 0.13)';
      ctx.fillRect(0, gy, s, 1.5);
    }

    // Staggered butt seams & brass treenail dots
    const buttX = ((p * 173 + 64) % (s - 64)) + 32;
    ctx.fillStyle = '#190d08';
    ctx.fillRect(buttX, y + 3, 3, plankH - 4);
    ctx.fillStyle = '#d4a652';
    ctx.beginPath();
    ctx.arc(buttX - 7, y + plankH * 0.34, 2.6, 0, Math.PI * 2);
    ctx.arc(buttX - 7, y + plankH * 0.68, 2.6, 0, Math.PI * 2);
    ctx.arc(buttX + 10, y + plankH * 0.34, 2.6, 0, Math.PI * 2);
    ctx.arc(buttX + 10, y + plankH * 0.68, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ornate gilded sheer trim band near the upper gunwale (v ~ 0.85, top of canvas)
  ctx.fillStyle = '#241218';
  ctx.fillRect(0, 18, s, 48);
  ctx.fillStyle = '#f2c464';
  ctx.fillRect(0, 14, s, 7);
  ctx.fillRect(0, 62, s, 7);

  // Repeating carved golden sun-diamond & wave scroll trim
  ctx.strokeStyle = '#ffe296';
  ctx.fillStyle = '#f5cb6e';
  ctx.lineWidth = 3;
  for (let x = 16; x < s; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 42);
    ctx.lineTo(x + 12, 28);
    ctx.lineTo(x + 24, 42);
    ctx.lineTo(x + 12, 56);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x + 36, 42, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Salt-foam weathering sheen near lower waterline
  const salt = ctx.createLinearGradient(0, s * 0.78, 0, s);
  salt.addColorStop(0, 'rgba(180, 220, 224, 0)');
  salt.addColorStop(1, 'rgba(190, 232, 235, 0.22)');
  ctx.fillStyle = salt;
  ctx.fillRect(0, s * 0.78, s, s * 0.22);

  weatheredTimberCache = finalizeCanvasTexture(canvas, {
    repeatX: 1,
    repeatY: 1,
  });
  return weatheredTimberCache;
}

/**
 * Sun-bleached warm teak deck planking for crisp top-down ship readability.
 */
let deckPlankCache: THREE.CanvasTexture | null = null;
function getDeckPlankTexture(): THREE.CanvasTexture {
  if (deckPlankCache) return deckPlankCache;
  const s = 256;
  const { canvas, ctx } = createCanvas2D(s, s);

  ctx.fillStyle = '#a37246';
  ctx.fillRect(0, 0, s, s);

  const strips = 8;
  const stripW = s / strips;
  for (let i = 0; i < strips; i++) {
    const x = i * stripW;
    ctx.fillStyle = i % 2 === 0 ? '#b28154' : '#9c6c42';
    ctx.fillRect(x + 2, 0, stripW - 3, s);
    ctx.fillStyle = '#331d12';
    ctx.fillRect(x, 0, 2.5, s);

    // Cross deck seams
    const seamY = (i * 67 + 40) % s;
    ctx.fillRect(x, seamY, stripW, 2);
    ctx.fillStyle = '#e5bd6e';
    ctx.fillRect(x + 6, seamY + 5, 2.5, 2.5);
    ctx.fillRect(x + stripW - 9, seamY + 5, 2.5, 2.5);
  }

  deckPlankCache = finalizeCanvasTexture(canvas, { repeatX: 1, repeatY: 2 });
  return deckPlankCache;
}

/**
 * Billowing cream-and-gold Pirate Mainsail canvas with vertical cloth seams,
 * crimson-and-gold Journey border trim, and a bold centered Golden Sun-Skull
 * & Compass Rose emblem (horizontally symmetrical so both sail faces read cleanly).
 */
let pirateMainsailCache: THREE.CanvasTexture | null = null;
function getPirateMainsailTexture(): THREE.CanvasTexture {
  if (pirateMainsailCache) return pirateMainsailCache;
  const s = 512;
  const { canvas, ctx } = createCanvas2D(s, s);

  // Warm sunlit ivory-cream woven sailcloth base
  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#fbf1dc');
  grad.addColorStop(0.55, '#f2e0be');
  grad.addColorStop(1.0, '#dcc095');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Vertical stitched sailcloth panels
  ctx.strokeStyle = 'rgba(138, 102, 64, 0.25)';
  ctx.lineWidth = 2;
  for (let x = 64; x < s; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, s);
    ctx.stroke();
  }
  // Subtle canvas cross-weave
  ctx.fillStyle = 'rgba(128, 92, 54, 0.045)';
  for (let y = 0; y < s; y += 8) {
    ctx.fillRect(0, y, s, 1);
  }

  // Crimson & gold Journey ceremonial top and bottom hem bands
  ctx.fillStyle = '#b42b32';
  ctx.fillRect(0, 0, s, 44);
  ctx.fillRect(0, s - 54, s, 54);
  ctx.fillStyle = '#f2c462';
  ctx.fillRect(0, 42, s, 9);
  ctx.fillRect(0, s - 62, s, 9);
  ctx.fillRect(0, s - 12, s, 7);

  // Repeating golden chevron embroidery along foot band
  ctx.strokeStyle = '#ffdf8c';
  ctx.lineWidth = 3;
  for (let x = 16; x < s; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, s - 22);
    ctx.lineTo(x + 20, s - 46);
    ctx.lineTo(x + 40, s - 22);
    ctx.stroke();
  }

  // ---- Iconic Centered Stylized Golden Sun-Skull & Compass Rose Emblem ----
  const cx = s * 0.5;
  const cy = s * 0.48;

  ctx.save();
  ctx.translate(cx, cy);

  // Outer compass circle rings
  ctx.strokeStyle = '#c8882a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, 146, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#2c1e28';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 134, 0, Math.PI * 2);
  ctx.stroke();

  // 8-point Nautical Compass / Sunburst Star Rays
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    const isCardinal = i % 2 === 0;
    const len = isCardinal ? 168 : 132;
    const halfW = isCardinal ? 20 : 13;

    ctx.fillStyle = isCardinal ? '#d8962e' : '#b83236';
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(halfW, -54);
    ctx.lineTo(0, -40);
    ctx.lineTo(-halfW, -54);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#4a231c';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  // Dark obsidian medallion backing behind the mythic skull mask
  ctx.fillStyle = '#251a2a';
  ctx.beginPath();
  ctx.arc(0, 0, 82, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f5cb6e';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Crossed golden sun-cutlass blades behind skull
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.rotate(dir * 0.68);
    ctx.fillStyle = '#f4c864';
    ctx.fillRect(-108, -7, 216, 14);
    ctx.strokeStyle = '#47241a';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-108, -7, 216, 14);
    ctx.restore();
  }

  // Stylized Mythic Journey Sun-Skull Emblem (clean bold ivory & gold geometry)
  ctx.fillStyle = '#fbf0d8';
  ctx.strokeStyle = '#d4942e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, -12, 48, Math.PI * 0.88, Math.PI * 0.12, false);
  ctx.lineTo(32, 34);
  ctx.lineTo(20, 52);
  ctx.lineTo(-20, 52);
  ctx.lineTo(-32, 34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bold symbolic dark eye sockets with glowing golden diamond pupils
  ctx.fillStyle = '#211524';
  ctx.beginPath();
  ctx.ellipse(-18, -8, 13, 10, -0.15, 0, Math.PI * 2);
  ctx.ellipse(18, -8, 13, 10, 0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffd66b';
  for (const ex of [-18, 18]) {
    ctx.beginPath();
    ctx.moveTo(ex, -14);
    ctx.lineTo(ex + 5, -8);
    ctx.lineTo(ex, -2);
    ctx.lineTo(ex - 5, -8);
    ctx.closePath();
    ctx.fill();
  }

  // Geometric nose diamond & stylized jaw vents
  ctx.fillStyle = '#211524';
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(7, 17);
  ctx.lineTo(0, 22);
  ctx.lineTo(-7, 17);
  ctx.closePath();
  ctx.fill();

  ctx.fillRect(-14, 34, 6, 14);
  ctx.fillRect(-3, 34, 6, 14);
  ctx.fillRect(8, 34, 6, 14);

  // Golden crown diamond on brow
  ctx.fillStyle = '#f5c258';
  ctx.beginPath();
  ctx.moveTo(0, -52);
  ctx.lineTo(10, -36);
  ctx.lineTo(0, -24);
  ctx.lineTo(-10, -36);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  pirateMainsailCache = finalizeCanvasTexture(canvas, { clamp: true });
  return pirateMainsailCache;
}

/**
 * Tattered spectral indigo-and-cyan ghost sail color + ragged alpha cutout.
 */
let ghostSailColorCache: THREE.CanvasTexture | null = null;
let ghostSailAlphaCache: THREE.CanvasTexture | null = null;

function getGhostSailTexture(): THREE.CanvasTexture {
  if (ghostSailColorCache) return ghostSailColorCache;
  const s = 256;
  const { canvas, ctx } = createCanvas2D(s, s);

  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#1e2c52');
  grad.addColorStop(0.45, '#2b4d78');
  grad.addColorStop(0.82, '#4ce2ec');
  grad.addColorStop(1.0, '#8ffcff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Eerie vertical phantom pleats
  for (let x = 0; x < s; x += 32) {
    ctx.fillStyle = 'rgba(14, 20, 42, 0.28)';
    ctx.fillRect(x, 0, 6, s);
  }

  // Glowing spectral rune diamond in center
  ctx.strokeStyle = 'rgba(175, 252, 255, 0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(s * 0.5, 58);
  ctx.lineTo(s * 0.72, 118);
  ctx.lineTo(s * 0.5, 178);
  ctx.lineTo(s * 0.28, 118);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(s * 0.5, 118, 16, 0, Math.PI * 2);
  ctx.stroke();

  ghostSailColorCache = finalizeCanvasTexture(canvas, { clamp: true });
  return ghostSailColorCache;
}

function getGhostSailAlphaTexture(): THREE.CanvasTexture {
  if (ghostSailAlphaCache) return ghostSailAlphaCache;
  const s = 256;
  const { canvas, ctx } = createCanvas2D(s, s);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, s, s);

  // Jagged ripped bottom edge (v=0 is bottom of canvas)
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.moveTo(0, s);
  const teeth = 10;
  const step = s / teeth;
  for (let i = 0; i <= teeth; i++) {
    const x = i * step;
    const cut = i % 2 === 0 ? 18 : 66 + Math.sin(i * 1.9) * 22;
    ctx.lineTo(x, s - cut);
  }
  ctx.lineTo(s, s);
  ctx.closePath();
  ctx.fill();

  // Two wind-torn slashes in the upper sail cloth
  ctx.beginPath();
  ctx.ellipse(s * 0.26, s * 0.42, 14, 24, 0.25, 0, Math.PI * 2);
  ctx.ellipse(s * 0.76, s * 0.54, 12, 20, -0.3, 0, Math.PI * 2);
  ctx.fill();

  ghostSailAlphaCache = finalizeCanvasTexture(canvas, {
    clamp: true,
    srgb: false,
  });
  return ghostSailAlphaCache;
}

/**
 * Riveted nautical bronze & burnished brass texture with subtle verdigris patina
 * for cannons, fittings, and the Ironclad Gunboat.
 */
let nauticalBrassCache: THREE.CanvasTexture | null = null;
function getNauticalBrassTexture(): THREE.CanvasTexture {
  if (nauticalBrassCache) return nauticalBrassCache;
  const s = 256;
  const { canvas, ctx } = createCanvas2D(s, s);

  const grad = ctx.createLinearGradient(0, 0, s, s);
  grad.addColorStop(0.0, '#c89b52');
  grad.addColorStop(0.45, '#8f6736');
  grad.addColorStop(0.85, '#664827');
  grad.addColorStop(1.0, '#4c341d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Armored riveted seams + subtle sea-salt verdigris patina near seams
  ctx.strokeStyle = 'rgba(32, 22, 16, 0.65)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, s - 16, s - 16);
  ctx.beginPath();
  ctx.moveTo(0, s * 0.5);
  ctx.lineTo(s, s * 0.5);
  ctx.moveTo(s * 0.5, 0);
  ctx.lineTo(s * 0.5, s);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(84, 186, 168, 0.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(13, 13, s - 26, s - 26);

  // Brass rivets around edges
  ctx.fillStyle = '#f2cc78';
  for (let i = 24; i <= s - 24; i += 32) {
    for (const edge of [18, s - 18]) {
      ctx.beginPath();
      ctx.arc(i, edge, 3.2, 0, Math.PI * 2);
      ctx.arc(edge, i, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  nauticalBrassCache = finalizeCanvasTexture(canvas, { repeatX: 1, repeatY: 1 });
  return nauticalBrassCache;
}

/**
 * Translucent frothy white-and-seafoam V-wake streak texture.
 */
let foamWakeCache: THREE.CanvasTexture | null = null;
function getFoamWakeTexture(): THREE.CanvasTexture {
  if (foamWakeCache) return foamWakeCache;
  const w = 128;
  const h = 256;
  const { canvas, ctx } = createCanvas2D(w, h);

  ctx.clearRect(0, 0, w, h);

  // Soft tapering wake ribbon strongest near top (bow/cutwater) and fading aft
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  grad.addColorStop(0.14, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.55, 'rgba(205, 248, 255, 0.55)');
  grad.addColorStop(1.0, 'rgba(175, 240, 255, 0.0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(w * 0.44, 6);
  ctx.quadraticCurveTo(w * 0.88, h * 0.45, w * 0.92, h);
  ctx.lineTo(w * 0.14, h);
  ctx.quadraticCurveTo(w * 0.24, h * 0.42, w * 0.36, 6);
  ctx.closePath();
  ctx.fill();

  // Frothy bright inner crest streaks
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w * 0.42, 18);
  ctx.quadraticCurveTo(w * 0.58, h * 0.48, w * 0.68, h * 0.88);
  ctx.stroke();

  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(230, 252, 255, 0.6)';
  ctx.beginPath();
  ctx.moveTo(w * 0.38, 32);
  ctx.quadraticCurveTo(w * 0.36, h * 0.58, w * 0.34, h * 0.92);
  ctx.stroke();

  foamWakeCache = finalizeCanvasTexture(canvas, { clamp: true });
  return foamWakeCache;
}

/**
 * Swirling translucent ocean foam maelstrom texture for the Abyssal Kraken Sovereign.
 */
let maelstromFoamCache: THREE.CanvasTexture | null = null;
function getMaelstromFoamTexture(): THREE.CanvasTexture {
  if (maelstromFoamCache) return maelstromFoamCache;
  const s = 256;
  const { canvas, ctx } = createCanvas2D(s, s);
  const half = s * 0.5;

  ctx.clearRect(0, 0, s, s);

  const ring = ctx.createRadialGradient(half, half, 18, half, half, half);
  ring.addColorStop(0.0, 'rgba(18, 86, 112, 0.72)');
  ring.addColorStop(0.38, 'rgba(64, 212, 218, 0.46)');
  ring.addColorStop(0.76, 'rgba(225, 252, 255, 0.55)');
  ring.addColorStop(1.0, 'rgba(210, 250, 255, 0.0)');
  ctx.fillStyle = ring;
  ctx.fillRect(0, 0, s, s);

  // 6 spiral frothy ocean whirlpool arms
  ctx.save();
  ctx.translate(half, half);
  for (let arm = 0; arm < 6; arm++) {
    ctx.rotate((Math.PI * 2) / 6);
    ctx.strokeStyle = 'rgba(244, 255, 255, 0.85)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let t = 0.25; t < 2.85; t += 0.1) {
      const r = t * 40;
      const a = t * 1.45;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (t <= 0.26) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  maelstromFoamCache = finalizeCanvasTexture(canvas, { clamp: true });
  return maelstromFoamCache;
}

/**
 * Billowing aquamarine & gold embroidered oceanic robe texture for Siren & Kraken.
 */
let sirenRobeCache: THREE.CanvasTexture | null = null;
function getSirenRobeTexture(): THREE.CanvasTexture {
  if (sirenRobeCache) return sirenRobeCache;
  const s = 512;
  const { canvas, ctx } = createCanvas2D(s, s);

  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#154d66');
  grad.addColorStop(0.45, '#258a99');
  grad.addColorStop(0.82, '#5ce2d9');
  grad.addColorStop(1.0, '#1b5f73');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Flowing golden wave-scroll hem embroidery
  ctx.fillStyle = '#f5cb6e';
  ctx.fillRect(0, s - 76, s, 7);
  ctx.fillRect(0, s - 18, s, 8);

  ctx.strokeStyle = '#ffebad';
  ctx.lineWidth = 3.5;
  for (let x = 0; x < s; x += 48) {
    ctx.beginPath();
    ctx.arc(x + 24, s - 46, 16, Math.PI * 0.15, Math.PI * 1.15);
    ctx.stroke();
  }

  // Luminous pearl-gold vertical front embroidery
  ctx.fillStyle = 'rgba(248, 214, 128, 0.78)';
  ctx.fillRect(s * 0.5 - 5, 0, 10, s - 76);

  sirenRobeCache = finalizeCanvasTexture(canvas, { repeatX: 1, repeatY: 1 });
  return sirenRobeCache;
}

/**
 * Gold-and-crimson reef coral armored shell texture for the Armored Crab-Hulk.
 */
let reefCoralShellCache: THREE.CanvasTexture | null = null;
function getReefCoralShellTexture(): THREE.CanvasTexture {
  if (reefCoralShellCache) return reefCoralShellCache;
  const s = 256;
  const { canvas, ctx } = createCanvas2D(s, s);

  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#c83b36');
  grad.addColorStop(0.5, '#99222a');
  grad.addColorStop(1.0, '#5a131f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Overlapping gilded coral-crustacean shell plates
  for (let y = 16; y < s; y += 40) {
    ctx.strokeStyle = 'rgba(246, 202, 106, 0.78)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= s; x += 32) {
      ctx.quadraticCurveTo(x + 16, y + 14, x + 32, y);
    }
    ctx.stroke();
  }

  // Subtle glowing amber reef pores
  ctx.fillStyle = 'rgba(255, 206, 120, 0.55)';
  for (let i = 0; i < 36; i++) {
    const px = (i * 71 + 19) % s;
    const py = (i * 53 + 29) % s;
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  reefCoralShellCache = finalizeCanvasTexture(canvas, { repeatX: 1, repeatY: 1 });
  return reefCoralShellCache;
}

// ============================================================================
// Procedural Sculpted Hull & Sail Geometry Builders
// ============================================================================

interface HullSpec {
  length: number;
  beam: number;
  waistHeight: number;
  sternHeight: number;
  prowHeight: number;
  sternWidthFactor: number;
  keelY: number;
  lengthSegs?: number;
  crossSegs?: number;
  tumblehome?: number;
}

function evalHullBeam(t: number, maxHalfBeam: number, sternFactor: number): number {
  if (t < 0.44) {
    return THREE.MathUtils.lerp(
      maxHalfBeam * sternFactor,
      maxHalfBeam,
      smoothstep(0, 0.44, t),
    );
  }
  const bowT = (t - 0.44) / 0.56;
  return maxHalfBeam * Math.pow(Math.max(0.0001, Math.cos(bowT * Math.PI * 0.5)), 0.72) + 0.02;
}

function evalHullSheerY(t: number, spec: HullSpec): number {
  const sternRise = (1 - smoothstep(0.0, 0.42, t)) * (spec.sternHeight - spec.waistHeight);
  const prowRise = smoothstep(0.55, 1.0, t) * (spec.prowHeight - spec.waistHeight);
  return spec.waistHeight + sternRise + prowRise;
}

/**
 * Builds a watertight sculpted curved ship hull oriented facing +Z forward
 * (stern at -length/2, pointed prow at +length/2) with outward normals & clean UVs.
 */
function createSculptedHullGeometry(spec: HullSpec): THREE.BufferGeometry {
  const nLen = spec.lengthSegs ?? 20;
  const nCross = spec.crossSegs ?? 12;
  const halfLen = spec.length * 0.5;
  const maxHalfBeam = spec.beam * 0.5;
  const tumblehome = spec.tumblehome ?? 0.08;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= nLen; i++) {
    const t = i / nLen;
    const z = -halfLen + t * spec.length;
    const halfBeam = evalHullBeam(t, maxHalfBeam, spec.sternWidthFactor);
    const sheerY = evalHullSheerY(t, spec);
    const keelLift =
      (1 - smoothstep(0, 0.22, t)) * 0.12 + smoothstep(0.75, 1.0, t) * 0.22;
    const bottomY = spec.keelY + keelLift;

    for (let j = 0; j <= nCross; j++) {
      const s = j / nCross; // 0 = starboard gunwale (-X), 0.5 = keel, 1 = port gunwale (+X)
      const theta = (s - 0.5) * Math.PI; // -PI/2 -> +PI/2
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      // Slight inward tumblehome near the upper gunwale for authentic tall-ship hull curve
      const upperBulge = 1 + Math.sin(Math.abs(theta) * Math.PI) * tumblehome;
      const x = sinT * halfBeam * upperBulge;
      const yFactor = 1 - Math.pow(cosT, 1.35);
      const y = THREE.MathUtils.lerp(bottomY, sheerY, yFactor);

      positions.push(x, y, z);
      // UV: u runs along hull length, v = 0 at keel -> 1 at gunwale (matches gilded top trim)
      uvs.push(t * 2.0, yFactor);
    }
  }

  const stride = nCross + 1;
  for (let i = 0; i < nLen; i++) {
    for (let j = 0; j < nCross; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = i * stride + (j + 1);
      const d = (i + 1) * stride + (j + 1);
      // Verified outward counter-clockwise winding (+dTheta x +dt = outward)
      indices.push(a, c, b);
      indices.push(c, d, b);
    }
  }

  // Close stern transom cap at t = 0 facing -Z
  const transomCenterIdx = positions.length / 3;
  const sternMidY = (spec.keelY + 0.12 + spec.sternHeight) * 0.5;
  positions.push(0, sternMidY, -halfLen);
  uvs.push(0.5, 0.5);
  for (let j = 0; j < nCross; j++) {
    indices.push(transomCenterIdx, j + 1, j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a flat deck plate fitted cleanly inside the hull beam contour between zStart and zEnd.
 */
function createHullDeckGeometry(
  spec: HullSpec,
  tStart: number,
  tEnd: number,
  deckY: number,
  inset = 0.05,
): THREE.BufferGeometry {
  const halfLen = spec.length * 0.5;
  const maxHalfBeam = spec.beam * 0.5;
  const steps = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const t = THREE.MathUtils.lerp(tStart, tEnd, f);
    const z = -halfLen + t * spec.length;
    const hb = Math.max(
      0.02,
      evalHullBeam(t, maxHalfBeam, spec.sternWidthFactor) - inset,
    );
    positions.push(-hb, deckY, z);
    uvs.push(0, f);
    positions.push(hb, deckY, z);
    uvs.push(1, f);
  }

  for (let i = 0; i < steps; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    // Normal pointing +Y: (+X) x (-Z) = +Y -> (a, c, b) has (c-a)=+Z, (b-a)=+X -> +Z x +X = +Y!
    indices.push(a, c, b);
    indices.push(c, d, b);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a curved trapezoidal square sail whose belly inflates toward local -Z
 * (so when rotated Math.PI around Y, local -Z points toward ship +Z and matches
 * createJourneyClothMaterial's forward wind billow with hemAtZeroV: true!).
 */
function createCurvedSailGeometry(
  topWidth: number,
  bottomWidth: number,
  height: number,
  bellyDepth: number,
  roachArch = 0.14,
  segsX = 14,
  segsY = 12,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segsY; iy++) {
    const v = iy / segsY; // 0 = bottom foot (free), 1 = top yardarm (pinned)
    const rowWidth = THREE.MathUtils.lerp(bottomWidth, topWidth, v);
    const baseY = (v - 0.5) * height;
    for (let ix = 0; ix <= segsX; ix++) {
      const u = ix / segsX;
      const x = (u - 0.5) * rowWidth;
      // Gentle arched roach along bottom hem so foredeck remains visible
      const arch = Math.sin(u * Math.PI) * (1 - v) * roachArch;
      const y = baseY + arch;
      // Smooth wind-inflated sail belly in local -Z
      const z =
        -Math.sin(u * Math.PI) * Math.sin(Math.pow(1 - v, 0.78) * Math.PI) * bellyDepth;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = segsX + 1;
  for (let iy = 0; iy < segsY; iy++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a billowing curved triangular Front Jib sail spanning from masthead
 * down to the bowsprit tip, with uv.y = 1 pinned along the forestay and uv.y = 0
 * billowing freely at the aft clew.
 */
function createJibSailGeometry(
  topPt: THREE.Vector3,
  tackPt: THREE.Vector3,
  clewPt: THREE.Vector3,
  bellyX = 0.16,
  segs = 10,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs; // along forestay (0 = top, 1 = bowsprit tack)
    const stayX = THREE.MathUtils.lerp(topPt.x, tackPt.x, u);
    const stayY = THREE.MathUtils.lerp(topPt.y, tackPt.y, u);
    const stayZ = THREE.MathUtils.lerp(topPt.z, tackPt.z, u);

    for (let j = 0; j <= segs; j++) {
      const freeFactor = j / segs; // 0 = pinned on stay (v=1), 1 = aft clew (v=0)
      const v = 1 - freeFactor;
      const xBase = THREE.MathUtils.lerp(stayX, clewPt.x, freeFactor);
      const y = THREE.MathUtils.lerp(stayY, clewPt.y, freeFactor);
      const z = THREE.MathUtils.lerp(stayZ, clewPt.z, freeFactor);
      const puff = Math.sin(u * Math.PI) * Math.sin(freeFactor * Math.PI * 0.85) * bellyX;
      positions.push(xBase + puff, y, z);
      uvs.push(u, v);
    }
  }

  const stride = segs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(c, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface CannonUnit {
  barrelGroup: THREE.Group;
  flashCore: THREE.Mesh;
  flashCoreMat: THREE.MeshBasicMaterial;
  flashGlow: THREE.Sprite;
  baseZ: number;
  side: 'bow' | 'port' | 'starboard';
  recoil: number;
  flash: number;
}

/**
 * Sculpted bronze cannon barrel + muzzle ring + cascabel + golden-orange muzzle flash.
 * Local +Z points down the barrel toward the muzzle.
 */
function buildSculptedCannon(
  brassMat: THREE.Material,
  goldMat: THREE.Material,
  scale = 1,
): {
  group: THREE.Group;
  barrelGroup: THREE.Group;
  flashCore: THREE.Mesh;
  flashCoreMat: THREE.MeshBasicMaterial;
  flashGlow: THREE.Sprite;
} {
  const group = new THREE.Group();
  group.scale.setScalar(scale);

  const barrelGroup = new THREE.Group();
  group.add(barrelGroup);

  // Tapered bronze cannon barrel aligned along +Z
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.088, 0.56, 10),
    brassMat,
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = 0.14;
  barrelGroup.add(barrel);

  // Flared gilded muzzle collar & mid reinforcing ring
  const muzzleRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.062, 0.016, 7, 12),
    goldMat,
  );
  muzzleRing.position.z = 0.41;
  const midRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.075, 0.013, 6, 12),
    goldMat,
  );
  midRing.position.z = 0.12;
  const cascabel = new THREE.Mesh(
    new THREE.SphereGeometry(0.044, 8, 8),
    goldMat,
  );
  cascabel.position.z = -0.17;
  barrelGroup.add(muzzleRing, midRing, cascabel);

  // Fiery golden-orange muzzle flash bloom (scaled/faded during attack)
  const flashCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffd36b,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flashCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.42, 8),
    flashCoreMat,
  );
  flashCore.rotation.x = Math.PI / 2;
  flashCore.position.z = 0.58;
  flashCore.userData.noShadow = true;
  barrelGroup.add(flashCore);

  const flashGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xff9233,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  flashGlow.position.z = 0.52;
  flashGlow.scale.set(0.72, 0.72, 1);
  barrelGroup.add(flashGlow);

  return { group, barrelGroup, flashCore, flashCoreMat, flashGlow };
}

/**
 * Creates a twin translucent white V-shaped ocean foam wake plane pair trailing toward -Z.
 */
function createFoamWakePair(
  width: number,
  length: number,
  bowZ: number,
  spreadX: number,
  angleOut: number,
  tintColor = 0xffffff,
  baseOpacity = 0.62,
): {
  group: THREE.Group;
  leftMat: THREE.MeshBasicMaterial;
  rightMat: THREE.MeshBasicMaterial;
  leftMesh: THREE.Mesh;
  rightMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  const wakeTex = getFoamWakeTexture();
  const geo = new THREE.PlaneGeometry(width, length);
  // Orient uv.y = 1 (bow crest) at local z = 0 and uv.y = 0 (trailing fade) at z = -length
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(Math.PI);
  geo.translate(0, 0, -length * 0.5);

  const leftMat = new THREE.MeshBasicMaterial({
    map: wakeTex,
    color: tintColor,
    transparent: true,
    opacity: baseOpacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const rightMat = leftMat.clone();

  const leftMesh = new THREE.Mesh(geo, leftMat);
  leftMesh.position.set(spreadX, 0.055, bowZ);
  // Negative Y rotation swings trailing -Z tail outward toward +X (port V-wake)
  leftMesh.rotation.y = -angleOut;
  leftMesh.userData.noShadow = true;

  const rightMesh = new THREE.Mesh(geo, rightMat);
  rightMesh.position.set(-spreadX, 0.055, bowZ);
  rightMesh.scale.x = -1;
  // Positive Y rotation swings trailing -Z tail outward toward -X (starboard V-wake)
  rightMesh.rotation.y = angleOut;
  rightMesh.userData.noShadow = true;

  group.add(leftMesh, rightMesh);
  return { group, leftMat, rightMat, leftMesh, rightMesh };
}

// ============================================================================
// FLAGSHIP HERO — MASKED PIRATE CAPTAIN & STYLIZED PIRATE SHIP (+Z Forward)
// ============================================================================

export function buildPirateShipRig(): CharacterRig {
  const root = new THREE.Group();
  const hullMotionPivot = new THREE.Group();
  root.add(hullMotionPivot);

  // ---- Shared Materials ----
  const hullMat = makeMat(0xffffff, {
    map: getWeatheredTimberTexture(),
    roughness: 0.66,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const deckMat = makeMat(0xffffff, {
    map: getDeckPlankTexture(),
    roughness: 0.72,
    metalness: 0.05,
  });
  const darkWoodMat = makeMat(0x3a2115, { roughness: 0.76, metalness: 0.08 });
  const sparWoodMat = makeMat(0x6e4427, { roughness: 0.68, metalness: 0.06 });
  const ropeMat = makeMat(0x523c2a, { roughness: 0.88, metalness: 0.02 });
  const goldMat = makeMat(0xf4c762, {
    emissive: 0xc27e1c,
    emissiveIntensity: 0.36,
    roughness: 0.28,
    metalness: 0.68,
  });
  const brassMat = makeMat(0xffffff, {
    map: getNauticalBrassTexture(),
    roughness: 0.36,
    metalness: 0.62,
  });
  const lanternGlowMat = makeMat(0xfff1c2, {
    emissive: 0xffa838,
    emissiveIntensity: 1.55,
    roughness: 0.14,
  });
  const tricornMat = makeMat(0x1b182a, { roughness: 0.74, metalness: 0.12 });
  const crimsonClothMat = makeMat(0xc82b33, {
    roughness: 0.62,
    side: THREE.DoubleSide,
  });
  const maskIvoryMat = makeMat(0xfbf1df, {
    emissive: 0xffe4b8,
    emissiveIntensity: 0.22,
    roughness: 0.3,
  });
  const eyeGlowMat = makeMat(0xffffff, {
    emissive: 0xfff5ce,
    emissiveIntensity: 1.65,
    roughness: 0.1,
  });
  const sashMat = makeMat(0xffffff, {
    map: getJourneyScarfTexture(),
    emissive: 0xd47d24,
    emissiveIntensity: 0.36,
    roughness: 0.54,
    side: THREE.DoubleSide,
  });

  // Cloth shader handles for billowing Mainsail, Front Jib, Masthead Pennant & Captain Longcoat
  const mainSailCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getPirateMainsailTexture(),
    rimColor: 0xffe39a,
    rimStrength: 0.44,
    roughness: 0.62,
    waveAmplitude: 0.12,
    hemAtZeroV: true,
  });
  const jibSailCloth = createJourneyClothMaterial({
    color: 0xf6e6c8,
    rimColor: 0xffe39a,
    rimStrength: 0.42,
    roughness: 0.64,
    waveAmplitude: 0.095,
    hemAtZeroV: true,
  });
  const pennantCloth = createJourneyClothMaterial({
    color: 0xd43038,
    rimColor: 0xffcf78,
    rimStrength: 0.52,
    roughness: 0.56,
    waveAmplitude: 0.12,
    hemAtZeroV: true,
  });
  const captainCoatCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getJourneyCrimsonRobeTexture(),
    rimColor: 0xffd584,
    rimStrength: 0.5,
    roughness: 0.62,
    waveAmplitude: 0.075,
    hemAtZeroV: true,
  });

  // ---- 1. Sculpted Curved Timber Hull (Length ~2.72, Beam ~1.36, +Z Bow) ----
  const hullSpec: HullSpec = {
    length: 2.72,
    beam: 1.36,
    waistHeight: 0.58,
    sternHeight: 0.88,
    prowHeight: 0.82,
    sternWidthFactor: 0.68,
    keelY: 0.02,
    lengthSegs: 22,
    crossSegs: 12,
    tumblehome: 0.1,
  };

  const hullMesh = new THREE.Mesh(createSculptedHullGeometry(hullSpec), hullMat);
  hullMotionPivot.add(hullMesh);

  // Recessed teak main deck + raised stern quarterdeck
  const mainDeck = new THREE.Mesh(
    createHullDeckGeometry(hullSpec, 0.34, 0.96, 0.46, 0.05),
    deckMat,
  );
  const quarterDeck = new THREE.Mesh(
    createHullDeckGeometry(hullSpec, 0.02, 0.36, 0.78, 0.05),
    deckMat,
  );
  hullMotionPivot.add(mainDeck, quarterDeck);

  // Quarterdeck bulkhead riser & gilded brass rail across break of quarterdeck (z = -0.38)
  const bulkhead = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.34, 0.08),
    darkWoodMat,
  );
  bulkhead.position.set(0, 0.62, -0.38);
  const breakRail = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.045, 0.06),
    goldMat,
  );
  breakRail.position.set(0, 0.86, -0.36);
  hullMotionPivot.add(bulkhead, breakRail);

  // Warm glowing stern captain's cabin gallery windows facing -Z + stern taffrail
  const sternFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.32, 0.08),
    darkWoodMat,
  );
  sternFrame.position.set(0, 0.62, -1.36);
  hullMotionPivot.add(sternFrame);

  for (const wx of [-0.24, 0, 0.24]) {
    const win = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.16, 0.05),
      lanternGlowMat,
    );
    win.position.set(wx, 0.62, -1.39);
    hullMotionPivot.add(win);
  }
  const sternCrownRail = new THREE.Mesh(
    new THREE.BoxGeometry(0.94, 0.075, 0.085),
    goldMat,
  );
  sternCrownRail.position.set(0, 0.92, -1.34);
  hullMotionPivot.add(sternCrownRail);

  // Gilded sweeping gunwale rails along both port (+X) and starboard (-X) sheer lines
  for (const side of [-1, 1]) {
    const railPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const z = -hullSpec.length * 0.5 + t * hullSpec.length;
      const x =
        side * evalHullBeam(t, hullSpec.beam * 0.5, hullSpec.sternWidthFactor);
      const y = evalHullSheerY(t, hullSpec) + 0.03;
      railPts.push(new THREE.Vector3(x, y, z));
    }
    const railCurve = new THREE.CatmullRomCurve3(railPts);
    const railMesh = new THREE.Mesh(
      new THREE.TubeGeometry(railCurve, 20, 0.036, 7, false),
      goldMat,
    );
    hullMotionPivot.add(railMesh);
  }

  // Carved timber Rudder at sternpost (-Z) pivoting dynamically
  const rudderPivot = new THREE.Group();
  rudderPivot.position.set(0, 0.34, -1.37);
  const rudderBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.52, 0.28),
    darkWoodMat,
  );
  rudderBlade.position.set(0, -0.06, -0.14);
  const rudderTrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.085, 0.05, 0.24),
    goldMat,
  );
  rudderTrim.position.set(0, 0.06, -0.12);
  rudderPivot.add(rudderBlade, rudderTrim);
  hullMotionPivot.add(rudderPivot);

  // Pointed Gilded Bowsprit + Golden Sun-Figurehead + Hanging Glowing Bow Lantern (+Z)
  const bowspritGroup = new THREE.Group();
  bowspritGroup.position.set(0, 0.72, 1.24);
  hullMotionPivot.add(bowspritGroup);

  const bowspritSpar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.068, 1.12, 8),
    sparWoodMat,
  );
  bowspritSpar.rotation.x = Math.PI * 0.38;
  bowspritSpar.position.set(0, 0.22, 0.46);
  bowspritGroup.add(bowspritSpar);

  const spritCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.055, 0.018, 6, 12),
    goldMat,
  );
  spritCollar.rotation.x = Math.PI * 0.38;
  spritCollar.position.set(0, 0.14, 0.28);
  const spritTip = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.075, 0),
    goldMat,
  );
  spritTip.scale.set(0.75, 0.75, 1.6);
  spritTip.position.set(0, 0.44, 0.96);
  bowspritGroup.add(spritCollar, spritTip);

  // Stylized Golden Sun-Bird Figurehead tucked cleanly under prow
  const figurehead = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.14, 0),
    goldMat,
  );
  figurehead.scale.set(0.7, 1.15, 1.6);
  figurehead.position.set(0, -0.04, 0.18);
  bowspritGroup.add(figurehead);

  // Swinging Glowing Bow Lantern hanging from bowsprit tip
  const bowLanternPivot = new THREE.Group();
  bowLanternPivot.position.set(0, 0.4, 0.92);
  const lanternChain = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.01, 0.16, 6),
    goldMat,
  );
  lanternChain.position.y = -0.08;
  const lanternCage = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.058, 0.15, 6),
    lanternGlowMat,
  );
  lanternCage.position.y = -0.2;
  const lanternCap = new THREE.Mesh(
    new THREE.ConeGeometry(0.095, 0.08, 6),
    goldMat,
  );
  lanternCap.position.y = -0.1;
  const bowLanternGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xffbc58,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  bowLanternGlow.position.y = -0.2;
  bowLanternGlow.scale.set(0.78, 0.78, 1);
  bowLanternPivot.add(lanternChain, lanternCage, lanternCap, bowLanternGlow);
  bowspritGroup.add(bowLanternPivot);

  // ---- 2. Visible Masked Pirate Captain at the Ship's Helm Wheel (Quarterdeck -Z) ----
  // Ship's Helm Wheel & Compass Binnacle at z = -0.46
  const helmPedestal = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.44, 0.18),
    darkWoodMat,
  );
  helmPedestal.position.set(0, 1.0, -0.46);
  const binnacleCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.1, 0.05, 10),
    goldMat,
  );
  binnacleCap.position.set(0, 1.24, -0.46);
  hullMotionPivot.add(helmPedestal, binnacleCap);

  const helmWheelPivot = new THREE.Group();
  helmWheelPivot.position.set(0, 1.24, -0.57);
  const wheelRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.23, 0.026, 8, 18),
    sparWoodMat,
  );
  const wheelInnerRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.15, 0.015, 6, 14),
    goldMat,
  );
  const wheelHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, 0.07, 10),
    goldMat,
  );
  wheelHub.rotation.x = Math.PI / 2;
  helmWheelPivot.add(wheelRim, wheelInnerRim, wheelHub);

  const spokeGeo = new THREE.CylinderGeometry(0.013, 0.015, 0.58, 6);
  const handleTipGeo = new THREE.SphereGeometry(0.02, 6, 6);
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 4;
    const spoke = new THREE.Mesh(spokeGeo, sparWoodMat);
    spoke.rotation.z = angle;
    helmWheelPivot.add(spoke);

    for (const dir of [-1, 1]) {
      const tip = new THREE.Mesh(handleTipGeo, goldMat);
      tip.position.set(
        -Math.sin(angle) * dir * 0.295,
        Math.cos(angle) * dir * 0.295,
        0,
      );
      helmWheelPivot.add(tip);
    }
  }
  hullMotionPivot.add(helmWheelPivot);

  // Masked Pirate Captain standing proudly at the helm (z = -0.84, y = 0.78)
  const captainGroup = new THREE.Group();
  captainGroup.position.set(0, 0.78, -0.84);
  hullMotionPivot.add(captainGroup);

  // Crimson-and-gold Journey Pirate Captain Longcoat
  const coatPts = [
    new THREE.Vector2(0.32, 0.04),
    new THREE.Vector2(0.28, 0.28),
    new THREE.Vector2(0.21, 0.54),
    new THREE.Vector2(0.15, 0.74),
  ];
  const captainCoat = new THREE.Mesh(
    new THREE.LatheGeometry(coatPts, 18),
    captainCoatCloth.material,
  );
  captainGroup.add(captainCoat);

  // Broad golden epaulettes & captain's belt sash
  const beltSash = new THREE.Mesh(
    new THREE.TorusGeometry(0.21, 0.032, 7, 16),
    goldMat,
  );
  beltSash.rotation.x = Math.PI / 2;
  beltSash.position.y = 0.44;
  const epauletteGeo = new THREE.SphereGeometry(0.095, 10, 8);
  const epauletteL = new THREE.Mesh(epauletteGeo, goldMat);
  epauletteL.scale.set(1.2, 0.55, 0.9);
  epauletteL.position.set(-0.22, 0.7, 0);
  const epauletteR = epauletteL.clone();
  epauletteR.position.x = 0.22;
  captainGroup.add(beltSash, epauletteL, epauletteR);

  // Captain upper body / arms gripping the Ship's Helm Wheel
  const captainArms = new THREE.Group();
  captainArms.position.set(0, 0.64, 0.06);
  const sleeveGeo = new THREE.CapsuleGeometry(0.052, 0.26, 4, 8);
  const cuffGeo = new THREE.TorusGeometry(0.056, 0.015, 6, 10);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(sleeveGeo, crimsonClothMat);
    arm.rotation.x = Math.PI * 0.44;
    arm.rotation.z = side * 0.14;
    arm.position.set(side * 0.19, -0.09, 0.13);
    const cuff = new THREE.Mesh(cuffGeo, goldMat);
    cuff.position.set(side * 0.16, -0.14, 0.24);
    captainArms.add(arm, cuff);
  }
  captainGroup.add(captainArms);

  // Captain Head + Warm Ivory Symbolic Mask + Iconic Gold-Trimmed Tricorn Hat
  const captainHead = new THREE.Group();
  captainHead.position.set(0, 0.88, 0.02);
  captainGroup.add(captainHead);

  const headBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 12, 10),
    tricornMat,
  );
  captainHead.add(headBack);

  const captainMask = buildSymbolicMask(maskIvoryMat, goldMat, eyeGlowMat, 0.78);
  captainMask.position.set(0, -0.01, 0.09);
  captainHead.add(captainMask);

  // Iconic Tricorn Hat Silhouette (crown + dramatic upturned 3-cornered brim + gold trim + crimson plume)
  const tricornGroup = new THREE.Group();
  tricornGroup.position.set(0, 0.12, 0.01);
  const hatCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.125, 0.155, 0.16, 12),
    tricornMat,
  );
  hatCrown.position.y = 0.06;
  tricornGroup.add(hatCrown);

  // Sculpted 3-cornered upturned tricorn brim (front point +Z, twin rear flared corners -Z)
  const brimShape = new THREE.Shape();
  brimShape.moveTo(0, 0.34); // bold forward prow point (+Z after rotateX)
  brimShape.quadraticCurveTo(0.26, 0.1, 0.34, -0.2);
  brimShape.quadraticCurveTo(0, -0.14, -0.34, -0.2);
  brimShape.quadraticCurveTo(-0.26, 0.1, 0, 0.34);
  const brimGeo = new THREE.ExtrudeGeometry(brimShape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  brimGeo.rotateX(Math.PI / 2);
  const hatBrim = new THREE.Mesh(brimGeo, tricornMat);
  hatBrim.position.y = 0.045;
  tricornGroup.add(hatBrim);

  // Upturned side & front brim flaps with golden edging so tricorn reads crisply from top-down
  const flapGeo = new THREE.BoxGeometry(0.28, 0.095, 0.025);
  const trimGeo = new THREE.BoxGeometry(0.29, 0.024, 0.032);
  const flapConfigs: Array<[number, number, number, number]> = [
    [-0.14, 0.085, 0.07, -1.01],
    [0.14, 0.085, 0.07, 1.01],
    [0, 0.085, -0.17, 0],
  ];
  for (const [fx, fy, fz, ry] of flapConfigs) {
    const flap = new THREE.Mesh(flapGeo, tricornMat);
    flap.position.set(fx, fy, fz);
    flap.rotation.y = ry;
    const goldEdge = new THREE.Mesh(trimGeo, goldMat);
    goldEdge.position.set(0, 0.048, 0);
    flap.add(goldEdge);
    tricornGroup.add(flap);
  }

  // Sweeping crimson captain's feather plume curving off the hat
  const plumeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.11, 0.12, 0.02),
    new THREE.Vector3(0.24, 0.24, -0.08),
    new THREE.Vector3(0.26, 0.18, -0.3),
  ]);
  const plume = new THREE.Mesh(
    new THREE.TubeGeometry(plumeCurve, 10, 0.036, 7, false),
    crimsonClothMat,
  );
  tricornGroup.add(plume);
  captainHead.add(tricornGroup);

  // Fluttering 6-Segment Crimson Captain's Sash streaming behind (-Z) in the sea breeze
  const sashRoot = new THREE.Group();
  sashRoot.position.set(0, 0.68, -0.14);
  captainGroup.add(sashRoot);

  const sashSegments: THREE.Group[] = [];
  let sashParent: THREE.Object3D = sashRoot;
  const sashCount = 6;
  const sashSegLen = 0.22;
  for (let i = 0; i < sashCount; i++) {
    const segPivot = new THREE.Group();
    if (i > 0) segPivot.position.set(0, -0.01, -sashSegLen);
    const width = 0.24 * (1 - i * 0.07);
    const segGeo = new THREE.PlaneGeometry(width, sashSegLen * 1.15);
    const uvAttr = segGeo.attributes.uv;
    const v0 = i / sashCount;
    const v1 = (i + 1) / sashCount;
    uvAttr.setXY(0, 0, 1 - v0);
    uvAttr.setXY(1, 1, 1 - v0);
    uvAttr.setXY(2, 0, 1 - v1);
    uvAttr.setXY(3, 1, 1 - v1);
    uvAttr.needsUpdate = true;

    const segMesh = new THREE.Mesh(segGeo, sashMat);
    segMesh.rotation.x = Math.PI / 2;
    segMesh.position.set(0, 0, -sashSegLen * 0.5);
    segPivot.add(segMesh);
    sashParent.add(segPivot);
    sashSegments.push(segPivot);
    sashParent = segPivot;
  }

  // ---- 3. Tall Central Mast, Crow's Nest, Pennant & Billowing Sails ----
  const mastGroup = new THREE.Group();
  mastGroup.position.set(0, 0.44, 0.18);
  hullMotionPivot.add(mastGroup);

  const mainMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.092, 2.78, 10),
    sparWoodMat,
  );
  mainMast.position.y = 1.39;
  mastGroup.add(mainMast);

  // Brass mast hoops
  for (const hy of [0.55, 1.15, 1.72]) {
    const hoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.082 - hy * 0.01, 0.015, 6, 12),
      goldMat,
    );
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = hy;
    mastGroup.add(hoop);
  }

  // Crow's Nest platform at y = 2.08
  const crowsNest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.17, 0.22, 10),
    darkWoodMat,
  );
  crowsNest.position.y = 2.1;
  const nestRail = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.022, 7, 14),
    goldMat,
  );
  nestRail.rotation.x = Math.PI / 2;
  nestRail.position.y = 2.21;
  const mastFinial = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.085, 0),
    goldMat,
  );
  mastFinial.position.y = 2.82;
  mastGroup.add(crowsNest, nestRail, mastFinial);

  // Crimson Masthead Pennant snapping in the ocean wind (tapered pirate streamer)
  const pennantGeo = new THREE.PlaneGeometry(0.2, 0.82, 2, 8);
  const pPos = pennantGeo.attributes.position;
  const pUv = pennantGeo.attributes.uv;
  for (let i = 0; i < pPos.count; i++) {
    const v = pUv.getY(i); // 1 at mast, 0 at trailing tip
    pPos.setX(i, pPos.getX(i) * (0.08 + v * 0.92));
  }
  pPos.needsUpdate = true;
  pennantGeo.rotateZ(Math.PI / 2);
  pennantGeo.rotateY(Math.PI / 2);
  // Shift so top edge (uv.y = 1) sits at mast and tapered tail trails toward -Z
  pennantGeo.translate(0, 0, -0.41);
  pennantGeo.computeVertexNormals();
  const pennantMesh = new THREE.Mesh(pennantGeo, pennantCloth.material);
  pennantMesh.position.set(0, 2.66, -0.02);
  mastGroup.add(pennantMesh);

  // Curved timber Main Yardarm + Lower Foot Yard
  const yardCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.02, -0.06, -0.05),
    new THREE.Vector3(0, 0.04, 0.04),
    new THREE.Vector3(1.02, -0.06, -0.05),
  ]);
  const mainYard = new THREE.Mesh(
    new THREE.TubeGeometry(yardCurve, 14, 0.042, 8, false),
    sparWoodMat,
  );
  mainYard.position.set(0, 1.9, 0.06);
  mastGroup.add(mainYard);

  for (const sx of [-1.04, 1.04]) {
    const yardTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 8, 8),
      goldMat,
    );
    yardTip.position.set(sx, 1.84, 0.01);
    mastGroup.add(yardTip);
  }

  // Billowing Pirate Mainsail (rotated Math.PI so local -Z billows forward toward +Z!)
  const mainSailMesh = new THREE.Mesh(
    createCurvedSailGeometry(1.88, 1.66, 1.28, 0.34, 0.16, 14, 12),
    mainSailCloth.material,
  );
  mainSailMesh.rotation.y = Math.PI;
  mainSailMesh.position.set(0, 1.26, 0.12);
  mastGroup.add(mainSailMesh);

  // Billowing Front Jib Sail running from upper mast to bowsprit tip
  const jibMesh = new THREE.Mesh(
    createJibSailGeometry(
      new THREE.Vector3(0, 2.02, 0.06),
      new THREE.Vector3(0, 0.68, 1.88),
      new THREE.Vector3(0, 0.66, 0.42),
      0.16,
      10,
    ),
    jibSailCloth.material,
  );
  mastGroup.add(jibMesh);

  // Crisp tall-ship shroud rigging lines (port/starboard + forestay)
  const addRiggingLine = (a: THREE.Vector3, b: THREE.Vector3): void => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, len, 5),
      ropeMat,
    );
    rope.position.copy(mid);
    rope.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.normalize(),
    );
    hullMotionPivot.add(rope);
  };
  addRiggingLine(new THREE.Vector3(0.64, 0.6, 0.06), new THREE.Vector3(0.16, 2.48, 0.18));
  addRiggingLine(new THREE.Vector3(0.6, 0.66, -0.24), new THREE.Vector3(0.14, 2.48, 0.18));
  addRiggingLine(new THREE.Vector3(-0.64, 0.6, 0.06), new THREE.Vector3(-0.16, 2.48, 0.18));
  addRiggingLine(new THREE.Vector3(-0.6, 0.66, -0.24), new THREE.Vector3(-0.14, 2.48, 0.18));
  addRiggingLine(new THREE.Vector3(0, 2.52, 0.2), new THREE.Vector3(0, 1.14, 2.12));

  // ---- 4. Broadside Cannons (2 Port, 2 Starboard) + Swivel Bow-Chaser Cannon ----
  const cannons: CannonUnit[] = [];

  // 4 Broadside Bronze Cannons in wooden gun carriages
  const broadsideConfigs: Array<{ x: number; z: number; side: 'port' | 'starboard' }> = [
    { x: 0.56, z: 0.34, side: 'port' },
    { x: 0.55, z: -0.14, side: 'port' },
    { x: -0.56, z: 0.34, side: 'starboard' },
    { x: -0.55, z: -0.14, side: 'starboard' },
  ];
  const carriageGeo = new THREE.BoxGeometry(0.18, 0.14, 0.24);
  for (const cfg of broadsideConfigs) {
    const mount = new THREE.Group();
    mount.position.set(cfg.x, 0.6, cfg.z);
    mount.rotation.y = cfg.side === 'port' ? Math.PI / 2 : -Math.PI / 2;

    const carriage = new THREE.Mesh(carriageGeo, darkWoodMat);
    carriage.position.set(0, -0.04, -0.02);
    mount.add(carriage);

    const built = buildSculptedCannon(brassMat, goldMat, 0.84);
    mount.add(built.group);
    hullMotionPivot.add(mount);

    cannons.push({
      barrelGroup: built.barrelGroup,
      flashCore: built.flashCore,
      flashCoreMat: built.flashCoreMat,
      flashGlow: built.flashGlow,
      baseZ: 0,
      side: cfg.side,
      recoil: 0,
      flash: 0,
    });
  }

  // Rotating Swivel Bow-Chaser Cannon on the foredeck (+Z) tracking setAimYawOffset!
  const swivelBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.16, 0.26, 10),
    darkWoodMat,
  );
  swivelBase.position.set(0, 0.58, 0.88);
  const swivelCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.12, 0.024, 6, 12),
    goldMat,
  );
  swivelCollar.rotation.x = Math.PI / 2;
  swivelCollar.position.set(0, 0.71, 0.88);
  hullMotionPivot.add(swivelBase, swivelCollar);

  const swivelCannonPivot = new THREE.Group();
  swivelCannonPivot.position.set(0, 0.78, 0.88);
  const fork = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.12, 0.12),
    goldMat,
  );
  fork.position.y = -0.03;
  const bowBuilt = buildSculptedCannon(brassMat, goldMat, 1.05);
  swivelCannonPivot.add(fork, bowBuilt.group);
  hullMotionPivot.add(swivelCannonPivot);

  cannons.push({
    barrelGroup: bowBuilt.barrelGroup,
    flashCore: bowBuilt.flashCore,
    flashCoreMat: bowBuilt.flashCoreMat,
    flashGlow: bowBuilt.flashGlow,
    baseZ: 0,
    side: 'bow',
    recoil: 0,
    flash: 0,
  });

  // ---- 5. Twin Animated Translucent White V-Shaped Foam Wake Planes ----
  const bowWake = createFoamWakePair(0.62, 2.45, 1.18, 0.14, 0.32, 0xffffff, 0.64);
  root.add(bowWake.group);

  // Subtle trailing stern churn foam ribbon behind the rudder
  const sternFoamGeo = new THREE.PlaneGeometry(0.76, 1.5);
  sternFoamGeo.rotateX(-Math.PI / 2);
  sternFoamGeo.rotateY(Math.PI);
  sternFoamGeo.translate(0, 0, -0.75);
  const sternFoamMat = new THREE.MeshBasicMaterial({
    map: getFoamWakeTexture(),
    color: 0xdffbff,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sternFoam = new THREE.Mesh(sternFoamGeo, sternFoamMat);
  sternFoam.position.set(0, 0.05, -1.25);
  sternFoam.userData.noShadow = true;
  root.add(sternFoam);

  addContactShadow(root, 1.18, 0.52);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);

  let wavePhase = 0;
  let sashPhase = 0;
  let aimYawOffset = 0;
  let currentSwivelYaw = 0;
  let helmWheelAngle = 0;
  let prevAimYaw = 0;
  let attackTriggerPulse = 0;

  return {
    root,
    setAimYawOffset(deltaYaw: number) {
      aimYawOffset = normalizeAngle(deltaYaw);
    },
    triggerAttack() {
      attackTriggerPulse = 1.0;
      const aimSin = Math.sin(aimYawOffset);
      const portBoost = aimSin >= -0.2 ? 1.0 : 0.82;
      const starboardBoost = aimSin <= 0.2 ? 1.0 : 0.82;

      for (const c of cannons) {
        if (c.side === 'bow') {
          c.recoil = 1.0;
          c.flash = 1.0;
        } else if (c.side === 'port') {
          c.recoil = 0.94 * portBoost;
          c.flash = 0.96 * portBoost;
        } else {
          c.recoil = 0.94 * starboardBoost;
          c.flash = 0.96 * starboardBoost;
        }
      }
    },
    updateAnim(moveSpeed, dt, attackPulse = 0) {
      const speedNorm = Math.min(1, moveSpeed / 8.5);
      wavePhase += dt * (2.6 + speedNorm * 2.2);
      sashPhase += dt * (4.8 + moveSpeed * 1.15);

      // Handle external attackPulse gracefully if caller drives via pulse alone
      if (attackPulse > 0.72 && attackTriggerPulse <= 0.15) {
        for (const c of cannons) {
          if (c.side === 'bow') {
            c.recoil = Math.max(c.recoil, attackPulse);
            c.flash = Math.max(c.flash, attackPulse);
          }
        }
      }
      attackTriggerPulse = Math.max(0, attackTriggerPulse - dt * 4.5);

      // Update cloth shaders — Mainsail, Jib, Pennant & Captain Longcoat billow dynamically with speed!
      const sailWind = 0.3 + speedNorm * 1.15;
      mainSailCloth.update(dt, sailWind);
      jibSailCloth.update(dt, sailWind * 1.08);
      pennantCloth.update(dt, 0.5 + speedNorm * 1.25);
      captainCoatCloth.update(dt, 0.28 + speedNorm * 0.9);

      // Rhythmic ocean wave bobbing, gentle speed-lift pitch, and sea roll
      hullMotionPivot.position.y =
        0.04 + Math.sin(wavePhase) * (0.065 + speedNorm * 0.035);
      hullMotionPivot.rotation.x =
        -speedNorm * 0.065 + Math.cos(wavePhase * 0.86) * 0.045;
      hullMotionPivot.rotation.z = Math.sin(wavePhase * 0.68) * 0.055;

      // Hanging bow lantern gentle pendulum sway
      bowLanternPivot.rotation.z = Math.sin(wavePhase * 1.15) * 0.18;
      bowLanternPivot.rotation.x =
        speedNorm * 0.2 + Math.cos(wavePhase * 0.95) * 0.1;

      // Smooth 360-degree shortest-angle tracking on Swivel Bow-Chaser Cannon
      const swivelDiff = normalizeAngle(aimYawOffset - currentSwivelYaw);
      currentSwivelYaw = normalizeAngle(
        currentSwivelYaw + swivelDiff * Math.min(1, dt * 16),
      );
      swivelCannonPivot.rotation.y = currentSwivelYaw;

      // Ship's Helm Wheel & Rudder rotate dynamically with turning & wave corrections!
      const aimTurnDelta = normalizeAngle(aimYawOffset - prevAimYaw);
      prevAimYaw = aimYawOffset;
      const desiredHelmAngle =
        aimYawOffset * 1.9 +
        THREE.MathUtils.clamp(aimTurnDelta * 18, -1.2, 1.2) +
        Math.sin(wavePhase * 0.68) * 0.35;
      helmWheelAngle +=
        (desiredHelmAngle - helmWheelAngle) * Math.min(1, dt * 8.5);
      helmWheelPivot.rotation.z = -helmWheelAngle;
      rudderPivot.rotation.y = THREE.MathUtils.clamp(
        -helmWheelAngle * 0.28,
        -0.55,
        0.55,
      );
      captainArms.rotation.z = THREE.MathUtils.clamp(
        -helmWheelAngle * 0.08,
        -0.2,
        0.2,
      );
      captainHead.rotation.y = THREE.MathUtils.clamp(
        currentSwivelYaw * 0.35,
        -0.55,
        0.55,
      );

      // Fluttering 6-segment crimson captain's sash wave physics
      for (let i = 0; i < sashSegments.length; i++) {
        const seg = sashSegments[i];
        const lift = i === 0 ? 0.18 + speedNorm * 0.34 : 0.02 + speedNorm * 0.05;
        seg.rotation.x =
          lift + Math.sin(sashPhase - i * 0.62) * (0.1 + speedNorm * 0.14);
        seg.rotation.y =
          Math.cos(sashPhase * 0.85 - i * 0.55) * (0.1 + speedNorm * 0.16);
      }

      // Cannon barrel recoil spring & fiery golden-orange muzzle flashes
      for (const c of cannons) {
        c.recoil = Math.max(0, c.recoil - dt * 5.2);
        c.flash = Math.max(0, c.flash - dt * 9.5);
        c.barrelGroup.position.z = c.baseZ - c.recoil * 0.18;

        const f = c.flash;
        c.flashCore.visible = f > 0.02;
        c.flashCoreMat.opacity = f * 0.92;
        c.flashCore.scale.set(0.7 + f * 0.65, 0.7 + f * 0.9, 0.7 + f * 0.65);
        c.flashGlow.visible = f > 0.02;
        c.flashGlow.material.opacity = f * 0.95;
        c.flashGlow.scale.setScalar(0.55 + f * 0.85);
      }

      // Dynamic translucent white V-shaped ocean foam wakes scaling with moveSpeed
      const wakePulse = 1 + Math.sin(wavePhase * 2.1) * 0.06;
      const wakeLen = (0.38 + speedNorm * 0.92) * wakePulse;
      const wakeWid = 0.58 + speedNorm * 0.62;
      bowWake.leftMesh.scale.set(wakeWid, 1, wakeLen);
      bowWake.rightMesh.scale.set(-wakeWid, 1, wakeLen);
      const wakeAlpha = 0.16 + speedNorm * 0.58;
      bowWake.leftMat.opacity = wakeAlpha;
      bowWake.rightMat.opacity = wakeAlpha;

      sternFoam.scale.set(0.65 + speedNorm * 0.55, 1, 0.4 + speedNorm * 0.95);
      sternFoamMat.opacity = 0.12 + speedNorm * 0.44;
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, PALETTE.player);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

// ============================================================================
// WATERWORLD ENEMY 1 ('raider') — GHOST SKIFF (+Z Forward)
// ============================================================================

function buildGhostSkiffRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const hullMat = makeMat(0x1b2442, {
    emissive: 0x0e2a4a,
    emissiveIntensity: 0.35,
    roughness: 0.62,
    side: THREE.DoubleSide,
  });
  const ribGlowMat = makeMat(0x7ff6ff, {
    emissive: 0x32c8f0,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });
  const ghostSailCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getGhostSailTexture(),
    alphaMap: getGhostSailAlphaTexture(),
    alphaTest: 0.42,
    emissive: 0x1d688a,
    emissiveIntensity: 0.42,
    rimColor: 0x7ef9ff,
    rimStrength: 0.75,
    roughness: 0.68,
    waveAmplitude: 0.15,
    hemAtZeroV: true,
  });
  const wraithCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getJourneyWraithCloakTexture(),
    alphaMap: getJourneyWraithAlphaTexture(),
    alphaTest: 0.44,
    rimColor: 0x72f2ff,
    rimStrength: 0.65,
    roughness: 0.74,
    waveAmplitude: 0.11,
    hemAtZeroV: true,
  });
  const hoodMat = makeMat(0x1f2848, { roughness: 0.78, side: THREE.DoubleSide });
  const voidMat = makeMat(0x070a14, { roughness: 0.98 });
  const eyeMat = makeMat(0xffffff, {
    emissive: 0x8efcff,
    emissiveIntensity: 1.9,
    roughness: 0.1,
  });

  // Narrow spectral skiff hull
  const skiffSpec: HullSpec = {
    length: 1.78,
    beam: 0.8,
    waistHeight: 0.38,
    sternHeight: 0.52,
    prowHeight: 0.64,
    sternWidthFactor: 0.55,
    keelY: 0.03,
    lengthSegs: 16,
    crossSegs: 10,
    tumblehome: 0.05,
  };
  const hull = new THREE.Mesh(createSculptedHullGeometry(skiffSpec), hullMat);
  const deck = new THREE.Mesh(
    createHullDeckGeometry(skiffSpec, 0.05, 0.94, 0.28, 0.04),
    hullMat,
  );
  body.add(hull, deck);

  // Glowing cyan-indigo skeletal hull ribs curving up along gunwales
  for (let i = 0; i < 5; i++) {
    const t = 0.18 + i * 0.16;
    const z = -skiffSpec.length * 0.5 + t * skiffSpec.length;
    const hb = evalHullBeam(t, skiffSpec.beam * 0.5, skiffSpec.sternWidthFactor);
    const sheerY = evalHullSheerY(t, skiffSpec);
    const ribCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-hb - 0.02, sheerY + 0.1, z),
      new THREE.Vector3(-hb * 0.92, 0.18, z),
      new THREE.Vector3(0, 0.04, z),
      new THREE.Vector3(hb * 0.92, 0.18, z),
      new THREE.Vector3(hb + 0.02, sheerY + 0.1, z),
    ]);
    const rib = new THREE.Mesh(
      new THREE.TubeGeometry(ribCurve, 12, 0.024, 6, false),
      ribGlowMat,
    );
    body.add(rib);
  }

  // Hanging spectral cyan lantern on pointed prow (+Z)
  const prowLantern = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.085, 0),
    ribGlowMat,
  );
  prowLantern.position.set(0, 0.64, 0.94);
  const lanternGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x52ebff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  lanternGlow.position.set(0, 0.64, 0.94);
  lanternGlow.scale.set(0.68, 0.68, 1);
  body.add(prowLantern, lanternGlow);

  // Crooked spectral mast & tattered glowing phantom sail
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.048, 1.85, 7),
    hoodMat,
  );
  mast.position.set(0, 1.15, 0.22);
  mast.rotation.x = 0.08;
  const yard = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 1.16, 7),
    hoodMat,
  );
  yard.rotation.z = Math.PI / 2 + 0.08;
  yard.position.set(0, 1.82, 0.28);
  body.add(mast, yard);

  const phantomSail = new THREE.Mesh(
    createCurvedSailGeometry(1.06, 0.94, 1.12, 0.22, 0.08, 10, 10),
    ghostSailCloth.material,
  );
  phantomSail.rotation.y = Math.PI;
  phantomSail.rotation.z = -0.06;
  phantomSail.position.set(0, 1.24, 0.3);
  body.add(phantomSail);

  // Hooded ghostly oarsman silhouette at stern (-Z)
  const oarsman = new THREE.Group();
  oarsman.position.set(0, 0.28, -0.44);
  const cloakPts = [
    new THREE.Vector2(0.32, 0.04),
    new THREE.Vector2(0.24, 0.42),
    new THREE.Vector2(0.16, 0.78),
    new THREE.Vector2(0.11, 0.9),
  ];
  const cloak = new THREE.Mesh(
    new THREE.LatheGeometry(cloakPts, 14),
    wraithCloth.material,
  );
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), hoodMat);
  hood.scale.set(0.95, 1.12, 1.12);
  hood.position.set(0, 0.96, 0.03);
  const cowlTip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 8), hoodMat);
  cowlTip.position.set(0, 1.1, -0.1);
  cowlTip.rotation.x = -0.82;
  const faceVoid = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), voidMat);
  faceVoid.scale.set(0.84, 1.02, 0.6);
  faceVoid.position.set(0, 0.95, 0.12);
  const eyeGeo = new THREE.SphereGeometry(0.022, 7, 7);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.042, 0.97, 0.19);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.042;
  oarsman.add(cloak, hood, cowlTip, faceVoid, eyeL, eyeR);
  body.add(oarsman);

  // Ghostly steering sweep oar rowing rhythmically over starboard quarter
  const oarPivot = new THREE.Group();
  oarPivot.position.set(-0.28, 0.66, -0.42);
  const oarShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.022, 1.38, 6),
    ribGlowMat,
  );
  oarShaft.rotation.x = Math.PI * 0.34;
  oarShaft.rotation.z = 0.26;
  oarShaft.position.set(-0.14, -0.14, -0.45);
  const oarBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.025, 0.34),
    ribGlowMat,
  );
  oarBlade.position.set(-0.28, -0.42, -0.94);
  oarPivot.add(oarShaft, oarBlade);
  body.add(oarPivot);

  const wake = createFoamWakePair(0.36, 1.45, 0.72, 0.1, 0.28, 0x9ef9ff, 0.45);
  root.add(wake.group);

  addContactShadow(root, 0.74, 0.5);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;
  let lungeAnim = 0;

  return {
    root,
    triggerAttack() {
      lungeAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 4.2);
      phase += dt * (3.4 + moveSpeed * 1.4);
      lungeAnim = Math.max(0, lungeAnim - dt * 3.8);
      ghostSailCloth.update(dt, 0.45 + speedNorm * 1.1);
      wraithCloth.update(dt, 0.35 + speedNorm * 0.9);

      body.position.y = 0.05 + Math.sin(phase) * 0.07;
      body.position.z = Math.sin(lungeAnim * Math.PI) * 0.26;
      body.rotation.z = Math.sin(phase * 0.72) * 0.08;
      body.rotation.x = 0.04 + speedNorm * 0.06;
      oarPivot.rotation.y = Math.sin(phase * 1.15) * 0.38;
      oarPivot.rotation.x = Math.cos(phase * 1.15) * 0.16;

      const wScale = 0.55 + speedNorm * 0.65;
      wake.leftMesh.scale.set(0.85, 1, wScale);
      wake.rightMesh.scale.set(-0.85, 1, wScale);
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x52ebff);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

// ============================================================================
// WATERWORLD ENEMY 2 ('jackal') — REEF SHARK SPIRIT (+Z Forward)
// ============================================================================

function buildReefSharkSpiritRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const sharkSkinMat = makeMat(0x182745, {
    emissive: 0x0c1b36,
    emissiveIntensity: 0.26,
    roughness: 0.34,
    metalness: 0.2,
  });
  const bellyMat = makeMat(0x4a6b8c, { roughness: 0.45 });
  const goldStripeMat = makeMat(0xffd470, {
    emissive: 0xffa634,
    emissiveIntensity: 1.05,
    roughness: 0.22,
    metalness: 0.45,
  });
  const amberEyeMat = makeMat(0xffe694, {
    emissive: 0xffa226,
    emissiveIntensity: 1.7,
    roughness: 0.12,
  });

  // Sleek tapered pelagic shark body oriented along +Z
  const torsoPts = [
    new THREE.Vector2(0.02, -0.68),
    new THREE.Vector2(0.14, -0.45),
    new THREE.Vector2(0.24, -0.14),
    new THREE.Vector2(0.28, 0.18),
    new THREE.Vector2(0.24, 0.46),
    new THREE.Vector2(0.14, 0.72),
    new THREE.Vector2(0.02, 0.92),
  ];
  const torso = new THREE.Mesh(
    new THREE.LatheGeometry(torsoPts, 14),
    sharkSkinMat,
  );
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(0.95, 1.0, 0.88);
  torso.position.y = 0.34;
  body.add(torso);

  // Subtle pale underside keel
  const underBelly = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 8),
    bellyMat,
  );
  underBelly.scale.set(0.84, 0.42, 2.25);
  underBelly.position.set(0, 0.22, 0.14);
  body.add(underBelly);

  // Glowing gold spirit tiger-stripes arched across the shark's back
  for (let i = 0; i < 5; i++) {
    const z = 0.42 - i * 0.21;
    const r = 0.255 - Math.abs(i - 1.2) * 0.032;
    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.018, 6, 16, Math.PI * 1.1),
      goldStripeMat,
    );
    stripe.rotation.z = -Math.PI * 0.05;
    stripe.position.set(0, 0.36, z);
    body.add(stripe);
  }

  // Prominent Tall Swept Dorsal Fin (extruded shark fin silhouette + golden trailing highlight)
  const dorsalShape = new THREE.Shape();
  dorsalShape.moveTo(0, 0);
  dorsalShape.quadraticCurveTo(0.06, 0.44, -0.22, 0.62);
  dorsalShape.quadraticCurveTo(-0.18, 0.26, -0.34, 0);
  dorsalShape.closePath();
  const dorsalGeo = new THREE.ExtrudeGeometry(dorsalShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  dorsalGeo.rotateY(-Math.PI / 2);
  dorsalGeo.translate(0.025, 0, 0);
  const dorsalFin = new THREE.Mesh(dorsalGeo, sharkSkinMat);
  dorsalFin.position.set(0, 0.48, 0.24);
  body.add(dorsalFin);

  const dorsalEdge = new THREE.Mesh(
    new THREE.BoxGeometry(0.035, 0.44, 0.045),
    goldStripeMat,
  );
  dorsalEdge.position.set(0, 0.78, 0.12);
  dorsalEdge.rotation.x = -0.32;
  body.add(dorsalEdge);

  // Sweeping Pectoral Fins
  const pecShape = new THREE.Shape();
  pecShape.moveTo(0, 0);
  pecShape.lineTo(0.42, -0.22);
  pecShape.quadraticCurveTo(0.22, -0.36, -0.02, -0.18);
  pecShape.closePath();
  const pecGeo = new THREE.ExtrudeGeometry(pecShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  pecGeo.rotateX(Math.PI / 2);

  const pecL = new THREE.Mesh(pecGeo, sharkSkinMat);
  pecL.position.set(0.2, 0.28, 0.28);
  pecL.rotation.z = -0.18;
  const pecR = pecL.clone();
  pecR.position.x = -0.2;
  pecR.scale.x = -1;
  pecR.rotation.z = 0.18;
  body.add(pecL, pecR);

  // Glowing amber spirit eyes on snout flanks
  const eyeGeo = new THREE.SphereGeometry(0.04, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, amberEyeMat);
  eyeL.position.set(0.14, 0.39, 0.62);
  const eyeR = eyeL.clone();
  eyeR.position.x = -0.14;
  body.add(eyeL, eyeR);

  // Snapping Articulated Lower Jaw with golden fangs
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.27, 0.56);
  const lowerJaw = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.34, 8),
    bellyMat,
  );
  lowerJaw.rotation.x = Math.PI / 2;
  lowerJaw.scale.set(1.1, 1.0, 0.55);
  lowerJaw.position.set(0, -0.04, 0.16);
  const toothGeo = new THREE.ConeGeometry(0.018, 0.06, 4);
  for (const tx of [-0.055, 0, 0.055]) {
    const tooth = new THREE.Mesh(toothGeo, goldStripeMat);
    tooth.position.set(tx, 0.015, 0.22 - Math.abs(tx) * 0.5);
    jawPivot.add(tooth);
  }
  jawPivot.add(lowerJaw);
  body.add(jawPivot);

  // Articulated Sweeping Caudal Tail Fin (-Z)
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.34, -0.58);
  const tailStalk = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.42, 8),
    sharkSkinMat,
  );
  tailStalk.rotation.x = -Math.PI / 2;
  tailStalk.position.z = -0.18;
  tailPivot.add(tailStalk);

  const finPivot = new THREE.Group();
  finPivot.position.set(0, 0, -0.36);
  const caudalShape = new THREE.Shape();
  caudalShape.moveTo(0, 0.06);
  caudalShape.quadraticCurveTo(-0.18, 0.36, -0.36, 0.48);
  caudalShape.quadraticCurveTo(-0.16, 0.04, -0.18, 0);
  caudalShape.quadraticCurveTo(-0.22, -0.22, -0.32, -0.3);
  caudalShape.quadraticCurveTo(-0.1, -0.18, 0, -0.06);
  caudalShape.closePath();
  const caudalGeo = new THREE.ExtrudeGeometry(caudalShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  caudalGeo.rotateY(-Math.PI / 2);
  caudalGeo.translate(0.018, 0, 0);
  const caudalFin = new THREE.Mesh(caudalGeo, sharkSkinMat);
  const caudalStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.044, 0.32, 0.045),
    goldStripeMat,
  );
  caudalStripe.position.set(0, 0.25, -0.18);
  caudalStripe.rotation.x = -0.65;
  finPivot.add(caudalFin, caudalStripe);
  tailPivot.add(finPivot);
  body.add(tailPivot);

  // White Foam V-Wake slicing off snout & dorsal fin
  const wake = createFoamWakePair(0.42, 1.75, 0.68, 0.14, 0.34, 0xffffff, 0.62);
  root.add(wake.group);

  addContactShadow(root, 0.62, 0.45);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;
  let snapAnim = 0;

  return {
    root,
    triggerAttack() {
      snapAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 5.2);
      phase += dt * (5.2 + moveSpeed * 2.2);
      snapAnim = Math.max(0, snapAnim - dt * 4.2);

      // Powerful hydrodynamic shark swim S-wave
      body.rotation.y = Math.sin(phase) * (0.08 + speedNorm * 0.06);
      body.position.y = Math.sin(phase * 0.65) * 0.05;
      tailPivot.rotation.y = -Math.sin(phase - 0.55) * (0.34 + speedNorm * 0.25);
      finPivot.rotation.y = -Math.sin(phase - 1.25) * (0.38 + speedNorm * 0.24);

      // Snapping lower jaw
      const snapOpen =
        Math.max(0, Math.sin(phase * 1.4)) * 0.22 * speedNorm +
        Math.sin(snapAnim * Math.PI) * 0.55;
      jawPivot.rotation.x = snapOpen;

      const wakeLen = 0.52 + speedNorm * 0.85;
      wake.leftMesh.scale.set(0.85 + speedNorm * 0.3, 1, wakeLen);
      wake.rightMesh.scale.set(-(0.85 + speedNorm * 0.3), 1, wakeLen);
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0xffb845);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

// ============================================================================
// WATERWORLD ENEMY 3 ('viper') — ABYSSAL SEA-SERPENT (+Z Forward)
// ============================================================================

function buildAbyssalSeaSerpentRig(): CharacterRig {
  const root = new THREE.Group();
  const scaleTex = getViperScaleTexture();

  const bodyMat = makeMat(0x52e2d8, {
    map: scaleTex,
    roughness: 0.38,
    metalness: 0.16,
  });
  const goldMat = makeMat(0xf7cc6a, {
    emissive: 0xd99224,
    emissiveIntensity: 0.72,
    roughness: 0.24,
    metalness: 0.62,
  });
  const finGlowMat = makeMat(0x7afcf2, {
    emissive: 0x30d8d0,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const eyeMat = makeMat(0xfff0b5, {
    emissive: 0xffb838,
    emissiveIntensity: 1.65,
    roughness: 0.12,
  });

  // 9 articulated sea-dragon body segments with glowing dorsal fin crests
  const segments: THREE.Group[] = [];
  const radii = [0.22, 0.23, 0.21, 0.19, 0.17, 0.15, 0.125, 0.1, 0.072];
  const finGeo = new THREE.ConeGeometry(0.075, 0.34, 4);

  for (let i = 0; i < radii.length; i++) {
    const seg = new THREE.Group();
    const r = radii[i];
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(r, 12, 10),
      bodyMat,
    );
    sphere.scale.set(0.95, 0.92, 1.38);
    seg.add(sphere);

    // Golden oceanic collar band
    if (i < radii.length - 1) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.94, 0.018, 6, 12),
        goldMat,
      );
      band.position.z = -r * 0.45;
      seg.add(band);
    }

    // Glowing dorsal dragon fin crest along spine
    const fin = new THREE.Mesh(finGeo, finGlowMat);
    fin.scale.set(0.28, 0.72 + (1 - i / radii.length) * 0.55, 1.45);
    fin.rotation.x = -0.36;
    fin.position.set(0, r * 1.12, -0.02);
    seg.add(fin);

    seg.position.set(0, 0.26, 0.66 - i * 0.27);
    root.add(seg);
    segments.push(seg);
  }

  // Sculpted Horned Sea-Dragon Head rising proudly at +Z
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.66, 0.84);
  root.add(headPivot);

  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 12, 10),
    bodyMat,
  );
  skull.scale.set(0.92, 0.82, 1.32);
  const snout = new THREE.Mesh(
    new THREE.ConeGeometry(0.13, 0.34, 8),
    bodyMat,
  );
  snout.rotation.x = Math.PI / 2;
  snout.scale.set(1.0, 1.0, 0.7);
  snout.position.set(0, -0.02, 0.26);
  headPivot.add(skull, snout);

  // Fanned glowing turquoise cheek frills + golden dragon crest horns
  const frillGeo = new THREE.ConeGeometry(0.14, 0.36, 4);
  const hornCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, 0.09, -0.02),
    new THREE.Vector3(0.18, 0.26, -0.16),
    new THREE.Vector3(0.14, 0.36, -0.34),
  ]);
  const hornGeo = new THREE.TubeGeometry(hornCurve, 8, 0.024, 6, false);

  for (const side of [-1, 1]) {
    const frill = new THREE.Mesh(frillGeo, finGlowMat);
    frill.scale.set(0.28, 1.0, 1.1);
    frill.position.set(side * 0.22, 0.02, -0.06);
    frill.rotation.z = -side * 0.78;
    frill.rotation.y = side * 0.32;
    headPivot.add(frill);

    const horn = new THREE.Mesh(hornGeo, goldMat);
    if (side < 0) horn.scale.x = -1;
    headPivot.add(horn);

    // Sweeping golden sea-dragon whisker barbel
    const whisker = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.016, 0.34, 5),
      goldMat,
    );
    whisker.rotation.x = Math.PI * 0.42;
    whisker.rotation.z = side * 0.65;
    whisker.position.set(side * 0.16, -0.06, 0.24);
    headPivot.add(whisker);
  }

  const eyeGeo = new THREE.SphereGeometry(0.04, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(0.11, 0.06, 0.18);
  const eyeR = eyeL.clone();
  eyeR.position.x = -0.11;
  headPivot.add(eyeL, eyeR);

  // Surface splash foam ring beneath breaching mid-body hump
  const splashMat = new THREE.MeshBasicMaterial({
    map: getMaelstromFoamTexture(),
    color: 0xc8fcff,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const splashRing = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.85), splashMat);
  splashRing.rotation.x = -Math.PI / 2;
  splashRing.position.set(0, 0.055, 0.12);
  splashRing.userData.noShadow = true;
  root.add(splashRing);

  addContactShadow(root, 0.72, 0.46);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;
  let strikeAnim = 0;

  return {
    root,
    triggerAttack() {
      strikeAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      phase += dt * (4.0 + moveSpeed * 1.65);
      strikeAnim = Math.max(0, strikeAnim - dt * 3.8);

      // Undulate both vertically (arching in and out of water!) and laterally
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const archWave = Math.sin(phase * 1.15 - i * 0.78);
        seg.position.y = Math.max(0.08, 0.3 + archWave * 0.24);
        seg.position.x = Math.sin(phase * 0.85 - i * 0.62) * (0.14 + i * 0.02);
        seg.rotation.x = -Math.cos(phase * 1.15 - i * 0.78) * 0.28;
      }

      const strikeFwd = Math.sin(strikeAnim * Math.PI) * 0.34;
      headPivot.position.x = Math.sin(phase * 0.85 + 0.35) * 0.12;
      headPivot.position.y = 0.66 + Math.sin(phase * 1.15 + 0.4) * 0.1;
      headPivot.position.z = 0.84 + strikeFwd;
      headPivot.rotation.y = Math.cos(phase * 0.85 + 0.35) * 0.24;
      headPivot.rotation.x = strikeAnim * 0.25;
      splashRing.rotation.z += dt * 0.8;
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x4ae3d8);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

// ============================================================================
// WATERWORLD ENEMY 4 ('scorpion') — ARMORED CRAB-HULK (+Z Forward)
// ============================================================================

function buildArmoredCrabHulkRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const shellMat = makeMat(0xffffff, {
    map: getReefCoralShellTexture(),
    roughness: 0.34,
    metalness: 0.26,
  });
  const goldTrimMat = makeMat(0xf5c868, {
    emissive: 0xc27f1d,
    emissiveIntensity: 0.44,
    roughness: 0.26,
    metalness: 0.68,
  });
  const coralGlowMat = makeMat(0xff9d78, {
    emissive: 0xff5a3d,
    emissiveIntensity: 1.08,
    roughness: 0.24,
  });
  const eyeGlowMat = makeMat(0xffe896, {
    emissive: 0xffa629,
    emissiveIntensity: 1.55,
    roughness: 0.14,
  });

  // Wide domed gold-and-crimson reef crustacean carapace
  const carapace = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 16, 12),
    shellMat,
  );
  carapace.scale.set(1.18, 0.56, 0.86);
  carapace.position.set(0, 0.5, 0);
  body.add(carapace);

  // Gilded armored brow ridge & carapace rim plates
  const rimBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.66, 0.055, 7, 20),
    goldTrimMat,
  );
  rimBand.rotation.x = Math.PI / 2;
  rimBand.scale.set(1.18, 0.86, 1);
  rimBand.position.set(0, 0.48, 0);
  body.add(rimBand);

  // Glowing coral spire formations sprouting across the reef carapace
  const coralConfigs: Array<[number, number, number, number, number, number]> = [
    [-0.24, 0.84, -0.06, 0.08, 0.34, -0.22],
    [0.2, 0.86, -0.1, 0.09, 0.38, 0.18],
    [0.02, 0.9, 0.04, 0.075, 0.42, 0.04],
    [-0.42, 0.72, -0.14, 0.065, 0.26, -0.45],
    [0.42, 0.72, -0.12, 0.065, 0.26, 0.45],
  ];
  for (const [cx, cy, cz, cr, ch, tilt] of coralConfigs) {
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(cr, ch, 6),
      coralGlowMat,
    );
    spire.position.set(cx, cy, cz);
    spire.rotation.z = tilt;
    body.add(spire);
  }

  // Elevated glowing stalked crab eyes facing +Z
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.036, 0.2, 6),
      goldTrimMat,
    );
    stalk.position.set(side * 0.22, 0.72, 0.46);
    stalk.rotation.x = 0.28;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), eyeGlowMat);
    eye.position.set(side * 0.22, 0.82, 0.5);
    body.add(stalk, eye);
  }

  // 6 Articulated Crustacean Legs (3 per side)
  const legCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.4, 0.18, 0),
    new THREE.Vector3(0.68, -0.36, 0),
  ]);
  const legGeo = new THREE.TubeGeometry(legCurve, 8, 0.058, 7, false);
  const kneeRingGeo = new THREE.TorusGeometry(0.066, 0.018, 6, 10);
  const legs: THREE.Group[] = [];

  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const lp = new THREE.Group();
      lp.position.set(side * 0.62, 0.42, 0.24 - i * 0.28);
      const leg = new THREE.Mesh(legGeo, shellMat);
      const knee = new THREE.Mesh(kneeRingGeo, goldTrimMat);
      knee.position.set(side * 0.4, 0.18, 0);
      knee.rotation.y = Math.PI / 2;
      if (side < 0) leg.scale.x = -1;
      lp.add(leg, knee);
      body.add(lp);
      legs.push(lp);
    }
  }

  // 2 Massive Articulated Snapping Pincers sweeping toward +Z
  const pincerArms: THREE.Group[] = [];
  const pincerJaws: THREE.Group[] = [];
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.36, 0.02, 0.36),
    new THREE.Vector3(0.22, 0.04, 0.74),
  ]);
  const armGeo = new THREE.TubeGeometry(armCurve, 8, 0.095, 8, false);

  for (const side of [-1, 1]) {
    const pp = new THREE.Group();
    pp.position.set(side * 0.44, 0.46, 0.38);

    const arm = new THREE.Mesh(armGeo, shellMat);
    if (side < 0) arm.scale.x = -1;
    pp.add(arm);

    // Massive armored claw palm + fixed outer blade + hinged snapping inner jaw
    const clawGroup = new THREE.Group();
    clawGroup.position.set(side * 0.22, 0.05, 0.78);
    const palm = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 8),
      shellMat,
    );
    palm.scale.set(0.88, 0.62, 1.25);
    const outerBlade = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.42, 6),
      goldTrimMat,
    );
    outerBlade.rotation.x = Math.PI * 0.46;
    outerBlade.rotation.z = side * 0.24;
    outerBlade.position.set(side * 0.09, 0, 0.3);

    const jawPivot = new THREE.Group();
    jawPivot.position.set(-side * 0.06, 0, 0.14);
    const innerBlade = new THREE.Mesh(
      new THREE.ConeGeometry(0.072, 0.36, 6),
      goldTrimMat,
    );
    innerBlade.rotation.x = Math.PI * 0.48;
    innerBlade.rotation.z = -side * 0.22;
    innerBlade.position.set(-side * 0.03, 0, 0.16);
    jawPivot.add(innerBlade);

    clawGroup.add(palm, outerBlade, jawPivot);
    pp.add(clawGroup);
    body.add(pp);
    pincerArms.push(pp);
    pincerJaws.push(jawPivot);
  }

  // Raised Articulated Tail Barb arching over the carapace
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.56, -0.52);
  body.add(tailPivot);

  const tailCoords: Array<[number, number, number]> = [
    [0, 0.16, -0.18],
    [0, 0.46, -0.28],
    [0, 0.78, -0.18],
    [0, 1.02, 0.06],
    [0, 1.1, 0.34],
  ];
  tailCoords.forEach(([tx, ty, tz], idx) => {
    const seg = new THREE.Mesh(
      new THREE.SphereGeometry(0.16 - idx * 0.015, 10, 8),
      shellMat,
    );
    seg.position.set(tx, ty, tz);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.15 - idx * 0.014, 0.022, 6, 10),
      goldTrimMat,
    );
    ring.position.set(tx, ty, tz);
    tailPivot.add(seg, ring);
  });

  const barbTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.34, 6),
    coralGlowMat,
  );
  barbTip.position.set(0, 1.04, 0.58);
  barbTip.rotation.x = Math.PI * 0.58;
  const barbGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xff8252,
      transparent: true,
      opacity: 0.64,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  barbGlow.position.set(0, 1.04, 0.58);
  barbGlow.scale.set(0.95, 0.95, 1);
  tailPivot.add(barbTip, barbGlow);

  addContactShadow(root, 1.02, 0.56);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;
  let snapAnim = 0;

  return {
    root,
    triggerAttack() {
      snapAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      phase += dt * (4.2 + moveSpeed * 2.1);
      snapAnim = Math.max(0, snapAnim - dt * 3.4);
      const stride = Math.min(1, moveSpeed / 3.0);

      legs.forEach((lp, idx) => {
        lp.rotation.y =
          Math.sin(phase + (idx % 2 === 0 ? 0 : Math.PI)) * 0.32 * stride;
        lp.rotation.z =
          Math.cos(phase + (idx % 2 === 0 ? 0 : Math.PI)) * 0.1 * stride;
      });

      const lunge = Math.sin(snapAnim * Math.PI);
      pincerArms[0].rotation.y = Math.sin(phase * 0.9) * 0.16 - lunge * 0.24;
      pincerArms[1].rotation.y = -Math.sin(phase * 0.9) * 0.16 + lunge * 0.24;
      pincerJaws[0].rotation.y = 0.2 + Math.abs(Math.sin(phase * 1.4)) * 0.28 + lunge * 0.42;
      pincerJaws[1].rotation.y = -(0.2 + Math.abs(Math.sin(phase * 1.4)) * 0.28 + lunge * 0.42);

      tailPivot.rotation.x = Math.sin(phase * 0.78) * 0.14 + lunge * 0.35;
      body.position.y = Math.abs(Math.sin(phase)) * 0.055 * stride;
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0xff6b3d);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

// ============================================================================
// WATERWORLD ENEMY 5 ('juggernaut') — IRONCLAD GUNBOAT (+Z Forward)
// ============================================================================

function buildIroncladGunboatRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const armorMat = makeMat(0x7a5c44, {
    map: getNauticalBrassTexture(),
    roughness: 0.42,
    metalness: 0.62,
    side: THREE.DoubleSide,
  });
  const darkIronMat = makeMat(0x2a2326, {
    roughness: 0.46,
    metalness: 0.74,
  });
  const goldTrimMat = makeMat(0xe8b95b, {
    emissive: 0xa66b18,
    emissiveIntensity: 0.32,
    roughness: 0.3,
    metalness: 0.68,
  });
  const furnaceGlowMat = makeMat(0xffd27a, {
    emissive: 0xff6b1f,
    emissiveIntensity: 1.55,
    roughness: 0.16,
  });

  // Hulking armored dark-bronze ironclad hull
  const hullSpec: HullSpec = {
    length: 2.55,
    beam: 1.52,
    waistHeight: 0.66,
    sternHeight: 0.72,
    prowHeight: 0.74,
    sternWidthFactor: 0.78,
    keelY: 0.02,
    lengthSegs: 16,
    crossSegs: 10,
    tumblehome: -0.14, // inward sloped armored casemate profile!
  };
  const hull = new THREE.Mesh(createSculptedHullGeometry(hullSpec), armorMat);
  const deck = new THREE.Mesh(
    createHullDeckGeometry(hullSpec, 0.04, 0.94, 0.64, 0.04),
    darkIronMat,
  );
  body.add(hull, deck);

  // Heavy riveted armored side belt plates along port & starboard
  for (const side of [-1, 1]) {
    const sidePlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.38, 1.55),
      armorMat,
    );
    sidePlate.position.set(side * 0.72, 0.56, -0.04);
    sidePlate.rotation.z = side * 0.24;
    body.add(sidePlate);

    // Armored broadside gun sponsons
    for (const gz of [0.36, -0.26]) {
      const sponson = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 0.4, 8),
        darkIronMat,
      );
      sponson.rotation.z = Math.PI / 2;
      sponson.position.set(side * 0.84, 0.62, gz);
      body.add(sponson);
    }
  }

  // Sloped Armored Central Casemate & Octagonal Conning Tower
  const casemate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.74, 0.48, 8),
    armorMat,
  );
  casemate.scale.set(0.95, 1, 1.48);
  casemate.position.set(0, 0.88, -0.06);
  const casemateTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.58, 0.6, 0.07, 8),
    goldTrimMat,
  );
  casemateTrim.scale.set(0.95, 1, 1.48);
  casemateTrim.position.set(0, 1.12, -0.06);
  body.add(casemate, casemateTrim);

  // Forward Conning Bridge with glowing furnace-orange slit visor
  const bridge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 0.34, 8),
    darkIronMat,
  );
  bridge.position.set(0, 1.28, 0.26);
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.075, 0.14),
    furnaceGlowMat,
  );
  visor.position.set(0, 1.3, 0.48);
  body.add(bridge, visor);

  // Spiked Iron Prow Ram jutting boldly forward (+Z)
  const ramGroup = new THREE.Group();
  ramGroup.position.set(0, 0.42, 1.26);
  const mainRam = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.76, 4),
    darkIronMat,
  );
  mainRam.rotation.x = Math.PI / 2;
  mainRam.rotation.z = Math.PI / 4;
  mainRam.scale.set(1.05, 1.0, 0.65);
  mainRam.position.set(0, -0.04, 0.34);
  ramGroup.add(mainRam);

  // Wicked gilded-iron flanking ram spikes + glowing furnace ram vents
  const spikeGeo = new THREE.ConeGeometry(0.075, 0.44, 5);
  for (const side of [-1, 1]) {
    const spike = new THREE.Mesh(spikeGeo, goldTrimMat);
    spike.rotation.x = Math.PI * 0.48;
    spike.rotation.z = -side * 0.22;
    spike.position.set(side * 0.24, 0.08, 0.2);
    const vent = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.1, 0.16),
      furnaceGlowMat,
    );
    vent.position.set(side * 0.26, 0.16, -0.06);
    ramGroup.add(spike, vent);
  }
  body.add(ramGroup);

  // Glowing Furnace Smokestack rising aft of bridge
  const stackGroup = new THREE.Group();
  stackGroup.position.set(0, 1.15, -0.34);
  const funnel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.24, 0.88, 10),
    darkIronMat,
  );
  funnel.position.y = 0.44;
  const funnelBandA = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.028, 6, 12),
    goldTrimMat,
  );
  funnelBandA.rotation.x = Math.PI / 2;
  funnelBandA.position.y = 0.26;
  const funnelBandB = funnelBandA.clone();
  funnelBandB.position.y = 0.78;
  const furnaceCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.15, 0.12, 10),
    furnaceGlowMat,
  );
  furnaceCore.position.y = 0.86;

  const furnaceGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xff7b26,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  furnaceGlow.position.y = 0.96;
  furnaceGlow.scale.set(1.15, 1.15, 1);
  stackGroup.add(funnel, funnelBandA, funnelBandB, furnaceCore, furnaceGlow);

  // Animated rising furnace smoke-ember puffs
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0x3b2c2a,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const smokePuffs: THREE.Mesh[] = [];
  const smokeGeo = new THREE.SphereGeometry(0.15, 7, 6);
  for (let i = 0; i < 3; i++) {
    const puff = new THREE.Mesh(smokeGeo, smokeMat);
    puff.userData.noShadow = true;
    stackGroup.add(puff);
    smokePuffs.push(puff);
  }
  body.add(stackGroup);

  // Heavy foaming ocean V-wake
  const wake = createFoamWakePair(0.66, 2.35, 1.08, 0.24, 0.36, 0xe8fbff, 0.66);
  root.add(wake.group);

  addContactShadow(root, 1.24, 0.62);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;
  let ramSurgeAnim = 0;

  return {
    root,
    triggerAttack() {
      ramSurgeAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 2.8);
      phase += dt * (2.6 + moveSpeed * 1.2);
      ramSurgeAnim = Math.max(0, ramSurgeAnim - dt * 2.5);
      const ramCurve = Math.sin(ramSurgeAnim * Math.PI);

      // Heavy ironclad ocean chug + prow-ram surge on triggerAttack()
      body.position.y = 0.03 + Math.sin(phase) * 0.045;
      body.position.z = ramCurve * 0.52;
      body.rotation.x = ramCurve * 0.14 + Math.cos(phase * 0.8) * 0.03;
      body.rotation.z = Math.sin(phase * 0.65) * 0.045;

      // Furnace stack flare & rising smoke puffs
      furnaceGlow.scale.setScalar(1.08 + Math.sin(phase * 3.2) * 0.12 + ramCurve * 0.68);
      furnaceGlow.material.opacity = 0.72 + ramCurve * 0.28;
      for (let i = 0; i < smokePuffs.length; i++) {
        const cycle = (phase * 0.42 + i / smokePuffs.length) % 1;
        const puff = smokePuffs[i];
        puff.position.set(
          Math.sin(phase + i * 2) * 0.06,
          0.95 + cycle * 0.92,
          -cycle * (0.35 + speedNorm * 0.45),
        );
        puff.scale.setScalar(0.55 + cycle * 1.15);
      }

      const wScale = 0.62 + speedNorm * 0.72 + ramCurve * 0.45;
      wake.leftMesh.scale.set(0.95 + ramCurve * 0.28, 1, wScale);
      wake.rightMesh.scale.set(-(0.95 + ramCurve * 0.28), 1, wScale);
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0xff8c38);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

// ============================================================================
// WATERWORLD ENEMY 6 ('acolyte') — SIREN STORM-WEAVER (+Z Forward)
// ============================================================================

function buildSirenStormWeaverRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const robeCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getSirenRobeTexture(),
    rimColor: 0x76f9ff,
    rimStrength: 0.62,
    roughness: 0.58,
    waveAmplitude: 0.115,
    hemAtZeroV: true,
  });
  const finSleeveMat = makeMat(0x52e0dc, {
    emissive: 0x1b8b9c,
    emissiveIntensity: 0.35,
    roughness: 0.42,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
  });
  const goldMat = makeMat(0xf5cb6e, {
    emissive: 0xc88a22,
    emissiveIntensity: 0.5,
    roughness: 0.24,
    metalness: 0.68,
  });
  const ivoryMat = makeMat(0xf6f2e8, { roughness: 0.32 });
  const stormGlowMat = makeMat(0xb8ffff, {
    emissive: 0x42ecff,
    emissiveIntensity: 1.65,
    roughness: 0.12,
  });

  // Elongated levitating billowing aquamarine sea-spirit robe
  const robePts = [
    new THREE.Vector2(0.56, 0.22),
    new THREE.Vector2(0.44, 0.66),
    new THREE.Vector2(0.28, 1.14),
    new THREE.Vector2(0.22, 1.48),
    new THREE.Vector2(0.14, 1.6),
  ];
  const robe = new THREE.Mesh(
    new THREE.LatheGeometry(robePts, 20),
    robeCloth.material,
  );
  body.add(robe);

  // Golden oceanic collar + flowing translucent sea-fin shoulder veils
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.036, 8, 18),
    goldMat,
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.52;
  body.add(collar);

  const sleeveGeo = new THREE.PlaneGeometry(0.32, 0.72);
  const leftFinSleeve = new THREE.Mesh(sleeveGeo, finSleeveMat);
  leftFinSleeve.position.set(-0.34, 1.18, -0.02);
  leftFinSleeve.rotation.z = 0.28;
  const rightFinSleeve = new THREE.Mesh(sleeveGeo, finSleeveMat);
  rightFinSleeve.position.set(0.34, 1.18, -0.02);
  rightFinSleeve.rotation.z = -0.28;
  body.add(leftFinSleeve, rightFinSleeve);

  // Head + Coral-Crown Symbolic Ivory Mask
  const head = new THREE.Group();
  head.position.set(0, 1.74, 0.02);
  body.add(head);

  const hood = new THREE.Mesh(
    new THREE.SphereGeometry(0.21, 14, 12),
    makeMat(0x164a62, { roughness: 0.68 }),
  );
  hood.scale.set(0.92, 1.08, 1.0);
  head.add(hood);

  const mask = buildSymbolicMask(ivoryMat, goldMat, stormGlowMat, 0.9);
  mask.position.set(0, -0.01, 0.12);
  head.add(mask);

  // Sculpted Golden Coral-Crown Antlers radiating above brow
  const coralProngGeo = new THREE.ConeGeometry(0.032, 0.36, 5);
  const crownProngs: Array<[number, number, number, number]> = [
    [0, 0.34, 0.06, 0],
    [-0.14, 0.3, 0.02, 0.32],
    [0.14, 0.3, 0.02, -0.32],
    [-0.26, 0.22, -0.02, 0.62],
    [0.26, 0.22, -0.02, -0.62],
  ];
  for (const [px, py, pz, rz] of crownProngs) {
    const prong = new THREE.Mesh(coralProngGeo, goldMat);
    prong.position.set(px, py, pz);
    prong.rotation.z = rz;
    head.add(prong);
  }

  // Spinning Storm-Cyan Calligraphic Halo behind shoulders
  const haloMat = new THREE.MeshBasicMaterial({
    map: getJourneyRuneHaloTexture(),
    color: 0x5cf2ff,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const stormHalo = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 1.56), haloMat);
  stormHalo.position.set(0, 1.66, -0.26);
  stormHalo.userData.noShadow = true;
  body.add(stormHalo);

  // Glowing Golden Trident with crackling hovering Storm Orb
  const tridentArm = new THREE.Group();
  tridentArm.position.set(0.4, 1.32, 0.18);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.036, 2.02, 8),
    goldMat,
  );
  shaft.position.y = -0.08;
  const crossguard = new THREE.Mesh(
    new THREE.TorusGeometry(0.2, 0.028, 7, 14, Math.PI),
    goldMat,
  );
  crossguard.rotation.z = Math.PI;
  crossguard.position.y = 0.98;
  const centerProng = new THREE.Mesh(
    new THREE.ConeGeometry(0.042, 0.42, 5),
    goldMat,
  );
  centerProng.position.y = 1.16;
  const sideProngGeo = new THREE.ConeGeometry(0.032, 0.32, 5);
  const prongL = new THREE.Mesh(sideProngGeo, goldMat);
  prongL.position.set(-0.2, 1.12, 0);
  prongL.rotation.z = 0.14;
  const prongR = new THREE.Mesh(sideProngGeo, goldMat);
  prongR.position.set(0.2, 1.12, 0);
  prongR.rotation.z = -0.14;

  const stormOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.115, 0),
    stormGlowMat,
  );
  stormOrb.position.set(0, 1.06, 0.06);
  const orbGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x4eeeff,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  orbGlow.position.set(0, 1.06, 0.06);
  orbGlow.scale.set(0.95, 0.95, 1);
  tridentArm.add(
    shaft,
    crossguard,
    centerProng,
    prongL,
    prongR,
    stormOrb,
    orbGlow,
  );
  body.add(tridentArm);

  // Hover water-ripple glow ring underneath levitating Siren
  const rippleMat = new THREE.MeshBasicMaterial({
    map: getMaelstromFoamTexture(),
    color: 0x7ef8ff,
    transparent: true,
    opacity: 0.44,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const hoverRipple = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), rippleMat);
  hoverRipple.rotation.x = -Math.PI / 2;
  hoverRipple.position.y = 0.06;
  hoverRipple.userData.noShadow = true;
  root.add(hoverRipple);

  addContactShadow(root, 0.68, 0.48);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;
  let stormSurgeAnim = 0;

  return {
    root,
    triggerAttack() {
      stormSurgeAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 3.2);
      phase += dt * 3.4;
      stormSurgeAnim = Math.max(0, stormSurgeAnim - dt * 2.8);
      const surge = Math.sin(stormSurgeAnim * Math.PI);

      robeCloth.update(dt, 0.38 + speedNorm * 0.78 + surge * 0.45);
      body.position.y = 0.16 + Math.sin(phase) * 0.13 + surge * 0.14;
      stormHalo.rotation.z += dt * (1.05 + surge * 3.2);
      hoverRipple.rotation.z -= dt * 0.75;

      leftFinSleeve.rotation.z = 0.28 + Math.sin(phase * 1.2) * 0.14;
      rightFinSleeve.rotation.z = -0.28 - Math.sin(phase * 1.2) * 0.14;

      stormOrb.rotation.y += dt * (3.8 + surge * 5.0);
      stormOrb.scale.setScalar(1 + surge * 0.45);
      tridentArm.rotation.x = -0.14 - surge * 0.64;
      orbGlow.scale.setScalar(0.95 + surge * 0.82);
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x4eeeff);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

// ============================================================================
// WATERWORLD BOSS ('warlord') — ABYSSAL KRAKEN SOVEREIGN (+Z Forward)
// ============================================================================

interface KrakenTentacleChain {
  basePivot: THREE.Group;
  segments: THREE.Group[];
  phaseOffset: number;
}

function buildAbyssalKrakenSovereignRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const sovereignCloth = createJourneyClothMaterial({
    color: 0x9cf0f0,
    map: getSirenRobeTexture(),
    rimColor: 0xffe28f,
    rimStrength: 0.68,
    roughness: 0.48,
    metalness: 0.18,
    waveAmplitude: 0.1,
    hemAtZeroV: true,
  });
  const krakenHideMat = makeMat(0x16384d, {
    emissive: 0x0a2b3d,
    emissiveIntensity: 0.34,
    roughness: 0.38,
    metalness: 0.24,
  });
  const goldMat = makeMat(0xf5c864, {
    emissive: 0xc9841d,
    emissiveIntensity: 0.46,
    roughness: 0.24,
    metalness: 0.72,
  });
  const maskIvoryMat = makeMat(0xf5f2e6, {
    emissive: 0xbcf6f4,
    emissiveIntensity: 0.22,
    roughness: 0.28,
  });
  const tidalGlowMat = makeMat(0xc4ffff, {
    emissive: 0x42f0e8,
    emissiveIntensity: 1.7,
    roughness: 0.12,
  });

  // ---- 1. Swirling Foam Maelstrom Whirlpool Base ----
  const maelstromTex = getMaelstromFoamTexture();
  const outerWhirlMat = new THREE.MeshBasicMaterial({
    map: maelstromTex,
    color: 0xd8fdff,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const outerWhirl = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 4.5),
    outerWhirlMat,
  );
  outerWhirl.rotation.x = -Math.PI / 2;
  outerWhirl.position.y = 0.065;
  outerWhirl.userData.noShadow = true;

  const innerWhirlMat = new THREE.MeshBasicMaterial({
    map: maelstromTex,
    color: 0x62f5ef,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const innerWhirl = new THREE.Mesh(
    new THREE.PlaneGeometry(3.25, 3.25),
    innerWhirlMat,
  );
  innerWhirl.rotation.x = -Math.PI / 2;
  innerWhirl.position.y = 0.1;
  innerWhirl.userData.noShadow = true;
  root.add(outerWhirl, innerWhirl);

  // ---- 2. Crowned Oceanic Sovereign Torso & Abyssal Symbolic Mask ----
  const torsoPts = [
    new THREE.Vector2(1.06, 0.28),
    new THREE.Vector2(0.88, 1.0),
    new THREE.Vector2(0.72, 1.78),
    new THREE.Vector2(0.66, 2.38),
    new THREE.Vector2(0.4, 2.66),
  ];
  const sovereignTorso = new THREE.Mesh(
    new THREE.LatheGeometry(torsoPts, 22),
    sovereignCloth.material,
  );
  body.add(sovereignTorso);

  // Monumental gilded oceanic wave-crest shoulder mantle & glowing chest core
  const mantlePts = [
    new THREE.Vector2(1.08, 2.02),
    new THREE.Vector2(0.92, 2.36),
    new THREE.Vector2(0.56, 2.64),
    new THREE.Vector2(0.32, 2.74),
  ];
  const mantle = new THREE.Mesh(
    new THREE.LatheGeometry(mantlePts, 20),
    goldMat,
  );
  const chestCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    tidalGlowMat,
  );
  chestCore.scale.set(0.85, 1.35, 0.55);
  chestCore.position.set(0, 2.18, 0.62);
  body.add(mantle, chestCore);

  // Regal Sovereign Head, Abyssal Mask & Tall Multi-Spired Kraken Crown
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.98, 0.06);
  body.add(headGroup);

  const abyssalHood = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 14, 12),
    krakenHideMat,
  );
  abyssalHood.scale.set(0.96, 1.15, 1.05);
  headGroup.add(abyssalHood);

  const abyssalMask = buildSymbolicMask(
    maskIvoryMat,
    goldMat,
    tidalGlowMat,
    1.52,
  );
  abyssalMask.position.set(0, 0.02, 0.26);
  headGroup.add(abyssalMask);

  // Tall Golden Coral-Kraken Sovereign Crown + Sweeping Tidal Horns
  const crownBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.36, 0.24, 12),
    goldMat,
  );
  crownBand.position.set(0, 0.36, 0.02);
  headGroup.add(crownBand);

  const spikeGeo = new THREE.ConeGeometry(0.08, 0.52, 6);
  const centerSpire = new THREE.Mesh(spikeGeo, goldMat);
  centerSpire.scale.set(1.15, 1.28, 1.15);
  centerSpire.position.set(0, 0.7, 0.1);
  headGroup.add(centerSpire);

  const hornCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.22, 0.42, 0.04),
    new THREE.Vector3(0.54, 0.66, 0.06),
    new THREE.Vector3(0.42, 1.04, -0.04),
  ]);
  const hornGeo = new THREE.TubeGeometry(hornCurve, 10, 0.055, 7, false);
  for (const side of [-1, 1]) {
    const sideSpire = new THREE.Mesh(spikeGeo, goldMat);
    sideSpire.position.set(side * 0.24, 0.6, 0.04);
    sideSpire.rotation.z = -side * 0.26;
    const horn = new THREE.Mesh(hornGeo, goldMat);
    if (side < 0) horn.scale.x = -1;
    headGroup.add(sideSpire, horn);
  }

  // Twin Regal Sovereign Arms gesturing dramatically
  const sleeveGeo = new THREE.ConeGeometry(0.32, 0.98, 10, 1, true);
  const cuffGeo = new THREE.TorusGeometry(0.3, 0.042, 7, 14);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.92, 2.38, 0.08);
  const sleeveL = new THREE.Mesh(sleeveGeo, krakenHideMat);
  sleeveL.position.y = -0.4;
  const cuffL = new THREE.Mesh(cuffGeo, goldMat);
  cuffL.rotation.x = Math.PI / 2;
  cuffL.position.y = -0.86;
  const handL = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), tidalGlowMat);
  handL.position.y = -0.98;
  leftArm.add(sleeveL, cuffL, handL);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.92, 2.38, 0.08);
  const sleeveR = new THREE.Mesh(sleeveGeo, krakenHideMat);
  sleeveR.position.y = -0.4;
  const cuffR = cuffL.clone();
  const handR = handL.clone();
  rightArm.add(sleeveR, cuffR, handR);
  body.add(leftArm, rightArm);

  // ---- 3. Six Huge Articulated Undulating Kraken Tentacles ----
  const tentacles: KrakenTentacleChain[] = [];
  const tentacleAngles = [
    Math.PI * 0.17,
    -Math.PI * 0.17,
    Math.PI * 0.5,
    -Math.PI * 0.5,
    Math.PI * 0.83,
    -Math.PI * 0.83,
  ];
  const segLengths = [0.68, 0.62, 0.56, 0.52];
  const segRadii: Array<[number, number]> = [
    [0.19, 0.25],
    [0.145, 0.19],
    [0.1, 0.145],
    [0.028, 0.1],
  ];

  // Shared segment geometries across all 6 tentacles (single disposal via Set)
  const segGeos = segLengths.map(
    (len, idx) =>
      new THREE.CylinderGeometry(
        segRadii[idx][0],
        segRadii[idx][1],
        len * 1.08,
        9,
      ),
  );
  const suckerGeo = new THREE.SphereGeometry(0.055, 6, 6);
  const ridgeGeo = new THREE.OctahedronGeometry(0.068, 0);

  tentacleAngles.forEach((angle, tIdx) => {
    const basePivot = new THREE.Group();
    const mountRadius = 1.06;
    basePivot.position.set(
      Math.sin(angle) * mountRadius,
      0.34,
      Math.cos(angle) * mountRadius,
    );
    // Point local +Z radially outward from sovereign center
    basePivot.rotation.y = angle;

    const chainSegs: THREE.Group[] = [];
    let parentObj: THREE.Object3D = basePivot;

    for (let s = 0; s < segLengths.length; s++) {
      const segPivot = new THREE.Group();
      if (s > 0) {
        segPivot.position.set(0, segLengths[s - 1], 0);
      }
      const mesh = new THREE.Mesh(segGeos[s], krakenHideMat);
      mesh.position.y = segLengths[s] * 0.5;
      segPivot.add(mesh);

      // Bioluminescent golden-turquoise sucker gem on inner face (-Z) & gold dorsal ridge (+Z)
      if (s < 3) {
        const sucker = new THREE.Mesh(suckerGeo, tidalGlowMat);
        sucker.scale.setScalar(1 - s * 0.18);
        sucker.position.set(0, segLengths[s] * 0.52, -segRadii[s][1] * 0.82);
        segPivot.add(sucker);

        const ridge = new THREE.Mesh(ridgeGeo, goldMat);
        ridge.scale.set(0.65, 1.35, 0.8);
        ridge.position.set(0, segLengths[s] * 0.55, segRadii[s][1] * 0.78);
        segPivot.add(ridge);
      }

      parentObj.add(segPivot);
      chainSegs.push(segPivot);
      parentObj = segPivot;
    }

    root.add(basePivot);
    tentacles.push({
      basePivot,
      segments: chainSegs,
      phaseOffset: tIdx * 1.05,
    });
  });

  // ---- 4. Two Monumental Counter-Rotating Turquoise-and-Gold Calligraphic Tidal Rune Halos ----
  const runeTex = getJourneyRuneHaloTexture();
  const verticalHaloMat = new THREE.MeshBasicMaterial({
    map: runeTex,
    color: 0x5df7eb,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const verticalHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(3.45, 3.45),
    verticalHaloMat,
  );
  verticalHalo.position.set(0, 2.75, -0.46);
  verticalHalo.userData.noShadow = true;
  body.add(verticalHalo);

  const horizontalHaloMat = new THREE.MeshBasicMaterial({
    map: runeTex,
    color: 0xffd978,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const horizontalHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(4.15, 4.15),
    horizontalHaloMat,
  );
  horizontalHalo.rotation.x = -Math.PI / 2;
  horizontalHalo.position.set(0, 0.58, 0);
  horizontalHalo.userData.noShadow = true;
  body.add(horizontalHalo);

  addContactShadow(root, 1.72, 0.58);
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
      phase += dt * 2.55;
      slamAnim = Math.max(0, slamAnim - dt * 1.65);

      sovereignCloth.update(dt, 0.35 + speedNorm * 0.78);

      // Two-phase dramatic Kraken tentacle raise -> violent slam down!
      // progress: 0 -> 1 over slam duration; 0..0.42 raises tentacles high, 0.42..1.0 slams down!
      let tentacleRaise = 0;
      let tentacleSlam = 0;
      if (slamAnim > 0) {
        const progress = 1 - slamAnim;
        if (progress < 0.42) {
          tentacleRaise = Math.sin((progress / 0.42) * Math.PI * 0.5);
        } else {
          const slamT = (progress - 0.42) / 0.58;
          tentacleRaise = Math.max(0, 1 - slamT * 2.4);
          tentacleSlam = Math.sin(slamT * Math.PI);
        }
      }

      // Majestic oceanic rise & hover
      body.position.y =
        0.16 + Math.sin(phase) * 0.14 + tentacleRaise * 0.36 - tentacleSlam * 0.22;

      // Counter-rotating swirling maelstrom & monumental calligraphic tidal rune halos
      outerWhirl.rotation.z -= dt * (0.65 + tentacleSlam * 1.4);
      innerWhirl.rotation.z += dt * (1.15 + tentacleSlam * 2.1);
      const whirlPulse = 1 + Math.sin(phase * 1.4) * 0.04 + tentacleSlam * 0.2;
      outerWhirl.scale.setScalar(whirlPulse);
      innerWhirl.scale.setScalar(1 + tentacleSlam * 0.26);

      verticalHalo.rotation.z -= dt * (0.52 + tentacleRaise * 1.4 + tentacleSlam * 1.8);
      horizontalHalo.rotation.z += dt * (0.76 + tentacleRaise * 1.6 + tentacleSlam * 2.2);

      // Sovereign arms raise & slam with tentacles
      const armPitch =
        -0.18 - tentacleRaise * 1.25 + tentacleSlam * 0.72 + Math.sin(phase * 0.9) * 0.14;
      leftArm.rotation.x = armPitch;
      rightArm.rotation.x = armPitch;
      leftArm.rotation.z = -0.18 - tentacleRaise * 0.35;
      rightArm.rotation.z = 0.18 + tentacleRaise * 0.35;

      // Organic multi-segment waving + raise & slam down on all 6 huge tentacles!
      for (const t of tentacles) {
        const p = phase * 1.25 + t.phaseOffset;
        // Positive rotation.x leans tentacle outward toward local +Z (into water);
        // negative rotation.x rears tentacle inward/skyward!
        t.segments[0].rotation.x =
          0.32 + Math.sin(p) * 0.2 - tentacleRaise * 0.58 + tentacleSlam * 0.88;
        t.segments[0].rotation.z = Math.cos(p * 0.85) * 0.18;

        t.segments[1].rotation.x =
          0.26 + Math.sin(p - 0.7) * 0.24 - tentacleRaise * 0.38 + tentacleSlam * 0.42;
        t.segments[1].rotation.z = Math.cos(p * 0.85 - 0.7) * 0.16;

        t.segments[2].rotation.x =
          0.22 + Math.sin(p - 1.4) * 0.28 - tentacleRaise * 0.18 + tentacleSlam * 0.26;
        t.segments[3].rotation.x =
          0.18 + Math.sin(p - 2.1) * 0.34 + tentacleSlam * 0.22;
      }
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x4ef5eb);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

// ============================================================================
// Public Waterworld Enemy Factory (+Z Forward)
// ============================================================================

export function buildWaterworldEnemyRig(kind: EnemyKind): CharacterRig {
  switch (kind) {
    case 'raider':
      return buildGhostSkiffRig();
    case 'jackal':
      return buildReefSharkSpiritRig();
    case 'viper':
      return buildAbyssalSeaSerpentRig();
    case 'scorpion':
      return buildArmoredCrabHulkRig();
    case 'juggernaut':
      return buildIroncladGunboatRig();
    case 'acolyte':
      return buildSirenStormWeaverRig();
    case 'warlord':
      return buildAbyssalKrakenSovereignRig();
  }
}
