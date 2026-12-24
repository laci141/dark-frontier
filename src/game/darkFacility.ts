import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { Custodian } from '../enemies/custodian';
import { Drone } from '../enemies/drone';
import type { Enemy } from '../enemies/enemy';
import { Guard } from '../enemies/guard';
import { Mite } from '../enemies/mite';
import { Scout } from '../enemies/scout';
import { Turret } from '../enemies/turret';
import { Welder } from '../enemies/welder';
import { texture } from '../render/assets';
import { buildRig, sheetMaterial } from '../render/models';
import type { WeaponName } from '../player/weapon';
import { CYAN, GREEN, ORANGE, VIOLET, moving, surface, type Surface } from '../render/look';
import type { Marker } from '../ui/hud';
import { PLACES4, type Facility } from '../world/facility';
import type { Game } from './game';
import { Mission, Terminal, type Checkpoint, type Use } from './mission';
import { Sequence } from './sequence';
import { LINES4, LOGS4 } from './story';

type Stage = 'platform' | 'signals' | 'lift' | 'ride' | 'rods' | 'reactor' | 'custodian' | 'finish' | 'over';
const ALL: WeaponName[] = ['pistol', 'rifle', 'cannon', 'rail', 'bow'];
export const CHECKPOINTS4: Checkpoint<Stage>[] = [
  { name: 'Lower platform', x: -6, z: 8, y: 0.42, yaw: 0, stage: 'platform', weapons: ALL },
  { name: 'Security hall', x: 6, z: -104.6, yaw: 0, stage: 'signals', weapons: ALL },
  { name: 'Level minus 9', x: 0, z: -163.6, yaw: 0, stage: 'rods', weapons: ALL },
  { name: 'The reactor', x: 0, z: -224, yaw: 0, stage: 'custodian', weapons: ALL },
  { name: 'After the Custodian', x: 0, z: -272, yaw: 0, stage: 'finish', weapons: ALL },
];
const COLOURS = [CYAN, GREEN, ORANGE, VIOLET], RODS = ['Nest', 'Workshop'], RIDE = 30;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export class DarkFacility extends Mission {
  readonly number = 4;
  readonly checkpoints = CHECKPOINTS4;
  override stage: Stage = 'platform';
  private lock!: Sequence; private panels: Surface[] = []; private mast: Surface[] = []; private show = 0; private flash = [0, 0, 0, 0];
  private strips = new THREE.Group(); private ride = 0; private wave = 0;
  private jets: Array<{ z: number; mesh: THREE.Mesh; phase: number }> = []; private jetWait = 0;
  /** Control rods already picked up; kept over a death and in the save. */
  private found = new Set<number>();
  /** Machines around the rods that are already beaten, by their place in `guardDeep`; they stay down after a death and in the save. */
  private beaten = new Set<number>(); private rodMeshes: THREE.Object3D[] = []; private sockets: Surface[] = [];
  private plasma: THREE.Mesh[] = []; private console = new Terminal(PLACES4.console.x, 0, PLACES4.console.z); private button = new Terminal(PLACES4.button.x, 0, PLACES4.button.z, -Math.PI / 2);
  private vents: Array<{ lamp: Surface; wait: number; blow: number }> = [];
  boss: Custodian | null = null; private reached = 1; private left = Infinity;

  constructor(g: Game, private f: Facility) {
    super(g);
    const solid = f.level.solid, metal = moving(surface({ color: 0x4d555b, roughness: 0.45, metalness: 0.6 })), black = moving(surface({ color: 0x1b1d22, roughness: 0.4, metalness: 0.4 }));
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = this.props) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
    const lamp = (c: THREE.Color, k = 0.4) => moving(surface({ color: 0x0a0a0a, emissive: c, emissiveIntensity: k }));

    // Signal lock: a mast with four lamps and one panel for each colour.
    add(new THREE.CylinderGeometry(0.16, 0.24, 3.4, 16), metal, PLACES4.mast.x, 2.3, PLACES4.mast.z); solid.add(PLACES4.mast.x, 1.5, PLACES4.mast.z, 3.2, 3, 3.2);
    COLOURS.forEach((c, i) => {
      const m = lamp(c); this.mast.push(m);
      for (const a of [0, Math.PI / 2]) { const o = add(new THREE.BoxGeometry(1.5, 0.52, 0.5), m, PLACES4.mast.x, 1.3 + i * 0.74, PLACES4.mast.z); o.rotation.y = a; }
      const p = PLACES4.panels[i], n = lamp(c, 1); this.panels.push(n); const s = Math.sign(p.x);
      add(new THREE.BoxGeometry(0.7, 1.3, 1.1), black, p.x, 0.65, p.z); const t = add(new THREE.BoxGeometry(0.72, 0.06, 0.8), n, p.x - s * 0.03, 1.36, p.z); t.rotation.z = s * 0.35; solid.add(p.x, 0.7, p.z, 0.9, 1.4, 1.2);
    });

    // Lift: lights of the shaft that run upwards past the cage.
    this.props.add(this.strips, this.button.root); solid.add(PLACES4.button.x, 0.9, PLACES4.button.z, 0.9, 1.8, 0.9);
    const bar = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.2, 2.4), fog: true });
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 14), bar); o.position.set(s * 8.8, i * 3, -157.2); this.strips.add(o); }

    // Steam jets across the corridor.
    const steam = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: g.time },
      vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vN, vV; uniform float uTime; float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.2))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){
          // Thin at the rim, torn into wisps, streaming in from both walls to the middle.
          float rim = pow(abs(dot(normalize(vN), normalize(vV))), 2.2), side = abs(vUv.y - .5) * 2.;
          float k = n(vec2(vUv.x * 6., side * 5. + uTime * 9.)) * .55 + n(vec2(vUv.x * 13., side * 11. + uTime * 17.)) * .45;
          gl_FragColor = vec4(vec3(.42, .45, .52), smoothstep(.25, .85, k) * rim * mix(.3, .75, side));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    PLACES4.jets.forEach((z, i) => { const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 6.8, 22, 1, true).rotateZ(Math.PI / 2), steam); mesh.position.set(0, 1.1, z); mesh.visible = false; this.props.add(mesh); this.jets.push({ z, mesh, phase: i * 1.35 }); });

    // Socket for the two rods beside the blast door.
    const q = PLACES4.socket; add(new THREE.BoxGeometry(0.9, 1.1, 1.6), black, q.x, 0.55, q.z); solid.add(q.x, 0.6, q.z, 1, 1.2, 1.7);
    for (const e of [-0.4, 0.4]) { const m = lamp(ORANGE, 1.4); this.sockets.push(m); add(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 22), m, q.x, 1.13, q.z + e); }

    // Reactor core: plasma in a cylinder, rings that turn round it.
    const { x, z } = PLACES4.core, glow = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: g.time, uHeat: { value: 0.6 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vN, vV; uniform float uTime, uHeat; float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.2))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){ float f = abs(dot(normalize(vN), normalize(vV))); vec2 p = vec2(vUv.x * 16., vUv.y * 8. - uTime * .9); float a = abs(n(p + n(p * 1.7 + uTime * .4) * 2.4) - .5); float bolt = smoothstep(.09, .0, a);
        gl_FragColor = vec4((vec3(.3, .14, .95) * (.5 + .8 * pow(f, 2.)) + vec3(.8, .66, 1.) * bolt * 1.5) * uHeat, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    for (const r of [2.3, 1.3]) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 8.4, 36, 1, true), glow); o.position.set(x, 6.7, z); this.props.add(o); this.plasma.push(o); }
    // Caps from the photo, laid round their own outline: height and half width in pixels.
    const H = 1210, tall = 13.4 / H, wide = tall * 1.32, half = 229, outline = [[1200, 226], [1006, 226], [985, 192], [912, 180], [905, 172], [240, 172], [232, 194], [172, 210], [104, 210], [66, 176], [22, 120], [0, 116]];
    const shellGeo = new THREE.LatheGeometry(outline.map(([y, r]) => new THREE.Vector2(r * wide, (H - y) * tall)), 40), sp = shellGeo.attributes.position, su = shellGeo.attributes.uv;
    for (let k = 0; k < sp.count; k++) su.setXY(k, 0.5 + sp.getX(k) / wide / (half * 2), sp.getY(k) / 13.4);
    add(shellGeo, moving(surface({ map: texture('core'), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.4 })), x, 0, z);
    const iron = moving(surface({ color: 0x23252b, roughness: 0.42, metalness: 0.6 })), cage = 172 * wide;
    for (const row of [397, 573, 747]) { add(new THREE.CylinderGeometry(cage + 0.12, cage + 0.12, 0.42, 40, 1, true), iron, x, (H - row) * tall, z); for (const e of [-0.22, 0.22]) add(new THREE.TorusGeometry(cage + 0.1, 0.06, 8, 44).rotateX(Math.PI / 2), iron, x, (H - row) * tall + e, z); }
    for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283 + 0.39, o = add(new THREE.BoxGeometry(0.2, 7.7, 0.26), iron, x + Math.sin(a) * (cage + 0.16), 7.05, z + Math.cos(a) * (cage + 0.16)); o.rotation.y = a; }
    // Coolant vents.
    for (const p of PLACES4.vents) {
      const m = lamp(GREEN, 2.6); solid.add(p.x, 0.6, p.z, 1.3, 1.2, 1.3);
      // The hand wheel points away from the core, to where the player stands.
      const o = buildRig('valve', moving(sheetMaterial('valve', { roughness: 0.55, metalness: 0.35, emissiveIntensity: 0 }))).root; o.position.set(p.x, 0.7, p.z); o.rotation.y = Math.atan2(-(p.x - x), -(p.z - z)); this.props.add(o);
      add(new THREE.TorusGeometry(0.82, 0.05, 8, 34).rotateX(Math.PI / 2), m, p.x, 0.07, p.z); this.vents.push({ lamp: m, wait: 0, blow: 0 });
    }
    this.props.add(this.console.root); solid.add(PLACES4.console.x, 0.9, PLACES4.console.z, 1.1, 1.8, 0.9);
  }

  // ---- setting up ----------------------------------------------------------------------------------

  start(index: number) {
    const cp = CHECKPOINTS4[index], g = this.g, d = this.f.doors;
    this.clear();
    g.player.place(cp.x, cp.z, cp.yaw, cp.y ?? 0); g.player.suit.reset(); g.player.suit.online = true; g.player.lamp = true; g.weapon.reset(cp.weapons);
    // The save holds rods as 0 and 1, beaten machines from RODS.length on. A death adds what was beaten since then.
    const saved = index === 2 ? g.progress.current?.extra ?? [] : [];
    this.found = new Set(index > 2 ? [0, 1] : saved.filter((n) => n < RODS.length));
    this.beaten = new Set([...(index === 2 && g.stats.deaths ? this.beaten : []), ...saved.filter((n) => n >= RODS.length).map((n) => n - RODS.length)]);
    if (index < 3 || !g.stats.deaths) { this.reached = 1; this.left = Infinity; }
    this.lock = new Sequence(4, [2, 3, 4], () => Math.floor(Math.random() * 4)); this.show = -1; this.flash.fill(0);
    this.ride = 0; this.wave = 0; this.boss = null; for (const k of this.vents) k.wait = k.blow = 0;
    for (const o of Object.values(d)) o.set(false, true);
    d.security.set(index < 2, true); d.liftOut.set(index === 2, true); d.west.set(index === 2, true); d.east.set(index === 2, true); d.blast.set(index === 4, true);
    g.nav.rebuild(); this.buildUses(index); this.populate(index); this.enter(cp.stage);
  }
  override clear() { super.clear(); this.boss = null; this.rodMeshes = []; }

  /** One of a swarm around a point; `part` from 0 to 1 is its place on the circle. */
  private mite(part: number, x: number, z: number, r: number) { const a = part * 6.283 + Math.random(); return this.spawn(new Mite(this.arena, x + Math.sin(a) * r, z + Math.cos(a) * r, [{ x: x + 2, z }, { x: x - 2, z: z - 2 }, { x, z: z + 2 }])); }
  private mites(n: number, x: number, z: number, r = 2, awake = false) { for (let i = 0; i < n; i++) { const m = this.mite(i / n, x, z, r); if (awake) m.alarm(false); } }
  private populate(i: number) {
    const a = this.arena, S = (e: Enemy) => this.spawn(e);
    if (i === 0) { S(new Drone(a, -8, 4.4, -28, [{ x: -8, z: -30 }, { x: -9, z: -16 }], 5.6)); this.mites(3, 6, -62); this.mites(4, 6, -84); S(new Scout(a, 7, -99, [{ x: 7, z: -101 }, { x: 5, z: -90 }], Math.PI)); }
    if (i <= 1) { S(new Guard(a, 0, -121, [{ x: 0, z: -121 }, { x: 0, z: -113 }, { x: -8, z: -113 }], Math.PI)); S(new Guard(a, 9, -142, [{ x: 9, z: -143 }, { x: -9, z: -143 }], Math.PI / 2)); S(new Turret(a, -15.6, -128, -Math.PI / 2, 0.9)); }
    if (i === 2) this.guardDeep();
  }
  /** Rods and beaten machines as one list for the save. */
  private get done() { return [...this.found, ...[...this.beaten].map((n) => n + RODS.length)]; }
  /** Every machine has a fixed number, so that a beaten one can stay away; the save has room for numbers up to 18. */
  private guardDeep() {
    const a = this.arena;
    const post = (n: number, make: () => Enemy) => { if (this.beaten.has(n)) return; const e = make(); e.onDeath = () => { this.kills++; this.beaten.add(n); }; };
    const nest = (first: number, count: number, x: number, z: number) => { for (let i = 0; i < count; i++) post(first + i, () => this.mite(i / count, x, z, 2)); };
    if (!this.found.has(0)) { nest(0, 4, -16, -200); nest(4, 4, -28, -204); nest(8, 3, -28, -195); }
    if (!this.found.has(1)) {
      post(11, () => this.spawn(new Welder(a, 24, -200, [{ x: 24, z: -196 }, { x: 24, z: -204 }], Math.PI / 2)));
      post(12, () => this.spawn(new Drone(a, 14, 3.8, -200, [{ x: 12, z: -200 }, { x: 28, z: -194 }], 4.6)));
      post(13, () => this.spawn(new Guard(a, 29, -206, [{ x: 29.4, z: -206 }, { x: 17, z: -204.4 }], Math.PI / 2)));
    }
    post(14, () => this.spawn(new Guard(a, 0, -214, [{ x: 0, z: -218 }, { x: 0, z: -205 }], Math.PI)));
  }

  private buildUses(i: number) {
    const g = this.g, U = (u: Use) => this.uses.push(u);
    PLACES4.panels.forEach((p, n) => U({ at: v(p.x, 1.3, p.z), reach: 2.6, label: 'Press the panel', scan: `Signal panel ${n + 1}`, ready: () => this.stage === 'signals' && this.show < 0 && !this.lock.solved, use: () => this.press(n) }));
    U({ at: v(PLACES4.button.x, 1.4, PLACES4.button.z), reach: 2.7, label: 'Start the lift', scan: 'Lift control', ready: () => this.stage === 'lift', use: () => this.startRide() });
    if (i < 3) PLACES4.rods.forEach((r, n) => {
      if (this.found.has(n)) return;
      const o = new THREE.Group(), glow = moving(surface({ color: 0x1b1030, emissive: VIOLET, emissiveIntensity: 3, roughness: 0.3 })), cap = moving(surface({ color: 0x9aa0a8, roughness: 0.35, metalness: 0.7 }));
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1, 18), glow); o.add(rod); for (const e of [-0.5, 0.5]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 18), cap); c.position.y = e; o.add(c); }
      o.position.set(r.x, 1.3, r.z); this.props.add(o); this.rodMeshes.push(o); this.spinning.push({ o, y: 1.3 });
      const u: Use = { at: v(r.x, 1.3, r.z), reach: 2.6, label: 'Take the control rod', scan: `Control rod, ${RODS[n].toLowerCase()}`, object: o, ready: () => this.stage === 'rods', use: () => {
        this.drop(u); this.found.add(n); g.audio.recharge(true); g.hud.toast(`Control rod from the ${RODS[n].toLowerCase()}`);
        if (n === 0) this.mites(3, -22, -200, 5, true);
        this.say(this.found.size === 1 ? LINES4.rod1 : LINES4.rod2, 0.2, true); g.checkpoint(2, this.done); this.rodText();
      } };
      U(u);
    });
    U({ at: v(PLACES4.socket.x, 1.2, PLACES4.socket.z), reach: 2.7, label: 'Insert the control rods', scan: 'Rod socket', ready: () => this.stage === 'rods' && this.found.size === 2, use: () => { g.audio.boot(); this.f.doors.blast.set(true); g.audio.door(v(0, 2, -228)); this.enter('reactor'); } });
    PLACES4.vents.forEach((p, n) => U({ at: v(p.x, 1, p.z), reach: 2.7, label: 'Open the coolant vent', scan: `Coolant vent ${n + 1}`, ready: () => this.stage === 'custodian' && this.vents[n].wait <= 0 && !!this.boss && !this.boss.frozen, use: () => this.vent(n) }));
    U({ at: v(PLACES4.console.x, 1.4, PLACES4.console.z), reach: 2.9, label: 'Talk to the control room', scan: 'Reactor console', ready: () => this.stage === 'finish', use: () => { this.enter('over'); this.surge = 1; g.win(); } });
    this.placeLogs(LOGS4, PLACES4.logs); this.placeSupplies(PLACES4.supplies);
  }

  // ---- story steps ---------------------------------------------------------------------------------

  private set(text: string, hint: string, goal: THREE.Vector3 | null) { this.g.hud.objective(text, hint); this.goal = goal; this.g.audio.objective(); }
  private rodText() {
    const p = this.g.player.pos, open = PLACES4.rods.map((r, i) => ({ r, i })).filter(({ i }) => !this.found.has(i)).sort((a, b) => Math.hypot(a.r.x - p.x, a.r.z - p.z) - Math.hypot(b.r.x - p.x, b.r.z - p.z))[0];
    if (!open) { this.set('Insert the control rods', 'The socket is next to the blast door', v(PLACES4.socket.x, 1.8, PLACES4.socket.z)); return; }
    this.g.hud.objective(`Find the control rods, ${this.found.size} of 2`, `Left: ${RODS.filter((_, i) => !this.found.has(i)).join(', ').toLowerCase()}`); this.goal = v(open.r.x, 2, open.r.z);
  }

  private enter(stage: Stage) {
    this.stage = stage;
    const key = this.g.touchMode ? 'the lamp button' : this.g.key('lamp');
    switch (stage) {
      case 'platform': this.set('Follow the tunnel', `Suit lamp: ${key}`, v(6, 2, -106)); this.say(LINES4.platform, 1); this.say(LINES4.lamp, 8); break;
      case 'signals': this.set('Open the signal lock', 'Watch the mast, then press the panels in the same order', v(0, 4.6, -128)); this.say(LINES4.signals, 0.6); this.show = 0; break;
      case 'lift': this.set('Take the freight lift down', 'The control is inside the cage', v(PLACES4.button.x, 2.1, PLACES4.button.z)); this.say(LINES4.lift, 0.2, true); break;
      case 'rods': this.rodText(); this.g.audio.objective(); if (!this.found.size) { this.say(LINES4.okoye, 1); this.say(LINES4.rods, 1.4); } break;
      case 'reactor': this.set('Go to the reactor', 'Through the blast door', v(0, 2.4, -236)); this.say(LINES4.brandt, 0.4, true); break;
      case 'custodian': this.callCustodian(); break;
      case 'finish': this.set('Talk to the control room', 'The console is on the far side of the hall', v(PLACES4.console.x, 2, PLACES4.console.z)); this.say(LINES4.dead, 1.2, true); break;
      case 'over': this.g.hud.objective(''); this.goal = null; break;
      default: break;
    }
  }

  private press(n: number) {
    const g = this.g, r = this.lock.press(n);
    this.flash[n] = 1;
    if (r === 'wrong') { g.audio.refuse(); g.hud.toast('Wrong order'); this.show = 0; this.once('wrong', () => this.say(LINES4.wrong, 0, true)); return; }
    g.audio.beep();
    if (r === 'round') { g.audio.objective(); g.hud.toast(`Lock ${this.lock.round} of 3 is open`); this.show = 0; }
    if (r === 'solved') { g.audio.boot(); this.f.doors.liftIn.set(true); g.audio.door(v(0, 2, -148)); this.enter('lift'); }
  }
  /** Flashes the order on the mast; `show` counts seconds, below zero it is the player's turn. */
  private signals(dt: number) {
    if (this.stage === 'signals' && this.show >= 0) {
      if (Math.hypot(this.g.player.pos.x, this.g.player.pos.z + 128) < 21) this.show += dt;
      const step = Math.floor((this.show - 0.8) / 0.75), list = this.lock.shown, part = (this.show - 0.8) / 0.75 - step;
      if (step >= 0 && step < list.length && part < 0.6) { if (this.flash[list[step]] < 0.5) this.g.audio.beep(); this.flash[list[step]] = 1; }
      if (step >= list.length) this.show = -1;
    }
    for (let i = 0; i < 4; i++) {
      this.flash[i] = damp(this.flash[i], 0, 7, dt);
      const over = this.stage !== 'platform' && this.stage !== 'signals';
      this.mast[i].emissiveIntensity = over ? 1.6 : 0.12 + this.flash[i] * 7; this.panels[i].emissiveIntensity = over ? 0.4 : this.show >= 0 ? 0.25 : 1.3 + this.flash[i] * 5;
    }
  }

  private startRide() {
    const g = this.g; this.stage = 'ride'; this.ride = 0.01; this.wave = 0;
    this.f.doors.liftIn.set(false); g.audio.door(v(0, 2, -148)); g.audio.boom(); g.player.shake(1, 1); this.goal = null; this.say(LINES4.ride, 0.6, true);
    for (const e of [...this.enemies]) if (e.alive && e.pos.z > -149) e.remove();
  }
  private riding(dt: number) {
    if (this.stage !== 'ride') return;
    const g = this.g, k = (this.ride += dt) / RIDE, speed = Math.min(1, this.ride / 2, (RIDE - this.ride) / 2) * 7;
    for (const o of this.strips.children) { o.position.y += speed * dt; if (o.position.y > 12) o.position.y -= 15; }
    if (Math.random() < dt * 3) g.player.shake(0.12, 0.3);
    g.hud.objective(`Level minus ${Math.min(9, 1 + Math.floor(k * 8.99))}`, 'Hold out until the lift is down');
    const waves: Array<[number, () => void]> = [[5, () => this.mites(3, 0, -162, 2.4, true)], [12, () => { this.mites(3, -2.6, -162, 1.4, true); this.mites(2, 2.6, -152, 1, true); }], [19, () => { this.mites(3, 0, -162, 2.6, true); this.spawn(new Drone(this.arena, 0, 3.4, -162, [], 3.8)).alarm(false); }]];
    if (this.wave < waves.length && this.ride > waves[this.wave][0]) { waves[this.wave++][1](); g.audio.boom(); g.player.shake(0.8, 0.5); for (const x of [-3, 0, 3]) g.particles.puff(v(x, 4.6, -162), 4, 0.7, 0.3, -0.6); }
    if (this.ride < RIDE) return;
    const d = this.f.doors; d.liftOut.set(true); d.west.set(true); d.east.set(true); g.audio.door(v(0, 2, -166)); g.audio.boom(); g.player.shake(1.2, 0.6);
    this.guardDeep(); this.enter('rods'); g.checkpoint(2, []);
  }

  private steam(dt: number) {
    const g = this.g, p = g.player; this.jetWait -= dt;
    for (const j of this.jets) {
      const t = (this.clock + j.phase) % 4, on = t < 1.9; j.mesh.visible = on; j.mesh.scale.set(Math.min(1, t * 5), 0.8 + Math.sin(this.clock * 30) * 0.06, 1);
      if (!on && t > 3.4 && Math.random() < dt * 14 && Math.abs(p.pos.z - j.z) < 24) for (const s of [-1, 1]) g.particles.puff(v(s * 3.2, 1.1, j.z), 1, 0.3, 0.7, 0.4);
      if (on && Math.random() < dt * 22 && Math.abs(p.pos.z - j.z) < 20) g.particles.puff(v((Math.random() - 0.5) * 6, 1.1 + Math.random() * 0.5, j.z), 1, 0.6, 0.6, 0.9);
      if (on && t > 0.15 && this.jetWait <= 0 && Math.abs(p.pos.z - j.z) < 0.85 && Math.abs(p.pos.x) < 4 && p.pos.y < 1.5) { this.jetWait = 0.3; g.hurt(10, v(p.pos.x, 1, j.z)); this.once('steam', () => this.say(LINES4.steam, 0, true)); }
    }
  }

  private callCustodian() {
    const g = this.g, d = this.f.doors;
    this.set('Stop the Custodian', 'Lure it to a vent and open the valve', null); this.say(LINES4.custodian, 0.4, true);
    d.blast.set(false, true); for (const e of [...this.enemies]) if (e.alive) e.remove(); this.enemies.length = 0; this.spawns = [];
    if (g.player.pos.z > -231) g.player.place(0, -232, g.player.yaw);
    g.nav.rebuild(); g.audio.boom(); g.player.shake(2, 1);
    const b = this.boss = this.spawn(new Custodian(this.arena, PLACES4.core, PLACES4.rail));
    b.resume(this.reached, Math.min(b.maxHealth, this.left));
    b.onFreeze = () => { this.once('frozen', () => this.say(LINES4.frozen, 0, true)); g.hud.objective('Stop the Custodian', 'It is frozen, shoot the eye'); };
    b.onDrop = (at) => { if (this.enemies.filter((e) => e.alive && e instanceof Mite).length > 5) return; const m = this.spawn(new Mite(this.arena, at.x, at.z)); m.alarm(false); g.particles.puff(v(at.x, 0.3, at.z), 3, 0.5, 0.4); };
    b.onJet = () => { this.once('jet', () => this.say(LINES4.jet, 0, true)); g.hud.objective('Stop the Custodian', 'Lure it to a vent and open the valve'); };
    b.onPhase = (n) => { this.reached = n; this.say(LINES4.again, 0, true); g.hud.objective('Stop the Custodian', 'Lure it to a vent and open the valve'); };
    b.onDeath = () => { this.kills++; g.audio.boom(); g.player.shake(2.6, 1.2); this.spawns = []; for (const e of this.enemies) if (e.alive && e !== b) e.damage(999, null, g.player.pos); d.blast.set(true); this.enter('finish'); g.checkpoint(4); };
  }
  private vent(n: number) {
    const g = this.g, p = PLACES4.vents[n], k = this.vents[n], hit = this.boss!.freeze(Math.atan2(p.x - PLACES4.core.x, p.z - PLACES4.core.z));
    k.blow = 1.6; k.wait = hit ? 13 : 6; g.audio.enemy('slam', v(p.x, 1, p.z), 1.2);
    if (!hit) { g.hud.toast('Too early. Wait until it hangs above the vent'); }
  }

  // ---- every frame ---------------------------------------------------------------------------------

  override markers(): Marker[] {
    const list = super.markers();
    if (this.stage === 'signals' && this.show < 0) PLACES4.panels.forEach((p) => list.push({ at: v(p.x, 2, p.z), text: '', kind: 'goal' }));
    if (this.stage === 'custodian' && this.boss && !this.boss.frozen) PLACES4.vents.forEach((p, i) => { if (this.vents[i].wait <= 0) list.push({ at: v(p.x, 2.2, p.z), text: 'Vent', kind: 'goal' }); });
    return list;
  }

  override update(dt: number) {
    super.update(dt);
    const g = this.g, p = g.player.pos;
    let moved = false; for (const d of Object.values(this.f.doors)) moved = d.update(dt) || moved; if (moved) g.nav.rebuild();
    if (this.stage === 'platform' && p.z < -104) { this.enter('signals'); g.checkpoint(1); }
    if (this.stage === 'reactor' && p.z < -231.4) { g.checkpoint(3, [0, 1]); this.enter('custodian'); }
    if (this.enemies.some((e) => e instanceof Mite && e.mood === 'attack')) this.once('mites', () => this.say(LINES4.mites, 0, true));
    if (this.enemies.some((e) => e instanceof Welder && e.mood === 'attack')) this.once('welder', () => this.say(LINES4.welder, 0, true));
    this.signals(dt); this.riding(dt); this.steam(dt);
    this.sockets.forEach((m, i) => { const on = this.stage !== 'rods' || this.found.size > 2; const has = on && !['platform', 'signals', 'lift', 'ride'].includes(this.stage); m.emissive.copy(has ? VIOLET : ORANGE); m.emissiveIntensity = has ? 3 : 1 + 0.6 * Math.sin(this.clock * 4 + i); });
    this.vents.forEach((k, i) => {
      k.wait = Math.max(0, k.wait - dt); k.blow = Math.max(0, k.blow - dt); k.lamp.emissive.copy(k.wait > 0 ? ORANGE : GREEN); k.lamp.emissiveIntensity = k.wait > 0 ? 0.7 : 2.4 + Math.sin(this.clock * 5) * 0.6;
      if (k.blow > 0 && Math.random() < dt * 60) { const q = PLACES4.vents[i]; g.particles.puff(v(q.x + (Math.random() - 0.5) * 0.4, 1.6 + Math.random() * 3.4, q.z + (Math.random() - 0.5) * 0.4), 2, 1.1, 0.85, 3.4); }
    });
    this.button.draw(this.stage === 'lift' ? ['FREIGHT LIFT', 'READY'] : this.stage === 'ride' ? ['FREIGHT LIFT', 'GOING DOWN'] : ['FREIGHT LIFT', 'LOCKED'], this.stage === 'ride' ? clamp(this.ride / RIDE, 0, 1) : -1, '#d9c8ff');
    this.console.draw(this.stage === 'finish' || this.stage === 'over' ? ['CONTROL ROOM', 'CALL WAITING'] : ['CONTROL ROOM', 'NO CONNECTION'], this.stage === 'finish' ? 1 : -1, '#d9c8ff');
    if (this.boss?.alive) this.left = this.boss.health;
    g.hud.boss(this.boss?.alive ? this.boss.name : null, this.boss ? this.boss.health / this.boss.maxHealth : 0);
  }
  /** For the automatic test player: the panel to press now, or -1 while the mast is showing. */
  get nextPanel() { return this.stage === 'signals' && this.show < 0 ? this.lock.expected : -1; }
  override get tension() { return this.stage === 'custodian' || this.stage === 'ride' ? 1 : super.tension; }
}
