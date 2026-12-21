import * as THREE from 'three';

const DURATION_UP = 2.45;
const DURATION_DOWN = 1.5;

const mandalaVertex = /* glsl */ `
  varying vec2 vPos;
  void main() {
    vPos = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Sacred 8-point golden star & dual lotus-medallion magic circle shader (crisp even in midday sunlight). */
const mandalaFragment = /* glsl */ `
  varying vec2 vPos;
  uniform vec3 uColor;
  uniform vec3 uCoreColor;
  uniform vec3 uBaseColor;
  uniform float uStrength;
  uniform float uTime;

  void main() {
    float r = length(vPos);
    if (r > 1.02) discard;
    float a = atan(vPos.y, vPos.x);

    // Outer & inner sacred medallion rings
    float outerRing = 1.0 - smoothstep(0.012, 0.036, abs(r - 0.92));
    float midRing   = 1.0 - smoothstep(0.010, 0.028, abs(r - 0.68));
    float innerRing = 1.0 - smoothstep(0.008, 0.026, abs(r - 0.42));

    // Sacred 8-point star geometry (two rotated overlapping squares / 8-petal lotus star)
    float s1 = max(abs(vPos.x), abs(vPos.y));
    float rot = 0.70710678;
    vec2 rv = vec2(vPos.x * rot - vPos.y * rot, vPos.x * rot + vPos.y * rot);
    float s2 = max(abs(rv.x), abs(rv.y));
    float star1 = 1.0 - smoothstep(0.010, 0.032, abs(s1 - 0.50));
    float star2 = 1.0 - smoothstep(0.010, 0.032, abs(s2 - 0.50));
    float starMask = max(star1, star2) * (1.0 - smoothstep(0.68, 0.75, r));

    // 24 sacred compass runes between mid & outer rings
    float slice = abs(fract(a * 24.0 / 6.2831853 + 0.5) - 0.5);
    float ticks = (1.0 - smoothstep(0.08, 0.16, slice))
      * smoothstep(0.71, 0.75, r) * (1.0 - smoothstep(0.84, 0.88, r));

    // 8 radiant lotus rays pulsing outward from center
    float petal = pow(0.5 + 0.5 * cos(a * 8.0), 5.0) * smoothstep(0.12, 0.42, r) * (1.0 - smoothstep(0.70, 0.95, r));

    // Subtle rich ceremonial backdrop disk so golden runes pop crisply on bright sunlit ground
    float diskMask = (1.0 - smoothstep(0.92, 0.98, r)) * (0.28 + 0.12 * smoothstep(0.35, 0.90, r));
    float pulse = 0.88 + 0.12 * sin(uTime * 8.0);
    float lines = max(max(outerRing, midRing * 0.92), max(innerRing * 0.85, max(starMask, ticks * 0.95)));
    float alpha = uStrength * clamp(max(diskMask, lines * 0.96 + petal * 0.52), 0.0, 0.95);
    vec3 lineCol = mix(uColor, uCoreColor, clamp(starMask * 0.65 + outerRing * 0.45, 0.0, 1.0)) * pulse;
    vec3 col = mix(uBaseColor, lineCol, clamp(lines * 1.15 + petal * 0.75, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

const beamVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mv.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

/** Hollow rim-lit sacred pillar of light with ascending helical golden rays (keeps Superglen crystal clear inside!). */
const beamFragment = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  uniform vec3 uColor;
  uniform vec3 uCoreColor;
  uniform float uStrength;
  uniform float uTime;

  void main() {
    vec3 V = normalize(vViewPos);
    vec3 N = normalize(vNormalView);
    float facing = abs(dot(N, V));
    // Glowing rim halo along the column edges while staying sheer in front of Glen's body!
    float rim = pow(1.0 - facing, 1.35) * smoothstep(0.02, 0.24, facing);
    float centerVeil = 0.08 * pow(facing, 1.5);

    // Vertical fade (radiant near feet & torso, tapering into celestial sky rays above)
    float vFade = smoothstep(0.0, 0.08, vUv.y) * pow(1.0 - vUv.y, 1.35);

    // Ascending helical streams & golden vertical light shafts
    float angle = vUv.x * 6.2831853;
    float helix1 = 0.5 + 0.5 * sin(angle * 3.0 - vUv.y * 14.0 + uTime * 7.5);
    float rays = pow(0.5 + 0.5 * sin(angle * 8.0 + uTime * 2.2), 4.0);
    float pattern = 0.42 + 0.45 * pow(helix1, 2.2) + 0.38 * rays;

    float alpha = uStrength * vFade * (centerVeil + rim * 0.85 + rays * 0.26 * smoothstep(0.05, 0.35, facing)) * pattern;
    vec3 col = mix(uColor, uCoreColor, clamp(rim * 0.55 + rays * 0.65, 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.62));
    #include <colorspace_fragment>
  }
`;

/** Build one smooth coiled ascending magical silk-light ribbon (zero per-frame allocations). */
function buildHelixRibbonGeometry(turns: number, height: number, rBottom: number, rTop: number, width: number, phaseOffset: number): THREE.BufferGeometry {
  const segs = 56;
  const positions = new Float32Array((segs + 1) * 2 * 3);
  const uvs = new Float32Array((segs + 1) * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ang = phaseOffset + t * turns * Math.PI * 2;
    // Taper gently at both tips so the ribbon looks like flowing celestial silk.
    const taper = Math.sin(t * Math.PI);
    const halfW = width * 0.5 * (0.25 + 0.75 * taper);
    const rad = THREE.MathUtils.lerp(rBottom, rTop, t) + Math.sin(t * Math.PI) * 0.22;
    const y = t * height;
    const cx = Math.cos(ang) * rad;
    const cz = Math.sin(ang) * rad;

    const v0 = i * 2;
    const v1 = v0 + 1;
    positions[v0 * 3] = cx;
    positions[v0 * 3 + 1] = y - halfW;
    positions[v0 * 3 + 2] = cz;
    positions[v1 * 3] = cx;
    positions[v1 * 3 + 1] = y + halfW;
    positions[v1 * 3 + 2] = cz;

    uvs[v0 * 2] = t;
    uvs[v0 * 2 + 1] = 0;
    uvs[v1 * 2] = t;
    uvs[v1 * 2 + 1] = 1;

    if (i < segs) {
      const a = v0;
      const b = v1;
      const c = v0 + 2;
      const d = v1 + 2;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

const ribbonVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ribbonFragment = /* glsl */ `
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform vec3 uEdgeColor;
  uniform float uOpacity;
  uniform float uProgress;
  void main() {
    float edgeV = 1.0 - abs(vUv.y * 2.0 - 1.0);
    float softV = pow(edgeV, 1.15);
    float ends = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
    float shimmer = 0.78 + 0.22 * sin(vUv.x * 20.0 - uProgress * 14.0);
    float a = uOpacity * softV * ends * shimmer;
    vec3 col = mix(uEdgeColor, uColor, smoothstep(0.15, 0.85, softV));
    gl_FragColor = vec4(col, clamp(a, 0.0, 0.88));
    #include <colorspace_fragment>
  }
`;

export type TransformPulse = 'none' | 'crest' | 'echo';

/**
 * Magical, dramatic, and sacred Barongsai-hero transformation choreography.
 * Uses pure GPU shaders + instanced jewel crystals; hidden when idle (0 draw calls, 0 per-frame allocations).
 */
export class TransformationFx {
  private readonly root = new THREE.Group();
  private readonly ringMat: THREE.ShaderMaterial;
  private readonly innerRingMat: THREE.ShaderMaterial;
  private readonly ring: THREE.Mesh;
  private readonly innerRing: THREE.Mesh;
  private readonly beamMat: THREE.ShaderMaterial;
  private readonly beam: THREE.Mesh;
  private readonly ribbonAMat: THREE.ShaderMaterial;
  private readonly ribbonBMat: THREE.ShaderMaterial;
  private readonly ribbonA: THREE.Mesh;
  private readonly ribbonB: THREE.Mesh;
  private readonly orbit: THREE.InstancedMesh;
  private readonly markers: THREE.InstancedMesh;
  private readonly pose = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private age = 0;
  private poweringUp = true;

  constructor(scene: THREE.Scene) {
    this.root.name = 'transformation-fx';
    this.root.visible = false;

    const ringGeo = new THREE.PlaneGeometry(2, 2);
    this.ringMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffb81c) },
        uCoreColor: { value: new THREE.Color(0xfff4bd) },
        uBaseColor: { value: new THREE.Color(0x7c2008) },
        uStrength: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: mandalaVertex,
      fragmentShader: mandalaFragment,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ring = new THREE.Mesh(ringGeo, this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 5;

    this.innerRingMat = this.ringMat.clone();
    this.innerRing = new THREE.Mesh(ringGeo, this.innerRingMat);
    this.innerRing.rotation.x = -Math.PI / 2;
    this.innerRing.renderOrder = 5;

    // Sacred ascending rim-lit pillar of golden light (8.2 m tall, open-ended cylinder).
    const beamGeo = new THREE.CylinderGeometry(1.05, 1.24, 8.2, 28, 1, true);
    beamGeo.translate(0, 4.1, 0);
    this.beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xff9b18) },
        uCoreColor: { value: new THREE.Color(0xfff3b8) },
        uStrength: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: beamVertex,
      fragmentShader: beamFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.beam = new THREE.Mesh(beamGeo, this.beamMat);
    this.beam.frustumCulled = false;
    this.beam.renderOrder = 6;

    // Twin swirling magical silk-light ribbons wrapping around Glen (rich gold & Barongsai crimson!).
    const ribGeoA = buildHelixRibbonGeometry(2.3, 3.2, 1.12, 0.48, 0.22, 0);
    const ribGeoB = buildHelixRibbonGeometry(2.3, 3.2, 1.12, 0.48, 0.19, Math.PI);
    this.ribbonAMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xfff099) },
        uEdgeColor: { value: new THREE.Color(0xff9c14) },
        uOpacity: { value: 0 },
        uProgress: { value: 0 },
      },
      vertexShader: ribbonVertex,
      fragmentShader: ribbonFragment,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ribbonBMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffae42) },
        uEdgeColor: { value: new THREE.Color(0xe62e1e) },
        uOpacity: { value: 0 },
        uProgress: { value: 0 },
      },
      vertexShader: ribbonVertex,
      fragmentShader: ribbonFragment,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ribbonA = new THREE.Mesh(ribGeoA, this.ribbonAMat);
    this.ribbonB = new THREE.Mesh(ribGeoB, this.ribbonBMat);
    this.ribbonA.frustumCulled = this.ribbonB.frustumCulled = false;
    this.ribbonA.renderOrder = this.ribbonB.renderOrder = 7;

    // 64 shimmering jewel starlight diamonds spiraling skyward + 8 floating sacred crest monoliths.
    const crystalGeo = new THREE.OctahedronGeometry(1);
    this.orbit = new THREE.InstancedMesh(
      crystalGeo,
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }),
      64,
    );
    this.markers = new THREE.InstancedMesh(
      crystalGeo,
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }),
      8,
    );
    this.orbit.frustumCulled = this.markers.frustumCulled = false;
    this.orbit.renderOrder = this.markers.renderOrder = 7;
    this.orbit.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.markers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.root.add(this.ring, this.innerRing, this.beam, this.ribbonA, this.ribbonB, this.orbit, this.markers);
    scene.add(this.root);
  }

  start(poweringUp: boolean, feet: THREE.Vector3): void {
    this.age = 0;
    this.poweringUp = poweringUp;
    this.root.visible = true;

    this.ringMat.uniforms.uColor.value.setHex(poweringUp ? 0xffb81c : 0x5cc8ff);
    this.ringMat.uniforms.uCoreColor.value.setHex(poweringUp ? 0xfff5c0 : 0xebfbff);
    this.ringMat.uniforms.uBaseColor.value.setHex(poweringUp ? 0x7c1f08 : 0x0b3a5c);
    this.innerRingMat.uniforms.uColor.value.setHex(poweringUp ? 0xff4c24 : 0x99e2ff);
    this.innerRingMat.uniforms.uCoreColor.value.setHex(0xfff7cf);
    this.innerRingMat.uniforms.uBaseColor.value.setHex(poweringUp ? 0x621606 : 0x0a2e4a);

    this.beamMat.uniforms.uColor.value.setHex(poweringUp ? 0xff9b18 : 0x56c2ff);
    this.beamMat.uniforms.uCoreColor.value.setHex(poweringUp ? 0xfff1a8 : 0xdcf7ff);

    this.ribbonAMat.uniforms.uColor.value.setHex(poweringUp ? 0xfff2a6 : 0xdbf6ff);
    this.ribbonAMat.uniforms.uEdgeColor.value.setHex(poweringUp ? 0xff9e14 : 0x38a8f0);
    this.ribbonBMat.uniforms.uColor.value.setHex(poweringUp ? 0xffb240 : 0xfff2b8);
    this.ribbonBMat.uniforms.uEdgeColor.value.setHex(poweringUp ? 0xe62e1e : 0x54b8f5);

    for (let i = 0; i < this.orbit.count; i++) {
      const m = i % 3;
      const tint = poweringUp
        ? m === 0 ? 0xffc424 : m === 1 ? 0xfff3b0 : 0xf04022
        : m === 0 ? 0x5ccbff : m === 1 ? 0xfff2ba : 0x9ce2ff;
      this.orbit.setColorAt(i, this.tint.setHex(tint));
    }
    this.orbit.instanceColor!.needsUpdate = true;
    (this.markers.material as THREE.MeshBasicMaterial).color.setHex(poweringUp ? 0xffc224 : 0x70d0ff);
    this.update(0, feet);
  }

  clear(): void {
    this.root.visible = false;
  }

  /** Advance the sacred transformation choreography; returns 'crest' or 'echo' on climax frames. */
  update(dt: number, feet: THREE.Vector3): TransformPulse {
    if (!this.root.visible) return 'none';
    const previousAge = this.age;
    this.age += dt;
    const duration = this.poweringUp ? DURATION_UP : DURATION_DOWN;
    const t = this.age / duration;
    if (t >= 1) {
      this.clear();
      return 'none';
    }

    const up = this.poweringUp;
    const build = THREE.MathUtils.smoothstep(t, 0, 0.14);
    const fade = 1 - THREE.MathUtils.smoothstep(t, 0.48, 1);
    const crestBell = Math.exp(-Math.pow((t - 0.16) / 0.12, 2));
    const gather = up ? t : 1 - t;

    this.root.position.copy(feet);

    // 1. Dual counter-rotating sacred star mandalas on the ground
    this.ring.position.y = 0.045;
    this.ring.rotation.z = this.age * (up ? 1.55 : -1.35);
    const ringScale = (up ? 0.95 : 0.78) + (up ? 1.85 : 1.15) * Math.sqrt(t);
    this.ring.scale.setScalar(ringScale);
    this.ringMat.uniforms.uStrength.value = (up ? 0.94 : 0.80) * build * fade;
    this.ringMat.uniforms.uTime.value = this.age;

    this.innerRing.position.y = 0.068;
    this.innerRing.rotation.z = -this.age * (up ? 2.4 : -2.1);
    this.innerRing.scale.setScalar(ringScale * 0.62);
    this.innerRingMat.uniforms.uStrength.value = (up ? 0.84 : 0.68) * build * fade;
    this.innerRingMat.uniforms.uTime.value = this.age;

    // 2. Ascending rim-lit sacred pillar of golden light (translucent center keeps hero crystal clear!)
    const beamBuild = THREE.MathUtils.smoothstep(t, 0, 0.11);
    const beamFade = 1 - THREE.MathUtils.smoothstep(t, 0.24, 0.78);
    const beamRadius = (up ? 0.96 : 0.78) + 0.50 * crestBell - 0.30 * t;
    this.beam.scale.set(Math.max(0.25, beamRadius), 0.38 + 0.92 * Math.sqrt(Math.min(1, t * 2.4)), Math.max(0.25, beamRadius));
    this.beamMat.uniforms.uStrength.value = (up ? 0.62 : 0.46) * beamBuild * beamFade;
    this.beamMat.uniforms.uTime.value = this.age;

    // 3. Twin swirling magical silk-light ribbons coiling around Glen
    const ribFade = 1 - THREE.MathUtils.smoothstep(t, 0.32, 0.82);
    const ribSpin = this.age * (up ? 5.6 : -4.4);
    const ribScale = 0.82 + 0.52 * t;
    this.ribbonA.rotation.y = ribSpin;
    this.ribbonB.rotation.y = ribSpin + 0.45;
    this.ribbonA.position.y = 0.08 + t * (up ? 0.95 : -0.35);
    this.ribbonB.position.y = 0.14 + t * (up ? 1.15 : -0.25);
    this.ribbonA.scale.set(ribScale, 0.72 + 0.42 * build, ribScale);
    this.ribbonB.scale.set(ribScale * 1.07, 0.72 + 0.42 * build, ribScale * 1.07);
    this.ribbonAMat.uniforms.uOpacity.value = (up ? 0.86 : 0.68) * build * ribFade;
    this.ribbonBMat.uniforms.uOpacity.value = (up ? 0.82 : 0.64) * build * ribFade;
    this.ribbonAMat.uniforms.uProgress.value = this.age;
    this.ribbonBMat.uniforms.uProgress.value = this.age;

    // 4. 64 shimmering jewel starlight diamonds spiraling upward & fanning outward after the crest
    (this.orbit.material as THREE.MeshBasicMaterial).opacity = 0.94 * build * fade;
    (this.markers.material as THREE.MeshBasicMaterial).opacity = 0.94 * build * fade;
    const burstOut = THREE.MathUtils.smoothstep(t, 0.15, 0.62);

    for (let i = 0; i < this.orbit.count; i++) {
      const strand = i % 3;
      const idx = Math.floor(i / 3);
      const phase = idx / Math.max(1, Math.floor(this.orbit.count / 3));
      const angle = gather * 11.5 + phase * 6.8 + strand * ((Math.PI * 2) / 3);
      const radius = (0.78 - phase * 0.22) + (up ? 0.96 * burstOut : -0.30 * t);
      const y = 0.12 + 2.55 * phase + gather * (up ? 1.05 : 0.35);
      this.pose.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      this.pose.rotation.set(angle * 0.6, angle, angle * 0.8);
      const twinkle = 0.72 + 0.42 * Math.sin(this.age * 16 + i * 1.7);
      const baseSz = i % 5 === 0 ? 0.09 : i % 2 === 0 ? 0.056 : 0.038;
      const sz = baseSz * build * twinkle;
      this.pose.scale.set(sz, sz * 1.75, sz);
      this.pose.updateMatrix();
      this.orbit.setMatrixAt(i, this.pose.matrix);
    }

    // 5. 8 floating sacred crest monoliths rising around the mandala perimeter
    for (let i = 0; i < this.markers.count; i++) {
      const angle = (i * Math.PI) / 4 + this.ring.rotation.z;
      const radius = ringScale * 0.84;
      const lift = 0.26 + Math.sin(t * Math.PI) * (up ? 0.95 : 0.42) + (i % 2) * 0.14;
      this.pose.position.set(Math.cos(angle) * radius, lift, Math.sin(angle) * radius);
      this.pose.rotation.set(0, -angle, 0.22 * (1 - burstOut));
      const sc = build * (1 + 0.25 * crestBell);
      this.pose.scale.set(0.072 * sc, 0.24 * sc, 0.072 * sc);
      this.pose.updateMatrix();
      this.markers.setMatrixAt(i, this.pose.matrix);
    }

    this.orbit.instanceMatrix.needsUpdate = this.markers.instanceMatrix.needsUpdate = true;

    const crestAt = up ? 0.38 : 0.26;
    if (previousAge < crestAt && this.age >= crestAt) return 'crest';
    if (up && previousAge < 0.92 && this.age >= 0.92) return 'echo';
    return 'none';
  }
}
