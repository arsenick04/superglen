import type { QuizEngine } from '../quiz/QuizEngine';
import type { AudioManager } from './AudioManager';

/** Pause between the spoken prompt and the foreign word / animal sound that follows it (ms). */
const GAP_MS = 250;

/**
 * Connects the quiz to the voice files. The question flow: the selected quiz host reads the prompt, then (for `speak` questions) the foreign
 * word, or (for `sound` questions) the animal sound plays once the prompt is over. The repeat button asks for the same
 * sequence again. A newer prompt or a Nino feedback line cuts everything that is still queued. Missing files are skipped
 * (the audio manager logs them once); the panel shows the text anyway.
 */
export function wireQuizVoice(quiz: QuizEngine, audio: AudioManager): void {
  let gen = 0;
  let chain: Promise<void> = Promise.resolve();
  const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
  const deviceSpeak = (text: string, isAara: boolean, generation: number): Promise<void> => new Promise((resolve) => {
    if (!text || audio.silent || document.hidden || !('speechSynthesis' in window)) return resolve();
    window.speechSynthesis.cancel();
    const spoken = new SpeechSynthesisUtterance(text);
    spoken.lang = 'id-ID';
    // Aara is brighter and younger than Nino's friendly voice.
    spoken.rate = isAara ? 1.05 : 0.98;
    spoken.pitch = isAara ? 1.38 : 1.08;
    const indonesianVoices = window.speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith('id'));
    const pick = isAara
      ? indonesianVoices.find((voice) => /female|woman|gadis|damayanti/i.test(voice.name)) ?? indonesianVoices.at(-1)
      : indonesianVoices[0];
    if (pick) spoken.voice = pick;
    const done = (): void => {
      if (generation === gen) audio.setExternalVoiceActive(false);
      resolve();
    };
    spoken.onend = done;
    spoken.onerror = done;
    audio.setExternalVoiceActive(true);
    window.speechSynthesis.speak(spoken);
  });
  quiz.onSpeak((id, text, kind) => {
    if (!audio.unlocked) audio.unlock();
    if (kind === 'prompt' || kind === 'nino') {
      const g = ++gen;
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      audio.setExternalVoiceActive(false);
      // Host feedback must not wait behind anything; a prompt starts the chain the words hang on.
      chain = audio.playVoice(id).then(async (r) => {
        if (g !== gen) return;
        if (r.played) return r.ended;
        // Fallback to device speech if an Aara or Nino/quiz MP3 is missing or could not play.
        if (text) return deviceSpeak(text, id.startsWith('aara_'), g);
      });
      return;
    }
    const g = gen;
    chain = chain.then(async () => {
      if (g !== gen) return;
      await wait(GAP_MS);
      if (g !== gen) return;
      const r = kind === 'sound' ? await audio.playSfx(id) : await audio.playVoice(id);
      if (g === gen) await r.ended;
    });
  });
}
