// Kun ansøgningen er åben: alle sider viser ansøgningen (#ansog), og login er skjult for eleverne.
// Administratorer logger ind via den skjulte adresse #login og ser hele siden som før.
// Sæt til false for at åbne for opgaverne, Runde 2 og login igen (intet er slettet).
export const ONLY_APPLY = true;

// Tider i juleferien (Min side → Mine tider): dagene fra teaseren, og tidslinjen kl. 8–22.
// Datoerne tjekkes også i gem_tider() i schema.sql.
export const TIDER = {
  fra: '2026-12-21',
  til: '2027-01-02',
  start: 8 * 60,
  slut: 22 * 60,
  frist: 'torsdag 10. december kl. 20',
};
