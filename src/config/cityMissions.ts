/**
 * Kota Botanica: when each resident mission (warga) unlocks, and which one must be done before the next chapter's story hook.
 * One place for the whole plan. Chapter ids are the save flags (`save.isChapterDone`).
 *
 * `after`: the chapter that must be done before the mission shows up (marker, minimap star, talk prompt).
 * `gateFor`: the chapter whose story hook waits for this mission ("bantu warga dulu"). One required mission per gap, at most;
 *            missions without `gateFor` are optional extras.
 */
export type CityChapterId = 'bab2' | 'bab3' | 'bab4' | 'bab5' | 'bab6' | 'bab7' | 'bab8' | 'bab9' | 'bab10' | 'bab11' | 'bab12' | 'bab13';

/** Chapters whose hook waits for a mission. */
export type GatedChapter = 'bab3' | 'bab4' | 'bab5' | 'bab6' | 'bab7' | 'bab8' | 'bab9' | 'bab10';

export interface CityMissionPlanEntry {
  id: string;
  after: CityChapterId;
  gateFor?: GatedChapter;
}

export const CITY_MISSION_PLAN: readonly CityMissionPlanEntry[] = [
  { id: 'kucing', after: 'bab2', gateFor: 'bab3' }, // tutorial: the first time the city opens (Chapter 3, the market, waits)
  { id: 'apel', after: 'bab3', gateFor: 'bab4' }, // market theme, right after the market chapter
  { id: 'bunga', after: 'bab4', gateFor: 'bab5' }, // easy collect, school field
  { id: 'surat', after: 'bab5', gateFor: 'bab6' }, // first delivery
  { id: 'balon', after: 'bab6', gateFor: 'bab7' }, // roofs: Superglen is comfortable climbing by now
  { id: 'lonceng', after: 'bab7', gateFor: 'bab8' }, // the tower
  { id: 'balap', after: 'bab8', gateFor: 'bab9' }, // bike race, before the Cheetah race chapter
  { id: 'bola', after: 'bab9', gateFor: 'bab10' }, // Dokter Ani's ball
];

/** Nino's lines when the child must help a resident first, and when it is done. Ids are in audio/dialog.json. */
export const CITY_GATE_LINES = {
  bantu: { id: 'kota_gate_bantu', text: 'Sebelum petualangan berikutnya, ayo bantu warga dulu!' },
  lanjut: { id: 'kota_gate_lanjut', text: 'Hebat! Warga senang sekali. Ayo lanjut petualangan!' },
} as const;

const PLAN = new Map(CITY_MISSION_PLAN.map((e) => [e.id, e]));

interface PlanSave {
  isChapterDone(id: string): boolean;
  data: { city: { missions: string[] } };
}

/** Is the mission open to the child? `open` = debug free roam (every mission). Unknown ids stay open. */
export function cityMissionUnlocked(save: PlanSave, id: string, open: boolean): boolean {
  if (open) return true;
  const e = PLAN.get(id);
  if (!e) return true;
  return save.isChapterDone(e.after) || save.data.city.missions.includes(id);
}

/** The mission to finish before `chapter` may start, or null (none planned, already done, or the chapter is behind the child). */
export function cityGateMission(save: PlanSave, chapter: GatedChapter, open: boolean): string | null {
  if (open || save.isChapterDone(chapter)) return null;
  const e = CITY_MISSION_PLAN.find((x) => x.gateFor === chapter);
  if (!e) return null;
  if (save.data.city.missions.includes(e.id)) return null;
  if (!save.isChapterDone(e.after)) return null; // the gap before it is not reached yet
  return e.id;
}
