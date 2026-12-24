# Dark Frontier: project memory

Browser first-person sci-fi shooter: three.js 0.180, TypeScript (strict), Vite. PC and Android. Five story missions, two endings. Enemies are machines only, weapons are fictional energy weapons, nothing graphic. The current state, open work and history are in `docs/HANDOFF.md`: read it before starting.

## How to work here

- Chat in short, simple Hungarian. Code, comments, UI text, commits and `CHANGELOG.md` in English.
- Push to `main`; no pull request unless asked. Every commit adds a line to `CHANGELOG.md` under today's date (`## YYYY-MM-DD`).
- Commit messages end with "🤖 Generated with Claude Code" only: no session link, no trailer, no model name.
- This repository is **public**: no private details in it. `dist/`, `.claude/` and `PROMPT.md` stay out of commits.
- A push to `main` deploys https://dark-frontier.laszlokasa6.workers.dev by itself. The claude.ai page is separate and needs its own publish (see the handoff).
- Keep the glass panels on phone and desktop, and say in the answer whether they are in.
- No frame limit by default. Mirrors on wet ground only on Ultra: on High they made the graphics card too hot.

## Map of the code

- `src/game/`: `game.ts` (loop, mission loading, films), `mission.ts` (base class), one file per mission: `firstContact`, `lostSignal`, `greenShadow`, `darkFacility`, `lastHorizon`; `story.ts` has every spoken line; small puzzles: `relays`, `valves`, `lightPath`, `sequence`, `circuit`.
- `src/world/`: maps `city`, `station`, `quarter`, `facility`, `horizon`; `level.ts` = building kit, `collision.ts`, `nav.ts`.
- `src/enemies/`: `enemy.ts` (base), `ground.ts` (walkers), one file per machine. Bosses: `warden`, `overseer`, `keeper`, `custodian`, `horizon`.
- `src/render/`: `assets.ts` (what each mission loads: `PACKS`), `look.ts` (moods = sun, fog, sky per mission), `batch.ts`, `sky.ts`, `models.ts`.
- `tools/`: `tools/source/` pictures to `public/assets/`. `build_models.py [names]` = four-view sheets to models, `prepare_textures.py` = textures and cut-outs.

## Rules of the engine

- Forward is -Z. The ground is y = 0 everywhere unless `solid.land` lists rectangles; outside them it goes down (mission 5).
- A new picture must be listed in `PACKS`, or the console says "Not in the pack" and it stays grey. `tests/e2e/pack.cjs` finds missing and unused ones.
- The number of missions is `MISSION_COUNT` in `core/save.ts`. Never write the number anywhere else.
- `MOODS.*.ring.row` counts from the top of the picture.
- Low graphics uses other materials (`look.cheap`). Look at every new light and glow on Low too: that is what phones get.
- `batch` materials are made on demand from `recipes` in `level.ts`.
- Nothing may cover the middle of the screen: spoken lines stay at the bottom edge and are cut into parts by `core/pages.ts`.
- Things to shoot at that are not machines go into `weapon.targets` (see the button in `firstContact.ts`); `Mission.clear()` empties the list.
- `Level.model()` puts scenery without collision; add a box to `solid` for it.
- The claude.ai page refuses `?v=` in addresses: build it with `PLAIN_URLS=1`.

## Tests

- `npm test` = unit tests. `tests/playthrough.js` = the automatic player; `tests/e2e/*.cjs` use it. Usage is in the first line of each file.
- Before a release: bot through all changed missions, `pack.cjs` for them on high and low, `switch.cjs`, `saves.cjs`, `gate.cjs`, `lines.cjs pc` and `phone`, `input.cjs pc` and `phone`, and look at pictures from `shots.cjs`.
- Bot results scatter widely (mission 4: 0 to 11 deaths). Compare at least four runs with the old build before calling it a regression.
- There is no graphics card in the cloud: FPS measured there says nothing about real FPS.
