import type { InputVector } from './types';

const JOYSTICK_MAX_RADIUS = 52;
const JOYSTICK_DEADZONE = 3;
const DASH_KEYS = new Set<string>(['Space', 'ShiftLeft', 'ShiftRight', 'KeyJ']);

export class InputController {
  private readonly keys = new Set<string>();
  private readonly canvas: HTMLCanvasElement;
  private readonly joystickBase: HTMLElement;
  private readonly joystickKnob: HTMLElement;
  private readonly onFirstGesture?: () => void;

  private activePointerId: number | null = null;
  private originX = 0;
  private originY = 0;
  private touchX = 0;
  private touchZ = 0;
  private enabled = false;
  private dashQueued = false;

  constructor(
    canvas: HTMLCanvasElement,
    joystickBase: HTMLElement,
    joystickKnob: HTMLElement,
    onFirstGesture?: () => void,
  ) {
    this.canvas = canvas;
    this.joystickBase = joystickBase;
    this.joystickKnob = joystickKnob;
    this.onFirstGesture = onFirstGesture;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.reset);

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.reset();
    }
  }

  public getVector(): InputVector {
    if (!this.enabled) {
      return { x: 0, z: 0 };
    }

    let kx = 0;
    let kz = 0;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;

    if (kx !== 0 || kz !== 0) {
      const len = Math.hypot(kx, kz);
      return { x: kx / len, z: kz / len };
    }

    return { x: this.touchX, z: this.touchZ };
  }

  public readonly reset = (): void => {
    this.keys.clear();
    this.dashQueued = false;
    this.activePointerId = null;
    this.touchX = 0;
    this.touchZ = 0;
    this.joystickBase.classList.remove('visible');
    this.joystickKnob.style.transform = 'translate(-50%, -50%)';
  };

  /** Queue a dash from an on-screen button (mobile) or other UI source. */
  public requestDash(): void {
    if (!this.enabled) return;
    this.dashQueued = true;
  }

  /** Returns true once per dash press, then clears the queued request. */
  public consumeDash(): boolean {
    if (!this.enabled || !this.dashQueued) {
      this.dashQueued = false;
      return false;
    }
    this.dashQueued = false;
    return true;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.reset);

    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    this.onFirstGesture?.();
    if (
      event.code === 'ArrowUp' ||
      event.code === 'ArrowDown' ||
      event.code === 'ArrowLeft' ||
      event.code === 'ArrowRight' ||
      event.code === 'Space'
    ) {
      event.preventDefault();
    }
    if (!event.repeat && DASH_KEYS.has(event.code) && this.enabled) {
      this.dashQueued = true;
    }
    this.keys.add(event.code);
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    this.onFirstGesture?.();
    if (!this.enabled) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (this.activePointerId !== null) return;

    this.activePointerId = event.pointerId;
    this.originX = event.clientX;
    this.originY = event.clientY;
    this.touchX = 0;
    this.touchZ = 0;

    this.joystickBase.style.left = `${this.originX}px`;
    this.joystickBase.style.top = `${this.originY}px`;
    this.joystickBase.classList.add('visible');
    this.joystickKnob.style.transform = 'translate(-50%, -50%)';
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.activePointerId) return;

    const dx = event.clientX - this.originX;
    const dy = event.clientY - this.originY;
    const dist = Math.hypot(dx, dy);

    if (dist < JOYSTICK_DEADZONE) {
      this.touchX = 0;
      this.touchZ = 0;
      this.joystickKnob.style.transform = 'translate(-50%, -50%)';
      return;
    }

    const clamped = Math.min(dist, JOYSTICK_MAX_RADIUS);
    const nx = dx / dist;
    const ny = dy / dist;
    const normalized = (clamped - JOYSTICK_DEADZONE) / (JOYSTICK_MAX_RADIUS - JOYSTICK_DEADZONE);
    // Gentle ease-out response curve for responsive micro-dodges
    const strength = Math.min(1, Math.pow(normalized, 0.85));

    this.touchX = nx * strength;
    this.touchZ = ny * strength;

    const knobX = nx * clamped;
    const knobY = ny * clamped;
    this.joystickKnob.style.transform = `translate(calc(-50% + ${knobX}px), calc(-50% + ${knobY}px))`;
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.activePointerId) return;
    this.activePointerId = null;
    this.touchX = 0;
    this.touchZ = 0;
    this.joystickBase.classList.remove('visible');
    this.joystickKnob.style.transform = 'translate(-50%, -50%)';
  };
}
