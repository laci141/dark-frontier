// What all missions share: things to use, machines, radio lines, markers and pick-ups.
import * as THREE from 'three';
import { clamp, lerp } from '../core/math';
import { Drone } from '../enemies/drone';
import type { Arena, Enemy } from '../enemies/enemy';
import { WEAPONS, type WeaponName } from '../player/weapon';
import { modelData } from '../render/assets';
import { CYAN, moving, surface, type Surface } from '../render/look';
import { disposeTree } from '../render/dispose';
import { buildRig, sheetMaterial } from '../render/models';
import type { Marker } from '../ui/hud';
import type { Game } from './game';
import type { Line, Log, Shot } from './story';

export interface Use { at: THREE.Vector3; reach: number; label: string; scan: string; ready: () => boolean; use: () => void; hidden?: () => boolean; object?: THREE.Object3D }
/** Where Continue starts: position, look direction, weapons carried. */
export interface Checkpoint<S extends string = string> { name: string; x: number; z: number; yaw: number; stage: S; weapons: WeaponName[]; y?: number }
interface Place { x: number; y: number; z: number }
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A console with a live screen. */
export class Terminal {
  readonly root: THREE.Group;
  private pen: CanvasRenderingContext2D; private map: THREE.CanvasTexture; private shown = '';
  constructor(x: number, y: number, z: number, yaw = Math.PI) {
    this.root = buildRig('terminal', moving(sheetMaterial('terminal', { emissiveIntensity: 2.6 }))).root;
    this.root.position.set(x, y, z); this.root.rotation.y = yaw;
    const pts = modelData('terminal').points, c = document.createElement('canvas');
    c.width = 512; c.height = 288; this.pen = c.getContext('2d')!;
    this.map = new THREE.CanvasTexture(c); this.map.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(pts.screenSize[0], pts.screenSize[1]).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: this.map, color: new THREE.Color(1.5, 1.5, 1.5) }));
    screen.position.set(0, pts.screen[1], pts.screen[2] - 0.012);
    this.root.add(screen);
  }
  draw(lines: string[], share = -1, ink = '#a9f0fb') {
    const key = lines.join('|') + Math.round(share * 60) + ink;
    if (key === this.shown) return;
    this.shown = key;
    const p = this.pen;
    p.fillStyle = '#06181d'; p.fillRect(0, 0, 512, 288);
    p.fillStyle = 'rgba(140,230,245,.09)'; for (let y = 0; y < 288; y += 6) p.fillRect(0, y, 512, 2);
    p.fillStyle = ink; p.textAlign = 'center';
    lines.forEach((l, i) => { p.font = `600 ${i ? 34 : 44}px "Saira Condensed", sans-serif`; p.fillText(l, 256, 104 + i * 54); });
    if (share >= 0) { p.strokeStyle = ink; p.lineWidth = 3; p.strokeRect(70, 206, 372, 30); p.fillRect(76, 212, 360 * clamp(share, 0, 1), 18); }
    this.map.needsUpdate = true;
  }
}

export abstract class Mission {
  abstract readonly number: number;
  abstract readonly checkpoints: Checkpoint[];
  stage = '';
  readonly enemies: Enemy[] = [];
  protected uses: Use[] = [];
  protected props = new THREE.Group();
  protected spinning: Array<{ o: THREE.Object3D; y: number }> = [];
  protected spawns: Array<{ at: number; make: () => void }> = [];
  protected flags = new Set<string>();
  protected talk: Array<{ line: Line; at: number }> = [];
  protected clock = 0;
  goal: THREE.Vector3 | null = null;
  surge = 0;
  kills = 0;

  constructor(protected g: Game) { g.engine.scene.add(this.props); }

  protected get arena(): Arena { return this.g.arena; }
  /** @param urgent drops whatever is still waiting: warnings are useless when they come late. */
  protected say(line: Line, after = 0, urgent = false) { if (urgent) { this.talk = []; this.g.hushLine(); } this.talk.push({ line, at: this.clock + after }); }
  protected once(flag: string, fn: () => void) { if (!this.flags.has(flag)) { this.flags.add(flag); fn(); } }
  protected spawn<E extends Enemy>(e: E) { this.enemies.push(e); e.onDeath = () => { this.kills++; }; return e; }

  abstract start(index: number): void;
  onScan() { this.flags.add('scanned'); }
  /** Called after a weapon was picked up. */
  protected taken(_name: WeaponName) {}

  clear() {
    for (const e of this.enemies) e.remove();
    this.enemies.length = 0;
    for (const u of this.uses) if (u.object) disposeTree(u.object);
    this.uses = []; this.spinning = []; this.spawns = []; this.talk = []; this.surge = 0; this.clock = 0;
    this.flags.clear(); this.goal = null; this.g.weapon.targets = [];
  }

  protected pickup(name: WeaponName, at: { x: number; y: number; z: number }) {
    const o = buildRig(name, moving(sheetMaterial(name))).root;
    o.position.set(at.x, at.y + 0.42, at.z); o.scale.setScalar(name === 'rail' ? 0.85 : 1.1); o.rotation.z = 0.14;
    this.props.add(o); this.spinning.push({ o, y: at.y + 0.42 });
    const u: Use = { at: v(at.x, at.y + 0.4, at.z), reach: 2.6, label: `Take ${WEAPONS[name].label}`, scan: WEAPONS[name].label, object: o, ready: () => true, use: () => {
      this.drop(u); this.g.weapon.give(name); this.g.audio.recharge(true); this.g.hud.toast(`${WEAPONS[name].label}: ${WEAPONS[name].note.toLowerCase()}`);
      this.taken(name);
    } };
    this.uses.push(u);
  }
  protected drop(u: Use) { if (u.object) disposeTree(u.object); this.uses = this.uses.filter((k) => k !== u); this.spinning = this.spinning.filter((s) => s.o !== u.object); }

  protected placeLogs(logs: Log[], places: Place[]) {
    const g = this.g;
    places.forEach((l, n) => {
      const log = logs[n], heard = g.progress.logs.includes(log.id);
      const o = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.03), moving(surface({ color: 0x20282c, emissive: heard ? 0x203038 : CYAN.getHex(), emissiveIntensity: 1.3, roughness: 0.4 })));
      o.position.set(l.x, l.y + 0.17, l.z); o.rotation.set(-0.35, 0.5, 0); o.castShadow = true; this.props.add(o);
      this.uses.push({ at: v(l.x, l.y + 0.2, l.z), reach: 2.3, label: `Play log: ${log.title}`, scan: `Audio log, ${log.author}`, object: o, ready: () => !this.flags.has(log.id), use: () => {
        this.flags.add(log.id); (o.material as Surface).emissiveIntensity = 0.2;
        g.playLog(log); if (!g.touchMode) this.once('journal', () => g.hud.toast('Tab opens the journal'));
      } });
    });
  }

  protected placeSupplies(places: Place[]) {
    const g = this.g;
    places.forEach((s) => {
      const o = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.2, 6, 14), moving(surface({ color: 0x9fb4b8, emissive: CYAN, emissiveIntensity: 1.2, roughness: 0.3, metalness: 0.5 })));
      o.position.set(s.x, s.y + 0.3, s.z); this.props.add(o); this.spinning.push({ o, y: s.y + 0.3 });
      const u: Use = { at: v(s.x, s.y + 0.3, s.z), reach: 2.6, label: 'Use the repair cell', scan: 'Repair cell', object: o, ready: () => g.player.suit.online, use: () => { this.drop(u); g.player.suit.heal(100); g.player.suit.energy = 100; g.audio.boot(); g.hud.toast('Armour and energy restored'); } };
      this.uses.push(u);
    });
  }

  /** Nearest thing within reach that the player is roughly facing. */
  near(): { label: string; use: () => void } | null {
    const p = this.g.player, f = p.forward();
    let best: { label: string; use: () => void } | null = null, score = 0.55;
    const d = new THREE.Vector3();
    const consider = (at: THREE.Vector3, reach: number, label: string, use: () => void) => {
      d.copy(at).sub(p.eye); const l = d.length();
      if (l > reach) return;
      const k = d.dot(f) / l + (1 - l / reach) * 0.35;
      if (k > score) { score = k; best = { label, use }; }
    };
    for (const u of this.uses) if (u.ready() && !u.hidden?.()) consider(u.at, u.reach, u.label, u.use);
    if (p.suit.online) for (const e of this.enemies) if (e.canDisable) consider(e.center(), e instanceof Drone ? 2.2 : 2.4, `Switch off the ${e.name.toLowerCase()}`, () => { e.disable(); this.g.hud.hit('kill'); this.g.audio.hit(true, true); });
    return best;
  }

  markers(): Marker[] {
    const list: Marker[] = [], p = this.g.player;
    if (this.goal) list.push({ at: this.goal, text: '', kind: 'goal', pinned: true });
    if (p.suit.scan > 0) {
      for (const u of this.uses) if (!u.hidden?.() && u.at.distanceTo(p.eye) < 48 && (u.ready() || this.stage === 'scan' || this.stage === 'rifle')) list.push({ at: u.at, text: u.scan, kind: 'item' });
      for (const e of this.enemies) if (e.alive && e.pos.distanceTo(p.pos) < 60) list.push({ at: e.center().setY(e.pos.y + e.middle * 1.3 + 0.7), text: e.name, kind: 'foe' });
    }
    return list;
  }

  /** Own ending and closing words, for a mission that can end in more than one way. */
  ending: Shot[] | null = null; epilogue = '';
  /** Moves things while a film runs. */
  film(_dt: number) {}

  update(dt: number) {
    const g = this.g;
    this.clock += dt;
    if (this.talk.length && this.talk[0].at <= this.clock && !g.speaking) { const { line } = this.talk.shift()!; g.say(line); }
    for (const s of this.spinning) { s.o.rotation.y += dt * 0.9; s.o.position.y = s.y + Math.sin(this.clock * 1.6 + s.o.position.x) * 0.04; }
    for (const s of this.spawns.filter((k) => k.at <= this.clock)) s.make();
    this.spawns = this.spawns.filter((s) => s.at > this.clock);
    for (const e of this.enemies) e.update(dt);
    for (let i = this.enemies.length - 1; i >= 0; i--) if (!this.enemies[i].alive) this.enemies.splice(i, 1);
  }

  threat() { let k = 0; for (const e of this.enemies) if (e.alive) k = Math.max(k, e.mood === 'attack' || e.mood === 'stunned' ? 2 : e.aware); return k; }
  dispose() { this.clear(); disposeTree(this.props); }
  get tension() { return this.threat() >= 2 ? 0.85 : lerp(0, 0.25, this.threat()); }
}
