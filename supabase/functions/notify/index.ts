// Supabase Edge Function "notify": sender mails om nye Runde 2-løsninger til assistenter (og admins, der har slået det til).
//
// Kaldes kun af databasen (trigger r2_notify med pg_net), med headeren x-notify-secret. Selve mailene (modtagere,
// emne, tekst med antal ventende løsninger) bygges i databasen af r2_notification(); her sendes de bare over SMTP.
// Deploy uden JWT-tjek:  supabase functions deploy notify --no-verify-jwt
//
// Hemmeligheder: NOTIFY_SECRET (samme værdi som r2_notify_secret i Vault), SMTP_USER, SMTP_PASS (Gmail-app-adgangskode;
// samme konto som login-mailene). Valgfrit: SMTP_HOST (smtp.gmail.com), SMTP_PORT (465).
import nodemailer from 'npm:nodemailer@10.3.1';

type Message = { to: string; subject: string; text: string };

Deno.serve(async (req) => {
  const secret = Deno.env.get('NOTIFY_SECRET');
  if (!secret || req.headers.get('x-notify-secret') !== secret) return new Response('forbidden', { status: 403 });

  const { messages } = (await req.json()) as { messages?: Message[] };
  if (!Array.isArray(messages) || messages.length === 0) return Response.json({ sent: 0 });

  const user = Deno.env.get('SMTP_USER')!;
  const transport = nodemailer.createTransport({
    host: Deno.env.get('SMTP_HOST') ?? 'smtp.gmail.com',
    port: Number(Deno.env.get('SMTP_PORT') ?? 465),
    secure: true,
    auth: { user, pass: Deno.env.get('SMTP_PASS')! },
  });
  const failed: string[] = [];
  for (const m of messages.slice(0, 50)) {
    try {
      await transport.sendMail({ from: `Mentorgruppen <${user}>`, to: m.to, subject: m.subject, text: m.text });
    } catch (e) {
      console.error('mail til', m.to, 'fejlede:', e);
      failed.push(m.to);
    }
  }
  return Response.json({ sent: messages.length - failed.length, failed });
});
