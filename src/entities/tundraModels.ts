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

/* ============================================================================
 * CACHED PROCEDURAL ARCTIC CANVAS TEXTURES
 * Shared across all Tundra rigs; NEVER disposed by per-rig dispose().
 * ========================================================================== */

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Deep sapphire-and-silver embroidered ceremonial frost robe for the Frost Warden.
 * Bottom of canvas (y = s) maps to uv.y = 0 (bottom hem of bottom-to-top LatheGeometry).
 */
let frostWardenRobeCache: THREE.CanvasTexture | null = null;
function getFrostWardenRobeTexture(): THREE.CanvasTexture {
  if (frostWardenRobeCache) return frostWardenRobeCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  // Deep arctic sapphire-to-midnight-cobalt ceremonial fabric gradient
  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#2664a8');
  grad.addColorStop(0.45, '#194580');
  grad.addColorStop(0.82, '#112e5c');
  grad.addColorStop(1.0, '#0b1e40');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Subtle frosted linen weave
  ctx.fillStyle = 'rgba(204, 240, 255, 0.055)';
  for (let i = 0; i < s; i += 6) {
    ctx.fillRect(0, i, s, 1);
    ctx.fillRect(i, 0, 1, s);
  }

  // Ornate frost-silver & icy-cyan geometric hem trim (near y = s)
  ctx.fillStyle = '#dcefff';
  ctx.fillRect(0, s - 82, s, 8);
  ctx.fillRect(0, s - 22, s, 10);

  // Deep glacier-indigo inset hem band
  ctx.fillStyle = '#081833';
  ctx.fillRect(0, s - 74, s, 52);

  // Repeating frost-crystal diamonds & chevrons inside hem band
  ctx.strokeStyle = '#9beeff';
  ctx.fillStyle = '#e4f6ff';
  ctx.lineWidth = 3.2;
  for (let x = 16; x < s; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, s - 48);
    ctx.lineTo(x + 14, s - 66);
    ctx.lineTo(x + 28, s - 48);
    ctx.lineTo(x + 14, s - 30);
    ctx.closePath();
    ctx.stroke();

    // Fine frost star-axis inside diamond
    ctx.beginPath();
    ctx.moveTo(x + 14, s - 59);
    ctx.lineTo(x + 14, s - 37);
    ctx.moveTo(x + 6, s - 48);
    ctx.lineTo(x + 22, s - 48);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x + 14, s - 48, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vertical silver-cyan embroidered center piping
  ctx.fillStyle = 'rgba(208, 242, 255, 0.88)';
  ctx.fillRect(s * 0.5 - 7, 0, 14, s - 82);
  ctx.fillStyle = '#14386e';
  ctx.fillRect(s * 0.5 - 2.5, 0, 5, s - 82);

  // Frost-silver shoulder collar embroidery near top (y = 0)
  ctx.fillStyle = '#d6eeff';
  ctx.fillRect(0, 20, s, 7);
  ctx.fillStyle = '#8be8ff';
  ctx.fillRect(0, 35, s, 3.5);

  frostWardenRobeCache = finalizeTexture(c, 1, 1);
  return frostWardenRobeCache;
}

/**
 * Shimmering frost-rune scarf texture: sapphire-to-glacier-cyan ribbon bordered
 * in bright silver-ice with luminous crystalline runes along its spine.
 */
let frostScarfCache: THREE.CanvasTexture | null = null;
function getFrostRuneScarfTexture(): THREE.CanvasTexture {
  if (frostScarfCache) return frostScarfCache;
  const w = 128;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#1f5ea6');
  grad.addColorStop(0.58, '#17488a');
  grad.addColorStop(0.86, '#3faad9');
  grad.addColorStop(1.0, '#b8f4ff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Gleaming frost-silver edge trim
  ctx.fillStyle = '#e0f5ff';
  ctx.fillRect(0, 0, 12, h);
  ctx.fillRect(w - 12, 0, 12, h);

  // Luminous frost-crystal runes down the scarf center
  ctx.strokeStyle = '#d8fbff';
  ctx.lineWidth = 3.8;
  for (let y = 30; y < h - 42; y += 52) {
    ctx.beginPath();
    ctx.moveTo(w * 0.5, y);
    ctx.lineTo(w * 0.72, y + 18);
    ctx.lineTo(w * 0.5, y + 36);
    ctx.lineTo(w * 0.28, y + 18);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(w * 0.5, y + 6);
    ctx.lineTo(w * 0.5, y + 30);
    ctx.moveTo(w * 0.36, y + 18);
    ctx.lineTo(w * 0.64, y + 18);
    ctx.stroke();
  }

  frostScarfCache = finalizeTexture(c, 1, 1);
  return frostScarfCache;
}

/**
 * Tattered ice-white & glacier-blue billowing wraith cloak color + jagged alpha cutout
 * (for the Frost-Wraith raider).
 */
let frostWraithCloakCache: THREE.CanvasTexture | null = null;
let frostWraithAlphaCache: THREE.CanvasTexture | null = null;

function getFrostWraithCloakTexture(): THREE.CanvasTexture {
  if (frostWraithCloakCache) return frostWraithCloakCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  // Pale ice-white top bleeding into glacier-blue & frost-slate tattered hem
  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#dff5ff');
  grad.addColorStop(0.38, '#a4d9f2');
  grad.addColorStop(0.75, '#5b9cc7');
  grad.addColorStop(1.0, '#2c5882');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Vertical frost-fold drapery shading
  for (let x = 0; x < s; x += 28) {
    const fold = ctx.createLinearGradient(x, 0, x + 28, 0);
    fold.addColorStop(0, 'rgba(20, 48, 82, 0.32)');
    fold.addColorStop(0.5, 'rgba(230, 248, 255, 0.28)');
    fold.addColorStop(1, 'rgba(20, 48, 82, 0.32)');
    ctx.fillStyle = fold;
    ctx.fillRect(x, 0, 28, s);
  }

  // Faint frozen frost-silver seam above tattered rips
  ctx.strokeStyle = 'rgba(215, 246, 255, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, s - 114);
  ctx.lineTo(s, s - 114);
  ctx.stroke();

  frostWraithCloakCache = finalizeTexture(c, 1, 1);
  return frostWraithCloakCache;
}

function getFrostWraithAlphaTexture(): THREE.CanvasTexture {
  if (frostWraithAlphaCache) return frostWraithAlphaCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, s, s);

  // Jagged icicle-like tattered hem cutouts along bottom (y near s)
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.moveTo(0, s);
  const teeth = 18;
  const step = s / teeth;
  for (let i = 0; i <= teeth; i++) {
    const x = i * step;
    const depth =
      i % 2 === 0
        ? 16 + Math.sin(i * 2.3) * 12
        : 102 + Math.cos(i * 1.9) * 34;
    ctx.lineTo(x, s - depth);
  }
  ctx.lineTo(s, s);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  frostWraithAlphaCache = tex;
  return frostWraithAlphaCache;
}

/**
 * Midnight-teal & silver-gold embroidered celestial robe for the Aurora Seer.
 */
let auroraMysticRobeCache: THREE.CanvasTexture | null = null;
function getAuroraMysticRobeTexture(): THREE.CanvasTexture {
  if (auroraMysticRobeCache) return auroraMysticRobeCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#0f384a');
  grad.addColorStop(0.5, '#154f62');
  grad.addColorStop(0.85, '#0e3645');
  grad.addColorStop(1.0, '#09222e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Sweeping translucent aurora-emerald shimmer waves across mid-robe
  ctx.strokeStyle = 'rgba(78, 245, 200, 0.22)';
  ctx.lineWidth = 10;
  for (let band = 0; band < 3; band++) {
    const baseY = 140 + band * 76;
    ctx.beginPath();
    for (let x = 0; x <= s; x += 16) {
      const y = baseY + Math.sin((x / s) * Math.PI * 4 + band * 1.4) * 18;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Silver-gold & aurora-emerald hem embroidery
  ctx.fillStyle = '#e5dea8';
  ctx.fillRect(0, s - 72, s, 6);
  ctx.fillRect(0, s - 16, s, 6);

  ctx.strokeStyle = '#5effd4';
  ctx.lineWidth = 3;
  for (let x = 24; x < s; x += 48) {
    ctx.beginPath();
    ctx.arc(x, s - 44, 13, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#e8e2b0';
    ctx.beginPath();
    ctx.moveTo(x, s - 56);
    ctx.lineTo(x + 9, s - 44);
    ctx.lineTo(x, s - 32);
    ctx.lineTo(x - 9, s - 44);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#5effd4';
  }

  auroraMysticRobeCache = finalizeTexture(c, 1, 1);
  return auroraMysticRobeCache;
}

/**
 * Monumental frost-alabaster, glacier-sapphire & platinum-silver sovereign robe
 * for the Glacier Jotunn Colossus boss.
 */
let glacierSovereignRobeCache: THREE.CanvasTexture | null = null;
function getGlacierSovereignRobeTexture(): THREE.CanvasTexture {
  if (glacierSovereignRobeCache) return glacierSovereignRobeCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  // Radiant pale glacier-alabaster fading to deep frost-blue
  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#e2f4ff');
  grad.addColorStop(0.45, '#a9daf5');
  grad.addColorStop(0.85, '#629fcc');
  grad.addColorStop(1.0, '#366594');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Broad royal sapphire & platinum-silver collar embroidery
  ctx.fillStyle = '#183d6e';
  ctx.fillRect(0, 0, s, 96);
  ctx.fillStyle = '#dff5ff';
  ctx.fillRect(0, 12, s, 10);
  ctx.fillRect(0, 78, s, 12);

  // Collar frost-chevron trim
  ctx.strokeStyle = '#8ef0ff';
  ctx.lineWidth = 4;
  for (let x = 12; x < s; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 66);
    ctx.lineTo(x + 16, 32);
    ctx.lineTo(x + 32, 66);
    ctx.stroke();
  }

  // Ornate central glacial-sapphire sovereign stole running down the front
  ctx.fillStyle = '#163868';
  ctx.fillRect(s * 0.5 - 40, 96, 80, s - 96);
  ctx.fillStyle = '#d8f2ff';
  ctx.fillRect(s * 0.5 - 44, 96, 8, s - 96);
  ctx.fillRect(s * 0.5 + 36, 96, 8, s - 96);

  // Luminous crystalline frost-diamond motifs down the center stole
  ctx.strokeStyle = '#9cf4ff';
  ctx.lineWidth = 3.5;
  for (let y = 124; y < s - 96; y += 52) {
    ctx.beginPath();
    ctx.moveTo(s * 0.5, y);
    ctx.lineTo(s * 0.5 + 22, y + 20);
    ctx.lineTo(s * 0.5, y + 40);
    ctx.lineTo(s * 0.5 - 22, y + 20);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(s * 0.5, y + 8);
    ctx.lineTo(s * 0.5, y + 32);
    ctx.stroke();
  }

  // Lower icy-sapphire & platinum hem band
  ctx.fillStyle = '#194073';
  ctx.fillRect(0, s - 58, s, 58);
  ctx.fillStyle = '#d8f4ff';
  ctx.fillRect(0, s - 64, s, 8);
  ctx.fillStyle = '#88eeff';
  ctx.fillRect(0, s - 14, s, 8);

  glacierSovereignRobeCache = finalizeTexture(c, 1, 1);
  return glacierSovereignRobeCache;
}

/**
 * Brushed frost-silver & glacial-steel hammered armor texture for Glacial Sentinel.
 */
let glacialArmorCache: THREE.CanvasTexture | null = null;
function getGlacialArmorTexture(): THREE.CanvasTexture {
  if (glacialArmorCache) return glacialArmorCache;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, s, s);
  grad.addColorStop(0.0, '#c2e4f8');
  grad.addColorStop(0.5, '#76a8cc');
  grad.addColorStop(1.0, '#3a6287');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Geometric silver-cyan frost emblem inlay
  ctx.strokeStyle = 'rgba(218, 250, 255, 0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, s - 28, s - 28);
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, 46, 0, Math.PI * 2);
  ctx.stroke();

  // 6-point crystalline star lines
  ctx.save();
  ctx.translate(s / 2, s / 2);
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, -86);
    ctx.lineTo(0, 86);
    ctx.stroke();
  }
  ctx.restore();

  glacialArmorCache = finalizeTexture(c, 1, 1);
  return glacialArmorCache;
}

/**
 * Translucent glacier-blue geometric crystalline scales for the Cryo-Wyrm.
 */
let cryoScaleCache: THREE.CanvasTexture | null = null;
function getCryoScaleTexture(): THREE.CanvasTexture {
  if (cryoScaleCache) return cryoScaleCache;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1b5f87';
  ctx.fillRect(0, 0, s, s);

  const step = 32;
  for (let row = 0; row < s / step + 1; row++) {
    for (let col = 0; col < s / step + 1; col++) {
      const cx = col * step + (row % 2) * (step / 2);
      const cy = row * step;
      ctx.fillStyle = (row + col) % 2 === 0 ? '#4caed9' : '#257aa8';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 13);
      ctx.lineTo(cx + 13, cy);
      ctx.lineTo(cx, cy + 13);
      ctx.lineTo(cx - 13, cy);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(204, 248, 255, 0.62)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  cryoScaleCache = finalizeTexture(c, 2, 2);
  return cryoScaleCache;
}

/**
 * Obsidian-and-glacier segmented chitin plates with frost seams for Permafrost Stalker.
 */
let permafrostChitinCache: THREE.CanvasTexture | null = null;
function getPermafrostChitinTexture(): THREE.CanvasTexture {
  if (permafrostChitinCache) return permafrostChitinCache;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#141c2e';
  ctx.fillRect(0, 0, s, s);

  for (let y = 0; y < s; y += 36) {
    const grad = ctx.createLinearGradient(0, y, 0, y + 36);
    grad.addColorStop(0.0, '#101829');
    grad.addColorStop(0.35, '#2b4d78');
    grad.addColorStop(0.75, '#1d3252');
    grad.addColorStop(1.0, '#0d1424');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, s, 36);

    // Thin icy-cyan frost seam between chitin segments
    ctx.fillStyle = 'rgba(138, 234, 255, 0.65)';
    ctx.fillRect(0, y + 2, s, 2.5);
  }

  permafrostChitinCache = finalizeTexture(c, 1, 1);
  return permafrostChitinCache;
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
    roughness: opts?.roughness ?? 0.62,
    metalness: opts?.metalness ?? 0.14,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    side: opts?.side ?? THREE.FrontSide,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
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
      r.material.emissiveIntensity = 0.58;
    } else {
      r.material.color.setHex(r.baseColor);
      r.material.emissive.setHex(r.baseEmissive);
      r.material.emissiveIntensity = r.baseEmissiveIntensity;
    }
  }
}

/**
 * Disposes all per-rig BufferGeometries and Materials without touching shared
 * module-cached CanvasTextures.
 */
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

/**
 * Builds an arctic Journey-aesthetic crystalline symbolic mask with deep
 * twilight-indigo eye recess, luminous ice-blue eyes, and silver-ice filigree.
 */
function buildFrostSymbolicMask(
  maskMat: THREE.Material,
  trimMat: THREE.Material,
  eyeMat: THREE.Material,
  scale = 1,
): THREE.Group {
  const maskGroup = new THREE.Group();
  maskGroup.scale.setScalar(scale);

  // Sleek sculpted oval crystalline faceplate
  const face = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 16, 14),
    maskMat,
  );
  face.scale.set(0.84, 1.15, 0.52);
  maskGroup.add(face);

  // Deep arctic-indigo eye recess so glowing ice eyes pop
  const recessMat = makeMat(0x0d1b30, { roughness: 0.9 });
  const recess = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.068, 0.04),
    recessMat,
  );
  recess.position.set(0, 0.025, 0.082);
  maskGroup.add(recess);

  // Luminous ice-blue pinpoint eyes
  const eyeGeo = new THREE.SphereGeometry(0.027, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.scale.set(1.18, 0.72, 0.65);
  eyeL.position.set(-0.056, 0.028, 0.102);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.056;
  maskGroup.add(eyeL, eyeR);

  // Inlaid crystalline frost-diamond brow crest & vertical bridge line
  const brow = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), trimMat);
  brow.scale.set(0.62, 1.45, 0.35);
  brow.position.set(0, 0.128, 0.095);
  maskGroup.add(brow);

  const noseLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.015, 0.092, 0.02),
    trimMat,
  );
  noseLine.position.set(0, -0.055, 0.098);
  maskGroup.add(noseLine);

  return maskGroup;
}

/* ============================================================================
 * PLAYABLE HERO — FROST WARDEN
 * ========================================================================== */

/**
 * PLAYABLE HERO — FROST WARDEN (Journey Arctic Nomad Aesthetic)
 * Sleek elongated sapphire-and-silver embroidered ceremonial cloak with icy-cyan
 * Fresnel rim glow (0x9beeff), pointed frost-trimmed hood framing a pale
 * crystalline symbolic mask with luminous ice-blue eyes, 10-segment shimmering
 * frost-rune scarf, and a radiant crystalline Glacial Lance mounted on an
 * independent upperTorso aim pivot.
 */
export function buildFrostWardenRig(): CharacterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const robeCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getFrostWardenRobeTexture(),
    rimColor: 0x9beeff,
    rimStrength: 0.52,
    roughness: 0.62,
    waveAmplitude: 0.085,
    hemAtZeroV: true,
  });
  const cloakCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getFrostWardenRobeTexture(),
    rimColor: 0x9beeff,
    rimStrength: 0.58,
    roughness: 0.58,
    waveAmplitude: 0.06,
    hemAtZeroV: true,
  });

  const hoodMat = makeMat(0x184582, { roughness: 0.64, side: THREE.DoubleSide });
  const legMat = makeMat(0x121e33, { roughness: 0.78 });
  const frostSilverMat = makeMat(0xd6eeff, {
    emissive: 0x56a4d6,
    emissiveIntensity: 0.28,
    roughness: 0.24,
    metalness: 0.72,
  });
  const maskCrystalMat = makeMat(0xecf8ff, {
    emissive: 0x8be4ff,
    emissiveIntensity: 0.22,
    roughness: 0.24,
    metalness: 0.12,
  });
  const eyeIceMat = makeMat(0xe8ffff, {
    emissive: 0x6ce8ff,
    emissiveIntensity: 1.65,
    roughness: 0.1,
  });
  const lanceCrystalMat = makeMat(0xd4fbff, {
    emissive: 0x62e6ff,
    emissiveIntensity: 1.4,
    roughness: 0.12,
    metalness: 0.22,
  });
  const scarfMat = makeMat(0xffffff, {
    map: getFrostRuneScarfTexture(),
    emissive: 0x4cc4f0,
    emissiveIntensity: 0.4,
    roughness: 0.5,
    side: THREE.DoubleSide,
  });

  // Slender agile ice-skating legs & silver-rimmed boots beneath flared cloak
  const legGeo = new THREE.CapsuleGeometry(0.064, 0.34, 4, 8);
  const skateBladeGeo = new THREE.BoxGeometry(0.022, 0.032, 0.24);
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.12, 0.5, 0);
  const leftLeg = new THREE.Mesh(legGeo, legMat);
  leftLeg.position.y = -0.22;
  const leftBootTrim = new THREE.Mesh(
    new THREE.TorusGeometry(0.072, 0.015, 6, 12),
    frostSilverMat,
  );
  leftBootTrim.rotation.x = Math.PI / 2;
  leftBootTrim.position.y = -0.34;
  const leftBlade = new THREE.Mesh(skateBladeGeo, lanceCrystalMat);
  leftBlade.position.set(0, -0.46, 0.03);
  leftLegPivot.add(leftLeg, leftBootTrim, leftBlade);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.12, 0.5, 0);
  const rightLeg = new THREE.Mesh(legGeo, legMat);
  rightLeg.position.y = -0.22;
  const rightBootTrim = leftBootTrim.clone();
  const rightBlade = leftBlade.clone();
  rightLegPivot.add(rightLeg, rightBootTrim, rightBlade);
  bodyPivot.add(leftLegPivot, rightLegPivot);

  // Flared sapphire-and-silver embroidered lower robe (bottom-to-top LatheGeometry)
  const skirtPts = [
    new THREE.Vector2(0.56, 0.16),
    new THREE.Vector2(0.46, 0.42),
    new THREE.Vector2(0.32, 0.72),
    new THREE.Vector2(0.22, 0.96),
  ];
  const skirt = new THREE.Mesh(
    new THREE.LatheGeometry(skirtPts, 22),
    robeCloth.material,
  );
  bodyPivot.add(skirt);

  // Frost-silver waist sash + glowing diamond clasp
  const sash = new THREE.Mesh(
    new THREE.TorusGeometry(0.23, 0.036, 8, 22),
    frostSilverMat,
  );
  sash.rotation.x = Math.PI / 2;
  sash.position.y = 0.96;
  const sashGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.055, 0),
    lanceCrystalMat,
  );
  sashGem.scale.set(0.75, 1.2, 0.45);
  sashGem.position.set(0, 0.96, 0.24);
  bodyPivot.add(sash, sashGem);

  // Independent Upper-Body Aim Pivot (twists cleanly toward locked enemies while gliding)
  const upperTorso = new THREE.Group();
  upperTorso.position.set(0, 0.96, 0);
  bodyPivot.add(upperTorso);

  // Draped sapphire-silver shoulder mantle
  const mantlePts = [
    new THREE.Vector2(0.45, 0.04),
    new THREE.Vector2(0.38, 0.22),
    new THREE.Vector2(0.27, 0.42),
    new THREE.Vector2(0.16, 0.52),
  ];
  const mantle = new THREE.Mesh(
    new THREE.LatheGeometry(mantlePts, 20),
    cloakCloth.material,
  );
  upperTorso.add(mantle);

  // Frost-silver collar ring
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.175, 0.028, 8, 20),
    frostSilverMat,
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.52;
  upperTorso.add(collar);

  // Pointed frost-trimmed hood + pale crystalline symbolic mask
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.68, 0.01);
  upperTorso.add(headGroup);

  const hoodCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 16, 14),
    hoodMat,
  );
  hoodCrown.scale.set(0.96, 1.08, 1.05);
  hoodCrown.position.set(0, 0.02, -0.02);
  headGroup.add(hoodCrown);

  // Swept pointed hood tail curving backward
  const hoodTipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.15, -0.06),
    new THREE.Vector3(0, 0.27, -0.22),
    new THREE.Vector3(0, 0.19, -0.4),
  ]);
  const hoodTip = new THREE.Mesh(
    new THREE.TubeGeometry(hoodTipCurve, 8, 0.09, 8, false),
    hoodMat,
  );
  headGroup.add(hoodTip);

  // Shimmering frost-silver trim rim around hood opening
  const hoodRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.206, 0.022, 8, 22),
    frostSilverMat,
  );
  hoodRim.scale.set(0.88, 1.13, 1);
  hoodRim.position.set(0, 0.01, 0.12);
  headGroup.add(hoodRim);

  // Small crystal peak accent atop hood brow
  const hoodPeak = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.055, 0),
    lanceCrystalMat,
  );
  hoodPeak.scale.set(0.55, 1.45, 0.55);
  hoodPeak.position.set(0, 0.24, 0.1);
  headGroup.add(hoodPeak);

  const mask = buildFrostSymbolicMask(
    maskCrystalMat,
    frostSilverMat,
    eyeIceMat,
    0.96,
  );
  mask.position.set(0, 0.01, 0.14);
  headGroup.add(mask);

  // Left arm (skater poise / counterbalance)
  const armSleeveGeo = new THREE.CapsuleGeometry(0.064, 0.34, 4, 8);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.25, 0.36, 0.04);
  const leftSleeve = new THREE.Mesh(armSleeveGeo, hoodMat);
  leftSleeve.rotation.x = Math.PI * 0.42;
  leftSleeve.rotation.z = 0.22;
  leftSleeve.position.set(-0.04, -0.06, 0.18);
  const leftCuff = new THREE.Mesh(
    new THREE.TorusGeometry(0.068, 0.015, 6, 12),
    frostSilverMat,
  );
  leftCuff.position.set(-0.08, -0.1, 0.34);
  leftArm.add(leftSleeve, leftCuff);
  upperTorso.add(leftArm);

  // Right arm holding the radiant crystalline Glacial Lance aimed forward (+Z)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.27, 0.36, 0.06);
  const rightSleeve = new THREE.Mesh(armSleeveGeo, hoodMat);
  rightSleeve.rotation.x = Math.PI / 2;
  rightSleeve.position.set(-0.02, -0.02, 0.2);
  const rightCuff = new THREE.Mesh(
    new THREE.TorusGeometry(0.068, 0.015, 6, 12),
    frostSilverMat,
  );
  rightCuff.position.set(-0.02, -0.02, 0.38);
  rightArm.add(rightSleeve, rightCuff);

  // Radiant Crystalline Glacial Lance
  const lanceGroup = new THREE.Group();
  lanceGroup.position.set(-0.02, -0.02, 0.36);

  const lanceShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.032, 1.55, 8),
    frostSilverMat,
  );
  lanceShaft.rotation.x = Math.PI / 2;
  lanceShaft.position.set(0, 0, 0.18);

  const buttCap = new THREE.Mesh(
    new THREE.ConeGeometry(0.038, 0.16, 6),
    lanceCrystalMat,
  );
  buttCap.rotation.x = -Math.PI / 2;
  buttCap.position.set(0, 0, -0.66);

  // Ornate crystalline guard ring & flanking frost shards
  const guardRing = new THREE.Group();
  guardRing.position.set(0, 0, 0.72);
  const guardTorus = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.018, 6, 12),
    frostSilverMat,
  );
  guardRing.add(guardTorus);

  const guardShardGeo = new THREE.OctahedronGeometry(0.045, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const shard = new THREE.Mesh(guardShardGeo, lanceCrystalMat);
    shard.scale.set(0.55, 0.55, 1.6);
    shard.position.set(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.04);
    guardRing.add(shard);
  }

  // Elongated faceted crystalline spearhead
  const lanceBlade = new THREE.Mesh(
    new THREE.ConeGeometry(0.088, 0.88, 6),
    lanceCrystalMat,
  );
  lanceBlade.rotation.x = Math.PI / 2;
  lanceBlade.position.set(0, 0, 1.24);

  const lanceCoreFacet = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.085, 0),
    eyeIceMat,
  );
  lanceCoreFacet.scale.set(0.7, 0.7, 2.2);
  lanceCoreFacet.position.set(0, 0, 0.88);

  const lanceGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x8ef2ff,
      transparent: true,
      opacity: 0.74,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  lanceGlow.position.set(0, 0, 1.18);
  lanceGlow.scale.set(1.15, 1.15, 1);

  lanceGroup.add(
    lanceShaft,
    buttCap,
    guardRing,
    lanceBlade,
    lanceCoreFacet,
    lanceGlow,
  );
  rightArm.add(lanceGroup);
  upperTorso.add(rightArm);

  // Signature 10-segment shimmering frost-rune scarf
  const scarfRoot = new THREE.Group();
  scarfRoot.position.set(0, 0.44, -0.2);
  upperTorso.add(scarfRoot);

  const scarfSegments: THREE.Group[] = [];
  let parentNode: THREE.Object3D = scarfRoot;
  const segCount = 10;
  const segLen = 0.2;
  for (let i = 0; i < segCount; i++) {
    const segPivot = new THREE.Group();
    if (i > 0) segPivot.position.set(0, -0.015, -segLen);
    const width = 0.28 * (1 - i * 0.042);
    const segGeo = new THREE.PlaneGeometry(width, segLen * 1.15);
    const uvAttr = segGeo.attributes.uv;
    const v0 = i / segCount;
    const v1 = (i + 1) / segCount;
    uvAttr.setXY(0, 0, 1 - v0);
    uvAttr.setXY(1, 1, 1 - v0);
    uvAttr.setXY(2, 0, 1 - v1);
    uvAttr.setXY(3, 1, 1 - v1);
    uvAttr.needsUpdate = true;

    const segMesh = new THREE.Mesh(segGeo, scarfMat);
    segMesh.rotation.x = Math.PI / 2;
    segMesh.position.set(0, 0, -segLen * 0.5);
    segPivot.add(segMesh);
    parentNode.add(segPivot);
    scarfSegments.push(segPivot);
    parentNode = segPivot;
  }

  addContactShadow(root, 0.72);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);

  let phase = 0;
  let scarfPhase = 0;
  let aimYawOffset = 0;
  let thrustAnim = 0;

  return {
    root,
    setAimYawOffset(deltaYaw: number) {
      aimYawOffset = THREE.MathUtils.clamp(deltaYaw, -1.65, 1.65);
    },
    triggerAttack() {
      thrustAnim = 1.0;
    },
    updateAnim(moveSpeed, dt, attackPulse = 0) {
      const speedNorm = Math.min(1, moveSpeed / 6.5);
      phase += dt * (2.6 + moveSpeed * 1.15);
      scarfPhase += dt * (4.4 + moveSpeed * 1.3);
      thrustAnim = Math.max(0, thrustAnim - dt * 5.0);
      const firePulse = Math.max(attackPulse, thrustAnim);

      // Update vertex-animated sapphire-silver cloth
      robeCloth.update(dt, 0.28 + speedNorm * 1.0);
      cloakCloth.update(dt, 0.22 + speedNorm * 0.9);

      // Smooth skating glide stride + slight carve lean
      const skateGlide = Math.sin(phase) * 0.56 * speedNorm;
      leftLegPivot.rotation.x = skateGlide;
      rightLegPivot.rotation.x = -skateGlide;
      bodyPivot.rotation.z = -Math.sin(phase) * 0.08 * speedNorm;
      bodyPivot.rotation.x = 0.06 * speedNorm;
      bodyPivot.position.y =
        Math.abs(Math.sin(phase)) * 0.055 * speedNorm +
        Math.sin(scarfPhase * 0.55) * 0.025 * (1 - speedNorm);

      // Independent upper-body aim twist toward locked enemy
      upperTorso.rotation.y +=
        (aimYawOffset - upperTorso.rotation.y) * Math.min(1, dt * 18);

      // Glacial Lance crystalline thrust & energy flare
      rightArm.position.z = 0.06 + firePulse * 0.34;
      leftArm.position.z = 0.04 - firePulse * 0.14;
      guardRing.rotation.z += dt * (2.2 + firePulse * 10.5);
      lanceGroup.scale.setScalar(1 + firePulse * 0.12);
      lanceGlow.material.opacity = 0.62 + firePulse * 0.36;
      lanceGlow.scale.setScalar(1.15 + firePulse * 0.52);

      // Flowing 10-segment frost-rune scarf wave physics
      for (let i = 0; i < scarfSegments.length; i++) {
        const seg = scarfSegments[i];
        const lift = i === 0 ? 0.16 + speedNorm * 0.34 : 0.02 + speedNorm * 0.04;
        seg.rotation.x =
          lift + Math.sin(scarfPhase - i * 0.52) * (0.09 + speedNorm * 0.12);
        seg.rotation.y =
          Math.cos(scarfPhase * 0.85 - i * 0.48) * (0.08 + speedNorm * 0.14) -
          (i === 0 ? upperTorso.rotation.y * 0.25 : 0);
      }
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x7ce8ff);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/* ============================================================================
 * FROZEN TUNDRA ENEMIES (7 DISTINCT OPTION-B JOURNEY ARCTIC FOES)
 * ========================================================================== */

/**
 * 1. RAIDER -> FROST-WRAITH
 * Elongated tattered ice-white & glacier-blue billowing cloak (alpha cutout hem),
 * dark hood void, stark glowing pale-cyan eyes, and reaching frost-mist sleeves.
 */
function buildFrostWraithRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const wraithCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getFrostWraithCloakTexture(),
    alphaMap: getFrostWraithAlphaTexture(),
    alphaTest: 0.44,
    rimColor: 0xbaf5ff,
    rimStrength: 0.65,
    roughness: 0.68,
    waveAmplitude: 0.15,
    hemAtZeroV: true,
  });
  const hoodMat = makeMat(0xc5ebfc, {
    emissive: 0x3b7aa8,
    emissiveIntensity: 0.2,
    roughness: 0.64,
    side: THREE.DoubleSide,
  });
  const hoodTrimMat = makeMat(0xe8f9ff, {
    emissive: 0x70d8ff,
    emissiveIntensity: 0.45,
    roughness: 0.3,
    metalness: 0.35,
  });
  const voidMat = makeMat(0x071224, { roughness: 0.98 });
  const eyeMat = makeMat(0xf0ffff, {
    emissive: 0x7cf5ff,
    emissiveIntensity: 1.9,
    roughness: 0.1,
  });
  const clawMat = makeMat(0x5292bf, {
    emissive: 0x3278a8,
    emissiveIntensity: 0.4,
    roughness: 0.35,
  });
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xaef4ff,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Flowing tattered ice-white & glacier-blue full-length cloak
  const cloakPts = [
    new THREE.Vector2(0.62, 0.1),
    new THREE.Vector2(0.5, 0.46),
    new THREE.Vector2(0.36, 0.92),
    new THREE.Vector2(0.24, 1.32),
    new THREE.Vector2(0.14, 1.46),
  ];
  const cloak = new THREE.Mesh(
    new THREE.LatheGeometry(cloakPts, 22),
    wraithCloth.material,
  );
  body.add(cloak);

  // Pointed frosted hood with dark void cavity & stark glowing pale-cyan eyes
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0.04);
  body.add(headGroup);

  const hoodSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.25, 16, 14),
    hoodMat,
  );
  hoodSphere.scale.set(0.95, 1.15, 1.12);
  headGroup.add(hoodSphere);

  const cowlTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.46, 10),
    hoodMat,
  );
  cowlTip.position.set(0, 0.25, -0.14);
  cowlTip.rotation.x = -0.78;
  headGroup.add(cowlTip);

  const hoodRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.018, 6, 18),
    hoodTrimMat,
  );
  hoodRim.scale.set(0.9, 1.12, 1);
  hoodRim.position.set(0, -0.01, 0.13);
  headGroup.add(hoodRim);

  const faceVoid = new THREE.Mesh(
    new THREE.SphereGeometry(0.175, 12, 10),
    voidMat,
  );
  faceVoid.scale.set(0.86, 1.05, 0.62);
  faceVoid.position.set(0, -0.02, 0.13);
  headGroup.add(faceVoid);

  const eyeGeo = new THREE.SphereGeometry(0.029, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.058, 0.01, 0.236);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.058;
  headGroup.add(eyeL, eyeR);

  // Reaching frost-mist sleeves & icy claw hands
  const sleeveGeo = new THREE.ConeGeometry(0.15, 0.58, 10, 1, true);
  const mistGeo = new THREE.PlaneGeometry(0.2, 0.52);

  const armL = new THREE.Group();
  armL.position.set(-0.28, 1.24, 0.08);
  const sleeveL = new THREE.Mesh(sleeveGeo, hoodMat);
  sleeveL.rotation.x = Math.PI * 0.62;
  sleeveL.position.set(-0.04, -0.06, 0.22);
  const handL = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.2, 6), clawMat);
  handL.rotation.x = Math.PI * 0.5;
  handL.position.set(-0.05, -0.12, 0.49);
  const mistL = new THREE.Mesh(mistGeo, mistMat);
  mistL.position.set(-0.05, -0.28, 0.28);
  mistL.rotation.y = Math.PI / 2;
  mistL.userData.noShadow = true;
  armL.add(sleeveL, handL, mistL);

  const armR = new THREE.Group();
  armR.position.set(0.28, 1.24, 0.08);
  const sleeveR = new THREE.Mesh(sleeveGeo, hoodMat);
  sleeveR.rotation.x = Math.PI * 0.62;
  sleeveR.position.set(0.04, -0.06, 0.22);
  const handR = handL.clone();
  handR.position.x = 0.05;
  const mistR = mistL.clone();
  mistR.position.x = 0.05;
  mistR.userData.noShadow = true;
  armR.add(sleeveR, handR, mistR);
  body.add(armL, armR);

  addContactShadow(root, 0.68);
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
      const speedNorm = Math.min(1, moveSpeed / 3.8);
      phase += dt * (3.2 + moveSpeed * 1.4);
      lungeAnim = Math.max(0, lungeAnim - dt * 3.8);
      wraithCloth.update(dt, 0.38 + speedNorm * 1.05);

      body.position.y = 0.09 + Math.sin(phase * 0.9) * 0.085;
      body.rotation.x = 0.12 + speedNorm * 0.14 + lungeAnim * 0.18;
      armL.rotation.x = Math.sin(phase) * 0.28 - lungeAnim * 0.45;
      armR.rotation.x = -Math.sin(phase) * 0.28 - lungeAnim * 0.45;
      mistL.rotation.z = Math.sin(phase * 1.2) * 0.18;
      mistR.rotation.z = -Math.sin(phase * 1.2) * 0.18;
      headGroup.rotation.z = Math.sin(phase * 0.6) * 0.06;
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x8beeff);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 2. JACKAL -> DIRE ICE-WOLF SPIRIT
 * Sleek frost-white & deep-indigo spirit wolf with Anubis-style pointed ears,
 * glowing cyan crystalline spine ridges, icy golden-blue eyes, and trailing frost wisps.
 */
function buildDireIceWolfRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const indigoCoatMat = makeMat(0x273b66, {
    roughness: 0.5,
    metalness: 0.18,
    emissive: 0x15284c,
    emissiveIntensity: 0.26,
  });
  const frostFurMat = makeMat(0xdcf5ff, {
    roughness: 0.44,
    metalness: 0.1,
    emissive: 0x62b4e8,
    emissiveIntensity: 0.2,
  });
  const crystalSpineMat = makeMat(0xbefaff, {
    emissive: 0x4ae0ff,
    emissiveIntensity: 1.18,
    roughness: 0.14,
    metalness: 0.22,
  });
  const eyeGoldBlueMat = makeMat(0xfff4c8, {
    emissive: 0x8ee6ff,
    emissiveIntensity: 1.5,
    roughness: 0.12,
  });
  const wispMat = new THREE.MeshBasicMaterial({
    color: 0x9ef4ff,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Sleek contoured spirit-wolf torso
  const torsoPts = [
    new THREE.Vector2(0.01, -0.54),
    new THREE.Vector2(0.16, -0.45),
    new THREE.Vector2(0.21, -0.22),
    new THREE.Vector2(0.16, 0.04),
    new THREE.Vector2(0.25, 0.3),
    new THREE.Vector2(0.2, 0.49),
    new THREE.Vector2(0.01, 0.56),
  ];
  const torso = new THREE.Mesh(
    new THREE.LatheGeometry(torsoPts, 14),
    indigoCoatMat,
  );
  torso.rotation.x = Math.PI / 2;
  torso.position.y = 0.64;
  body.add(torso);

  // Frost-white spirit mane ruff enveloping chest & shoulders
  const ruffCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.25, 12, 10),
    frostFurMat,
  );
  ruffCore.scale.set(1.02, 0.96, 1.12);
  ruffCore.position.set(0, 0.72, 0.32);
  body.add(ruffCore);

  const tuftGeo = new THREE.ConeGeometry(0.085, 0.28, 6);
  const tuftL = new THREE.Mesh(tuftGeo, frostFurMat);
  tuftL.position.set(-0.2, 0.72, 0.2);
  tuftL.rotation.set(-Math.PI * 0.44, 0, 0.36);
  const tuftR = tuftL.clone();
  tuftR.position.x = 0.2;
  tuftR.rotation.z = -0.36;
  body.add(tuftL, tuftR);

  // Glowing cyan crystalline spine ridges running along the back
  for (let i = 0; i < 5; i++) {
    const ridgeScale = 1 - i * 0.11;
    const ridge = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.095 * ridgeScale, 0),
      crystalSpineMat,
    );
    ridge.scale.set(0.45, 1.55, 1.05);
    ridge.rotation.x = -0.38;
    ridge.position.set(0, 0.85 - i * 0.02, 0.3 - i * 0.17);
    body.add(ridge);
  }

  // Arched wolf neck + sculpted frost-white/indigo head
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.16, 0.35, 10),
    frostFurMat,
  );
  neck.position.set(0, 0.84, 0.42);
  neck.rotation.x = 0.48;
  body.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.96, 0.54);
  body.add(headPivot);

  const cranium = new THREE.Mesh(
    new THREE.SphereGeometry(0.155, 12, 10),
    indigoCoatMat,
  );
  cranium.scale.set(0.88, 0.88, 1.18);
  const snout = new THREE.Mesh(
    new THREE.ConeGeometry(0.088, 0.33, 8),
    frostFurMat,
  );
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.02, 0.24);
  headPivot.add(cranium, snout);

  // Tall pointed Anubis-style ears with glowing crystal inner ridge
  const earGeo = new THREE.ConeGeometry(0.056, 0.32, 6);
  const earInnerGeo = new THREE.ConeGeometry(0.028, 0.22, 5);

  const earL = new THREE.Mesh(earGeo, indigoCoatMat);
  earL.position.set(-0.082, 0.23, -0.02);
  earL.rotation.z = 0.16;
  const earInnerL = new THREE.Mesh(earInnerGeo, crystalSpineMat);
  earInnerL.position.set(-0.08, 0.21, 0.02);
  earInnerL.rotation.z = 0.16;

  const earR = earL.clone();
  earR.position.x = 0.082;
  earR.rotation.z = -0.16;
  const earInnerR = earInnerL.clone();
  earInnerR.position.x = 0.08;
  earInnerR.rotation.z = -0.16;
  headPivot.add(earL, earInnerL, earR, earInnerR);

  // Icy golden-blue spirit eyes
  const eyeGeo = new THREE.SphereGeometry(0.033, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, eyeGoldBlueMat);
  eyeL.position.set(-0.068, 0.032, 0.132);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.068;
  headPivot.add(eyeL, eyeR);

  // 4 slender athletic legs with cyan crystal ankle cuffs
  const legGeo = new THREE.CapsuleGeometry(0.045, 0.44, 4, 8);
  const cuffGeo = new THREE.TorusGeometry(0.052, 0.014, 6, 12);
  const legs: THREE.Group[] = [];
  const legCoords: Array<[number, number]> = [
    [-0.145, 0.31],
    [0.145, 0.31],
    [-0.135, -0.34],
    [0.135, -0.34],
  ];
  for (const [lx, lz] of legCoords) {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.56, lz);
    const legMesh = new THREE.Mesh(legGeo, indigoCoatMat);
    legMesh.position.y = -0.24;
    const cuff = new THREE.Mesh(cuffGeo, crystalSpineMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.42;
    legPivot.add(legMesh, cuff);
    body.add(legPivot);
    legs.push(legPivot);
  }

  // Sweeping frost-white spirit plume tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.66, -0.49);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.14, -0.25),
    new THREE.Vector3(0, 0.28, -0.5),
  ]);
  const tailMesh = new THREE.Mesh(
    new THREE.TubeGeometry(tailCurve, 10, 0.056, 8, false),
    frostFurMat,
  );
  const tailTip = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.068, 0),
    crystalSpineMat,
  );
  tailTip.scale.set(0.7, 0.7, 1.5);
  tailTip.position.set(0, 0.3, -0.55);
  tailPivot.add(tailMesh, tailTip);
  body.add(tailPivot);

  // Trailing frost wisps flanking the spirit wolf
  const wispGeo = new THREE.PlaneGeometry(0.15, 0.9);
  const wispL = new THREE.Mesh(wispGeo, wispMat);
  wispL.rotation.x = Math.PI / 2;
  wispL.position.set(-0.21, 0.69, -0.24);
  wispL.userData.noShadow = true;
  const wispR = wispL.clone();
  wispR.position.x = 0.21;
  wispR.userData.noShadow = true;
  body.add(wispL, wispR);

  const auraGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x7ee8ff,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  auraGlow.position.set(0, 0.74, 0.05);
  auraGlow.scale.set(1.55, 1.15, 1);
  body.add(auraGlow);

  addContactShadow(root, 0.64);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;
  let biteAnim = 0;

  return {
    root,
    triggerAttack() {
      biteAnim = 1.0;
    },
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
      wispL.rotation.z = Math.sin(phase * 1.1) * 0.24;
      wispR.rotation.z = -Math.sin(phase * 1.1) * 0.24;
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x7ce8ff);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 3. VIPER -> CRYO-WYRM
 * Multi-segmented translucent-blue ice serpent with ceremonial diamond
 * frost-crest hood and luminous icy eyes.
 */
function buildCryoWyrmRig(): CharacterRig {
  const root = new THREE.Group();
  const scaleTex = getCryoScaleTexture();

  const iceBodyMat = makeMat(0xdbf6ff, {
    map: scaleTex,
    roughness: 0.18,
    metalness: 0.16,
    emissive: 0x1c72a6,
    emissiveIntensity: 0.3,
    transparent: true,
    opacity: 0.86,
  });
  const frostCrestMat = makeMat(0xd6f9ff, {
    emissive: 0x56d8ff,
    emissiveIntensity: 0.92,
    roughness: 0.14,
    metalness: 0.38,
  });
  const iceEyeMat = makeMat(0xf4ffff, {
    emissive: 0x82f7ff,
    emissiveIntensity: 1.65,
    roughness: 0.1,
  });

  // 8 tapering translucent-blue ice serpent segments with crystalline dorsal shards
  const segments: THREE.Group[] = [];
  const radii = [0.22, 0.2, 0.18, 0.16, 0.135, 0.11, 0.085, 0.06];
  for (let i = 0; i < radii.length; i++) {
    const seg = new THREE.Group();
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(radii[i], 12, 10),
      iceBodyMat,
    );
    sphere.scale.set(1.0, 0.82, 1.32);
    seg.add(sphere);

    // Jagged crystalline frost-shard fin on dorsal segments
    if (i > 0 && i < 7) {
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(radii[i] * 0.46, 0),
        frostCrestMat,
      );
      shard.scale.set(0.45, 0.95, 1.35);
      shard.rotation.x = -0.35;
      shard.position.y = radii[i] * 0.84;
      seg.add(shard);
    }

    // Sharp icicle tail barb on final segment
    if (i === radii.length - 1) {
      const tailSpike = new THREE.Mesh(
        new THREE.ConeGeometry(0.055, 0.26, 6),
        frostCrestMat,
      );
      tailSpike.rotation.x = -Math.PI / 2;
      tailSpike.position.z = -0.14;
      seg.add(tailSpike);
    }

    seg.position.set(0, radii[i] * 0.85, 0.55 - i * 0.28);
    root.add(seg);
    segments.push(seg);
  }

  // Raised head pivot with ceremonial diamond frost-crest hood
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.56, 0.68);
  root.add(headPivot);

  // Geometric faceted diamond frost-crest hood
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(0, -0.3);
  hoodShape.lineTo(0.4, -0.02);
  hoodShape.lineTo(0.32, 0.26);
  hoodShape.lineTo(0, 0.44);
  hoodShape.lineTo(-0.32, 0.26);
  hoodShape.lineTo(-0.4, -0.02);
  hoodShape.closePath();

  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.022,
    bevelSegments: 2,
  });
  hoodGeo.center();
  const hood = new THREE.Mesh(hoodGeo, iceBodyMat);
  hood.rotation.x = -0.24;
  headPivot.add(hood);

  // Ceremonial glowing diamond frost-crest inlaid atop the hood
  const centerCrest = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.125, 0),
    frostCrestMat,
  );
  centerCrest.scale.set(0.75, 1.55, 0.38);
  centerCrest.position.set(0, 0.26, 0.06);

  const sideCrestGeo = new THREE.OctahedronGeometry(0.072, 0);
  const sideCrestL = new THREE.Mesh(sideCrestGeo, frostCrestMat);
  sideCrestL.scale.set(0.55, 1.4, 0.38);
  sideCrestL.position.set(-0.25, 0.14, 0.04);
  sideCrestL.rotation.z = 0.42;
  const sideCrestR = sideCrestL.clone();
  sideCrestR.position.x = 0.25;
  sideCrestR.rotation.z = -0.42;
  headPivot.add(centerCrest, sideCrestL, sideCrestR);

  // Sculpted icy serpent skull + luminous icy eyes
  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 12, 10),
    iceBodyMat,
  );
  skull.scale.set(0.95, 0.78, 1.28);
  skull.position.set(0, 0.04, 0.14);
  headPivot.add(skull);

  const eyeGeo = new THREE.SphereGeometry(0.038, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, iceEyeMat);
  eyeL.position.set(-0.09, 0.09, 0.25);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.09;
  headPivot.add(eyeL, eyeR);

  const cryoGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x70e8ff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  cryoGlow.position.set(0, 0.12, 0.05);
  cryoGlow.scale.set(1.25, 1.25, 1);
  headPivot.add(cryoGlow);

  addContactShadow(root, 0.7);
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
      phase += dt * (4.2 + moveSpeed * 1.85);
      strikeAnim = Math.max(0, strikeAnim - dt * 4.0);
      for (let i = 0; i < segments.length; i++) {
        segments[i].position.x = Math.sin(phase - i * 0.7) * (0.13 + i * 0.022);
      }
      headPivot.position.x = Math.sin(phase + 0.4) * 0.11;
      headPivot.position.y = 0.56 + Math.sin(phase * 1.4) * 0.06;
      headPivot.position.z = 0.68 + Math.sin(strikeAnim * Math.PI) * 0.28;
      headPivot.rotation.y = Math.cos(phase + 0.4) * 0.24;
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x6ce8ff);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 4. SCORPION -> PERMAFROST STALKER
 * Obsidian-and-glacier chitin carapace with glowing ice-crystal spine,
 * crescent frost pincers, 6 articulated legs, and arching glowing cryo-amber stinger orb.
 */
function buildPermafrostStalkerRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const chitinMat = makeMat(0xffffff, {
    map: getPermafrostChitinTexture(),
    roughness: 0.28,
    metalness: 0.34,
  });
  const frostTrimMat = makeMat(0xbbefff, {
    emissive: 0x45b4e8,
    emissiveIntensity: 0.52,
    roughness: 0.18,
    metalness: 0.5,
  });
  const iceCrystalMat = makeMat(0xd6fcff, {
    emissive: 0x58e2ff,
    emissiveIntensity: 1.12,
    roughness: 0.14,
    metalness: 0.22,
  });
  const cryoAmberMat = makeMat(0xffe290, {
    emissive: 0xff9834,
    emissiveIntensity: 1.25,
    roughness: 0.16,
  });

  // Sculpted obsidian-and-glacier chitin carapace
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
    chitinMat,
  );
  carapace.rotation.x = Math.PI / 2;
  carapace.scale.set(1.0, 1.0, 0.54);
  carapace.position.set(0, 0.46, 0);
  body.add(carapace);

  // Glowing jagged ice-crystal spine cluster along dorsal ridge
  const spineConfigs: Array<[number, number, number, number]> = [
    [0.14, 0.72, 0.24, 0.18],
    [0.18, 0.78, -0.02, -0.08],
    [0.13, 0.7, -0.28, -0.32],
  ];
  for (const [radius, sy, sz, tilt] of spineConfigs) {
    const shard = new THREE.Mesh(
      new THREE.OctahedronGeometry(radius, 0),
      iceCrystalMat,
    );
    shard.scale.set(0.56, 1.45, 0.92);
    shard.rotation.x = tilt;
    shard.position.set(0, sy, sz);
    body.add(shard);
  }

  // Fierce glowing cryo-amber eyes
  const eyeGeo = new THREE.SphereGeometry(0.048, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, cryoAmberMat);
  eyeL.position.set(-0.14, 0.55, 0.58);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.14;
  body.add(eyeL, eyeR);

  // 6 articulated legs (upper femur + glowing frost knee joint + lower crystal-tipped tibia)
  const femurGeo = new THREE.CapsuleGeometry(0.046, 0.34, 4, 7);
  const tibiaGeo = new THREE.ConeGeometry(0.048, 0.54, 7);
  const kneeGeo = new THREE.OctahedronGeometry(0.062, 0);
  const legs: THREE.Group[] = [];

  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const lp = new THREE.Group();
      lp.position.set(side * 0.45, 0.4, 0.28 - i * 0.3);

      const femur = new THREE.Mesh(femurGeo, chitinMat);
      femur.rotation.z = side * -1.18;
      femur.position.set(side * 0.2, 0.08, 0);

      const knee = new THREE.Mesh(kneeGeo, frostTrimMat);
      knee.position.set(side * 0.4, 0.15, 0);

      const tibia = new THREE.Mesh(tibiaGeo, chitinMat);
      tibia.rotation.z = side * -2.72;
      tibia.position.set(side * 0.5, -0.09, 0);

      lp.add(femur, knee, tibia);
      body.add(lp);
      legs.push(lp);
    }
  }

  // Twin sweeping crescent frost pincers
  const pincers: THREE.Group[] = [];
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.28, 0.04, 0.34),
    new THREE.Vector3(0.16, 0.06, 0.7),
  ]);
  const armGeo = new THREE.TubeGeometry(armCurve, 8, 0.078, 8, false);
  const clawGeo = new THREE.TorusGeometry(0.2, 0.046, 7, 14, Math.PI * 1.28);

  for (const side of [-1, 1]) {
    const pp = new THREE.Group();
    pp.position.set(side * 0.32, 0.46, 0.44);
    const arm = new THREE.Mesh(armGeo, chitinMat);
    if (side < 0) arm.scale.x = -1;
    const claw = new THREE.Mesh(clawGeo, frostTrimMat);
    claw.position.set(side * 0.14, 0.06, 0.78);
    claw.rotation.x = Math.PI / 2;
    claw.rotation.z = side > 0 ? -0.9 : Math.PI + 0.9;
    pp.add(arm, claw);
    body.add(pp);
    pincers.push(pp);
  }

  // Arching segmented permafrost tail + glowing cryo-amber stinger orb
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
      chitinMat,
    );
    seg.position.set(tx, ty, tz);
    tailPivot.add(seg);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.15 - idx * 0.014, 0.021, 6, 12),
      frostTrimMat,
    );
    ring.position.set(tx, ty, tz);
    tailPivot.add(ring);
  });

  // Glowing faceted cryo-amber stinger orb + frost barb
  const stingerOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 1),
    cryoAmberMat,
  );
  stingerOrb.position.set(0, 1.14, 0.52);
  tailPivot.add(stingerOrb);

  const stingerBarb = new THREE.Mesh(
    new THREE.ConeGeometry(0.052, 0.28, 6),
    iceCrystalMat,
  );
  stingerBarb.rotation.x = Math.PI * 0.62;
  stingerBarb.position.set(0, 1.02, 0.7);
  tailPivot.add(stingerBarb);

  const stingerGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xffb04c,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  stingerGlow.position.set(0, 1.14, 0.52);
  stingerGlow.scale.set(1.18, 1.18, 1);
  tailPivot.add(stingerGlow);

  addContactShadow(root, 0.96);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;
  let stingAnim = 0;

  return {
    root,
    triggerAttack() {
      stingAnim = 1.0;
    },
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
      tailPivot.rotation.x =
        Math.sin(phase * 0.75) * 0.14 + Math.sin(stingAnim * Math.PI) * 0.52;
      stingerGlow.scale.setScalar(1.18 + stingAnim * 0.45);
      body.position.y = Math.abs(Math.sin(phase)) * 0.05 * stride;
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x6ce8ff);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 5. JUGGERNAUT -> GLACIAL SENTINEL
 * Imposing tall robed frost-temple guardian with geometric silver-ice mask,
 * glowing cyan visor slit, monumental embossed Glacier Tower Shield, and
 * crystalline war-scepter (triggerAttack() bash animation).
 */
function buildGlacialSentinelRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const armorTex = getGlacialArmorTexture();
  const cloakCloth = createJourneyClothMaterial({
    color: 0x203a5a,
    rimColor: 0x9beeff,
    rimStrength: 0.5,
    roughness: 0.72,
    waveAmplitude: 0.085,
    hemAtZeroV: true,
  });
  const armorMat = makeMat(0xffffff, {
    map: armorTex,
    roughness: 0.28,
    metalness: 0.62,
  });
  const silverIceMat = makeMat(0xdcf0ff, {
    emissive: 0x4c92c4,
    emissiveIntensity: 0.3,
    roughness: 0.22,
    metalness: 0.72,
  });
  const crystalMat = makeMat(0xc8f9ff, {
    emissive: 0x52dcff,
    emissiveIntensity: 1.15,
    roughness: 0.14,
    metalness: 0.22,
  });
  const visorGlowMat = makeMat(0xecffff, {
    emissive: 0x4cf0ff,
    emissiveIntensity: 1.65,
    roughness: 0.1,
  });

  // Heavy monumental robed lower silhouette
  const robePts = [
    new THREE.Vector2(0.76, 0.08),
    new THREE.Vector2(0.68, 0.55),
    new THREE.Vector2(0.56, 1.15),
    new THREE.Vector2(0.46, 1.56),
  ];
  const robe = new THREE.Mesh(
    new THREE.LatheGeometry(robePts, 20),
    cloakCloth.material,
  );
  body.add(robe);

  // Sculpted glacial-steel chest armor & broad frosted pauldrons
  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.49, 0.42, 0.74, 8),
    armorMat,
  );
  chest.position.y = 1.42;
  body.add(chest);

  const pauldronGeo = new THREE.SphereGeometry(0.32, 10, 8);
  const pauldronRidgeGeo = new THREE.OctahedronGeometry(0.14, 0);

  const pauldronL = new THREE.Mesh(pauldronGeo, silverIceMat);
  pauldronL.scale.set(1.16, 0.72, 1.05);
  pauldronL.position.set(-0.58, 1.72, 0);
  const ridgeL = new THREE.Mesh(pauldronRidgeGeo, crystalMat);
  ridgeL.scale.set(0.55, 1.4, 0.8);
  ridgeL.position.set(-0.62, 1.98, 0);
  ridgeL.rotation.z = 0.25;

  const pauldronR = pauldronL.clone();
  pauldronR.position.x = 0.58;
  const ridgeR = ridgeL.clone();
  ridgeR.position.x = 0.62;
  ridgeR.rotation.z = -0.25;
  body.add(pauldronL, ridgeL, pauldronR, ridgeR);

  // Tall geometric silver-ice mask + glowing cyan visor slit + ice crest
  const head = new THREE.Group();
  head.position.set(0, 2.04, 0.04);
  body.add(head);

  const helm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.46, 6),
    armorMat,
  );
  const maskPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, 0.42, 0.12),
    silverIceMat,
  );
  maskPlate.position.set(0, -0.01, 0.22);
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.27, 0.056, 0.06),
    visorGlowMat,
  );
  visor.position.set(0, 0.04, 0.275);
  const crown = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    crystalMat,
  );
  crown.scale.set(0.42, 1.75, 1.0);
  crown.position.set(0, 0.36, 0);
  head.add(helm, maskPlate, visor, crown);

  // Left arm: Monumental Embossed Glacier Tower Shield
  const shieldArm = new THREE.Group();
  shieldArm.position.set(-0.64, 1.44, 0.26);

  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(0, 0.94);
  shieldShape.lineTo(0.48, 0.72);
  shieldShape.lineTo(0.46, -0.56);
  shieldShape.lineTo(0, -0.92);
  shieldShape.lineTo(-0.46, -0.56);
  shieldShape.lineTo(-0.48, 0.72);
  shieldShape.closePath();

  const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.032,
    bevelSegments: 2,
  });
  shieldGeo.center();
  const shieldMesh = new THREE.Mesh(shieldGeo, armorMat);
  shieldMesh.rotation.y = 0.28;
  shieldMesh.position.set(-0.08, -0.18, 0.36);

  // Embossed crystalline core diamond inlaid in the tower shield
  const shieldCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    visorGlowMat,
  );
  shieldCore.scale.set(0.8, 1.4, 0.38);
  shieldCore.position.set(-0.04, -0.14, 0.47);
  shieldArm.add(shieldMesh, shieldCore);
  body.add(shieldArm);

  // Right arm: Crystalline War-Scepter
  const scepterArm = new THREE.Group();
  scepterArm.position.set(0.64, 1.5, 0.14);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.058, 1.62, 8),
    silverIceMat,
  );
  shaft.rotation.x = Math.PI * 0.42;
  shaft.position.set(0, -0.18, 0.44);

  const crystalHead = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.25, 0),
    crystalMat,
  );
  crystalHead.scale.set(0.95, 1.25, 0.95);
  crystalHead.position.set(0, -0.02, 1.15);

  const headRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.29, 0.032, 8, 16),
    visorGlowMat,
  );
  headRing.position.set(0, -0.02, 1.15);
  scepterArm.add(shaft, crystalHead, headRing);
  body.add(scepterArm);

  addContactShadow(root, 1.05);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;
  let bashAnim = 0;

  return {
    root,
    triggerAttack() {
      bashAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 2.6);
      phase += dt * (2.6 + moveSpeed * 1.3);
      bashAnim = Math.max(0, bashAnim - dt * 2.8);
      cloakCloth.update(dt, 0.25 + speedNorm * 0.78);

      body.position.y = Math.abs(Math.sin(phase)) * 0.06 * speedNorm;
      body.rotation.z = Math.sin(phase) * 0.045 * speedNorm;
      shieldArm.position.z = 0.26 + bashAnim * 0.46;
      shieldArm.rotation.y = -bashAnim * 0.22;
      scepterArm.rotation.x = -0.25 + Math.sin(phase) * 0.22 - bashAnim * 0.8;
      headRing.rotation.z += dt * (1.8 + bashAnim * 6.0);
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x7ce8ff);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 6. ACOLYTE -> AURORA SEER
 * Levitating midnight-teal & silver-gold mystic with horned crystal mask,
 * spinning emerald-cyan calligraphic aurora halo (getJourneyRuneHaloTexture),
 * and glowing Frost Staff (triggerAttack() cast animation).
 */
function buildAuroraSeerRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const robeCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getAuroraMysticRobeTexture(),
    rimColor: 0x5effd2,
    rimStrength: 0.62,
    roughness: 0.62,
    waveAmplitude: 0.115,
    hemAtZeroV: true,
  });
  const silverGoldMat = makeMat(0xe8e0ac, {
    emissive: 0x628c78,
    emissiveIntensity: 0.34,
    roughness: 0.24,
    metalness: 0.68,
  });
  const crystalMaskMat = makeMat(0xeafaff, {
    emissive: 0x6cd8e8,
    emissiveIntensity: 0.22,
    roughness: 0.24,
  });
  const auroraGlowMat = makeMat(0xc4fff2, {
    emissive: 0x3ef5c8,
    emissiveIntensity: 1.55,
    roughness: 0.12,
  });

  // Elongated levitating midnight-teal & silver-gold ceremonial robe
  const robePts = [
    new THREE.Vector2(0.54, 0.22),
    new THREE.Vector2(0.42, 0.64),
    new THREE.Vector2(0.28, 1.12),
    new THREE.Vector2(0.22, 1.46),
    new THREE.Vector2(0.14, 1.58),
  ];
  const robe = new THREE.Mesh(
    new THREE.LatheGeometry(robePts, 20),
    robeCloth.material,
  );
  body.add(robe);

  // Sweeping silver-gold collar
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.038, 8, 20),
    silverGoldMat,
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.5;
  body.add(collar);

  // Horned crystal mask head
  const head = new THREE.Group();
  head.position.set(0, 1.72, 0.02);
  body.add(head);

  const hood = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 14, 12),
    makeMat(0x0f3648, { roughness: 0.68 }),
  );
  hood.scale.set(0.92, 1.1, 1.0);
  head.add(hood);

  const mask = buildFrostSymbolicMask(
    crystalMaskMat,
    silverGoldMat,
    auroraGlowMat,
    0.92,
  );
  mask.position.set(0, -0.01, 0.12);
  head.add(mask);

  // Twin sweeping crystalline aurora horns
  const hornCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.14, 0.12, 0),
    new THREE.Vector3(0.3, 0.3, -0.02),
    new THREE.Vector3(0.2, 0.54, 0.04),
  ]);
  const hornGeo = new THREE.TubeGeometry(hornCurve, 10, 0.028, 6, false);
  const hornR = new THREE.Mesh(hornGeo, crystalMaskMat);
  const hornTipR = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.042, 0),
    auroraGlowMat,
  );
  hornTipR.position.set(0.2, 0.55, 0.04);

  const hornL = hornR.clone();
  hornL.scale.x = -1;
  const hornTipL = hornTipR.clone();
  hornTipL.position.x = -0.2;
  head.add(hornR, hornTipR, hornL, hornTipL);

  // Spinning emerald-cyan calligraphic aurora halo behind shoulders
  const haloMat = new THREE.MeshBasicMaterial({
    map: getJourneyRuneHaloTexture(),
    color: 0x4ef7cc,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const auroraHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(1.52, 1.52),
    haloMat,
  );
  auroraHalo.position.set(0, 1.62, -0.26);
  auroraHalo.userData.noShadow = true;
  body.add(auroraHalo);

  // Glowing Frost Staff with hovering faceted aurora-crystal core
  const staffArm = new THREE.Group();
  staffArm.position.set(0.38, 1.3, 0.18);

  const staff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.036, 2.08, 8),
    silverGoldMat,
  );
  staff.position.y = -0.1;

  // Twin crystal cradle prongs flanking the floating orb
  const prongCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.86, 0),
    new THREE.Vector3(0.16, 1.0, 0),
    new THREE.Vector3(0.09, 1.18, 0),
  ]);
  const prongGeo = new THREE.TubeGeometry(prongCurve, 8, 0.022, 6, false);
  const prongR = new THREE.Mesh(prongGeo, silverGoldMat);
  const prongL = prongR.clone();
  prongL.scale.x = -1;

  const orb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.125, 0),
    auroraGlowMat,
  );
  orb.position.y = 1.05;

  const orbRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.02, 6, 18),
    auroraGlowMat,
  );
  orbRing.position.y = 1.05;
  orbRing.rotation.x = Math.PI * 0.35;

  const orbGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x52ffd4,
      transparent: true,
      opacity: 0.76,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  orbGlow.position.y = 1.05;
  orbGlow.scale.set(0.98, 0.98, 1);

  staffArm.add(staff, prongR, prongL, orb, orbRing, orbGlow);
  body.add(staffArm);

  addContactShadow(root, 0.68);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;
  let castAnim = 0;

  return {
    root,
    triggerAttack() {
      castAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      const speedNorm = Math.min(1, moveSpeed / 3.0);
      phase += dt * 3.2;
      castAnim = Math.max(0, castAnim - dt * 3.0);
      robeCloth.update(dt, 0.36 + speedNorm * 0.72);

      body.position.y = 0.14 + Math.sin(phase) * 0.12;
      auroraHalo.rotation.z += dt * (1.0 + castAnim * 2.2);
      orb.rotation.y += dt * 3.6;
      orbRing.rotation.y -= dt * 2.8;
      staffArm.rotation.x = -0.15 - castAnim * 0.58;
      orbGlow.scale.setScalar(0.98 + castAnim * 0.52);
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x52ffd4);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 7. WARLORD -> GLACIER JOTUNN (FROST SOVEREIGN COLOSSUS)
 * Towering levitating Frost Sovereign Colossus with jagged crystalline ice crown,
 * symbolic mask, monumental glowing Glacial Halberd, and two huge counter-rotating
 * glowing cyan-silver calligraphic runic halos (vertical shoulder halo + horizontal
 * hem ring; triggerAttack() slams halberd!).
 */
function buildGlacierJotunnRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const sovereignCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getGlacierSovereignRobeTexture(),
    rimColor: 0x9cf2ff,
    rimStrength: 0.66,
    roughness: 0.5,
    metalness: 0.18,
    waveAmplitude: 0.095,
    hemAtZeroV: true,
  });
  const silverIceMat = makeMat(0xdaf0ff, {
    emissive: 0x56a0d4,
    emissiveIntensity: 0.36,
    roughness: 0.22,
    metalness: 0.74,
  });
  const frostVeilMat = makeMat(0xdaf1fc, {
    roughness: 0.56,
    side: THREE.DoubleSide,
  });
  const maskCrystalMat = makeMat(0xf0fbff, {
    emissive: 0x8ae2ff,
    emissiveIntensity: 0.25,
    roughness: 0.24,
  });
  const glacialGlowMat = makeMat(0xe8ffff, {
    emissive: 0x62e8ff,
    emissiveIntensity: 1.75,
    roughness: 0.1,
  });

  // Towering flared frost-sovereign robe
  const robePts = [
    new THREE.Vector2(1.18, 0.26),
    new THREE.Vector2(0.98, 0.92),
    new THREE.Vector2(0.76, 1.72),
    new THREE.Vector2(0.68, 2.38),
    new THREE.Vector2(0.42, 2.66),
  ];
  const robe = new THREE.Mesh(
    new THREE.LatheGeometry(robePts, 24),
    sovereignCloth.material,
  );
  body.add(robe);

  // Broad royal silver-ice shoulder mantle + jagged crystal shoulder spires
  const mantlePts = [
    new THREE.Vector2(1.08, 2.02),
    new THREE.Vector2(0.9, 2.36),
    new THREE.Vector2(0.56, 2.64),
    new THREE.Vector2(0.32, 2.74),
  ];
  const mantle = new THREE.Mesh(
    new THREE.LatheGeometry(mantlePts, 22),
    silverIceMat,
  );
  body.add(mantle);

  const shoulderSpireGeo = new THREE.ConeGeometry(0.14, 0.62, 6);
  const spireL = new THREE.Mesh(shoulderSpireGeo, glacialGlowMat);
  spireL.position.set(-0.92, 2.68, 0);
  spireL.rotation.z = 0.42;
  const spireR = spireL.clone();
  spireR.position.x = 0.92;
  spireR.rotation.z = -0.42;
  body.add(spireL, spireR);

  // Regal draped veil + Symbolic Crystal Mask + Jagged Crystalline Ice Crown
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.98, 0.04);
  body.add(headGroup);

  const veilPts = [
    new THREE.Vector2(0.52, -0.34),
    new THREE.Vector2(0.42, 0.04),
    new THREE.Vector2(0.32, 0.34),
    new THREE.Vector2(0.01, 0.44),
  ];
  const headVeil = new THREE.Mesh(
    new THREE.LatheGeometry(veilPts, 16),
    frostVeilMat,
  );
  headVeil.position.z = -0.05;
  headGroup.add(headVeil);

  const mask = buildFrostSymbolicMask(
    maskCrystalMat,
    silverIceMat,
    glacialGlowMat,
    1.5,
  );
  mask.position.set(0, 0.02, 0.24);
  headGroup.add(mask);

  // Jagged crystalline 5-spire Ice Crown
  const crownBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.33, 0.22, 8),
    silverIceMat,
  );
  crownBand.position.set(0, 0.36, 0.02);
  headGroup.add(crownBand);

  const crownSpireGeo = new THREE.ConeGeometry(0.075, 0.48, 5);
  const centerCrown = new THREE.Mesh(crownSpireGeo, glacialGlowMat);
  centerCrown.scale.set(1.2, 1.45, 1.1);
  centerCrown.position.set(0, 0.72, 0.14);

  const midCrownL = new THREE.Mesh(crownSpireGeo, silverIceMat);
  midCrownL.scale.set(0.95, 1.1, 0.95);
  midCrownL.position.set(-0.22, 0.62, 0.06);
  midCrownL.rotation.z = 0.22;
  const midCrownR = midCrownL.clone();
  midCrownR.position.x = 0.22;
  midCrownR.rotation.z = -0.22;

  const outerCrownL = new THREE.Mesh(crownSpireGeo, glacialGlowMat);
  outerCrownL.scale.set(0.75, 0.85, 0.75);
  outerCrownL.position.set(-0.34, 0.5, -0.06);
  outerCrownL.rotation.z = 0.52;
  const outerCrownR = outerCrownL.clone();
  outerCrownR.position.x = 0.34;
  outerCrownR.rotation.z = -0.52;

  headGroup.add(centerCrown, midCrownL, midCrownR, outerCrownL, outerCrownR);

  // Colossal draped ceremonial sleeves & silver-ice hands
  const sleeveGeo = new THREE.ConeGeometry(0.34, 1.05, 12, 1, true);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.88, 2.38, 0.06);
  const sleeveL = new THREE.Mesh(sleeveGeo, frostVeilMat);
  sleeveL.position.y = -0.42;
  const cuffL = new THREE.Mesh(
    new THREE.TorusGeometry(0.33, 0.04, 8, 16),
    silverIceMat,
  );
  cuffL.rotation.x = Math.PI / 2;
  cuffL.position.y = -0.92;
  const handL = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 8),
    silverIceMat,
  );
  handL.position.y = -1.0;
  leftArm.add(sleeveL, cuffL, handL);
  body.add(leftArm);

  // Right arm wielding the Monumental Glowing Glacial Halberd
  const rightArm = new THREE.Group();
  rightArm.position.set(0.94, 2.38, 0.14);
  const sleeveR = new THREE.Mesh(sleeveGeo, frostVeilMat);
  sleeveR.position.y = -0.42;
  const cuffR = cuffL.clone();
  const handR = handL.clone();
  rightArm.add(sleeveR, cuffR, handR);

  const halberd = new THREE.Group();
  halberd.position.set(0.12, -0.95, 0.18);

  const halberdShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.064, 3.5, 10),
    silverIceMat,
  );
  halberdShaft.position.y = 0.48;

  // Sweeping crystalline crescent axe blade extending forward (+Z)
  const axeShape = new THREE.Shape();
  axeShape.moveTo(0, -0.42);
  axeShape.quadraticCurveTo(0.56, -0.48, 0.72, 0.02);
  axeShape.quadraticCurveTo(0.54, 0.56, 0, 0.44);
  axeShape.lineTo(0.14, 0.02);
  axeShape.closePath();

  const axeGeo = new THREE.ExtrudeGeometry(axeShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  axeGeo.center();
  const axeBlade = new THREE.Mesh(axeGeo, glacialGlowMat);
  axeBlade.rotation.y = -Math.PI / 2;
  axeBlade.position.set(0, 2.02, 0.36);

  // Back glacier war-pick fluke (-Z)
  const backPick = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.52, 6),
    silverIceMat,
  );
  backPick.rotation.x = -Math.PI * 0.54;
  backPick.position.set(0, 2.08, -0.26);

  // Tall glowing crystalline spear spire atop halberd
  const topSpire = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.85, 6),
    glacialGlowMat,
  );
  topSpire.position.set(0, 2.66, 0);

  // Luminous collar core + energy glow sprite on the halberd head
  const halberdRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.04, 8, 18),
    silverIceMat,
  );
  halberdRing.rotation.y = Math.PI / 2;
  halberdRing.position.set(0, 2.06, 0.02);

  const halberdGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x7ef2ff,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  halberdGlow.position.set(0, 2.15, 0.14);
  halberdGlow.scale.set(2.05, 2.05, 1);

  halberd.add(
    halberdShaft,
    axeBlade,
    backPick,
    topSpire,
    halberdRing,
    halberdGlow,
  );
  rightArm.add(halberd);
  body.add(rightArm);

  // TWO HUGE COUNTER-ROTATING GLOWING CYAN-SILVER CALLIGRAPHIC RUNIC HALOS
  const runeTex = getJourneyRuneHaloTexture();

  // 1) Vertical shoulder halo behind head & shoulders
  const haloMatA = new THREE.MeshBasicMaterial({
    map: runeTex,
    color: 0xb2f6ff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const verticalHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(3.25, 3.25),
    haloMatA,
  );
  verticalHalo.position.set(0, 2.75, -0.45);
  verticalHalo.userData.noShadow = true;
  body.add(verticalHalo);

  // 2) Horizontal counter-rotating hem ring around lower robe
  const haloMatB = new THREE.MeshBasicMaterial({
    map: runeTex,
    color: 0x7be8ff,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const horizontalHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(3.55, 3.55),
    haloMatB,
  );
  horizontalHalo.rotation.x = -Math.PI / 2;
  horizontalHalo.position.set(0, 0.68, 0);
  horizontalHalo.userData.noShadow = true;
  body.add(horizontalHalo);

  addContactShadow(root, 1.55);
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
      phase += dt * 2.4;
      slamAnim = Math.max(0, slamAnim - dt * 1.9);
      sovereignCloth.update(dt, 0.32 + speedNorm * 0.78);

      // Majestic levitation hover
      body.position.y = 0.16 + Math.sin(phase) * 0.14;

      // Counter-rotating cyan-silver runic halos
      verticalHalo.rotation.z -= dt * (0.48 + slamAnim * 0.9);
      horizontalHalo.rotation.z += dt * (0.72 + slamAnim * 1.1);

      // 3-stage Glacial Halberd attack: windup -> downward cleave-slam -> recovery
      let armPitch = -0.14;
      let halberdPitch = 0.08;
      let torsoPitch = 0;
      if (slamAnim > 0) {
        const t = 1 - slamAnim;
        if (t < 0.35) {
          const w = Math.sin((t / 0.35) * (Math.PI / 2));
          armPitch = -0.14 - w * 0.58;
          halberdPitch = 0.08 - w * 0.45;
          torsoPitch = -w * 0.08;
        } else if (t < 0.65) {
          const u = (t - 0.35) / 0.3;
          const s = u * u * (3 - 2 * u);
          armPitch = -0.72 + s * 1.1;
          halberdPitch = -0.37 + s * 1.45;
          torsoPitch = -0.08 + s * 0.24;
        } else {
          const r = (t - 0.65) / 0.35;
          const s = r * r * (3 - 2 * r);
          armPitch = 0.38 - s * 0.52;
          halberdPitch = 1.08 - s * 1.0;
          torsoPitch = 0.16 - s * 0.16;
        }
      }

      body.rotation.x = torsoPitch;
      rightArm.rotation.x = armPitch;
      halberd.rotation.x = halberdPitch;
      leftArm.rotation.x =
        Math.sin(phase * 0.8) * 0.14 + Math.sin(slamAnim * Math.PI) * 0.24;
      halberdGlow.scale.setScalar(2.05 + Math.sin(slamAnim * Math.PI) * 1.15);
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x8ef2ff);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

export function buildTundraEnemyRig(kind: EnemyKind): CharacterRig {
  switch (kind) {
    case 'raider':
      return buildFrostWraithRig();
    case 'jackal':
      return buildDireIceWolfRig();
    case 'viper':
      return buildCryoWyrmRig();
    case 'scorpion':
      return buildPermafrostStalkerRig();
    case 'juggernaut':
      return buildGlacialSentinelRig();
    case 'acolyte':
      return buildAuroraSeerRig();
    case 'warlord':
      return buildGlacierJotunnRig();
  }
}
