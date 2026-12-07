import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { PALETTE } from '../game/constants';
import { getContactShadowTexture } from '../game/textures';
import type { BiomeId } from '../game/types';
import {
  applyCelFlash,
  collectCelFlashRecords,
  getToonGradientMap,
} from './celMaterial';
import { buildConcept2BHeroRig } from './heroModels';
import type { CharacterRig } from './models';

/**
 * Expected asset paths under `public/assets/models/`:
 *  - Per-biome override: `/assets/models/hero-desert.glb`, `/assets/models/hero-tundra.glb`, etc.
 *  - Shared default hero: `/assets/models/hero.glb`
 *
 * Any valid rigged `.glb` (from Meshy.ai, Tripo3D, Mixamo/Blender, KayKit, Quaternius)
 * dropped at one of those paths is automatically normalized to 1.95u height, grounded
 * at y = 0, cel-shaded with its embedded texture, and animated via THREE.AnimationMixer!
 */
const HERO_TARGET_HEIGHT = 1.98;

const BIOME_FLASH_TINTS: Record<Exclude<BiomeId, 'waterworld'>, number> = {
  desert: PALETTE.player,
  tundra: 0x7eeeff,
  rainforest: 0x46c992,
  alpine: 0x6ec8ff,
  volcanic: 0xff6b3d,
};

const BIOME_SUBTLE_TINTS: Record<Exclude<BiomeId, 'waterworld'>, number> = {
  desert: 0xffffff,
  tundra: 0xd8f1ff,
  rainforest: 0xdfffe8,
  alpine: 0xe6f4ff,
  volcanic: 0xffe4d6,
};

interface CachedGlbAsset {
  gltf: GLTF | null;
  promise: Promise<GLTF | null>;
}

const gltfLoader = new GLTFLoader();
const glbCache = new Map<string, CachedGlbAsset>();

function loadGlbCached(url: string): Promise<GLTF | null> {
  const existing = glbCache.get(url);
  if (existing) return existing.promise;

  const entry: CachedGlbAsset = {
    gltf: null,
    promise: fetch(url, { method: 'HEAD' })
      .then((res) => {
        if (!res.ok) return null;
        const ct = res.headers.get('content-type') ?? '';
        // Vite dev/preview serves index.html (text/html) for missing files — ignore HTML 200 fallbacks!
        if (ct.includes('text/html')) return null;
        return new Promise<GLTF | null>((resolve) => {
          gltfLoader.load(
            url,
            (gltf) => {
              entry.gltf = gltf;
              resolve(gltf);
            },
            undefined,
            () => resolve(null),
          );
        });
      })
      .catch(() => null),
  };

  glbCache.set(url, entry);
  return entry.promise;
}

function findClipByKeywords(
  clips: THREE.AnimationClip[],
  keywords: string[],
): THREE.AnimationClip | null {
  for (const kw of keywords) {
    const exact = clips.find((c) => c.name.toLowerCase().includes(kw));
    if (exact) return exact;
  }
  return null;
}

function findUpperSpineBone(root: THREE.Object3D): THREE.Bone | null {
  let candidate: THREE.Bone | null = null;
  root.traverse((obj) => {
    if (candidate) return;
    if (obj instanceof THREE.Bone) {
      const n = obj.name.toLowerCase();
      if (
        n.includes('spine1') ||
        n.includes('spine2') ||
        n.includes('upperchest') ||
        n.includes('chest')
      ) {
        candidate = obj;
      }
    }
  });
  return candidate;
}

/**
 * Instantiates a cloned, cel-shaded, normalized skeletal 3D CharacterRig from a
 * loaded GLTF asset, complete with Idle <-> Run crossfading via AnimationMixer,
 * optional attack clip trigger, upper-spine aim twist, and hit flash.
 */
function instantiateSkeletalRig(
  gltf: GLTF,
  biomeId: Exclude<BiomeId, 'waterworld'>,
  applyBiomeTint: boolean,
): CharacterRig {
  const root = new THREE.Group();
  const modelHolder = new THREE.Group();
  root.add(modelHolder);

  // SkeletonUtils.clone preserves SkinnedMesh bone bindings across instances!
  const clonedScene = SkeletonUtils.clone(gltf.scene);
  modelHolder.add(clonedScene);

  // Convert embedded PBR materials into crisp 3-step cel-shaded MeshToonMaterials
  // while strictly preserving every mesh's embedded diffuse texture & skinning!
  const biomeTintColor = new THREE.Color(
    applyBiomeTint ? BIOME_SUBTLE_TINTS[biomeId] : 0xffffff,
  );
  const ownedMaterials: THREE.Material[] = [];

  clonedScene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;

    const convertOne = (mat: THREE.Material): THREE.Material => {
      if (
        mat instanceof THREE.MeshStandardMaterial ||
        mat instanceof THREE.MeshPhysicalMaterial ||
        mat instanceof THREE.MeshPhongMaterial
      ) {
        const toon = new THREE.MeshToonMaterial({
          color: mat.color.clone().multiply(biomeTintColor),
          map: mat.map ?? null,
          gradientMap: getToonGradientMap(),
          emissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
          emissiveIntensity: mat.emissiveIntensity ?? 0,
          transparent: mat.transparent,
          opacity: mat.opacity,
          alphaTest: mat.alphaTest,
          side: mat.side,
        });
        ownedMaterials.push(toon);
        return toon;
      }
      return mat;
    };

    if (Array.isArray(child.material)) {
      child.material = child.material.map(convertOne);
    } else if (child.material) {
      child.material = convertOne(child.material);
    }
  });

  // Normalize arbitrary Meshy / Tripo / Mixamo / Blender scale & anchor boots at y = 0
  clonedScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clonedScene);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const height = Math.max(0.01, size.y);
  const scale = HERO_TARGET_HEIGHT / height;
  clonedScene.scale.multiplyScalar(scale);
  clonedScene.position.set(
    -center.x * scale,
    -box.min.y * scale,
    -center.z * scale,
  );

  // Soft ground contact shadow beneath the hero's boots
  const shadowGeo = new THREE.PlaneGeometry(1.65, 1.65);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.028;
  root.add(shadow);

  // Set up AnimationMixer & auto-discover Idle, Run, and Attack clips
  const mixer = new THREE.AnimationMixer(clonedScene);
  const clips = gltf.animations ?? [];
  const idleClip =
    findClipByKeywords(clips, ['idle', 'stand', 'breath', 'wait']) ??
    clips[0] ??
    null;
  const runClip =
    findClipByKeywords(clips, ['run', 'sprint', 'jog', 'walk', 'move']) ??
    (clips.length > 1 ? clips[1] : null);
  const attackClip = findClipByKeywords(clips, [
    'shoot',
    'bow',
    'attack',
    'fire',
    'cast',
    'slash',
  ]);

  const idleAction = idleClip ? mixer.clipAction(idleClip) : null;
  const runAction = runClip ? mixer.clipAction(runClip) : null;
  const attackAction = attackClip ? mixer.clipAction(attackClip) : null;

  if (idleAction) {
    idleAction.play();
  } else if (runAction) {
    runAction.play();
  }
  if (attackAction) {
    attackAction.setLoop(THREE.LoopOnce, 1);
    attackAction.clampWhenFinished = false;
  }

  const spineBone = findUpperSpineBone(clonedScene);
  const flashRecords = collectCelFlashRecords(clonedScene);
  const flashTint = BIOME_FLASH_TINTS[biomeId];

  let activeLoco: 'idle' | 'run' = 'idle';
  let aimYawOffset = 0;
  let smoothedAimYaw = 0;
  let attackPunch = 0;
  let fallbackPhase = 0;

  return {
    root,
    setAimYawOffset(deltaYaw: number) {
      aimYawOffset = THREE.MathUtils.clamp(deltaYaw, -1.5, 1.5);
    },
    triggerAttack() {
      attackPunch = 1.0;
      if (attackAction) {
        attackAction.reset();
        attackAction.fadeIn(0.06).play();
      }
    },
    updateAnim(moveSpeed, dt, attackPulse = 0) {
      const speedNorm = Math.min(1, moveSpeed / 6.5);
      attackPunch = Math.max(0, attackPunch - dt * 5.2);
      const pulse = Math.max(attackPunch, attackPulse);

      // Smooth Idle <-> Run skeletal crossfade
      if (idleAction && runAction && idleAction !== runAction) {
        const wantRun = moveSpeed > 0.45;
        if (wantRun && activeLoco !== 'run') {
          activeLoco = 'run';
          runAction.reset().setEffectiveWeight(1).play();
          idleAction.crossFadeTo(runAction, 0.16, false);
        } else if (!wantRun && activeLoco !== 'idle') {
          activeLoco = 'idle';
          idleAction.reset().setEffectiveWeight(1).play();
          runAction.crossFadeTo(idleAction, 0.18, false);
        }
        runAction.setEffectiveTimeScale(0.75 + speedNorm * 0.65);
      } else if (clips.length === 0) {
        // Graceful fallback motion if user uploads an unrigged static .glb first
        fallbackPhase += dt * (4.5 + moveSpeed * 1.5);
        modelHolder.position.y = Math.abs(Math.sin(fallbackPhase)) * 0.12 * speedNorm;
        modelHolder.rotation.z = Math.sin(fallbackPhase) * 0.07 * speedNorm;
      }

      mixer.update(dt);

      // Subtle upper-torso aim twist while running (aim-while-running feel!)
      smoothedAimYaw += (aimYawOffset - smoothedAimYaw) * Math.min(1, dt * 16);
      if (spineBone) {
        spineBone.rotation.y += smoothedAimYaw * 0.48;
      } else {
        modelHolder.rotation.y = smoothedAimYaw * 0.35;
      }

      // Subtle forward lean on attack recoil
      modelHolder.rotation.x = speedNorm * 0.08 - pulse * 0.07;
    },
    setHitFlash(active) {
      applyCelFlash(flashRecords, active, flashTint);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(clonedScene);
      shadowGeo.dispose();
      shadowMat.dispose();
      ownedMaterials.forEach((m) => m.dispose());
    },
  };
}

/**
 * Builds the Hero CharacterRig for any land biome:
 * - Immediately mounts a live rigged 3D `.glb` if `/assets/models/hero-<biome>.glb`
 *   or `/assets/models/hero.glb` exists (hot-swapping seamlessly as soon as the
 *   async GLB finishes loading on first boot!).
 * - Falls back cleanly to the Concept 2B 2.5D rig when no `.glb` is present.
 */
export function buildGlbOrFallbackHeroRig(
  biomeId: Exclude<BiomeId, 'waterworld'>,
): CharacterRig {
  const biomeUrl = `/assets/models/hero-${biomeId}.glb`;
  const sharedUrl = '/assets/models/hero.glb';

  // Fast synchronous path if GLB is already cached in memory
  const cachedBiome = glbCache.get(biomeUrl)?.gltf;
  if (cachedBiome) {
    return instantiateSkeletalRig(cachedBiome, biomeId, false);
  }
  const cachedShared = glbCache.get(sharedUrl)?.gltf;
  if (cachedShared) {
    return instantiateSkeletalRig(cachedShared, biomeId, true);
  }

  // Wrapper rig: renders fallback immediately and hot-swaps to the rigged 3D GLB once loaded
  const wrapperRoot = new THREE.Group();
  let activeRig: CharacterRig = buildConcept2BHeroRig(biomeId);
  wrapperRoot.add(activeRig.root);

  let disposed = false;
  let lastAimYaw = 0;
  let lastHitFlash = false;

  void (async () => {
    const biomeGltf = await loadGlbCached(biomeUrl);
    if (disposed) return;
    const resolvedGltf = biomeGltf ?? (await loadGlbCached(sharedUrl));
    if (disposed || !resolvedGltf) return;

    const skeletalRig = instantiateSkeletalRig(
      resolvedGltf,
      biomeId,
      !biomeGltf,
    );
    skeletalRig.setAimYawOffset?.(lastAimYaw);
    skeletalRig.setHitFlash(lastHitFlash);

    wrapperRoot.remove(activeRig.root);
    activeRig.dispose();
    activeRig = skeletalRig;
    wrapperRoot.add(activeRig.root);
  })();

  return {
    root: wrapperRoot,
    setAimYawOffset(deltaYaw: number) {
      lastAimYaw = deltaYaw;
      activeRig.setAimYawOffset?.(deltaYaw);
    },
    triggerAttack() {
      activeRig.triggerAttack?.();
    },
    updateAnim(moveSpeed, dt, attackPulse) {
      activeRig.updateAnim(moveSpeed, dt, attackPulse);
    },
    setHitFlash(active) {
      lastHitFlash = active;
      activeRig.setHitFlash(active);
    },
    dispose() {
      disposed = true;
      activeRig.dispose();
    },
  };
}
