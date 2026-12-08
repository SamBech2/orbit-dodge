import * as THREE from 'three';
import type { BiomeConfig } from '../game/biomes/types';
import { DESERT_BIOME } from '../game/biomes/desert';
import { getRuneCircleTexture } from '../game/charTextures';
import { isInsideHazardZone } from '../game/collision';
import {
  ALPINE_SPRING_DASH_RECHARGE_MULT,
  ALPINE_SPRING_SPEED_MULT,
  ARENA_EVENT_BASE_COOLDOWN,
  ARENA_EVENT_INITIAL_DELAY,
  ARENA_EVENT_MIN_COOLDOWN,
  ARENA_EVENT_MIN_WAVE,
  ARENA_EVENT_TELEGRAPH_DURATION,
  ARENA_OUTSIDE_DAMAGE_INTERVAL,
  ARENA_RADIUS,
  ARENA_SHRINK_RADII,
  ARENA_SHRINK_SPEED,
  ARENA_SHRINK_START_WAVE,
  CORAL_FIRE_RATE_MULT,
  OASIS_FIRE_RATE_MULT,
  VOLCANIC_VENT_DAMAGE_MULT,
  VOLCANIC_VENT_OVERHEAT_SECONDS,
} from '../game/constants';
import type { BiomeId } from '../game/types';
import type { EnemyEntity } from './enemies';

/** Per-frame environmental modifiers applied to the player. */
export interface ArenaPlayerModifiers {
  windX: number;
  windZ: number;
  speedMult: number;
  frictionMult: number;
  fireRateMult: number;
  damageMult: number;
  dashRechargeMult: number;
  fogFactor: number;
  eventBanner: string | null;
  eventUrgent: boolean;
  zoneBadge: string | null;
  zoneDanger: boolean;
}

/** Per-entity environmental modifier applied to enemies inside EnemyManager. */
export interface ArenaEnemyEnvMod {
  speedMult: number;
  pushX: number;
  pushZ: number;
  frictionMult: number;
}

/** Callbacks fired by arena events and hazard zones back into GameEngine. */
export interface ArenaEventCallbacks {
  onEventTelegraph?: (toastText: string) => void;
  onEventStart?: () => void;
  onShrinkStart?: (toastText: string) => void;
  onPlayerHazardHit?: (dx: number, dz: number, label: string) => void;
  onEnemyHazardHit?: (
    enemy: EnemyEntity,
    damage: number,
    kbX: number,
    kbZ: number,
    ringColor: number,
  ) => void;
  onApplyVenom?: (enemy: EnemyEntity, duration: number) => void;
  onApplyChill?: (enemy: EnemyEntity, duration: number) => void;
  onSpawnLavaPool?: (x: number, z: number, radius: number, duration: number) => void;
  onImpactEffect?: (x: number, z: number, color: number, radius: number, shake: number) => void;
}

interface ShrinkTheme {
  label: string;
  warning: string;
  color: number;
  bandColor: number;
}

const SHRINK_THEMES: Record<BiomeId, ShrinkTheme> = {
  desert: {
    label: 'SANDSTORM WALL CLOSING IN!',
    warning: 'SANDSTORM WALL — RETURN INSIDE!',
    color: 0xffb35c,
    bandColor: 0xc96a2b,
  },
  tundra: {
    label: 'ICE SHELF CRACKING — MOVE INWARD!',
    warning: 'CRACKING ICE — RETURN INSIDE!',
    color: 0x7ef2ff,
    bandColor: 0x2578a8,
  },
  rainforest: {
    label: 'THORN CANOPY CLOSING IN!',
    warning: 'TOXIC OVERGROWTH — RETURN INSIDE!',
    color: 0x52f28e,
    bandColor: 0x1e6b3f,
  },
  alpine: {
    label: 'SUMMIT WHITEOUT CLOSING IN!',
    warning: 'GALE FRONT — RETURN INSIDE!',
    color: 0x99dcff,
    bandColor: 0x3b6c94,
  },
  volcanic: {
    label: 'CALDERA LAVA RISING — STAY INSIDE!',
    warning: 'RISING LAVA — RETURN INSIDE!',
    color: 0xff5a2e,
    bandColor: 0xb82414,
  },
  waterworld: {
    label: 'ABYSSAL TIDE CLOSING IN!',
    warning: 'MAELSTROM RIM — RETURN INSIDE!',
    color: 0x45e8d8,
    bandColor: 0x124f68,
  },
};

const EVENT_TELEGRAPH_LABELS: Record<BiomeId, string> = {
  desert: 'SANDSTORM APPROACHING!',
  tundra: 'BLIZZARD — BLACK ICE FORMING!',
  rainforest: 'OVERGROWTH — VINE SNARES ERUPTING!',
  alpine: 'AVALANCHE INCOMING — CLEAR THE LANES!',
  volcanic: 'METEOR SHOWER — WATCH THE SKIES!',
  waterworld: 'MAELSTROM SURGE — ROGUE WHIRLPOOLS!',
};

const EVENT_ACTIVE_LABELS: Record<BiomeId, string> = {
  desert: 'SANDSTORM ACTIVE • SEEK OASIS SHELTER',
  tundra: 'BLACK ICE SQUALL • WATCH YOUR FOOTING',
  rainforest: 'VINE SNARES ACTIVE • DASH TO BREAK FREE',
  alpine: 'AVALANCHE SWEEPING THE PASS!',
  volcanic: 'METEOR SHOWER • DODGE FALLING FIRE!',
  waterworld: 'ROGUE MAELSTROMS • AVOID THE EYE!',
};

interface WindStreak {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  x: number;
  y: number;
  z: number;
  speed: number;
  phase: number;
}

interface FloorPatch {
  kind: 'ice' | 'snare';
  x: number;
  z: number;
  radius: number;
  active: boolean;
  group: THREE.Group;
  disc: THREE.Mesh;
  discMat: THREE.MeshBasicMaterial;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  pulsePhase: number;
}

interface AvalancheLane {
  centerX: number;
  centerZ: number;
  dirX: number;
  dirZ: number;
  perpX: number;
  perpZ: number;
  halfWidth: number;
  length: number;
  progress: number;
  active: boolean;
  hitPlayer: boolean;
  hitEnemyIds: Set<number>;
  telegraphMesh: THREE.Mesh;
  telegraphMat: THREE.MeshBasicMaterial;
  waveGroup: THREE.Group;
}

interface FallingMeteor {
  x: number;
  z: number;
  radius: number;
  timer: number;
  duration: number;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  fill: THREE.Mesh;
  fillMat: THREE.MeshBasicMaterial;
  rock: THREE.Mesh;
  rockMat: THREE.MeshStandardMaterial;
}

interface RoamingMaelstrom {
  x: number;
  z: number;
  vx: number;
  vz: number;
  outerRadius: number;
  eyeRadius: number;
  active: boolean;
  eyeTickTimer: number;
  group: THREE.Group;
  swirl: THREE.Mesh;
  swirlMat: THREE.MeshBasicMaterial;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
}

type EventPhase = 'idle' | 'telegraph' | 'active';

/**
 * Manages Sprint 2 Living Arena systems:
 * - A1: Per-biome dynamic wave events (Wave 3+)
 * - A2: Tactical biome hazard zone effects (player buffs/risks + enemy hazards)
 * - A3: Waves 8–10 encroaching outer hazard ring
 */
export class ArenaEventManager {
  private readonly scene: THREE.Scene;
  private readonly root = new THREE.Group();
  private biome: BiomeConfig = DESERT_BIOME;

  // Shared geometries
  private readonly circleGeo: THREE.CircleGeometry;
  private readonly ringGeo: THREE.RingGeometry;
  private readonly planeGeo: THREE.PlaneGeometry;
  private readonly streakGeo: THREE.PlaneGeometry;
  private readonly boulderGeo: THREE.DodecahedronGeometry;
  private readonly thornGeo: THREE.ConeGeometry;

  // A3: Encroaching safe boundary ring
  private readonly shrinkGroup = new THREE.Group();
  private readonly shrinkLineMesh: THREE.Mesh;
  private readonly shrinkLineMat: THREE.MeshBasicMaterial;
  private readonly shrinkBandMesh: THREE.Mesh;
  private readonly shrinkBandMat: THREE.MeshBasicMaterial;
  private safeRadius = ARENA_RADIUS;
  private shrinkAnnouncedWave = 0;
  private outsideDamageTimer = 0;
  private shrinkPulse = 0;

  // A1: Dynamic event state
  private eventPhase: EventPhase = 'idle';
  private eventTimer = ARENA_EVENT_INITIAL_DELAY;
  private eventDuration = 0;
  private windX = 0;
  private windZ = 0;
  private fogFactor = 1;
  private meteorSpawnTimer = 0;
  private meteorsRemaining = 0;

  private readonly windStreaks: WindStreak[] = [];
  private readonly floorPatches: FloorPatch[] = [];
  private readonly avalancheLanes: AvalancheLane[] = [];
  private readonly meteors: FallingMeteor[] = [];
  private readonly maelstroms: RoamingMaelstrom[] = [];

  // A2: Hazard zone timers
  private enemyZoneTickTimer = 0;
  private volcanicHeatTimer = 0;
  private snareVenomTickTimer = 0;

  // Reusable scratch object to avoid per-enemy allocations
  private readonly enemyEnvOut: ArenaEnemyEnvMod = {
    speedMult: 1,
    pushX: 0,
    pushZ: 0,
    frictionMult: 1,
  };

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.scene.add(this.root);

    this.circleGeo = new THREE.CircleGeometry(1, 32);
    this.ringGeo = new THREE.RingGeometry(0.86, 1.0, 48);
    this.planeGeo = new THREE.PlaneGeometry(1, 1);
    this.streakGeo = new THREE.PlaneGeometry(4.4, 0.22);
    this.boulderGeo = new THREE.DodecahedronGeometry(0.9, 0);
    this.thornGeo = new THREE.ConeGeometry(0.24, 0.95, 5);

    // Outer danger band (inner radius = 1, outer radius = 2.1 -> covers past rim)
    const bandGeo = new THREE.RingGeometry(1.0, 2.2, 72);
    this.shrinkBandMat = new THREE.MeshBasicMaterial({
      color: 0xc96a2b,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.shrinkBandMesh = new THREE.Mesh(bandGeo, this.shrinkBandMat);
    this.shrinkBandMesh.rotation.x = -Math.PI / 2;
    this.shrinkBandMesh.position.y = 0.055;

    const lineGeo = new THREE.RingGeometry(0.986, 1.014, 72);
    this.shrinkLineMat = new THREE.MeshBasicMaterial({
      color: 0xffb35c,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.shrinkLineMesh = new THREE.Mesh(lineGeo, this.shrinkLineMat);
    this.shrinkLineMesh.rotation.x = -Math.PI / 2;
    this.shrinkLineMesh.position.y = 0.085;

    this.shrinkGroup.add(this.shrinkBandMesh, this.shrinkLineMesh);
    this.shrinkGroup.visible = false;
    this.root.add(this.shrinkGroup);
  }

  public setBiome(config: BiomeConfig): void {
    this.biome = config;
    const theme = SHRINK_THEMES[config.id];
    this.shrinkLineMat.color.setHex(theme.color);
    this.shrinkBandMat.color.setHex(theme.bandColor);
    this.reset();
  }

  public reset(): void {
    this.clearEventVisuals();
    this.eventPhase = 'idle';
    this.eventTimer = ARENA_EVENT_INITIAL_DELAY;
    this.eventDuration = 0;
    this.windX = 0;
    this.windZ = 0;
    this.fogFactor = 1;
    this.meteorSpawnTimer = 0;
    this.meteorsRemaining = 0;

    this.safeRadius = ARENA_RADIUS;
    this.shrinkAnnouncedWave = 0;
    this.outsideDamageTimer = 0;
    this.shrinkPulse = 0;
    this.shrinkGroup.visible = false;
    this.shrinkLineMat.opacity = 0;
    this.shrinkBandMat.opacity = 0;

    this.enemyZoneTickTimer = 0;
    this.volcanicHeatTimer = 0;
    this.snareVenomTickTimer = 0;
  }

  public getSafeRadius(): number {
    return this.safeRadius;
  }

  /**
   * Computes per-enemy movement modifiers from active wave events and biome
   * hazard zones (reuses internal scratch object — do not store reference).
   */
  public getEnemyEnvModifier(x: number, z: number): ArenaEnemyEnvMod {
    const out = this.enemyEnvOut;
    out.speedMult = 1;
    out.pushX = 0;
    out.pushZ = 0;
    out.frictionMult = 1;

    // A2: Biome hazard zone asymmetric slow for enemies
    if (isInsideHazardZone(x, z)) {
      if (this.biome.id === 'desert') {
        out.speedMult *= 0.65;
      } else if (this.biome.id === 'rainforest') {
        out.speedMult *= 0.62;
      } else if (this.biome.id === 'waterworld') {
        out.speedMult *= 0.58;
      }
    }

    // A1: Active event forces
    if (this.eventPhase === 'active') {
      if (this.biome.id === 'desert') {
        const shelter = isInsideHazardZone(x, z) ? 0.25 : 1;
        out.pushX += this.windX * 0.72 * shelter;
        out.pushZ += this.windZ * 0.72 * shelter;
      } else if (this.biome.id === 'tundra') {
        out.pushX += this.windX * 0.6;
        out.pushZ += this.windZ * 0.6;
        if (!isInsideHazardZone(x, z) && this.isInsidePatch('ice', x, z)) {
          out.frictionMult = 0.22;
          out.speedMult *= 1.15;
        }
      } else if (this.biome.id === 'rainforest') {
        if (this.isInsidePatch('snare', x, z)) {
          out.speedMult *= 0.42;
        }
      } else if (this.biome.id === 'waterworld') {
        for (const m of this.maelstroms) {
          if (!m.active) continue;
          const dx = m.x - x;
          const dz = m.z - z;
          const distSq = dx * dx + dz * dz;
          if (distSq < m.outerRadius * m.outerRadius && distSq > 0.04) {
            const dist = Math.sqrt(distSq);
            const pull = (1 - dist / m.outerRadius) * 6.8;
            out.pushX += (dx / dist) * pull;
            out.pushZ += (dz / dist) * pull;
          }
        }
      }
    }

    return out;
  }

  public update(
    dt: number,
    wave: number,
    portalOpen: boolean,
    playerX: number,
    playerZ: number,
    playerRadius: number,
    playerDashInvuln: boolean,
    enemies: EnemyEntity[],
    callbacks: ArenaEventCallbacks,
  ): ArenaPlayerModifiers {
    // 1. Update A3 shrinking safe ring (Waves 8–10, recedes when portal opens)
    this.updateShrinkRing(
      dt,
      wave,
      portalOpen,
      playerX,
      playerZ,
      playerDashInvuln,
      callbacks,
    );

    // 2. Update A1 per-biome dynamic wave events (Wave 3+, paused once portal opens)
    this.updateWaveEvents(
      dt,
      wave,
      portalOpen,
      playerX,
      playerZ,
      playerRadius,
      playerDashInvuln,
      enemies,
      callbacks,
    );

    // 3. Evaluate A2 tactical biome hazard zones for player + enemies
    return this.evaluatePlayerAndZoneEffects(
      dt,
      playerX,
      playerZ,
      playerDashInvuln,
      enemies,
      callbacks,
    );
  }

  private updateShrinkRing(
    dt: number,
    wave: number,
    portalOpen: boolean,
    playerX: number,
    playerZ: number,
    playerDashInvuln: boolean,
    callbacks: ArenaEventCallbacks,
  ): void {
    const targetRadius =
      portalOpen || wave < ARENA_SHRINK_START_WAVE
        ? ARENA_RADIUS
        : (ARENA_SHRINK_RADII[Math.min(10, wave)] ?? 32.5);

    if (
      !portalOpen &&
      wave >= ARENA_SHRINK_START_WAVE &&
      this.shrinkAnnouncedWave < ARENA_SHRINK_START_WAVE
    ) {
      this.shrinkAnnouncedWave = wave;
      callbacks.onShrinkStart?.(SHRINK_THEMES[this.biome.id].label);
    }

    if (this.safeRadius > targetRadius) {
      this.safeRadius = Math.max(
        targetRadius,
        this.safeRadius - ARENA_SHRINK_SPEED * dt,
      );
    } else if (this.safeRadius < targetRadius) {
      this.safeRadius = Math.min(
        targetRadius,
        this.safeRadius + ARENA_SHRINK_SPEED * 3.5 * dt,
      );
    }

    const active = this.safeRadius < ARENA_RADIUS - 0.15;
    this.shrinkGroup.visible = active;
    if (!active) {
      this.outsideDamageTimer = 0;
      return;
    }

    this.shrinkPulse += dt;
    const blend = Math.min(1, (ARENA_RADIUS - this.safeRadius) / 3.2);
    this.shrinkLineMesh.scale.setScalar(this.safeRadius);
    this.shrinkBandMesh.scale.setScalar(this.safeRadius);
    this.shrinkLineMat.opacity =
      blend * (0.72 + Math.sin(this.shrinkPulse * 5.2) * 0.2);
    this.shrinkBandMat.opacity = blend * 0.24;

    const playerDist = Math.hypot(playerX, playerZ);
    if (playerDist > this.safeRadius + 0.25) {
      this.outsideDamageTimer += dt;
      if (this.outsideDamageTimer >= ARENA_OUTSIDE_DAMAGE_INTERVAL) {
        this.outsideDamageTimer = 0;
        if (!playerDashInvuln) {
          const inv = playerDist > 0.01 ? 1 / playerDist : 1;
          callbacks.onPlayerHazardHit?.(
            -playerX * inv,
            -playerZ * inv,
            SHRINK_THEMES[this.biome.id].warning,
          );
        }
      }
    } else {
      this.outsideDamageTimer = Math.max(0, this.outsideDamageTimer - dt * 2);
    }
  }

  private updateWaveEvents(
    dt: number,
    wave: number,
    portalOpen: boolean,
    playerX: number,
    playerZ: number,
    playerRadius: number,
    playerDashInvuln: boolean,
    enemies: EnemyEntity[],
    callbacks: ArenaEventCallbacks,
  ): void {
    // Smoothly return fog to normal when no storm is active
    const wantFog =
      this.eventPhase !== 'idle' && this.biome.id === 'desert'
        ? this.eventPhase === 'active'
          ? 0.64
          : 0.84
        : this.eventPhase !== 'idle' && this.biome.id === 'tundra'
          ? this.eventPhase === 'active'
            ? 0.76
            : 0.9
          : 1;
    this.fogFactor += (wantFog - this.fogFactor) * Math.min(1, dt * 2.4);

    if (portalOpen || wave < ARENA_EVENT_MIN_WAVE) {
      if (this.eventPhase !== 'idle') {
        this.clearEventVisuals();
        this.eventPhase = 'idle';
      }
      return;
    }

    if (this.eventPhase === 'idle') {
      this.eventTimer -= dt;
      if (this.eventTimer <= 0) {
        this.beginEventTelegraph(wave, playerX, playerZ, callbacks);
      }
      return;
    }

    if (this.eventPhase === 'telegraph') {
      this.eventTimer -= dt;
      this.animateEventTelegraph(dt);
      if (this.eventTimer <= 0) {
        this.activateEvent(wave, callbacks);
      }
      return;
    }

    // Active event phase
    this.eventTimer -= dt;
    this.updateActiveEventEffects(
      dt,
      playerX,
      playerZ,
      playerRadius,
      playerDashInvuln,
      enemies,
      callbacks,
    );

    if (this.eventTimer <= 0 && this.meteors.length === 0) {
      this.clearEventVisuals();
      this.eventPhase = 'idle';
      const waveReduction = Math.max(0, wave - ARENA_EVENT_MIN_WAVE) * 0.7;
      this.eventTimer = Math.max(
        ARENA_EVENT_MIN_COOLDOWN,
        ARENA_EVENT_BASE_COOLDOWN - waveReduction,
      );
    }
  }

  private beginEventTelegraph(
    wave: number,
    playerX: number,
    playerZ: number,
    callbacks: ArenaEventCallbacks,
  ): void {
    this.clearEventVisuals();
    this.eventPhase = 'telegraph';
    this.eventDuration = ARENA_EVENT_TELEGRAPH_DURATION;
    this.eventTimer = ARENA_EVENT_TELEGRAPH_DURATION;

    const id = this.biome.id;
    callbacks.onEventTelegraph?.(EVENT_TELEGRAPH_LABELS[id]);

    if (id === 'desert') {
      const angle = Math.random() * Math.PI * 2;
      this.windX = Math.cos(angle) * 4.5;
      this.windZ = Math.sin(angle) * 4.5;
      this.spawnWindStreaks(0xf6c978, 56, angle);
    } else if (id === 'tundra') {
      const angle = Math.random() * Math.PI * 2;
      this.windX = Math.cos(angle) * 2.5;
      this.windZ = Math.sin(angle) * 2.5;
      this.spawnWindStreaks(0xd6f7ff, 44, angle);
      this.spawnFloorPatches('ice', 5, 4.9, 0x8ef3ff);
    } else if (id === 'rainforest') {
      this.spawnFloorPatches('snare', 6, 4.1, 0x45eb89);
    } else if (id === 'alpine') {
      const laneCount = wave >= 7 ? 3 : 2;
      this.spawnAvalancheLanes(laneCount, playerX, playerZ);
    } else if (id === 'volcanic') {
      this.meteorsRemaining = wave >= 7 ? 10 : 8;
      this.meteorSpawnTimer = 0.25;
    } else if (id === 'waterworld') {
      this.spawnMaelstroms(3);
    }
  }

  private activateEvent(wave: number, callbacks: ArenaEventCallbacks): void {
    this.eventPhase = 'active';
    callbacks.onEventStart?.();

    const id = this.biome.id;
    if (id === 'desert') {
      this.eventDuration = 8.5;
    } else if (id === 'tundra') {
      this.eventDuration = 10.0;
      for (const patch of this.floorPatches) {
        patch.active = true;
        patch.discMat.opacity = 0.34;
        patch.ringMat.opacity = 0.82;
      }
    } else if (id === 'rainforest') {
      this.eventDuration = 9.0;
      for (const patch of this.floorPatches) {
        patch.active = true;
        patch.discMat.opacity = 0.3;
        patch.ringMat.opacity = 0.85;
      }
    } else if (id === 'alpine') {
      this.eventDuration = 2.6;
      for (const lane of this.avalancheLanes) {
        lane.active = true;
        lane.waveGroup.visible = true;
        lane.telegraphMat.opacity = 0.18;
      }
    } else if (id === 'volcanic') {
      this.eventDuration = wave >= 7 ? 9.5 : 8.0;
    } else if (id === 'waterworld') {
      this.eventDuration = 9.5;
      for (const m of this.maelstroms) {
        m.active = true;
        m.swirlMat.opacity = 0.62;
        m.ringMat.opacity = 0.88;
      }
    }
    this.eventTimer = this.eventDuration;
  }

  private animateEventTelegraph(dt: number): void {
    const progress =
      1 - Math.max(0, this.eventTimer) / Math.max(0.01, this.eventDuration);
    const pulse = 0.5 + Math.sin(progress * Math.PI * 10) * 0.3;

    this.animateWindStreaks(dt, 0.35 + progress * 0.4);

    for (const patch of this.floorPatches) {
      patch.ringMat.opacity = 0.35 + pulse * 0.45;
      patch.discMat.opacity = 0.06 + progress * 0.14;
      patch.ring.rotation.z += dt * 1.6;
    }

    for (const lane of this.avalancheLanes) {
      lane.telegraphMat.opacity = 0.14 + progress * 0.28 + pulse * 0.1;
    }

    for (const m of this.maelstroms) {
      m.ring.rotation.z += dt * 2.5;
      m.ringMat.opacity = 0.3 + progress * 0.5;
      m.swirlMat.opacity = 0.12 + progress * 0.25;
    }
  }

  private updateActiveEventEffects(
    dt: number,
    playerX: number,
    playerZ: number,
    playerRadius: number,
    playerDashInvuln: boolean,
    enemies: EnemyEntity[],
    callbacks: ArenaEventCallbacks,
  ): void {
    const id = this.biome.id;
    const fadeOut = Math.min(1, Math.max(0, this.eventTimer / 1.2));

    if (id === 'desert' || id === 'tundra') {
      this.animateWindStreaks(dt, fadeOut);
    }

    if (id === 'tundra' || id === 'rainforest') {
      this.snareVenomTickTimer -= dt;
      const tickSnareVenom = id === 'rainforest' && this.snareVenomTickTimer <= 0;
      if (tickSnareVenom) {
        this.snareVenomTickTimer = 1.0;
      }

      for (const patch of this.floorPatches) {
        patch.pulsePhase += dt;
        patch.ring.rotation.z += dt * (id === 'tundra' ? 0.6 : -1.2);
        patch.discMat.opacity = (id === 'tundra' ? 0.34 : 0.28) * fadeOut;
        patch.ringMat.opacity = 0.82 * fadeOut;

        if (tickSnareVenom) {
          const rSq = patch.radius * patch.radius;
          for (const e of enemies) {
            const dx = e.x - patch.x;
            const dz = e.z - patch.z;
            if (dx * dx + dz * dz <= rSq) {
              callbacks.onApplyVenom?.(e, 2.5);
            }
          }
        }
      }
    }

    if (id === 'alpine') {
      for (const lane of this.avalancheLanes) {
        if (!lane.active) continue;
        lane.progress += dt / 2.2;
        const clamped = Math.min(1, lane.progress);
        const travel = (clamped - 0.5) * lane.length;
        const wx = lane.centerX + lane.dirX * travel;
        const wz = lane.centerZ + lane.dirZ * travel;
        lane.waveGroup.position.set(wx, 0, wz);
        lane.waveGroup.children.forEach((child, idx) => {
          child.rotation.x += dt * (4 + (idx % 3) * 1.5);
          child.rotation.z += dt * 3;
        });

        // Hit check against wave front band
        const hitLen = 2.8;
        if (!lane.hitPlayer && !playerDashInvuln) {
          const rx = playerX - wx;
          const rz = playerZ - wz;
          const along = rx * lane.dirX + rz * lane.dirZ;
          const across = rx * lane.perpX + rz * lane.perpZ;
          if (
            Math.abs(along) <= hitLen + playerRadius &&
            Math.abs(across) <= lane.halfWidth + playerRadius * 0.5
          ) {
            lane.hitPlayer = true;
            callbacks.onPlayerHazardHit?.(
              lane.dirX,
              lane.dirZ,
              'AVALANCHE IMPACT!',
            );
          }
        }

        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          if (lane.hitEnemyIds.has(e.id)) continue;
          const rx = e.x - wx;
          const rz = e.z - wz;
          const along = rx * lane.dirX + rz * lane.dirZ;
          const across = rx * lane.perpX + rz * lane.perpZ;
          if (
            Math.abs(along) <= hitLen + e.radius &&
            Math.abs(across) <= lane.halfWidth + e.radius * 0.6
          ) {
            lane.hitEnemyIds.add(e.id);
            callbacks.onEnemyHazardHit?.(
              e,
              3,
              lane.dirX * 14,
              lane.dirZ * 14,
              0xbbeaff,
            );
          }
        }
      }
    }

    if (id === 'volcanic') {
      if (this.meteorsRemaining > 0 && this.eventTimer > 1.2) {
        this.meteorSpawnTimer -= dt;
        if (this.meteorSpawnTimer <= 0) {
          this.meteorSpawnTimer = 0.85;
          this.meteorsRemaining -= 1;
          this.spawnMeteor(playerX, playerZ);
        }
      }

      for (let i = this.meteors.length - 1; i >= 0; i--) {
        const m = this.meteors[i];
        m.timer -= dt;
        const progress = Math.min(1, 1 - m.timer / m.duration);
        m.fill.scale.setScalar(Math.max(0.1, m.radius * progress));
        m.ringMat.opacity = 0.55 + Math.sin(progress * Math.PI * 8) * 0.35;
        m.rock.position.y = (1 - progress) * 24 + 0.5;
        m.rock.rotation.x += dt * 7;
        m.rock.rotation.z += dt * 5;

        if (m.timer <= 0) {
          this.cleanupMeteor(m);
          this.meteors.splice(i, 1);
          callbacks.onImpactEffect?.(m.x, m.z, 0xff5a2e, m.radius + 0.7, 0.32);
          callbacks.onSpawnLavaPool?.(m.x, m.z, m.radius * 0.72, 3.6);

          if (!playerDashInvuln) {
            const pdx = playerX - m.x;
            const pdz = playerZ - m.z;
            const pHit = m.radius + playerRadius * 0.5;
            if (pdx * pdx + pdz * pdz <= pHit * pHit) {
              callbacks.onPlayerHazardHit?.(pdx, pdz, 'METEOR STRIKE!');
            }
          }

          for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            const edx = e.x - m.x;
            const edz = e.z - m.z;
            const eHit = m.radius + e.radius;
            if (edx * edx + edz * edz <= eHit * eHit) {
              const d = Math.hypot(edx, edz) || 1;
              callbacks.onEnemyHazardHit?.(
                e,
                3.5,
                (edx / d) * 10,
                (edz / d) * 10,
                0xff6b3d,
              );
            }
          }
        }
      }
    }

    if (id === 'waterworld') {
      const bound = Math.max(12, this.safeRadius - 6.5);
      for (const m of this.maelstroms) {
        if (!m.active) continue;
        m.x += m.vx * dt;
        m.z += m.vz * dt;
        const dist = Math.hypot(m.x, m.z);
        if (dist > bound) {
          const nx = m.x / dist;
          const nz = m.z / dist;
          const dot = m.vx * nx + m.vz * nz;
          if (dot > 0) {
            m.vx -= 2 * dot * nx;
            m.vz -= 2 * dot * nz;
          }
          m.x = nx * bound;
          m.z = nz * bound;
        }
        m.group.position.set(m.x, 0, m.z);
        m.swirl.rotation.z -= dt * 4.2;
        m.ring.rotation.z += dt * 2.2;
        m.swirlMat.opacity = 0.62 * fadeOut;
        m.ringMat.opacity = 0.85 * fadeOut;

        m.eyeTickTimer -= dt;
        if (m.eyeTickTimer <= 0) {
          m.eyeTickTimer = 0.55;
          if (!playerDashInvuln) {
            const pdx = playerX - m.x;
            const pdz = playerZ - m.z;
            const hitR = m.eyeRadius + playerRadius * 0.4;
            if (pdx * pdx + pdz * pdz <= hitR * hitR) {
              callbacks.onPlayerHazardHit?.(pdx, pdz, 'MAELSTROM EYE!');
            }
          }
          for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            const edx = e.x - m.x;
            const edz = e.z - m.z;
            const hitR = m.eyeRadius + e.radius + 0.4;
            if (edx * edx + edz * edz <= hitR * hitR) {
              callbacks.onEnemyHazardHit?.(e, 1.5, 0, 0, 0x45e8d8);
            }
          }
        }
      }
    }
  }

  private evaluatePlayerAndZoneEffects(
    dt: number,
    playerX: number,
    playerZ: number,
    playerDashInvuln: boolean,
    enemies: EnemyEntity[],
    callbacks: ArenaEventCallbacks,
  ): ArenaPlayerModifiers {
    let windX = 0;
    let windZ = 0;
    let speedMult = 1;
    let frictionMult = 1;
    let fireRateMult = 1;
    let damageMult = 1;
    let dashRechargeMult = 1;
    let zoneBadge: string | null = null;
    let zoneDanger = false;

    const id = this.biome.id;
    const inZone = isInsideHazardZone(playerX, playerZ);

    // A2: Player effects inside biome hazard / sanctuary zone
    if (inZone) {
      if (id === 'desert') {
        fireRateMult = OASIS_FIRE_RATE_MULT;
        zoneBadge =
          this.eventPhase === 'active'
            ? 'OASIS SHELTER • +15% FIRE RATE'
            : 'OASIS POOL • +15% FIRE RATE';
      } else if (id === 'tundra') {
        zoneBadge = 'THERMAL SPRING • ICE IMMUNE';
      } else if (id === 'rainforest') {
        zoneBadge = 'MIRE TRAP • FOES SLOWED & VENOMED';
      } else if (id === 'alpine') {
        speedMult *= ALPINE_SPRING_SPEED_MULT;
        dashRechargeMult = ALPINE_SPRING_DASH_RECHARGE_MULT;
        zoneBadge = 'STORMWELL • +22% SPEED & FAST DASH';
      } else if (id === 'volcanic') {
        damageMult = VOLCANIC_VENT_DAMAGE_MULT;
        this.volcanicHeatTimer += dt;
        const pct = Math.min(
          100,
          Math.round((this.volcanicHeatTimer / VOLCANIC_VENT_OVERHEAT_SECONDS) * 100),
        );
        if (this.volcanicHeatTimer >= VOLCANIC_VENT_OVERHEAT_SECONDS) {
          this.volcanicHeatTimer = 0.45;
          if (!playerDashInvuln) {
            const hz = this.biome.layout.hazardZone;
            callbacks.onPlayerHazardHit?.(
              playerX - hz.x,
              playerZ - hz.z,
              'FORGE VENT BURN!',
            );
          }
        }
        zoneDanger = pct >= 65;
        zoneBadge = zoneDanger
          ? `FORGE OVERHEAT ${pct}% • DASH OUT!`
          : `FORGE OVERCHARGE • +35% DMG (${pct}% HEAT)`;
      } else if (id === 'waterworld') {
        fireRateMult = CORAL_FIRE_RATE_MULT;
        zoneBadge = 'CORAL LEE • +20% RELOAD SPEED';
      }
    } else {
      this.volcanicHeatTimer = Math.max(0, this.volcanicHeatTimer - dt * 1.4);
    }

    // A2: Periodic enemy damage / status inside biome hazard zone
    this.enemyZoneTickTimer -= dt;
    if (this.enemyZoneTickTimer <= 0) {
      const hzInterval =
        id === 'volcanic'
          ? 0.7
          : id === 'tundra'
            ? 0.9
            : id === 'alpine'
              ? 1.1
              : id === 'waterworld'
                ? 1.2
                : 0.95;
      this.enemyZoneTickTimer = hzInterval;

      if (
        id === 'tundra' ||
        id === 'rainforest' ||
        id === 'alpine' ||
        id === 'volcanic' ||
        id === 'waterworld'
      ) {
        const hz = this.biome.layout.hazardZone;
        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          if (!isInsideHazardZone(e.x, e.z)) continue;
          if (id === 'rainforest') {
            callbacks.onApplyVenom?.(e, 2.8);
          } else if (id === 'tundra') {
            callbacks.onEnemyHazardHit?.(e, 1, 0, 0, 0x9cf4ff);
          } else if (id === 'alpine') {
            const dx = e.x - hz.x;
            const dz = e.z - hz.z;
            const d = Math.hypot(dx, dz) || 1;
            callbacks.onEnemyHazardHit?.(
              e,
              1,
              (dx / d) * 6.5,
              (dz / d) * 6.5,
              0x7ae2ff,
            );
          } else if (id === 'volcanic') {
            callbacks.onEnemyHazardHit?.(e, 1.2, 0, 0, 0xff6b3d);
          } else if (id === 'waterworld') {
            callbacks.onEnemyHazardHit?.(e, 1, 0, 0, 0x57e6d6);
          }
        }
      }
    }

    // A1: Active event modifiers on the player
    if (this.eventPhase === 'active') {
      if (id === 'desert') {
        const shelter = inZone ? 0.25 : 1;
        windX += this.windX * shelter;
        windZ += this.windZ * shelter;
      } else if (id === 'tundra') {
        windX += this.windX;
        windZ += this.windZ;
        if (!inZone && this.isInsidePatch('ice', playerX, playerZ)) {
          frictionMult = 0.2;
          speedMult *= 1.18;
          zoneBadge = 'BLACK ICE • SLIPPERY!';
        }
      } else if (id === 'rainforest') {
        if (!playerDashInvuln && this.isInsidePatch('snare', playerX, playerZ)) {
          speedMult *= 0.54;
          zoneBadge = 'VINE SNARE • DASH TO BREAK FREE!';
          zoneDanger = true;
        }
      } else if (id === 'waterworld') {
        for (const m of this.maelstroms) {
          if (!m.active) continue;
          const dx = m.x - playerX;
          const dz = m.z - playerZ;
          const distSq = dx * dx + dz * dz;
          if (distSq < m.outerRadius * m.outerRadius && distSq > 0.04) {
            const dist = Math.sqrt(distSq);
            const pull = (1 - dist / m.outerRadius) * 7.6;
            windX += (dx / dist) * pull;
            windZ += (dz / dist) * pull;
          }
        }
      }
    }

    // A3: Outside shrinking ring overrides zone badge with urgent warning
    if (
      this.safeRadius < ARENA_RADIUS - 0.15 &&
      Math.hypot(playerX, playerZ) > this.safeRadius + 0.25
    ) {
      zoneBadge = SHRINK_THEMES[id].warning;
      zoneDanger = true;
    }

    const eventBanner =
      this.eventPhase === 'telegraph'
        ? EVENT_TELEGRAPH_LABELS[id]
        : this.eventPhase === 'active'
          ? EVENT_ACTIVE_LABELS[id]
          : null;

    return {
      windX,
      windZ,
      speedMult,
      frictionMult,
      fireRateMult,
      damageMult,
      dashRechargeMult,
      fogFactor: this.fogFactor,
      eventBanner,
      eventUrgent:
        this.eventPhase === 'telegraph' ||
        id === 'alpine' ||
        id === 'volcanic',
      zoneBadge,
      zoneDanger,
    };
  }

  private isInsidePatch(kind: 'ice' | 'snare', x: number, z: number): boolean {
    for (const p of this.floorPatches) {
      if (!p.active || p.kind !== kind) continue;
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz <= p.radius * p.radius) {
        return true;
      }
    }
    return false;
  }

  private spawnWindStreaks(color: number, count: number, angle: number): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.streakGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = -angle;
      const x = (Math.random() - 0.5) * ARENA_RADIUS * 1.9;
      const z = (Math.random() - 0.5) * ARENA_RADIUS * 1.9;
      const y = 0.45 + Math.random() * 4.2;
      mesh.position.set(x, y, z);
      this.root.add(mesh);
      this.windStreaks.push({
        mesh,
        mat,
        x,
        y,
        z,
        speed: 22 + Math.random() * 14,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private animateWindStreaks(dt: number, alphaScale: number): void {
    const mag = Math.hypot(this.windX, this.windZ) || 1;
    const dx = this.windX / mag;
    const dz = this.windZ / mag;
    const limit = ARENA_RADIUS + 4;

    for (const s of this.windStreaks) {
      s.phase += dt * 4;
      s.x += dx * s.speed * dt;
      s.z += dz * s.speed * dt;
      if (Math.hypot(s.x, s.z) > limit) {
        // Wrap to upwind side
        const perpX = -dz;
        const perpZ = dx;
        const spread = (Math.random() - 0.5) * ARENA_RADIUS * 1.7;
        s.x = -dx * (ARENA_RADIUS - 2) + perpX * spread;
        s.z = -dz * (ARENA_RADIUS - 2) + perpZ * spread;
      }
      s.mesh.position.set(s.x, s.y + Math.sin(s.phase) * 0.25, s.z);
      s.mat.opacity = (0.3 + Math.sin(s.phase) * 0.14) * alphaScale;
    }
  }

  private spawnFloorPatches(
    kind: 'ice' | 'snare',
    count: number,
    radius: number,
    color: number,
  ): void {
    const maxR = Math.max(12, this.safeRadius - radius - 3);
    const hz = this.biome.layout.hazardZone;

    for (let i = 0; i < count; i++) {
      let px = 0;
      let pz = 0;
      for (let attempt = 0; attempt < 20; attempt++) {
        const a = Math.random() * Math.PI * 2;
        const d = 5 + Math.random() * (maxR - 5);
        const cx = Math.cos(a) * d;
        const cz = Math.sin(a) * d;
        const distHz = Math.hypot(cx - hz.x, cz - hz.z);
        if (distHz < hz.radius + radius + 1) continue;
        let overlaps = false;
        for (const existing of this.floorPatches) {
          if (Math.hypot(cx - existing.x, cz - existing.z) < radius * 1.8) {
            overlaps = true;
            break;
          }
        }
        if (!overlaps) {
          px = cx;
          pz = cz;
          break;
        }
      }

      const group = new THREE.Group();
      group.position.set(px, 0, pz);

      const discMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.1,
        blending: kind === 'ice' ? THREE.AdditiveBlending : THREE.NormalBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(this.circleGeo, discMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.06;
      disc.scale.setScalar(radius);
      group.add(disc);

      const ringMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.075;
      ring.scale.setScalar(radius);
      group.add(ring);

      if (kind === 'snare') {
        const thornMat = new THREE.MeshStandardMaterial({
          color: 0x246b40,
          emissive: 0x27b563,
          emissiveIntensity: 0.45,
          roughness: 0.6,
        });
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2;
          const thorn = new THREE.Mesh(this.thornGeo, thornMat);
          thorn.position.set(
            Math.cos(ang) * (radius * 0.78),
            0.38,
            Math.sin(ang) * (radius * 0.78),
          );
          thorn.rotation.z = Math.cos(ang) * 0.35;
          thorn.rotation.x = Math.sin(ang) * 0.35;
          group.add(thorn);
        }
      }

      this.root.add(group);
      this.floorPatches.push({
        kind,
        x: px,
        z: pz,
        radius,
        active: false,
        group,
        disc,
        discMat,
        ring,
        ringMat,
        pulsePhase: Math.random() * Math.PI * 2,
      });
    }
  }

  private spawnAvalancheLanes(
    count: number,
    playerX: number,
    playerZ: number,
  ): void {
    const baseAngle = Math.random() * Math.PI * 2;
    const dirX = Math.cos(baseAngle);
    const dirZ = Math.sin(baseAngle);
    const perpX = -dirZ;
    const perpZ = dirX;
    const halfWidth = 2.85;
    const length = Math.min(ARENA_RADIUS * 1.9, this.safeRadius * 2.05);

    for (let i = 0; i < count; i++) {
      // Lane 0 aims near player's current line; others offset across the arena
      const playerProj = playerX * perpX + playerZ * perpZ;
      const offset =
        i === 0
          ? THREE.MathUtils.clamp(playerProj, -16, 16)
          : (i === 1 ? 1 : -1) * (10 + Math.random() * 8) +
            (playerProj > 0 ? -8 : 8);
      const centerX = perpX * offset;
      const centerZ = perpZ * offset;

      const telegraphMat = new THREE.MeshBasicMaterial({
        color: 0xdff5ff,
        transparent: true,
        opacity: 0.25,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const telegraphMesh = new THREE.Mesh(this.planeGeo, telegraphMat);
      telegraphMesh.rotation.x = -Math.PI / 2;
      telegraphMesh.rotation.z = -baseAngle;
      telegraphMesh.scale.set(length, halfWidth * 2, 1);
      telegraphMesh.position.set(centerX, 0.075, centerZ);
      this.root.add(telegraphMesh);

      // Rolling boulder & snow crest wave
      const waveGroup = new THREE.Group();
      const snowMat = new THREE.MeshStandardMaterial({
        color: 0xf0f8ff,
        emissive: 0x6ecbff,
        emissiveIntensity: 0.3,
        roughness: 0.5,
      });
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0x7c8a99,
        roughness: 0.85,
      });
      for (let b = -2; b <= 2; b++) {
        const mesh = new THREE.Mesh(
          this.boulderGeo,
          b % 2 === 0 ? snowMat : rockMat,
        );
        const s = 0.75 + (b === 0 ? 0.45 : Math.random() * 0.25);
        mesh.scale.setScalar(s);
        mesh.position.set(
          perpX * b * (halfWidth * 0.42),
          s * 0.75,
          perpZ * b * (halfWidth * 0.42),
        );
        waveGroup.add(mesh);
      }
      waveGroup.visible = false;
      this.root.add(waveGroup);

      this.avalancheLanes.push({
        centerX,
        centerZ,
        dirX,
        dirZ,
        perpX,
        perpZ,
        halfWidth,
        length,
        progress: 0,
        active: false,
        hitPlayer: false,
        hitEnemyIds: new Set<number>(),
        telegraphMesh,
        telegraphMat,
        waveGroup,
      });
    }
  }

  private spawnMeteor(playerX: number, playerZ: number): void {
    const maxR = Math.max(10, this.safeRadius - 4);
    // 50% biased near the player's neighborhood so you actually dodge them
    let mx = 0;
    let mz = 0;
    if (Math.random() < 0.55) {
      const a = Math.random() * Math.PI * 2;
      const d = 2.5 + Math.random() * 11;
      mx = playerX + Math.cos(a) * d;
      mz = playerZ + Math.sin(a) * d;
      const len = Math.hypot(mx, mz);
      if (len > maxR) {
        mx = (mx / len) * maxR;
        mz = (mz / len) * maxR;
      }
    } else {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * maxR;
      mx = Math.cos(a) * d;
      mz = Math.sin(a) * d;
    }

    const radius = 3.5;
    const duration = 1.35;

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff5a2e,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(mx, 0.09, mz);
    ring.scale.setScalar(radius);
    this.root.add(ring);

    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xff7b36,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const fill = new THREE.Mesh(this.circleGeo, fillMat);
    fill.rotation.x = -Math.PI / 2;
    fill.position.set(mx, 0.08, mz);
    fill.scale.setScalar(0.1);
    this.root.add(fill);

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x3b1d1a,
      emissive: 0xff5e1f,
      emissiveIntensity: 1.6,
      roughness: 0.6,
    });
    const rock = new THREE.Mesh(this.boulderGeo, rockMat);
    rock.scale.setScalar(1.2);
    rock.position.set(mx, 24.5, mz);
    this.root.add(rock);

    this.meteors.push({
      x: mx,
      z: mz,
      radius,
      timer: duration,
      duration,
      ring,
      ringMat,
      fill,
      fillMat,
      rock,
      rockMat,
    });
  }

  private cleanupMeteor(m: FallingMeteor): void {
    this.root.remove(m.ring, m.fill, m.rock);
    m.ringMat.dispose();
    m.fillMat.dispose();
    m.rockMat.dispose();
  }

  private spawnMaelstroms(count: number): void {
    const runeTex = getRuneCircleTexture();
    const maxR = Math.max(12, this.safeRadius - 8);

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.7;
      const dist = 10 + Math.random() * Math.max(4, maxR - 10);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const driftAngle = Math.random() * Math.PI * 2;
      const driftSpeed = 3.2 + Math.random() * 1.4;

      const group = new THREE.Group();
      group.position.set(x, 0, z);

      const swirlMat = new THREE.MeshBasicMaterial({
        map: runeTex,
        color: 0x4ef0e2,
        transparent: true,
        opacity: 0.25,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const swirl = new THREE.Mesh(this.planeGeo, swirlMat);
      swirl.rotation.x = -Math.PI / 2;
      swirl.position.y = 0.08;
      swirl.scale.setScalar(10.4);
      group.add(swirl);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x7df8ff,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.09;
      ring.scale.setScalar(5.4);
      group.add(ring);

      this.root.add(group);
      this.maelstroms.push({
        x,
        z,
        vx: Math.cos(driftAngle) * driftSpeed,
        vz: Math.sin(driftAngle) * driftSpeed,
        outerRadius: 5.4,
        eyeRadius: 1.75,
        active: false,
        eyeTickTimer: 0.2,
        group,
        swirl,
        swirlMat,
        ring,
        ringMat,
      });
    }
  }

  private clearEventVisuals(): void {
    for (const s of this.windStreaks) {
      this.root.remove(s.mesh);
      s.mat.dispose();
    }
    this.windStreaks.length = 0;

    for (const p of this.floorPatches) {
      this.root.remove(p.group);
      p.discMat.dispose();
      p.ringMat.dispose();
      p.group.traverse((child) => {
        if (child instanceof THREE.Mesh && child !== p.disc && child !== p.ring) {
          const mat = child.material;
          if (mat instanceof THREE.Material) {
            mat.dispose();
          }
        }
      });
    }
    this.floorPatches.length = 0;

    for (const lane of this.avalancheLanes) {
      this.root.remove(lane.telegraphMesh, lane.waveGroup);
      lane.telegraphMat.dispose();
      const disposedMats = new Set<THREE.Material>();
      lane.waveGroup.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.Material) {
          if (!disposedMats.has(child.material)) {
            disposedMats.add(child.material);
            child.material.dispose();
          }
        }
      });
    }
    this.avalancheLanes.length = 0;

    for (const m of this.meteors) {
      this.cleanupMeteor(m);
    }
    this.meteors.length = 0;

    for (const m of this.maelstroms) {
      this.root.remove(m.group);
      m.swirlMat.dispose();
      m.ringMat.dispose();
    }
    this.maelstroms.length = 0;

    this.windX = 0;
    this.windZ = 0;
  }

  public dispose(): void {
    this.clearEventVisuals();
    this.scene.remove(this.root);
    this.circleGeo.dispose();
    this.ringGeo.dispose();
    this.planeGeo.dispose();
    this.streakGeo.dispose();
    this.boulderGeo.dispose();
    this.thornGeo.dispose();
    this.shrinkBandMesh.geometry.dispose();
    this.shrinkBandMat.dispose();
    this.shrinkLineMesh.geometry.dispose();
    this.shrinkLineMat.dispose();
  }
}
