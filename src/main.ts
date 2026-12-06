import './style.css';
import { GameEngine } from './game/engine';

const canvas = document.getElementById('game-canvas');
const joystickBase = document.getElementById('joystick-base');
const joystickKnob = document.getElementById('joystick-knob');

if (
  !(canvas instanceof HTMLCanvasElement) ||
  !joystickBase ||
  !joystickKnob
) {
  throw new Error('Failed to initialize Sunstone Arena DOM elements');
}

new GameEngine(canvas, joystickBase, joystickKnob);
