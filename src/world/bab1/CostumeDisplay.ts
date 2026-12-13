import * as THREE from 'three';
import { Avatar, type AvatarState } from '../../player/CharacterModels';
import type { LevelContext } from '../Level';

const displayPose: AvatarState = { speed: 0, airborne: false, vy: 0, flying: false, riding: false };

/** Showcase the game's red and gold costume using the already loaded character atlas. */
export class CostumeDisplay {
  readonly root = new THREE.Group();
  private readonly suit = new Avatar('superglen', null, false, 0x000000, new THREE.Group());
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
        gl_FragColor = vec4(mix(vec3(0.06, 0.52, 0.94), vec3(0.3, 0.94, 1.0), stripe),
          falloff * rays * 0.11 + stripe * 0.26);
      }
    `,
  });

  constructor(ctx: LevelContext) {
    this.suit.whenRig((rig) => {
      // Shade the face opening like a dark visor on this display copy only.
      rig.material.onBeforeCompile = (shader) => {
        shader.vertexShader =
          'varying vec3 suitRestPosition;\n' +
          shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsuitRestPosition = position;');
        shader.fragmentShader =
          'varying vec3 suitRestPosition;\n' +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#include <map_fragment>
          vec2 opening = (suitRestPosition.xy - vec2(0.0, 0.095)) / vec2(0.177, 0.157);
          float inside = (1.0 - smoothstep(0.82, 1.05, length(opening))) * step(0.105, suitRestPosition.z);
          vec3 lining = vec3(0.009, 0.014, 0.025) + 0.05 * diffuseColor.rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb, lining, inside);`,
          );
      };
      rig.material.customProgramCacheKey = () => 'barongsai-display-cavity';
      rig.material.emissive.setHex(0x17658c);
      rig.material.emissiveIntensity = 0.18;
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
  }
}
