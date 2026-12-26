import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { Crawler } from '../enemies/crawler';
import { Drone } from '../enemies/drone';
import type { Enemy } from '../enemies/enemy';
import { Guard } from '../enemies/guard';
import { Keeper } from '../enemies/keeper';
import { Scout } from '../enemies/scout';
import { Stalker } from '../enemies/stalker';
import { Turret } from '../enemies/turret';
import { buildRig, sheetMaterial } from '../render/models';
import type { WeaponName } from '../player/weapon';
import { GREEN, moving, surface, type Surface } from '../render/look';
import type { Marker } from '../ui/hud';
import { PLACES3, type Quarter } from '../world/quarter';
import type { Game } from './game';
import { LightPath } from './lightPath';
import { Mission, Terminal, type Checkpoint, type Use } from './mission';
import { LINES3, LOGS3 } from './story';

type Stage = 'street' | 'relays' | 'grove' | 'keeper' | 'finish' | 'over';
const FOUR: WeaponName[] = ['pistol', 'rifle', 'cannon', 'rail'], ALL: WeaponName[] = [...FOUR, 'bow'];
export const CHECKPOINTS3: Checkpoint<Stage>[] = [
  { name: 'The quiet street', x: 0.5, z: 8, yaw: 0, stage: 'street', weapons: FOUR },
  { name: 'The clearing', x: 0, z: -46, yaw: 0, stage: 'relays', weapons: ALL },
  { name: 'The north gate', x: 0, z: -98.6, yaw: 0, stage: 'grove', weapons: ALL },
  { name: 'The Groundskeeper', x: 0, z: -114, yaw: 0, stage: 'keeper', weapons: ALL },
  { name: 'After the Groundskeeper', x: 0, z: -148, yaw: 0, stage: 'finish', weapons: ALL },
];
const NAMES = ['Pool', 'Glasshouse', 'Station'];
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export class GreenShadow extends Mission {
  readonly number = 3;
  readonly checkpoints = CHECKPOINTS3;
  override stage: Stage = 'street';
  private relays: Terminal[]; private lamps: Surface[] = [];
  private emitter = new Terminal(PLACES3.emitter.x, 0.4, PLACES3.emitter.z + 2.4);
  private rings: THREE.Mesh[] = []; private core: Surface; private awake = 0;
  /** Relays that already work; kept over a death and in the save. */
  private found = new Set<number>();
  private light = new LightPath(PLACES3.light, [2, 1, 3]); private mirrors: THREE.Group[] = []; private beams: THREE.Mesh[] = [];
  private holding = -1; private held = 0; private wave = 0; private atMirrors = false;
  boss: Keeper | null = null; private reached = 1; private left = Infinity;

  constructor(g: Game, private q: Quarter) {
    super(g);
    const solid = q.level.solid, metal = moving(surface({ color: 0x59636a, roughness: 0.45, metalness: 0.6 })), glass = moving(surface({ color: 0xcfe6dc, roughness: 0.05, metalness: 0.9 }));
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = this.props) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
    this.relays = PLACES3.relays.map((r, i) => {
      const t = new Terminal(r.x, r.y, r.z, i === 1 ? 0 : Math.PI); this.props.add(t.root); solid.add(r.x, r.y + 0.9, r.z, 1, 1.8, 1);
      const m = moving(surface({ color: 0x0a0a0a, emissive: GREEN, emissiveIntensity: 0.2 })); this.lamps.push(m);
      const z = r.z + (i === 1 ? 0.7 : -0.7);
const box = buildRig('relay', moving(sheetMaterial('relay', { roughness: 0.55, metalness: 0.2, emissiveIntensity: 2 }))).root;
      box.position.set(r.x + 1.9, r.y + 0.72, r.z + (i === 1 ? 0.4 : -0.4)); box.rotation.y = i === 1 ? Math.PI - 0.5 : -0.5; this.props.add(box); solid.add(r.x + 1.9, r.y + 0.7, r.z, 1.5, 1.4, 1.6);
      add(new THREE.CylinderGeometry(0.03, 0.045, 2.6, 10), metal, r.x, r.y + 1.3, z); add(new THREE.SphereGeometry(0.13, 18, 12), m, r.x, r.y + 2.65, z);
      return t;
    });
    this.props.add(this.emitter.root); solid.add(PLACES3.emitter.x, 1.3, PLACES3.emitter.z + 2.4, 1.1, 1.8, 0.9);
    // Emitter rings and core float round the mast.
    this.core = moving(surface({ color: 0x07120b, emissive: GREEN, emissiveIntensity: 0.4 }));
    add(new THREE.IcosahedronGeometry(0.8, 1), this.core, 0, 21.7, -159);
    for (const [y, q] of [[18.4, 5.6], [21.7, 6], [25, 5.6]]) { const o = add(new THREE.TorusGeometry(q, 0.035, 8, 70).rotateX(Math.PI / 2), this.core, 0, y, -159); this.rings.push(o); for (let k = 0; k < 5; k++) { const n = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), this.core); n.position.set(Math.cos(k * 1.2566) * q, 0, Math.sin(k * 1.2566) * q); o.add(n); } }

    // Light path: lamp, three mirrors on posts, one bar of light per leg.
    const [lamp, ...rest] = PLACES3.light, beam = new THREE.MeshBasicMaterial({ color: GREEN.clone().multiplyScalar(1.7), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    add(new THREE.CylinderGeometry(0.2, 0.3, 1.5, 14), metal, lamp.x, 0.75, lamp.z); add(new THREE.CylinderGeometry(0.22, 0.16, 0.5, 18).rotateZ(Math.PI / 2), this.lamps[1], lamp.x, 1.62, lamp.z); solid.add(lamp.x, 0.9, lamp.z, 0.6, 1.8, 0.6);
    for (const m of rest.slice(0, -1)) {
      add(new THREE.CylinderGeometry(0.09, 0.2, 1.3, 14), metal, m.x, 0.65, m.z); solid.add(m.x, 0.9, m.z, 0.5, 1.8, 0.5);
      const o = new THREE.Group(); o.position.set(m.x, 1.62, m.z); this.props.add(o); this.mirrors.push(o);
      add(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 30).rotateX(Math.PI / 2), glass, 0, 0, -0.03, o); add(new THREE.TorusGeometry(0.42, 0.03, 8, 30), metal, 0, 0, -0.03, o);
    }
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5), beam); b.frustumCulled = false; this.props.add(b); this.beams.push(b); }
  }

  // ---- setting up ----------------------------------------------------------------------------------

  start(index: number) {
    const cp = CHECKPOINTS3[index], g = this.g;
    this.clear();
    g.player.place(cp.x, cp.z, cp.yaw); g.player.suit.reset(); g.player.suit.online = true; g.weapon.reset(cp.weapons);
    if (index === 0) this.found.clear(); else for (const r of g.progress.current?.extra ?? []) this.found.add(r);
    if (index > 1) this.found = new Set([0, 1, 2]);
    if (index < 3 || !g.stats.deaths) { this.reached = 1; this.left = Infinity; }
    this.light = new LightPath(PLACES3.light, [2, 1, 3]); if (this.found.has(1)) this.light.solve();
    this.holding = -1; this.held = 0; this.atMirrors = false; this.awake = 0; this.boss = null;
    this.q.gate.set(index === 2 || index === 4, true); g.nav.rebuild();
    this.buildUses(index); this.populate(index); this.aimMirrors(true);
    this.enter(cp.stage);
  }
  override clear() { super.clear(); this.boss = null; }

  private populate(i: number) {
    const a = this.arena, S = (e: Enemy) => this.spawn(e);
    if (i === 0) {
      S(new Guard(a, 0, -20, [{ x: 1, z: -17 }, { x: 0.6, z: -34 }], Math.PI)); S(new Scout(a, 5, -35, [{ x: 0, z: -37 }, { x: -11, z: -28.4 }, { x: 0, z: -24 }], Math.PI));
      S(new Drone(a, -4, 4.6, -40, [{ x: -8, z: -40 }, { x: 8, z: -30 }], 7));
    }
    if (i <= 1) {
      const f = this.found;
      S(new Guard(a, -18, -70, [{ x: -20, z: -70 }, { x: -6, z: -58 }, { x: 12, z: -52 }], 0)); S(new Crawler(a, 16, -78, [{ x: 24, z: -78 }, { x: 5, z: -66 }]));
      if (!f.has(0)) { S(new Stalker(a, 24, -90, [{ x: 24, z: -88 }, { x: 14, z: -96 }, { x: 20, z: -78 }], Math.PI)); S(new Drone(a, 10, 4.4, -96, [{ x: 10, z: -96 }, { x: 28, z: -90 }], 7)); }
      if (!f.has(1)) { S(new Stalker(a, -58, -70, [{ x: -58, z: -69 }, { x: -72, z: -78 }, { x: -52, z: -84 }], -Math.PI / 2)); S(new Guard(a, -68, -61.6, [{ x: -72, z: -61.6 }, { x: -58, z: -61.6 }], -Math.PI / 2)); S(new Crawler(a, -54, -77.4, [{ x: -58.6, z: -78 }, { x: -44, z: -77.4 }])); }
      if (!f.has(2)) { S(new Turret(a, 72, -68.6, Math.PI / 2, 0.8)); S(new Guard(a, 58, -69, [{ x: 50, z: -69.6 }, { x: 66, z: -69.6 }], Math.PI / 2)); S(new Scout(a, 48, -80, [{ x: 44, z: -78 }, { x: 44, z: -60 }], 0)); }
    }
    if (i === 2) this.guardGrove();
  }
  private guardGrove() { for (const s of [-1, 1]) this.spawn(new Stalker(this.arena, s * 16, -120, [{ x: s * 16, z: -120 }, { x: s * 6, z: -134 }], Math.PI)); this.spawn(new Guard(this.arena, 0, -138, [{ x: -8, z: -138 }, { x: 8, z: -138 }], Math.PI)); }

  private buildUses(i: number) {
    const g = this.g, U = (u: Use) => this.uses.push(u);
    if (i === 0) this.pickup('bow', PLACES3.bow);
    PLACES3.relays.forEach((r, n) => U({ at: v(r.x, r.y + 1.3, r.z), reach: 2.8, label: n === 1 && !this.light.solved ? 'Switch on the relay' : 'Switch on the relay', scan: `${NAMES[n]} relay`, ready: () => this.stage === 'relays' && !this.found.has(n) && this.holding !== n && (n !== 1 || this.light.solved), use: () => this.switchOn(n) }));
    PLACES3.light.slice(1, -1).forEach((m, n) => U({ at: v(m.x, 1.5, m.z), reach: 2.6, label: 'Turn the mirror', scan: `Mirror ${n + 1}`, ready: () => !this.light.solved && this.stage === 'relays', use: () => {
      const done = this.light.turn(n); this.aimMirrors(); g.audio.mode(); this.once('glass', () => this.say(LINES3.light, 0.2));
      if (done) { g.audio.objective(); this.say(LINES3.lit, 0.3, true); g.hud.toast('The light reaches the relay'); this.pointOut(); }
    } }));
    U({ at: v(PLACES3.emitter.x, 1.7, PLACES3.emitter.z + 2.8), reach: 2.9, label: 'Wake the emitter', scan: 'Emitter console', ready: () => this.stage === 'finish', use: () => { this.enter('over'); this.surge = 1; g.win(); } });
    this.placeLogs(LOGS3, PLACES3.logs); this.placeSupplies(PLACES3.supplies);
  }
  protected override taken(name: WeaponName) { if (name === 'bow') { this.say(LINES3.bow, 0.3, true); if (this.stage === 'street') this.goal = v(0, 1.8, -46); } }

  // ---- story steps ---------------------------------------------------------------------------------

  private set(text: string, hint: string, goal: THREE.Vector3 | null) { this.g.hud.objective(text, hint); this.goal = goal; this.g.audio.objective(); }
  /** Marks the nearest thing that is still to be done. */
  private pointOut() {
    const p = this.g.player.pos, open = PLACES3.relays.map((r, i) => ({ r, i })).filter(({ i }) => !this.found.has(i)).sort((a, b) => Math.hypot(a.r.x - p.x, a.r.z - p.z) - Math.hypot(b.r.x - p.x, b.r.z - p.z))[0];
    if (!open) return;
    this.g.hud.objective(`Switch on the relays, ${this.found.size} of 3`, `Left: ${NAMES.filter((_, i) => !this.found.has(i)).join(', ').toLowerCase()}`);
    this.goal = v(open.r.x, open.r.y + 1.8, open.r.z);
  }

  private enter(stage: Stage) {
    this.stage = stage;
    switch (stage) {
      case 'street': this.set('Follow the green light', 'High grass hides you as long as you do not run', v(PLACES3.bow.x, 1.7, PLACES3.bow.z)); this.say(LINES3.street, 1); this.say(LINES3.grass, 9); break;
      case 'relays': this.pointOut(); this.g.audio.objective(); if (!this.found.size) { this.say(LINES3.rhea, 0.8); this.say(LINES3.relays, 1); } break;
      case 'grove': this.set('Go to the emitter', 'Through the gate in the north', v(0, 2.4, -120)); this.say(LINES3.grove, 0.8); break;
      case 'keeper': this.callKeeper(); break;
      case 'finish': this.set('Wake the emitter', 'The console stands at the foot of the mast', v(PLACES3.emitter.x, 2.2, PLACES3.emitter.z + 2.4)); this.say(LINES3.dead, 1.2, true); break;
      case 'over': this.g.hud.objective(''); this.goal = null; break;
    }
  }

  private switchOn(n: number) {
    const g = this.g, r = PLACES3.relays[n];
    g.audio.boot(); this.holding = n; this.held = 0; this.wave = 0;
    if (n === 0) { this.say(LINES3.noise, 0.2, true); this.spawns.push({ at: this.clock + 1.5, make: () => { for (const [x, z] of [[29, -80], [6, -97]]) this.spawn(new Stalker(this.arena, x, z)).alarm(false); } }); }
    if (n === 2) this.say(LINES3.station, 0.2, true);
    this.goal = v(r.x, r.y + 1.9, r.z);
  }
  private finishRelay(n: number) {
    const g = this.g;
    this.holding = -1; this.found.add(n); g.audio.objective(); g.hud.toast(`${NAMES[n]} relay is working`);
    if (this.found.size === 3) {
      this.say(LINES3.three, 0.2, true); this.q.gate.set(true); g.audio.door(v(0, 2, -102)); this.guardGrove(); this.enter('grove'); g.checkpoint(2, [0, 1, 2]);
    } else { this.say(this.found.size === 1 ? LINES3.one : LINES3.two, 0.2, true); this.pointOut(); g.checkpoint(1, [...this.found]); }
  }
  private hold(dt: number) {
    const n = this.holding, g = this.g;
    if (n < 0) return;
    const r = PLACES3.relays[n], time = n === 2 ? 26 : n === 0 ? 7 : 2.5, near = Math.hypot(g.player.pos.x - r.x, g.player.pos.z - r.z) < (n === 2 ? 14 : 8);
    this.held = clamp(this.held + (near ? dt : -dt * 1.4) / time, 0, 1);
    this.relays[n].draw(['PARK RELAY', near ? 'FINDING SIGNAL' : 'SIGNAL LOST'], this.held, near ? '#b9ffd0' : '#ffb36b');
    g.hud.objective(`Finding the signal, ${Math.round(this.held * 100)}%`, near ? (n === 2 ? 'Stay on the platform' : 'Stay near the relay') : 'Go back to the relay');
    if (n === 2 && this.wave < 3 && this.held > [0.06, 0.36, 0.66][this.wave]) {
      const w = this.wave++, a = this.arena;
      for (const e of w === 0 ? [new Drone(a, 46, 5, -56, [], 8), new Drone(a, 74, 5, -58, [], 8)] : w === 1 ? [new Scout(a, 44, -56), new Scout(a, 74, -60)] : [new Stalker(a, 44, -70), new Drone(a, 60, 6, -56, [], 8)]) this.spawn(e).alarm(false);
    }
    if (this.held >= 1) this.finishRelay(n); else if (this.held <= 0 && !near) { this.holding = -1; this.pointOut(); }
  }

  private aimMirrors(now = false) {
    this.mirrors.forEach((m, i) => { m.userData.to = [0, -Math.PI / 2, Math.PI, Math.PI / 2][this.light.turns[i]]; if (now) m.rotation.y = m.userData.to; });
    const pts = this.light.points();
    this.beams.forEach((b, i) => {
      const p = pts[i], q = pts[i + 1]; b.visible = !!q; if (!q) return;
      b.position.set(p.x, 1.62, p.z); b.lookAt(q.x, 1.62, q.z); b.scale.set(1, 1, Math.hypot(q.x - p.x, q.z - p.z));
    });
  }

  private callKeeper() {
    const g = this.g;
    this.stage = 'keeper'; this.set('Stop the Groundskeeper', 'Make it charge into a pillar, then shoot', null); this.say(LINES3.keeper, 0.4, true);
    this.q.gate.set(false, true); for (const e of [...this.enemies]) if (e.alive) e.remove(); this.enemies.length = 0; this.spawns = [];
    if (g.player.pos.z > -112) g.player.place(0, -114, g.player.yaw);
    g.nav.rebuild(); g.audio.boom(); g.player.shake(2, 1);
    const b = this.boss = this.spawn(new Keeper(this.arena, 0, -148, Math.PI));
    b.resume(this.reached, Math.min(b.maxHealth, this.left));
    b.onOpen = () => { this.once('open', () => this.say(LINES3.open, 0, true)); g.hud.objective('Stop the Groundskeeper', 'It is stuck, shoot the eye'); };
    b.onWind = () => g.hud.objective('Stop the Groundskeeper', 'It charges! Pillar behind you, then jump aside');
    b.onCrash = () => g.player.shake(1.6, 0.5);
    b.onPhase = (n) => { this.reached = n; this.say(LINES3.calls, 0, true); for (let i = 0; i < n - 1; i++) this.spawns.push({ at: this.clock + 1.5 + i * 2, make: () => { this.spawn(new Stalker(this.arena, i ? 24 : -24, -150)).alarm(false); } }); };
    b.onDeath = () => { this.kills++; g.audio.boom(); g.player.shake(2.4, 1); this.spawns = []; for (const e of this.enemies) if (e.alive && e !== b) e.damage(999, null, g.player.pos); this.q.gate.set(true); this.enter('finish'); g.checkpoint(4); };
  }

  // ---- every frame ---------------------------------------------------------------------------------

  override markers(): Marker[] {
    const list = super.markers(), p = this.g.player.pos;
    if (this.stage === 'relays' && !this.light.solved && p.x < -37) for (const m of PLACES3.light.slice(1, -1)) list.push({ at: v(m.x, 2.4, m.z), text: '', kind: 'goal' });
    return list;
  }

  override update(dt: number) {
    super.update(dt);
    const g = this.g, p = g.player.pos;
    if (this.q.gate.update(dt)) g.nav.rebuild();
    if (this.stage === 'street' && p.z < -44) { this.enter('relays'); g.checkpoint(1, []); }
    if (this.stage === 'grove' && p.z < -114) { g.checkpoint(3, [0, 1, 2]); this.enter('keeper'); }
    this.hold(dt);
    if (this.stage === 'relays' && p.x < -40) this.once('glass', () => { if (!this.light.solved) this.say(LINES3.light, 0.3); });
    // Beside the mirrors the goal panel says what to do with them.
    const atMirrors = this.stage === 'relays' && !this.light.solved && this.holding < 0 && p.x < -37;
    if (atMirrors !== this.atMirrors) {
      this.atMirrors = atMirrors;
      if (atMirrors) g.hud.objective(`Switch on the relays, ${this.found.size} of 3`, 'Turn the three mirrors until the light reaches the relay');
      else if (this.stage === 'relays' && this.holding < 0) this.pointOut();
    }
    if (this.enemies.some((e) => e instanceof Stalker && e.mood === 'attack')) this.once('stalker', () => this.say(LINES3.stalker, 0, true));
    this.relays.forEach((t, i) => {
      const on = this.found.has(i); this.lamps[i].emissiveIntensity = damp(this.lamps[i].emissiveIntensity, on || i === 1 ? 3 : 0.3 + 0.3 * Math.sin(this.clock * 3), 4, dt);
      if (this.holding !== i) t.draw(on ? ['PARK RELAY', 'CONNECTED'] : ['PARK RELAY', i === 1 && !this.light.solved ? 'NO LIGHT' : 'STANDBY'], on ? 1 : -1, on ? '#b9ffd0' : '#ffd08a');
    });
    for (const m of this.mirrors) { const d = Math.atan2(Math.sin(m.userData.to - m.rotation.y), Math.cos(m.userData.to - m.rotation.y)); m.rotation.y += d * Math.min(1, dt * 8); }
    this.awake = damp(this.awake, this.stage === 'finish' || this.stage === 'over' ? 1 : 0.25, 0.8, dt);
    this.rings.forEach((r, i) => { r.rotation.y += dt * (0.3 + this.awake * 1.4) * (i % 2 ? -1 : 1); }); this.core.emissiveIntensity = 0.6 + this.awake * 4;
    this.emitter.draw(this.stage === 'finish' || this.stage === 'over' ? ['EMITTER 2', 'READY'] : ['EMITTER 2', this.stage === 'keeper' ? 'LOCKED BY MACHINE' : 'WAITING'], this.stage === 'finish' ? 1 : -1, '#b9ffd0');
    if (this.boss?.alive) this.left = this.boss.health;
    g.hud.boss(this.boss?.alive ? this.boss.name : null, this.boss ? this.boss.health / this.boss.maxHealth : 0);
  }
  /** For the automatic test player: the mirror that needs a turn. */
  get wrongMirror() { return this.light.wrong; }
  override get tension() { return this.stage === 'keeper' ? 1 : super.tension; }
}
