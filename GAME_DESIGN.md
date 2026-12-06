# Orbit Dodge — Game Design Document (Minimal MVP)

## 1. Concept
**Orbit Dodge** is a fast-paced, single-screen 3D arcade survival game. The player pilots a spacecraft locked in circular orbit around a central celestial body, dodging incoming orbital hazards and collecting energy pickups as the pace escalates.

## 2. Core Loop
1. **Launch:** Player starts on a safe inner/mid orbital ring around the central planet.
2. **Orbit & Dodge:** The ship continuously orbits the center. Hazards (asteroids, debris, or pulsing mines) spawn and travel along or across orbital lanes.
3. **React:** The player shifts between orbital rings (or boosts/reverses) to avoid collisions while grabbing optional score/energy orbs.
4. **Escalate:** Survival time increases the score and gradually ramps up orbital speed and hazard spawn density.
5. **Crash & Retry:** Colliding with a hazard ends the run, displays the final score and best score, and offers an instant one-tap / one-key restart.

## 3. Controls
Controls are designed for parity across desktop and mobile devices:

| Action | Desktop | Mobile (Touch) |
| --- | --- | --- |
| **Shift Orbit Outward / Inward** | `W` / `S`, `Up` / `Down`, or `Space` (toggle lane) | Tap left/right half of screen, or swipe up/down |
| **Switch Orbit Direction / Dodge** | `A` / `D` or `Left` / `Right` | Tap & hold / directional touch zones |
| **Start / Restart** | `Space`, `Enter`, or Click | Tap anywhere on overlay |
| **Pause** | `Esc` or `P` | On-screen Pause button |

*MVP Simplification:* At minimum, support two to three discrete orbital rings with single-tap/single-key lane switching or hold-to-expand / release-to-contract so the game is effortlessly playable one-handed on mobile and desktop.

## 4. Win / Loss Conditions
- **Loss Condition:** The player's ship collides with any orbital hazard. (MVP uses 1-hit elimination for instant arcade tension; an optional 1-hit shield pickup may be added later.)
- **Win / Progression Condition:**
  - **Primary (Endless Arcade):** Survive as long as possible to beat the local high score (`localStorage`), with score driven by survival time + collected energy orbs.
  - **MVP Milestone Goal:** Surviving past **60 seconds** (or reaching **Wave 5**) triggers a "Sector Cleared" celebration before transitioning into endless overdrive mode.

## 5. Target Tech Stack
- **Build Tool & Dev Server:** [Vite](https://vitejs.dev/)
- **Language:** [TypeScript](https://www.typescriptlang.org/) (strict mode)
- **3D Rendering:** [Three.js](https://threejs.org/) (WebGL, lightweight procedural/low-poly geometry & emissive materials for crisp 60 FPS on mobile and desktop)
- **UI / HUD:** Lightweight HTML/CSS overlay on top of the responsive full-viewport `<canvas>`

## 6. Minimal MVP Scope
- Single playable orbital arena (central planet + 2–3 visible orbital tracks + starfield background).
- Procedural Three.js meshes for the planet, player ship, hazards, and pickups (no heavy external art dependencies).
- Responsive viewport handling (portrait & landscape mobile + desktop).
- Minimal HUD: current score, high score, start screen, and game-over screen with instant restart.
