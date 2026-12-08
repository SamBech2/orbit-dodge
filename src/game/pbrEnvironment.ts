import * as THREE from 'three';
import type { BiomeBuildContext } from './biomeSceneBuilders';
import type { BiomeConfig } from './biomes/types';
import { ARENA_RADIUS } from './constants';
import { getGlowSpriteTexture } from './textures';
import type { TerrainMode } from './types';

// ============================================================================
// 1. Vibrant Nintendo / Zelda-Style HDR Environment Map (PMREM IBL)
// ============================================================================

/**
 * Generates a vibrant, per-biome procedural HDR sky-and-sunlight cubemap via
 * Three.js PMREMGenerator so every MeshStandardMaterial across heroes, enemies,
 * weapons, and stone/ice/water props receives authentic sky-bounce reflections,
 * crisp metallic specular glints, and luminous shadows.
 */
export function generateBiomeEnvironmentMap(
  renderer: THREE.WebGLRenderer,
  config: BiomeConfig,
): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const atm = config.atmosphere;

  // Sky dome gradient with luminous Nintendo/Zelda sky-bounce & horizon glow
  const skyGeo = new THREE.SphereGeometry(40, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uZenith: { value: new THREE.Color(atm.skyZenith).multiplyScalar(1.35) },
      uMid: { value: new THREE.Color(atm.skyMid).multiplyScalar(1.3) },
      uHorizon: { value: new THREE.Color(atm.skyHorizon).multiplyScalar(1.45) },
      uGround: { value: new THREE.Color(atm.hemiGround).multiplyScalar(1.15) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 col;
        if (y >= 0.0) {
          col = mix(uHorizon, uMid, smoothstep(0.0, 0.32, y));
          col = mix(col, uZenith, smoothstep(0.28, 0.85, y));
        } else {
          col = mix(uHorizon * 0.85, uGround, smoothstep(0.0, -0.65, y));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  // High-intensity HDR sunlit key disc for crisp PBR metallic & crystal highlights
  const sunGeo = new THREE.SphereGeometry(5.5, 16, 12);
  const sunColor = new THREE.Color(atm.dirColor).multiplyScalar(3.6);
  const sunMat = new THREE.MeshBasicMaterial({ color: sunColor });
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.position.set(22, 24, -18);
  envScene.add(sunMesh);

  // Soft cool-vibrant opposite rim sky-card so shadows stay luminous & painterly
  const rimGeo = new THREE.PlaneGeometry(24, 16);
  const rimColor = new THREE.Color(atm.rimColor).multiplyScalar(1.85);
  const rimMat = new THREE.MeshBasicMaterial({
    color: rimColor,
    side: THREE.DoubleSide,
  });
  const rimCard = new THREE.Mesh(rimGeo, rimMat);
  rimCard.position.set(-22, 12, 22);
  rimCard.lookAt(0, 0, 0);
  envScene.add(rimCard);

  // Warm zenith overhead bounce panel for soft Zelda top-down character readability
  const topGeo = new THREE.PlaneGeometry(28, 28);
  const topColor = new THREE.Color(atm.hemiSky).multiplyScalar(1.4);
  const topMat = new THREE.MeshBasicMaterial({
    color: topColor,
    side: THREE.DoubleSide,
  });
  const topCard = new THREE.Mesh(topGeo, topMat);
  topCard.position.set(0, 28, 0);
  topCard.rotation.x = Math.PI / 2;
  envScene.add(topCard);

  const envRT = pmrem.fromScene(envScene, 0.035);

  // Clean up temporary baking geometry/materials & PMREM generator
  skyGeo.dispose();
  skyMat.dispose();
  sunGeo.dispose();
  sunMat.dispose();
  rimGeo.dispose();
  rimMat.dispose();
  topGeo.dispose();
  topMat.dispose();
  pmrem.dispose();

  return envRT;
}

// ============================================================================
// 2. Deterministic Value/fBM Noise & Sobel Normal Map Generator
// ============================================================================

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x: number, y: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise2D(x * freq, y * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return val;
}

function hash3(x: number, y: number, z: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

function valueNoise3D(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;
  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;
  return nxy0 + (nxy1 - nxy0) * uz;
}

/**
 * Converts a scalar heightfield Float32Array [0..1] into a crisp tangent-space
 * THREE.DataTexture Normal Map using a 3x3 Sobel kernel.
 */
function heightfieldToNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  repeat = 1,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heights[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// 3. Shared Tileable Stone / Rock PBR Normal Map (Cached Singleton)
// ============================================================================

let sharedStoneNormalMap: THREE.DataTexture | null = null;

export function getSharedStoneNormalMap(): THREE.DataTexture {
  if (sharedStoneNormalMap) return sharedStoneNormalMap;
  const size = 256;
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * 8;
      const ny = (y / size) * 8;
      // Seamless periodic wrapping via sin/cos projection
      const px = Math.cos((x / size) * Math.PI * 2) * 1.4;
      const py = Math.sin((x / size) * Math.PI * 2) * 1.4;
      const pz = Math.cos((y / size) * Math.PI * 2) * 1.4;
      const pw = Math.sin((y / size) * Math.PI * 2) * 1.4;
      const macro = valueNoise3D(px + 3.1, py + pz, pw + 1.7);
      const fine = valueNoise3D(px * 3.2 + 9.4, py * 3.2 - pz * 2.1, pw * 3.2);
      const strata = Math.sin(ny * Math.PI * 1.5 + macro * 3.2) * 0.14;
      heights[y * size + x] = macro * 0.62 + fine * 0.24 + strata + (nx * 0);
    }
  }
  sharedStoneNormalMap = heightfieldToNormalTexture(heights, size, 1.85, 2);
  return sharedStoneNormalMap;
}

// ============================================================================
// 4. High-Resolution Procedural PBR Biome Arena Floor Material Suite
//    (Receives REAL-TIME Directional Shadows + Sky IBL + Tactile Normal Maps!)
// ============================================================================

interface CachedFloorTextures {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  emissiveMap: THREE.CanvasTexture | null;
}

const floorTextureCache = new Map<TerrainMode, CachedFloorTextures>();

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function getOrBuildFloorTextures(mode: TerrainMode): CachedFloorTextures {
  const existing = floorTextureCache.get(mode);
  if (existing) return existing;

  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for PBR floor');
  }
  const imgData = ctx.createImageData(size, size);
  const pixels = imgData.data;

  const heights = new Float32Array(size * size);
  const roughBytes = new Uint8Array(size * size * 4);

  let emissiveCanvas: HTMLCanvasElement | null = null;
  let emissivePixels: Uint8ClampedArray | null = null;
  let emissiveCtx: CanvasRenderingContext2D | null = null;
  let emissiveImg: ImageData | null = null;
  if (mode === 'volcanic') {
    emissiveCanvas = document.createElement('canvas');
    emissiveCanvas.width = size;
    emissiveCanvas.height = size;
    emissiveCtx = emissiveCanvas.getContext('2d');
    if (emissiveCtx) {
      emissiveImg = emissiveCtx.createImageData(size, size);
      emissivePixels = emissiveImg.data;
    }
  }

  for (let py = 0; py < size; py++) {
    const ny = (py / size) * 2 - 1; // [-1..1] across arena diameter
    for (let px = 0; px < size; px++) {
      const nx = (px / size) * 2 - 1;
      const dist = Math.hypot(nx, ny); // 0 = center, 1 = arena rim
      const angle = Math.atan2(ny, nx);
      const wx = nx * 16;
      const wy = ny * 16;

      const idx = py * size + px;
      const pIdx = idx * 4;

      let r = 210;
      let g = 180;
      let b = 135;
      let h = 0.5;
      let rough = 0.72;

      if (mode === 'desert') {
        // Vibrant Zelda-style Gerudo Sunstone Sanctuary:
        // Radiating sun-baked sandstone flagstones + golden wind-rippled sand drifts
        const nMacro = fbm2D(wx * 0.25 + 4.1, wy * 0.25 - 2.3, 4);
        const nFine = fbm2D(wx * 1.15, wy * 1.15, 3);
        const ripple =
          Math.sin(wx * 2.2 + wy * 1.4 + nMacro * 4.5) * 0.5 + 0.5;

        // Concentric temple court paving rings + radial joint seams
        const ringCoord = dist * 13.5;
        const ringIdx = Math.floor(ringCoord);
        const ringFrac = ringCoord - ringIdx;
        const spokeCount = Math.max(8, Math.round(ringIdx * 3.8));
        const spokeCoord =
          (((angle + Math.PI) / (Math.PI * 2)) * spokeCount + ringIdx * 0.5) % 1;
        const jointR = Math.min(ringFrac, 1 - ringFrac);
        const jointA = Math.min(spokeCoord, 1 - spokeCoord) * Math.max(0.25, dist);
        const jointMask =
          1 - smoothstep(0.025, 0.075, Math.min(jointR, jointA * 1.6));

        // Central sun-emblem inlay ring & outer sand drift sweep
        const sandDrift = smoothstep(0.32, 0.72, nMacro + dist * 0.28 - 0.14);
        const goldenRing =
          1 - smoothstep(0.012, 0.032, Math.abs(dist - 0.28)) +
          (1 - smoothstep(0.014, 0.036, Math.abs(dist - 0.64)));

        // Individual flagstone tonal variation
        const tileTone =
          (hash2(ringIdx, Math.floor(((angle + Math.PI) / (Math.PI * 2)) * spokeCount)) -
            0.5) *
          26;

        // Sun-baked ochre stone vs bright golden sand
        const stoneR = 224 + tileTone + (nFine - 0.5) * 20;
        const stoneG = 176 + tileTone * 0.8 + (nFine - 0.5) * 18;
        const stoneB = 116 + tileTone * 0.6 + (nFine - 0.5) * 14;

        const sandR = 242 + (ripple - 0.5) * 18;
        const sandG = 196 + (ripple - 0.5) * 16;
        const sandB = 128 + (ripple - 0.5) * 12;

        r = lerp(stoneR, sandR, sandDrift);
        g = lerp(stoneG, sandG, sandDrift);
        b = lerp(stoneB, sandB, sandDrift);

        // Darken mortar joints slightly & highlight inlaid bronze-gold rings
        const jointFade = jointMask * (1 - sandDrift * 0.78);
        r = lerp(r, 146, jointFade * 0.55);
        g = lerp(g, 96, jointFade * 0.55);
        b = lerp(b, 64, jointFade * 0.55);

        const goldAmt = Math.min(1, goldenRing) * (1 - sandDrift * 0.5);
        r = lerp(r, 246, goldAmt * 0.65);
        g = lerp(g, 198, goldAmt * 0.65);
        b = lerp(b, 92, goldAmt * 0.65);

        h =
          lerp(0.66 - jointFade * 0.42 + nFine * 0.14, 0.5 + ripple * 0.28, sandDrift) +
          goldAmt * 0.12;
        rough = lerp(lerp(0.56, 0.88, sandDrift), 0.34, goldAmt);
      } else if (mode === 'tundra') {
        // Luminous Zelda Hebra Glacier:
        // Translucent sapphire-cyan fractured lake ice + wind-swept pearl snowdrifts
        const nMacro = fbm2D(wx * 0.26 - 3.2, wy * 0.26 + 5.7, 4);
        const nCracks = Math.abs(fbm2D(wx * 0.75 + 2.1, wy * 0.75 - 1.4, 4) - 0.5) * 2;
        const nCracks2 = Math.abs(fbm2D(wx * 1.4 - 4.3, wy * 1.4 + 2.8, 3) - 0.5) * 2;
        const crackLine = 1 - smoothstep(0.02, 0.09, Math.min(nCracks, nCracks2 * 1.25));
        const snowMask = smoothstep(0.46, 0.68, nMacro + dist * 0.22 - 0.12);
        const driftRipple = Math.sin(wx * 1.8 - wy * 1.2 + nMacro * 3.8) * 0.5 + 0.5;

        const iceR = 132 + nCracks * 36;
        const iceG = 198 + nCracks * 34;
        const iceB = 238 + nCracks * 16;

        const snowR = 236 + (driftRipple - 0.5) * 14;
        const snowG = 244 + (driftRipple - 0.5) * 10;
        const snowB = 255;

        r = lerp(iceR, snowR, snowMask);
        g = lerp(iceG, snowG, snowMask);
        b = lerp(iceB, snowB, snowMask);

        // Bright crystalline ice fractures
        const fracture = crackLine * (1 - snowMask * 0.75);
        r = lerp(r, 224, fracture * 0.78);
        g = lerp(g, 248, fracture * 0.78);
        b = lerp(b, 255, fracture * 0.85);

        h = lerp(0.48 - fracture * 0.32 + nCracks * 0.14, 0.72 + driftRipple * 0.18, snowMask);
        rough = lerp(0.18, 0.82, snowMask);
      } else if (mode === 'rainforest') {
        // Lush Zelda Faron Jungle Temple:
        // Damp mossy temple stones + emerald canopy turf + golden-jade rune circles
        const nMacro = fbm2D(wx * 0.28 + 1.5, wy * 0.28 + 3.4, 4);
        const nFine = fbm2D(wx * 1.4, wy * 1.4, 3);
        const gx = Math.abs(((wx * 0.55) % 1 + 1) % 1 - 0.5) * 2;
        const gy = Math.abs(((wy * 0.55) % 1 + 1) % 1 - 0.5) * 2;
        const mortar = smoothstep(0.84, 0.96, Math.max(gx, gy));
        const mossMask = smoothstep(0.38, 0.66, nMacro + mortar * 0.35);
        const jadeRing = 1 - smoothstep(0.015, 0.036, Math.abs(dist - 0.42));

        const stoneR = 98 + (nFine - 0.5) * 24;
        const stoneG = 114 + (nFine - 0.5) * 24;
        const stoneB = 104 + (nFine - 0.5) * 20;

        const mossR = 54 + nFine * 36;
        const mossG = 148 + nFine * 42;
        const mossB = 72 + nFine * 24;

        r = lerp(stoneR, mossR, mossMask);
        g = lerp(stoneG, mossG, mossMask);
        b = lerp(stoneB, mossB, mossMask);

        r = lerp(r, 64, jadeRing * 0.55);
        g = lerp(g, 212, jadeRing * 0.55);
        b = lerp(b, 152, jadeRing * 0.55);

        h = lerp(0.62 - mortar * 0.35 + nFine * 0.16, 0.74 + nFine * 0.22, mossMask);
        rough = lerp(0.36, 0.84, mossMask); // Damp glossy stones vs velvety moss!
      } else if (mode === 'alpine') {
        // Vibrant Breath-of-the-Wild Hyrule Highland Meadow:
        // Sunlit emerald-lime meadow grass + pale weathered granite stepping stones + wildflowers
        const nMacro = fbm2D(wx * 0.26 - 1.8, wy * 0.26 + 2.4, 4);
        const nTuft = fbm2D(wx * 1.85, wy * 1.85, 3);
        const stonePath =
          smoothstep(0.62, 0.78, fbm2D(wx * 0.48 + 7.2, wy * 0.48 - 4.1, 3)) *
          (1 - smoothstep(0.68, 0.95, dist));
        const flowerSeed = hash2(Math.floor(wx * 2.6), Math.floor(wy * 2.6));
        const isFlower = flowerSeed > 0.94 && stonePath < 0.2;

        const grassR = lerp(84, 136, nMacro) + (nTuft - 0.5) * 22;
        const grassG = lerp(164, 206, nMacro) + (nTuft - 0.5) * 24;
        const grassB = lerp(74, 98, nMacro) + (nTuft - 0.5) * 14;

        const rockR = 178 + (nTuft - 0.5) * 24;
        const rockG = 186 + (nTuft - 0.5) * 22;
        const rockB = 194 + (nTuft - 0.5) * 20;

        r = lerp(grassR, rockR, stonePath);
        g = lerp(grassG, rockG, stonePath);
        b = lerp(grassB, rockB, stonePath);

        if (isFlower) {
          if (flowerSeed > 0.97) {
            r = 255; g = 232; b = 112; // Golden alpine buttercup
          } else {
            r = 128; g = 214; b = 255; // Sky-blue forget-me-not
          }
        }

        h = lerp(0.45 + nTuft * 0.3, 0.72 + nTuft * 0.12, stonePath);
        rough = lerp(0.82, 0.48, stonePath);
      } else {
        // Volcanic Eruption: Sculpted obsidian-basalt slabs + glowing molten lava fissures
        const nMacro = fbm2D(wx * 0.34 + 3.1, wy * 0.34 - 5.2, 4);
        const nCrackA = Math.abs(fbm2D(wx * 0.68 + 1.1, wy * 0.68 - 2.2, 4) - 0.5) * 2;
        const nCrackB = Math.abs(fbm2D(wx * 1.25 - 4.7, wy * 1.25 + 3.9, 3) - 0.5) * 2;
        const lavaMask = 1 - smoothstep(0.025, 0.105, Math.min(nCrackA, nCrackB * 1.2));
        const ringHeat = 1 - smoothstep(0.018, 0.055, Math.abs(dist - 0.54));
        const glow = Math.min(1, lavaMask + ringHeat * 0.55);

        const rockR = 54 + nMacro * 28;
        const rockG = 42 + nMacro * 22;
        const rockB = 48 + nMacro * 22;

        r = lerp(rockR, 255, glow);
        g = lerp(rockG, 128, glow);
        b = lerp(rockB, 28, glow);

        if (emissivePixels) {
          emissivePixels[pIdx] = clamp255(glow * 255);
          emissivePixels[pIdx + 1] = clamp255(glow * glow * 165);
          emissivePixels[pIdx + 2] = clamp255(glow * glow * 32);
          emissivePixels[pIdx + 3] = 255;
        }

        h = 0.7 - glow * 0.52 + nMacro * 0.22;
        rough = lerp(0.46, 0.24, glow); // Glassy dark obsidian vs hot lava
      }

      // Subtle arena rim bevel darkening for crisp perimeter framing
      const rimShade = 1 - smoothstep(0.88, 1.0, dist) * 0.24;
      pixels[pIdx] = clamp255(r * rimShade);
      pixels[pIdx + 1] = clamp255(g * rimShade);
      pixels[pIdx + 2] = clamp255(b * rimShade);
      pixels[pIdx + 3] = 255;

      heights[idx] = Math.max(0, Math.min(1, h));
      const rByte = clamp255(rough * 255);
      roughBytes[pIdx] = rByte;
      roughBytes[pIdx + 1] = rByte;
      roughBytes[pIdx + 2] = rByte;
      roughBytes[pIdx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const normalMap = heightfieldToNormalTexture(heights, size, 2.6, 1);
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;

  const roughnessMap = new THREE.DataTexture(
    roughBytes,
    size,
    size,
    THREE.RGBAFormat,
  );
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.needsUpdate = true;

  let emissiveMap: THREE.CanvasTexture | null = null;
  if (emissiveCanvas && emissiveCtx && emissiveImg) {
    emissiveCtx.putImageData(emissiveImg, 0, 0);
    emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.needsUpdate = true;
  }

  const bundle: CachedFloorTextures = {
    map,
    normalMap,
    roughnessMap,
    emissiveMap,
  };
  floorTextureCache.set(mode, bundle);
  return bundle;
}

/**
 * Creates a true PBR MeshStandardMaterial for the playable arena floor.
 * Unlike raw ShaderMaterial, this receives crisp real-time directional shadows,
 * sky IBL specular highlights, and tangent-space normal relief!
 */
export function createBiomePbrFloorMaterial(
  mode: TerrainMode,
): THREE.MeshStandardMaterial {
  const tex = getOrBuildFloorTextures(mode);
  return new THREE.MeshStandardMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(
      mode === 'tundra' ? 0.65 : 1.05,
      mode === 'tundra' ? 0.65 : 1.05,
    ),
    roughnessMap: tex.roughnessMap,
    roughness: 1.0, // Driven per-pixel by roughnessMap
    metalness: mode === 'tundra' ? 0.14 : mode === 'volcanic' ? 0.18 : 0.06,
    envMapIntensity: mode === 'tundra' ? 1.25 : 0.95,
    emissive: mode === 'volcanic' ? new THREE.Color(0xff6b1c) : new THREE.Color(0x000000),
    emissiveMap: tex.emissiveMap,
    emissiveIntensity: mode === 'volcanic' ? 1.45 : 0,
  });
}

// ============================================================================
// 5. Sculpted Organic 3D Environment Geometries (Replacing Raw Cones/Gems)
// ============================================================================

/**
 * Multi-octave noise-sculpted weathered boulder geometry with flat-seated base
 * and natural rock strata ridges (replaces low-poly 8-sided dodecahedrons).
 */
export function createSculptedRockGeometry(
  radius = 1,
  seed = 1.7,
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const dir = v.clone().normalize();
    const n1 = valueNoise3D(dir.x * 2.1 + seed, dir.y * 2.1 - seed, dir.z * 2.1);
    const n2 = valueNoise3D(dir.x * 4.8 - seed, dir.y * 4.8 + seed, dir.z * 4.8);
    // Subtle horizontal sedimentary stratification ledges
    const strata = Math.sin(dir.y * 7.5 + n1 * 2.4) * 0.06;
    const disp = 0.78 + n1 * 0.34 + n2 * 0.12 + strata;
    v.multiplyScalar(disp);
    // Slightly flatten bottom so rocks seat solidly into the ground
    if (v.y < -radius * 0.35) {
      v.y = -radius * 0.35 + (v.y + radius * 0.35) * 0.25;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted terraced cliff / mesa / glacier spire with jagged organic strata
 * ledges instead of a raw geometric cone or cylinder.
 */
export function createSculptedCliffSpireGeometry(
  radius = 2.4,
  height = 9.5,
  seed = 3.1,
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(
    radius * 0.28,
    radius,
    height,
    12,
    8,
    false,
  );
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    const hNorm = (y + height * 0.5) / height; // 0 bottom .. 1 top
    const a = Math.atan2(z, x);
    const n = valueNoise3D(
      Math.cos(a) * 1.8 + seed,
      hNorm * 3.8,
      Math.sin(a) * 1.8 - seed,
    );
    const ledge = Math.sin(hNorm * Math.PI * 5 + n * 1.6) * 0.12;
    const radialScale = 0.78 + n * 0.42 + ledge;
    x *= radialScale;
    z *= radialScale;
    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Painterly multi-lobed Zelda-style tree/bush foliage crown (organic billowing
 * silhouette catching warm top-down sunlight & soft shadows).
 */
export function createLushTreeCanopyGeometry(
  radius = 1.6,
  seed = 2.4,
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const d = v.clone().normalize();
    const lobe = valueNoise3D(d.x * 2.5 + seed, d.y * 2.2, d.z * 2.5 - seed);
    const tuft = valueNoise3D(d.x * 5.2, d.y * 5.2 + seed, d.z * 5.2);
    const s = 0.76 + lobe * 0.34 + tuft * 0.1;
    v.set(v.x * s, v.y * s * 0.82, v.z * s);
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// 6. Floating Atmospheric Sunlight Motes & Biome Ambience Particles
// ============================================================================

const BIOME_MOTE_THEMES: Record<
  BiomeConfig['id'],
  { color: number; size: number; speedY: number; drift: number; opacity: number }
> = {
  desert: { color: 0xffe49e, size: 0.46, speedY: 0.35, drift: 1.4, opacity: 0.55 },
  tundra: { color: 0xe6f8ff, size: 0.5, speedY: -1.15, drift: 1.6, opacity: 0.72 },
  rainforest: { color: 0xa6ff70, size: 0.52, speedY: 0.45, drift: 1.1, opacity: 0.68 },
  alpine: { color: 0xfff4c4, size: 0.48, speedY: -0.42, drift: 1.85, opacity: 0.64 },
  volcanic: { color: 0xff8c2b, size: 0.56, speedY: 1.65, drift: 1.25, opacity: 0.85 },
  waterworld: { color: 0xd8fbff, size: 0.45, speedY: 0.3, drift: 1.5, opacity: 0.52 },
};

/**
 * Adds 160 gently drifting atmospheric 3D light motes (sunlit dust, diamond snow,
 * canopy fireflies, highland blossoms, rising volcanic embers, or ocean spray)
 * that catch subtle UnrealBloom and give the world living Nintendo/Zelda depth.
 */
export function buildBiomeAtmosphereParticles(
  config: BiomeConfig,
  ctx: BiomeBuildContext,
): void {
  const theme = BIOME_MOTE_THEMES[config.id];
  const count = 160;
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  const spread = ARENA_RADIUS + 16;
  for (let i = 0; i < count; i++) {
    const a = hash2(i, 1.3) * Math.PI * 2;
    const r = Math.sqrt(hash2(i, 4.7)) * spread;
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = 0.8 + hash2(i, 9.1) * 14.0;
    positions[i * 3 + 2] = Math.sin(a) * r;
    phases[i] = hash2(i, 13.7) * Math.PI * 2;
  }

  const geo = ctx.track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = ctx.track(
    new THREE.PointsMaterial({
      map: getGlowSpriteTexture(),
      color: theme.color,
      size: theme.size,
      transparent: true,
      opacity: theme.opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    }),
  );

  const points = new THREE.Points(geo, mat);
  ctx.root.add(points);

  ctx.customUpdaters.push((dt, animTime) => {
    const attr = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      let x = attr.getX(i);
      let y = attr.getY(i);
      let z = attr.getZ(i);
      const ph = phases[i];

      x += Math.sin(animTime * 0.7 + ph) * theme.drift * dt;
      z += Math.cos(animTime * 0.55 + ph * 1.3) * theme.drift * dt;
      y += theme.speedY * dt;

      if (y > 15.5) y = 0.7;
      if (y < 0.6) y = 15.2;
      if (x * x + z * z > spread * spread) {
        x *= -0.85;
        z *= -0.85;
      }

      attr.setXYZ(i, x, y, z);
    }
    attr.needsUpdate = true;
  });
}
