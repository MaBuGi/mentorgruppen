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
  SENDER_NAME: 'Mentorgruppen',
  SUBJECT: 'Du er optaget på Runde 2-træningen',            // TODO: ret emnet
  MENTORGRUPPEN_URL: 'https://mabugi.github.io/mentorgruppen/',
};

// TODO: indsæt den rigtige tekst. {{fornavn}}, {{navn}}, {{skole}}, {{klasse}} og {{maal}} erstattes for hver ansøger.
// Afsnit adskilles af en tom linje. Linjer, der starter med "http", bliver til links.
const BODY = `Hej {{fornavn}}

Tak for din ansøgning. Du er optaget på Mentorgruppens træning til 2. runde af Georg Mohr-konkurrencen.

[Her kommer den rigtige tekst: datoer, tidspunkter, hvad man skal forberede osv.]

Du kan allerede nu træne på hjemmesiden. Log ind med denne e-mail:
{{link}}

Venlig hilsen
Mentorgruppen`;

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
  send_({ name: 'Test Testesen', school: 'Testskolen', grade: '2. g', goal: 'Løse opgave 3' }, me, null, '[TEST] ');
  Logger.log(`Testmail sendt til ${me}. Kvote tilbage i dag: ${MailApp.getRemainingDailyQuota()}.`);
}

// ------------------------------------------------------------------ hjælpere

function send_(a, to, cc, prefix) {
  const vars = {
    fornavn: String(a.name).split(' ')[0], navn: a.name, skole: a.school, klasse: a.grade, maal: a.goal || '', link: CONFIG.MENTORGRUPPEN_URL,
  };
  const text = BODY.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
  const msg = {
    to,
    subject: (prefix || '') + CONFIG.SUBJECT,
    body: text,
    htmlBody: html_(text),
    name: CONFIG.SENDER_NAME,
  };
  if (cc) msg.cc = cc;
  MailApp.sendEmail(msg);
}

function html_(text) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const paras = text.split(/\n\s*\n/).map((p) => '<p>' + p.split('\n').map((line) => {
    const l = esc(line);
    return /^https?:\/\//.test(line.trim()) ? `<a href="${l.trim()}">${l.trim()}</a>` : l;
  }).join('<br>') + '</p>');
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#222;max-width:600px">${paras.join('')}</div>`;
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
