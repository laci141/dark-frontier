# Dark Frontier: project memory

Browser first-person sci-fi shooter: three.js 0.180, TypeScript (strict), Vite. PC and Android. Five story missions, two endings. Enemies are machines only, weapons are fictional energy weapons, nothing graphic. The current state, open work and history are in `docs/HANDOFF.md`: read it before starting.

## How to work here

- Chat in short, simple Hungarian. Code, comments, UI text, commits and `CHANGELOG.md` in English.
- Push to `main`; no pull request unless asked. Every commit adds a line to `CHANGELOG.md` under today's date (`## YYYY-MM-DD`).
- Commit messages end with "🤖 Generated with Claude Code" only: no session link, no trailer, no model name.
- This repository is **public**: no private details in it. `dist/`, `.claude/` and `PROMPT.md` stay out of commits.
- A push to `main` deploys https://dark-frontier.laszlokasa6.workers.dev by itself. The claude.ai page is separate and needs its own publish (see the handoff).
- Keep the glass panels on phone and desktop, and say in the answer whether they are in.
- For changes to the look: show pictures first (before and after, computer and phone), let Laci choose sizes, then push. Publish the claude.ai page only when he says so.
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
- Strong `emissiveIntensity` bleaches colours: a red that must stay red needs about 0.9, not 2.6.
- Every mission has a checkpoint with stage `finish` after its boss. Mission 4 keeps rods (0, 1) and beaten machines (2 and up) in `extra` of the save; numbers above 20 are dropped.
- HUD sizes are in `ui/style.css`: `--suit` scales the armour panel, spoken lines use 11 px while playing on computers and 16 px on phones (Laci could not read less). Buttons for phones are in `ui/touch.ts`.
- `Level.model()` puts scenery without collision; add a box to `solid` for it.
- The claude.ai page refuses `?v=` in addresses: build it with `PLAIN_URLS=1`.

- Phones (`look.coarse`): the number of drawing commands is the likely brake, not pixels. Map pieces are larger there, small machines beyond 110 m are not drawn, HUD panels have no background blur, and the resolution goes back up when lowering it did not help.
- Aim assist (`assist` in `game.ts`) may only turn the view while the thumb turns or a shot is fired, never against the thumb. `tests/e2e/aim.cjs` checks it.
- `arena.ease` slows ordinary machines on phones (0.62) while aim assist is on; bosses keep their speed. Presses of Fire go through `input.fire()`, or quick taps get lost at low frame rates.
- The frame limit lives in `core/pace.ts`: the time of a frame is always the real time since the last one shown.
- Steps of a mission must not depend on the order in which things are picked up: check what the player has, not only `stage`.
- Stripes of the machines are in `render/stripes.ts`, worked out in the shader without pictures: two thin parallel ones on the trunk only, no outlines; green = knows nothing, blue = noticed something, red = attacks. The machines keep their original grey: Laci saw coloured paint and did not want it. Bosses have no stripes.
- Mission 1 keeps suit (1) and rifle (2) in `extra` of checkpoint 0, and the levers that are down (0 right, 1 left, 2 beside the gate) in `extra` of checkpoint 2. The levers work in any order: Laci got stuck on a fixed one. Tests that want a true start set `game.progress.current = null` before `jumpTo(0, 1)`.

## Tests

- `npm test` = unit tests. `tests/playthrough.js` = the automatic player; `tests/e2e/*.cjs` use it. Usage is in the first line of each file.
- Before a release: bot through all changed missions, `pack.cjs` for them on high and low, `switch.cjs`, `saves.cjs`, `gate.cjs`, `levers.cjs`, `lines.cjs pc` and `phone`, `input.cjs pc` and `phone`, `aim.cjs`, `move.cjs`, `stripes.cjs`, `mouse.cjs`, `marker.cjs pc` and `phone`, `page.cjs load`, `phone` and `sizes`, and look at pictures from `shots.cjs`.
- `input.cjs` has no known false failures any more: every FAIL counts.
- Only one `vite preview` runs per project; stop your own before starting another. Too many browser tests at once give false failures: three at a time are fine.
- Bot results scatter widely (mission 4: 0 to 11 deaths). Compare at least four runs with the old build before calling it a regression.
- There is no graphics card in the cloud: FPS measured there says nothing about real FPS.
