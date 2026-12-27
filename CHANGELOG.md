# Changelog

## 2026-12-27

### Added
- Browser test for restart, Continue and the pause menu, `tests/e2e/restart.cjs`.

### Changed
- Restart from checkpoint and Quit to title ask first and name the checkpoint.
- Nobody notices a player who has not moved or fired since the start of a checkpoint, unless a machine comes within 9 m. Before, the drones of the avenue attacked after four seconds of standing still.
- Handoff updated with the checked report of 2026-12-27.
- Browsers that refuse to capture the mouse: the message says that the mouse turns the view and the left button fires.

### Fixed
- After Continue or a restart the panels showed the old numbers, and the picture an old view, until the first click.
- The pause menu opened on the entry under the resting mouse instead of Resume.
- The mark of the goal lay on messages and on the prompt with its key.
- Crates stood 2 cm above the ground without a shade: they are let down and have a soft dark patch below.
- Magenta line on the roof edge of the shipping containers.
- `tests/e2e/input.cjs`: the mouse test depended on where the mouse had been before.

## 2026-12-26

### Added
- Browser test for the puzzles of missions 2 and 3, `tests/e2e/puzzles.cjs`.

### Changed
- Handoff updated: the fixes of missions 2 and 3 are on `main`.
- Project memory: work of 2026-12-26, open small issues and lessons.

### Fixed
- Mission 2: leaving the atrium while the records were decoded locked the player out of the Overseer fight. The player is now brought back.
- Mission 3: the goal panel says what to do with the mirrors, the mirror line is spoken once instead of at every turn, and taking the bow late no longer moves the mark away from the relays.

## 2026-12-25

### Added
- Two thin parallel stripes on the trunk of the ordinary machines glow light green while a machine knows nothing, light blue once it notices something and light red when it attacks. Their paint is the old one.
- Browser tests for the mark of the goal, `tests/e2e/marker.cjs`, and for browsers that refuse to capture the mouse, `tests/e2e/mouse.cjs`.
- Browser test for the second gate of mission 1 in every order, `tests/e2e/levers.cjs`.
- Browser test for loading, turning the phone, leaving and coming back, and small screens, `tests/e2e/page.cjs`.

### Changed
- Project memory sorted by topic; the handoff is now `docs/DARK_FRONTIER.md`, rewritten for 2026-12-25.
- The mark of a goal outside the view is an arrow that points towards it.
- Mission 1, second gate: three levers with red handles take the place of the breakers. They are pulled down with E or the hand button, in any order, and stay down after a restart. All are marked from the start; a plate on the gate, Ilya, the goal panel and the message on the crate at the entrance explain how the gate opens.

### Fixed
- A broken connection at the start left the page on Loading for good. It now says what is wrong and has a button for another try, also after the graphics card was reset.
- The smallest phones (568 x 320): the weapon panel lay on a button.
- Mission 1: suit and rifle survive a restart and Continue; before, both were lost until the laser wall was open.
- The mark of the goal lay on the armour panel, and on phones on the buttons.
- Browsers that refuse to capture the mouse: after a pause, the journal or a restart the game asks for a click first, and that click does not fire.

## 2026-12-24

### Added
- A checkpoint after every boss: whoever leaves before the end of a mission no longer has to repeat the fight.
- Mission 1: a red button beside the laser wall; a shot turns it green and the wall sinks into the ground. Browser test `tests/e2e/gate.cjs`.
- Mission 1: a neon sign on the pylon above the button, red SHOOT and green OPEN.
- Subtitles can be switched off, in the pause menu and in Settings.
- Browser test for the place of the spoken lines, `tests/e2e/lines.cjs`.
- Browser test for these checkpoints and for the save around the control rods, `tests/e2e/saves.cjs`.
- Phones: the FPS counter also shows the time of the program, the number of drawing commands and the resolution.
- Browser test for aiming with the thumb, `tests/e2e/aim.cjs`.

### Changed
- Phones: larger text everywhere while playing (spoken lines 16 instead of 11 pixels), and in the menus.
- Phones: smaller armour and weapon panels; the spoken lines lie 2 pixels above them.
- Phones: scanner, shield and camouflage stand in one row with the pause button at the top right, 50 percent transparent unless they are on.
- Phones: the weapon only fires when the button is pressed. Automatic fire is off by default and can be switched on in Settings.
- Phones: calmer turning (a third less per swipe, less up and down) and softer starts and stops when walking.
- Phones: slow thumbs aim finely, quick ones turn around; the view turns slower over a machine; less recoil and shaking; hits are more forgiving.
- Phones: ordinary machines move slower, drones hang still while they fire, striders crouch longer before a leap; bosses are unchanged. Aim assist leads to the head of a guard, not to its shield. Both belong to the setting for aim assist.
- Forgiving hits no longer make shields and armour larger.
- Phones: fewer drawing commands (mission 1: 161 instead of 350), panels without background blur while playing, far small machines are not drawn, and the resolution only stays low if that helps.
- Project memory and handoff rewritten for the state of 2026-12-24; finished and outdated notes removed.
- Mission 1: the fence beside the laser wall is higher, has bars and reaches the houses on both sides.
- Spoken lines are smaller and lie at the bottom edge instead of under the crosshair; long ones come in short parts. On phones armour and weapon stand side by side below them.
- Spoken lines use 11 pixel letters while playing, on phones and computers.
- The panel with armour, energy and abilities is 35 percent smaller on computers and 25 percent on phones; scanner, shield and camouflage stand further apart.
- Names of the abilities are 35 percent larger; their keys and the words Armour and Energy are larger, bolder and easier to read.
- Goal labels turn faint near the crosshair, and the prompt to interact sits a little lower on a computer.
- Mission 4, control rods: machines that are already beaten stay down after a death, and three Mites instead of five wake up when the rod in the nest is taken.
- The claude.ai page has the same version as the public address, the new subtitles, panel and gate included.

### Fixed
- Credits, README and the picture license name all three picture tools: Google Gemini, OpenAI and Muse.
- Browser test `input.cjs`: 'mouse turns' and 'fire stops, stick stays' no longer fail falsely.
- Cloudflare builds of branches other than `main`: the `previews` block was missing in `wrangler.jsonc`.
- Handoff: the task about the Cloudflare branch builds is marked as done.
- Phones: aim assist turned the view by itself and jumped between machines.
- With a frame limit one slow frame made the game run up to twice as fast and show half the frames, on computers too.
- Mission 1: taking the rifle before the scan left the laser wall closed for good. The button now works as soon as the suit is on and the rifle taken, in any order.
- Phones: a thumb resting near the rim of the screen walked off by itself; changing from forward to back took a very long way; turning stuttered. Browser test `tests/e2e/move.cjs`.
- Spoken lines are read with English pronunciation; Android could use the language of the phone.
- A quick tap on Fire between two frames was lost.
- Mission 1: the sign above the button says LOCKED until suit and rifle are taken, and a shot at the locked button says every time what is missing.

## 2026-12-23

### Added
- Project memory in `CLAUDE.md`, a handoff in `docs/HANDOFF.md`, and the browser tests in `tests/e2e`.
- Title art on the loading screen and as the preview picture when the link is shared.
- Wrecked machines, photographed crates and road barriers in all missions, clean glass towers above the clouds, and real outlines of people in the ending.
- Own pictures for mission 5: Paladin, Halo and Horizon, station gate, marble walls and square, roof plates, turbines, crystals, light anchors, launch pads, the last console, a sky at sunrise and towers above the clouds.
- Military trucks, a forklift and photographed shipping containers in the earlier missions, made from pictures of Ashfall.
- Mission 5, Last Horizon, the end of the story: the station forecourt, a turbine hall with timed currents, a circuit to repair, roofs above a sea of clouds with launch pads and a windy bridge, two new machines (Paladin, Halo), the last fight against Horizon and two endings.
- Own models for the Mite, the Welder, the Custodian, the coolant vents and the control desks; photographed station tiles, tunnel, gravel, terrazzo, armoured walls, blast doors, lift cage and reactor core for mission 4; portraits of Rhea Solberg and Emil Brandt.
- Mission 4, Dark Facility: underground platform, railway tunnel, signal lock, freight lift, steam corridor, nest, workshop and the reactor. Intro, ending, four audio logs, four checkpoints.
- Suit lamp (T) for places without light. Switched off, it makes the player hard to see.
- Mites, a swarm that light blinds; the Welder; and the Custodian, a boss on a ceiling rail that only cold steam can stop.
- Menus: arrow keys or W and S walk through the entries, left and right change a value, Enter chooses.
- Loading screen when changing missions; the next mission is fetched while an ending runs.
- Public address on Cloudflare, linked in the README.
- Automatic tests on GitHub, license and settings for Cloudflare Workers.
- Separate license for the pictures and models: all rights reserved. The code is MIT.
- Own models for the Stalker, the Groundskeeper, the Whisper Bow, the relay and the train; photographed bark, moss walls, forest floor, glasshouse, underground stairs, emitter, water lilies, glowing plants, dawn sky and skyline for mission 3.
- Mission 3, Green Shadow: overgrown street, clearing with the giant tree, glasshouse with a light puzzle, stranded monorail and the grove of the second emitter. Intro, ending, four audio logs, four checkpoints.
- Stealth: high grass hides whoever does not run.
- Whisper Bow, a silent fifth weapon that keeps the camouflage.
- Stalker, nearly invisible while it circles, and the Groundskeeper, a boss that has to be lured into a pillar.
- Mission 2, Lost Signal: rainy station yard, generator hall with power cells and a valve puzzle, data centre, cold laboratory, laser corridor and the Overseer fight. Intro, ending, four audio logs, five checkpoints.
- Ultra graphics: mirror images on wet ground and polished floors, soft shade in corners, more plants, supersampling.
- Optional limit for frames per second.
- Portraits beside the subtitles, and a choice of hero in Settings: Mara or Marek Venn.
- Storm sky, radio dish, laboratory ceiling and doors, pipe walls, specimen tanks and benches with microscopes for mission 2.
- Repair crawler: a six-legged machine that mends other machines and shield pylons.
- Own models for the Overseer and the generator; photographed laboratory walls, floors and server cabinets.
- The frame counter also shows how long the graphics card works on a frame, where the browser allows it.
- Mission 1, First Contact: suit pod, energy fence, avenue, gate puzzle, service tunnel, relay plaza and the Warden fight.
- Four energy weapons, armoured gloves, scanner, energy shield and optical camouflage.
- Five machine types: scout drone, strider, shield guard, sentry turret and Warden.
- Ruined city built from generated pictures, with skyline, collapsed flyover, vegetation, fog and low sun.
- Intro and ending scenes, radio lines, three audio logs, seven checkpoints and local saving.
- Keyboard and mouse controls with rebinding, touch controls, three graphics levels and automatic resolution.
- Synthesized sound effects and music.
- Unit tests and an automatic player.

- Journal on Tab, mute on M, full-screen button, readable road signs and equipment labels.
- "Click to capture the mouse" notice; the game waits until the mouse is captured.

### Changed
- Faster start: only the pictures and models of the current mission are loaded, and the pictures are smaller.
- Files carry a build number, so browsers keep them and later visits hardly load anything.
- Every mission has its own sun, haze, sky and weather.
- Mission 1: after a scan the next breaker stays marked.
- Low graphics uses simpler shading and smaller downloads.
- Fence lights turn from orange to cyan when the way is free; the suit pod is lit and labelled.
- Subtitles have a plate, a scan labels at most eight things, weapon display shows unlimited cells.

### Fixed
- On Low graphics the suit lamp was hardly visible.
- An empty plate stayed on the screen after a spoken line had ended.
- Automatic resolution never reacted below 4 FPS; it now adapts at any speed and can lower the graphics level.
- The click that captures the mouse no longer fires. Without mouse capture the game is playable with the free cursor.
- Settings no longer open with a key binding selected, and Done always stays visible.
- The view no longer dips into the shell of the suit pod.
- Clouds no longer pull together into one point overhead.
- Distant towers seen from the north no longer show only a floating roof.
