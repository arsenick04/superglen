import * as THREE from 'three';

// World-space, opaque, non-shadow-casting batches only. Keep the original vertices
// and a single draw call per material, compacting indices only on visibility changes.
const STATIC = new Set([
  'island-terrain', 'island-boundaries-reef', 'island-coastal-palms',
  'river-bridges-docks', 'storybook-park-stones', 'storybook-yard-stones',
  'draped-lv1', 'draped-lv2',
]);

class Cell {
  readonly bounds = new THREE.Box3();
  readonly indices: number[] = [];
  visible = true;
}

class Batch {
  private readonly cells: Cell[];
  private readonly index: THREE.BufferAttribute;

  constructor(private readonly geo: THREE.BufferGeometry) {
    const positions = geo.getAttribute('position');
    const source = geo.index;
    const count = source?.count ?? positions.count;
    const cells = new Map<number, Cell>();
    const point = new THREE.Vector3();
    for (let i = 0; i < count; i += 3) {
      const first = source ? source.getX(i) : i;
      const key = Math.floor(positions.getX(first) / 24) * 1024 + Math.floor(positions.getZ(first) / 24);
      let cell = cells.get(key);
      if (!cell) cells.set(key, cell = new Cell());
      // Include the entire triangle even when it crosses a cell boundary.
      for (let j = i; j < i + 3; j++) {
        const vertex = source ? source.getX(j) : j;
        cell.indices.push(vertex);
        cell.bounds.expandByPoint(point.fromBufferAttribute(positions, vertex));
      }
    }
    this.cells = [...cells.values()];
    this.index = source ?? new THREE.BufferAttribute(positions.count > 65535
      ? new Uint32Array(count) : new Uint16Array(count), 1);
    if (!source) {
      for (let i = 0; i < count; i++) this.index.setX(i, i);
      geo.setIndex(this.index);
    }
    this.index.setUsage(THREE.DynamicDrawUsage);
  }

  update(view: THREE.Frustum): void {
    let changed = false;
    for (let i = 0; i < this.cells.length; i++) {
      const cell = this.cells[i];
      const visible = view.intersectsBox(cell.bounds);
      if (visible !== cell.visible) changed = true;
      cell.visible = visible;
    }
    if (!changed) return;
    let count = 0;
    for (let i = 0; i < this.cells.length; i++) {
      const cell = this.cells[i];
      if (!cell.visible) continue;
      this.index.array.set(cell.indices, count);
      count += cell.indices.length;
    }
    this.geo.setDrawRange(0, count);
    this.index.needsUpdate = true;
  }
}

export class VisibleScenery {
  private readonly view = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly batches: Batch[] = [];

  constructor(root: THREE.Object3D) {
    for (const mesh of root.children) {
      if (mesh instanceof THREE.Mesh && STATIC.has(mesh.name) && !mesh.castShadow) {
        this.batches.push(new Batch(mesh.geometry));
      }
    }
  }

  update(camera: THREE.Camera): void {
    this.view.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let i = 0; i < this.batches.length; i++) this.batches[i].update(this.view);
  }
}
