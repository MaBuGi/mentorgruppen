// Supabase Edge Function "notify": sender mails om nye Runde 2-løsninger til assistenter (og admins, der har slået det til).
//
// 1) POST med headeren x-notify-secret: kaldes kun af databasen (trigger r2_notify med pg_net). Mailene (modtagere, emne,
//    tekst med antal ventende løsninger) bygges i databasen af r2_notification(); her sendes de bare over SMTP, hver med
//    et afmeldingslink og List-Unsubscribe-headere (Gmail viser så en "Afmeld"-knap).
// 2) GET/POST ?afmeld=<email>&t=<signatur>: afmelder modtageren med ét klik, uden login. Signaturen er HMAC-SHA256 af
//    e-mailen med NOTIFY_SECRET, så ingen kan afmelde andre. Mails kan slås til igen under Admin → Besvarelser.
//
// Deploy uden JWT-tjek (linket i mailen har intet login):  supabase functions deploy notify --no-verify-jwt
// Hemmeligheder: NOTIFY_SECRET (samme værdi som r2_notify_secret i Vault), SMTP_USER, SMTP_PASS (Gmail-app-adgangskode;
// samme konto som login-mailene). Valgfrit: SMTP_HOST (smtp.gmail.com), SMTP_PORT (465).
// SUPABASE_URL og SUPABASE_SERVICE_ROLE_KEY sætter Supabase selv.
import nodemailer from 'npm:nodemailer@10.3.1';
import { createClient } from 'npm:@supabase/supabase-js@2.75.0';

type Message = { to: string; subject: string; text: string };

const enc = new TextEncoder();
async function sign(email: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(email.trim().toLowerCase()));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const text = (status: number, body: string) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

Deno.serve(async (req) => {
  const secret = Deno.env.get('NOTIFY_SECRET');
  if (!secret) return text(500, 'NOTIFY_SECRET mangler.');
  const url = new URL(req.url);

  // Afmelding fra linket i mailen (GET) eller Gmails "Afmeld"-knap (POST, RFC 8058).
  const who = url.searchParams.get('afmeld');
  if (who !== null) {
    if (!same(url.searchParams.get('t') ?? '', await sign(who, secret))) return text(403, 'Ugyldigt afmeldingslink.');
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const { error } = await sb.rpc('staff_unsubscribe', { p_email: who });
    if (error) return text(500, 'Noget gik galt. Slå mails fra under Admin → Besvarelser i stedet.');
    return text(200, `Du får ikke flere mails om nye løsninger (${who}).\n\nVil du have dem igen, så slå dem til under Admin → Besvarelser på https://mabugi.github.io/mentorgruppen/#admin`);
  }

  if (req.method !== 'POST' || req.headers.get('x-notify-secret') !== secret) return text(403, 'forbidden');
  const { messages } = (await req.json()) as { messages?: Message[] };
  if (!Array.isArray(messages) || messages.length === 0) return Response.json({ sent: 0 });

  const self = `${Deno.env.get('SUPABASE_URL')}/functions/v1/notify`;
  const user = Deno.env.get('SMTP_USER')!;
  const transport = nodemailer.createTransport({
    host: Deno.env.get('SMTP_HOST') ?? 'smtp.gmail.com',
    port: Number(Deno.env.get('SMTP_PORT') ?? 465),
    secure: true,
    auth: { user, pass: Deno.env.get('SMTP_PASS')! },
  });
  const failed: string[] = [];
  for (const m of messages.slice(0, 50)) {
    const off = `${self}?afmeld=${encodeURIComponent(m.to)}&t=${await sign(m.to, secret)}`;
    try {
      await transport.sendMail({
        from: `Mentorgruppen <${user}>`,
        to: m.to,
        subject: m.subject,
        text: `${m.text}\n\nAfmeld disse mails med ét klik: ${off}`,
        headers: { 'List-Unsubscribe': `<${off}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
      });
    } catch (e) {
      console.error('mail til', m.to, 'fejlede:', e);
      failed.push(m.to);
    }
  }
  return Response.json({ sent: messages.length - failed.length, failed });
});
