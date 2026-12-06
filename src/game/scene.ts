import * as THREE from 'three';
import { ARENA_RADIUS, PALETTE } from './constants';

export class ArenaScene {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;

  private readonly cameraTarget = new THREE.Vector3(0, 0, 0);
  private readonly desiredCameraPos = new THREE.Vector3();
  private readonly desiredLookAt = new THREE.Vector3();
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.backdrop);
    this.scene.fog = new THREE.Fog(PALETTE.backdrop, 38, 66);

    this.camera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / window.innerHeight,
      0.1,
      120,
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
    this.snapCameraTo(0, 0);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
  }

  public updateCamera(targetX: number, targetZ: number, dt: number): void {
    const isPortrait = window.innerHeight > window.innerWidth;
    const height = isPortrait ? 23.5 : 18.5;
    const zOffset = isPortrait ? 15.5 : 13.0;

    this.desiredCameraPos.set(targetX * 0.85, height, targetZ * 0.85 + zOffset);
    this.desiredLookAt.set(targetX * 0.9, 0, targetZ * 0.9);

    const smooth = 1 - Math.exp(-6.5 * dt);
    this.camera.position.lerp(this.desiredCameraPos, smooth);
    this.cameraTarget.lerp(this.desiredLookAt, smooth);
    this.camera.lookAt(this.cameraTarget);
  }

  public snapCameraTo(targetX: number, targetZ: number): void {
    const isPortrait = window.innerHeight > window.innerWidth;
    const height = isPortrait ? 23.5 : 18.5;
    const zOffset = isPortrait ? 15.5 : 13.0;

    this.camera.position.set(targetX * 0.85, height, targetZ * 0.85 + zOffset);
    this.cameraTarget.set(targetX * 0.9, 0, targetZ * 0.9);
    this.camera.lookAt(this.cameraTarget);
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

  private setupLighting(): void {
    const hemiLight = new THREE.HemisphereLight(0xfffaf2, 0xd8cab6, 1.15);
    this.scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfff4e0, 1.15);
    dirLight.position.set(14, 26, 12);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.camera.near = 4;
    dirLight.shadow.camera.far = 65;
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
      ARENA_RADIUS + 0.6,
      ARENA_RADIUS + 1.4,
      1.6,
      64,
    );
    const platformMat = new THREE.MeshStandardMaterial({
      color: PALETTE.arena,
      roughness: 0.92,
      metalness: 0.02,
    });
    const platform = new THREE.Mesh(platformGeo, platformMat);
    platform.position.y = -0.8;
    platform.receiveShadow = true;
    this.scene.add(platform);
    this.disposables.push(platformGeo, platformMat);

    // Outer sandstone rim
    const rimGeo = new THREE.TorusGeometry(ARENA_RADIUS + 0.35, 0.35, 12, 64);
    const rimMat = new THREE.MeshStandardMaterial({
      color: PALETTE.arenaRim,
      roughness: 0.9,
      metalness: 0.04,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.05;
    rim.receiveShadow = true;
    rim.castShadow = true;
    this.scene.add(rim);
    this.disposables.push(rimGeo, rimMat);

    // Subtle concentric arena rings for crisp spatial depth
    const ringRadii = [6, 12, ARENA_RADIUS - 0.5];
    const ringMat = new THREE.MeshStandardMaterial({
      color: PALETTE.arenaAccent,
      roughness: 0.95,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    this.disposables.push(ringMat);

    for (const r of ringRadii) {
      const ringGeo = new THREE.RingGeometry(r - 0.12, r + 0.12, 64);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.015;
      ring.receiveShadow = true;
      this.scene.add(ring);
      this.disposables.push(ringGeo);
    }

    // Minimalist perimeter sandstone monoliths outside the playable boundary
    const pillarGeo = new THREE.CylinderGeometry(0.42, 0.52, 1.35, 6);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: PALETTE.arenaRim,
      roughness: 0.88,
      metalness: 0.02,
    });
    this.disposables.push(pillarGeo, pillarMat);

    const pillarCount = 12;
    for (let i = 0; i < pillarCount; i++) {
      const angle = (i / pillarCount) * Math.PI * 2;
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(
        Math.cos(angle) * (ARENA_RADIUS + 0.5),
        0.55,
        Math.sin(angle) * (ARENA_RADIUS + 0.5),
      );
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.scene.add(pillar);
    }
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
