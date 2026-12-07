import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { DRACO_DECODER_PATH } from '../game/constants';

export type HumanoidModelKey =
  | 'hero'
  | 'raider'
  | 'juggernaut'
  | 'acolyte'
  | 'warlord';

export const HUMANOID_MODEL_URLS: Record<HumanoidModelKey, string> = {
  hero: './assets/models/desert-warrior.glb',
  raider: './assets/models/raider.glb',
  juggernaut: './assets/models/juggernaut.glb',
  acolyte: './assets/models/acolyte.glb',
  warlord: './assets/models/warlord.glb',
};

export interface CachedGlbTemplate {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const templateCache = new Map<HumanoidModelKey, CachedGlbTemplate>();
const inflightLoads = new Map<
  HumanoidModelKey,
  Promise<CachedGlbTemplate | null>
>();

let sharedLoader: GLTFLoader | null = null;

function getLoader(): GLTFLoader {
  if (sharedLoader) return sharedLoader;
  const draco = new DRACOLoader();
  draco.setDecoderPath(DRACO_DECODER_PATH);
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  sharedLoader = loader;
  return loader;
}

export function getCachedTemplate(
  key: HumanoidModelKey,
): CachedGlbTemplate | null {
  return templateCache.get(key) ?? null;
}

export function loadGlbTemplate(
  key: HumanoidModelKey,
): Promise<CachedGlbTemplate | null> {
  const existing = templateCache.get(key);
  if (existing) return Promise.resolve(existing);

  const pending = inflightLoads.get(key);
  if (pending) return pending;

  const url = HUMANOID_MODEL_URLS[key];
  const promise = getLoader()
    .loadAsync(url)
    .then((gltf: GLTF) => {
      const entry: CachedGlbTemplate = {
        scene: gltf.scene,
        animations: gltf.animations,
      };
      templateCache.set(key, entry);
      inflightLoads.delete(key);
      return entry;
    })
    .catch(() => {
      inflightLoads.delete(key);
      return null;
    });

  inflightLoads.set(key, promise);
  return promise;
}

export function preloadAllHumanoidModels(): Promise<void> {
  const keys: HumanoidModelKey[] = [
    'hero',
    'raider',
    'juggernaut',
    'acolyte',
    'warlord',
  ];
  return Promise.all(keys.map((k) => loadGlbTemplate(k))).then(() => undefined);
}

/**
 * Clones a cached skeletal GLB cleanly via SkeletonUtils with per-instance
 * cloned materials so hit-flashes and palette tints never bleed across units.
 */
export function cloneSkinnedTemplate(template: CachedGlbTemplate): THREE.Object3D {
  const clone = SkeletonUtils.clone(template.scene);
  clone.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (Array.isArray(child.material)) {
        child.material = child.material.map((m) => m.clone());
      } else if (child.material) {
        child.material = child.material.clone();
      }
    }
  });
  return clone;
}
