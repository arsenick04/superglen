import * as THREE from 'three';
import { Combat } from '../config/combat';
import type { CharacterRig } from './CharacterModels';
import type { Silat } from './skills/Silat';

/** Rig-local directions, independent of the clip being sampled underneath the stance. */
export class SilatPose {
  private readonly saved = new Map<THREE.Bone, THREE.Quaternion>();
  private readonly arms: THREE.Bone[] = [];
  private readonly hips?: THREE.Bone;
  private readonly spine?: THREE.Bone;
  private readonly parent = new THREE.Quaternion();
  private readonly rotation = new THREE.Quaternion();
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly glove = new THREE.SphereGeometry(0.093, 14, 10);
  private readonly lacquer = new THREE.MeshStandardMaterial({ color: 0xd62010, roughness: 0.38, emissive: 0xff5000 });
  private readonly band = new THREE.CylinderGeometry(0.079, 0.072, 0.044, 14);
  private readonly gold = new THREE.MeshStandardMaterial({ color: 0xffb43a, roughness: 0.32 });
  private readonly mitts = [new THREE.Group(), new THREE.Group()];
  private applied = false;
  private readonly joints: THREE.Bone[];

  constructor(private readonly rig: CharacterRig, private readonly fighter: Silat) {
    const get = (name: string) => rig.mesh.skeleton.bones.find(b => b.name.replace(/^mixamorig:?/, '') === name);
    this.hips = get('Hips');
    this.spine = get('Spine');
    for (const side of ['Left', 'Right']) {
      for (const joint of ['Arm', 'ForeArm', 'Hand']) {
        const bone = get(side + joint);
        if (bone) this.arms.push(bone);
      }
    }
    this.joints = this.hips && this.spine && this.arms.length === 6 ? [this.hips, this.spine, ...this.arms] : [];
    for (const bone of this.joints) this.saved.set(bone, new THREE.Quaternion());
    for (const mitt of this.mitts) {
      const cuff = new THREE.Mesh(this.band, this.gold);
      cuff.position.y = -0.08;
      mitt.add(new THREE.Mesh(this.glove, this.lacquer), cuff);
      mitt.visible = false;
      rig.root.add(mitt);
    }
    rig.beforeMix = () => this.restore();
  }

  private restore(): void {
    if (!this.applied) return;
    for (let i = 0; i < this.joints.length; i++) {
      const joint = this.joints[i];
      joint.quaternion.copy(this.saved.get(joint)!);
    }
    this.applied = false;
  }

  dispose(): void {
    this.restore();
    this.rig.beforeMix = null;
    this.glove.dispose();
    this.lacquer.dispose();
    this.band.dispose();
    this.gold.dispose();
    for (const mitt of this.mitts) mitt.removeFromParent();
  }

  private parentRotation(bone: THREE.Bone): void {
    this.parent.identity();
    for (let p = bone.parent; p && p !== this.rig.root; p = p.parent) this.parent.premultiply(p.quaternion);
  }

  private point(i: number, x: number, y: number, z: number): void {
    const bone = this.arms[i];
    this.parentRotation(bone);
    this.from.copy(this.arms[i + 1].position).normalize().applyQuaternion(bone.quaternion);
    this.to.set(x, y, z).normalize().applyQuaternion(this.parent.invert());
    bone.quaternion.premultiply(this.rotation.setFromUnitVectors(this.from, this.to));
  }

  private turn(bone: THREE.Bone, x: number, y: number, radians: number): void {
    this.parentRotation(bone);
    this.axis.set(x, y, 0).applyQuaternion(this.parent.invert());
    bone.quaternion.premultiply(this.rotation.setFromAxisAngle(this.axis, radians));
  }

  fist(out: THREE.Vector3): void {
    const move = this.fighter.move;
    this.mitts[move === 'kiri' || move === 'putar' ? 0 : 1].getWorldPosition(out);
  }

  apply(guard: boolean): void {
    if (!this.joints.length) return;
    this.restore();
    for (let i = 0; i < this.joints.length; i++) {
      const joint = this.joints[i];
      this.saved.get(joint)!.copy(joint.quaternion);
    }
    this.applied = true;
    const { move, time, charge } = this.fighter;
    const impact = move ? Combat.silat.moves[move][0] : 1;
    const end = move ? Combat.silat.moves[move][1] : 1;
    const progress = move ? Math.min(1, time / impact) : 0;
    const extension = time < impact ? progress ** 2 : Math.max(0, 1 - ((time - impact) / (end - impact)) ** 2 * 2);
    const both = move === 'auman' || move === 'bara';
    const left = move === 'kiri' || move === 'putar';
    const spin = move === 'putar' ? progress * progress * (3 - 2 * progress) * Math.PI * 2 : 0;
    this.turn(this.hips!, 0, 1, spin + 0.14 - charge * 0.38);
    this.turn(this.spine!, 1, 0, 0.015 + extension * (move === 'udara' ? 0.5 : 0.11) - 0.17 * charge);
    this.turn(this.spine!, 0, 1, (both ? 0 : left ? -0.43 : 0.43) * extension);
    this.lacquer.emissiveIntensity = 0.05 + charge + (both ? extension : 0);
    this.rig.root.updateWorldMatrix(true, false);
    for (let side = 0; side < 2; side++) {
      const sign = side ? -1 : 1;
      const e = both || left === (side === 0) ? extension : 0;
      const bend = 1 - e;
      const drop = move === 'udara' ? -0.76 : 0.04;
      this.point(side * 3, sign * 0.32 * bend, -0.86 * bend + drop * e, 0.36 + e - charge * 0.8);
      this.point(side * 3 + 1, -sign * (0.38 - 0.24 * e), (guard ? 1.3 : 0.78) * bend + drop * e, 0.7 + e);
      const mitt = this.mitts[side];
      const forearm = this.arms[side * 3 + 1];
      this.arms[side * 3 + 2].getWorldPosition(mitt.position);
      this.rig.root.worldToLocal(mitt.position);
      forearm.getWorldPosition(this.from);
      this.rig.root.worldToLocal(this.from);
      this.to.subVectors(mitt.position, this.from).normalize();
      mitt.position.addScaledVector(this.to, 0.042 + 0.03 * e);
      mitt.quaternion.setFromUnitVectors(this.axis.set(0, 1, 0), this.to);
      mitt.visible = true;
    }
  }
}
