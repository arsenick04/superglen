import * as THREE from 'three';

const DURATION = 2.1;

const ringVertex = /* glsl */ `
  varying vec2 ringPosition;
  void main() {
    ringPosition = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ringFragment = /* glsl */ `
  varying vec2 ringPosition;
  uniform vec3 color;
  uniform float strength;
  void main() {
    float r = length(ringPosition);
    float a = atan(ringPosition.y, ringPosition.x);
    float edge = 1.0 - smoothstep(0.006, 0.025, abs(r - 0.94));
    float inner = 1.0 - smoothstep(0.005, 0.018, abs(r - 0.66));
    float slice = abs(fract(a * 24.0 / 6.2831853 + 0.5) - 0.5);
    float tick = (1.0 - smoothstep(0.07, 0.14, slice)) * smoothstep(0.70, 0.73, r)
      * (1.0 - smoothstep(0.83, 0.87, r));
    float halo = 0.28 * exp(-38.0 * abs(r - 0.93)) + 0.15 * exp(-40.0 * abs(r - 0.66));
    gl_FragColor = vec4(color, strength * max(max(edge, inner * 0.75), max(tick, halo)));
    #include <colorspace_fragment>
  }
`;

/** Brief character-local light choreography. The idle effect is hidden and has no draw calls. */
export class TransformationFx {
  private readonly root = new THREE.Group();
  private readonly orbit = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }),
    36,
  );
  private readonly markers = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }),
    8,
  );
  private readonly ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, strength: { value: 0 } },
    vertexShader: ringVertex,
    fragmentShader: ringFragment,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  private readonly pose = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private age = 0;
  private poweringUp = true;

  constructor(scene: THREE.Scene) {
    this.root.name = 'transformation-fx';
    this.root.visible = false;
    this.ring.rotation.x = -Math.PI / 2;
    this.orbit.frustumCulled = this.markers.frustumCulled = false;
    this.orbit.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.markers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.root.add(this.ring, this.orbit, this.markers);
    scene.add(this.root);
  }

  start(poweringUp: boolean, feet: THREE.Vector3): void {
    this.age = 0;
    this.poweringUp = poweringUp;
    this.root.visible = true;
    this.ring.material.uniforms.color.value.setHex(poweringUp ? 0xffc261 : 0xb6e8ff);
    for (let i = 0; i < this.orbit.count; i++) {
      const tint = poweringUp ? (i % 2 ? 0xffb240 : 0xffefad) : (i % 2 ? 0x91d5ff : 0xffe6a0);
      this.orbit.setColorAt(i, this.tint.setHex(tint));
    }
    this.orbit.instanceColor!.needsUpdate = true;
    this.markers.material.color.setHex(poweringUp ? 0xffde83 : 0xffd78b);
    this.update(0, feet);
  }

  clear(): void {
    this.root.visible = false;
  }

  /** Returns true on the crest of the power-up, so the caller can release an extra pulse. */
  update(dt: number, feet: THREE.Vector3): boolean {
    if (!this.root.visible) return false;
    const previousAge = this.age;
    this.age += dt;
    const duration = this.poweringUp ? DURATION : 1.35;
    const t = this.age / duration;
    if (t >= 1) {
      this.clear();
      return false;
    }

    const build = THREE.MathUtils.smoothstep(t, 0, 0.21);
    const fade = 1 - THREE.MathUtils.smoothstep(t, 0.45, 1);
    const gather = this.poweringUp ? t : 1 - t;
    this.root.position.copy(feet);
    this.ring.position.y = 0.045;
    this.ring.rotation.z = this.age * (this.poweringUp ? 1.45 : -1.45);
    this.ring.scale.setScalar(0.64 + 1.14 * Math.sqrt(t));
    this.ring.material.uniforms.strength.value = 0.87 * build * fade;
    this.orbit.material.opacity = build * fade;
    this.markers.material.opacity = build * fade;

    for (let i = 0; i < this.orbit.count; i++) {
      const strand = i % 2;
      const phase = Math.floor(i / 2) / (this.orbit.count / 2 - 1);
      const angle = gather * 9 + phase * 5.4 + strand * Math.PI;
      const radius = 0.84 - phase * 0.34 + (this.poweringUp ? 0.35 * t : -0.36 * t);
      this.pose.position.set(Math.cos(angle) * radius, 0.18 + 1.85 * phase + gather * 0.46, Math.sin(angle) * radius);
      this.pose.rotation.set(angle * 0.5, angle, angle);
      const size = i % 6 === 0 ? 0.061 : 0.029;
      this.pose.scale.set(size * build, size * build * 1.45, size * build);
      this.pose.updateMatrix();
      this.orbit.setMatrixAt(i, this.pose.matrix);
    }
    for (let i = 0; i < this.markers.count; i++) {
      const angle = i * Math.PI / 4 + this.ring.rotation.z;
      const radius = this.ring.scale.x * 0.82;
      this.pose.position.set(Math.cos(angle) * radius, 0.15 + Math.sin(t * Math.PI) * 0.32, Math.sin(angle) * radius);
      this.pose.rotation.set(0, angle, 0);
      this.pose.scale.set(0.053 * build, 0.11 * build, 0.053 * build);
      this.pose.updateMatrix();
      this.markers.setMatrixAt(i, this.pose.matrix);
    }
    this.orbit.instanceMatrix.needsUpdate = this.markers.instanceMatrix.needsUpdate = true;
    return this.poweringUp && previousAge < 0.72 && this.age >= 0.72;
  }
}
