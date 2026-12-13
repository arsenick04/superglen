import * as THREE from 'three';
import type { LevelContext } from '../Level';

/** Contact shadows share one quad batch, even when mobile shadow maps are off. */
export class StreetShadows {
  private readonly mesh: THREE.InstancedMesh;
  private readonly pose = new THREE.Matrix4();
  count = 0;

  constructor(ctx: LevelContext, capacity: number) {
    const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `
        varying vec2 offset;
        void main() {
          offset = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec2 offset;
        void main() {
          float shade = 1.0 - smoothstep(0.04, 1.0, dot(offset, offset));
          gl_FragColor = vec4(0.018, 0.021, 0.058, shade * 0.48);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.visible = false;
    ctx.root.add(mesh);
    ctx.onDispose(() => {
      mesh.dispose();
      geometry.dispose();
      material.dispose();
    });
  }

  add(x: number, y: number, z: number, c: number, s: number, width: number, length: number, slope = 0): void {
    this.pose.set(
      width * c, 0, length * s, x,
      0, 1, length * slope, y + 0.035,
      -width * s, 0, length * c, z,
      0, 0, 0, 1,
    );
    this.mesh.setMatrixAt(this.count++, this.pose);
  }

  end(): void {
    this.mesh.visible = this.count > 0;
    this.mesh.count = this.count;
    if (this.count) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
