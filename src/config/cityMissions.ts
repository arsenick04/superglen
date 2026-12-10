/**
 * Kota Botanica: when each resident mission (warga) unlocks, and which one must be done before the next chapter's story hook.
 * One place for the whole plan. Chapter ids are the save flags (`save.isChapterDone`).
 *
 * `after`: the chapter that must be done before the mission shows up (marker, minimap star, talk prompt).
 * `gateFor`: the chapter whose story hook waits for this mission ("bantu warga dulu"). One required mission per gap, at most;
 *            missions without `gateFor` are optional extras.
 */
export type CityChapterId = 'bab2' | 'bab3' | 'bab4' | 'bab5' | 'bab6' | 'bab7' | 'bab8' | 'ending' | 'bab9' | 'bab10' | 'bab11' | 'bab12' | 'bab13';

/** Chapters whose hook waits for a mission (only during calm story intermissions, never during urgent alarms). */
export type GatedChapter = 'bab3' | 'bab4' | 'bab5' | 'bab6' | 'bab7' | 'bab8' | 'bab9' | 'bab10';

export interface CityMissionPlanEntry {
  id: string;
  after: CityChapterId;
  gateFor?: GatedChapter;
}

export const CITY_MISSION_PLAN: readonly CityMissionPlanEntry[] = [
  // Ch 2 -> Ch 3: NO gate! The Lab alarm just rang because Curut Cemberut is attacking Pasar right now.
  // After Ch 3 (Pasar is safe again!): Pak Joko's market apples fit right in; Bu Sari's lost cat also opens as optional.
  { id: 'apel', after: 'bab3', gateFor: 'bab4' }, // Pasar baru aman -> bantu Pak Joko ambil 5 apel di kios Pasar
  { id: 'kucing', after: 'bab3' }, // opsional setelah Pasar aman (tidak memblokir alarm Pasar!)
  // Ch 4 -> Ch 5: NO gate! Glen & Aara just found the giant Ular Melar skin and immediately head to Nino's Lab.
  // After Ch 5 (Ular Melar tamed & school field is safe again!): Pak Pos's letter + optional school-field flowers!
  { id: 'surat', after: 'bab5', gateFor: 'bab6' }, // kota tenang setelah Ular Melar -> antar surat ke Dokter Ani
  { id: 'bunga', after: 'bab5' }, // opsional di Lapangan Sekolah (baru aman setelah Ular Melar pulang ke hutan!)
  // Calm intermissions after Ch 6, Ch 7, and Part 1 Ending:
  { id: 'balon', after: 'bab6', gateFor: 'bab7' }, // sore tenang setelah Tikus Rakus -> ambil 3 balon di atap
  { id: 'lonceng', after: 'bab7', gateFor: 'bab8' }, // setelah Elang Belang jinak -> bunyikan lonceng menara
  { id: 'balap', after: 'ending', gateFor: 'bab9' }, // pemanasan balap sepeda sebelum balap lari lawan Cheetah Lincah
  { id: 'bola', after: 'bab9' }, // opsional bantu Dokter Ani di Part 2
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
