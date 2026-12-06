# AGENTS.md — Coding & Contribution Rules

This document defines mandatory rules for human contributors and AI agents working on **Sunstone Arena**.

## 1. Architecture & Modularity
- **Keep code modular:** Organize source files into focused, single-responsibility directories:
  - `src/game/` — Core engine loop, state, constants, types, scene setup, and input handling.
  - `src/entities/` — Player, enemies, projectiles, pickups, and arena mechanics (e.g., Sunstone Beacon).
  - `src/ui/` — Minimalist HUD overlay, upgrade modal, and Start / Game Over screens.
- Avoid monolithic files—keep Three.js scene/entity logic, game state, input, and HUD cleanly separated.
- Use strict TypeScript types and avoid `any`.

## 2. Build Verification
- **Always run `npm run build` and verify zero TypeScript and Vite errors before committing.**
- Do not commit if type-checking (`tsc --noEmit`) or production bundling (`vite build`) fails.

## 3. Asset & Media Hygiene
- **Keep all committed assets lightweight:** Only web-ready compressed formats may be committed under `public/assets/`:
  - **3D models:** `.glb` (Draco-compressed if large)
  - **Textures / UI:** `.webp`
  - **Audio:** `.mp3` or `.ogg`
- **Never commit raw/uncompressed source files** (`*.wav`, `*.psd`, `*.blend`, `*.fbx`, `*.tif`, `*.tiff`, or anything in `raw-assets/`).
- Prefer procedural Three.js geometry and materials for MVP prototypes.

## 4. Git Workflow
- **For all future features after this initial scaffold, create a new feature branch (e.g., `feat/<short-name>`, `fix/<short-name>`) and open a Pull Request instead of pushing directly to `main`.**
- Keep commits atomic with clear, descriptive messages.
