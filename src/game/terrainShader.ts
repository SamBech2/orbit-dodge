import * as THREE from 'three';
import { ARENA_RADIUS, PALETTE } from './constants';
import type { TerrainMode } from './types';

/**
 * Custom GLSL Golden Hour Desert Terrain Shader:
 * - Procedural wind-carved sand ripples perturbing surface normals in world space
 * - Subtle sunlit crystalline sand-glint highlights on sunlit dune crests (Journey-inspired)
 * - Slope & elevation blending between warm desert sand and stratified terracotta canyon rock
 * - Seamless distance blending into the Golden Hour atmospheric horizon fog
 */
export function createDesertTerrainMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.55, 0.42, -0.72).normalize() },
      uSandLight: { value: new THREE.Color(0xf1c78e) },
      uSandShadow: { value: new THREE.Color(0x9b6563) },
      uCliffRock: { value: new THREE.Color(0xb6755a) },
      uCliffStrata: { value: new THREE.Color(0xdca97a) },
      uFogColor: { value: new THREE.Color(PALETTE.fogWarm) },
      uFogNear: { value: 68.0 },
      uFogFar: { value: 196.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFogDepth;

      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = viewMatrix * worldPosition;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uSandLight;
      uniform vec3 uSandShadow;
      uniform vec3 uCliffRock;
      uniform vec3 uCliffStrata;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uTime;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFogDepth;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Wind-carved sand ripple normal perturbation across dunes
        float rippleFreq = vWorldPos.x * 1.15 + vWorldPos.z * 0.72 + sin(vWorldPos.z * 0.14) * 2.2;
        float rippleSlope = cos(rippleFreq) * 0.12;
        float slopeFactor = 1.0 - clamp(N.y, 0.0, 1.0);
        float sandMask = 1.0 - smoothstep(0.18, 0.42, slopeFactor);

        vec3 perturbedN = normalize(N + vec3(rippleSlope * sandMask, 0.0, rippleSlope * 0.55 * sandMask));

        // Stratified terracotta rock bands on steeper canyon ridges
        float strata = sin(vWorldPos.y * 1.85 + sin(vWorldPos.x * 0.08) * 1.5) * 0.5 + 0.5;
        vec3 rockColor = mix(uCliffRock, uCliffStrata, smoothstep(0.35, 0.72, strata));

        // Warm sunlit sand vs. cool sunset shadow troughs
        float ndl = dot(perturbedN, uSunDir);
        float sunLit = smoothstep(-0.18, 0.68, ndl);
        vec3 sandColor = mix(uSandShadow, uSandLight, sunLit);

        vec3 baseColor = mix(rockColor, sandColor, sandMask);

        // Subtle wind-drift color variation across large dune swells
        float macroWave = sin(vWorldPos.x * 0.04 - vWorldPos.z * 0.03) * 0.06;
        baseColor += vec3(macroWave, macroWave * 0.7, macroWave * 0.3);

        // Sparkly crystalline sun-glint highlights on sunlit dune crests
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(perturbedN, H), 0.0), 42.0);
        float sparkleGrid = hash21(floor(vWorldPos.xz * 2.2));
        float sparkle = step(0.84, sparkleGrid) * spec * sandMask * 0.85;
        float broadSheen = pow(max(dot(perturbedN, H), 0.0), 10.0) * 0.16 * sandMask;
        baseColor += vec3(1.0, 0.88, 0.62) * (broadSheen + sparkle);

        // Soft ambient darkening in deep canyon basins
        float basinShade = smoothstep(-5.5, 2.5, vWorldPos.y);
        baseColor *= mix(0.82, 1.04, basinShade);

        // Seamless Golden Hour atmospheric distance fog
        float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
        vec3 finalColor = mix(baseColor, uFogColor, fogFactor);

        gl_FragColor = vec4(finalColor, 1.0);
      }
    `,
  });
}

/**
 * Custom GLSL Frozen Tundra Terrain Shader:
 * - Wind-swept snowdrift ripples (sastrugi) perturbing surface normals in world space
 * - Crystalline diamond-dust specular frost glints shimmering along sunlit snow ridges
 * - Translucent blue glacial cliff striations & Fresnel ice-rim scatter on steep slopes
 * - Seamless distance blending into the twilight-arctic atmospheric horizon fog
 */
export function createTundraTerrainMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.46, 0.36, -0.81).normalize() },
      uSnowLight: { value: new THREE.Color(0xeef6ff) },
      uSnowShadow: { value: new THREE.Color(0x6e8cb8) },
      uIceCliff: { value: new THREE.Color(0x3a6a9c) },
      uIceVein: { value: new THREE.Color(0x8ce2ff) },
      uFogColor: { value: new THREE.Color(0xa6c6e4) },
      uFogNear: { value: 68.0 },
      uFogFar: { value: 196.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFogDepth;

      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = viewMatrix * worldPosition;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uSnowLight;
      uniform vec3 uSnowShadow;
      uniform vec3 uIceCliff;
      uniform vec3 uIceVein;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uTime;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFogDepth;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.14, 311.73));
        p += dot(p, p + 34.57);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Slope mask separates smooth wind-swept snowfields from sheer glacial cliffs
        float slopeFactor = 1.0 - clamp(N.y, 0.0, 1.0);
        float snowMask = 1.0 - smoothstep(0.16, 0.42, slopeFactor);

        // Wind-swept snowdrift ripples (sastrugi) + fine crystalline cross-ripples
        float driftPhase =
          vWorldPos.x * 0.92 - vWorldPos.z * 0.64 +
          sin(vWorldPos.z * 0.13 + vWorldPos.x * 0.05) * 2.4;
        float fineRipple =
          cos(vWorldPos.x * 2.15 + vWorldPos.z * 1.45 + sin(vWorldPos.x * 0.22) * 1.1) * 0.055;
        float driftSlope = cos(driftPhase) * 0.115 + fineRipple;

        // Subtle glacial fracture faceting along steep cliff walls
        float cliffFacet = cos(vWorldPos.y * 3.1 + vWorldPos.x * 0.28) * 0.08 * (1.0 - snowMask);

        vec3 perturbedN = normalize(
          N + vec3(
            driftSlope * 0.92 * snowMask + cliffFacet,
            0.0,
            -driftSlope * 0.62 * snowMask
          )
        );

        // Translucent blue glacial cliff striations & glowing cyan fracture veins
        float iceStrata =
          sin(vWorldPos.y * 2.35 + sin(vWorldPos.x * 0.09 + vWorldPos.z * 0.07) * 1.8) * 0.5 + 0.5;
        float veinWave = abs(sin(vWorldPos.y * 4.6 - vWorldPos.x * 0.26 + vWorldPos.z * 0.19));
        float iceVeinMask = smoothstep(0.76, 0.98, veinWave);
        float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 2.6);

        vec3 cliffBase = mix(
          uIceCliff,
          uIceVein,
          smoothstep(0.32, 0.78, iceStrata) * 0.58 + iceVeinMask * 0.45
        );
        float cliffLit = smoothstep(-0.22, 0.72, dot(perturbedN, uSunDir));
        vec3 cliffColor = cliffBase * mix(0.68, 1.12, cliffLit) + uIceVein * fresnel * 0.34;

        // Sunlit pearl snow ridges vs. luminous cobalt-twilight shadow troughs
        float ndl = dot(perturbedN, uSunDir);
        float sunLit = smoothstep(-0.20, 0.66, ndl);
        vec3 snowColor = mix(uSnowShadow, uSnowLight, sunLit);

        // Subtle large-scale drift undulation + whispering spindrift shimmer
        float macroDrift = sin(vWorldPos.x * 0.038 + vWorldPos.z * 0.042) * 0.045;
        float spindrift =
          sin(vWorldPos.x * 0.24 - vWorldPos.z * 0.16 - uTime * 1.15) * 0.018 * sunLit;
        snowColor += vec3(
          macroDrift * 0.70 + spindrift,
          macroDrift * 0.85 + spindrift,
          macroDrift + spindrift * 1.15
        );

        vec3 baseColor = mix(cliffColor, snowColor, snowMask);

        // Crystalline diamond-dust specular frost glints on sunlit snow ridges
        vec3 H = normalize(uSunDir + V);
        float ndh = max(dot(perturbedN, H), 0.0001);
        float specTight = pow(ndh, 38.0);
        float specBroad = pow(ndh, 11.0);

        float cellA = hash21(floor(vWorldPos.xz * 2.4));
        float cellB = hash21(floor(vWorldPos.xz * 4.6 + vec2(19.7, 31.3)));
        float twinkleA =
          0.5 + 0.5 * sin(cellA * 52.0 + dot(V.xz, vec2(7.5, 11.2)) + uTime * 1.35);
        float twinkleB =
          0.5 + 0.5 * sin(cellB * 67.0 - dot(V.xz, vec2(10.3, 6.8)) + uTime * 1.9);

        float ridgeMask = snowMask * smoothstep(0.18, 0.78, sunLit);
        float diamondGlint = (
          step(0.84, cellA) * twinkleA * specTight * 1.25 +
          step(0.89, cellB) * twinkleB * (0.28 + specBroad * 0.95)
        ) * ridgeMask;
        float snowSheen = specBroad * 0.18 * snowMask;
        float iceSpec = pow(ndh, 48.0) * 0.42 * (1.0 - snowMask);

        baseColor += vec3(0.88, 0.96, 1.0) * (snowSheen + diamondGlint);
        baseColor += mix(vec3(0.82, 0.95, 1.0), uIceVein, 0.5) * iceSpec;

        // Soft cool basin depth shading in low glacier valleys
        float basinShade = smoothstep(-5.5, 3.0, vWorldPos.y);
        baseColor *= mix(0.86, 1.04, basinShade);

        // Seamless twilight-arctic horizon fog
        float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
        vec3 finalColor = mix(baseColor, uFogColor, fogFactor);

        gl_FragColor = vec4(finalColor, 1.0);
      }
    `,
  });
}

/**
 * Custom GLSL Waterworld Animated Ocean Shader:
 * - Multi-octave animated rolling ocean swells (vertex Y displacement + analytic surface normal)
 * - Turquoise sunlit wave crests with translucent subsurface glow vs. deep azure-sapphire troughs
 * - Animated whitecap foam bands drifting along sharp wave ridges
 * - Glowing golden nautical compass boundary ring at uArenaRadius (playable sea edge)
 * - Golden sun-path water sparkles and seamless sea-mist horizon fog
 */
export function createOceanWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.48, 0.44, -0.76).normalize() },
      uDeepWater: { value: new THREE.Color(0x0b3666) },
      uShallowWater: { value: new THREE.Color(0x20a4b5) },
      uFoamColor: { value: new THREE.Color(0xeef9ff) },
      uSunReflect: { value: new THREE.Color(0xffe19c) },
      uFogColor: { value: new THREE.Color(0x8ec4da) },
      uFogNear: { value: 68.0 },
      uFogFar: { value: 196.0 },
      uTime: { value: 0.0 },
      uArenaRadius: { value: ARENA_RADIUS },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uArenaRadius;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vWaveCrest;
      varying float vFogDepth;

      void addWave(
        vec2 p,
        vec2 dir,
        float freq,
        float speed,
        float amp,
        inout float h,
        inout vec2 grad
      ) {
        float phase = dot(dir, p) * freq + uTime * speed;
        float s = sin(phase);
        float c = cos(phase);
        float s2 = sin(phase * 2.0);
        float c2 = cos(phase * 2.0);
        // Slightly trochoidal crest profile with exact analytic gradient
        h += amp * (s + 0.16 * s2);
        float dPhase = amp * freq * (c + 0.32 * c2);
        grad += dir * dPhase;
      }

      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vec2 wp = worldPosition.xz;

        // Keep swells crisp & navigable inside the arena, taller on the open outer sea
        float radialDist = length(wp);
        float outerBlend = smoothstep(uArenaRadius * 0.82, uArenaRadius + 28.0, radialDist);
        float dispScale = mix(0.24, 0.88, outerBlend);
        float normScale = mix(0.50, 1.0, outerBlend);

        float rawH = 0.0;
        vec2 grad = vec2(0.0);

        addWave(wp, normalize(vec2(0.82, 0.57)), 0.105, 1.05, 0.44, rawH, grad);
        addWave(wp, normalize(vec2(-0.52, 0.85)), 0.155, 1.32, 0.30, rawH, grad);
        addWave(wp, normalize(vec2(0.29, -0.96)), 0.255, 1.72, 0.16, rawH, grad);
        addWave(wp, normalize(vec2(-0.91, -0.41)), 0.410, 2.20, 0.08, rawH, grad);

        worldPosition.y += rawH * dispScale;

        vWorldPos = worldPosition.xyz;
        vWorldNormal = normalize(vec3(-grad.x * normScale, 1.0, -grad.y * normScale));
        vWaveCrest = clamp(rawH * 0.90 + 0.5, 0.0, 1.0);

        vec4 mvPos = viewMatrix * worldPosition;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uDeepWater;
      uniform vec3 uShallowWater;
      uniform vec3 uFoamColor;
      uniform vec3 uSunReflect;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uTime;
      uniform float uArenaRadius;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vWaveCrest;
      varying float vFogDepth;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        vec3 baseN = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // High-frequency analytic micro-ripples for crisp sunlit liquid shimmer
        float r1 = dot(wp, vec2(0.95, 0.62)) + uTime * 2.35;
        float r2 = dot(wp, vec2(-0.78, 1.18)) - uTime * 2.85;
        float r3 = dot(wp, vec2(1.65, -1.35)) + uTime * 3.45;
        vec2 rippleGrad =
          vec2(0.95, 0.62) * cos(r1) * 0.048 +
          vec2(-0.78, 1.18) * cos(r2) * 0.036 +
          vec2(1.65, -1.35) * cos(r3) * 0.022;
        vec3 N = normalize(vec3(baseN.x - rippleGrad.x, baseN.y, baseN.z - rippleGrad.y));

        float radialDist = length(wp);
        float ndl = dot(N, uSunDir);
        float sunLit = smoothstep(-0.15, 0.78, ndl);

        // Subtle deeper abyssal tint outside the playable sea boundary
        float deepSeaMask = smoothstep(uArenaRadius - 2.0, uArenaRadius + 16.0, radialDist);

        // Turquoise sunlit wave crests vs. deep azure-sapphire troughs
        float crestFactor = clamp(
          vWaveCrest * 0.75 + sunLit * 0.35 - deepSeaMask * 0.22,
          0.0,
          1.0
        );
        vec3 waterColor = mix(uDeepWater, uShallowWater, smoothstep(0.18, 0.88, crestFactor));

        // Translucent sunlit turquoise subsurface glow through rolling wave crests
        vec3 scatterDir = normalize(-uSunDir + N * 0.55);
        float sssView = pow(max(dot(V, scatterDir), 0.0001), 3.2);
        float sssCrest = smoothstep(0.45, 0.95, vWaveCrest) * (0.35 + 0.65 * sunLit);
        waterColor += uShallowWater * (sssView * 0.36 + sssCrest * 0.22);

        // Fresnel sea-mist sky reflection at grazing angles
        float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.4);
        waterColor = mix(waterColor, mix(uFogColor, uShallowWater, 0.35), fresnel * 0.46);

        // Animated organic whitecap foam bands & wind-driven sea-foam streaks
        float foamFieldA =
          sin(wp.x * 0.42 + wp.y * 0.28 + uTime * 1.1) *
          cos(wp.x * 0.21 - wp.y * 0.37 - uTime * 0.85);
        float foamFieldB =
          sin(wp.x * 1.05 - wp.y * 0.88 + uTime * 1.9 + foamFieldA * 1.8) * 0.5 + 0.5;
        float foamRidge = vWaveCrest + foamFieldA * 0.16 + (foamFieldB - 0.5) * 0.14;
        float whitecap =
          smoothstep(0.76, 0.94, foamRidge) * smoothstep(0.32, 0.78, foamFieldB);
        float foamStreaks =
          smoothstep(
            0.74,
            0.95,
            sin(wp.x * 0.32 + wp.y * 0.22 + uTime * 0.65 + sin(wp.y * 0.18) * 1.4)
          ) *
          smoothstep(0.55, 0.90, vWaveCrest) *
          0.24;
        float totalFoam = clamp(whitecap * 0.82 + foamStreaks, 0.0, 0.9);
        waterColor = mix(waterColor, uFoamColor, totalFoam);

        // Golden sun-path water reflections & dancing diamond sparkles
        vec3 H = normalize(uSunDir + V);
        float ndh = max(dot(N, H), 0.0001);
        float sunPath = pow(ndh, 76.0) * 1.15 + pow(ndh, 18.0) * 0.22;

        vec2 sparkUv = wp * 1.35 + vec2(uTime * 0.55, -uTime * 0.38);
        float sparkCell = hash21(floor(sparkUv));
        float sparkFlash =
          0.5 + 0.5 * sin(sparkCell * 62.83 + uTime * 4.4 + dot(wp, vec2(0.7, 0.9)));
        float sunSparkle =
          step(0.80, sparkCell) * pow(max(sparkFlash, 0.0001), 3.0) * pow(ndh, 12.0) * 1.45;
        waterColor += uSunReflect * (sunPath + sunSparkle) * (1.0 - totalFoam * 0.55);

        // Glowing golden nautical compass boundary ring right around uArenaRadius
        float distToBoundary = abs(radialDist - uArenaRadius);
        float angle = radialDist > 0.001 ? atan(wp.y, wp.x) : 0.0;
        float mainRing = 1.0 - smoothstep(0.12, 0.58, distToBoundary);
        float innerFiligree =
          (1.0 - smoothstep(0.04, 0.22, abs(radialDist - (uArenaRadius - 1.15)))) * 0.45;
        float outerHalo = (1.0 - smoothstep(0.0, 2.6, distToBoundary)) * 0.28;
        float compassTicks =
          smoothstep(0.45, 0.92, cos(angle * 48.0)) *
          (1.0 - smoothstep(0.15, 1.15, distToBoundary)) *
          0.42;
        float ringPulse = 0.84 + 0.16 * sin(uTime * 2.4 - angle * 6.0);
        float nauticalGlow = clamp(
          (mainRing * 0.92 + innerFiligree + outerHalo + compassTicks) * ringPulse,
          0.0,
          1.0
        );

        float boundaryFoam =
          (1.0 - smoothstep(0.1, 1.3, abs(radialDist - (uArenaRadius + 0.75)))) *
          (0.25 + 0.20 * sin(angle * 24.0 + uTime * 2.2));
        waterColor = mix(waterColor, uFoamColor, boundaryFoam * 0.35);

        vec3 ringGold = mix(uSunReflect, vec3(1.0, 0.84, 0.42), 0.5);
        waterColor = mix(waterColor, ringGold * 1.25, nauticalGlow * 0.78);
        waterColor += ringGold * mainRing * ringPulse * 0.26;

        // Seamless sea-mist horizon fog
        float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
        vec3 finalColor = mix(waterColor, uFogColor, fogFactor);

        gl_FragColor = vec4(finalColor, 1.0);
      }
    `,
  });
}

/**
 * Custom GLSL Dense Rainforest Terrain Shader:
 * - Lush mossy jungle soil ripples & organic root-loam micro-undulations in world space
 * - Dappled golden canopy sun-spots breathing gently across sunlit jungle terraces
 * - Stratified mossy limestone cliff rock with clinging emerald moss veins on steeper slopes
 * - Dark-jade shaded valley basins & seamless humid emerald-gold horizon fog
 */
export function createRainforestTerrainMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.45, 0.54, -0.71).normalize() },
      uMossLight: { value: new THREE.Color(0x63ad5a) },
      uMossShadow: { value: new THREE.Color(0x1b4738) },
      uSoilTone: { value: new THREE.Color(0x3a4d32) },
      uCliffRock: { value: new THREE.Color(0x4b5c4f) },
      uCliffStrata: { value: new THREE.Color(0x849674) },
      uCanopySun: { value: new THREE.Color(0xffe796) },
      uFogColor: { value: new THREE.Color(0x7cb088) },
      uFogNear: { value: 64.0 },
      uFogFar: { value: 185.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFogDepth;

      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = viewMatrix * worldPosition;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uMossLight;
      uniform vec3 uMossShadow;
      uniform vec3 uSoilTone;
      uniform vec3 uCliffRock;
      uniform vec3 uCliffStrata;
      uniform vec3 uCanopySun;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uTime;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFogDepth;

      float hash21(vec2 p) {
        p = fract(p * vec2(129.37, 419.17));
        p += dot(p, p + 38.41);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Separate gentle mossy jungle terraces from steep limestone cliff walls
        float slopeFactor = 1.0 - clamp(N.y, 0.0, 1.0);
        float mossMask = 1.0 - smoothstep(0.18, 0.44, slopeFactor);

        // Lush mossy jungle soil ripples & organic forest-floor undulations
        float ripplePhaseA =
          vWorldPos.x * 0.88 + vWorldPos.z * 0.56 +
          sin(vWorldPos.z * 0.16 + vWorldPos.x * 0.07) * 2.1;
        float ripplePhaseB =
          vWorldPos.x * 0.46 - vWorldPos.z * 0.94 +
          cos(vWorldPos.x * 0.14 - vWorldPos.z * 0.09) * 1.9;
        float microSoil =
          sin(vWorldPos.x * 2.35 + vWorldPos.z * 1.85) * 0.045;
        float soilSlopeX = cos(ripplePhaseA) * 0.105 + microSoil;
        float soilSlopeZ = sin(ripplePhaseB) * 0.095 - microSoil * 0.7;

        // Subtle limestone strata ledge faceting on steeper canyon cliffs
        float cliffLedge =
          cos(vWorldPos.y * 2.4 + sin(vWorldPos.x * 0.09) * 1.4) * 0.09 * (1.0 - mossMask);

        vec3 perturbedN = normalize(
          N + vec3(
            soilSlopeX * mossMask + cliffLedge,
            0.0,
            soilSlopeZ * mossMask
          )
        );

        float ndl = dot(perturbedN, uSunDir);
        float sunLit = smoothstep(-0.20, 0.70, ndl);

        // Stratified mossy limestone cliff rock on steeper slopes
        float strata =
          sin(vWorldPos.y * 2.15 + sin(vWorldPos.x * 0.085 - vWorldPos.z * 0.075) * 1.75) * 0.5 + 0.5;
        vec3 limestone = mix(uCliffRock, uCliffStrata, smoothstep(0.32, 0.76, strata));
        float hangingMossWave =
          sin(vWorldPos.x * 0.34 + vWorldPos.z * 0.29 + sin(vWorldPos.y * 0.42) * 0.9) * 0.5 + 0.5;
        float cliffMossVeins =
          smoothstep(0.52, 0.86, hangingMossWave) * smoothstep(0.36, 0.82, strata);
        vec3 cliffColor = mix(limestone, mix(uMossShadow, uMossLight, 0.48), cliffMossVeins * 0.68);
        cliffColor *= mix(0.68, 1.08, sunLit);

        // Rich mossy jungle floor with humid loam patches
        float soilPatch =
          sin(vWorldPos.x * 0.068 + vWorldPos.z * 0.052) *
          cos(vWorldPos.x * 0.044 - vWorldPos.z * 0.074) * 0.5 + 0.5;
        vec3 sunlitMoss = mix(uSoilTone, uMossLight, smoothstep(0.24, 0.78, soilPatch));
        vec3 floorColor = mix(uMossShadow, sunlitMoss, sunLit);

        vec3 baseColor = mix(cliffColor, floorColor, mossMask);

        // Dappled golden canopy sun-spots breathing gently across the jungle floor
        vec2 swayA = vec2(sin(uTime * 0.34) * 0.36, cos(uTime * 0.27) * 0.30);
        vec2 swayB = vec2(cos(uTime * 0.23) * 0.26, sin(uTime * 0.31) * 0.24);
        vec2 uvA = vWorldPos.xz * 0.155 + swayA;
        vec2 uvB = vWorldPos.xz * 0.285 - swayB;
        float leafGapA =
          sin(uvA.x + sin(uvA.y * 1.25)) * cos(uvA.y - cos(uvA.x * 1.15)) * 0.5 + 0.5;
        float leafGapB =
          sin(uvB.x * 1.18 - uvB.y + sin(uvB.y * 0.8)) * 0.5 + 0.5;
        float sunDapple =
          smoothstep(0.46, 0.84, leafGapA) *
          smoothstep(0.38, 0.82, leafGapB) *
          smoothstep(0.05, 0.68, sunLit);
        float dappleStrength = mix(0.35, 1.0, mossMask);
        baseColor = mix(baseColor, baseColor * 0.72 + uCanopySun * 0.56, sunDapple * 0.58 * dappleStrength);

        // Humid emerald-gold dew sheen & subtle sunlit leaf sparkles
        vec3 H = normalize(uSunDir + V);
        float ndh = max(dot(perturbedN, H), 0.0001);
        float dewSheen = pow(ndh, 18.0) * 0.16 * mossMask * (0.45 + 0.55 * sunDapple);
        float dewCell = hash21(floor(vWorldPos.xz * 2.5));
        float dewGlint = step(0.87, dewCell) * pow(ndh, 36.0) * sunDapple * mossMask * 0.65;
        baseColor += mix(vec3(0.66, 0.96, 0.68), uCanopySun, 0.62) * (dewSheen + dewGlint);

        // Dark-jade shaded valley basins for rich terraced jungle depth
        float basinDepth = smoothstep(-5.6, 3.6, vWorldPos.y);
        vec3 deepJadeTint = vec3(0.08, 0.24, 0.21);
        baseColor = mix(baseColor * 0.68 + deepJadeTint * 0.32, baseColor * 1.05, basinDepth);

        // Seamless humid emerald-gold atmospheric horizon fog
        float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
        float sunMistAlign = pow(max(dot(-V, uSunDir), 0.0001), 3.0);
        vec3 humidFog = mix(uFogColor, mix(uFogColor, uCanopySun, 0.34), sunMistAlign * 0.45);
        vec3 finalColor = mix(baseColor, humidFog, fogFactor);

        gl_FragColor = vec4(finalColor, 1.0);
      }
    `,
  });
}

/**
 * Custom GLSL Alpine Valley Terrain Shader:
 * - Crisp sunlit alpine meadow grass with gentle wind-swept waves across valley foothills
 * - Slope & elevation blending into stratified alpine granite and bright snow-capped high ridges
 * - Warm golden dawn grazing sheen across grass crests, granite crags, and snow peaks
 * - Seamless distance blending into crisp sky-blue mountain mist fog
 */
export function createAlpineTerrainMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.52, 0.44, -0.73).normalize() },
      uMeadowLight: { value: new THREE.Color(0x88bd6a) },
      uMeadowShadow: { value: new THREE.Color(0x3f6c5a) },
      uGraniteBase: { value: new THREE.Color(0x6c798a) },
      uGraniteStrata: { value: new THREE.Color(0xa9b6c4) },
      uSnowLight: { value: new THREE.Color(0xf6fbff) },
      uSnowShadow: { value: new THREE.Color(0x8eb1d8) },
      uDawnSheen: { value: new THREE.Color(0xffe7ab) },
      uFogColor: { value: new THREE.Color(0xc8daec) },
      uFogNear: { value: 70.0 },
      uFogFar: { value: 205.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFogDepth;

      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = viewMatrix * worldPosition;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uMeadowLight;
      uniform vec3 uMeadowShadow;
      uniform vec3 uGraniteBase;
      uniform vec3 uGraniteStrata;
      uniform vec3 uSnowLight;
      uniform vec3 uSnowShadow;
      uniform vec3 uDawnSheen;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uTime;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFogDepth;

      float hash21(vec2 p) {
        p = fract(p * vec2(125.73, 389.41));
        p += dot(p, p + 41.29);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);

        float slopeFactor = 1.0 - clamp(N.y, 0.0, 1.0);

        // Elevation-contour noise for natural alpine timberline & snowline transitions
        float elevContour =
          sin(vWorldPos.x * 0.058 + vWorldPos.z * 0.046) * 2.4 +
          cos(vWorldPos.x * 0.13 - vWorldPos.z * 0.11) * 1.1;
        float elev = vWorldPos.y + elevContour;

        // Alpine meadow thrives on lower & mid gentler slopes
        float flatMask = 1.0 - smoothstep(0.16, 0.40, slopeFactor);
        float meadowMask = flatMask * (1.0 - smoothstep(7.5, 14.5, elev));

        // Bright snow-capped high ridges cling to upper slopes while sheer crags expose granite
        float highElevMask = smoothstep(10.5, 19.5, elev);
        float snowMask = highElevMask * (1.0 - smoothstep(0.28, 0.58, slopeFactor));

        // Subtle wind-swept grass ripples & crisp alpine granite faceting
        float grassWind =
          sin(vWorldPos.x * 0.62 - vWorldPos.z * 0.44 - uTime * 1.45 + sin(vWorldPos.z * 0.14) * 1.8);
        float grassFine = cos(vWorldPos.x * 2.1 + vWorldPos.z * 1.7) * 0.04;
        float graniteFacet =
          cos(vWorldPos.y * 2.7 + vWorldPos.x * 0.24 - vWorldPos.z * 0.18) * 0.085 * (1.0 - meadowMask);

        vec3 perturbedN = normalize(
          N + vec3(
            (grassWind * 0.08 + grassFine) * meadowMask + graniteFacet,
            0.0,
            (-grassWind * 0.055 + grassFine * 0.6) * meadowMask
          )
        );

        float ndl = dot(perturbedN, uSunDir);
        float sunLit = smoothstep(-0.18, 0.68, ndl);

        // Stratified alpine granite with tilted sedimentary veins & bright quartz ledges
        float graniteStrata =
          sin(vWorldPos.y * 1.95 + vWorldPos.x * 0.10 - vWorldPos.z * 0.08 + sin(vWorldPos.x * 0.06) * 1.4) * 0.5 + 0.5;
        vec3 rockBase = mix(uGraniteBase, uGraniteStrata, smoothstep(0.30, 0.76, graniteStrata));
        vec3 graniteColor = rockBase * mix(0.66, 1.14, sunLit);

        // Crisp sunlit alpine meadow grass with rolling wind-wave shimmer
        float meadowPatch =
          sin(vWorldPos.x * 0.052 - vWorldPos.z * 0.062) * 0.5 + 0.5;
        vec3 brightMeadow = mix(uMeadowLight * 0.92, uMeadowLight * 1.10, meadowPatch);
        vec3 meadowColor = mix(uMeadowShadow, brightMeadow, sunLit);
        meadowColor += vec3(0.06, 0.08, 0.02) * grassWind * sunLit;

        // Bright snow-capped high ridges with cool sky-blue alpine shadows
        vec3 snowColor = mix(uSnowShadow, uSnowLight, sunLit);

        vec3 baseColor = mix(graniteColor, meadowColor, meadowMask);
        baseColor = mix(baseColor, snowColor, snowMask);

        // Golden dawn sheen kissing sunlit ridges, grass crests & snow summits
        vec3 H = normalize(uSunDir + V);
        float ndh = max(dot(perturbedN, H), 0.0001);
        float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 2.8);
        float dawnBroad = pow(ndh, 12.0) * 0.22 * (0.45 + 0.55 * sunLit);
        float dawnRim = fresnel * smoothstep(0.0, 0.75, sunLit) * 0.24;

        // Crisp snow summit glints on upper alpine crests
        float glintCell = hash21(floor(vWorldPos.xz * 2.3));
        float snowGlint = step(0.84, glintCell) * pow(ndh, 36.0) * snowMask * 0.9;

        baseColor += uDawnSheen * (dawnBroad + dawnRim);
        baseColor += vec3(0.96, 0.98, 1.0) * snowGlint;

        // Gentle alpine valley depth shading
        float valleyShade = smoothstep(-5.5, 4.0, vWorldPos.y);
        baseColor *= mix(0.86, 1.05, valleyShade);

        // Crisp sky-blue mountain mist horizon fog
        float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
        float dawnAlign = pow(max(dot(-V, uSunDir), 0.0001), 3.4);
        vec3 mountainFog = mix(uFogColor, mix(uFogColor, uDawnSheen, 0.28), dawnAlign * 0.42);
        vec3 finalColor = mix(baseColor, mountainFog, fogFactor);

        gl_FragColor = vec4(finalColor, 1.0);
      }
    `,
  });
}

/**
 * Custom GLSL Volcanic Eruption Caldera Terrain Shader:
 * - Charred volcanic basalt rock ripples & cooled pahoehoe lava folds in world space
 * - Animated pulsing glowing molten-orange lava fissure veins cracking across the valley floor
 * - Stratified dark-basalt steep caldera cliffs with fiery ember-lit undersides
 * - Glossy volcanic obsidian glints & seamless smoky ember-dusk horizon fog
 */
export function createVolcanicTerrainMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.42, 0.36, -0.83).normalize() },
      uBasaltLight: { value: new THREE.Color(0x3f3036) },
      uBasaltShadow: { value: new THREE.Color(0x160f15) },
      uCliffDark: { value: new THREE.Color(0x21171f) },
      uCliffStrata: { value: new THREE.Color(0x523634) },
      uLavaHot: { value: new THREE.Color(0xffd25e) },
      uLavaGlow: { value: new THREE.Color(0xff521c) },
      uFogColor: { value: new THREE.Color(0x5c241e) },
      uFogNear: { value: 64.0 },
      uFogFar: { value: 188.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFogDepth;

      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = viewMatrix * worldPosition;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uBasaltLight;
      uniform vec3 uBasaltShadow;
      uniform vec3 uCliffDark;
      uniform vec3 uCliffStrata;
      uniform vec3 uLavaHot;
      uniform vec3 uLavaGlow;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uTime;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFogDepth;

      float hash21(vec2 p) {
        p = fract(p * vec2(131.73, 417.29));
        p += dot(p, p + 39.81);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Separate volcanic caldera valley floor from steep stratified basalt cliffs
        float slopeFactor = 1.0 - clamp(N.y, 0.0, 1.0);
        float floorMask = 1.0 - smoothstep(0.18, 0.44, slopeFactor);

        // Charred volcanic basalt rock ripples & ropey pahoehoe lava folds
        float foldA =
          vWorldPos.x * 0.92 + vWorldPos.z * 0.58 +
          sin(vWorldPos.z * 0.16 + vWorldPos.x * 0.06) * 2.4;
        float foldB =
          vWorldPos.x * 0.52 - vWorldPos.z * 0.88 +
          cos(vWorldPos.x * 0.15 - vWorldPos.z * 0.08) * 2.0;
        float microPumice =
          sin(vWorldPos.x * 2.65 - vWorldPos.z * 2.25) * 0.05;
        float rockSlopeX = cos(foldA) * 0.115 + microPumice;
        float rockSlopeZ = sin(foldB) * 0.10 - microPumice * 0.7;

        // Sharp stratified columnar faceting on steep caldera cliff walls
        float cliffFacet =
          cos(vWorldPos.y * 2.45 + sin(vWorldPos.x * 0.09) * 1.5) * 0.105 * (1.0 - floorMask);

        vec3 perturbedN = normalize(
          N + vec3(
            rockSlopeX * floorMask + cliffFacet,
            0.0,
            rockSlopeZ * floorMask
          )
        );

        float ndl = dot(perturbedN, uSunDir);
        float sunLit = smoothstep(-0.22, 0.68, ndl);

        // Stratified dark-basalt steep caldera cliffs with ember-lit undersides
        float strata =
          sin(vWorldPos.y * 2.25 + sin(vWorldPos.x * 0.08 + vWorldPos.z * 0.07) * 1.7) * 0.5 + 0.5;
        vec3 cliffRock = mix(uCliffDark, uCliffStrata, smoothstep(0.30, 0.78, strata));
        cliffRock *= mix(0.64, 1.12, sunLit);

        // Fiery molten under-glow bouncing off lower caldera cliff walls & steep overhangs
        float underLit =
          clamp(0.72 - N.y * 0.85, 0.0, 1.0) *
          (1.0 - smoothstep(-2.0, 15.5, vWorldPos.y));
        float bouncePulse =
          0.80 + 0.20 * sin(uTime * 1.9 + vWorldPos.x * 0.08 - vWorldPos.z * 0.07);
        vec3 emberUnderGlow = uLavaGlow * underLit * (1.0 - floorMask) * bouncePulse * 0.56;
        vec3 cliffColor = cliffRock + emberUnderGlow;

        // Charred volcanic valley floor with ash-toned ridges & deep obsidian troughs
        float ashPatch =
          sin(vWorldPos.x * 0.055 + vWorldPos.z * 0.048) *
          cos(vWorldPos.x * 0.038 - vWorldPos.z * 0.064) * 0.5 + 0.5;
        vec3 floorColor = mix(uBasaltShadow, uBasaltLight * (0.86 + ashPatch * 0.28), sunLit);

        vec3 baseColor = mix(cliffColor, floorColor, floorMask);

        // Animated pulsing glowing molten-orange lava fissure veins cracking across the valley floor
        vec2 warp = vec2(
          sin(vWorldPos.z * 0.085 + vWorldPos.x * 0.04) * 2.6,
          cos(vWorldPos.x * 0.08 - vWorldPos.z * 0.045) * 2.6
        );
        vec2 fp = vWorldPos.xz * 0.135 + warp * 0.34;
        float crackA = 1.0 - abs(sin(fp.x + sin(fp.y * 1.35) * 0.9));
        float crackB = 1.0 - abs(sin(fp.y * 1.15 - cos(fp.x * 1.25) * 0.85));
        float primaryVein = pow(max(crackA, 0.0001), 9.0);
        float secondaryVein = pow(max(crackB, 0.0001), 12.0) * 0.72;
        float rawCrack = clamp(primaryVein + secondaryVein, 0.0, 1.0);

        float basinMagma = 1.0 - smoothstep(1.5, 16.0, vWorldPos.y);
        float radialWave = sin(uTime * 2.3 - length(vWorldPos.xz) * 0.075 + sin(vWorldPos.x * 0.11) * 1.8);
        float fissurePulse = 0.76 + 0.24 * radialWave;
        float lavaMask = rawCrack * (floorMask * 0.86 + 0.14) * (0.32 + 0.68 * basinMagma);
        float lavaIntensity = lavaMask * fissurePulse;

        // Wide heat bloom halo around fissures + white-gold incandescent molten cores
        float fissureHalo = pow(max(max(crackA, crackB), 0.0001), 3.2) * (0.22 + 0.55 * basinMagma) * floorMask;
        vec3 lavaColor = mix(uLavaGlow, uLavaHot, smoothstep(0.32, 0.88, lavaIntensity));
        baseColor += uLavaGlow * fissureHalo * 0.28 * fissurePulse;
        baseColor = mix(baseColor, lavaColor * 1.35, clamp(lavaIntensity * 1.15, 0.0, 1.0));

        // Glossy obsidian glass specular glints catching ember-dusk light
        vec3 H = normalize(uSunDir + V);
        float ndh = max(dot(perturbedN, H), 0.0001);
        float obsidianSpec = pow(ndh, 32.0) * 0.22 * (1.0 - lavaIntensity);
        float glassCell = hash21(floor(vWorldPos.xz * 2.4));
        float glassGlint = step(0.86, glassCell) * pow(ndh, 46.0) * 0.65 * (1.0 - lavaIntensity);
        baseColor += mix(uLavaGlow, uLavaHot, 0.55) * (obsidianSpec + glassGlint);

        // Seamless smoky ember-dusk caldera horizon fog
        float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
        float emberHorizonAlign = pow(max(dot(-V, uSunDir), 0.0001), 2.8);
        vec3 emberFog = mix(uFogColor, mix(uFogColor, uLavaGlow, 0.34), emberHorizonAlign * 0.48);
        vec3 finalColor = mix(baseColor, emberFog, fogFactor);

        gl_FragColor = vec4(finalColor, 1.0);
      }
    `,
  });
}

/**
 * Bespoke organic GLSL Arena Floor Shader for each land biome (zero recolored tiles!):
 * - desert (0): wind-rippled golden desert sand, sunlit micro-dunes, warm sandstone dust, sparkle glints
 * - tundra (1): translucent cracked frozen glacial lake ice, deep blue frost fissures, drifting white snowbanks
 * - rainforest (2): rich mossy jungle loam, creeping root patterns, emerald moss patches, animated dappled canopy light
 * - alpine (3): sunlit emerald highland grass meadow, colorful wildflowers, pale gravel paths, smooth granite patches
 * - volcanic (4): cracked dark charred basalt crust split by slowly pulsing molten magma veins & drifting ash
 */
export function createArenaFloorMaterial(
  mode: TerrainMode,
): THREE.ShaderMaterial {
  const modeIndex =
    mode === 'desert'
      ? 0
      : mode === 'tundra'
        ? 1
        : mode === 'rainforest'
          ? 2
          : mode === 'alpine'
            ? 3
            : 4;

  return new THREE.ShaderMaterial({
    uniforms: {
      uMode: { value: modeIndex },
      uTime: { value: 0.0 },
      uArenaRadius: { value: ARENA_RADIUS },
      uSunDir: { value: new THREE.Vector3(0.5, 0.72, -0.48).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform int uMode;
      uniform float uTime;
      uniform float uArenaRadius;
      uniform vec3 uSunDir;

      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.53);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = mat2(0.8, 0.6, -0.6, 0.8) * p * 2.02;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        float dist = length(wp);
        float edgeNorm = clamp(dist / uArenaRadius, 0.0, 1.0);
        vec3 col = vec3(0.8);

        if (uMode == 0) {
          // DESERT: Wind-rippled sunlit sand + half-buried weathered temple stones near center
          float duneSwell = fbm(wp * 0.065);
          float ripple = sin(wp.x * 1.45 + wp.y * 0.85 + duneSwell * 4.8) * 0.5 + 0.5;
          float fineGrain = vnoise(wp * 3.8);
          vec3 sandWarm = vec3(0.93, 0.78, 0.55);
          vec3 sandShade = vec3(0.76, 0.56, 0.39);
          vec3 sandBright = vec3(0.98, 0.86, 0.64);
          col = mix(sandShade, sandWarm, smoothstep(0.22, 0.82, duneSwell * 0.75 + ripple * 0.32));
          col = mix(col, sandBright, smoothstep(0.68, 0.96, ripple) * 0.36);
          col += (fineGrain - 0.5) * 0.045;

          // Subtle half-buried sun-bleached stone ring at inner sanctuary (r < 11)
          float innerPlaza = 1.0 - smoothstep(7.5, 12.0, dist);
          float stonePatch = smoothstep(0.45, 0.72, fbm(wp * 0.35 + 4.2)) * innerPlaza;
          vec3 weatheredStone = vec3(0.84, 0.71, 0.53);
          col = mix(col, weatheredStone, stonePatch * 0.55);

          // Sparkly sunlit silica glints
          float glint = step(0.92, hash21(floor(wp * 2.6))) * smoothstep(0.5, 1.0, ripple);
          col += vec3(1.0, 0.93, 0.72) * glint * 0.25;
        } else if (uMode == 1) {
          // FROZEN TUNDRA: Cracked translucent blue frozen lake ice + drifting white snowbanks
          float n1 = fbm(wp * 0.075);
          float n2 = fbm(wp * 0.22 + vec2(3.1, -2.4));
          vec3 deepIce = vec3(0.32, 0.60, 0.82);
          vec3 clearIce = vec3(0.64, 0.85, 0.96);
          vec3 snowBank = vec3(0.93, 0.97, 1.00);

          // Crisp glacial ice fracture network
          vec2 warp = wp * 0.24 + vec2(n1, n2) * 1.4;
          float crackA = 1.0 - abs(sin(warp.x + sin(warp.y * 1.3)));
          float crackB = 1.0 - abs(sin(warp.y * 1.2 - cos(warp.x * 1.15)));
          float cracks = pow(max(crackA, crackB), 14.0);

          col = mix(deepIce, clearIce, smoothstep(0.25, 0.78, n1 * 0.65 + n2 * 0.35));
          // White frost crack lines gleaming inside the lake ice
          col = mix(col, vec3(0.95, 0.99, 1.0), cracks * 0.72);
          // Organic wind-blown snowbanks accumulating toward outer edges & drifts
          float snowMask = smoothstep(0.46, 0.74, n1 * 0.75 + edgeNorm * 0.48);
          float sastrugi = sin(wp.x * 1.1 - wp.y * 0.65 + n2 * 3.0) * 0.04;
          col = mix(col, snowBank + sastrugi, snowMask);
        } else if (uMode == 2) {
          // DENSE RAINFOREST: Rich mossy jungle loam, creeping vine-roots & dappled canopy sunlight
          float loamN = fbm(wp * 0.085);
          float mossN = fbm(wp * 0.21 + vec2(7.3, -4.1));
          vec3 wetSoil = vec3(0.24, 0.21, 0.14);
          vec3 deepMoss = vec3(0.15, 0.38, 0.19);
          vec3 brightMoss = vec3(0.29, 0.56, 0.24);
          vec3 rootWood = vec3(0.32, 0.22, 0.13);

          col = mix(wetSoil, deepMoss, smoothstep(0.24, 0.68, loamN));
          col = mix(col, brightMoss, smoothstep(0.52, 0.85, mossN) * 0.78);

          // Creeping organic tree-root veins spreading across the jungle floor
          vec2 rWarp = wp * 0.18 + vec2(loamN, mossN) * 2.1;
          float rootLine = pow(max(1.0 - abs(sin(rWarp.x * 0.9 + sin(rWarp.y))), 0.0), 12.0);
          col = mix(col, rootWood, rootLine * 0.45);

          // Animated golden-emerald dappled sunlight filtering through swaying jungle canopy
          float canopyDapple = fbm(wp * 0.15 + vec2(uTime * 0.06, -uTime * 0.04));
          float sunSpots = smoothstep(0.54, 0.78, canopyDapple);
          col += vec3(0.22, 0.26, 0.10) * sunSpots;
        } else if (uMode == 3) {
          // ALPINE VALLEY: Sunlit highland grass meadow, wildflowers, gravel trail & granite patches
          float meadowN = fbm(wp * 0.075);
          float detailN = fbm(wp * 0.28 + vec2(-5.2, 2.7));
          vec3 lushGrass = vec3(0.32, 0.62, 0.29);
          vec3 sunlitGrass = vec3(0.52, 0.74, 0.34);
          vec3 granite = vec3(0.64, 0.67, 0.70);
          vec3 trailDirt = vec3(0.68, 0.62, 0.50);

          col = mix(lushGrass, sunlitGrass, smoothstep(0.28, 0.76, meadowN));
          // Winding pale alpine footpath loop around r ≈ 16
          float pathDist = abs(dist - 16.0 - sin(atan(wp.y, wp.x) * 3.0) * 3.2);
          float pathMask = 1.0 - smoothstep(1.2, 3.2, pathDist);
          col = mix(col, trailDirt, pathMask * 0.58);
          // Smooth granite outcrops near the outer edge & rocky patches
          float rockMask = smoothstep(0.64, 0.82, detailN * 0.75 + edgeNorm * 0.32);
          col = mix(col, granite, rockMask * 0.82);

          // Tiny colorful alpine wildflowers scattered across the grass (buttercup gold, sky-blue, white)
          vec2 cell = floor(wp * 1.65);
          vec2 fCell = fract(wp * 1.65) - 0.5;
          float rnd = hash21(cell);
          float dotMask = smoothstep(0.22, 0.06, length(fCell)) * (1.0 - rockMask) * (1.0 - pathMask);
          if (rnd > 0.87) {
            col = mix(col, vec3(0.99, 0.86, 0.25), dotMask * 0.9);
          } else if (rnd > 0.77) {
            col = mix(col, vec3(0.98, 0.98, 1.00), dotMask * 0.85);
          } else if (rnd > 0.70) {
            col = mix(col, vec3(0.56, 0.76, 0.99), dotMask * 0.85);
          }
        } else {
          // VOLCANIC ERUPTION: Cracked dark charred basalt crust + pulsing glowing molten lava veins!
          float ashN = fbm(wp * 0.09);
          float crustN = fbm(wp * 0.28 + vec2(2.4, 5.1));
          vec3 obsidian = vec3(0.14, 0.11, 0.14);
          vec3 basaltAsh = vec3(0.26, 0.22, 0.24);
          col = mix(obsidian, basaltAsh, smoothstep(0.32, 0.78, ashN * 0.7 + crustN * 0.3));

          // Cracked glowing magma fissure grid
          vec2 warp = vec2(fbm(wp * 0.14), fbm(wp * 0.14 + vec2(4.2, -3.1))) * 2.4;
          vec2 fp = wp * 0.19 + warp * 0.45;
          float crackA = 1.0 - abs(sin(fp.x + sin(fp.y * 1.3)));
          float crackB = 1.0 - abs(sin(fp.y * 1.15 - cos(fp.x * 1.2)));
          float fissure = pow(max(crackA, crackB), 10.0);
          float halo = pow(max(crackA, crackB), 3.4);

          float pulse = 0.76 + 0.24 * sin(uTime * 2.4 - dist * 0.14 + ashN * 4.0);
          vec3 lavaRed = vec3(0.96, 0.28, 0.05);
          vec3 lavaHot = vec3(1.00, 0.78, 0.24);
          col += lavaRed * halo * 0.28 * pulse;
          col = mix(col, mix(lavaRed, lavaHot, smoothstep(0.35, 0.9, fissure)), clamp(fissure * 1.15 * pulse, 0.0, 1.0));
        }

        // Subtle rim bevel darkening right at arena boundary so playable edge reads crisply
        float rimFade = smoothstep(0.90, 1.0, edgeNorm);
        col *= mix(1.0, 0.76, rimFade);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}




