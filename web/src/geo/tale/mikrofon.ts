// Mikrofonen: lyd → ord, helt i browseren med Vosk (WebAssembly, åben kildekode, Apache-2.0). Lyden forlader aldrig
// computeren. Modellen (41 MB, engelsk) hentes første gang fra siden selv og gemmes i browseren (IndexedDB).
// Vosk kører i en worker og får lyden i bidder på 50 ms, så ordene kommer, mens man taler.
import type { KaldiRecognizer, Model } from 'vosk-browser';
import { grammatik } from './grammatik.ts';
import { Session } from './session.ts';

const MODEL = 'vosk/vosk-model-small-en-us-0.15.tar.gz'; // lægges i web/public af tools/hent_vosk.sh
const GEMT = 'tale:model';
export const brugtFoer = () => { try { return localStorage.getItem(GEMT) === MODEL; } catch { return false; } };

export type Haendelser = {
  hent: (andel: number) => void; // 0…1 mens modellen hentes
  delvis: (tekst: string) => void;
  slut: (tekst: string) => void;
  niveau: (n: number) => void; // lydstyrke 0…1
  fejl: (besked: string) => void;
};

let modellen: Promise<Model> | null = null;
let fremgang: ((andel: number) => void) | null = null;
export function hentModel(vis?: (andel: number) => void): Promise<Model> {
  if (vis) fremgang = vis;
  return (modellen ??= (async () => {
    const url = new URL(MODEL, document.baseURI).href;
    const bibliotek = import('vosk-browser');
    if (!brugtFoer()) { // første gang: hent den selv, så fremgangen kan vises (workeren får den så fra browserens cache)
      const r = await fetch(url);
      if (!r.ok || !r.body || /html/.test(r.headers.get('content-type') ?? '')) throw new Error('Talemodellen findes ikke på serveren.');
      const alt = Number(r.headers.get('content-length')) || 41e6;
      const l = r.body.getReader();
      for (let n = 0; ;) { const { done, value } = await l.read(); if (done) break; n += value.length; fremgang?.(Math.min(0.99, n / alt)); }
    }
    const V = await bibliotek;
    const createModel = V.createModel ?? (V as unknown as { default: typeof V }).default.createModel;
    const m = await createModel(url);
    try { localStorage.setItem(GEMT, MODEL); } catch { /* privat */ }
    return m;
  })().catch((e) => { modellen = null; throw e; }));
}

const WORKLET = `registerProcessor('bidder', class extends AudioWorkletProcessor {
  constructor(o) { super(); this.n = o.processorOptions.n; this.b = new Float32Array(this.n); this.i = 0; }
  process([ind]) {
    const k = ind[0];
    if (k) for (let j = 0; j < k.length; j++) { this.b[this.i++] = k[j]; if (this.i === this.n) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(this.n); this.i = 0; } }
    return true;
  }
});`;
const STILLE_MS = 350; // så længe skal der være stille efter en hel sætning, før den regnes for slut

export class Mikrofon {
  private h: Haendelser;
  private ctx?: AudioContext;
  private stroem?: MediaStream;
  private model?: Model;
  private rec?: KaldiRecognizer;
  private navne = '';
  private oenske: string[] = [];
  private tekst = ''; private hel = false; private aendret = 0; private lydSidst = 0; private bedt = false;
  private gulv = 0.01;
  private aktiv = false;
  constructor(h: Haendelser) { this.h = h; }

  async start(navne: string[]) {
    if (this.aktiv) return;
    this.aktiv = true;
    this.oenske = navne;
    try {
      // Tilladelsen først (den kræver et klik), modellen imens.
      const [stroem, model] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
          .then((s) => { this.stroem = s; if (!this.aktiv) this.stop(); return s; }),
        hentModel(this.h.hent),
      ]);
      if (!this.aktiv) return;
      this.model = model;
      let ctx: AudioContext, kilde: MediaStreamAudioSourceNode;
      try { ctx = new AudioContext({ sampleRate: 16000 }); kilde = ctx.createMediaStreamSource(stroem); } catch { ctx = new AudioContext(); kilde = ctx.createMediaStreamSource(stroem); } // Firefox: kun mikrofonens egen frekvens
      this.ctx = ctx;
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
      await ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      if (!this.aktiv) { void ctx.close(); return; }
      this.nyGenkender(true);
      const knude = new AudioWorkletNode(ctx, 'bidder', { numberOfOutputs: 0, processorOptions: { n: Math.round(ctx.sampleRate / 20) } });
      knude.port.onmessage = (e: MessageEvent<Float32Array>) => this.bid(e.data);
      kilde.connect(knude);
      await ctx.resume();
    } catch (e) {
      this.stop();
      const n = (e as DOMException)?.name;
      this.h.fejl(n === 'NotAllowedError' ? 'Giv siden lov til at bruge mikrofonen (ikonet ved adressen).' : n === 'NotFoundError' ? 'Der er ingen mikrofon.'
        : e instanceof Error && /Talemodellen/.test(e.message) ? e.message : 'Talegenkendelsen kunne ikke startes.');
      if (n !== 'NotAllowedError' && n !== 'NotFoundError') console.error(e);
    }
  }
  stop() {
    this.aktiv = false;
    this.stroem?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close().catch(() => {});
    this.rec?.remove();
    this.stroem = this.ctx = this.rec = undefined;
    this.navne = ''; this.tekst = ''; this.bedt = false;
    this.h.niveau(0);
  }
  // Punkterne på brættet: genkenderen skal helst høre dem. Skiftes mellem to sætninger.
  saetNavne(navne: string[]) { this.oenske = navne; if (this.aktiv && this.rec && !this.tekst) this.nyGenkender(); }

  private nyGenkender(tving = false) {
    const noegle = [...this.oenske].sort().join();
    if (!this.model || !this.ctx || (!tving && noegle === this.navne)) return;
    this.navne = noegle;
    const gammel = this.rec;
    const rec: KaldiRecognizer = new this.model.KaldiRecognizer(this.ctx.sampleRate, JSON.stringify(grammatik(this.oenske)));
    rec.on('partialresult', (m) => {
      if (this.rec !== rec || m.event !== 'partialresult') return;
      const t = rens(m.result.partial);
      if (t === this.tekst || !t) return;
      this.tekst = t; this.aendret = performance.now(); this.hel = Session.hel(t);
      this.h.delvis(t);
    });
    rec.on('result', (m) => {
      if (this.rec !== rec || m.event !== 'result') return;
      const t = rens(m.result.text);
      this.tekst = ''; this.bedt = false;
      if (t) this.h.slut(t);
      this.nyGenkender();
    });
    this.rec = rec;
    gammel?.remove();
  }
  private bid(b: Float32Array) {
    if (!this.rec || !this.ctx) return;
    let e = 0;
    for (const x of b) e += x * x;
    const rms = Math.sqrt(e / b.length), nu = performance.now();
    this.gulv = rms < this.gulv ? 0.7 * this.gulv + 0.3 * rms : Math.min(0.05, this.gulv * 1.01 + 1e-6); // baggrundsstøjen
    if (rms > Math.max(0.004, 2.5 * this.gulv)) this.lydSidst = nu;
    this.h.niveau(Math.min(1, rms * 9));
    this.rec.acceptWaveformFloat(b, this.ctx.sampleRate);
    // En hel sætning og en kort stilhed: slut nu i stedet for at vente på Vosks egen, længere pause.
    const ventetid = /^(undo|redo)$/.test(this.tekst) ? STILLE_MS / 2 : STILLE_MS;
    if (this.tekst && this.hel && !this.bedt && nu - this.lydSidst > ventetid && nu - this.aendret > ventetid) { this.bedt = true; this.rec.retrieveFinalResult(); }
  }
}
const rens = (t: string) => t.replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim();
