import * as THREE from 'three';
import { ARENA_RADIUS, PALETTE } from './constants';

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

