import * as THREE from 'three';
import { clamp, damp, lerp } from '../core/math';
import { Drone } from '../enemies/drone';
import type { Enemy } from '../enemies/enemy';
import { Guard } from '../enemies/guard';
import { Scout } from '../enemies/scout';
import { Turret } from '../enemies/turret';
import { Warden } from '../enemies/warden';
import type { WeaponName } from '../player/weapon';
import { modelData, texture } from '../render/assets';
import { CYAN, ORANGE, moving, surface, type Surface } from '../render/look';
import { partGeometry, sheetMaterial } from '../render/models';
import { Neon, Sign } from '../render/signs';
import type { Marker } from '../ui/hud';
import { PLACES, type City } from '../world/city';
import type { Game } from './game';
import { Mission, Terminal, type Checkpoint, type Use } from './mission';
import { Levers } from './relays';
import { LINES, LOGS } from './story';

type Stage = 'pod' | 'scan' | 'rifle' | 'fence' | 'avenue' | 'square' | 'tunnel' | 'plaza' | 'hold' | 'warden' | 'finish' | 'over';

/** Where Continue starts: position, look direction, weapons carried. */
export const CHECKPOINTS: Checkpoint<Stage>[] = [
  { name: 'Landing street', x: 0.5, z: 3, yaw: 0, stage: 'pod', weapons: [] },
  { name: 'The avenue', x: 0, z: -34, yaw: 0, stage: 'avenue', weapons: ['pistol', 'rifle'] },
  { name: 'Gate square', x: 0, z: -101, yaw: 0, stage: 'square', weapons: ['pistol', 'rifle'] },
  { name: 'Service tunnel', x: 0, z: -134.5, yaw: 0, stage: 'tunnel', weapons: ['pistol', 'rifle'] },
  { name: 'Relay plaza', x: 0, z: -195.5, yaw: 0, stage: 'plaza', weapons: ['pistol', 'rifle', 'cannon'] },
  { name: 'The relay', x: 0, z: -242.5, yaw: Math.PI, stage: 'hold', weapons: ['pistol', 'rifle', 'cannon', 'rail'], y: 0.9 },
  { name: 'The Warden', x: 0, z: -242.5, yaw: Math.PI, stage: 'warden', weapons: ['pistol', 'rifle', 'cannon', 'rail'], y: 0.9 },
  { name: 'After the Warden', x: 0, z: -242.5, yaw: 0, stage: 'finish', weapons: ['pistol', 'rifle', 'cannon', 'rail'], y: 0.9 },
];
/** Lean of a lever before and after it is pulled. */
const UP = 0.3, DOWN = 2.55;
/** The button that opens the laser wall. */
const BUTTON = { x: 3.2, y: 1.75 }, RED = new THREE.Color(1, 0, 0), OPEN = new THREE.Color(0.02, 1, 0.2);
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export class FirstContact extends Mission {
  override stage: Stage = 'pod';
  private fenceLamps: Surface; private neon = new Neon(0.84, 0.52); private knob: Surface; private dome: THREE.Mesh;
  /** The laser wall: 1 stands, 0 is down; it sinks while `sinking`. */
  private owned: WeaponName[] = [];
  /** Saves what was picked up before the laser wall. */
  private keep() { const g = this.g, list = [...(g.player.suit.online ? [1] : []), ...(g.weapon.owned.has('rifle') ? [2] : [])]; if (g.stats.checkpoint === 0) g.checkpoint(0, list); }
  private refused = 0; private wallUp = 1; private sinking = false; private suitParts = new THREE.Group();
  private fence: THREE.Mesh; private arc: THREE.LineSegments;
  private lamps: Surface[] = []; private handles: THREE.Group[] = []; private grips: Surface[] = [];
  /** On the gate: says what is missing. */
  private plate = new Sign(5.6, 1.9, { lines: ['NO POWER', 'Pull the 3 red levers'], back: '#1a1210', ink: '#ffb765', glow: 1.1 });
  private term = new Terminal(PLACES.terminal.x, PLACES.terminal.y, PLACES.terminal.z);
  puzzle = new Levers(3);
  private gateOpen = 0; private gateTarget = 0;
  private boss: Warden | null = null;
  private zapWait = 0;

  readonly checkpoints = CHECKPOINTS;
  readonly number = 1;
  constructor(g: Game, private city: City) {
    super(g);
    const P = PLACES;
    this.fence = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 3.1, 1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: g.time },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vUv; uniform float uTime; void main(){ float l = pow(abs(sin(vUv.y * 25.1)), 40.); float w = .55 + .45 * sin(vUv.x * 40. + uTime * 9. + floor(vUv.y * 8.) * 2.); float e = smoothstep(.0, .06, vUv.x) * smoothstep(1., .94, vUv.x);
        gl_FragColor = vec4(vec3(1., .36, .08) * (l * w * 3.2 + .05 + .06 * sin(vUv.y * 60. - uTime * 6.)) * (.4 + .6 * e), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    this.fence.position.set(0, 1.7, P.fenceZ);
    this.arc = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3), 3)), new THREE.LineBasicMaterial({ color: new THREE.Color(1.2, 3.2, 4), transparent: true, blending: THREE.AdditiveBlending, fog: false }));
    this.arc.frustumCulled = false;
    const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(P.hazard.x, 4.7, P.hazard.z - 1.2), v(P.hazard.x + 0.2, 3, P.hazard.z - 0.6), v(P.hazard.x - 0.2, 1.4, P.hazard.z + 0.3), v(P.hazard.x + 0.4, 0.12, P.hazard.z + 0.4), v(P.hazard.x + 1.4, 0.06, P.hazard.z + 1)]), 30, 0.05, 6), moving(surface({ color: 0x101214, roughness: 0.6 })));
    cable.castShadow = true;

    // The pod that holds the suit.
    const metal = moving(surface({ color: 0x5c656b, roughness: 0.45, metalness: 0.6 })), dark = moving(surface({ color: 0x0c1012, roughness: 0.3, metalness: 0.4 })), glow = moving(surface({ color: 0x0a0a0a, emissive: CYAN, emissiveIntensity: 2.4 }));
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; this.props.add(o); return o; };
    const pod = P.pod, turn = Math.atan2(P.start.x - pod.x, P.start.z - 8 - pod.z), front = (d: number) => [pod.x + Math.sin(turn) * d, pod.z + Math.cos(turn) * d] as const;
    const shell = (o: object = {}) => moving(surface({ map: texture('panels'), color: 0xd4dadd, roughness: 0.55, metalness: 0.2, ...o }));
    const lit = moving(surface({ color: 0x20282c, emissive: new THREE.Color(0.75, 0.95, 1), emissiveIntensity: 1.5 }));
    add(new THREE.CylinderGeometry(0.98, 1.08, 0.3, 28), shell(), pod.x, 0.15, pod.z);
    add(new THREE.CylinderGeometry(0.88, 0.88, 2.3, 28, 1, true, 0.95, 4.38), shell({ side: THREE.DoubleSide }), pod.x, 1.45, pod.z, turn);
    add(new THREE.CylinderGeometry(0.98, 0.88, 0.4, 28), shell(), pod.x, 2.78, pod.z);
    add(new THREE.TorusGeometry(0.84, 0.03, 8, 40).rotateX(Math.PI / 2), glow, pod.x, 0.34, pod.z); add(new THREE.TorusGeometry(0.84, 0.03, 8, 40).rotateX(Math.PI / 2), glow, pod.x, 2.54, pod.z);
    // Two light strips inside, and the gloves of the waiting suit between them.
    for (const e of [-0.5, 0.5]) add(new THREE.BoxGeometry(0.07, 2, 0.05), lit, pod.x + Math.cos(turn) * e - Math.sin(turn) * 0.55, 1.45, pod.z - Math.sin(turn) * e - Math.cos(turn) * 0.55, turn);
    const gloves = moving(sheetMaterial('glove', { roughness: 0.6, metalness: 0.15 })), part = modelData('glove').parts[0];
    for (const e of [1, -1]) { const h = new THREE.Mesh(partGeometry('glove', part, e), gloves); h.position.set(e * 0.24, 1.35, 0.1); h.rotation.set(-1.25, 0, 0); h.scale.setScalar(1.25); h.castShadow = true; this.suitParts.add(h); }
    this.suitParts.position.set(pod.x, 0, pod.z); this.suitParts.rotation.y = turn; this.props.add(this.suitParts);
    const [lx, lz] = front(0.97);
    this.props.add(new Sign(1.1, 0.26, { lines: ['Exploration suit'], back: '#10181c', ink: '#c9f3fa', glow: 1.3 }).at(lx, 2.79, lz, turn).mesh);
    // The base is round and 1.08 m wide; the box covers it, so the view never dips into the shell.
    city.level.solid.add(pod.x, 1.5, pod.z, 1.9, 3, 1.9, turn); city.level.solid.add(pod.x, 1.5, pod.z, 1.9, 3, 1.9, turn + Math.PI / 4);

    // Breakers with their levers.
    P.relays.forEach((r, i) => {
      const lamp = moving(surface({ color: 0x0a0a0a, emissive: ORANGE, emissiveIntensity: 2.6 }));
      this.lamps.push(lamp);
      const face = i === 1 ? Math.PI / 2 : i === 0 ? -Math.PI / 2 : 0;
      add(new THREE.BoxGeometry(0.8, 1.5, 0.45), metal, r.x, r.y + 0.75, r.z, face); add(new THREE.BoxGeometry(0.56, 0.62, 0.47), dark, r.x, r.y + 1.05, r.z, face);
      add(new THREE.BoxGeometry(0.4, 0.07, 0.5), lamp, r.x, r.y + 1.2, r.z, face); add(new THREE.BoxGeometry(0.4, 0.07, 0.5), lamp, r.x, r.y + 0.95, r.z, face);
      const [sx, sz] = [r.x + Math.sin(face) * 0.245, r.z + Math.cos(face) * 0.245];
      this.props.add(new Sign(0.62, 0.34, { lines: ['Gate power', 'Pull lever down'], back: '#1a1712', ink: '#ffcf8a', worn: 0.2, glow: 0.8 }, 256).at(sx, r.y + 0.42, sz, face).mesh);
      city.level.solid.add(r.x, r.y + 0.75, r.z, 0.8, 1.5, 0.8);
      // The lever: a steel arm with a thick red grip, green once it is down.
      const handle = new THREE.Group(), hold = new THREE.Group(), grip = moving(surface({ color: 0x4a0000, emissive: RED, emissiveIntensity: 0.9, roughness: 0.45 }));
      hold.position.set(r.x + Math.sin(face) * 0.26, r.y + 1.08, r.z + Math.cos(face) * 0.26); hold.rotation.y = face; hold.add(handle);
      const bit = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, 0.03); o.castShadow = true; handle.add(o); };
      bit(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 18).rotateZ(Math.PI / 2), metal, 0, 0);
      for (const e of [-0.13, 0.13]) bit(new THREE.BoxGeometry(0.035, 0.4, 0.05), metal, e, 0.2);
      bit(new THREE.CylinderGeometry(0.045, 0.045, 0.4, 18).rotateZ(Math.PI / 2), grip, 0, 0.42);
      this.props.add(hold); this.handles.push(handle); this.grips.push(grip);
    });
    this.props.add(this.plate.at(0, 2.7, -131.2).mesh);
    // The button to shoot at: a red dome in a white ring, with a sign above it. Stronger light would bleach the red.
    const bz = P.fenceZ + 0.45, round = (r0: number, r1: number, h: number) => new THREE.CylinderGeometry(r0, r1, h, 40).rotateX(Math.PI / 2);
    add(round(0.265, 0.265, 0.14), dark, BUTTON.x, BUTTON.y, bz + 0.07);
    const ring = moving(surface({ color: 0xd8dcde, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.4 })); add(new THREE.TorusGeometry(0.238, 0.018, 10, 48), ring, BUTTON.x, BUTTON.y, bz + 0.15);
    this.knob = moving(surface({ color: 0x500000, emissive: RED, emissiveIntensity: 0.9, roughness: 0.4 })); this.dome = add(new THREE.SphereGeometry(0.212, 36, 18).scale(1, 1, 0.6), this.knob, BUTTON.x, BUTTON.y, bz + 0.13);
    // The pylon is 0.9 m wide; the neon stays inside it.
    this.neon.mesh.position.set(BUTTON.x, 2.52, bz + 0.03);
    this.props.add(this.neon.mesh);
    // Light strips on both pylons: orange while the fence is live, cyan once the way is free.
    this.fenceLamps = moving(surface({ color: 0x0a0a0a, emissive: ORANGE, emissiveIntensity: 2.8 }));
    for (const e of [-1, 1]) { add(new THREE.BoxGeometry(0.06, 2.6, 0.2), this.fenceLamps, e * 2.72, 1.7, P.fenceZ); add(new THREE.BoxGeometry(0.5, 0.08, 0.06), this.fenceLamps, e * 3.2, 3.1, P.fenceZ + 0.47); }

    const t = P.terminal;
    this.props.add(this.term.root, this.fence, this.arc, cable);
    city.level.solid.add(t.x, t.y + 0.9, t.z, 1.1, 1.8, 0.9);
    this.draw(['MERIDIAN RELAY', 'STANDBY']);
  }

  private draw(lines: string[], share = -1) { this.term.draw(lines, share); }

  // ---- setting up ----------------------------------------------------------------------------------

  private setFence(on: boolean) {
    this.city.fence.active = this.fence.visible = on; this.wallUp = on ? 1 : 0; this.sinking = false; this.shapeWall();
    this.knob.emissive.copy(on ? RED : OPEN); this.knob.color.setHex(on ? 0x500000 : 0x003a0c); this.dome.position.z = PLACES.fenceZ + (on ? 0.58 : 0.52);
    this.fenceLamps.emissive.copy(on ? ORANGE : CYAN);
    if (!on) this.neon.write('OPEN', '#19ff7a');
  }

  private shapeWall() { const k = Math.max(this.wallUp, 0.001); this.fence.scale.y = k; this.fence.position.y = 0.15 + 1.55 * k; }
  /** The button was hit or pressed: the laser wall sinks into the ground. */
  private get armed() { return this.g.player.suit.online && this.g.weapon.owned.has('rifle'); }
  private openWall() {
    const g = this.g;
    if (this.sinking || !this.city.fence.active) return;
    if (!this.armed) {
      // Said every time, or the button seems broken.
      if (this.clock > this.refused) { this.refused = this.clock + 1.5; g.audio.refuse(); g.hud.toast(g.player.suit.online ? 'Button locked: take the rifle first' : 'Button locked: put on the suit first'); g.hud.nudge(); }
      return;
    }
    this.setFence(false); this.city.fence.active = this.fence.visible = true; this.wallUp = 1; this.sinking = true; this.shapeWall();
    g.hud.hit('kill'); g.audio.beep(); g.audio.enemy('stun', v(0, 1.5, PLACES.fenceZ)); g.particles.sparks(v(BUTTON.x, BUTTON.y, PLACES.fenceZ + 0.7), { x: 0, y: 0.3, z: 1 }, CYAN, 24, 5);
    g.hud.toast('Laser wall down'); this.enter('avenue'); g.checkpoint(1);
  }
  private sinkWall(dt: number) {
    this.knob.emissiveIntensity = this.city.fence.active && !this.sinking ? !this.armed ? 0.12 : 0.85 + Math.sin(this.g.arena.time * 5) * 0.4 : 0.7;
    if (this.city.fence.active && !this.sinking) this.neon.write(this.armed ? 'SHOOT' : 'LOCKED', this.armed ? '#ff1f3d' : '#ff9a2e');
    // The tubes flutter now and then, like old gas.
    const t = this.g.arena.time; this.neon.dim(Math.sin(t * 1.3) > 0.96 && Math.sin(t * 47) > 0 ? 0.55 : 1.05 + Math.sin(t * 5) * 0.12);
    if (!this.sinking) return;
    this.wallUp -= dt / 0.9; this.shapeWall();
    if (this.wallUp <= 0) { this.setFence(false); this.g.nav.rebuild(); }
  }

  /** Builds the whole situation of a checkpoint from nothing, so a retry never inherits leftovers. */
  override start(index: number) {
    const cp = CHECKPOINTS[index], g = this.g;
    this.clear(); this.refused = 0;
    // The first stretch has no checkpoint of its own for suit (1) and rifle (2): the save remembers them.
    const extra = index === 0 ? g.progress.current?.extra ?? [] : [], suit = extra.includes(1), rifle = extra.includes(2);
    this.owned = index ? cp.weapons : [...(suit ? ['pistol' as const] : []), ...(rifle ? ['rifle' as const] : [])];
    if (suit) g.player.place(-2.6, -18.5, 0); else g.player.place(cp.x, cp.z, cp.yaw, cp.y ?? 0);
    g.player.suit.reset(); g.player.suit.online = index > 0 || suit;
    g.weapon.reset(this.owned);
    // Levers that are down stay down after a restart.
    this.puzzle = new Levers(3, index > 2 ? [0, 1, 2] : index === 2 ? (g.progress.current?.extra ?? []).filter((n) => n < 3) : []);
    this.handles.forEach((h, i) => { h.rotation.x = this.puzzle.isOn(i) ? DOWN : UP; }); this.plate.mesh.visible = index <= 2;
    this.setFence(index < 1); this.suitParts.visible = index < 1 && !suit;
    this.gateTarget = this.gateOpen = index > 2 ? 1 : 0; this.city.gate.active = index <= 2;
    this.city.seal.active = false; this.moveGate();
    this.buildUses(index);
    this.populate(index);
    g.nav.rebuild();
    if (index > 5) this.seal();
    if (cp.stage === 'warden') this.callWarden(); else this.enter(suit ? (rifle ? 'fence' : 'scan') : cp.stage);
  }

  override clear() {
    super.clear(); this.boss = null;
    this.draw(['MERIDIAN RELAY', 'STANDBY']);
  }

  /** Machines ahead of the checkpoint; the ones behind it stay away. */
  private populate(i: number) {
    const a = this.arena, S = (e: Enemy) => this.spawn(e);
    if (i <= 1) {
      S(new Drone(a, -2, 3.4, -56, [{ x: -2, z: -56 }, { x: 5, z: -66 }, { x: -5, z: -70 }]));
      S(new Drone(a, 4, 4, -68, [{ x: 4, z: -68 }, { x: -4, z: -58 }]));
      S(new Guard(a, 1, -86, [{ x: 1, z: -86 }, { x: -6, z: -88 }, { x: 6, z: -84 }], Math.PI));
    }
    if (i <= 2) {
      S(new Turret(a, -6.6, -126.6, Math.PI, 0.9));
      S(new Guard(a, 12, -110, [{ x: 12, z: -106 }, { x: -2, z: -111 }, { x: -13, z: -107 }], Math.PI));
      S(new Drone(a, -14, 4.6, -119, [{ x: -14, z: -119 }, { x: 14, z: -121 }], 7));
    }
    if (i <= 3) {
      S(new Guard(a, 1.5, -152, [{ x: 1.5, z: -146 }, { x: 0.8, z: -163 }], Math.PI));
      S(new Scout(a, -2.6, -168, [{ x: -2.6, z: -164 }, { x: -2.4, z: -182 }], Math.PI));
      S(new Guard(a, 2.8, -181, [{ x: 2.8, z: -176 }, { x: 2.4, z: -188 }], Math.PI));
      S(new Turret(a, 5.2, -190, Math.PI + 0.35, 0.35));
    }
    if (i <= 4) {
      S(new Drone(a, -10, 5, -214, [{ x: -10, z: -214 }, { x: 8, z: -218 }], 8)); S(new Drone(a, 12, 5.4, -232, [{ x: 12, z: -232 }, { x: -12, z: -234 }], 8));
      S(new Scout(a, -4, -228, [{ x: -4, z: -228 }, { x: 12, z: -226 }, { x: -14, z: -224 }], Math.PI));
      S(new Turret(a, 5.6, -243.2, Math.PI, 0.8, 0.45));
    }
  }

  protected override taken(name: WeaponName) {
    if (name === 'rifle') { if (!this.g.touchMode) this.g.hud.toast(`Right mouse button aims, ${this.g.key('recharge')} recharges`); if (this.stage === 'rifle' || this.stage === 'scan') this.enter('fence'); this.keep(); } else if (name !== 'pistol') this.say(LINES[name as 'cannon' | 'rail'], 0.4);
  }

  private buildUses(i: number) {
    const g = this.g, P = PLACES, owned = this.owned, U = (u: Use) => this.uses.push(u);
    if (i === 0) {
      U({ at: v(P.pod.x, 1.4, P.pod.z), reach: 3, label: 'Put on the suit', scan: 'Suit pod', ready: () => this.stage === 'pod', use: () => this.wear() });
      U({ at: v(BUTTON.x, BUTTON.y, P.fenceZ + 0.6), reach: 2.6, label: 'Press the button', scan: 'Laser wall, shoot the button', ready: () => this.armed && this.city.fence.active, use: () => this.openWall() });
      g.weapon.targets.push({ at: v(BUTTON.x, BUTTON.y, P.fenceZ + 0.6), radius: 0.34, hit: () => this.openWall() });
    }
    if (!owned.includes('rifle')) this.pickup('rifle', P.rifle);
    if (!owned.includes('cannon') && i <= 3) this.pickup('cannon', P.cannon);
    if (!owned.includes('rail')) this.pickup('rail', P.rail);
    P.relays.forEach((r, n) => U({ at: v(r.x, r.y + 1.05, r.z), reach: 2.8, label: 'Pull the lever down', scan: 'Gate lever', ready: () => this.stage === 'square' && !this.puzzle.isOn(n), use: () => this.lever(n) }));
    U({ at: v(P.terminal.x, 2.2, P.terminal.z + 0.5), reach: 2.8, label: 'Use the terminal', scan: 'Relay terminal', ready: () => this.stage === 'plaza' || this.stage === 'finish', use: () => { if (this.stage === 'plaza') { g.audio.beep(); this.enter('hold'); g.checkpoint(5); } else this.finish(); } });
    this.placeLogs(LOGS, P.logs); this.placeSupplies(P.supplies);
  }

  // ---- story steps ---------------------------------------------------------------------------------

  private enter(stage: Stage) {
    this.stage = stage;
    const g = this.g, P = PLACES, touch = g.touchMode, hint = (keys: string, thumbs: string) => (touch ? thumbs : keys), K = (a: 'scanner' | 'interact' | 'cloak' | 'shield' | 'jump') => g.key(a);
    const set = (text: string, h: string, goal: THREE.Vector3 | null) => { g.hud.objective(text, h); this.goal = goal; g.audio.objective(); };
    switch (stage) {
      case 'pod': set('Reach the suit pod', hint(`Move with ${['forward', 'left', 'back', 'right'].map((k) => g.key(k as 'forward')).join(' ')}, look with the mouse, ${g.key('sprint')} runs`, 'Left thumb moves, right thumb looks'), v(P.pod.x, 1.6, P.pod.z)); this.say(LINES.pod, 1); break;
      case 'scan': set('Scan your surroundings', hint(`Press ${K('scanner')}`, 'Tap the scanner button'), null); break;
      case 'rifle': set('Take the rifle', 'It lies on the crate by the fence', v(P.rifle.x, P.rifle.y + 0.4, P.rifle.z)); this.say(LINES.rifle); break;
      case 'fence': set('Shoot the red button', 'On the right pylon. It takes the laser wall down', v(BUTTON.x, 3.7, P.fenceZ + 0.6)); this.say(LINES.fence); break;
      case 'avenue': set('Get through the avenue', hint(`Fight, or press ${K('cloak')} and slip past`, 'Fight, or use the camouflage and slip past'), v(0, 1.6, -99)); this.say(LINES.avenue, 0.6); break;
      case 'square': this.leverText(); g.audio.objective(); this.say(LINES.square, 0.4, true); this.paintLevers(); break;
      case 'tunnel': set('Cross the service tunnel', hint(`Unnoticed machines can be switched off by hand with ${K('interact')}`, 'Unnoticed machines can be switched off by hand'), v(0, 1.6, -193)); this.say(LINES.tunnel, 1); break;
      case 'plaza': set('Reach the relay terminal', 'At the foot of the mast', v(P.terminal.x, 2.6, P.terminal.z)); this.say(LINES.plaza, 0.5); break;
      case 'hold': set('Hold the relay', 'Stay alive until the records are through', null); this.goal = null; this.say(LINES.upload, 0.3, true); this.seal(); this.clock = 0; this.planWaves(); break;
      case 'warden': set('Bring down the Warden', 'Shoot the core on its back while it overheats', null); this.goal = null; break;
      case 'finish': set('Use the terminal', 'The records are ready', v(P.terminal.x, 2.6, P.terminal.z)); this.say(LINES.down, 1.2, true); break;
      case 'over': g.hud.objective(''); this.goal = null; break;
    }
  }

  private wear() {
    const g = this.g;
    g.audio.boot(); g.blink('#bfeaf2'); this.suitParts.visible = false;
    g.player.suit.online = true; g.weapon.give('pistol');
    g.hud.toast('Exploration suit online'); this.say(LINES.suit, 0.6);
    // Whoever took the rifle before the suit goes straight to the button.
    this.enter(this.armed ? 'fence' : 'scan'); this.keep();
  }

  override onScan() {
    this.flags.add('scanned');
    if (this.stage === 'scan') this.enter('rifle');
    if (this.stage === 'square') this.once('hint', () => this.guide());
  }
  private get left() { return this.puzzle.open; }
  /** The lever that is closest to the player among those still up. */
  private get nearest() { const p = this.g.player.pos, far = (i: number) => Math.hypot(PLACES.relays[i].x - p.x, PLACES.relays[i].z - p.z); return this.left.sort((a, b) => far(a) - far(b))[0]; }

  private leverText() {
    const n = this.puzzle.done.length, where = ['right platform', 'left shelter', 'beside the gate'], pull = this.g.touchMode ? 'The hand button' : this.g.key('interact');
    this.g.hud.objective(`Pull the red levers, ${n} of 3`, `${pull} pulls them down, any order: ${this.left.map((i) => where[i]).join(', ')}`);
    this.plate.write({ lines: ['NO POWER', n ? `${n} of 3 levers down` : 'Pull the 3 red levers'] });
  }
  /** Ilya says how to reach the lever that is closest now. */
  private guide() { const line = [LINES.lever0, LINES.lever1, LINES.lever2][this.nearest]; if (line) this.say(line, 0.2); }
  private paintLevers() { this.lamps.forEach((m, i) => m.emissive.copy(this.puzzle.isOn(i) ? OPEN : ORANGE)); this.grips.forEach((m, i) => m.emissive.copy(this.puzzle.isOn(i) ? OPEN : RED)); }
  /** Handles swing to where they belong. */
  private swing(dt: number) { this.handles.forEach((h, i) => { h.rotation.x = damp(h.rotation.x, this.puzzle.isOn(i) ? DOWN : UP, 6, dt); }); }

  private lever(i: number) {
    const r = this.puzzle.pull(i), g = this.g, p = PLACES.relays[i];
    if (r === 'ignored') return;
    g.audio.beep(); g.audio.mode(); g.particles.sparks(v(p.x, p.y + 1.1, p.z), { x: 0, y: 1, z: 0 }, CYAN, 12, 3);
    this.paintLevers(); this.leverText();
    if (r === 'on') { g.checkpoint(2, [...this.puzzle.done]); this.say(this.left.length === 2 ? LINES.two : LINES.one, 0, true); this.guide(); return; }
    this.plate.mesh.visible = false; this.gateTarget = 1; g.audio.door(v(0, 2, -131)); this.say(LINES.gate, 0.4, true);
    g.hud.objective('Go through the gate', 'The service tunnel leads to the relay'); this.goal = v(0, 1.6, -133);
  }

  private moveGate() {
    const w = 3.45;
    this.city.leaves[0].position.x = -w / 2 - this.gateOpen * w * 0.98; this.city.leaves[1].position.x = w / 2 + this.gateOpen * w * 0.98;
  }

  private seal() { this.city.seal.active = true; this.g.nav.rebuild(); }

  /** Points at the rim of the plaza, away from the player and out of the line of sight if possible. */
  private rim() {
    const p = this.g.player, spots = [[-28, -205], [28, -206], [-30, -224], [30, -226], [-29, -255], [29, -256], [-18, -266], [18, -266]].map(([x, z]) => ({ x, z }));
    const far = spots.filter((s) => Math.hypot(s.x - p.pos.x, s.z - p.pos.z) > 18), hidden = far.filter((s) => !this.g.solid.clear({ ...s, y: 1.5 }, p.eye));
    const list = hidden.length ? hidden : far.length ? far : spots;
    return list[Math.floor(Math.random() * list.length)];
  }
  private send(kind: 'drone' | 'scout' | 'guard', at: number) {
    this.spawns.push({ at, make: () => {
      const s = this.rim(), a = this.arena;
      const e = this.spawn(kind === 'drone' ? new Drone(a, s.x * 0.8, 9, s.z, [], 7.5) : kind === 'scout' ? new Scout(a, s.x, s.z) : new Guard(a, s.x, s.z));
      e.alarm(false);
    } });
  }
  private planWaves() {
    const plan: Array<['drone' | 'scout' | 'guard', number]> = [['drone', 4], ['drone', 5.5], ['scout', 8], ['scout', 20], ['guard', 23], ['drone', 30], ['guard', 38], ['scout', 42], ['drone', 46]];
    for (const [k, t] of plan) this.send(k, t);
  }

  private callWarden() {
    this.enter('warden'); this.say(LINES.warden, 0.2, true);
    const b = this.boss = this.spawn(new Warden(this.arena, 0, -262, Math.PI)) as Warden;
    b.pos.set(-22, 0, -214); b.yaw = Math.atan2(-(this.g.player.pos.x - b.pos.x), -(this.g.player.pos.z - b.pos.z));
    this.g.audio.boom(); this.g.player.shake(2.4, 0.9); this.g.particles.puff(b.pos, 26, 2.4, 0.4, 1.6);
    b.onPhase = (n) => { this.say(LINES.half, 0, true); this.send('drone', this.clock + 1.5); this.send(n === 2 ? 'scout' : 'drone', this.clock + 3); };
    b.onVent = () => this.once('vent', () => this.say(LINES.vent, 0, true));
    b.onSlam = (hit) => { if (hit) this.once('slam', () => this.say(LINES.slam, 0, true)); };
    b.onDeath = () => {
      this.kills++; this.g.audio.boom(); this.g.player.shake(2, 0.8);
      for (const e of this.enemies) if (e.alive) e.damage(999, null, this.g.player.pos);
      this.spawns = []; this.enter('finish'); this.g.checkpoint(7);
    };
  }

  private finish() { this.enter('over'); this.g.win(); }

  // ---- every frame ---------------------------------------------------------------------------------

  override markers(): Marker[] {
    const list = super.markers();
    // On the small screen of a phone the neon cannot be read from afar.
    if (this.stage === 'fence' && this.g.touchMode && list[0]) list[0].text = 'Shoot the red button';
    // All levers are marked from the start; the one nearest to the player also shows when it is out of sight.
    if (this.stage === 'square') for (const i of this.left) { const r = PLACES.relays[i]; list.push({ at: v(r.x, r.y + 1.95, r.z), text: 'Lever', kind: 'goal', pinned: i === this.nearest }); }
    return list;
  }

  override update(dt: number) {
    const g = this.g, p = g.player;
    super.update(dt);
    if (this.gateOpen !== this.gateTarget) {
      this.gateOpen = this.gateTarget > this.gateOpen ? Math.min(1, this.gateOpen + dt / 2.6) : this.gateTarget;
      this.moveGate();
      if (this.gateOpen > 0.75 && this.city.gate.active) { this.city.gate.active = false; g.nav.rebuild(); }
    }
    this.hazard(dt); this.sinkWall(dt); this.swing(dt);

    const z = p.pos.z;
    if (this.stage === 'avenue') {
      if (z < -62) this.once('ambush', () => { this.say(LINES.ambush, 0, true); for (const x of [-13.5, 13.5]) { const e = this.spawn(new Scout(this.arena, x, x < 0 ? -76 : -74)); e.alarm(false); } });
      if (z < -100) { this.enter('square'); g.checkpoint(2); }
    } else if (this.stage === 'square' && z < -133.5) { this.enter('tunnel'); g.checkpoint(3); }
    else if (this.stage === 'tunnel' && z < -194.5) { this.enter('plaza'); g.checkpoint(4); }
    else if (this.stage === 'hold') {
      const k = clamp(this.clock / 52, 0, 1);
      this.draw(['MERIDIAN RELAY', 'RECEIVING RECORDS'], k * 0.7);
      g.hud.objective(`Hold the relay, ${Math.round(k * 70)}%`, 'Stay alive until the records are through');
      const left = this.enemies.length + this.spawns.length;
      if ((k >= 1 && left <= 1) || (this.clock > 50 && left === 0) || this.clock > 95) { this.callWarden(); g.checkpoint(6); }
    } else if (this.stage === 'warden') this.draw(['MERIDIAN RELAY', 'SIGNAL BLOCKED'], 0.7); else if (this.stage === 'finish') this.draw(['MERIDIAN RELAY', 'RECORDS READY'], 1);
    this.surge = damp(this.surge, this.stage === 'warden' ? 0.35 : this.stage === 'hold' ? 0.2 : 0, 0.6, dt);
    g.hud.boss(this.boss?.alive ? this.boss.name : null, this.boss ? this.boss.health / this.boss.maxHealth : 0);
  }

  /** The live cable in front of the lever on the left. */
  private hazard(dt: number) {
    const h = PLACES.hazard, p = this.g.player, d = Math.hypot(p.pos.x - h.x, p.pos.z - h.z), a = this.arc.geometry.attributes.position as THREE.BufferAttribute;
    this.arc.visible = d < 60;
    if (!this.arc.visible) return;
    if (Math.random() < 0.5) {
      for (let k = 0; k < 5; k++) {
        const from = v(h.x + 0.4, 0.4 + Math.random() * 2.2, h.z), to = v(h.x + (Math.random() - 0.5) * 2.4, Math.random() * 3.8, h.z + (Math.random() - 0.5) * h.wide), prev = from.clone();
        for (let i = 0; i < 6; i++) { const q = from.clone().lerp(to, (i + 1) / 6); if (i < 5) q.add(v((Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4)); const n = (k * 6 + i) * 2; a.setXYZ(n, prev.x, prev.y, prev.z); a.setXYZ(n + 1, q.x, q.y, q.z); prev.copy(q); }
      }
      a.needsUpdate = true;
    }
    this.zapWait -= dt;
    if (this.zapWait <= 0) { this.zapWait = 0.18 + Math.random() * 0.5; this.g.audio.zap(v(h.x, 1, h.z), 0.5); if (d < 26) this.g.engine.flash(v(h.x, 1.6, h.z), CYAN, 14, 14, 1); }
    if (Math.abs(p.pos.x - h.x) < 1.25 && Math.abs(p.pos.z - h.z) < h.wide / 2) {
      if (p.suit.shield) p.suit.energy = Math.max(0, p.suit.energy - 14 * dt);
      else { this.g.hurt(38 * dt, null); this.once('cable', () => this.g.hud.toast(`The cable is live. Use the shield${this.g.touchMode ? '' : ` (${this.g.key('shield')})`}`)); }
    }
  }

  override get tension() { return this.stage === 'warden' ? 1 : this.threat() >= 2 ? 0.85 : lerp(0, 0.25, this.threat()); }
}
