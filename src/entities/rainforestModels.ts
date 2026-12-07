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
 * CACHED PROCEDURAL RAINFOREST CANVAS TEXTURES
 * Shared across all Rainforest rigs; NEVER disposed by per-rig dispose().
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
 * Jade-emerald & gilded feathered ceremonial cloak texture for the Canopy Stalker.
 * Bottom of canvas (y = s) maps to uv.y = 0 (bottom hem of bottom-to-top LatheGeometry).
 */
let canopyStalkerRobeCache: THREE.CanvasTexture | null = null;
function getCanopyStalkerRobeTexture(): THREE.CanvasTexture {
  if (canopyStalkerRobeCache) return canopyStalkerRobeCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  // Rich emerald-jade to deep canopy-green fabric gradient
  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#238c63');
  grad.addColorStop(0.45, '#186b4d');
  grad.addColorStop(0.82, '#104a36');
  grad.addColorStop(1.0, '#0a3023');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Delicate woven jungle-linen texture
  ctx.fillStyle = 'rgba(218, 255, 210, 0.05)';
  for (let i = 0; i < s; i += 6) {
    ctx.fillRect(0, i, s, 1);
    ctx.fillRect(i, 0, 1, s);
  }

  // Subtle gilded feather-chevron embroidery across upper mantle zone
  ctx.strokeStyle = 'rgba(245, 208, 108, 0.28)';
  ctx.lineWidth = 2.4;
  for (let row = 0; row < 3; row++) {
    const y = 66 + row * 38;
    for (let x = 0; x < s; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 16, y + 18);
      ctx.lineTo(x + 32, y);
      ctx.stroke();
    }
  }

  // Ornate gilded & emerald geometric hem trim (near y = s)
  ctx.fillStyle = '#f2ca66';
  ctx.fillRect(0, s - 82, s, 8);
  ctx.fillRect(0, s - 22, s, 10);

  ctx.fillStyle = '#08261c';
  ctx.fillRect(0, s - 74, s, 52);

  // Repeating stepped jungle-leaf diamonds & gold dots inside hem band
  ctx.strokeStyle = '#7ef2a8';
  ctx.fillStyle = '#f7d87c';
  ctx.lineWidth = 3.2;
  for (let x = 16; x < s; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, s - 48);
    ctx.lineTo(x + 14, s - 66);
    ctx.lineTo(x + 28, s - 48);
    ctx.lineTo(x + 14, s - 30);
    ctx.closePath();
    ctx.stroke();

    // Inner gold leaf-vein stem
    ctx.beginPath();
    ctx.moveTo(x + 14, s - 60);
    ctx.lineTo(x + 14, s - 36);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x + 14, s - 48, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vertical gilded center piping
  ctx.fillStyle = 'rgba(244, 206, 108, 0.88)';
  ctx.fillRect(s * 0.5 - 7, 0, 14, s - 82);
  ctx.fillStyle = '#12543d';
  ctx.fillRect(s * 0.5 - 2.5, 0, 5, s - 82);

  // Gilded collar embroidery near top (y = 0)
  ctx.fillStyle = '#f2ca66';
  ctx.fillRect(0, 20, s, 7);
  ctx.fillStyle = '#7ef2a8';
  ctx.fillRect(0, 35, s, 3.5);

  canopyStalkerRobeCache = finalizeTexture(c, 1, 1);
  return canopyStalkerRobeCache;
}

/**
 * Flowing 10-segment vine-leaf embroidered scarf texture for Canopy Stalker.
 */
let vineLeafScarfCache: THREE.CanvasTexture | null = null;
function getVineLeafScarfTexture(): THREE.CanvasTexture {
  if (vineLeafScarfCache) return vineLeafScarfCache;
  const w = 128;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#1e805a');
  grad.addColorStop(0.62, '#145c42');
  grad.addColorStop(0.88, '#46c98e');
  grad.addColorStop(1.0, '#f0ce6e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Gilded edge trim
  ctx.fillStyle = '#f5d272';
  ctx.fillRect(0, 0, 12, h);
  ctx.fillRect(w - 12, 0, 12, h);

  // Glowing golden-emerald vine-leaf glyphs down center
  ctx.strokeStyle = '#c8ffba';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 16);
  ctx.lineTo(w * 0.5, h - 24);
  ctx.stroke();

  for (let y = 30; y < h - 42; y += 52) {
    ctx.strokeStyle = '#ffe594';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, y);
    ctx.quadraticCurveTo(w * 0.78, y + 12, w * 0.5, y + 28);
    ctx.quadraticCurveTo(w * 0.22, y + 12, w * 0.5, y);
    ctx.stroke();

    ctx.fillStyle = '#8ef7b0';
    ctx.beginPath();
    ctx.arc(w * 0.5, y + 14, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  vineLeafScarfCache = finalizeTexture(c, 1, 1);
  return vineLeafScarfCache;
}

/**
 * Tattered deep-moss & forest-shadow billowing cloak + jagged vine alpha map
 * (for Vine-Wraith raider).
 */
let vineWraithCloakCache: THREE.CanvasTexture | null = null;
let vineWraithAlphaCache: THREE.CanvasTexture | null = null;

function getVineWraithCloakTexture(): THREE.CanvasTexture {
  if (vineWraithCloakCache) return vineWraithCloakCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#163022');
  grad.addColorStop(0.42, '#244d35');
  grad.addColorStop(0.78, '#1b3d29');
  grad.addColorStop(1.0, '#0d2116');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Draped shadowed moss folds
  for (let x = 0; x < s; x += 28) {
    const fold = ctx.createLinearGradient(x, 0, x + 28, 0);
    fold.addColorStop(0, 'rgba(8, 20, 14, 0.42)');
    fold.addColorStop(0.5, 'rgba(92, 198, 126, 0.18)');
    fold.addColorStop(1, 'rgba(8, 20, 14, 0.42)');
    ctx.fillStyle = fold;
    ctx.fillRect(x, 0, 28, s);
  }

  // Luminous jade moss veins lacing the lower cloak
  ctx.strokeStyle = 'rgba(110, 240, 152, 0.34)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, s - 114);
  ctx.lineTo(s, s - 114);
  ctx.stroke();

  vineWraithCloakCache = finalizeTexture(c, 1, 1);
  return vineWraithCloakCache;
}

function getVineWraithAlphaTexture(): THREE.CanvasTexture {
  if (vineWraithAlphaCache) return vineWraithAlphaCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, s, s);

  // Jagged hanging vine-and-moss ragged cutouts at bottom hem (y near s)
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.moveTo(0, s);
  const teeth = 18;
  const step = s / teeth;
  for (let i = 0; i <= teeth; i++) {
    const x = i * step;
    const depth =
      i % 2 === 0
        ? 16 + Math.sin(i * 2.4) * 12
        : 100 + Math.cos(i * 1.8) * 34;
    ctx.lineTo(x, s - depth);
  }
  ctx.lineTo(s, s);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  vineWraithAlphaCache = tex;
  return vineWraithAlphaCache;
}

/**
 * Bioluminescent jade-gold mystic robe texture for the Spore Shaman.
 */
let sporeShamanRobeCache: THREE.CanvasTexture | null = null;
function getSporeShamanRobeTexture(): THREE.CanvasTexture {
  if (sporeShamanRobeCache) return sporeShamanRobeCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#144238');
  grad.addColorStop(0.5, '#1d5e4e');
  grad.addColorStop(0.86, '#123d32');
  grad.addColorStop(1.0, '#0a2620');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Drifting bioluminescent spore-ring patterns across mid robe
  ctx.strokeStyle = 'rgba(186, 255, 84, 0.24)';
  ctx.lineWidth = 3;
  for (let x = 32; x < s; x += 64) {
    for (let y = 128; y < s - 110; y += 84) {
      const ox = (Math.floor(y / 84) % 2) * 32;
      ctx.beginPath();
      ctx.arc((x + ox) % s, y, 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Gilded & chartreuse ceremonial hem border
  ctx.fillStyle = '#f2cc66';
  ctx.fillRect(0, s - 72, s, 6);
  ctx.fillRect(0, s - 16, s, 6);

  ctx.strokeStyle = '#c4ff58';
  ctx.lineWidth = 3;
  for (let x = 24; x < s; x += 48) {
    ctx.beginPath();
    ctx.arc(x, s - 44, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffe285';
    ctx.beginPath();
    ctx.arc(x, s - 44, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  sporeShamanRobeCache = finalizeTexture(c, 1, 1);
  return sporeShamanRobeCache;
}

/**
 * Monumental temple-ivory, lush jade & ornate gilded sovereign robe for Overgrowth Titan.
 */
let overgrowthTitanRobeCache: THREE.CanvasTexture | null = null;
function getOvergrowthTitanRobeTexture(): THREE.CanvasTexture {
  if (overgrowthTitanRobeCache) return overgrowthTitanRobeCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#e3edd6');
  grad.addColorStop(0.45, '#b6d4a8');
  grad.addColorStop(0.82, '#629c6f');
  grad.addColorStop(1.0, '#2c5c40');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Broad royal emerald & gold temple collar bands
  ctx.fillStyle = '#18543a';
  ctx.fillRect(0, 0, s, 96);
  ctx.fillStyle = '#f5cf6e';
  ctx.fillRect(0, 12, s, 10);
  ctx.fillRect(0, 78, s, 12);

  // Stepped jungle-temple golden chevron trim
  ctx.strokeStyle = '#ffeb9e';
  ctx.lineWidth = 4;
  for (let x = 12; x < s; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 66);
    ctx.lineTo(x + 16, 32);
    ctx.lineTo(x + 32, 66);
    ctx.stroke();
  }

  // Ornate central jade-and-gold sovereign stole
  ctx.fillStyle = '#144d35';
  ctx.fillRect(s * 0.5 - 40, 96, 80, s - 96);
  ctx.fillStyle = '#f5cf6e';
  ctx.fillRect(s * 0.5 - 44, 96, 8, s - 96);
  ctx.fillRect(s * 0.5 + 36, 96, 8, s - 96);

  // Glowing emerald-gold sacred lotus diamond motifs down stole
  ctx.strokeStyle = '#8ef7b0';
  ctx.lineWidth = 3.5;
  for (let y = 124; y < s - 96; y += 52) {
    ctx.beginPath();
    ctx.moveTo(s * 0.5, y);
    ctx.lineTo(s * 0.5 + 22, y + 20);
    ctx.lineTo(s * 0.5, y + 40);
    ctx.lineTo(s * 0.5 - 22, y + 20);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#ffe188';
    ctx.beginPath();
    ctx.arc(s * 0.5, y + 20, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lower golden & emerald temple hem border
  ctx.fillStyle = '#19573c';
  ctx.fillRect(0, s - 58, s, 58);
  ctx.fillStyle = '#f5cf6e';
  ctx.fillRect(0, s - 64, s, 8);
  ctx.fillStyle = '#7ef2a8';
  ctx.fillRect(0, s - 14, s, 8);

  overgrowthTitanRobeCache = finalizeTexture(c, 1, 1);
  return overgrowthTitanRobeCache;
}

/**
 * Carved mossy jungle temple stone & gilded jade totem relief for Moss Golem Sentinel.
 */
let mossTempleArmorCache: THREE.CanvasTexture | null = null;
function getMossTempleArmorTexture(): THREE.CanvasTexture {
  if (mossTempleArmorCache) return mossTempleArmorCache;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, s, s);
  grad.addColorStop(0.0, '#7c9674');
  grad.addColorStop(0.5, '#506b4f');
  grad.addColorStop(1.0, '#2e4232');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Carved Mayan-style stepped golden & glowing jade totem inlay
  ctx.strokeStyle = 'rgba(245, 212, 118, 0.88)';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(14, 14, s - 28, s - 28);
  ctx.strokeRect(32, 32, s - 64, s - 64);

  ctx.strokeStyle = 'rgba(116, 245, 162, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, 42, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(s / 2, 34);
  ctx.lineTo(s / 2, s - 34);
  ctx.moveTo(34, s / 2);
  ctx.lineTo(s - 34, s / 2);
  ctx.stroke();

  mossTempleArmorCache = finalizeTexture(c, 1, 1);
  return mossTempleArmorCache;
}

/**
 * Vibrant emerald-jade & Mayan gold geometric scales for Emerald Boa Wyrm.
 */
let emeraldBoaScaleCache: THREE.CanvasTexture | null = null;
function getEmeraldBoaScaleTexture(): THREE.CanvasTexture {
  if (emeraldBoaScaleCache) return emeraldBoaScaleCache;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0f5438';
  ctx.fillRect(0, 0, s, s);

  const step = 32;
  for (let row = 0; row < s / step + 1; row++) {
    for (let col = 0; col < s / step + 1; col++) {
      const cx = col * step + (row % 2) * (step / 2);
      const cy = row * step;
      ctx.fillStyle = (row + col) % 2 === 0 ? '#249c64' : '#167549';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 13);
      ctx.lineTo(cx + 13, cy);
      ctx.lineTo(cx, cy + 13);
      ctx.lineTo(cx - 13, cy);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(246, 212, 110, 0.58)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  emeraldBoaScaleCache = finalizeTexture(c, 2, 2);
  return emeraldBoaScaleCache;
}

/**
 * Armored glossy emerald-and-gold chitin segments for Jade Mantis-Stalker.
 */
let jadeMantisChitinCache: THREE.CanvasTexture | null = null;
function getJadeMantisChitinTexture(): THREE.CanvasTexture {
  if (jadeMantisChitinCache) return jadeMantisChitinCache;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0e2e22';
  ctx.fillRect(0, 0, s, s);

  for (let y = 0; y < s; y += 36) {
    const grad = ctx.createLinearGradient(0, y, 0, y + 36);
    grad.addColorStop(0.0, '#0d261c');
    grad.addColorStop(0.35, '#257d52');
    grad.addColorStop(0.75, '#19593b');
    grad.addColorStop(1.0, '#0b2118');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, s, 36);

    // Gilded filigree seam between chitin segments
    ctx.fillStyle = 'rgba(245, 208, 108, 0.72)';
    ctx.fillRect(0, y + 2, s, 2.5);
  }

  jadeMantisChitinCache = finalizeTexture(c, 1, 1);
  return jadeMantisChitinCache;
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
 * Builds a Rainforest Journey-aesthetic carved wood/jade tribal symbolic mask
 * with dark forest eye recess, luminous eyes, and inlaid golden tribal markings.
 */
function buildTribalSymbolicMask(
  maskMat: THREE.Material,
  goldMat: THREE.Material,
  eyeMat: THREE.Material,
  scale = 1,
): THREE.Group {
  const maskGroup = new THREE.Group();
  maskGroup.scale.setScalar(scale);

  // Sculpted oval tribal faceplate
  const face = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 16, 14),
    maskMat,
  );
  face.scale.set(0.85, 1.16, 0.52);
  maskGroup.add(face);

  // Dark canopy-shadow eye recess
  const recessMat = makeMat(0x0b1a14, { roughness: 0.92 });
  const recess = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.068, 0.04),
    recessMat,
  );
  recess.position.set(0, 0.025, 0.082);
  maskGroup.add(recess);

  // Luminous eyes
  const eyeGeo = new THREE.SphereGeometry(0.027, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.scale.set(1.18, 0.72, 0.65);
  eyeL.position.set(-0.056, 0.028, 0.102);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.056;
  maskGroup.add(eyeL, eyeR);

  // Gilded tribal brow diamond, vertical nose bridge & twin cheek chevrons
  const brow = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), goldMat);
  brow.scale.set(0.68, 1.4, 0.36);
  brow.position.set(0, 0.128, 0.095);
  maskGroup.add(brow);

  const noseLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.094, 0.02),
    goldMat,
  );
  noseLine.position.set(0, -0.055, 0.098);
  maskGroup.add(noseLine);

  const cheekGeo = new THREE.BoxGeometry(0.048, 0.014, 0.018);
  const cheekL = new THREE.Mesh(cheekGeo, goldMat);
  cheekL.position.set(-0.082, -0.055, 0.086);
  cheekL.rotation.z = -0.35;
  const cheekR = cheekL.clone();
  cheekR.position.x = 0.082;
  cheekR.rotation.z = 0.35;
  maskGroup.add(cheekL, cheekR);

  return maskGroup;
}

/* ============================================================================
 * PLAYABLE HERO — CANOPY STALKER
 * ========================================================================== */

/**
 * PLAYABLE HERO — CANOPY STALKER (Journey Rainforest Nomad Aesthetic)
 * Sleek jade-emerald & gilded feathered ceremonial cloak (warm emerald-gold rim
 * 0x7ef2a8), pointed leaf-trimmed hood framing a carved wood-and-gold tribal
 * symbolic mask with glowing amber-emerald eyes, 10-segment vine-leaf embroidered
 * scarf, and a radiant spinning emerald Spirit Thorn Chakram & curved hunter-glaive
 * mounted on an independent upperTorso aim pivot.
 */
export function buildCanopyStalkerRig(): CharacterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const robeCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getCanopyStalkerRobeTexture(),
    rimColor: 0x7ef2a8,
    rimStrength: 0.52,
    roughness: 0.64,
    waveAmplitude: 0.085,
    hemAtZeroV: true,
  });
  const cloakCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getCanopyStalkerRobeTexture(),
    rimColor: 0x7ef2a8,
    rimStrength: 0.58,
    roughness: 0.6,
    waveAmplitude: 0.06,
    hemAtZeroV: true,
  });

  const hoodMat = makeMat(0x145e45, { roughness: 0.66, side: THREE.DoubleSide });
  const legMat = makeMat(0x16261d, { roughness: 0.8 });
  const goldMat = makeMat(0xf2c962, {
    emissive: 0x996d1a,
    emissiveIntensity: 0.3,
    roughness: 0.28,
    metalness: 0.66,
  });
  const woodMaskMat = makeMat(0x6b4730, {
    emissive: 0x26150b,
    emissiveIntensity: 0.16,
    roughness: 0.48,
    metalness: 0.08,
  });
  const eyeAmberEmeraldMat = makeMat(0xe4ff88, {
    emissive: 0x8ef542,
    emissiveIntensity: 1.65,
    roughness: 0.12,
  });
  const chakramGlowMat = makeMat(0x9effbc, {
    emissive: 0x3ef28c,
    emissiveIntensity: 1.4,
    roughness: 0.14,
    metalness: 0.25,
  });
  const featherMat = makeMat(0x289969, {
    emissive: 0x1a5c3c,
    emissiveIntensity: 0.25,
    roughness: 0.42,
  });
  const scarfMat = makeMat(0xffffff, {
    map: getVineLeafScarfTexture(),
    emissive: 0x2aa868,
    emissiveIntensity: 0.36,
    roughness: 0.54,
    side: THREE.DoubleSide,
  });

  // Slender agile legs & gilded ankle wraps beneath flared jade cloak
  const legGeo = new THREE.CapsuleGeometry(0.064, 0.34, 4, 8);
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.12, 0.5, 0);
  const leftLeg = new THREE.Mesh(legGeo, legMat);
  leftLeg.position.y = -0.22;
  const leftBootTrim = new THREE.Mesh(
    new THREE.TorusGeometry(0.072, 0.015, 6, 12),
    goldMat,
  );
  leftBootTrim.rotation.x = Math.PI / 2;
  leftBootTrim.position.y = -0.34;
  leftLegPivot.add(leftLeg, leftBootTrim);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.12, 0.5, 0);
  const rightLeg = new THREE.Mesh(legGeo, legMat);
  rightLeg.position.y = -0.22;
  const rightBootTrim = leftBootTrim.clone();
  rightLegPivot.add(rightLeg, rightBootTrim);
  bodyPivot.add(leftLegPivot, rightLegPivot);

  // Flared jade-emerald embroidered lower robe (bottom-to-top LatheGeometry)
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

  // Gilded waist sash + glowing emerald diamond clasp
  const sash = new THREE.Mesh(
    new THREE.TorusGeometry(0.23, 0.036, 8, 22),
    goldMat,
  );
  sash.rotation.x = Math.PI / 2;
  sash.position.y = 0.96;
  const sashGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.056, 0),
    chakramGlowMat,
  );
  sashGem.scale.set(0.76, 1.22, 0.45);
  sashGem.position.set(0, 0.96, 0.24);
  bodyPivot.add(sash, sashGem);

  // Independent Upper-Body Aim Pivot
  const upperTorso = new THREE.Group();
  upperTorso.position.set(0, 0.96, 0);
  bodyPivot.add(upperTorso);

  // Feathered jade-and-gold shoulder mantle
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

  // Gilded feather tufts fanning off left & right shoulders
  const plumeGeo = new THREE.ConeGeometry(0.052, 0.26, 6);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const plume = new THREE.Mesh(plumeGeo, i === 0 ? goldMat : featherMat);
      plume.scale.set(0.65, 1.0, 0.35);
      plume.position.set(side * (0.29 + i * 0.06), 0.44 - i * 0.05, -0.04 - i * 0.05);
      plume.rotation.z = side * -(0.65 + i * 0.28);
      plume.rotation.x = -0.25;
      upperTorso.add(plume);
    }
  }

  // Golden collar ring
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.175, 0.028, 8, 20),
    goldMat,
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.52;
  upperTorso.add(collar);

  // Pointed leaf-trimmed hood + Carved Wood-and-Gold Tribal Symbolic Mask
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

  const hoodTipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.15, -0.06),
    new THREE.Vector3(0, 0.26, -0.22),
    new THREE.Vector3(0, 0.18, -0.4),
  ]);
  const hoodTip = new THREE.Mesh(
    new THREE.TubeGeometry(hoodTipCurve, 8, 0.09, 8, false),
    hoodMat,
  );
  headGroup.add(hoodTip);

  const hoodRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.206, 0.021, 8, 22),
    goldMat,
  );
  hoodRim.scale.set(0.88, 1.13, 1);
  hoodRim.position.set(0, 0.01, 0.12);
  headGroup.add(hoodRim);

  // Swept golden-jade leaf crests trimming the brow of the hood
  const leafCrestGeo = new THREE.ConeGeometry(0.048, 0.22, 6);
  const leafL = new THREE.Mesh(leafCrestGeo, featherMat);
  leafL.scale.set(0.55, 1.0, 0.38);
  leafL.position.set(-0.13, 0.21, 0.09);
  leafL.rotation.set(-0.22, 0, 0.58);
  const leafR = leafL.clone();
  leafR.position.x = 0.13;
  leafR.rotation.z = -0.58;
  headGroup.add(leafL, leafR);

  const mask = buildTribalSymbolicMask(
    woodMaskMat,
    goldMat,
    eyeAmberEmeraldMat,
    0.96,
  );
  mask.position.set(0, 0.01, 0.14);
  headGroup.add(mask);

  // Left arm carrying a curved gilded hunter-glaive / parrying blade
  const armSleeveGeo = new THREE.CapsuleGeometry(0.064, 0.34, 4, 8);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.25, 0.36, 0.04);
  const leftSleeve = new THREE.Mesh(armSleeveGeo, hoodMat);
  leftSleeve.rotation.x = Math.PI * 0.44;
  leftSleeve.rotation.z = 0.18;
  leftSleeve.position.set(-0.04, -0.05, 0.18);

  const glaiveArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.024, 6, 14, Math.PI * 0.95),
    goldMat,
  );
  glaiveArc.rotation.y = Math.PI / 2;
  glaiveArc.position.set(-0.1, -0.08, 0.36);
  const glaiveEdge = new THREE.Mesh(
    new THREE.ConeGeometry(0.04, 0.32, 5),
    chakramGlowMat,
  );
  glaiveEdge.rotation.x = Math.PI * 0.52;
  glaiveEdge.position.set(-0.1, -0.04, 0.58);
  leftArm.add(leftSleeve, glaiveArc, glaiveEdge);
  upperTorso.add(leftArm);

  // Right arm holding the Radiant Spinning Emerald Spirit Thorn Chakram
  const rightArm = new THREE.Group();
  rightArm.position.set(0.27, 0.36, 0.06);
  const rightSleeve = new THREE.Mesh(armSleeveGeo, hoodMat);
  rightSleeve.rotation.x = Math.PI / 2;
  rightSleeve.position.set(-0.02, -0.02, 0.2);
  const rightCuff = new THREE.Mesh(
    new THREE.TorusGeometry(0.068, 0.015, 6, 12),
    goldMat,
  );
  rightCuff.position.set(-0.02, -0.02, 0.38);
  rightArm.add(rightSleeve, rightCuff);

  const chakramPivot = new THREE.Group();
  chakramPivot.position.set(0.02, -0.02, 0.58);

  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.3, 0.036, 8, 24),
    chakramGlowMat,
  );
  outerRing.rotation.x = Math.PI / 2;

  const goldInnerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.21, 0.022, 6, 18),
    goldMat,
  );
  goldInnerRing.rotation.x = Math.PI / 2;

  // 6 radiating emerald thorn blades around chakram perimeter
  const thornGeo = new THREE.ConeGeometry(0.046, 0.19, 5);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const thorn = new THREE.Mesh(thornGeo, i % 2 === 0 ? chakramGlowMat : goldMat);
    thorn.position.set(Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38);
    thorn.rotation.z = -Math.PI / 2;
    thorn.rotation.y = -a + 0.35;
    chakramPivot.add(thorn);
  }

  const chakramCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.09, 0),
    eyeAmberEmeraldMat,
  );
  chakramCore.scale.set(1, 0.55, 1);

  const chakramHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x7ef2a8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  chakramHalo.scale.set(1.25, 1.25, 1);

  chakramPivot.add(outerRing, goldInnerRing, chakramCore, chakramHalo);
  rightArm.add(chakramPivot);
  upperTorso.add(rightArm);

  // Signature 10-segment vine-leaf embroidered scarf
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
  let throwAnim = 0;

  return {
    root,
    setAimYawOffset(deltaYaw: number) {
      aimYawOffset = THREE.MathUtils.clamp(deltaYaw, -1.65, 1.65);
    },
    triggerAttack() {
      throwAnim = 1.0;
    },
    updateAnim(moveSpeed, dt, attackPulse = 0) {
      const speedNorm = Math.min(1, moveSpeed / 6.5);
      phase += dt * (3.2 + moveSpeed * 1.55);
      scarfPhase += dt * (4.3 + moveSpeed * 1.28);
      throwAnim = Math.max(0, throwAnim - dt * 5.2);
      const firePulse = Math.max(attackPulse, throwAnim);

      robeCloth.update(dt, 0.26 + speedNorm * 0.96);
      cloakCloth.update(dt, 0.22 + speedNorm * 0.86);

      // Agile hunter stride
      const legSwing = Math.sin(phase) * 0.68 * speedNorm;
      leftLegPivot.rotation.x = legSwing;
      rightLegPivot.rotation.x = -legSwing;
      bodyPivot.position.y =
        Math.abs(Math.sin(phase)) * 0.08 * speedNorm +
        Math.sin(scarfPhase * 0.55) * 0.025 * (1 - speedNorm);

      // Smooth independent upper-body aim twist
      upperTorso.rotation.y +=
        (aimYawOffset - upperTorso.rotation.y) * Math.min(1, dt * 18);

      // Rapidly spinning Spirit Thorn Chakram & throwing-arm whip
      chakramPivot.rotation.y += dt * (5.2 + firePulse * 18.0);
      rightArm.position.z = 0.06 + firePulse * 0.32;
      rightArm.rotation.y = -firePulse * 0.35;
      leftArm.position.z = 0.04 - firePulse * 0.14;
      chakramPivot.scale.setScalar(1 + firePulse * 0.18);
      chakramHalo.material.opacity = 0.56 + firePulse * 0.4;
      chakramHalo.scale.setScalar(1.25 + firePulse * 0.5);

      // Flowing 10-segment vine-leaf scarf wave physics
      for (let i = 0; i < scarfSegments.length; i++) {
        const seg = scarfSegments[i];
        const lift = i === 0 ? 0.15 + speedNorm * 0.32 : 0.02 + speedNorm * 0.04;
        seg.rotation.x =
          lift + Math.sin(scarfPhase - i * 0.52) * (0.09 + speedNorm * 0.12);
        seg.rotation.y =
          Math.cos(scarfPhase * 0.85 - i * 0.48) * (0.08 + speedNorm * 0.14) -
          (i === 0 ? upperTorso.rotation.y * 0.25 : 0);
      }
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x7ef2a8);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/* ============================================================================
 * DENSE RAINFOREST ENEMIES (7 DISTINCT OPTION-B JOURNEY JUNGLE FOES)
 * ========================================================================== */

/**
 * 1. RAIDER -> VINE-WRAITH
 * Elongated tattered deep-moss & forest-shadow billowing cloak (alpha cutout hem),
 * hanging vine tendrils, dark hood cavity, and haunting glowing emerald-jade eyes.
 */
function buildVineWraithRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const wraithCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getVineWraithCloakTexture(),
    alphaMap: getVineWraithAlphaTexture(),
    alphaTest: 0.44,
    rimColor: 0x5ee89c,
    rimStrength: 0.58,
    roughness: 0.78,
    waveAmplitude: 0.15,
    hemAtZeroV: true,
  });
  const hoodMat = makeMat(0x1b3d28, {
    roughness: 0.8,
    side: THREE.DoubleSide,
  });
  const vineMat = makeMat(0x286e42, {
    emissive: 0x134024,
    emissiveIntensity: 0.3,
    roughness: 0.65,
  });
  const voidMat = makeMat(0x05120b, { roughness: 0.98 });
  const eyeMat = makeMat(0xd4ffe4, {
    emissive: 0x3ef58c,
    emissiveIntensity: 1.9,
    roughness: 0.1,
  });

  // Full-length tattered moss-shadow cloak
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

  // Hanging swaying vine tendrils draped from shoulders
  const vineTendrils: THREE.Mesh[] = [];
  const vineAngles = [-0.55, 0.55, -2.35, 2.35];
  for (let i = 0; i < vineAngles.length; i++) {
    const a = vineAngles[i];
    const r = 0.29;
    const vineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(Math.sin(a) * 0.08, -0.34, Math.cos(a) * 0.08),
      new THREE.Vector3(Math.sin(a) * 0.18, -0.72, Math.cos(a) * 0.14),
    ]);
    const tendril = new THREE.Mesh(
      new THREE.TubeGeometry(vineCurve, 8, 0.022, 6, false),
      vineMat,
    );
    tendril.position.set(Math.sin(a) * r, 1.3, Math.cos(a) * r);
    body.add(tendril);
    vineTendrils.push(tendril);
  }

  // Deep forest hood cavity + glowing emerald-jade eyes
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

  // Reaching tattered sleeves & thorny vine claws
  const sleeveGeo = new THREE.ConeGeometry(0.145, 0.56, 10, 1, true);
  const armL = new THREE.Group();
  armL.position.set(-0.28, 1.24, 0.08);
  const sleeveL = new THREE.Mesh(sleeveGeo, hoodMat);
  sleeveL.rotation.x = Math.PI * 0.62;
  sleeveL.position.set(-0.04, -0.06, 0.22);
  const handL = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.22, 6), vineMat);
  handL.rotation.x = Math.PI * 0.5;
  handL.position.set(-0.05, -0.12, 0.49);
  armL.add(sleeveL, handL);

  const armR = new THREE.Group();
  armR.position.set(0.28, 1.24, 0.08);
  const sleeveR = new THREE.Mesh(sleeveGeo, hoodMat);
  sleeveR.rotation.x = Math.PI * 0.62;
  sleeveR.position.set(0.04, -0.06, 0.22);
  const handR = handL.clone();
  handR.position.x = 0.05;
  armR.add(sleeveR, handR);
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
      wraithCloth.update(dt, 0.36 + speedNorm * 1.02);

      body.position.y = 0.09 + Math.sin(phase * 0.9) * 0.08;
      body.rotation.x = 0.12 + speedNorm * 0.14 + lungeAnim * 0.18;
      armL.rotation.x = Math.sin(phase) * 0.28 - lungeAnim * 0.44;
      armR.rotation.x = -Math.sin(phase) * 0.28 - lungeAnim * 0.44;
      headGroup.rotation.z = Math.sin(phase * 0.6) * 0.06;
      for (let i = 0; i < vineTendrils.length; i++) {
        vineTendrils[i].rotation.x =
          Math.sin(phase * 1.1 + i * 1.4) * (0.12 + speedNorm * 0.15);
      }
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x5ee89c);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 2. JACKAL -> CANOPY PANTHER SPIRIT
 * Sleek obsidian-emerald spirit jaguar with glowing gold-jade rosette runes
 * along its spine, amber-emerald eyes, agile paws, and leafy emerald wisps.
 */
function buildCanopyPantherRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const coatMat = makeMat(0x112920, {
    roughness: 0.46,
    metalness: 0.2,
    emissive: 0x0a2118,
    emissiveIntensity: 0.28,
  });
  const goldRuneMat = makeMat(0xf5cf68, {
    emissive: 0xd19b24,
    emissiveIntensity: 0.95,
    roughness: 0.22,
    metalness: 0.55,
  });
  const jadeGemMat = makeMat(0x8ef7b4, {
    emissive: 0x38e882,
    emissiveIntensity: 1.35,
    roughness: 0.15,
  });
  const eyeMat = makeMat(0xe8ff78, {
    emissive: 0x98f538,
    emissiveIntensity: 1.55,
    roughness: 0.12,
  });
  const wispMat = new THREE.MeshBasicMaterial({
    color: 0x62f29c,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Sleek muscular spirit-jaguar torso
  const torsoPts = [
    new THREE.Vector2(0.01, -0.56),
    new THREE.Vector2(0.17, -0.46),
    new THREE.Vector2(0.21, -0.22),
    new THREE.Vector2(0.16, 0.04),
    new THREE.Vector2(0.26, 0.32),
    new THREE.Vector2(0.21, 0.5),
    new THREE.Vector2(0.01, 0.58),
  ];
  const torso = new THREE.Mesh(
    new THREE.LatheGeometry(torsoPts, 14),
    coatMat,
  );
  torso.rotation.x = Math.PI / 2;
  torso.position.y = 0.62;
  body.add(torso);

  // Glowing gold-jade rosette runes arrayed along spine
  const rosetteRingGeo = new THREE.TorusGeometry(0.064, 0.014, 6, 12);
  const rosetteGemGeo = new THREE.OctahedronGeometry(0.036, 0);
  for (let i = 0; i < 4; i++) {
    const rz = 0.3 - i * 0.2;
    const ry = 0.85 - Math.abs(i - 1) * 0.025;
    const ring = new THREE.Mesh(rosetteRingGeo, goldRuneMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, ry, rz);

    const gem = new THREE.Mesh(rosetteGemGeo, jadeGemMat);
    gem.scale.set(1, 0.55, 1);
    gem.position.set(0, ry + 0.01, rz);
    body.add(ring, gem);
  }

  // Graceful feline neck + sculpted jaguar head
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.16, 0.32, 10),
    coatMat,
  );
  neck.position.set(0, 0.8, 0.44);
  neck.rotation.x = 0.56;
  body.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.9, 0.57);
  body.add(headPivot);

  const cranium = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 10),
    coatMat,
  );
  cranium.scale.set(0.98, 0.86, 1.08);
  const muzzle = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.1, 0.18),
    coatMat,
  );
  muzzle.position.set(0, -0.03, 0.17);
  headPivot.add(cranium, muzzle);

  // Rounded-pointed feline ears with golden inner rune rim
  const earGeo = new THREE.ConeGeometry(0.056, 0.16, 6);
  const earL = new THREE.Mesh(earGeo, coatMat);
  earL.position.set(-0.095, 0.16, -0.02);
  earL.rotation.z = 0.28;
  const earR = earL.clone();
  earR.position.x = 0.095;
  earR.rotation.z = -0.28;
  const browMark = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.034, 0),
    goldRuneMat,
  );
  browMark.scale.set(0.75, 1.2, 0.4);
  browMark.position.set(0, 0.075, 0.145);
  headPivot.add(earL, earR, browMark);

  // Glowing amber-emerald eyes
  const eyeGeo = new THREE.SphereGeometry(0.033, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.072, 0.025, 0.145);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.072;
  headPivot.add(eyeL, eyeR);

  // 4 agile feline legs + gilded ankle bands & paws
  const legGeo = new THREE.CapsuleGeometry(0.048, 0.42, 4, 8);
  const pawGeo = new THREE.SphereGeometry(0.062, 8, 6);
  const cuffGeo = new THREE.TorusGeometry(0.054, 0.014, 6, 12);
  const legs: THREE.Group[] = [];
  const legCoords: Array<[number, number]> = [
    [-0.15, 0.32],
    [0.15, 0.32],
    [-0.14, -0.35],
    [0.14, -0.35],
  ];
  for (const [lx, lz] of legCoords) {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.54, lz);
    const legMesh = new THREE.Mesh(legGeo, coatMat);
    legMesh.position.y = -0.23;
    const paw = new THREE.Mesh(pawGeo, coatMat);
    paw.scale.set(1.0, 0.65, 1.28);
    paw.position.set(0, -0.46, 0.03);
    const cuff = new THREE.Mesh(cuffGeo, goldRuneMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.38;
    legPivot.add(legMesh, paw, cuff);
    body.add(legPivot);
    legs.push(legPivot);
  }

  // Sinuous whip-like panther tail with glowing jade tip
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.64, -0.5);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.08, -0.28),
    new THREE.Vector3(0, 0.24, -0.54),
    new THREE.Vector3(0, 0.34, -0.68),
  ]);
  const tailMesh = new THREE.Mesh(
    new THREE.TubeGeometry(tailCurve, 12, 0.042, 8, false),
    coatMat,
  );
  const tailTip = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.058, 0),
    jadeGemMat,
  );
  tailTip.position.set(0, 0.35, -0.71);
  tailPivot.add(tailMesh, tailTip);
  body.add(tailPivot);

  // Leafy emerald aura wisps trailing from shoulders
  const wispGeo = new THREE.PlaneGeometry(0.16, 0.9);
  const wispL = new THREE.Mesh(wispGeo, wispMat);
  wispL.rotation.x = Math.PI / 2;
  wispL.position.set(-0.22, 0.68, -0.24);
  wispL.userData.noShadow = true;
  const wispR = wispL.clone();
  wispR.position.x = 0.22;
  wispR.userData.noShadow = true;
  body.add(wispL, wispR);

  const auraGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x5ee89c,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  auraGlow.position.set(0, 0.72, 0.06);
  auraGlow.scale.set(1.5, 1.1, 1);
  body.add(auraGlow);

  addContactShadow(root, 0.64);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;
  let pounceAnim = 0;

  return {
    root,
    triggerAttack() {
      pounceAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      phase += dt * (4.2 + moveSpeed * 2.45);
      pounceAnim = Math.max(0, pounceAnim - dt * 4.2);
      const stride = Math.min(1, moveSpeed / 3.8);
      const s = Math.sin(phase) * stride;
      legs[0].rotation.x = s * 0.94;
      legs[1].rotation.x = -s * 0.94;
      legs[2].rotation.x = -s * 0.94;
      legs[3].rotation.x = s * 0.94;
      body.position.y = Math.abs(Math.cos(phase)) * 0.1 * stride;
      body.rotation.x = Math.sin(phase) * 0.09 * stride + pounceAnim * 0.16;
      headPivot.position.z = 0.57 + pounceAnim * 0.18;
      tailPivot.rotation.y = Math.sin(phase * 1.35) * 0.38;
      wispL.rotation.z = Math.sin(phase * 1.1) * 0.24;
      wispR.rotation.z = -Math.sin(phase * 1.1) * 0.24;
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x7ef2a8);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 3. VIPER -> EMERALD BOA WYRM
 * Multi-segmented vibrant jungle-green & gold serpent with ceremonial feathered
 * cobra-hood crest and luminous gold eyes.
 */
function buildEmeraldBoaRig(): CharacterRig {
  const root = new THREE.Group();
  const scaleTex = getEmeraldBoaScaleTexture();

  const bodyMat = makeMat(0xffffff, {
    map: scaleTex,
    roughness: 0.36,
    metalness: 0.18,
  });
  const goldMat = makeMat(0xf7ce64, {
    emissive: 0xc98c1e,
    emissiveIntensity: 0.55,
    roughness: 0.24,
    metalness: 0.65,
  });
  const plumeMat = makeMat(0x3ad68a, {
    emissive: 0x1c995a,
    emissiveIntensity: 0.45,
    roughness: 0.34,
  });
  const goldEyeMat = makeMat(0xfff5b0, {
    emissive: 0xffc838,
    emissiveIntensity: 1.65,
    roughness: 0.12,
  });

  // 8 tapering jungle-emerald & gold body segments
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

    if (i > 0 && i < 7) {
      const crest = new THREE.Mesh(
        new THREE.OctahedronGeometry(radii[i] * 0.42, 0),
        goldMat,
      );
      crest.scale.set(0.65, 0.55, 1.35);
      crest.position.y = radii[i] * 0.8;
      seg.add(crest);
    }

    if (i === radii.length - 1) {
      const tailPlume = new THREE.Mesh(
        new THREE.ConeGeometry(0.058, 0.26, 6),
        goldMat,
      );
      tailPlume.rotation.x = -Math.PI / 2;
      tailPlume.position.z = -0.14;
      seg.add(tailPlume);
    }

    seg.position.set(0, radii[i] * 0.85, 0.55 - i * 0.28);
    root.add(seg);
    segments.push(seg);
  }

  // Ceremonial feathered cobra-hood crest & luminous gold eyes
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.56, 0.68);
  root.add(headPivot);

  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(0, -0.28);
  hoodShape.quadraticCurveTo(0.42, -0.04, 0.35, 0.24);
  hoodShape.quadraticCurveTo(0, 0.42, -0.35, 0.24);
  hoodShape.quadraticCurveTo(-0.42, -0.04, 0, -0.28);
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

  // Fan of 5 ceremonial golden-emerald Quetzal feather plumes crowning the hood
  const featherGeo = new THREE.ConeGeometry(0.056, 0.34, 6);
  for (let i = -2; i <= 2; i++) {
    const feather = new THREE.Mesh(
      featherGeo,
      Math.abs(i) % 2 === 0 ? goldMat : plumeMat,
    );
    feather.scale.set(0.75, 1.0 + (2 - Math.abs(i)) * 0.14, 0.34);
    feather.position.set(i * 0.13, 0.34 - Math.abs(i) * 0.04, -0.02);
    feather.rotation.z = -i * 0.34;
    feather.rotation.x = -0.26;
    headPivot.add(feather);
  }

  const browJewel = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.095, 0),
    goldMat,
  );
  browJewel.scale.set(0.72, 1.35, 0.4);
  browJewel.position.set(0, 0.22, 0.065);
  headPivot.add(browJewel);

  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 12, 10),
    bodyMat,
  );
  skull.scale.set(0.95, 0.78, 1.28);
  skull.position.set(0, 0.04, 0.14);
  headPivot.add(skull);

  const eyeGeo = new THREE.SphereGeometry(0.038, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, goldEyeMat);
  eyeL.position.set(-0.09, 0.09, 0.25);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.09;
  headPivot.add(eyeL, eyeR);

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
      applyFlash(flashRecords, active, 0x7ef2a8);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 4. SCORPION -> JADE MANTIS-STALKER
 * Armored emerald-and-gold chitin carapace, 6 slender articulated legs,
 * sweeping curved scythe forelimbs, and glowing toxic-chartreuse tail barb.
 */
function buildJadeMantisRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const chitinMat = makeMat(0xffffff, {
    map: getJadeMantisChitinTexture(),
    roughness: 0.28,
    metalness: 0.34,
  });
  const goldTrimMat = makeMat(0xf4ca62, {
    emissive: 0xb07c18,
    emissiveIntensity: 0.4,
    roughness: 0.24,
    metalness: 0.68,
  });
  const scytheMat = makeMat(0x88f7a6, {
    emissive: 0x2ec96a,
    emissiveIntensity: 0.78,
    roughness: 0.18,
    metalness: 0.45,
  });
  const venomGlowMat = makeMat(0xdcff5c, {
    emissive: 0x9cf51c,
    emissiveIntensity: 1.35,
    roughness: 0.14,
  });

  // Armored emerald-and-gold chitin carapace
  const carapacePts = [
    new THREE.Vector2(0.01, -0.68),
    new THREE.Vector2(0.32, -0.58),
    new THREE.Vector2(0.55, -0.18),
    new THREE.Vector2(0.56, 0.22),
    new THREE.Vector2(0.4, 0.56),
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

  // Gilded dorsal chitin crest & mantis brow
  const spineCrest = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.17, 0),
    goldTrimMat,
  );
  spineCrest.scale.set(0.58, 0.5, 2.15);
  spineCrest.position.set(0, 0.72, 0.04);
  body.add(spineCrest);

  // Fierce glowing toxic-chartreuse mantis eyes
  const eyeGeo = new THREE.SphereGeometry(0.052, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, venomGlowMat);
  eyeL.position.set(-0.15, 0.56, 0.58);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.15;
  body.add(eyeL, eyeR);

  // 6 slender articulated emerald-and-gold legs
  const femurGeo = new THREE.CapsuleGeometry(0.04, 0.34, 4, 7);
  const tibiaGeo = new THREE.ConeGeometry(0.042, 0.54, 7);
  const kneeGeo = new THREE.OctahedronGeometry(0.058, 0);
  const legs: THREE.Group[] = [];

  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const lp = new THREE.Group();
      lp.position.set(side * 0.45, 0.4, 0.28 - i * 0.3);

      const femur = new THREE.Mesh(femurGeo, chitinMat);
      femur.rotation.z = side * -1.18;
      femur.position.set(side * 0.2, 0.08, 0);

      const knee = new THREE.Mesh(kneeGeo, goldTrimMat);
      knee.position.set(side * 0.4, 0.15, 0);

      const tibia = new THREE.Mesh(tibiaGeo, chitinMat);
      tibia.rotation.z = side * -2.72;
      tibia.position.set(side * 0.5, -0.09, 0);

      lp.add(femur, knee, tibia);
      body.add(lp);
      legs.push(lp);
    }
  }

  // Twin sweeping curved Mantis Scythe Forelimbs
  const scytheArms: THREE.Group[] = [];
  const foreArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.24, 0.14, 0.34),
    new THREE.Vector3(0.2, 0.28, 0.64),
  ]);
  const foreArmGeo = new THREE.TubeGeometry(foreArmCurve, 8, 0.068, 8, false);

  const scytheShape = new THREE.Shape();
  scytheShape.moveTo(0, 0);
  scytheShape.quadraticCurveTo(0.32, 0.18, 0.58, -0.06);
  scytheShape.quadraticCurveTo(0.42, -0.24, 0.1, -0.08);
  scytheShape.closePath();
  const scytheGeo = new THREE.ExtrudeGeometry(scytheShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  scytheGeo.center();

  for (const side of [-1, 1]) {
    const sp = new THREE.Group();
    sp.position.set(side * 0.32, 0.48, 0.44);

    const arm = new THREE.Mesh(foreArmGeo, chitinMat);
    if (side < 0) arm.scale.x = -1;

    const blade = new THREE.Mesh(scytheGeo, scytheMat);
    blade.position.set(side * 0.18, 0.22, 0.86);
    blade.rotation.set(0.22, side > 0 ? -Math.PI * 0.45 : Math.PI * 0.45, 0);
    if (side < 0) blade.scale.x = -1;

    const cuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.085, 0.02, 6, 12),
      goldTrimMat,
    );
    cuff.position.set(side * 0.2, 0.26, 0.64);
    sp.add(arm, blade, cuff);
    body.add(sp);
    scytheArms.push(sp);
  }

  // Arching segmented tail + glowing toxic-chartreuse tail barb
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
      new THREE.SphereGeometry(0.155 - idx * 0.015, 10, 8),
      chitinMat,
    );
    seg.position.set(tx, ty, tz);
    tailPivot.add(seg);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.145 - idx * 0.014, 0.02, 6, 12),
      goldTrimMat,
    );
    ring.position.set(tx, ty, tz);
    tailPivot.add(ring);
  });

  const venomOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.17, 1),
    venomGlowMat,
  );
  venomOrb.position.set(0, 1.14, 0.52);
  tailPivot.add(venomOrb);

  const venomBarb = new THREE.Mesh(
    new THREE.ConeGeometry(0.052, 0.3, 6),
    venomGlowMat,
  );
  venomBarb.rotation.x = Math.PI * 0.62;
  venomBarb.position.set(0, 1.02, 0.72);
  tailPivot.add(venomBarb);

  const venomGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xb6ff42,
      transparent: true,
      opacity: 0.66,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  venomGlow.position.set(0, 1.14, 0.52);
  venomGlow.scale.set(1.18, 1.18, 1);
  tailPivot.add(venomGlow);

  addContactShadow(root, 0.96);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);
  let phase = Math.random() * 6;
  let slashAnim = 0;

  return {
    root,
    triggerAttack() {
      slashAnim = 1.0;
    },
    updateAnim(moveSpeed, dt) {
      phase += dt * (4.1 + moveSpeed * 2.15);
      slashAnim = Math.max(0, slashAnim - dt * 3.4);
      const stride = Math.min(1, moveSpeed / 2.8);
      legs.forEach((lp, idx) => {
        const wave = Math.sin(phase + (idx % 2 === 0 ? 0 : Math.PI));
        lp.rotation.y = wave * 0.3 * stride;
        lp.rotation.z = Math.abs(wave) * 0.08 * stride;
      });
      const slash = Math.sin(slashAnim * Math.PI);
      scytheArms[0].rotation.x = Math.sin(phase * 0.9) * 0.14 + slash * 0.55;
      scytheArms[1].rotation.x = -Math.sin(phase * 0.9) * 0.14 + slash * 0.55;
      scytheArms[0].rotation.y = Math.sin(phase * 0.9) * 0.18 - slash * 0.32;
      scytheArms[1].rotation.y = -Math.sin(phase * 0.9) * 0.18 + slash * 0.32;
      tailPivot.rotation.x = Math.sin(phase * 0.75) * 0.14 + slash * 0.48;
      venomGlow.scale.setScalar(1.18 + slash * 0.48);
      body.position.y = Math.abs(Math.sin(phase)) * 0.05 * stride;
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0xb6ff42);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 5. JUGGERNAUT -> MOSS GOLEM SENTINEL
 * Imposing tall mossy temple-stone & vine-wrapped robed guardian with geometric
 * carved jade mask, glowing emerald visor, embossed Jade Totem Shield, and
 * vine-bound war-club (triggerAttack() bash).
 */
function buildMossGolemSentinelRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const stoneTex = getMossTempleArmorTexture();
  const cloakCloth = createJourneyClothMaterial({
    color: 0x223b2b,
    rimColor: 0x7ef2a8,
    rimStrength: 0.48,
    roughness: 0.78,
    waveAmplitude: 0.085,
    hemAtZeroV: true,
  });
  const stoneMat = makeMat(0xffffff, {
    map: stoneTex,
    roughness: 0.62,
    metalness: 0.18,
  });
  const jadeMat = makeMat(0x2ca872, {
    emissive: 0x166b45,
    emissiveIntensity: 0.36,
    roughness: 0.28,
    metalness: 0.42,
  });
  const goldMat = makeMat(0xf2ca62, {
    emissive: 0xa67418,
    emissiveIntensity: 0.32,
    roughness: 0.28,
    metalness: 0.66,
  });
  const vineMat = makeMat(0x226639, {
    emissive: 0x0f3b1e,
    emissiveIntensity: 0.24,
    roughness: 0.7,
  });
  const visorGlowMat = makeMat(0xc8ffe0, {
    emissive: 0x3ef58c,
    emissiveIntensity: 1.65,
    roughness: 0.1,
  });

  // Heavy monumental mossy temple-robed lower silhouette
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

  // Mossy stone chest monolith wrapped in vines & heavy temple pauldrons
  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.49, 0.43, 0.74, 8),
    stoneMat,
  );
  chest.position.y = 1.42;
  body.add(chest);

  const chestVine = new THREE.Mesh(
    new THREE.TorusGeometry(0.48, 0.045, 7, 20),
    vineMat,
  );
  chestVine.position.y = 1.44;
  chestVine.rotation.set(Math.PI * 0.42, 0.3, 0);
  body.add(chestVine);

  const pauldronGeo = new THREE.BoxGeometry(0.46, 0.34, 0.46);
  const pauldronL = new THREE.Mesh(pauldronGeo, stoneMat);
  pauldronL.position.set(-0.6, 1.72, 0);
  pauldronL.rotation.z = 0.24;
  const pauldronCapL = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.14, 0),
    jadeMat,
  );
  pauldronCapL.scale.set(0.8, 1.25, 0.8);
  pauldronCapL.position.set(-0.64, 1.96, 0);

  const pauldronR = pauldronL.clone();
  pauldronR.position.x = 0.6;
  pauldronR.rotation.z = -0.24;
  const pauldronCapR = pauldronCapL.clone();
  pauldronCapR.position.x = 0.64;
  body.add(pauldronL, pauldronCapL, pauldronR, pauldronCapR);

  // Geometric carved jade mask + glowing emerald visor + stepped golden temple crest
  const head = new THREE.Group();
  head.position.set(0, 2.04, 0.04);
  body.add(head);

  const helm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.28, 0.46, 6),
    stoneMat,
  );
  const maskPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.42, 0.12),
    jadeMat,
  );
  maskPlate.position.set(0, -0.01, 0.22);
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.058, 0.06),
    visorGlowMat,
  );
  visor.position.set(0, 0.04, 0.275);
  const crownBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.12, 0.24),
    goldMat,
  );
  crownBase.position.set(0, 0.28, 0);
  const crownTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.16, 0.16),
    goldMat,
  );
  crownTop.position.set(0, 0.4, 0);
  head.add(helm, maskPlate, visor, crownBase, crownTop);

  // Left arm: Embossed Jade Totem Shield
  const shieldArm = new THREE.Group();
  shieldArm.position.set(-0.64, 1.44, 0.26);

  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(-0.34, 0.88);
  shieldShape.lineTo(0.34, 0.88);
  shieldShape.lineTo(0.48, 0.64);
  shieldShape.lineTo(0.44, -0.62);
  shieldShape.lineTo(0.26, -0.88);
  shieldShape.lineTo(-0.26, -0.88);
  shieldShape.lineTo(-0.44, -0.62);
  shieldShape.lineTo(-0.48, 0.64);
  shieldShape.closePath();

  const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  shieldGeo.center();
  const shieldMesh = new THREE.Mesh(shieldGeo, stoneMat);
  shieldMesh.rotation.y = 0.28;
  shieldMesh.position.set(-0.08, -0.18, 0.36);

  const totemCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    visorGlowMat,
  );
  totemCore.scale.set(0.85, 1.35, 0.38);
  totemCore.position.set(-0.04, -0.14, 0.48);

  const totemFrame = new THREE.Mesh(
    new THREE.TorusGeometry(0.26, 0.032, 6, 6),
    goldMat,
  );
  totemFrame.rotation.y = 0.28;
  totemFrame.position.set(-0.04, -0.14, 0.46);
  shieldArm.add(shieldMesh, totemCore, totemFrame);
  body.add(shieldArm);

  // Right arm: Vine-Bound Temple War-Club
  const clubArm = new THREE.Group();
  clubArm.position.set(0.64, 1.5, 0.14);

  const clubShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.068, 1.58, 8),
    stoneMat,
  );
  clubShaft.rotation.x = Math.PI * 0.42;
  clubShaft.position.set(0, -0.18, 0.44);

  const clubHead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.13, 0.66, 6),
    stoneMat,
  );
  clubHead.rotation.x = Math.PI * 0.42;
  clubHead.position.set(0, -0.02, 1.05);

  const clubVine = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.036, 7, 14),
    vineMat,
  );
  clubVine.position.set(0, -0.02, 1.02);

  const clubToothGeo = new THREE.OctahedronGeometry(0.08, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const tooth = new THREE.Mesh(clubToothGeo, visorGlowMat);
    tooth.position.set(Math.cos(a) * 0.21, Math.sin(a) * 0.21 - 0.01, 1.12);
    clubArm.add(tooth);
  }

  clubArm.add(clubShaft, clubHead, clubVine);
  body.add(clubArm);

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
      phase += dt * (2.5 + moveSpeed * 1.25);
      bashAnim = Math.max(0, bashAnim - dt * 2.8);
      cloakCloth.update(dt, 0.25 + speedNorm * 0.75);

      body.position.y = Math.abs(Math.sin(phase)) * 0.06 * speedNorm;
      body.rotation.z = Math.sin(phase) * 0.045 * speedNorm;
      shieldArm.position.z = 0.26 + bashAnim * 0.46;
      shieldArm.rotation.y = -bashAnim * 0.22;
      clubArm.rotation.x = -0.25 + Math.sin(phase) * 0.22 - bashAnim * 0.82;
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x7ef2a8);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 6. ACOLYTE -> SPORE SHAMAN
 * Levitating jade-gold mystic wearing a feathered tribal mask, carrying a glowing
 * bioluminescent mushroom crook-staff, with a spinning chartreuse-gold calligraphic
 * rune halo (triggerAttack() cast).
 */
function buildSporeShamanRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const robeCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getSporeShamanRobeTexture(),
    rimColor: 0xc4ff58,
    rimStrength: 0.6,
    roughness: 0.64,
    waveAmplitude: 0.115,
    hemAtZeroV: true,
  });
  const goldMat = makeMat(0xf4cd66, {
    emissive: 0xb07c18,
    emissiveIntensity: 0.36,
    roughness: 0.25,
    metalness: 0.66,
  });
  const maskJadeMat = makeMat(0x2e8560, {
    emissive: 0x164a34,
    emissiveIntensity: 0.22,
    roughness: 0.38,
  });
  const featherMat = makeMat(0x46c982, {
    emissive: 0x22784a,
    emissiveIntensity: 0.32,
    roughness: 0.4,
  });
  const sporeGlowMat = makeMat(0xe2ff78, {
    emissive: 0xb6ff38,
    emissiveIntensity: 1.55,
    roughness: 0.14,
  });
  const woodStaffMat = makeMat(0x5c3e26, { roughness: 0.72 });

  // Elongated levitating jade-gold shaman robe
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

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.038, 8, 20),
    goldMat,
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.5;
  body.add(collar);

  // Feathered tribal mask head
  const head = new THREE.Group();
  head.position.set(0, 1.72, 0.02);
  body.add(head);

  const hood = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 14, 12),
    makeMat(0x123b30, { roughness: 0.7 }),
  );
  hood.scale.set(0.92, 1.1, 1.0);
  head.add(hood);

  const mask = buildTribalSymbolicMask(
    maskJadeMat,
    goldMat,
    sporeGlowMat,
    0.92,
  );
  mask.position.set(0, -0.01, 0.12);
  head.add(mask);

  // Fan of 5 golden-emerald shaman headdress feathers
  const plumeGeo = new THREE.ConeGeometry(0.052, 0.38, 6);
  for (let i = -2; i <= 2; i++) {
    const plume = new THREE.Mesh(
      plumeGeo,
      Math.abs(i) % 2 === 0 ? goldMat : featherMat,
    );
    plume.scale.set(0.72, 1.0 + (2 - Math.abs(i)) * 0.12, 0.34);
    plume.position.set(i * 0.11, 0.32 - Math.abs(i) * 0.04, -0.02);
    plume.rotation.z = -i * 0.38;
    plume.rotation.x = -0.12;
    head.add(plume);
  }

  // Spinning chartreuse-gold calligraphic rune halo behind shoulders
  const haloMat = new THREE.MeshBasicMaterial({
    map: getJourneyRuneHaloTexture(),
    color: 0xc8ff5e,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const sporeHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(1.52, 1.52),
    haloMat,
  );
  sporeHalo.position.set(0, 1.62, -0.26);
  sporeHalo.userData.noShadow = true;
  body.add(sporeHalo);

  // Glowing Bioluminescent Mushroom Crook-Staff
  const staffArm = new THREE.Group();
  staffArm.position.set(0.38, 1.3, 0.18);

  const staffCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -1.08, 0),
    new THREE.Vector3(0, 0.62, 0),
    new THREE.Vector3(0.02, 0.98, 0.08),
    new THREE.Vector3(0.02, 1.18, 0.24),
    new THREE.Vector3(0.02, 1.06, 0.38),
  ]);
  const staffMesh = new THREE.Mesh(
    new THREE.TubeGeometry(staffCurve, 18, 0.032, 7, false),
    woodStaffMat,
  );

  // Bioluminescent umbrella mushroom lantern hanging from the crook
  const mushroomCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    sporeGlowMat,
  );
  mushroomCap.position.set(0.02, 0.88, 0.32);

  const mushroomGills = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.05, 0.12, 10),
    goldMat,
  );
  mushroomGills.position.set(0.02, 0.82, 0.32);

  const sporeOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.09, 0),
    sporeGlowMat,
  );
  sporeOrb.position.set(0.02, 0.68, 0.32);

  const sporeGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xc2ff4a,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  sporeGlow.position.set(0.02, 0.86, 0.32);
  sporeGlow.scale.set(1.05, 1.05, 1);

  staffArm.add(staffMesh, mushroomCap, mushroomGills, sporeOrb, sporeGlow);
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
      sporeHalo.rotation.z += dt * (1.0 + castAnim * 2.2);
      sporeOrb.rotation.y += dt * 3.6;
      staffArm.rotation.x = -0.14 - castAnim * 0.58;
      sporeGlow.scale.setScalar(1.05 + castAnim * 0.52);
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0xc2ff4a);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

/**
 * 7. WARLORD -> OVERGROWTH TITAN (JUNGLE TEMPLE SOVEREIGN COLOSSUS)
 * Colossal levitating jungle temple sovereign crowned with gilded banyan-branch
 * antlers, ivory-jade ceremonial mask, monumental flowering Vine-Scepter, and
 * two huge counter-rotating emerald-and-gold calligraphic runic halos
 * (triggerAttack() slams scepter!).
 */
function buildOvergrowthTitanRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const sovereignCloth = createJourneyClothMaterial({
    color: 0xffffff,
    map: getOvergrowthTitanRobeTexture(),
    rimColor: 0x8ef7a8,
    rimStrength: 0.64,
    roughness: 0.52,
    metalness: 0.16,
    waveAmplitude: 0.095,
    hemAtZeroV: true,
  });
  const goldMat = makeMat(0xf5cc62, {
    emissive: 0xb87f1a,
    emissiveIntensity: 0.4,
    roughness: 0.24,
    metalness: 0.72,
  });
  const ivoryVeilMat = makeMat(0xe5eed8, {
    roughness: 0.58,
    side: THREE.DoubleSide,
  });
  const maskIvoryJadeMat = makeMat(0xdbf2de, {
    emissive: 0x62d48c,
    emissiveIntensity: 0.22,
    roughness: 0.28,
  });
  const vineMat = makeMat(0x257845, {
    emissive: 0x164f2c,
    emissiveIntensity: 0.34,
    roughness: 0.52,
  });
  const titanGlowMat = makeMat(0xd2ffbe, {
    emissive: 0x52f592,
    emissiveIntensity: 1.7,
    roughness: 0.12,
  });

  // Towering flared temple-ivory & jade-gold sovereign robe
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

  // Broad gilded temple shoulder mantle + blooming emerald shoulder lotus buds
  const mantlePts = [
    new THREE.Vector2(1.08, 2.02),
    new THREE.Vector2(0.9, 2.36),
    new THREE.Vector2(0.56, 2.64),
    new THREE.Vector2(0.32, 2.74),
  ];
  const mantle = new THREE.Mesh(
    new THREE.LatheGeometry(mantlePts, 22),
    goldMat,
  );
  body.add(mantle);

  const budGeo = new THREE.OctahedronGeometry(0.19, 0);
  const budL = new THREE.Mesh(budGeo, titanGlowMat);
  budL.scale.set(0.85, 1.35, 0.85);
  budL.position.set(-0.92, 2.64, 0.04);
  budL.rotation.z = 0.36;
  const budR = budL.clone();
  budR.position.x = 0.92;
  budR.rotation.z = -0.36;
  body.add(budL, budR);

  // Regal draped veil + Ivory-Jade Ceremonial Mask + Gilded Banyan-Branch Antlers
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
    ivoryVeilMat,
  );
  headVeil.position.z = -0.05;
  headGroup.add(headVeil);

  const mask = buildTribalSymbolicMask(
    maskIvoryJadeMat,
    goldMat,
    titanGlowMat,
    1.5,
  );
  mask.position.set(0, 0.02, 0.24);
  headGroup.add(mask);

  // Sovereign gilded crown band + sweeping multi-forked banyan-branch antlers
  const crownBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.33, 0.22, 10),
    goldMat,
  );
  crownBand.position.set(0, 0.36, 0.02);
  headGroup.add(crownBand);

  const mainAntlerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.2, 0.4, 0.04),
    new THREE.Vector3(0.48, 0.68, 0.02),
    new THREE.Vector3(0.76, 1.02, -0.04),
    new THREE.Vector3(0.68, 1.32, 0.04),
  ]);
  const tineCurveA = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.48, 0.68, 0.02),
    new THREE.Vector3(0.42, 1.02, 0.08),
    new THREE.Vector3(0.3, 1.24, 0.12),
  ]);
  const tineCurveB = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.68, 0.94, -0.02),
    new THREE.Vector3(0.92, 1.08, -0.06),
  ]);

  const mainAntlerGeo = new THREE.TubeGeometry(mainAntlerCurve, 12, 0.048, 7, false);
  const tineGeoA = new THREE.TubeGeometry(tineCurveA, 8, 0.032, 6, false);
  const tineGeoB = new THREE.TubeGeometry(tineCurveB, 6, 0.028, 6, false);
  const blossomGeo = new THREE.OctahedronGeometry(0.078, 0);

  for (const side of [-1, 1]) {
    const antlerGroup = new THREE.Group();
    const mainBranch = new THREE.Mesh(mainAntlerGeo, goldMat);
    const tineA = new THREE.Mesh(tineGeoA, goldMat);
    const tineB = new THREE.Mesh(tineGeoB, goldMat);

    const leafA = new THREE.Mesh(blossomGeo, titanGlowMat);
    leafA.position.set(0.68, 1.34, 0.04);
    const leafB = new THREE.Mesh(blossomGeo, titanGlowMat);
    leafB.scale.setScalar(0.8);
    leafB.position.set(0.3, 1.26, 0.12);
    const leafC = new THREE.Mesh(blossomGeo, titanGlowMat);
    leafC.scale.setScalar(0.72);
    leafC.position.set(0.94, 1.1, -0.06);

    antlerGroup.add(mainBranch, tineA, tineB, leafA, leafB, leafC);
    if (side < 0) antlerGroup.scale.x = -1;
    headGroup.add(antlerGroup);
  }

  // Colossal draped ceremonial sleeves & gilded hands
  const sleeveGeo = new THREE.ConeGeometry(0.34, 1.05, 12, 1, true);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.88, 2.38, 0.06);
  const sleeveL = new THREE.Mesh(sleeveGeo, ivoryVeilMat);
  sleeveL.position.y = -0.42;
  const cuffL = new THREE.Mesh(
    new THREE.TorusGeometry(0.33, 0.04, 8, 16),
    goldMat,
  );
  cuffL.rotation.x = Math.PI / 2;
  cuffL.position.y = -0.92;
  const handL = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 8),
    goldMat,
  );
  handL.position.y = -1.0;
  leftArm.add(sleeveL, cuffL, handL);
  body.add(leftArm);

  // Right arm gripping the Monumental Flowering Vine-Scepter
  const rightArm = new THREE.Group();
  rightArm.position.set(0.94, 2.38, 0.14);
  const sleeveR = new THREE.Mesh(sleeveGeo, ivoryVeilMat);
  sleeveR.position.y = -0.42;
  const cuffR = cuffL.clone();
  const handR = handL.clone();
  rightArm.add(sleeveR, cuffR, handR);

  const scepter = new THREE.Group();
  scepter.position.set(0.12, -0.95, 0.18);

  const scepterShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.054, 0.066, 3.45, 10),
    goldMat,
  );
  scepterShaft.position.y = 0.48;

  // Climbing emerald vine helix spiraling up the scepter shaft
  const helixPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const angle = t * Math.PI * 5;
    helixPts.push(
      new THREE.Vector3(
        Math.cos(angle) * 0.088,
        -0.95 + t * 2.95,
        Math.sin(angle) * 0.088,
      ),
    );
  }
  const vineSpiral = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(helixPts),
      28,
      0.026,
      6,
      false,
    ),
    vineMat,
  );

  // Blooming Golden-Emerald Lotus Crown atop the Vine-Scepter
  const lotusGroup = new THREE.Group();
  lotusGroup.position.set(0, 2.22, 0);

  const petalGeo = new THREE.ConeGeometry(0.13, 0.48, 5);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const petalPivot = new THREE.Group();
    petalPivot.rotation.y = a;
    const petal = new THREE.Mesh(petalGeo, i % 2 === 0 ? goldMat : vineMat);
    petal.scale.set(0.95, 1.0, 0.42);
    petal.position.set(0, 0.18, 0.22);
    petal.rotation.x = 0.62;
    petalPivot.add(petal);
    lotusGroup.add(petalPivot);
  }

  const lotusCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    titanGlowMat,
  );
  lotusCore.scale.set(0.88, 1.5, 0.88);
  lotusCore.position.y = 0.26;

  const scepterGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x8ef7a4,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  scepterGlow.position.y = 0.26;
  scepterGlow.scale.set(2.1, 2.1, 1);

  lotusGroup.add(lotusCore, scepterGlow);
  scepter.add(scepterShaft, vineSpiral, lotusGroup);
  rightArm.add(scepter);
  body.add(rightArm);

  // TWO HUGE COUNTER-ROTATING EMERALD-AND-GOLD CALLIGRAPHIC RUNIC HALOS
  const runeTex = getJourneyRuneHaloTexture();

  // 1) Vertical emerald shoulder halo
  const haloMatA = new THREE.MeshBasicMaterial({
    map: runeTex,
    color: 0x7ef7a8,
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

  // 2) Horizontal counter-rotating golden hem ring
  const haloMatB = new THREE.MeshBasicMaterial({
    map: runeTex,
    color: 0xf7d86e,
    transparent: true,
    opacity: 0.84,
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

      // Counter-rotating emerald & gold runic halos
      verticalHalo.rotation.z -= dt * (0.48 + slamAnim * 0.9);
      horizontalHalo.rotation.z += dt * (0.72 + slamAnim * 1.1);
      lotusCore.rotation.y += dt * (1.8 + slamAnim * 5.0);

      // 3-stage Flowering Vine-Scepter slam: windup -> downward slam -> recovery
      let armPitch = -0.14;
      let scepterPitch = 0.08;
      let torsoPitch = 0;
      if (slamAnim > 0) {
        const t = 1 - slamAnim;
        if (t < 0.35) {
          const w = Math.sin((t / 0.35) * (Math.PI / 2));
          armPitch = -0.14 - w * 0.58;
          scepterPitch = 0.08 - w * 0.42;
          torsoPitch = -w * 0.08;
        } else if (t < 0.65) {
          const u = (t - 0.35) / 0.3;
          const s = u * u * (3 - 2 * u);
          armPitch = -0.72 + s * 1.1;
          scepterPitch = -0.34 + s * 1.38;
          torsoPitch = -0.08 + s * 0.24;
        } else {
          const r = (t - 0.65) / 0.35;
          const s = r * r * (3 - 2 * r);
          armPitch = 0.38 - s * 0.52;
          scepterPitch = 1.04 - s * 0.96;
          torsoPitch = 0.16 - s * 0.16;
        }
      }

      body.rotation.x = torsoPitch;
      rightArm.rotation.x = armPitch;
      scepter.rotation.x = scepterPitch;
      leftArm.rotation.x =
        Math.sin(phase * 0.8) * 0.14 + Math.sin(slamAnim * Math.PI) * 0.24;
      scepterGlow.scale.setScalar(2.1 + Math.sin(slamAnim * Math.PI) * 1.15);
    },
    setHitFlash(active) {
      applyFlash(flashRecords, active, 0x8ef7a8);
    },
    dispose() {
      disposeObjectTree(root);
    },
  };
}

export function buildRainforestEnemyRig(kind: EnemyKind): CharacterRig {
  switch (kind) {
    case 'raider':
      return buildVineWraithRig();
    case 'jackal':
      return buildCanopyPantherRig();
    case 'viper':
      return buildEmeraldBoaRig();
    case 'scorpion':
      return buildJadeMantisRig();
    case 'juggernaut':
      return buildMossGolemSentinelRig();
    case 'acolyte':
      return buildSporeShamanRig();
    case 'warlord':
      return buildOvergrowthTitanRig();
  }
}
