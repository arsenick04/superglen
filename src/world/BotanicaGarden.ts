import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Quality } from '../core/Quality';
import type { Level, LevelContext } from './Level';

const river = (z: number) => 5 + 2.2 * Math.sin(z * 0.24);
const path = (z: number) => -1.4 + 1.75 * Math.sin(z * 0.34);
const crossingZ = 6;
const stoneX = (i: number) => river(crossingZ) + i * 0.75;
const nearestStoneX = (x: number) => stoneX(T.MathUtils.clamp(Math.round((x - river(crossingZ)) / 0.75), -2, 2));
const pathZ = (i: number) => 18 - i * 0.93;
const pathX = (i: number) => path(pathZ(i)) + (i % 2 ? 0.16 : -0.16);

function height(x: number, z: number): number {
  const bank = T.MathUtils.smoothstep(Math.abs(x - river(z)), 0.82, 2.2);
  const hill =
    0.18 +
    0.14 * Math.sin(z * 0.39) +
    0.09 * Math.sin(x * 0.7) +
    T.MathUtils.smoothstep(Math.abs(x), 9, 20) * (1.8 + Math.cos(z * 0.5));
  return -0.32 + bank * (hill + 0.32);
}

// Small seamless relief tiles. Mipmaps filter individual leaves away in the distance.
function foliageTile(grass: boolean): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = grass ? '#dedede' : '#747474';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 531;
  const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  for (let i = 0; i < (grass ? 7800 : 770); i++) {
    const x = random() * 256,
      y = random() * 256,
      a = random() * 2 - 1;
    const r = grass ? 1 : 3 + random() * 3;
    const v = Math.floor(168 + random() * 87);
    for (const dx of [0, x < 12 ? 256 : -256])
      for (const dy of [0, y < 12 ? 256 : -256]) {
        if ((dx && x >= 12 && x < 244) || (dy && y >= 12 && y < 244)) continue;
        for (let layer = 0; layer < 2; layer++) {
          ctx.fillStyle = layer ? 'rgb(' + v + ',' + v + ',' + v + ')' : grass ? '#bcbcbc' : '#737373';
          ctx.beginPath();
          ctx.ellipse(x + dx, y + dy + (1 - layer) * r * 0.48, r, r * 1.55, a, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
  }
  const tile = new T.CanvasTexture(canvas);
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.repeat.set(grass ? 21 : 4, grass ? 21 : 2);
  return tile;
}

// Bake the small silhouettes into the terrain draw. No additional shadow pass.
function groundDetails() {
  const vertices: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const tint = new T.Color();
  let seed = 374;
  const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  function point(x: number, y: number, z: number, color: number, brightness: number) {
    vertices.push(x, y, z);
    uv.push(x / 40 + 0.5, 0.5 - z / 40);
    tint.setHex(color).multiplyScalar(brightness);
    colors.push(tint.r, tint.g, tint.b);
    return vertices.length / 3 - 1;
  }
  // Three uneven rings give each stone a shaded foot, a bevel and a worn cap.
  function stone(x: number, z: number, w: number, d: number, h: number, angle: number, color: number, flat = false) {
    const y = height(x, z),
      first = vertices.length / 3;
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      const axis = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), flat ? 0.58 : 0.84);
      const u = axis(Math.cos(a)) * w * (0.9 + random() * 0.15);
      const v = axis(Math.sin(a)) * d * (0.9 + random() * 0.15);
      const dx = u * cos + v * sin,
        dz = v * cos - u * sin;
      const top = flat ? height(x + dx, z + dz) : y;
      point(x + dx, y - 0.15, z + dz, color, 0.38);
      point(x + dx, top + h * (flat ? 0.4 : 0.42 + random() * 0.24), z + dz, color, 0.8);
      const inset = flat ? 0.8 : 0.52 + random() * 0.23;
      point(x + dx * inset, top + h * (flat ? 1 : 0.88 + random() * 0.1), z + dz * inset, color, 1.05);
    }
    const center = point(x, y + h, z, color, 1.1);
    for (let i = 0; i < 10; i++) {
      const a = first + i * 3,
        b = first + ((i + 1) % 10) * 3;
      for (let j = 0; j < 2; j++) indices.push(a + j, a + j + 1, b + j, b + j, a + j + 1, b + j + 1);
      indices.push(center, b + 2, a + 2);
    }
  }
  // Shallow cups of five petals around a raised pollen disc, built into the terrain batch.
  function flower(x: number, y: number, z: number, c: number, r: number, phase: number) {
    const center = point(x, y + 0.048, z, 0xffb331, 1.2);
    for (let j = 0; j < 5; j++) {
      const a = phase + j * Math.PI * 0.4;
      const dx = Math.cos(a),
        dz = Math.sin(a);
      const left = point(x + dx * r * 0.52 - dz * r * 0.42, y + 0.025, z + dz * r * 0.52 + dx * r * 0.42, c, 0.87);
      const tip = point(x + dx * r, y + 0.07, z + dz * r, c, 1.3);
      const right = point(x + dx * r * 0.52 + dz * r * 0.42, y + 0.025, z + dz * r * 0.52 - dx * r * 0.42, c, 0.87);
      const root = point(x + dx * r * 0.3, y, z + dz * r, c, 0.85);
      indices.push(root, left, tip, root, tip, right, center, left, root, center, root, right);
    }
  }
  // Rounded sandstone buttresses. The two closely spaced shoulder rings give
  // the turf a lip that follows the rock instead of a separate floating cap.
  function bluff(angle: number, distance: number, width: number, top: number, phase: number, moss: boolean) {
    const sides = 12;
    const base = vertices.length / 3;
    const along = Math.cos(angle),
      across = Math.sin(angle);
    const radii = moss ? [1, 0.87, 0.69, 0.58, 0.585, 0.42, 0.21] : [1, 0.89, 0.68, 0.49, 0.33, 0.22, 0.11];
    const levels = moss ? [0, 0.36, 0.64, 0.76, 0.79, 0.92, 0.98] : [0, 0.31, 0.58, 0.76, 0.9, 0.96, 0.99];
    const warm = Math.sin(phase) > 0 ? 0xe69b74 : 0xca8065;
    const green = Math.cos(phase) > 0 ? 0x8dc45b : 0x68af68;
    const lean = width * 0.33 * Math.sin(phase);
    for (let row = 0; row < levels.length; row++) {
      const t = levels[row];
      for (let i = 0; i < sides; i++) {
        const a = (i * Math.PI * 2) / sides;
        const fold = Math.sin(3 * a + phase) + 0.52 * Math.sin(5 * a + phase * 2);
        const r = width * radii[row] * (1 + 0.1 * fold + 0.045 * Math.sin(a + 4 * t));
        const offset = r * Math.sin(a) + lean * t;
        const radial = distance + 0.8 * r * Math.cos(a);
        const scallop = Math.sin(a * 2 + phase) * 0.05 + fold * 0.035;
        const y = -4 + (top + 4) * (t + scallop * Math.min(t, (1 - t) * 3));
        const color = moss && row >= 4 ? green : warm;
        const light = 0.58 + 0.49 * t + 0.15 * fold;
        point(along * radial - across * offset, y, across * radial + along * offset, color, light);
        if (row > 0) {
          const lo = base + (row - 1) * sides;
          const v = lo + i,
            next = lo + ((i + 1) % sides);
          indices.push(v, v + sides, next, next, v + sides, next + sides);
        }
      }
    }
    const cap = point(along * distance - across * lean, top, across * distance + along * lean, moss ? green : warm, 1.16);
    for (let i = 0; i < sides; i++) indices.push(cap, cap - sides + ((i + 1) % sides), cap - sides + i);
  }
  function finish() {
    const bladeStart = vertices.length / 3;
    for (let i = 0; i < 540; i++) {
      const z = random() * 32 - 15,
        sign = i % 2 ? 1 : -1;
      const x =
        i < 140 ? path(z) + sign * (1 + random() * 1.6) : i < 250 ? river(z) + sign * (1.65 + random() * 1.3) : random() * 32 - 16;
      if (Math.abs(x - path(z)) < 0.98 || Math.abs(x - river(z)) < 1.56) continue;
      const y = height(x, z) - 0.035;
      const size = 0.1 + random() * 0.18;
      for (let j = 0; j < 7; j++) {
        const a = j * 2.4 + i,
          dx = Math.cos(a),
          dz = Math.sin(a);
        const r = size * random() * 0.65,
          w = size * 0.13;
        const bx = x + r * dx,
          bz = z + r * dz;
        const k = point(bx - w * dz, y, bz + w * dx, 0x438551, 0.65);
        point(bx + w * dz, y, bz - w * dx, 0x438551, 0.65);
        point(bx + dx * size * 0.4, y + size * (0.6 + random() * 0.55), bz + dz * size * 0.4, 0xb6de59, 1);
        indices.push(k, k + 1, k + 2, k + 2, k + 1, k);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    // Opposite blade faces share a soft upward lighting normal.
    const normals = geo.getAttribute('normal');
    for (let i = bladeStart; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);
    return geo;
  }
  return { stone, flower, bluff, finish };
}

export class BotanicaGarden implements Level {
  readonly id = 'botanica';
  readonly spawn = { x: path(14), y: height(path(14), 14) + 0.08, z: 14 };
  private readonly feet = new T.Vector3();
  private ctx: LevelContext | null = null;
  private readonly time = { value: 0 };

  build(ctx: LevelContext): void {
    const { scene, root, physics } = ctx;
    this.ctx = ctx;
    ctx.setSurfaceResolver((x, _y, z) => {
      const feetY = ctx.player.getFeetPosition(this.feet).y;
      if (feetY < 0 && Math.abs(x - river(z)) < 2.05) return 'shallows';
      if (Math.abs(z - crossingZ) < 0.45 && Math.hypot(x - nearestStoneX(x), z - crossingZ) <= 0.45) return 'asphalt';
      if (feetY > height(x, z) + 0.22) return 'asphalt';
      const step = Math.round((18 - z) / 0.93);
      if (step >= 0 && step < 31) {
        const centerZ = pathZ(step);
        const centerX = pathX(step);
        if (Math.abs(z - centerZ) < 0.41 && Math.abs(x - centerX) < 0.62) return 'asphalt';
      }
      return 'grass';
    });
    ctx.game.setTransformAllowed(true);
    ctx.game.setSkills({ fly: true }, false);
    scene.background = new T.Color(0x83dafa);
    scene.fog = new T.FogExp2(0xb8e2f0, 0.016);
    root.add(new T.HemisphereLight(0xe2f5ff, 0xb6a391, 1.52));
    const sun = new T.DirectionalLight(0xffe6c0, 2.83);
    sun.position.set(18, 26, 9);
    sun.castShadow = Quality.shadows;
    sun.shadow.mapSize.setScalar(Math.min(2048, Quality.shadowMapSize));
    Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, far: 80 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = 0.035;
    sun.shadow.bias = -0.00035;
    sun.shadow.radius = 3;
    root.add(sun, sun.target);

    let seed = 345;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const clay = new T.MeshStandardMaterial({ roughness: 0.93 });
    const leaves = clay.clone();
    leaves.map = foliageTile(false);
    leaves.onBeforeCompile = (shader) => {
      shader.uniforms.breeze = this.time;
      shader.vertexShader =
        'uniform float breeze;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        transformed.x += 0.021 * (position.y + 0.55) * sin(breeze * 1.6 + instanceMatrix[3].x + position.z);
      `,
        );
    };
    const ball = new T.SphereGeometry(1, 10, 7);
    const pebble = new T.SphereGeometry(1, 6, 4);
    const crown = new T.SphereGeometry(1, 10, 7);
    const cp = crown.getAttribute('position');
    const shade = new T.Color();
    const colors = [];
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i),
        y = cp.getY(i),
        z = cp.getZ(i);
      const lump = Math.sin(9 * x + z) * Math.cos(8 * z - y) * Math.sin(8 * y + x);
      const scale = 1 + lump * 0.13;
      cp.setXYZ(i, x * scale, y * scale, z * scale);
      shade.setHex(0x577785).lerp(new T.Color(0xfffcd4), 0.5 + y * 0.43 + lump * 0.07);
      colors.push(shade.r, shade.g, shade.b);
    }
    crown.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    crown.computeVertexNormals();
    leaves.vertexColors = true;
    const block = new RoundedBoxGeometry(1, 1, 1, 1, 0.115);
    // Use the original straight taper for the tower and branches only.
    // Caps are hidden inside the trunk and canopy, or under the tower roof.
    const taper = new T.CylinderGeometry(0.62, 1, 1, 9, 1, true);
    // Flare the roots and ease the trunk into the fork.
    const trunk = new T.CylinderGeometry(0.56, 1, 1, 10, 5);
    const wood = trunk.getAttribute('position');
    for (let i = 0; i < wood.count; i++) {
      const t = wood.getY(i) + 0.5;
      const flare = t < 0.1 ? 1.38 + ((i % 11) % 2) * 0.28 : 0.94;
      const bend = Math.sin(t * Math.PI * 2) * 0.19;
      wood.setXYZ(i, wood.getX(i) * flare + bend, t - 0.5, wood.getZ(i) * flare);
    }
    trunk.computeVertexNormals();
    const cone = new T.ConeGeometry(1, 1, 20);
    const batches = new Map<T.BufferGeometry, { matrix: T.Matrix4; color: number }[]>();
    const dummy = new T.Object3D();
    function put(g: T.BufferGeometry, c: number, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0, yaw = 0) {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, yaw, roll, 'YXZ');
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      let list = batches.get(g);
      if (!list) batches.set(g, (list = []));
      list.push({ matrix: dummy.matrix.clone(), color: c });
    }
    const contacts: number[][] = [];
    const roofs: number[][] = [];
    const cream = 0xffedc2,
      oak = 0x905136;
    function cottage(x: number, z: number, roof: number) {
      const y = height(x, z) - 0.18;
      put(block, cream, x, y + 1.58, z, 4.6, 3.4, 4.1);
      put(block, 0xd39466, x, y + 0.28, z, 4.72, 0.5, 4.22);
      physics.addFixedCuboid({ x: 2.3, y: 1.7, z: 2.05 }, { x, y: y + 1.58, z });
      contacts.push([x, z, 3.55]);
      if (!Quality.shadows) roofs.push([x - 2.4, z - 1.2]);
      for (const s of [-1, 1]) {
        const roll = -s * 0.77;
        put(block, roof, x + s * 1.29, y + 4.13, z, 3.78, 0.34, 4.85, roll);
        physics.addFixedCuboid(
          { x: 1.89, y: 0.17, z: 2.425 },
          { x: x + s * 1.29, y: y + 4.13, z },
          new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), roll),
        );
        for (let row = 0; row < 6; row++) {
          for (let j = 0; j < 9; j++) {
            put(
              pebble,
              rand() < 0.4 ? roof : new T.Color(roof).multiplyScalar(1.16).getHex(),
              x + s * (0.35 + row * 0.427),
              y + 5.58 - row * 0.414,
              z + (j - 4) * 0.54,
              0.49,
              0.135,
              0.322,
              roll,
            );
          }
        }
        put(block, cream, x + s * 1.29, y + 4.08, z + 2.46, 3.84, 0.23, 0.2, roll);
        const wx = x + s * 1.46;
        put(block, oak, wx, y + 1.8, z + 2.055, 0.99, 1.33, 0.15);
        for (const side of [-1, 1]) {
          put(pebble, roof, wx + side * 0.62, y + 1.83, z + 2.1, 0.17, 0.63, 0.095, side * 0.08);
        }
        put(block, 0x497685, wx, y + 1.8, z + 2.14, 0.8, 1.12, 0.08);
        put(block, cream, wx, y + 1.8, z + 2.2, 0.075, 1.15, 0.08);
        put(block, cream, wx, y + 1.8, z + 2.2, 0.84, 0.075, 0.08);
        put(block, 0xbd6948, wx, y + 1.17, z + 2.24, 1.15, 0.26, 0.43);
        for (let j = -2; j <= 2; j++)
          put(pebble, j % 2 ? 0xff8b79 : 0xffcd52, wx + j * 0.19, y + 1.38 + rand() * 0.11, z + 2.3, 0.14, 0.15, 0.13);
      }
      put(block, cream, x, y + 3.34, z, 2.78, 2.78, 4.04, Math.PI / 4);
      put(ball, oak, x, y + 3.92, z + 2.03, 0.48, 0.48, 0.1);
      put(ball, 0x568394, x, y + 3.92, z + 2.09, 0.37, 0.37, 0.1);
      for (const s of [0, 1]) {
        const c = s ? roof : oak;
        put(block, c, x, y + 1.1, z + 2.1 + s * 0.09, 1.45 - s * 0.24, 1.88, 0.19);
        put(ball, c, x, y + 2, z + 2.1 + s * 0.09, 0.73 - s * 0.12, 0.73 - s * 0.12, 0.12);
      }
      put(ball, cream, x, y + 2.93, z + 2.08, 0.27, 0.27, 0.11);
      put(pebble, roof, x, y + 2.93, z + 2.19, 0.18, 0.18, 0.065);
      put(ball, 0xffc247, x + 0.4, y + 1.28, z + 2.34, 0.1, 0.1, 0.1);
      put(block, 0xeab28a, x, y + 0.22, z + 2.5, 1.95, 0.25, 0.86);
      put(block, 0xe2906a, x + 1.29, y + 4.9, z - 1, 0.66, 1.83, 0.72);
      put(block, cream, x + 1.29, y + 5.82, z - 1, 0.84, 0.25, 0.9);
    }
    cottage(-6, -3, 0xd85548);
    cottage(0, -14, 0x439790);
    cottage(11, -8, 0xe07d43);
    const cast: number[][] = [];
    const green = [0x99c83b, 0x72b746, 0x63bb83, 0xfe8caa, 0xffae49];
    function tree(x: number, z: number, h: number, c: number) {
      const y = height(x, z);
      contacts.push([x, z, h * 0.42]);
      const phase = x * 1.7 + z * 0.3;
      put(trunk, oak, x, y + h * 0.28, z, h * 0.07, h * 0.63, h * 0.07, 0, phase);
      physics.addFixedCylinder(h * 0.29, h * 0.067, { x, y: y + h * 0.29, z });
      for (let j = 0; j < 5; j++) {
        const a = phase + j * 2.4;
        put(
          taper,
          oak,
          x + Math.cos(a) * h * 0.099,
          y + h * 0.52,
          z - Math.sin(a) * h * 0.099,
          h * 0.029,
          h * 0.41,
          h * 0.029,
          -0.55,
          a,
        );
        const dx = Math.cos(a) * h,
          dz = -Math.sin(a) * h;
        const cx = x + dx * 0.205,
          cz = z + dz * 0.205;
        const rise = h * (0.69 + rand() * 0.16);
        const radius = h * (0.207 + 0.035 * Math.cos(a * 3));
        put(crown, c, cx, y + rise, cz, radius, radius * 0.94, radius, 0.22, a);
        if (j % 2 === 0) {
          put(
            crown,
            c,
            cx + dx * 0.08,
            y + rise + radius * 0.58,
            cz + dz * 0.08,
            radius * 0.68,
            radius * 0.64,
            radius * 0.72,
            -0.3,
            a,
          );
        }
        // Project each lobe along the key light once, including the penumbra.
        if (!Quality.shadows) cast.push([cx - (rise * 18) / 26, cz - (rise * 9) / 26, radius * 1.2]);
      }
      put(crown, c, x, y + h * 0.93, z, h * 0.26, h * 0.23, h * 0.26, 0.15, phase);
    }
    for (const [x, z, h, i] of [
      [-5, 9, 5, 0],
      [9, 9, 5, 3],
      [-8, 4, 4, 3],
      [1.95, 2, 3.6, 1],
      [10, 1, 6, 0],
      [-10, -8, 6, 1],
      [6, -11, 4, 4],
      [-4, -13, 5, 3],
      [13, 15, 6, 2],
      [-9, 16, 5, 4],
    ])
      tree(x, z, h, green[i]);
    const details = groundDetails();
    for (let j = 0; j < 24; j++) {
      const a = (j * Math.PI) / 12;
      const x = 17 * Math.cos(a),
        z = 17 * Math.sin(a);
      if (Math.abs(x - river(z)) > 2.5) tree(x, z, 3 + rand() * 4, green[j % 5]);
      put(ball, 0x85bb77, x * 1.75, -2, z * 1.75, 10, 6 + rand() * 8, 10);
      // Open a low saddle behind the lane, framed by taller, staggered ridges.
      const saddle = Math.pow(Math.max(0, -Math.sin(a)), 20);
      const peak = 11 + rand() * 12 - 8 * saddle;
      details.bluff(a, 42 + 2 * Math.sin(5 * a), 10, peak, j * 2.4, j % 3 === 1);
      if (j % 2 === 0) {
        details.bluff(a + 0.105, 34, 6.5, peak * 0.77, j * 1.73, true);
      }
      const cloudY = 14 + rand() * 6;
      if (j % 4 === 2) {
        for (let k = -2; k <= 2; k++) {
          const rise = [1.5, 3.1, 4.4, 2.6, 1.2][k + 2];
          put(
            ball,
            0xfff9e9,
            x * 3.3 - k * 4 * Math.sin(a),
            cloudY * 1.4 + rise * 0.6,
            z * 3.3 + k * 4 * Math.cos(a),
            5.1,
            rise * 1.4,
            4.6,
          );
        }
      }
    }
    put(taper, cream, -10, 3, -14, 2.35, 7, 2.35);
    physics.addFixedCylinder(3.5, 2.2, { x: -10, y: 3, z: -14 });
    put(cone, 0xe67568, -10, 9.45, -14, 2.66, 6.25, 2.66);

    // A stone ribbon follows the meadow contour. Low stones are flush with the turf.
    for (let j = 0; j < 31; j++) {
      const z = pathZ(j),
        x = pathX(j);
      details.stone(
        x,
        z,
        0.61 + 0.07 * Math.cos(j * 4),
        0.385,
        0.068,
        Math.cos(z * 0.34) * 0.46 + Math.sin(j) * 0.13,
        [0xffbd83, 0xd3cbbb, 0xf4d5a5, 0xb8bdba][j % 4],
        true,
      );
      contacts.push([x, z, 0.82]);
    }
    for (let i = 0; i < 5; i++) {
      const x = stoneX(i - 2);
      const y = Math.max(0.06, height(x, crossingZ) + 0.06);
      put(ball, 0xdaa881, x, y - 0.31, crossingZ, 0.48, 0.33, 0.58);
      physics.addFixedCylinder(0.2, 0.43, { x, y: y - 0.2, z: crossingZ });
    }
    for (let i = 0; i < 128; i++) {
      const z = rand() * 36 - 18;
      const x = i < 36 ? river(z) + (i % 2 ? 1 : -1) * (1.6 + rand()) : rand() * 34 - 17;
      if (Math.abs(x - path(z)) < 1.3 || Math.abs(x - river(z)) < 1.55 || Math.abs(z - 6) < 0.8) continue;
      const y = height(x, z);
      if (i % 4 === 0) {
        const r = 0.27 + rand() * 0.52;
        details.stone(x, z, r, r * 0.92, r * 0.84, rand() * 0.4, i % 8 ? 0xbdb7ab : 0xa4b2ba);
        physics.addFixedCylinder(r * 0.42, r * 0.87, { x, y: y + r * 0.42, z });
        contacts.push([x, z, r * 1.5]);
      } else {
        contacts.push([x, z, 0.55]);
        put(pebble, 0x538e49, x, y + 0.08, z, 0.38, 0.24, 0.33);
        const petals = [0xff7086, 0xffdd51, 0xfff4d3][i % 3];
        for (let k = 0; k < 5; k++) {
          const angle = k * 2.4 + i,
            spread = (0.205 + 0.035 * rand()) * (k === 0 ? 0 : 1);
          const radius = 0.12 + rand() * 0.058;
          const cy = y + (k === 0 ? 0.32 : 0.25) + rand() * 0.025;
          details.flower(x + Math.cos(angle) * spread, cy, z + Math.sin(angle) * spread, petals, radius, angle);
        }
      }
    }

    // The terrain vertex order is shared with Rapier (Z varies fastest).
    const cells = 128,
      stride = cells + 1;
    const heights = new Float32Array(stride * stride);
    const ground = new T.PlaneGeometry(40, 40, cells, cells).rotateX(-Math.PI / 2);
    const pos = ground.getAttribute('position');
    const tint = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
    const grass = new T.Color(0x369c64),
      sunny = new T.Color(0xb1df66),
      sand = new T.Color(0xe7c287);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i);
      const y = height(x, z);
      heights[(i % stride) * stride + Math.floor(i / stride)] = y;
      pos.setY(i, y);
      shade.copy(grass).lerp(sunny, 0.42 + 0.28 * Math.sin(x * 0.65 + z * 0.28) + 0.16 * Math.cos(z) + rand() * 0.12);
      shade.lerp(sand, 1 - T.MathUtils.smoothstep(Math.abs(x - river(z)), 1.3, 1.94));
      let ao = 1;
      for (const [cx, cz, r] of contacts) {
        const d = ((x - cx) ** 2 + (z - cz) ** 2) / (r * r);
        if (d < 2) ao = Math.min(ao, 0.48 + 0.52 * T.MathUtils.smoothstep(d, 0, 2));
      }
      for (const [cx, cz] of roofs) {
        const edge = Math.max(Math.abs(x - cx) - 2.6, Math.abs(z - cz) - 2.45);
        ao = Math.min(ao, 0.48 + 0.52 * T.MathUtils.smoothstep(edge, -0.35, 0.45));
      }
      for (const [cx, cz, r] of cast) {
        if (Math.abs(x - cx) > r * 1.6 || Math.abs(z - cz) > r * 1.6) continue;
        const u = (x - cx) / r,
          v = (z - cz) / r;
        ao = Math.min(ao, 0.36 + 0.64 * T.MathUtils.smoothstep(0.68 * u * u + v * v - 0.34 * u * v, 0.5, 1.25));
      }
      shade.multiplyScalar(ao);
      shade.b *= 1 + (1 - ao) * 0.85;
      tint.setXYZ(i, shade.r, shade.g, shade.b);
    }
    ground.setAttribute('color', tint);
    ground.computeVertexNormals();
    const turf = new T.Mesh(
      mergeGeometries([ground, details.finish()]),
      new T.MeshStandardMaterial({ vertexColors: true, map: foliageTile(true) }),
    );
    turf.receiveShadow = true;
    root.add(turf);
    physics.addFixedHeightfield(cells, cells, heights, { x: 40, y: 1, z: 40 });
    for (const s of [-1, 1]) {
      physics.addFixedCuboid({ x: 20, y: 12, z: 0.2 }, { x: 0, y: 9, z: s * 20 });
      physics.addFixedCuboid({ x: 0.2, y: 12, z: 20 }, { x: s * 20, y: 9, z: 0 });
    }

    // Concentrate wave samples near the stepping stones without subdividing the entire creek.
    const water = new T.PlaneGeometry(4.1, 40, 16, 112).rotateX(-Math.PI / 2);
    const wp = water.getAttribute('position');
    const wake = new T.BufferAttribute(new Float32Array(wp.count), 1);
    const wc = new T.BufferAttribute(new Float32Array(wp.count * 3), 3);
    const deep = new T.Color(0x178ebc),
      shallow = new T.Color(0x8eeada);
    for (let i = 0; i < wp.count; i++) {
      const x = wp.getX(i);
      const row = Math.floor(i / (water.parameters.widthSegments + 1));
      // 46 rows upstream, 38 across the four-metre crossing, 28 downstream.
      const z =
        row < 46
          ? T.MathUtils.lerp(-20, crossingZ - 2, row / 46)
          : row < 84
            ? T.MathUtils.lerp(crossingZ - 2, crossingZ + 2, (row - 46) / 38)
            : T.MathUtils.lerp(crossingZ + 2, 20, (row - 84) / 28);
      const worldX = x + river(z);
      wp.setXYZ(i, worldX, 0, z);
      const radius = Math.hypot((worldX - nearestStoneX(worldX)) / 0.48, (z - crossingZ) / 0.58);
      wake.setX(i, radius);
      shade.copy(deep).lerp(shallow, Math.abs(x) * 0.55);
      wc.setXYZ(i, shade.r, shade.g, shade.b);
    }
    water.setAttribute('wake', wake);
    water.setAttribute('color', wc);
    const blue = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, transparent: true, opacity: 0.86 });
    blue.onBeforeCompile = (shader) => {
      shader.uniforms.flow = this.time;
      shader.vertexShader =
        'attribute float wake; uniform float flow;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        transformed.y += 0.014*sin(position.z*4.0+flow*2.0+position.x);
        float foam = (1.0-smoothstep(0.9,1.75,wake))*smoothstep(0.35,0.8,wake);
        vColor.rgb += vec3(0.6,0.8,0.78)*foam*(0.48+0.32*cos(wake*9.0-flow*3.4));
        float ripple = sin(position.z*5.0-flow*1.5+sin(position.x*4.0+flow*0.45));
        float glint = sin(position.x*8.0+position.z*2.0-flow);
        vColor.rgb += vec3(0.32,0.42,0.46)*smoothstep(0.72,1.0,ripple)*smoothstep(-0.15,0.9,glint);
      `,
        );
    };
    const stream = new T.Mesh(water, blue);
    stream.receiveShadow = true;
    root.add(stream);

    for (const [geo, list] of batches) {
      const mesh = new T.InstancedMesh(geo, geo === crown ? leaves : clay, list.length);
      list.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, shade.setHex(color));
      });
      mesh.castShadow = geo !== pebble;
      mesh.receiveShadow = true;
      root.add(mesh);
      ctx.onDispose(() => mesh.dispose());
    }
  }

  update(dt: number): void {
    this.time.value += dt;
    if (!this.ctx) return;
    const p = this.ctx.player.getFeetPosition(this.feet);
    const distance = Math.hypot(p.x - river(p.z), Math.max(0, p.y));
    const current = 1 - T.MathUtils.smoothstep(distance, 1.8, 10);
    this.ctx.setAmbientMix(0, current * 0.83, 0.61 - current * 0.26);
  }
  dispose(): void {
    this.ctx = null;
  }
}
