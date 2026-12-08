import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { PALETTE } from '../game/constants';
import {
  getContactShadowTexture,
  getGlowSpriteTexture,
} from '../game/textures';
import type { BiomeId } from '../game/types';
import {
  applyCelFlash,
  collectCelFlashRecords,
  disposeCelObjectTree,
  makeCelMat,
} from './celMaterial';
import { buildConcept2BHeroRig } from './heroModels';
import type { CharacterRig } from './models';

/**
 * Expected asset paths under `public/assets/models/`:
 *  - Per-biome rigged 3D hero: `/assets/models/hero-desert.glb`, `/assets/models/hero-tundra.glb`, etc.
 *  - Optional shared fallback: `/assets/models/hero.glb`
 *
 * Loads verified CC0 KayKit Adventurers (or any compatible rigged `.glb`),
 * applies 3-step cel-shading preserving embedded biome textures, attaches each
 * biome's glowing signature weapon onto the `handslotr` bone, and drives smooth
 * Idle <-> Run crossfading + upper-body-masked Attack animations via AnimationMixer.
 */
const HERO_TARGET_HEIGHT = 2.08;
const KAYKIT_CANONICAL_BODY_HEIGHT = 2.25;

const BIOME_FLASH_TINTS: Record<Exclude<BiomeId, 'waterworld'>, number> = {
  desert: PALETTE.player,
  tundra: 0x7eeeff,
  rainforest: 0x46c992,
  alpine: 0x6ec8ff,
  volcanic: 0xff6b3d,
};

const BIOME_AURA_COLORS: Record<Exclude<BiomeId, 'waterworld'>, number> = {
  desert: 0xf2b84b,
  tundra: 0x5cd8f5,
  rainforest: 0x3ec978,
  alpine: 0x62c4ff,
  volcanic: 0xff5a22,
};

const BIOME_SUBTLE_TINTS: Record<Exclude<BiomeId, 'waterworld'>, number> = {
  desert: 0xffffff,
  tundra: 0xd8f1ff,
  rainforest: 0xdfffe8,
  alpine: 0xe6f4ff,
  volcanic: 0xffe4d6,
};

/**
 * Sanitized Three.js GLTFLoader bone names (dots removed by PropertyBinding)
 * belonging to the upper body, so attack clips play cleanly while legs keep running!
 */
const UPPER_BODY_BONES = new Set([
  'spine',
  'spine1',
  'spine2',
  'chest',
  'upperchest',
  'neck',
  'head',
  'upperarml',
  'lowerarml',
  'wristl',
  'handl',
  'handslotl',
  'upperarmr',
  'lowerarmr',
  'wristr',
  'handr',
  'handslotr',
  'elbowikl',
  'handikl',
  'elbowikr',
  'handikr',
]);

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

/**
 * Warms the in-memory GLB cache ahead of gameplay or biome portal transitions
 * so the skeletal 3D hero mounts synchronously without waiting on network I/O.
 */
export function preloadBiomeHeroGlb(
  biomeId: Exclude<BiomeId, 'waterworld'>,
): void {
  if (typeof window === 'undefined') return;
  void loadGlbCached(`/assets/models/hero-${biomeId}.glb`);
}

// Immediately warm the starting Desert hero on boot so Frame 0 is already 3D skeletal
if (typeof window !== 'undefined') {
  preloadBiomeHeroGlb('desert');
}

function findClipByKeywords(
  clips: THREE.AnimationClip[],
  keywords: string[],
): THREE.AnimationClip | null {
  for (const kw of keywords) {
    const exactName = clips.find((c) => c.name.toLowerCase() === kw);
    if (exactName) return exactName;
  }
  for (const kw of keywords) {
    const partial = clips.find((c) => c.name.toLowerCase().includes(kw));
    if (partial) return partial;
  }
  return null;
}

function createUpperBodyClip(
  clip: THREE.AnimationClip,
): THREE.AnimationClip {
  const filteredTracks = clip.tracks.filter((track) => {
    const lastDot = track.name.lastIndexOf('.');
    const nodeName = (lastDot > 0 ? track.name.slice(0, lastDot) : track.name)
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .toLowerCase();
    return UPPER_BODY_BONES.has(nodeName);
  });
  if (filteredTracks.length === 0) {
    return clip;
  }
  return new THREE.AnimationClip(
    `${clip.name}_UpperBody`,
    clip.duration,
    filteredTracks,
  );
}

function findBoneByNames(
  root: THREE.Object3D,
  names: string[],
): THREE.Bone | null {
  const wanted = new Set(names.map((n) => n.toLowerCase()));
  let found: THREE.Bone | null = null;
  root.traverse((obj) => {
    if (found) return;
    if (obj instanceof THREE.Bone) {
      const normalized = obj.name.replace(/\./g, '').toLowerCase();
      if (wanted.has(normalized)) {
        found = obj;
      }
    }
  });
  return found;
}

interface AttachedWeapon {
  group: THREE.Group;
  update?: (dt: number, attackPulse: number) => void;
}

/**
 * Builds each biome hero's glowing cel-shaded signature weapon, oriented to
 * KayKit's `handslotr` local bone frame:
 *  - Forward-aimed ranged weapons (Sun-Bow): `rotation.y = Math.PI / 2`, aiming along `+Z`
 *  - Polearms & Staves (Frost Lance, Storm Spear, Magma Staff): `rotation.y = Math.PI`, shaft along `+Y`
 */
function buildBiomeSignatureWeapon(
  biomeId: Exclude<BiomeId, 'waterworld'>,
): AttachedWeapon {
  const group = new THREE.Group();
  const glowTex = getGlowSpriteTexture();

  if (biomeId === 'desert') {
    // Golden Sun-Bow (forward-aiming along +Z inside handslotr)
    group.rotation.y = Math.PI / 2;
    group.position.set(0.02, 0.02, 0.08);

    const goldMat = makeCelMat(0xffd25a, {
      emissive: 0xc27a14,
      emissiveIntensity: 0.35,
    });
    const bronzeMat = makeCelMat(0x8c4e1c);
    const energyMat = new THREE.MeshBasicMaterial({
      color: 0xfff0a0,
      transparent: true,
      opacity: 0.92,
    });

    // Curved recurve bow arc (tilted slightly for stylish action-RPG silhouette)
    const bowArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.048, 8, 22, Math.PI * 1.12),
      goldMat,
    );
    bowArc.rotation.y = Math.PI / 2;
    bowArc.rotation.z = -Math.PI * 0.56;
    bowArc.position.set(0, 0, -0.22);
    group.add(bowArc);

    // Wrapped leather grip
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, 0.22, 8),
      bronzeMat,
    );
    grip.position.set(0, 0, 0.32);
    group.add(grip);

    // Luminous solar bowstring
    const bowstring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 1.06, 6),
      energyMat,
    );
    bowstring.position.set(0, 0, -0.14);
    group.add(bowstring);

    // Knocked Sun-Arrow pointing straight forward along +Z
    const arrowGroup = new THREE.Group();
    const arrowShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.78, 6),
      energyMat,
    );
    arrowShaft.rotation.x = Math.PI / 2;
    arrowShaft.position.z = 0.22;
    arrowGroup.add(arrowShaft);

    const arrowTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.068, 0.22, 4),
      makeCelMat(0xffe985, { emissive: 0xffaa22, emissiveIntensity: 0.85 }),
    );
    arrowTip.rotation.x = Math.PI / 2;
    arrowTip.position.z = 0.66;
    arrowGroup.add(arrowTip);
    group.add(arrowGroup);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffd260,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glow.position.set(0, 0, 0.64);
    glow.scale.setScalar(0.55);
    group.add(glow);

    return {
      group,
      update(_dt, pulse) {
        arrowGroup.position.z = -pulse * 0.22;
        const s = 0.52 + pulse * 0.42;
        glow.scale.setScalar(s);
      },
    };
  }

  if (biomeId === 'tundra') {
    // Crystalline Frost Lance (shaft along +Y)
    group.rotation.y = Math.PI;
    const shaftMat = makeCelMat(0x527ea3);
    const iceMat = makeCelMat(0x9af4ff, {
      emissive: 0x35c2f2,
      emissiveIntensity: 0.78,
    });
    const silverMat = makeCelMat(0xdceeff);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.036, 1.55, 8),
      shaftMat,
    );
    shaft.position.y = 0.35;
    group.add(shaft);

    const guard = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      silverMat,
    );
    guard.scale.set(1.25, 0.45, 0.7);
    guard.position.y = 1.08;
    group.add(guard);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.68, 5), iceMat);
    tip.position.y = 1.46;
    group.add(tip);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0x8ef2ff,
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glow.position.y = 1.45;
    glow.scale.setScalar(0.68);
    group.add(glow);

    return {
      group,
      update(_dt, pulse) {
        glow.scale.setScalar(0.62 + pulse * 0.45);
      },
    };
  }

  if (biomeId === 'rainforest') {
    // Glowing Ricochet Thorn Chakram (spinning emerald-and-gold blade disc)
    group.position.set(0.02, 0.16, 0.08);
    const spinner = new THREE.Group();
    group.add(spinner);

    const goldMat = makeCelMat(0xffd452, {
      emissive: 0xb87614,
      emissiveIntensity: 0.3,
    });
    const jadeMat = makeCelMat(0x4dff9e, {
      emissive: 0x18cc66,
      emissiveIntensity: 0.85,
    });

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.048, 8, 18),
      goldMat,
    );
    spinner.add(ring);

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.026, 6, 16),
      jadeMat,
    );
    spinner.add(innerRing);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tooth = new THREE.Mesh(
        new THREE.ConeGeometry(0.055, 0.16, 4),
        jadeMat,
      );
      tooth.position.set(Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0);
      tooth.rotation.z = a - Math.PI / 2;
      spinner.add(tooth);
    }

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0x5effa2,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glow.scale.setScalar(0.75);
    group.add(glow);

    return {
      group,
      update(dt, pulse) {
        spinner.rotation.z += dt * (4.5 + pulse * 18);
        glow.scale.setScalar(0.68 + pulse * 0.4);
      },
    };
  }

  if (biomeId === 'alpine') {
    // Electrified Highland Storm Spear (shaft along +Y)
    group.rotation.y = Math.PI;
    const shaftMat = makeCelMat(0x8ba2bd);
    const goldMat = makeCelMat(0xffd75e, {
      emissive: 0xb87a14,
      emissiveIntensity: 0.35,
    });
    const boltMat = makeCelMat(0x88e6ff, {
      emissive: 0x35b8ff,
      emissiveIntensity: 0.9,
    });

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.035, 1.55, 8),
      shaftMat,
    );
    shaft.position.y = 0.35;
    group.add(shaft);

    // Winged golden crossguard
    const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 4), goldMat);
    wingL.position.set(-0.14, 1.12, 0);
    wingL.rotation.z = 0.72;
    group.add(wingL);

    const wingR = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 4), goldMat);
    wingR.position.set(0.14, 1.12, 0);
    wingR.rotation.z = -0.72;
    group.add(wingR);

    const spearHead = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.17, 0),
      boltMat,
    );
    spearHead.scale.set(0.78, 2.35, 0.55);
    spearHead.position.y = 1.46;
    group.add(spearHead);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0x70d8ff,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glow.position.y = 1.46;
    glow.scale.setScalar(0.72);
    group.add(glow);

    return {
      group,
      update(dt, pulse) {
        spearHead.rotation.y += dt * (2.5 + pulse * 10);
        glow.scale.setScalar(0.66 + pulse * 0.45);
      },
    };
  }

  // Volcanic: Molten Magma Forge Staff (shaft along +Y)
  group.rotation.y = Math.PI;
  const obsidianMat = makeCelMat(0x3a2a30);
  const bronzeMat = makeCelMat(0xd48a34, {
    emissive: 0x80380a,
    emissiveIntensity: 0.35,
  });
  const magmaOrbMat = makeCelMat(0xff9c38, {
    emissive: 0xff4512,
    emissiveIntensity: 1.0,
  });

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.042, 1.65, 8),
    obsidianMat,
  );
  shaft.position.y = 0.25;
  group.add(shaft);

  const cradleRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.04, 6, 12),
    bronzeMat,
  );
  cradleRing.position.y = 1.24;
  group.add(cradleRing);

  const magmaCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.17, 1),
    magmaOrbMat,
  );
  magmaCore.position.y = 1.24;
  group.add(magmaCore);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff6e24,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.position.y = 1.24;
  glow.scale.setScalar(0.85);
  group.add(glow);

  return {
    group,
    update(dt, pulse) {
      magmaCore.rotation.y += dt * (2.8 + pulse * 9);
      magmaCore.rotation.x += dt * 1.4;
      glow.scale.setScalar(0.78 + pulse * 0.48);
    },
  };
}

/**
 * Instantiates a cloned, cel-shaded, normalized skeletal 3D CharacterRig from a
 * loaded GLTF asset, complete with Idle <-> Run crossfading, upper-body-masked
 * Attack animations while running, biome signature weapon mounted in `handslotr`,
 * upper-spine aim twist, and hit flash.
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

  // Preserve & enhance full PBR MeshStandardMaterials (albedo, normal, roughness,
  // metalness, AO, emissive maps) for Vibrant Nintendo/Zelda-style IBL & shadows!
  // This gives KayKit crisp sunlit highlights today and supports Mixamo/Fab PBR
  // characters at 100% fidelity the moment they are dropped in.
  const biomeTintColor = new THREE.Color(
    applyBiomeTint ? BIOME_SUBTLE_TINTS[biomeId] : 0xffffff,
  );
  const ownedMaterials: THREE.Material[] = [];

  clonedScene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;

    const enhanceOne = (mat: THREE.Material): THREE.Material => {
      if (
        mat instanceof THREE.MeshStandardMaterial ||
        mat instanceof THREE.MeshPhysicalMaterial
      ) {
        const clonedMat = mat.clone();
        if (clonedMat.map) {
          clonedMat.map.colorSpace = THREE.SRGBColorSpace;
        }
        clonedMat.color.multiply(biomeTintColor);
        // Keep embedded roughnessMap/metalnessMap untouched for Mixamo/Fab PBR assets;
        // apply clean painterly Zelda roughness on flat-albedo models without a map.
        if (!clonedMat.roughnessMap) {
          clonedMat.roughness = Math.min(0.62, Math.max(0.42, clonedMat.roughness));
        }
        if (!clonedMat.metalnessMap) {
          clonedMat.metalness = Math.max(0.08, clonedMat.metalness);
        }
        clonedMat.envMapIntensity = 1.18;
        ownedMaterials.push(clonedMat);
        return clonedMat;
      }
      if (mat instanceof THREE.MeshPhongMaterial) {
        if (mat.map) {
          mat.map.colorSpace = THREE.SRGBColorSpace;
        }
        const pbr = new THREE.MeshStandardMaterial({
          color: mat.color.clone().multiply(biomeTintColor),
          map: mat.map ?? null,
          normalMap: mat.normalMap ?? null,
          roughness: 0.48,
          metalness: 0.08,
          emissive: mat.emissive
            ? mat.emissive.clone()
            : new THREE.Color(0x000000),
          emissiveIntensity: mat.emissiveIntensity ?? 0,
          envMapIntensity: 1.18,
          transparent: mat.transparent,
          opacity: mat.opacity,
          alphaTest: mat.alphaTest,
          side: mat.side,
        });
        ownedMaterials.push(pbr);
        return pbr;
      }
      return mat;
    };

    if (Array.isArray(child.material)) {
      child.material = child.material.map(enhanceOne);
    } else if (child.material) {
      child.material = enhanceOne(child.material);
    }
  });

  // Attach glowing biome signature weapon onto the animated right hand bone
  const handSlotR = findBoneByNames(clonedScene, [
    'handslotr',
    'handr',
    'righthand',
  ]);
  let attachedWeapon: AttachedWeapon | null = null;
  if (handSlotR) {
    attachedWeapon = buildBiomeSignatureWeapon(biomeId);
    handSlotR.add(attachedWeapon.group);
  }

  // Normalize scale: KayKit characters share an exact canonical 2.25u body height
  // (so Mage's pointed hat & Barbarian's bear hood don't shrink their body!)
  clonedScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clonedScene);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const isKayKit = handSlotR !== null;
  const refHeight = isKayKit
    ? KAYKIT_CANONICAL_BODY_HEIGHT
    : Math.max(0.01, size.y);
  const scale = HERO_TARGET_HEIGHT / refHeight;
  clonedScene.scale.multiplyScalar(scale);
  clonedScene.position.set(
    isKayKit ? 0 : -center.x * scale,
    -Math.min(0, box.min.y) * scale,
    isKayKit ? 0 : -center.z * scale,
  );

  // Soft ground contact shadow & subtle biome hero halo beneath the boots
  const shadowGeo = new THREE.PlaneGeometry(1.75, 1.75);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.028;
  root.add(shadow);

  const auraGeo = new THREE.PlaneGeometry(1.95, 1.95);
  const auraMat = new THREE.MeshBasicMaterial({
    map: getGlowSpriteTexture(),
    color: BIOME_AURA_COLORS[biomeId],
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const aura = new THREE.Mesh(auraGeo, auraMat);
  aura.rotation.x = -Math.PI / 2;
  aura.position.y = 0.036;
  root.add(aura);

  // Set up AnimationMixer & bind Idle, Run, and Upper-Body Attack clips
  const mixer = new THREE.AnimationMixer(clonedScene);
  const clips = gltf.animations ?? [];
  const idleClip =
    findClipByKeywords(clips, ['idle', 'stand', 'breath', 'wait']) ??
    clips[0] ??
    null;
  const runClip =
    findClipByKeywords(clips, ['running_a', 'run', 'sprint', 'walking_a', 'walk']) ??
    (clips.length > 1 ? clips[1] : null);
  const rawAttackClip = findClipByKeywords(clips, [
    '1h_ranged_shoot',
    'spellcast_shoot',
    'throw',
    '2h_ranged_shoot',
    '1h_melee_attack_stab',
    'shoot',
    'attack',
    'cast',
  ]);
  const upperAttackClip = rawAttackClip
    ? createUpperBodyClip(rawAttackClip)
    : null;

  const idleAction = idleClip ? mixer.clipAction(idleClip) : null;
  const runAction = runClip ? mixer.clipAction(runClip) : null;
  const attackAction = upperAttackClip ? mixer.clipAction(upperAttackClip) : null;

  if (idleAction) {
    idleAction.play();
  } else if (runAction) {
    runAction.play();
  }
  if (attackAction) {
    attackAction.setLoop(THREE.LoopOnce, 1);
    attackAction.clampWhenFinished = false;
    attackAction.timeScale = 1.65;
  }

  const spineBone = findBoneByNames(clonedScene, [
    'chest',
    'upperchest',
    'spine2',
    'spine1',
    'spine',
  ]);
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
        attackAction.setEffectiveWeight(1);
        attackAction.fadeIn(0.05).play();
      }
    },
    updateAnim(moveSpeed, dt, attackPulse = 0) {
      const speedNorm = Math.min(1, moveSpeed / 6.5);
      attackPunch = Math.max(0, attackPunch - dt * 5.2);
      const pulse = Math.max(attackPunch, attackPulse);

      // Smooth Idle <-> Run skeletal crossfade
      if (idleAction && runAction && idleAction !== runAction) {
        const wantRun = moveSpeed > 0.4;
        if (wantRun && activeLoco !== 'run') {
          activeLoco = 'run';
          runAction.reset().setEffectiveWeight(1).play();
          idleAction.crossFadeTo(runAction, 0.14, false);
        } else if (!wantRun && activeLoco !== 'idle') {
          activeLoco = 'idle';
          idleAction.reset().setEffectiveWeight(1).play();
          runAction.crossFadeTo(idleAction, 0.16, false);
        }
        runAction.setEffectiveTimeScale(0.85 + speedNorm * 0.65);
      } else if (clips.length === 0) {
        fallbackPhase += dt * (4.5 + moveSpeed * 1.5);
        modelHolder.position.y =
          Math.abs(Math.sin(fallbackPhase)) * 0.12 * speedNorm;
        modelHolder.rotation.z = Math.sin(fallbackPhase) * 0.07 * speedNorm;
      }

      mixer.update(dt);

      // Upper-torso aim twist while running (applied cleanly after mixer bone pose)
      smoothedAimYaw += (aimYawOffset - smoothedAimYaw) * Math.min(1, dt * 16);
      if (spineBone) {
        spineBone.rotateY(smoothedAimYaw * 0.45);
      } else {
        modelHolder.rotation.y = smoothedAimYaw * 0.35;
      }

      // Dynamic forward sprint lean & crisp attack recoil
      modelHolder.rotation.x = speedNorm * 0.09 - pulse * 0.06;

      // Animate biome weapon glow / chakram spin / bowstring recoil
      attachedWeapon?.update?.(dt, pulse);

      // Pulse foot halo subtly with movement & fire
      auraMat.opacity = 0.24 + pulse * 0.18 + speedNorm * 0.08;
    },
    setHitFlash(active) {
      applyCelFlash(flashRecords, active, flashTint);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(clonedScene);
      if (attachedWeapon) {
        attachedWeapon.group.parent?.remove(attachedWeapon.group);
        disposeCelObjectTree(attachedWeapon.group);
      }
      shadowGeo.dispose();
      shadowMat.dispose();
      auraGeo.dispose();
      auraMat.dispose();
      ownedMaterials.forEach((m) => m.dispose());
    },
  };
}

/**
 * Builds the Hero CharacterRig for any land biome:
 * - Immediately mounts a live rigged 3D `.glb` from `/assets/models/hero-<biome>.glb`
 *   (or `/assets/models/hero.glb`), hot-swapping seamlessly if the async load
 *   is still in flight on first access.
 * - Falls back cleanly to the Concept 2B 2.5D rig only if no `.glb` is reachable.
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
