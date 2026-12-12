// Apps Script-projekt "Mentorgruppen kalender" (script.google.com, mentorens Google-konto):
// synkroniserer gruppernes mødetider fra Mentorgruppen-platformen til kontoens Google Kalender.
//
// Hvert 10. minut hentes alle valgte møder fra Edge Function "kalender" (supabase/functions/kalender). Hvert møde bliver
// én begivenhed, mærket med mødets id (gruppe + mødenummer): nye møder oprettes, flyttede møder flyttes, og møder, der er
// fjernet på platformen (eller hvis gruppen er slettet), slettes. Andre begivenheder i kalenderen røres aldrig.
// Opsætning: indsæt koden, kør installTrigger én gang (og giv adgang til Kalender og eksterne forespørgsler).
// Ingen hemmeligheder: feedet er åbent og indeholder ikke elevernes navne.

const FEED = 'https://aythcybqrmffpzetfomu.supabase.co/functions/v1/kalender';
const TAG = 'mentorgruppen'; // privat egenskab på begivenhederne; værdien er mødets id
const FRA = new Date('2026-11-01T00:00:00+01:00'); // her leder vi efter tidligere oprettede møder
const TIL = new Date('2027-03-01T00:00:00+01:00');
const PLATFORM = 'https://mabugi.github.io/mentorgruppen/#min';

function syncMentorgruppen() {
  const svar = UrlFetchApp.fetch(FEED, { muteHttpExceptions: true });
  if (svar.getResponseCode() !== 200) throw new Error('Feedet svarede ' + svar.getResponseCode() + ': ' + svar.getContentText());
  const moeder = JSON.parse(svar.getContentText());
  if (!Array.isArray(moeder)) throw new Error('Uventet svar fra feedet');

  const cal = CalendarApp.getDefaultCalendar();
  const gamle = {};
  cal.getEvents(FRA, TIL).forEach(function (e) {
    const id = e.getTag(TAG);
    if (!id) return;
    if (gamle[id]) e.deleteEvent(); else gamle[id] = e; // dubletter ryddes op
  });

  const nu = {};
  moeder.forEach(function (m) {
    nu[m.id] = true;
    const start = new Date(m.start), slut = new Date(m.slut);
    const titel = 'Mentorgruppen: ' + m.gruppe + ' (' + m.nr + '. møde)';
    const tekst = m.elever + ' elever. Møde på Discord.\n' + PLATFORM;
    let e = gamle[m.id];
    if (!e) {
      e = cal.createEvent(titel, start, slut, { description: tekst });
      e.setTag(TAG, m.id);
      e.removeAllReminders();
      e.addPopupReminder(15);
      return;
    }
    if (e.getStartTime().getTime() !== start.getTime() || e.getEndTime().getTime() !== slut.getTime()) e.setTime(start, slut);
    if (e.getTitle() !== titel) e.setTitle(titel);
    if (e.getDescription() !== tekst) e.setDescription(tekst);
  });

  Object.keys(gamle).forEach(function (id) { if (!nu[id]) gamle[id].deleteEvent(); });
}

// Kør én gang: synkroniserer hvert 10. minut fra nu af (og med det samme).
function installTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'syncMentorgruppen') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('syncMentorgruppen').timeBased().everyMinutes(10).create();
  syncMentorgruppen();
}
