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
 * Shared 3-step cel-shading ramp (crisp Hades / Wind Waker shadow, midtone, and sunlit highlight).
 */
export function getToonGradientMap(): THREE.DataTexture {
  if (sharedGradientMap) return sharedGradientMap;
  const colors = new Uint8Array([
    108, 108, 118, 255, // Deep stylized shadow step
    196, 196, 202, 255, // Warm midtone step
    255, 255, 255, 255, // Crisp sunlit highlight step
  ]);
  const tex = new THREE.DataTexture(colors, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedGradientMap = tex;
  return tex;
}

export function makeCelMat(
  color: number,
  opts?: {
    map?: THREE.Texture;
    alphaMap?: THREE.Texture;
    alphaTest?: number;
    emissive?: number;
    emissiveIntensity?: number;
    side?: THREE.Side;
    transparent?: boolean;
    opacity?: number;
  },
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradientMap(),
    map: opts?.map ?? null,
    alphaMap: opts?.alphaMap ?? null,
    alphaTest: opts?.alphaTest ?? 0,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    side: opts?.side ?? THREE.FrontSide,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
  });
}

/**
 * Attaches crisp inverted-hull dark ink outlines to solid meshes under `root`,
 * skipping translucent VFX, contact shadows, halos, and meshes flagged `noOutline`.
 */
export function addCelOutline(
  root: THREE.Object3D,
  thickness = 0.045,
  outlineColor = 0x1a111f,
): void {
  const outlineMat = new THREE.MeshBasicMaterial({
    color: outlineColor,
    side: THREE.BackSide,
  });

  const targets: THREE.Mesh[] = [];
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    if (child.userData.noOutline || child.userData.noShadow || child.userData.isOutline) {
      return;
    }
    const mat = Array.isArray(child.material) ? child.material[0] : child.material;
    if (!mat) return;
    if (mat.transparent && (mat.opacity < 0.85 || mat.blending === THREE.AdditiveBlending)) {
      return;
    }
    targets.push(child);
  });

  for (const mesh of targets) {
    const outline = new THREE.Mesh(mesh.geometry, outlineMat);
    outline.userData.isOutline = true;
    outline.userData.noShadow = true;
    outline.userData.sharedGeo = true;
    outline.scale.setScalar(1 + thickness);
    mesh.add(outline);
  }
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
      r.material.emissiveIntensity = 0.65;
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
