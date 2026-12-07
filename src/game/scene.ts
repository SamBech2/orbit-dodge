import * as THREE from 'three';
import {
  ARENA_OBSTACLES,
  ARENA_RADIUS,
  PALETTE,
  SPAWN_GATES,
} from './constants';
import type { ScreenPoint } from './types';

interface GateVisual {
  crystal: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  pulseTimer: number;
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

  private dustPoints: THREE.Points | null = null;
  private shakeIntensity = 0;
  private animTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.backdrop);
    this.scene.fog = new THREE.Fog(PALETTE.backdrop, 42, 78);

    this.camera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / window.innerHeight,
      0.1,
      140,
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
    this.renderer.toneMappingExposure = 1.04;

    this.setupLighting();
    this.buildArena();
    this.buildObstacles();
    this.buildSpawnGates();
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
    // Zoomed out slightly with softer follow so more of the arena stays visible
    const height = isPortrait ? 27.5 : 21.5;
    const zOffset = isPortrait ? 17.5 : 14.5;
    const followFactor = isPortrait ? 0.56 : 0.62;

    this.desiredCameraPos.set(
      targetX * followFactor,
      height,
      targetZ * followFactor + zOffset,
    );
    this.desiredLookAt.set(targetX * (followFactor + 0.08), 0, targetZ * (followFactor + 0.08));

    const smooth = 1 - Math.exp(-6.0 * dt);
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
    this.updateAmbientEffects(dt);
  }

  public snapCameraTo(targetX: number, targetZ: number): void {
    const isPortrait = window.innerHeight > window.innerWidth;
    const height = isPortrait ? 27.5 : 21.5;
    const zOffset = isPortrait ? 17.5 : 14.5;
    const followFactor = isPortrait ? 0.56 : 0.62;

    this.shakeIntensity = 0;
    this.camera.position.set(
      targetX * followFactor,
      height,
      targetZ * followFactor + zOffset,
    );
    this.cameraTarget.set(targetX * (followFactor + 0.08), 0, targetZ * (followFactor + 0.08));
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
      this.dustPoints.rotation.y += dt * 0.035;
      this.dustPoints.position.y = Math.sin(this.animTime * 0.7) * 0.25;
    }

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
    const hemiLight = new THREE.HemisphereLight(0xfffaf2, 0xd8cab6, 1.18);
    this.scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfff3de, 1.18);
    dirLight.position.set(15, 28, 13);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.camera.near = 4;
    dirLight.shadow.camera.far = 70;
    const bound = ARENA_RADIUS + 5;
    dirLight.shadow.camera.left = -bound;
    dirLight.shadow.camera.right = bound;
    dirLight.shadow.camera.top = bound;
    dirLight.shadow.camera.bottom = -bound;
    dirLight.shadow.bias = -0.0008;
    this.scene.add(dirLight);
  }

  private buildArena(): void {
    // Main warm sandstone circular platform
    const platformGeo = new THREE.CylinderGeometry(
      ARENA_RADIUS + 0.65,
      ARENA_RADIUS + 1.6,
      1.8,
      64,
    );
    const platformMat = new THREE.MeshStandardMaterial({
      color: PALETTE.arena,
      roughness: 0.92,
      metalness: 0.02,
    });
    const platform = new THREE.Mesh(platformGeo, platformMat);
    platform.position.y = -0.9;
    platform.receiveShadow = true;
    this.scene.add(platform);
    this.disposables.push(platformGeo, platformMat);

    // Outer sandstone rim
    const rimGeo = new THREE.TorusGeometry(ARENA_RADIUS + 0.35, 0.38, 12, 64);
    const rimMat = new THREE.MeshStandardMaterial({
      color: PALETTE.arenaRim,
      roughness: 0.9,
      metalness: 0.03,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.06;
    rim.receiveShadow = true;
    rim.castShadow = true;
    this.scene.add(rim);
    this.disposables.push(rimGeo, rimMat);

    // Carved sunstone mosaic rings & radial spokes
    const mosaicMat = new THREE.MeshStandardMaterial({
      color: PALETTE.arenaMosaic,
      roughness: 0.95,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    this.disposables.push(mosaicMat);

    const ringRadii = [3.2, 7.2, 12.8, ARENA_RADIUS - 0.6];
    for (const r of ringRadii) {
      const ringGeo = new THREE.RingGeometry(r - 0.14, r + 0.14, 64);
      const ring = new THREE.Mesh(ringGeo, mosaicMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.016;
      ring.receiveShadow = true;
      this.scene.add(ring);
      this.disposables.push(ringGeo);
    }

    // Center sunstone emblem disc
    const centerGeo = new THREE.CircleGeometry(1.7, 24);
    const centerMat = new THREE.MeshStandardMaterial({
      color: PALETTE.arenaAccent,
      roughness: 0.94,
      metalness: 0.0,
    });
    const centerDisc = new THREE.Mesh(centerGeo, centerMat);
    centerDisc.rotation.x = -Math.PI / 2;
    centerDisc.position.y = 0.014;
    centerDisc.receiveShadow = true;
    this.scene.add(centerDisc);
    this.disposables.push(centerGeo, centerMat);

    // Subtle radial stone lines
    const spokeGeo = new THREE.PlaneGeometry(0.16, ARENA_RADIUS * 1.85);
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(spokeGeo, mosaicMat);
      spoke.rotation.x = -Math.PI / 2;
      spoke.rotation.z = (i / 6) * Math.PI;
      spoke.position.y = 0.012;
      spoke.receiveShadow = true;
      this.scene.add(spoke);
    }
    this.disposables.push(spokeGeo);
  }

  private buildObstacles(): void {
    const baseGeo = new THREE.CylinderGeometry(1.32, 1.48, 0.55, 8);
    const columnGeo = new THREE.CylinderGeometry(1.02, 1.18, 2.2, 8);
    const capGeo = new THREE.CylinderGeometry(1.22, 1.1, 0.36, 8);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: PALETTE.pillar,
      roughness: 0.88,
      metalness: 0.03,
      flatShading: true,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: PALETTE.pillarCap,
      roughness: 0.85,
      metalness: 0.04,
      flatShading: true,
    });
    this.disposables.push(baseGeo, columnGeo, capGeo, pillarMat, capMat);

    for (const obs of ARENA_OBSTACLES) {
      const group = new THREE.Group();
      group.position.set(obs.x, 0, obs.z);

      const base = new THREE.Mesh(baseGeo, capMat);
      base.position.y = 0.275;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      const col = new THREE.Mesh(columnGeo, pillarMat);
      col.position.y = 1.45;
      col.castShadow = true;
      col.receiveShadow = true;
      group.add(col);

      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = 2.65;
      cap.castShadow = true;
      cap.receiveShadow = true;
      group.add(cap);

      this.scene.add(group);
    }
  }

  private buildSpawnGates(): void {
    const postGeo = new THREE.BoxGeometry(0.45, 1.85, 0.45);
    const lintelGeo = new THREE.BoxGeometry(2.3, 0.36, 0.55);
    const padGeo = new THREE.CircleGeometry(1.35, 24);
    const crystalGeo = new THREE.OctahedronGeometry(0.32, 0);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: PALETTE.gateStone,
      roughness: 0.88,
      metalness: 0.04,
      flatShading: true,
    });
    const padMat = new THREE.MeshBasicMaterial({
      color: PALETTE.gateCrystal,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
    });

    this.disposables.push(postGeo, lintelGeo, padGeo, crystalGeo, stoneMat, padMat);

    for (const gate of SPAWN_GATES) {
      const group = new THREE.Group();
      const rimX = Math.cos(gate.angle) * (ARENA_RADIUS + 0.1);
      const rimZ = Math.sin(gate.angle) * (ARENA_RADIUS + 0.1);
      group.position.set(rimX, 0, rimZ);
      group.lookAt(0, 0, 0);

      const leftPost = new THREE.Mesh(postGeo, stoneMat);
      leftPost.position.set(-0.92, 0.92, 0);
      leftPost.castShadow = true;
      leftPost.receiveShadow = true;
      group.add(leftPost);

      const rightPost = new THREE.Mesh(postGeo, stoneMat);
      rightPost.position.set(0.92, 0.92, 0);
      rightPost.castShadow = true;
      rightPost.receiveShadow = true;
      group.add(rightPost);

      const lintel = new THREE.Mesh(lintelGeo, stoneMat);
      lintel.position.set(0, 1.92, 0);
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
      crystal.position.set(0, 2.55, 0);
      crystal.castShadow = true;
      group.add(crystal);

      const pad = new THREE.Mesh(padGeo, padMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(0, 0.025, 0.85);
      group.add(pad);

      this.scene.add(group);
      this.gateVisuals.push({
        crystal,
        material: crystalMat,
        pulseTimer: 0,
      });
    }
  }

  private buildDustMotes(): void {
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(Math.random()) * (ARENA_RADIUS + 2);
      const a = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = 0.6 + Math.random() * 5.5;
      positions[i * 3 + 2] = Math.sin(a) * r;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xe6c896,
      size: 0.18,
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
