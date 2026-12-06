import type { HudSnapshot, UpgradeId, UpgradeOption } from '../game/types';

export interface HudCallbacks {
  onStart: () => void;
  onRestart: () => void;
  onSelectUpgrade: (id: UpgradeId) => void;
}

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export class HudController {
  private readonly hudRoot: HTMLElement;
  private readonly hpContainer: HTMLElement;
  private readonly xpFill: HTMLElement;
  private readonly levelLabel: HTMLElement;
  private readonly waveLabel: HTMLElement;
  private readonly scoreLabel: HTMLElement;
  private readonly timeLabel: HTMLElement;
  private readonly beaconBanner: HTMLElement;

  private readonly startScreen: HTMLElement;
  private readonly startBestLabel: HTMLElement;
  private readonly gameOverScreen: HTMLElement;
  private readonly finalScoreLabel: HTMLElement;
  private readonly finalBestLabel: HTMLElement;
  private readonly finalTimeLabel: HTMLElement;
  private readonly finalWaveLabel: HTMLElement;

  private readonly upgradeModal: HTMLElement;
  private readonly upgradeCardsContainer: HTMLElement;

  private readonly callbacks: HudCallbacks;
  private currentOptions: UpgradeOption[] = [];
  private isUpgradeModalOpen = false;
  private lastPhase: HudSnapshot['phase'] | null = null;
  private lastHp = -1;
  private lastMaxHp = -1;

  constructor(callbacks: HudCallbacks) {
    this.callbacks = callbacks;

    this.hudRoot = this.requireEl('hud');
    this.hpContainer = this.requireEl('hp-pips');
    this.xpFill = this.requireEl('xp-fill');
    this.levelLabel = this.requireEl('level-label');
    this.waveLabel = this.requireEl('wave-label');
    this.scoreLabel = this.requireEl('score-label');
    this.timeLabel = this.requireEl('time-label');
    this.beaconBanner = this.requireEl('beacon-banner');

    this.startScreen = this.requireEl('start-screen');
    this.startBestLabel = this.requireEl('start-best-score');
    this.gameOverScreen = this.requireEl('gameover-screen');
    this.finalScoreLabel = this.requireEl('final-score');
    this.finalBestLabel = this.requireEl('final-best');
    this.finalTimeLabel = this.requireEl('final-time');
    this.finalWaveLabel = this.requireEl('final-wave');

    this.upgradeModal = this.requireEl('upgrade-modal');
    this.upgradeCardsContainer = this.requireEl('upgrade-cards');

    this.requireEl('start-btn').addEventListener('click', () => {
      this.callbacks.onStart();
    });
    this.requireEl('restart-btn').addEventListener('click', () => {
      this.callbacks.onRestart();
    });

    window.addEventListener('keydown', this.handleKeyDown);
  }

  public showUpgradeModal(options: UpgradeOption[]): void {
    this.currentOptions = options;
    this.isUpgradeModalOpen = true;
    this.upgradeCardsContainer.innerHTML = '';

    options.forEach((opt, index) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'upgrade-card';
      card.style.setProperty('--accent', opt.accent);

      const badge = document.createElement('span');
      badge.className = 'upgrade-badge';
      badge.textContent = `LV ${opt.level + 1}`;

      const title = document.createElement('h3');
      title.className = 'upgrade-title';
      title.textContent = opt.title;

      const desc = document.createElement('p');
      desc.className = 'upgrade-desc';
      desc.textContent = opt.description;

      const keyHint = document.createElement('span');
      keyHint.className = 'upgrade-key';
      keyHint.textContent = `Tap or press ${index + 1}`;

      card.append(badge, title, desc, keyHint);
      card.addEventListener('click', () => {
        this.selectUpgrade(opt.id);
      });
      this.upgradeCardsContainer.appendChild(card);
    });

    this.upgradeModal.classList.remove('hidden');
  }

  public hideUpgradeModal(): void {
    this.isUpgradeModalOpen = false;
    this.currentOptions = [];
    this.upgradeModal.classList.add('hidden');
  }

  public render(snapshot: HudSnapshot): void {
    if (snapshot.phase !== this.lastPhase) {
      this.lastPhase = snapshot.phase;
      this.startScreen.classList.toggle('hidden', snapshot.phase !== 'start');
      this.gameOverScreen.classList.toggle(
        'hidden',
        snapshot.phase !== 'gameover',
      );
      this.hudRoot.classList.toggle(
        'hidden',
        snapshot.phase === 'start' || snapshot.phase === 'gameover',
      );
      if (snapshot.phase !== 'levelup') {
        this.hideUpgradeModal();
      }
      if (snapshot.phase === 'start') {
        this.startBestLabel.textContent =
          snapshot.bestScore > 0
            ? `Best Score: ${snapshot.bestScore.toLocaleString()}`
            : 'No runs yet — step into the arena';
      }
      if (snapshot.phase === 'gameover') {
        this.finalScoreLabel.textContent = snapshot.score.toLocaleString();
        this.finalBestLabel.textContent = snapshot.bestScore.toLocaleString();
        this.finalTimeLabel.textContent = formatTime(snapshot.elapsedSeconds);
        this.finalWaveLabel.textContent = `Wave ${snapshot.wave}`;
      }
    }

    if (snapshot.hp !== this.lastHp || snapshot.maxHp !== this.lastMaxHp) {
      this.lastHp = snapshot.hp;
      this.lastMaxHp = snapshot.maxHp;
      this.renderHpPips(snapshot.hp, snapshot.maxHp);
    }

    const xpRatio = Math.min(1, Math.max(0, snapshot.xp / snapshot.xpToNext));
    this.xpFill.style.width = `${(xpRatio * 100).toFixed(1)}%`;
    this.levelLabel.textContent = `LV ${snapshot.level}`;
    this.waveLabel.textContent = `WAVE ${snapshot.wave}`;
    this.scoreLabel.textContent = snapshot.score.toLocaleString();
    this.timeLabel.textContent = formatTime(snapshot.elapsedSeconds);

    if (snapshot.beaconActive) {
      this.beaconBanner.classList.remove('hidden');
      this.beaconBanner.classList.toggle('boosted', snapshot.playerInBeacon);
      const secs = Math.ceil(snapshot.beaconRemaining);
      this.beaconBanner.textContent = snapshot.playerInBeacon
        ? `SUNSTONE 2× FIRE & SCORE • ${secs}s`
        : `SUNSTONE BEACON ACTIVE • ${secs}s`;
    } else {
      this.beaconBanner.classList.add('hidden');
      this.beaconBanner.classList.remove('boosted');
    }
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
  }

  private renderHpPips(hp: number, maxHp: number): void {
    this.hpContainer.innerHTML = '';
    for (let i = 0; i < maxHp; i++) {
      const pip = document.createElement('span');
      pip.className = i < hp ? 'hp-pip filled' : 'hp-pip';
      this.hpContainer.appendChild(pip);
    }
  }

  private selectUpgrade(id: UpgradeId): void {
    if (!this.isUpgradeModalOpen) return;
    this.hideUpgradeModal();
    this.callbacks.onSelectUpgrade(id);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.isUpgradeModalOpen) {
      if (event.key === '1' && this.currentOptions[0]) {
        this.selectUpgrade(this.currentOptions[0].id);
      } else if (event.key === '2' && this.currentOptions[1]) {
        this.selectUpgrade(this.currentOptions[1].id);
      } else if (event.key === '3' && this.currentOptions[2]) {
        this.selectUpgrade(this.currentOptions[2].id);
      }
      return;
    }

    if (event.code === 'Space' || event.code === 'Enter') {
      if (this.lastPhase === 'start') {
        this.callbacks.onStart();
      } else if (this.lastPhase === 'gameover') {
        this.callbacks.onRestart();
      }
    }
  };

  private requireEl(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Missing required HUD element #${id}`);
    }
    return el;
  }
}
