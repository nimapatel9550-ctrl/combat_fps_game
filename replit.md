# WAR ZONE — FPS Game

A standalone solo browser FPS game built with Three.js and React.

## Run & Operate

- `pnpm --filter @workspace/fps-game run dev` — run the game (port auto-assigned)
- Workflow: `artifacts/fps-game: web` — game dev server

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + Tailwind CSS
- 3D: Three.js with EffectComposer (UnrealBloom + ACES tonemapping)
- Audio: Web Audio API (procedural gun sounds, ambient, footsteps)

## Where things live

- `artifacts/fps-game/src/game/` — all game engine files
  - `Engine.ts` — main render loop, postprocessing, scene setup
  - `Player.ts` — FPS controller, weapon models, weapon switching
  - `Map.ts` — high-poly military map (villages, towers, vehicles, ruins)
  - `EnemyManager.ts` — wave spawning, AI states, raycasting hit detection
  - `Enemy.ts` — detailed soldier mesh with vest, pouches, helmet
  - `HUD.ts` — DOM-based HUD (health, ammo, minimap refs)
  - `InputManager.ts` — keyboard/mouse/pointer lock
  - `AudioManager.ts` — procedural audio synthesis
  - `BulletTracer.ts` — line-based tracer FX
  - `PickupManager.ts` — health packs & ammo crates
- `artifacts/fps-game/src/pages/Game.tsx` — React UI (menus, HUD overlay, weapon selector)

## Architecture decisions

- No networking, no auth — pure standalone solo game
- Weapon selector at bottom-right with custom SVG icons (not text labels)
- Minimap at bottom-left using a canvas RAF loop
- Gun rendered in a separate scene/camera (renderOrder trick, no depth conflict)
- All audio is procedurally synthesized via Web Audio API — no audio files needed
- EffectComposer with UnrealBloomPass for weapon glow and muzzle flash

## Product

- Cinematic main menu with callsign input and weapon pre-selection
- 6 weapons: AK-47, Sniper, MP7, SPAS-12, M1911, Knife — all with detailed 3D models
- Wave survival mode with escalating enemy count
- Advanced movement: sprint, crouch, slide (SHIFT+C while sprinting)
- Floating damage numbers, kill streak notifications, directional hit indicator
- Minimap with compass and enemy dots
- Full settings: sensitivity + volume sliders

## User preferences

- SVG icons for weapon selector (not text labels)
- Weapon selector at BOTTOM-RIGHT
- Minimap at BOTTOM-LEFT
- No Clerk auth, no networking — standalone solo only
- Player name entered via callsign field in main menu, saved to localStorage

## Gotchas

- `three/examples/jsm` postprocessing imports require `three` to be a dependency (not devDep)
- `@types/three` must match `three` version
- The gun is rendered in a separate `gunScene`/`gunCamera` with `clearDepth()` to avoid z-fighting with world geometry
