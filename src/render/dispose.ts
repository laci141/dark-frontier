import * as THREE from 'three';

/** Frees everything below an object. Model geometry and loaded pictures are shared and stay. */
export function disposeTree(root: THREE.Object3D) {
  root.removeFromParent();
  const seen = new Set<THREE.Material>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.material) return;
    if (!m.geometry.userData.shared) m.geometry.dispose();
    (m as unknown as THREE.InstancedMesh).dispose?.();
    for (const k of Array.isArray(m.material) ? m.material : [m.material]) seen.add(k);
  });
  for (const k of seen) {
    const map = (k as THREE.MeshBasicMaterial).map;
    if (map instanceof THREE.CanvasTexture) map.dispose();
    k.dispose();
  }
}
