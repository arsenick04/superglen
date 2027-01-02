import * as THREE from 'three';
import { Combat } from '../../config/combat';
import { startGate } from '../../core/StartGate';
import { SilatPose } from '../../player/SilatPose';
import { Silat, type Strike } from '../../player/skills/Silat';
import type { Level, LevelContext } from '../Level';
import { backToTraining } from '../progress';
import { silatHall } from './SilatHall';
import './silat.css';

const C = Combat.silat;
const { targetX: x, targetY: y, warning, repeat } = C.drill;
const labels = {
  kiri: 'Kiri', kanan: 'Kanan', putar: 'Pukulan putar', auman: 'Auman Barongsai!',
  balas: 'Serangan balik!', udara: 'Pukulan udara!', bara: 'Tinju Bara!',
};
const sparks = { up: 1.8, life: 0.36, gravity: 5 };

/** Practice only. Same attack slot on keyboard, pad and touch. No story flags or skill unlocks. */
export class SilatTraining implements Level {
  readonly id = 'silat-training';
  readonly spawn = { x: -0.33, y: 0, z: 0, yaw: Math.PI / 2 };
  private ctx!: LevelContext;
  private hall!: ReturnType<typeof silatHall>;
  private pose?: SilatPose;
  private readonly fighter = new Silat((move, reach) => this.hit(move, reach));
  private readonly cam: [number, number, number, number, number, number] = [0.52, 1.12, 2.32, 0, 0.78, 0];
  private readonly panel = document.createElement('div');
  private readonly hint = document.createElement('strong');
  private readonly title = document.createElement('span');
  private readonly meter = document.createElement('progress');
  private readonly point = new THREE.Vector3();
  private timer = 0;
  private trailTime = 0;
  private readonly end = new THREE.Vector3();
  private recoil = 0;
  private lesson = 0;
  private countdown = 0;
  private hits = 0;
  private message = '';
  private notice = 0;
  private pulse = '';

  build(ctx: LevelContext): void {
    this.ctx = ctx;
    this.hall = silatHall(ctx);
    ctx.game.setPlayerMode('superglen', false);
    ctx.game.setSilatControls();
    ctx.player.levelSpeedScale = C.drill.speed;
    ctx.player.flight.groundBounds = { minX: -1.82, maxX: -0.04, minZ: -0.29, maxZ: 0.29, margin: 0.24 };
    ctx.cameraRig.setArenaPose(this.cam);
    ctx.audio.music.setScene('latihan');
    document.documentElement.classList.add('silat');
    this.panel.className = 'silat-panel';
    this.meter.max = C.maxEnergy;
    this.meter.setAttribute('aria-label', 'Energi Bara');
    this.panel.append(this.title, this.hint, this.meter);
    const exit = document.createElement('button');
    exit.className = 'silat-back';
    exit.textContent = '‹  Kembali';
    exit.onclick = () => { void backToTraining(ctx.game); };
    ctx.ui.append(this.panel, exit);
    ctx.onDispose(() => {
      ctx.cameraRig.setArenaPose(null);
      document.documentElement.classList.remove('silat');
      this.panel.remove();
      exit.remove();
    });
    this.showLesson(0);
    this.refresh();
  }

  private showLesson(n: number): void {
    this.lesson = n;
    this.title.textContent = ['1 / 3   •   Kombo', '2 / 3   •   Tangkis dan balas', '3 / 3   •   Tinju Bara', 'Latihan selesai   ★★★'][n];
    if (n === 1) this.countdown = repeat;
    if (n === 3) this.ctx.sfx.fanfare();
  }

  private hit(move: Strike, reach: number): boolean {
    const { player, fx, synth, sfx, haptics, game } = this.ctx;
    const p = player.position;
    const d = game.debugInfo;
    d.lastStrike = move;
    if (Math.hypot(p.x - x, p.z) > reach || p.y - y > C.airHeight) {
      sfx.ballHit();
      return false;
    }
    d.hits = ++this.hits;
    const heavy = move === 'bara' || move === 'auman';
    this.trailTime = 0.16;
    this.recoil = heavy ? 1 : 0.56;
    this.message = labels[move];
    this.notice = heavy ? 0.85 : 0.38;
    const color = move === 'balas' ? 0x76fff0 : heavy ? 0xff8828 : 0xffe583;
    fx.flashes.spawn(x - 0.24, y, 0.16, heavy ? 1.25 : 0.65, 0.26, color, 0.85);
    fx.sparkles.burst(x - 0.25, y, 0, heavy ? 28 : 12, heavy ? 3.2 : 1.7, color, sparks);
    if (heavy) fx.rings.spawn(x, 0.02, 0, 1.7, 0.42, color, 0.9);
    synth.drum(heavy ? 4 : this.fighter.combo % 4, heavy);
    sfx.thump();
    haptics.play(heavy ? 'hit' : 'tap');
    if (!this.lesson && move === 'auman') this.showLesson(1);
    else if (this.lesson === 1 && move === 'balas') this.showLesson(2);
    else if (this.lesson === 2 && move === 'bara') this.showLesson(3);
    return true;
  }

  private guardDrill(dt: number): void {
    const { player, input, fx } = this.ctx;
    if (this.lesson !== 1 || this.fighter.counter > 0 || this.fighter.move === 'balas') return;
    this.countdown -= dt;
    if (this.countdown > 0) return;
    this.countdown = repeat;
    // The pulse arrives on the beat. Accept a last-tick press before Shield.fixedUpdate.
    if (player.skills.shield.up || input.wasPressed('shield')) {
      this.fighter.block();
      this.point.copy(player.position);
      this.point.x += 0.32;
      player.skills.stats.shieldBlocks++;
      player.skills.emit('shieldBlock', this.point);
      fx.flashes.spawn(this.point.x, y, 0, 0.9, 0.34, 0x76fff0, 1);
    } else {
      this.ctx.synth.boing();
      this.message = 'Coba lagi, angkat perisai!';
      this.notice = 1;
    }
  }

  fixedUpdate(dt: number): void {
    const { game, input, player } = this.ctx;
    if (!startGate.started || !game.controlsEnabled) {
      this.fighter.cancel();
      return;
    }
    player.turnTo(Math.PI / 2);
    this.notice -= dt;
    this.guardDrill(dt);
    const f = this.fighter;
    f.step(dt, input.wasPressed('laser'), input.isDown('laser'), !player.grounded || input.wasPressed('jump'));
    if (f.move === 'balas' && player.skills.shield.up) {
      player.skills.shield.up = false;
      player.skills.emit('shieldDown', undefined);
    }
    const d = game.debugInfo;
    d.silat = this.lesson;
    d.combo = f.combo;
    d.bara = f.energy;
    d.counter = f.counter;
    d.charge = f.charge;
    d.move = f.move ?? '';
    const lift = Math.max(0, player.position.y - 0.65);
    this.cam[2] = 2.32 + lift * 1.12 + Math.max(0, -player.position.x - 0.65) * 0.85;
    this.cam[1] = 1.12 + lift * 0.6;
    this.cam[4] = 0.78 + lift * 0.64;
  }

  private refresh(): void {
    const f = this.fighter;
    const distant = x - this.ctx.player.position.x > C.reach;
    const block = this.lesson === 1 && !f.counter && f.move !== 'balas';
    const text = f.charge === 1 ? 'Lepaskan!' : this.notice > 0 ? this.message
      : distant ? 'Dekati tambur →' : !this.lesson ? 'Tekan pukul 4 kali'
      : block ? 'Tekan perisai!' : this.lesson === 1 ? 'Balas dengan pukulan!'
      : this.lesson === 2 ? 'Tahan pukul, lalu lepas' : 'Coba lompat sambil memukul';
    if (this.hint.textContent !== text) this.hint.textContent = text;
    const value = f.charge > 0 ? Math.round(f.charge * C.maxEnergy) : f.energy;
    if (this.meter.value !== value) this.meter.value = value;
    const next = this.lesson === 3 ? '' : block ? 'shield' : 'laser';
    if (this.pulse !== next) {
      this.pulse = next;
      this.ctx.game.pulseButton('shield', next === 'shield');
      this.ctx.game.pulseButton('laser', next === 'laser');
    }
  }

  update(dt: number): void {
    const { drum, pulse, trail } = this.hall;
    const { player } = this.ctx;
    const rig = player.avatar.rig;
    if (rig && !this.pose) this.pose = new SilatPose(rig, this.fighter);
    this.pose?.apply(player.skills.shield.up);
    this.timer += dt;
    this.recoil *= Math.exp(-dt * 8);
    if (this.pose && this.trailTime > 0) {
      this.pose.fist(this.point);
      this.end.set(x - 0.2 + this.recoil * 0.28, y, 0);
      trail.position.lerpVectors(this.point, this.end, 0.5);
      trail.lookAt(this.end);
      trail.scale.set(0.08, 0.08, this.point.distanceTo(this.end) * 0.63);
      trail.material.opacity = this.trailTime * 5;
      trail.visible = true;
      this.trailTime -= dt;
    } else trail.visible = false;
    drum.position.x = x + 0.29 * this.recoil;
    drum.position.y = y + 0.035 * Math.sin(this.timer * 3);
    drum.rotation.z = -this.recoil * 0.36;
    drum.rotation.y = 0.32 + 0.06 * Math.sin(this.timer * 2);
    const coming = this.lesson === 1 && this.countdown < warning && !this.fighter.counter;
    const k = coming ? 1 - this.countdown / warning : 0;
    pulse.position.x = k ? x + (player.position.x - x) * k : drum.position.x;
    pulse.position.y = drum.position.y;
    pulse.rotation.y = drum.rotation.y + Math.PI / 2;
    pulse.scale.setScalar(1 + k * 0.6 + this.recoil * 0.5);
    pulse.material.color.setHex(coming ? 0xff7450 : this.fighter.charge ? 0xffbb37 : 0x72ffea);
    this.refresh();
  }

  dispose(): void { this.pose?.dispose(); }
}
