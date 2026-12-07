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
  createOasisWaterTexture,
  createSandstoneFlagstoneTextures,
  createWeatheredStoneTextures,
  createWindSandTextures,
} from './textures';
import type { ScreenPoint } from './types';

interface GateVisual {
  crystal: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  pulseTimer: number;
}

interface TorchVisual {
  outerFlame: THREE.Mesh;
  innerFlame: THREE.Mesh;
  phase: number;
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
  private readonly palmCrowns: THREE.Group[] = [];

  private dirLight!: THREE.DirectionalLight;
  private oasisWaterMesh: THREE.Mesh | null = null;
  private oasisWaterTex: THREE.CanvasTexture | null = null;
  private dustPoints: THREE.Points | null = null;
  private shakeIntensity = 0;
  private animTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.skyHorizon);
    this.scene.fog = new THREE.Fog(PALETTE.skyHorizon, 56, 138);

    this.camera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / window.innerHeight,
      0.1,
      200,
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
    this.renderer.toneMappingExposure = 1.05;

    const flagstoneTex = createSandstoneFlagstoneTextures();
    const sandTex = createWindSandTextures();
    const stoneTex = createWeatheredStoneTextures();
    const waterTex = createOasisWaterTexture();
    this.oasisWaterTex = waterTex;
    this.disposables.push(
      flagstoneTex.map,
      flagstoneTex.bumpMap,
      sandTex.map,
      sandTex.bumpMap,
      stoneTex.map,
      stoneTex.bumpMap,
      waterTex,
    );

    const weatheredStoneMat = new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.14,
      roughness: 0.88,
      metalness: 0.04,
      flatShading: true,
    });
    const capStoneMat = new THREE.MeshStandardMaterial({
      color: PALETTE.pillarCap,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.08,
      roughness: 0.85,
      metalness: 0.05,
      flatShading: true,
    });
    this.disposables.push(weatheredStoneMat, capStoneMat);

    this.setupLighting();
    this.buildArenaFloor(flagstoneTex);
    this.buildSunkenSunDialPlaza();
    this.buildBrokenArchways(weatheredStoneMat, capStoneMat);
    this.buildCrumblingWalls(weatheredStoneMat, capStoneMat);
    this.buildTorchBraziers();
    this.buildOasisSanctuary(waterTex, capStoneMat);
    this.buildSpawnGates(weatheredStoneMat);
    this.buildDesertVista(sandTex, weatheredStoneMat);
    this.buildDustMotes();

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

    // Keep directional shadow frustum smoothly centered near player for crisp mobile shadows
    const snapX = Math.round(targetX * 0.5) * 2;
    const snapZ = Math.round(targetZ * 0.5) * 2;
    this.dirLight.position.set(snapX + 18, 32, snapZ + 14);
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
    if (this.dustPoints) {
      this.dustPoints.rotation.y += dt * 0.025;
      this.dustPoints.position.y = Math.sin(this.animTime * 0.65) * 0.28;
    }

    // Flickering torch flames
    for (const torch of this.torchVisuals) {
      const f =
        1 +
        Math.sin(this.animTime * 13 + torch.phase) * 0.14 +
        Math.cos(this.animTime * 21 + torch.phase * 1.7) * 0.08;
      torch.outerFlame.scale.set(0.95 + (f - 1) * 0.5, f, 0.95 + (f - 1) * 0.5);
      torch.innerFlame.scale.set(1, 0.9 + (f - 1) * 0.7, 1);
      torch.outerFlame.rotation.y += dt * 2.2;
    }

    // Gentle breeze sway on oasis date palms
    this.palmCrowns.forEach((crown, idx) => {
      crown.rotation.z = Math.sin(this.animTime * 1.3 + idx * 1.9) * 0.06;
      crown.rotation.x = Math.cos(this.animTime * 1.0 + idx) * 0.04;
    });

    // Subtle shimmer on oasis water surface
    if (this.oasisWaterMesh && this.oasisWaterTex) {
      this.oasisWaterMesh.rotation.z += dt * 0.09;
    }

    // Spawn gate crystal pulses
    for (const gate of this.gateVisuals) {
      gate.crystal.rotation.y += dt * (gate.pulseTimer > 0 ? 5.2 : 1.1);
      if (gate.pulseTimer > 0) {
        gate.pulseTimer = Math.max(0, gate.pulseTimer - dt);
        const pulse = 1 + Math.sin(this.animTime * 18) * 0.22;
        gate.crystal.scale.setScalar(1.25 * pulse);
        gate.material.emissiveIntensity = 1.1;
      } else {
        gate.crystal.scale.setScalar(1);
        gate.material.emissiveIntensity = 0.2;
      }
    }
  }

  private setupLighting(): void {
    const hemiLight = new THREE.HemisphereLight(0xfff9ee, 0xd4bf9e, 1.15);
    this.scene.add(hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff0d4, 1.25);
    this.dirLight.position.set(18, 32, 14);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 1024;
    this.dirLight.shadow.mapSize.height = 1024;
    this.dirLight.shadow.camera.near = 6;
    this.dirLight.shadow.camera.far = 85;
    const bound = 28;
    this.dirLight.shadow.camera.left = -bound;
    this.dirLight.shadow.camera.right = bound;
    this.dirLight.shadow.camera.top = bound;
    this.dirLight.shadow.camera.bottom = -bound;
    this.dirLight.shadow.bias = -0.0007;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);
  }

  private buildArenaFloor(flagstoneTex: {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
  }): void {
    // Textured warm sandstone flagstone circular arena platform
    const platformGeo = new THREE.CylinderGeometry(
      ARENA_RADIUS + 0.8,
      ARENA_RADIUS + 2.2,
      2.2,
      72,
    );
    const platformMat = new THREE.MeshStandardMaterial({
      map: flagstoneTex.map,
      bumpMap: flagstoneTex.bumpMap,
      bumpScale: 0.08,
      roughness: 0.92,
      metalness: 0.02,
    });
    const platform = new THREE.Mesh(platformGeo, platformMat);
    platform.position.y = -1.1;
    platform.receiveShadow = true;
    this.scene.add(platform);
    this.disposables.push(platformGeo, platformMat);

    // Outer carved sandstone curb rim
    const rimGeo = new THREE.TorusGeometry(ARENA_RADIUS + 0.45, 0.5, 12, 72);
    const rimMat = new THREE.MeshStandardMaterial({
      color: PALETTE.arenaRim,
      roughness: 0.9,
      metalness: 0.04,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.1;
    rim.receiveShadow = true;
    rim.castShadow = true;
    this.scene.add(rim);
    this.disposables.push(rimGeo, rimMat);

    // Concentric carved arena rings for clean spatial awareness at radius 34
    const mosaicMat = new THREE.MeshStandardMaterial({
      color: PALETTE.arenaMosaic,
      roughness: 0.95,
      metalness: 0.0,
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

  private buildSunkenSunDialPlaza(): void {
    const plazaGroup = new THREE.Group();

    // Subtle recessed central sun-dial disc
    const baseGeo = new THREE.CircleGeometry(7.2, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0xe3d6c1,
      roughness: 0.94,
      metalness: 0.02,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.rotation.x = -Math.PI / 2;
    base.position.y = 0.014;
    base.receiveShadow = true;
    plazaGroup.add(base);

    // Stepped sandstone border ring around central plaza
    const curbGeo = new THREE.TorusGeometry(7.2, 0.16, 8, 48);
    const curbMat = new THREE.MeshStandardMaterial({
      color: PALETTE.pillarCap,
      roughness: 0.88,
    });
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.rotation.x = Math.PI / 2;
    curb.position.y = 0.04;
    curb.receiveShadow = true;
    plazaGroup.add(curb);

    // Golden inlaid sun-dial rays & compass rings
    const brassInlayMat = new THREE.MeshStandardMaterial({
      color: 0xd4a95a,
      roughness: 0.45,
      metalness: 0.35,
      side: THREE.DoubleSide,
    });

    const innerSunGeo = new THREE.RingGeometry(1.5, 1.85, 32);
    const innerSun = new THREE.Mesh(innerSunGeo, brassInlayMat);
    innerSun.rotation.x = -Math.PI / 2;
    innerSun.position.y = 0.024;
    plazaGroup.add(innerSun);

    const outerSunGeo = new THREE.RingGeometry(5.8, 6.02, 48);
    const outerSun = new THREE.Mesh(outerSunGeo, brassInlayMat);
    outerSun.rotation.x = -Math.PI / 2;
    outerSun.position.y = 0.024;
    plazaGroup.add(outerSun);

    const rayGeo = new THREE.PlaneGeometry(0.18, 12.6);
    for (let i = 0; i < 6; i++) {
      const ray = new THREE.Mesh(rayGeo, brassInlayMat);
      ray.rotation.x = -Math.PI / 2;
      ray.rotation.z = (i / 6) * Math.PI;
      ray.position.y = 0.022;
      plazaGroup.add(ray);
    }

    this.scene.add(plazaGroup);
    this.disposables.push(
      baseGeo,
      baseMat,
      curbGeo,
      curbMat,
      brassInlayMat,
      innerSunGeo,
      outerSunGeo,
      rayGeo,
    );
  }

  private buildBrokenArchways(
    stoneMat: THREE.MeshStandardMaterial,
    capMat: THREE.MeshStandardMaterial,
  ): void {
    const plinthGeo = new THREE.BoxGeometry(2.05, 0.55, 2.05);
    const colGeo = new THREE.CylinderGeometry(0.76, 0.9, 3.8, 8);
    const capGeo = new THREE.BoxGeometry(1.9, 0.42, 1.9);
    const lintelLeftGeo = new THREE.BoxGeometry(3.2, 0.72, 1.45);
    const lintelRightGeo = new THREE.BoxGeometry(2.1, 0.68, 1.42);
    this.disposables.push(
      plinthGeo,
      colGeo,
      capGeo,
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

        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.set(side * halfSpan, 4.45, 0);
        cap.castShadow = true;
        cap.receiveShadow = true;
        group.add(cap);
      }

      // Cracked broken overhead arch lintel (tall at y=4.95 so characters run cleanly beneath)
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
  ): void {
    const rubbleGeo = new THREE.DodecahedronGeometry(0.45, 0);
    this.disposables.push(rubbleGeo);

    for (const wall of ARENA_WALLS) {
      const group = new THREE.Group();
      group.position.set(wall.x, 0, wall.z);
      group.rotation.y = wall.rotationY;

      const w = wall.halfWidth * 2;
      const d = wall.halfDepth * 2;

      // Stepped crumbling masonry wall segments
      const baseGeo = new THREE.BoxGeometry(w, 1.35, d);
      const base = new THREE.Mesh(baseGeo, stoneMat);
      base.position.y = 0.675;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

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

      // Decorative fallen stone rubble tucked against the wall base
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
      this.disposables.push(baseGeo, leftCrestGeo, rightCrestGeo);
    }
  }

  private buildTorchBraziers(): void {
    const standGeo = new THREE.CylinderGeometry(0.32, 0.48, 0.95, 7);
    const bowlGeo = new THREE.CylinderGeometry(0.55, 0.3, 0.36, 8);
    const emberGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.12, 8);
    const outerFlameGeo = new THREE.ConeGeometry(0.32, 0.88, 6);
    const innerFlameGeo = new THREE.ConeGeometry(0.16, 0.56, 5);

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x7d5d43,
      roughness: 0.48,
      metalness: 0.42,
      flatShading: true,
    });
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xe86c3a,
      emissive: 0xd94f21,
      emissiveIntensity: 0.9,
      roughness: 0.5,
    });
    const outerFlameMat = new THREE.MeshBasicMaterial({
      color: PALETTE.torchFlame,
      transparent: true,
      opacity: 0.88,
    });
    const innerFlameMat = new THREE.MeshBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.95,
    });

    this.disposables.push(
      standGeo,
      bowlGeo,
      emberGeo,
      outerFlameGeo,
      innerFlameGeo,
      bronzeMat,
      emberMat,
      outerFlameMat,
      innerFlameMat,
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
      outerFlame.position.y = 1.66;
      group.add(outerFlame);

      const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat);
      innerFlame.position.y = 1.54;
      group.add(innerFlame);

      this.scene.add(group);
      this.torchVisuals.push({
        outerFlame,
        innerFlame,
        phase: idx * 1.37,
      });
    });
  }

  private buildOasisSanctuary(
    waterTex: THREE.CanvasTexture,
    stoneMat: THREE.MeshStandardMaterial,
  ): void {
    const group = new THREE.Group();
    group.position.set(OASIS_POOL.x, 0, OASIS_POOL.z);

    // Shallow shimmering turquoise water surface
    const waterGeo = new THREE.CircleGeometry(OASIS_POOL.radius - 0.25, 36);
    const waterMat = new THREE.MeshStandardMaterial({
      map: waterTex,
      roughness: 0.22,
      metalness: 0.14,
      transparent: true,
      opacity: 0.88,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.032;
    water.receiveShadow = true;
    this.oasisWaterMesh = water;
    group.add(water);

    // Low worn sandstone stones ringing the oasis bank
    const bankRingGeo = new THREE.TorusGeometry(
      OASIS_POOL.radius - 0.15,
      0.26,
      8,
      36,
    );
    const bankRing = new THREE.Mesh(bankRingGeo, stoneMat);
    bankRing.rotation.x = Math.PI / 2;
    bankRing.scale.set(1, 1, 0.45);
    bankRing.position.y = 0.05;
    bankRing.receiveShadow = true;
    group.add(bankRing);

    // 2 stylized low-poly desert date palms beside the outer edge of the oasis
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
    this.disposables.push(waterGeo, waterMat, bankRingGeo, trunkMat, frondMat);

    const palmOffsets = [
      { x: -OASIS_POOL.radius + 0.1, z: -1.4, height: 4.4, lean: 0.18 },
      { x: -1.2, z: -OASIS_POOL.radius + 0.15, height: 3.6, lean: -0.15 },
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

      const frondGeo = new THREE.ConeGeometry(0.45, 2.2, 4);
      this.disposables.push(frondGeo);
      for (let f = 0; f < 6; f++) {
        const frond = new THREE.Mesh(frondGeo, frondMat);
        const angle = (f / 6) * Math.PI * 2;
        frond.position.set(Math.cos(angle) * 0.9, -0.15, Math.sin(angle) * 0.9);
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

  private buildSpawnGates(stoneMat: THREE.MeshStandardMaterial): void {
    const postGeo = new THREE.BoxGeometry(0.5, 2.1, 0.5);
    const lintelGeo = new THREE.BoxGeometry(2.5, 0.4, 0.62);
    const padGeo = new THREE.CircleGeometry(1.5, 24);
    const crystalGeo = new THREE.OctahedronGeometry(0.35, 0);

    const padMat = new THREE.MeshBasicMaterial({
      color: PALETTE.gateCrystal,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
    });

    this.disposables.push(postGeo, lintelGeo, padGeo, crystalGeo, padMat);

    for (const gate of SPAWN_GATES) {
      const group = new THREE.Group();
      const rimX = Math.cos(gate.angle) * (ARENA_RADIUS + 0.15);
      const rimZ = Math.sin(gate.angle) * (ARENA_RADIUS + 0.15);
      group.position.set(rimX, 0, rimZ);
      group.lookAt(0, 0, 0);

      const leftPost = new THREE.Mesh(postGeo, stoneMat);
      leftPost.position.set(-1.0, 1.05, 0);
      leftPost.castShadow = true;
      leftPost.receiveShadow = true;
      group.add(leftPost);

      const rightPost = new THREE.Mesh(postGeo, stoneMat);
      rightPost.position.set(1.0, 1.05, 0);
      rightPost.castShadow = true;
      rightPost.receiveShadow = true;
      group.add(rightPost);

      const lintel = new THREE.Mesh(lintelGeo, stoneMat);
      lintel.position.set(0, 2.18, 0);
      lintel.castShadow = true;
      lintel.receiveShadow = true;
      group.add(lintel);

      const crystalMat = new THREE.MeshStandardMaterial({
        color: PALETTE.gateCrystal,
        emissive: PALETTE.gateCrystal,
        emissiveIntensity: 0.2,
        roughness: 0.35,
        metalness: 0.1,
      });
      this.disposables.push(crystalMat);

      const crystal = new THREE.Mesh(crystalGeo, crystalMat);
      crystal.position.set(0, 2.86, 0);
      crystal.castShadow = true;
      group.add(crystal);

      const pad = new THREE.Mesh(padGeo, padMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(0, 0.025, 0.95);
      group.add(pad);

      this.scene.add(group);
      this.gateVisuals.push({
        crystal,
        material: crystalMat,
        pulseTimer: 0,
      });
    }
  }

  private buildDesertVista(
    sandTex: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
    stoneMat: THREE.MeshStandardMaterial,
  ): void {
    // Sculpted rolling desert dunes surrounding the arena
    const duneGeo = new THREE.PlaneGeometry(290, 290, 56, 56);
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
        const ridge1 = Math.sin(x * 0.055 + z * 0.035) * 3.8;
        const ridge2 = Math.cos(x * 0.032 - z * 0.062) * 2.9;
        const swell = Math.min(8, (dist - ARENA_RADIUS) * 0.06);
        const y = -1.75 + blend * (ridge1 + ridge2 + swell + 2.1);
        posAttr.setY(i, y);
      }
    }
    duneGeo.computeVertexNormals();

    const duneMat = new THREE.MeshStandardMaterial({
      map: sandTex.map,
      bumpMap: sandTex.bumpMap,
      bumpScale: 0.16,
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
    });
    const dunes = new THREE.Mesh(duneGeo, duneMat);
    dunes.receiveShadow = true;
    this.scene.add(dunes);
    this.disposables.push(duneGeo, duneMat);

    // Weathered desert obelisks protruding from the outer dunes
    const obeliskGeo = new THREE.CylinderGeometry(0.45, 1.05, 8.5, 4);
    const obeliskTipGeo = new THREE.ConeGeometry(0.45, 1.4, 4);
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
      const tip = new THREE.Mesh(obeliskTipGeo, stoneMat);
      tip.position.y = 8.45;
      group.add(shaft, tip);
      this.scene.add(group);
    }

    // Distant Desert Citadel silhouette on the northern horizon (-Z)
    const citadel = new THREE.Group();
    citadel.position.set(0, 1.5, -86);

    const citadelMat = new THREE.MeshStandardMaterial({
      color: 0xd9c2a3,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    });
    const spireMat = new THREE.MeshStandardMaterial({
      color: 0xe6be7a,
      roughness: 0.5,
      metalness: 0.25,
    });
    this.disposables.push(citadelMat, spireMat);

    const tier1 = new THREE.Mesh(new THREE.BoxGeometry(36, 10, 14), citadelMat);
    tier1.position.y = 5;
    const tier2 = new THREE.Mesh(new THREE.BoxGeometry(24, 9, 11), citadelMat);
    tier2.position.y = 14;
    const tier3 = new THREE.Mesh(new THREE.BoxGeometry(12, 8, 8), citadelMat);
    tier3.position.y = 22;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(4.8, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      spireMat,
    );
    dome.position.y = 25.5;
    citadel.add(tier1, tier2, tier3, dome);

    // Twin flanking citadel minarets
    const towerGeo = new THREE.CylinderGeometry(1.9, 2.6, 26, 8);
    const towerCapGeo = new THREE.ConeGeometry(2.3, 5.5, 8);
    this.disposables.push(towerGeo, towerCapGeo);
    for (const side of [-1, 1]) {
      const tower = new THREE.Mesh(towerGeo, citadelMat);
      tower.position.set(side * 22, 13, 2);
      const cap = new THREE.Mesh(towerCapGeo, spireMat);
      cap.position.set(side * 22, 28.5, 2);
      citadel.add(tower, cap);
    }

    this.scene.add(citadel);
  }

  private buildDustMotes(): void {
    const count = 140;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(Math.random()) * (ARENA_RADIUS + 6);
      const a = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = 0.6 + Math.random() * 6.5;
      positions[i * 3 + 2] = Math.sin(a) * r;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xebd09d,
      size: 0.22,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });

    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
    this.disposables.push(geo, mat);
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
