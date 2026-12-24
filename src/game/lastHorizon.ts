import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../core/math';
import { Drone } from '../enemies/drone';
import type { Enemy } from '../enemies/enemy';
import { Guard } from '../enemies/guard';
import { Halo } from '../enemies/halo';
import { Horizon, type Prism } from '../enemies/horizon';
import { Paladin } from '../enemies/paladin';
import { Scout } from '../enemies/scout';
import { Turret } from '../enemies/turret';
import { texture } from '../render/assets';
import { buildRig, sheetMaterial } from '../render/models';
import type { WeaponName } from '../player/weapon';
import { CYAN, GOLD, GREEN, ORANGE, moving, surface, type Surface } from '../render/look';
import type { Marker } from '../ui/hud';
import { PLACES5, type Summit } from '../world/horizon';
import { Circuit } from './circuit';
import type { Game } from './game';
import { Mission, Terminal, type Checkpoint, type Use } from './mission';
import { ENDING5_CLOSE, ENDING5_OPEN, LINES5, LOGS5 } from './story';

type Stage = 'plaza' | 'hall' | 'circuit' | 'lift' | 'ride' | 'roofs' | 'climb' | 'horizon' | 'finish' | 'over';
const ALL: WeaponName[] = ['pistol', 'rifle', 'cannon', 'rail', 'bow'];
export const CHECKPOINTS5: Checkpoint<Stage>[] = [
  { name: 'Station forecourt', x: 0, z: 10, yaw: 0, stage: 'plaza', weapons: ALL },
  { name: 'Turbine hall', x: 0, z: -54.6, yaw: 0, stage: 'hall', weapons: ALL },
  { name: 'Above the clouds', x: 12, z: -131.4, yaw: 0.5, stage: 'roofs', weapons: ALL },
  { name: 'The last horizon', x: 0, z: -242, yaw: 0, stage: 'horizon', weapons: ALL },
  { name: 'After Horizon', x: 0, z: -276, yaw: 0, stage: 'finish', weapons: ALL },
];
const RIDE = 21, UP = 12.4, FALL = 17, PEOPLE = 26;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const NOISE = 'float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.2))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }';

export class LastHorizon extends Mission {
  readonly number = 5;
  readonly checkpoints = CHECKPOINTS5;
  override stage: Stage = 'plaza';
  circuit = new Circuit([1, 1, 3, 2, 1, 3, 1, 2, 1]);
  private tiles: Array<{ root: THREE.Group; plate: Surface; wire: Surface }> = []; private exit: Surface;
  /** Tile in the middle of the view, or -1. */
  aimed = -1;
  private walls: Array<{ mesh: THREE.Mesh; z: number; phase: number }> = []; private shock = 0;
  private button = new Terminal(PLACES5.button.x, 0, PLACES5.button.z, -Math.PI / 2); private ride = 0;
  private pads: Array<{ ring: Surface; tip: Surface; wait: number }> = []; private safe = v(0, 0, 0); private safeWait = 0;
  private gust = 6; private blown = 0;
  /** Anchors already released; kept over a death and in the save. */
  released = new Set<number>(); private cables: THREE.Mesh[] = []; private levers: Surface[] = [];
  prisms: Prism[] = PLACES5.prisms.map((p) => ({ ...p, ready: true })); private crystals: Array<{ m: Surface; wait: number }> = [];
  private door = new THREE.Group(); private doorSize = 0; private people = new THREE.Group(); private walk = 0; private closing = false;
  private plates: Surface[] = [];
  boss: Horizon | null = null; private reached = 1; private left = Infinity;

  constructor(g: Game, private s: Summit) {
    super(g);
    const solid = s.level.solid, dark = moving(surface({ color: 0x24262b, roughness: 0.4, metalness: 0.5 }));
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = this.props) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
    const lamp = (c: THREE.Color, k = 1) => moving(surface({ color: 0x0a0a0a, emissive: c, emissiveIntensity: k }));

    // Circuit: nine plates with a conductor each.
    const w = PLACES5.wall, bar = 0.2;
    for (let i = 0; i < 9; i++) {
      const root = new THREE.Group(), plate = moving(surface({ color: 0x3a3e46, emissive: GOLD, emissiveIntensity: 0, roughness: 0.4, metalness: 0.4 })), wire = lamp(ORANGE, 0.5), half = w.size / 2 - 0.05;
      add(new THREE.BoxGeometry(w.size - 0.1, w.size - 0.1, 0.12), plate, 0, 0, 0, root);
      if (this.circuit.shape(i) === 'straight') add(new THREE.BoxGeometry(half * 2, bar, 0.1), wire, 0, 0, 0.09, root);
      else { add(new THREE.BoxGeometry(bar, half + bar / 2, 0.1), wire, 0, half / 2 - bar / 4, 0.09, root); add(new THREE.BoxGeometry(half, bar, 0.1), wire, half / 2, 0, 0.09, root); }
      root.position.set(w.x + ((i % 3) - 1) * w.size, w.y - (Math.floor(i / 3) - 1) * w.size, w.z + 0.24); this.props.add(root); this.tiles.push({ root, plate, wire });
    }
    const side = w.size * 1.5; add(new THREE.BoxGeometry(0.7, bar, 0.1), lamp(GOLD, 3), w.x - side - 0.36, w.y, w.z + 0.32);
    this.exit = lamp(ORANGE, 1); add(new THREE.BoxGeometry(0.4, bar, 0.1), this.exit, w.x + side + 0.2, w.y - w.size, w.z + 0.32); add(new THREE.SphereGeometry(0.24, 20, 14), this.exit, w.x + side + 0.5, w.y - w.size, w.z + 0.36);

    // Currents between the pillars.
    const arc = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: g.time },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vUv; uniform float uTime; ${NOISE}
        void main(){ float k = 0.; for (int i = 0; i < 4; i++) { float f = float(i), y = .14 + f * .24 + (n(vec2(vUv.x * 7. + f * 9., uTime * 9. + f * 5.)) - .5) * .26 + (n(vec2(vUv.x * 26., uTime * 17. + f)) - .5) * .07; k += .006 / (abs(vUv.y - y) + .003); }
        gl_FragColor = vec4(vec3(.25, .8, 1.) * min(k, 3.) * .8 + vec3(.02, .08, .12), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    PLACES5.barriers.forEach((z, i) => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), arc); mesh.position.set(0, 1.5, z); this.props.add(mesh); this.walls.push({ mesh, z, phase: i * 1.5 }); });
    this.props.add(this.button.root); solid.add(PLACES5.button.x, 0.9, PLACES5.button.z, 0.9, 1.8, 0.9);

    for (const p of PLACES5.pads) {
      const ring = moving(surface({ map: texture('pad'), emissiveMap: texture('pad-e'), emissive: 0xffffff, emissiveIntensity: 2.4, roughness: 0.5, metalness: 0.2 })), tip = lamp(GOLD, 2.4); this.pads.push({ ring, tip, wait: 0 });
      add(new THREE.CylinderGeometry(1.5, 1.6, 0.1, 44, 1, true), dark, p.x, 0.05, p.z); add(new THREE.CircleGeometry(1.5, 44).rotateX(-Math.PI / 2), ring, p.x, 0.1, p.z);
      // A pointer to the landing place.
      const a = Math.atan2(p.tx - p.x, p.tz - p.z), o = add(new THREE.ConeGeometry(0.16, 0.42, 3).rotateX(Math.PI / 2), tip, p.x + Math.sin(a) * 1.85, 0.1, p.z + Math.cos(a) * 1.85); o.rotation.y = a; o.scale.y = 0.3;
    }

    // Anchors: claws that hold a cable of light running up to the crown.
    const rope = new THREE.MeshBasicMaterial({ color: GOLD.clone().multiplyScalar(2.6), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    for (const p of PLACES5.anchors) {
      const m = moving(sheetMaterial('anchor', { emissiveIntensity: 2 })), o = buildRig('anchor', m).root, yaw = Math.atan2(-(PLACES5.heart.x - p.x), -(PLACES5.heart.z - p.z)); this.levers.push(m);
      o.position.set(p.x, 0.93, p.z); o.rotation.y = yaw; this.props.add(o); solid.add(p.x, 0.9, p.z, 1.5, 1.8, 3.1, yaw);
      const a = v(0, 0.1, -1.2).applyAxisAngle(v(0, 1, 0), yaw).add(v(p.x, 0.93, p.z)), b = v(PLACES5.heart.x, 13, PLACES5.heart.z), c = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), rope);
      c.position.copy(a); c.lookAt(b); c.scale.z = a.distanceTo(b); c.frustumCulled = false; this.props.add(c); this.cables.push(c);
    }
    for (const p of PLACES5.prisms) {
      const m = moving(sheetMaterial('prism', { roughness: 0.3, emissiveIntensity: 1.6 })), o = buildRig('prism', m).root; o.position.set(p.x, 1.75, p.z); o.rotation.y = Math.atan2(p.x, p.z + 262); this.props.add(o); this.crystals.push({ m, wait: 0 });
      solid.add(p.x, 1.5, p.z, 1.3, 3, 1.3, 0, true);
    }

    // The door, and the people who come out of it.
    const gate = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: g.time }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vUv; uniform float uTime; ${NOISE} void main(){ vec2 p = (vUv - .5) * 2.; float r = length(p), a = atan(p.y, p.x); float k = n(vec2(r * 5. - uTime * .7, sin(a * 3. + r * 3.) * 2. + 4.)) * .6 + n(vec2(r * 12. - uTime * 1.6, sin(a * 5.) * 3. + 9.)) * .4;
        gl_FragColor = vec4(mix(vec3(.62, .3, .08), vec3(.95, .72, .42), smoothstep(1., .1, r)) * (.35 + .8 * k), smoothstep(1., .93, r) * .96);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.door.add(new THREE.Mesh(new THREE.CircleGeometry(4.6, 64), gate)); const rim = lamp(GOLD, 4); add(new THREE.TorusGeometry(4.7, 0.14, 12, 90), rim, 0, 0, 0, this.door); add(new THREE.TorusGeometry(5.1, 0.05, 8, 90), rim, 0, 0, 0, this.door);
    this.door.position.set(PLACES5.heart.x, 4.4, PLACES5.heart.z); this.door.visible = false; this.props.add(this.door);
    // Ten outlines on one strip; every person is a card that turns to the camera.
    const light = new THREE.MeshBasicMaterial({ map: texture('people'), color: new THREE.Color(1.12, 0.96, 0.7), transparent: true, opacity: 0.94, depthWrite: false, side: THREE.DoubleSide });
    const cards = Array.from({ length: 10 }, (_, k) => { const g = new THREE.PlaneGeometry(0.98, 1.96).translate(0, 0.97, 0), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, (k + u.getX(i)) / 10); return g; });
    for (let i = 0; i < PEOPLE; i++) this.people.add(new THREE.Mesh(cards[(i * 7 + 4) % 10], light));
    this.people.visible = false; this.props.add(this.people);

    const q = PLACES5.altar, desk = buildRig('altar', moving(sheetMaterial('altar', { emissiveIntensity: 1.6 }))).root;
    // The back of the console looks away from the city, the plates are on the side of the player.
    desk.position.set(q.x, 0.02, q.z); desk.rotation.y = Math.PI; this.props.add(desk); solid.add(q.x, 0.7, q.z, 2.9, 1.4, 1.2);
    for (const e of [-0.61, 0.61]) { const m = lamp(e < 0 ? new THREE.Color(1, 0.96, 0.88) : GOLD, 0.3); this.plates.push(m); add(new THREE.CylinderGeometry(0.27, 0.29, 0.07, 34), m, q.x + e, 1.46, q.z); }
  }

  // ---- setting up ----------------------------------------------------------------------------------

  start(index: number) {
    const cp = CHECKPOINTS5[index], g = this.g, d = this.s.doors;
    this.clear();
    g.player.place(cp.x, cp.z, cp.yaw, cp.y ?? 0); g.player.suit.reset(); g.player.suit.online = true; g.weapon.reset(cp.weapons);
    this.released.clear(); if (index === 2) for (const r of g.progress.current?.extra ?? []) if (r < 2) this.released.add(r);
    if (index > 2) this.released = new Set([0, 1]);
    if (index < 3 || !g.stats.deaths) { this.reached = 1; this.left = Infinity; }
    this.circuit = new Circuit([1, 1, 3, 2, 1, 3, 1, 2, 1]); this.tiles.forEach((t, i) => { t.root.rotation.z = -this.circuit.turns[i] * (Math.PI / 2); });
    this.ride = this.shock = this.blown = 0; this.gust = 6; this.safe.copy(g.player.pos); this.doorSize = 0; this.walk = 0; this.ending = null; this.epilogue = ''; this.closing = false;
    this.prisms.forEach((p) => { p.ready = true; }); for (const c of this.crystals) c.wait = 0; for (const p of this.pads) p.wait = 0;
    this.cables.forEach((c, i) => { c.visible = !this.released.has(i); });
    for (const o of Object.values(d)) o.set(false, true);
    d.gate.set(index === 1, true); d.roof.set(index === 2, true);
    g.nav.rebuild(); this.buildUses(); this.populate(index); this.enter(cp.stage);
  }
  override clear() { super.clear(); this.boss = null; this.people.visible = false; if (this.stage !== 'over') this.door.visible = false; this.g.hud.boss(null, 0); }

  private populate(i: number) {
    const a = this.arena, S = (e: Enemy) => this.spawn(e);
    if (i === 0) {
      S(new Guard(a, -6, -16, [{ x: -6, z: -16 }, { x: -6, z: -28 }], Math.PI)); S(new Guard(a, 6, -26, [{ x: 6, z: -26 }, { x: 6, z: -12 }], Math.PI)); S(new Drone(a, 0, 5, -30, [{ x: -12, z: -28 }, { x: 12, z: -26 }], 7)); S(new Scout(a, -16, -28, [{ x: -16, z: -26 }, { x: -20, z: -10 }], Math.PI));
      S(new Paladin(a, 0, -42, [{ x: -3, z: -42 }, { x: 4, z: -42 }], Math.PI)); S(new Turret(a, 21, -46, Math.PI * 0.75, 0));
    }
    if (i <= 1) {
      S(new Guard(a, -17, -74, [{ x: -17, z: -66 }, { x: -17, z: -96 }], Math.PI)); S(new Guard(a, 17, -84, [{ x: 17, z: -94 }, { x: 17, z: -64 }], Math.PI)); S(new Drone(a, 0, 7, -86, [{ x: 0, z: -74 }, { x: 0, z: -100 }], 9)); S(new Paladin(a, 0, -108, [{ x: -8, z: -110 }, { x: 8, z: -110 }], Math.PI));
    }
    if (i === 2) this.guardRoofs();
  }
  private guardRoofs() {
    const a = this.arena;
    this.spawn(new Drone(a, 0, 5, -140, [{ x: -10, z: -140 }, { x: 10, z: -144 }], 7));
    if (!this.released.has(0)) { this.spawn(new Halo(a, -22, 5, -176, [{ x: -28, z: -178 }, { x: -16, z: -178 }], 7)); this.spawn(new Guard(a, -22, -178, [{ x: -28, z: -179 }, { x: -16, z: -179 }], Math.PI)); }
    if (!this.released.has(1)) { this.spawn(new Paladin(a, 22, -178, [{ x: 28, z: -178 }, { x: 16, z: -179 }], Math.PI)); this.spawn(new Drone(a, 22, 5, -172, [{ x: 28, z: -170 }, { x: 16, z: -176 }], 7)); }
    this.spawn(new Halo(a, 0, 5, -214, [{ x: -5, z: -212 }, { x: 5, z: -212 }], 7)); this.spawn(new Guard(a, 0, -216, [{ x: -3, z: -217 }, { x: 3, z: -217 }], Math.PI));
  }

  private buildUses() {
    const g = this.g, U = (u: Use) => this.uses.push(u);
    U({ at: v(0, 1.6, -50.4), reach: 3, label: 'Put your hand on the gate', scan: 'Station gate', ready: () => this.stage === 'plaza', use: () => { this.s.doors.gate.set(true); g.audio.boot(); g.audio.door(v(0, 3, -51)); this.enter('hall'); g.checkpoint(1); } });
    U({ at: v(PLACES5.button.x, 1.4, PLACES5.button.z), reach: 2.7, label: 'Start the lift', scan: 'Lift control', ready: () => this.stage === 'lift', use: () => this.startRide() });
    PLACES5.anchors.forEach((p, i) => U({ at: v(p.x, 1.3, p.z), reach: 2.9, label: 'Release the anchor', scan: `Light anchor ${i + 1}`, ready: () => this.stage === 'roofs' && !this.released.has(i), use: () => this.release(i) }));
    const q = PLACES5.altar, end = (close: boolean) => { this.closing = close; this.ending = close ? ENDING5_CLOSE : ENDING5_OPEN; this.epilogue = close ? 'Everybody is home, and the door is closed. You stood on the roof until the sun was up.' : 'Everybody is home, and the door stays open. Somebody has to say hello first.'; this.enter('over'); this.surge = 1; g.audio.boot(); g.win(); };
    U({ at: v(q.x - 0.61, 1.3, q.z), reach: 2.6, label: 'Leave the door open for good', scan: 'Plate: open', ready: () => this.stage === 'finish', use: () => end(false) });
    U({ at: v(q.x + 0.61, 1.3, q.z), reach: 2.6, label: 'Bring everybody home, then close it', scan: 'Plate: close', ready: () => this.stage === 'finish', use: () => end(true) });
    this.placeLogs(LOGS5, PLACES5.logs); this.placeSupplies(PLACES5.supplies);
  }

  /** The circuit is worked from a distance: whatever tile is in the middle of the view turns. */
  override near() {
    this.aimed = -1;
    if (this.stage === 'circuit') {
      const p = this.g.player, f = p.forward(), w = PLACES5.wall, t = (w.z + 0.3 - p.eye.z) / f.z;
      if (f.z < -0.1 && t > 0 && t < 13) {
        const i = Math.floor((p.eye.x + f.x * t - w.x) / w.size + 1.5), j = Math.floor((w.y - p.eye.y - f.y * t) / w.size + 1.5);
        if (i >= 0 && j >= 0 && i < 3 && j < 3) { const n = this.aimed = j * 3 + i; return { label: 'Turn the tile', use: () => this.turn(n) }; }
      }
    }
    return super.near();
  }

  // ---- story steps ---------------------------------------------------------------------------------

  private set(text: string, hint: string, goal: THREE.Vector3 | null) { this.g.hud.objective(text, hint); this.goal = goal; this.g.audio.objective(); }
  private roofText() {
    const p = this.g.player.pos, open = PLACES5.anchors.map((q, i) => ({ q, i })).filter(({ i }) => !this.released.has(i)).sort((a, b) => Math.abs(a.q.x - p.x) - Math.abs(b.q.x - p.x))[0];
    this.g.hud.objective(`Release the anchors, ${this.released.size} of 2`, 'Step on a launch pad to cross'); this.goal = open ? v(open.q.x, 2.4, open.q.z) : null;
  }
  private enter(stage: Stage) {
    this.stage = stage;
    switch (stage) {
      case 'plaza': this.set('Reach the station gate', 'Straight ahead, across the square', v(0, 3.4, -50)); this.say(LINES5.plaza, 1); this.say(LINES5.hello, 9); this.say(LINES5.who, 9.5); break;
      case 'hall': this.set('Cross the turbine hall', 'Wait for a gap in the current, or go round', v(0, 3, -112)); this.say(LINES5.gate, 0.3, true); this.say(LINES5.hall, 1); break;
      case 'circuit': this.set('Repair the circuit', 'Look at a tile and turn it. The current has to reach the lamp', null); this.say(LINES5.circuit, 0.4, true); break;
      case 'lift': this.set('Take the lift to the roof', 'Behind the door on the right', v(PLACES5.button.x, 2.1, PLACES5.button.z)); this.say(LINES5.lift, 0.2, true); break;
      case 'roofs': this.roofText(); this.g.audio.objective(); this.say(LINES5.roofs, 0.8, true); this.say(LINES5.pads, 1.4); if (this.released.size === 2) this.enter('climb'); break;
      case 'climb': this.set('Get to the top', 'The pads at the far edge are open', v(0, 3, -212)); break;
      case 'horizon': this.callHorizon(); break;
      case 'finish': this.set('Decide what happens to the door', 'Two plates on the console at the back', v(PLACES5.altar.x, 2.4, PLACES5.altar.z)); this.say(LINES5.dead, 1.4, true); this.say(LINES5.choice, 3); this.door.visible = true; this.g.audio.boom(); break;
      case 'over': this.g.hud.objective(''); this.goal = null; break;
      default: break;
    }
  }

  private turn(i: number) {
    const g = this.g;
    if (this.circuit.turn(i)) { g.audio.boot(); this.s.doors.lift.set(true); g.audio.door(v(12, 2, -118)); this.enter('lift'); } else g.audio.mode();
  }
  private startRide() {
    const g = this.g; this.stage = 'ride'; this.ride = 0.01; this.goal = null; this.s.doors.lift.set(false);
    g.audio.door(v(12, 2, -118)); g.audio.boom(); g.player.shake(0.8, 0.8); this.say(LINES5.ride1, 1, true); this.say(LINES5.ride2, 2); this.say(LINES5.ride3, 3);
    for (const e of [...this.enemies]) if (e.alive) e.remove();
  }
  private riding(dt: number) {
    if (this.stage !== 'ride') return;
    const g = this.g, k = (this.ride += dt) / RIDE; if (Math.random() < dt * 2) g.player.shake(0.08, 0.3);
    g.hud.objective(`Floor ${Math.min(140, Math.round(k * 140))}`, 'On the way up');
    if (this.ride < RIDE) return;
    this.s.doors.roof.set(true); g.audio.door(v(12, 2, -128)); g.player.shake(0.8, 0.5); this.guardRoofs(); this.enter('roofs'); g.checkpoint(2, []);
  }
  private release(i: number) {
    const g = this.g, p = PLACES5.anchors[i], a = this.arena;
    this.released.add(i); this.cables[i].visible = false; g.particles.burst(v(p.x, 1.6, p.z), GOLD, 1.4); this.engineFlash(v(p.x, 2, p.z)); g.audio.boom(); g.player.shake(1.4, 0.7); g.checkpoint(2, [...this.released]);
    const s = Math.sign(p.x), wave = (e: Enemy) => this.spawn(e).alarm(false);
    this.spawns.push({ at: this.clock + 1.6, make: () => { wave(new Halo(a, p.x, 9, p.z - 9, [], 7)); wave(new Drone(a, p.x + s * 12, 8, p.z, [], 7)); } });
    if (this.released.size === 2) { this.say(LINES5.anchor2, 0.6, true); this.enter('climb'); } else { this.say(LINES5.anchor1, 0.6, true); this.roofText(); }
  }
  private engineFlash(p: THREE.Vector3) { this.g.engine.flash(p, GOLD, 90, 4, 1); }

  private callHorizon() {
    const g = this.g;
    this.set('Stop Horizon', 'Stand behind a crystal when it aims at you', null); this.say(LINES5.boss, 0.6, true); this.say(LINES5.prism, 3);
    for (const e of [...this.enemies]) if (e.alive) e.remove(); this.enemies.length = 0; this.spawns = []; g.audio.boom(); g.player.shake(1.6, 1);
    const b = this.boss = this.spawn(new Horizon(this.arena, PLACES5.heart, this.prisms)), aim = 'Stand behind a crystal when it aims at you';
    b.resume(this.reached, Math.min(b.maxHealth, this.left));
    b.onPrism = (p) => { const i = this.prisms.indexOf(p); p.ready = false; this.crystals[i].wait = 15; g.particles.burst(v(p.x, 2, p.z), GOLD, 1.2); };
    b.onOpen = () => { this.once('open', () => this.say(LINES5.open, 0, true)); g.hud.objective('Stop Horizon', 'It is blind, shoot the eye'); };
    b.onLance = () => { g.hud.objective('Stop Horizon', aim); };
    b.onStorm = () => { this.once('storm', () => this.say(LINES5.storm, 0, true)); g.hud.objective('Stop Horizon', 'Shield on, or run towards it'); };
    b.onCall = () => { if (this.enemies.filter((e) => e.alive).length > 2) return; const s = Math.random() < 0.5 ? -1 : 1; this.spawn(new Halo(this.arena, s * 16, 9, -262, [], 7)).alarm(false); };
    b.onPhase = (n) => { this.reached = n; this.say(n === 2 ? LINES5.again : LINES5.last, 0, true); g.hud.objective('Stop Horizon', aim); };
    b.onDeath = () => { this.kills++; g.audio.boom(); g.player.shake(2.6, 1.4); g.blink('#ffe9b8'); this.spawns = []; for (const e of this.enemies) if (e.alive && e !== b) e.damage(999, null, g.player.pos); this.enter('finish'); g.checkpoint(4); };
  }

  // ---- every frame ---------------------------------------------------------------------------------

  private currents(dt: number) {
    const g = this.g, p = g.player; this.shock -= dt;
    for (const w of this.walls) {
      const t = (this.clock + w.phase) % 4.6, on = t < 2.3; w.mesh.visible = on || (t > 4.1 && Math.sin(this.clock * 60) > 0.5);
      if (on && this.shock <= 0 && Math.abs(p.pos.z - w.z) < 0.5 && Math.abs(p.pos.x) < 6) { this.shock = 0.6; const s = p.pos.z > w.z ? 1 : -1; p.vel.z = s * 7; g.hurt(15, v(p.pos.x, 1, w.z)); g.audio.enemy('stun', p.pos, 0.8); g.particles.sparks(v(p.pos.x, 1.2, w.z), { x: 0, y: 0.3, z: s }, CYAN, 22, 6); }
    }
  }
  /** Launch pads, the wind on the bridge, and the way back after a fall. */
  private heights(dt: number) {
    const g = this.g, p = g.player;
    PLACES5.pads.forEach((q, i) => {
      const k = this.pads[i], open = !q.locked || this.released.size === 2; k.wait = Math.max(0, k.wait - dt);
      k.tip.emissive.copy(open ? GOLD : ORANGE); k.ring.emissive.setHex(open ? 0xffffff : 0xff5a20); k.tip.emissiveIntensity = k.ring.emissiveIntensity = open ? 1.1 + Math.sin(this.clock * 4 - i) * 0.4 : 0.2;
      if (!open || k.wait > 0 || !p.grounded || Math.hypot(p.pos.x - q.x, p.pos.z - q.z) > 1.15) return;
      k.wait = 1.5; const time = (2 * UP) / FALL; p.launch((q.tx - q.x) / time, UP, (q.tz - q.z) / time);
      g.audio.enemy('leap', p.pos, 1.5); g.audio.shock(); p.shake(0.6, 0.3); g.particles.flash(v(q.x, 0.4, q.z), GOLD, 2); for (let n = 0; n < 3; n++) g.particles.puff(v(q.x, 0.3, q.z), 3, 0.8, 0.5, 0.6);
    });
    this.safeWait -= dt;
    if (p.grounded && this.safeWait <= 0 && g.solid.onLand(p.pos.x, p.pos.z, 1)) { this.safe.copy(p.pos); this.safeWait = 0.3; }
    if (p.pos.y < -11) {
      const { x, y, z } = this.safe, yaw = p.yaw, pitch = p.pitch; p.place(x, z, yaw, y); p.pitch = pitch; g.blink('#ffffff'); g.audio.enemy('leap', p.pos, 1);
      this.once('fall', () => this.say(LINES5.fall, 0.3, true)); g.hurt(24, null);
    }
    const bridge = Math.abs(p.pos.x) < 10.4 && Math.abs(p.pos.z + 176) < 2 && p.pos.y > -1;
    if (bridge || this.blown > 0) {
      this.once('wind', () => { this.gust = 1.4; this.say(LINES5.wind, 0, true); }); this.gust -= dt;
      if (this.gust <= 0) { this.gust = 5.5; this.blown = 1.5; g.audio.enemy('leap', v(p.pos.x, 2, p.pos.z - 6), 1.4); }
      if ((this.blown > 0 || this.gust < 0.8) && Math.random() < dt * 50) g.particles.puff(v(p.pos.x + (Math.random() - 0.5) * 8, Math.random() * 2.4, p.pos.z - 4), 1, 0.35, 0.5, 0.2);
    }
    this.blown = Math.max(0, this.blown - dt);
    if (this.blown > 0 && bridge && !p.suit.shield) p.vel.z += 20 * dt;
    const storm = this.boss?.alive ? this.boss.storm : 0;
    if (storm > 0 && !p.suit.shield && p.grounded) { const x = p.pos.x - PLACES5.heart.x, z = p.pos.z - PLACES5.heart.z, l = Math.hypot(x, z) || 1; p.vel.x += (x / l) * storm * 46 * dt; p.vel.z += (z / l) * storm * 46 * dt; }
  }
  private show(dt: number) {
    const flow = this.stage === 'circuit' || this.stage === 'hall' || this.stage === 'plaza' ? this.circuit.flow : { tiles: [0, 1, 2, 3, 4, 5, 7, 8], done: true };
    this.tiles.forEach((t, i) => {
      const lit = flow.tiles.includes(i); t.root.rotation.z = dampAngle(t.root.rotation.z, -this.circuit.turns[i] * (Math.PI / 2), 16, dt);
      t.wire.emissive.copy(lit ? GOLD : ORANGE); t.wire.emissiveIntensity = damp(t.wire.emissiveIntensity, lit ? 4 : 0.35, 9, dt); t.plate.emissiveIntensity = damp(t.plate.emissiveIntensity, this.aimed === i ? 0.22 : 0, 14, dt);
    });
    this.exit.emissive.copy(flow.done ? GREEN : ORANGE); this.exit.emissiveIntensity = flow.done ? 4 : 0.7 + Math.sin(this.clock * 5) * 0.4;
    this.levers.forEach((m, i) => { m.emissiveIntensity = this.released.has(i) ? 0.1 : 2 + Math.sin(this.clock * 4 + i); });
    this.crystals.forEach((c, i) => { c.wait = Math.max(0, c.wait - dt); this.prisms[i].ready = c.wait <= 0; c.m.emissiveIntensity = damp(c.m.emissiveIntensity, c.wait > 0 ? 0.02 : 1.7 + Math.sin(this.clock * 3 + i) * 0.5, 5, dt); });
    this.plates.forEach((m, i) => { m.emissiveIntensity = this.stage === 'finish' ? 1.3 + Math.sin(this.clock * 3 + i * 3) * 0.5 : 0.2; });
    this.button.draw(this.stage === 'lift' ? ['ROOF LIFT', 'READY'] : this.stage === 'ride' ? ['ROOF LIFT', 'GOING UP'] : ['ROOF LIFT', 'NO POWER'], this.stage === 'ride' ? clamp(this.ride / RIDE, 0, 1) : -1, '#ffe2a6');
  }
  private portal(dt: number, size: number) { this.doorSize = damp(this.doorSize, size, 1.4, dt); this.door.visible = this.doorSize > 0.01; this.door.scale.setScalar(Math.max(0.001, this.doorSize)); this.door.children[1].rotation.z += dt * 0.2; }

  override markers(): Marker[] {
    const list = super.markers(), p = this.g.player.pos;
    if (this.stage === 'horizon' && this.boss && !this.boss.open) this.prisms.forEach((q) => { if (q.ready) list.push({ at: v(q.x, 3.8, q.z), text: 'Crystal', kind: 'goal' }); });
    if (this.stage === 'roofs' || this.stage === 'climb') PLACES5.pads.forEach((q) => { if ((!q.locked || this.released.size === 2) && Math.hypot(q.x - p.x, q.z - p.z) < 27) list.push({ at: v(q.x, 1.2, q.z), text: 'Pad', kind: 'item' }); });
    return list;
  }

  /** The ending: the door is open and people walk out of it. */
  override film(dt: number) {
    if (this.stage !== 'over') return;
    this.walk += dt; this.people.visible = true;
    const gone = this.closing && this.walk > 18, eye = this.g.engine.camera.position;
    this.people.children.forEach((o, i) => {
      const out = this.walk * 1.05 - i * 0.62, x = Math.sin(i * 12.99) * (1.6 + Math.max(0, out) * 0.32), stop = 13 + (i % 5) * 1.6, z = PLACES5.heart.z + Math.min(out, stop), k = clamp(out * 0.8, 0, 1), go = out < stop ? 1 : 0;
      o.position.set(x, Math.abs(Math.sin(out * 3 + i)) * 0.05 * go, z); o.rotation.set(0, Math.atan2(eye.x - x, eye.z - z), Math.sin(out * 3 + i) * 0.03 * go, 'YXZ'); o.scale.setScalar(Math.max(k, 0.001));
    });
    this.portal(dt, gone ? 0 : 1);
  }

  override update(dt: number) {
    super.update(dt);
    const g = this.g, p = g.player.pos;
    let moved = false; for (const d of Object.values(this.s.doors)) moved = d.update(dt) || moved; if (moved) g.nav.rebuild();
    if (this.stage === 'hall' && p.z < -101) this.enter('circuit');
    if ((this.stage === 'climb' || this.stage === 'roofs') && p.z < -238 && g.player.grounded && p.y > -1) { g.checkpoint(3); this.enter('horizon'); }
    if (this.enemies.some((e) => e instanceof Paladin && e.mood === 'attack')) this.once('paladin', () => this.say(LINES5.paladin, 0, true));
    if (this.enemies.some((e) => e instanceof Halo && e.mood === 'attack') && this.stage !== 'horizon') this.once('halo', () => this.say(LINES5.halo, 0, true));
    this.currents(dt); this.riding(dt); this.heights(dt); this.show(dt); this.portal(dt, this.stage === 'finish' || this.stage === 'over' ? 0.6 : 0);
    if (this.boss?.alive) this.left = this.boss.health;
    g.hud.boss(this.boss?.alive ? this.boss.name : null, this.boss ? this.boss.health / this.boss.maxHealth : 0);
  }
  override get tension() { return this.stage === 'horizon' ? 1 : super.tension; }
}
