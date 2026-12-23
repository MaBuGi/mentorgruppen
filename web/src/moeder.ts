// Gruppernes mødetider: tekst og kalenderfil (.ics). Tiderne er dansk tid, 'YYYY-MM-DDTHH:MM'; møderne ligger i
// december/januar (vintertid, UTC+1) og varer MOEDE_MINUTTER.
import type { Dage, Gruppe, Tidsrum } from './api';
import { MOEDE_MINUTTER } from './config';
import { dagNavn, kl } from './Tider';
import { optaget } from './AdminTider';

export const startMin = (t: string) => Number(t.slice(11, 13)) * 60 + Number(t.slice(14, 16));
export const klTekst = (t: string) => `kl. ${kl(startMin(t))}–${kl(startMin(t) + MOEDE_MINUTTER)}`;
// '2026-12-21T19:00' -> 'Mandag 21. dec kl. 19.00–20.30'
export const moedeTid = (t: string) => `${dagNavn(t.slice(0, 10))} ${klTekst(t)}`;
export const startMs = (t: string) => new Date(`${t}:00+01:00`).getTime();
export const slutMs = (t: string) => startMs(t) + MOEDE_MINUTTER * 60_000;

// Det næste møde, der ikke er slut endnu (eller null).
export function naeste(tider: string[], nu = Date.now()): string | null {
  return [...tider].sort().find((t) => slutMs(t) > nu) ?? null;
}

// 'Løs inden lørdag 27. dec kl. 10.00', eller 'næste gang', når mødet ikke er valgt eller er begyndt. (Ordet "lektier"
// bruges kun i koden; på siden hedder det "Løs inden …".)
export function lektieTitel(tid: string | null, nu = Date.now()): string {
  return !tid || startMs(tid) <= nu ? 'Løs inden næste gang' : `Løs inden ${iSaetning(tid)}`;
}
// 'lørdag 26. dec kl. 13.00'
export function iSaetning(tid: string) {
  const dag = dagNavn(tid.slice(0, 10));
  return `${dag[0].toLowerCase()}${dag.slice(1)} kl. ${kl(startMin(tid))}`;
}
// Påmindelsen om Regneteknik-testen.
export const testTitel = (tid: string | null) => `Lav testen senest inden ${tid ? iSaetning(tid) : 'næste gang'}`;

// Til flaget i træet: 'Løs inden 27/12'.
export const lektieFlag = (tid: string | null) =>
  !tid || startMs(tid) <= Date.now() ? 'Løs inden næste gang' : `Løs inden ${Number(tid.slice(8, 10))}/${Number(tid.slice(5, 7))}`;

// Download en .ics-fil med møderne (virker i Google Kalender, Outlook og Apple Kalender).
export function downloadIcs(filnavn: string, moeder: { t: string; titel: string; tekst?: string }[]) {
  const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/[,;]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
  const nu = utc(Date.now());
  const linjer = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TalentCamp//Mentorgruppen//DA', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const m of moeder) {
    linjer.push('BEGIN:VEVENT', `UID:${m.t}-${esc(m.titel).replace(/\W/g, '')}@mentorgruppen`, `DTSTAMP:${nu}`,
      `DTSTART:${utc(startMs(m.t))}`, `DTEND:${utc(slutMs(m.t))}`, `SUMMARY:${esc(m.titel)}`,
      ...(m.tekst ? [`DESCRIPTION:${esc(m.tekst)}`] : []), 'END:VEVENT');
  }
  linjer.push('END:VCALENDAR');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([linjer.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  a.download = filnavn;
  a.click();
}

// ------------------------------------------------------------ Mentorens konflikter
// Mentoren er med til alle gruppers møder. Et møde kan derfor ikke lade sig gøre for mentoren, hvis det overlapper et
// andet gruppemøde, eller hvis mentoren selv har markeret sig optaget på Mine tider.
export type MoedeRef = { t: string; g: number; navn: string; nr: string };
export type Konflikt = { moeder: MoedeRef[]; optaget: Tidsrum[] };

// Alle valgte mødetider i alle grupper.
export function gruppeMoeder(grupper: Gruppe[]): MoedeRef[] {
  const ud: MoedeRef[] = [];
  for (const g of grupper) {
    for (const nr of ['1', '2', '3'] as const) {
      const t = g.moeder[nr];
      if (t) ud.push({ t, g: g.id, navn: g.navn, nr });
    }
  }
  return ud;
}

// Overlapper to møder (1,5 time fra hver sin starttid)?
export const overlapper = (a: string, b: string) => a.slice(0, 10) === b.slice(0, 10) && Math.abs(startMin(a) - startMin(b)) < MOEDE_MINUTTER;

// Hvad forhindrer mentoren i at holde et møde, der starter t? `undtag` = mødet selv (når det allerede er valgt).
export function konflikt(t: string, moeder: MoedeRef[], mine: Dage | null, undtag?: { g: number; nr: string }): Konflikt {
  const fra = startMin(t);
  return {
    moeder: moeder.filter((m) => !(undtag && m.g === undtag.g && m.nr === undtag.nr) && overlapper(m.t, t)),
    optaget: mine ? optaget(mine, t.slice(0, 10)).filter((x) => x.fra < fra + MOEDE_MINUTTER && x.til > fra) : [],
  };
}
export const harKonflikt = (k: Konflikt) => k.moeder.length > 0 || k.optaget.length > 0;
export const moedeNavn = (m: MoedeRef) => `${m.navn} (${Number(m.nr)}. møde)`;
const optagetTekst = (x: Tidsrum) => (x.note === 'hele dagen' ? 'du er optaget hele dagen'
  : `du er optaget kl. ${kl(x.fra)}–${kl(x.til)}${x.note ? ` (${x.note})` : ''}`);
// 'overlapper med Gruppe 2 (1. møde), og du er optaget kl. 18.00–22.00 (Julefrokost)'
export function konfliktTekst(k: Konflikt): string {
  const dele = [...(k.moeder.length ? [`overlapper med ${k.moeder.map(moedeNavn).join(' og ')}`] : []), ...k.optaget.map(optagetTekst)];
  return dele.join(', og ');
}
