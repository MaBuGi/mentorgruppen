// Kun ansøgningen er åben: alle sider viser ansøgningen (#ansog), og login er skjult for eleverne.
// Administratorer logger ind via den skjulte adresse #login og ser hele siden som før.
// Sæt til false for at åbne for opgaverne, Runde 2 og login igen (intet er slettet).
export const ONLY_APPLY = false;

// Tider i juleferien (Min side → Mine tider): dagene fra teaseren, og tidslinjen kl. 8–22.
// Datoerne tjekkes også i gem_tider() i schema.sql.
export const TIDER = {
  fra: '2026-12-20',
  til: '2027-01-02',
  start: 8 * 60,
  slut: 22 * 60,
  frist: 'søndag 13. december kl. 20',
};

// 3. møde for de grupper, der ikke har fået en tid til det endnu: deres elever markerer i stedet de her dage på Mine
// tider. Hverdage kun kl. 16–20; søndag den 3. er hele tidslinjen. Kun svar gemt efter `aabnet` tæller som svar på
// denne runde (de gamle svar gælder dagene til og med 2. januar).
export const TIDER3 = {
  fra: '2027-01-03',
  til: '2027-01-08',
  start: 16 * 60,
  slut: 20 * 60,
  aabnet: '2026-12-27T13:52:07+01:00',
};

// Tidslinjen den dag, 'YYYY-MM-DD' (minutter efter midnat).
export function vindue(d: string): { start: number; slut: number } {
  const u = new Date(d + 'T00:00:00Z').getUTCDay();
  return d >= TIDER3.fra && u >= 1 && u <= 5 ? TIDER3 : TIDER;
}

// Skal gruppens 3. møde findes i TIDER3-dagene? Ja, når det mangler, eller når det er lagt dér.
export const senTredje = (moeder: { '3'?: string }) => !moeder['3'] || moeder['3'] >= TIDER3.fra;
// Har eleven svaret på TIDER3-dagene?
export const svaretTredje = (updated_at: string | null) => !!updated_at && Date.parse(updated_at) >= Date.parse(TIDER3.aabnet);

// Gruppernes tre møder (Admin → Grupper): de dage, mødet kan ligge på, og den dag, vi helst vil have det.
// Et møde varer TIDER_MOEDE minutter.
export const MOEDE_MINUTTER = 90;
export const MOEDER: { nr: '1' | '2' | '3'; navn: string; dage: string[]; helst: string }[] = [
  { nr: '1', navn: '1. møde', dage: ['2026-12-20', '2026-12-21', '2026-12-22'], helst: '2026-12-21' },
  { nr: '2', navn: '2. møde', dage: ['2026-12-26', '2026-12-27'], helst: '2026-12-27' },
  { nr: '3', navn: '3. møde', dage: ['2027-01-01', '2027-01-02'], helst: '2027-01-02' },
];
// De tre møder for en bestemt gruppe: det 3. ligger 3.–8. januar, hvis det ikke blev lagt inden.
export const moederFor = (moeder: { '3'?: string }): typeof MOEDER => (senTredje(moeder)
  ? MOEDER.map((m) => (m.nr === '3' ? { ...m, dage: ['03', '04', '05', '06', '07', '08'].map((x) => `2027-01-${x}`), helst: TIDER3.fra } : m))
  : MOEDER);
