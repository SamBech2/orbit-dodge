import * as THREE from 'three';
import type { BiomeConfig } from './biomes/types';
import {
  getArcaneVortexTexture,
  getRuneCircleTexture,
} from './charTextures';
import { ARENA_RADIUS, PALETTE } from './constants';
import {
  createDesertTerrainMaterial,
  createOceanWaterMaterial,
  createTundraTerrainMaterial,
} from './terrainShader';
import {
  createBannerTexture,
  createOasisWaterTexture,
  createSandstoneFlagstoneTextures,
  createWeatheredStoneTextures,
  type MaterialTexturePair,
} from './textures';

export interface DisposableResource {
  dispose: () => void;
}

export interface GateVisual {
  x: number;
  z: number;
  crystal: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  halo: THREE.Sprite;
  vortex: THREE.Mesh;
  vortexMat: THREE.MeshBasicMaterial;
  runePad: THREE.Mesh;
  runePadMat: THREE.MeshBasicMaterial;
  pulseTimer: number;
}

export interface TorchVisual {
  outerFlame: THREE.Mesh;
  innerFlame: THREE.Mesh;
  halo: THREE.Sprite;
  groundPool: THREE.Mesh;
  groundPoolMat: THREE.MeshBasicMaterial;
  phase: number;
  bobGroup?: THREE.Group;
  baseY?: number;
}

export interface BannerVisual {
  mesh: THREE.Mesh;
  baseZ: Float32Array;
  phase: number;
}

export interface AmbientFlier {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  orbitRadius: number;
  altitude: number;
  speed: number;
  angle: number;
  flapPhase: number;
}

export interface BiomeBuildContext {
  root: THREE.Group;
  glowTex: THREE.CanvasTexture;
  track: <T extends DisposableResource>(resource: T) => T;
  gateVisuals: GateVisual[];
  torchVisuals: TorchVisual[];
  bannerVisuals: BannerVisual[];
  swayProps: THREE.Object3D[];
  ambientFliers: AmbientFlier[];
  customUpdaters: Array<(dt: number, animTime: number) => void>;
}

/**
 * Dispatches world generation for the active biome into `ctx.root`, registering
 * every created geometry, material, and non-cached texture via `ctx.track(...)`.
 */
export function buildBiomeWorld(
  config: BiomeConfig,
  ctx: BiomeBuildContext,
): void {
  switch (config.id) {
    case 'desert':
      buildDesertBiome(config, ctx);
      break;
    case 'tundra':
      buildTundraBiome(config, ctx);
      break;
    case 'waterworld':
      buildWaterworldBiome(config, ctx);
      break;
    // Phase 2 & 3 hooks: rainforest, alpine, volcanic
    case 'rainforest':
    case 'alpine':
    case 'volcanic':
    default:
      buildDesertBiome(config, ctx);
      break;
  }
}

// ============================================================================
// Shared Helpers & Biome-Specific Procedural Textures
// ============================================================================

function createFlutteringBanner(
  width: number,
  height: number,
  mat: THREE.MeshStandardMaterial,
  phase: number,
  ctx: BiomeBuildContext,
): THREE.Mesh {
  const geo = ctx.track(new THREE.PlaneGeometry(width, height, 2, 6));
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const baseZ = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    baseZ[i] = pos.getZ(i);
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  ctx.bannerVisuals.push({ mesh, baseZ, phase });
  return mesh;
}

function createDatePalm(
  height: number,
  lean: number,
  trunkMat: THREE.MeshStandardMaterial,
  frondMat: THREE.MeshStandardMaterial,
  ctx: BiomeBuildContext,
  trackSway = true,
): THREE.Group {
  const palm = new THREE.Group();
  const trunkGeo = ctx.track(new THREE.CylinderGeometry(0.18, 0.36, height, 7));
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = height * 0.5;
  trunk.rotation.z = lean;
  trunk.castShadow = true;
  palm.add(trunk);

  const crown = new THREE.Group();
  crown.position.set(-Math.sin(lean) * height * 0.5, height, 0);

  const frondGeo = ctx.track(new THREE.ConeGeometry(0.5, 2.4, 4));
  for (let f = 0; f < 6; f++) {
    const frond = new THREE.Mesh(frondGeo, frondMat);
    const angle = (f / 6) * Math.PI * 2;
    frond.position.set(Math.cos(angle) * 0.95, -0.15, Math.sin(angle) * 0.95);
    frond.rotation.z = -Math.PI * 0.38;
    frond.rotation.y = -angle;
    frond.scale.set(1, 1, 0.25);
    frond.castShadow = true;
    crown.add(frond);
  }

  palm.add(crown);
  if (trackSway) {
    ctx.swayProps.push(crown);
  }
  return palm;
}

function addCirclingBirds(
  count: number,
  bodyColor: number,
  wingColor: number,
  wingSpan: number,
  baseAltitude: number,
  ctx: BiomeBuildContext,
): void {
  const bodyMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: bodyColor,
      roughness: 0.78,
      flatShading: true,
    }),
  );
  const wingMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: wingColor,
      roughness: 0.76,
      flatShading: true,
    }),
  );
  const bodyGeo = ctx.track(new THREE.ConeGeometry(0.18, 0.95, 5));
  const wingGeo = ctx.track(new THREE.BoxGeometry(wingSpan, 0.05, 0.36));

  for (let i = 0; i < count; i++) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.rotation.x = Math.PI / 2;
    group.add(body);

    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.position.set(-wingSpan * 0.48, 0, 0);
    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWing.position.set(wingSpan * 0.48, 0, 0);
    group.add(leftWing, rightWing);

    ctx.root.add(group);
    ctx.ambientFliers.push({
      group,
      leftWing,
      rightWing,
      orbitRadius: 22 + i * 11,
      altitude: baseAltitude + i * 2.4,
      speed: 0.21 + (i % 3) * 0.05,
      angle: (i / count) * Math.PI * 2,
      flapPhase: i * 1.4,
    });
  }
}

/**
 * Generates frosted glacial slate & ice-cracked flagstone textures for the Tundra arena floor.
 */
function createFrozenFlagstoneTextures(): MaterialTexturePair {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Cool glacial frost seams
  ctx.fillStyle = '#7ba8c7';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  const palette = ['#cfe6f5', '#c3def0', '#d8eef9', '#b8d7ec', '#cbe4f4'];

  let seed = 2027;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let row = 0; row < rows; row++) {
    const cols = 4;
    const colW = size / cols;
    const offset = (row % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + offset;
      const y = row * rowH;
      const pad = 4;

      ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
      ctx.fillRect(x + pad, y + pad, colW - pad * 2, rowH - pad * 2);

      // Crisp specular ice bevel
      ctx.fillStyle = 'rgba(245, 252, 255, 0.42)';
      ctx.fillRect(x + pad, y + pad, colW - pad * 2, 4);

      // Deep glacial shadow seam
      ctx.fillStyle = 'rgba(54, 96, 138, 0.22)';
      ctx.fillRect(x + pad, y + rowH - pad - 3, colW - pad * 2, 3);

      const bVal = 185 + Math.floor(rand() * 48);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(x + pad, y + pad, colW - pad * 2, rowH - pad * 2);
    }
  }

  // Hairline frost fractures across the ice surface
  ctx.strokeStyle = 'rgba(232, 250, 255, 0.45)';
  ctx.lineWidth = 1.6;
  bCtx.strokeStyle = '#606060';
  bCtx.lineWidth = 1.6;
  for (let i = 0; i < 24; i++) {
    let fx = rand() * size;
    let fy = rand() * size;
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(fx, fy);
    bCtx.moveTo(fx, fy);
    for (let seg = 0; seg < 4; seg++) {
      fx += (rand() - 0.5) * 58;
      fy += (rand() - 0.5) * 58;
      ctx.lineTo(fx, fy);
      bCtx.lineTo(fx, fy);
    }
    ctx.stroke();
    bCtx.stroke();
  }

  // Fine sparkling hoarfrost grain
  for (let i = 0; i < 2600; i++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const bright = rand() > 0.42;
    ctx.fillStyle = bright
      ? 'rgba(248, 253, 255, 0.22)'
      : 'rgba(84, 132, 174, 0.12)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(9, 9);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(9, 9);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Generates an arctic indigo-and-cyan runic tapestry banner texture for Tundra archways.
 */
function createFrostBannerTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#183760');
  grad.addColorStop(0.65, '#24588a');
  grad.addColorStop(1, '#122745');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Silver-cyan frost border trim
  ctx.fillStyle = '#9ceeff';
  ctx.fillRect(10, 0, 5, h);
  ctx.fillRect(w - 15, 0, 5, h);
  ctx.fillRect(10, 14, w - 20, 6);
  ctx.fillRect(10, h - 34, w - 20, 6);

  // Geometric frost star emblem
  ctx.strokeStyle = '#dff8ff';
  ctx.lineWidth = 3.5;
  ctx.save();
  ctx.translate(w / 2, h * 0.44);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(0, 34);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Tattered swallowtail bottom notch
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(w * 0.22, h);
  ctx.lineTo(w * 0.5, h - 28);
  ctx.lineTo(w * 0.78, h);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a weathered sea-teal & gilded nautical banner texture for Waterworld sea-stacks.
 */
function createMaritimeBannerTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#144e63');
  grad.addColorStop(0.55, '#1d6f82');
  grad.addColorStop(1, '#0f3848');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Gilded nautical trim
  ctx.fillStyle = '#f2c86b';
  ctx.fillRect(10, 0, 5, h);
  ctx.fillRect(w - 15, 0, 5, h);
  ctx.fillRect(10, 14, w - 20, 5);
  ctx.fillRect(10, h - 38, w - 20, 5);

  // Stylized compass anchor emblem
  ctx.strokeStyle = '#ffdf92';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.42, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2, h * 0.42 - 34);
  ctx.lineTo(w / 2, h * 0.42 + 34);
  ctx.moveTo(w / 2 - 28, h * 0.42);
  ctx.lineTo(w / 2 + 28, h * 0.42);
  ctx.stroke();

  // Ragged sea-weathered bottom edge
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(w * 0.25, h - 18);
  ctx.lineTo(w * 0.5, h - 32);
  ctx.lineTo(w * 0.75, h - 14);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a luminous sunken golden nautical compass-rose decal texture for Waterworld center.
 */
function createNauticalCompassTexture(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const half = s / 2;

  ctx.clearRect(0, 0, s, s);

  const glow = ctx.createRadialGradient(half, half, 12, half, half, half - 6);
  glow.addColorStop(0, 'rgba(255, 232, 165, 0.36)');
  glow.addColorStop(0.55, 'rgba(72, 230, 212, 0.16)');
  glow.addColorStop(1, 'rgba(24, 140, 160, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, s, s);

  ctx.strokeStyle = 'rgba(255, 226, 142, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(half, half, half - 22, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(half, half, half - 52, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(half, half, 56, 0, Math.PI * 2);
  ctx.stroke();

  // 8-point nautical compass star
  ctx.save();
  ctx.translate(half, half);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    const len = i % 2 === 0 ? half - 28 : half - 82;
    const width = i % 2 === 0 ? 18 : 11;
    ctx.fillStyle =
      i % 2 === 0
        ? 'rgba(255, 230, 152, 0.65)'
        : 'rgba(130, 240, 228, 0.45)';
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(width, 0);
    ctx.lineTo(0, -34);
    ctx.lineTo(-width, 0);
    ctx.closePath();
    ctx.fill();
  }
  // 32 compass ticks around outer rim
  ctx.strokeStyle = 'rgba(255, 236, 178, 0.65)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 32; i++) {
    ctx.rotate((Math.PI * 2) / 32);
    ctx.beginPath();
    ctx.moveTo(0, -(half - 50));
    ctx.lineTo(0, -(half - 24));
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an animated translucent Aurora Borealis sky curtain ShaderMaterial.
 */
function createAuroraCurtainMaterial(phaseOffset: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0.0 },
      uPhase: { value: phaseOffset },
      uColorLow: { value: new THREE.Color(0x36f5b8) },
      uColorMid: { value: new THREE.Color(0x3ec8ff) },
      uColorHigh: { value: new THREE.Color(0x9b5eff) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float waveA = sin(uv.x * 9.5 + uTime * 0.48 + uPhase) * 6.5;
        float waveB = cos(uv.x * 16.0 - uTime * 0.34 + uPhase * 1.7) * 3.2;
        pos.z += (waveA + waveB) * (0.45 + uv.y * 0.55);
        pos.y += sin(uv.x * 6.0 + uTime * 0.3 + uPhase) * 3.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      uniform vec3 uColorLow;
      uniform vec3 uColorMid;
      uniform vec3 uColorHigh;
      varying vec2 vUv;

      void main() {
        // Vertical shimmering aurora curtain rays
        float rayA = sin(vUv.x * 46.0 + uTime * 0.85 + uPhase) * 0.5 + 0.5;
        float rayB = sin(vUv.x * 84.0 - uTime * 1.25 + uPhase * 2.1) * 0.5 + 0.5;
        float rayBand = pow(max(rayA * 0.65 + rayB * 0.35, 0.0001), 1.6);

        // Soft curtain fade at horizon/top & left/right ends
        float vertFade = smoothstep(0.0, 0.24, vUv.y) * (1.0 - smoothstep(0.42, 1.0, vUv.y));
        float horizFade = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
        float pulse = 0.78 + 0.22 * sin(uTime * 0.7 + vUv.x * 7.0 + uPhase);

        vec3 col = mix(uColorLow, uColorMid, smoothstep(0.08, 0.52, vUv.y));
        col = mix(col, uColorHigh, smoothstep(0.46, 0.92, vUv.y));

        float alpha = vertFade * horizFade * (0.22 + rayBand * 0.58) * pulse * 0.58;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

// ============================================================================
// BIOME 1: SUNSTONE DESERT (Faithful Golden Hour Ruins World)
// ============================================================================

function buildDesertBiome(config: BiomeConfig, ctx: BiomeBuildContext): void {
  const { layout, atmosphere } = config;
  const flagstoneTex = createSandstoneFlagstoneTextures();
  flagstoneTex.map.repeat.set(10, 10);
  flagstoneTex.bumpMap.repeat.set(10, 10);
  const stoneTex = createWeatheredStoneTextures();
  const waterTex = createOasisWaterTexture();
  const bannerTex = createBannerTexture();

  ctx.track(flagstoneTex.map);
  ctx.track(flagstoneTex.bumpMap);
  ctx.track(stoneTex.map);
  ctx.track(stoneTex.bumpMap);
  ctx.track(waterTex);
  ctx.track(bannerTex);

  const weatheredStoneMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.16,
      roughness: 0.86,
      metalness: 0.05,
      flatShading: true,
    }),
  );
  const capStoneMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: PALETTE.pillarCap,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.09,
      roughness: 0.84,
      metalness: 0.06,
      flatShading: true,
    }),
  );
  const goldReliefMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: PALETTE.goldInlay,
      emissive: 0xb87622,
      emissiveIntensity: 0.24,
      roughness: 0.34,
      metalness: 0.55,
    }),
  );
  const bannerMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: bannerTex,
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.82,
      metalness: 0.06,
      side: THREE.DoubleSide,
    }),
  );

  // 1. Arena Flagstone Floor & Rings
  const platformGeo = ctx.track(
    new THREE.CylinderGeometry(ARENA_RADIUS + 0.9, ARENA_RADIUS + 3.0, 2.6, 80),
  );
  const platformMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: flagstoneTex.map,
      bumpMap: flagstoneTex.bumpMap,
      bumpScale: 0.1,
      roughness: 0.9,
      metalness: 0.03,
    }),
  );
  const platform = new THREE.Mesh(platformGeo, platformMat);
  platform.position.y = -1.3;
  platform.receiveShadow = true;
  ctx.root.add(platform);

  const rimGeo = ctx.track(
    new THREE.TorusGeometry(ARENA_RADIUS + 0.55, 0.58, 12, 80),
  );
  const rimMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: PALETTE.arenaRim,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.12;
  rim.receiveShadow = true;
  rim.castShadow = true;
  ctx.root.add(rim);

  const mosaicMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: PALETTE.arenaMosaic,
      roughness: 0.92,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );
  for (const r of [18.5, 28.0, 37.0, ARENA_RADIUS - 1.0]) {
    const ringGeo = ctx.track(new THREE.RingGeometry(r - 0.18, r + 0.18, 80));
    const ring = new THREE.Mesh(ringGeo, mosaicMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.018;
    ring.receiveShadow = true;
    ctx.root.add(ring);
  }

  // 2. Sunken Sun-Dial Plaza
  const plazaGroup = new THREE.Group();
  const plazaRadius = 8.4;
  const baseGeo = ctx.track(new THREE.CircleGeometry(plazaRadius, 48));
  const baseMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xdcc3a1,
      roughness: 0.92,
      metalness: 0.03,
    }),
  );
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.rotation.x = -Math.PI / 2;
  base.position.y = 0.014;
  base.receiveShadow = true;
  plazaGroup.add(base);

  const curbGeo = ctx.track(new THREE.TorusGeometry(plazaRadius, 0.18, 8, 48));
  const curbMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: PALETTE.pillarCap,
      roughness: 0.85,
    }),
  );
  const curb = new THREE.Mesh(curbGeo, curbMat);
  curb.rotation.x = Math.PI / 2;
  curb.position.y = 0.05;
  curb.receiveShadow = true;
  plazaGroup.add(curb);

  const innerSunGeo = ctx.track(new THREE.RingGeometry(1.7, 2.15, 32));
  const innerSun = new THREE.Mesh(innerSunGeo, goldReliefMat);
  innerSun.rotation.x = -Math.PI / 2;
  innerSun.position.y = 0.026;
  plazaGroup.add(innerSun);

  const outerSunGeo = ctx.track(new THREE.RingGeometry(6.7, 7.05, 48));
  const outerSun = new THREE.Mesh(outerSunGeo, goldReliefMat);
  outerSun.rotation.x = -Math.PI / 2;
  outerSun.position.y = 0.026;
  plazaGroup.add(outerSun);

  const rayGeo = ctx.track(new THREE.PlaneGeometry(0.22, 14.8));
  for (let i = 0; i < 6; i++) {
    const ray = new THREE.Mesh(rayGeo, goldReliefMat);
    ray.rotation.x = -Math.PI / 2;
    ray.rotation.z = (i / 6) * Math.PI;
    ray.position.y = 0.024;
    plazaGroup.add(ray);
  }

  const glyphGeo = ctx.track(new THREE.CircleGeometry(0.32, 4));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const glyph = new THREE.Mesh(glyphGeo, goldReliefMat);
    glyph.rotation.x = -Math.PI / 2;
    glyph.rotation.z = a;
    glyph.position.set(Math.cos(a) * 7.65, 0.028, Math.sin(a) * 7.65);
    plazaGroup.add(glyph);
  }
  ctx.root.add(plazaGroup);

  // 3. Broken Sandstone Archways
  const archPlinthGeo = ctx.track(new THREE.BoxGeometry(2.1, 0.58, 2.1));
  const archColGeo = ctx.track(new THREE.CylinderGeometry(0.8, 0.94, 4.1, 10));
  const archCapGeo = ctx.track(new THREE.BoxGeometry(2.0, 0.44, 2.0));
  const trimBandGeo = ctx.track(new THREE.CylinderGeometry(0.88, 0.88, 0.24, 10));
  const lintelLeftGeo = ctx.track(new THREE.BoxGeometry(3.6, 0.78, 1.5));
  const lintelRightGeo = ctx.track(new THREE.BoxGeometry(2.4, 0.72, 1.46));

  layout.archways.forEach((arch, idx) => {
    const group = new THREE.Group();
    group.position.set(arch.x, 0, arch.z);
    group.rotation.y = arch.rotationY;

    const halfSpan = arch.span * 0.5;
    for (const side of [-1, 1]) {
      const plinth = new THREE.Mesh(archPlinthGeo, capStoneMat);
      plinth.position.set(side * halfSpan, 0.29, 0);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);

      const col = new THREE.Mesh(archColGeo, weatheredStoneMat);
      col.position.set(side * halfSpan, 2.55, 0);
      col.castShadow = true;
      col.receiveShadow = true;
      group.add(col);

      const goldBand = new THREE.Mesh(trimBandGeo, goldReliefMat);
      goldBand.position.set(side * halfSpan, 4.1, 0);
      group.add(goldBand);

      const cap = new THREE.Mesh(archCapGeo, capStoneMat);
      cap.position.set(side * halfSpan, 4.75, 0);
      cap.castShadow = true;
      cap.receiveShadow = true;
      group.add(cap);

      const banner = createFlutteringBanner(
        0.95,
        2.35,
        bannerMat,
        idx * 1.4 + side * 0.7,
        ctx,
      );
      banner.position.set(side * (halfSpan - 0.94), 3.45, 0.58);
      group.add(banner);
    }

    const leftSpan = new THREE.Mesh(lintelLeftGeo, weatheredStoneMat);
    leftSpan.position.set(-1.75, 5.28, 0);
    leftSpan.rotation.z = idx % 2 === 0 ? -0.05 : 0.04;
    leftSpan.castShadow = true;
    leftSpan.receiveShadow = true;
    group.add(leftSpan);

    const rightSpan = new THREE.Mesh(lintelRightGeo, capStoneMat);
    rightSpan.position.set(2.3, 5.24, 0);
    rightSpan.rotation.z = idx % 2 === 0 ? 0.07 : -0.06;
    rightSpan.castShadow = true;
    rightSpan.receiveShadow = true;
    group.add(rightSpan);

    ctx.root.add(group);
  });

  // 4. Crumbling Sandstone Temple Walls (strictly inside layout.walls OBBs)
  const rubbleGeo = ctx.track(new THREE.DodecahedronGeometry(0.42, 0));
  for (const wall of layout.walls) {
    const group = new THREE.Group();
    group.position.set(wall.x, 0, wall.z);
    group.rotation.y = wall.rotationY;

    const w = (wall.halfWidth - 0.15) * 2;
    const d = (wall.halfDepth - 0.25) * 2;

    const wallBaseGeo = ctx.track(new THREE.BoxGeometry(w, 1.45, d));
    const wallBase = new THREE.Mesh(wallBaseGeo, weatheredStoneMat);
    wallBase.position.y = 0.725;
    wallBase.castShadow = true;
    wallBase.receiveShadow = true;
    group.add(wallBase);

    const friezeGeo = ctx.track(new THREE.BoxGeometry(w * 0.96, 0.18, d + 0.08));
    const frieze = new THREE.Mesh(friezeGeo, goldReliefMat);
    frieze.position.y = 1.12;
    group.add(frieze);

    const leftCrestGeo = ctx.track(new THREE.BoxGeometry(w * 0.46, 0.92, d * 0.88));
    const leftCrest = new THREE.Mesh(leftCrestGeo, capStoneMat);
    leftCrest.position.set(-w * 0.24, 1.88, 0);
    leftCrest.castShadow = true;
    leftCrest.receiveShadow = true;
    group.add(leftCrest);

    const rightCrestGeo = ctx.track(new THREE.BoxGeometry(w * 0.28, 0.62, d * 0.86));
    const rightCrest = new THREE.Mesh(rightCrestGeo, weatheredStoneMat);
    rightCrest.position.set(w * 0.32, 1.72, 0);
    rightCrest.castShadow = true;
    rightCrest.receiveShadow = true;
    group.add(rightCrest);

    const r1 = new THREE.Mesh(rubbleGeo, capStoneMat);
    r1.position.set(w * 0.14, 0.22, d * 0.42);
    r1.scale.set(1.0, 0.6, 0.75);
    r1.castShadow = true;
    group.add(r1);

    const r2 = new THREE.Mesh(rubbleGeo, weatheredStoneMat);
    r2.position.set(-w * 0.35, 0.2, -d * 0.42);
    r2.scale.set(0.85, 0.55, 0.75);
    r2.castShadow = true;
    group.add(r2);

    ctx.root.add(group);
  }

  // 5. Flickering Bronze Torch Braziers
  const standGeo = ctx.track(new THREE.CylinderGeometry(0.36, 0.54, 1.0, 8));
  const bowlGeo = ctx.track(new THREE.CylinderGeometry(0.6, 0.34, 0.38, 10));
  const emberGeo = ctx.track(new THREE.CylinderGeometry(0.48, 0.48, 0.12, 8));
  const outerFlameGeo = ctx.track(new THREE.ConeGeometry(0.34, 0.96, 6));
  const innerFlameGeo = ctx.track(new THREE.ConeGeometry(0.17, 0.6, 5));
  const groundPoolGeo = ctx.track(new THREE.CircleGeometry(3.6, 24));

  const bronzeMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x6b4b38,
      roughness: 0.44,
      metalness: 0.48,
      flatShading: true,
    }),
  );
  const emberMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xff7034,
      emissive: 0xe65319,
      emissiveIntensity: 1.1,
      roughness: 0.45,
    }),
  );
  const outerFlameMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: PALETTE.torchFlame,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const innerFlameMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xfff5cc,
      transparent: true,
      opacity: 0.96,
    }),
  );
  const torchHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0xffa842,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  layout.torches.forEach((pos, idx) => {
    const group = new THREE.Group();
    group.position.set(pos.x, 0, pos.z);

    const stand = new THREE.Mesh(standGeo, bronzeMat);
    stand.position.y = 0.5;
    stand.castShadow = true;
    stand.receiveShadow = true;
    group.add(stand);

    const bowl = new THREE.Mesh(bowlGeo, bronzeMat);
    bowl.position.y = 1.14;
    bowl.castShadow = true;
    group.add(bowl);

    const ember = new THREE.Mesh(emberGeo, emberMat);
    ember.position.y = 1.3;
    group.add(ember);

    const outerFlame = new THREE.Mesh(outerFlameGeo, outerFlameMat);
    outerFlame.position.y = 1.76;
    group.add(outerFlame);

    const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat);
    innerFlame.position.y = 1.62;
    group.add(innerFlame);

    const halo = new THREE.Sprite(torchHaloMat);
    halo.position.y = 1.8;
    halo.scale.set(2.6, 2.6, 1);
    group.add(halo);

    const groundPoolMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: ctx.glowTex,
        color: 0xffa947,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const groundPool = new THREE.Mesh(groundPoolGeo, groundPoolMat);
    groundPool.rotation.x = -Math.PI / 2;
    groundPool.position.y = 0.025;
    group.add(groundPool);

    ctx.root.add(group);
    ctx.torchVisuals.push({
      outerFlame,
      innerFlame,
      halo,
      groundPool,
      groundPoolMat,
      phase: idx * 1.37,
    });
  });

  // 6. NW Oasis Sanctuary + Date Palms
  const oasis = layout.hazardZone;
  const oasisGroup = new THREE.Group();
  oasisGroup.position.set(oasis.x, 0, oasis.z);

  const waterGeo = ctx.track(new THREE.CircleGeometry(oasis.radius - 0.22, 40));
  const waterMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: waterTex,
      roughness: 0.18,
      metalness: 0.18,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const oasisWaterMesh = new THREE.Mesh(waterGeo, waterMat);
  oasisWaterMesh.rotation.x = -Math.PI / 2;
  oasisWaterMesh.position.y = 0.032;
  oasisWaterMesh.receiveShadow = true;
  oasisGroup.add(oasisWaterMesh);

  const foamGeo = ctx.track(
    new THREE.RingGeometry(oasis.radius - 0.48, oasis.radius - 0.22, 40),
  );
  const foamMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xfef3db,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
    }),
  );
  const oasisFoamMesh = new THREE.Mesh(foamGeo, foamMat);
  oasisFoamMesh.rotation.x = -Math.PI / 2;
  oasisFoamMesh.position.y = 0.038;
  oasisGroup.add(oasisFoamMesh);

  const oasisStoneGeo = ctx.track(new THREE.DodecahedronGeometry(0.45, 1));
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + (i % 2) * 0.1;
    const stone = new THREE.Mesh(oasisStoneGeo, capStoneMat);
    stone.position.set(
      Math.cos(a) * (oasis.radius - 0.08),
      0.1,
      Math.sin(a) * (oasis.radius - 0.08),
    );
    stone.scale.set(
      0.9 + (i % 3) * 0.25,
      0.45,
      0.75 + ((i + 1) % 3) * 0.22,
    );
    stone.rotation.y = a;
    stone.receiveShadow = true;
    oasisGroup.add(stone);
  }

  const reedMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x4d8267,
      roughness: 0.8,
      flatShading: true,
    }),
  );
  const reedGeo = ctx.track(new THREE.CylinderGeometry(0.035, 0.055, 1.1, 5));
  for (const a of [2.2, 2.55, 2.95, 3.4, 3.85, 4.3, 4.75]) {
    for (let k = -1; k <= 1; k++) {
      const reed = new THREE.Mesh(reedGeo, reedMat);
      const r = oasis.radius - 0.48 + Math.abs(k) * 0.12;
      reed.position.set(
        Math.cos(a + k * 0.06) * r,
        0.5,
        Math.sin(a + k * 0.06) * r,
      );
      reed.rotation.z = k * 0.16;
      reed.rotation.x = (k % 2) * 0.1;
      oasisGroup.add(reed);
    }
  }

  const padGeo = ctx.track(new THREE.CircleGeometry(0.46, 10));
  const padMat = ctx.track(
    new THREE.MeshStandardMaterial({ color: 0x4b9478, roughness: 0.72 }),
  );
  const petalGeo = ctx.track(new THREE.ConeGeometry(0.2, 0.36, 5));
  const petalMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xffe49e,
      emissive: 0xe6a83a,
      emissiveIntensity: 0.68,
      roughness: 0.35,
    }),
  );
  const lotusHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0xffd77a,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const lotusBlooms: THREE.Group[] = [];
  for (const lc of [
    { x: -1.6, z: -1.1 },
    { x: 1.8, z: -0.6 },
    { x: -0.4, z: 2.0 },
    { x: 0.9, z: 1.3 },
  ]) {
    const lotus = new THREE.Group();
    lotus.position.set(lc.x, 0.06, lc.z);

    const pad = new THREE.Mesh(padGeo, padMat);
    pad.rotation.x = -Math.PI / 2;
    lotus.add(pad);

    const bloom = new THREE.Mesh(petalGeo, petalMat);
    bloom.position.y = 0.15;
    lotus.add(bloom);

    const halo = new THREE.Sprite(lotusHaloMat);
    halo.position.y = 0.26;
    halo.scale.set(1.3, 1.3, 1);
    lotus.add(halo);

    oasisGroup.add(lotus);
    lotusBlooms.push(lotus);
  }
  ctx.root.add(oasisGroup);

  const palmTrunkMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: PALETTE.palmTrunk,
      roughness: 0.88,
      flatShading: true,
    }),
  );
  const palmFrondMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: PALETTE.palmFrond,
      roughness: 0.76,
      flatShading: true,
      side: THREE.DoubleSide,
    }),
  );
  for (const p of layout.props) {
    const palm = createDatePalm(p.height, p.lean, palmTrunkMat, palmFrondMat, ctx);
    palm.position.set(p.x, 0, p.z);
    ctx.root.add(palm);
  }

  // 7. 8 Grand Rim Portal Archways
  const vortexTex = getArcaneVortexTexture();
  const runeTex = getRuneCircleTexture();

  const gatePlinthGeo = ctx.track(new THREE.BoxGeometry(1.15, 0.5, 1.15));
  const gatePillarGeo = ctx.track(new THREE.CylinderGeometry(0.42, 0.58, 3.4, 6));
  const gateTipGeo = ctx.track(new THREE.ConeGeometry(0.42, 0.85, 6));
  const gateArchGeo = ctx.track(
    new THREE.TorusGeometry(1.65, 0.3, 8, 18, Math.PI),
  );
  const gateVortexGeo = ctx.track(new THREE.CircleGeometry(1.52, 28));
  const gateRuneGeo = ctx.track(new THREE.PlaneGeometry(4.4, 4.4));
  const gateCrystalGeo = ctx.track(new THREE.OctahedronGeometry(0.45, 0));
  const miniBrazierGeo = ctx.track(
    new THREE.CylinderGeometry(0.28, 0.18, 0.5, 7),
  );
  const miniFlameGeo = ctx.track(new THREE.ConeGeometry(0.18, 0.46, 5));
  const miniFlameMat = ctx.track(
    new THREE.MeshBasicMaterial({ color: PALETTE.torchFlame }),
  );
  const gateHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: atmosphere.portalColor,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  layout.spawnGates.forEach((gate, idx) => {
    const group = new THREE.Group();
    const rimX = Math.cos(gate.angle) * (ARENA_RADIUS + 0.05);
    const rimZ = Math.sin(gate.angle) * (ARENA_RADIUS + 0.05);
    group.position.set(rimX, 0, rimZ);
    group.lookAt(0, 0, 0);

    for (const side of [-1, 1]) {
      const plinth = new THREE.Mesh(gatePlinthGeo, capStoneMat);
      plinth.position.set(side * 1.65, 0.25, 0);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);

      const pillar = new THREE.Mesh(gatePillarGeo, weatheredStoneMat);
      pillar.position.set(side * 1.65, 2.2, 0);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      group.add(pillar);

      const tip = new THREE.Mesh(gateTipGeo, goldReliefMat);
      tip.position.set(side * 1.65, 4.3, 0);
      tip.castShadow = true;
      group.add(tip);

      const brazier = new THREE.Mesh(miniBrazierGeo, capStoneMat);
      brazier.position.set(side * 2.35, 0.25, 0.45);
      const flame = new THREE.Mesh(miniFlameGeo, miniFlameMat);
      flame.position.set(side * 2.35, 0.68, 0.45);
      group.add(brazier, flame);
    }

    const arch = new THREE.Mesh(gateArchGeo, weatheredStoneMat);
    arch.position.set(0, 2.65, 0);
    arch.castShadow = true;
    group.add(arch);

    if (idx % 2 === 0) {
      const b = createFlutteringBanner(0.65, 1.65, bannerMat, idx * 0.9, ctx);
      b.position.set(2.15, 2.6, 0.32);
      group.add(b);
    }

    const vortexMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: vortexTex,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const vortex = new THREE.Mesh(gateVortexGeo, vortexMat);
    vortex.position.set(0, 2.15, 0.12);
    group.add(vortex);

    const crystalMat = ctx.track(
      new THREE.MeshStandardMaterial({
        color: atmosphere.portalColor,
        emissive: atmosphere.portalColor,
        emissiveIntensity: 0.35,
        roughness: 0.28,
        metalness: 0.15,
      }),
    );
    const crystal = new THREE.Mesh(gateCrystalGeo, crystalMat);
    crystal.position.set(0, 4.75, 0);
    crystal.castShadow = true;
    group.add(crystal);

    const halo = new THREE.Sprite(gateHaloMat);
    halo.position.set(0, 4.75, 0);
    halo.scale.set(1.3, 1.3, 1);
    group.add(halo);

    const runePadMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: runeTex,
        color: 0xffa654,
        transparent: true,
        opacity: 0.25,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const runePad = new THREE.Mesh(gateRuneGeo, runePadMat);
    runePad.rotation.x = -Math.PI / 2;
    runePad.position.set(0, 0.032, 1.65);
    group.add(runePad);

    ctx.root.add(group);
    ctx.gateVisuals.push({
      x: rimX,
      z: rimZ,
      crystal,
      material: crystalMat,
      halo,
      vortex,
      vortexMat,
      runePad,
      runePadMat,
      pulseTimer: 0,
    });
  });

  // 8. Exterior Desert Canyon Valley
  const duneGeo = ctx.track(new THREE.PlaneGeometry(420, 420, 96, 96));
  duneGeo.rotateX(-Math.PI / 2);
  const posAttr = duneGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const dist = Math.hypot(x, z);
    if (dist <= ARENA_RADIUS + 3.2) {
      posAttr.setY(i, -2.65);
    } else {
      const blend = Math.min(1, (dist - (ARENA_RADIUS + 3.2)) / 24);
      const ridge1 = Math.sin(x * 0.048 + z * 0.032) * 4.8;
      const ridge2 = Math.cos(x * 0.028 - z * 0.055) * 3.6;
      const valleyBowl = Math.min(16, Math.max(0, (dist - 64) * 0.16));
      const riverCenterX = 58 + Math.sin(z * 0.045) * 12;
      const riverDist = Math.abs(x - riverCenterX);
      const riverCarve =
        dist > ARENA_RADIUS + 6 && riverDist < 12
          ? -Math.cos((riverDist / 12) * Math.PI * 0.5) * 4.8
          : 0;
      posAttr.setY(i, -2.2 + blend * (ridge1 + ridge2 + valleyBowl + 2.4) + riverCarve);
    }
  }
  duneGeo.computeVertexNormals();

  const terrainMat = ctx.track(createDesertTerrainMaterial());
  (terrainMat.uniforms.uFogColor.value as THREE.Color).setHex(atmosphere.fogColor);
  terrainMat.uniforms.uFogNear.value = atmosphere.fogNear;
  terrainMat.uniforms.uFogFar.value = atmosphere.fogFar;
  ctx.root.add(new THREE.Mesh(duneGeo, terrainMat));

  // Shimmering winding Canyon River
  const canyonRiverTex = ctx.track(createOasisWaterTexture());
  canyonRiverTex.repeat.set(2, 14);
  const riverPoints: THREE.Vector3[] = [];
  for (let z = -150; z <= 140; z += 14) {
    riverPoints.push(new THREE.Vector3(58 + Math.sin(z * 0.045) * 12, -3.1, z));
  }
  const riverGeo = ctx.track(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(riverPoints), 64, 5.2, 6, false),
  );
  riverGeo.scale(1, 0.05, 1);
  const riverMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: canyonRiverTex,
      color: 0x62c8c2,
      emissive: 0x1c5c63,
      emissiveIntensity: 0.25,
      roughness: 0.14,
      metalness: 0.35,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const riverMesh = new THREE.Mesh(riverGeo, riverMat);
  riverMesh.position.y = -2.85;
  ctx.root.add(riverMesh);

  // Stepped Desert Canyon Cliffs + 3 Petra-Style Rock-Cut Temples
  const cliffMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xb97a5b,
      roughness: 0.92,
      flatShading: true,
    }),
  );
  const cliffCapMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xd8a87b,
      roughness: 0.88,
      flatShading: true,
    }),
  );
  const templeGlowMat = ctx.track(
    new THREE.MeshBasicMaterial({ color: 0xffc668 }),
  );

  const templeColGeo = ctx.track(new THREE.CylinderGeometry(0.58, 0.68, 8.8, 8));
  const entablatureGeo = ctx.track(new THREE.BoxGeometry(12.2, 1.4, 1.8));
  const pedimentGeo = ctx.track(new THREE.ConeGeometry(7.2, 3.6, 4));
  const templeFriezeGeo = ctx.track(new THREE.BoxGeometry(11.6, 0.45, 1.9));
  const doorwayGeo = ctx.track(new THREE.BoxGeometry(2.6, 5.4, 0.5));

  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    if (Math.sin(angle) < -0.68) continue;

    const dist = 86 + (i % 3) * 8;
    const height = 12 + (i % 4) * 4.5;
    const width = 24 + (i % 2) * 7;

    const cliffGroup = new THREE.Group();
    cliffGroup.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
    cliffGroup.lookAt(0, 0, 0);

    const lowerGeo = ctx.track(new THREE.BoxGeometry(width, height * 0.65, 14));
    const lowerTier = new THREE.Mesh(lowerGeo, cliffMat);
    lowerTier.position.y = height * 0.32;

    const upperGeo = ctx.track(
      new THREE.BoxGeometry(width * 0.78, height * 0.44, 10),
    );
    const upperTier = new THREE.Mesh(upperGeo, cliffCapMat);
    upperTier.position.set((i % 2 === 0 ? 1 : -1) * 1.4, height * 0.78, -1.5);
    cliffGroup.add(lowerTier, upperTier);

    if (i === 1 || i === 7 || i === 13) {
      const temple = new THREE.Group();
      temple.position.set(0, 1.0, 7.2);
      for (const cx of [-4.8, -1.8, 1.8, 4.8]) {
        const col = new THREE.Mesh(templeColGeo, capStoneMat);
        col.position.set(cx, 4.4, 0.4);
        temple.add(col);
      }
      const entablature = new THREE.Mesh(entablatureGeo, weatheredStoneMat);
      entablature.position.set(0, 9.2, 0.2);
      const pediment = new THREE.Mesh(pedimentGeo, capStoneMat);
      pediment.rotation.y = Math.PI * 0.25;
      pediment.scale.set(1.2, 1, 0.25);
      pediment.position.set(0, 11.4, 0.2);
      const goldFrieze = new THREE.Mesh(templeFriezeGeo, goldReliefMat);
      goldFrieze.position.set(0, 8.9, 0.25);
      const doorway = new THREE.Mesh(doorwayGeo, templeGlowMat);
      doorway.position.set(0, 2.7, -0.1);
      temple.add(entablature, pediment, goldFrieze, doorway);
      cliffGroup.add(temple);
    }

    ctx.root.add(cliffGroup);
  }

  // Multi-Arch Sandstone Aqueducts + Cascading Sand-Falls
  const sandFalls: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
  const aqPierGeo = ctx.track(new THREE.BoxGeometry(2.2, 11.5, 2.5));
  const aqArchGeo = ctx.track(new THREE.TorusGeometry(3.8, 0.88, 6, 12, Math.PI));
  const aqDeckGeo = ctx.track(new THREE.BoxGeometry(44, 1.9, 2.9));
  const sandFallGeo = ctx.track(new THREE.PlaneGeometry(2.4, 12.2));
  const mistGeo = ctx.track(new THREE.SphereGeometry(2.2, 8, 6));
  const sandMistMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xf6d5a2,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );

  for (const [xPos, rotY] of [
    [72, Math.PI * 0.44],
    [-72, -Math.PI * 0.44],
  ] as const) {
    const aq = new THREE.Group();
    aq.position.set(xPos, -0.5, -18);
    aq.rotation.y = rotY;

    for (let p = -2; p <= 2; p++) {
      const pier = new THREE.Mesh(aqPierGeo, weatheredStoneMat);
      pier.position.set(p * 8.4, 5.75, 0);
      aq.add(pier);
      if (p < 2) {
        const arch = new THREE.Mesh(aqArchGeo, capStoneMat);
        arch.position.set(p * 8.4 + 4.2, 7.8, 0);
        aq.add(arch);
      }
    }
    const deck = new THREE.Mesh(aqDeckGeo, capStoneMat);
    deck.position.set(0, 11.8, 0);
    aq.add(deck);

    for (const sx of [-8.4, 4.2]) {
      const sfMat = ctx.track(
        new THREE.MeshBasicMaterial({
          color: 0xf6cf95,
          transparent: true,
          opacity: 0.4,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const fall = new THREE.Mesh(sandFallGeo, sfMat);
      fall.position.set(sx, 5.6, 1.55);
      aq.add(fall);
      sandFalls.push({ mesh: fall, mat: sfMat });

      const mist = new THREE.Mesh(mistGeo, sandMistMat);
      mist.scale.set(1.5, 0.45, 1.2);
      mist.position.set(sx, 0.4, 1.65);
      aq.add(mist);
    }

    ctx.root.add(aq);
  }

  // Colossal Half-Buried Guardian Statues
  const shoulderGeo = ctx.track(new THREE.BoxGeometry(10.5, 4.2, 4.5));
  const headGeo = ctx.track(new THREE.BoxGeometry(3.8, 4.8, 4.0));
  const nemesGeo = ctx.track(new THREE.CylinderGeometry(3.4, 4.8, 5.6, 6));
  const crownGeo = ctx.track(new THREE.ConeGeometry(1.8, 4.2, 6));
  const browGeo = ctx.track(new THREE.BoxGeometry(4.1, 0.65, 4.2));
  for (const [sx, sz, rotY, tiltZ] of [
    [-62, 42, 0.85, -0.22],
    [56, -58, -0.75, 0.18],
  ] as const) {
    const statue = new THREE.Group();
    statue.position.set(sx, -0.8, sz);
    statue.rotation.set(0.18, rotY, tiltZ);
    statue.scale.setScalar(1.35);

    const shoulder = new THREE.Mesh(shoulderGeo, weatheredStoneMat);
    shoulder.position.y = 1.4;
    const head = new THREE.Mesh(headGeo, capStoneMat);
    head.position.y = 5.6;
    const nemes = new THREE.Mesh(nemesGeo, weatheredStoneMat);
    nemes.position.set(0, 5.4, -0.5);
    const crown = new THREE.Mesh(crownGeo, goldReliefMat);
    crown.position.set(0, 9.6, 0.2);
    const brow = new THREE.Mesh(browGeo, goldReliefMat);
    brow.position.set(0, 7.1, 0.05);
    statue.add(shoulder, head, nemes, crown, brow);
    ctx.root.add(statue);
  }

  // Perimeter Foothills: boulders, dry scrub & outer palms
  const scrubMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x768560,
      roughness: 0.88,
      flatShading: true,
    }),
  );
  const boulderGeo = ctx.track(new THREE.DodecahedronGeometry(1.5, 1));
  const scrubGeo = ctx.track(new THREE.DodecahedronGeometry(0.85, 0));

  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + 0.14;
    const dist = ARENA_RADIUS + 5.2 + (i % 4) * 3.8;
    const bx = Math.cos(a) * dist;
    const bz = Math.sin(a) * dist;

    const boulder = new THREE.Mesh(boulderGeo, capStoneMat);
    boulder.position.set(bx, -0.6 + (i % 3) * 0.45, bz);
    boulder.scale.set(
      1.1 + (i % 3) * 0.45,
      0.75 + (i % 2) * 0.35,
      1.0 + ((i + 1) % 3) * 0.35,
    );
    boulder.rotation.set(i * 0.4, a, i * 0.2);
    ctx.root.add(boulder);

    const scrub = new THREE.Mesh(scrubGeo, scrubMat);
    scrub.position.set(
      bx + Math.cos(a + 0.5) * 2.4,
      -0.9,
      bz + Math.sin(a + 0.5) * 2.4,
    );
    scrub.scale.set(1.2, 0.65, 1.1);
    ctx.root.add(scrub);

    if (i % 3 === 0) {
      const outerPalm = createDatePalm(
        4.8 + (i % 2) * 1.4,
        (i % 2 === 0 ? 1 : -1) * 0.16,
        palmTrunkMat,
        palmFrondMat,
        ctx,
      );
      outerPalm.position.set(
        Math.cos(a - 0.08) * (dist + 2.5),
        -1.2,
        Math.sin(a - 0.08) * (dist + 2.5),
      );
      ctx.root.add(outerPalm);
    }
  }

  // Weathered Gilded Obelisks
  const obeliskGeo = ctx.track(new THREE.CylinderGeometry(0.5, 1.2, 10.5, 4));
  const obeliskTipGeo = ctx.track(new THREE.ConeGeometry(0.5, 1.7, 4));
  [0.22, 1.05, 1.95, 2.78, 3.65, 4.45, 5.45].forEach((angle, i) => {
    const group = new THREE.Group();
    const dist = 62 + (i % 3) * 7;
    group.position.set(Math.cos(angle) * dist, 0.5, Math.sin(angle) * dist);
    group.rotation.y = angle;
    group.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.08;
    group.scale.setScalar(1.0 + (i % 3) * 0.18);
    const shaft = new THREE.Mesh(obeliskGeo, weatheredStoneMat);
    shaft.position.y = 4.2;
    const tip = new THREE.Mesh(obeliskTipGeo, goldReliefMat);
    tip.position.y = 10.25;
    group.add(shaft, tip);
    ctx.root.add(group);
  });

  // Horizon Skyline: Mesas, Pyramids & Northern Desert Citadel
  const mesaMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xb67d6a,
      roughness: 0.94,
      flatShading: true,
    }),
  );
  const pyramidMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xd9ac7e,
      roughness: 0.88,
      flatShading: true,
    }),
  );
  const citadelMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xc2957a,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    }),
  );

  for (const m of [
    { x: -108, z: -98, rTop: 18, rBot: 30, h: 28 },
    { x: 112, z: -96, rTop: 22, rBot: 34, h: 32 },
    { x: -124, z: -20, rTop: 20, rBot: 32, h: 26 },
    { x: 126, z: -15, rTop: 16, rBot: 28, h: 24 },
    { x: -84, z: 112, rTop: 22, rBot: 35, h: 25 },
    { x: 92, z: 108, rTop: 20, rBot: 32, h: 27 },
  ]) {
    const mesaGeo = ctx.track(new THREE.CylinderGeometry(m.rTop, m.rBot, m.h, 7));
    const mesa = new THREE.Mesh(mesaGeo, mesaMat);
    mesa.position.set(m.x, m.h * 0.45, m.z);
    ctx.root.add(mesa);
  }

  for (const py of [
    { x: -56, z: -126, r: 26, h: 36 },
    { x: 64, z: -132, r: 22, h: 30 },
  ]) {
    const pGroup = new THREE.Group();
    pGroup.position.set(py.x, 1, py.z);
    pGroup.rotation.y = Math.PI * 0.25;
    const bodyGeo = ctx.track(new THREE.ConeGeometry(py.r, py.h, 4));
    const body = new THREE.Mesh(bodyGeo, pyramidMat);
    body.position.y = py.h * 0.5;
    const capGeo = ctx.track(new THREE.ConeGeometry(py.r * 0.22, py.h * 0.22, 4));
    const cap = new THREE.Mesh(capGeo, goldReliefMat);
    cap.position.y = py.h * 0.89;
    pGroup.add(body, cap);
    ctx.root.add(pGroup);
  }

  const citadel = new THREE.Group();
  citadel.position.set(0, 1.5, -118);
  const t1Geo = ctx.track(new THREE.BoxGeometry(44, 12, 16));
  const t2Geo = ctx.track(new THREE.BoxGeometry(28, 10, 12));
  const t3Geo = ctx.track(new THREE.BoxGeometry(14, 9, 9));
  const domeGeo = ctx.track(
    new THREE.SphereGeometry(5.8, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
  );
  const towerGeo = ctx.track(new THREE.CylinderGeometry(2.1, 3.0, 31, 8));
  const towerCapGeo = ctx.track(new THREE.ConeGeometry(2.5, 6.5, 8));

  const tier1 = new THREE.Mesh(t1Geo, citadelMat);
  tier1.position.y = 6;
  const tier2 = new THREE.Mesh(t2Geo, citadelMat);
  tier2.position.y = 16;
  const tier3 = new THREE.Mesh(t3Geo, citadelMat);
  tier3.position.y = 25;
  const dome = new THREE.Mesh(domeGeo, goldReliefMat);
  dome.position.y = 29;
  citadel.add(tier1, tier2, tier3, dome);

  for (const side of [-1, 1]) {
    const tower = new THREE.Mesh(towerGeo, citadelMat);
    tower.position.set(side * 26, 15.5, 2);
    const cap = new THREE.Mesh(towerCapGeo, goldReliefMat);
    cap.position.set(side * 26, 33.8, 2);
    citadel.add(tower, cap);
  }
  ctx.root.add(citadel);

  // Circling Desert Hawks
  addCirclingBirds(5, 0x3b2833, 0x3b2833, 1.15, 16, ctx);

  // Golden Embers & Drifting Sand Wind Streaks
  const emberCount = 210;
  const emberPos = new Float32Array(emberCount * 3);
  for (let i = 0; i < emberCount; i++) {
    const r = Math.sqrt(Math.random()) * (ARENA_RADIUS + 10);
    const a = Math.random() * Math.PI * 2;
    emberPos[i * 3] = Math.cos(a) * r;
    emberPos[i * 3 + 1] = 0.5 + Math.random() * 9.5;
    emberPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const emberPointsGeo = ctx.track(new THREE.BufferGeometry());
  emberPointsGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const emberPointsMat = ctx.track(
    new THREE.PointsMaterial({
      color: 0xffd78a,
      size: 0.26,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const emberPoints = new THREE.Points(emberPointsGeo, emberPointsMat);
  ctx.root.add(emberPoints);

  const streakGeo = ctx.track(new THREE.PlaneGeometry(6.4, 0.3));
  const streakMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xffe4b8,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const sandStreaks: Array<{ mesh: THREE.Mesh; speed: number; baseY: number }> = [];
  for (let i = 0; i < 18; i++) {
    const mesh = new THREE.Mesh(streakGeo, streakMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = -0.24;
    const baseY = 0.35 + Math.random() * 2.6;
    mesh.position.set(
      (Math.random() - 0.5) * ARENA_RADIUS * 2.2,
      baseY,
      (Math.random() - 0.5) * ARENA_RADIUS * 1.8,
    );
    ctx.root.add(mesh);
    sandStreaks.push({ mesh, speed: 4.8 + Math.random() * 4.5, baseY });
  }

  // Per-frame Desert updater
  ctx.customUpdaters.push((dt, animTime) => {
    terrainMat.uniforms.uTime.value = animTime;
    canyonRiverTex.offset.y -= dt * 0.14;
    oasisWaterMesh.rotation.z += dt * 0.09;
    oasisFoamMesh.scale.setScalar(1 + Math.sin(animTime * 1.8) * 0.015);

    lotusBlooms.forEach((lotus, idx) => {
      lotus.position.y = 0.06 + Math.sin(animTime * 2.4 + idx * 2.1) * 0.025;
      lotus.rotation.y += dt * 0.25;
    });

    for (let i = 0; i < sandFalls.length; i++) {
      const sf = sandFalls[i];
      sf.mesh.scale.x = 1 + Math.sin(animTime * 4.5 + i * 1.8) * 0.06;
      sf.mat.opacity = 0.36 + Math.sin(animTime * 7 + i * 2.1) * 0.08;
    }

    const pos = emberPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) + dt * (0.38 + (i % 5) * 0.08);
      let x = pos.getX(i) + dt * 0.72;
      if (y > 10.5) y = 0.4;
      if (x > ARENA_RADIUS + 10) x = -(ARENA_RADIUS + 10);
      pos.setXY(i, x, y);
    }
    pos.needsUpdate = true;

    for (const streak of sandStreaks) {
      streak.mesh.position.x += streak.speed * dt;
      streak.mesh.position.z += streak.speed * 0.25 * dt;
      streak.mesh.position.y =
        streak.baseY + Math.sin(animTime * 2.2 + streak.speed) * 0.14;
      if (streak.mesh.position.x > ARENA_RADIUS + 14) {
        streak.mesh.position.x = -(ARENA_RADIUS + 14);
        streak.mesh.position.z = (Math.random() - 0.5) * ARENA_RADIUS * 1.8;
      }
    }
  });
}

// ============================================================================
// BIOME 2: FROZEN TUNDRA (Aurora Glacial Basin & Thermal Springs)
// ============================================================================

function buildTundraBiome(config: BiomeConfig, ctx: BiomeBuildContext): void {
  const { layout, atmosphere } = config;
  const floorTex = createFrozenFlagstoneTextures();
  const frostBannerTex = createFrostBannerTexture();
  const springWaterTex = createOasisWaterTexture();

  ctx.track(floorTex.map);
  ctx.track(floorTex.bumpMap);
  ctx.track(frostBannerTex);
  ctx.track(springWaterTex);

  const frostStoneMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x8fb8d6,
      roughness: 0.58,
      metalness: 0.14,
      flatShading: true,
    }),
  );
  const darkSlateMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x3f5d7c,
      roughness: 0.72,
      metalness: 0.12,
      flatShading: true,
    }),
  );
  const glacierIceMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x76d6f7,
      emissive: 0x1c6f9c,
      emissiveIntensity: 0.34,
      roughness: 0.18,
      metalness: 0.22,
      transparent: true,
      opacity: 0.86,
      flatShading: true,
    }),
  );
  const crystalGlowMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xc2f5ff,
      emissive: 0x4ad6ff,
      emissiveIntensity: 0.72,
      roughness: 0.15,
      metalness: 0.24,
      flatShading: true,
    }),
  );
  const snowCapMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xeef7ff,
      roughness: 0.76,
      metalness: 0.04,
      flatShading: true,
    }),
  );
  const frostBannerMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: frostBannerTex,
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.72,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
  );

  // 1. Frosted Glacial Arena Floor + Runic Cyan Compass Ring + Jagged Ice Rim
  const platformGeo = ctx.track(
    new THREE.CylinderGeometry(ARENA_RADIUS + 0.9, ARENA_RADIUS + 3.2, 2.6, 80),
  );
  const platformMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: floorTex.map,
      bumpMap: floorTex.bumpMap,
      bumpScale: 0.08,
      roughness: 0.34,
      metalness: 0.16,
    }),
  );
  const platform = new THREE.Mesh(platformGeo, platformMat);
  platform.position.y = -1.3;
  platform.receiveShadow = true;
  ctx.root.add(platform);

  const rimGeo = ctx.track(
    new THREE.TorusGeometry(ARENA_RADIUS + 0.55, 0.58, 10, 80),
  );
  const rim = new THREE.Mesh(rimGeo, frostStoneMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.14;
  rim.receiveShadow = true;
  rim.castShadow = true;
  ctx.root.add(rim);

  // Jagged crystalline ice teeth lining the outer tundra arena rim
  const rimShardGeo = ctx.track(new THREE.ConeGeometry(0.65, 2.2, 5));
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const shard = new THREE.Mesh(
      rimShardGeo,
      i % 2 === 0 ? glacierIceMat : snowCapMat,
    );
    shard.position.set(
      Math.cos(a) * (ARENA_RADIUS + 1.15),
      0.55 + (i % 3) * 0.22,
      Math.sin(a) * (ARENA_RADIUS + 1.15),
    );
    shard.rotation.set((i % 2 === 0 ? 1 : -1) * 0.16, a, 0.22);
    shard.scale.set(0.85 + (i % 3) * 0.25, 0.8 + (i % 4) * 0.22, 0.85);
    ctx.root.add(shard);
  }

  // Concentric inlaid frost skating lanes
  const frostLineMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x8be5ff,
      emissive: 0x2a8cb8,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.2,
      side: THREE.DoubleSide,
    }),
  );
  for (const r of [18.0, 28.0, 37.0, ARENA_RADIUS - 1.0]) {
    const ringGeo = ctx.track(new THREE.RingGeometry(r - 0.16, r + 0.16, 80));
    const ring = new THREE.Mesh(ringGeo, frostLineMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    ctx.root.add(ring);
  }

  // Central Runic Ice Compass Plaza
  const compassGroup = new THREE.Group();
  const rinkBaseGeo = ctx.track(new THREE.CircleGeometry(8.6, 48));
  const rinkBaseMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xb7dff5,
      roughness: 0.2,
      metalness: 0.25,
    }),
  );
  const rinkBase = new THREE.Mesh(rinkBaseGeo, rinkBaseMat);
  rinkBase.rotation.x = -Math.PI / 2;
  rinkBase.position.y = 0.015;
  rinkBase.receiveShadow = true;
  compassGroup.add(rinkBase);

  const innerRingGeo = ctx.track(new THREE.RingGeometry(1.8, 2.25, 32));
  const innerRing = new THREE.Mesh(innerRingGeo, crystalGlowMat);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.028;
  compassGroup.add(innerRing);

  const outerRingGeo = ctx.track(new THREE.RingGeometry(6.9, 7.35, 48));
  const outerRing = new THREE.Mesh(outerRingGeo, crystalGlowMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.028;
  compassGroup.add(outerRing);

  const spokeGeo = ctx.track(new THREE.PlaneGeometry(0.2, 15.2));
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(spokeGeo, frostLineMat);
    spoke.rotation.x = -Math.PI / 2;
    spoke.rotation.z = (i / 4) * Math.PI;
    spoke.position.y = 0.025;
    compassGroup.add(spoke);
  }

  const runeDiamondGeo = ctx.track(new THREE.CircleGeometry(0.36, 4));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rune = new THREE.Mesh(runeDiamondGeo, crystalGlowMat);
    rune.rotation.x = -Math.PI / 2;
    rune.rotation.z = a;
    rune.position.set(Math.cos(a) * 7.9, 0.03, Math.sin(a) * 7.9);
    compassGroup.add(rune);
  }
  ctx.root.add(compassGroup);

  // 2. 4 Towering Translucent-Crystalline Blue Ice Archways (strictly matching layout.obstacles)
  const archPlinthGeo = ctx.track(new THREE.CylinderGeometry(1.12, 1.32, 0.62, 6));
  const archPillarGeo = ctx.track(new THREE.CylinderGeometry(0.72, 0.92, 4.3, 6));
  const archCrystalCapGeo = ctx.track(new THREE.ConeGeometry(0.78, 1.55, 6));
  const archBandGeo = ctx.track(new THREE.CylinderGeometry(0.86, 0.88, 0.24, 6));
  const archBeamGeo = ctx.track(new THREE.BoxGeometry(3.8, 0.82, 1.35));

  layout.archways.forEach((arch, idx) => {
    const group = new THREE.Group();
    group.position.set(arch.x, 0, arch.z);
    group.rotation.y = arch.rotationY;

    const halfSpan = arch.span * 0.5;
    for (const side of [-1, 1]) {
      const plinth = new THREE.Mesh(archPlinthGeo, darkSlateMat);
      plinth.position.set(side * halfSpan, 0.31, 0);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);

      const col = new THREE.Mesh(archPillarGeo, glacierIceMat);
      col.position.set(side * halfSpan, 2.75, 0);
      col.castShadow = true;
      col.receiveShadow = true;
      group.add(col);

      const band = new THREE.Mesh(archBandGeo, crystalGlowMat);
      band.position.set(side * halfSpan, 4.2, 0);
      group.add(band);

      const cap = new THREE.Mesh(archCrystalCapGeo, crystalGlowMat);
      cap.position.set(side * halfSpan, 5.6, 0);
      cap.castShadow = true;
      group.add(cap);

      const banner = createFlutteringBanner(
        0.92,
        2.3,
        frostBannerMat,
        idx * 1.3 + side * 0.8,
        ctx,
      );
      banner.position.set(side * (halfSpan - 0.96), 3.45, 0.52);
      group.add(banner);
    }

    // Pointed twin-crystal gothic ice arch span
    const leftSpan = new THREE.Mesh(archBeamGeo, glacierIceMat);
    leftSpan.position.set(-halfSpan * 0.48, 5.35, 0);
    leftSpan.rotation.z = 0.22;
    leftSpan.castShadow = true;
    group.add(leftSpan);

    const rightSpan = new THREE.Mesh(archBeamGeo, glacierIceMat);
    rightSpan.position.set(halfSpan * 0.48, 5.35, 0);
    rightSpan.rotation.z = -0.22;
    rightSpan.castShadow = true;
    group.add(rightSpan);

    const apexShard = new THREE.Mesh(archCrystalCapGeo, snowCapMat);
    apexShard.position.set(0, 6.25, 0);
    apexShard.scale.set(0.68, 0.9, 0.68);
    group.add(apexShard);

    ctx.root.add(group);
  });

  // 3. 6 Jagged Stratified Blue Glacier Walls (strictly inside layout.walls OBBs)
  const iceChunkGeo = ctx.track(new THREE.OctahedronGeometry(0.45, 0));
  for (const wall of layout.walls) {
    const group = new THREE.Group();
    group.position.set(wall.x, 0, wall.z);
    group.rotation.y = wall.rotationY;

    const w = (wall.halfWidth - 0.16) * 2;
    const d = (wall.halfDepth - 0.24) * 2;

    const lowerGeo = ctx.track(new THREE.BoxGeometry(w, 1.35, d));
    const lower = new THREE.Mesh(lowerGeo, darkSlateMat);
    lower.position.y = 0.675;
    lower.castShadow = true;
    lower.receiveShadow = true;
    group.add(lower);

    const iceBandGeo = ctx.track(new THREE.BoxGeometry(w * 0.98, 0.46, d * 0.94));
    const iceBand = new THREE.Mesh(iceBandGeo, crystalGlowMat);
    iceBand.position.y = 1.48;
    group.add(iceBand);

    // Jagged translucent glacier peaks strictly inside footprint
    const peakCount = 4;
    for (let k = 0; k < peakCount; k++) {
      const px = ((k + 0.5) / peakCount - 0.5) * (w * 0.84);
      const peakH = 1.3 + ((k * 7) % 3) * 0.55;
      const peakGeo = ctx.track(new THREE.ConeGeometry(d * 0.46, peakH, 5));
      const peak = new THREE.Mesh(
        peakGeo,
        k % 2 === 0 ? glacierIceMat : snowCapMat,
      );
      peak.position.set(px, 1.65 + peakH * 0.45, 0);
      peak.rotation.z = (k % 2 === 0 ? 1 : -1) * 0.08;
      peak.castShadow = true;
      group.add(peak);
    }

    const chunk1 = new THREE.Mesh(iceChunkGeo, glacierIceMat);
    chunk1.position.set(w * 0.22, 0.24, d * 0.42);
    chunk1.scale.set(0.95, 0.65, 0.72);
    group.add(chunk1);

    const chunk2 = new THREE.Mesh(iceChunkGeo, snowCapMat);
    chunk2.position.set(-w * 0.3, 0.22, -d * 0.42);
    chunk2.scale.set(0.85, 0.58, 0.7);
    group.add(chunk2);

    ctx.root.add(group);
  }

  // 4. 8 Frost-Iron Braziers with Cyan Spirit Flames
  const standGeo = ctx.track(new THREE.CylinderGeometry(0.32, 0.52, 1.05, 6));
  const bowlGeo = ctx.track(new THREE.CylinderGeometry(0.58, 0.32, 0.38, 8));
  const iceCoreGeo = ctx.track(new THREE.OctahedronGeometry(0.36, 0));
  const outerFlameGeo = ctx.track(new THREE.ConeGeometry(0.34, 1.04, 6));
  const innerFlameGeo = ctx.track(new THREE.ConeGeometry(0.17, 0.64, 5));
  const groundPoolGeo = ctx.track(new THREE.CircleGeometry(3.8, 24));

  const frostIronMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x2c3c52,
      roughness: 0.42,
      metalness: 0.62,
      flatShading: true,
    }),
  );
  const outerFlameMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0x4ce6ff,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const innerFlameMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xeaffff,
      transparent: true,
      opacity: 0.96,
    }),
  );
  const frostHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0x62ebff,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  layout.torches.forEach((pos, idx) => {
    const group = new THREE.Group();
    group.position.set(pos.x, 0, pos.z);

    const stand = new THREE.Mesh(standGeo, frostIronMat);
    stand.position.y = 0.525;
    stand.castShadow = true;
    stand.receiveShadow = true;
    group.add(stand);

    const bowl = new THREE.Mesh(bowlGeo, frostIronMat);
    bowl.position.y = 1.18;
    bowl.castShadow = true;
    group.add(bowl);

    const iceCore = new THREE.Mesh(iceCoreGeo, crystalGlowMat);
    iceCore.position.y = 1.38;
    group.add(iceCore);

    const outerFlame = new THREE.Mesh(outerFlameGeo, outerFlameMat);
    outerFlame.position.y = 1.82;
    group.add(outerFlame);

    const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat);
    innerFlame.position.y = 1.66;
    group.add(innerFlame);

    const halo = new THREE.Sprite(frostHaloMat);
    halo.position.y = 1.86;
    halo.scale.set(2.7, 2.7, 1);
    group.add(halo);

    const groundPoolMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: ctx.glowTex,
        color: 0x5be4ff,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const groundPool = new THREE.Mesh(groundPoolGeo, groundPoolMat);
    groundPool.rotation.x = -Math.PI / 2;
    groundPool.position.y = 0.026;
    group.add(groundPool);

    ctx.root.add(group);
    ctx.torchVisuals.push({
      outerFlame,
      innerFlame,
      halo,
      groundPool,
      groundPoolMat,
      phase: idx * 1.45,
    });
  });

  // 5. Steaming NE Thermal Hot-Spring Pool (layout.hazardZone)
  const spring = layout.hazardZone;
  const springGroup = new THREE.Group();
  springGroup.position.set(spring.x, 0, spring.z);

  const springWaterGeo = ctx.track(
    new THREE.CircleGeometry(spring.radius - 0.22, 44),
  );
  const springWaterMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: springWaterTex,
      color: 0x58f0e2,
      emissive: 0x16808a,
      emissiveIntensity: 0.48,
      roughness: 0.14,
      metalness: 0.18,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const springWaterMesh = new THREE.Mesh(springWaterGeo, springWaterMat);
  springWaterMesh.rotation.x = -Math.PI / 2;
  springWaterMesh.position.y = 0.036;
  springGroup.add(springWaterMesh);

  const springRippleGeo = ctx.track(
    new THREE.RingGeometry(spring.radius - 0.56, spring.radius - 0.22, 44),
  );
  const springRippleMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xdafcff,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const springRipple = new THREE.Mesh(springRippleGeo, springRippleMat);
  springRipple.rotation.x = -Math.PI / 2;
  springRipple.position.y = 0.044;
  springGroup.add(springRipple);

  // Snow-dusted dark volcanic rim stones around the thermal pool
  const basaltMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4858,
      roughness: 0.88,
      flatShading: true,
    }),
  );
  const rimRockGeo = ctx.track(new THREE.DodecahedronGeometry(0.48, 1));
  const rimSnowGeo = ctx.track(new THREE.DodecahedronGeometry(0.32, 0));
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + (i % 2) * 0.08;
    const rx = Math.cos(a) * (spring.radius - 0.05);
    const rz = Math.sin(a) * (spring.radius - 0.05);
    const rock = new THREE.Mesh(rimRockGeo, basaltMat);
    rock.position.set(rx, 0.12, rz);
    rock.scale.set(1.0 + (i % 3) * 0.24, 0.52, 0.82 + ((i + 1) % 3) * 0.2);
    rock.rotation.y = a;
    springGroup.add(rock);

    if (i % 2 === 0) {
      const snowCap = new THREE.Mesh(rimSnowGeo, snowCapMat);
      snowCap.position.set(rx, 0.32, rz);
      snowCap.scale.set(1.05, 0.35, 0.9);
      springGroup.add(snowCap);
    }
  }

  // Continuously rising soft white steam puffs above the thermal spring
  const steamPuffs: Array<{
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    baseX: number;
    baseZ: number;
    speed: number;
    phase: number;
  }> = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + i * 0.4;
    const r = (0.2 + (i % 4) * 0.2) * (spring.radius - 1.0);
    const mat = ctx.track(
      new THREE.SpriteMaterial({
        map: ctx.glowTex,
        color: 0xe6fbff,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
    );
    const sprite = new THREE.Sprite(mat);
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;
    sprite.position.set(bx, 0.5, bz);
    springGroup.add(sprite);
    steamPuffs.push({
      sprite,
      mat,
      baseX: bx,
      baseZ: bz,
      speed: 0.36 + (i % 3) * 0.11,
      phase: i / 14,
    });
  }
  ctx.root.add(springGroup);

  // 6. Snow-Laden Alpine Pines & Crystalline Ice Spires (exact layout.props positions)
  const pineTrunkMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x4b3830,
      roughness: 0.9,
      flatShading: true,
    }),
  );
  const pineNeedlesMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x225256,
      roughness: 0.82,
      flatShading: true,
    }),
  );
  const spireCrystalGeo = ctx.track(new THREE.ConeGeometry(0.58, 1.0, 5));

  layout.props.forEach((p, idx) => {
    const isPine = idx < 4;
    if (isPine) {
      const pine = new THREE.Group();
      pine.position.set(p.x, 0, p.z);

      const trunkGeo = ctx.track(
        new THREE.CylinderGeometry(0.16, 0.34, p.height * 0.45, 6),
      );
      const trunk = new THREE.Mesh(trunkGeo, pineTrunkMat);
      trunk.position.y = p.height * 0.22;
      trunk.castShadow = true;
      pine.add(trunk);

      const foliage = new THREE.Group();
      foliage.position.y = p.height * 0.28;
      foliage.rotation.z = p.lean * 0.45;
      for (let tier = 0; tier < 4; tier++) {
        const tierR = (1.35 - tier * 0.26) * (p.height / 5.0);
        const tierH = (1.55 - tier * 0.16) * (p.height / 5.0);
        const boughGeo = ctx.track(new THREE.ConeGeometry(tierR, tierH, 7));
        const bough = new THREE.Mesh(boughGeo, pineNeedlesMat);
        bough.position.y = tier * (p.height * 0.17) + tierH * 0.4;
        bough.castShadow = true;
        foliage.add(bough);

        const snowGeo = ctx.track(
          new THREE.ConeGeometry(tierR * 0.82, tierH * 0.56, 7),
        );
        const snow = new THREE.Mesh(snowGeo, snowCapMat);
        snow.position.y = bough.position.y + tierH * 0.25;
        foliage.add(snow);
      }
      pine.add(foliage);
      ctx.swayProps.push(foliage);
      ctx.root.add(pine);
    } else {
      // Crystalline ice spire cluster within collider footprint
      const spire = new THREE.Group();
      spire.position.set(p.x, 0, p.z);

      const main = new THREE.Mesh(spireCrystalGeo, glacierIceMat);
      main.scale.set(1.0, p.height, 1.0);
      main.position.y = p.height * 0.48;
      main.rotation.z = p.lean * 0.55;
      main.castShadow = true;
      spire.add(main);

      const sub1 = new THREE.Mesh(spireCrystalGeo, crystalGlowMat);
      sub1.scale.set(0.62, p.height * 0.62, 0.62);
      sub1.position.set(0.32, p.height * 0.28, 0.22);
      sub1.rotation.set(0.18, 0.6, -0.22);
      spire.add(sub1);

      const sub2 = new THREE.Mesh(spireCrystalGeo, snowCapMat);
      sub2.scale.set(0.54, p.height * 0.46, 0.54);
      sub2.position.set(-0.3, p.height * 0.2, -0.2);
      sub2.rotation.set(-0.16, 1.4, 0.26);
      spire.add(sub2);

      ctx.root.add(spire);
    }
  });

  // 7. 8 Frost-Monolith Rim Portals
  const vortexTex = getArcaneVortexTexture();
  const runeTex = getRuneCircleTexture();

  const gatePlinthGeo = ctx.track(new THREE.BoxGeometry(1.18, 0.54, 1.18));
  const gatePillarGeo = ctx.track(new THREE.CylinderGeometry(0.4, 0.58, 3.55, 6));
  const gateTipGeo = ctx.track(new THREE.ConeGeometry(0.44, 1.05, 6));
  const gateArchGeo = ctx.track(
    new THREE.TorusGeometry(1.65, 0.3, 6, 18, Math.PI),
  );
  const gateVortexGeo = ctx.track(new THREE.CircleGeometry(1.52, 28));
  const gateRuneGeo = ctx.track(new THREE.PlaneGeometry(4.4, 4.4));
  const gateCrystalGeo = ctx.track(new THREE.OctahedronGeometry(0.46, 0));
  const miniBrazierGeo = ctx.track(
    new THREE.CylinderGeometry(0.28, 0.18, 0.5, 6),
  );
  const miniFlameGeo = ctx.track(new THREE.ConeGeometry(0.18, 0.48, 5));
  const miniFlameMat = ctx.track(
    new THREE.MeshBasicMaterial({ color: 0x62f0ff }),
  );
  const gateHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: atmosphere.portalColor,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  layout.spawnGates.forEach((gate, idx) => {
    const group = new THREE.Group();
    const rimX = Math.cos(gate.angle) * (ARENA_RADIUS + 0.05);
    const rimZ = Math.sin(gate.angle) * (ARENA_RADIUS + 0.05);
    group.position.set(rimX, 0, rimZ);
    group.lookAt(0, 0, 0);

    for (const side of [-1, 1]) {
      const plinth = new THREE.Mesh(gatePlinthGeo, darkSlateMat);
      plinth.position.set(side * 1.65, 0.27, 0);
      plinth.castShadow = true;
      group.add(plinth);

      const pillar = new THREE.Mesh(gatePillarGeo, frostStoneMat);
      pillar.position.set(side * 1.65, 2.25, 0);
      pillar.castShadow = true;
      group.add(pillar);

      const tip = new THREE.Mesh(gateTipGeo, crystalGlowMat);
      tip.position.set(side * 1.65, 4.45, 0);
      group.add(tip);

      const brazier = new THREE.Mesh(miniBrazierGeo, frostIronMat);
      brazier.position.set(side * 2.35, 0.25, 0.45);
      const flame = new THREE.Mesh(miniFlameGeo, miniFlameMat);
      flame.position.set(side * 2.35, 0.68, 0.45);
      group.add(brazier, flame);
    }

    const arch = new THREE.Mesh(gateArchGeo, glacierIceMat);
    arch.position.set(0, 2.7, 0);
    group.add(arch);

    if (idx % 2 === 0) {
      const b = createFlutteringBanner(
        0.65,
        1.65,
        frostBannerMat,
        idx * 0.9,
        ctx,
      );
      b.position.set(2.15, 2.6, 0.32);
      group.add(b);
    }

    const vortexMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: vortexTex,
        color: 0x6ce2ff,
        transparent: true,
        opacity: 0.46,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const vortex = new THREE.Mesh(gateVortexGeo, vortexMat);
    vortex.position.set(0, 2.15, 0.12);
    group.add(vortex);

    const crystalMat = ctx.track(
      new THREE.MeshStandardMaterial({
        color: 0xb8f6ff,
        emissive: atmosphere.portalColor,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.2,
      }),
    );
    const crystal = new THREE.Mesh(gateCrystalGeo, crystalMat);
    crystal.position.set(0, 4.82, 0);
    group.add(crystal);

    const halo = new THREE.Sprite(gateHaloMat);
    halo.position.set(0, 4.82, 0);
    halo.scale.set(1.4, 1.4, 1);
    group.add(halo);

    const runePadMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: runeTex,
        color: 0x56d8ff,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const runePad = new THREE.Mesh(gateRuneGeo, runePadMat);
    runePad.rotation.x = -Math.PI / 2;
    runePad.position.set(0, 0.034, 1.65);
    group.add(runePad);

    ctx.root.add(group);
    ctx.gateVisuals.push({
      x: rimX,
      z: rimZ,
      crystal,
      material: crystalMat,
      halo,
      vortex,
      vortexMat,
      runePad,
      runePadMat,
      pulseTimer: 0,
    });
  });

  // 8. Exterior Frozen Tundra Snow-Basin Terrain + Glacial Peaks + Aurora Borealis
  const terrainGeo = ctx.track(new THREE.PlaneGeometry(420, 420, 96, 96));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const dist = Math.hypot(x, z);
    if (dist <= ARENA_RADIUS + 3.4) {
      posAttr.setY(i, -2.6);
    } else {
      const blend = Math.min(1, (dist - (ARENA_RADIUS + 3.4)) / 22);
      const drift1 = Math.sin(x * 0.042 - z * 0.036) * 5.2;
      const drift2 = Math.cos(x * 0.03 + z * 0.052) * 3.9;
      const ridgeBowl = Math.min(24, Math.max(0, (dist - 62) * 0.22));
      const glacierTooth =
        dist > 78
          ? Math.max(0, Math.sin(Math.atan2(z, x) * 7.0) * 6.5) *
            Math.min(1, (dist - 78) / 38)
          : 0;
      posAttr.setY(
        i,
        -2.2 + blend * (drift1 + drift2 + ridgeBowl + glacierTooth + 2.6),
      );
    }
  }
  terrainGeo.computeVertexNormals();

  const tundraTerrainMat = ctx.track(createTundraTerrainMaterial());
  (tundraTerrainMat.uniforms.uFogColor.value as THREE.Color).setHex(
    atmosphere.fogColor,
  );
  tundraTerrainMat.uniforms.uFogNear.value = atmosphere.fogNear;
  tundraTerrainMat.uniforms.uFogFar.value = atmosphere.fogFar;
  ctx.root.add(new THREE.Mesh(terrainGeo, tundraTerrainMat));

  // Jagged Snow-Capped Glacial Mountain Peaks & Frozen Cliff Waterfalls
  const mountainMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x456c96,
      roughness: 0.85,
      flatShading: true,
    }),
  );
  const waterfallMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x9ef0ff,
      emissive: 0x2b95c4,
      emissiveIntensity: 0.42,
      roughness: 0.16,
      metalness: 0.24,
      transparent: true,
      opacity: 0.84,
      flatShading: true,
    }),
  );
  const waterfallGeo = ctx.track(new THREE.PlaneGeometry(4.6, 18.5, 3, 6));

  const peakSpecs = [
    { x: -96, z: -104, r: 26, h: 48, fall: true },
    { x: 102, z: -98, r: 28, h: 52, fall: true },
    { x: -118, z: -18, r: 24, h: 40, fall: false },
    { x: 118, z: -14, r: 25, h: 42, fall: true },
    { x: -88, z: 96, r: 24, h: 38, fall: false },
    { x: 90, z: 98, r: 26, h: 42, fall: true },
    { x: -58, z: -124, r: 22, h: 44, fall: false },
    { x: 60, z: -126, r: 24, h: 46, fall: false },
  ];
  for (const pk of peakSpecs) {
    const group = new THREE.Group();
    group.position.set(pk.x, -1.0, pk.z);
    group.lookAt(0, 0, 0);

    const bodyGeo = ctx.track(new THREE.ConeGeometry(pk.r, pk.h, 6));
    const body = new THREE.Mesh(bodyGeo, mountainMat);
    body.position.y = pk.h * 0.48;
    group.add(body);

    const capGeo = ctx.track(
      new THREE.ConeGeometry(pk.r * 0.42, pk.h * 0.42, 6),
    );
    const cap = new THREE.Mesh(capGeo, snowCapMat);
    cap.position.y = pk.h * 0.78;
    group.add(cap);

    if (pk.fall) {
      const fall = new THREE.Mesh(waterfallGeo, waterfallMat);
      fall.position.set(0, 10.5, pk.r * 0.56);
      fall.rotation.x = -0.34;
      group.add(fall);
    }
    ctx.root.add(group);
  }

  // Outer Perimeter Frozen Pine Groves & Ice Boulders
  const outerIceBoulderGeo = ctx.track(new THREE.DodecahedronGeometry(1.7, 0));
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + 0.1;
    const dist = ARENA_RADIUS + 6.5 + (i % 4) * 4.2;
    const bx = Math.cos(a) * dist;
    const bz = Math.sin(a) * dist;

    const boulder = new THREE.Mesh(
      outerIceBoulderGeo,
      i % 2 === 0 ? glacierIceMat : snowCapMat,
    );
    boulder.position.set(bx, -0.4 + (i % 3) * 0.35, bz);
    boulder.scale.set(1.2, 0.8 + (i % 2) * 0.5, 1.1);
    boulder.rotation.set(i * 0.3, a, i * 0.2);
    ctx.root.add(boulder);

    if (i % 2 === 0) {
      const h = 5.2 + (i % 3) * 1.4;
      const pine = new THREE.Group();
      pine.position.set(
        Math.cos(a + 0.08) * (dist + 3.2),
        -1.2,
        Math.sin(a + 0.08) * (dist + 3.2),
      );
      const tGeo = ctx.track(new THREE.CylinderGeometry(0.18, 0.35, h * 0.4, 5));
      const trunk = new THREE.Mesh(tGeo, pineTrunkMat);
      trunk.position.y = h * 0.2;
      pine.add(trunk);
      const coneGeo = ctx.track(new THREE.ConeGeometry(1.55, h * 0.82, 6));
      const cone = new THREE.Mesh(coneGeo, pineNeedlesMat);
      cone.position.y = h * 0.65;
      pine.add(cone);
      const topSnowGeo = ctx.track(new THREE.ConeGeometry(1.0, h * 0.42, 6));
      const topSnow = new THREE.Mesh(topSnowGeo, snowCapMat);
      topSnow.position.y = h * 0.85;
      pine.add(topSnow);
      ctx.root.add(pine);
    }
  }

  // Distant Northern Ice Citadel Silhouette
  const iceCitadel = new THREE.Group();
  iceCitadel.position.set(0, 1.0, -122);
  const keep1Geo = ctx.track(new THREE.CylinderGeometry(16, 22, 16, 6));
  const keep2Geo = ctx.track(new THREE.CylinderGeometry(9, 13, 18, 6));
  const mainSpireGeo = ctx.track(new THREE.ConeGeometry(6.5, 26, 6));
  const flankSpireGeo = ctx.track(new THREE.ConeGeometry(3.4, 34, 6));

  const keep1 = new THREE.Mesh(keep1Geo, frostStoneMat);
  keep1.position.y = 8;
  const keep2 = new THREE.Mesh(keep2Geo, glacierIceMat);
  keep2.position.y = 21;
  const mainSpire = new THREE.Mesh(mainSpireGeo, crystalGlowMat);
  mainSpire.position.y = 40;
  iceCitadel.add(keep1, keep2, mainSpire);

  for (const side of [-1, 1]) {
    const spire = new THREE.Mesh(flankSpireGeo, glacierIceMat);
    spire.position.set(side * 22, 18, 3);
    iceCitadel.add(spire);
  }
  ctx.root.add(iceCitadel);

  // 3 Sweeping Animated Translucent Aurora Borealis Sky Curtains!
  const auroraMats: THREE.ShaderMaterial[] = [];
  const auroraSpecs = [
    { x: -16, y: 66, z: -132, rotY: 0.14, rotX: 0.16, w: 185, h: 36, phase: 0.0 },
    { x: 42, y: 74, z: -110, rotY: -0.42, rotX: 0.12, w: 165, h: 32, phase: 2.1 },
    { x: -64, y: 70, z: -98, rotY: 0.56, rotX: 0.14, w: 150, h: 30, phase: 4.3 },
  ];
  for (const spec of auroraSpecs) {
    const mat = ctx.track(createAuroraCurtainMaterial(spec.phase));
    const geo = ctx.track(new THREE.PlaneGeometry(spec.w, spec.h, 48, 8));
    const curtain = new THREE.Mesh(geo, mat);
    curtain.position.set(spec.x, spec.y, spec.z);
    curtain.rotation.set(spec.rotX, spec.rotY, 0);
    ctx.root.add(curtain);
    auroraMats.push(mat);
  }

  // Circling White Arctic Snow-Owls
  addCirclingBirds(5, 0xe8f4ff, 0xc9e2f5, 1.28, 17, ctx);

  // Gently Drifting Falling Snow Particles
  const snowCount = 260;
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    const r = Math.sqrt(Math.random()) * (ARENA_RADIUS + 14);
    const a = Math.random() * Math.PI * 2;
    snowPos[i * 3] = Math.cos(a) * r;
    snowPos[i * 3 + 1] = 0.4 + Math.random() * 14.5;
    snowPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const snowPointsGeo = ctx.track(new THREE.BufferGeometry());
  snowPointsGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowPointsMat = ctx.track(
    new THREE.PointsMaterial({
      color: 0xeef8ff,
      size: 0.28,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    }),
  );
  const snowPoints = new THREE.Points(snowPointsGeo, snowPointsMat);
  ctx.root.add(snowPoints);

  // Per-frame Tundra updater
  ctx.customUpdaters.push((dt, animTime) => {
    tundraTerrainMat.uniforms.uTime.value = animTime;
    for (const mat of auroraMats) {
      mat.uniforms.uTime.value = animTime;
    }

    springWaterMesh.rotation.z += dt * 0.14;
    springRipple.scale.setScalar(1 + Math.sin(animTime * 2.2) * 0.025);

    for (const puff of steamPuffs) {
      const cycle = (animTime * puff.speed + puff.phase) % 1;
      puff.sprite.position.set(
        puff.baseX + Math.sin(animTime * 1.4 + puff.phase * 12) * 0.45,
        0.3 + cycle * 4.2,
        puff.baseZ + Math.cos(animTime * 1.1 + puff.phase * 10) * 0.35,
      );
      const scale = 1.2 + cycle * 2.3;
      puff.sprite.scale.set(scale, scale, 1);
      const fade = Math.sin(cycle * Math.PI);
      puff.mat.opacity = fade * 0.38;
    }

    const pos = snowPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) - dt * (1.15 + (i % 5) * 0.24);
      let x = pos.getX(i) + dt * (0.95 + Math.sin(animTime + i) * 0.35);
      if (y < 0.2) y = 14.8;
      if (x > ARENA_RADIUS + 14) x = -(ARENA_RADIUS + 14);
      pos.setXY(i, x, y);
    }
    pos.needsUpdate = true;
  });
}

// ============================================================================
// BIOME 3: WATERWORLD (Open Animated Ocean, Sea-Stacks, Shipwrecks & Lighthouse)
// ============================================================================

function buildWaterworldBiome(config: BiomeConfig, ctx: BiomeBuildContext): void {
  const { layout, atmosphere } = config;
  const maritimeBannerTex = createMaritimeBannerTexture();
  const compassTex = createNauticalCompassTexture();
  const reefTex = createOasisWaterTexture();

  ctx.track(maritimeBannerTex);
  ctx.track(compassTex);
  ctx.track(reefTex);

  // 1. Open Animated Ocean Surface (NO stone floor!)
  const oceanGeo = ctx.track(new THREE.PlaneGeometry(440, 440, 110, 110));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = ctx.track(createOceanWaterMaterial());
  (oceanMat.uniforms.uFogColor.value as THREE.Color).setHex(atmosphere.fogColor);
  oceanMat.uniforms.uFogNear.value = atmosphere.fogNear;
  oceanMat.uniforms.uFogFar.value = atmosphere.fogFar;
  oceanMat.uniforms.uArenaRadius.value = ARENA_RADIUS;

  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  // Placed slightly below y=0 so arena wave crests kiss y≈0 without swallowing ship wakes/rings
  oceanMesh.position.y = -0.22;
  ctx.root.add(oceanMesh);

  // Subtle translucent golden sunken nautical compass-rose glow right below surface at center
  const compassGeo = ctx.track(new THREE.PlaneGeometry(17.5, 17.5));
  const compassMat = ctx.track(
    new THREE.MeshBasicMaterial({
      map: compassTex,
      color: 0xffe49c,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const compassMesh = new THREE.Mesh(compassGeo, compassMat);
  compassMesh.rotation.x = -Math.PI / 2;
  compassMesh.position.set(0, -0.05, 0);
  ctx.root.add(compassMesh);

  // Shared Waterworld Materials
  const seaRockMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4d5c,
      roughness: 0.88,
      metalness: 0.06,
      flatShading: true,
    }),
  );
  const weatheredLimestoneMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x5c6e78,
      roughness: 0.84,
      metalness: 0.06,
      flatShading: true,
    }),
  );
  const barnacleMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x38bfa8,
      emissive: 0x126660,
      emissiveIntensity: 0.32,
      roughness: 0.65,
      flatShading: true,
    }),
  );
  const timberMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x5a3d2a,
      roughness: 0.86,
      metalness: 0.05,
      flatShading: true,
    }),
  );
  const darkTimberMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x3e281b,
      roughness: 0.9,
      flatShading: true,
    }),
  );
  const brassMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xe6b856,
      emissive: 0x8a5b14,
      emissiveIntensity: 0.24,
      roughness: 0.34,
      metalness: 0.65,
      flatShading: true,
    }),
  );
  const coralPinkMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xff6e62,
      emissive: 0x992424,
      emissiveIntensity: 0.25,
      roughness: 0.62,
      flatShading: true,
    }),
  );
  const coralAmberMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xffb854,
      emissive: 0x8f4e12,
      emissiveIntensity: 0.24,
      roughness: 0.62,
      flatShading: true,
    }),
  );
  const surfFoamMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xeefbff,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const maritimeBannerMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: maritimeBannerTex,
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.78,
      side: THREE.DoubleSide,
    }),
  );

  const surfCollars: THREE.Mesh[] = [];

  // 2. 4 Monumental Sea-Stack Natural Rock Arches (strictly matching layout.obstacles)
  const stackBaseGeo = ctx.track(new THREE.CylinderGeometry(1.12, 1.48, 3.4, 7));
  const stackUpperGeo = ctx.track(new THREE.CylinderGeometry(0.84, 1.15, 3.2, 7));
  const stackArchGeo = ctx.track(
    new THREE.TorusGeometry(3.7, 0.76, 6, 16, Math.PI),
  );
  const barnacleClusterGeo = ctx.track(new THREE.DodecahedronGeometry(0.42, 0));
  const stackFoamGeo = ctx.track(new THREE.RingGeometry(1.38, 1.98, 24));
  const crossBeamGeo = ctx.track(new THREE.CylinderGeometry(0.1, 0.12, 1.8, 6));

  layout.archways.forEach((arch, idx) => {
    const group = new THREE.Group();
    group.position.set(arch.x, 0, arch.z);
    group.rotation.y = arch.rotationY;

    const halfSpan = arch.span * 0.5;
    for (const side of [-1, 1]) {
      const px = side * halfSpan;

      const lowerStack = new THREE.Mesh(stackBaseGeo, seaRockMat);
      lowerStack.position.set(px, 0.4, 0);
      lowerStack.castShadow = true;
      lowerStack.receiveShadow = true;
      group.add(lowerStack);

      const upperStack = new THREE.Mesh(stackUpperGeo, weatheredLimestoneMat);
      upperStack.position.set(px, 3.5, 0);
      upperStack.rotation.z = -side * 0.08;
      upperStack.castShadow = true;
      group.add(upperStack);

      // Turquoise barnacle & coral crusts clinging near the waterline
      for (let b = 0; b < 3; b++) {
        const ba = b * 2.1 + side * 0.5;
        const barnacle = new THREE.Mesh(barnacleClusterGeo, barnacleMat);
        barnacle.position.set(
          px + Math.cos(ba) * 1.12,
          0.35 + b * 0.52,
          Math.sin(ba) * 1.12,
        );
        barnacle.scale.set(0.95, 0.65, 0.95);
        group.add(barnacle);
      }

      // Surf foam collar around waterline
      const foam = new THREE.Mesh(stackFoamGeo, surfFoamMat);
      foam.rotation.x = -Math.PI / 2;
      foam.position.set(px, 0.02, 0);
      group.add(foam);
      surfCollars.push(foam);

      // Timber crossbeam & fluttering tattered maritime banner
      const beam = new THREE.Mesh(crossBeamGeo, timberMat);
      beam.rotation.z = Math.PI / 2;
      beam.position.set(px - side * 0.85, 4.65, 0.48);
      group.add(beam);

      const banner = createFlutteringBanner(
        0.95,
        2.35,
        maritimeBannerMat,
        idx * 1.5 + side * 0.65,
        ctx,
      );
      banner.position.set(px - side * 1.15, 3.48, 0.52);
      group.add(banner);
    }

    // Sweeping craggy natural rock arch spanning the sailing channel
    const naturalArch = new THREE.Mesh(stackArchGeo, weatheredLimestoneMat);
    naturalArch.position.set(0, 3.65, 0);
    naturalArch.scale.set(halfSpan / 3.7, 0.72, 1.0);
    naturalArch.castShadow = true;
    group.add(naturalArch);

    ctx.root.add(group);
  });

  // 3. 5 Half-Sunken Shipwreck Galleon Hulls & Reef Rocks (strictly inside layout.walls OBBs)
  const ribGeo = ctx.track(new THREE.BoxGeometry(0.24, 1.85, 0.24));
  const wreckMastGeo = ctx.track(new THREE.CylinderGeometry(0.14, 0.22, 4.2, 6));
  const sailScrapMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xe6dcc4,
      roughness: 0.88,
      side: THREE.DoubleSide,
    }),
  );
  const wreckRockGeo = ctx.track(new THREE.DodecahedronGeometry(0.62, 0));

  layout.walls.forEach((wall, idx) => {
    const group = new THREE.Group();
    group.position.set(wall.x, 0, wall.z);
    group.rotation.y = wall.rotationY;

    const w = (wall.halfWidth - 0.2) * 2;
    const d = (wall.halfDepth - 0.22) * 2;

    // Tilted half-submerged galleon hull strictly within OBB
    const hullGeo = ctx.track(new THREE.BoxGeometry(w * 0.92, 2.2, d * 0.9));
    const hull = new THREE.Mesh(hullGeo, timberMat);
    hull.position.set(0, 0.22, 0);
    hull.rotation.x = idx % 2 === 0 ? 0.14 : -0.14;
    hull.rotation.z = idx % 2 === 0 ? 0.06 : -0.06;
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    // Raised broken stern castle at one end of the wreck
    const sternGeo = ctx.track(new THREE.BoxGeometry(w * 0.34, 1.35, d * 0.86));
    const stern = new THREE.Mesh(sternGeo, darkTimberMat);
    stern.position.set(-w * 0.28, 1.38, 0);
    stern.rotation.z = 0.08;
    stern.castShadow = true;
    group.add(stern);

    // Gilded trim band along the weathered gunwale
    const trimGeo = ctx.track(new THREE.BoxGeometry(w * 0.88, 0.16, d * 0.94));
    const trim = new THREE.Mesh(trimGeo, brassMat);
    trim.position.set(0, 1.05, 0);
    group.add(trim);

    // Skeletal exposed hull ribs jutting above the surf
    for (let r = -2; r <= 2; r++) {
      const rib = new THREE.Mesh(ribGeo, darkTimberMat);
      rib.position.set(r * (w * 0.16), 1.48, (r % 2 === 0 ? 1 : -1) * d * 0.36);
      rib.rotation.z = r * 0.06;
      group.add(rib);
    }

    // Broken leaning mast stub + tattered sail banner
    const mast = new THREE.Mesh(wreckMastGeo, darkTimberMat);
    mast.position.set(w * 0.12, 2.05, 0);
    mast.rotation.z = -0.24;
    mast.castShadow = true;
    group.add(mast);

    const sailScrap = createFlutteringBanner(
      1.3,
      1.6,
      sailScrapMat,
      idx * 1.9,
      ctx,
    );
    sailScrap.position.set(w * 0.22, 2.85, 0.16);
    sailScrap.rotation.y = 0.2;
    group.add(sailScrap);

    // Barnacle-crusted reef rocks wedged cleanly inside the wall OBB
    const rockA = new THREE.Mesh(wreckRockGeo, seaRockMat);
    rockA.position.set(w * 0.34, 0.38, d * 0.25);
    rockA.scale.set(1.1, 0.8, 0.72);
    group.add(rockA);

    const rockB = new THREE.Mesh(wreckRockGeo, barnacleMat);
    rockB.position.set(-w * 0.36, 0.32, -d * 0.24);
    rockB.scale.set(0.85, 0.65, 0.68);
    group.add(rockB);

    // Waterline surf foam ring around the shipwreck
    const wreckFoamGeo = ctx.track(new THREE.PlaneGeometry(w + 1.1, d + 1.0));
    const wreckFoamMat = ctx.track(
      new THREE.MeshBasicMaterial({
        color: 0xeefbff,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const wreckFoam = new THREE.Mesh(wreckFoamGeo, wreckFoamMat);
    wreckFoam.rotation.x = -Math.PI / 2;
    wreckFoam.position.y = 0.015;
    group.add(wreckFoam);

    ctx.root.add(group);
  });

  // 4. 8 Floating Gilded Harbor Buoy Lanterns (layout.torches)
  const buoyFloatGeo = ctx.track(new THREE.CylinderGeometry(0.64, 0.54, 0.72, 10));
  const buoyNeckGeo = ctx.track(new THREE.CylinderGeometry(0.28, 0.44, 0.72, 8));
  const buoyRingGeo = ctx.track(new THREE.TorusGeometry(0.62, 0.08, 6, 16));
  const buoyCapGeo = ctx.track(new THREE.ConeGeometry(0.46, 0.38, 8));
  const outerFlameGeo = ctx.track(new THREE.ConeGeometry(0.28, 0.76, 6));
  const innerFlameGeo = ctx.track(new THREE.ConeGeometry(0.14, 0.48, 5));
  const groundPoolGeo = ctx.track(new THREE.CircleGeometry(3.8, 24));

  const buoyRedMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xb8383b,
      roughness: 0.54,
      metalness: 0.16,
      flatShading: true,
    }),
  );
  const lanternOuterMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xffb84d,
      transparent: true,
      opacity: 0.94,
    }),
  );
  const lanternInnerMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xfff8dc,
      transparent: true,
      opacity: 0.98,
    }),
  );
  const buoyHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0xffc668,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  layout.torches.forEach((pos, idx) => {
    const group = new THREE.Group();
    group.position.set(pos.x, 0, pos.z);

    const floatBody = new THREE.Mesh(buoyFloatGeo, buoyRedMat);
    floatBody.position.y = 0.06;
    floatBody.castShadow = true;
    group.add(floatBody);

    const brassBand = new THREE.Mesh(buoyRingGeo, brassMat);
    brassBand.rotation.x = Math.PI / 2;
    brassBand.position.y = 0.38;
    group.add(brassBand);

    const neck = new THREE.Mesh(buoyNeckGeo, brassMat);
    neck.position.y = 0.76;
    group.add(neck);

    const outerFlame = new THREE.Mesh(outerFlameGeo, lanternOuterMat);
    outerFlame.position.y = 1.48;
    group.add(outerFlame);

    const innerFlame = new THREE.Mesh(innerFlameGeo, lanternInnerMat);
    innerFlame.position.y = 1.38;
    group.add(innerFlame);

    const cap = new THREE.Mesh(buoyCapGeo, brassMat);
    cap.position.y = 2.02;
    group.add(cap);

    const halo = new THREE.Sprite(buoyHaloMat);
    halo.position.y = 1.5;
    halo.scale.set(2.8, 2.8, 1);
    group.add(halo);

    const groundPoolMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: ctx.glowTex,
        color: 0xffbf58,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const groundPool = new THREE.Mesh(groundPoolGeo, groundPoolMat);
    groundPool.rotation.x = -Math.PI / 2;
    groundPool.position.y = 0.03;
    group.add(groundPool);

    ctx.root.add(group);
    ctx.torchVisuals.push({
      outerFlame,
      innerFlame,
      halo,
      groundPool,
      groundPoolMat,
      phase: idx * 1.25,
      bobGroup: group,
      baseY: 0,
    });
  });

  // 5. Shimmering SW Shallow Coral Reef Lagoon (layout.hazardZone)
  const reef = layout.hazardZone;
  const reefGroup = new THREE.Group();
  reefGroup.position.set(reef.x, 0, reef.z);

  const shoalGeo = ctx.track(new THREE.CircleGeometry(reef.radius - 0.15, 44));
  const shoalMat = ctx.track(
    new THREE.MeshBasicMaterial({
      map: reefTex,
      color: 0x52f2df,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const shoalMesh = new THREE.Mesh(shoalGeo, shoalMat);
  shoalMesh.rotation.x = -Math.PI / 2;
  shoalMesh.position.y = -0.02;
  reefGroup.add(shoalMesh);

  const reefSurfGeo = ctx.track(
    new THREE.RingGeometry(reef.radius - 0.52, reef.radius + 0.08, 48),
  );
  const reefSurf = new THREE.Mesh(reefSurfGeo, surfFoamMat);
  reefSurf.rotation.x = -Math.PI / 2;
  reefSurf.position.y = 0.02;
  reefGroup.add(reefSurf);
  surfCollars.push(reefSurf);

  // Vibrant submerged & cresting coral clusters ringing the shoal
  const coralBranchGeo = ctx.track(new THREE.ConeGeometry(0.24, 0.85, 5));
  const coralDomeGeo = ctx.track(new THREE.DodecahedronGeometry(0.42, 1));
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + (i % 3) * 0.12;
    const dist = reef.radius - 0.42 - (i % 2) * 0.55;
    const cx = Math.cos(a) * dist;
    const cz = Math.sin(a) * dist;

    const dome = new THREE.Mesh(
      coralDomeGeo,
      i % 3 === 0 ? coralPinkMat : i % 3 === 1 ? coralAmberMat : barnacleMat,
    );
    dome.position.set(cx, 0.02, cz);
    dome.scale.set(1.0 + (i % 2) * 0.35, 0.42, 0.9);
    reefGroup.add(dome);

    if (i % 2 === 0) {
      const branch = new THREE.Mesh(
        coralBranchGeo,
        i % 4 === 0 ? coralPinkMat : coralAmberMat,
      );
      branch.position.set(cx * 0.96, 0.34, cz * 0.96);
      branch.rotation.set(0.18, a, -0.2);
      reefGroup.add(branch);
    }
  }
  ctx.root.add(reefGroup);

  // 6. Rocky Coral Sea-Stacks & Wooden Mooring Pilings (layout.props)
  const pilingGeo = ctx.track(new THREE.CylinderGeometry(0.2, 0.25, 4.4, 7));
  const ropeBandGeo = ctx.track(new THREE.TorusGeometry(0.52, 0.08, 6, 14));
  const propFoamGeo = ctx.track(new THREE.RingGeometry(0.75, 1.32, 18));

  layout.props.forEach((p, idx) => {
    const group = new THREE.Group();
    group.position.set(p.x, 0, p.z);

    if (idx < 3) {
      // Craggy coral-encrusted sea-stack spire
      const spireGeo = ctx.track(
        new THREE.CylinderGeometry(0.32, 0.78, p.height + 1.1, 7),
      );
      const spire = new THREE.Mesh(spireGeo, seaRockMat);
      spire.position.y = p.height * 0.5 - 0.55;
      spire.rotation.z = p.lean * 0.55;
      spire.castShadow = true;
      group.add(spire);

      const coralTop = new THREE.Mesh(
        barnacleClusterGeo,
        idx % 2 === 0 ? coralPinkMat : barnacleMat,
      );
      coralTop.position.set(0.28, 0.52, 0.26);
      coralTop.scale.set(1.0, 0.72, 1.0);
      group.add(coralTop);
    } else {
      // Weathered wooden mooring piling cluster
      const offsets = [
        { ox: 0, oz: 0, hScale: 1.0 },
        { ox: 0.34, oz: 0.18, hScale: 0.82 },
        { ox: -0.28, oz: 0.26, hScale: 0.74 },
      ];
      for (const o of offsets) {
        const post = new THREE.Mesh(pilingGeo, timberMat);
        post.scale.y = (p.height / 4.2) * o.hScale;
        post.position.set(o.ox, p.height * 0.34 * o.hScale - 0.4, o.oz);
        post.rotation.z = p.lean * 0.35;
        post.castShadow = true;
        group.add(post);
      }
      const rope = new THREE.Mesh(ropeBandGeo, brassMat);
      rope.rotation.x = Math.PI / 2;
      rope.position.y = 1.65;
      group.add(rope);
    }

    const foam = new THREE.Mesh(propFoamGeo, surfFoamMat);
    foam.rotation.x = -Math.PI / 2;
    foam.position.y = 0.02;
    group.add(foam);
    surfCollars.push(foam);

    ctx.root.add(group);
  });

  // 7. 8 Shipwreck Timber & Coral Sea-Portals (layout.spawnGates along radius-48 golden ring)
  const vortexTex = getArcaneVortexTexture();
  const runeTex = getRuneCircleTexture();

  const gatePillarGeo = ctx.track(new THREE.CylinderGeometry(0.4, 0.62, 4.4, 7));
  const gateArchGeo = ctx.track(
    new THREE.TorusGeometry(1.65, 0.28, 6, 18, Math.PI),
  );
  const gateVortexGeo = ctx.track(new THREE.CircleGeometry(1.54, 28));
  const gateRuneGeo = ctx.track(new THREE.PlaneGeometry(4.5, 4.5));
  const gateCrystalGeo = ctx.track(new THREE.OctahedronGeometry(0.46, 0));
  const seaPortalGroups: Array<{ group: THREE.Group; phase: number }> = [];

  const gateHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: atmosphere.portalColor,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  layout.spawnGates.forEach((gate, idx) => {
    const group = new THREE.Group();
    const rimX = Math.cos(gate.angle) * (ARENA_RADIUS + 0.05);
    const rimZ = Math.sin(gate.angle) * (ARENA_RADIUS + 0.05);
    group.position.set(rimX, 0, rimZ);
    group.lookAt(0, 0, 0);

    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(gatePillarGeo, timberMat);
      pillar.position.set(side * 1.65, 1.65, 0);
      pillar.castShadow = true;
      group.add(pillar);

      const coralFoot = new THREE.Mesh(barnacleClusterGeo, barnacleMat);
      coralFoot.position.set(side * 1.65, 0.28, 0.25);
      coralFoot.scale.set(1.25, 0.78, 1.25);
      group.add(coralFoot);

      const cap = new THREE.Mesh(buoyCapGeo, brassMat);
      cap.position.set(side * 1.65, 4.05, 0);
      group.add(cap);
    }

    const arch = new THREE.Mesh(gateArchGeo, darkTimberMat);
    arch.position.set(0, 2.7, 0);
    group.add(arch);

    const vortexMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: vortexTex,
        color: 0x48f2e0,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const vortex = new THREE.Mesh(gateVortexGeo, vortexMat);
    vortex.position.set(0, 2.18, 0.12);
    group.add(vortex);

    const crystalMat = ctx.track(
      new THREE.MeshStandardMaterial({
        color: 0xaefcf2,
        emissive: atmosphere.portalColor,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.24,
      }),
    );
    const crystal = new THREE.Mesh(gateCrystalGeo, crystalMat);
    crystal.position.set(0, 4.78, 0);
    group.add(crystal);

    const halo = new THREE.Sprite(gateHaloMat);
    halo.position.set(0, 4.78, 0);
    halo.scale.set(1.45, 1.45, 1);
    group.add(halo);

    const runePadMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: runeTex,
        color: 0x52f2dc,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const runePad = new THREE.Mesh(gateRuneGeo, runePadMat);
    runePad.rotation.x = -Math.PI / 2;
    runePad.position.set(0, 0.04, 1.65);
    group.add(runePad);

    ctx.root.add(group);
    seaPortalGroups.push({ group, phase: idx * 0.85 });
    ctx.gateVisuals.push({
      x: rimX,
      z: rimZ,
      crystal,
      material: crystalMat,
      halo,
      vortex,
      vortexMat,
      runePad,
      runePadMat,
      pulseTimer: 0,
    });
  });

  // 8. Exterior Ocean Vista: Tropical Atoll Islands + Gilded Lighthouse w/ Rotating Beam!
  const beachMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xe6d09c,
      roughness: 0.9,
      flatShading: true,
    }),
  );
  const jungleMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x2f7d64,
      roughness: 0.82,
      flatShading: true,
    }),
  );
  const volcanicMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4d5a,
      roughness: 0.9,
      flatShading: true,
    }),
  );
  const palmTrunkMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x73523a,
      roughness: 0.88,
      flatShading: true,
    }),
  );
  const palmFrondMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x3d9478,
      roughness: 0.76,
      flatShading: true,
      side: THREE.DoubleSide,
    }),
  );

  const atollSpecs = [
    { x: -102, z: -96, r: 22, h: 24, palms: 3 },
    { x: 18, z: -132, r: 26, h: 32, palms: 2 },
    { x: -124, z: 24, r: 19, h: 18, palms: 2 },
    { x: 112, z: 68, r: 21, h: 22, palms: 2 },
    { x: -64, z: 116, r: 24, h: 20, palms: 2 },
    { x: 96, z: -108, r: 18, h: 26, palms: 2 },
  ];
  for (const isl of atollSpecs) {
    const group = new THREE.Group();
    group.position.set(isl.x, -1.0, isl.z);

    const beachGeo = ctx.track(
      new THREE.CylinderGeometry(isl.r * 0.72, isl.r, 2.8, 9),
    );
    const beach = new THREE.Mesh(beachGeo, beachMat);
    beach.position.y = 1.0;
    group.add(beach);

    const peakGeo = ctx.track(new THREE.ConeGeometry(isl.r * 0.58, isl.h, 7));
    const peak = new THREE.Mesh(peakGeo, volcanicMat);
    peak.position.y = isl.h * 0.5 + 1.4;
    group.add(peak);

    const foliageGeo = ctx.track(
      new THREE.CylinderGeometry(isl.r * 0.36, isl.r * 0.62, 5.2, 8),
    );
    const foliage = new THREE.Mesh(foliageGeo, jungleMat);
    foliage.position.y = 4.2;
    group.add(foliage);

    for (let k = 0; k < isl.palms; k++) {
      const pa = k * 2.1 + 0.4;
      const palm = createDatePalm(
        5.5 + k * 1.1,
        (k % 2 === 0 ? 1 : -1) * 0.18,
        palmTrunkMat,
        palmFrondMat,
        ctx,
        false,
      );
      palm.position.set(
        Math.cos(pa) * isl.r * 0.54,
        2.0,
        Math.sin(pa) * isl.r * 0.54,
      );
      group.add(palm);
    }

    ctx.root.add(group);
  }

  // Towering Gilded Stone Lighthouse on an Eastern Rocky Isle with Rotating Golden Light Beam!
  const lighthouseIsle = new THREE.Group();
  lighthouseIsle.position.set(86, -0.8, -36);

  const isleRockGeo = ctx.track(new THREE.CylinderGeometry(10.5, 16.5, 6.2, 8));
  const isleRock = new THREE.Mesh(isleRockGeo, seaRockMat);
  isleRock.position.y = 2.4;
  lighthouseIsle.add(isleRock);

  const lhWhiteMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xf4eee0,
      roughness: 0.78,
      flatShading: true,
    }),
  );
  const lhCrimsonMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xc23c3a,
      roughness: 0.74,
      flatShading: true,
    }),
  );
  const lhBaseGeo = ctx.track(new THREE.CylinderGeometry(3.5, 4.8, 9.5, 10));
  const lhMidGeo = ctx.track(new THREE.CylinderGeometry(2.8, 3.5, 7.5, 10));
  const lhUpperGeo = ctx.track(new THREE.CylinderGeometry(2.3, 2.8, 7.0, 10));
  const lhGalleryGeo = ctx.track(new THREE.CylinderGeometry(3.3, 3.0, 1.1, 10));
  const lhLanternGeo = ctx.track(new THREE.CylinderGeometry(1.9, 1.9, 3.4, 10));
  const lhRoofGeo = ctx.track(new THREE.ConeGeometry(2.6, 3.8, 10));

  const lhBase = new THREE.Mesh(lhBaseGeo, lhWhiteMat);
  lhBase.position.y = 9.5;
  const lhMid = new THREE.Mesh(lhMidGeo, lhCrimsonMat);
  lhMid.position.y = 18.0;
  const lhUpper = new THREE.Mesh(lhUpperGeo, lhWhiteMat);
  lhUpper.position.y = 25.2;
  const lhGallery = new THREE.Mesh(lhGalleryGeo, brassMat);
  lhGallery.position.y = 29.2;

  const lhLanternMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xfff4c2,
      emissive: 0xffd268,
      emissiveIntensity: 1.6,
      roughness: 0.15,
    }),
  );
  const lhLantern = new THREE.Mesh(lhLanternGeo, lhLanternMat);
  lhLantern.position.y = 31.3;
  const lhRoof = new THREE.Mesh(lhRoofGeo, brassMat);
  lhRoof.position.y = 34.8;
  lighthouseIsle.add(lhBase, lhMid, lhUpper, lhGallery, lhLantern, lhRoof);

  const lhHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0xffe494,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const lhHalo = new THREE.Sprite(lhHaloMat);
  lhHalo.position.set(0, 31.4, 0);
  lhHalo.scale.set(16, 16, 1);
  lighthouseIsle.add(lhHalo);

  // Twin opposing rotating volumetric golden lighthouse beams!
  const beamPivot = new THREE.Group();
  beamPivot.position.set(0, 31.4, 0);
  const lhBeamGeo = ctx.track(new THREE.ConeGeometry(11.5, 96, 18, 1, true));
  lhBeamGeo.translate(0, -48, 0);
  lhBeamGeo.rotateX(Math.PI / 2);
  const lhBeamMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xffe496,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const beamA = new THREE.Mesh(lhBeamGeo, lhBeamMat);
  beamA.rotation.x = -0.16;
  const beamB = new THREE.Mesh(lhBeamGeo, lhBeamMat);
  beamB.rotation.y = Math.PI;
  beamB.rotation.x = -0.16;
  beamPivot.add(beamA, beamB);
  lighthouseIsle.add(beamPivot);

  ctx.root.add(lighthouseIsle);

  // Circling White Sea-Albatrosses
  addCirclingBirds(6, 0xf8fcff, 0xe8f3fa, 1.55, 17.5, ctx);

  // Sunlit Ocean-Spray Mist Particles
  const sprayCount = 190;
  const sprayPos = new Float32Array(sprayCount * 3);
  for (let i = 0; i < sprayCount; i++) {
    const r = Math.sqrt(Math.random()) * (ARENA_RADIUS + 14);
    const a = Math.random() * Math.PI * 2;
    sprayPos[i * 3] = Math.cos(a) * r;
    sprayPos[i * 3 + 1] = 0.25 + Math.random() * 5.2;
    sprayPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const sprayGeo = ctx.track(new THREE.BufferGeometry());
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
  const sprayMat = ctx.track(
    new THREE.PointsMaterial({
      color: 0xdffbff,
      size: 0.24,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
  ctx.root.add(sprayPoints);

  // Per-frame Waterworld updater
  ctx.customUpdaters.push((dt, animTime) => {
    oceanMat.uniforms.uTime.value = animTime;
    beamPivot.rotation.y += dt * 0.58;
    compassMesh.rotation.z += dt * 0.04;
    compassMat.opacity = 0.26 + Math.sin(animTime * 1.8) * 0.06;

    shoalMesh.rotation.z -= dt * 0.08;
    for (let i = 0; i < surfCollars.length; i++) {
      const s = 1 + Math.sin(animTime * 2.1 + i * 0.9) * 0.045;
      surfCollars[i].scale.setScalar(s);
    }

    for (const sp of seaPortalGroups) {
      sp.group.position.y = Math.sin(animTime * 1.7 + sp.phase) * 0.12;
    }

    const pos = sprayPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i) + dt * (1.45 + (i % 4) * 0.3);
      let y = pos.getY(i) + dt * (0.28 + (i % 3) * 0.08);
      if (y > 5.8) y = 0.2;
      if (x > ARENA_RADIUS + 14) x = -(ARENA_RADIUS + 14);
      pos.setXY(i, x, y);
    }
    pos.needsUpdate = true;
  });
}
