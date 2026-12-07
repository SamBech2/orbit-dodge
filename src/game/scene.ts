import * as THREE from 'three';
import {
  ARENA_ARCHWAYS,
  ARENA_RADIUS,
  ARENA_WALLS,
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
import type { ScreenPoint } from './types';

interface GateVisual {
  crystal: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  halo: THREE.Sprite;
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

  private dirLight!: THREE.DirectionalLight;
  private oasisWaterMesh: THREE.Mesh | null = null;
  private oasisFoamMesh: THREE.Mesh | null = null;
  private emberPoints: THREE.Points | null = null;
  private shakeIntensity = 0;
  private animTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.fogWarm);
    this.scene.fog = new THREE.Fog(PALETTE.fogWarm, 54, 146);

    this.camera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / window.innerHeight,
      0.1,
      260,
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
    const sandTex = createWindSandTextures();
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
    this.buildSpawnGates(weatheredStoneMat, bannerMat, glowTex);
    this.buildDesertVista(sandTex, weatheredStoneMat, goldReliefMat);
    this.buildGoldenEmbersAndWind();

    this.snapCameraTo(0, 0);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
  }

  public addShake(intensity: number): void {
    this.shakeIntensity = Math.min(0.85, Math.max(this.shakeIntensity, intensity));
  }

  public pulseGate(gateIndex: number, duration = 1.0): void {
    const gate = this.gateVisuals[gateIndex];
    if (gate) {
      gate.pulseTimer = Math.max(gate.pulseTimer, duration);
    }
  }

  public updateCamera(targetX: number, targetZ: number, dt: number): void {
    this.animTime += dt;

    const isPortrait = window.innerHeight > window.innerWidth;
    const height = isPortrait ? 28.5 : 22.0;
    const zOffset = isPortrait ? 18.0 : 15.0;
    const followFactor = 0.86;

    this.desiredCameraPos.set(
      targetX * followFactor,
      height,
      targetZ * followFactor + zOffset,
    );
    this.desiredLookAt.set(targetX * 0.92, 0, targetZ * 0.92);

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

    // Lower golden-hour sun angle for rich elongated warm shadows centered near player
    const snapX = Math.round(targetX * 0.5) * 2;
    const snapZ = Math.round(targetZ * 0.5) * 2;
    this.dirLight.position.set(snapX + 24, 24, snapZ - 18);
    this.dirLight.target.position.set(snapX, 0, snapZ);
    this.dirLight.target.updateMatrixWorld();

    this.updateAmbientEffects(dt);
  }

  public snapCameraTo(targetX: number, targetZ: number): void {
    const isPortrait = window.innerHeight > window.innerWidth;
    const height = isPortrait ? 28.5 : 22.0;
    const zOffset = isPortrait ? 18.0 : 15.0;
    const followFactor = 0.86;

    this.shakeIntensity = 0;
    this.camera.position.set(
      targetX * followFactor,
      height,
      targetZ * followFactor + zOffset,
    );
    this.cameraTarget.set(targetX * 0.92, 0, targetZ * 0.92);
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
    // Rising golden sun-embers
    if (this.emberPoints) {
      const pos = this.emberPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + dt * (0.35 + (i % 5) * 0.08);
        let x = pos.getX(i) + dt * 0.65;
        if (y > 9.5) y = 0.4;
        if (x > ARENA_RADIUS + 8) x = -(ARENA_RADIUS + 8);
        pos.setXY(i, x, y);
      }
      pos.needsUpdate = true;
    }

    // Wind-swept sand streaks blowing across the arena in the sunset breeze
    for (const streak of this.sandStreaks) {
      streak.mesh.position.x += streak.speed * dt;
      streak.mesh.position.z += streak.speed * 0.25 * dt;
      streak.mesh.position.y =
        streak.baseY + Math.sin(this.animTime * 2.2 + streak.speed) * 0.12;
      if (streak.mesh.position.x > ARENA_RADIUS + 10) {
        streak.mesh.position.x = -(ARENA_RADIUS + 10);
        streak.mesh.position.z = (Math.random() - 0.5) * ARENA_RADIUS * 1.7;
      }
    }

    // Flickering torch flames, additive glow halos & warm ground light pools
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

    // Fluttering cloth banners in the sunset wind
    for (const banner of this.bannerVisuals) {
      const pos = banner.mesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        // Top of banner is pinned (y ≈ +height/2); lower vertices ripple smoothly
        const flex = Math.max(0, 0.5 - y / 2.2);
        const wave =
          Math.sin(this.animTime * 4.4 + y * 2.2 + banner.phase) * 0.18 * flex;
        pos.setZ(i, banner.baseZ[i] + wave);
      }
      pos.needsUpdate = true;
    }

    // Gentle breeze sway on oasis date palms & floating sun-lotus blooms
    this.palmCrowns.forEach((crown, idx) => {
      crown.rotation.z = Math.sin(this.animTime * 1.3 + idx * 1.9) * 0.065;
      crown.rotation.x = Math.cos(this.animTime * 1.0 + idx) * 0.04;
    });
    this.lotusBlooms.forEach((lotus, idx) => {
      lotus.position.y = 0.06 + Math.sin(this.animTime * 2.4 + idx * 2.1) * 0.025;
      lotus.rotation.y += dt * 0.25;
    });

    // Subtle shimmer on oasis water surface & foam shoreline
    if (this.oasisWaterMesh) {
      this.oasisWaterMesh.rotation.z += dt * 0.09;
    }
    if (this.oasisFoamMesh) {
      const s = 1 + Math.sin(this.animTime * 1.8) * 0.015;
      this.oasisFoamMesh.scale.setScalar(s);
    }

    // Spawn gate crystal pulses + additive glow halo
    for (const gate of this.gateVisuals) {
      gate.crystal.rotation.y += dt * (gate.pulseTimer > 0 ? 5.2 : 1.1);
      if (gate.pulseTimer > 0) {
        gate.pulseTimer = Math.max(0, gate.pulseTimer - dt);
        const pulse = 1 + Math.sin(this.animTime * 18) * 0.22;
        gate.crystal.scale.setScalar(1.25 * pulse);
        gate.material.emissiveIntensity = 1.25;
        gate.halo.scale.setScalar(2.4 * pulse);
      } else {
        gate.crystal.scale.setScalar(1);
        gate.material.emissiveIntensity = 0.35;
        gate.halo.scale.setScalar(1.1);
      }
    }
  }

  private setupLighting(): void {
    // Cool twilight-indigo sky bounce + warm terracotta ground fill
    const hemiLight = new THREE.HemisphereLight(0xa390c4, 0xd49b6a, 1.02);
    this.scene.add(hemiLight);

    // Warm Golden Hour sunset key light casting rich elongated shadows
    this.dirLight = new THREE.DirectionalLight(0xffd28f, 1.55);
    this.dirLight.position.set(24, 24, -18);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 1024;
    this.dirLight.shadow.mapSize.height = 1024;
    this.dirLight.shadow.camera.near = 6;
    this.dirLight.shadow.camera.far = 92;
    const bound = 28;
    this.dirLight.shadow.camera.left = -bound;
    this.dirLight.shadow.camera.right = bound;
    this.dirLight.shadow.camera.top = bound;
    this.dirLight.shadow.camera.bottom = -bound;
    this.dirLight.shadow.bias = -0.0007;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    // Opposite cool lavender-indigo rim light so characters pop cleanly off the sandstone
    const rimLight = new THREE.DirectionalLight(0x8884cc, 0.52);
    rimLight.position.set(-22, 14, 24);
    this.scene.add(rimLight);
  }

  private buildGoldenHourSkyDome(glowTex: THREE.CanvasTexture): void {
    const skyGeo = new THREE.SphereGeometry(195, 24, 16);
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

    // Giant low Golden Hour desert sun & luminous additive halo behind the citadel
    const sunGeo = new THREE.CircleGeometry(14, 32);
    const sunMat = new THREE.MeshBasicMaterial({
      color: PALETTE.sunCore,
      fog: false,
      transparent: true,
      opacity: 0.95,
    });
    const sunDisc = new THREE.Mesh(sunGeo, sunMat);
    sunDisc.position.set(18, 28, -142);
    this.scene.add(sunDisc);

    const sunHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffc66e,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const sunHalo = new THREE.Sprite(sunHaloMat);
    sunHalo.position.set(18, 28, -144);
    sunHalo.scale.set(78, 78, 1);
    this.scene.add(sunHalo);
    this.disposables.push(sunGeo, sunMat, sunHaloMat);
  }

  private buildArenaFloor(flagstoneTex: {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
  }): void {
    const platformGeo = new THREE.CylinderGeometry(
      ARENA_RADIUS + 0.8,
      ARENA_RADIUS + 2.2,
      2.2,
      72,
    );
    const platformMat = new THREE.MeshStandardMaterial({
      map: flagstoneTex.map,
      bumpMap: flagstoneTex.bumpMap,
      bumpScale: 0.1,
      roughness: 0.9,
      metalness: 0.03,
    });
    const platform = new THREE.Mesh(platformGeo, platformMat);
    platform.position.y = -1.1;
    platform.receiveShadow = true;
    this.scene.add(platform);
    this.disposables.push(platformGeo, platformMat);

    const rimGeo = new THREE.TorusGeometry(ARENA_RADIUS + 0.45, 0.52, 12, 72);
    const rimMat = new THREE.MeshStandardMaterial({
      color: PALETTE.arenaRim,
      roughness: 0.88,
      metalness: 0.05,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.1;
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

    const ringRadii = [14.5, 22.0, ARENA_RADIUS - 0.8];
    for (const r of ringRadii) {
      const ringGeo = new THREE.RingGeometry(r - 0.16, r + 0.16, 72);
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

    const baseGeo = new THREE.CircleGeometry(7.2, 48);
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

    const curbGeo = new THREE.TorusGeometry(7.2, 0.18, 8, 48);
    const curbMat = new THREE.MeshStandardMaterial({
      color: PALETTE.pillarCap,
      roughness: 0.85,
    });
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.rotation.x = Math.PI / 2;
    curb.position.y = 0.05;
    curb.receiveShadow = true;
    plazaGroup.add(curb);

    // Golden carved sun-hieroglyph rings & compass rays
    const innerSunGeo = new THREE.RingGeometry(1.45, 1.9, 32);
    const innerSun = new THREE.Mesh(innerSunGeo, goldReliefMat);
    innerSun.rotation.x = -Math.PI / 2;
    innerSun.position.y = 0.026;
    plazaGroup.add(innerSun);

    const outerSunGeo = new THREE.RingGeometry(5.7, 6.04, 48);
    const outerSun = new THREE.Mesh(outerSunGeo, goldReliefMat);
    outerSun.rotation.x = -Math.PI / 2;
    outerSun.position.y = 0.026;
    plazaGroup.add(outerSun);

    const rayGeo = new THREE.PlaneGeometry(0.2, 12.6);
    for (let i = 0; i < 6; i++) {
      const ray = new THREE.Mesh(rayGeo, goldReliefMat);
      ray.rotation.x = -Math.PI / 2;
      ray.rotation.z = (i / 6) * Math.PI;
      ray.position.y = 0.024;
      plazaGroup.add(ray);
    }

    // 12 golden diamond hieroglyph markers around the sun-dial rim
    const glyphGeo = new THREE.CircleGeometry(0.28, 4);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const glyph = new THREE.Mesh(glyphGeo, goldReliefMat);
      glyph.rotation.x = -Math.PI / 2;
      glyph.rotation.z = a;
      glyph.position.set(Math.cos(a) * 6.55, 0.028, Math.sin(a) * 6.55);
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
    const plinthGeo = new THREE.BoxGeometry(2.05, 0.55, 2.05);
    const colGeo = new THREE.CylinderGeometry(0.76, 0.9, 3.8, 8);
    const capGeo = new THREE.BoxGeometry(1.9, 0.42, 1.9);
    const trimBandGeo = new THREE.CylinderGeometry(0.84, 0.84, 0.22, 8);
    const lintelLeftGeo = new THREE.BoxGeometry(3.2, 0.72, 1.45);
    const lintelRightGeo = new THREE.BoxGeometry(2.1, 0.68, 1.42);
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
        plinth.position.set(side * halfSpan, 0.275, 0);
        plinth.castShadow = true;
        plinth.receiveShadow = true;
        group.add(plinth);

        const col = new THREE.Mesh(colGeo, stoneMat);
        col.position.set(side * halfSpan, 2.4, 0);
        col.castShadow = true;
        col.receiveShadow = true;
        group.add(col);

        const goldBand = new THREE.Mesh(trimBandGeo, goldMat);
        goldBand.position.set(side * halfSpan, 3.85, 0);
        group.add(goldBand);

        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.set(side * halfSpan, 4.45, 0);
        cap.castShadow = true;
        cap.receiveShadow = true;
        group.add(cap);

        // Fluttering desert crimson & gold banner hanging on the inner face of each archway
        const banner = this.createFlutteringBanner(
          0.92,
          2.2,
          bannerMat,
          idx * 1.4 + side * 0.7,
        );
        banner.position.set(side * (halfSpan - 0.88), 3.25, 0.56);
        group.add(banner);
      }

      const leftSpan = new THREE.Mesh(lintelLeftGeo, stoneMat);
      leftSpan.position.set(-1.55, 4.95, 0);
      leftSpan.rotation.z = idx % 2 === 0 ? -0.05 : 0.04;
      leftSpan.castShadow = true;
      leftSpan.receiveShadow = true;
      group.add(leftSpan);

      const rightSpan = new THREE.Mesh(lintelRightGeo, capMat);
      rightSpan.position.set(2.05, 4.92, 0);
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
    const rubbleGeo = new THREE.DodecahedronGeometry(0.45, 0);
    this.disposables.push(rubbleGeo);

    for (const wall of ARENA_WALLS) {
      const group = new THREE.Group();
      group.position.set(wall.x, 0, wall.z);
      group.rotation.y = wall.rotationY;

      const w = wall.halfWidth * 2;
      const d = wall.halfDepth * 2;

      const baseGeo = new THREE.BoxGeometry(w, 1.35, d);
      const base = new THREE.Mesh(baseGeo, stoneMat);
      base.position.y = 0.675;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      // Carved golden sun-hieroglyph band catching sunset light along wall face
      const friezeGeo = new THREE.BoxGeometry(w * 0.96, 0.16, d + 0.08);
      const frieze = new THREE.Mesh(friezeGeo, goldMat);
      frieze.position.y = 1.05;
      group.add(frieze);

      const leftCrestGeo = new THREE.BoxGeometry(w * 0.46, 0.85, d * 0.88);
      const leftCrest = new THREE.Mesh(leftCrestGeo, capMat);
      leftCrest.position.set(-w * 0.24, 1.75, 0);
      leftCrest.castShadow = true;
      leftCrest.receiveShadow = true;
      group.add(leftCrest);

      const rightCrestGeo = new THREE.BoxGeometry(w * 0.28, 0.55, d * 0.86);
      const rightCrest = new THREE.Mesh(rightCrestGeo, stoneMat);
      rightCrest.position.set(w * 0.32, 1.6, 0);
      rightCrest.castShadow = true;
      rightCrest.receiveShadow = true;
      group.add(rightCrest);

      const r1 = new THREE.Mesh(rubbleGeo, capMat);
      r1.position.set(w * 0.14, 0.24, d * 0.55);
      r1.scale.set(1.1, 0.65, 0.9);
      r1.castShadow = true;
      group.add(r1);

      const r2 = new THREE.Mesh(rubbleGeo, stoneMat);
      r2.position.set(-w * 0.35, 0.2, -d * 0.55);
      r2.scale.set(0.85, 0.55, 0.8);
      r2.castShadow = true;
      group.add(r2);

      this.scene.add(group);
      this.disposables.push(baseGeo, friezeGeo, leftCrestGeo, rightCrestGeo);
    }
  }

  private buildTorchBraziers(glowTex: THREE.CanvasTexture): void {
    const standGeo = new THREE.CylinderGeometry(0.32, 0.48, 0.95, 7);
    const bowlGeo = new THREE.CylinderGeometry(0.55, 0.3, 0.36, 8);
    const emberGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.12, 8);
    const outerFlameGeo = new THREE.ConeGeometry(0.32, 0.92, 6);
    const innerFlameGeo = new THREE.ConeGeometry(0.16, 0.58, 5);
    const groundPoolGeo = new THREE.CircleGeometry(3.2, 24);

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
      stand.position.y = 0.475;
      stand.castShadow = true;
      stand.receiveShadow = true;
      group.add(stand);

      const bowl = new THREE.Mesh(bowlGeo, bronzeMat);
      bowl.position.y = 1.08;
      bowl.castShadow = true;
      group.add(bowl);

      const ember = new THREE.Mesh(emberGeo, emberMat);
      ember.position.y = 1.24;
      group.add(ember);

      const outerFlame = new THREE.Mesh(outerFlameGeo, outerFlameMat);
      outerFlame.position.y = 1.68;
      group.add(outerFlame);

      const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat);
      innerFlame.position.y = 1.56;
      group.add(innerFlame);

      // Additive flame bloom halo
      const halo = new THREE.Sprite(haloMat);
      halo.position.y = 1.72;
      halo.scale.set(2.6, 2.6, 1);
      group.add(halo);

      // Warm flickering amber torchlight pool on flagstones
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

    // Shallow shimmering turquoise water surface
    const waterGeo = new THREE.CircleGeometry(OASIS_POOL.radius - 0.22, 36);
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

    // Subtle animated shoreline foam ring
    const foamGeo = new THREE.RingGeometry(
      OASIS_POOL.radius - 0.44,
      OASIS_POOL.radius - 0.22,
      36,
    );
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xfef3db,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });
    const foam = new THREE.Mesh(foamGeo, foamMat);
    foam.rotation.x = -Math.PI / 2;
    foam.position.y = 0.038;
    this.oasisFoamMesh = foam;
    group.add(foam);

    // Smooth river stones ringing the oasis bank
    const stoneGeo = new THREE.DodecahedronGeometry(0.42, 1);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + (i % 2) * 0.12;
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

    // Reeds & cattail tufts along the shady edge
    const reedMat = new THREE.MeshStandardMaterial({
      color: 0x4d8267,
      roughness: 0.8,
      flatShading: true,
    });
    const reedGeo = new THREE.CylinderGeometry(0.035, 0.055, 1.05, 5);
    const reedAngles = [2.4, 2.75, 3.25, 3.65, 4.15, 4.55];
    for (const a of reedAngles) {
      for (let k = -1; k <= 1; k++) {
        const reed = new THREE.Mesh(reedGeo, reedMat);
        const r = OASIS_POOL.radius - 0.45 + Math.abs(k) * 0.12;
        reed.position.set(
          Math.cos(a + k * 0.06) * r,
          0.48,
          Math.sin(a + k * 0.06) * r,
        );
        reed.rotation.z = k * 0.16;
        reed.rotation.x = (k % 2) * 0.1;
        group.add(reed);
      }
    }

    // Glowing golden sun-lotus blooms floating on the water
    const padGeo = new THREE.CircleGeometry(0.42, 10);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x4b9478,
      roughness: 0.72,
    });
    const petalGeo = new THREE.ConeGeometry(0.18, 0.34, 5);
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xffe49e,
      emissive: 0xe6a83a,
      emissiveIntensity: 0.65,
      roughness: 0.35,
    });
    const lotusHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffd77a,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const lotusCoords = [
      { x: -1.2, z: -0.9 },
      { x: 1.4, z: -0.4 },
      { x: -0.3, z: 1.5 },
    ];
    for (const lc of lotusCoords) {
      const lotus = new THREE.Group();
      lotus.position.set(lc.x, 0.06, lc.z);

      const pad = new THREE.Mesh(padGeo, padMat);
      pad.rotation.x = -Math.PI / 2;
      lotus.add(pad);

      const bloom = new THREE.Mesh(petalGeo, petalMat);
      bloom.position.y = 0.14;
      lotus.add(bloom);

      const halo = new THREE.Sprite(lotusHaloMat);
      halo.position.y = 0.25;
      halo.scale.set(1.25, 1.25, 1);
      lotus.add(halo);

      group.add(lotus);
      this.lotusBlooms.push(lotus);
    }

    // 2 stylized desert date palms
    const trunkMat = new THREE.MeshStandardMaterial({
      color: PALETTE.palmTrunk,
      roughness: 0.9,
      flatShading: true,
    });
    const frondMat = new THREE.MeshStandardMaterial({
      color: PALETTE.palmFrond,
      roughness: 0.78,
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

    const palmOffsets = [
      { x: -OASIS_POOL.radius + 0.1, z: -1.4, height: 4.6, lean: 0.18 },
      { x: -1.2, z: -OASIS_POOL.radius + 0.15, height: 3.8, lean: -0.15 },
    ];

    for (const p of palmOffsets) {
      const palm = new THREE.Group();
      palm.position.set(p.x, 0, p.z);

      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, p.height, 6);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = p.height * 0.5;
      trunk.rotation.z = p.lean;
      trunk.castShadow = true;
      palm.add(trunk);
      this.disposables.push(trunkGeo);

      const crown = new THREE.Group();
      crown.position.set(-Math.sin(p.lean) * p.height * 0.5, p.height, 0);

      const frondGeo = new THREE.ConeGeometry(0.48, 2.3, 4);
      this.disposables.push(frondGeo);
      for (let f = 0; f < 6; f++) {
        const frond = new THREE.Mesh(frondGeo, frondMat);
        const angle = (f / 6) * Math.PI * 2;
        frond.position.set(Math.cos(angle) * 0.92, -0.15, Math.sin(angle) * 0.92);
        frond.rotation.z = -Math.PI * 0.38;
        frond.rotation.y = -angle;
        frond.scale.set(1, 1, 0.25);
        frond.castShadow = true;
        crown.add(frond);
      }

      palm.add(crown);
      this.palmCrowns.push(crown);
      group.add(palm);
    }

    this.scene.add(group);
  }

  private buildSpawnGates(
    stoneMat: THREE.MeshStandardMaterial,
    bannerMat: THREE.MeshStandardMaterial,
    glowTex: THREE.CanvasTexture,
  ): void {
    const postGeo = new THREE.BoxGeometry(0.5, 2.25, 0.5);
    const lintelGeo = new THREE.BoxGeometry(2.6, 0.42, 0.65);
    const padGeo = new THREE.CircleGeometry(1.55, 24);
    const crystalGeo = new THREE.OctahedronGeometry(0.36, 0);

    const padMat = new THREE.MeshBasicMaterial({
      color: PALETTE.gateCrystal,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
    });
    const gateHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: PALETTE.gateCrystal,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.disposables.push(
      postGeo,
      lintelGeo,
      padGeo,
      crystalGeo,
      padMat,
      gateHaloMat,
    );

    SPAWN_GATES.forEach((gate, idx) => {
      const group = new THREE.Group();
      const rimX = Math.cos(gate.angle) * (ARENA_RADIUS + 0.15);
      const rimZ = Math.sin(gate.angle) * (ARENA_RADIUS + 0.15);
      group.position.set(rimX, 0, rimZ);
      group.lookAt(0, 0, 0);

      const leftPost = new THREE.Mesh(postGeo, stoneMat);
      leftPost.position.set(-1.05, 1.125, 0);
      leftPost.castShadow = true;
      leftPost.receiveShadow = true;
      group.add(leftPost);

      const rightPost = new THREE.Mesh(postGeo, stoneMat);
      rightPost.position.set(1.05, 1.125, 0);
      rightPost.castShadow = true;
      rightPost.receiveShadow = true;
      group.add(rightPost);

      const lintel = new THREE.Mesh(lintelGeo, stoneMat);
      lintel.position.set(0, 2.32, 0);
      lintel.castShadow = true;
      lintel.receiveShadow = true;
      group.add(lintel);

      // Small fluttering banners flanking every other rim spawn gate
      if (idx % 2 === 0) {
        const b = this.createFlutteringBanner(0.55, 1.35, bannerMat, idx * 0.9);
        b.position.set(1.45, 1.6, 0.25);
        group.add(b);
      }

      const crystalMat = new THREE.MeshStandardMaterial({
        color: PALETTE.gateCrystal,
        emissive: PALETTE.gateCrystal,
        emissiveIntensity: 0.35,
        roughness: 0.3,
        metalness: 0.1,
      });
      this.disposables.push(crystalMat);

      const crystal = new THREE.Mesh(crystalGeo, crystalMat);
      crystal.position.set(0, 3.0, 0);
      crystal.castShadow = true;
      group.add(crystal);

      const halo = new THREE.Sprite(gateHaloMat);
      halo.position.set(0, 3.0, 0);
      halo.scale.set(1.1, 1.1, 1);
      group.add(halo);

      const pad = new THREE.Mesh(padGeo, padMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(0, 0.025, 0.95);
      group.add(pad);

      this.scene.add(group);
      this.gateVisuals.push({
        crystal,
        material: crystalMat,
        halo,
        pulseTimer: 0,
      });
    });
  }

  private buildDesertVista(
    sandTex: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
    stoneMat: THREE.MeshStandardMaterial,
    goldMat: THREE.MeshStandardMaterial,
  ): void {
    const duneGeo = new THREE.PlaneGeometry(310, 310, 56, 56);
    duneGeo.rotateX(-Math.PI / 2);
    const posAttr = duneGeo.attributes.position;

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const dist = Math.hypot(x, z);

      if (dist <= ARENA_RADIUS + 2.5) {
        posAttr.setY(i, -2.05);
      } else {
        const blend = Math.min(1, (dist - (ARENA_RADIUS + 2.5)) / 24);
        const ridge1 = Math.sin(x * 0.055 + z * 0.035) * 4.0;
        const ridge2 = Math.cos(x * 0.032 - z * 0.062) * 3.1;
        const swell = Math.min(8.5, (dist - ARENA_RADIUS) * 0.06);
        const y = -1.75 + blend * (ridge1 + ridge2 + swell + 2.2);
        posAttr.setY(i, y);
      }
    }
    duneGeo.computeVertexNormals();

    const duneMat = new THREE.MeshStandardMaterial({
      map: sandTex.map,
      bumpMap: sandTex.bumpMap,
      bumpScale: 0.18,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    });
    const dunes = new THREE.Mesh(duneGeo, duneMat);
    dunes.receiveShadow = true;
    this.scene.add(dunes);
    this.disposables.push(duneGeo, duneMat);

    // Weathered obelisks with gilded tips catching sunset rays
    const obeliskGeo = new THREE.CylinderGeometry(0.45, 1.08, 8.8, 4);
    const obeliskTipGeo = new THREE.ConeGeometry(0.45, 1.5, 4);
    this.disposables.push(obeliskGeo, obeliskTipGeo);

    const obeliskPlacements = [
      { angle: 0.3, dist: 46, scale: 1.15, tilt: 0.08 },
      { angle: 1.15, dist: 52, scale: 0.95, tilt: -0.12 },
      { angle: 2.05, dist: 48, scale: 1.3, tilt: 0.05 },
      { angle: 2.85, dist: 56, scale: 1.0, tilt: -0.09 },
      { angle: 3.7, dist: 49, scale: 1.2, tilt: 0.11 },
      { angle: 4.5, dist: 54, scale: 0.85, tilt: -0.07 },
      { angle: 5.5, dist: 47, scale: 1.1, tilt: 0.06 },
    ];

    for (const ob of obeliskPlacements) {
      const group = new THREE.Group();
      const ox = Math.cos(ob.angle) * ob.dist;
      const oz = Math.sin(ob.angle) * ob.dist;
      group.position.set(ox, 1.8, oz);
      group.rotation.y = ob.angle;
      group.rotation.z = ob.tilt;
      group.scale.setScalar(ob.scale);

      const shaft = new THREE.Mesh(obeliskGeo, stoneMat);
      shaft.position.y = 3.5;
      const tip = new THREE.Mesh(obeliskTipGeo, goldMat);
      tip.position.y = 8.65;
      group.add(shaft, tip);
      this.scene.add(group);
    }

    // Distant Desert Citadel silhouetted against the glowing Golden Hour sun
    const citadel = new THREE.Group();
    citadel.position.set(0, 1.5, -88);

    const citadelMat = new THREE.MeshStandardMaterial({
      color: 0xc2987d,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    });
    this.disposables.push(citadelMat);

    const tier1 = new THREE.Mesh(new THREE.BoxGeometry(38, 10, 14), citadelMat);
    tier1.position.y = 5;
    const tier2 = new THREE.Mesh(new THREE.BoxGeometry(25, 9, 11), citadelMat);
    tier2.position.y = 14;
    const tier3 = new THREE.Mesh(new THREE.BoxGeometry(13, 8, 8), citadelMat);
    tier3.position.y = 22;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(5.0, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      goldMat,
    );
    dome.position.y = 25.5;
    citadel.add(tier1, tier2, tier3, dome);

    const towerGeo = new THREE.CylinderGeometry(1.9, 2.7, 27, 8);
    const towerCapGeo = new THREE.ConeGeometry(2.3, 5.8, 8);
    this.disposables.push(towerGeo, towerCapGeo);
    for (const side of [-1, 1]) {
      const tower = new THREE.Mesh(towerGeo, citadelMat);
      tower.position.set(side * 23, 13.5, 2);
      const cap = new THREE.Mesh(towerCapGeo, goldMat);
      cap.position.set(side * 23, 29.5, 2);
      citadel.add(tower, cap);
    }

    this.scene.add(citadel);
  }

  private buildGoldenEmbersAndWind(): void {
    // Drifting golden sun-embers rising slowly across the arena
    const count = 160;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(Math.random()) * (ARENA_RADIUS + 6);
      const a = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = 0.5 + Math.random() * 8.5;
      positions[i * 3 + 2] = Math.sin(a) * r;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffd78a,
      size: 0.25,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.emberPoints = new THREE.Points(geo, mat);
    this.scene.add(this.emberPoints);
    this.disposables.push(geo, mat);

    // Wind-swept translucent sand streaks drifting in the golden breeze
    const streakGeo = new THREE.PlaneGeometry(5.5, 0.28);
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xffe4b8,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.disposables.push(streakGeo, streakMat);

    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(streakGeo, streakMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = -0.24;
      const baseY = 0.35 + Math.random() * 2.4;
      mesh.position.set(
        (Math.random() - 0.5) * ARENA_RADIUS * 2.2,
        baseY,
        (Math.random() - 0.5) * ARENA_RADIUS * 1.8,
      );
      this.scene.add(mesh);
      this.sandStreaks.push({
        mesh,
        speed: 4.5 + Math.random() * 4.5,
        baseY,
      });
    }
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
