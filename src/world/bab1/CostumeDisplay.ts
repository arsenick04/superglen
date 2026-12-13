import * as THREE from 'three';
import { Avatar, type AvatarState } from '../../player/CharacterModels';
import type { LevelContext } from '../Level';

const displayPose: AvatarState = { speed: 0, airborne: false, vy: 0, flying: false, riding: false };

/** Showcase the Superglen costume as a translucent glowing cyan-blue sci-fi hologram before Glen wears it. */
export class CostumeDisplay {
  readonly root = new THREE.Group();
  private readonly suit = new Avatar('superglen', null, false, 0x000000, new THREE.Group());
  private readonly holoUniforms = { holoTime: { value: 0 } };
  private readonly beamMaterial = new THREE.ShaderMaterial({
    uniforms: { scan: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 beamUv;
      void main() {
        beamUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float scan;
      varying vec2 beamUv;
      void main() {
        float height = beamUv.y;
        float falloff = smoothstep(0.0, 0.12, height) * (1.0 - smoothstep(0.34, 1.0, height));
        float rays = 0.6 + 0.4 * pow(abs(sin(beamUv.x * 75.398)), 8.0);
        float stripe = 1.0 - smoothstep(0.005, 0.025, abs(height - scan));
        gl_FragColor = vec4(mix(vec3(0.06, 0.56, 0.96), vec3(0.45, 0.96, 1.0), stripe),
          falloff * rays * 0.14 + stripe * 0.3);
      }
    `,
  });

  constructor(ctx: LevelContext) {
    this.suit.whenRig((rig) => {
      // Translucent cyan-blue sci-fi hologram projection with scanlines, rising sweep, and Fresnel rim glow.
      rig.material.transparent = true;
      rig.material.opacity = 0.72;
      rig.material.depthWrite = true;
      rig.material.emissive.setHex(0x28c8ff);
      rig.material.emissiveIntensity = 0.92;
      rig.material.roughness = 0.25;
      rig.material.onBeforeCompile = (shader) => {
        shader.uniforms.holoTime = this.holoUniforms.holoTime;
        shader.vertexShader =
          'varying vec3 suitRestPosition;\nvarying vec3 holoWorldPos;\n' +
          shader.vertexShader
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nsuitRestPosition = position;')
            .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nholoWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader =
          'uniform float holoTime;\nvarying vec3 suitRestPosition;\nvarying vec3 holoWorldPos;\n' +
          shader.fragmentShader
            .replace(
              '#include <map_fragment>',
              `#include <map_fragment>
          vec2 opening = (suitRestPosition.xy - vec2(0.0, 0.095)) / vec2(0.177, 0.157);
          float inside = (1.0 - smoothstep(0.82, 1.05, length(opening))) * step(0.105, suitRestPosition.z);
          float luma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          vec3 holoBase = mix(vec3(0.06, 0.58, 0.95), vec3(0.55, 0.97, 1.0), clamp(luma * 1.15, 0.0, 1.0));
          diffuseColor.rgb = mix(holoBase, vec3(0.02, 0.12, 0.24), inside * 0.75);`,
            )
            .replace(
              '#include <emissivemap_fragment>',
              `#include <emissivemap_fragment>
          float scanlines = 0.78 + 0.22 * sin(holoWorldPos.y * 58.0 - holoTime * 7.5);
          float sweep = 1.0 - smoothstep(0.0, 0.16, abs(fract(holoWorldPos.y * 0.45 - holoTime * 0.42) - 0.5));
          float fresnel = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 1.85);
          float flicker = 0.94 + 0.06 * sin(holoTime * 21.0);
          totalEmissiveRadiance = (totalEmissiveRadiance * scanlines + vec3(0.32, 0.94, 1.0) * (fresnel * 1.15 + sweep * 0.65)) * flicker;
          diffuseColor.a *= clamp(0.52 + fresnel * 0.42 + sweep * 0.18, 0.42, 0.95) * scanlines;`,
            );
      };
      rig.material.customProgramCacheKey = () => 'barongsai-display-hologram';
      rig.material.needsUpdate = true;
    });

    this.suit.root.scale.setScalar(1.15);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.65, 2.65, 32, 1, true), this.beamMaterial);
    beam.position.y = 0.94;
    const emitterMaterial = new THREE.MeshBasicMaterial({ color: 0x5ddfff, toneMapped: false });
    for (const radius of [0.52, 0.67]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.012, 6, 40), emitterMaterial);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.37;
      this.root.add(ring);
    }
    this.root.add(this.suit.root, beam);
    ctx.onDispose(() => this.suit.dispose());
  }

  update(t: number): void {
    this.suit.pose(0, displayPose);
    this.suit.root.position.y = 0.11 + Math.sin(t * 2) * 0.075;
    this.suit.root.rotation.y = Math.PI / 2 + Math.sin(t * 0.75) * 0.46;
    this.beamMaterial.uniforms.scan.value = (t * 0.43) % 1;
    this.holoUniforms.holoTime.value = t;
  }
}
