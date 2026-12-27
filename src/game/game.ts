import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, wrapAngle } from '../core/math';
import { isTouch } from '../core/device';
import { Input } from '../core/input';
import { MISSION_COUNT, loadProgress, saveProgress } from '../core/save';
import { saveSettings, type Action, type Quality, type Settings } from '../core/settings';
import { Sfx } from '../audio/audio';
import type { Arena, Enemy } from '../enemies/enemy';
import { Player } from '../player/player';
import { ORDER, WEAPONS, Weapon } from '../player/weapon';
import { Engine } from '../render/engine';
import { keepOnly, loadPack } from '../render/assets';
import { MOODS, look, shared } from '../render/look';
import { Particles } from '../render/particles';
import { $, Hud, keyName } from '../ui/hud';
import { Touch } from '../ui/touch';
import { buildCity } from '../world/city';
import { Colliders } from '../world/collision';
import type { Place } from '../world/place';
import { buildFacility } from '../world/facility';
import { buildHorizon } from '../world/horizon';
import { buildQuarter } from '../world/quarter';
import { buildStation } from '../world/station';
import { NavGrid } from '../world/nav';
import { Fx } from './fx';
import { FirstContact } from './firstContact';
import { LostSignal } from './lostSignal';
import type { Mission } from './mission';
import { DarkFacility } from './darkFacility';
import { LastHorizon } from './lastHorizon';
import { GreenShadow } from './greenShadow';
import { ENDING, ENDING2, ENDING3, ENDING4, INTRO, INTRO2, INTRO3, INTRO4, INTRO5, type Line, type Log, type Shot } from './story';

const MOOD_OF = [MOODS.dusk, MOODS.storm, MOODS.mist, MOODS.deep, MOODS.dawn];
export type Mode = 'title' | 'film' | 'play' | 'paused' | 'dead' | 'results';

export class Game {
  readonly engine: Engine; readonly solid = new Colliders(); place!: Place; nav!: NavGrid;
  readonly input: Input; readonly audio: Sfx; readonly hud: Hud; readonly touch: Touch;
  readonly player: Player; readonly weapon: Weapon; readonly fx: Fx; readonly particles: Particles; readonly arena: Arena; mission!: Mission;
  readonly time = shared.uTime;
  progress = loadProgress();
  mode: Mode = 'title';
  private film: { shots: Shot[]; i: number; t: number; done: () => void } | null = null;
  private lineLeft = 0;
  private hurtView = 0; private deadFor = 0; private flashTint = 0;
  private frames = 0; private frameTime = 0; private uiWait = 0; private sunWait = 0; private light = new THREE.Color();
  stats = { time: 0, deaths: 0, checkpoint: 0, whole: false };
  onScreen: (mode: Mode) => void = () => {};

  constructor(canvas: HTMLCanvasElement, readonly settings: Settings) {
    const e = this.engine = new Engine(canvas, MOOD_OF[clamp(this.progress.current?.mission ?? 1, 1, MISSION_COUNT) - 1]);
    const q = this.quality;
    e.setQuality(q);
    this.particles = new Particles(e.preset.particles);
    this.fx = new Fx(this.solid, this.particles);
    e.scene.add(this.particles.group, this.fx.group);
    e.onResize = (v) => this.particles.setScale(v);
    this.input = new Input(canvas, settings); this.audio = new Sfx(settings); this.hud = new Hud(settings.keys); this.hud.subtitles(settings.subtitles); this.touch = new Touch(this.input, settings);
    this.player = new Player(this.solid, settings);
    this.weapon = new Weapon(this.solid, this.fx, this.particles, this.player);
    e.camera.add(this.weapon.group);
    e.unmirrored.push(this.weapon.group, this.particles.group);
    this.arena = { scene: e.scene, solid: this.solid, nav: null as unknown as NavGrid, fx: this.fx, particles: this.particles, player: this.player, all: [], time: 0, veiled: false, ease: 1, quiet: false, sound: (n, at, v) => this.audio.enemy(n, at, v), flash: (p, c, k, d) => this.engine.flash(p, c, k, d, 1) };
    this.load(clamp(this.progress.current?.mission ?? 1, 1, MISSION_COUNT));
    e.limit = settings.limit;
    this.touchMode = isTouch();
    this.wire();
  }

  /** Tears the current map down and builds the one of another mission. */
  load(n: number) {
    if (this.mission?.number === n) return;
    const e = this.engine, detail = { plants: e.preset.plants, anisotropy: e.preset.anisotropy, reliefMaps: e.preset.relief && !look.cheap };
    this.mission?.dispose(); this.place?.level.dispose(); this.solid.reset(); this.fx.clear(); this.particles.clear();
    look.twin = n === 2; shared.uPower.value = 1;
    e.setMood(MOOD_OF[n - 1]);
    const grid = (p: Place) => { this.place = p; this.arena.nav = this.nav = new NavGrid(this.solid, ...p.nav, 0.55); };
    if (n === 5) { const h = buildHorizon(detail, this.solid); grid(h); this.mission = new LastHorizon(this, h); } else if (n === 4) { const f = buildFacility(detail, this.solid); grid(f); this.mission = new DarkFacility(this, f); } else if (n === 3) { const q = buildQuarter(detail, this.solid); grid(q); this.mission = new GreenShadow(this, q); } else if (n === 2) { const s = buildStation(detail, this.solid); grid(s); this.mission = new LostSignal(this, s); } else { const c = buildCity(detail, this.solid); grid(c); this.mission = new FirstContact(this, c); }
    e.scene.add(this.place.level.group);
    this.particles.setRain(n === 2, this.place.roofs);
    this.arena.all = this.mission.enemies;
    document.body.classList.toggle('deep', !!this.place.dark);
    keepOnly(n);
    e.setQuality(e.quality); // everything new needs its shaders
  }

  /** Shown while a mission is fetched and built: text and share, or null when it is done. */
  onLoading: (text: string | null, share?: number) => void = () => {};
  /** Tests switch missions without the loading screen; the files must be there already. */
  instant = false;
  private busy = false;
  prepare(n: number, progress?: (share: number) => void) { return loadPack(n, progress); }
  /** Gets a mission ready, with a loading screen if it is another one, and goes on with `go`. */
  private open(n: number, go: () => void) {
    if (this.busy) return;
    if (this.mission.number === n || this.instant) { this.load(n); go(); return; }
    const name = ['First Contact', 'Lost Signal', 'Green Shadow', 'Dark Facility', 'Last Horizon'][n - 1], pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    this.busy = true; this.onLoading(`Loading ${name}`, 0);
    (async () => {
      try {
        await this.prepare(n, (k) => this.onLoading(`Loading ${name}`, k));
        this.onLoading(`Building ${name}`, 1); await pause(40);
        this.load(n); this.onLoading(null); this.busy = false; go();
      } catch (e) {
        console.error(e); this.onLoading('Could not load the mission. Check your connection and try again.', 0);
        await pause(3200); this.onLoading(null); this.busy = false;
      }
    })();
  }

  get quality(): Quality { return this.settings.quality === 'auto' ? this.engine.detected : this.settings.quality; }
  private _touch = false;
  get touchMode() { return this._touch; }
  set touchMode(on: boolean) { this._touch = on; this.input.usingTouch = on; document.body.classList.toggle('touch', on); }
  key(a: Action) { return keyName(this.settings.keys[a]); }
  get speaking() { return this.lineLeft > 0; }

  private wire() {
    const { input, player, weapon, audio, hud, engine: e0 } = this, suit = player.suit, playing = () => this.mode === 'play';
    const on = (a: Parameters<Input['on']>[0], fn: () => void) => input.on(a, () => { if (playing()) fn(); });
    addEventListener('touchstart', () => { if (!this.touchMode) this.touchMode = true; this.touch.show(this.mode === 'play'); }, { passive: true });
    addEventListener('keydown', () => { if (this.touchMode && !isTouch()) { this.touchMode = false; this.touch.show(false); } });
    on('jump', () => player.jump());
    on('interact', () => this.interact());
    on('scanner', () => { if (suit.toggle('scanner')) { audio.scanner(); shared.uScan.value.set(player.eye.x, player.eye.y, player.eye.z, 0); this.mission.onScan(); } else if (suit.online) audio.refuse(); });
    on('shield', () => { if (!suit.toggle('shield') && suit.online) audio.refuse(); });
    on('cloak', () => { if (!suit.toggle('cloak') && suit.online) audio.refuse(); });
    on('lamp', () => { if (!this.place.dark) return; player.lamp = !player.lamp; audio.mode(); });
    on('recharge', () => weapon.recharge()); on('swap', () => weapon.cycle(1)); on('previous', () => weapon.cycle(-1));
    ORDER.forEach((n, i) => on(`weapon${i + 1}` as 'weapon1', () => weapon.select(n)));
    input.on('pause', () => { if (this.mode === 'play') this.pause(); else if (this.mode === 'paused') this.resume(); });
    on('journal', () => { this.view = 'journal'; this.pause(); });
    input.on('mute', () => this.toggleMute());
    e0.onTooSlow = () => {
      if (this.settings.quality !== 'auto') return;
      e0.detected = e0.quality === 'high' ? 'medium' : 'low';
      e0.setQuality(e0.detected); hud.toast('Graphics lowered to keep the game smooth');
    };
    weapon.onMissing = (w) => { audio.refuse(); hud.toast(`${WEAPONS[w].label}: not found yet`); };
    input.on('skip', () => { if (this.mode === 'film') this.skip(); });
    input.onLockLost = () => { if (this.mode === 'play') this.pause(); };
    hud.onPrompt = () => { if (playing()) this.interact(); };
    $('skip').addEventListener('click', () => this.skip());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'play') this.pause(); this.audio.suspend(document.hidden); });

    suit.onChange = (a, isOn, why) => { if (a !== 'scanner' && why !== 'refused') audio.ability(isOn, a); if (why === 'empty') hud.toast(a === 'shield' ? 'Shield down' : 'Camouflage out of energy'); };
    player.onStep = (s) => audio.step(s, this.inTunnel); player.onJump = () => audio.jump();
    player.onLand = (s) => { audio.land(s); if (s > 13) this.hurt((s - 13) * 5, null); };
    weapon.onFire = (w) => { this.arena.grace = null; if (w === 'cannon') { audio.shock(); player.shake(1.1, 0.22); } else if (w === 'rail') { audio.rail(); player.shake(1, 0.2); } else if (w === 'pistol') audio.pistol(); else if (w === 'bow') audio.bow(); else audio.pulse(); if (w !== 'bow') { suit.breakCloak(); this.loud = 2.5; } this.engine.flash(weapon.muzzleWorld(), weapon.spec.color, w === 'cannon' ? 40 : 9, 22, 0); for (const e of this.mission.enemies) if (e.canDisable && e.pos.distanceTo(player.pos) < 26) e.aware = Math.min(1, e.aware + 0.3); };
    weapon.onSilent = (on) => { this.arena.quiet = on; };
    weapon.onEmpty = () => audio.empty(); weapon.onRecharge = (d) => audio.recharge(d); weapon.onSwap = () => audio.mode();
    weapon.onHit = (_e, s, _d, killed) => { hud.hit(killed ? 'kill' : s.zone.kind === 'weak' ? 'weak' : 'body'); audio.hit(s.zone.kind === 'weak', killed); };
    this.fx.onPlayerHit = (b) => this.hurt(b.damage, b.from, b.heavy);
    this.fx.onBlast = (p) => { audio.enemy('explode', p); this.engine.flash(p, new THREE.Color(1, 0.5, 0.2), 70, 7, 1); player.shake(1.6 * clamp(1 - p.distanceTo(player.pos) / 20, 0, 1), 0.35); };
  }

  private get inTunnel() { return this.place.hall(this.player.pos.z, this.player.pos.x); }
  private interact() { const n = this.mission.near(); if (n) n.use(); }

  // ---- flow ----------------------------------------------------------------------------------------

  private go(mode: Mode) {
    if (mode === 'play' && this.mode !== 'dead' && this.mode !== 'play' && !this.instant) this.input.asleep = this.input.free;
    this.mode = mode;
    this.input.enabled = mode === 'play';
    if (mode !== 'play') this.input.release();
    this.hud.show(mode === 'play' || mode === 'dead');
    this.touch.show(mode === 'play' && this.touchMode);
    document.body.classList.toggle('film', mode === 'film'); $('skip').hidden = mode !== 'film';
    document.body.dataset.screen = mode;
    this.onScreen(mode);
  }

  newGame(mission = 1) {
    this.open(mission, () => {
      this.progress.current = { mission, checkpoint: 0 }; saveProgress(this.progress);
      this.stats = { time: 0, deaths: 0, checkpoint: 0, whole: true }; this.mission.kills = 0;
      this.play([INTRO, INTRO2, INTRO3, INTRO4, INTRO5][mission - 1], () => this.begin(0));
    });
  }
  continueGame() { const c = this.progress.current; this.jumpTo(c?.checkpoint ?? 0, c?.mission ?? 1); }
  /** Starts in the middle; such a run does not count for the best time. */
  jumpTo(checkpoint: number, mission = this.mission.number) {
    this.open(mission, () => {
      this.stats = { time: 0, deaths: 0, checkpoint, whole: false }; this.mission.kills = 0;
      if (this.progress.current?.mission !== mission || this.progress.current.checkpoint !== checkpoint) this.progress.current = { mission, checkpoint };
      this.begin(Math.min(checkpoint, this.mission.checkpoints.length - 1));
    });
  }

  begin(checkpoint: number) {
    this.audio.unlock(); this.audio.hush();
    this.fx.clear(); this.particles.clear(); this.hud.silence(); this.lineLeft = 0; this.hurtView = 0; this.engine.zoom = 1;
    this.stats.checkpoint = checkpoint;
    this.mission.start(checkpoint);
    this.arena.all = this.mission.enemies;
    this.arena.grace = this.player.pos.clone();
    this.refresh();
    this.fade(1, 0); this.go('play');
    if (!this.touchMode) this.input.lock();
  }

  /** View and panels show the new start at once, also while the game still waits for a click. */
  private refresh() {
    const { hud, weapon: w, player: p, engine: e } = this;
    p.applyTo(e.camera, this.arena.time); e.camera.updateMatrixWorld();
    hud.update(p.suit, w, false, w.bloom); hud.prompt(null, this.touchMode); hud.alert(0); hud.place(this.mission.markers(), e.camera);
  }

  checkpoint(i: number, extra?: number[]) {
    this.stats.checkpoint = i;
    this.progress.current = { mission: this.mission.number, checkpoint: i, ...(extra ? { extra } : {}) };
    this.hud.toast(saveProgress(this.progress) ? 'Checkpoint saved' : 'Checkpoint reached. This browser does not allow saving.');
  }

  /** Which page the pause screen opens with. */
  view: 'menu' | 'journal' = 'menu';
  toggleMute() { this.settings.mute = !this.settings.mute; saveSettings(this.settings); this.audio.apply(); if (this.mode === 'play') this.hud.toast(this.settings.mute ? 'Sound off (M)' : 'Sound on'); }
  toggleSubtitles() { this.settings.subtitles = !this.settings.subtitles; saveSettings(this.settings); this.hud.subtitles(this.settings.subtitles); }
  pause() { if (this.mode !== 'play') return; this.go('paused'); this.input.unlock(); this.audio.suspend(true); }
  resume() { if (this.mode !== 'paused') return; this.audio.suspend(false); this.go('play'); if (!this.touchMode) this.input.lock(); }
  retry() { this.audio.suspend(false); this.begin(this.stats.checkpoint); }
  toTitle() { this.audio.suspend(false); this.audio.hush(); this.hud.silence(); this.mission.clear(); this.fx.clear(); this.weapon.reset([]); this.engine.suitView.set(0, 0, 0, 1); this.engine.hurt = 0; this.hud.tint('#7fd', 0); this.go('title'); this.input.unlock(); }

  private play(shots: Shot[], done: () => void) {
    this.audio.unlock(); this.mission.clear(); this.fx.clear(); this.weapon.group.visible = false; this.input.unlock();
    this.film = { shots, i: -1, t: 0, done };
    this.go('film'); this.nextShot();
  }
  private nextShot() {
    const f = this.film!;
    f.i++; f.t = 0;
    if (f.i >= f.shots.length) { this.skip(); return; }
    const s = f.shots[f.i];
    this.fade(1, 0);
    this.hud.say(this.cast(s.who), this.cast(s.text), s.time); this.audio.speak(this.cast(s.text), s.who === 'Ilya' || (s.who === 'Mara Venn' && this.settings.hero === 'marek') ? 0.85 : 1.05, 1);
    if (s.surge) this.audio.boom();
  }
  skip() { const f = this.film; if (!f) return; this.film = null; this.hud.silence(); this.audio.hush(); f.done(); }

  win() {
    const p = this.progress, n = this.mission.number, t = Math.round(this.stats.time);
    p.completed = [...new Set([...p.completed, n])]; p.unlocked = Math.min(MISSION_COUNT, Math.max(p.unlocked, n + 1)); p.current = null;
    if (this.stats.whole) { if (n === 1) { if (!p.bestTime || t < p.bestTime) p.bestTime = t; } else if (!p.best[n] || t < p.best[n]) p.best[n] = t; }
    saveProgress(p);
    // Most players go on: fetch the next mission while the ending runs, unless they save data.
    if (n < MISSION_COUNT && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) this.prepare(n + 1).catch(() => {});
    this.play(this.mission.ending ?? [ENDING, ENDING2, ENDING3, ENDING4][n - 1], () => { this.weapon.reset([]); this.go('results'); });
  }

  // ---- things that happen to the player ------------------------------------------------------------

  hurt(amount: number, from: THREE.Vector3 | null, heavy = false) {
    if (this.mode !== 'play') return;
    const p = this.player, shielded = p.suit.shield, through = p.suit.damage(amount);
    if (amount > 2 || Math.random() < 0.1) this.audio.hurt(shielded && through <= 0);
    if (heavy) p.shake(1.8, 0.4);
    if (through > 0) {
      this.hurtView = Math.min(1, this.hurtView + through / 32);
      if (from) this.hud.hurtFrom(wrapAngle(p.yaw - Math.atan2(-(from.x - p.pos.x), -(from.z - p.pos.z))));
      p.shake(0.5 + through * 0.03, 0.2);
    }
    if (p.suit.integrity <= 0) { this.stats.deaths++; this.deadFor = 0; this.audio.enemy('stun', p.pos, 1); this.audio.boom(); this.go('dead'); this.input.unlock(); }
  }

  say(l: Line) { const t = l.time ?? 1.6 + l.text.length * 0.056; this.lineLeft = t + 0.4; this.hud.say(l.who, this.cast(l.text), t); this.audio.speak(this.cast(l.text), 0.85, 1.08); }
  /** Lines are written for Mara; the other hero only changes the name. */
  private cast(text: string) { return this.settings.hero === 'marek' ? text.replace(/\bMara\b/g, 'Marek') : text; }
  hushLine() { this.lineLeft = 0; }
  playLog(l: Log) {
    if (!this.progress.logs.includes(l.id)) { this.progress.logs.push(l.id); saveProgress(this.progress); }
    const t = 2 + l.text.length * 0.062;
    this.audio.beep(); this.lineLeft = t; this.hud.say(l.author, l.text, t); this.audio.speak(l.text, l.pitch, 1);
  }
  blink(color: string) { this.flashTint = 1; this.hud.tint(color, 1); }
  private fade(from: number, to: number) { $('fade').animate([{ opacity: from }, { opacity: to }], { duration: 900, fill: 'forwards', easing: 'ease-out' }); }

  // ---- frame ---------------------------------------------------------------------------------------

  /** Time the program itself needs for one frame, in ms. */
  private work = 0;
  frame(real: number) { const from = performance.now(); this.step(real); this.work = this.work * 0.95 + (performance.now() - from) * 0.05; }
  private step(real: number) {
    const dt = Math.min(real, 0.05), { engine: e, player: p } = this, cam = e.camera;
    this.arena.time += dt; this.lineLeft = Math.max(0, this.lineLeft - (this.mode === 'paused' ? 0 : dt)); if (this.mode !== 'paused') this.hud.speech(dt);
    let surge = 0;
    // Nobody should be shot at while the mouse is still outside the game.
    const waiting = this.mode === 'play' && !this.input.captured;
    this.uncaptured = waiting ? this.uncaptured + real : 0;
    if (waiting && this.input.free) { $('capture-title').textContent = 'Click to go on'; $('capture-text').textContent = 'This click does not fire. After it the mouse turns the view and the left button fires.'; }
    $('capture').hidden = !(waiting && this.uncaptured > 0.35);
    if ((this.mode === 'play' && !waiting) || this.mode === 'dead') this.world(dt);
    if (this.mode === 'film' && this.film) {
      const f = this.film, s = f.shots[f.i];
      f.t += dt; this.mission.film(dt);
      const k = smoothstep(0, 1, f.t / s.time) * 0.55 + (f.t / s.time) * 0.45, m = (i: number) => lerp(s.from[i], s.to[i], k);
      cam.position.set(m(0), m(1), m(2)); cam.rotation.set(m(4), m(3), 0); e.zoom = 1.12; surge = s.surge ?? 0;
      if (f.t >= s.time) this.nextShot();
    } else if (this.mode === 'title' || this.mode === 'results') {
      const [x, y, z, yaw, pitch] = this.place.view(this.arena.time * 0.05);
      cam.position.set(x, y, z); cam.rotation.set(pitch, yaw, 0); e.zoom = 1;
    } else surge = this.mission.surge;
    e.sky.surge.value = damp(e.sky.surge.value, surge, 1.2, dt);
    e.torch.intensity = damp(e.torch.intensity, this.place.dark && (p.lamp || this.mode === 'film') && this.mode !== 'title' ? (look.cheap ? 110 : 62) : 0, 14, dt);
    this.particles.update(this.mode === 'paused' ? 0 : dt);
    const sky = this.place.sky(cam.position.x, cam.position.y, cam.position.z);
    this.place.level.batch.lightAt(cam.position.x, cam.position.y, cam.position.z, this.light);
    shared.uLamp.value.lerp(this.light, 1 - Math.exp(-6 * dt));
    e.render(this.mode === 'paused' ? 0 : dt, sky);
    this.audio.update(dt, { x: cam.position.x, y: cam.position.y, z: cam.position.z, yaw: cam.rotation.y }, { tension: this.mode === 'play' ? this.mission.tension : 0, indoor: e.indoor, shield: p.suit.shield, cloak: p.suit.cloak, surge: Math.max(surge, 0), active: this.mode === 'play' });
    if (this.mode !== 'paused') e.adapt(real);
    this.frames++; this.frameTime += real;
    if (this.frameTime > 0.5) { this.engine.measure = this.settings.showFps; this.hud.fps(this.settings.showFps ? Math.round(this.frames / this.frameTime) : null, this.engine.gpuTime, this.touchMode ? ` · code ${this.work.toFixed(1)} ms · ${this.engine.renderer.info.render.calls} draws · picture ${this.engine.share}%` : ''); this.frames = this.frameTime = 0; }
  }

  private world(dt: number) {
    const { player: p, weapon: w, input, mission: m, engine: e, hud } = this, suit = p.suit, live = this.mode === 'play';
    if (live) {
      this.stats.time += dt;
      const target = w.enabled ? w.target(m.enemies, this.touchMode ? 0.25 : 0.03) : null;
      const helped = this.touchMode && this.settings.aimAssist;
      this.arena.ease = helped ? 0.62 : 1;
      if (this.touchMode) this.input.smooth = true;
      if (helped) this.assist(dt); else this.input.friction = 1;
      const auto = this.touchMode && this.settings.selfFire && !!target && target.enemy.mood !== 'patrol' && !suit.cloak && target.strike.zone.kind !== 'shield';
      this.autoFiring = auto;
      p.update(dt, input);
      if (this.arena.grace && this.arena.grace.distanceTo(p.pos) > 1) this.arena.grace = null;
      w.steady = this.touchMode ? 0.35 : 1; p.steady = this.touchMode ? 0.5 : 1;
      w.update(dt, input, m.enemies, helped ? 0.25 : 0.03, auto);
      this.loud -= dt;
      const quiet = p.pace < 0.75 && this.loud <= 0, grass = !!this.place.cover?.some(([x, z, r]) => (p.pos.x - x) ** 2 + (p.pos.z - z) ** 2 < r * r);
      const dark = !!this.place.dark && !p.lamp && this.light.r + this.light.g + this.light.b < 0.5;
      this.arena.veiled = quiet && (grass || dark);
      hud.veil(this.arena.veiled ? (grass ? 'Hidden in the grass' : 'Hidden in the dark') : null);
      m.update(dt);
      const n = this.mode === 'play' ? m.near() : null;
      hud.prompt(n?.label ?? null, this.touchMode);
      hud.update(suit, w, !!target || w.onTarget, w.bloom);
      if ((this.uiWait -= dt) <= 0) { this.uiWait = 0.1; hud.alert(m.threat()); if (this.touchMode) this.touch.update(suit); }
    } else {
      this.deadFor += dt; p.eye.y = damp(p.eye.y, p.pos.y + 0.35, 4, dt); m.update(dt * 0.3);
      e.suitView.w = clamp(1.4 - this.deadFor * 0.8, 0, 1);
      hud.tint('#05080a', clamp(this.deadFor * 0.6, 0, 1));
      if (this.deadFor > 2) { hud.tint('#05080a', 0); this.retry(); return; }
    }
    this.fx.update(dt, p);
    p.applyTo(e.camera, this.arena.time);
    if (!live) e.camera.rotation.z += Math.min(0.5, this.deadFor * 0.6);
    e.zoom = lerp(1, w.spec.zoom, w.enabled ? p.aimZoom : 0) * (1 - (p.sprinting ? 0.045 * p.pace : 0));
    this.hurtView = damp(this.hurtView, suit.integrity < 30 && suit.integrity > 0 ? 0.35 : 0, 1.8, dt); e.hurt = this.hurtView;
    const v = e.suitView; v.x = damp(v.x, suit.scan > 0 ? 1 : 0, 5, dt); v.y = damp(v.y, suit.cloak ? 1 : 0, 6, dt); v.z = damp(v.z, suit.shield ? 1 : 0, 8, dt); if (live) v.w = 1;
    this.flashTint = damp(this.flashTint, 0, 2.2, dt);
    if (live) {
      // Low quality has no picture pipeline, so the page itself tints the view.
      const plain = !e.preset.post;
      if (this.flashTint > 0.03) hud.tint('#bfeaf2', this.flashTint);
      else if (plain && this.hurtView > 0.05) hud.tint('#d2301a', this.hurtView * 0.8); else if (plain && (v.z > 0.05 || v.y > 0.05 || v.x > 0.05)) hud.tint(v.y > 0.5 ? '#9ab' : '#5cc8e8', Math.max(v.z, v.y, v.x * 0.6) * 0.4); else hud.tint('#5cc8e8', 0);
    }
    if (suit.scan > 0) { shared.uScan.value.w += dt * 26; shared.uScanPower.value = damp(shared.uScanPower.value, 1, 8, dt); } else shared.uScanPower.value = damp(shared.uScanPower.value, 0, 3, dt);
    for (const en of m.enemies) {
      const d = en.pos.distanceTo(p.pos);
      en.showGhost(suit.scan > 0 && d < 60);
      // Phones: a small machine this far away is a few pixels in the haze, but costs as much to draw as a near one.
      if (look.coarse && en.alive) en.rig.root.visible = d < 110 || en.maxHealth > 400;
    }
    if ((this.sunWait -= dt) <= 0) {
      this.sunWait = 0.15;
      const s = e.sun.position.clone().sub(e.sun.target.position).normalize(), hit = this.solid.raycast(p.eye, s, 120);
      this.sunny = hit ? 0 : 1;
    }
    shared.uSunny.value = damp(shared.uSunny.value, this.sunny, 7, dt);
    e.camera.updateMatrixWorld();
    hud.place(live ? m.markers() : [], e.camera);
  }
  private sunny = 1;
  /** Seconds until the last shot is forgotten. */
  private loud = 0;
  private uncaptured = 0;

  private locked: Enemy | null = null;
  private autoFiring = false;
  /**
   * Touch only. Over a machine the view turns slower, so the thumb can stop on it. The view also follows the machine
   * a little, but never by itself: only while the thumb turns or fires, never against the thumb, and not once the
   * crosshair is on the body. It stays with one machine instead of jumping between two.
   */
  private assist(dt: number) {
    const p = this.player, f = p.forward(), d = new THREE.Vector3();
    const off = (e: Enemy) => Math.acos(clamp(d.copy(e.aimPoint()).sub(p.eye).normalize().dot(f), -1, 1));
    const fits = (e: Enemy, cone: number) => e.alive && e.pos.distanceTo(p.pos) < 45 && off(e) < cone && this.solid.clear(p.eye, e.aimPoint());
    if (this.locked && !(this.mission.enemies.includes(this.locked) && fits(this.locked, 0.2))) this.locked = null;
    if (!this.locked) {
      let near = 0.13;
      for (const e of this.mission.enemies) { const k = e.alive ? off(e) : 9; if (k < near && fits(e, 0.13)) { near = k; this.locked = e; } }
    }
    const e = this.locked;
    this.input.friction = damp(this.input.friction, e ? 0.55 : 1, 12, dt);
    if (!e) return;
    const angle = off(e), body = Math.atan(0.3 / Math.max(1, e.pos.distanceTo(p.pos))), turn = this.input.turning;
    if (angle < body || (!turn && !this.autoFiring && !this.input.held.has('fire'))) return;
    d.copy(e.aimPoint()).sub(p.eye).normalize();
    const yaw = wrapAngle(Math.atan2(-d.x, -d.z) - p.yaw), pitch = Math.asin(clamp(d.y, -1, 1)) - p.pitch;
    // The thumb pulls away: it wins.
    if (turn && -turn.x * yaw - turn.y * pitch < 0) return;
    const k = Math.min(1 - Math.exp(-4 * dt), (0.9 * dt) / angle);
    p.yaw += yaw * k; p.pitch += pitch * k;
  }
}
