// Små lyde til koncept-opgaverne, lavet med WebAudio (ingen lydfiler). Lyden kan slås fra i fokus-tilstanden;
// valget gemmes i browseren. Lyden spiller kun efter et klik (browsere tillader ikke lyd før det).
import { useEffect, useState } from 'react';

const KEY = 'mentorgruppen-lyd';
let ctx: AudioContext | null = null;
const listeners = new Set<(on: boolean) => void>();

export function lydTil(): boolean {
  try { return localStorage.getItem(KEY) !== 'fra'; } catch { return true; }
}
export function saetLyd(on: boolean) {
  try { localStorage.setItem(KEY, on ? 'til' : 'fra'); } catch { /* privat vindue */ }
  listeners.forEach((cb) => cb(on));
}
export function useLyd(): boolean {
  const [on, setOn] = useState(lydTil);
  useEffect(() => { listeners.add(setOn); return () => { listeners.delete(setOn); }; }, []);
  return on;
}

function ac(): AudioContext | null {
  if (!lydTil()) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch { return null; }
}

// Én tone: frekvens (Hz), start (s efter nu), længde (s), lydstyrke og bølgeform.
function tone(a: AudioContext, f: number, t0: number, len: number, vol = 0.18, type: OscillatorType = 'sine', glideTo?: number) {
  const o = a.createOscillator();
  const g = a.createGain();
  const t = a.currentTime + t0;
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + len + 0.05);
}

// Rigtigt svar: en lille opadgående treklang med klokkeklang.
export function rigtig() {
  const a = ac(); if (!a) return;
  [523.25, 659.25, 783.99].forEach((f, i) => { tone(a, f, i * 0.09, 0.5, 0.16, 'triangle'); tone(a, f * 2, i * 0.09, 0.25, 0.04); });
  tone(a, 1046.5, 0.27, 0.7, 0.12, 'sine');
}
// Forkert svar: en blød, dæmpet "dunk" (ikke straffende).
export function forkert() {
  const a = ac(); if (!a) return;
  tone(a, 220, 0, 0.22, 0.14, 'sine', 150);
}
// Løsning indsendt: en enkelt "pling".
export function sendt() {
  const a = ac(); if (!a) return;
  tone(a, 880, 0, 0.35, 0.12, 'sine'); tone(a, 1318.5, 0.08, 0.5, 0.08, 'sine');
}
// Hele konceptet klaret: en lille fanfare.
export function fanfare() {
  const a = ac(); if (!a) return;
  const n = [392, 523.25, 659.25, 783.99, 659.25, 1046.5];
  const d = [0, 0.12, 0.24, 0.36, 0.5, 0.62];
  n.forEach((f, i) => { tone(a, f, d[i], i === n.length - 1 ? 1.1 : 0.22, 0.14, 'triangle'); tone(a, f / 2, d[i], 0.2, 0.05, 'sine'); });
}
// Et lille klik (hint, åbn).
export function klik() {
  const a = ac(); if (!a) return;
  tone(a, 1200, 0, 0.06, 0.05, 'sine', 900);
}
