// Rolig baggrundsmusik til videoerne (knappen "Musik" i afspilleren). Filerne ligger i web/public/musik og er gjort lave på
// forhånd (-36 LUFS), fordi en iPhone ikke lader en hjemmeside skrue ned. Scott Buckleys musik er CC BY 4.0: må bruges frit,
// når komponisten krediteres, så krediteringen skal blive stående under afspilleren. Klaveret er CC0 (frit).
// fraStart: musikken spiller, til man selv slår den fra; ellers er den slået fra, til man selv slår den til.
export type Musik = { id: string; titel: string; af: string; side: string; licens: { navn: string; side: string }; fraStart?: boolean };
const sb = (id: string, titel: string): Musik => ({ id, titel, af: 'Scott Buckley', side: `https://www.scottbuckley.com.au/library/${id}/`,
  licens: { navn: 'CC-BY 4.0', side: 'https://creativecommons.org/licenses/by/4.0/' } });
export const MUSIK: Musik[] = [
  { id: 'goldberg-aria', titel: 'Goldberg-variationerne: Aria (klaver)', af: 'J.S. Bach, spillet af Kimiko Ishizaka', fraStart: true,
    side: 'https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_01_-_Aria.ogg',
    licens: { navn: 'CC0', side: 'https://creativecommons.org/publicdomain/zero/1.0/' } },
  sb('in-this-moment', 'In This Moment'),
  sb('meanwhile', 'Meanwhile'),
  sb('the-long-dark', 'The Long Dark'),
];
export const musik = (id: string | null) => MUSIK.find((m) => m.id === id) ?? null;
export const musikFil = (m: Musik) => `./musik/${m.id}.m4a`;
