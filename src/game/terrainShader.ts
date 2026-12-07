import * as THREE from 'three';
import { PALETTE } from './constants';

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
