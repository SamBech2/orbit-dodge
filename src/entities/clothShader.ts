import * as THREE from 'three';

export interface JourneyClothHandle {
  material: THREE.MeshStandardMaterial;
  update: (dt: number, windStrength: number) => void;
}

export interface JourneyClothOptions {
  color: number;
  map?: THREE.Texture;
  alphaMap?: THREE.Texture;
  alphaTest?: number;
  emissive?: number;
  emissiveIntensity?: number;
  rimColor?: number;
  rimStrength?: number;
  roughness?: number;
  metalness?: number;
  waveAmplitude?: number;
  /** True if uv.y = 0 is the free billowing bottom hem (e.g. bottom-to-top LatheGeometry). */
  hemAtZeroV?: boolean;
  doubleSided?: boolean;
}

/**
 * Creates a MeshStandardMaterial augmented via onBeforeCompile with:
 *  1) Smooth wind & movement-reactive cloth billowing along the robe/cloak hem
 *  2) Subtle warm Golden Hour Fresnel rim-light so minimalist silhouettes glow
 *     cleanly against the desert sand (Journey / Monument Valley aesthetic).
 */
export function createJourneyClothMaterial(
  opts: JourneyClothOptions,
): JourneyClothHandle {
  const uniforms = {
    uClothTime: { value: Math.random() * 20 },
    uClothWind: { value: 0.35 },
    uWaveAmp: { value: opts.waveAmplitude ?? 0.085 },
    uHemAtZero: { value: opts.hemAtZeroV !== false ? 1.0 : 0.0 },
    uRimColor: { value: new THREE.Color(opts.rimColor ?? 0xffcf87) },
    uRimStrength: { value: opts.rimStrength ?? 0.36 },
  };

  const material = new THREE.MeshStandardMaterial({
    color: opts.color,
    map: opts.map ?? null,
    alphaMap: opts.alphaMap ?? null,
    alphaTest: opts.alphaTest ?? 0,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    roughness: opts.roughness ?? 0.72,
    metalness: opts.metalness ?? 0.06,
    side: opts.doubleSided !== false ? THREE.DoubleSide : THREE.FrontSide,
  });

  material.customProgramCacheKey = () => 'journey-cloth-v1';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uClothTime = uniforms.uClothTime;
    shader.uniforms.uClothWind = uniforms.uClothWind;
    shader.uniforms.uWaveAmp = uniforms.uWaveAmp;
    shader.uniforms.uHemAtZero = uniforms.uHemAtZero;
    shader.uniforms.uRimColor = uniforms.uRimColor;
    shader.uniforms.uRimStrength = uniforms.uRimStrength;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uClothTime;
        uniform float uClothWind;
        uniform float uWaveAmp;
        uniform float uHemAtZero;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_UV
          float hemFactor = mix(uv.y, 1.0 - uv.y, uHemAtZero);
          hemFactor = clamp(hemFactor, 0.0, 1.0);
          float billow = hemFactor * hemFactor;
          float phase = uClothTime * (2.6 + uClothWind * 2.4);
          float waveA = sin(phase + position.x * 5.2 + position.z * 4.1);
          float waveB = cos(phase * 1.37 - position.z * 6.0 + position.x * 2.8);
          float amp = uWaveAmp * (0.45 + uClothWind * 1.15) * billow;
          transformed.x += waveA * amp;
          transformed.z += waveB * amp - uClothWind * 0.14 * billow;
        #endif`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRimColor;
        uniform float uRimStrength;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 rimViewDir = normalize(vViewPosition);
        float rimNdotV = clamp(abs(dot(normalize(normal), rimViewDir)), 0.0, 1.0);
        float rimGlow = pow(1.0 - rimNdotV, 2.6) * uRimStrength;
        totalEmissiveRadiance += uRimColor * rimGlow;`,
      );
  };

  return {
    material,
    update: (dt: number, windStrength: number) => {
      uniforms.uClothTime.value += dt;
      uniforms.uClothWind.value +=
        (windStrength - uniforms.uClothWind.value) * Math.min(1, dt * 8);
    },
  };
}
