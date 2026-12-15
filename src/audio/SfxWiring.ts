import type { Player } from '../player/Player';
import type { Sfx } from './Sfx';
import type { Haptics } from './Haptics';

/**
 * Connect the player's events to the procedural effects and gentle haptics. These subscribers live for the whole session:
 * the skill hub's `onAlways` survives level unloads and the rhythm emitter is never cleared. Returns the unsubscribe functions.
 * Everything else (coins, rings' extra sounds, UI, quiz, transform) is called directly where it happens.
 */
export function wireSfx(sfx: Sfx, player: Player, haptics?: Haptics): (() => void)[] {
  const sk = player.skills;
  const ev = player.events;
  return [
    sk.onAlways('laserFire', () => {
      sfx.laserFire();
      haptics?.play('laser');
    }),
    sk.onAlways('laserHit', () => {
      sfx.laserHit();
      haptics?.play('tap');
    }),
    sk.onAlways('laserMiss', () => sfx.laserMiss()),
    sk.onAlways('targetFlip', () => {
      sfx.targetFlip();
      haptics?.play('tap');
    }),
    sk.onAlways('flightStart', () => {
      sfx.jetStart(true);
      haptics?.play('rhythm');
    }),
    sk.onAlways('flightStop', () => sfx.jetStop()),
    sk.onAlways('shieldUp', () => sfx.shieldUp()),
    sk.onAlways('shieldDown', () => sfx.shieldDown()),
    sk.onAlways('shieldBlock', () => {
      sfx.shieldBlock();
      haptics?.play('shield');
    }),
    sk.onAlways('ballHit', () => {
      sfx.ballHit();
      haptics?.play('hit');
    }),
    sk.onAlways('ringPass', () => {
      sfx.ringPass();
      haptics?.play('tap');
    }),
    ev.on('jump', (e) => {
      if (e.air) {
        sfx.doubleJump();
        haptics?.play('rhythm');
      } else {
        sfx.jump(e.superglen);
        if (e.superglen) haptics?.play('rhythm');
      }
    }),
    ev.on('land', (e) => sfx.land(e.impact)),
    ev.on('wallKick', () => {
      sfx.wallKick();
      haptics?.play('rhythm');
    }),
    ev.on('mantle', () => {
      sfx.mantle();
      haptics?.play('tap');
    }),
  ];
}
