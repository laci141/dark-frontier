import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { Crawler } from '../enemies/crawler';
import { Drone } from '../enemies/drone';
import type { Enemy } from '../enemies/enemy';
import { Guard } from '../enemies/guard';
import { Overseer } from '../enemies/overseer';
import { Scout } from '../enemies/scout';
import { Turret } from '../enemies/turret';
import { texture } from '../render/assets';
import { buildRig, sheetMaterial } from '../render/models';
import type { WeaponName } from '../player/weapon';
import { CYAN, ORANGE, moving, shared, surface, type Surface } from '../render/look';
import type { Marker } from '../ui/hud';
import { SPOTS, type Station } from '../world/station';
import type { Game } from './game';
import { Mission, Terminal, type Checkpoint, type Use } from './mission';
import { LINES2, LOGS2 } from './story';
import { ValveRing } from './valves';

type Stage = 'yard' | 'cells' | 'socket' | 'valves' | 'records' | 'terminal' | 'overseer' | 'finish' | 'over';
const ALL: WeaponName[] = ['pistol', 'rifle', 'cannon', 'rail'];
export const CHECKPOINTS2: Checkpoint<Stage>[] = [
  { name: 'Kestrel Station', x: 0, z: 8, yaw: 0, stage: 'yard', weapons: ALL },
  { name: 'Service wing', x: -27, z: -46.5, yaw: 0, stage: 'cells', weapons: ALL },
  { name: 'Lights on', x: -17.6, z: -72, yaw: -Math.PI / 2, stage: 'records', weapons: ALL },
  { name: 'The records', x: 0, z: -67.5, yaw: 0, stage: 'terminal', weapons: ALL },
  { name: 'The Overseer', x: 0, z: -66.5, yaw: 0, stage: 'overseer', weapons: ALL },
  { name: 'After the Overseer', x: 0, z: -66.5, yaw: 0, stage: 'finish', weapons: ALL },
];
const RECORDS = ['Data centre', 'Cold laboratory', 'Observation laboratory'];
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export class LostSignal extends Mission {
  readonly number = 2;
  readonly checkpoints = CHECKPOINTS2;
  override stage: Stage = 'yard';
  private main = new Terminal(SPOTS.terminal.x, SPOTS.terminal.y, SPOTS.terminal.z);
  private consoles: Terminal[];
  private cells = 0; private cellMeshes: THREE.Mesh[] = []; private slots: Surface[] = [];
  private valves = new ValveRing(); private wheels: THREE.Group[] = []; private valveLamps: Surface[] = [];
  private core!: Surface; private glass!: THREE.MeshBasicMaterial; private engine!: Surface;
  private power = 0; private powerTarget = 0;
  /** Records already secured. They survive a death; the save keeps them as well. */
  private found = new Set<number>();
  private copy = -1; private copied = 0;
  private lasers: Array<{ mesh: THREE.Mesh; z: number; phase: number }> = []; private alarmed = 0;
  private boss: Overseer | null = null; private coldWait = 0; private thunder = 6;
  private decode = 0;
  /** Phase and health the boss was left with; a retry goes on from there. */
  private reached = 1; private left = Infinity;

  constructor(g: Game, private s: Station) {
    super(g);
    const solid = s.level.solid, metal = moving(surface({ color: 0x59636a, roughness: 0.45, metalness: 0.6 })), dark = moving(surface({ color: 0x0d1113, roughness: 0.35, metalness: 0.4 }));
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; this.props.add(o); return o; };
    this.props.add(this.main.root);
    solid.add(SPOTS.terminal.x, 1.35, SPOTS.terminal.z, 1.1, 1.8, 0.9);
    this.consoles = SPOTS.records.map((r, i) => { const t = new Terminal(r.x, 0, r.z, i < 2 ? Math.PI / 2 : Math.PI); this.props.add(t.root); solid.add(r.x, 0.9, r.z, 1, 1.8, 1); return t; });

    // The generator, turned so that its window faces the entrance.
    const G = SPOTS.generator;
    this.core = moving(surface({ color: 0x0a0d0f, emissive: CYAN, emissiveIntensity: 0 }));
    this.engine = moving(sheetMaterial('generator', { roughness: 0.55, metalness: 0.25, emissiveIntensity: 0 }));
    const machine = buildRig('generator', this.engine).root;
    machine.position.set(G.x, 1.86, G.z); machine.rotation.y = Math.PI; this.props.add(machine);
    machine.traverse((o) => { o.receiveShadow = true; });
    add(new THREE.BoxGeometry(1.7, 0.62, 0.4), dark, G.x, 0.72, G.z + 4.75);
    for (let i = 0; i < 3; i++) { const m = moving(surface({ color: 0x0a0a0a, emissive: ORANGE, emissiveIntensity: 1.4 })); this.slots.push(m); add(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 18).rotateX(Math.PI / 2), m, G.x - 0.5 + i * 0.5, 0.74, G.z + 4.97); }
    solid.add(G.x, 0.8, G.z + 4.7, 1.9, 1.6, 0.6);

    // Valves: a pillar, a hand wheel and a lamp each.
    SPOTS.valves.forEach((p) => {
      const face = Math.atan2(p.x - G.x, 0) > 0 ? Math.PI / 2 : -Math.PI / 2, out = Math.sin(face) * 0.34;
      add(new THREE.CylinderGeometry(0.22, 0.28, 1.5, 16), metal, p.x, 0.75, p.z); add(new THREE.CylinderGeometry(0.12, 0.12, 2.4, 12).rotateZ(Math.PI / 2), metal, p.x - Math.sign(p.x - G.x) * 1.3, 0.6, p.z);
      const w = new THREE.Group(); w.position.set(p.x + out, 1.15, p.z); w.rotation.y = face;
      const wheel = new THREE.Group(); wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 8, 28), moving(surface({ color: 0xb0561d, roughness: 0.6, metalness: 0.3 }))));
      for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.04), metal); b.rotation.z = k * 1.047; wheel.add(b); }
      w.add(wheel); this.wheels.push(wheel); this.props.add(w);
      const m = moving(surface({ color: 0x0a0a0a, emissive: ORANGE, emissiveIntensity: 3 })); this.valveLamps.push(m);
      add(new THREE.SphereGeometry(0.15, 18, 12), m, p.x, 1.66, p.z);
      solid.add(p.x, 0.8, p.z, 0.6, 1.6, 0.6);
    });

    // Tanks in the cold laboratory.
    // The photo is laid round an outline measured from it: half width by height, both in pixels.
    const H = 1150, tall = 3.8 / H, lathe = (points: number[][]) => {
      const geo = new THREE.LatheGeometry(points.map(([y, r]) => new THREE.Vector2(r * tall, (H - y) * tall)), 30), p = geo.attributes.position, uv = geo.attributes.uv;
      for (let k = 0; k < p.count; k++) uv.setXY(k, 0.5 + p.getX(k) / tall / 356, p.getY(k) / 3.8);
      return geo;
    };
    const foot = lathe([[1147, 174], [1100, 174], [1098, 164], [1005, 164], [960, 143], [934, 143], [934, 1]]), head = lathe([[196, 1], [196, 143], [150, 143], [120, 160], [50, 160], [30, 112], [6, 100], [4, 1]]), pane = lathe([[950, 129], [185, 129]]);
    const shell = moving(surface({ map: texture('tank'), roughness: 0.45, metalness: 0.15 }));
    this.glass = new THREE.MeshBasicMaterial({ map: texture('tank'), transparent: true, opacity: 0.86, depthWrite: false });
    for (const [x, z] of [[26.8, -94], [30.2, -94], [41, -77.4], [37.6, -76.4], [34.2, -76.4], [41, -94]]) {
      const turn = z > -80 ? Math.PI : 0;
      add(foot, shell, x, 0, z, turn); add(head, shell, x, 0, z, turn);
      const t = add(pane, this.glass, x, 0, z, turn); t.castShadow = false;
    }
    for (const h of SPOTS.heaters) { add(new THREE.CylinderGeometry(0.34, 0.4, 0.3, 18), metal, h.x, 0.15, h.z); add(new THREE.CylinderGeometry(0.2, 0.2, 1.2, 16), moving(surface({ color: 0x140a05, emissive: ORANGE, emissiveIntensity: 3.4 })), h.x, 0.9, h.z); add(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 18), metal, h.x, 1.55, h.z); solid.add(h.x, 0.8, h.z, 0.7, 1.6, 0.7); }

    // Laser curtains.
    const ray = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: g.time },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vUv; uniform float uTime; void main(){ float l = pow(abs(sin(vUv.x * 31.4)), 60.); gl_FragColor = vec4(vec3(1., .1, .06) * (l * 2.6 + .05) * (.75 + .25 * sin(uTime * 9. + vUv.x * 12.)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    SPOTS.lasers.forEach((z, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.5), ray); m.position.set(0, 1.75, z); this.props.add(m); this.lasers.push({ mesh: m, z, phase: i }); });
  }

  // ---- setting up ----------------------------------------------------------------------------------

  start(index: number) {
    const cp = CHECKPOINTS2[index], g = this.g, d = this.s.doors;
    this.clear();
    g.player.place(cp.x, cp.z, cp.yaw);
    g.player.suit.reset(); g.player.suit.online = true;
    g.weapon.reset(cp.weapons);
    if (index < 4 || !g.stats.deaths) { this.reached = 1; this.left = Infinity; }
    if (index < 2) this.found.clear(); else for (const r of g.progress.current?.extra ?? []) this.found.add(r);
    if (index > 2) this.found = new Set([0, 1, 2]);
    this.cells = index > 1 ? 3 : 0; this.valves = new ValveRing();
    if (index > 1) this.valves.open.fill(true);
    this.setPower(index > 1, true);
    for (const o of Object.values(d)) o.set(false, true);
    d.side.set(index > 0, true); d.hall.set(index > 1, true); d.server.set(index > 1, true); d.cold.set(index > 1, true); d.main.set(index > 1 && index !== 4, true); d.lab.set(index > 1 && this.found.size > 1, true);
    this.copy = -1; this.copied = 0; this.decode = 0; this.alarmed = 0; this.boss = null;
    this.paint();
    this.buildUses(index); this.populate(index);
    g.nav.rebuild();
    if (cp.stage === 'overseer') this.callOverseer(); else this.enter(cp.stage);
  }

  override clear() {
    super.clear(); this.boss = null; this.cellMeshes = [];
    this.setPower(false, true);
  }

  private setPower(on: boolean, now = false) {
    this.powerTarget = on ? 1 : 0;
    if (now) { this.power = this.powerTarget; this.showPower(); }
  }
  private showPower() {
    // Fluorescent tubes stutter before they hold.
    const p = this.power, k = p > 0 && p < 1 ? p * (Math.sin(p * 90) > -0.2 ? 1 : 0.15) : p;
    shared.uPower.value = k; this.s.level.mainGlow.emissiveIntensity = 0.02 + 2.2 * k; this.core.emissiveIntensity = 0.12 + 2.8 * k; this.engine.emissiveIntensity = 0.25 + 3.2 * k; this.s.level.screens.emissiveIntensity = 1.7 * k; this.glass.color.setScalar(0.1 + 0.72 * k);
  }

  private populate(i: number) {
    const a = this.arena, S = (e: Enemy) => this.spawn(e);
    if (i === 0) {
      S(new Scout(a, -6, -29, [{ x: -6, z: -29 }, { x: 7, z: -26 }, { x: 1, z: -36 }], Math.PI)); S(new Scout(a, 14, -36, [{ x: 14, z: -34 }, { x: 5, z: -38 }], Math.PI));
      S(new Drone(a, 9, 4.6, -28, [{ x: 9, z: -28 }, { x: -10, z: -33 }, { x: -17, z: -22 }], 8)); S(new Turret(a, -20.4, -41.6, Math.PI + 0.5, 0.8));
    }
    if (i <= 1) { S(new Scout(a, -39, -80, [{ x: -39.6, z: -80 }, { x: -39.6, z: -64 }], Math.PI)); S(new Crawler(a, -25, -78, [{ x: -24, z: -80 }, { x: -24, z: -68 }], Math.PI)); S(new Crawler(a, -36, -86.4, [{ x: -31, z: -86.4 }, { x: -39.4, z: -86 }])); S(new Drone(a, -33, 6.6, -84, [{ x: -28, z: -85 }, { x: -38, z: -85 }], 6)); }
    if (i === 2) this.wake();
  }

  /** With the lights the machines of the main building come to life. */
  private wake() {
    const a = this.arena, S = (e: Enemy) => this.spawn(e), f = this.found;
    S(new Guard(a, 3, -58, [{ x: 0, z: -56 }, { x: 11, z: -66 }, { x: 0, z: -80 }], Math.PI)); S(new Guard(a, -4, -90, [{ x: -4, z: -90 }, { x: 11, z: -89 }], 0));
    if (!f.has(0)) { S(new Guard(a, 32, -62, [{ x: 24, z: -62 }, { x: 38, z: -62 }], Math.PI / 2)); S(new Crawler(a, 31, -55, [{ x: 31.8, z: -53.6 }, { x: 31.8, z: -70 }])); S(new Drone(a, 38, 3.4, -66, [{ x: 38, z: -66 }, { x: 38, z: -56 }], 4)); }
    if (!f.has(1)) { S(new Turret(a, 36.4, -89.6, Math.PI / 2, 0.9)); S(new Crawler(a, 31, -89, [{ x: 31, z: -89.5 }, { x: 25.6, z: -80 }])); }
    if (!f.has(2)) { S(new Turret(a, -11, -122, -0.8 + Math.PI, 0.8)); S(new Guard(a, 4, -128, [{ x: 10, z: -119 }, { x: 10, z: -130 }, { x: -3, z: -128 }], 0)); S(new Drone(a, -4, 5, -118, [{ x: -8, z: -119 }, { x: 8, z: -119 }], 6)); }
  }

  private buildUses(i: number) {
    const g = this.g, U = (u: Use) => this.uses.push(u), G = SPOTS.generator;
    U({ at: v(-27, 1.4, -43.9), reach: 2.8, label: 'Force the service door', scan: 'Service door', ready: () => this.stage === 'yard' && !this.s.doors.side.isOpen, use: () => { this.s.doors.side.set(true); g.audio.door(v(-27, 1, -44)); } });
    if (i < 2) SPOTS.cells.forEach((c, n) => {
      const o = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.5, 20), moving(surface({ color: 0x9fb4b8, emissive: CYAN, emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.5 })));
      o.position.set(c.x, c.y + 0.36, c.z); o.castShadow = true; this.props.add(o); this.cellMeshes.push(o); this.spinning.push({ o, y: c.y + 0.36 });
      const u: Use = { at: v(c.x, c.y + 0.35, c.z), reach: 2.5, label: 'Take the power cell', scan: `Power cell ${n + 1}`, object: o, ready: () => this.stage === 'cells', use: () => {
        this.drop(u); this.cells++; g.audio.recharge(true); this.paint();
        if (this.cells === 3) this.enter('socket'); else this.cellText();
      } };
      U(u);
    });
    U({ at: v(G.x, 0.95, G.z + 4.9), reach: 2.8, label: 'Insert the power cells', scan: 'Generator socket', ready: () => this.stage === 'socket', use: () => { g.audio.boot(); this.enter('valves'); } });
    SPOTS.valves.forEach((p, n) => U({ at: v(p.x, 1.25, p.z), reach: 2.3, label: 'Turn the valve', scan: `Coolant valve ${n + 1}`, ready: () => this.stage === 'valves', use: () => this.turnValve(n) }));
    SPOTS.records.forEach((r, n) => U({ at: v(r.x, 1.3, r.z), reach: 2.7, label: 'Copy the record', scan: `Record, ${RECORDS[n].toLowerCase()}`, ready: () => this.stage === 'records' && !this.found.has(n) && this.copy !== n, use: () => this.startCopy(n) }));
    U({ at: v(SPOTS.terminal.x, 1.7, SPOTS.terminal.z + 0.5), reach: 2.9, label: this.found.size ? 'Use the terminal' : 'Use the terminal', scan: 'Main terminal', ready: () => (this.stage === 'terminal' && !this.decode) || this.stage === 'finish', use: () => {
      if (this.stage === 'finish') { this.enter('over'); g.win(); return; }
      this.decode = 0.01; g.audio.beep(); this.say(LINES2.decode, 0.2, true);
    } });
    this.placeLogs(LOGS2, SPOTS.logs); this.placeSupplies(SPOTS.supplies);
  }

  // ---- story steps ---------------------------------------------------------------------------------

  private set(text: string, hint: string, goal: THREE.Vector3 | null) { this.g.hud.objective(text, hint); this.goal = goal; this.g.audio.objective(); }
  private cellText() { this.g.hud.objective(`Find the power cells, ${this.cells} of 3`, 'They are somewhere in the generator hall. The scanner marks them.'); }
  private recordText() {
    const left = RECORDS.filter((_, i) => !this.found.has(i));
    this.g.hud.objective(`Collect the records, ${this.found.size} of 3`, `Left: ${left.join(', ').toLowerCase()}`);
    const p = this.g.player.pos, near = SPOTS.records.map((r, i) => ({ r, i })).filter(({ i }) => !this.found.has(i) && (i < 2 || this.found.size > 1)).sort((a, b) => Math.hypot(a.r.x - p.x, a.r.z - p.z) - Math.hypot(b.r.x - p.x, b.r.z - p.z))[0];
    this.goal = near ? v(near.r.x, 1.6, near.r.z) : null;
  }

  private enter(stage: Stage) {
    this.stage = stage;
    const g = this.g;
    switch (stage) {
      case 'yard': this.set('Get into the station', 'The main gate has no power. Look for another way in.', v(-27, 1.8, -44)); this.say(LINES2.yard, 1); this.say(LINES2.side, 9); break;
      case 'cells': this.goal = null; this.cellText(); g.audio.objective(); this.say(LINES2.inside, 0.6); break;
      case 'socket': this.set('Start the generator', 'The socket is on the front of the machine', v(SPOTS.socket.x, 1.5, SPOTS.socket.z)); this.say(LINES2.cells, 0.2, true); break;
      case 'valves': this.set('Open all four coolant valves', 'Turning one also turns the next one round the machine. All lamps must be blue.', null); this.say(LINES2.valves, 0.4, true); this.paint(); break;
      case 'records': this.recordText(); g.audio.objective(); this.once('lights', () => this.say(LINES2.power, 0.8, true)); break;
      case 'terminal': this.set('Decode the records', 'Use the big terminal in the atrium', v(0, 2.2, -73)); this.say(LINES2.got3, 0.3, true); break;
      case 'overseer': this.set('Stop the Overseer', 'Destroy the three shield pylons', null); break;
      case 'finish': this.set('Hear Okoye\'s message', 'Use the terminal in the atrium', v(0, 2.2, -73)); this.say(LINES2.dead, 1.4, true); break;
      case 'over': g.hud.objective(''); this.goal = null; break;
    }
  }

  private paint() {
    this.slots.forEach((m, i) => { const on = this.cells > i && this.stage !== 'cells'; m.emissive.copy(on ? CYAN : ORANGE); m.emissiveIntensity = on ? 3 : 1.2; });
    this.valveLamps.forEach((m, i) => m.emissive.copy(this.valves.open[i] ? CYAN : ORANGE));
  }

  private turnValve(i: number) {
    const g = this.g, p = SPOTS.valves[i], done = this.valves.turn(i);
    for (const k of [i, (i + 1) % 4]) this.wheels[k].userData.turn = (this.wheels[k].userData.turn ?? 0) + Math.PI;
    g.audio.enemy('armour', v(p.x, 1.2, p.z), 1.2); g.particles.puff(v(p.x, 1.3, p.z), 4, 0.4, 0.6, 1.2); this.paint();
    if (!done) return;
    this.setPower(true); g.audio.boom(); g.audio.boot(); g.player.shake(0.8, 0.8);
    const d = this.s.doors; d.hall.set(true); d.server.set(true); d.cold.set(true); d.main.set(true); g.audio.door(v(-15, 2, -72));
    this.enter('records'); this.wake(); g.checkpoint(2, []);
  }

  private startCopy(n: number) {
    this.copy = n; this.copied = 0; this.g.audio.beep();
    this.once(`copy${n}`, () => {
      if (n !== 0) return;
      this.say(LINES2.server, 0.2, true);
      for (const [k, [x, z]] of ([[39, -54], [23, -70], [39, -70]] as const).entries()) this.spawns.push({ at: this.clock + 2 + k * 3, make: () => { const e = this.spawn(new Drone(this.arena, x, 3.6, z, [], 4)); e.alarm(false); } });
    });
  }

  private copying(dt: number) {
    const g = this.g, n = this.copy;
    if (n < 0) return;
    const r = SPOTS.records[n], d = Math.hypot(g.player.pos.x - r.x, g.player.pos.z - r.z), time = n === 0 ? 15 : 5, near = d < (n === 0 ? 9 : 4.5);
    this.copied = clamp(this.copied + (near ? dt : -dt * 1.5) / time, 0, 1);
    this.consoles[n].draw(near ? ['KESTREL', 'COPYING RECORD'] : ['KESTREL', 'TOO FAR AWAY'], this.copied, near ? '#a9f0fb' : '#ffb36b');
    g.hud.objective(`Copying, ${Math.round(this.copied * 100)}%`, near ? 'Stay near the console' : 'Go back to the console');
    if (this.copied < 1) { if (this.copied <= 0 && !near) { this.copy = -1; this.recordText(); } return; }
    this.copy = -1; this.found.add(n); g.audio.objective(); g.hud.toast(`${RECORDS[n]}: record secured`);
    this.consoles[n].draw(['KESTREL', 'RECORD COPIED'], 1);
    if (this.found.size === 2) { this.s.doors.lab.set(true); g.audio.door(v(0, 2, -94)); }
    if (this.found.size === 3) { this.enter('terminal'); g.checkpoint(3, [0, 1, 2]); } else { this.say(this.found.size === 1 ? LINES2.got1 : LINES2.got2, 0.2, true); this.recordText(); g.checkpoint(2, [...this.found]); }
  }

  /** The cold bites everywhere in the laboratory except next to the heaters. */
  private freezing(dt: number) {
    const p = this.g.player, { x, z } = p.pos;
    if (x < SPOTS.coldFrom || x > 42 || z > -75 || z < -96) return;
    this.once('cold', () => this.say(LINES2.cold, 0, true));
    if (Math.random() < dt * 9) this.g.particles.puff(v(x + (Math.random() - 0.5) * 9, 0.3, z + (Math.random() - 0.5) * 9), 1, 0.9, 0.62, 0.25);
    if (SPOTS.heaters.some((h) => Math.hypot(h.x - x, h.z - z) < 3.1)) { p.suit.energy = Math.min(100, p.suit.energy + 26 * dt); return; }
    if (p.suit.shield) return;
    this.coldWait -= dt;
    this.g.hurt(11 * dt, null);
    if (this.coldWait <= 0) { this.coldWait = 7; this.g.hud.toast(`Freezing. Use the shield${this.g.touchMode ? '' : ` (${this.g.key('shield')})`} or a heater`); }
  }

  private curtains(dt: number) {
    const g = this.g, p = g.player, hot = this.stage === 'records' && !this.found.has(2);
    this.alarmed = Math.max(0, this.alarmed - dt);
    for (const l of this.lasers) {
      l.mesh.visible = hot || this.power < 0.5;
      // Every second one wanders up and down the corridor.
      const z = l.z + (l.phase % 2 ? Math.sin(this.clock * 0.9 + l.phase) * 1.1 : 0); l.mesh.position.z = z;
      if (!hot || Math.abs(p.pos.z - z) > 0.4 || Math.abs(p.pos.x) > 3.2) continue;
      if (p.suit.cloak || this.alarmed > 0) continue;
      this.alarmed = 6; g.audio.beep(false); g.audio.enemy('alert', p.pos, 1.6); g.hurt(10, v(p.pos.x, 1, z));
      this.say(LINES2.alarm, 0, true);
      if (this.enemies.filter((e) => e.alive && e.pos.z < -94).length < 6) for (const x of [-9, 9]) { const e = this.spawn(new Guard(this.arena, x, -118)); e.alarm(false); }
      for (const e of this.enemies) if (e.alive && e.pos.z < -90) e.alarm(false);
    }
    if (hot && p.pos.z < -92 && Math.abs(p.pos.x) < 4) this.once('laser', () => this.say(LINES2.laser, 0, true));
  }

  private callOverseer() {
    const g = this.g, d = this.s.doors;
    this.enter('overseer'); this.say(LINES2.overseer, 0.6, true);
    for (const o of [d.main, d.hall, d.server, d.cold, d.lab]) o.set(false, true);
    for (const e of [...this.enemies]) if (e.alive) e.remove();
    this.enemies.length = 0;
    // The doors are shut now: whoever walked out while decoding is brought back to the atrium.
    const p = g.player.pos;
    if (Math.abs(p.x) > 14.8 || p.z > -44.8 || p.z < -93.8) g.player.place(0, -66.5, 0);
    g.nav.rebuild(); g.audio.boom(); g.player.shake(2.4, 1); g.particles.burst(v(0, 11, -73), CYAN, 2.4); g.particles.puff(v(0, 10, -73), 20, 2, 0.4, 0.2);
    const b = this.boss = this.spawn(new Overseer(this.arena, SPOTS.nodes, [-15, -94, 15, -50.5]));
    b.resume(this.reached, Math.min(b.maxHealth, this.left));
    const pylons = () => b.raise((p) => { this.enemies.push(p); p.onDeath = () => { g.hud.toast('Pylon destroyed'); }; });
    pylons();
    b.onOpen = () => { this.say(LINES2.open, 0, true); g.hud.objective('Stop the Overseer', 'Shield down, shoot the eye'); };
    b.onPylons = () => { this.reached = b.phase; pylons(); this.say(LINES2.again, 0, true); g.hud.objective('Stop the Overseer', 'Destroy the three shield pylons'); const n = b.phase; for (let i = 0; i < n; i++) { const x = i % 2 ? 12.6 : -12.6; this.spawns.push({ at: this.clock + 2 + i * 1.5, make: () => { if (this.enemies.filter((k) => k.alive && k instanceof Crawler).length > 2) return; const e = n === 3 && i === 2 ? new Drone(this.arena, x, 7, -86, [], 8) : new Crawler(this.arena, x, -90); this.spawn(e); e.alarm(false); } }); }
      this.once('mend', () => this.say(LINES2.mend, 6)); };
    b.onBeam = () => this.once('sweep', () => this.say(LINES2.sweep, 0, true));
    b.onDeath = () => {
      this.kills++; g.audio.boom(); g.player.shake(2.4, 1); this.spawns = [];
      for (const e of this.enemies) if (e.alive && e !== b) e.damage(999, null, g.player.pos);
      for (const o of [d.main, d.hall]) o.set(true);
      this.enter('finish'); g.checkpoint(5);
    };
  }

  // ---- every frame ---------------------------------------------------------------------------------

  override markers(): Marker[] {
    const list = super.markers();
    if (this.stage === 'overseer' && this.boss) for (const p of this.boss.pylons) if (p.alive) list.push({ at: p.top().setY(2.2), text: 'Pylon', kind: 'goal' });
    if (this.stage === 'valves') SPOTS.valves.forEach((p, i) => { if (!this.valves.open[i]) list.push({ at: v(p.x, 2.1, p.z), text: '', kind: 'goal' }); });
    return list;
  }

  override update(dt: number) {
    super.update(dt);
    const g = this.g, p = g.player;
    if (this.power !== this.powerTarget) { this.power = this.powerTarget > this.power ? Math.min(1, this.power + dt / 2.2) : 0; this.showPower(); }
    let moved = false;
    for (const d of Object.values(this.s.doors)) moved = d.update(dt) || moved;
    if (moved) g.nav.rebuild();
    if (this.power > 0.5) this.engine.emissiveIntensity = 3.4 + Math.sin(this.clock * 5) * 0.7 + Math.sin(this.clock * 31) * 0.3;
    for (const w of this.wheels) w.rotation.z = damp(w.rotation.z, w.userData.turn ?? 0, 5, dt);
    this.consoles.forEach((c, i) => { if (this.copy !== i) c.draw(this.power < 0.5 ? ['', ''] : this.found.has(i) ? ['KESTREL', 'RECORD COPIED'] : ['KESTREL', 'RECORD LOCKED'], this.found.has(i) ? 1 : -1); });

    if (this.stage === 'yard' && p.pos.z < -46) { this.enter('cells'); g.checkpoint(1); }
    this.copying(dt); this.freezing(dt); this.curtains(dt);
    if (this.stage === 'terminal' && this.decode > 0) {
      this.decode = Math.min(1, this.decode + dt / 7);
      this.main.draw(['KESTREL', 'DECODING'], this.decode); g.hud.objective(`Decoding, ${Math.round(this.decode * 100)}%`, 'Something is moving on the roof');
      if (this.decode > 0.55) this.once('rumble', () => { g.audio.boom(); g.player.shake(1.2, 0.8); });
      if (this.decode >= 1) { this.reached = 1; this.left = Infinity; this.callOverseer(); g.checkpoint(4, [0, 1, 2]); }
    } else this.main.draw(this.power < 0.5 ? ['', ''] : this.stage === 'finish' ? ['KESTREL', 'MESSAGE READY'] : this.stage === 'overseer' ? ['KESTREL', 'CONNECTION LOST'] : ['KESTREL', 'WAITING FOR RECORDS'], this.stage === 'finish' ? 1 : -1, this.stage === 'overseer' ? '#ffb36b' : '#a9f0fb');

    // Distant lightning.
    this.thunder -= dt;
    if (this.thunder <= 0) { this.thunder = 9 + Math.random() * 14; if (p.pos.z > -44) { g.engine.lightning = 1; g.audio.thunder(); } }
    if (this.boss?.alive) this.left = this.boss.health;
    g.hud.boss(this.boss?.alive ? this.boss.name : null, this.boss ? this.boss.health / this.boss.maxHealth : 0);
  }

  override get tension() { return this.stage === 'overseer' ? 1 : super.tension; }
  override dispose() { super.dispose(); shared.uPower.value = 1; }
}
