import * as THREE from 'three';
import { getContactShadowTexture, getGlowSpriteTexture } from '../game/textures';
import type { BiomeId } from '../game/types';
import type { CharacterRig } from './models';

interface SpriteHeroTheme {
  frontUrl: string;
  backUrl: string;
  accentGlow: number;
  footHaloColor: number;
  spriteHeight: number;
}

const HERO_SPRITE_THEMES: Record<Exclude<BiomeId, 'waterworld'>, SpriteHeroTheme> = {
  desert: {
    frontUrl: '/assets/sprites/hero-desert-front.webp',
    backUrl: '/assets/sprites/hero-desert-back.webp',
    accentGlow: 0xffd36b,
    footHaloColor: 0xf2b84b,
    spriteHeight: 2.55,
  },
  tundra: {
    frontUrl: '/assets/sprites/hero-tundra-front.webp',
    backUrl: '/assets/sprites/hero-tundra-back.webp',
    accentGlow: 0x8ef2ff,
    footHaloColor: 0x5cd8f5,
    spriteHeight: 2.55,
  },
  rainforest: {
    frontUrl: '/assets/sprites/hero-rainforest-front.webp',
    backUrl: '/assets/sprites/hero-rainforest-back.webp',
    accentGlow: 0x66ff9e,
    footHaloColor: 0x3ec978,
    spriteHeight: 2.55,
  },
  alpine: {
    frontUrl: '/assets/sprites/hero-alpine-front.webp',
    backUrl: '/assets/sprites/hero-alpine-back.webp',
    accentGlow: 0x8ce2ff,
    footHaloColor: 0x62c4ff,
    spriteHeight: 2.55,
  },
  volcanic: {
    frontUrl: '/assets/sprites/hero-volcanic-front.webp',
    backUrl: '/assets/sprites/hero-volcanic-back.webp',
    accentGlow: 0xff8033,
    footHaloColor: 0xff5a22,
    spriteHeight: 2.55,
  },
};

const textureLoader = new THREE.TextureLoader();
const spriteTextureCache = new Map<string, THREE.Texture>();

/**
 * Loads and caches a transparent .webp character sprite texture with crisp
 * sRGB color and mipmap filtering. Cached textures are shared across rigs and
 * intentionally preserved across biome swaps.
 */
export function getHeroSpriteTexture(url: string): THREE.Texture {
  const existing = spriteTextureCache.get(url);
  if (existing) return existing;
  const tex = textureLoader.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  spriteTextureCache.set(url, tex);
  return tex;
}

// Reusable scratch math objects (zero per-frame allocations inside onBeforeRender)
const _rootWorldQuat = new THREE.Quaternion();
const _parentWorldQuatInv = new THREE.Quaternion();
const _aimQuat = new THREE.Quaternion();
const _facingWorldQuat = new THREE.Quaternion();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _heroFwd = new THREE.Vector3();
const _camBack = new THREE.Vector3();
const _camRight = new THREE.Vector3();

/**
 * Builds a camera-aware 2.5D Hades-style illustrated hero rig using transparent
 * Concept 2B .webp artwork (front 3/4 + back 3/4 + crisp horizontal mirroring),
 * dynamic squash-and-stretch stride animation, attack recoil punch, hit flash,
 * and a grounded contact shadow + biome foot aura.
 */
export function buildConcept2BHeroRig(
  biomeId: Exclude<BiomeId, 'waterworld'>,
): CharacterRig {
  const theme = HERO_SPRITE_THEMES[biomeId];
  const frontTex = getHeroSpriteTexture(theme.frontUrl);
  const backTex = getHeroSpriteTexture(theme.backUrl);

  const root = new THREE.Group();

  // 1. Soft dark ground contact shadow anchored directly beneath the hero's boots
  const shadowGeo = new THREE.PlaneGeometry(1.75, 1.75);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.028;
  root.add(shadowMesh);

  // Subtle sunlit/biome-colored ground aura ring grounding the illustrated sprite
  const auraGeo = new THREE.PlaneGeometry(1.9, 1.9);
  const auraMat = new THREE.MeshBasicMaterial({
    map: getGlowSpriteTexture(),
    color: theme.footHaloColor,
    transparent: true,
    opacity: 0.3,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const auraMesh = new THREE.Mesh(auraGeo, auraMat);
  auraMesh.rotation.x = -Math.PI / 2;
  auraMesh.position.y = 0.036;
  root.add(auraMesh);

  // 2. Camera-facing billboard pivot anchored at the feet (0, 0, 0)
  const billboardPivot = new THREE.Group();
  root.add(billboardPivot);

  const animGroup = new THREE.Group();
  billboardPivot.add(animGroup);

  const spriteHeight = theme.spriteHeight;
  const spriteGeo = new THREE.PlaneGeometry(spriteHeight, spriteHeight);
  // Shift geometry upward so pivot sits cleanly at the bottom of the boots
  spriteGeo.translate(0, spriteHeight * 0.48, 0);

  const spriteMat = new THREE.MeshBasicMaterial({
    map: frontTex,
    color: 0xffffff,
    transparent: true,
    alphaTest: 0.14,
    side: THREE.DoubleSide,
  });
  const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
  animGroup.add(spriteMesh);

  // Additive hit-flash & attack-pulse silhouette overlay sharing the same geometry/texture
  const flashMat = new THREE.MeshBasicMaterial({
    map: frontTex,
    color: 0xfff3c4,
    transparent: true,
    opacity: 0,
    alphaTest: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flashMesh = new THREE.Mesh(spriteGeo, flashMat);
  flashMesh.position.z = 0.015;
  flashMesh.visible = false;
  animGroup.add(flashMesh);

  // Glowing weapon sparkle burst beside the hero when firing
  const weaponSparkMat = new THREE.SpriteMaterial({
    map: getGlowSpriteTexture(),
    color: theme.accentGlow,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const weaponSpark = new THREE.Sprite(weaponSparkMat);
  weaponSpark.position.set(0.72, spriteHeight * 0.48, 0.06);
  weaponSpark.scale.set(1.25, 1.25, 1);
  animGroup.add(weaponSpark);

  // Animation & directional state
  let stridePhase = 0;
  let idlePhase = 0;
  let aimYawOffset = 0;
  let shootAnim = 0;
  let isHitFlashing = false;
  let showingBack = false;
  let facingRight = true;
  let animScaleX = 1;
  let animScaleY = 1;

  // Keep the 2.5D illustrated hero facing the active camera cleanly on every draw call
  // (works seamlessly in both the top-down gameplay camera AND 360° Showcase turntable!)
  spriteMesh.onBeforeRender = (_renderer, _scene, camera) => {
    root.getWorldQuaternion(_rootWorldQuat);

    // Combine body heading with independent upper-body aim twist
    _aimQuat.setFromAxisAngle(_upAxis, aimYawOffset);
    _facingWorldQuat.copy(_rootWorldQuat).multiply(_aimQuat);

    _heroFwd.set(0, 0, 1).applyQuaternion(_facingWorldQuat);
    _heroFwd.y = 0;
    if (_heroFwd.lengthSq() > 0.0001) {
      _heroFwd.normalize();
    } else {
      _heroFwd.set(0, 0, 1);
    }

    _camBack.set(0, 0, 1).applyQuaternion(camera.quaternion);
    _camBack.y = 0;
    if (_camBack.lengthSq() > 0.0001) {
      _camBack.normalize();
    } else {
      _camBack.set(0, 0, 1);
    }

    _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    _camRight.y = 0;
    if (_camRight.lengthSq() > 0.0001) {
      _camRight.normalize();
    } else {
      _camRight.set(1, 0, 0);
    }

    // Hysteresis prevents rapid sprite-flipping right at 90° cardinal thresholds
    const dotBack = _heroFwd.dot(_camBack);
    if (!showingBack && dotBack < -0.24) {
      showingBack = true;
    } else if (showingBack && dotBack > -0.06) {
      showingBack = false;
    }

    const dotRight = _heroFwd.dot(_camRight);
    if (dotRight > 0.08) {
      facingRight = true;
    } else if (dotRight < -0.08) {
      facingRight = false;
    }

    const activeTex = showingBack ? backTex : frontTex;
    if (spriteMat.map !== activeTex) {
      spriteMat.map = activeTex;
      flashMat.map = activeTex;
      spriteMat.needsUpdate = true;
      flashMat.needsUpdate = true;
    }

    // Front artwork faces right (+1); Back artwork holds weapon left (-1)
    const mirrorSign = showingBack
      ? facingRight
        ? -1
        : 1
      : facingRight
        ? 1
        : -1;

    animGroup.scale.set(mirrorSign * animScaleX, animScaleY, 1);

    // Orient billboard cleanly toward camera while keeping feet grounded at (0,0,0)
    _parentWorldQuatInv.copy(_rootWorldQuat).invert();
    billboardPivot.quaternion.copy(_parentWorldQuatInv).multiply(camera.quaternion);
    billboardPivot.updateMatrixWorld(true);
  };

  return {
    root,
    setAimYawOffset(deltaYaw: number) {
      aimYawOffset = THREE.MathUtils.clamp(deltaYaw, -Math.PI, Math.PI);
    },
    triggerAttack() {
      shootAnim = 1.0;
    },
    updateAnim(moveSpeed, dt, attackPulse = 0) {
      const speedNorm = Math.min(1, moveSpeed / 6.5);
      stridePhase += dt * (4.8 + moveSpeed * 1.65);
      idlePhase += dt * 3.1;
      shootAnim = Math.max(0, shootAnim - dt * 6.0);
      const firePulse = Math.max(attackPulse, shootAnim);

      // Lively Hades-style stride bounce, lean tilt & squash-and-stretch
      const hop = Math.abs(Math.sin(stridePhase)) * 0.16 * speedNorm;
      const swayTilt = Math.sin(stridePhase) * 0.065 * speedNorm;
      const breath = Math.sin(idlePhase) * 0.022 * (1 - speedNorm);
      const strideStretch = (Math.abs(Math.sin(stridePhase)) - 0.45) * 0.075 * speedNorm;

      animGroup.position.y = hop;
      animGroup.rotation.z = swayTilt - firePulse * 0.06;

      animScaleX = 1 - breath - strideStretch * 0.55 + firePulse * 0.1;
      animScaleY = 1 + breath + strideStretch - firePulse * 0.04;

      // Ground shadow tightens slightly when hopping
      const shadowScale = 1 - hop * 0.65;
      shadowMesh.scale.setScalar(shadowScale);
      auraMat.opacity = 0.24 + firePulse * 0.22 + Math.sin(idlePhase) * 0.05;

      // Crisp weapon glow sparkle on attack
      weaponSparkMat.opacity = firePulse * 0.78;
      weaponSpark.scale.setScalar(0.95 + firePulse * 0.55);

      if (!isHitFlashing) {
        if (firePulse > 0.15) {
          flashMesh.visible = true;
          flashMat.color.setHex(theme.accentGlow);
          flashMat.opacity = firePulse * 0.28;
        } else {
          flashMesh.visible = false;
        }
      }
    },
    setHitFlash(active) {
      isHitFlashing = active;
      if (active) {
        flashMesh.visible = true;
        flashMat.color.setHex(0xffffff);
        flashMat.opacity = 0.85;
      } else {
        flashMesh.visible = false;
        flashMat.opacity = 0;
      }
    },
    dispose() {
      shadowGeo.dispose();
      shadowMat.dispose();
      auraGeo.dispose();
      auraMat.dispose();
      spriteGeo.dispose();
      spriteMat.dispose();
      flashMat.dispose();
      weaponSparkMat.dispose();
    },
  };
}

/**
 * Builds a camera-facing 2.5D illustrated Corsair Pirate Captain mesh to stand
 * proudly at the helm of the 3D Gilded Sloop in Waterworld!
 */
export function buildIllustratedPirateCaptainMesh(height = 1.48): {
  group: THREE.Group;
  dispose: () => void;
} {
  const tex = getHeroSpriteTexture('/assets/sprites/hero-pirate-captain.webp');
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(height, height);
  geo.translate(0, height * 0.48, 0);

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color: 0xffffff,
    transparent: true,
    alphaTest: 0.14,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.noOutline = true;
  mesh.userData.noShadow = true;

  const parentQuat = new THREE.Quaternion();
  const invParentQuat = new THREE.Quaternion();
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    if (!group.parent) return;
    group.parent.getWorldQuaternion(parentQuat);
    invParentQuat.copy(parentQuat).invert();
    group.quaternion.copy(invParentQuat).multiply(camera.quaternion);
    group.updateMatrixWorld(true);
  };

  group.add(mesh);
  return {
    group,
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
