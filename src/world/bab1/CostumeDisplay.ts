import * as THREE from 'three';

/** Project the owner's empty suit artwork above the lab pedestal. */
export class CostumeDisplay {
  readonly root = new THREE.Group();
  private readonly projection: THREE.Sprite;
  private readonly scan = { value: 0 };

  constructor() {
    const map = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}img/lab-costume.webp`);
    map.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.scan = this.scan;
      shader.fragmentShader = 'uniform float scan;\n' + shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        // Fade the studio backdrop and the photographed base into the physical emitter.
        float cyan = diffuseColor.g;
        float mask = smoothstep(0.047, 0.19, cyan);
        // Keep the dark visor and pupils legible against bright screens behind them.
        vec2 helmet = (vMapUv - vec2(0.5, 0.686)) / vec2(0.185, 0.205);
        mask = max(mask, 1.0 - smoothstep(0.88, 1.0, length(helmet)));
        float edge = 1.0 - smoothstep(0.25, 0.4, abs(vMapUv.x - 0.5));
        diffuseColor.a *= mask * edge * smoothstep(0.088, 0.105, vMapUv.y);
        float stripe = 1.0 - smoothstep(0.0, 0.038, abs(vMapUv.y - scan));
        diffuseColor.rgb += vec3(0.08, 0.32, 0.4) * stripe;`,
      );
    };
    this.projection = new THREE.Sprite(material);
    this.projection.scale.set(2.6 * 819 / 896, 2.6, 1);
    this.root.add(this.projection);

    const light = new THREE.MeshBasicMaterial({ color: 0x5ddfff, toneMapped: false });
    for (const radius of [0.52, 0.67]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.012, 6, 40), light);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.37;
      this.root.add(ring);
    }
  }

  update(t: number): void {
    this.projection.position.y = 0.94 + Math.sin(t * 2) * 0.065;
    this.scan.value = (t * 0.43) % 1;
  }
}
