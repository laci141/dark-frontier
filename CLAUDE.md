# Dark Frontier: project memory

Browser first-person sci-fi shooter: three.js 0.180, TypeScript (strict), Vite. PC and Android. Five story missions, two endings. Enemies are machines only, weapons are fictional energy weapons, nothing graphic. The current state, open work and history are in `docs/DARK_FRONTIER.md`: read it before starting.

## How to work here

- Chat in short, simple Hungarian. Code, comments, UI text, commits and `CHANGELOG.md` in English.
- Push to `main`; no pull request unless asked. Every commit adds a line to `CHANGELOG.md` under today's date (`## YYYY-MM-DD`).
- Commit messages end with "🤖 Generated with Claude Code" only: no session link, no trailer, no model name.
- This repository is **public**: no private details in it. `dist/`, `.claude/` and `PROMPT.md` stay out of commits.
- A push to `main` deploys https://dark-frontier.laszlokasa6.workers.dev by itself. The claude.ai page is separate and needs its own publish (see `docs/DARK_FRONTIER.md`).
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

World and pictures
- Forward is -Z. The ground is y = 0 everywhere unless `solid.land` lists rectangles; outside them it goes down (mission 5).
- A new picture must be listed in `PACKS`, or the console says "Not in the pack" and it stays grey. `tests/e2e/pack.cjs` finds missing and unused ones.
- `MOODS.*.ring.row` counts from the top of the picture. `batch` materials are made on demand from `recipes` in `level.ts`.
- `Level.model()` puts scenery without collision; add a box to `solid` for it.
- Low graphics uses other materials (`look.cheap`). Look at every new light and glow on Low too: that is what phones get.
- Strong `emissiveIntensity` bleaches colours: a red that must stay red needs about 0.9, not 2.6.
- Stripes of the machines are in `render/stripes.ts`, made in the shader: two thin parallel ones on the trunk, no outlines; green = knows nothing, blue = noticed something, red = attacks. The machines stay grey (Laci did not want coloured paint). Bosses have no stripes.

Missions and saves
- The number of missions is `MISSION_COUNT` in `core/save.ts`. Never write the number anywhere else.
- Steps must not depend on the order in which things are done: check what the player has, not only `stage`. Laci got stuck twice on a fixed order.
- Whatever has to be done must be explained in the game itself: goal panel, spoken line and mark.
- Every mission has a checkpoint with stage `finish` after its boss. `extra` of a save holds what is done inside a checkpoint; numbers above 20 are dropped. Mission 1: suit (1) and rifle (2) at checkpoint 0, levers that are down (0 right, 1 left, 2 beside the gate) at checkpoint 2. Mission 4: rods (0, 1) and beaten machines (2 and up).
- Things to shoot at that are not machines go into `weapon.targets`; `Mission.clear()` empties the list.

Screen and phones
- Nothing may cover the middle of the screen: spoken lines stay at the bottom edge and are cut into parts by `core/pages.ts`; the mark of the goal keeps out of the panels (`Hud.place`).
- HUD sizes are in `ui/style.css`: `--suit` scales the armour panel; spoken lines have 11 px on computers and 16 px on phones, 2 px above the panels. Buttons for phones are in `ui/touch.ts`.
- `look.coarse` = phone. The number of drawing commands is the brake there, not pixels: larger map pieces, no small machines beyond 110 m, no blur behind HUD panels while playing.
- Aim assist (`assist` in `game.ts`) may only turn the view while the thumb turns or a shot is fired, never against the thumb. Automatic fire is off by default (`selfFire`).
- `arena.ease` slows ordinary machines on phones (0.62) while aim assist is on; bosses keep their speed.
- Presses of Fire go through `input.fire()`, or quick taps get lost at low frame rates.
- The frame limit lives in `core/pace.ts`: the time of a frame is always the real time since the last one shown.

Publishing
- Every branch other than `main` gets its own test address on Cloudflare; the `previews` block in `wrangler.jsonc` is needed for that.
- The claude.ai page refuses `?v=` in addresses: build it with `PLAIN_URLS=1`.

## Tests

- `npm test` = unit tests. `tests/playthrough.js` = the automatic player; `tests/e2e/*.cjs` use it. Usage is in the first line of each file.
- Before a release: bot through all changed missions, `pack.cjs` for them on high and low, `switch.cjs`, `saves.cjs`, `gate.cjs`, `levers.cjs`, `puzzles.cjs`, `lines.cjs pc` and `phone`, `input.cjs pc` and `phone`, `aim.cjs`, `move.cjs`, `stripes.cjs`, `mouse.cjs`, `restart.cjs`, `marker.cjs pc` and `phone`, `page.cjs load`, `phone` and `sizes`, and look at pictures from `shots.cjs`.
- Every FAIL counts; there are no known false ones. A new test must fail on the old, broken build.
- Tests that want a true start of mission 1 set `game.progress.current = null` before `jumpTo(0, 1)`.
- Reports from other AIs: reproduce each claim before fixing it. One of them described weapons this game does not have.
- Only one `vite preview` runs per project; stop your own before starting another. Too many browser tests at once give false failures: three at a time are fine.
- Bot results scatter widely (mission 4: 0 to 11 deaths). Compare at least four runs with the old build before calling it a regression.
- There is no graphics card in the cloud: FPS measured there says nothing about real FPS.
