import * as THREE from 'three';
import type { Colliders } from '../world/collision';
import { ORANGE } from '../render/look';
import type { Particles } from '../render/particles';

interface Bolt { p: THREE.Vector3; v: THREE.Vector3; life: number; damage: number; size: number; heavy: boolean }
interface Trace { a: THREE.Vector3; b: THREE.Vector3; age: number; life: number; width: number; color: THREE.Color }
interface Chunk { mesh: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3; age: number; r: number; still: boolean }

const MAX_BOLTS = 64, MAX_TRACES = 28, MARKS = 36;
const UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

/** Enemy bolts, shot trails, scorch marks and flying wreckage. */
export class Fx {
  readonly group = new THREE.Group();
  private bolts: Bolt[] = [];
  private traces: Trace[] = [];
  private chunks: Chunk[] = [];
  private boltMesh: THREE.InstancedMesh; private traceMesh: THREE.InstancedMesh; private marks: THREE.InstancedMesh;
  private nextMark = 0;
  private o = new THREE.Object3D();
  onPlayerHit: (b: { damage: number; from: THREE.Vector3; heavy: boolean }) => void = () => {};
  onBlast: (p: THREE.Vector3) => void = () => {};

  constructor(private solid: Colliders, private particles: Particles) {
    const glow = (o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, ...o });
    this.boltMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), glow({ color: ORANGE.clone().multiplyScalar(4.5) }), MAX_BOLTS);
    this.traceMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2), glow(), MAX_TRACES);
    this.marks = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 12), new THREE.MeshBasicMaterial({ color: 0x050607, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), MARKS);
    this.traceMesh.setColorAt(0, new THREE.Color());
    for (const m of [this.boltMesh, this.traceMesh, this.marks]) { m.frustumCulled = false; this.group.add(m); }
    this.clear();
  }

  clear() {
    this.bolts = []; this.traces = [];
    for (const c of this.chunks) c.mesh.removeFromParent();
    this.chunks = [];
    this.boltMesh.count = this.traceMesh.count = 0;
    this.o.scale.setScalar(0); this.o.updateMatrix();
    for (let i = 0; i < MARKS; i++) this.marks.setMatrixAt(i, this.o.matrix);
    this.marks.instanceMatrix.needsUpdate = true;
  }

  bolt(p: THREE.Vector3, dir: THREE.Vector3, speed: number, damage: number, heavy = false) {
    if (this.bolts.length >= MAX_BOLTS) this.bolts.shift();
    this.bolts.push({ p: p.clone(), v: dir.clone().multiplyScalar(speed), life: 4, damage, size: heavy ? 0.2 : 0.07, heavy });
  }

  trace(a: THREE.Vector3, b: THREE.Vector3, color: THREE.Color, width = 0.014, life = 0.09) {
    if (this.traces.length >= MAX_TRACES) this.traces.shift();
    this.traces.push({ a: a.clone(), b: b.clone(), age: 0, life, width, color: color.clone() });
  }

  mark(p: THREE.Vector3Like, n: THREE.Vector3Like, size = 0.09) {
    this.o.position.set(p.x + n.x * 0.012, p.y + n.y * 0.012, p.z + n.z * 0.012);
    this.o.quaternion.setFromUnitVectors(Z, new THREE.Vector3(n.x, n.y, n.z));
    this.o.scale.setScalar(size * (0.8 + Math.random() * 0.5));
    this.o.updateMatrix();
    this.marks.setMatrixAt(this.nextMark, this.o.matrix);
    this.nextMark = (this.nextMark + 1) % MARKS;
    this.marks.instanceMatrix.needsUpdate = true;
  }

  /** Takes over meshes and lets them tumble to the ground. */
  scatter(meshes: THREE.Object3D[], from: THREE.Vector3, power: number) {
    for (const m of meshes) {
      m.updateWorldMatrix(true, false);
      const w = m.matrixWorld.clone();
      this.group.add(m);
      w.decompose(m.position, m.quaternion, m.scale);
      const d = m.position.clone().sub(from).normalize();
      this.chunks.push({ mesh: m, v: d.multiplyScalar(power * (0.5 + Math.random())).add(new THREE.Vector3(0, power * 0.7, 0)), w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(9), age: 0, r: 0.22, still: false });
    }
    while (this.chunks.length > 48) this.chunks.shift()!.mesh.removeFromParent();
  }

  update(dt: number, player: { pos: THREE.Vector3; eye: THREE.Vector3 }) {
    const o = this.o, step = new THREE.Vector3(), dir = new THREE.Vector3();
    let n = 0;
    for (const b of this.bolts) {
      b.life -= dt;
      if (b.life <= 0) continue;
      const speed = b.v.length(), reach = speed * dt;
      dir.copy(b.v).divideScalar(speed);
      // Closest approach to the player's body, an upright capsule.
      const hit = this.solid.raycast(b.p, dir, reach);
      const limit = hit ? hit.t : reach;
      let struck = -1;
      for (let i = 0; i <= 4; i++) {
        const t = (limit * i) / 4;
        step.copy(b.p).addScaledVector(dir, t);
        const y = Math.max(player.pos.y + 0.3, Math.min(player.eye.y, step.y));
        if (Math.hypot(step.x - player.pos.x, step.y - y, step.z - player.pos.z) < (b.heavy ? 0.7 : 0.42)) { struck = t; break; }
      }
      if (struck >= 0) {
        this.onPlayerHit({ damage: b.damage, from: b.p.clone().addScaledVector(dir, -4), heavy: b.heavy });
        if (b.heavy) this.blast(step);
        continue;
      }
      if (hit) {
        step.copy(b.p).addScaledVector(dir, hit.t);
        this.particles.sparks(step, { x: hit.nx, y: hit.ny, z: hit.nz }, ORANGE, b.heavy ? 26 : 7, b.heavy ? 8 : 4);
        this.particles.flash(step, ORANGE, b.heavy ? 1.6 : 0.4);
        this.mark(step, { x: hit.nx, y: hit.ny, z: hit.nz }, b.heavy ? 0.6 : 0.12);
        if (b.heavy) {
          this.blast(step);
          const d = Math.hypot(step.x - player.pos.x, step.y - player.pos.y - 0.9, step.z - player.pos.z);
          if (d < 3.4 && this.solid.clear({ x: step.x + hit.nx * 0.2, y: step.y + hit.ny * 0.2, z: step.z + hit.nz * 0.2 }, player.eye)) this.onPlayerHit({ damage: b.damage * (1 - d / 3.6), from: step.clone(), heavy: true });
        }
        continue;
      }
      b.p.addScaledVector(dir, reach);
      o.position.copy(b.p); o.quaternion.setFromUnitVectors(Z, dir); o.scale.set(b.size, b.size, b.size * (b.heavy ? 2.2 : 6)); o.updateMatrix();
      this.boltMesh.setMatrixAt(n, o.matrix);
      this.bolts[n++] = b;
    }
    this.bolts.length = n; this.boltMesh.count = n; this.boltMesh.instanceMatrix.needsUpdate = true;

    n = 0;
    const c = new THREE.Color();
    for (const t of this.traces) {
      t.age += dt;
      if (t.age >= t.life) continue;
      const k = 1 - t.age / t.life;
      dir.copy(t.b).sub(t.a);
      const l = dir.length() || 0.01;
      o.position.copy(t.a).addScaledVector(dir, 0.5); o.quaternion.setFromUnitVectors(Z, dir.divideScalar(l)); o.scale.set(t.width * k, t.width * k, l); o.updateMatrix();
      this.traceMesh.setMatrixAt(n, o.matrix); this.traceMesh.setColorAt(n, c.copy(t.color).multiplyScalar(4 * k));
      this.traces[n++] = t;
    }
    this.traces.length = n; this.traceMesh.count = n; this.traceMesh.instanceMatrix.needsUpdate = true;
    if (this.traceMesh.instanceColor) this.traceMesh.instanceColor.needsUpdate = true;

    n = 0;
    for (const p of this.chunks) {
      p.age += dt;
      if (p.age > 14) { p.mesh.removeFromParent(); continue; }
      if (!p.still) {
        p.v.y -= 15 * dt;
        p.mesh.position.addScaledVector(p.v, dt);
        p.mesh.rotateOnWorldAxis(UP, p.w.y * dt); p.mesh.rotateX(p.w.x * dt); p.mesh.rotateZ(p.w.z * dt);
        const floor = this.solid.groundAt(p.mesh.position.x, p.mesh.position.z, 0.1, p.mesh.position.y + 0.3) + p.r;
        if (p.mesh.position.y < floor) {
          p.mesh.position.y = floor;
          if (Math.abs(p.v.y) < 1.2) p.still = true;
          p.v.set(p.v.x * 0.5, -p.v.y * 0.3, p.v.z * 0.5); p.w.multiplyScalar(0.45);
        }
        if (Math.random() < dt * 7) this.particles.puff(p.mesh.position, 1, 0.22, 0.12);
      } else if (p.age > 12) p.mesh.position.y -= dt * 0.3;
      this.chunks[n++] = p;
    }
    this.chunks.length = n;
  }

  private blast(p: THREE.Vector3) { this.particles.burst(p, ORANGE, 0.7); this.onBlast(p.clone()); }
}
