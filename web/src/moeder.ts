// Gruppernes mødetider: tekst og kalenderfil (.ics). Tiderne er dansk tid, 'YYYY-MM-DDTHH:MM'; møderne ligger i
// december/januar (vintertid, UTC+1) og varer MOEDE_MINUTTER.
import { MOEDE_MINUTTER } from './config';
import { dagNavn, kl } from './Tider';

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
