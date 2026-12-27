import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import type { LevelContext, TimeOfDay, WeatherMode } from '../Level';

const CARS = 12;
const DROPS = 8;

// Project a tapered light volume and its road footprint together. No new
// scene lights, shadow maps or per-vehicle materials. Local forward is +Z.
function headlampGeometry(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 0.085, 1, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const pos = g.getAttribute('position');
  const points = Array.from(pos.array);
  const index = Array.from(g.index!.array);
  const n = pos.count;
  // Negative Z marks the pool. Its front edge widens with the beam.
  points.push(-0.14, 0, -0.05, 0.14, 0, -0.05, -1, 0, -1, 1, 0, -1);
  index.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g.setIndex(index);
  return g;
}

export class TrafficLightFx {
  private readonly brightness = { value: 0 };
  private readonly beams = new THREE.InstancedMesh(headlampGeometry(), new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: { power: this.brightness },
    vertexShader: `
      varying vec3 coord;
      void main() {
        float z = abs(position.z);
        float pool = step(0.001, -position.z);
        float height = mix(0.65 - z * 0.40 + position.y * 0.48, 0.05, pool);
        vec3 p = vec3(position.x * 0.86, height, z * 4.6);
        coord = vec3(position.x, z, pool);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float power;
      varying vec3 coord;
      void main() {
        float z = coord.y;
        float edge = 1.0 - smoothstep(0.0, 1.0, abs(coord.x) / (0.09 + z));
        float falloff = (1.0 - z) * (1.0 - z);
        float air = 0.17 * (0.16 + edge) + 1.35 * exp(-z * 38.0);
        float pool = 0.83 * edge * smoothstep(0.05, 0.31, z);
        gl_FragColor = vec4(1.0, 0.82, 0.48, mix(air, pool, coord.z) * falloff * power);
      }`,
  }), CARS * 2);
  private readonly drops = new THREE.BufferAttribute(new Float32Array(CARS * 4 * DROPS * 4), 4);
  private readonly spray = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec4 droplet;
      varying float alpha;
      void main() {
        vec4 p = modelViewMatrix * vec4(droplet.xyz, 1.0);
        gl_Position = projectionMatrix * p;
        gl_PointSize = clamp(28.0 * droplet.w / max(0.5, -p.z), 1.0, 5.0);
        alpha = droplet.w * 0.74;
      }`,
    fragmentShader: `
      varying float alpha;
      void main() {
        vec2 p = 2.0 * gl_PointCoord - 1.0;
        gl_FragColor = vec4(0.78, 0.92, 1.0, alpha * (1.0 - smoothstep(0.14, 1.0, dot(p,p))));
      }`,
  }));
  private readonly pose = new THREE.Matrix4();
  private lights = 0;
  private count = 0;
  private rain = false;

  constructor(ctx: LevelContext) {
    this.beams.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.spray.geometry.setAttribute('droplet', this.drops.setUsage(THREE.DynamicDrawUsage));
    this.beams.name = 'city-headlights';
    this.spray.name = 'city-wheel-spray';
    this.beams.visible = this.spray.visible = false;
    this.beams.frustumCulled = this.spray.frustumCulled = false;
    ctx.root.add(this.beams, this.spray);
    ctx.onDispose(() => {
      this.beams.dispose();
      this.beams.geometry.dispose();
      this.beams.material.dispose();
      this.spray.geometry.dispose();
      this.spray.material.dispose();
    });
  }

  begin(mood: TimeOfDay, weather: WeatherMode): void {
    this.lights = this.count = 0;
    this.rain = weather === 'rain';
    this.brightness.value = mood === 'night' ? 1 : mood === 'sunset' ? 0.7 : this.rain ? 0.42 : 0;
  }

  car(x: number, y: number, z: number, c: number, s: number, slope: number, front: number, rear: number,
      track: number, nose: number, speed: number, roll: number): void {
    if (!this.brightness.value || this.lights >= CARS * 2 || Quality.cheapMaterials) return;
    for (let side = -1; side <= 1; side += 2) {
      const offset = side * track;
      this.pose.set(
        c, 0, s, x + c * offset + s * nose,
        0, 1, slope, y + slope * nose,
        -s, 0, c, z - s * offset + c * nose,
        0, 0, 0, 1,
      );
      this.beams.setMatrixAt(this.lights++, this.pose);
      if (!this.rain || speed < 0.6) continue;
      // Ballistic spray from all four tyre contacts. Roll is distance driven,
      // so no sleeping particle system or emitter survives a lane respawn.
      const n = Quality.tier === 'low' ? 4 : DROPS;
      for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) {
        const seed = (i * 0.618 + 0.19 * side + j * 0.36 + 1) % 1;
        const age = (roll * 0.76 + seed) % 1;
        const t = age * (0.22 + 0.27 * seed);
        const along = (j ? rear : front) - t * speed * 0.68;
        const across = offset + side * (0.08 + t * (0.54 + seed * 1.17));
        const height = 4.9 * t * (0.22 + 0.27 * seed - t);
        this.drops.setXYZW(this.count++, x + c * across + s * along, y + slope * along + 0.06 + height,
          z - s * across + c * along, (1 - age * age) * Math.min(speed / 4, 1));
      }
    }
  }

  end(): void {
    this.beams.count = this.lights;
    this.beams.visible = this.lights > 0;
    this.spray.visible = this.count > 0;
    if (this.lights) this.beams.instanceMatrix.needsUpdate = true;
    if (this.count) {
      this.spray.geometry.setDrawRange(0, this.count);
      this.drops.needsUpdate = true;
    }
  }
}
