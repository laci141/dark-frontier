// The scene seen from below the ground plane (y = 0), drawn once per frame for wet ground and polished floors.
import * as THREE from 'three';
import { shared } from './look';

export class Mirror {
  private target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
  private eye = new THREE.PerspectiveCamera();
  private plane = new THREE.Plane(); private clip = new THREE.Vector4(); private q = new THREE.Vector4();
  /** Things that must not show up in the picture. */
  hidden: THREE.Object3D[] = [];

  setSize(w: number, h: number) { this.target.setSize(Math.max(2, Math.round(w * 0.42)), Math.max(2, Math.round(h * 0.42))); }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const e = this.eye, at = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), turn = new THREE.Matrix4().extractRotation(camera.matrixWorld);
    if (at.y < 0.05) { shared.uMirrorOn.value = 0; return; }
    const ahead = new THREE.Vector3(0, 0, -1).applyMatrix4(turn), up = new THREE.Vector3(0, 1, 0).applyMatrix4(turn);
    e.position.set(at.x, -at.y, at.z);
    e.up.set(up.x, -up.y, up.z);
    e.lookAt(at.x + ahead.x, -(at.y + ahead.y), at.z + ahead.z);
    e.near = camera.near; e.far = camera.far;
    e.updateMatrixWorld();
    e.projectionMatrix.copy(camera.projectionMatrix);
    shared.uMirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(e.projectionMatrix).multiply(e.matrixWorldInverse);
    // Cut away everything below the ground by tilting the near plane onto it.
    this.plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.012, 0)).applyMatrix4(e.matrixWorldInverse);
    const { normal: n, constant } = this.plane, p = e.projectionMatrix, m = p.elements;
    this.clip.set(n.x, n.y, n.z, constant);
    this.q.set((Math.sign(this.clip.x) + m[8]) / m[0], (Math.sign(this.clip.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
    this.clip.multiplyScalar(2 / this.clip.dot(this.q));
    m[2] = this.clip.x; m[6] = this.clip.y; m[10] = this.clip.z + 1; m[14] = this.clip.w;
    e.projectionMatrixInverse.copy(p).invert();

    const seen = this.hidden.map((o) => o.visible), shadows = renderer.shadowMap.autoUpdate;
    for (const o of this.hidden) o.visible = false;
    renderer.shadowMap.autoUpdate = false;
    shared.uMirrorOn.value = 0; shared.uMirror.value = null;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, e);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = shadows;
    this.hidden.forEach((o, i) => { o.visible = seen[i]; });
    shared.uMirror.value = this.target.texture; shared.uMirrorOn.value = 1;
  }

  dispose() { this.target.dispose(); shared.uMirrorOn.value = 0; shared.uMirror.value = null; }
}
