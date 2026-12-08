import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { DESERT_BIOME } from './biomes/desert';
import type { BiomeConfig } from './biomes/types';
import {
  buildBiomeWorld,
  type AmbientFlier,
  type BannerVisual,
  type BiomeBuildContext,
  type DisposableResource,
  type GateVisual,
  type TorchVisual,
} from './biomeSceneBuilders';
import { PALETTE } from './constants';
import { generateBiomeEnvironmentMap } from './pbrEnvironment';
import { getGlowSpriteTexture } from './textures';
import type { ScreenPoint } from './types';

export class ArenaScene {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;

  private readonly cameraTarget = new THREE.Vector3(0, 0, 0);
  private readonly desiredCameraPos = new THREE.Vector3();
  private readonly desiredLookAt = new THREE.Vector3();
  private readonly projectVec = new THREE.Vector3();

  private readonly bgColor = new THREE.Color(PALETTE.fogWarm);
  private readonly fog: THREE.Fog;
  private baseFogNear = 68;
  private baseFogFar = 195;
  private readonly glowTex: THREE.CanvasTexture;

  private readonly persistentDisposables: DisposableResource[] = [];
  private readonly biomeGroup = new THREE.Group();
  private readonly biomeDisposables = new Set<DisposableResource>();

  private readonly gateVisuals: GateVisual[] = [];
  private readonly torchVisuals: TorchVisual[] = [];
  private readonly bannerVisuals: BannerVisual[] = [];
  private readonly swayProps: THREE.Object3D[] = [];
  private readonly ambientFliers: AmbientFlier[] = [];
  private readonly customUpdaters: Array<(dt: number, animTime: number) => void> = [];

  private hemiLight!: THREE.HemisphereLight;
  private dirLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private skyMat!: THREE.ShaderMaterial;
  private sunMat!: THREE.MeshBasicMaterial;
  private sunHaloMat!: THREE.SpriteMaterial;
  private composer!: EffectComposer;
  private bloomPass!: UnrealBloomPass;
  private composerTarget!: THREE.WebGLRenderTarget;
  private biomeEnvTarget: THREE.WebGLRenderTarget | null = null;

  private shakeIntensity = 0;
  private animTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = this.bgColor;
    this.fog = new THREE.Fog(PALETTE.fogWarm, 68, 195);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / window.innerHeight,
      0.1,
      340,
    );

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    // Shared singleton glow sprite texture (owned by textures.ts cache — never disposed here)
    this.glowTex = getGlowSpriteTexture();

    this.setupLighting();
    this.buildSkyDome();
    this.setupPostProcessing();

    this.scene.add(this.biomeGroup);
    this.loadBiome(DESERT_BIOME);

    this.snapCameraTo(0, 0);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
  }

  /**
   * Hot-swaps the entire 3D arena, exterior vista, sky dome, fog, HDR IBL
   * environment map, and lighting to the target biome with zero GPU memory leaks.
   */
  public loadBiome(config: BiomeConfig): void {
    this.clearBiome();

    const atm = config.atmosphere;
    this.bgColor.setHex(atm.fogColor);
    this.fog.color.setHex(atm.fogColor);
    this.baseFogNear = atm.fogNear;
    this.baseFogFar = atm.fogFar;
    this.fog.near = atm.fogNear;
    this.fog.far = atm.fogFar;

    (this.skyMat.uniforms.uZenith.value as THREE.Color).setHex(atm.skyZenith);
    (this.skyMat.uniforms.uMid.value as THREE.Color).setHex(atm.skyMid);
    (this.skyMat.uniforms.uHorizon.value as THREE.Color).setHex(atm.skyHorizon);

    this.sunMat.color.setHex(atm.sunCore);
    this.sunHaloMat.color.setHex(atm.sunHalo);

    this.hemiLight.color.setHex(atm.hemiSky);
    this.hemiLight.groundColor.setHex(atm.hemiGround);
    this.hemiLight.intensity = 1.12;
    this.dirLight.color.setHex(atm.dirColor);
    this.dirLight.intensity = atm.dirIntensity * 1.12;
    this.rimLight.color.setHex(atm.rimColor);
    this.rimLight.intensity = atm.rimIntensity * 1.18;

    // Bake vibrant Zelda-style sky/sun HDR environment map for PBR reflections & sky bounce
    if (this.biomeEnvTarget) {
      this.biomeEnvTarget.dispose();
    }
    this.biomeEnvTarget = generateBiomeEnvironmentMap(this.renderer, config);
    this.scene.environment = this.biomeEnvTarget.texture;
    this.scene.environmentIntensity = config.id === 'volcanic' ? 0.92 : 1.08;

    // Subtle per-biome bloom tuning (slightly richer glow in Volcanic & Tundra crystals)
    this.bloomPass.strength =
      config.id === 'volcanic' ? 0.42 : config.id === 'tundra' ? 0.34 : 0.3;
    this.bloomPass.threshold = config.id === 'tundra' ? 0.92 : 0.86;

    const ctx: BiomeBuildContext = {
      root: this.biomeGroup,
      glowTex: this.glowTex,
      track: <T extends DisposableResource>(resource: T): T => {
        this.biomeDisposables.add(resource);
        return resource;
      },
      gateVisuals: this.gateVisuals,
      torchVisuals: this.torchVisuals,
      bannerVisuals: this.bannerVisuals,
      swayProps: this.swayProps,
      ambientFliers: this.ambientFliers,
      customUpdaters: this.customUpdaters,
    };

    buildBiomeWorld(config, ctx);
  }

  /** Smoothly scales fog distance (e.g. <1 during Desert Sandstorms or Tundra Blizzards). */
  public setFogVisibilityFactor(factor: number): void {
    const clamped = Math.max(0.45, Math.min(1, factor));
    this.fog.near = this.baseFogNear * clamped;
    this.fog.far = this.baseFogFar * clamped;
  }

  public addShake(intensity: number): void {
    this.shakeIntensity = Math.min(0.85, Math.max(this.shakeIntensity, intensity));
  }

  public pulseGate(gateIndex: number, duration = 1.2): void {
    const gate = this.gateVisuals[gateIndex];
    if (gate) {
      gate.pulseTimer = Math.max(gate.pulseTimer, duration);
    }
  }

  /**
   * Returns the screen-projected location of the nearest active off-screen pulsing portal
   * so the HUD can display a subtle edge-of-screen warning indicator.
   */
  public getOffscreenPulsingGateScreenPos(
    playerX: number,
    playerZ: number,
  ): ScreenPoint | null {
    let closest: GateVisual | null = null;
    let bestDistSq = Infinity;
    for (const gate of this.gateVisuals) {
      if (gate.pulseTimer <= 0) continue;
      const dx = gate.x - playerX;
      const dz = gate.z - playerZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        closest = gate;
      }
    }
    if (!closest) return null;
    const pt = this.projectToScreen(closest.x, 2.2, closest.z);
    return pt.onScreen ? null : pt;
  }

  public updateCamera(targetX: number, targetZ: number, dt: number): void {
    this.animTime += dt;

    const isPortrait = window.innerHeight > window.innerWidth;
    const height = isPortrait ? 29.5 : 23.0;
    const zOffset = isPortrait ? 18.8 : 15.5;
    const followFactor = 0.9;

    this.desiredCameraPos.set(
      targetX * followFactor,
      height,
      targetZ * followFactor + zOffset,
    );
    this.desiredLookAt.set(targetX * 0.95, 0, targetZ * 0.95);

    const smooth = 1 - Math.exp(-6.2 * dt);
    this.camera.position.lerp(this.desiredCameraPos, smooth);
    this.cameraTarget.lerp(this.desiredLookAt, smooth);

    if (this.shakeIntensity > 0.005) {
      const ox = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      const oz = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      this.camera.position.x += ox;
      this.camera.position.z += oz;
      this.shakeIntensity *= Math.exp(-10 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.lookAt(this.cameraTarget);

    const snapX = Math.round(targetX * 0.5) * 2;
    const snapZ = Math.round(targetZ * 0.5) * 2;
    this.dirLight.position.set(snapX + 26, 25, snapZ - 20);
    this.dirLight.target.position.set(snapX, 0, snapZ);
    this.dirLight.target.updateMatrixWorld();

    this.updateAmbientEffects(dt);
  }

  public snapCameraTo(targetX: number, targetZ: number): void {
    const isPortrait = window.innerHeight > window.innerWidth;
    const height = isPortrait ? 29.5 : 23.0;
    const zOffset = isPortrait ? 18.8 : 15.5;
    const followFactor = 0.9;

    this.shakeIntensity = 0;
    this.camera.position.set(
      targetX * followFactor,
      height,
      targetZ * followFactor + zOffset,
    );
    this.cameraTarget.set(targetX * 0.95, 0, targetZ * 0.95);
    this.camera.lookAt(this.cameraTarget);
  }

  public projectToScreen(x: number, y: number, z: number): ScreenPoint {
    this.projectVec.set(x, y, z).project(this.camera);
    const inFront = this.projectVec.z < 1;
    const sx = (this.projectVec.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-this.projectVec.y * 0.5 + 0.5) * window.innerHeight;
    const pad = 28;
    const onScreen =
      inFront &&
      sx >= pad &&
      sx <= window.innerWidth - pad &&
      sy >= pad &&
      sy <= window.innerHeight - pad;

    return { x: sx, y: sy, inFront, onScreen };
  }

  public render(): void {
    this.composer.render();
  }

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);

    this.clearBiome();
    if (this.biomeEnvTarget) {
      this.biomeEnvTarget.dispose();
      this.biomeEnvTarget = null;
    }
    this.scene.environment = null;

    this.composer.dispose();
    this.composerTarget.dispose();

    for (const item of this.persistentDisposables) {
      item.dispose();
    }
    this.persistentDisposables.length = 0;

    this.renderer.dispose();
  }

  private clearBiome(): void {
    this.biomeGroup.clear();
    for (const item of this.biomeDisposables) {
      item.dispose();
    }
    this.biomeDisposables.clear();

    this.gateVisuals.length = 0;
    this.torchVisuals.length = 0;
    this.bannerVisuals.length = 0;
    this.swayProps.length = 0;
    this.ambientFliers.length = 0;
    this.customUpdaters.length = 0;
  }

  private updateAmbientEffects(dt: number): void {
    for (const torch of this.torchVisuals) {
      const f =
        1 +
        Math.sin(this.animTime * 13 + torch.phase) * 0.14 +
        Math.cos(this.animTime * 21 + torch.phase * 1.7) * 0.08;
      torch.outerFlame.scale.set(0.95 + (f - 1) * 0.5, f, 0.95 + (f - 1) * 0.5);
      torch.innerFlame.scale.set(1, 0.9 + (f - 1) * 0.7, 1);
      torch.outerFlame.rotation.y += dt * 2.2;
      torch.halo.scale.setScalar(2.6 * (0.94 + (f - 1) * 0.6));
      torch.groundPool.scale.setScalar(0.96 + (f - 1) * 0.45);
      torch.groundPoolMat.opacity = 0.28 + (f - 1) * 0.22;

      if (torch.bobGroup) {
        const baseY = torch.baseY ?? 0;
        torch.bobGroup.position.y =
          baseY + Math.sin(this.animTime * 2.1 + torch.phase) * 0.14;
        torch.bobGroup.rotation.z =
          Math.sin(this.animTime * 1.6 + torch.phase) * 0.06;
        torch.bobGroup.rotation.x =
          Math.cos(this.animTime * 1.35 + torch.phase) * 0.05;
      }
    }

    for (const banner of this.bannerVisuals) {
      const pos = banner.mesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const flex = Math.max(0, 0.5 - y / 2.2);
        const wave =
          Math.sin(this.animTime * 4.4 + y * 2.2 + banner.phase) * 0.18 * flex;
        pos.setZ(i, banner.baseZ[i] + wave);
      }
      pos.needsUpdate = true;
    }

    this.swayProps.forEach((prop, idx) => {
      prop.rotation.z = Math.sin(this.animTime * 1.3 + idx * 1.9) * 0.065;
      prop.rotation.x = Math.cos(this.animTime * 1.0 + idx) * 0.04;
    });

    for (const flier of this.ambientFliers) {
      flier.angle += flier.speed * dt;
      flier.flapPhase += dt * 5.2;
      const hx = Math.cos(flier.angle) * flier.orbitRadius;
      const hz = Math.sin(flier.angle) * flier.orbitRadius;
      flier.group.position.set(
        hx,
        flier.altitude + Math.sin(this.animTime * 0.9 + flier.orbitRadius) * 1.2,
        hz,
      );
      flier.group.rotation.y = -flier.angle;
      const flap = Math.sin(flier.flapPhase) * 0.28;
      flier.leftWing.rotation.z = flap;
      flier.rightWing.rotation.z = -flap;
    }

    for (const gate of this.gateVisuals) {
      const surging = gate.pulseTimer > 0;
      gate.vortex.rotation.z -= dt * (surging ? 4.8 : 1.0);
      gate.runePad.rotation.z += dt * (surging ? 2.6 : 0.4);
      gate.crystal.rotation.y += dt * (surging ? 5.6 : 1.1);

      if (surging) {
        gate.pulseTimer = Math.max(0, gate.pulseTimer - dt);
        const pulse = 1 + Math.sin(this.animTime * 16) * 0.16;
        gate.crystal.scale.setScalar(1.3 * pulse);
        gate.material.emissiveIntensity = 1.45;
        gate.halo.scale.setScalar(3.1 * pulse);
        gate.vortex.scale.setScalar(1.18 * pulse);
        gate.vortexMat.opacity = 0.95;
        gate.runePad.scale.setScalar(1.35 * pulse);
        gate.runePadMat.opacity = 0.85;
      } else {
        gate.crystal.scale.setScalar(1);
        gate.material.emissiveIntensity = 0.35;
        gate.halo.scale.setScalar(1.3);
        gate.vortex.scale.setScalar(0.88);
        gate.vortexMat.opacity = 0.42;
        gate.runePad.scale.setScalar(1.0);
        gate.runePadMat.opacity = 0.25;
      }
    }

    for (const updater of this.customUpdaters) {
      updater(dt, this.animTime);
    }
  }

  private setupLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0xa390c4, 0xd49b6a, 1.12);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffd28f, 1.75);
    this.dirLight.position.set(26, 25, -20);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 2048;
    this.dirLight.shadow.mapSize.height = 2048;
    this.dirLight.shadow.camera.near = 6;
    this.dirLight.shadow.camera.far = 105;
    const bound = 34;
    this.dirLight.shadow.camera.left = -bound;
    this.dirLight.shadow.camera.right = bound;
    this.dirLight.shadow.camera.top = bound;
    this.dirLight.shadow.camera.bottom = -bound;
    this.dirLight.shadow.bias = -0.00035;
    this.dirLight.shadow.normalBias = 0.028;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    this.rimLight = new THREE.DirectionalLight(0x8884cc, 0.64);
    this.rimLight.position.set(-24, 15, 26);
    this.scene.add(this.rimLight);
  }

  private setupPostProcessing(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const pixelRatio = Math.min(window.devicePixelRatio, 2);

    // WebGL2 MSAA HalfFloat render target keeps edges anti-aliased & preserves HDR highlights for bloom
    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    this.composerTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * pixelRatio)),
      Math.max(1, Math.floor(height * pixelRatio)),
      {
        type: THREE.HalfFloatType,
        samples: isWebGL2 ? 4 : 0,
      },
    );

    this.composer = new EffectComposer(this.renderer, this.composerTarget);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);

    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.32, // vibrant subtle glow on magic, weapons, embers, beacons & portals
      0.55, // soft Nintendo/Zelda bloom radius
      0.86, // threshold preserves bright sky/snow without blowing out highlights
    );
    this.composer.addPass(this.bloomPass);

    const outputPass = new OutputPass();
    this.composer.addPass(outputPass);
  }

  private buildSkyDome(): void {
    const skyGeo = new THREE.SphereGeometry(265, 24, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: new THREE.Color(PALETTE.skyZenith) },
        uMid: { value: new THREE.Color(PALETTE.skyMid) },
        uHorizon: { value: new THREE.Color(PALETTE.skyHorizon) },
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
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
          col = mix(col, uZenith, smoothstep(0.24, 0.78, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(skyDome);

    const sunGeo = new THREE.CircleGeometry(18, 32);
    this.sunMat = new THREE.MeshBasicMaterial({
      color: PALETTE.sunCore,
      fog: false,
      transparent: true,
      opacity: 0.96,
    });
    const sunDisc = new THREE.Mesh(sunGeo, this.sunMat);
    sunDisc.position.set(22, 34, -185);
    this.scene.add(sunDisc);

    this.sunHaloMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0xffc66e,
      transparent: true,
      opacity: 0.74,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const sunHalo = new THREE.Sprite(this.sunHaloMat);
    sunHalo.position.set(22, 34, -188);
    sunHalo.scale.set(96, 96, 1);
    this.scene.add(sunHalo);

    this.persistentDisposables.push(
      skyGeo,
      this.skyMat,
      sunGeo,
      this.sunMat,
      this.sunHaloMat,
    );
  }

  private readonly handleResize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const pixelRatio = Math.min(window.devicePixelRatio, 2);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  };
}
