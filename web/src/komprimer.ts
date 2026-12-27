// Videoer komprimeres i browseren før upload (WebCodecs via mediabunny), for en OBS-optagelse på 12 min fylder ca. 70 MB,
// og en fil i Supabase Free må højst fylde 50 MB. Slides står stille det meste af tiden, så de fylder meget lidt.
import { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, Quality, canEncodeAudio, canEncodeVideo } from 'mediabunny';
import { KanIkkeKomprimere, MAX_VIDEO } from './videograense';

const LYD = 96_000; // bit/s: rigeligt til tale
const BILLEDE = 350_000; // bit/s: rigeligt til slides

export type Komprimeret = { fil: Blob; varighed: number };

// Klip fra/til (sekunder) er valgfrit. fremdrift: 0–1. afbryd: signal fra knappen "Annuller".
export async function komprimer(fil: Blob, valg: { fra?: number; til?: number; fremdrift?: (p: number) => void; afbryd?: AbortSignal } = {}): Promise<Komprimeret> {
  if (typeof VideoEncoder === 'undefined' || !(await canEncodeVideo('avc', { width: 1920, height: 1080 }))) throw new KanIkkeKomprimere();
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(fil) });
  const hel = await input.computeDuration();
  const fra = valg.fra ?? 0, til = Math.min(valg.til ?? hel, hel);
  const varighed = til - fra;
  // Bitrate efter længden, så filen altid holder sig under grænsen; korte videoer får højst BILLEDE.
  const plads = (MAX_VIDEO * 0.85 * 8) / varighed - LYD;
  const bitrate = Math.round(Math.min(BILLEDE, plads));
  if (bitrate < 120_000) throw new Error('Videoen er for lang til at kunne komprimeres under 50 MB. Del den op i to.');
  // Chromium på Linux og Firefox kan ikke selv lave AAC; så bruges encoderen i WebAssembly.
  if (!(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000 }))) (await import('@mediabunny/aac-encoder')).registerAacEncoder();
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const c = await Conversion.init({
    input, output, tracks: 'primary',
    trim: { start: fra, end: til },
    video: async (t) => ({ codec: 'avc', height: Math.min(1080, await t.getDisplayHeight()), quality: new Quality({ bitrate, bitrateMode: 'variable' }), keyFrameInterval: 5, forceTranscode: true }),
    audio: { codec: 'aac', quality: new Quality({ bitrate: LYD }), forceTranscode: true },
  });
  if (!c.isValid) throw new KanIkkeKomprimere();
  if (valg.fremdrift) c.onProgress = valg.fremdrift;
  const stop = () => { void c.cancel(); };
  valg.afbryd?.addEventListener('abort', stop);
  try {
    await c.execute();
  } finally {
    valg.afbryd?.removeEventListener('abort', stop);
  }
  return { fil: new Blob([target.buffer!], { type: 'video/mp4' }), varighed };
}
