// Supabase Edge Function "kalender": gruppernes valgte mødetider, så de kan synkroniseres til Google Kalender.
//
// GET              -> JSON: [{ id, gruppe, nr, start, slut, elever }] (start/slut med tidszone, fx 2026-12-21T19:00:00+01:00)
// GET ?format=ics  -> iCalendar-feed (kan abonneres på i en kalender via "Fra URL"; Google opdaterer det kun få gange i døgnet)
//
// Brugt af Apps Script-projektet "Mentorgruppen kalender" (tools/google_kalender.gs), der hvert 10. minut opretter,
// flytter og sletter møderne i mentorens Google Kalender. Feedet indeholder kun gruppenavn, mødenummer, tid og antal
// elever (ingen navne), så det er åbent: deploy uden JWT-tjek:  supabase functions deploy kalender --no-verify-jwt
// SUPABASE_URL og SUPABASE_SERVICE_ROLE_KEY sætter Supabase selv.
import { createClient } from 'npm:@supabase/supabase-js@2.75.0';

type Moede = { id: string; gruppe: string; nr: number; start: string; slut: string; elever: number };

const utc = (s: string) => new Date(s).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/[,;]/g, (c) => '\\' + c).replace(/\n/g, '\\n');

function ics(moeder: Moede[]) {
  const nu = utc(new Date().toISOString());
  const l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TalentCamp//Mentorgruppen//DA', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Mentorgruppen', 'X-PUBLISHED-TTL:PT1H'];
  for (const m of moeder) {
    l.push('BEGIN:VEVENT', `UID:${m.id}@mentorgruppen`, `DTSTAMP:${nu}`, `DTSTART:${utc(m.start)}`, `DTEND:${utc(m.slut)}`,
      `SUMMARY:${esc(`Mentorgruppen: ${m.gruppe} (${m.nr}. møde)`)}`,
      `DESCRIPTION:${esc(`${m.elever} elever. Møde på Discord.\nhttps://mabugi.github.io/mentorgruppen/#min`)}`, 'END:VEVENT');
  }
  l.push('END:VCALENDAR');
  return l.join('\r\n');
}

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await sb.rpc('kalender_feed');
  if (error) return new Response(error.message, { status: 500 });
  const moeder = (data ?? []) as Moede[];
  const headers = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
  if (new URL(req.url).searchParams.get('format') === 'ics') {
    return new Response(ics(moeder), { headers: { ...headers, 'content-type': 'text/calendar; charset=utf-8' } });
  }
  return Response.json(moeder, { headers });
});
