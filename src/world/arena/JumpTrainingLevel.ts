import * as THREE from 'three';
import { startGate } from '../../core/StartGate';
import { makeMaterials } from '../bab1/Batch';
import { C, Kit } from '../bab1/Kit';
import { Hangar } from '../bab2/Hangar';
import { HALL } from '../bab2/Layout';
import type { Level, LevelContext } from '../Level';
import { travel } from '../progress';
import { mountWorldVisualPolish, type WorldPolishHandle } from '../../fx/WorldVisualPolish';

interface Course {
  name: string;
  start: { x: number; z: number };
  radius: number;
  color: number;
  /** Dialog line played when advancing to the NEXT course (ignored on the last). */
  nextLine?: { id: string; speaker: 'nino'; text: string };
  steps: readonly { x: number; z: number; top: number }[];
}

const JUMP_LINES = {
  intro: { id: 'jump_nino_intro', speaker: 'nino' as const, text: 'Mulai dari lintasan mudah: pijakannya besar. Setelah itu menengah dan sulit!' },
  toMenengah: { id: 'jump_nino_menengah', speaker: 'nino' as const, text: 'Lintasan mudah selesai! Sekarang ayo coba lintasan menengah.' },
  toSulit: { id: 'jump_nino_sulit', speaker: 'nino' as const, text: 'Lintasan menengah selesai! Sekarang lintasan terakhir, pakai lompat ganda, ya!' },
  done: { id: 'jump_nino_done', speaker: 'nino' as const, text: 'Hebat! Pijakan kecil dan lompat ganda berhasil! Latihan selesai!' },
} as const;

const COURSES: readonly Course[] = [
  {
    name: 'mudah', start: { x: -10, z: -3 }, radius: 1.7, color: C.MINT,
    nextLine: JUMP_LINES.toMenengah,
    steps: [
      { x: -10, z: -8, top: 0.65 }, { x: -10, z: -13, top: 1.0 },
      { x: -10, z: -18, top: 1.35 }, { x: -10, z: -23, top: 1.7 },
    ],
  },
  {
    name: 'menengah', start: { x: 0, z: -3 }, radius: 1.25, color: C.ORANGE,
    nextLine: JUMP_LINES.toSulit,
    steps: [
      { x: -1.0, z: -7.6, top: 0.8 }, { x: 1.0, z: -12.2, top: 1.55 },
      { x: -1.0, z: -16.8, top: 2.3 }, { x: 1.0, z: -21.4, top: 3.05 },
      { x: 0, z: -26, top: 3.8 },
    ],
  },
  {
    name: 'sulit', start: { x: 10, z: -3 }, radius: 1.15, color: C.RED,
    // Kid-friendly ~1.85 m rises: teaches double jump (level 0 + air jump reaches 2.8 m) with generous 1.15 m landing pads.
    steps: [
      { x: 10, z: -7.5, top: 1.0 }, { x: 9.2, z: -12, top: 2.85 },
      { x: 10.8, z: -16.5, top: 4.75 }, { x: 10, z: -21, top: 6.6 },
    ],
  },
] as const;

/** Post-Ular lesson inside Nino's hangar: large, medium, then small/double-jump platforms. */
export class JumpTrainingLevel implements Level {
  readonly id = 'jump-training';
  readonly spawn = { x: -10, y: 0, z: -3, yaw: Math.PI };
  private ctx: LevelContext | null = null;
  private hangar: Hangar | null = null;
  private polish: WorldPolishHandle | null = null;
  private lavaMat: THREE.MeshBasicMaterial | null = null;
  private readonly feet = new THREE.Vector3();
  private stage = 0;
  private advancing = false;
  private courseStarted = false;
  private resetCooldown = 0.8;
  private time = 0;

  build(ctx: LevelContext): void {
    this.ctx = ctx;
    ctx.scene.background = new THREE.Color(0xcfe3ff);
    ctx.scene.fog = new THREE.Fog(0xdfeaff, 70, 160);
    ctx.root.add(new THREE.HemisphereLight(0xf4f9ff, 0xd9d2c4, 1.7));
    const sun = new THREE.DirectionalLight(0xfff0d0, 1.5);
    sun.position.set(18, 22, 8);
    ctx.root.add(sun);

    const kit = new Kit(ctx.physics, makeMaterials(), false);
    this.hangar = new Hangar(ctx, kit);
    this.polish = mountWorldVisualPolish(ctx, {
      mood: 'day',
      surface: 'asphalt',
      applyHdri: true,
      preserveBackground: true,
      clouds: false,
      sunOffset: [12, 24, 6],
      rayColor: 0xfff5d8,
      rayStrength: 0.11,
      rays: [
        [-10, 0, -14, 0.72],
        [0, 0, -16, 0.78],
        [10, 0, -14, 0.72],
      ],
    });
    ctx.onDispose(() => { this.polish = null; });
    // The ordinary hangar floor becomes a clearly readable lava hazard during this lesson.
    this.lavaMat = new THREE.MeshBasicMaterial({ color: 0xff3b16, transparent: true, opacity: 0.76, toneMapped: false });
    const lava = new THREE.Mesh(new THREE.PlaneGeometry(HALL.maxX - HALL.minX - 1, HALL.maxZ - HALL.minZ - 1), this.lavaMat);
    lava.geometry.rotateX(-Math.PI / 2);
    lava.position.set(0, 0.018, (HALL.minZ + HALL.maxZ) / 2);
    ctx.root.add(lava);
    for (const course of COURSES) {
      kit.glow.cyl(2.15, 0.035, [course.start.x, 0.04, course.start.z], 0x73ff9a);
      for (const step of course.steps) {
        kit.solidCyl(course.radius, step.top, [step.x, step.top / 2, step.z], course.color);
        kit.glow.cyl(course.radius + 0.05, 0.06, [step.x, step.top + 0.03, step.z], 0xffd23f);
      }
    }
    kit.build(ctx.root);

    ctx.game.setPlayerMode('superglen', false);
    ctx.game.setTransformAllowed(false);
    ctx.game.setSkills({ laser: false, shield: false, fly: false });
    ctx.player.flight.bounds = { minX: HALL.minX + 0.5, maxX: HALL.maxX - 0.5, minZ: HALL.minZ + 0.5, maxZ: HALL.maxZ - 0.5 };
    ctx.audio.music.setScene('latihan');
    this.setGoal();
    ctx.seq.run(async () => {
      await ctx.seq.waitUntil(() => startGate.started);
      await ctx.dialog.say(JUMP_LINES.intro, { lockControls: true });
    });
    ctx.game.debugInfo.jumpTrainingStage = 1;
    ctx.game.debugInfo.jumpTrainingCourse = COURSES[0].name;
  }

  fixedUpdate(dt: number): void {
    const ctx = this.ctx;
    const course = COURSES[this.stage];
    const goal = course?.steps[course.steps.length - 1];
    if (!ctx || !course || !goal || this.advancing || !ctx.game.controlsEnabled) return;
    this.resetCooldown = Math.max(0, this.resetCooldown - dt);
    ctx.player.getFeetPosition(this.feet);
    if (this.feet.y > 0.28) this.courseStarted = true;
    if (this.courseStarted && this.resetCooldown <= 0 && this.feet.y < 0.12) {
      ctx.fx.sparkles.burst(this.feet.x, 0.15, this.feet.z, 18, 2.6, 0xff6a24, { gravity: -0.5, life: 0.7, up: 1.5 });
      ctx.player.rhythm.reset();
      ctx.player.placeAt(course.start.x, 0, course.start.z, Math.PI);
      ctx.cameraRig.snapBehind(Math.PI);
      this.courseStarted = false;
      this.resetCooldown = 0.8;
      ctx.game.debugInfo.jumpTrainingFalls = Number(ctx.game.debugInfo.jumpTrainingFalls ?? 0) + 1;
      return;
    }
    if (Math.hypot(this.feet.x - goal.x, this.feet.z - goal.z) > course.radius + 0.35 || Math.abs(this.feet.y - goal.top) > 0.7) return;
    this.advancing = true;
    ctx.seq.run(async () => {
      ctx.fx.sparkles.burst(goal.x, goal.top + 0.25, goal.z, 28, 3.5, 0xffd23f, { gravity: 2, life: 1, up: 0.8 });
      this.stage++;
      if (this.stage < COURSES.length) {
        const next = COURSES[this.stage];
        await ctx.dialog.say(course.nextLine ?? JUMP_LINES.toSulit, { lockControls: true });
        ctx.player.placeAt(next.start.x, 0, next.start.z, Math.PI);
        ctx.cameraRig.snapBehind(Math.PI);
        this.courseStarted = false;
        this.resetCooldown = 0.8;
        ctx.game.debugInfo.jumpTrainingStage = this.stage + 1;
        ctx.game.debugInfo.jumpTrainingCourse = next.name;
        this.setGoal();
        this.advancing = false;
        return;
      }
      ctx.objectives.clear();
      await ctx.dialog.say(JUMP_LINES.done, { lockControls: true });
      ctx.save.setInterlude('');
      await travel(ctx.game, 'lab', 'labFromHangar');
    });
  }

  update(dt: number): void {
    this.time += dt;
    if (this.lavaMat) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 2.2);
      this.lavaMat.color.setRGB(1, 0.12 + pulse * 0.12, 0.025);
      this.lavaMat.opacity = 0.7 + pulse * 0.12;
    }
    this.hangar?.update(dt);
    this.polish?.update(dt);
  }

  dispose(): void {
    this.ctx = null;
    this.hangar = null;
    this.lavaMat = null;
  }

  private setGoal(): void {
    const course = COURSES[this.stage];
    const goal = course?.steps[course.steps.length - 1];
    if (goal && this.ctx) this.ctx.objectives.set(new THREE.Vector3(goal.x, goal.top, goal.z));
  }
}
