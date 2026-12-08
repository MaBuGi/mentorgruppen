// Regneteknik-testen: én test (det sværeste af TalentCamps gamle sæt), som alle tager én gang uden at vælge sæt.
// Består man ikke, åbner ni øvesæt (de andre gamle sæt, fra det letteste), som man kan øve sig på.
// Hvert sæt har 30 opgaver i seks emner, de samme seks som Regneteknik i træet og i samme rækkefølge: Brøker, Potenser,
// Ligninger, Andengradsligninger, Ligningssystemer, Kvadratsætninger. Opgave 1–4 i et emne giver 1 point, opgave 5
// giver 2 (i alt 36). Opgaverne ligger i r2_problems med concept = sættets id (content/koncepter/rtest-*.txt), så
// svarene rettes af r2_check ligesom koncept-opgaverne. Et sæt afleveres samlet: først da sendes svarene.
import type { KData } from './state';

export type Saet = { id: string; navn: string };
export const TEST: Saet = { id: 'rtest-test', navn: 'Testen' };
export const OEVESAET: Saet[] = Array.from({ length: 9 }, (_, i) => ({ id: `rtest-oeve-${i + 1}`, navn: `Øvesæt ${i + 1}` }));
export const SAET: Saet[] = [TEST, ...OEVESAET];
export const saet = (id: string) => SAET.find((s) => s.id === id);

// Emnerne i testen = koncepterne i Regneteknik (id'erne i data.ts), i testens rækkefølge.
export const EMNER: { koncept: string; navn: string }[] = [
  { koncept: 'broeker', navn: 'Brøker' },
  { koncept: 'potenser', navn: 'Potenser' },
  { koncept: 'ligninger', navn: 'Ligninger' },
  { koncept: 'andengradsligninger', navn: 'Andengradsligninger' },
  { koncept: 'ligningssystemer', navn: 'Ligningssystemer' },
  { koncept: 'kvadratsaetninger', navn: 'Kvadratsætninger' },
];
export const PR_EMNE = 5;
export const MAKS = 36;
export const BESTAAET = 25; // bestået: mindst 25 af 36 point
export const point = (i: number) => (i % PR_EMNE === PR_EMNE - 1 ? 2 : 1); // i = 0, 1, … 29

export type Udfald = 'rigtig' | 'forkert' | 'blank';
export type Resultat = { udfald: Udfald[]; sek: number; dato: string };

export const scoreAf = (u: Udfald[]) => u.reduce((s, x, i) => s + (x === 'rigtig' ? point(i) : 0), 0);
export const emneScore = (u: Udfald[], e: number) => {
  let s = 0, m = 0;
  for (let i = e * PR_EMNE; i < (e + 1) * PR_EMNE; i++) { m += point(i); if (u[i] === 'rigtig') s += point(i); }
  return { s, m };
};

// Resultatet gemmes i browseren ved afleveringen. På en anden enhed regnes det ud fra serveren: en opgave er rigtig,
// hvis den er løst uden et eneste forkert forsøg; afleveret = alle 30 opgaver er åbnet (blanke åbnes ved afleveringen).
const RES = (id: string) => `rtest-resultat:${id}`;
const KLADDE = (id: string) => `rtest-kladde:${id}`;

export function gemtResultat(id: string): Resultat | null {
  try { return JSON.parse(localStorage.getItem(RES(id)) ?? 'null'); } catch { return null; }
}
export function gemResultat(id: string, r: Resultat) {
  localStorage.setItem(RES(id), JSON.stringify(r));
  localStorage.removeItem(KLADDE(id));
}

export type Kladde = { svar: string[]; start: number };
export function hentKladde(id: string): Kladde | null {
  try { return JSON.parse(localStorage.getItem(KLADDE(id)) ?? 'null'); } catch { return null; }
}
export function gemKladde(id: string, k: Kladde) { localStorage.setItem(KLADDE(id), JSON.stringify(k)); }

export const opgaver = (d: KData, id: string) => d.problems.filter((p) => p.concept === id);

export function resultat(d: KData, id: string): Resultat | null {
  const gemt = gemtResultat(id);
  if (gemt) return gemt;
  const ps = opgaver(d, id);
  if (!ps.length || !ps.every((p) => d.status[p.id]?.opened_at)) return null;
  return {
    udfald: ps.map((p) => {
      const st = d.status[p.id];
      return st?.solved && !st.wrong ? 'rigtig' : st?.wrong || st?.solved ? 'forkert' : 'blank';
    }),
    sek: 0,
    dato: '',
  };
}

// Testens resultat (vises på testens knude i træet), eller null, hvis den ikke er afleveret.
export function testScore(d: KData): number | null {
  const r = resultat(d, TEST.id);
  return r ? scoreAf(r.udfald) : null;
}
// Øvesættene åbner, når testen er afleveret uden at være bestået.
export const oevesaetAabne = (d: KData) => { const t = testScore(d); return t !== null && t < BESTAAET; };

export const fmtTid = (sek: number) => `${Math.floor(sek / 60)}:${String(Math.floor(sek % 60)).padStart(2, '0')}`;

// #test = testen (forsiden, selve testen eller resultatet), #test/oevesaet = listen over øvesæt,
// #test/<øvesæt>[/resultat] = et øvesæt.
export type TestSti = { id: string | null; resultat: boolean; oevesaet: boolean };
export function parseTest(hash: string): TestSti {
  const m = /^#?test(?:\/([a-z0-9-]+))?(\/resultat)?$/.exec(hash);
  return { id: m?.[1] && saet(m[1]) ? m[1] : null, resultat: !!m?.[2], oevesaet: m?.[1] === 'oevesaet' };
}
