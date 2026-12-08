// Regneteknik-testen: gamle prøver fra TalentCamp (TalentWeek, Kolding, Hjørring …). Hvert sæt har 30 opgaver i seks
// emner, de samme seks som Regneteknik i træet og i samme rækkefølge: Brøker, Potenser, Ligninger, Andengradsligninger,
// Ligningssystemer, Kvadratsætninger. Opgave 1–4 i et emne giver 1 point, opgave 5 giver 2 (i alt 36).
// Opgaverne ligger i r2_problems med concept = sættets id (content/koncepter/rtest-*.txt), så svarene rettes af
// r2_check ligesom koncept-opgaverne. Testen afleveres samlet: først da sendes svarene.
import type { KData } from './state';

export type Saet = { id: string; navn: string };
export const SAET: Saet[] = [
  { id: 'rtest-oevelse-1', navn: 'Øvelsessæt 1' },
  { id: 'rtest-oevelse-2', navn: 'Øvelsessæt 2' },
  { id: 'rtest-talentweek-2014', navn: 'TalentWeek 2014' },
  { id: 'rtest-helsinge-2015', navn: 'Helsinge 2015' },
  { id: 'rtest-kolding-2015', navn: 'Kolding 2015' },
  { id: 'rtest-hjoerring-2016', navn: 'Hjørring 2016' },
  { id: 'rtest-kolding-2016', navn: 'Kolding 2016' },
  { id: 'rtest-talentweek-2018', navn: 'TalentWeek 2018' },
  { id: 'rtest-odense-2018', navn: 'Odense 2018' },
  { id: 'rtest-rungsted-2018', navn: 'Rungsted 2018' },
];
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

// Det bedste resultat på tværs af sættene (vises på testens knude i træet).
export function bedste(d: KData): { score: number; antal: number } | null {
  const rs = SAET.map((s) => resultat(d, s.id)).filter((r): r is Resultat => !!r);
  if (!rs.length) return null;
  return { score: Math.max(...rs.map((r) => scoreAf(r.udfald))), antal: rs.length };
}

export const fmtTid = (sek: number) => `${Math.floor(sek / 60)}:${String(Math.floor(sek % 60)).padStart(2, '0')}`;

export type TestSti = { id: string | null; resultat: boolean };
export function parseTest(hash: string): TestSti {
  const m = /^#?test(?:\/([a-z0-9-]+))?(\/resultat)?$/.exec(hash);
  return { id: m?.[1] && saet(m[1]) ? m[1] : null, resultat: !!m?.[2] };
}
