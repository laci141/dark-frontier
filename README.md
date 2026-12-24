# Project: Dark Frontier

A first-person sci-fi shooter that runs in the browser, on PC and Android. One code base, no install.
All five missions can be played: *First Contact*, *Lost Signal*, *Green Shadow*, *Dark Facility* and *Last Horizon*, which has two endings.

## Live

https://dark-frontier.laszlokasa6.workers.dev/

## Run it

Needs Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open the address it prints. For the finished build:

```bash
npm run build
npm run preview
```

Every file address carries a build number, and `public/_headers` lets browsers keep the files for good. For hosts that serve files by their exact name only, build with `PLAIN_URLS=1`.

`npm run build` checks the types and writes the deployable site to `dist/`. Any static web host can serve that folder.

## Controls

| Input | Action |
|---|---|
| W A S D, mouse | Move, look |
| Left / right mouse button | Fire / aim |
| 1 to 5, wheel, X | Choose weapon |
| R | Recharge weapon |
| Shift, Space | Sprint, jump |
| E | Interact, switch off an unaware machine |
| Q / C / F | Scanner / energy shield / camouflage |
| T | Suit lamp, in Mission 4 |
| Tab, M | Journal, sound on or off |
| Esc or P | Pause |
| Arrows or W S, Enter | Walk through menus, choose |

All keys except 1 to 5 and Esc can be changed in Settings. Phones and tablets get a joystick, a look area and buttons.

## Folders

| Path | Content |
|---|---|
| `src/core` | input, settings, saving, maths |
| `src/render` | renderer, light and fog, sky, plants, particles, models |
| `src/world` | collision, pathfinding, building kit, the city, the station, the overgrown quarter, the reactor and the last station |
| `src/player` | movement, suit, weapons |
| `src/enemies` | drone, strider, guard, turret, crawler, Warden, Overseer, stalker, Groundskeeper, Mite, Welder, Custodian, Paladin, Halo, Horizon |
| `src/game` | mission script, story texts, effects, main loop |
| `src/audio` | synthesized sound and music |
| `src/ui` | HUD, menus, touch controls, styles |
| `tools` | turns the source pictures into models and textures (Python) |
| `tests` | unit tests, an automatic player and browser tests in `tests/e2e` |
| `docs` | state of the project and open work, in Hungarian |

## Pictures to models

`tools/source` holds the original pictures. Four-view sheets become 3D models: the outlines carve the shape, then the photos are projected back onto it.

```bash
pip install numpy scipy pillow scikit-image fast-simplification
cd tools
python3 build_models.py
python3 prepare_textures.py
```

A new picture also has to be listed in `PACKS` in `src/render/assets.ts`, which says what each mission loads. The browser console warns about names that are missing there.

`prepare_textures.py` also needs the plant, asphalt, concrete, ground and cliff textures that are already in `public/assets`.

## Tests

```bash
npm test
```

`tests/playthrough.js` plays the mission by itself: run `npm run dev`, paste the file into the browser console and call `autoplay(60)` a few times.

## Deploy

Cloudflare Workers is connected to this GitHub repository (Git integration): every push to `main` is built and deployed automatically. `wrangler.jsonc` says that only the static files in `dist` are served.

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Node version | 22, from `.nvmrc` |

## License

- **Code:** MIT, see [LICENSE](LICENSE). Use it, change it, share it.
- **Pictures and 3D models:** all rights reserved, see [ASSETS-LICENSE.md](ASSETS-LICENSE.md). They were generated with Google Gemini, OpenAI and Muse for this game.
- **Libraries:** keep their own licenses. Three.js is MIT.

## Known limits

- Measured by a player on a desktop PC, graphics card values: High 120 FPS, 70 °C, 140 to 160 W; Low 45 °C, 50 to 60 W. Ultra needs more than High and was not measured. Settings has a frame limit for a cooler machine. Never measured on a phone. Without any graphics card a 1920x959 window ran at about 15 FPS (1.3 before the resolution control was fixed).
- Changing the graphics level changes plants and surface relief only after a reload.
- iPhones cannot lock the screen to landscape; the game asks the player to turn the phone.
- Spoken lines use the voices of the browser and stay silent when there is no English one.
