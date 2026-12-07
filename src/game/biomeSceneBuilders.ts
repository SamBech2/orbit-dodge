import * as THREE from 'three';
import type { BiomeConfig } from './biomes/types';
import {
  getArcaneVortexTexture,
  getRuneCircleTexture,
} from './charTextures';
import { ARENA_RADIUS, PALETTE } from './constants';
import { buildNearRimScenery } from './nearRimScenery';
import {
  createAlpineTerrainMaterial,
  createDesertTerrainMaterial,
  createOceanWaterMaterial,
  createRainforestTerrainMaterial,
  createTundraTerrainMaterial,
  createVolcanicTerrainMaterial,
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
    case 'rainforest':
      buildRainforestBiome(config, ctx);
      break;
    case 'alpine':
      buildAlpineBiome(config, ctx);
      break;
    case 'volcanic':
      buildVolcanicBiome(config, ctx);
      break;
    default:
      buildDesertBiome(config, ctx);
      break;
  }

  // Layer organic GLSL biome floor + dense characteristic near-perimeter landmarks (r = 50–76)
  buildNearRimScenery(config, ctx);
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

/**
 * Generates weathered mossy jungle temple stone flagstones & bump maps for Dense Rainforest.
 */
function createMossyTempleFloorTextures(): MaterialTexturePair {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Rich emerald-moss overgrown mortar seams
  ctx.fillStyle = '#2d5c40';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#363636';
  bCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  const palette = ['#7b8a72', '#6f7e69', '#87967a', '#687964', '#7e8c70'];

  let seed = 3109;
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
      const pad = 5;

      ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
      ctx.fillRect(x + pad, y + pad, colW - pad * 2, rowH - pad * 2);

      // Sun-dappled warm limestone top bevel
      ctx.fillStyle = 'rgba(218, 232, 184, 0.28)';
      ctx.fillRect(x + pad, y + pad, colW - pad * 2, 4);

      // Humid jungle shadow edge
      ctx.fillStyle = 'rgba(28, 56, 38, 0.28)';
      ctx.fillRect(x + pad, y + rowH - pad - 4, colW - pad * 2, 4);

      // Creeping emerald moss tufts invading slab corners
      if (rand() > 0.34) {
        const mx = x + pad + rand() * (colW - pad * 2);
        const my = y + pad + rand() * (rowH - pad * 2);
        const mr = 8 + rand() * 14;
        const mGrad = ctx.createRadialGradient(mx, my, 2, mx, my, mr);
        mGrad.addColorStop(0, 'rgba(58, 128, 72, 0.58)');
        mGrad.addColorStop(1, 'rgba(58, 128, 72, 0)');
        ctx.fillStyle = mGrad;
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();
      }

      const bVal = 178 + Math.floor(rand() * 48);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(x + pad, y + pad, colW - pad * 2, rowH - pad * 2);
    }
  }

  // Hairline root cracks across weathered temple stones
  ctx.strokeStyle = 'rgba(34, 68, 44, 0.42)';
  ctx.lineWidth = 1.6;
  bCtx.strokeStyle = '#4c4c4c';
  bCtx.lineWidth = 1.6;
  for (let i = 0; i < 18; i++) {
    let fx = rand() * size;
    let fy = rand() * size;
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(fx, fy);
    bCtx.moveTo(fx, fy);
    for (let seg = 0; seg < 4; seg++) {
      fx += (rand() - 0.5) * 48;
      fy += (rand() - 0.5) * 48;
      ctx.lineTo(fx, fy);
      bCtx.lineTo(fx, fy);
    }
    ctx.stroke();
    bCtx.stroke();
  }

  // Fine mossy lichen & weathered stone speckles
  for (let i = 0; i < 2800; i++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const r = rand();
    ctx.fillStyle =
      r > 0.62
        ? 'rgba(220, 232, 174, 0.16)'
        : r > 0.28
          ? 'rgba(42, 92, 54, 0.18)'
          : 'rgba(28, 44, 34, 0.14)';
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
 * Generates a drooping translucent emerald jungle vine curtain texture for overgrown temple archways.
 */
function createVineCurtainTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Dense lush emerald moss valance clinging at the top
  const topGrad = ctx.createLinearGradient(0, 0, 0, 56);
  topGrad.addColorStop(0, '#1e5c3c');
  topGrad.addColorStop(0.6, '#2f8252');
  topGrad.addColorStop(1, 'rgba(47, 130, 82, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, w, 52);

  let seed = 7711;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 7 drooping vine strands of varied organic length
  const strandCount = 7;
  for (let s = 0; s < strandCount; s++) {
    const baseX = 12 + (s / (strandCount - 1)) * (w - 24);
    const len = h * (0.58 + (s % 3) * 0.13 + rand() * 0.12);

    ctx.strokeStyle = s % 2 === 0 ? '#1f5e3b' : '#2d7a4c';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(baseX, 0);
    for (let y = 10; y <= len; y += 16) {
      const sway = Math.sin(y * 0.055 + s * 1.4) * 5.5;
      ctx.lineTo(baseX + sway, y);
    }
    ctx.stroke();

    // Paired emerald & sunlit chartreuse leaves clinging down each vine
    for (let y = 14; y <= len - 8; y += 15) {
      const sway = Math.sin(y * 0.055 + s * 1.4) * 5.5;
      const side = ((Math.floor(y / 15) + s) % 2 === 0 ? 1 : -1);
      const lx = baseX + sway + side * 6;
      const leafSize = 6.5 + rand() * 4.5;

      ctx.save();
      ctx.translate(lx, y);
      ctx.rotate(side * (0.55 + rand() * 0.35));
      ctx.fillStyle =
        rand() > 0.42 ? '#3fa664' : rand() > 0.45 ? '#66c96e' : '#267549';
      ctx.beginPath();
      ctx.ellipse(0, 0, leafSize, leafSize * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Occasional tiny luminous golden-emerald jungle blossom
      if (rand() > 0.84) {
        ctx.fillStyle = '#ffe588';
        ctx.beginPath();
        ctx.arc(lx, y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a vertically seamless animated jungle waterfall texture with turquoise & white foam cascades.
 */
function createWaterfallTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0, 'rgba(72, 212, 198, 0.15)');
  bg.addColorStop(0.18, 'rgba(92, 232, 214, 0.78)');
  bg.addColorStop(0.5, 'rgba(196, 252, 248, 0.92)');
  bg.addColorStop(0.82, 'rgba(92, 232, 214, 0.78)');
  bg.addColorStop(1, 'rgba(72, 212, 198, 0.15)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  let seed = 5521;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Vertical frothy cascade streaks wrapped cleanly across top/bottom edges
  for (let i = 0; i < 42; i++) {
    const sx = 12 + rand() * (w - 24);
    const sy = rand() * h;
    const sw = 2 + rand() * 6;
    const sh = 28 + rand() * 68;
    const isFoam = rand() > 0.35;
    ctx.fillStyle = isFoam
      ? `rgba(238, 255, 255, ${0.35 + rand() * 0.45})`
      : `rgba(54, 196, 184, ${0.28 + rand() * 0.35})`;
    ctx.fillRect(sx, sy, sw, sh);
    if (sy + sh > h) {
      ctx.fillRect(sx, sy - h, sw, sh);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an additive translucent diagonal Golden Canopy Sunbeam shaft ShaderMaterial.
 */
function createCanopySunbeamMaterial(phaseOffset: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0.0 },
      uPhase: { value: phaseOffset },
      uColorTop: { value: new THREE.Color(0xfff4be) },
      uColorBottom: { value: new THREE.Color(0x9ff2a4) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      uniform vec3 uColorTop;
      uniform vec3 uColorBottom;

      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        // Soft cylindrical edge falloff so sunbeam shafts feel volumetric and silky
        float edgeFade = pow(max(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0001), 1.65);
        float vertFade = smoothstep(0.0, 0.24, vUv.y) * (1.0 - smoothstep(0.68, 1.0, vUv.y));
        float streak =
          0.62 +
          0.38 * sin(vUv.x * 18.84955 + uPhase + sin(uTime * 0.45 + vUv.y * 4.0) * 0.6);
        float shimmer = 0.80 + 0.20 * sin(uTime * 0.95 + uPhase * 1.7 - vUv.y * 5.0);

        vec3 col = mix(uColorBottom, uColorTop, smoothstep(0.05, 0.88, vUv.y));
        float alpha = edgeFade * vertFade * streak * shimmer * 0.20;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Generates crisp sunlit alpine mountain-granite flagstone textures for Alpine Valley.
 */
function createAlpineGraniteFlagstoneTextures(): MaterialTexturePair {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Crisp cool mountain-slate grout joints
  ctx.fillStyle = '#7e90a4';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#3c3c3c';
  bCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  const palette = ['#d8e0e6', '#cfd9e2', '#e2e6e8', '#c6d2dd', '#dae2e4'];

  let seed = 4813;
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

      // Crisp golden-dawn sunlit top bevel
      ctx.fillStyle = 'rgba(255, 250, 232, 0.44)';
      ctx.fillRect(x + pad, y + pad, colW - pad * 2, 4);

      // Cool alpine shadow seam
      ctx.fillStyle = 'rgba(72, 94, 122, 0.2)';
      ctx.fillRect(x + pad, y + rowH - pad - 3, colW - pad * 2, 3);

      const bVal = 182 + Math.floor(rand() * 48);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(x + pad, y + pad, colW - pad * 2, rowH - pad * 2);
    }
  }

  // Fine crystalline alpine granite mica flecks (warm gold, ivory quartz & slate)
  for (let i = 0; i < 3200; i++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const pick = rand();
    ctx.fillStyle =
      pick > 0.65
        ? 'rgba(255, 248, 224, 0.28)'
        : pick > 0.3
          ? 'rgba(92, 108, 128, 0.16)'
          : 'rgba(232, 198, 122, 0.18)';
    ctx.fillRect(gx, gy, 2, 2);

    bCtx.fillStyle =
      pick > 0.5 ? 'rgba(238, 238, 238, 0.16)' : 'rgba(84, 84, 84, 0.16)';
    bCtx.fillRect(gx, gy, 2, 2);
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
 * Generates a fluttering sky-blue & burnished gold mountain summit pennant texture for Alpine Valley.
 */
function createAlpinePennantTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#1f5a96');
  grad.addColorStop(0.55, '#3b8ad4');
  grad.addColorStop(1, '#1a477a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Burnished gold mountain border trim
  ctx.fillStyle = '#f5cf70';
  ctx.fillRect(10, 0, 5, h);
  ctx.fillRect(w - 15, 0, 5, h);
  ctx.fillRect(10, 14, w - 20, 6);
  ctx.fillRect(10, h - 38, w - 20, 5);

  // Stylized golden summit wind-compass star
  ctx.save();
  ctx.translate(w / 2, h * 0.42);
  ctx.strokeStyle = '#ffebb0';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffe38e';
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -36);
    ctx.lineTo(8, -8);
    ctx.lineTo(0, 0);
    ctx.lineTo(-8, -8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Crisp swallowtail wind-pennant cut
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(w * 0.16, h);
  ctx.lineTo(w * 0.5, h - 36);
  ctx.lineTo(w * 0.84, h);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface BanyanTreeAssets {
  trunkGeo: THREE.CylinderGeometry;
  rootGeo: THREE.ConeGeometry;
  limbGeo: THREE.CylinderGeometry;
  canopyGeo: THREE.DodecahedronGeometry;
  vineGeo: THREE.CylinderGeometry;
  barkMat: THREE.MeshStandardMaterial;
  canopyDeepMat: THREE.MeshStandardMaterial;
  canopyBrightMat: THREE.MeshStandardMaterial;
  vineMat: THREE.MeshStandardMaterial;
}

/**
 * Creates a towering spreading Giant Banyan Tree whose trunk & buttress roots
 * remain cleanly inside the 0.85u base collider radius while its canopy spreads overhead.
 */
function createBanyanTree(
  height: number,
  lean: number,
  assets: BanyanTreeAssets,
  ctx: BiomeBuildContext,
  trackSway = true,
): THREE.Group {
  const tree = new THREE.Group();
  const hScale = height / 6.0;

  // Gnarled central trunk (base radius 0.54 <= 0.85 collider)
  const trunk = new THREE.Mesh(assets.trunkGeo, assets.barkMat);
  trunk.scale.set(0.95, hScale, 0.95);
  trunk.position.y = height * 0.36;
  trunk.rotation.z = lean * 0.5;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // 4 buttress roots flared cleanly inside radius 0.78
  for (let r = 0; r < 4; r++) {
    const a = (r / 4) * Math.PI * 2 + 0.35;
    const root = new THREE.Mesh(assets.rootGeo, assets.barkMat);
    root.position.set(Math.cos(a) * 0.44, 0.85 * hScale, Math.sin(a) * 0.44);
    root.rotation.set(Math.sin(a) * 0.32, a, -Math.cos(a) * 0.32);
    root.scale.set(0.85, hScale, 0.85);
    root.castShadow = true;
    tree.add(root);
  }

  // Wide-spreading elevated canopy crown group (sways gently in breeze)
  const crown = new THREE.Group();
  crown.position.set(-Math.sin(lean * 0.5) * height * 0.35, height * 0.68, 0);

  // 4 gnarled upper boughs extending outward overhead
  for (let b = 0; b < 4; b++) {
    const a = (b / 4) * Math.PI * 2 + lean * 2.0;
    const limb = new THREE.Mesh(assets.limbGeo, assets.barkMat);
    limb.position.set(Math.cos(a) * 0.95 * hScale, 0.45 * hScale, Math.sin(a) * 0.95 * hScale);
    limb.rotation.set(Math.sin(a) * 0.78, 0, -Math.cos(a) * 0.78);
    limb.scale.set(hScale, hScale, hScale);
    limb.castShadow = true;
    crown.add(limb);

    // Lush layered banyan foliage lobes perched atop each spreading bough
    const lobe = new THREE.Mesh(
      assets.canopyGeo,
      b % 2 === 0 ? assets.canopyDeepMat : assets.canopyBrightMat,
    );
    lobe.position.set(
      Math.cos(a) * 1.65 * hScale,
      1.15 * hScale + (b % 2) * 0.25,
      Math.sin(a) * 1.65 * hScale,
    );
    lobe.scale.set(1.55 * hScale, 0.82 * hScale, 1.48 * hScale);
    lobe.rotation.y = a;
    lobe.castShadow = true;
    crown.add(lobe);

    // Drooping aerial banyan vine roots hanging safely above head height
    const aerialVine = new THREE.Mesh(assets.vineGeo, assets.vineMat);
    aerialVine.position.set(
      Math.cos(a + 0.32) * 1.55 * hScale,
      -0.05 * hScale,
      Math.sin(a + 0.32) * 1.55 * hScale,
    );
    aerialVine.scale.set(1, 0.85 * hScale, 1);
    crown.add(aerialVine);
  }

  // Broad central sunlit canopy dome
  const centerDome = new THREE.Mesh(assets.canopyGeo, assets.canopyBrightMat);
  centerDome.position.set(0, 1.72 * hScale, 0);
  centerDome.scale.set(2.1 * hScale, 0.95 * hScale, 2.0 * hScale);
  centerDome.castShadow = true;
  crown.add(centerDome);

  tree.add(crown);
  if (trackSway) {
    ctx.swayProps.push(crown);
  }
  return tree;
}

interface AlpinePineAssets {
  trunkGeo: THREE.CylinderGeometry;
  boughGeo: THREE.ConeGeometry;
  snowGeo: THREE.ConeGeometry;
  trunkMat: THREE.MeshStandardMaterial;
  needleMat: THREE.MeshStandardMaterial;
  snowMat: THREE.MeshStandardMaterial;
}

/**
 * Creates a tall tapered snow-dusted Alpine Pine whose trunk fits cleanly inside 0.72u colliders.
 */
function createAlpinePine(
  height: number,
  lean: number,
  assets: AlpinePineAssets,
  ctx: BiomeBuildContext,
  trackSway = true,
): THREE.Group {
  const pine = new THREE.Group();
  const hScale = height / 5.4;

  const trunk = new THREE.Mesh(assets.trunkGeo, assets.trunkMat);
  trunk.scale.set(hScale, hScale, hScale);
  trunk.position.y = height * 0.22;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  pine.add(trunk);

  const foliage = new THREE.Group();
  foliage.position.y = height * 0.24;
  foliage.rotation.z = lean * 0.55;

  for (let tier = 0; tier < 5; tier++) {
    const tFrac = tier / 4;
    const tierR = (1.42 - tFrac * 0.92) * hScale;
    const tierH = (1.62 - tFrac * 0.42) * hScale;
    const tierY = tier * (height * 0.148) + tierH * 0.36;

    const bough = new THREE.Mesh(assets.boughGeo, assets.needleMat);
    bough.scale.set(tierR, tierH, tierR);
    bough.position.y = tierY;
    bough.rotation.y = tier * 0.65;
    bough.castShadow = true;
    foliage.add(bough);

    const snowCap = new THREE.Mesh(assets.snowGeo, assets.snowMat);
    snowCap.scale.set(tierR * 0.84, tierH * 0.56, tierR * 0.84);
    snowCap.position.y = tierY + tierH * 0.24;
    snowCap.rotation.y = tier * 0.65;
    foliage.add(snowCap);
  }

  pine.add(foliage);
  if (trackSway) {
    ctx.swayProps.push(foliage);
  }
  return pine;
}

/**
 * Generates cracked dark-basalt flagstones with glowing ember micro-fissures for Volcanic Eruption.
 */
function createVolcanicBasaltFlagstoneTextures(): MaterialTexturePair {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Deep obsidian-ash mortar seams warmed faintly from below
  ctx.fillStyle = '#3b1c17';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#2c2c2c';
  bCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  const palette = ['#2a2329', '#32292f', '#241e24', '#382c30', '#2d242a'];

  let seed = 6617;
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

      // Subtle warm ember-lit top stone bevel
      ctx.fillStyle = 'rgba(255, 168, 108, 0.14)';
      ctx.fillRect(x + pad, y + pad, colW - pad * 2, 3);

      // Deep volcanic obsidian shadow edge
      ctx.fillStyle = 'rgba(12, 6, 10, 0.36)';
      ctx.fillRect(x + pad, y + rowH - pad - 4, colW - pad * 2, 4);

      const bVal = 176 + Math.floor(rand() * 52);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(x + pad, y + pad, colW - pad * 2, rowH - pad * 2);
    }
  }

  // Subtle glowing magma-ember hairline fractures across the dark basalt slabs
  ctx.strokeStyle = 'rgba(255, 114, 42, 0.44)';
  ctx.lineWidth = 1.7;
  bCtx.strokeStyle = '#3c3c3c';
  bCtx.lineWidth = 1.8;
  for (let i = 0; i < 18; i++) {
    let fx = rand() * size;
    let fy = rand() * size;
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(fx, fy);
    bCtx.moveTo(fx, fy);
    for (let seg = 0; seg < 4; seg++) {
      fx += (rand() - 0.5) * 52;
      fy += (rand() - 0.5) * 52;
      ctx.lineTo(fx, fy);
      bCtx.lineTo(fx, fy);
    }
    ctx.stroke();
    bCtx.stroke();
  }

  // Fine charred volcanic ash & glossy obsidian speckle grain
  for (let i = 0; i < 2800; i++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const pick = rand();
    ctx.fillStyle =
      pick > 0.72
        ? 'rgba(195, 145, 128, 0.12)'
        : pick > 0.32
          ? 'rgba(14, 10, 14, 0.22)'
          : 'rgba(255, 134, 62, 0.08)';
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
 * Generates a tattered charred-crimson & molten-gold forge banner texture for Volcanic archways.
 */
function createVolcanicBannerTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#4f1314');
  grad.addColorStop(0.55, '#8c1f1c');
  grad.addColorStop(0.85, '#3b1114');
  grad.addColorStop(1, '#1a0a0c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Glowing molten-gold border trim
  ctx.fillStyle = '#ffb347';
  ctx.fillRect(10, 0, 5, h);
  ctx.fillRect(w - 15, 0, 5, h);
  ctx.fillRect(10, 14, w - 20, 6);
  ctx.fillRect(10, h - 42, w - 20, 5);

  // Stylized molten-gold forge-flame emblem
  ctx.save();
  ctx.translate(w / 2, h * 0.43);
  ctx.strokeStyle = '#ffcf66';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, -38);
  ctx.lineTo(24, 0);
  ctx.lineTo(0, 38);
  ctx.lineTo(-24, 0);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = '#ff7d2e';
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(13, 2);
  ctx.lineTo(0, 22);
  ctx.lineTo(-13, 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Scorched jagged tattered bottom hem
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(w * 0.18, h - 24);
  ctx.lineTo(w * 0.34, h - 8);
  ctx.lineTo(w * 0.5, h - 38);
  ctx.lineTo(w * 0.68, h - 12);
  ctx.lineTo(w * 0.84, h - 28);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a vertically seamless glowing molten lava-fall texture for Volcanic cliff cascades.
 */
function createLavaFlowTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0, 'rgba(62, 18, 12, 0.12)');
  bg.addColorStop(0.16, 'rgba(218, 56, 18, 0.88)');
  bg.addColorStop(0.5, 'rgba(255, 198, 72, 0.98)');
  bg.addColorStop(0.84, 'rgba(218, 56, 18, 0.88)');
  bg.addColorStop(1, 'rgba(62, 18, 12, 0.12)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  let seed = 8831;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Incandescent white-gold magma ribbons + dark cooling basalt slag streaks wrapping seamlessly
  for (let i = 0; i < 44; i++) {
    const sx = 12 + rand() * (w - 24);
    const sy = rand() * h;
    const sw = 3 + rand() * 7;
    const sh = 24 + rand() * 64;
    const pick = rand();
    ctx.fillStyle =
      pick > 0.52
        ? `rgba(255, 242, 168, ${0.42 + rand() * 0.48})`
        : pick > 0.24
          ? `rgba(255, 92, 24, ${0.45 + rand() * 0.4})`
          : `rgba(42, 18, 16, ${0.38 + rand() * 0.34})`;
    ctx.fillRect(sx, sy, sw, sh);
    if (sy + sh > h) {
      ctx.fillRect(sx, sy - h, sw, sh);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a churning glowing radial magma pool texture for the Forge Conduit & exterior lava basins.
 */
function createMagmaPoolTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 8, half, half, half);
  grad.addColorStop(0, '#fff5b8');
  grad.addColorStop(0.32, '#ffae38');
  grad.addColorStop(0.68, '#e84316');
  grad.addColorStop(0.9, '#6e1912');
  grad.addColorStop(1, '#2a1214');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Swirling convection arcs + cooling dark volcanic crust arcs
  ctx.strokeStyle = 'rgba(255, 240, 170, 0.48)';
  ctx.lineWidth = 4;
  for (let r = 24; r < half - 14; r += 26) {
    ctx.beginPath();
    ctx.arc(half, half, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  let seed = 9199;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 16; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 36 + rand() * (half - 54);
    const rx = half + Math.cos(a) * dist;
    const ry = half + Math.sin(a) * dist;
    ctx.fillStyle = 'rgba(38, 16, 18, 0.56)';
    ctx.beginPath();
    ctx.ellipse(rx, ry, 10 + rand() * 14, 5 + rand() * 6, a, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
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

// ============================================================================
// BIOME 4: DENSE RAINFOREST (Overgrown Emerald Canopy Temple & Waterfalls)
// ============================================================================

function buildRainforestBiome(
  config: BiomeConfig,
  ctx: BiomeBuildContext,
): void {
  const { layout, atmosphere } = config;
  const floorTex = createMossyTempleFloorTextures();
  const stoneTex = createWeatheredStoneTextures();
  const vineTex = createVineCurtainTexture();
  const poolWaterTex = createOasisWaterTexture();
  const waterfallTex = createWaterfallTexture();

  ctx.track(floorTex.map);
  ctx.track(floorTex.bumpMap);
  ctx.track(stoneTex.map);
  ctx.track(stoneTex.bumpMap);
  ctx.track(vineTex);
  ctx.track(poolWaterTex);
  ctx.track(waterfallTex);

  const mossyStoneMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x768770,
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.16,
      roughness: 0.88,
      metalness: 0.04,
      flatShading: true,
    }),
  );
  const darkMossStoneMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x4c5e4c,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.1,
      roughness: 0.9,
      metalness: 0.04,
      flatShading: true,
    }),
  );
  const mossCapMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x3a854b,
      roughness: 0.84,
      metalness: 0.02,
      flatShading: true,
    }),
  );
  const lushMossMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x58a85c,
      roughness: 0.8,
      flatShading: true,
    }),
  );
  const jadeFriezeMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x48d99a,
      emissive: 0x178058,
      emissiveIntensity: 0.44,
      roughness: 0.3,
      metalness: 0.28,
      flatShading: true,
    }),
  );
  const templeGoldMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xeac25e,
      emissive: 0xa6741e,
      emissiveIntensity: 0.28,
      roughness: 0.34,
      metalness: 0.56,
    }),
  );
  const vineCurtainMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: vineTex,
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );

  // 1. Weathered Mossy Jungle Stone Floor Disc + Inlaid Emerald-Gold Temple Sun-Ring + Mossy Rim
  const platformGeo = ctx.track(
    new THREE.CylinderGeometry(ARENA_RADIUS + 0.9, ARENA_RADIUS + 3.0, 2.6, 80),
  );
  const platformMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: floorTex.map,
      bumpMap: floorTex.bumpMap,
      bumpScale: 0.1,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const platform = new THREE.Mesh(platformGeo, platformMat);
  platform.position.y = -1.3;
  platform.receiveShadow = true;
  ctx.root.add(platform);

  const rimGeo = ctx.track(
    new THREE.TorusGeometry(ARENA_RADIUS + 0.55, 0.58, 12, 80),
  );
  const rim = new THREE.Mesh(rimGeo, darkMossStoneMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.14;
  rim.receiveShadow = true;
  rim.castShadow = true;
  ctx.root.add(rim);

  // Carved mossy border stones & creeping moss cushions outside playable rim
  const rimBlockGeo = ctx.track(new THREE.BoxGeometry(2.1, 0.65, 1.05));
  const rimMossGeo = ctx.track(new THREE.DodecahedronGeometry(0.52, 0));
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const bx = Math.cos(a) * (ARENA_RADIUS + 1.18);
    const bz = Math.sin(a) * (ARENA_RADIUS + 1.18);
    const block = new THREE.Mesh(
      rimBlockGeo,
      i % 2 === 0 ? mossyStoneMat : darkMossStoneMat,
    );
    block.position.set(bx, 0.22 + (i % 3) * 0.08, bz);
    block.rotation.y = -a + Math.PI * 0.5;
    block.receiveShadow = true;
    ctx.root.add(block);

    if (i % 2 === 0) {
      const cushion = new THREE.Mesh(
        rimMossGeo,
        i % 4 === 0 ? lushMossMat : mossCapMat,
      );
      cushion.position.set(bx, 0.56, bz);
      cushion.scale.set(1.25, 0.44, 0.95);
      cushion.rotation.y = a;
      ctx.root.add(cushion);
    }
  }

  // Concentric inlaid emerald-moss temple lanes
  const templeLineMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x56c78c,
      emissive: 0x1b6644,
      emissiveIntensity: 0.26,
      roughness: 0.42,
      metalness: 0.18,
      side: THREE.DoubleSide,
    }),
  );
  for (const r of [19.0, 28.2, 37.0, ARENA_RADIUS - 1.0]) {
    const ringGeo = ctx.track(new THREE.RingGeometry(r - 0.17, r + 0.17, 80));
    const ring = new THREE.Mesh(ringGeo, templeLineMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.019;
    ring.receiveShadow = true;
    ctx.root.add(ring);
  }

  // Central Inlaid Emerald-Gold Temple Sun-Ring Plaza
  const plazaGroup = new THREE.Group();
  const plazaRadius = 8.6;
  const plazaBaseGeo = ctx.track(new THREE.CircleGeometry(plazaRadius, 48));
  const plazaBaseMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x566957,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );
  const plazaBase = new THREE.Mesh(plazaBaseGeo, plazaBaseMat);
  plazaBase.rotation.x = -Math.PI / 2;
  plazaBase.position.y = 0.014;
  plazaBase.receiveShadow = true;
  plazaGroup.add(plazaBase);

  const plazaCurbGeo = ctx.track(
    new THREE.TorusGeometry(plazaRadius, 0.18, 8, 48),
  );
  const plazaCurb = new THREE.Mesh(plazaCurbGeo, darkMossStoneMat);
  plazaCurb.rotation.x = Math.PI / 2;
  plazaCurb.position.y = 0.05;
  plazaCurb.receiveShadow = true;
  plazaGroup.add(plazaCurb);

  const innerSunRingGeo = ctx.track(new THREE.RingGeometry(1.75, 2.22, 36));
  const innerSunRing = new THREE.Mesh(innerSunRingGeo, templeGoldMat);
  innerSunRing.rotation.x = -Math.PI / 2;
  innerSunRing.position.y = 0.026;
  plazaGroup.add(innerSunRing);

  const midJadeRingGeo = ctx.track(new THREE.RingGeometry(4.3, 4.72, 48));
  const midJadeRing = new THREE.Mesh(midJadeRingGeo, jadeFriezeMat);
  midJadeRing.rotation.x = -Math.PI / 2;
  midJadeRing.position.y = 0.025;
  plazaGroup.add(midJadeRing);

  const outerSunRingGeo = ctx.track(new THREE.RingGeometry(6.85, 7.25, 48));
  const outerSunRing = new THREE.Mesh(outerSunRingGeo, templeGoldMat);
  outerSunRing.rotation.x = -Math.PI / 2;
  outerSunRing.position.y = 0.026;
  plazaGroup.add(outerSunRing);

  const sunRayGeo = ctx.track(new THREE.PlaneGeometry(0.24, 15.0));
  for (let i = 0; i < 8; i++) {
    const ray = new THREE.Mesh(
      sunRayGeo,
      i % 2 === 0 ? templeGoldMat : jadeFriezeMat,
    );
    ray.rotation.x = -Math.PI / 2;
    ray.rotation.z = (i / 8) * Math.PI;
    ray.position.y = 0.024;
    plazaGroup.add(ray);
  }

  const glyphGeo = ctx.track(new THREE.CircleGeometry(0.34, 4));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const glyph = new THREE.Mesh(
      glyphGeo,
      i % 2 === 0 ? jadeFriezeMat : templeGoldMat,
    );
    glyph.rotation.x = -Math.PI / 2;
    glyph.rotation.z = a;
    glyph.position.set(Math.cos(a) * 7.82, 0.029, Math.sin(a) * 7.82);
    plazaGroup.add(glyph);
  }
  ctx.root.add(plazaGroup);

  // 2. Overgrown Stone Temple Archways Draped in Drooping Emerald Vine Curtains (strictly matching layout.obstacles)
  const archPlinthGeo = ctx.track(new THREE.BoxGeometry(2.04, 0.58, 2.04));
  const archColGeo = ctx.track(new THREE.CylinderGeometry(0.78, 0.92, 4.15, 8));
  const archJadeBandGeo = ctx.track(
    new THREE.CylinderGeometry(0.87, 0.89, 0.28, 8),
  );
  const archCapGeo = ctx.track(new THREE.BoxGeometry(2.0, 0.48, 2.0));
  const archMossPadGeo = ctx.track(new THREE.DodecahedronGeometry(0.68, 0));

  layout.archways.forEach((arch, idx) => {
    const group = new THREE.Group();
    group.position.set(arch.x, 0, arch.z);
    group.rotation.y = arch.rotationY;

    const halfSpan = arch.span * 0.5;
    for (const side of [-1, 1]) {
      const px = side * halfSpan;

      const plinth = new THREE.Mesh(archPlinthGeo, darkMossStoneMat);
      plinth.position.set(px, 0.29, 0);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);

      const col = new THREE.Mesh(archColGeo, mossyStoneMat);
      col.position.set(px, 2.58, 0);
      col.castShadow = true;
      col.receiveShadow = true;
      group.add(col);

      const jadeBand = new THREE.Mesh(archJadeBandGeo, jadeFriezeMat);
      jadeBand.position.set(px, 3.88, 0);
      group.add(jadeBand);

      const goldBand = new THREE.Mesh(archJadeBandGeo, templeGoldMat);
      goldBand.scale.set(1.02, 0.55, 1.02);
      goldBand.position.set(px, 4.18, 0);
      group.add(goldBand);

      const cap = new THREE.Mesh(archCapGeo, darkMossStoneMat);
      cap.position.set(px, 4.82, 0);
      cap.castShadow = true;
      cap.receiveShadow = true;
      group.add(cap);

      // Drooping emerald vine curtains fluttering gently beside each temple pillar
      const vineCurtain = createFlutteringBanner(
        1.1,
        2.5,
        vineCurtainMat,
        idx * 1.45 + side * 0.75,
        ctx,
      );
      vineCurtain.position.set(side * (halfSpan - 0.96), 3.45, 0.54);
      group.add(vineCurtain);
    }

    // Stepped Mayan temple lintel spanning the full archway
    const lintelGeo = ctx.track(
      new THREE.BoxGeometry(arch.span + 1.5, 0.86, 1.58),
    );
    const lintel = new THREE.Mesh(lintelGeo, mossyStoneMat);
    lintel.position.set(0, 5.42, 0);
    lintel.castShadow = true;
    lintel.receiveShadow = true;
    group.add(lintel);

    const lintelFriezeGeo = ctx.track(
      new THREE.BoxGeometry(arch.span + 1.1, 0.22, 1.66),
    );
    const lintelFrieze = new THREE.Mesh(lintelFriezeGeo, jadeFriezeMat);
    lintelFrieze.position.set(0, 5.42, 0);
    group.add(lintelFrieze);

    const roofCombGeo = ctx.track(
      new THREE.BoxGeometry(arch.span * 0.62, 0.64, 1.16),
    );
    const roofComb = new THREE.Mesh(roofCombGeo, darkMossStoneMat);
    roofComb.position.set(0, 6.12, 0);
    roofComb.castShadow = true;
    group.add(roofComb);

    // Overhead drooping vine valance clinging to the underside of the lintel
    const centerVine = createFlutteringBanner(
      arch.span * 0.56,
      1.15,
      vineCurtainMat,
      idx * 2.1 + 0.4,
      ctx,
    );
    centerVine.position.set(0, 4.48, 0.56);
    group.add(centerVine);

    // Overgrown emerald moss cushions cresting the temple arch
    for (const mx of [-halfSpan * 0.68, 0, halfSpan * 0.68]) {
      const mossPad = new THREE.Mesh(
        archMossPadGeo,
        mx === 0 ? lushMossMat : mossCapMat,
      );
      mossPad.position.set(mx, mx === 0 ? 6.52 : 5.95, 0.12);
      mossPad.scale.set(1.35, 0.46, 1.05);
      group.add(mossPad);
    }

    ctx.root.add(group);
  });

  // 3. Stepped Mossy Ruin Walls with Jade Frieze (strictly inside layout.walls OBBs)
  const wallRubbleGeo = ctx.track(new THREE.DodecahedronGeometry(0.32, 0));
  const wallMossGeo = ctx.track(new THREE.DodecahedronGeometry(0.36, 0));
  for (const wall of layout.walls) {
    const group = new THREE.Group();
    group.position.set(wall.x, 0, wall.z);
    group.rotation.y = wall.rotationY;

    const w = (wall.halfWidth - 0.16) * 2;
    const d = (wall.halfDepth - 0.24) * 2;

    const lowerGeo = ctx.track(new THREE.BoxGeometry(w, 1.38, d));
    const lower = new THREE.Mesh(lowerGeo, mossyStoneMat);
    lower.position.y = 0.69;
    lower.castShadow = true;
    lower.receiveShadow = true;
    group.add(lower);

    // Glowing carved jade temple frieze band strictly within wall.halfDepth
    const friezeGeo = ctx.track(new THREE.BoxGeometry(w * 0.96, 0.22, d + 0.08));
    const frieze = new THREE.Mesh(friezeGeo, jadeFriezeMat);
    frieze.position.y = 1.06;
    group.add(frieze);

    // Stepped Mesoamerican mid & upper ruin courses
    const midTierGeo = ctx.track(new THREE.BoxGeometry(w * 0.68, 0.72, d * 0.86));
    const midTier = new THREE.Mesh(midTierGeo, darkMossStoneMat);
    midTier.position.set(-w * 0.06, 1.72, 0);
    midTier.castShadow = true;
    midTier.receiveShadow = true;
    group.add(midTier);

    const upperTierGeo = ctx.track(
      new THREE.BoxGeometry(w * 0.34, 0.54, d * 0.72),
    );
    const upperTier = new THREE.Mesh(upperTierGeo, mossyStoneMat);
    upperTier.position.set(-w * 0.14, 2.34, 0);
    upperTier.castShadow = true;
    group.add(upperTier);

    const goldCrestGeo = ctx.track(
      new THREE.BoxGeometry(w * 0.32, 0.12, d * 0.76),
    );
    const goldCrest = new THREE.Mesh(goldCrestGeo, templeGoldMat);
    goldCrest.position.set(-w * 0.14, 2.62, 0);
    group.add(goldCrest);

    // Overgrown moss pads & small weathered stones tucked strictly inside OBB footprint
    for (const [mx, my] of [
      [-w * 0.34, 1.46],
      [w * 0.28, 1.46],
      [w * 0.12, 2.12],
    ] as const) {
      const mPad = new THREE.Mesh(wallMossGeo, lushMossMat);
      mPad.position.set(mx, my, 0);
      mPad.scale.set(1.25, 0.44, 0.88);
      group.add(mPad);
    }

    const r1 = new THREE.Mesh(wallRubbleGeo, darkMossStoneMat);
    r1.position.set(w * 0.3, 0.2, d * 0.32);
    r1.scale.set(0.95, 0.6, 0.68);
    group.add(r1);

    const r2 = new THREE.Mesh(wallRubbleGeo, mossyStoneMat);
    r2.position.set(-w * 0.32, 0.18, -d * 0.32);
    r2.scale.set(0.85, 0.55, 0.68);
    group.add(r2);

    ctx.root.add(group);
  }

  // 4. Carved Stone Lotus Braziers Burning Luminous Emerald-Gold Spirit Fire (layout.torches)
  const standGeo = ctx.track(new THREE.CylinderGeometry(0.36, 0.54, 0.96, 8));
  const bowlGeo = ctx.track(new THREE.CylinderGeometry(0.6, 0.34, 0.36, 8));
  const lotusPetalGeo = ctx.track(new THREE.ConeGeometry(0.24, 0.52, 4));
  const emberGeo = ctx.track(new THREE.CylinderGeometry(0.46, 0.46, 0.12, 8));
  const outerFlameGeo = ctx.track(new THREE.ConeGeometry(0.34, 1.02, 6));
  const innerFlameGeo = ctx.track(new THREE.ConeGeometry(0.18, 0.64, 5));
  const groundPoolGeo = ctx.track(new THREE.CircleGeometry(3.8, 24));

  const spiritEmberMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x4df5a2,
      emissive: 0x22c87a,
      emissiveIntensity: 1.15,
      roughness: 0.36,
    }),
  );
  const outerFlameMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0x48f59d,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const innerFlameMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xfff5b8,
      transparent: true,
      opacity: 0.96,
    }),
  );
  const spiritHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0x7ef5a8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  layout.torches.forEach((pos, idx) => {
    const group = new THREE.Group();
    group.position.set(pos.x, 0, pos.z);

    const stand = new THREE.Mesh(standGeo, darkMossStoneMat);
    stand.position.y = 0.48;
    stand.castShadow = true;
    stand.receiveShadow = true;
    group.add(stand);

    const bowl = new THREE.Mesh(bowlGeo, mossyStoneMat);
    bowl.position.y = 1.12;
    bowl.castShadow = true;
    group.add(bowl);

    // 6 carved stone lotus petals flaring around the brazier rim (within 0.72 collider)
    for (let lp = 0; lp < 6; lp++) {
      const a = (lp / 6) * Math.PI * 2;
      const petal = new THREE.Mesh(
        lotusPetalGeo,
        lp % 2 === 0 ? mossyStoneMat : templeGoldMat,
      );
      petal.position.set(Math.cos(a) * 0.46, 1.18, Math.sin(a) * 0.46);
      petal.rotation.set(Math.sin(a) * 0.62, -a, -Math.cos(a) * 0.62);
      group.add(petal);
    }

    const ember = new THREE.Mesh(emberGeo, spiritEmberMat);
    ember.position.y = 1.28;
    group.add(ember);

    const outerFlame = new THREE.Mesh(outerFlameGeo, outerFlameMat);
    outerFlame.position.y = 1.78;
    group.add(outerFlame);

    const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat);
    innerFlame.position.y = 1.64;
    group.add(innerFlame);

    const halo = new THREE.Sprite(spiritHaloMat);
    halo.position.y = 1.84;
    halo.scale.set(2.7, 2.7, 1);
    group.add(halo);

    const groundPoolMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: ctx.glowTex,
        color: 0x62f2a2,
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
      phase: idx * 1.42,
    });
  });

  // 5. Glowing Turquoise-Emerald Canopy Jungle Pool (layout.hazardZone)
  const pool = layout.hazardZone;
  const poolGroup = new THREE.Group();
  poolGroup.position.set(pool.x, 0, pool.z);

  const poolWaterGeo = ctx.track(
    new THREE.CircleGeometry(pool.radius - 0.2, 44),
  );
  const poolWaterMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: poolWaterTex,
      color: 0x3ef0be,
      emissive: 0x107d63,
      emissiveIntensity: 0.46,
      roughness: 0.14,
      metalness: 0.22,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const poolWaterMesh = new THREE.Mesh(poolWaterGeo, poolWaterMat);
  poolWaterMesh.rotation.x = -Math.PI / 2;
  poolWaterMesh.position.y = 0.034;
  poolWaterMesh.receiveShadow = true;
  poolGroup.add(poolWaterMesh);

  const poolFoamGeo = ctx.track(
    new THREE.RingGeometry(pool.radius - 0.54, pool.radius - 0.2, 44),
  );
  const poolFoamMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xbefce8,
      transparent: true,
      opacity: 0.46,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const poolFoamMesh = new THREE.Mesh(poolFoamGeo, poolFoamMat);
  poolFoamMesh.rotation.x = -Math.PI / 2;
  poolFoamMesh.position.y = 0.042;
  poolGroup.add(poolFoamMesh);

  // Mossy boulders & moss cushions ringing the jungle pool shoreline
  const poolStoneGeo = ctx.track(new THREE.DodecahedronGeometry(0.5, 1));
  const poolMossCapGeo = ctx.track(new THREE.DodecahedronGeometry(0.36, 0));
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + (i % 2) * 0.09;
    const rx = Math.cos(a) * (pool.radius - 0.04);
    const rz = Math.sin(a) * (pool.radius - 0.04);
    const boulder = new THREE.Mesh(
      poolStoneGeo,
      i % 2 === 0 ? darkMossStoneMat : mossyStoneMat,
    );
    boulder.position.set(rx, 0.14, rz);
    boulder.scale.set(
      0.95 + (i % 3) * 0.26,
      0.52,
      0.8 + ((i + 1) % 3) * 0.22,
    );
    boulder.rotation.y = a;
    boulder.receiveShadow = true;
    poolGroup.add(boulder);

    if (i % 2 === 0) {
      const mCap = new THREE.Mesh(
        poolMossCapGeo,
        i % 4 === 0 ? lushMossMat : mossCapMat,
      );
      mCap.position.set(rx, 0.34, rz);
      mCap.scale.set(1.05, 0.36, 0.92);
      poolGroup.add(mCap);
    }
  }

  // Lush clusters of jungle reeds ringing the mossy bank
  const reedMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x2f8c56,
      roughness: 0.78,
      flatShading: true,
    }),
  );
  const reedGeo = ctx.track(new THREE.CylinderGeometry(0.036, 0.06, 1.35, 5));
  for (const a of [0.2, 0.65, 1.15, 1.75, 2.35, 3.1, 4.15, 5.2]) {
    for (let k = -1; k <= 1; k++) {
      const reed = new THREE.Mesh(reedGeo, reedMat);
      const r = pool.radius - 0.44 + Math.abs(k) * 0.14;
      reed.position.set(
        Math.cos(a + k * 0.065) * r,
        0.58,
        Math.sin(a + k * 0.065) * r,
      );
      reed.rotation.z = k * 0.18;
      reed.rotation.x = (k % 2) * 0.12;
      poolGroup.add(reed);
    }
  }

  // Giant notched emerald lily pads & glowing tropical blossoms bobbing on the pool
  const giantPadGeo = ctx.track(
    new THREE.CircleGeometry(0.76, 14, 0.24, Math.PI * 1.84),
  );
  const giantPadMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x3da85f,
      roughness: 0.64,
      side: THREE.DoubleSide,
    }),
  );
  const orchidPetalGeo = ctx.track(new THREE.ConeGeometry(0.24, 0.42, 5));
  const orchidBloomMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xffdf8e,
      emissive: 0xe69832,
      emissiveIntensity: 0.72,
      roughness: 0.32,
    }),
  );
  const orchidMagentaMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xff7ec6,
      emissive: 0xb83882,
      emissiveIntensity: 0.56,
      roughness: 0.36,
    }),
  );
  const poolBloomHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0xffe696,
      transparent: true,
      opacity: 0.54,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const lilyPads: THREE.Group[] = [];
  for (const [idx, lp] of [
    { x: -1.8, z: -1.2, s: 1.05, bloom: true },
    { x: 1.9, z: -0.9, s: 0.92, bloom: true },
    { x: -0.5, z: 2.1, s: 1.15, bloom: true },
    { x: 1.2, z: 1.6, s: 0.86, bloom: false },
    { x: -2.4, z: 1.1, s: 0.88, bloom: false },
    { x: 0.3, z: -2.2, s: 0.96, bloom: true },
  ].entries()) {
    const padGroup = new THREE.Group();
    padGroup.position.set(lp.x, 0.06, lp.z);
    padGroup.rotation.y = idx * 1.25;

    const pad = new THREE.Mesh(giantPadGeo, giantPadMat);
    pad.rotation.x = -Math.PI / 2;
    pad.scale.setScalar(lp.s);
    padGroup.add(pad);

    if (lp.bloom) {
      const bloom = new THREE.Mesh(
        orchidPetalGeo,
        idx % 2 === 0 ? orchidBloomMat : orchidMagentaMat,
      );
      bloom.position.y = 0.18;
      padGroup.add(bloom);

      const halo = new THREE.Sprite(poolBloomHaloMat);
      halo.position.y = 0.3;
      halo.scale.set(1.4, 1.4, 1);
      padGroup.add(halo);
    }

    poolGroup.add(padGroup);
    lilyPads.push(padGroup);
  }
  ctx.root.add(poolGroup);

  // 6. Towering Spreading Giant Banyan Trees at layout.props (swaying gently)
  const banyanAssets: BanyanTreeAssets = {
    trunkGeo: ctx.track(new THREE.CylinderGeometry(0.32, 0.54, 4.4, 8)),
    rootGeo: ctx.track(new THREE.ConeGeometry(0.28, 2.0, 5)),
    limbGeo: ctx.track(new THREE.CylinderGeometry(0.16, 0.28, 2.3, 6)),
    canopyGeo: ctx.track(new THREE.DodecahedronGeometry(1.15, 1)),
    vineGeo: ctx.track(new THREE.CylinderGeometry(0.03, 0.04, 2.2, 4)),
    barkMat: ctx.track(
      new THREE.MeshStandardMaterial({
        color: 0x5c4434,
        roughness: 0.92,
        flatShading: true,
      }),
    ),
    canopyDeepMat: ctx.track(
      new THREE.MeshStandardMaterial({
        color: 0x246b42,
        roughness: 0.82,
        flatShading: true,
      }),
    ),
    canopyBrightMat: ctx.track(
      new THREE.MeshStandardMaterial({
        color: 0x4ba152,
        roughness: 0.78,
        flatShading: true,
      }),
    ),
    vineMat: ctx.track(
      new THREE.MeshStandardMaterial({
        color: 0x3b8a4e,
        roughness: 0.84,
      }),
    ),
  };

  for (const p of layout.props) {
    const banyan = createBanyanTree(p.height, p.lean, banyanAssets, ctx, true);
    banyan.position.set(p.x, 0, p.z);
    ctx.root.add(banyan);
  }

  // 7. 8 Overgrown Temple Rim Portals with Emerald-Gold Swirling Vortices (layout.spawnGates)
  const vortexTex = getArcaneVortexTexture();
  const runeTex = getRuneCircleTexture();

  const gatePlinthGeo = ctx.track(new THREE.BoxGeometry(1.14, 0.52, 1.14));
  const gatePillarGeo = ctx.track(new THREE.CylinderGeometry(0.42, 0.58, 3.45, 6));
  const gateTipGeo = ctx.track(new THREE.ConeGeometry(0.44, 0.92, 6));
  const gateArchGeo = ctx.track(
    new THREE.TorusGeometry(1.65, 0.3, 7, 18, Math.PI),
  );
  const gateVortexGeo = ctx.track(new THREE.CircleGeometry(1.52, 28));
  const gateRuneGeo = ctx.track(new THREE.PlaneGeometry(4.4, 4.4));
  const gateCrystalGeo = ctx.track(new THREE.OctahedronGeometry(0.46, 0));
  const miniBrazierGeo = ctx.track(
    new THREE.CylinderGeometry(0.28, 0.18, 0.5, 7),
  );
  const miniFlameGeo = ctx.track(new THREE.ConeGeometry(0.18, 0.48, 5));
  const miniFlameMat = ctx.track(
    new THREE.MeshBasicMaterial({ color: 0x52f5a6 }),
  );
  const gateHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0x62f2a6,
      transparent: true,
      opacity: 0.7,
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
      const plinth = new THREE.Mesh(gatePlinthGeo, darkMossStoneMat);
      plinth.position.set(side * 1.65, 0.26, 0);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);

      const pillar = new THREE.Mesh(gatePillarGeo, mossyStoneMat);
      pillar.position.set(side * 1.65, 2.22, 0);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      group.add(pillar);

      const tip = new THREE.Mesh(gateTipGeo, templeGoldMat);
      tip.position.set(side * 1.65, 4.36, 0);
      group.add(tip);

      const brazier = new THREE.Mesh(miniBrazierGeo, darkMossStoneMat);
      brazier.position.set(side * 2.35, 0.25, 0.45);
      const flame = new THREE.Mesh(miniFlameGeo, miniFlameMat);
      flame.position.set(side * 2.35, 0.68, 0.45);
      group.add(brazier, flame);
    }

    const arch = new THREE.Mesh(gateArchGeo, mossyStoneMat);
    arch.position.set(0, 2.68, 0);
    arch.castShadow = true;
    group.add(arch);

    const archMoss = new THREE.Mesh(archMossPadGeo, lushMossMat);
    archMoss.position.set(0, 4.35, 0.08);
    archMoss.scale.set(1.4, 0.42, 0.72);
    group.add(archMoss);

    if (idx % 2 === 0) {
      const vine = createFlutteringBanner(
        0.72,
        1.75,
        vineCurtainMat,
        idx * 1.05,
        ctx,
      );
      vine.position.set(2.15, 2.55, 0.34);
      group.add(vine);
    }

    const vortexMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: vortexTex,
        color: 0x5ef2a4,
        transparent: true,
        opacity: 0.48,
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
        color: 0xffe488,
        emissive: atmosphere.portalColor,
        emissiveIntensity: 0.46,
        roughness: 0.22,
        metalness: 0.22,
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
        color: 0x7ef2a2,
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

  // 8. Exterior Rainforest Vista: Terraced Jungle Valley, 3 Waterfalls, 6 Sunbeams, Tree Ring & Mayan Pyramid
  // 3 dramatic cliff waterfalls framing the NW, NE, and WNW visible skyline around the Mayan pyramid
  const waterfallIndices = new Set<number>([9, 10, 14]);
  const waterfallPools = Array.from(waterfallIndices).map((idx) => {
    const a = (idx / 16) * Math.PI * 2;
    return { x: Math.cos(a) * 72.8, z: Math.sin(a) * 72.8 };
  });

  const terrainGeo = ctx.track(new THREE.PlaneGeometry(420, 420, 96, 96));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const dist = Math.hypot(x, z);
    if (dist <= ARENA_RADIUS + 3.2) {
      posAttr.setY(i, -2.65);
    } else {
      const blend = Math.min(1, (dist - (ARENA_RADIUS + 3.2)) / 24);
      const swell1 = Math.sin(x * 0.044 + z * 0.034) * 4.4;
      const swell2 = Math.cos(x * 0.03 - z * 0.048) * 3.5;
      const valleyBowl = Math.min(20, Math.max(0, (dist - 62) * 0.2));
      const rawH = swell1 + swell2 + valleyBowl + 2.2;
      // Soft Mayan jungle terrace shelves stepping smoothly up the valley walls
      const terraceH = rawH + Math.sin(rawH * 1.15) * 0.65;
      let y = -2.4 + blend * terraceH;

      // Carve recessed plunge basins beneath the 3 waterfalls so mist pools gleam unobstructed
      for (const wp of waterfallPools) {
        const dPool = Math.hypot(x - wp.x, z - wp.z);
        if (dPool < 14) {
          const carve = Math.cos((dPool / 14) * Math.PI * 0.5);
          y = y * (1 - carve) + -2.2 * carve;
        }
      }
      posAttr.setY(i, y);
    }
  }
  terrainGeo.computeVertexNormals();

  const rainforestTerrainMat = ctx.track(createRainforestTerrainMaterial());
  (rainforestTerrainMat.uniforms.uFogColor.value as THREE.Color).setHex(
    atmosphere.fogColor,
  );
  rainforestTerrainMat.uniforms.uFogNear.value = atmosphere.fogNear;
  rainforestTerrainMat.uniforms.uFogFar.value = atmosphere.fogFar;
  ctx.root.add(new THREE.Mesh(terrainGeo, rainforestTerrainMat));

  // Lush Emerald Cliff Ridges with 3 Animated Cascading Jungle Waterfalls & Mist Pools
  const jungleCliffMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x4b5c4d,
      roughness: 0.92,
      flatShading: true,
    }),
  );
  const cliffCanopyMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x2d7845,
      roughness: 0.84,
      flatShading: true,
    }),
  );
  const cliffCanopyGeo = ctx.track(new THREE.DodecahedronGeometry(6.5, 1));

  const waterfallMainMat = ctx.track(
    new THREE.MeshBasicMaterial({
      map: waterfallTex,
      color: 0x9cfcf0,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const waterfallVeilMat = ctx.track(
    new THREE.MeshBasicMaterial({
      map: waterfallTex,
      color: 0xe6fffc,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const waterfallGeo = ctx.track(new THREE.PlaneGeometry(5.6, 20.0, 2, 6));
  const mistPoolGeo = ctx.track(new THREE.CircleGeometry(7.2, 28));
  const mistPoolMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: poolWaterTex,
      color: 0x4ff5d4,
      emissive: 0x16806c,
      emissiveIntensity: 0.45,
      roughness: 0.16,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const mistRingGeo = ctx.track(new THREE.RingGeometry(2.8, 5.6, 28));

  const waterfallMistPuffs: Array<{
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    baseX: number;
    baseY: number;
    baseZ: number;
    phase: number;
  }> = [];
  const waterfallSplashRings: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    phase: number;
  }> = [];

  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    // Keep narrow Northern corridor open so the distant stepped Mayan Pyramid stands grandly visible
    if (Math.sin(angle) < -0.82) continue;

    const isWaterfallCliff = waterfallIndices.has(i);
    const dist = isWaterfallCliff ? 84 : 88 + (i % 3) * 8;
    const height = isWaterfallCliff ? 22 : 14 + (i % 4) * 4.2;
    const width = isWaterfallCliff ? 28 : 24 + (i % 2) * 6;

    const cliffGroup = new THREE.Group();
    cliffGroup.position.set(
      Math.cos(angle) * dist,
      -1.2,
      Math.sin(angle) * dist,
    );
    cliffGroup.lookAt(0, -1.2, 0);

    const lowerGeo = ctx.track(new THREE.BoxGeometry(width, height * 0.65, 14));
    const lowerTier = new THREE.Mesh(lowerGeo, jungleCliffMat);
    lowerTier.position.y = height * 0.32;

    const upperGeo = ctx.track(
      new THREE.BoxGeometry(width * 0.78, height * 0.46, 10),
    );
    const upperTier = new THREE.Mesh(upperGeo, mossyStoneMat);
    upperTier.position.set((i % 2 === 0 ? 1 : -1) * 1.4, height * 0.78, -1.6);
    cliffGroup.add(lowerTier, upperTier);

    // Lush emerald canopy crowns blanketing the cliff tops
    for (let c = -1; c <= 1; c++) {
      const crown = new THREE.Mesh(
        cliffCanopyGeo,
        c === 0 ? lushMossMat : cliffCanopyMat,
      );
      crown.position.set(c * (width * 0.28), height * 1.02 + Math.abs(c) * 0.6, -1.2);
      crown.scale.set(1.25, 0.58, 1.05);
      cliffGroup.add(crown);
    }

    if (isWaterfallCliff) {
      // Animated cascading jungle waterfall sheet + additive foam spray veil
      const fallMain = new THREE.Mesh(waterfallGeo, waterfallMainMat);
      fallMain.position.set(0, height * 0.48, 7.6);
      fallMain.rotation.x = -0.14;
      cliffGroup.add(fallMain);

      const fallVeil = new THREE.Mesh(waterfallGeo, waterfallVeilMat);
      fallVeil.position.set(0, height * 0.48, 8.05);
      fallVeil.rotation.x = -0.14;
      fallVeil.scale.set(1.18, 1.0, 1.0);
      cliffGroup.add(fallVeil);

      // Glowing turquoise mist pool & animated expanding splash ring at waterfall foot
      const mistPool = new THREE.Mesh(mistPoolGeo, mistPoolMat);
      mistPool.rotation.x = -Math.PI / 2;
      mistPool.position.set(0, 0.35, 11.2);
      cliffGroup.add(mistPool);

      const splashMat = ctx.track(
        new THREE.MeshBasicMaterial({
          color: 0xd8fff8,
          transparent: true,
          opacity: 0.52,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const splashRing = new THREE.Mesh(mistRingGeo, splashMat);
      splashRing.rotation.x = -Math.PI / 2;
      splashRing.position.set(0, 0.46, 11.2);
      cliffGroup.add(splashRing);
      waterfallSplashRings.push({
        mesh: splashRing,
        mat: splashMat,
        phase: i * 0.37,
      });

      // Rising luminous turquoise-white waterfall mist clouds
      for (let m = 0; m < 4; m++) {
        const puffMat = ctx.track(
          new THREE.SpriteMaterial({
            map: ctx.glowTex,
            color: 0xd8fff6,
            transparent: true,
            opacity: 0.4,
            depthWrite: false,
          }),
        );
        const puff = new THREE.Sprite(puffMat);
        const bx = (m - 1.5) * 1.9;
        const by = 1.6;
        const bz = 10.6 + (m % 2) * 1.4;
        puff.position.set(bx, by, bz);
        cliffGroup.add(puff);
        waterfallMistPuffs.push({
          sprite: puff,
          mat: puffMat,
          baseX: bx,
          baseY: by,
          baseZ: bz,
          phase: (m / 4) + i * 0.13,
        });
      }
    }

    ctx.root.add(cliffGroup);
  }

  // 6 Translucent Diagonal Golden Canopy Sunbeam Shafts piercing the clearing
  const sunbeamGeo = ctx.track(
    new THREE.CylinderGeometry(2.8, 5.8, 42, 16, 1, true),
  );
  const sunbeamMats: THREE.ShaderMaterial[] = [];
  const sunbeamSpecs = [
    { x: -30, y: 15, z: -34, scale: 1.05, phase: 0.0 },
    { x: 26, y: 16, z: -36, scale: 1.15, phase: 1.1 },
    { x: -42, y: 15, z: -4, scale: 0.95, phase: 2.2 },
    { x: 42, y: 15, z: -6, scale: 1.0, phase: 3.3 },
    { x: 20, y: 14, z: 18, scale: 1.1, phase: 4.4 },
    { x: -26, y: 14, z: 26, scale: 0.92, phase: 5.5 },
  ];
  for (const sb of sunbeamSpecs) {
    const mat = ctx.track(createCanopySunbeamMaterial(sb.phase));
    const shaft = new THREE.Mesh(sunbeamGeo, mat);
    shaft.position.set(sb.x, sb.y, sb.z);
    shaft.rotation.set(0.24, 0, -0.34);
    shaft.scale.set(sb.scale, 1.0, sb.scale);
    ctx.root.add(shaft);
    sunbeamMats.push(mat);
  }

  // Outer Jungle Tree Ring + Mossy Foothill Boulders & Fern Mounds
  const outerBoulderGeo = ctx.track(new THREE.DodecahedronGeometry(1.65, 1));
  const fernMoundGeo = ctx.track(new THREE.DodecahedronGeometry(1.15, 0));
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + 0.08;
    const dist = ARENA_RADIUS + 6.4 + (i % 4) * 3.8;
    const bx = Math.cos(a) * dist;
    const bz = Math.sin(a) * dist;

    const tree = createBanyanTree(
      6.4 + (i % 3) * 1.4,
      (i % 2 === 0 ? 1 : -1) * 0.14,
      banyanAssets,
      ctx,
      false,
    );
    tree.position.set(bx, -1.35, bz);
    tree.rotation.y = a;
    ctx.root.add(tree);

    if (i % 2 === 0) {
      const rock = new THREE.Mesh(outerBoulderGeo, darkMossStoneMat);
      rock.position.set(
        Math.cos(a + 0.07) * (dist - 1.6),
        -0.55 + (i % 3) * 0.35,
        Math.sin(a + 0.07) * (dist - 1.6),
      );
      rock.scale.set(1.15, 0.72, 1.0);
      rock.rotation.set(i * 0.3, a, i * 0.2);
      ctx.root.add(rock);

      const fern = new THREE.Mesh(fernMoundGeo, lushMossMat);
      fern.position.set(
        Math.cos(a - 0.06) * (dist - 1.2),
        -0.8,
        Math.sin(a - 0.06) * (dist - 1.2),
      );
      fern.scale.set(1.3, 0.65, 1.2);
      ctx.root.add(fern);
    }
  }

  // Distant Stepped Mayan-Style Pyramid Temple perched cleanly atop the Northern jungle ridge
  const mayanTemple = new THREE.Group();
  mayanTemple.position.set(0, 9.2, -118);

  const tierDims = [
    { w: 50, h: 6.5, d: 34, y: 3.25 },
    { w: 40, h: 6.0, d: 28, y: 9.5 },
    { w: 31, h: 5.5, d: 22, y: 15.25 },
    { w: 22, h: 5.2, d: 16, y: 20.6 },
    { w: 14, h: 4.8, d: 11, y: 25.6 },
  ];
  for (let t = 0; t < tierDims.length; t++) {
    const td = tierDims[t];
    const tierGeo = ctx.track(new THREE.BoxGeometry(td.w, td.h, td.d));
    const tierMesh = new THREE.Mesh(
      tierGeo,
      t % 2 === 0 ? mossyStoneMat : darkMossStoneMat,
    );
    tierMesh.position.y = td.y;
    mayanTemple.add(tierMesh);

    const trimGeo = ctx.track(
      new THREE.BoxGeometry(td.w + 0.4, 0.45, td.d + 0.4),
    );
    const trim = new THREE.Mesh(
      trimGeo,
      t === tierDims.length - 1 ? templeGoldMat : jadeFriezeMat,
    );
    trim.position.y = td.y + td.h * 0.42;
    mayanTemple.add(trim);
  }

  // Monumental central temple stairway & balustrades descending toward the arena
  const stairGeo = ctx.track(new THREE.BoxGeometry(9.6, 32, 4.2));
  const stair = new THREE.Mesh(stairGeo, mossyStoneMat);
  stair.position.set(0, 14.2, 11.2);
  stair.rotation.x = -0.44;
  mayanTemple.add(stair);

  const balustradeGeo = ctx.track(new THREE.BoxGeometry(1.4, 33, 4.8));
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(balustradeGeo, darkMossStoneMat);
    rail.position.set(side * 5.4, 14.6, 11.4);
    rail.rotation.x = -0.44;
    mayanTemple.add(rail);
  }

  // Summit Temple Sanctuary Chamber + Glowing Emerald-Gold Portal + Jade Crest
  const sanctGeo = ctx.track(new THREE.BoxGeometry(11.5, 6.8, 8.2));
  const sanct = new THREE.Mesh(sanctGeo, mossyStoneMat);
  sanct.position.y = 31.4;
  const combGeo = ctx.track(new THREE.BoxGeometry(9.2, 4.2, 2.2));
  const comb = new THREE.Mesh(combGeo, templeGoldMat);
  comb.position.y = 36.8;
  const sanctPortalGeo = ctx.track(new THREE.BoxGeometry(3.8, 4.8, 0.6));
  const sanctPortalMat = ctx.track(
    new THREE.MeshBasicMaterial({ color: 0x7effb8 }),
  );
  const sanctPortal = new THREE.Mesh(sanctPortalGeo, sanctPortalMat);
  sanctPortal.position.set(0, 30.8, 4.1);
  const sanctHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0xffe896,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const sanctHalo = new THREE.Sprite(sanctHaloMat);
  sanctHalo.position.set(0, 34.0, 4.5);
  sanctHalo.scale.set(22, 22, 1);
  mayanTemple.add(sanct, comb, sanctPortal, sanctHalo);

  // Overgrown jungle moss drapes framing the Mayan pyramid corners
  for (const [mx, my, mz] of [
    [-21, 7.2, 15],
    [20, 7.2, 15],
    [-14, 18.2, 9],
    [13, 18.2, 9],
  ] as const) {
    const mound = new THREE.Mesh(cliffCanopyGeo, cliffCanopyMat);
    mound.position.set(mx, my, mz);
    mound.scale.set(0.85, 0.55, 0.85);
    mayanTemple.add(mound);
  }
  ctx.root.add(mayanTemple);

  // Circling Vibrant Tropical Canopy Birds
  addCirclingBirds(6, 0x1ea878, 0xffbe42, 1.38, 16.5, ctx);

  // Fluttering Emerald-Gold Fireflies weaving softly through the canopy clearing
  const fireflyCount = 120;
  const goldFlyPos = new Float32Array(fireflyCount * 3);
  const goldFlyBase = new Float32Array(fireflyCount * 3);
  const emeraldFlyPos = new Float32Array(fireflyCount * 3);
  const emeraldFlyBase = new Float32Array(fireflyCount * 3);

  for (let i = 0; i < fireflyCount; i++) {
    const r1 = Math.sqrt(Math.random()) * (ARENA_RADIUS + 12);
    const a1 = Math.random() * Math.PI * 2;
    const x1 = Math.cos(a1) * r1;
    const y1 = 0.6 + Math.random() * 8.4;
    const z1 = Math.sin(a1) * r1;
    goldFlyPos[i * 3] = x1;
    goldFlyPos[i * 3 + 1] = y1;
    goldFlyPos[i * 3 + 2] = z1;
    goldFlyBase[i * 3] = x1;
    goldFlyBase[i * 3 + 1] = y1;
    goldFlyBase[i * 3 + 2] = z1;

    const r2 = Math.sqrt(Math.random()) * (ARENA_RADIUS + 14);
    const a2 = Math.random() * Math.PI * 2;
    const x2 = Math.cos(a2) * r2;
    const y2 = 0.5 + Math.random() * 7.8;
    const z2 = Math.sin(a2) * r2;
    emeraldFlyPos[i * 3] = x2;
    emeraldFlyPos[i * 3 + 1] = y2;
    emeraldFlyPos[i * 3 + 2] = z2;
    emeraldFlyBase[i * 3] = x2;
    emeraldFlyBase[i * 3 + 1] = y2;
    emeraldFlyBase[i * 3 + 2] = z2;
  }

  const goldFlyGeo = ctx.track(new THREE.BufferGeometry());
  goldFlyGeo.setAttribute('position', new THREE.BufferAttribute(goldFlyPos, 3));
  const goldFlyMat = ctx.track(
    new THREE.PointsMaterial({
      color: 0xffe87a,
      size: 0.34,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const goldFlies = new THREE.Points(goldFlyGeo, goldFlyMat);
  ctx.root.add(goldFlies);

  const emeraldFlyGeo = ctx.track(new THREE.BufferGeometry());
  emeraldFlyGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(emeraldFlyPos, 3),
  );
  const emeraldFlyMat = ctx.track(
    new THREE.PointsMaterial({
      color: 0x58ffae,
      size: 0.3,
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const emeraldFlies = new THREE.Points(emeraldFlyGeo, emeraldFlyMat);
  ctx.root.add(emeraldFlies);

  // Per-frame Dense Rainforest updater
  ctx.customUpdaters.push((dt, animTime) => {
    rainforestTerrainMat.uniforms.uTime.value = animTime;
    waterfallTex.offset.y += dt * 1.15;

    for (const sbMat of sunbeamMats) {
      sbMat.uniforms.uTime.value = animTime;
    }

    poolWaterMesh.rotation.z += dt * 0.1;
    poolFoamMesh.scale.setScalar(1 + Math.sin(animTime * 2.0) * 0.02);

    lilyPads.forEach((pad, idx) => {
      pad.position.y = 0.06 + Math.sin(animTime * 2.1 + idx * 1.7) * 0.022;
      pad.rotation.y += dt * (idx % 2 === 0 ? 0.12 : -0.1);
    });

    for (const sr of waterfallSplashRings) {
      const cycle = (animTime * 0.65 + sr.phase) % 1;
      sr.mesh.scale.setScalar(0.65 + cycle * 0.95);
      sr.mat.opacity = Math.sin(cycle * Math.PI) * 0.56;
    }

    for (const puff of waterfallMistPuffs) {
      const cycle = (animTime * 0.42 + puff.phase) % 1;
      puff.sprite.position.set(
        puff.baseX + Math.sin(animTime * 1.3 + puff.phase * 10) * 0.7,
        puff.baseY + cycle * 4.8,
        puff.baseZ + Math.cos(animTime * 1.1 + puff.phase * 8) * 0.5,
      );
      const scale = 2.6 + cycle * 4.2;
      puff.sprite.scale.set(scale, scale, 1);
      puff.mat.opacity = Math.sin(cycle * Math.PI) * 0.42;
    }

    const gPos = goldFlies.geometry.attributes.position as THREE.BufferAttribute;
    const ePos = emeraldFlies.geometry.attributes
      .position as THREE.BufferAttribute;
    for (let i = 0; i < fireflyCount; i++) {
      const i3 = i * 3;
      const p1 = i * 0.73;
      gPos.setXYZ(
        i,
        goldFlyBase[i3] + Math.sin(animTime * 0.85 + p1) * 1.8,
        goldFlyBase[i3 + 1] + Math.sin(animTime * 1.65 + p1 * 1.4) * 0.72,
        goldFlyBase[i3 + 2] + Math.cos(animTime * 0.72 + p1 * 1.1) * 1.8,
      );

      const p2 = i * 0.91 + 2.3;
      ePos.setXYZ(
        i,
        emeraldFlyBase[i3] + Math.cos(animTime * 0.78 + p2) * 1.9,
        emeraldFlyBase[i3 + 1] + Math.sin(animTime * 1.85 + p2 * 1.3) * 0.68,
        emeraldFlyBase[i3 + 2] + Math.sin(animTime * 0.68 + p2 * 1.2) * 1.9,
      );
    }
    gPos.needsUpdate = true;
    ePos.needsUpdate = true;
    goldFlyMat.opacity = 0.72 + Math.sin(animTime * 3.1) * 0.16;
    emeraldFlyMat.opacity = 0.7 + Math.cos(animTime * 2.7) * 0.16;
  });
}

// ============================================================================
// BIOME 5: ALPINE VALLEY (Sunlit Summit Sanctuary, Alps Peaks & Cloud Sea)
// ============================================================================

function buildAlpineBiome(config: BiomeConfig, ctx: BiomeBuildContext): void {
  const { layout, atmosphere } = config;
  const floorTex = createAlpineGraniteFlagstoneTextures();
  const stoneTex = createWeatheredStoneTextures();
  const pennantTex = createAlpinePennantTexture();
  const springWaterTex = createOasisWaterTexture();

  ctx.track(floorTex.map);
  ctx.track(floorTex.bumpMap);
  ctx.track(stoneTex.map);
  ctx.track(stoneTex.bumpMap);
  ctx.track(pennantTex);
  ctx.track(springWaterTex);

  const alpineGraniteMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xc8d2dc,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.12,
      roughness: 0.78,
      metalness: 0.08,
      flatShading: true,
    }),
  );
  const darkGraniteMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x6f7f92,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.12,
      roughness: 0.84,
      metalness: 0.08,
      flatShading: true,
    }),
  );
  const paleGraniteMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xdce4ec,
      roughness: 0.76,
      metalness: 0.06,
      flatShading: true,
    }),
  );
  const summitGoldMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xf4cc68,
      emissive: 0xb88022,
      emissiveIntensity: 0.28,
      roughness: 0.3,
      metalness: 0.64,
      flatShading: true,
    }),
  );
  const skyEnamelMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x6ec8ff,
      emissive: 0x2a76b8,
      emissiveIntensity: 0.38,
      roughness: 0.26,
      metalness: 0.28,
      side: THREE.DoubleSide,
    }),
  );
  const snowTrimMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xf6fbff,
      roughness: 0.72,
      metalness: 0.04,
      flatShading: true,
    }),
  );
  const pennantMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: pennantTex,
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.74,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
  );

  // 1. Bright Sunlit Mountain-Granite Flagstone Floor Disc + Sky-Gold Wind-Compass Medallion + Stone Rim
  const platformGeo = ctx.track(
    new THREE.CylinderGeometry(ARENA_RADIUS + 0.9, ARENA_RADIUS + 3.0, 2.6, 80),
  );
  const platformMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: floorTex.map,
      bumpMap: floorTex.bumpMap,
      bumpScale: 0.08,
      roughness: 0.74,
      metalness: 0.08,
    }),
  );
  const platform = new THREE.Mesh(platformGeo, platformMat);
  platform.position.y = -1.3;
  platform.receiveShadow = true;
  ctx.root.add(platform);

  const rimGeo = ctx.track(
    new THREE.TorusGeometry(ARENA_RADIUS + 0.55, 0.58, 12, 80),
  );
  const rim = new THREE.Mesh(rimGeo, alpineGraniteMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.14;
  rim.receiveShadow = true;
  rim.castShadow = true;
  ctx.root.add(rim);

  // Carved summit parapet bollards & gilded wind-stone markers outside playable rim
  const bollardGeo = ctx.track(new THREE.CylinderGeometry(0.42, 0.54, 1.05, 6));
  const bollardCapGeo = ctx.track(new THREE.ConeGeometry(0.42, 0.45, 6));
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const bx = Math.cos(a) * (ARENA_RADIUS + 1.22);
    const bz = Math.sin(a) * (ARENA_RADIUS + 1.22);
    const post = new THREE.Mesh(bollardGeo, darkGraniteMat);
    post.position.set(bx, 0.42, bz);
    post.receiveShadow = true;
    ctx.root.add(post);

    const cap = new THREE.Mesh(
      bollardCapGeo,
      i % 2 === 0 ? summitGoldMat : snowTrimMat,
    );
    cap.position.set(bx, 1.15, bz);
    ctx.root.add(cap);
  }

  // Concentric sunlit sky-gold summit courtyard rings
  for (const [idx, r] of [19.2, 28.5, 37.0, ARENA_RADIUS - 1.0].entries()) {
    const ringGeo = ctx.track(new THREE.RingGeometry(r - 0.16, r + 0.16, 80));
    const ring = new THREE.Mesh(
      ringGeo,
      idx % 2 === 0 ? summitGoldMat : skyEnamelMat,
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    ring.receiveShadow = true;
    ctx.root.add(ring);
  }

  // Central Inlaid Sky-Gold Wind-Compass Medallion Plaza
  const compassGroup = new THREE.Group();
  const plazaRadius = 8.8;
  const plazaBaseGeo = ctx.track(new THREE.CircleGeometry(plazaRadius, 48));
  const plazaBaseMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xe6edf2,
      roughness: 0.66,
      metalness: 0.1,
    }),
  );
  const plazaBase = new THREE.Mesh(plazaBaseGeo, plazaBaseMat);
  plazaBase.rotation.x = -Math.PI / 2;
  plazaBase.position.y = 0.015;
  plazaBase.receiveShadow = true;
  compassGroup.add(plazaBase);

  const plazaCurbGeo = ctx.track(
    new THREE.TorusGeometry(plazaRadius, 0.18, 8, 48),
  );
  const plazaCurb = new THREE.Mesh(plazaCurbGeo, darkGraniteMat);
  plazaCurb.rotation.x = Math.PI / 2;
  plazaCurb.position.y = 0.05;
  compassGroup.add(plazaCurb);

  const innerRingGeo = ctx.track(new THREE.RingGeometry(1.75, 2.25, 36));
  const innerRing = new THREE.Mesh(innerRingGeo, summitGoldMat);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.028;
  compassGroup.add(innerRing);

  const skyBandGeo = ctx.track(new THREE.RingGeometry(4.6, 5.15, 48));
  const skyBand = new THREE.Mesh(skyBandGeo, skyEnamelMat);
  skyBand.rotation.x = -Math.PI / 2;
  skyBand.position.y = 0.026;
  compassGroup.add(skyBand);

  const outerRingGeo = ctx.track(new THREE.RingGeometry(7.05, 7.45, 48));
  const outerRing = new THREE.Mesh(outerRingGeo, summitGoldMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.028;
  compassGroup.add(outerRing);

  // 8-point sky-gold wind-compass rose rays
  const cardinalRayGeo = ctx.track(new THREE.PlaneGeometry(0.32, 15.2));
  const intercardinalRayGeo = ctx.track(new THREE.PlaneGeometry(0.18, 12.6));
  for (let i = 0; i < 4; i++) {
    const ray = new THREE.Mesh(
      i % 2 === 0 ? cardinalRayGeo : intercardinalRayGeo,
      i % 2 === 0 ? summitGoldMat : skyEnamelMat,
    );
    ray.rotation.x = -Math.PI / 2;
    ray.rotation.z = (i / 4) * Math.PI;
    ray.position.y = 0.025;
    compassGroup.add(ray);
  }

  const compassDiamondGeo = ctx.track(new THREE.CircleGeometry(0.35, 4));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const mark = new THREE.Mesh(
      compassDiamondGeo,
      i % 2 === 0 ? summitGoldMat : skyEnamelMat,
    );
    mark.rotation.x = -Math.PI / 2;
    mark.rotation.z = a;
    mark.position.set(Math.cos(a) * 8.05, 0.03, Math.sin(a) * 8.05);
    compassGroup.add(mark);
  }
  ctx.root.add(compassGroup);

  // 2. Sculpted Alpine Granite & Gold Summit Wind-Arches with Fluttering Sky-Blue & Gold Pennants
  const archPlinthGeo = ctx.track(new THREE.BoxGeometry(2.04, 0.58, 2.04));
  const archColGeo = ctx.track(new THREE.CylinderGeometry(0.74, 0.9, 4.35, 8));
  const archGoldCollarGeo = ctx.track(
    new THREE.CylinderGeometry(0.86, 0.88, 0.26, 8),
  );
  const archCapGeo = ctx.track(new THREE.BoxGeometry(1.98, 0.44, 1.98));
  const archRibGeo = ctx.track(new THREE.BoxGeometry(4.0, 0.72, 1.32));
  const archFinialGeo = ctx.track(new THREE.OctahedronGeometry(0.54, 0));
  const archSpireGeo = ctx.track(new THREE.ConeGeometry(0.28, 1.35, 6));
  const archGoldCrownGeo = ctx.track(new THREE.TorusGeometry(0.95, 0.12, 8, 20));

  layout.archways.forEach((arch, idx) => {
    const group = new THREE.Group();
    group.position.set(arch.x, 0, arch.z);
    group.rotation.y = arch.rotationY;

    const halfSpan = arch.span * 0.5;
    for (const side of [-1, 1]) {
      const px = side * halfSpan;

      const plinth = new THREE.Mesh(archPlinthGeo, darkGraniteMat);
      plinth.position.set(px, 0.29, 0);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);

      const col = new THREE.Mesh(archColGeo, alpineGraniteMat);
      col.position.set(px, 2.74, 0);
      col.castShadow = true;
      col.receiveShadow = true;
      group.add(col);

      const goldCollar = new THREE.Mesh(archGoldCollarGeo, summitGoldMat);
      goldCollar.position.set(px, 4.25, 0);
      group.add(goldCollar);

      const cap = new THREE.Mesh(archCapGeo, paleGraniteMat);
      cap.position.set(px, 5.0, 0);
      cap.castShadow = true;
      cap.receiveShadow = true;
      group.add(cap);

      const pillarSpire = new THREE.Mesh(archSpireGeo, summitGoldMat);
      pillarSpire.position.set(px, 5.88, 0);
      group.add(pillarSpire);

      const pennant = createFlutteringBanner(
        0.96,
        2.4,
        pennantMat,
        idx * 1.35 + side * 0.75,
        ctx,
      );
      pennant.position.set(side * (halfSpan - 0.96), 3.52, 0.54);
      group.add(pennant);
    }

    // Soaring sculpted twin granite & gold summit wind-arch span
    const leftSpan = new THREE.Mesh(archRibGeo, alpineGraniteMat);
    leftSpan.position.set(-halfSpan * 0.48, 5.65, 0);
    leftSpan.rotation.z = 0.22;
    leftSpan.castShadow = true;
    group.add(leftSpan);

    const rightSpan = new THREE.Mesh(archRibGeo, alpineGraniteMat);
    rightSpan.position.set(halfSpan * 0.48, 5.65, 0);
    rightSpan.rotation.z = -0.22;
    rightSpan.castShadow = true;
    group.add(rightSpan);

    const goldCrown = new THREE.Mesh(archGoldCrownGeo, summitGoldMat);
    goldCrown.position.set(0, 6.42, 0);
    group.add(goldCrown);

    const apexGem = new THREE.Mesh(archFinialGeo, skyEnamelMat);
    apexGem.position.set(0, 6.42, 0);
    group.add(apexGem);

    ctx.root.add(group);
  });

  // 3. Weathered Layered Alpine Stone Walls (strictly inside layout.walls OBBs)
  const graniteChunkGeo = ctx.track(new THREE.DodecahedronGeometry(0.32, 0));
  for (const wall of layout.walls) {
    const group = new THREE.Group();
    group.position.set(wall.x, 0, wall.z);
    group.rotation.y = wall.rotationY;

    const w = (wall.halfWidth - 0.16) * 2;
    const d = (wall.halfDepth - 0.24) * 2;

    const baseGeo = ctx.track(new THREE.BoxGeometry(w, 1.34, d));
    const base = new THREE.Mesh(baseGeo, darkGraniteMat);
    base.position.y = 0.67;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Gilded wind-line trim strictly within wall OBB
    const trimGeo = ctx.track(new THREE.BoxGeometry(w * 0.96, 0.18, d + 0.06));
    const trim = new THREE.Mesh(trimGeo, summitGoldMat);
    trim.position.y = 1.24;
    group.add(trim);

    // Layered weathered alpine granite courses + crisp snow-dusted parapet caps
    const leftBlockGeo = ctx.track(
      new THREE.BoxGeometry(w * 0.48, 0.78, d * 0.88),
    );
    const leftBlock = new THREE.Mesh(leftBlockGeo, alpineGraniteMat);
    leftBlock.position.set(-w * 0.22, 1.72, 0);
    leftBlock.castShadow = true;
    leftBlock.receiveShadow = true;
    group.add(leftBlock);

    const rightBlockGeo = ctx.track(
      new THREE.BoxGeometry(w * 0.34, 0.56, d * 0.84),
    );
    const rightBlock = new THREE.Mesh(rightBlockGeo, paleGraniteMat);
    rightBlock.position.set(w * 0.28, 1.6, 0);
    rightBlock.castShadow = true;
    group.add(rightBlock);

    const snowCapLGeo = ctx.track(
      new THREE.BoxGeometry(w * 0.46, 0.16, d * 0.82),
    );
    const snowCapL = new THREE.Mesh(snowCapLGeo, snowTrimMat);
    snowCapL.position.set(-w * 0.22, 2.16, 0);
    group.add(snowCapL);

    const snowCapRGeo = ctx.track(
      new THREE.BoxGeometry(w * 0.32, 0.14, d * 0.78),
    );
    const snowCapR = new THREE.Mesh(snowCapRGeo, snowTrimMat);
    snowCapR.position.set(w * 0.28, 1.94, 0);
    group.add(snowCapR);

    const rock1 = new THREE.Mesh(graniteChunkGeo, paleGraniteMat);
    rock1.position.set(w * 0.16, 0.2, d * 0.32);
    rock1.scale.set(0.95, 0.62, 0.68);
    group.add(rock1);

    const rock2 = new THREE.Mesh(graniteChunkGeo, darkGraniteMat);
    rock2.position.set(-w * 0.34, 0.18, -d * 0.32);
    rock2.scale.set(0.85, 0.54, 0.68);
    group.add(rock2);

    ctx.root.add(group);
  }

  // 4. Gilded Summit Wind-Lantern Pillars Burning Crisp Warm-Gold Dawn Flames (layout.torches)
  const standGeo = ctx.track(new THREE.CylinderGeometry(0.32, 0.52, 1.05, 6));
  const lanternBaseGeo = ctx.track(
    new THREE.CylinderGeometry(0.52, 0.38, 0.26, 6),
  );
  const strutGeo = ctx.track(new THREE.CylinderGeometry(0.045, 0.045, 0.96, 5));
  const roofGeo = ctx.track(new THREE.ConeGeometry(0.58, 0.54, 6));
  const outerFlameGeo = ctx.track(new THREE.ConeGeometry(0.28, 0.84, 6));
  const innerFlameGeo = ctx.track(new THREE.ConeGeometry(0.14, 0.52, 5));
  const groundPoolGeo = ctx.track(new THREE.CircleGeometry(3.8, 24));

  const dawnOuterMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xffcf5c,
      transparent: true,
      opacity: 0.94,
    }),
  );
  const dawnInnerMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xfffce0,
      transparent: true,
      opacity: 0.98,
    }),
  );
  const dawnHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0xffdf80,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  layout.torches.forEach((pos, idx) => {
    const group = new THREE.Group();
    group.position.set(pos.x, 0, pos.z);

    const stand = new THREE.Mesh(standGeo, alpineGraniteMat);
    stand.position.y = 0.525;
    stand.castShadow = true;
    stand.receiveShadow = true;
    group.add(stand);

    const lanternBase = new THREE.Mesh(lanternBaseGeo, summitGoldMat);
    lanternBase.position.y = 1.16;
    group.add(lanternBase);

    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2 + Math.PI * 0.25;
      const strut = new THREE.Mesh(strutGeo, summitGoldMat);
      strut.position.set(Math.cos(a) * 0.34, 1.72, Math.sin(a) * 0.34);
      group.add(strut);
    }

    const roof = new THREE.Mesh(roofGeo, summitGoldMat);
    roof.position.y = 2.44;
    roof.castShadow = true;
    group.add(roof);

    const outerFlame = new THREE.Mesh(outerFlameGeo, dawnOuterMat);
    outerFlame.position.y = 1.66;
    group.add(outerFlame);

    const innerFlame = new THREE.Mesh(innerFlameGeo, dawnInnerMat);
    innerFlame.position.y = 1.56;
    group.add(innerFlame);

    const halo = new THREE.Sprite(dawnHaloMat);
    halo.position.y = 1.72;
    halo.scale.set(2.7, 2.7, 1);
    group.add(halo);

    const groundPoolMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: ctx.glowTex,
        color: 0xffd874,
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
      phase: idx * 1.33,
    });
  });

  // 5. Shimmering Alpine Mountain Spring Ringed by Pale Granite Boulders (layout.hazardZone)
  const spring = layout.hazardZone;
  const springGroup = new THREE.Group();
  springGroup.position.set(spring.x, 0, spring.z);

  const springWaterGeo = ctx.track(
    new THREE.CircleGeometry(spring.radius - 0.2, 44),
  );
  const springWaterMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: springWaterTex,
      color: 0x7ae2ff,
      emissive: 0x2685b8,
      emissiveIntensity: 0.38,
      roughness: 0.12,
      metalness: 0.24,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const springWaterMesh = new THREE.Mesh(springWaterGeo, springWaterMat);
  springWaterMesh.rotation.x = -Math.PI / 2;
  springWaterMesh.position.y = 0.034;
  springWaterMesh.receiveShadow = true;
  springGroup.add(springWaterMesh);

  const springShimmerGeo = ctx.track(
    new THREE.RingGeometry(spring.radius - 0.52, spring.radius - 0.18, 44),
  );
  const springShimmerMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xedfaff,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const springShimmerMesh = new THREE.Mesh(springShimmerGeo, springShimmerMat);
  springShimmerMesh.rotation.x = -Math.PI / 2;
  springShimmerMesh.position.y = 0.042;
  springGroup.add(springShimmerMesh);

  const springBoulderGeo = ctx.track(new THREE.DodecahedronGeometry(0.48, 1));
  const springSnowGeo = ctx.track(new THREE.DodecahedronGeometry(0.3, 0));
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + (i % 2) * 0.08;
    const rx = Math.cos(a) * (spring.radius - 0.04);
    const rz = Math.sin(a) * (spring.radius - 0.04);
    const boulder = new THREE.Mesh(
      springBoulderGeo,
      i % 3 === 0 ? alpineGraniteMat : paleGraniteMat,
    );
    boulder.position.set(rx, 0.14, rz);
    boulder.scale.set(
      0.95 + (i % 3) * 0.24,
      0.48,
      0.8 + ((i + 1) % 3) * 0.2,
    );
    boulder.rotation.y = a;
    boulder.receiveShadow = true;
    springGroup.add(boulder);

    if (i % 3 === 0) {
      const snowCap = new THREE.Mesh(springSnowGeo, snowTrimMat);
      snowCap.position.set(rx, 0.34, rz);
      snowCap.scale.set(1.0, 0.32, 0.88);
      springGroup.add(snowCap);
    }
  }

  // Sunlit alpine meadow grass tufts & golden edelweiss accents near spring edge
  const tuftMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x6ba65c,
      roughness: 0.82,
      flatShading: true,
    }),
  );
  const tuftGeo = ctx.track(new THREE.ConeGeometry(0.18, 0.56, 5));
  for (const a of [0.35, 1.1, 2.05, 3.15, 4.2, 5.15]) {
    for (let k = -1; k <= 1; k++) {
      const tuft = new THREE.Mesh(tuftGeo, tuftMat);
      const r = spring.radius + 0.18 + Math.abs(k) * 0.14;
      tuft.position.set(
        Math.cos(a + k * 0.07) * r,
        0.24,
        Math.sin(a + k * 0.07) * r,
      );
      tuft.rotation.z = k * 0.22;
      springGroup.add(tuft);
    }
  }
  ctx.root.add(springGroup);

  // 6. Tall Tapered Snow-Dusted Alpine Pines at layout.props (swaying in the breeze)
  const pineAssets: AlpinePineAssets = {
    trunkGeo: ctx.track(new THREE.CylinderGeometry(0.14, 0.3, 2.4, 6)),
    boughGeo: ctx.track(new THREE.ConeGeometry(1.0, 1.0, 7)),
    snowGeo: ctx.track(new THREE.ConeGeometry(1.0, 1.0, 7)),
    trunkMat: ctx.track(
      new THREE.MeshStandardMaterial({
        color: 0x5c4234,
        roughness: 0.9,
        flatShading: true,
      }),
    ),
    needleMat: ctx.track(
      new THREE.MeshStandardMaterial({
        color: 0x265f4d,
        roughness: 0.82,
        flatShading: true,
      }),
    ),
    snowMat: snowTrimMat,
  };

  for (const p of layout.props) {
    const pine = createAlpinePine(p.height, p.lean, pineAssets, ctx, true);
    pine.position.set(p.x, 0, p.z);
    ctx.root.add(pine);
  }

  // 7. 8 Carved Summit Monolith Rim Portals with Sky-Gold Swirling Vortices (layout.spawnGates)
  const vortexTex = getArcaneVortexTexture();
  const runeTex = getRuneCircleTexture();

  const gatePlinthGeo = ctx.track(new THREE.BoxGeometry(1.14, 0.52, 1.14));
  const gatePillarGeo = ctx.track(new THREE.CylinderGeometry(0.4, 0.56, 3.6, 6));
  const gateTipGeo = ctx.track(new THREE.ConeGeometry(0.42, 1.05, 6));
  const gateArchGeo = ctx.track(
    new THREE.TorusGeometry(1.65, 0.28, 7, 18, Math.PI),
  );
  const gateVortexGeo = ctx.track(new THREE.CircleGeometry(1.52, 28));
  const gateRuneGeo = ctx.track(new THREE.PlaneGeometry(4.4, 4.4));
  const gateCrystalGeo = ctx.track(new THREE.OctahedronGeometry(0.46, 0));
  const miniLanternGeo = ctx.track(
    new THREE.CylinderGeometry(0.24, 0.2, 0.56, 6),
  );
  const miniFlameGeo = ctx.track(new THREE.ConeGeometry(0.16, 0.44, 5));
  const miniFlameMat = ctx.track(
    new THREE.MeshBasicMaterial({ color: 0xffd66e }),
  );
  const gateHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0x8ce2ff,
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
      const plinth = new THREE.Mesh(gatePlinthGeo, darkGraniteMat);
      plinth.position.set(side * 1.65, 0.26, 0);
      plinth.castShadow = true;
      group.add(plinth);

      const pillar = new THREE.Mesh(gatePillarGeo, alpineGraniteMat);
      pillar.position.set(side * 1.65, 2.28, 0);
      pillar.castShadow = true;
      group.add(pillar);

      const tip = new THREE.Mesh(gateTipGeo, summitGoldMat);
      tip.position.set(side * 1.65, 4.54, 0);
      group.add(tip);

      const lantern = new THREE.Mesh(miniLanternGeo, summitGoldMat);
      lantern.position.set(side * 2.35, 0.28, 0.45);
      const flame = new THREE.Mesh(miniFlameGeo, miniFlameMat);
      flame.position.set(side * 2.35, 0.72, 0.45);
      group.add(lantern, flame);
    }

    const arch = new THREE.Mesh(gateArchGeo, paleGraniteMat);
    arch.position.set(0, 2.74, 0);
    arch.castShadow = true;
    group.add(arch);

    if (idx % 2 === 0) {
      const pBanner = createFlutteringBanner(
        0.65,
        1.68,
        pennantMat,
        idx * 0.95,
        ctx,
      );
      pBanner.position.set(2.16, 2.64, 0.34);
      group.add(pBanner);
    }

    const vortexMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: vortexTex,
        color: 0x8ad8ff,
        transparent: true,
        opacity: 0.48,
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
        color: 0xffe48a,
        emissive: atmosphere.portalColor,
        emissiveIntensity: 0.48,
        roughness: 0.2,
        metalness: 0.26,
      }),
    );
    const crystal = new THREE.Mesh(gateCrystalGeo, crystalMat);
    crystal.position.set(0, 4.86, 0);
    group.add(crystal);

    const halo = new THREE.Sprite(gateHaloMat);
    halo.position.set(0, 4.86, 0);
    halo.scale.set(1.42, 1.42, 1);
    group.add(halo);

    const runePadMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: runeTex,
        color: 0xffe07d,
        transparent: true,
        opacity: 0.3,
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

  // 8. Exterior Alpine Vista: Mountain Valley & Ridges, Ring of Jagged Snow-Capped Alps, Clouds & Golden Sanctuary
  const terrainGeo = ctx.track(new THREE.PlaneGeometry(420, 420, 96, 96));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const dist = Math.hypot(x, z);
    if (dist <= ARENA_RADIUS + 3.2) {
      posAttr.setY(i, -2.65);
    } else {
      const blend = Math.min(1, (dist - (ARENA_RADIUS + 3.2)) / 24);
      const ridge1 = Math.sin(x * 0.038 + z * 0.032) * 5.2;
      const ridge2 = Math.cos(x * 0.026 - z * 0.044) * 4.4;
      const valleyRise = Math.min(28, Math.max(0, (dist - 60) * 0.25));
      const alpineSpur =
        dist > 78
          ? Math.max(0, Math.sin(Math.atan2(z, x) * 9.0 + 0.4) * 8.5) *
            Math.min(1, (dist - 78) / 36)
          : 0;
      posAttr.setY(
        i,
        -2.4 + blend * (ridge1 + ridge2 + valleyRise + alpineSpur + 2.4),
      );
    }
  }
  terrainGeo.computeVertexNormals();

  const alpineTerrainMat = ctx.track(createAlpineTerrainMaterial());
  (alpineTerrainMat.uniforms.uFogColor.value as THREE.Color).setHex(
    atmosphere.fogColor,
  );
  alpineTerrainMat.uniforms.uFogNear.value = atmosphere.fogNear;
  alpineTerrainMat.uniforms.uFogFar.value = atmosphere.fogFar;
  ctx.root.add(new THREE.Mesh(terrainGeo, alpineTerrainMat));

  // Dramatic Ring of Towering Jagged Snow-Capped Alps Peaks
  const alpsRockMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x6e7f94,
      roughness: 0.86,
      flatShading: true,
    }),
  );
  const alpsShadowRockMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x566980,
      roughness: 0.88,
      flatShading: true,
    }),
  );

  const alpsPeaks = [
    { x: -116, z: -102, r: 30, h: 64, subH: 42 },
    { x: -72, z: -124, r: 28, h: 68, subH: 46 },
    { x: 68, z: -126, r: 29, h: 70, subH: 48 },
    { x: 118, z: -98, r: 32, h: 66, subH: 44 },
    { x: -132, z: -36, r: 28, h: 56, subH: 36 },
    { x: 132, z: -32, r: 28, h: 58, subH: 38 },
    { x: -128, z: 34, r: 26, h: 48, subH: 32 },
    { x: 126, z: 38, r: 26, h: 50, subH: 34 },
    { x: -96, z: 102, r: 26, h: 44, subH: 28 },
    { x: 96, z: 104, r: 26, h: 46, subH: 30 },
    { x: -42, z: 128, r: 24, h: 36, subH: 24 },
    { x: 46, z: 126, r: 24, h: 38, subH: 26 },
  ];

  for (let i = 0; i < alpsPeaks.length; i++) {
    const pk = alpsPeaks[i];
    const peakGroup = new THREE.Group();
    peakGroup.position.set(pk.x, -1.5, pk.z);
    peakGroup.lookAt(0, -1.5, 0);

    // Towering main jagged alpine Matterhorn-style spire
    const mainGeo = ctx.track(new THREE.ConeGeometry(pk.r, pk.h, 6));
    const mainMesh = new THREE.Mesh(
      mainGeo,
      i % 2 === 0 ? alpsRockMat : alpsShadowRockMat,
    );
    mainMesh.position.y = pk.h * 0.48;
    peakGroup.add(mainMesh);

    const snowCapGeo = ctx.track(
      new THREE.ConeGeometry(pk.r * 0.44, pk.h * 0.44, 6),
    );
    const snowCap = new THREE.Mesh(snowCapGeo, snowTrimMat);
    snowCap.position.y = pk.h * 0.77;
    peakGroup.add(snowCap);

    // Secondary jagged shoulder peak for dramatic serrated Alps skyline
    const subGeo = ctx.track(
      new THREE.ConeGeometry(pk.r * 0.64, pk.subH, 5),
    );
    const subMesh = new THREE.Mesh(subGeo, alpsShadowRockMat);
    const side = i % 2 === 0 ? 1 : -1;
    subMesh.position.set(side * pk.r * 0.62, pk.subH * 0.46, 3.2);
    peakGroup.add(subMesh);

    const subSnowGeo = ctx.track(
      new THREE.ConeGeometry(pk.r * 0.28, pk.subH * 0.42, 5),
    );
    const subSnow = new THREE.Mesh(subSnowGeo, snowTrimMat);
    subSnow.position.set(side * pk.r * 0.62, pk.subH * 0.75, 3.2);
    peakGroup.add(subSnow);

    ctx.root.add(peakGroup);
  }

  // Distant Golden Mountaintop Sanctuary Perched on a Commanding Northern Summit Crag
  const sanctuary = new THREE.Group();
  sanctuary.position.set(0, -1.0, -126);

  const cragGeo = ctx.track(new THREE.CylinderGeometry(18, 34, 24, 7));
  const crag = new THREE.Mesh(cragGeo, alpsRockMat);
  crag.position.y = 12;
  sanctuary.add(crag);

  const cragSnowGeo = ctx.track(new THREE.CylinderGeometry(18.6, 22, 3.2, 7));
  const cragSnow = new THREE.Mesh(cragSnowGeo, snowTrimMat);
  cragSnow.position.y = 23.2;
  sanctuary.add(cragSnow);

  const terrace1Geo = ctx.track(new THREE.BoxGeometry(30, 6.2, 14));
  const terrace1 = new THREE.Mesh(terrace1Geo, paleGraniteMat);
  terrace1.position.y = 27.6;
  const terrace2Geo = ctx.track(new THREE.BoxGeometry(19, 6.8, 11));
  const terrace2 = new THREE.Mesh(terrace2Geo, alpineGraniteMat);
  terrace2.position.y = 33.8;
  const sanctDomeGeo = ctx.track(
    new THREE.SphereGeometry(6.2, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
  );
  const sanctDome = new THREE.Mesh(sanctDomeGeo, summitGoldMat);
  sanctDome.position.y = 37.2;
  const sanctSpireGeo = ctx.track(new THREE.ConeGeometry(1.1, 8.5, 6));
  const sanctSpire = new THREE.Mesh(sanctSpireGeo, summitGoldMat);
  sanctSpire.position.y = 46.2;
  sanctuary.add(terrace1, terrace2, sanctDome, sanctSpire);

  const belfryGeo = ctx.track(new THREE.CylinderGeometry(1.9, 2.5, 16, 8));
  const belfryCapGeo = ctx.track(new THREE.ConeGeometry(2.5, 6.2, 8));
  for (const side of [-1, 1]) {
    const belfry = new THREE.Mesh(belfryGeo, paleGraniteMat);
    belfry.position.set(side * 16.5, 34.0, 1.8);
    const cap = new THREE.Mesh(belfryCapGeo, summitGoldMat);
    cap.position.set(side * 16.5, 44.8, 1.8);
    sanctuary.add(belfry, cap);
  }

  const sanctHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0xffe8a6,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const sanctHalo = new THREE.Sprite(sanctHaloMat);
  sanctHalo.position.set(0, 41.5, 2.5);
  sanctHalo.scale.set(28, 28, 1);
  sanctuary.add(sanctHalo);
  ctx.root.add(sanctuary);

  // Drifting Translucent Low Mountain Cloud Banks gliding below the snow-capped peaks
  const cloudPuffGeo = ctx.track(new THREE.SphereGeometry(1.0, 10, 8));
  const cloudBanks: Array<{
    group: THREE.Group;
    orbitRadius: number;
    angle: number;
    speed: number;
    baseY: number;
  }> = [];

  const cloudMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xf7fbff,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );
  const cloudSpriteMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0xf6fbff,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
  );

  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + (i % 3) * 0.08;
    const orbitRadius = 72 + (i % 4) * 14;
    const baseY = 8.5 + (i % 4) * 3.8;
    const cloudGroup = new THREE.Group();

    // Soft elongated layered cloud puffs + translucent mist sprite core
    for (let k = -1; k <= 1; k++) {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      puff.position.set(k * 7.2, Math.abs(k) * -0.8, (k % 2) * 2.2);
      puff.scale.set(
        10.5 - Math.abs(k) * 2.4,
        2.8 - Math.abs(k) * 0.5,
        6.2 - Math.abs(k) * 1.1,
      );
      cloudGroup.add(puff);
    }

    const mistBillboard = new THREE.Sprite(cloudSpriteMat);
    mistBillboard.scale.set(30, 10, 1);
    cloudGroup.add(mistBillboard);

    cloudGroup.position.set(
      Math.cos(angle) * orbitRadius,
      baseY,
      Math.sin(angle) * orbitRadius,
    );
    cloudGroup.rotation.y = -angle;
    ctx.root.add(cloudGroup);

    cloudBanks.push({
      group: cloudGroup,
      orbitRadius,
      angle,
      speed: 0.018 + (i % 3) * 0.008,
      baseY,
    });
  }

  // Outer Alpine Foothills: Sunlit Pine Groves & Pale Granite Boulders
  const outerRockGeo = ctx.track(new THREE.DodecahedronGeometry(1.65, 1));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + 0.12;
    const dist = ARENA_RADIUS + 5.8 + (i % 4) * 4.0;
    const bx = Math.cos(a) * dist;
    const bz = Math.sin(a) * dist;

    const boulder = new THREE.Mesh(
      outerRockGeo,
      i % 2 === 0 ? paleGraniteMat : alpineGraniteMat,
    );
    boulder.position.set(bx, -0.6 + (i % 3) * 0.4, bz);
    boulder.scale.set(1.2, 0.78 + (i % 2) * 0.32, 1.05);
    boulder.rotation.set(i * 0.35, a, i * 0.2);
    ctx.root.add(boulder);

    if (i % 2 === 0) {
      const outerPine = createAlpinePine(
        5.8 + (i % 3) * 1.4,
        (i % 2 === 0 ? 1 : -1) * 0.1,
        pineAssets,
        ctx,
        false,
      );
      outerPine.position.set(
        Math.cos(a + 0.07) * (dist + 3.2),
        -1.25,
        Math.sin(a + 0.07) * (dist + 3.2),
      );
      ctx.root.add(outerPine);
    }
  }

  // Soaring Mountain Eagles wheeling high over the sunlit summit
  addCirclingBirds(6, 0x4b3626, 0x7a5c42, 1.72, 18.5, ctx);

  // Sunlit Wind-Petal Drift Streaks (sweeping breeze ribbons + fluttering sunlit alpine petals)
  const windStreakGeo = ctx.track(new THREE.PlaneGeometry(7.6, 0.24));
  const windStreakMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xf4faff,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const windStreaks: Array<{
    mesh: THREE.Mesh;
    speed: number;
    baseY: number;
    phase: number;
  }> = [];
  for (let i = 0; i < 18; i++) {
    const mesh = new THREE.Mesh(windStreakGeo, windStreakMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = -0.28;
    const baseY = 0.65 + Math.random() * 4.2;
    mesh.position.set(
      (Math.random() - 0.5) * ARENA_RADIUS * 2.3,
      baseY,
      (Math.random() - 0.5) * ARENA_RADIUS * 1.9,
    );
    ctx.root.add(mesh);
    windStreaks.push({
      mesh,
      speed: 7.4 + Math.random() * 5.2,
      baseY,
      phase: i * 0.85,
    });
  }

  const petalCount = 210;
  const petalPos = new Float32Array(petalCount * 3);
  for (let i = 0; i < petalCount; i++) {
    const r = Math.sqrt(Math.random()) * (ARENA_RADIUS + 14);
    const a = Math.random() * Math.PI * 2;
    petalPos[i * 3] = Math.cos(a) * r;
    petalPos[i * 3 + 1] = 0.4 + Math.random() * 11.5;
    petalPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const petalGeo = ctx.track(new THREE.BufferGeometry());
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
  const petalMat = ctx.track(
    new THREE.PointsMaterial({
      color: 0xfff1be,
      size: 0.28,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const petalPoints = new THREE.Points(petalGeo, petalMat);
  ctx.root.add(petalPoints);

  // Per-frame Alpine Valley updater
  ctx.customUpdaters.push((dt, animTime) => {
    alpineTerrainMat.uniforms.uTime.value = animTime;

    springWaterMesh.rotation.z += dt * 0.12;
    springShimmerMesh.scale.setScalar(1 + Math.sin(animTime * 2.1) * 0.02);

    for (const cb of cloudBanks) {
      cb.angle += cb.speed * dt;
      cb.group.position.set(
        Math.cos(cb.angle) * cb.orbitRadius,
        cb.baseY + Math.sin(animTime * 0.55 + cb.angle * 3.0) * 0.85,
        Math.sin(cb.angle) * cb.orbitRadius,
      );
      cb.group.rotation.y = -cb.angle;
    }

    for (const streak of windStreaks) {
      streak.mesh.position.x += streak.speed * dt;
      streak.mesh.position.z += streak.speed * 0.28 * dt;
      streak.mesh.position.y =
        streak.baseY + Math.sin(animTime * 2.8 + streak.phase) * 0.24;
      if (streak.mesh.position.x > ARENA_RADIUS + 16) {
        streak.mesh.position.x = -(ARENA_RADIUS + 16);
        streak.mesh.position.z = (Math.random() - 0.5) * ARENA_RADIUS * 1.9;
      }
    }

    const pos = petalPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i) + dt * (2.6 + (i % 5) * 0.45);
      let y =
        pos.getY(i) +
        dt * (-0.32 + Math.sin(animTime * 2.2 + i * 0.6) * 0.65);
      let z = pos.getZ(i) + dt * (0.72 + Math.cos(animTime * 1.7 + i) * 0.25);
      if (x > ARENA_RADIUS + 15) x = -(ARENA_RADIUS + 15);
      if (y < 0.35) y = 11.4;
      if (y > 12.2) y = 0.5;
      if (z > ARENA_RADIUS + 15) z = -(ARENA_RADIUS + 15);
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
  });
}

// ============================================================================
// BIOME 6: VOLCANIC ERUPTION (Obsidian Magma Caldera, Lava-Falls & Volcano)
// ============================================================================

function buildVolcanicBiome(config: BiomeConfig, ctx: BiomeBuildContext): void {
  const { layout, atmosphere } = config;
  const floorTex = createVolcanicBasaltFlagstoneTextures();
  const stoneTex = createWeatheredStoneTextures();
  const bannerTex = createVolcanicBannerTexture();
  const lavaFlowTex = createLavaFlowTexture();
  const magmaPoolTex = createMagmaPoolTexture();

  ctx.track(floorTex.map);
  ctx.track(floorTex.bumpMap);
  ctx.track(stoneTex.map);
  ctx.track(stoneTex.bumpMap);
  ctx.track(bannerTex);
  ctx.track(lavaFlowTex);
  ctx.track(magmaPoolTex);

  const obsidianMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x1d161f,
      roughness: 0.24,
      metalness: 0.36,
      flatShading: true,
    }),
  );
  const basaltMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x35292f,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.14,
      roughness: 0.88,
      metalness: 0.08,
      flatShading: true,
    }),
  );
  const charredStoneMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x261d22,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.12,
      roughness: 0.9,
      metalness: 0.06,
      flatShading: true,
    }),
  );
  const moltenGoldMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xffb84d,
      emissive: 0xe66218,
      emissiveIntensity: 0.68,
      roughness: 0.28,
      metalness: 0.54,
      flatShading: true,
    }),
  );
  const moltenLavaMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xff9238,
      emissive: 0xff4c14,
      emissiveIntensity: 1.05,
      roughness: 0.22,
      metalness: 0.12,
      side: THREE.DoubleSide,
    }),
  );
  const forgeIronMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x3f2d28,
      roughness: 0.44,
      metalness: 0.62,
      flatShading: true,
    }),
  );
  const volcanicBannerMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: bannerTex,
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.8,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
  );

  // 1. Cracked Dark-Basalt Flagstone Disc + Inlaid Molten-Gold Forge-Compass Medallion + Jagged Obsidian Rim
  const platformGeo = ctx.track(
    new THREE.CylinderGeometry(ARENA_RADIUS + 0.9, ARENA_RADIUS + 3.0, 2.6, 80),
  );
  const platformMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: floorTex.map,
      bumpMap: floorTex.bumpMap,
      bumpScale: 0.11,
      roughness: 0.84,
      metalness: 0.1,
    }),
  );
  const platform = new THREE.Mesh(platformGeo, platformMat);
  platform.position.y = -1.3;
  platform.receiveShadow = true;
  ctx.root.add(platform);

  const rimGeo = ctx.track(
    new THREE.TorusGeometry(ARENA_RADIUS + 0.55, 0.58, 10, 80),
  );
  const rim = new THREE.Mesh(rimGeo, obsidianMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.14;
  rim.receiveShadow = true;
  rim.castShadow = true;
  ctx.root.add(rim);

  // Jagged glossy obsidian teeth & ember-crested shards encircling the outer volcanic rim
  const rimShardGeo = ctx.track(new THREE.ConeGeometry(0.66, 2.4, 5));
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    const shard = new THREE.Mesh(
      rimShardGeo,
      i % 5 === 0 ? moltenGoldMat : i % 2 === 0 ? obsidianMat : basaltMat,
    );
    shard.position.set(
      Math.cos(a) * (ARENA_RADIUS + 1.18),
      0.58 + (i % 3) * 0.26,
      Math.sin(a) * (ARENA_RADIUS + 1.18),
    );
    shard.rotation.set((i % 2 === 0 ? 1 : -1) * 0.18, a, 0.24);
    shard.scale.set(0.85 + (i % 3) * 0.24, 0.8 + (i % 4) * 0.22, 0.85);
    ctx.root.add(shard);
  }

  // Concentric inlaid glowing molten-gold forge rings
  for (const [idx, r] of [19.0, 28.2, 37.0, ARENA_RADIUS - 1.0].entries()) {
    const ringGeo = ctx.track(new THREE.RingGeometry(r - 0.17, r + 0.17, 80));
    const ring = new THREE.Mesh(
      ringGeo,
      idx % 2 === 0 ? moltenGoldMat : moltenLavaMat,
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    ctx.root.add(ring);
  }

  // Central Inlaid Glowing Molten-Gold Forge-Compass Medallion Plaza
  const plazaGroup = new THREE.Group();
  const plazaRadius = 8.6;
  const plazaBaseGeo = ctx.track(new THREE.CircleGeometry(plazaRadius, 48));
  const plazaBaseMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x221920,
      roughness: 0.72,
      metalness: 0.18,
    }),
  );
  const plazaBase = new THREE.Mesh(plazaBaseGeo, plazaBaseMat);
  plazaBase.rotation.x = -Math.PI / 2;
  plazaBase.position.y = 0.015;
  plazaBase.receiveShadow = true;
  plazaGroup.add(plazaBase);

  const plazaCurbGeo = ctx.track(
    new THREE.TorusGeometry(plazaRadius, 0.18, 8, 48),
  );
  const plazaCurb = new THREE.Mesh(plazaCurbGeo, obsidianMat);
  plazaCurb.rotation.x = Math.PI / 2;
  plazaCurb.position.y = 0.05;
  plazaGroup.add(plazaCurb);

  const innerRingGeo = ctx.track(new THREE.RingGeometry(1.75, 2.25, 36));
  const innerRing = new THREE.Mesh(innerRingGeo, moltenGoldMat);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.028;
  plazaGroup.add(innerRing);

  const midFurnaceRingGeo = ctx.track(new THREE.RingGeometry(4.4, 4.86, 48));
  const midFurnaceRing = new THREE.Mesh(midFurnaceRingGeo, moltenLavaMat);
  midFurnaceRing.rotation.x = -Math.PI / 2;
  midFurnaceRing.position.y = 0.026;
  plazaGroup.add(midFurnaceRing);

  const outerRingGeo = ctx.track(new THREE.RingGeometry(6.9, 7.34, 48));
  const outerRing = new THREE.Mesh(outerRingGeo, moltenGoldMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.028;
  plazaGroup.add(outerRing);

  const forgeSpokeGeo = ctx.track(new THREE.PlaneGeometry(0.26, 15.2));
  for (let i = 0; i < 8; i++) {
    const spoke = new THREE.Mesh(
      forgeSpokeGeo,
      i % 2 === 0 ? moltenGoldMat : moltenLavaMat,
    );
    spoke.rotation.x = -Math.PI / 2;
    spoke.rotation.z = (i / 8) * Math.PI;
    spoke.position.y = 0.025;
    plazaGroup.add(spoke);
  }

  const anvilGlyphGeo = ctx.track(new THREE.CircleGeometry(0.35, 4));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const glyph = new THREE.Mesh(
      anvilGlyphGeo,
      i % 2 === 0 ? moltenGoldMat : moltenLavaMat,
    );
    glyph.rotation.x = -Math.PI / 2;
    glyph.rotation.z = a;
    glyph.position.set(Math.cos(a) * 7.88, 0.03, Math.sin(a) * 7.88);
    plazaGroup.add(glyph);
  }
  ctx.root.add(plazaGroup);

  // 2. Towering Jagged Obsidian Temple Archways with Molten Runic Inlays & Charred Banners
  const archPlinthGeo = ctx.track(new THREE.BoxGeometry(2.04, 0.58, 2.04));
  const archColGeo = ctx.track(new THREE.CylinderGeometry(0.74, 0.92, 4.3, 6));
  const archRuneBandGeo = ctx.track(
    new THREE.CylinderGeometry(0.86, 0.89, 0.24, 6),
  );
  const archCapGeo = ctx.track(new THREE.ConeGeometry(0.84, 1.45, 5));
  const archSpanGeo = ctx.track(new THREE.BoxGeometry(3.95, 0.84, 1.38));
  const archKeystoneGeo = ctx.track(new THREE.OctahedronGeometry(0.68, 0));
  const archHornGeo = ctx.track(new THREE.ConeGeometry(0.32, 1.55, 5));

  layout.archways.forEach((arch, idx) => {
    const group = new THREE.Group();
    group.position.set(arch.x, 0, arch.z);
    group.rotation.y = arch.rotationY;

    const halfSpan = arch.span * 0.5;
    for (const side of [-1, 1]) {
      const px = side * halfSpan;

      const plinth = new THREE.Mesh(archPlinthGeo, charredStoneMat);
      plinth.position.set(px, 0.29, 0);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);

      const col = new THREE.Mesh(archColGeo, obsidianMat);
      col.position.set(px, 2.72, 0);
      col.castShadow = true;
      col.receiveShadow = true;
      group.add(col);

      const lowerRune = new THREE.Mesh(archRuneBandGeo, moltenLavaMat);
      lowerRune.position.set(px, 1.65, 0);
      group.add(lowerRune);

      const upperRune = new THREE.Mesh(archRuneBandGeo, moltenGoldMat);
      upperRune.position.set(px, 4.15, 0);
      group.add(upperRune);

      const cap = new THREE.Mesh(archCapGeo, basaltMat);
      cap.position.set(px, 5.52, 0);
      cap.castShadow = true;
      group.add(cap);

      const banner = createFlutteringBanner(
        0.95,
        2.35,
        volcanicBannerMat,
        idx * 1.45 + side * 0.72,
        ctx,
      );
      banner.position.set(side * (halfSpan - 0.96), 3.45, 0.54);
      group.add(banner);
    }

    // Jagged twin-obsidian temple arch span meeting at a glowing molten keystone
    const leftSpan = new THREE.Mesh(archSpanGeo, obsidianMat);
    leftSpan.position.set(-halfSpan * 0.48, 5.38, 0);
    leftSpan.rotation.z = 0.24;
    leftSpan.castShadow = true;
    group.add(leftSpan);

    const rightSpan = new THREE.Mesh(archSpanGeo, obsidianMat);
    rightSpan.position.set(halfSpan * 0.48, 5.38, 0);
    rightSpan.rotation.z = -0.24;
    rightSpan.castShadow = true;
    group.add(rightSpan);

    const keystone = new THREE.Mesh(archKeystoneGeo, moltenLavaMat);
    keystone.position.set(0, 6.22, 0);
    group.add(keystone);

    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(archHornGeo, obsidianMat);
      horn.position.set(side * 1.05, 6.55, 0);
      horn.rotation.z = -side * 0.28;
      group.add(horn);
    }

    ctx.root.add(group);
  });

  // 3. Fractured Volcanic Basalt Walls with Glowing Orange Lava Seams (strictly inside layout.walls OBBs)
  const wallRubbleGeo = ctx.track(new THREE.DodecahedronGeometry(0.32, 0));
  const wallCragGeo = ctx.track(new THREE.ConeGeometry(1.0, 1.0, 5));
  for (const wall of layout.walls) {
    const group = new THREE.Group();
    group.position.set(wall.x, 0, wall.z);
    group.rotation.y = wall.rotationY;

    const w = (wall.halfWidth - 0.16) * 2;
    const d = (wall.halfDepth - 0.24) * 2;

    const lowerGeo = ctx.track(new THREE.BoxGeometry(w, 1.36, d));
    const lower = new THREE.Mesh(lowerGeo, basaltMat);
    lower.position.y = 0.68;
    lower.castShadow = true;
    lower.receiveShadow = true;
    group.add(lower);

    // Blazing glowing orange lava seam cracking horizontally strictly within OBB
    const seamGeo = ctx.track(new THREE.BoxGeometry(w * 0.96, 0.24, d + 0.08));
    const seam = new THREE.Mesh(seamGeo, moltenLavaMat);
    seam.position.y = 1.24;
    group.add(seam);

    // Jagged fractured obsidian ridge crags rising cleanly within footprint
    const cragCount = 4;
    for (let k = 0; k < cragCount; k++) {
      const px = ((k + 0.5) / cragCount - 0.5) * (w * 0.84);
      const cragH = 1.15 + ((k * 5) % 3) * 0.52;
      const crag = new THREE.Mesh(
        wallCragGeo,
        k % 2 === 0 ? obsidianMat : charredStoneMat,
      );
      crag.scale.set(d * 0.44, cragH, d * 0.44);
      crag.position.set(px, 1.4 + cragH * 0.44, 0);
      crag.rotation.z = (k % 2 === 0 ? 1 : -1) * 0.1;
      crag.castShadow = true;
      group.add(crag);
    }

    const r1 = new THREE.Mesh(wallRubbleGeo, obsidianMat);
    r1.position.set(w * 0.28, 0.2, d * 0.32);
    r1.scale.set(0.95, 0.62, 0.68);
    group.add(r1);

    const r2 = new THREE.Mesh(wallRubbleGeo, charredStoneMat);
    r2.position.set(-w * 0.3, 0.18, -d * 0.32);
    r2.scale.set(0.85, 0.56, 0.68);
    group.add(r2);

    ctx.root.add(group);
  }

  // 4. Molten Bronze-Iron Crucible Braziers Burning Fierce Crimson-Orange Volcanic Fire (layout.torches)
  const standGeo = ctx.track(new THREE.CylinderGeometry(0.36, 0.54, 0.98, 6));
  const bowlGeo = ctx.track(new THREE.CylinderGeometry(0.62, 0.36, 0.42, 8));
  const bowlRimGeo = ctx.track(new THREE.TorusGeometry(0.56, 0.06, 6, 12));
  const emberGeo = ctx.track(new THREE.CylinderGeometry(0.48, 0.48, 0.14, 8));
  const outerFlameGeo = ctx.track(new THREE.ConeGeometry(0.36, 1.08, 6));
  const innerFlameGeo = ctx.track(new THREE.ConeGeometry(0.18, 0.68, 5));
  const groundPoolGeo = ctx.track(new THREE.CircleGeometry(4.0, 24));

  const outerFlameMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xff4e1f,
      transparent: true,
      opacity: 0.94,
    }),
  );
  const innerFlameMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xfff2a8,
      transparent: true,
      opacity: 0.98,
    }),
  );
  const crucibleHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0xff6e28,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  layout.torches.forEach((pos, idx) => {
    const group = new THREE.Group();
    group.position.set(pos.x, 0, pos.z);

    const stand = new THREE.Mesh(standGeo, forgeIronMat);
    stand.position.y = 0.49;
    stand.castShadow = true;
    stand.receiveShadow = true;
    group.add(stand);

    const bowl = new THREE.Mesh(bowlGeo, forgeIronMat);
    bowl.position.y = 1.14;
    bowl.castShadow = true;
    group.add(bowl);

    const moltenCollar = new THREE.Mesh(bowlRimGeo, moltenGoldMat);
    moltenCollar.rotation.x = Math.PI / 2;
    moltenCollar.position.y = 1.34;
    group.add(moltenCollar);

    const ember = new THREE.Mesh(emberGeo, moltenLavaMat);
    ember.position.y = 1.32;
    group.add(ember);

    const outerFlame = new THREE.Mesh(outerFlameGeo, outerFlameMat);
    outerFlame.position.y = 1.84;
    group.add(outerFlame);

    const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat);
    innerFlame.position.y = 1.68;
    group.add(innerFlame);

    const halo = new THREE.Sprite(crucibleHaloMat);
    halo.position.y = 1.88;
    halo.scale.set(2.9, 2.9, 1);
    group.add(halo);

    const groundPoolMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: ctx.glowTex,
        color: 0xff5c22,
        transparent: true,
        opacity: 0.34,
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
      phase: idx * 1.48,
    });
  });

  // 5. Glowing Bubbling Magma Forge Conduit Ringed by Charred Basalt Rocks & Rising Spark Puffs
  const vent = layout.hazardZone;
  const ventGroup = new THREE.Group();
  ventGroup.position.set(vent.x, 0, vent.z);

  const magmaDiscGeo = ctx.track(
    new THREE.CircleGeometry(vent.radius - 0.2, 44),
  );
  const magmaDiscMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: magmaPoolTex,
      color: 0xffb85c,
      emissive: 0xff5414,
      emissiveIntensity: 0.92,
      roughness: 0.24,
      metalness: 0.08,
    }),
  );
  const magmaDiscMesh = new THREE.Mesh(magmaDiscGeo, magmaDiscMat);
  magmaDiscMesh.rotation.x = -Math.PI / 2;
  magmaDiscMesh.position.y = 0.036;
  ventGroup.add(magmaDiscMesh);

  const ventRimGlowGeo = ctx.track(
    new THREE.RingGeometry(vent.radius - 0.58, vent.radius - 0.16, 44),
  );
  const ventRimGlowMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xff9d42,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const ventRimGlow = new THREE.Mesh(ventRimGlowGeo, ventRimGlowMat);
  ventRimGlow.rotation.x = -Math.PI / 2;
  ventRimGlow.position.y = 0.044;
  ventGroup.add(ventRimGlow);

  // Charred jagged basalt stones ringing the Magma Forge Conduit
  const ventRockGeo = ctx.track(new THREE.DodecahedronGeometry(0.5, 1));
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + (i % 2) * 0.08;
    const rx = Math.cos(a) * (vent.radius - 0.04);
    const rz = Math.sin(a) * (vent.radius - 0.04);
    const rock = new THREE.Mesh(
      ventRockGeo,
      i % 2 === 0 ? obsidianMat : charredStoneMat,
    );
    rock.position.set(rx, 0.15, rz);
    rock.scale.set(
      0.95 + (i % 3) * 0.26,
      0.54,
      0.82 + ((i + 1) % 3) * 0.22,
    );
    rock.rotation.y = a;
    rock.receiveShadow = true;
    ventGroup.add(rock);
  }

  // 5 animated bubbling magma blisters swelling & bursting across the glowing forge surface
  const blisterGeo = ctx.track(
    new THREE.SphereGeometry(0.52, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
  );
  const blisters: Array<{ mesh: THREE.Mesh; phase: number; maxScale: number }> =
    [];
  for (const [idx, bPos] of [
    { x: -1.6, z: -1.1, s: 1.05 },
    { x: 1.8, z: -0.7, s: 0.9 },
    { x: -0.4, z: 2.0, s: 1.15 },
    { x: 1.1, z: 1.5, s: 0.85 },
    { x: -0.2, z: -0.3, s: 1.25 },
  ].entries()) {
    const blister = new THREE.Mesh(blisterGeo, moltenLavaMat);
    blister.position.set(bPos.x, 0.04, bPos.z);
    ventGroup.add(blister);
    blisters.push({ mesh: blister, phase: idx * 0.21, maxScale: bPos.s });
  }

  // 16 continuously rising fiery spark puffs above the Magma Forge Conduit
  const ventSparkPuffs: Array<{
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    baseX: number;
    baseZ: number;
    speed: number;
    phase: number;
  }> = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + i * 0.45;
    const r = (0.18 + (i % 4) * 0.2) * (vent.radius - 0.95);
    const mat = ctx.track(
      new THREE.SpriteMaterial({
        map: ctx.glowTex,
        color: i % 2 === 0 ? 0xff9238 : 0xffdf7a,
        transparent: true,
        opacity: 0.64,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const sprite = new THREE.Sprite(mat);
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;
    sprite.position.set(bx, 0.5, bz);
    ventGroup.add(sprite);
    ventSparkPuffs.push({
      sprite,
      mat,
      baseX: bx,
      baseZ: bz,
      speed: 0.44 + (i % 3) * 0.14,
      phase: i / 16,
    });
  }
  ctx.root.add(ventGroup);

  // 6. Jagged Glowing-Vein Obsidian Spires at layout.props (footprint <= 0.65u inside colliders)
  const spireMainGeo = ctx.track(new THREE.ConeGeometry(0.6, 1.0, 5));
  const spireVeinRingGeo = ctx.track(new THREE.TorusGeometry(0.46, 0.075, 6, 10));
  const spireBaseGlowGeo = ctx.track(new THREE.RingGeometry(0.45, 0.72, 16));

  for (const p of layout.props) {
    const spire = new THREE.Group();
    spire.position.set(p.x, 0, p.z);

    const main = new THREE.Mesh(spireMainGeo, obsidianMat);
    main.scale.set(1.0, p.height, 1.0);
    main.position.y = p.height * 0.48;
    main.rotation.z = p.lean * 0.52;
    main.castShadow = true;
    main.receiveShadow = true;
    spire.add(main);

    const veinCollar = new THREE.Mesh(spireVeinRingGeo, moltenLavaMat);
    veinCollar.rotation.x = Math.PI / 2;
    veinCollar.position.y = p.height * 0.28;
    spire.add(veinCollar);

    const upperVein = new THREE.Mesh(spireVeinRingGeo, moltenGoldMat);
    upperVein.rotation.x = Math.PI / 2;
    upperVein.scale.setScalar(0.64);
    upperVein.position.y = p.height * 0.54;
    spire.add(upperVein);

    // 2 jagged flanking obsidian shards tucked tightly within radius 0.62
    const shardA = new THREE.Mesh(spireMainGeo, basaltMat);
    shardA.scale.set(0.52, p.height * 0.56, 0.52);
    shardA.position.set(0.28, p.height * 0.25, 0.2);
    shardA.rotation.set(0.16, 0.7, -0.22);
    shardA.castShadow = true;
    spire.add(shardA);

    const shardB = new THREE.Mesh(spireMainGeo, moltenGoldMat);
    shardB.scale.set(0.36, p.height * 0.36, 0.36);
    shardB.position.set(-0.26, p.height * 0.16, -0.18);
    shardB.rotation.set(-0.18, 1.5, 0.24);
    spire.add(shardB);

    const baseGlow = new THREE.Mesh(spireBaseGlowGeo, moltenLavaMat);
    baseGlow.rotation.x = -Math.PI / 2;
    baseGlow.position.y = 0.028;
    spire.add(baseGlow);

    ctx.root.add(spire);
  }

  // 7. 8 Carved Obsidian Rim Portals with Blazing Molten-Gold & Crimson Swirling Vortices
  const vortexTex = getArcaneVortexTexture();
  const runeTex = getRuneCircleTexture();

  const gatePlinthGeo = ctx.track(new THREE.BoxGeometry(1.14, 0.52, 1.14));
  const gatePillarGeo = ctx.track(new THREE.CylinderGeometry(0.4, 0.58, 3.6, 6));
  const gateTipGeo = ctx.track(new THREE.ConeGeometry(0.44, 1.08, 5));
  const gateArchGeo = ctx.track(
    new THREE.TorusGeometry(1.65, 0.3, 6, 18, Math.PI),
  );
  const gateVortexGeo = ctx.track(new THREE.CircleGeometry(1.52, 28));
  const gateRuneGeo = ctx.track(new THREE.PlaneGeometry(4.4, 4.4));
  const gateCrystalGeo = ctx.track(new THREE.OctahedronGeometry(0.46, 0));
  const miniBrazierGeo = ctx.track(
    new THREE.CylinderGeometry(0.28, 0.18, 0.52, 6),
  );
  const miniFlameGeo = ctx.track(new THREE.ConeGeometry(0.18, 0.48, 5));
  const miniFlameMat = ctx.track(
    new THREE.MeshBasicMaterial({ color: 0xff6224 }),
  );
  const gateHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0xff8232,
      transparent: true,
      opacity: 0.74,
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
      const plinth = new THREE.Mesh(gatePlinthGeo, charredStoneMat);
      plinth.position.set(side * 1.65, 0.26, 0);
      plinth.castShadow = true;
      group.add(plinth);

      const pillar = new THREE.Mesh(gatePillarGeo, obsidianMat);
      pillar.position.set(side * 1.65, 2.28, 0);
      pillar.castShadow = true;
      group.add(pillar);

      const tip = new THREE.Mesh(gateTipGeo, moltenGoldMat);
      tip.position.set(side * 1.65, 4.54, 0);
      group.add(tip);

      const brazier = new THREE.Mesh(miniBrazierGeo, forgeIronMat);
      brazier.position.set(side * 2.35, 0.26, 0.45);
      const flame = new THREE.Mesh(miniFlameGeo, miniFlameMat);
      flame.position.set(side * 2.35, 0.7, 0.45);
      group.add(brazier, flame);
    }

    const arch = new THREE.Mesh(gateArchGeo, basaltMat);
    arch.position.set(0, 2.74, 0);
    arch.castShadow = true;
    group.add(arch);

    if (idx % 2 === 0) {
      const banner = createFlutteringBanner(
        0.66,
        1.68,
        volcanicBannerMat,
        idx * 1.05,
        ctx,
      );
      banner.position.set(2.16, 2.62, 0.34);
      group.add(banner);
    }

    const vortexMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: vortexTex,
        color: 0xff7a2e,
        transparent: true,
        opacity: 0.54,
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
        color: 0xffd27a,
        emissive: atmosphere.portalColor,
        emissiveIntensity: 0.52,
        roughness: 0.2,
        metalness: 0.26,
      }),
    );
    const crystal = new THREE.Mesh(gateCrystalGeo, crystalMat);
    crystal.position.set(0, 4.86, 0);
    group.add(crystal);

    const halo = new THREE.Sprite(gateHaloMat);
    halo.position.set(0, 4.86, 0);
    halo.scale.set(1.48, 1.48, 1);
    group.add(halo);

    const runePadMat = ctx.track(
      new THREE.MeshBasicMaterial({
        map: runeTex,
        color: 0xff6e28,
        transparent: true,
        opacity: 0.34,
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

  // 8. Exterior Volcanic Caldera Vista: Magma Basin, Colossal Erupting Volcano, 4 Lava-Falls & Obsidian Monoliths
  // 4 dramatic cliff lava-falls framing the WNW, NW, NE, and ENE skyline flanking the Colossal Volcano
  const lavaFallIndices = new Set<number>([9, 10, 14, 15]);
  const lavaCatchPools = Array.from(lavaFallIndices).map((idx) => {
    const a = (idx / 16) * Math.PI * 2;
    return { x: Math.cos(a) * 72.8, z: Math.sin(a) * 72.8 };
  });

  const terrainGeo = ctx.track(new THREE.PlaneGeometry(420, 420, 96, 96));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const dist = Math.hypot(x, z);
    if (dist <= ARENA_RADIUS + 3.2) {
      posAttr.setY(i, -2.65);
    } else {
      const blend = Math.min(1, (dist - (ARENA_RADIUS + 3.2)) / 24);
      const ridge1 = Math.sin(x * 0.042 - z * 0.036) * 4.6;
      const ridge2 = Math.cos(x * 0.032 + z * 0.048) * 3.8;
      const calderaRim = Math.min(24, Math.max(0, (dist - 62) * 0.22));
      const jaggedSpur =
        dist > 78
          ? Math.max(0, Math.sin(Math.atan2(z, x) * 8.0) * 6.5) *
            Math.min(1, (dist - 78) / 36)
          : 0;
      let y = -2.4 + blend * (ridge1 + ridge2 + calderaRim + jaggedSpur + 2.2);

      // Carve recessed magma catch basins beneath the 4 lava-falls so pools glow cleanly
      for (const lp of lavaCatchPools) {
        const dPool = Math.hypot(x - lp.x, z - lp.z);
        if (dPool < 14) {
          const carve = Math.cos((dPool / 14) * Math.PI * 0.5);
          y = y * (1 - carve) + -2.2 * carve;
        }
      }
      posAttr.setY(i, y);
    }
  }
  terrainGeo.computeVertexNormals();

  const volcanicTerrainMat = ctx.track(createVolcanicTerrainMaterial());
  (volcanicTerrainMat.uniforms.uFogColor.value as THREE.Color).setHex(
    atmosphere.fogColor,
  );
  volcanicTerrainMat.uniforms.uFogNear.value = atmosphere.fogNear;
  volcanicTerrainMat.uniforms.uFogFar.value = atmosphere.fogFar;
  ctx.root.add(new THREE.Mesh(terrainGeo, volcanicTerrainMat));

  // Rugged Caldera Cliff Ring with 4 Animated Glowing Lava-Falls & Magma Catch Pools
  const calderaCliffMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x2a1f26,
      roughness: 0.92,
      flatShading: true,
    }),
  );
  const lavaFallMainMat = ctx.track(
    new THREE.MeshBasicMaterial({
      map: lavaFlowTex,
      color: 0xffb85c,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const lavaFallCoreMat = ctx.track(
    new THREE.MeshBasicMaterial({
      map: lavaFlowTex,
      color: 0xffdf7a,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const lavaFallGeo = ctx.track(new THREE.PlaneGeometry(5.2, 21.0, 2, 6));
  const catchPoolGeo = ctx.track(new THREE.CircleGeometry(7.4, 28));
  const catchPoolMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: magmaPoolTex,
      color: 0xffb44c,
      emissive: 0xff4c12,
      emissiveIntensity: 0.95,
      roughness: 0.22,
    }),
  );
  const catchRingGeo = ctx.track(new THREE.RingGeometry(3.0, 5.8, 28));

  const lavaSplashRings: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    phase: number;
  }> = [];
  const lavaVaporPuffs: Array<{
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    baseX: number;
    baseY: number;
    baseZ: number;
    phase: number;
  }> = [];

  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    // Keep northern corridor open so the Colossal Erupting Volcano Cone dominates the horizon
    if (Math.sin(angle) < -0.82) continue;

    const isLavaCliff = lavaFallIndices.has(i);
    const dist = isLavaCliff ? 84 : 88 + (i % 3) * 8;
    const height = isLavaCliff ? 23 : 15 + (i % 4) * 4.5;
    const width = isLavaCliff ? 28 : 24 + (i % 2) * 6;

    const cliffGroup = new THREE.Group();
    cliffGroup.position.set(
      Math.cos(angle) * dist,
      -1.2,
      Math.sin(angle) * dist,
    );
    cliffGroup.lookAt(0, -1.2, 0);

    const lowerGeo = ctx.track(new THREE.BoxGeometry(width, height * 0.65, 14));
    const lowerTier = new THREE.Mesh(lowerGeo, calderaCliffMat);
    lowerTier.position.y = height * 0.32;

    const upperGeo = ctx.track(
      new THREE.BoxGeometry(width * 0.78, height * 0.46, 10),
    );
    const upperTier = new THREE.Mesh(upperGeo, basaltMat);
    upperTier.position.set((i % 2 === 0 ? 1 : -1) * 1.4, height * 0.78, -1.6);
    cliffGroup.add(lowerTier, upperTier);

    if (isLavaCliff) {
      // Animated downward-pouring glowing lava-fall sheet + incandescent core veil
      const fallMain = new THREE.Mesh(lavaFallGeo, lavaFallMainMat);
      fallMain.position.set(0, height * 0.48, 7.6);
      fallMain.rotation.x = -0.14;
      cliffGroup.add(fallMain);

      const fallCore = new THREE.Mesh(lavaFallGeo, lavaFallCoreMat);
      fallCore.position.set(0, height * 0.48, 8.05);
      fallCore.rotation.x = -0.14;
      fallCore.scale.set(0.84, 1.0, 1.0);
      cliffGroup.add(fallCore);

      // Glowing magma catch pool & pulsing molten ripple ring at cliff base
      const catchPool = new THREE.Mesh(catchPoolGeo, catchPoolMat);
      catchPool.rotation.x = -Math.PI / 2;
      catchPool.position.set(0, 0.38, 11.2);
      cliffGroup.add(catchPool);

      const splashMat = ctx.track(
        new THREE.MeshBasicMaterial({
          color: 0xffc858,
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const splashRing = new THREE.Mesh(catchRingGeo, splashMat);
      splashRing.rotation.x = -Math.PI / 2;
      splashRing.position.set(0, 0.48, 11.2);
      cliffGroup.add(splashRing);
      lavaSplashRings.push({
        mesh: splashRing,
        mat: splashMat,
        phase: i * 0.27,
      });

      // Rising fiery ember-heat clouds billowing from the magma plunge pool
      for (let m = 0; m < 4; m++) {
        const puffMat = ctx.track(
          new THREE.SpriteMaterial({
            map: ctx.glowTex,
            color: m % 2 === 0 ? 0xff7828 : 0xffc862,
            transparent: true,
            opacity: 0.48,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        const puff = new THREE.Sprite(puffMat);
        const bx = (m - 1.5) * 1.85;
        const by = 1.6;
        const bz = 10.6 + (m % 2) * 1.4;
        puff.position.set(bx, by, bz);
        cliffGroup.add(puff);
        lavaVaporPuffs.push({
          sprite: puff,
          mat: puffMat,
          baseX: bx,
          baseY: by,
          baseZ: bz,
          phase: m / 4 + i * 0.17,
        });
      }
    }

    ctx.root.add(cliffGroup);
  }

  // Colossal Erupting Volcano Caldera Cone Looming on the Northern Skyline
  const volcanoGroup = new THREE.Group();
  volcanoGroup.position.set(0, -1.5, -138);

  const volcanoBodyGeo = ctx.track(new THREE.CylinderGeometry(20, 68, 56, 10));
  const volcanoBody = new THREE.Mesh(volcanoBodyGeo, calderaCliffMat);
  volcanoBody.position.y = 28;
  volcanoGroup.add(volcanoBody);

  const craterWallGeo = ctx.track(
    new THREE.CylinderGeometry(23.5, 20.5, 10.5, 10, 1, true),
  );
  const craterWallMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x22171d,
      roughness: 0.9,
      side: THREE.DoubleSide,
      flatShading: true,
    }),
  );
  const craterWall = new THREE.Mesh(craterWallGeo, craterWallMat);
  craterWall.position.y = 58.5;
  volcanoGroup.add(craterWall);

  // Jagged caldera rim teeth crowning the erupting summit
  const craterToothGeo = ctx.track(new THREE.ConeGeometry(5.2, 13.5, 5));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const tooth = new THREE.Mesh(craterToothGeo, obsidianMat);
    tooth.position.set(Math.cos(a) * 21.8, 62.0 + (i % 3) * 2.4, Math.sin(a) * 21.8);
    tooth.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.14;
    volcanoGroup.add(tooth);
  }

  // Blazing incandescent magma crater lake + pulsing eruption glow halo
  const craterLavaGeo = ctx.track(new THREE.CircleGeometry(20.5, 24));
  const craterLavaMat = ctx.track(
    new THREE.MeshBasicMaterial({
      map: magmaPoolTex,
      color: 0xffd268,
    }),
  );
  const craterLava = new THREE.Mesh(craterLavaGeo, craterLavaMat);
  craterLava.rotation.x = -Math.PI / 2;
  craterLava.position.y = 56.5;
  volcanoGroup.add(craterLava);

  const volcanoHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: ctx.glowTex,
      color: 0xff6e24,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const volcanoHalo = new THREE.Sprite(volcanoHaloMat);
  volcanoHalo.position.set(0, 62, 6);
  volcanoHalo.scale.set(76, 56, 1);
  volcanoGroup.add(volcanoHalo);

  // 3 glowing molten lava rivers streaking down the front flanks of the Volcano cone
  const slopeRiverGeo = ctx.track(new THREE.PlaneGeometry(4.6, 62, 2, 6));
  for (const ang of [-0.34, 0.0, 0.36]) {
    const river = new THREE.Mesh(slopeRiverGeo, lavaFallMainMat);
    const midR = 44.2;
    river.position.set(Math.sin(ang) * midR, 29, Math.cos(ang) * midR);
    river.rotation.order = 'YXZ';
    river.rotation.y = ang;
    river.rotation.x = -0.71;
    volcanoGroup.add(river);
  }

  // 18 continuously rising volcanic ash plume & ember-lit smoke clouds billowing from the crater
  const ashPlumes: Array<{
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    baseX: number;
    baseZ: number;
    speed: number;
    phase: number;
    isEmberLit: boolean;
  }> = [];
  for (let i = 0; i < 18; i++) {
    const isEmberLit = i % 3 === 0;
    const mat = ctx.track(
      new THREE.SpriteMaterial({
        map: ctx.glowTex,
        color: isEmberLit ? 0xff7832 : 0x3b2628,
        transparent: true,
        opacity: isEmberLit ? 0.56 : 0.44,
        blending: isEmberLit ? THREE.AdditiveBlending : THREE.NormalBlending,
        depthWrite: false,
      }),
    );
    const sprite = new THREE.Sprite(mat);
    const bx = ((i % 5) - 2) * 4.5;
    const bz = ((i % 3) - 1) * 3.8;
    sprite.position.set(bx, 58, bz);
    volcanoGroup.add(sprite);
    ashPlumes.push({
      sprite,
      mat,
      baseX: bx,
      baseZ: bz,
      speed: 0.14 + (i % 4) * 0.035,
      phase: i / 18,
      isEmberLit,
    });
  }
  ctx.root.add(volcanoGroup);

  // Exterior Obsidian Monolith Ring & Charred Volcanic Foothill Boulders
  const monolithGeo = ctx.track(new THREE.ConeGeometry(1.9, 13.5, 5));
  const monolithGlowGeo = ctx.track(new THREE.RingGeometry(1.6, 2.8, 16));
  const outerBoulderGeo = ctx.track(new THREE.DodecahedronGeometry(1.75, 0));

  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + 0.12;
    const dist = ARENA_RADIUS + 7.2 + (i % 4) * 4.2;
    const bx = Math.cos(a) * dist;
    const bz = Math.sin(a) * dist;

    const boulder = new THREE.Mesh(
      outerBoulderGeo,
      i % 2 === 0 ? obsidianMat : charredStoneMat,
    );
    boulder.position.set(bx, -0.5 + (i % 3) * 0.4, bz);
    boulder.scale.set(1.2, 0.8 + (i % 2) * 0.45, 1.1);
    boulder.rotation.set(i * 0.35, a, i * 0.25);
    ctx.root.add(boulder);

    if (i % 2 === 0) {
      const mGroup = new THREE.Group();
      const md = dist + 3.6;
      mGroup.position.set(Math.cos(a + 0.06) * md, -1.2, Math.sin(a + 0.06) * md);
      mGroup.rotation.y = a;

      const spire = new THREE.Mesh(monolithGeo, obsidianMat);
      const hScale = 0.85 + (i % 3) * 0.32;
      spire.scale.set(1.0, hScale, 1.0);
      spire.position.y = 6.2 * hScale;
      spire.rotation.z = (i % 4 === 0 ? 1 : -1) * 0.1;
      mGroup.add(spire);

      const baseRing = new THREE.Mesh(monolithGlowGeo, moltenLavaMat);
      baseRing.rotation.x = -Math.PI / 2;
      baseRing.position.y = 0.45;
      mGroup.add(baseRing);

      ctx.root.add(mGroup);
    }
  }

  // Circling Fiery Ash-Hawks / Phoenix Silhouettes soaring above the caldera
  addCirclingBirds(6, 0x241016, 0xff6e2b, 1.54, 17.0, ctx);

  // 260 Rising Glowing Volcanic Ash & Ember Particles (150 bright embers + 110 glowing ash cinders)
  const emberCount = 150;
  const emberPos = new Float32Array(emberCount * 3);
  for (let i = 0; i < emberCount; i++) {
    const r = Math.sqrt(Math.random()) * (ARENA_RADIUS + 14);
    const a = Math.random() * Math.PI * 2;
    emberPos[i * 3] = Math.cos(a) * r;
    emberPos[i * 3 + 1] = 0.35 + Math.random() * 13.5;
    emberPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const emberPointsGeo = ctx.track(new THREE.BufferGeometry());
  emberPointsGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const emberPointsMat = ctx.track(
    new THREE.PointsMaterial({
      color: 0xff8b38,
      size: 0.34,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const emberPoints = new THREE.Points(emberPointsGeo, emberPointsMat);
  ctx.root.add(emberPoints);

  const ashCount = 110;
  const ashPos = new Float32Array(ashCount * 3);
  for (let i = 0; i < ashCount; i++) {
    const r = Math.sqrt(Math.random()) * (ARENA_RADIUS + 16);
    const a = Math.random() * Math.PI * 2;
    ashPos[i * 3] = Math.cos(a) * r;
    ashPos[i * 3 + 1] = 0.4 + Math.random() * 14.5;
    ashPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const ashPointsGeo = ctx.track(new THREE.BufferGeometry());
  ashPointsGeo.setAttribute('position', new THREE.BufferAttribute(ashPos, 3));
  const ashPointsMat = ctx.track(
    new THREE.PointsMaterial({
      color: 0xffc67a,
      size: 0.24,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const ashPoints = new THREE.Points(ashPointsGeo, ashPointsMat);
  ctx.root.add(ashPoints);

  // Per-frame Volcanic Eruption updater
  ctx.customUpdaters.push((dt, animTime) => {
    volcanicTerrainMat.uniforms.uTime.value = animTime;
    lavaFlowTex.offset.y += dt * 0.72;

    magmaDiscMesh.rotation.z += dt * 0.08;
    magmaDiscMat.emissiveIntensity = 0.85 + Math.sin(animTime * 2.6) * 0.16;
    ventRimGlow.scale.setScalar(1 + Math.sin(animTime * 2.3) * 0.025);

    for (const b of blisters) {
      const cycle = (animTime * 0.55 + b.phase) % 1;
      const swell = Math.sin(cycle * Math.PI);
      const sc = 0.22 + swell * b.maxScale;
      b.mesh.scale.set(sc, sc * 0.72, sc);
    }

    for (const puff of ventSparkPuffs) {
      const cycle = (animTime * puff.speed + puff.phase) % 1;
      puff.sprite.position.set(
        puff.baseX + Math.sin(animTime * 1.9 + puff.phase * 14) * 0.55,
        0.28 + cycle * 4.8,
        puff.baseZ + Math.cos(animTime * 1.5 + puff.phase * 11) * 0.45,
      );
      const scale = 0.75 + (1 - cycle * 0.5) * 1.35;
      puff.sprite.scale.set(scale, scale, 1);
      puff.mat.opacity = Math.sin(cycle * Math.PI) * 0.68;
    }

    for (const sr of lavaSplashRings) {
      const cycle = (animTime * 0.55 + sr.phase) % 1;
      sr.mesh.scale.setScalar(0.65 + cycle * 0.92);
      sr.mat.opacity = Math.sin(cycle * Math.PI) * 0.62;
    }

    for (const puff of lavaVaporPuffs) {
      const cycle = (animTime * 0.42 + puff.phase) % 1;
      puff.sprite.position.set(
        puff.baseX + Math.sin(animTime * 1.4 + puff.phase * 10) * 0.75,
        puff.baseY + cycle * 5.2,
        puff.baseZ + Math.cos(animTime * 1.2 + puff.phase * 8) * 0.55,
      );
      const scale = 2.6 + cycle * 4.4;
      puff.sprite.scale.set(scale, scale, 1);
      puff.mat.opacity = Math.sin(cycle * Math.PI) * 0.5;
    }

    const craterPulse = 1 + Math.sin(animTime * 2.1) * 0.08;
    volcanoHalo.scale.set(76 * craterPulse, 56 * craterPulse, 1);
    craterLava.rotation.z -= dt * 0.06;

    for (const ap of ashPlumes) {
      const cycle = (animTime * ap.speed + ap.phase) % 1;
      ap.sprite.position.set(
        ap.baseX + cycle * 14.0 + Math.sin(animTime * 0.7 + ap.phase * 12) * 3.5,
        58.0 + cycle * 44.0,
        ap.baseZ + Math.cos(animTime * 0.6 + ap.phase * 9) * 2.8,
      );
      const scale = 18.0 + cycle * 34.0;
      ap.sprite.scale.set(scale, scale * 0.78, 1);
      const fade = Math.sin(cycle * Math.PI);
      ap.mat.opacity = fade * (ap.isEmberLit ? 0.52 : 0.42);
    }

    const ePos = emberPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < ePos.count; i++) {
      let y = ePos.getY(i) + dt * (1.25 + (i % 5) * 0.32);
      let x = ePos.getX(i) + dt * (0.95 + Math.sin(animTime * 1.4 + i) * 0.45);
      if (y > 14.2) y = 0.3;
      if (x > ARENA_RADIUS + 14) x = -(ARENA_RADIUS + 14);
      ePos.setXY(i, x, y);
    }
    ePos.needsUpdate = true;

    const aPos = ashPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < aPos.count; i++) {
      let y = aPos.getY(i) + dt * (0.65 + (i % 4) * 0.18);
      let x = aPos.getX(i) + dt * (1.35 + Math.cos(animTime * 0.9 + i) * 0.35);
      if (y > 15.0) y = 0.35;
      if (x > ARENA_RADIUS + 16) x = -(ARENA_RADIUS + 16);
      aPos.setXY(i, x, y);
    }
    aPos.needsUpdate = true;
  });
}


