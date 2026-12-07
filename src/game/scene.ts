import * as THREE from 'three';
import {
  getArcaneVortexTexture,
  getRuneCircleTexture,
} from './charTextures';
import {
  ARENA_ARCHWAYS,
  ARENA_RADIUS,
  ARENA_WALLS,
  OASIS_PALMS,
  OASIS_POOL,
  PALETTE,
  SPAWN_GATES,
  TORCH_POSITIONS,
} from './constants';
import {
  createBannerTexture,
  createOasisWaterTexture,
  createSandstoneFlagstoneTextures,
  createWeatheredStoneTextures,
  createWindSandTextures,
  getGlowSpriteTexture,
} from './textures';
import { createDesertTerrainMaterial } from './terrainShader';
import type { ScreenPoint } from './types';

interface GateVisual {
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

interface TorchVisual {
  outerFlame: THREE.Mesh;
  innerFlame: THREE.Mesh;
  halo: THREE.Sprite;
  groundPool: THREE.Mesh;
  groundPoolMat: THREE.MeshBasicMaterial;
  phase: number;
}

interface BannerVisual {
  mesh: THREE.Mesh;
  baseZ: Float32Array;
  phase: number;
}

interface SandStreak {
  mesh: THREE.Mesh;
  speed: number;
  baseY: number;
}

interface CirclingHawk {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  orbitRadius: number;
  altitude: number;
  speed: number;
  angle: number;
  flapPhase: number;
}

export class ArenaScene {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;

  private readonly cameraTarget = new THREE.Vector3(0, 0, 0);
  private readonly desiredCameraPos = new THREE.Vector3();
  private readonly desiredLookAt = new THREE.Vector3();
  private readonly projectVec = new THREE.Vector3();
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly gateVisuals: GateVisual[] = [];
  private readonly torchVisuals: TorchVisual[] = [];
  private readonly bannerVisuals: BannerVisual[] = [];
  private readonly palmCrowns: THREE.Group[] = [];
  private readonly lotusBlooms: THREE.Group[] = [];
  private readonly sandStreaks: SandStreak[] = [];
  private readonly hawks: CirclingHawk[] = [];
  private readonly sandFalls: THREE.Mesh[] = [];
  private canyonRiverTex: THREE.CanvasTexture | null = null;
  private terrainMat: THREE.ShaderMaterial | null = null;

  private dirLight!: THREE.DirectionalLight;
  private oasisWaterMesh: THREE.Mesh | null = null;
  private oasisFoamMesh: THREE.Mesh | null = null;
  private emberPoints: THREE.Points | null = null;
  private shakeIntensity = 0;
  private animTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.fogWarm);
    this.scene.fog = new THREE.Fog(PALETTE.fogWarm, 68, 195);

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
    this.renderer.toneMappingExposure = 1.08;

    const flagstoneTex = createSandstoneFlagstoneTextures();
    flagstoneTex.map.repeat.set(10, 10);
    flagstoneTex.bumpMap.repeat.set(10, 10);
    const sandTex = createWindSandTextures();
    sandTex.map.repeat.set(18, 18);
    sandTex.bumpMap.repeat.set(18, 18);
    const stoneTex = createWeatheredStoneTextures();
    const waterTex = createOasisWaterTexture();
    const bannerTex = createBannerTexture();
    const glowTex = getGlowSpriteTexture();

    this.disposables.push(
      flagstoneTex.map,
      flagstoneTex.bumpMap,
      sandTex.map,
      sandTex.bumpMap,
      stoneTex.map,
      stoneTex.bumpMap,
      waterTex,
      bannerTex,
    );

    const weatheredStoneMat = new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.16,
      roughness: 0.86,
      metalness: 0.05,
      flatShading: true,
    });
    const capStoneMat = new THREE.MeshStandardMaterial({
      color: PALETTE.pillarCap,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.09,
      roughness: 0.84,
      metalness: 0.06,
      flatShading: true,
    });
    const goldReliefMat = new THREE.MeshStandardMaterial({
      color: PALETTE.goldInlay,
      emissive: 0xb87622,
      emissiveIntensity: 0.24,
      roughness: 0.34,
      metalness: 0.55,
    });
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.82,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });

    this.disposables.push(weatheredStoneMat, capStoneMat, goldReliefMat, bannerMat);

    this.setupLighting();
    this.buildGoldenHourSkyDome(glowTex);
    this.buildArenaFloor(flagstoneTex);
    this.buildSunkenSunDialPlaza(goldReliefMat);
    this.buildBrokenArchways(weatheredStoneMat, capStoneMat, goldReliefMat, bannerMat);
    this.buildCrumblingWalls(weatheredStoneMat, capStoneMat, goldReliefMat);
    this.buildTorchBraziers(glowTex);
    this.buildOasisSanctuary(waterTex, capStoneMat, glowTex);
    this.buildPortalSpawnGates(weatheredStoneMat, capStoneMat, goldReliefMat, bannerMat, glowTex);
    this.buildDesertValleyExterior(sandTex, weatheredStoneMat, capStoneMat, goldReliefMat);
    this.buildCirclingHawks();
    this.buildGoldenEmbersAndWind();

    this.snapCameraTo(0, 0);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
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
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    for (const item of this.disposables) {
      item.dispose();
    }
    this.renderer.dispose();
  }

  private updateAmbientEffects(dt: number): void {
    if (this.emberPoints) {
      const pos = this.emberPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + dt * (0.38 + (i % 5) * 0.08);
        let x = pos.getX(i) + dt * 0.72;
        if (y > 10.5) y = 0.4;
        if (x > ARENA_RADIUS + 10) x = -(ARENA_RADIUS + 10);
        pos.setXY(i, x, y);
      }
      pos.needsUpdate = true;
    }

    for (const streak of this.sandStreaks) {
      streak.mesh.position.x += streak.speed * dt;
      streak.mesh.position.z += streak.speed * 0.25 * dt;
      streak.mesh.position.y =
        streak.baseY + Math.sin(this.animTime * 2.2 + streak.speed) * 0.14;
      if (streak.mesh.position.x > ARENA_RADIUS + 14) {
        streak.mesh.position.x = -(ARENA_RADIUS + 14);
        streak.mesh.position.z = (Math.random() - 0.5) * ARENA_RADIUS * 1.8;
      }
    }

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

    this.palmCrowns.forEach((crown, idx) => {
      crown.rotation.z = Math.sin(this.animTime * 1.3 + idx * 1.9) * 0.065;
      crown.rotation.x = Math.cos(this.animTime * 1.0 + idx) * 0.04;
    });
    this.lotusBlooms.forEach((lotus, idx) => {
      lotus.position.y = 0.06 + Math.sin(this.animTime * 2.4 + idx * 2.1) * 0.025;
      lotus.rotation.y += dt * 0.25;
    });

    if (this.oasisWaterMesh) {
      this.oasisWaterMesh.rotation.z += dt * 0.09;
    }
    if (this.oasisFoamMesh) {
      const s = 1 + Math.sin(this.animTime * 1.8) * 0.015;
      this.oasisFoamMesh.scale.setScalar(s);
    }
    if (this.terrainMat) {
      this.terrainMat.uniforms.uTime.value = this.animTime;
    }
    if (this.canyonRiverTex) {
      this.canyonRiverTex.offset.y -= dt * 0.14;
    }
    for (let i = 0; i < this.sandFalls.length; i++) {
      const sf = this.sandFalls[i];
      const sway = Math.sin(this.animTime * 4.5 + i * 1.8) * 0.06;
      sf.scale.x = 1 + sway;
      const mat = sf.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.36 + Math.sin(this.animTime * 7 + i * 2.1) * 0.08;
    }

    // Circling desert hawks soaring overhead
    for (const hawk of this.hawks) {
      hawk.angle += hawk.speed * dt;
      hawk.flapPhase += dt * 5.2;
      const hx = Math.cos(hawk.angle) * hawk.orbitRadius;
      const hz = Math.sin(hawk.angle) * hawk.orbitRadius;
      hawk.group.position.set(
        hx,
        hawk.altitude + Math.sin(this.animTime * 0.9 + hawk.orbitRadius) * 1.2,
        hz,
      );
      hawk.group.rotation.y = -hawk.angle;
      const flap = Math.sin(hawk.flapPhase) * 0.28;
      hawk.leftWing.rotation.z = flap;
      hawk.rightWing.rotation.z = -flap;
    }

    // Grand Rim Portal Archways: swirling vortex + surging ground rune ring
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
  }

  private setupLighting(): void {
    const hemiLight = new THREE.HemisphereLight(0xa390c4, 0xd49b6a, 1.04);
    this.scene.add(hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffd28f, 1.58);
    this.dirLight.position.set(26, 25, -20);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 1024;
    this.dirLight.shadow.mapSize.height = 1024;
    this.dirLight.shadow.camera.near = 6;
    this.dirLight.shadow.camera.far = 100;
    const bound = 30;
    this.dirLight.shadow.camera.left = -bound;
    this.dirLight.shadow.camera.right = bound;
    this.dirLight.shadow.camera.top = bound;
    this.dirLight.shadow.camera.bottom = -bound;
    this.dirLight.shadow.bias = -0.0007;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    const rimLight = new THREE.DirectionalLight(0x8884cc, 0.54);
    rimLight.position.set(-24, 15, 26);
    this.scene.add(rimLight);
  }

  private buildGoldenHourSkyDome(glowTex: THREE.CanvasTexture): void {
    const skyGeo = new THREE.SphereGeometry(265, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: new THREE.Color(PALETTE.skyZenith) },
        uMid: { value: new THREE.Color(PALETTE.skyMid) },
        uHorizon: { value: new THREE.Color(PALETTE.skyHorizon) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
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
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(skyDome);
    this.disposables.push(skyGeo, skyMat);

    // Giant low Golden Hour sun & luminous halo behind the northern citadel & pyramids
    const sunGeo = new THREE.CircleGeometry(18, 32);
    const sunMat = new THREE.MeshBasicMaterial({
      color: PALETTE.sunCore,
      fog: false,
      transparent: true,
      opacity: 0.96,
    });
    const sunDisc = new THREE.Mesh(sunGeo, sunMat);
    sunDisc.position.set(22, 34, -185);
    this.scene.add(sunDisc);

    const sunHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffc66e,
      transparent: true,
      opacity: 0.74,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const sunHalo = new THREE.Sprite(sunHaloMat);
    sunHalo.position.set(22, 34, -188);
    sunHalo.scale.set(96, 96, 1);
    this.scene.add(sunHalo);
    this.disposables.push(sunGeo, sunMat, sunHaloMat);
  }

  private buildArenaFloor(flagstoneTex: {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
  }): void {
    const platformGeo = new THREE.CylinderGeometry(
      ARENA_RADIUS + 0.9,
      ARENA_RADIUS + 3.0,
      2.6,
      80,
    );
    const platformMat = new THREE.MeshStandardMaterial({
      map: flagstoneTex.map,
      bumpMap: flagstoneTex.bumpMap,
      bumpScale: 0.1,
      roughness: 0.9,
      metalness: 0.03,
    });
    const platform = new THREE.Mesh(platformGeo, platformMat);
    platform.position.y = -1.3;
    platform.receiveShadow = true;
    this.scene.add(platform);
    this.disposables.push(platformGeo, platformMat);

    const rimGeo = new THREE.TorusGeometry(ARENA_RADIUS + 0.55, 0.58, 12, 80);
    const rimMat = new THREE.MeshStandardMaterial({
      color: PALETTE.arenaRim,
      roughness: 0.88,
      metalness: 0.05,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.12;
    rim.receiveShadow = true;
    rim.castShadow = true;
    this.scene.add(rim);
    this.disposables.push(rimGeo, rimMat);

    const mosaicMat = new THREE.MeshStandardMaterial({
      color: PALETTE.arenaMosaic,
      roughness: 0.92,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    this.disposables.push(mosaicMat);

    const ringRadii = [18.5, 28.0, 37.0, ARENA_RADIUS - 1.0];
    for (const r of ringRadii) {
      const ringGeo = new THREE.RingGeometry(r - 0.18, r + 0.18, 80);
      const ring = new THREE.Mesh(ringGeo, mosaicMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.018;
      ring.receiveShadow = true;
      this.scene.add(ring);
      this.disposables.push(ringGeo);
    }
  }

  private buildSunkenSunDialPlaza(
    goldReliefMat: THREE.MeshStandardMaterial,
  ): void {
    const plazaGroup = new THREE.Group();
    const plazaRadius = 8.4;

    const baseGeo = new THREE.CircleGeometry(plazaRadius, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0xdcc3a1,
      roughness: 0.92,
      metalness: 0.03,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.rotation.x = -Math.PI / 2;
    base.position.y = 0.014;
    base.receiveShadow = true;
    plazaGroup.add(base);

    const curbGeo = new THREE.TorusGeometry(plazaRadius, 0.18, 8, 48);
    const curbMat = new THREE.MeshStandardMaterial({
      color: PALETTE.pillarCap,
      roughness: 0.85,
    });
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.rotation.x = Math.PI / 2;
    curb.position.y = 0.05;
    curb.receiveShadow = true;
    plazaGroup.add(curb);

    const innerSunGeo = new THREE.RingGeometry(1.7, 2.15, 32);
    const innerSun = new THREE.Mesh(innerSunGeo, goldReliefMat);
    innerSun.rotation.x = -Math.PI / 2;
    innerSun.position.y = 0.026;
    plazaGroup.add(innerSun);

    const outerSunGeo = new THREE.RingGeometry(6.7, 7.05, 48);
    const outerSun = new THREE.Mesh(outerSunGeo, goldReliefMat);
    outerSun.rotation.x = -Math.PI / 2;
    outerSun.position.y = 0.026;
    plazaGroup.add(outerSun);

    const rayGeo = new THREE.PlaneGeometry(0.22, 14.8);
    for (let i = 0; i < 6; i++) {
      const ray = new THREE.Mesh(rayGeo, goldReliefMat);
      ray.rotation.x = -Math.PI / 2;
      ray.rotation.z = (i / 6) * Math.PI;
      ray.position.y = 0.024;
      plazaGroup.add(ray);
    }

    const glyphGeo = new THREE.CircleGeometry(0.32, 4);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const glyph = new THREE.Mesh(glyphGeo, goldReliefMat);
      glyph.rotation.x = -Math.PI / 2;
      glyph.rotation.z = a;
      glyph.position.set(Math.cos(a) * 7.65, 0.028, Math.sin(a) * 7.65);
      plazaGroup.add(glyph);
    }

    this.scene.add(plazaGroup);
    this.disposables.push(
      baseGeo,
      baseMat,
      curbGeo,
      curbMat,
      innerSunGeo,
      outerSunGeo,
      rayGeo,
      glyphGeo,
    );
  }

  private buildBrokenArchways(
    stoneMat: THREE.MeshStandardMaterial,
    capMat: THREE.MeshStandardMaterial,
    goldMat: THREE.MeshStandardMaterial,
    bannerMat: THREE.MeshStandardMaterial,
  ): void {
    const plinthGeo = new THREE.BoxGeometry(2.1, 0.58, 2.1);
    const colGeo = new THREE.CylinderGeometry(0.8, 0.94, 4.1, 10);
    const capGeo = new THREE.BoxGeometry(2.0, 0.44, 2.0);
    const trimBandGeo = new THREE.CylinderGeometry(0.88, 0.88, 0.24, 10);
    const lintelLeftGeo = new THREE.BoxGeometry(3.6, 0.78, 1.5);
    const lintelRightGeo = new THREE.BoxGeometry(2.4, 0.72, 1.46);
    this.disposables.push(
      plinthGeo,
      colGeo,
      capGeo,
      trimBandGeo,
      lintelLeftGeo,
      lintelRightGeo,
    );

    ARENA_ARCHWAYS.forEach((arch, idx) => {
      const group = new THREE.Group();
      group.position.set(arch.x, 0, arch.z);
      group.rotation.y = arch.rotationY;

      const halfSpan = arch.span * 0.5;
      for (const side of [-1, 1]) {
        const plinth = new THREE.Mesh(plinthGeo, capMat);
        plinth.position.set(side * halfSpan, 0.29, 0);
        plinth.castShadow = true;
        plinth.receiveShadow = true;
        group.add(plinth);

        const col = new THREE.Mesh(colGeo, stoneMat);
        col.position.set(side * halfSpan, 2.55, 0);
        col.castShadow = true;
        col.receiveShadow = true;
        group.add(col);

        const goldBand = new THREE.Mesh(trimBandGeo, goldMat);
        goldBand.position.set(side * halfSpan, 4.1, 0);
        group.add(goldBand);

        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.set(side * halfSpan, 4.75, 0);
        cap.castShadow = true;
        cap.receiveShadow = true;
        group.add(cap);

        const banner = this.createFlutteringBanner(
          0.95,
          2.35,
          bannerMat,
          idx * 1.4 + side * 0.7,
        );
        banner.position.set(side * (halfSpan - 0.94), 3.45, 0.58);
        group.add(banner);
      }

      const leftSpan = new THREE.Mesh(lintelLeftGeo, stoneMat);
      leftSpan.position.set(-1.75, 5.28, 0);
      leftSpan.rotation.z = idx % 2 === 0 ? -0.05 : 0.04;
      leftSpan.castShadow = true;
      leftSpan.receiveShadow = true;
      group.add(leftSpan);

      const rightSpan = new THREE.Mesh(lintelRightGeo, capMat);
      rightSpan.position.set(2.3, 5.24, 0);
      rightSpan.rotation.z = idx % 2 === 0 ? 0.07 : -0.06;
      rightSpan.castShadow = true;
      rightSpan.receiveShadow = true;
      group.add(rightSpan);

      this.scene.add(group);
    });
  }

  private buildCrumblingWalls(
    stoneMat: THREE.MeshStandardMaterial,
    capMat: THREE.MeshStandardMaterial,
    goldMat: THREE.MeshStandardMaterial,
  ): void {
    const rubbleGeo = new THREE.DodecahedronGeometry(0.42, 0);
    this.disposables.push(rubbleGeo);

    for (const wall of ARENA_WALLS) {
      const group = new THREE.Group();
      group.position.set(wall.x, 0, wall.z);
      group.rotation.y = wall.rotationY;

      // Visual blocks sit strictly inside the OBB collider footprint (zero clipping!)
      const w = (wall.halfWidth - 0.15) * 2;
      const d = (wall.halfDepth - 0.25) * 2;

      const baseGeo = new THREE.BoxGeometry(w, 1.45, d);
      const base = new THREE.Mesh(baseGeo, stoneMat);
      base.position.y = 0.725;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      const friezeGeo = new THREE.BoxGeometry(w * 0.96, 0.18, d + 0.08);
      const frieze = new THREE.Mesh(friezeGeo, goldMat);
      frieze.position.y = 1.12;
      group.add(frieze);

      const leftCrestGeo = new THREE.BoxGeometry(w * 0.46, 0.92, d * 0.88);
      const leftCrest = new THREE.Mesh(leftCrestGeo, capMat);
      leftCrest.position.set(-w * 0.24, 1.88, 0);
      leftCrest.castShadow = true;
      leftCrest.receiveShadow = true;
      group.add(leftCrest);

      const rightCrestGeo = new THREE.BoxGeometry(w * 0.28, 0.62, d * 0.86);
      const rightCrest = new THREE.Mesh(rightCrestGeo, stoneMat);
      rightCrest.position.set(w * 0.32, 1.72, 0);
      rightCrest.castShadow = true;
      rightCrest.receiveShadow = true;
      group.add(rightCrest);

      // Rubble tucked cleanly within the wall's solid OBB footprint
      const r1 = new THREE.Mesh(rubbleGeo, capMat);
      r1.position.set(w * 0.14, 0.22, d * 0.42);
      r1.scale.set(1.0, 0.6, 0.75);
      r1.castShadow = true;
      group.add(r1);

      const r2 = new THREE.Mesh(rubbleGeo, stoneMat);
      r2.position.set(-w * 0.35, 0.2, -d * 0.42);
      r2.scale.set(0.85, 0.55, 0.75);
      r2.castShadow = true;
      group.add(r2);

      this.scene.add(group);
      this.disposables.push(baseGeo, friezeGeo, leftCrestGeo, rightCrestGeo);
    }
  }

  private buildTorchBraziers(glowTex: THREE.CanvasTexture): void {
    const standGeo = new THREE.CylinderGeometry(0.36, 0.54, 1.0, 8);
    const bowlGeo = new THREE.CylinderGeometry(0.6, 0.34, 0.38, 10);
    const emberGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.12, 8);
    const outerFlameGeo = new THREE.ConeGeometry(0.34, 0.96, 6);
    const innerFlameGeo = new THREE.ConeGeometry(0.17, 0.6, 5);
    const groundPoolGeo = new THREE.CircleGeometry(3.6, 24);

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x6b4b38,
      roughness: 0.44,
      metalness: 0.48,
      flatShading: true,
    });
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xff7034,
      emissive: 0xe65319,
      emissiveIntensity: 1.1,
      roughness: 0.45,
    });
    const outerFlameMat = new THREE.MeshBasicMaterial({
      color: PALETTE.torchFlame,
      transparent: true,
      opacity: 0.92,
    });
    const innerFlameMat = new THREE.MeshBasicMaterial({
      color: 0xfff5cc,
      transparent: true,
      opacity: 0.96,
    });
    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffa842,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.disposables.push(
      standGeo,
      bowlGeo,
      emberGeo,
      outerFlameGeo,
      innerFlameGeo,
      groundPoolGeo,
      bronzeMat,
      emberMat,
      outerFlameMat,
      innerFlameMat,
      haloMat,
    );

    TORCH_POSITIONS.forEach((pos, idx) => {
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

      const halo = new THREE.Sprite(haloMat);
      halo.position.y = 1.8;
      halo.scale.set(2.6, 2.6, 1);
      group.add(halo);

      const groundPoolMat = new THREE.MeshBasicMaterial({
        map: glowTex,
        color: 0xffa947,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.disposables.push(groundPoolMat);
      const groundPool = new THREE.Mesh(groundPoolGeo, groundPoolMat);
      groundPool.rotation.x = -Math.PI / 2;
      groundPool.position.y = 0.025;
      group.add(groundPool);

      this.scene.add(group);
      this.torchVisuals.push({
        outerFlame,
        innerFlame,
        halo,
        groundPool,
        groundPoolMat,
        phase: idx * 1.37,
      });
    });
  }

  private buildOasisSanctuary(
    waterTex: THREE.CanvasTexture,
    stoneMat: THREE.MeshStandardMaterial,
    glowTex: THREE.CanvasTexture,
  ): void {
    const group = new THREE.Group();
    group.position.set(OASIS_POOL.x, 0, OASIS_POOL.z);

    const waterGeo = new THREE.CircleGeometry(OASIS_POOL.radius - 0.22, 40);
    const waterMat = new THREE.MeshStandardMaterial({
      map: waterTex,
      roughness: 0.18,
      metalness: 0.18,
      transparent: true,
      opacity: 0.9,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.032;
    water.receiveShadow = true;
    this.oasisWaterMesh = water;
    group.add(water);

    const foamGeo = new THREE.RingGeometry(
      OASIS_POOL.radius - 0.48,
      OASIS_POOL.radius - 0.22,
      40,
    );
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xfef3db,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
    });
    const foam = new THREE.Mesh(foamGeo, foamMat);
    foam.rotation.x = -Math.PI / 2;
    foam.position.y = 0.038;
    this.oasisFoamMesh = foam;
    group.add(foam);

    const stoneGeo = new THREE.DodecahedronGeometry(0.45, 1);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + (i % 2) * 0.1;
      const stone = new THREE.Mesh(stoneGeo, stoneMat);
      stone.position.set(
        Math.cos(a) * (OASIS_POOL.radius - 0.08),
        0.1,
        Math.sin(a) * (OASIS_POOL.radius - 0.08),
      );
      stone.scale.set(
        0.9 + (i % 3) * 0.25,
        0.45,
        0.75 + ((i + 1) % 3) * 0.22,
      );
      stone.rotation.y = a;
      stone.receiveShadow = true;
      group.add(stone);
    }

    const reedMat = new THREE.MeshStandardMaterial({
      color: 0x4d8267,
      roughness: 0.8,
      flatShading: true,
    });
    const reedGeo = new THREE.CylinderGeometry(0.035, 0.055, 1.1, 5);
    const reedAngles = [2.2, 2.55, 2.95, 3.4, 3.85, 4.3, 4.75];
    for (const a of reedAngles) {
      for (let k = -1; k <= 1; k++) {
        const reed = new THREE.Mesh(reedGeo, reedMat);
        const r = OASIS_POOL.radius - 0.48 + Math.abs(k) * 0.12;
        reed.position.set(
          Math.cos(a + k * 0.06) * r,
          0.5,
          Math.sin(a + k * 0.06) * r,
        );
        reed.rotation.z = k * 0.16;
        reed.rotation.x = (k % 2) * 0.1;
        group.add(reed);
      }
    }

    const padGeo = new THREE.CircleGeometry(0.46, 10);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x4b9478,
      roughness: 0.72,
    });
    const petalGeo = new THREE.ConeGeometry(0.2, 0.36, 5);
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xffe49e,
      emissive: 0xe6a83a,
      emissiveIntensity: 0.68,
      roughness: 0.35,
    });
    const lotusHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffd77a,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const lotusCoords = [
      { x: -1.6, z: -1.1 },
      { x: 1.8, z: -0.6 },
      { x: -0.4, z: 2.0 },
      { x: 0.9, z: 1.3 },
    ];
    for (const lc of lotusCoords) {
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

      group.add(lotus);
      this.lotusBlooms.push(lotus);
    }

    this.scene.add(group);

    // Date palms placed directly at shared OASIS_PALMS world coords (exact solid trunk colliders!)
    const trunkMat = new THREE.MeshStandardMaterial({
      color: PALETTE.palmTrunk,
      roughness: 0.88,
      flatShading: true,
    });
    const frondMat = new THREE.MeshStandardMaterial({
      color: PALETTE.palmFrond,
      roughness: 0.76,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    this.disposables.push(
      waterGeo,
      waterMat,
      foamGeo,
      foamMat,
      stoneGeo,
      reedMat,
      reedGeo,
      padGeo,
      padMat,
      petalGeo,
      petalMat,
      lotusHaloMat,
      trunkMat,
      frondMat,
    );

    for (const p of OASIS_PALMS) {
      const palm = this.createDatePalm(p.height, p.lean, trunkMat, frondMat);
      palm.position.set(p.x, 0, p.z);
      this.scene.add(palm);
    }
  }

  /**
   * Builds 8 dramatic sandstone Rim Portal Archways with flanking obelisk pillars,
   * swirling glowing arcane vortex discs, twin mini-braziers, and surging rune pads.
   */
  private buildPortalSpawnGates(
    stoneMat: THREE.MeshStandardMaterial,
    capMat: THREE.MeshStandardMaterial,
    goldMat: THREE.MeshStandardMaterial,
    bannerMat: THREE.MeshStandardMaterial,
    glowTex: THREE.CanvasTexture,
  ): void {
    const vortexTex = getArcaneVortexTexture();
    const runeTex = getRuneCircleTexture();

    const plinthGeo = new THREE.BoxGeometry(1.15, 0.5, 1.15);
    const pillarGeo = new THREE.CylinderGeometry(0.42, 0.58, 3.4, 6);
    const pillarTipGeo = new THREE.ConeGeometry(0.42, 0.85, 6);
    const archGeo = new THREE.TorusGeometry(1.65, 0.3, 8, 18, Math.PI);
    const vortexGeo = new THREE.CircleGeometry(1.52, 28);
    const runePadGeo = new THREE.PlaneGeometry(4.4, 4.4);
    const crystalGeo = new THREE.OctahedronGeometry(0.45, 0);
    const miniBrazierGeo = new THREE.CylinderGeometry(0.28, 0.18, 0.5, 7);
    const miniFlameGeo = new THREE.ConeGeometry(0.18, 0.46, 5);
    const miniFlameMat = new THREE.MeshBasicMaterial({ color: PALETTE.torchFlame });

    const gateHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: PALETTE.gateCrystal,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.disposables.push(
      plinthGeo,
      pillarGeo,
      pillarTipGeo,
      archGeo,
      vortexGeo,
      runePadGeo,
      crystalGeo,
      miniBrazierGeo,
      miniFlameGeo,
      miniFlameMat,
      gateHaloMat,
    );

    SPAWN_GATES.forEach((gate, idx) => {
      const group = new THREE.Group();
      const rimX = Math.cos(gate.angle) * (ARENA_RADIUS + 0.05);
      const rimZ = Math.sin(gate.angle) * (ARENA_RADIUS + 0.05);
      group.position.set(rimX, 0, rimZ);
      group.lookAt(0, 0, 0);

      // Twin carved flanking obelisk pillars (exact positions match solid colliders at ±1.65!)
      for (const side of [-1, 1]) {
        const plinth = new THREE.Mesh(plinthGeo, capMat);
        plinth.position.set(side * 1.65, 0.25, 0);
        plinth.castShadow = true;
        plinth.receiveShadow = true;
        group.add(plinth);

        const pillar = new THREE.Mesh(pillarGeo, stoneMat);
        pillar.position.set(side * 1.65, 2.2, 0);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        group.add(pillar);

        const tip = new THREE.Mesh(pillarTipGeo, goldMat);
        tip.position.set(side * 1.65, 4.3, 0);
        tip.castShadow = true;
        group.add(tip);

        // Mini flanking flame brazier at inner base
        const brazier = new THREE.Mesh(miniBrazierGeo, capMat);
        brazier.position.set(side * 2.35, 0.25, 0.45);
        const flame = new THREE.Mesh(miniFlameGeo, miniFlameMat);
        flame.position.set(side * 2.35, 0.68, 0.45);
        group.add(brazier, flame);
      }

      // Grand carved sandstone arch spanning the portal
      const arch = new THREE.Mesh(archGeo, stoneMat);
      arch.position.set(0, 2.65, 0);
      arch.castShadow = true;
      group.add(arch);

      // Fluttering crimson/gold banners flanking alternate portals
      if (idx % 2 === 0) {
        const b = this.createFlutteringBanner(0.65, 1.65, bannerMat, idx * 0.9);
        b.position.set(2.15, 2.6, 0.32);
        group.add(b);
      }

      // Swirling glowing arcane portal vortex disc
      const vortexMat = new THREE.MeshBasicMaterial({
        map: vortexTex,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.disposables.push(vortexMat);
      const vortex = new THREE.Mesh(vortexGeo, vortexMat);
      vortex.position.set(0, 2.15, 0.12);
      group.add(vortex);

      // Crown sunstone crystal + additive bloom halo
      const crystalMat = new THREE.MeshStandardMaterial({
        color: PALETTE.gateCrystal,
        emissive: PALETTE.gateCrystal,
        emissiveIntensity: 0.35,
        roughness: 0.28,
        metalness: 0.15,
      });
      this.disposables.push(crystalMat);

      const crystal = new THREE.Mesh(crystalGeo, crystalMat);
      crystal.position.set(0, 4.75, 0);
      crystal.castShadow = true;
      group.add(crystal);

      const halo = new THREE.Sprite(gateHaloMat);
      halo.position.set(0, 4.75, 0);
      halo.scale.set(1.3, 1.3, 1);
      group.add(halo);

      // Surging geometric runic ground seal in front of the portal
      const runePadMat = new THREE.MeshBasicMaterial({
        map: runeTex,
        color: 0xffa654,
        transparent: true,
        opacity: 0.25,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.disposables.push(runePadMat);
      const runePad = new THREE.Mesh(runePadGeo, runePadMat);
      runePad.rotation.x = -Math.PI / 2;
      runePad.position.set(0, 0.032, 1.65);
      group.add(runePad);

      this.scene.add(group);
      this.gateVisuals.push({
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
  }

  /**
   * Builds the rich exterior desert canyon valley outside the radius-48 arena:
   * sculpted dunes, stepped plateau canyon cliffs, multi-arch sandstone aqueducts,
   * outer foothill palms/scrub/boulders, layered mountain mesas, towering golden
   * pyramids, and the northern Desert Citadel skyline.
   */
  private buildDesertValleyExterior(
    _sandTex: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
    stoneMat: THREE.MeshStandardMaterial,
    capMat: THREE.MeshStandardMaterial,
    goldMat: THREE.MeshStandardMaterial,
  ): void {
    // 1. Sculpted rolling desert valley terrain powered by custom GLSL Desert Terrain Shader
    const duneGeo = new THREE.PlaneGeometry(420, 420, 96, 96);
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
        // Carve a scenic meandering river channel along the eastern/northern valley floor
        const riverCenterX = 58 + Math.sin(z * 0.045) * 12;
        const riverDist = Math.abs(x - riverCenterX);
        const riverCarve =
          dist > ARENA_RADIUS + 6 && riverDist < 12
            ? -Math.cos((riverDist / 12) * Math.PI * 0.5) * 4.8
            : 0;
        const y = -2.2 + blend * (ridge1 + ridge2 + valleyBowl + 2.4) + riverCarve;
        posAttr.setY(i, y);
      }
    }
    duneGeo.computeVertexNormals();

    this.terrainMat = createDesertTerrainMaterial();
    const dunes = new THREE.Mesh(duneGeo, this.terrainMat);
    this.scene.add(dunes);
    this.disposables.push(duneGeo, this.terrainMat);

    // 1b. Shimmering Winding Canyon River meandering along the carved eastern valley channel
    const riverTex = createOasisWaterTexture();
    riverTex.repeat.set(2, 14);
    this.canyonRiverTex = riverTex;
    this.disposables.push(riverTex);

    const riverPoints: THREE.Vector3[] = [];
    for (let z = -150; z <= 140; z += 14) {
      const rx = 58 + Math.sin(z * 0.045) * 12;
      riverPoints.push(new THREE.Vector3(rx, -3.1, z));
    }
    const riverCurve = new THREE.CatmullRomCurve3(riverPoints);
    const riverGeo = new THREE.TubeGeometry(riverCurve, 64, 5.2, 6, false);
    riverGeo.scale(1, 0.05, 1);
    const riverMat = new THREE.MeshStandardMaterial({
      map: riverTex,
      color: 0x62c8c2,
      emissive: 0x1c5c63,
      emissiveIntensity: 0.25,
      roughness: 0.14,
      metalness: 0.35,
      transparent: true,
      opacity: 0.9,
    });
    const riverMesh = new THREE.Mesh(riverGeo, riverMat);
    riverMesh.position.y = -2.85;
    this.scene.add(riverMesh);
    this.disposables.push(riverGeo, riverMat);

    // 2. Stepped Desert Canyon / Plateau Cliff Walls + Petra-style Rock-Cut Temples
    const cliffMat = new THREE.MeshStandardMaterial({
      color: 0xb97a5b,
      roughness: 0.92,
      flatShading: true,
    });
    const cliffCapMat = new THREE.MeshStandardMaterial({
      color: 0xd8a87b,
      roughness: 0.88,
      flatShading: true,
    });
    const templeGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffc668,
    });
    this.disposables.push(cliffMat, cliffCapMat, templeGlowMat);

    const cliffSegments = 16;
    for (let i = 0; i < cliffSegments; i++) {
      const angle = (i / cliffSegments) * Math.PI * 2;
      if (Math.sin(angle) < -0.68) continue;

      const dist = 86 + (i % 3) * 8;
      const height = 12 + (i % 4) * 4.5;
      const width = 24 + (i % 2) * 7;

      const cliffGroup = new THREE.Group();
      cliffGroup.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
      cliffGroup.lookAt(0, 0, 0);

      const lowerTier = new THREE.Mesh(
        new THREE.BoxGeometry(width, height * 0.65, 14),
        cliffMat,
      );
      lowerTier.position.y = height * 0.32;

      const upperTier = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.78, height * 0.44, 10),
        cliffCapMat,
      );
      upperTier.position.set((i % 2 === 0 ? 1 : -1) * 1.4, height * 0.78, -1.5);
      cliffGroup.add(lowerTier, upperTier);

      // Carve monumental Petra-style Rock-Cut Cliffside Temples into 3 prominent valley faces!
      if (i === 1 || i === 7 || i === 13) {
        const temple = new THREE.Group();
        temple.position.set(0, 1.0, 7.2);

        const colGeo = new THREE.CylinderGeometry(0.58, 0.68, 8.8, 8);
        for (const cx of [-4.8, -1.8, 1.8, 4.8]) {
          const col = new THREE.Mesh(colGeo, capMat);
          col.position.set(cx, 4.4, 0.4);
          temple.add(col);
        }
        const entablature = new THREE.Mesh(
          new THREE.BoxGeometry(12.2, 1.4, 1.8),
          stoneMat,
        );
        entablature.position.set(0, 9.2, 0.2);
        const pediment = new THREE.Mesh(
          new THREE.ConeGeometry(7.2, 3.6, 4),
          capMat,
        );
        pediment.rotation.y = Math.PI * 0.25;
        pediment.scale.set(1.2, 1, 0.25);
        pediment.position.set(0, 11.4, 0.2);
        const goldFrieze = new THREE.Mesh(
          new THREE.BoxGeometry(11.6, 0.45, 1.9),
          goldMat,
        );
        goldFrieze.position.set(0, 8.9, 0.25);
        const doorway = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 5.4, 0.5),
          templeGlowMat,
        );
        doorway.position.set(0, 2.7, -0.1);

        temple.add(entablature, pediment, goldFrieze, doorway);
        cliffGroup.add(temple);
        this.disposables.push(colGeo);
      }

      this.scene.add(cliffGroup);
    }

    // 3. Weathered Multi-Arch Sandstone Aqueducts + Animated Cascading Sand-Falls!
    const buildAqueduct = (xPos: number, rotY: number): void => {
      const aq = new THREE.Group();
      aq.position.set(xPos, -0.5, -18);
      aq.rotation.y = rotY;

      const pierGeo = new THREE.BoxGeometry(2.2, 11.5, 2.5);
      const archGeo = new THREE.TorusGeometry(3.8, 0.88, 6, 12, Math.PI);
      const deckGeo = new THREE.BoxGeometry(44, 1.9, 2.9);
      const sandFallGeo = new THREE.PlaneGeometry(2.4, 12.2);
      const mistGeo = new THREE.SphereGeometry(2.2, 8, 6);
      this.disposables.push(pierGeo, archGeo, deckGeo, sandFallGeo, mistGeo);

      for (let p = -2; p <= 2; p++) {
        const pier = new THREE.Mesh(pierGeo, stoneMat);
        pier.position.set(p * 8.4, 5.75, 0);
        aq.add(pier);
        if (p < 2) {
          const arch = new THREE.Mesh(archGeo, capMat);
          arch.position.set(p * 8.4 + 4.2, 7.8, 0);
          aq.add(arch);
        }
      }
      const deck = new THREE.Mesh(deckGeo, capMat);
      deck.position.set(0, 11.8, 0);
      aq.add(deck);

      // 2 cascading golden sand-falls pouring off cracks in each ruined aqueduct!
      for (const sx of [-8.4, 4.2]) {
        const sfMat = new THREE.MeshBasicMaterial({
          color: 0xf6cf95,
          transparent: true,
          opacity: 0.4,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        this.disposables.push(sfMat);
        const fall = new THREE.Mesh(sandFallGeo, sfMat);
        fall.position.set(sx, 5.6, 1.55);
        aq.add(fall);
        this.sandFalls.push(fall);

        const mistMat = new THREE.MeshBasicMaterial({
          color: 0xf6d5a2,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
        });
        this.disposables.push(mistMat);
        const mist = new THREE.Mesh(mistGeo, mistMat);
        mist.scale.set(1.5, 0.45, 1.2);
        mist.position.set(sx, 0.4, 1.65);
        aq.add(mist);
      }

      this.scene.add(aq);
    };
    buildAqueduct(72, Math.PI * 0.44);
    buildAqueduct(-72, -Math.PI * 0.44);

    // 3b. Colossal Half-Buried Desert Guardian Statues rising obliquely out of the dunes!
    const buildColossalStatue = (x: number, z: number, rotY: number, tiltZ: number): void => {
      const statue = new THREE.Group();
      statue.position.set(x, -0.8, z);
      statue.rotation.set(0.18, rotY, tiltZ);
      statue.scale.setScalar(1.35);

      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.2, 4.5), stoneMat);
      shoulder.position.y = 1.4;
      const head = new THREE.Mesh(new THREE.BoxGeometry(3.8, 4.8, 4.0), capMat);
      head.position.y = 5.6;
      const nemes = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.8, 5.6, 6), stoneMat);
      nemes.position.set(0, 5.4, -0.5);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.8, 4.2, 6), goldMat);
      crown.position.set(0, 9.6, 0.2);
      const browBand = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.65, 4.2), goldMat);
      browBand.position.set(0, 7.1, 0.05);

      statue.add(shoulder, head, nemes, crown, browBand);
      this.scene.add(statue);
    };
    buildColossalStatue(-62, 42, 0.85, -0.22);
    buildColossalStatue(56, -58, -0.75, 0.18);

    // 4. Perimeter Foothills: outer desert palms, dry scrub bushes & sandstone boulders
    const trunkMat = new THREE.MeshStandardMaterial({
      color: PALETTE.palmTrunk,
      roughness: 0.9,
      flatShading: true,
    });
    const frondMat = new THREE.MeshStandardMaterial({
      color: PALETTE.palmFrond,
      roughness: 0.8,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    const scrubMat = new THREE.MeshStandardMaterial({
      color: 0x768560,
      roughness: 0.88,
      flatShading: true,
    });
    const boulderGeo = new THREE.DodecahedronGeometry(1.5, 1);
    const scrubGeo = new THREE.DodecahedronGeometry(0.85, 0);
    this.disposables.push(trunkMat, frondMat, scrubMat, boulderGeo, scrubGeo);

    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + 0.14;
      const dist = ARENA_RADIUS + 5.2 + (i % 4) * 3.8;
      const bx = Math.cos(a) * dist;
      const bz = Math.sin(a) * dist;

      // Sandstone boulders
      const boulder = new THREE.Mesh(boulderGeo, capMat);
      boulder.position.set(bx, -0.6 + (i % 3) * 0.45, bz);
      boulder.scale.set(
        1.1 + (i % 3) * 0.45,
        0.75 + (i % 2) * 0.35,
        1.0 + ((i + 1) % 3) * 0.35,
      );
      boulder.rotation.set(i * 0.4, a, i * 0.2);
      this.scene.add(boulder);

      // Dry desert scrub bushes
      const scrub = new THREE.Mesh(scrubGeo, scrubMat);
      scrub.position.set(bx + Math.cos(a + 0.5) * 2.4, -0.9, bz + Math.sin(a + 0.5) * 2.4);
      scrub.scale.set(1.2, 0.65, 1.1);
      this.scene.add(scrub);

      // Outer oasis palm clusters every 3rd cluster
      if (i % 3 === 0) {
        const outerPalm = this.createDatePalm(
          4.8 + (i % 2) * 1.4,
          (i % 2 === 0 ? 1 : -1) * 0.16,
          trunkMat,
          frondMat,
        );
        outerPalm.position.set(
          Math.cos(a - 0.08) * (dist + 2.5),
          -1.2,
          Math.sin(a - 0.08) * (dist + 2.5),
        );
        this.scene.add(outerPalm);
      }
    }

    // 5. Weathered gilded obelisks protruding from the outer valley dunes
    const obeliskGeo = new THREE.CylinderGeometry(0.5, 1.2, 10.5, 4);
    const obeliskTipGeo = new THREE.ConeGeometry(0.5, 1.7, 4);
    this.disposables.push(obeliskGeo, obeliskTipGeo);

    const obeliskAngles = [0.22, 1.05, 1.95, 2.78, 3.65, 4.45, 5.45];
    obeliskAngles.forEach((angle, i) => {
      const group = new THREE.Group();
      const dist = 62 + (i % 3) * 7;
      group.position.set(Math.cos(angle) * dist, 0.5, Math.sin(angle) * dist);
      group.rotation.y = angle;
      group.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.08;
      group.scale.setScalar(1.0 + (i % 3) * 0.18);

      const shaft = new THREE.Mesh(obeliskGeo, stoneMat);
      shaft.position.y = 4.2;
      const tip = new THREE.Mesh(obeliskTipGeo, goldMat);
      tip.position.y = 10.25;
      group.add(shaft, tip);
      this.scene.add(group);
    });

    // 6. Layered Horizon Skyline: Mountain Mesas + Towering Golden Pyramids + Desert Citadel
    const mesaMat = new THREE.MeshStandardMaterial({
      color: 0xb67d6a,
      roughness: 0.94,
      flatShading: true,
    });
    const pyramidMat = new THREE.MeshStandardMaterial({
      color: 0xd9ac7e,
      roughness: 0.88,
      flatShading: true,
    });
    this.disposables.push(mesaMat, pyramidMat);

    // Distant layered mountain mesas around the horizon
    const mesaSpecs = [
      { x: -108, z: -98, rTop: 18, rBot: 30, h: 28 },
      { x: 112, z: -96, rTop: 22, rBot: 34, h: 32 },
      { x: -124, z: -20, rTop: 20, rBot: 32, h: 26 },
      { x: 126, z: -15, rTop: 16, rBot: 28, h: 24 },
      { x: -84, z: 112, rTop: 22, rBot: 35, h: 25 },
      { x: 92, z: 108, rTop: 20, rBot: 32, h: 27 },
    ];
    for (const m of mesaSpecs) {
      const mesa = new THREE.Mesh(
        new THREE.CylinderGeometry(m.rTop, m.rBot, m.h, 7),
        mesaMat,
      );
      mesa.position.set(m.x, m.h * 0.45, m.z);
      this.scene.add(mesa);
    }

    // Twin towering golden-capped Pyramids flanking the northern Citadel
    const pyramidSpecs = [
      { x: -56, z: -126, r: 26, h: 36 },
      { x: 64, z: -132, r: 22, h: 30 },
    ];
    for (const py of pyramidSpecs) {
      const pGroup = new THREE.Group();
      pGroup.position.set(py.x, 1, py.z);
      pGroup.rotation.y = Math.PI * 0.25;

      const body = new THREE.Mesh(
        new THREE.ConeGeometry(py.r, py.h, 4),
        pyramidMat,
      );
      body.position.y = py.h * 0.5;
      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(py.r * 0.22, py.h * 0.22, 4),
        goldMat,
      );
      cap.position.y = py.h * 0.89;
      pGroup.add(body, cap);
      this.scene.add(pGroup);
    }

    // Grand Northern Desert Citadel silhouette against the glowing low sun
    const citadel = new THREE.Group();
    citadel.position.set(0, 1.5, -118);

    const citadelMat = new THREE.MeshStandardMaterial({
      color: 0xc2957a,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    });
    this.disposables.push(citadelMat);

    const tier1 = new THREE.Mesh(new THREE.BoxGeometry(44, 12, 16), citadelMat);
    tier1.position.y = 6;
    const tier2 = new THREE.Mesh(new THREE.BoxGeometry(28, 10, 12), citadelMat);
    tier2.position.y = 16;
    const tier3 = new THREE.Mesh(new THREE.BoxGeometry(14, 9, 9), citadelMat);
    tier3.position.y = 25;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(5.8, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      goldMat,
    );
    dome.position.y = 29;
    citadel.add(tier1, tier2, tier3, dome);

    const towerGeo = new THREE.CylinderGeometry(2.1, 3.0, 31, 8);
    const towerCapGeo = new THREE.ConeGeometry(2.5, 6.5, 8);
    this.disposables.push(towerGeo, towerCapGeo);
    for (const side of [-1, 1]) {
      const tower = new THREE.Mesh(towerGeo, citadelMat);
      tower.position.set(side * 26, 15.5, 2);
      const cap = new THREE.Mesh(towerCapGeo, goldMat);
      cap.position.set(side * 26, 33.8, 2);
      citadel.add(tower, cap);
    }

    this.scene.add(citadel);
  }

  private buildCirclingHawks(): void {
    const birdMat = new THREE.MeshStandardMaterial({
      color: 0x3b2833,
      roughness: 0.8,
      flatShading: true,
    });
    const bodyGeo = new THREE.ConeGeometry(0.18, 0.95, 5);
    const wingGeo = new THREE.BoxGeometry(1.15, 0.05, 0.36);
    this.disposables.push(birdMat, bodyGeo, wingGeo);

    for (let i = 0; i < 5; i++) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, birdMat);
      body.rotation.x = Math.PI / 2;
      group.add(body);

      const leftWing = new THREE.Mesh(wingGeo, birdMat);
      leftWing.position.set(-0.56, 0, 0);
      const rightWing = new THREE.Mesh(wingGeo, birdMat);
      rightWing.position.set(0.56, 0, 0);
      group.add(leftWing, rightWing);

      this.scene.add(group);
      this.hawks.push({
        group,
        leftWing,
        rightWing,
        orbitRadius: 22 + i * 11,
        altitude: 16 + i * 2.4,
        speed: 0.22 + (i % 3) * 0.05,
        angle: (i / 5) * Math.PI * 2,
        flapPhase: i * 1.4,
      });
    }
  }

  private buildGoldenEmbersAndWind(): void {
    const count = 210;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(Math.random()) * (ARENA_RADIUS + 10);
      const a = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = 0.5 + Math.random() * 9.5;
      positions[i * 3 + 2] = Math.sin(a) * r;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffd78a,
      size: 0.26,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.emberPoints = new THREE.Points(geo, mat);
    this.scene.add(this.emberPoints);
    this.disposables.push(geo, mat);

    const streakGeo = new THREE.PlaneGeometry(6.4, 0.3);
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xffe4b8,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.disposables.push(streakGeo, streakMat);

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
      this.scene.add(mesh);
      this.sandStreaks.push({
        mesh,
        speed: 4.8 + Math.random() * 4.5,
        baseY,
      });
    }
  }

  private createDatePalm(
    height: number,
    lean: number,
    trunkMat: THREE.MeshStandardMaterial,
    frondMat: THREE.MeshStandardMaterial,
  ): THREE.Group {
    const palm = new THREE.Group();
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.36, height, 7);
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = height * 0.5;
    trunk.rotation.z = lean;
    trunk.castShadow = true;
    palm.add(trunk);
    this.disposables.push(trunkGeo);

    const crown = new THREE.Group();
    crown.position.set(-Math.sin(lean) * height * 0.5, height, 0);

    const frondGeo = new THREE.ConeGeometry(0.5, 2.4, 4);
    this.disposables.push(frondGeo);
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
    this.palmCrowns.push(crown);
    return palm;
  }

  private createFlutteringBanner(
    width: number,
    height: number,
    mat: THREE.MeshStandardMaterial,
    phase: number,
  ): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(width, height, 2, 6);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const baseZ = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      baseZ[i] = pos.getZ(i);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    this.disposables.push(geo);
    this.bannerVisuals.push({ mesh, baseZ, phase });
    return mesh;
  }

  private readonly handleResize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
  };
}
