import { SunstoneBeacon } from '../entities/beacon';
import { EnemyManager } from '../entities/enemies';
import { PickupManager } from '../entities/pickups';
import { Player } from '../entities/player';
import { ProjectileManager } from '../entities/projectiles';
import { HudController } from '../ui/hud';
import {
  BEACON_SCORE_MULTIPLIER,
  BEST_SCORE_STORAGE_KEY,
  PLAYER_AUTO_AIM_RANGE,
  UPGRADE_CATALOG,
} from './constants';
import { InputController } from './input';
import { ArenaScene } from './scene';
import type { EnemyKind, GamePhase, UpgradeId, UpgradeOption } from './types';

export class GameEngine {
  private readonly arena: ArenaScene;
  private readonly input: InputController;
  private readonly player: Player;
  private readonly enemies: EnemyManager;
  private readonly projectiles: ProjectileManager;
  private readonly pickups: PickupManager;
  private readonly beacon: SunstoneBeacon;
  private readonly hud: HudController;

  private phase: GamePhase = 'start';
  private rafId = 0;
  private lastTimestamp = 0;
  private tabPaused = false;

  private elapsedSeconds = 0;
  private wave = 1;
  private score = 0;
  private bestScore = 0;
  private level = 1;
  private xp = 0;
  private xpToNext = 45;

  private spawnTimer = 0.8;
  private fireTimer = 0;
  private playerInBeacon = false;

  constructor(
    canvas: HTMLCanvasElement,
    joystickBase: HTMLElement,
    joystickKnob: HTMLElement,
  ) {
    this.arena = new ArenaScene(canvas);
    this.input = new InputController(canvas, joystickBase, joystickKnob);
    this.player = new Player(this.arena.scene);
    this.enemies = new EnemyManager(this.arena.scene);
    this.projectiles = new ProjectileManager(this.arena.scene);
    this.pickups = new PickupManager(this.arena.scene);
    this.beacon = new SunstoneBeacon(this.arena.scene);
    this.bestScore = this.loadBestScore();

    this.hud = new HudController({
      onStart: () => this.startRun(),
      onRestart: () => this.startRun(),
      onSelectUpgrade: (id) => this.applyUpgradeAndResume(id),
    });

    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.syncHud();
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    document.removeEventListener(
      'visibilitychange',
      this.handleVisibilityChange,
    );
    this.input.dispose();
    this.hud.dispose();
    this.arena.dispose();
  }

  private startRun(): void {
    this.player.reset();
    this.enemies.reset();
    this.projectiles.reset();
    this.pickups.reset();
    this.beacon.reset();

    this.elapsedSeconds = 0;
    this.wave = 1;
    this.score = 0;
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 45;
    this.spawnTimer = 0.5;
    this.fireTimer = 0.2;
    this.playerInBeacon = false;

    this.phase = 'playing';
    this.input.setEnabled(true);
    this.arena.snapCameraTo(0, 0);
    this.syncHud();
  }

  private applyUpgradeAndResume(id: UpgradeId): void {
    this.player.applyUpgrade(id);
    this.phase = 'playing';
    this.input.setEnabled(true);
    this.lastTimestamp = performance.now();
    this.syncHud();
  }

  private triggerLevelUp(): void {
    this.level += 1;
    this.xp -= this.xpToNext;
    this.xpToNext = Math.round(this.xpToNext * 1.35 + 15);

    this.phase = 'levelup';
    this.input.setEnabled(false);

    const pool = [...UPGRADE_CATALOG];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }

    const options: UpgradeOption[] = pool.slice(0, 3).map((meta) => ({
      id: meta.id,
      title: meta.title,
      description: meta.description,
      accent: meta.accent,
      level: this.player.upgrades[meta.id],
    }));

    this.hud.showUpgradeModal(options);
    this.syncHud();
  }

  private endRun(): void {
    this.phase = 'gameover';
    this.input.setEnabled(false);
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.saveBestScore(this.bestScore);
    }
    this.syncHud();
  }

  private readonly loop = (timestamp: number): void => {
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;

    if (this.tabPaused) {
      return;
    }

    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    if (this.phase === 'playing') {
      this.updatePlaying(dt);
    } else if (this.phase === 'start') {
      // Gentle idle showcase rotation on start screen
      this.player.update({ x: 0, z: 0 }, dt);
      this.arena.updateCamera(0, 0, dt);
    }

    this.arena.render();
  };

  private updatePlaying(dt: number): void {
    this.elapsedSeconds += dt;
    this.wave = 1 + Math.floor(this.elapsedSeconds / 18);

    const moveInput = this.input.getVector();
    this.player.update(moveInput, dt);

    // Sunstone Beacon update
    this.playerInBeacon = this.beacon.update(
      this.player.position.x,
      this.player.position.z,
      dt,
    );

    // Wave-scaled enemy spawning
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const maxEnemies = 16 + this.wave * 5;
      if (this.enemies.enemies.length < maxEnemies) {
        const batch = this.wave >= 4 ? 2 : 1;
        for (let i = 0; i < batch; i++) {
          this.enemies.spawn(this.pickEnemyKind(), this.wave);
        }
      }
      const baseInterval = Math.max(0.38, 1.45 - (this.wave - 1) * 0.11);
      this.spawnTimer = this.beacon.active ? baseInterval * 0.8 : baseInterval;
    }

    // Auto-aim & auto-fire at nearest enemy in range
    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      const target = this.enemies.findNearest(
        this.player.position.x,
        this.player.position.z,
        PLAYER_AUTO_AIM_RANGE,
      );
      if (target) {
        this.player.faceTowards(target.x, target.z);
        this.projectiles.fireVolley(
          this.player.position.x,
          this.player.position.z,
          target.x,
          target.z,
          this.player.getProjectileCount(),
        );
        this.fireTimer = this.player.getFireInterval(this.playerInBeacon);
      } else {
        this.fireTimer = 0.08;
      }
    }

    // Update entities
    this.enemies.update(
      this.player.position.x,
      this.player.position.z,
      this.beacon.active,
      dt,
    );
    this.projectiles.update(dt);

    // Resolve collisions
    this.resolveProjectileHits();
    this.resolveShieldHits();
    this.resolvePlayerHits();

    // Collect XP shards
    const collected = this.pickups.updateAndCollect(
      this.player.position.x,
      this.player.position.z,
      this.player.radius + 0.55,
      dt,
    );
    if (collected.count > 0) {
      this.player.triggerPop(1.14);
      const scoreMultiplier = this.playerInBeacon ? BEACON_SCORE_MULTIPLIER : 1;
      this.score += collected.score * scoreMultiplier;
      this.xp += collected.xp;
      if (this.xp >= this.xpToNext) {
        this.triggerLevelUp();
      }
    }

    // Smooth camera follow
    this.arena.updateCamera(
      this.player.position.x,
      this.player.position.z,
      dt,
    );

    this.syncHud();
  }

  private pickEnemyKind(): EnemyKind {
    const r = Math.random();
    if (this.wave >= 3 && r < Math.min(0.24, 0.1 + (this.wave - 3) * 0.03)) {
      return 'brute';
    }
    if (this.wave >= 2 && r < 0.52) {
      return 'flanker';
    }
    if (this.wave === 1 && r < 0.22) {
      return 'flanker';
    }
    return 'chaser';
  }

  private resolveProjectileHits(): void {
    const scoreMultiplier = this.playerInBeacon ? BEACON_SCORE_MULTIPLIER : 1;

    for (let i = this.projectiles.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles.projectiles[i];
      for (let j = this.enemies.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies.enemies[j];
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const hitDist = e.radius + p.radius;
        if (dx * dx + dz * dz <= hitDist * hitDist) {
          const speed = Math.hypot(p.vx, p.vz) || 1;
          const kb = e.kind === 'brute' ? 1.5 : 3.2;
          const killed = this.enemies.damageEnemy(
            e,
            p.damage,
            (p.vx / speed) * kb,
            (p.vz / speed) * kb,
          );
          this.projectiles.removeAt(i);
          if (killed) {
            this.score += e.score * scoreMultiplier;
            const isGold = e.kind === 'brute' || Math.random() < 0.14;
            this.pickups.spawnShard(e.x, e.z, e.xp, isGold);
          }
          break;
        }
      }
    }
  }

  private resolveShieldHits(): void {
    const orbs = this.player.getShieldOrbPositions();
    if (orbs.length === 0) return;

    const scoreMultiplier = this.playerInBeacon ? BEACON_SCORE_MULTIPLIER : 1;

    for (const orb of orbs) {
      for (let j = this.enemies.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies.enemies[j];
        if (e.shieldHitCooldown > 0) continue;

        const dx = e.x - orb.x;
        const dz = e.z - orb.z;
        const hitDist = e.radius + orb.radius;
        if (dx * dx + dz * dz <= hitDist * hitDist) {
          e.shieldHitCooldown = 0.35;
          const pdx = e.x - this.player.position.x;
          const pdz = e.z - this.player.position.z;
          const dist = Math.hypot(pdx, pdz) || 1;
          const kb = e.kind === 'brute' ? 4.5 : 8.5;
          const killed = this.enemies.damageEnemy(
            e,
            1,
            (pdx / dist) * kb,
            (pdz / dist) * kb,
          );
          if (killed) {
            this.score += e.score * scoreMultiplier;
            const isGold = e.kind === 'brute' || Math.random() < 0.14;
            this.pickups.spawnShard(e.x, e.z, e.xp, isGold);
          }
        }
      }
    }
  }

  private resolvePlayerHits(): void {
    for (const e of this.enemies.enemies) {
      const dx = this.player.position.x - e.x;
      const dz = this.player.position.z - e.z;
      const hitDist = this.player.radius + e.radius - 0.1;
      if (dx * dx + dz * dz <= hitDist * hitDist) {
        const tookDamage = this.player.takeDamage(1);
        if (tookDamage) {
          // Push nearby enemies back slightly on damage for breathing room
          const dist = Math.hypot(dx, dz) || 1;
          e.vx -= (dx / dist) * 6;
          e.vz -= (dz / dist) * 6;
          if (this.player.hp <= 0) {
            this.endRun();
            return;
          }
        }
      }
    }
  }

  private syncHud(): void {
    this.hud.render({
      phase: this.phase,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      xp: this.xp,
      xpToNext: this.xpToNext,
      level: this.level,
      wave: this.wave,
      score: this.score,
      bestScore: Math.max(this.bestScore, this.score),
      elapsedSeconds: this.elapsedSeconds,
      beaconActive: this.beacon.active,
      beaconRemaining: this.beacon.remaining,
      playerInBeacon: this.playerInBeacon,
    });
  }

  private readonly handleVisibilityChange = (): void => {
    this.tabPaused = document.hidden;
    if (document.hidden) {
      this.input.reset();
    } else {
      this.lastTimestamp = performance.now();
    }
  };

  private loadBestScore(): number {
    try {
      const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
      const parsed = raw ? Number.parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  private saveBestScore(value: number): void {
    try {
      window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(value));
    } catch {
      // Ignore storage errors in restricted/private contexts
    }
  }
}
