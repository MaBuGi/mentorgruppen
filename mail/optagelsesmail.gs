/**
 * Mentorgruppen – optagelsesmail til ansøgere til Runde 2-træningen.
 *
 * Hjemmesiden lægger ansøgere i kø (Admin → Ansøgninger → "Send", eller automatisk ved "Send med det samme").
 * Dette script henter køen fra Supabase, sender mailen fra din Gmail (med kopi til forælderen) og melder tilbage,
 * så Admin-siden viser "Sendt". Opsætning: se SETUP.md, afsnittet "Ansøgning til Runde 2-træningen".
 *
 * Script-egenskaber (Projektindstillinger → Script Properties):
 *   SUPABASE_URL       https://xxxxxxxx.supabase.co
 *   SUPABASE_ANON_KEY  den offentlige anon-nøgle (samme som hjemmesiden bruger)
 *   MAIL_TOKEN         fra SQL Editor:  select mail_token from apply_settings;
 *
 * Funktioner:
 *   sendTestEmail()   sender mailen (som "Test Testesen") til dig selv
 *   processQueue()    sender alt i køen nu
 *   installTrigger()  kør én gang: processQueue() kører derefter hvert minut
 *   doGet()           web-appen; hjemmesiden kalder den for at sende med det samme
 */

const CONFIG = {
  SENDER_NAME: 'Mathias Gilje',
  SUBJECT: 'Du er optaget: marker dine tider i juleferien',
  MENTORGRUPPEN_URL: 'https://mabugi.github.io/mentorgruppen/',
};
const TIDER_URL = CONFIG.MENTORGRUPPEN_URL + '#min/tider'; // Min side → Mine tider (login med e-mailen)
const ASSET_URL = CONFIG.MENTORGRUPPEN_URL.replace(/\/$/, '');

// Tekstudgaven (til mailprogrammer uden HTML). HTML-udgaven er HTML_TEMPLATE nederst.
const TEXT_TEMPLATE = `Hej {{FORNAVN}}

Velkommen til Mentorgruppens træning til 2. runde af Georg Mohr. Vi glæder os til at træne med dig.

DET FØRSTE, DU SKAL GØRE: Hvornår kan du træne i juleferien?
Du kommer i en gruppe på 3–5 elever, og I mødes online tre gange á 1,5 time i juleferien (21. december – 2. januar). Gode træningstider, der passer alle i gruppen, er det vigtigste for, at det bliver godt. Derfor skal vi vide, hvornår du ikke kan.

Gå ind på Min side og marker de tidspunkter, hvor du skal noget, eller hele dage. Senest torsdag 10. december kl. 20:
{{TIDER_URL}}
(Log ind med {{EMAIL}})

Det sker
10. dec      Frist for dine tider
Før jul      Du får besked om din gruppe og jeres tre mødetider
21/12–2/1    Tre gruppemøder online. Mellem møderne: opgaver og videoer på hjemmesiden
lør 9. jan   Online træningsdag kl. 9–16 med et opgavesæt som til 2. runde
tir 12. jan  2. runde (på din egen skole, hvis du er gået videre)

Betaling og Discord
Forløbet koster 700 kr. [BETALING]
Møderne foregår på Mentorgruppens Discord-server: [DISCORD-LINK]

Bedste hilsener,
Mathias Gilje`;

// ------------------------------------------------------------------ køen

function doGet() {
  processQueue();
  return ContentService.createTextOutput('ok');
}

function processQueue() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return; // en anden kørsel er i gang
  try {
    const queue = rpc_('mail_queue', {});
    for (const a of queue) {
      if (MailApp.getRemainingDailyQuota() < 2) {
        Logger.log('Dagens mailkvote er brugt; resten sendes i morgen.');
        return; // ingen fejl: de bliver i køen
      }
      let error = null;
      try {
        send_(a, a.email, a.parent_email);
      } catch (e) {
        error = String(e && e.message || e);
      }
      rpc_('mail_done', { p_id: a.id, p_error: error });
      Logger.log(`${a.email}: ${error || 'sendt'}`);
    }
  } finally {
    lock.releaseLock();
  }
}

function installTrigger() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'processQueue').forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('processQueue').timeBased().everyMinutes(1).create();
  Logger.log('processQueue kører nu hvert minut.');
}

function sendTestEmail() {
  const me = Session.getEffectiveUser().getEmail();
  send_({ name: 'Test Testesen', email: me, school: 'Testskolen', grade: '2. g', goal: 'Løse opgave 3' }, me, null, '[TEST] ');
  Logger.log(`Testmail sendt til ${me}. Kvote tilbage i dag: ${MailApp.getRemainingDailyQuota()}.`);
}

// ------------------------------------------------------------------ hjælpere

function send_(a, to, cc, prefix) {
  const vars = { FORNAVN: String(a.name).split(' ')[0], EMAIL: a.email || to, TIDER_URL, ASSET_URL };
  const fill = (tpl, html) => tpl.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? (html ? esc_(vars[k]) : vars[k]) : m));
  const msg = {
    to,
    subject: (prefix || '') + CONFIG.SUBJECT,
    body: fill(TEXT_TEMPLATE, false),
    htmlBody: fill(HTML_TEMPLATE, true),
    name: CONFIG.SENDER_NAME,
  };
  if (cc) msg.cc = cc;
  MailApp.sendEmail(msg);
}

function esc_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function rpc_(fn, args) {
  const p = PropertiesService.getScriptProperties();
  const url = p.getProperty('SUPABASE_URL');
  const key = p.getProperty('SUPABASE_ANON_KEY');
  const token = p.getProperty('MAIL_TOKEN');
  if (!url || !key || !token) throw new Error('Sæt SUPABASE_URL, SUPABASE_ANON_KEY og MAIL_TOKEN under Script Properties.');
  const res = UrlFetchApp.fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, {
    method: 'post',
    contentType: 'application/json',
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    payload: JSON.stringify(Object.assign({ p_token: token }, args)),
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() >= 300) throw new Error(`${fn}: ${res.getResponseCode()} ${res.getContentText()}`);
  const body = res.getContentText();
  return body ? JSON.parse(body) : null;
}

// ------------------------------------------------------------------ HTML (genereret fra optagelsesmail.html: node mail/build.mjs)
// BEGIN HTML
const HTML_TEMPLATE = "<!DOCTYPE html>\n<html lang=\"da\">\n<head>\n<meta charset=\"UTF-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<meta name=\"x-apple-disable-message-reformatting\">\n<meta name=\"color-scheme\" content=\"dark\">\n<meta name=\"supported-color-schemes\" content=\"dark\">\n<title>Du er optaget på Runde 2-træningen</title>\n<style>\n  :root { color-scheme: dark; supported-color-schemes: dark; }\n  u + .body .gmail-screen { background: #000; mix-blend-mode: screen; }\n  u + .body .gmail-diff { background: #000; mix-blend-mode: difference; }\n  @media (max-width: 480px) { .px { padding-left: 18px !important; padding-right: 18px !important; } }\n</style>\n</head>\n<body class=\"body\" style=\"margin:0;padding:0;background:#16161e;background-image:linear-gradient(#16161e,#16161e);\">\n<div style=\"display:none;max-height:0;overflow:hidden;opacity:0;color:#16161e;\">Marker senest torsdag 10. december, hvornår du ikke kan træne i juleferien.</div>\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" bgcolor=\"#16161e\" style=\"background:#16161e;background-image:linear-gradient(#16161e,#16161e);\">\n<tr><td align=\"center\" style=\"padding:24px 12px;\">\n  <table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" bgcolor=\"#24283b\" style=\"width:100%;max-width:600px;background:#24283b;background-image:linear-gradient(#24283b,#24283b);border:1px solid #414868;border-radius:12px;\">\n\n        <tr><td align=\"center\" bgcolor=\"#16161e\" style=\"background:#16161e;background-image:linear-gradient(#16161e,#16161e);padding:28px 28px 24px;border-radius:12px 12px 0 0;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;\">\n      <img src=\"{{ASSET_URL}}/mail/emblem.png\" width=\"80\" height=\"80\" alt=\"TalentCamp\" style=\"display:block;border:0;width:80px;height:80px;\">\n      <div class=\"gmail-screen\"><div class=\"gmail-diff\">\n        <h1 style=\"margin:12px 0 0;font-size:30px;line-height:36px;font-weight:700;color:#ffffff;\">Du er optaget!</h1>\n        <p style=\"margin:4px 0 0;font-size:14px;line-height:20px;color:#a9b1d6;\">Træn til 2. runde · Mentorgruppen</p>\n      </div></div>\n    </td></tr>\n\n        <tr><td class=\"px\" style=\"padding:24px 28px 0;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:24px;color:#ffffff;\">\n      <div class=\"gmail-screen\"><div class=\"gmail-diff\">\n        <p style=\"margin:0 0 14px;color:#ffffff;\">Hej {{FORNAVN}}</p>\n        <p style=\"margin:0;color:#ffffff;\">Velkommen til Mentorgruppens træning til 2. runde af Georg Mohr. Vi glæder os til at træne med dig.</p>\n      </div></div>\n    </td></tr>\n\n        <tr><td class=\"px\" style=\"padding:22px 28px 0;\">\n      <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" bgcolor=\"#1f2335\" style=\"background:#1f2335;background-image:linear-gradient(#1f2335,#1f2335);border:1px solid #7aa2f7;border-left:4px solid #7aa2f7;border-radius:10px;\">\n        <tr><td style=\"padding:20px 22px 22px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:24px;color:#ffffff;\">\n          <div class=\"gmail-screen\"><div class=\"gmail-diff\">\n            <p style=\"margin:0 0 4px;font-size:12px;line-height:16px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#7aa2f7;\">Det første, du skal gøre</p>\n            <h2 style=\"margin:0 0 10px;font-size:21px;line-height:28px;font-weight:700;color:#ffffff;\">Hvornår kan du træne i juleferien?</h2>\n            <p style=\"margin:0 0 12px;color:#ffffff;\">Du kommer i en gruppe på 3–5 elever, og I mødes online tre gange á 1,5 time i juleferien (21. december – 2. januar). Gode træningstider, der passer alle i gruppen, er det vigtigste for, at det bliver godt. Derfor skal vi vide, hvornår du <b>ikke</b> kan.</p>\n            <p style=\"margin:0;color:#ffffff;\">Gå ind på <b>Min side</b> og marker de tidspunkter, hvor du skal noget, fx juleaften, familiebesøg, arbejde eller rejser. Er du væk hele dagen, markerer du bare hele dagen. Det tager to minutter.</p>\n          </div></div>\n        </td></tr>\n        <tr><td align=\"center\" style=\"padding:0 22px 8px;\">\n          <table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr>\n            <td align=\"center\" bgcolor=\"#7aa2f7\" style=\"background:#7aa2f7;background-image:linear-gradient(#7aa2f7,#7aa2f7);border-radius:8px;\">\n              <a href=\"{{TIDER_URL}}\" target=\"_blank\" style=\"display:inline-block;padding:14px 30px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:20px;font-weight:700;color:#16161e;text-decoration:none;border-radius:8px;\">Marker, hvornår jeg er optaget</a>\n            </td>\n          </tr></table>\n        </td></tr>\n        <tr><td align=\"center\" style=\"padding:0 22px 20px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;line-height:20px;color:#a9b1d6;\">\n          <div class=\"gmail-screen\"><div class=\"gmail-diff\">\n            <span style=\"color:#e0af68;font-weight:700;\">Senest torsdag 10. december kl. 20</span><br>\n            <span style=\"color:#a9b1d6;\">Log ind med {{EMAIL}}</span>\n          </div></div>\n        </td></tr>\n      </table>\n    </td></tr>\n\n        <tr><td class=\"px\" style=\"padding:24px 28px 0;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:22px;color:#ffffff;\">\n      <div class=\"gmail-screen\"><div class=\"gmail-diff\">\n        <h3 style=\"margin:0 0 10px;font-size:17px;line-height:24px;font-weight:700;color:#ffffff;\">Det sker</h3>\n        <table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\">\n          <tr>\n            <td width=\"108\" valign=\"top\" style=\"padding:7px 0;border-top:1px solid #414868;font-family:Menlo,Consolas,monospace;font-size:13px;color:#e0af68;\">10. dec</td>\n            <td valign=\"top\" style=\"padding:7px 0;border-top:1px solid #414868;color:#ffffff;\">Frist for dine tider</td>\n          </tr>\n          <tr>\n            <td valign=\"top\" style=\"padding:7px 0;border-top:1px solid #414868;font-family:Menlo,Consolas,monospace;font-size:13px;color:#a9b1d6;\">Før jul</td>\n            <td valign=\"top\" style=\"padding:7px 0;border-top:1px solid #414868;color:#ffffff;\">Du får besked om din gruppe og jeres tre mødetider</td>\n          </tr>\n          <tr>\n            <td valign=\"top\" style=\"padding:7px 0;border-top:1px solid #414868;font-family:Menlo,Consolas,monospace;font-size:13px;color:#9ece6a;\">21/12–2/1</td>\n            <td valign=\"top\" style=\"padding:7px 0;border-top:1px solid #414868;color:#ffffff;\">Tre gruppemøder online. Mellem møderne: opgaver og videoer på hjemmesiden</td>\n          </tr>\n          <tr>\n            <td valign=\"top\" style=\"padding:7px 0;border-top:1px solid #414868;font-family:Menlo,Consolas,monospace;font-size:13px;color:#7aa2f7;\">lør 9. jan</td>\n            <td valign=\"top\" style=\"padding:7px 0;border-top:1px solid #414868;color:#ffffff;\">Online træningsdag kl. 9–16 med et opgavesæt som til 2. runde</td>\n          </tr>\n          <tr>\n            <td valign=\"top\" style=\"padding:7px 0;border-top:1px solid #414868;border-bottom:1px solid #414868;font-family:Menlo,Consolas,monospace;font-size:13px;color:#ffcc33;\">tir 12. jan</td>\n            <td valign=\"top\" style=\"padding:7px 0;border-top:1px solid #414868;border-bottom:1px solid #414868;color:#ffffff;\"><b>2. runde</b> (på din egen skole, hvis du er gået videre)</td>\n          </tr>\n        </table>\n      </div></div>\n    </td></tr>\n\n        <tr><td class=\"px\" style=\"padding:24px 28px 0;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:24px;color:#ffffff;\">\n      <div class=\"gmail-screen\"><div class=\"gmail-diff\">\n        <h3 style=\"margin:0 0 8px;font-size:17px;line-height:24px;font-weight:700;color:#ffffff;\">Betaling og Discord</h3>\n        <p style=\"margin:0 0 12px;color:#ffffff;\">Forløbet koster 700 kr. <span style=\"background:#e0af68;color:#16161e;padding:1px 4px;border-radius:3px;\">[BETALING: MobilePay/konto og frist]</span></p>\n        <p style=\"margin:0;color:#ffffff;\">Møderne foregår på Mentorgruppens Discord-server: <span style=\"background:#e0af68;color:#16161e;padding:1px 4px;border-radius:3px;\">[DISCORD-LINK]</span></p>\n      </div></div>\n    </td></tr>\n\n        <tr><td class=\"px\" style=\"padding:24px 28px 0;\"><div style=\"border-top:1px solid #414868;font-size:0;line-height:0;\">&nbsp;</div></td></tr>\n    <tr><td class=\"px\" style=\"padding:18px 28px 26px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:24px;color:#ffffff;\">\n      <div class=\"gmail-screen\"><div class=\"gmail-diff\">\n        <span style=\"color:#ffffff;\">Bedste hilsener,<br>Mathias Gilje</span>\n      </div></div>\n    </td></tr>\n  </table>\n</td></tr>\n</table>\n</body>\n</html>\n";
// END HTML
