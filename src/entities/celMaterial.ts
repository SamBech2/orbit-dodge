import * as THREE from 'three';
import { PALETTE } from '../game/constants';

export interface CelFlashRecord {
  material: THREE.MeshToonMaterial | THREE.MeshStandardMaterial;
  baseColor: number;
  baseEmissive: number;
  baseEmissiveIntensity: number;
}

let sharedGradientMap: THREE.DataTexture | null = null;

/**
 * Legacy toon gradient ramp kept for compatibility if any caller explicitly
 * requests it; default entity shading now uses Vibrant Stylized PBR.
 */
export function getToonGradientMap(): THREE.DataTexture {
  if (sharedGradientMap) return sharedGradientMap;
  const colors = new Uint8Array([
    108, 108, 118, 255,
    196, 196, 202, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(colors, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedGradientMap = tex;
  return tex;
}

/**
 * Creates a Vibrant Nintendo / Zelda-Style Stylized PBR material that catches
 * HDR sky-bounce IBL reflections, warm sunlight specular highlights, and crisp
 * real-time shadows cleanly without flat lo-fi banding.
 */
export function makeCelMat(
  color: number,
  opts?: {
    map?: THREE.Texture;
    normalMap?: THREE.Texture;
    alphaMap?: THREE.Texture;
    alphaTest?: number;
    roughness?: number;
    metalness?: number;
    emissive?: number;
    emissiveIntensity?: number;
    envMapIntensity?: number;
    side?: THREE.Side;
    transparent?: boolean;
    opacity?: number;
  },
): THREE.MeshStandardMaterial {
  const hasStrongEmissive = (opts?.emissiveIntensity ?? 0) > 0.35;
  return new THREE.MeshStandardMaterial({
    color,
    map: opts?.map ?? null,
    normalMap: opts?.normalMap ?? null,
    alphaMap: opts?.alphaMap ?? null,
    alphaTest: opts?.alphaTest ?? 0,
    roughness: opts?.roughness ?? (hasStrongEmissive ? 0.32 : 0.48),
    metalness: opts?.metalness ?? (hasStrongEmissive ? 0.16 : 0.08),
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    envMapIntensity: opts?.envMapIntensity ?? 1.15,
    side: opts?.side ?? THREE.FrontSide,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
  });
}

/**
 * Disabled under Vibrant Stylized PBR: crisp PBR specular rims, HDR sky bounce,
 * and 2048px real-time shadows define clean silhouettes without chunky black
 * inverted-hull outline rings.
 */
export function addCelOutline(
  _root: THREE.Object3D,
  _thickness = 0.045,
  _outlineColor = 0x1a111f,
): void {
  // Intentionally a no-op under Vibrant Nintendo/Zelda PBR lighting
}

export function enableCelShadows(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (
      child instanceof THREE.Mesh &&
      !child.userData.noShadow &&
      !child.userData.isOutline
    ) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

export function collectCelFlashRecords(root: THREE.Object3D): CelFlashRecord[] {
  const seen = new Set<THREE.Material>();
  const records: CelFlashRecord[] = [];
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || child.userData.isOutline) return;
    const mats = Array.isArray(child.material)
      ? child.material
      : [child.material];
    for (const m of mats) {
      if (
        (m instanceof THREE.MeshToonMaterial ||
          m instanceof THREE.MeshStandardMaterial) &&
        !seen.has(m)
      ) {
        seen.add(m);
        records.push({
          material: m,
          baseColor: m.color.getHex(),
          baseEmissive: m.emissive.getHex(),
          baseEmissiveIntensity: m.emissiveIntensity,
        });
      }
    }
  });
  return records;
}

export function applyCelFlash(
  records: CelFlashRecord[],
  active: boolean,
  tintColor: number,
): void {
  for (const r of records) {
    if (active) {
      r.material.color.setHex(PALETTE.hitFlash);
      r.material.emissive.setHex(tintColor);
      r.material.emissiveIntensity = 0.85;
    } else {
      r.material.color.setHex(r.baseColor);
      r.material.emissive.setHex(r.baseEmissive);
      r.material.emissiveIntensity = r.baseEmissiveIntensity;
    }
  }
}

export function disposeCelObjectTree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (!child.userData.sharedGeo) {
        geos.add(child.geometry);
      }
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
