# AGENTS.md — Coding & Contribution Rules

This document defines mandatory rules for human contributors and AI agents working on **Orbit Dodge**.

## 1. Architecture & Modularity
- **Keep files modular:** Organize code into small, single-responsibility modules (e.g., `src/game/`, `src/entities/`, `src/input/`, `src/rendering/`, `src/ui/`).
- Avoid monolithic files—separate game state, Three.js rendering, physics/collision, input handling, and HUD logic cleanly.
- Use strict TypeScript types and avoid `any` unless strictly justified.

## 2. Build Verification
- **Always run `npm run build` before committing** (once the Vite + TypeScript project is initialized).
- Do not commit changes if TypeScript compilation or the Vite production bundle fails with errors.

## 3. Asset & Media Hygiene
- **Never commit uncompressed `.wav` audio files** or **uncompressed `.png` / `.tif` source art files** to the repository.
- **Standardized web-ready formats:** All committed files under `public/assets/` must use compressed formats (or use procedural Three.js geometry/materials):
  - **3D models:** `.glb` (Draco-compressed if large)
  - **Textures / UI:** `.webp`
  - **Audio:** `.mp3` or `.ogg`
- Keep raw/source art and audio files outside of Git (e.g., in `raw-assets/`, which is gitignored).

## 4. Git Workflow
- **Always work on a feature branch and open a Pull Request (PR) for new features** (e.g., `feat/<short-name>`, `fix/<short-name>`).
- Do not commit new feature development directly to `main`; merge via reviewed PRs.
- Keep commits focused, atomic, and accompanied by clear commit messages.
