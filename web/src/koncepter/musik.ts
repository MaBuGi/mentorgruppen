// Rolig baggrundsmusik til videoerne (knappen "Musik" i afspilleren). Filerne ligger i web/public/musik og er gjort lave på
// forhånd (-36 LUFS), fordi en iPhone ikke lader en hjemmeside skrue ned. Scott Buckleys musik er CC BY 4.0: må bruges frit,
// når komponisten krediteres, så krediteringen skal blive stående under afspilleren. Klaveret er CC0 (frit).
// fraStart: musikken spiller, til man selv slår den fra; ellers er den slået fra, til man selv slår den til.
export type Musik = { id: string; titel: string; af: string; side: string; licens: { navn: string; side: string }; fraStart?: boolean };
const sb = (id: string, titel: string): Musik => ({ id, titel, af: 'Scott Buckley', side: `https://www.scottbuckley.com.au/library/${id}/`,
  licens: { navn: 'CC-BY 4.0', side: 'https://creativecommons.org/licenses/by/4.0/' } });
// Goldberg-variationerne spillet af Kimiko Ishizaka: de rolige af dem, så videoerne kan få hver sin.
const goldberg = (id: string, navn: string, fil: string): Musik => ({ id: `goldberg-${id}`, titel: `Goldberg-variationerne: ${navn} (klaver)`,
  af: 'J.S. Bach, spillet af Kimiko Ishizaka', fraStart: true, side: `https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_${fil}.ogg`,
  licens: { navn: 'CC0', side: 'https://creativecommons.org/publicdomain/zero/1.0/' } });
export const MUSIK: Musik[] = [
  goldberg('aria', 'Aria', '01_-_Aria'),
  goldberg('3', 'Variation 3', '04_-_Variatio_3_a_1_Clav_Canone_allUnisuono'),
  goldberg('7', 'Variation 7', '08_-_Variatio_7_a_1_ovvero_2_Clav'),
  goldberg('9', 'Variation 9', '10_-_Variatio_9_a_1_Clav_Canone_alla_Terza'),
  goldberg('13', 'Variation 13', '14_-_Variatio_13_a_2_Clav'),
  goldberg('18', 'Variation 18', '19_-_Variatio_18_a_1_Clav_Canone_alla_Sexta'),
  goldberg('19', 'Variation 19', '20_-_Variatio_19_a_1_Clav'),
  goldberg('24', 'Variation 24', '25_-_Variatio_24_a_1_Clav_Canone_allOttava'),
  sb('in-this-moment', 'In This Moment'),
  sb('meanwhile', 'Meanwhile'),
  sb('the-long-dark', 'The Long Dark'),
];
export const musik = (id: string | null) => MUSIK.find((m) => m.id === id) ?? null;
// Musikken til en ny video: det Goldberg-stykke, færrest videoer bruger (det første, hvis flere er lige brugt).
export const naesteMusik = (brugt: (string | null)[]) => {
  const antal = (m: Musik) => brugt.filter((b) => b === m.id).length;
  return MUSIK.filter((m) => m.id.startsWith('goldberg-')).reduce((a, b) => (antal(b) < antal(a) ? b : a)).id;
};
export const musikFil = (m: Musik) => `./musik/${m.id}.m4a`;
