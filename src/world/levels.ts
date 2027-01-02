import type { LevelFactory } from './Level';
import { KotaLevel } from './kota/KotaLevel';

/**
 * Level that loads when the URL has no (valid) `?level=<id>` and nothing is saved yet (Chapter 1 starts in the city).
 * Returning players start where `progress.ts` says (`startPlanFor`).
 */
export const DEFAULT_LEVEL = 'kota';

/** Friendly Indonesian destination titles shown on the animated Superglen loading screen. */
export const LEVEL_LABELS: Readonly<Record<string, string>> = {
  kota: 'Menuju Kota Botanica...',
  lab: 'Memasuki Lab Rahasia...',
  bab1street: 'Menuju Jalan Sekolah...',
  bab2: 'Menuju Hangar Latihan...',
  'battle-curut': 'Menuju Pasar Botanica...',
  'jump-training': 'Menuju Latihan Lompat...',
  'flight-training': 'Menuju Latihan Terbang...',
  'battle-elang': 'Menuju Langit Metropolitan...',
  'forest-training': 'Menuju Hutan Botanica...',
  'forest-rescue': 'Menuju Hutan Botanica...',
  'battle-gorilla': 'Menuju Hutan Botanica...',
  'forest-firefight': 'Menuju Hutan Botanica...',
  savana: 'Menuju Padang Savana...',
  'cheetah-race': 'Menuju Balap Cheetah...',
  'kebun-buah': 'Menuju Kebun Buah Bukit...',
  pantai: 'Menuju Pantai Botanica...',
  'shark-swim': 'Menuju Balap Renang Hiu...',
  'kebun-binatang': 'Menuju Kebun Binatang Botanica...',
  'dolphin-show': 'Menuju Atraksi Lumba-Lumba...',
  'silat-training': 'Menuju Arena Silat...',
  'training-room': 'Menuju Ruang Hologram...',
  'practice-ular': 'Menuju Arena Latihan...',
  'practice-rakus': 'Menuju Arena Latihan...',
  'practice-gorilla': 'Menuju Arena Latihan...',
  ending: 'Menuju Perayaan Superglen...',
};

export function levelLoadLabel(id: string): string {
  return LEVEL_LABELS[id] ?? 'Memuat Petualangan...';
}

/**
 * All levels by id.
 * - `kota` stays synchronous for zero-delay boot & iOS gesture-preserved audio unlock.
 * - All secondary worlds, arenas, mini-games, and interiors are code-split via `dynamic import()` so the initial
 *   mobile download stays lean and loads extra worlds on demand behind the animated loading screen.
 */
export const LEVELS: Readonly<Record<string, LevelFactory>> = {
  /** Kota Botanica, the open city: Chapter 1 begins here, free roam after it. */
  kota: () => new KotaLevel(),
  test: () => import('./TestArea').then((m) => new m.TestArea()),
  demo: () => import('./DemoLevel').then((m) => new m.DemoLevel()),
  botanica: () => import('./BotanicaGarden').then(m => new m.BotanicaGarden()),
  'battle-curut': () => import('./kota/CurutArena').then((m) => new m.CurutArena()),
  'jump-training': () => import('./arena/JumpTrainingLevel').then((m) => new m.JumpTrainingLevel()),
  'flight-training': () => import('./arena/FlightTrainingLevel').then((m) => new m.FlightTrainingLevel()),
  'battle-elang': () => import('./kota/EagleArena').then((m) => new m.EagleArena()),
  /** Newly unlocked forest after Elang Belang: three tree-jumping courses with Nino and Aara. */
  'forest-training': () => import('./arena/ForestTrainingLevel').then((m) => new m.ForestTrainingLevel()),
  'forest-rescue': () => import('./arena/ForestRescueLevel').then((m) => new m.ForestRescueLevel()),
  'battle-gorilla': () => import('./arena/GorillaArena').then((m) => new m.GorillaArena()),
  'forest-firefight': () => import('./arena/FirefightLevel').then((m) => new m.FirefightLevel()),
  /** The ending: the sky cinematic and the credit roll, then the training room. Debug: `?ending=1`. */
  ending: () => import('./ending/EndingLevel').then((m) => new m.EndingLevel()),
  /** The Lab training room: the defeated opponents as holograms, each with a practice button. Debug: `?training=1`. */
  'silat-training': () => import('./arena/SilatTraining').then(m => new m.SilatTraining()),
  'training-room': () => import('./ending/TrainingRoomLevel').then((m) => new m.TrainingRoomLevel()),
  'practice-ular': () => import('./ending/PracticeArena').then((m) => new m.PracticeArena('ular')),
  'practice-rakus': () => import('./ending/PracticeArena').then((m) => new m.PracticeArena('rakus')),
  'practice-gorilla': () => import('./ending/PracticeGorilla').then((m) => new m.PracticeGorilla()),
  /** Part 2 Map 1: Padang Savana clearing (Chapter 9 story hub + race gate). */
  savana: () => import('./minigames/SavanaHubLevel').then((m) => new m.SavanaHubLevel()),
  /** Chapter 9 / Mini-game 1: 3-lane savanna sprint vs Cheetah Lincah with Gerbang Pintar & Rekor Waktu. */
  'cheetah-race': () => import('./minigames/CheetahRaceLevel').then((m) => new m.CheetahRaceLevel()),
  /** Part 2 Map 2: Kebun Buah Bukit (Chapter 10 story + Lomba Petik Buah vs Jerapah Serakah). */
  'kebun-buah': () => import('./minigames/OrchardLevel').then((m) => new m.OrchardLevel()),
  /** Part 2 Map 3: Pantai Botanica HD (Chapter 11 story hub + Balap Renang pier gate). */
  pantai: () => import('./minigames/BeachHubLevel').then((m) => new m.BeachHubLevel()),
  /** Chapter 11 / Mini-game 3: 3-lane ocean swimming race vs Hiu Biru with Gerbang Pintar Inggris & Rekor Waktu. */
  'shark-swim': () => import('./minigames/SharkSwimLevel').then((m) => new m.SharkSwimLevel()),
  /** Part 2 Map 4: Kebun Binatang / Taman Sahabat Botanica (Chapter 12: greet, feed and party with all friends). */
  'kebun-binatang': () => import('./zoo/ZooLevel').then((m) => new m.ZooLevel()),
  /** Chapter 13 / Mini-game: Atraksi Superglen & Lumba-Lumba (swim through rings, leap through hoops, replay from the zoo show pool). */
  'dolphin-show': () => import('./minigames/DolphinShowLevel').then((m) => new m.DolphinShowLevel()),
  /** Inside the old Barongsai building: the rest of Chapter 1, Nino's lab. */
  lab: () => import('./bab1/Bab1Level').then((m) => new m.Bab1Level('lab')),
  bab2: () => import('./bab2/Bab2Level').then((m) => new m.Bab2Level()),
  /** Debug only: the old standalone Chapter 1 (street, building, lab in one level). */
  bab1street: () => import('./bab1/Bab1Level').then((m) => new m.Bab1Level('street')),
};
