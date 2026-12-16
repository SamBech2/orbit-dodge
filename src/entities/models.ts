import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  DRACO_DECODER_PATH,
  ENEMY_CONFIGS,
  HERO_MODEL_URL,
  PALETTE,
  SUNSTONE_PILLAR_MODEL_URL,
} from '../game/constants';
import {
  getContactShadowTexture,
  getGlowSpriteTexture,
} from '../game/textures';
import type { EnemyKind } from '../game/types';

export interface CharacterRig {
  root: THREE.Group;
  updateAnim: (moveSpeed: number, dt: number, attackPulse?: number) => void;
  setHitFlash: (active: boolean) => void;
  dispose: () => void;
}

interface FlashRecord {
  material: THREE.MeshStandardMaterial;
  baseColor: number;
  baseEmissive: number;
  baseEmissiveIntensity: number;
}

function makeMat(
  color: number,
  opts?: {
    roughness?: number;
    metalness?: number;
    emissive?: number;
    emissiveIntensity?: number;
    flatShading?: boolean;
  },
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts?.roughness ?? 0.78,
    metalness: opts?.metalness ?? 0.06,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    flatShading: opts?.flatShading ?? true,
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
  const geo = new THREE.PlaneGeometry(radius * 2.4, radius * 2.4);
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
      r.material.emissiveIntensity = 0.55;
    } else {
      r.material.color.setHex(r.baseColor);
      r.material.emissive.setHex(r.baseEmissive);
      r.material.emissiveIntensity = r.baseEmissiveIntensity;
    }
  }
}

function disposeObjectTree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      geos.add(child.geometry);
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
 * Builds the procedural articulated Dune Ranger hero rig:
 * desert hood & coral shawl, tunic & leather quiver, animated legs/arms,
 * and a recurve gilded Sun-Bow with draw animation.
 */
export function buildDuneRangerRig(): CharacterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const coralMat = makeMat(PALETTE.player, { roughness: 0.72 });
  const shawlMat = makeMat(PALETTE.playerMantle, { roughness: 0.8 });
  const tunicMat = makeMat(PALETTE.playerTunic, { roughness: 0.85 });
  const leatherMat = makeMat(PALETTE.playerLeather, { roughness: 0.82 });
  const bronzeMat = makeMat(PALETTE.playerBronze, {
    roughness: 0.42,
    metalness: 0.35,
  });
  const skinMat = makeMat(0x523c31, { roughness: 0.85 });
  const eyeMat = makeMat(0xfff4d6, {
    emissive: 0xffd27a,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const bowStringMat = makeMat(0xfff1c9, {
    emissive: 0xffc864,
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });

  // Legs (hip pivots)
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.17, 0.52, 0);
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.17, 0.52, 0);

  const legGeo = new THREE.CapsuleGeometry(0.11, 0.26, 4, 8);
  const bootGeo = new THREE.BoxGeometry(0.18, 0.16, 0.28);

  const leftLeg = new THREE.Mesh(legGeo, tunicMat);
  leftLeg.position.y = -0.2;
  const leftBoot = new THREE.Mesh(bootGeo, leatherMat);
  leftBoot.position.set(0, -0.44, 0.04);
  leftLegPivot.add(leftLeg, leftBoot);

  const rightLeg = new THREE.Mesh(legGeo, tunicMat);
  rightLeg.position.y = -0.2;
  const rightBoot = new THREE.Mesh(bootGeo, leatherMat);
  rightBoot.position.set(0, -0.44, 0.04);
  rightLegPivot.add(rightLeg, rightBoot);

  bodyPivot.add(leftLegPivot, rightLegPivot);

  // Torso tunic & belt
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.36, 0.66, 7),
    tunicMat,
  );
  torso.position.y = 0.86;
  bodyPivot.add(torso);

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.33, 0.12, 8),
    leatherMat,
  );
  belt.position.y = 0.65;
  bodyPivot.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.08), bronzeMat);
  buckle.position.set(0, 0.65, 0.31);
  bodyPivot.add(buckle);

  // Coral shoulder shawl & fluttering cape tail
  const shawl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.46, 0.36, 7),
    coralMat,
  );
  shawl.position.y = 1.1;
  bodyPivot.add(shawl);

  const cloakPivot = new THREE.Group();
  cloakPivot.position.set(0, 1.15, -0.22);
  const cloakMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.72, 0.07),
    shawlMat,
  );
  cloakMesh.position.set(0, -0.34, -0.04);
  cloakMesh.rotation.x = 0.24;
  cloakPivot.add(cloakMesh);

  // Glowing golden rune embroidery strip along the cloak hem
  const goldRuneTrimMat = makeMat(PALETTE.goldPickup, {
    emissive: 0xd99b26,
    emissiveIntensity: 0.65,
    roughness: 0.3,
    metalness: 0.35,
  });
  const cloakHem = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.08, 0.085),
    goldRuneTrimMat,
  );
  cloakHem.position.set(0, -0.66, -0.12);
  cloakHem.rotation.x = 0.24;
  cloakPivot.add(cloakHem);
  bodyPivot.add(cloakPivot);

  // Journey-style 6-segment flowing crimson & gold desert scarf streaming behind hero
  const scarfSegments: THREE.Group[] = [];
  let scarfParent: THREE.Object3D = bodyPivot;
  for (let i = 0; i < 6; i++) {
    const segPivot = new THREE.Group();
    if (i === 0) {
      segPivot.position.set(0.08, 1.24, -0.24);
    } else {
      segPivot.position.set(0, -0.02, -0.26);
    }
    const width = 0.2 - i * 0.014;
    const isGoldEnd = i === 5 || i === 2;
    const segMesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.04, 0.28),
      isGoldEnd ? goldRuneTrimMat : coralMat,
    );
    segMesh.position.z = -0.13;
    segPivot.add(segMesh);
    scarfParent.add(segPivot);
    scarfSegments.push(segPivot);
    scarfParent = segPivot;
  }

  // Head + desert hood + face scarf
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.44;
  const headCore = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), skinMat);
  headGroup.add(headCore);

  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.46, 7), coralMat);
  hood.position.set(0, 0.12, -0.05);
  hood.rotation.x = -0.22;
  headGroup.add(hood);

  const scarf = new THREE.Mesh(
    new THREE.CylinderGeometry(0.23, 0.25, 0.14, 8),
    shawlMat,
  );
  scarf.position.y = -0.08;
  headGroup.add(scarf);

  const eyeGeo = new THREE.SphereGeometry(0.04, 6, 6);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.075, 0.03, 0.19);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.075, 0.03, 0.19);
  headGroup.add(leftEye, rightEye);
  bodyPivot.add(headGroup);

  // Back leather quiver with 3 golden-fletched arrows
  const quiverGroup = new THREE.Group();
  quiverGroup.position.set(-0.14, 0.96, -0.3);
  quiverGroup.rotation.z = 0.42;
  quiverGroup.rotation.x = -0.15;
  const quiverTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.09, 0.56, 7),
    leatherMat,
  );
  quiverGroup.add(quiverTube);
  for (let i = -1; i <= 1; i++) {
    const fletch = new THREE.Mesh(
      new THREE.ConeGeometry(0.045, 0.16, 4),
      bowStringMat,
    );
    fletch.position.set(i * 0.05, 0.34, (i % 2) * 0.03);
    quiverGroup.add(fletch);
  }
  bodyPivot.add(quiverGroup);

  // Left arm holding the recurve Sun-Bow
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.34, 1.12, 0.06);
  const armGeo = new THREE.CapsuleGeometry(0.085, 0.28, 4, 8);
  const leftArmMesh = new THREE.Mesh(armGeo, tunicMat);
  leftArmMesh.rotation.x = Math.PI * 0.46;
  leftArmMesh.position.set(0, -0.06, 0.2);
  leftArmPivot.add(leftArmMesh);

  // Recurve Sun-Bow assembly
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0.08, -0.04, 0.46);

  const bowArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.042, 6, 16, Math.PI * 1.15),
    bronzeMat,
  );
  bowArc.rotation.y = Math.PI / 2;
  bowArc.rotation.z = -Math.PI * 0.575;
  bowGroup.add(bowArc);

  const bowString = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.88, 5),
    bowStringMat,
  );
  bowString.position.z = -0.06;
  bowGroup.add(bowString);

  // Nocked glowing arrow preview
  const nockedArrow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.68, 5),
    bowStringMat,
  );
  nockedArrow.rotation.x = Math.PI / 2;
  nockedArrow.position.z = 0.24;
  bowGroup.add(nockedArrow);

  // Luminous additive glow aura on the Sun-Bow
  const bowGlowMat = new THREE.SpriteMaterial({
    map: getGlowSpriteTexture(),
    color: 0xffd27a,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bowGlow = new THREE.Sprite(bowGlowMat);
  bowGlow.position.set(0, 0, 0.22);
  bowGlow.scale.set(0.95, 0.95, 1);
  bowGroup.add(bowGlow);

  leftArmPivot.add(bowGroup);
  bodyPivot.add(leftArmPivot);

  // Right drawing arm
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.34, 1.12, 0.04);
  const rightArmMesh = new THREE.Mesh(armGeo, tunicMat);
  rightArmMesh.rotation.x = Math.PI * 0.42;
  rightArmMesh.position.set(-0.08, -0.08, 0.18);
  rightArmPivot.add(rightArmMesh);
  bodyPivot.add(rightArmPivot);

  addContactShadow(root, 0.78);
  enableShadows(root);
  const flashRecords = collectFlashRecords(root);

  let phase = 0;

  return {
    root,
    updateAnim(moveSpeed: number, dt: number, attackPulse = 0): void {
      const moving = moveSpeed > 0.2;
      phase += dt * (moving ? 11.5 : 3.2);

      if (moving) {
        const stride = Math.sin(phase) * 0.65;
        leftLegPivot.rotation.x = stride;
        rightLegPivot.rotation.x = -stride;
        bodyPivot.position.y = Math.abs(Math.sin(phase)) * 0.1;
        bodyPivot.rotation.x = 0.12;
        cloakPivot.rotation.x = 0.35 + Math.sin(phase * 1.3) * 0.16;
      } else {
        leftLegPivot.rotation.x *= Math.exp(-10 * dt);
        rightLegPivot.rotation.x *= Math.exp(-10 * dt);
        bodyPivot.position.y = Math.sin(phase) * 0.03;
        bodyPivot.rotation.x *= Math.exp(-10 * dt);
        cloakPivot.rotation.x = 0.1 + Math.sin(phase) * 0.06;
      }

      // Dynamic multi-segment scarf stream & sunset breeze flutter
      const flowFactor = moving ? 1.0 : 0.35;
      scarfSegments.forEach((seg, idx) => {
        const waveY = Math.sin(phase * 0.85 - idx * 0.75) * (0.14 + idx * 0.035) * flowFactor;
        const waveX = Math.cos(phase * 0.7 - idx * 0.65) * 0.12 * flowFactor;
        // Droop gently when idle, stream horizontally back when running
        const basePitch = idx === 0 ? (moving ? -0.15 : -0.68) : (moving ? 0.02 : -0.12);
        seg.rotation.x = basePitch + waveX;
        seg.rotation.y = waveY;
      });

      // Bow draw / recoil animation on shot
      const recoil = Math.min(1, Math.max(0, attackPulse));
      leftArmPivot.rotation.x = -recoil * 0.22;
      rightArmPivot.position.z = 0.04 - recoil * 0.18;
      nockedArrow.visible = recoil < 0.45;
      bowGlow.scale.setScalar(0.85 + recoil * 0.65);
    },
    setHitFlash(active: boolean): void {
      applyFlash(flashRecords, active, PALETTE.player);
    },
    dispose(): void {
      bowGlowMat.dispose();
      disposeObjectTree(root);
    },
  };
}

/**
 * Attempts to load a custom user-supplied GLB hero model from
 * `public/assets/models/desert-warrior.glb` with Draco decompression
 * and AnimationMixer clip wiring (`Idle`, `Run`/`Walk`, `Attack`/`Shoot`).
 * Returns null cleanly if no custom .glb file has been added yet.
 */
export async function loadHeroGlbModel(
  url = HERO_MODEL_URL,
): Promise<CharacterRig | null> {
  try {
    // Check existence first so missing default .glb stays completely quiet
    const res = await fetch(url, { method: 'HEAD' });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType.includes('text/html')) return null;

    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(DRACO_DECODER_PATH);
    const gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader(dracoLoader);

    const gltf = await gltfLoader.loadAsync(url);
    dracoLoader.dispose();

    const root = new THREE.Group();
    const model = gltf.scene;

    // Normalize scale & align feet to y = 0
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.y, size.x, size.z, 0.01);
    const targetHeight = 1.85;
    const scale = targetHeight / maxDim;
    model.scale.setScalar(scale);

    const scaledBox = new THREE.Box3().setFromObject(model);
    model.position.y -= scaledBox.min.y;
    root.add(model);
    enableShadows(root);

    const flashRecords = collectFlashRecords(root);

    let mixer: THREE.AnimationMixer | null = null;
    let idleAction: THREE.AnimationAction | null = null;
    let runAction: THREE.AnimationAction | null = null;
    let attackAction: THREE.AnimationAction | null = null;
    let currentState: 'idle' | 'run' = 'idle';

    if (gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(model);
      const findClip = (pattern: RegExp): THREE.AnimationClip | undefined =>
        gltf.animations.find((c) => pattern.test(c.name));

      const idleClip = findClip(/idle|stand|breath/i) ?? gltf.animations[0];
      const runClip = findClip(/run|walk|sprint|move/i);
      const attackClip = findClip(/attack|shoot|bow|fire|slash/i);

      if (idleClip) {
        idleAction = mixer.clipAction(idleClip);
        idleAction.play();
      }
      if (runClip) {
        runAction = mixer.clipAction(runClip);
      }
      if (attackClip) {
        attackAction = mixer.clipAction(attackClip);
        attackAction.setLoop(THREE.LoopOnce, 1);
      }
    }

    let lastAttackPulse = 0;

    return {
      root,
      updateAnim(moveSpeed: number, dt: number, attackPulse = 0): void {
        if (mixer) {
          const nextState = moveSpeed > 0.25 ? 'run' : 'idle';
          if (nextState !== currentState && runAction && idleAction) {
            currentState = nextState;
            if (nextState === 'run') {
              runAction.reset().fadeIn(0.15).play();
              idleAction.fadeOut(0.15);
            } else {
              idleAction.reset().fadeIn(0.15).play();
              runAction.fadeOut(0.15);
            }
          }
          if (attackAction && attackPulse > 0.8 && lastAttackPulse <= 0.8) {
            attackAction.reset().play();
          }
          lastAttackPulse = attackPulse;
          mixer.update(dt);
        } else {
          // Simple procedural bob fallback if GLB has no embedded clips
          const t = performance.now() * 0.01;
          model.position.y =
            moveSpeed > 0.25 ? Math.abs(Math.sin(t)) * 0.1 : 0;
        }
      },
      setHitFlash(active: boolean): void {
        applyFlash(flashRecords, active, PALETTE.player);
      },
      dispose(): void {
        mixer?.stopAllAction();
        disposeObjectTree(root);
      },
    };
  } catch {
    return null;
  }
}

/**
 * Loads the Blender-authored Sunstone Beacon Pillar `.glb` prop from
 * `public/assets/models/sunstone_pillar.glb` with real-world 1:1 scale
 * (1.2m wide base, 2.5m tall, bottom-center origin at y = 0).
 */
export async function loadSunstonePillarModel(
  url = SUNSTONE_PILLAR_MODEL_URL,
): Promise<THREE.Group | null> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType.includes('text/html')) return null;

    const gltfLoader = new GLTFLoader();
    const gltf = await gltfLoader.loadAsync(url);

    const root = new THREE.Group();
    root.name = 'SunstoneBeaconPillarRoot';
    const model = gltf.scene;
    root.add(model);
    enableShadows(root);
    return root;
  } catch {
    return null;
  }
}

/**
 * Loads the Sunstone Beacon Pillar `.glb` wrapped as a CharacterRig for
 * interactive turntable inspection in the 3D Showcase modal.
 */
export async function loadSunstonePillarRig(
  url = SUNSTONE_PILLAR_MODEL_URL,
): Promise<CharacterRig | null> {
  const modelRoot = await loadSunstonePillarModel(url);
  if (!modelRoot) return null;

  const root = new THREE.Group();
  root.add(modelRoot);
  addContactShadow(root, 0.72);

  const haloMat = new THREE.SpriteMaterial({
    map: getGlowSpriteTexture(),
    color: 0xffd27a,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(0, 2.32, 0);
  halo.scale.set(1.6, 1.6, 1);
  root.add(halo);

  let pulseTime = 0;

  return {
    root,
    updateAnim(moveSpeed: number, dt: number): void {
      if (moveSpeed <= 0.01) return;
      pulseTime += dt;
      const pulse = 1 + Math.sin(pulseTime * 3.0) * 0.12;
      halo.scale.set(1.6 * pulse, 1.6 * pulse, 1);
      haloMat.opacity = 0.52 + Math.sin(pulseTime * 3.0) * 0.14;
    },
    setHitFlash(): void {
      // Static prop has no hit flash
    },
    dispose(): void {
      haloMat.dispose();
      disposeObjectTree(root);
    },
  };
}

/**
 * Builds an articulated procedural 3D character rig for any of the 7
 * Fantasy/Medieval/Desert enemy archetypes.
 */
export function buildEnemyRig(kind: EnemyKind): CharacterRig {
  const cfg = ENEMY_CONFIGS[kind];
  const baseColor = cfg.color;
  let rig: CharacterRig;
  switch (kind) {
    case 'raider':
      rig = buildRaiderRig(baseColor);
      break;
    case 'jackal':
      rig = buildJackalRig(baseColor);
      break;
    case 'viper':
      rig = buildViperRig(baseColor);
      break;
    case 'scorpion':
      rig = buildScorpionRig(baseColor);
      break;
    case 'juggernaut':
      rig = buildJuggernautRig(baseColor);
      break;
    case 'acolyte':
      rig = buildAcolyteRig(baseColor);
      break;
    case 'warlord':
      rig = buildWarlordRig(baseColor);
      break;
  }
  addContactShadow(rig.root, cfg.radius * 1.15);
  return rig;
}

function buildRaiderRig(color: number): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const cloakMat = makeMat(color, { roughness: 0.82 });
  const clothMat = makeMat(0x4d3a68, { roughness: 0.85 });
  const metalMat = makeMat(0xd4a259, { roughness: 0.4, metalness: 0.35 });
  const eyeMat = makeMat(0xe8d9ff, {
    emissive: 0xb78cff,
    emissiveIntensity: 0.9,
  });

  const leftLeg = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.1, 0.26, 4, 6),
    clothMat,
  );
  leftLeg.position.set(-0.15, 0.26, 0);
  const rightLeg = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.1, 0.26, 4, 6),
    clothMat,
  );
  rightLeg.position.set(0.15, 0.26, 0);
  body.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 0.96, 6),
    cloakMat,
  );
  torso.position.y = 0.72;
  body.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), clothMat);
  head.position.y = 1.24;
  body.add(head);

  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.44, 6), cloakMat);
  hood.position.set(0, 1.36, -0.05);
  hood.rotation.x = -0.25;
  body.add(hood);

  const eyeGeo = new THREE.SphereGeometry(0.04, 6, 6);
  const lEye = new THREE.Mesh(eyeGeo, eyeMat);
  lEye.position.set(-0.07, 1.25, 0.17);
  const rEye = new THREE.Mesh(eyeGeo, eyeMat);
  rEye.position.set(0.07, 1.25, 0.17);
  body.add(lEye, rEye);

  // Right arm + curved dagger
  const weaponArm = new THREE.Group();
  weaponArm.position.set(0.32, 0.92, 0.05);
  const arm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.08, 0.26, 4, 6),
    clothMat,
  );
  arm.rotation.x = Math.PI * 0.4;
  arm.position.set(0, -0.06, 0.16);
  const dagger = new THREE.Mesh(
    new THREE.ConeGeometry(0.07, 0.48, 4),
    metalMat,
  );
  dagger.rotation.x = Math.PI * 0.48;
  dagger.position.set(0, -0.04, 0.44);
  weaponArm.add(arm, dagger);
  body.add(weaponArm);

  enableShadows(root);
  const flash = collectFlashRecords(root);
  let t = Math.random() * 6;

  return {
    root,
    updateAnim(moveSpeed: number, dt: number): void {
      t += dt * (moveSpeed > 0.2 ? 10.5 : 3);
      leftLeg.position.z = Math.sin(t) * 0.14;
      rightLeg.position.z = -Math.sin(t) * 0.14;
      body.position.y = Math.abs(Math.sin(t)) * 0.08;
      weaponArm.rotation.x = Math.sin(t * 1.4) * 0.35;
    },
    setHitFlash: (active) => applyFlash(flash, active, color),
    dispose: () => disposeObjectTree(root),
  };
}

function buildJackalRig(color: number): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const furMat = makeMat(color, { roughness: 0.84 });
  const darkFurMat = makeMat(0x7a4e32, { roughness: 0.86 });
  const eyeMat = makeMat(0xffe184, {
    emissive: 0xffa62b,
    emissiveIntensity: 0.95,
  });

  // Slender canine torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.96), furMat);
  torso.position.y = 0.56;
  body.add(torso);

  const ruff = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.34, 6),
    darkFurMat,
  );
  ruff.rotation.x = Math.PI / 2;
  ruff.position.set(0, 0.62, 0.42);
  body.add(ruff);

  // Head, snout & tall pointed jackal ears
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.74, 0.58);
  const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.3), furMat);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 5), darkFurMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.04, 0.24);

  const earGeo = new THREE.ConeGeometry(0.065, 0.26, 4);
  const lEar = new THREE.Mesh(earGeo, darkFurMat);
  lEar.position.set(-0.09, 0.22, -0.02);
  const rEar = new THREE.Mesh(earGeo, darkFurMat);
  rEar.position.set(0.09, 0.22, -0.02);

  const eyeGeo = new THREE.SphereGeometry(0.036, 6, 6);
  const lEye = new THREE.Mesh(eyeGeo, eyeMat);
  lEye.position.set(-0.09, 0.04, 0.14);
  const rEye = new THREE.Mesh(eyeGeo, eyeMat);
  rEye.position.set(0.09, 0.04, 0.14);

  headGroup.add(cranium, snout, lEar, rEar, lEye, rEye);
  body.add(headGroup);

  // Tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.52, 5), darkFurMat);
  tail.rotation.x = -Math.PI * 0.65;
  tail.position.set(0, 0.64, -0.62);
  body.add(tail);

  // 4 galloping legs
  const legGeo = new THREE.BoxGeometry(0.11, 0.44, 0.12);
  const frontLegs = new THREE.Group();
  frontLegs.position.set(0, 0.45, 0.34);
  const fl = new THREE.Mesh(legGeo, darkFurMat);
  fl.position.set(-0.16, -0.22, 0);
  const fr = new THREE.Mesh(legGeo, darkFurMat);
  fr.position.set(0.16, -0.22, 0);
  frontLegs.add(fl, fr);

  const backLegs = new THREE.Group();
  backLegs.position.set(0, 0.45, -0.34);
  const bl = new THREE.Mesh(legGeo, darkFurMat);
  bl.position.set(-0.16, -0.22, 0);
  const br = new THREE.Mesh(legGeo, darkFurMat);
  br.position.set(0.16, -0.22, 0);
  backLegs.add(bl, br);

  body.add(frontLegs, backLegs);

  enableShadows(root);
  const flash = collectFlashRecords(root);
  let t = Math.random() * 6;

  return {
    root,
    updateAnim(moveSpeed: number, dt: number): void {
      t += dt * (moveSpeed > 0.2 ? 15.5 : 4);
      const gallop = Math.sin(t) * 0.65;
      frontLegs.rotation.x = gallop;
      backLegs.rotation.x = -gallop;
      body.position.y = Math.abs(Math.sin(t)) * 0.12;
      tail.rotation.z = Math.sin(t * 1.2) * 0.25;
    },
    setHitFlash: (active) => applyFlash(flash, active, color),
    dispose: () => disposeObjectTree(root),
  };
}

function buildViperRig(color: number): CharacterRig {
  const root = new THREE.Group();

  const scaleMat = makeMat(color, { roughness: 0.6 });
  const bellyMat = makeMat(0xdfcb9a, { roughness: 0.72 });
  const eyeMat = makeMat(0xffd466, {
    emissive: 0xf5a623,
    emissiveIntensity: 0.9,
  });
  const tongueMat = makeMat(PALETTE.player, { roughness: 0.5 });

  // Head & flared cobra hood
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.58, 0.52);

  const hood = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.24, 0.48, 6),
    scaleMat,
  );
  hood.scale.set(1.2, 1, 0.48);
  hood.position.set(0, -0.06, -0.05);
  headGroup.add(hood);

  const head = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.46, 5), scaleMat);
  head.rotation.x = Math.PI / 2;
  head.position.set(0, 0.12, 0.16);
  headGroup.add(head);

  const eyeGeo = new THREE.SphereGeometry(0.045, 6, 6);
  const lEye = new THREE.Mesh(eyeGeo, eyeMat);
  lEye.position.set(-0.11, 0.18, 0.18);
  const rEye = new THREE.Mesh(eyeGeo, eyeMat);
  rEye.position.set(0.11, 0.18, 0.18);
  headGroup.add(lEye, rEye);

  const tongue = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.02, 0.28),
    tongueMat,
  );
  tongue.position.set(0, 0.08, 0.44);
  headGroup.add(tongue);
  root.add(headGroup);

  // 5 articulating serpentine body segments
  const segments: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const r = Math.max(0.1, 0.26 - i * 0.036);
    const seg = new THREE.Mesh(
      new THREE.SphereGeometry(r, 7, 7),
      i % 2 === 0 ? scaleMat : bellyMat,
    );
    seg.scale.set(1, 0.85, 1.35);
    seg.position.set(0, Math.max(0.18, 0.36 - i * 0.04), 0.18 - i * 0.34);
    root.add(seg);
    segments.push(seg);
  }

  enableShadows(root);
  const flash = collectFlashRecords(root);
  let t = Math.random() * 6;

  return {
    root,
    updateAnim(moveSpeed: number, dt: number): void {
      t += dt * (moveSpeed > 0.2 ? 12 : 4.5);
      headGroup.position.x = Math.sin(t) * 0.12;
      headGroup.rotation.y = Math.cos(t) * 0.2;
      tongue.scale.z = 0.6 + Math.abs(Math.sin(t * 2)) * 0.6;
      segments.forEach((seg, idx) => {
        seg.position.x = Math.sin(t - (idx + 1) * 0.85) * (0.18 + idx * 0.04);
      });
    },
    setHitFlash: (active) => applyFlash(flash, active, color),
    dispose: () => disposeObjectTree(root),
  };
}

function buildScorpionRig(color: number): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const chitinMat = makeMat(color, { roughness: 0.52, metalness: 0.12 });
  const darkChitinMat = makeMat(0x7c3428, { roughness: 0.6 });
  const venomMat = makeMat(0xf5cf6e, {
    emissive: 0xe6a83a,
    emissiveIntensity: 0.85,
  });

  // Armored cephalothorax + abdomen
  const carapace = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.4, 1.15),
    chitinMat,
  );
  carapace.position.y = 0.42;
  body.add(carapace);

  const ridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.16, 0.9),
    darkChitinMat,
  );
  ridge.position.y = 0.66;
  body.add(ridge);

  // 6 scuttling legs (3 per side)
  const legGeo = new THREE.BoxGeometry(0.46, 0.09, 0.1);
  const legPivots: THREE.Group[] = [];
  for (let side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.4, 0.34, 0.34 - i * 0.34);
      const leg = new THREE.Mesh(legGeo, darkChitinMat);
      leg.position.set(side * 0.22, -0.1, 0);
      leg.rotation.z = -side * 0.42;
      pivot.add(leg);
      body.add(pivot);
      legPivots.push(pivot);
    }
  }

  // Twin front pincers
  const leftPincer = new THREE.Group();
  leftPincer.position.set(-0.42, 0.44, 0.56);
  const rightPincer = new THREE.Group();
  rightPincer.position.set(0.42, 0.44, 0.56);

  const clawArmGeo = new THREE.BoxGeometry(0.16, 0.16, 0.52);
  const clawHeadGeo = new THREE.ConeGeometry(0.18, 0.42, 5);

  const lArm = new THREE.Mesh(clawArmGeo, chitinMat);
  lArm.position.set(-0.08, 0, 0.22);
  const lClaw = new THREE.Mesh(clawHeadGeo, darkChitinMat);
  lClaw.rotation.x = Math.PI / 2;
  lClaw.position.set(-0.1, 0, 0.58);
  leftPincer.add(lArm, lClaw);

  const rArm = new THREE.Mesh(clawArmGeo, chitinMat);
  rArm.position.set(0.08, 0, 0.22);
  const rClaw = new THREE.Mesh(clawHeadGeo, darkChitinMat);
  rClaw.rotation.x = Math.PI / 2;
  rClaw.position.set(0.1, 0, 0.58);
  rightPincer.add(rArm, rClaw);
  body.add(leftPincer, rightPincer);

  // Arching segmented tail + glowing stinger
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.5, -0.52);

  const tailSeg1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.24, 0.42),
    chitinMat,
  );
  tailSeg1.position.set(0, 0.16, -0.18);
  tailSeg1.rotation.x = 0.65;

  const tailSeg2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.22, 0.42),
    darkChitinMat,
  );
  tailSeg2.position.set(0, 0.52, -0.3);
  tailSeg2.rotation.x = 1.45;

  const tailSeg3 = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.18, 0.42),
    chitinMat,
  );
  tailSeg3.position.set(0, 0.86, -0.1);
  tailSeg3.rotation.x = 2.45;

  const stinger = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.38, 5),
    venomMat,
  );
  stinger.rotation.x = Math.PI * 0.72;
  stinger.position.set(0, 0.94, 0.24);

  tailPivot.add(tailSeg1, tailSeg2, tailSeg3, stinger);
  body.add(tailPivot);

  enableShadows(root);
  const flash = collectFlashRecords(root);
  let t = Math.random() * 6;

  return {
    root,
    updateAnim(moveSpeed: number, dt: number): void {
      t += dt * (moveSpeed > 0.2 ? 13.5 : 3.5);
      legPivots.forEach((p, idx) => {
        p.rotation.y = Math.sin(t + idx * 1.4) * 0.28;
      });
      leftPincer.rotation.y = 0.18 + Math.sin(t * 0.7) * 0.16;
      rightPincer.rotation.y = -0.18 - Math.sin(t * 0.7) * 0.16;
      tailPivot.rotation.x = Math.sin(t * 0.6) * 0.14;
    },
    setHitFlash: (active) => applyFlash(flash, active, color),
    dispose: () => disposeObjectTree(root),
  };
}

function buildJuggernautRig(color: number): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const stoneMat = makeMat(color, { roughness: 0.8 });
  const brassMat = makeMat(0xcfa052, { roughness: 0.38, metalness: 0.42 });
  const darkMat = makeMat(0x523b2c, { roughness: 0.85 });

  // Heavy stomping legs
  const legGeo = new THREE.BoxGeometry(0.36, 0.62, 0.4);
  const leftLeg = new THREE.Mesh(legGeo, darkMat);
  leftLeg.position.set(-0.34, 0.31, 0);
  const rightLeg = new THREE.Mesh(legGeo, darkMat);
  rightLeg.position.set(0.34, 0.31, 0);
  body.add(leftLeg, rightLeg);

  // Broad armored torso + brass pauldrons
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.56, 1.05, 8),
    stoneMat,
  );
  torso.position.y = 1.08;
  body.add(torso);

  const pauldronGeo = new THREE.SphereGeometry(0.34, 8, 8);
  const lPauldron = new THREE.Mesh(pauldronGeo, brassMat);
  lPauldron.position.set(-0.74, 1.44, 0);
  const rPauldron = new THREE.Mesh(pauldronGeo, brassMat);
  rPauldron.position.set(0.74, 1.44, 0);
  body.add(lPauldron, rPauldron);

  // Domed desert knight helm + crest
  const helm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 0.44, 8),
    brassMat,
  );
  helm.position.y = 1.76;
  const helmSpike = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.32, 6),
    brassMat,
  );
  helmSpike.position.y = 2.1;
  body.add(helm, helmSpike);

  // Left arm: bronze Tower Shield
  const shieldArm = new THREE.Group();
  shieldArm.position.set(-0.78, 1.12, 0.32);
  const shieldPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 1.24, 0.82),
    brassMat,
  );
  shieldPlate.rotation.y = Math.PI * 0.32;
  const shieldBoss = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    makeMat(PALETTE.goldPickup, { emissive: 0xb8862e, emissiveIntensity: 0.3 }),
  );
  shieldBoss.position.set(-0.08, 0.04, 0.16);
  shieldArm.add(shieldPlate, shieldBoss);
  body.add(shieldArm);

  // Right arm: spiked heavy Mace
  const maceArm = new THREE.Group();
  maceArm.position.set(0.78, 1.18, 0.18);
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.95, 6),
    darkMat,
  );
  handle.rotation.x = Math.PI * 0.36;
  handle.position.set(0, -0.08, 0.38);
  const maceHead = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.28, 0),
    brassMat,
  );
  maceHead.position.set(0, 0.06, 0.78);
  maceArm.add(handle, maceHead);
  body.add(maceArm);

  enableShadows(root);
  const flash = collectFlashRecords(root);
  let t = Math.random() * 6;

  return {
    root,
    updateAnim(moveSpeed: number, dt: number): void {
      t += dt * (moveSpeed > 0.2 ? 6.5 : 2.2);
      leftLeg.position.z = Math.sin(t) * 0.18;
      rightLeg.position.z = -Math.sin(t) * 0.18;
      body.rotation.z = Math.sin(t) * 0.06;
      body.position.y = Math.abs(Math.sin(t)) * 0.07;
      maceArm.rotation.x = Math.sin(t) * 0.25;
    },
    setHitFlash: (active) => applyFlash(flash, active, color),
    dispose: () => disposeObjectTree(root),
  };
}

function buildAcolyteRig(color: number): CharacterRig {
  const root = new THREE.Group();
  const hoverGroup = new THREE.Group();
  root.add(hoverGroup);

  const robeMat = makeMat(color, { roughness: 0.76 });
  const trimMat = makeMat(0xdfbf7d, { roughness: 0.4, metalness: 0.3 });
  const maskMat = makeMat(0x2d3b4d, { roughness: 0.65 });
  const orbMat = makeMat(0x9bd3ff, {
    emissive: 0x5b9bd5,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });

  // Flowing sorcerer robe
  const robe = new THREE.Mesh(
    new THREE.ConeGeometry(0.48, 1.38, 7),
    robeMat,
  );
  robe.position.y = 0.82;
  hoverGroup.add(robe);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.07, 6, 14),
    trimMat,
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.32;
  hoverGroup.add(collar);

  // Veiled head + horned solar crescent headdress
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), maskMat);
  head.position.y = 1.54;
  hoverGroup.add(head);

  const hornGeo = new THREE.ConeGeometry(0.06, 0.38, 5);
  const lHorn = new THREE.Mesh(hornGeo, trimMat);
  lHorn.position.set(-0.2, 1.76, 0);
  lHorn.rotation.z = 0.45;
  const rHorn = new THREE.Mesh(hornGeo, trimMat);
  rHorn.position.set(0.2, 1.76, 0);
  rHorn.rotation.z = -0.45;
  const sunDisc = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), orbMat);
  sunDisc.position.set(0, 1.84, 0);
  hoverGroup.add(lHorn, rHorn, sunDisc);

  // Glowing solar staff + arcane wisp aura
  const staffGroup = new THREE.Group();
  staffGroup.position.set(0.46, 0.96, 0.24);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 1.75, 6),
    trimMat,
  );
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), orbMat);
  crystal.position.y = 0.96;
  const wispMat = new THREE.SpriteMaterial({
    map: getGlowSpriteTexture(),
    color: 0x72d1ff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const staffWisp = new THREE.Sprite(wispMat);
  staffWisp.position.y = 0.96;
  staffWisp.scale.set(1.25, 1.25, 1);
  staffGroup.add(shaft, crystal, staffWisp);
  hoverGroup.add(staffGroup);

  enableShadows(root);
  const flash = collectFlashRecords(root);
  let t = Math.random() * 6;

  return {
    root,
    updateAnim(_moveSpeed: number, dt: number): void {
      t += dt * 3.6;
      hoverGroup.position.y = 0.14 + Math.sin(t) * 0.11;
      crystal.rotation.y += dt * 3.2;
      sunDisc.rotation.y -= dt * 2.5;
      staffWisp.scale.setScalar(1.15 + Math.sin(t * 2.2) * 0.22);
    },
    setHitFlash: (active) => applyFlash(flash, active, color),
    dispose: () => {
      wispMat.dispose();
      disposeObjectTree(root);
    },
  };
}

function buildWarlordRig(color: number): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const royalMat = makeMat(color, { roughness: 0.68, metalness: 0.1 });
  const goldMat = makeMat(PALETTE.goldPickup, {
    roughness: 0.32,
    metalness: 0.48,
    emissive: 0xc28b28,
    emissiveIntensity: 0.25,
  });
  const darkMat = makeMat(0x3a202c, { roughness: 0.78 });

  // Towering armored legs
  const legGeo = new THREE.BoxGeometry(0.44, 0.85, 0.48);
  const leftLeg = new THREE.Mesh(legGeo, darkMat);
  leftLeg.position.set(-0.44, 0.42, 0);
  const rightLeg = new THREE.Mesh(legGeo, darkMat);
  rightLeg.position.set(0.44, 0.42, 0);
  body.add(leftLeg, rightLeg);

  // Broad royal chestplate & mantle
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.88, 0.64, 1.38, 8),
    royalMat,
  );
  torso.position.y = 1.48;
  body.add(torso);

  const chestSun = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    goldMat,
  );
  chestSun.position.set(0, 1.56, 0.76);
  body.add(chestSun);

  // Pharaoh Nemes crown & royal mask
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.56, 0.48), darkMat);
  head.position.y = 2.42;
  const crown = new THREE.Mesh(
    new THREE.ConeGeometry(0.58, 0.72, 6),
    goldMat,
  );
  crown.position.y = 2.9;
  const nemesWings = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.62, 0.24),
    royalMat,
  );
  nemesWings.position.set(0, 2.42, -0.06);
  body.add(head, crown, nemesWings);

  // Twin curved bronze greataxes
  const makeAxe = (side: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 1.02, 1.72, 0.22);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 1.65, 6),
      darkMat,
    );
    pole.rotation.x = Math.PI * 0.32;
    pole.position.set(0, -0.18, 0.46);
    const blade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.1, 6, 1, false, 0, Math.PI),
      goldMat,
    );
    blade.rotation.z = Math.PI / 2;
    blade.position.set(0, -0.02, 1.05);
    arm.add(pole, blade);
    return arm;
  };
  const leftAxe = makeAxe(-1);
  const rightAxe = makeAxe(1);
  body.add(leftAxe, rightAxe);

  // Twin counter-rotating floating golden runic rings + orbiting sun-wisps
  const ringMat = makeMat(PALETTE.goldPickup, {
    emissive: 0xe6a83a,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.08, 8, 28), ringMat);
  ring1.rotation.x = Math.PI / 2;
  ring1.position.y = 1.65;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.07, 8, 24), ringMat);
  ring2.rotation.x = Math.PI / 2.6;
  ring2.position.y = 2.15;

  const bossWispMat = new THREE.SpriteMaterial({
    map: getGlowSpriteTexture(),
    color: 0xffce6b,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const wisp1 = new THREE.Sprite(bossWispMat);
  wisp1.position.set(1.48, 0, 0);
  wisp1.scale.set(1.3, 1.3, 1);
  ring1.add(wisp1);

  const wisp2 = new THREE.Sprite(bossWispMat);
  wisp2.position.set(-1.48, 0, 0);
  wisp2.scale.set(1.3, 1.3, 1);
  ring1.add(wisp2);

  root.add(ring1, ring2);

  enableShadows(root);
  const flash = collectFlashRecords(root);
  let t = 0;

  return {
    root,
    updateAnim(moveSpeed: number, dt: number): void {
      t += dt * (moveSpeed > 0.2 ? 5.6 : 2.2);
      leftLeg.position.z = Math.sin(t) * 0.24;
      rightLeg.position.z = -Math.sin(t) * 0.24;
      body.position.y = Math.abs(Math.sin(t)) * 0.1;
      leftAxe.rotation.x = Math.sin(t) * 0.32;
      rightAxe.rotation.x = -Math.sin(t) * 0.32;
      ring1.rotation.z += dt * 1.4;
      ring2.rotation.z -= dt * 2.1;
      ring2.rotation.y += dt * 1.2;
    },
    setHitFlash: (active) => applyFlash(flash, active, color),
    dispose: () => {
      bossWispMat.dispose();
      disposeObjectTree(root);
    },
  };
}
