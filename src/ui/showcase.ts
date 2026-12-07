import * as THREE from 'three';
import {
  loadGlbTemplate,
  type HumanoidModelKey,
} from '../entities/glbCache';
import {
  buildDuneRangerRig,
  buildEnemyRig,
  loadHeroGlbModel,
  type CharacterRig,
} from '../entities/models';
import { PALETTE, SHOWCASE_ROSTER } from '../game/constants';
import type { ShowcaseCharacterId } from '../game/types';

export class CharacterShowcase {
  private readonly modal: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly nameEl: HTMLElement;
  private readonly roleEl: HTMLElement;
  private readonly factionEl: HTMLElement;
  private readonly descEl: HTMLElement;
  private readonly statsEl: HTMLElement;
  private readonly pillsContainer: HTMLElement;
  private readonly animBtn: HTMLButtonElement;

  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly turntable = new THREE.Group();

  private currentIndex = 0;
  private currentRig: CharacterRig | null = null;
  private isOpen = false;
  private animateRun = true;
  private rafId = 0;
  private lastTime = 0;
  private dragging = false;
  private lastPointerX = 0;
  private userYaw = 0.35;

  constructor() {
    this.modal = this.requireEl('showcase-modal');
    this.canvas = this.requireEl('showcase-canvas') as HTMLCanvasElement;
    this.nameEl = this.requireEl('showcase-name');
    this.roleEl = this.requireEl('showcase-role');
    this.factionEl = this.requireEl('showcase-faction');
    this.descEl = this.requireEl('showcase-desc');
    this.statsEl = this.requireEl('showcase-stats');
    this.pillsContainer = this.requireEl('showcase-pills');
    this.animBtn = this.requireEl('showcase-anim-btn') as HTMLButtonElement;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2a2130);

    this.camera = new THREE.PerspectiveCamera(40, 1.4, 0.1, 40);
    this.camera.position.set(0, 2.35, 5.1);
    this.camera.lookAt(0, 1.0, 0);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    const hemi = new THREE.HemisphereLight(0xb59ed6, 0xd49b6a, 1.05);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffd28f, 1.65);
    key.position.set(5, 7, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x8c87d9, 0.72);
    rim.position.set(-5, 4, -4);
    this.scene.add(rim);

    // Gilded sunstone display pedestal
    const pedGeo = new THREE.CylinderGeometry(1.55, 1.82, 0.38, 32);
    const pedMat = new THREE.MeshStandardMaterial({
      color: PALETTE.arena,
      roughness: 0.86,
      metalness: 0.05,
    });
    const pedestal = new THREE.Mesh(pedGeo, pedMat);
    pedestal.position.y = -0.19;
    pedestal.receiveShadow = true;
    this.turntable.add(pedestal);

    const trimGeo = new THREE.TorusGeometry(1.56, 0.055, 8, 36);
    const trimMat = new THREE.MeshStandardMaterial({
      color: PALETTE.goldPickup,
      emissive: 0xc28624,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.45,
    });
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.0;
    this.turntable.add(trim);

    this.scene.add(this.turntable);

    this.buildRosterPills();
    this.bindEvents();
  }

  public open(initialIndex = 0): void {
    this.isOpen = true;
    this.modal.classList.remove('hidden');
    this.selectIndex(initialIndex);
    this.resizeCanvas();
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public close(): void {
    this.isOpen = false;
    cancelAnimationFrame(this.rafId);
    this.modal.classList.add('hidden');
  }

  public isModalOpen(): boolean {
    return this.isOpen;
  }

  public dispose(): void {
    this.close();
    this.clearCurrentRig();
    this.renderer.dispose();
  }

  private buildRosterPills(): void {
    this.pillsContainer.innerHTML = '';
    SHOWCASE_ROSTER.forEach((entry, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'roster-pill';
      btn.textContent = entry.name.split(' ')[0];
      btn.style.setProperty('--accent', entry.accent);
      btn.addEventListener('click', () => this.selectIndex(idx));
      this.pillsContainer.appendChild(btn);
    });
  }

  private selectIndex(index: number): void {
    const count = SHOWCASE_ROSTER.length;
    this.currentIndex = ((index % count) + count) % count;
    const entry = SHOWCASE_ROSTER[this.currentIndex];

    this.nameEl.textContent = entry.name;
    this.roleEl.textContent = entry.role;
    this.factionEl.textContent = entry.faction.toUpperCase();
    this.factionEl.style.background = entry.accent;
    this.descEl.textContent = entry.description;
    this.statsEl.textContent = entry.stats;

    const pills = this.pillsContainer.querySelectorAll('.roster-pill');
    pills.forEach((pill, i) => {
      pill.classList.toggle('active', i === this.currentIndex);
    });

    this.loadRigFor(entry.id);
    this.userYaw = 0.4;
  }

  private loadRigFor(id: ShowcaseCharacterId): void {
    this.clearCurrentRig();

    const rig =
      id === 'hero' ? buildDuneRangerRig() : buildEnemyRig(id);
    this.currentRig = rig;
    this.turntable.add(rig.root);

    // Frame taller mini-boss slightly further back
    if (id === 'warlord') {
      this.camera.position.set(0, 3.05, 6.7);
      this.camera.lookAt(0, 1.45, 0);
    } else if (id === 'juggernaut') {
      this.camera.position.set(0, 2.55, 5.7);
      this.camera.lookAt(0, 1.15, 0);
    } else {
      this.camera.position.set(0, 2.25, 4.9);
      this.camera.lookAt(0, 0.95, 0);
    }

    if (
      id === 'hero' ||
      id === 'raider' ||
      id === 'juggernaut' ||
      id === 'acolyte' ||
      id === 'warlord'
    ) {
      const targetIdx = this.currentIndex;
      const key: HumanoidModelKey = id;
      void loadGlbTemplate(key).then((tpl) => {
        if (!tpl || !this.isOpen || this.currentIndex !== targetIdx) return;
        const upgraded =
          id === 'hero' ? null : buildEnemyRig(id);
        if (id === 'hero') {
          void loadHeroGlbModel().then((heroRig) => {
            if (!heroRig || !this.isOpen || this.currentIndex !== targetIdx) {
              heroRig?.dispose();
              return;
            }
            this.clearCurrentRig();
            this.currentRig = heroRig;
            this.turntable.add(heroRig.root);
          });
          return;
        }
        if (upgraded) {
          this.clearCurrentRig();
          this.currentRig = upgraded;
          this.turntable.add(upgraded.root);
        }
      });
    }
  }

  private clearCurrentRig(): void {
    if (!this.currentRig) return;
    this.turntable.remove(this.currentRig.root);
    this.currentRig.dispose();
    this.currentRig = null;
  }

  private readonly loop = (now: number): void => {
    if (!this.isOpen) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.dragging) {
      this.userYaw += dt * 0.55;
    }
    this.turntable.rotation.y = this.userYaw;

    if (this.currentRig) {
      const speed = this.animateRun ? 4.5 : 0;
      const attackPulse =
        this.animateRun && SHOWCASE_ROSTER[this.currentIndex].id === 'hero'
          ? Math.max(0, Math.sin(now * 0.005))
          : 0;
      this.currentRig.updateAnim(speed, dt, attackPulse);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private resizeCanvas(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(240, Math.round(rect.width));
    const height = Math.max(180, Math.round(rect.height));
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private bindEvents(): void {
    this.requireEl('showcase-close-btn').addEventListener('click', () => {
      this.close();
    });
    this.requireEl('showcase-prev-btn').addEventListener('click', () => {
      this.selectIndex(this.currentIndex - 1);
    });
    this.requireEl('showcase-next-btn').addEventListener('click', () => {
      this.selectIndex(this.currentIndex + 1);
    });
    this.animBtn.addEventListener('click', () => {
      this.animateRun = !this.animateRun;
      this.animBtn.textContent = this.animateRun ? 'Anim: Active' : 'Anim: Idle';
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastPointerX = e.clientX;
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      this.userYaw += dx * 0.012;
    });
    const endDrag = (): void => {
      this.dragging = false;
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);

    window.addEventListener('resize', () => {
      if (this.isOpen) this.resizeCanvas();
    });
  }

  private requireEl(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Missing required showcase element #${id}`);
    }
    return el;
  }
}
