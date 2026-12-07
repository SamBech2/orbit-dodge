import { UPGRADE_CATALOG } from '../game/constants';
import type {
  HudSnapshot,
  ScreenPoint,
  UpgradeId,
  UpgradeLevels,
  UpgradeOption,
} from '../game/types';

export interface HudCallbacks {
  onStart: () => void;
  onRestart: () => void;
  onPauseToggle: () => void;
  onMuteToggle: () => void;
  onOpenShowcase: () => void;
  onSelectUpgrade: (id: UpgradeId) => void;
}

const MODAL_LOCK_MS = 350;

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
  private readonly comboPill: HTMLElement;
  private readonly comboLabel: HTMLElement;
  private readonly comboFill: HTMLElement;
  private readonly beaconBanner: HTMLElement;
  private readonly beaconArrow: HTMLElement;
  private readonly gateWarningArrow: HTMLElement;
  private readonly activeUpgradesStrip: HTMLElement;
  private readonly waveToast: HTMLElement;
  private readonly popupLayer: HTMLElement;

  private readonly pauseBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly pauseScreen: HTMLElement;

  private readonly startScreen: HTMLElement;
  private readonly startBestLabel: HTMLElement;
  private readonly gameOverScreen: HTMLElement;
  private readonly finalScoreLabel: HTMLElement;
  private readonly finalBestLabel: HTMLElement;
  private readonly finalTimeLabel: HTMLElement;
  private readonly finalWaveLabel: HTMLElement;

  private readonly upgradeModal: HTMLElement;
  private readonly upgradeCardsContainer: HTMLElement;
  private readonly modalBuildSummary: HTMLElement;

  private readonly callbacks: HudCallbacks;
  private currentOptions: UpgradeOption[] = [];
  private isUpgradeModalOpen = false;
  private modalUnlockAt = 0;
  private lastPhase: HudSnapshot['phase'] | null = null;
  private lastHp = -1;
  private lastMaxHp = -1;
  private lastUpgradeSig = '';
  private toastTimeout = 0;

  constructor(callbacks: HudCallbacks) {
    this.callbacks = callbacks;

    this.hudRoot = this.requireEl('hud');
    this.hpContainer = this.requireEl('hp-pips');
    this.xpFill = this.requireEl('xp-fill');
    this.levelLabel = this.requireEl('level-label');
    this.waveLabel = this.requireEl('wave-label');
    this.scoreLabel = this.requireEl('score-label');
    this.timeLabel = this.requireEl('time-label');
    this.comboPill = this.requireEl('combo-pill');
    this.comboLabel = this.requireEl('combo-label');
    this.comboFill = this.requireEl('combo-fill');
    this.beaconBanner = this.requireEl('beacon-banner');
    this.beaconArrow = this.requireEl('beacon-arrow');
    this.gateWarningArrow = this.requireEl('gate-warning-arrow');
    this.activeUpgradesStrip = this.requireEl('active-upgrades');
    this.waveToast = this.requireEl('wave-toast');
    this.popupLayer = this.requireEl('popup-layer');

    this.pauseBtn = this.requireEl('pause-btn') as HTMLButtonElement;
    this.muteBtn = this.requireEl('mute-btn') as HTMLButtonElement;
    this.pauseScreen = this.requireEl('pause-screen');

    this.startScreen = this.requireEl('start-screen');
    this.startBestLabel = this.requireEl('start-best-score');
    this.gameOverScreen = this.requireEl('gameover-screen');
    this.finalScoreLabel = this.requireEl('final-score');
    this.finalBestLabel = this.requireEl('final-best');
    this.finalTimeLabel = this.requireEl('final-time');
    this.finalWaveLabel = this.requireEl('final-wave');

    this.upgradeModal = this.requireEl('upgrade-modal');
    this.upgradeCardsContainer = this.requireEl('upgrade-cards');
    this.modalBuildSummary = this.requireEl('modal-build-summary');

    this.requireEl('start-btn').addEventListener('click', () => {
      this.callbacks.onStart();
    });
    this.requireEl('showcase-open-btn').addEventListener('click', () => {
      this.callbacks.onOpenShowcase();
    });
    this.requireEl('restart-btn').addEventListener('click', () => {
      this.callbacks.onRestart();
    });
    this.requireEl('resume-btn').addEventListener('click', () => {
      this.callbacks.onPauseToggle();
    });
    this.requireEl('pause-restart-btn').addEventListener('click', () => {
      this.callbacks.onRestart();
    });
    this.pauseBtn.addEventListener('click', () => {
      this.callbacks.onPauseToggle();
    });
    this.muteBtn.addEventListener('click', () => {
      this.callbacks.onMuteToggle();
    });

    window.addEventListener('keydown', this.handleKeyDown);
  }

  public showWaveToast(text: string, isBoss = false): void {
    window.clearTimeout(this.toastTimeout);
    this.waveToast.textContent = text;
    this.waveToast.classList.toggle('boss', isBoss);
    this.waveToast.classList.remove('hidden');
    this.waveToast.classList.add('visible');

    this.toastTimeout = window.setTimeout(() => {
      this.waveToast.classList.remove('visible');
      this.waveToast.classList.add('hidden');
    }, isBoss ? 2600 : 1800);
  }

  public spawnPopup(
    screenX: number,
    screenY: number,
    text: string,
    variant: 'score' | 'xp' | 'gold' | 'heal' = 'score',
  ): void {
    const el = document.createElement('span');
    el.className = `float-popup ${variant}`;
    el.textContent = text;
    el.style.left = `${Math.round(screenX)}px`;
    el.style.top = `${Math.round(screenY)}px`;
    this.popupLayer.appendChild(el);

    window.setTimeout(() => {
      el.remove();
    }, 780);
  }

  public showUpgradeModal(
    options: UpgradeOption[],
    currentUpgrades: UpgradeLevels,
  ): void {
    this.currentOptions = options;
    this.isUpgradeModalOpen = true;
    this.modalUnlockAt = performance.now() + MODAL_LOCK_MS;
    this.upgradeCardsContainer.innerHTML = '';

    this.renderBuildSummary(this.modalBuildSummary, currentUpgrades);

    options.forEach((opt, index) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `upgrade-card rarity-${opt.rarity}`;
      card.style.setProperty('--accent', opt.accent);

      const header = document.createElement('div');
      header.className = 'upgrade-card-header';

      const badge = document.createElement('span');
      badge.className = 'upgrade-badge';
      badge.textContent = `${opt.icon} LV ${opt.level + 1}/${opt.maxLevel}`;

      const rarity = document.createElement('span');
      rarity.className = `rarity-tag ${opt.rarity}`;
      rarity.textContent = opt.rarity.toUpperCase();

      header.append(badge, rarity);

      const title = document.createElement('h3');
      title.className = 'upgrade-title';
      title.textContent = opt.title;

      const desc = document.createElement('p');
      desc.className = 'upgrade-desc';
      desc.textContent = opt.description;

      const keyHint = document.createElement('span');
      keyHint.className = 'upgrade-key';
      keyHint.textContent = `Tap or press ${index + 1}`;

      card.append(header, title, desc, keyHint);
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
    this.muteBtn.textContent = snapshot.muted ? '🔇' : '🔊';
    this.muteBtn.setAttribute(
      'aria-label',
      snapshot.muted ? 'Unmute audio' : 'Mute audio',
    );

    if (snapshot.phase !== this.lastPhase) {
      this.lastPhase = snapshot.phase;
      this.startScreen.classList.toggle('hidden', snapshot.phase !== 'start');
      this.pauseScreen.classList.toggle('hidden', snapshot.phase !== 'paused');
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

    const upgradeSig = `${Object.values(snapshot.upgrades).join(',')}|${snapshot.evolutions.solarRain ? 1 : 0}${snapshot.evolutions.blazingChakrams ? 1 : 0}`;
    if (upgradeSig !== this.lastUpgradeSig) {
      this.lastUpgradeSig = upgradeSig;
      this.renderBuildSummary(
        this.activeUpgradesStrip,
        snapshot.upgrades,
        snapshot.evolutions,
      );
    }

    const xpRatio = Math.min(1, Math.max(0, snapshot.xp / snapshot.xpToNext));
    this.xpFill.style.width = `${(xpRatio * 100).toFixed(1)}%`;
    this.levelLabel.textContent = `LV ${snapshot.level}`;
    this.waveLabel.textContent = `WAVE ${snapshot.wave}`;
    this.scoreLabel.textContent = snapshot.score.toLocaleString();
    this.timeLabel.textContent = formatTime(snapshot.elapsedSeconds);

    // Compact Combo / Sunstone Fever pill (hidden below 2 streak)
    if (snapshot.comboCount >= 2 && snapshot.comboTimer > 0) {
      this.comboPill.classList.remove('hidden');
      this.comboPill.classList.toggle('fever', snapshot.feverActive);
      const mult = 1 + Math.min(4, Math.floor(snapshot.comboCount / 4));
      this.comboLabel.textContent = snapshot.feverActive
        ? `☀ FEVER ${snapshot.comboCount} • ${mult}×`
        : `${snapshot.comboCount} STREAK • ${mult}×`;
      const ratio = Math.min(
        1,
        Math.max(0, snapshot.comboTimer / Math.max(0.1, snapshot.comboMaxTimer)),
      );
      this.comboFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    } else {
      this.comboPill.classList.add('hidden');
      this.comboPill.classList.remove('fever');
    }

    if (snapshot.beaconActive) {
      this.beaconBanner.classList.remove('hidden');
      this.beaconBanner.classList.toggle('boosted', snapshot.playerInBeacon);
      const secs = Math.ceil(snapshot.beaconRemaining);
      const pct = Math.round(snapshot.beaconCharge * 100);
      if (snapshot.beaconTriggered) {
        this.beaconBanner.textContent = `SUNSTONE 2× OVERDRIVE • ${secs}s`;
      } else if (snapshot.playerInBeacon) {
        this.beaconBanner.textContent = `SUNSTONE 2× • CHARGING ${pct}% • ${secs}s`;
      } else {
        this.beaconBanner.textContent = `SUNSTONE BEACON • ${secs}s`;
      }
      this.updateEdgeArrow(this.beaconArrow, snapshot.beaconScreenPos);
    } else {
      this.beaconBanner.classList.add('hidden');
      this.beaconBanner.classList.remove('boosted');
      this.beaconArrow.classList.add('hidden');
    }

    this.updateEdgeArrow(
      this.gateWarningArrow,
      snapshot.phase === 'playing' ? snapshot.gateWarningScreenPos : null,
    );
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.clearTimeout(this.toastTimeout);
  }

  private updateEdgeArrow(
    arrowEl: HTMLElement,
    screenPos: ScreenPoint | null,
  ): void {
    if (!screenPos || screenPos.onScreen) {
      arrowEl.classList.add('hidden');
      return;
    }

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    let dx = screenPos.x - cx;
    let dy = screenPos.y - cy;
    if (!screenPos.inFront) {
      dx = -dx;
      dy = -dy;
    }

    const angle = Math.atan2(dy, dx);
    const padX = Math.max(36, cx - 34);
    const padY = Math.max(54, cy - 64);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const scale = Math.min(
      Math.abs(cos) > 0.001 ? padX / Math.abs(cos) : 9999,
      Math.abs(sin) > 0.001 ? padY / Math.abs(sin) : 9999,
    );

    const arrowX = cx + cos * scale;
    const arrowY = cy + sin * scale;

    arrowEl.style.left = `${Math.round(arrowX)}px`;
    arrowEl.style.top = `${Math.round(arrowY)}px`;
    arrowEl.style.transform = `translate(-50%, -50%) rotate(${angle + Math.PI / 2}rad)`;
    arrowEl.classList.remove('hidden');
  }

  private renderBuildSummary(
    container: HTMLElement,
    upgrades: UpgradeLevels,
    evolutions?: HudSnapshot['evolutions'],
  ): void {
    container.innerHTML = '';
    if (evolutions?.solarRain) {
      const evo = document.createElement('span');
      evo.className = 'upgrade-chip evolved';
      evo.textContent = '☀ SOLAR RAIN';
      evo.title = 'Evolved Synergy: +2 Blazing Wide-Arc Sun-Arrows';
      container.appendChild(evo);
    }
    if (evolutions?.blazingChakrams) {
      const evo = document.createElement('span');
      evo.className = 'upgrade-chip evolved';
      evo.textContent = '🔥 CHAKRAMS';
      evo.title = 'Evolved Synergy: Fast Golden Chakram Rings (2× Damage)';
      container.appendChild(evo);
    }
    for (const meta of UPGRADE_CATALOG) {
      const lvl = upgrades[meta.id];
      if (lvl <= 0) continue;
      const chip = document.createElement('span');
      chip.className = 'upgrade-chip';
      chip.style.setProperty('--accent', meta.accent);
      chip.textContent = `${meta.icon} ${lvl}`;
      chip.title = `${meta.title} Lv.${lvl}`;
      container.appendChild(chip);
    }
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
    if (performance.now() < this.modalUnlockAt) return;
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

    if (event.code === 'Escape' || event.code === 'KeyP') {
      if (this.lastPhase === 'playing' || this.lastPhase === 'paused') {
        this.callbacks.onPauseToggle();
      }
      return;
    }

    if (event.code === 'KeyM') {
      this.callbacks.onMuteToggle();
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
