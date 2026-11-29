// WS10 — the diary's sounds: a page turn (synthesised, like the app's ambient soundscape, so there
// is no audio file) and the voice that reads an entry aloud.
import { ambient } from '../app/vision/ambient';
import type { JournalEntry } from '../types/journal';
import { speechText } from './tokens';

let ctx: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  return ctx;
}

/** A sheet of paper lifting, sweeping over and landing. Silent while the visitor has sound off. */
export function playPageTurn(durationS = 0.6): void {
  if (ambient().getState().muted) return;
  const ac = audioContext();
  if (!ac) return;
  void ac.resume().catch(() => undefined);
  const now = ac.currentTime;
  const frames = Math.ceil(ac.sampleRate * durationS);
  const buffer = ac.createBuffer(1, frames, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;

  const part = (
    from: number,
    length: number,
    freq: [number, number],
    q: number,
    peak: number,
    attack: number,
  ) => {
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq[0], now + from);
    filter.frequency.exponentialRampToValueAtTime(freq[1], now + from + length);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, now + from);
    gain.gain.exponentialRampToValueAtTime(peak, now + from + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + from + length);
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start(now + from, Math.random() * 0.1, length);
  };
  // The sweep through the air, then the soft slap as the leaf lands.
  part(0, durationS * 0.8, [900, 5200], 0.8, 0.16, durationS * 0.35);
  part(durationS * 0.72, durationS * 0.28, [1600, 420], 1.2, 0.2, 0.012);
}

const BRITISH_MALE = [/Daniel/i, /UK English Male/i, /\b(Ryan|George|Arthur|Oliver|Thomas)\b/i];

/** The browser voice closest to a deep English one: a known British male voice, else any en-GB. */
export function pickVoice(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const british = voices.filter((v) => v.lang.replace('_', '-').toLowerCase() === 'en-gb');
  for (const re of BRITISH_MALE) {
    const v = british.find((x) => re.test(x.name));
    if (v) return v;
  }
  return british[0] ?? null;
}

export interface Reader {
  /** Stops and releases the voice. */
  stop(): void;
  pause(): void;
  resume(): void;
}

/**
 * Reads the entry's transcription aloud: its recording when there is one, otherwise the browser's
 * own speech (lowered in pitch). `onEnd` fires when it finishes or cannot play.
 */
export function readAloud(entry: JournalEntry, onEnd: () => void): Reader | null {
  if (entry.audio) {
    const audio = new Audio(`${import.meta.env.BASE_URL}${entry.audio.src}`);
    audio.addEventListener('ended', onEnd);
    audio.addEventListener('error', onEnd);
    void audio.play().catch(onEnd);
    return {
      stop: () => {
        audio.removeEventListener('ended', onEnd);
        audio.removeEventListener('error', onEnd);
        audio.pause();
      },
      pause: () => audio.pause(),
      resume: () => void audio.play().catch(onEnd),
    };
  }
  const synth = typeof window === 'undefined' ? undefined : window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return null;
  const utterance = new SpeechSynthesisUtterance(speechText(entry.text));
  utterance.lang = 'en-GB';
  utterance.voice = pickVoice(synth.getVoices());
  utterance.pitch = 0.6;
  utterance.rate = 0.9;
  utterance.onend = onEnd;
  utterance.onerror = onEnd;
  synth.cancel();
  synth.speak(utterance);
  return {
    stop: () => {
      utterance.onend = null;
      utterance.onerror = null;
      synth.cancel();
    },
    pause: () => synth.pause(),
    resume: () => synth.resume(),
  };
}

export const canReadAloud = (entry: JournalEntry): boolean =>
  Boolean(entry.audio) || (typeof window !== 'undefined' && 'speechSynthesis' in window);
