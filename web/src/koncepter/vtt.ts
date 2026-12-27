// Undertekster gemmes som WebVTT. .srt (fx fra andre programmer) laves om til WebVTT.
const TID = /^((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})/;
const punktum = (t: string) => t.replace(',', '.').replace(/\.(\d{1,2})$/, (_, x: string) => `.${x.padEnd(3, '0')}`);
export const sek = (t: string) => punktum(t).split(':').reduce((a, x) => a * 60 + Number(x), 0);

// Returnerer WebVTT, eller kaster en fejl med linjen, der er noget galt med.
export function tilVtt(tekst: string): string {
  const rent = tekst.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!rent) return '';
  const blokke = rent.replace(/^WEBVTT[^\n]*(\n(?!\n)[^\n]*)*/, '').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  let sidst = 0;
  const ud = blokke.filter((b) => !/^(NOTE|STYLE|REGION)\b/.test(b)).map((b, i) => {
    const l = b.split('\n');
    if (!TID.test(l[0]) && l.length > 1) l.shift(); // nummeret i .srt
    const m = TID.exec(l[0]);
    if (!m) throw new Error(`Undertekst nr. ${i + 1} mangler en tid som 00:01:02.000 --> 00:01:05.000: "${l[0].slice(0, 60)}"`);
    if (sek(m[2]) <= sek(m[1])) throw new Error(`Undertekst nr. ${i + 1} slutter, før den begynder.`);
    if (sek(m[1]) < sidst) throw new Error(`Undertekst nr. ${i + 1} begynder før den forrige.`);
    sidst = sek(m[1]);
    return `${punktum(m[1])} --> ${punktum(m[2])}\n${l.slice(1).join('\n')}`;
  });
  if (!ud.length) throw new Error('Der er ingen undertekster i filen.');
  return `WEBVTT\n\n${ud.join('\n\n')}\n`;
}
