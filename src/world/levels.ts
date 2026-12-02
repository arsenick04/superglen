import type { LevelFactory } from './Level';
import { TestArea } from './TestArea';
import { DemoLevel } from './DemoLevel';
import { Bab1Level } from './bab1/Bab1Level';
import { Bab2Level } from './bab2/Bab2Level';
import { KotaLevel } from './kota/KotaLevel';
import { CurutArena } from './kota/CurutArena';
import { JumpTrainingLevel } from './arena/JumpTrainingLevel';
import { FlightTrainingLevel } from './arena/FlightTrainingLevel';
import { EagleArena } from './kota/EagleArena';
import { ForestTrainingLevel } from './arena/ForestTrainingLevel';
import { ForestRescueLevel } from './arena/ForestRescueLevel';
import { GorillaArena } from './arena/GorillaArena';
import { FirefightLevel } from './arena/FirefightLevel';
import { EndingLevel } from './ending/EndingLevel';
import { TrainingRoomLevel } from './ending/TrainingRoomLevel';
import { PracticeArena } from './ending/PracticeArena';
import { PracticeGorilla } from './ending/PracticeGorilla';
import { CheetahRaceLevel } from './minigames/CheetahRaceLevel';
import { SavanaHubLevel } from './minigames/SavanaHubLevel';
import { OrchardLevel } from './minigames/OrchardLevel';
import { BeachHubLevel } from './minigames/BeachHubLevel';
import { SharkSwimLevel } from './minigames/SharkSwimLevel';
import { ZooLevel } from './zoo/ZooLevel';
import { DolphinShowLevel } from './minigames/DolphinShowLevel';

/**
 * Level that loads when the URL has no (valid) `?level=<id>` and nothing is saved yet (Chapter 1 starts in the city).
 * Returning players start where `progress.ts` says (`startPlanFor`).
 */
export const DEFAULT_LEVEL = 'kota';

/** All levels by id. Add a chapter here. An explicit `?level=<id>` is a debug start (the city then plays as free roam). */
export const LEVELS: Readonly<Record<string, LevelFactory>> = {
  test: () => new TestArea(),
  demo: () => new DemoLevel(),
  /** Kota Botanica, the open city: Chapter 1 begins here, free roam after it. */
  kota: () => new KotaLevel(),
  'battle-curut': () => new CurutArena(),
  'jump-training': () => new JumpTrainingLevel(),
  'flight-training': () => new FlightTrainingLevel(),
  'battle-elang': () => new EagleArena(),
  /** Newly unlocked forest after Elang Belang: three tree-jumping courses with Nino and Aara. */
  'forest-training': () => new ForestTrainingLevel(),
  'forest-rescue': () => new ForestRescueLevel(),
  'battle-gorilla': () => new GorillaArena(),
  'forest-firefight': () => new FirefightLevel(),
  /** The ending: the sky cinematic and the credit roll, then the training room. Debug: `?ending=1`. */
  ending: () => new EndingLevel(),
  /** The Lab training room: the defeated opponents as holograms, each with a practice button. Debug: `?training=1`. */
  'training-room': () => new TrainingRoomLevel(),
  'practice-ular': () => new PracticeArena('ular'),
  'practice-rakus': () => new PracticeArena('rakus'),
  'practice-gorilla': () => new PracticeGorilla(),
  /** Part 2 Map 1: Padang Savana clearing (Chapter 9 story hub + race gate). */
  savana: () => new SavanaHubLevel(),
  /** Chapter 9 / Mini-game 1: 3-lane savanna sprint vs Cheetah Lincah with Gerbang Pintar & Rekor Waktu. */
  'cheetah-race': () => new CheetahRaceLevel(),
  /** Part 2 Map 2: Kebun Buah Bukit (Chapter 10 story + Lomba Petik Buah vs Jerapah Serakah). */
  'kebun-buah': () => new OrchardLevel(),
  /** Part 2 Map 3: Pantai Botanica HD (Chapter 11 story hub + Balap Renang pier gate). */
  pantai: () => new BeachHubLevel(),
  /** Chapter 11 / Mini-game 3: 3-lane ocean swimming race vs Hiu Biru with Gerbang Pintar Inggris & Rekor Waktu. */
  'shark-swim': () => new SharkSwimLevel(),
  /** Part 2 Map 4: Kebun Binatang / Taman Sahabat Botanica (Chapter 12: greet, feed and party with all friends). */
  'kebun-binatang': () => new ZooLevel(),
  /** Chapter 13 / Mini-game: Atraksi Superglen & Lumba-Lumba (swim through rings, leap through hoops, replay from the zoo show pool). */
  'dolphin-show': () => new DolphinShowLevel(),
  /** Inside the old Barongsai building: the rest of Chapter 1, Nino's lab. */
  lab: () => new Bab1Level('lab'),
  bab2: () => new Bab2Level(),
  /** Debug only: the old standalone Chapter 1 (street, building, lab in one level). */
  bab1street: () => new Bab1Level('street'),
};
