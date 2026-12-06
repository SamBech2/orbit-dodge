# Sunstone Arena — Game Design Document (MVP)

## 1. Overview
- **Title:** Sunstone Arena
- **Genre:** Top-down 3D survival arena (inspired by minimalist action roguelites)
- **Target Stack:** Vite + TypeScript (vanilla-ts) + Three.js (procedural 3D primitives only; no external art or audio files in the MVP)

## 2. Visual Palette & Rendering
Clean, minimalist pastel lighting with matte `MeshStandardMaterial`, soft directional shadows, and warm hemisphere ambient light:

| Element | Color | Hex |
| --- | --- | --- |
| **Backdrop** | Soft Cream | `#F4EFE6` |
| **Arena Platform** | Warm Sandstone | `#EAE2D3` |
| **Player** | Coral | `#FF6B6B` |
| **Enemy — Cube Chaser** | Muted Plum | `#7B5EA7` |
| **Enemy — Cone Flanker** | Muted Teal | `#4EA8A1` |
| **Enemy — Cylinder Brute** | Terracotta | `#E07A5F` |
| **XP Shard Pickup** | Mint | `#81B29A` |
| **Bonus Shard / Sunstone Beacon** | Gold | `#F2CC8F` |

- **Camera:** Angled top-down perspective camera that smoothly follows the player.
- **Feedback:** Hit-flash and scale-pop animations on damage, enemy hits, and shard pickups.

## 3. Controls
Designed for effortless one-handed mobile play and crisp desktop control:

| Action | Mobile (Touch) | Desktop |
| --- | --- | --- |
| **Move** | Floating one-thumb virtual joystick (spawns wherever the thumb touches; works in portrait and landscape) | `WASD` or `Arrow` keys |
| **Aim & Fire** | Automatic — auto-aims and auto-fires at the nearest enemy within range | Automatic |
| **Choose Upgrade** | Tap one of the 3 upgrade cards | Click or press `1` / `2` / `3` |
| **Start / Restart** | Tap button | Click or press `Space` / `Enter` |

## 4. Core Loop & Twist
1. **Survive Escalating Waves:** Enemies spawn around the arena perimeter in escalating waves:
   - **Cube Chasers (`#7B5EA7`):** Balanced pursuit units.
   - **Cone Flankers (`#4EA8A1`):** Fast, agile enemies that pressure positioning.
   - **Cylinder Brutes (`#E07A5F`):** Slower, high-HP bruisers introduced as waves escalate.
2. **Collect & Level Up:** Defeated enemies drop spinning octahedron shards (mint for XP, occasional gold high-value shards). Collecting enough shards triggers a level-up pause where the player picks **1 of 3 upgrades**:
   - **Faster Fire Rate:** Increases attack speed.
   - **Faster Move Speed:** Increases movement speed.
   - **Multi-Shot:** Fires additional spread projectiles per volley.
   - **Orbiting Shield:** Spawns/adds protective orbiting spheres that damage and knock back enemies on contact.
3. **Sunstone Beacon Twist:** Every **15 seconds**, a glowing **Sunstone Beacon** ring spawns in the arena for **8 seconds**. Standing inside the ring **doubles fire rate and score gain**, while nearby enemies converge faster toward the player—creating a high-risk, high-reward positioning decision.

## 5. Win / Loss Conditions
- **Health & Invulnerability:** Player starts with **5 HP** and receives brief invulnerability frames (~1.0s) with visual hit-flash after taking damage.
- **Game Over:** Reaching **0 HP** ends the run and displays:
  - Final Score & Best Score (persisted in `localStorage`)
  - Survival Time
  - Wave Reached
  - One-tap / one-key instant restart

## 6. Mobile Browser Optimizations
- Cap WebGL renderer pixel ratio at `Math.min(window.devicePixelRatio, 2)`.
- Handle window and orientation resizes cleanly without distorting aspect ratio.
- Disable accidental touch scrolling and pinch-zooming (`touch-action: none`, `user-select: none`).
- Automatically pause the game loop when the browser tab is hidden (`visibilitychange`).
