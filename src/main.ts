import './style.css';
import { createScene } from './rendering/scene';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');

if (!canvas) {
  throw new Error('Could not find #game-canvas element');
}

const { scene, camera, renderer, planet } = createScene(canvas);

let lastTime = performance.now();

function animate(now: number): void {
  requestAnimationFrame(animate);

  const deltaSeconds = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;

  planet.rotation.y += deltaSeconds * 0.4;
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
