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

// Gruppernes tre møder (Admin → Grupper): de dage, mødet kan ligge på, og den dag, vi helst vil have det.
// Et møde varer TIDER_MOEDE minutter.
export const MOEDE_MINUTTER = 90;
export const MOEDER: { nr: '1' | '2' | '3'; navn: string; dage: string[]; helst: string }[] = [
  { nr: '1', navn: '1. møde', dage: ['2026-12-20', '2026-12-21', '2026-12-22'], helst: '2026-12-21' },
  { nr: '2', navn: '2. møde', dage: ['2026-12-26', '2026-12-27'], helst: '2026-12-27' },
  { nr: '3', navn: '3. møde', dage: ['2027-01-01', '2027-01-02'], helst: '2027-01-02' },
];
