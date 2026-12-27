// Rolig baggrundsmusik til videoerne (knappen "Musik" i afspilleren). Filerne ligger i web/public/musik og er gjort lave på
// forhånd (-36 LUFS), fordi en iPhone ikke lader en hjemmeside skrue ned. Al musik er CC BY 4.0: må bruges frit, når
// komponisten krediteres, så krediteringen skal blive stående under afspilleren.
export type Musik = { id: string; titel: string; af: string; side: string };
const sb = (id: string, titel: string): Musik => ({ id, titel, af: 'Scott Buckley', side: `https://www.scottbuckley.com.au/library/${id}/` });
export const MUSIK: Musik[] = [
  sb('in-this-moment', 'In This Moment'),
  sb('meanwhile', 'Meanwhile'),
  sb('the-long-dark', 'The Long Dark'),
];
export const musik = (id: string | null) => MUSIK.find((m) => m.id === id) ?? null;
export const musikFil = (m: Musik) => `./musik/${m.id}.m4a`;
