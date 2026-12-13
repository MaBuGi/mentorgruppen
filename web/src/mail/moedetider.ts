// Mødetider-mailen til eleverne (Admin → Grupper → "Mødetider-mail"): elevens gruppe, de andre i gruppen, de tre
// mødetider, træningsdagen og hvordan man træner til Regneteknik-testen. Samme mørke stil som optagelsesmailen
// (mail/optagelsesmail.html: Tokyo Night, bgcolor + linear-gradient på alle flader og .gmail-screen/.gmail-diff, så
// Gmail-appen ikke vender farverne om). Mailen bygges her i browseren, vises som forhåndsvisning og lægges i udbakken
// færdig; Apps Script sender den præcis som den er. Et møde uden tid skrives "ikke afgjort endnu".
// VIGTIGT: .gmail-screen/.gmail-diff må aldrig ligge inden i hinanden. Gmail-appen (mørk tilstand) blander så farverne
// to gange, og teksten forsvinder: sådan blev mødetiderne usynlige i den første udsendelse 13/12 2026. Derfor står
// mødetiderne som almindelige afsnit i boksens ene .gmail-screen, ikke i en tabel med egne wrappere.
import { MOEDE_MINUTTER } from '../config';
import { BESTAAET, MAKS } from '../koncepter/test';

export const SLAGS = 'moedetider';
export const EMNE = 'Din gruppe og jeres mødetider';
const URL_ = 'https://mabugi.github.io/mentorgruppen/';
const ASSET_URL = URL_.replace(/\/$/, '');
const DISCORD = 'https://discord.gg/Syduw85Dy';
export const IKKE_AFGJORT = 'ikke afgjort endnu';
// Træningsdagen efter de tre møder (samme for alle grupper): står som 4. punkt under "Jeres møder".
export const TRAENINGSDAG = 'Lørdag 9. januar kl. 9.00–16.00';

export type MailData = {
  navn: string; // elevens fulde navn
  email: string;
  gruppe: string;
  andre: string[]; // de andre i gruppen, "Fornavn E."
  moeder: (string | undefined)[]; // 'YYYY-MM-DDTHH:MM' pr. møde (1., 2., 3.)
  rettelse?: boolean; // eleven har fået en tidligere udgave: emnet får "Rettelse:", og en linje forklarer hvorfor
};
export const RETTELSE = 'I den forrige mail kunne mødetiderne ikke ses på nogle telefoner. Her er de igen, nu også med træningsdagen.';

const UGEDAG = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
const MAANED = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];
const kl = (m: number) => `${Math.floor(m / 60)}.${String(m % 60).padStart(2, '0')}`;
// '2026-12-21T19:00' -> 'Mandag 21. december kl. 19.00–20.30'
export function moedeTekst(t: string | undefined): string {
  if (!t) return IKKE_AFGJORT;
  const d = new Date(t.slice(0, 10) + 'T00:00:00Z');
  const fra = Number(t.slice(11, 13)) * 60 + Number(t.slice(14, 16));
  const u = UGEDAG[d.getUTCDay()];
  return `${u[0].toUpperCase()}${u.slice(1)} ${d.getUTCDate()}. ${MAANED[d.getUTCMonth()]} kl. ${kl(fra)}–${kl(fra + MOEDE_MINUTTER)}`;
}
// 'Asger H., Freja L. og Malthe B.'
const liste = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} og ${xs[xs.length - 1]}`);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const FONT = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
const flade = (c: string) => `background:${c};background-image:linear-gradient(${c},${c});`;
const gm = (indhold: string) => `<div class="gmail-screen"><div class="gmail-diff">${indhold}</div></div>`;
const knap = (href: string, tekst: string, farve: string) => `
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td align="center" bgcolor="${farve}" style="${flade(farve)}border-radius:8px;">
              <a href="${href}" target="_blank" style="display:inline-block;padding:13px 28px;${FONT}font-size:16px;line-height:20px;font-weight:700;color:#16161e;text-decoration:none;border-radius:8px;">${tekst}</a>
            </td>
          </tr></table>`;
// En boks med farvet venstrekant (som "Det første, du skal gøre" i optagelsesmailen).
const boks = (farve: string, overskrift: string, titel: string, krop: string, efter = '') => `
    <tr><td class="px" style="padding:22px 28px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#1f2335" style="${flade('#1f2335')}border:1px solid ${farve};border-left:4px solid ${farve};border-radius:10px;">
        <tr><td style="padding:20px 22px 20px;${FONT}font-size:15px;line-height:24px;color:#ffffff;">
          ${gm(`
            <p style="margin:0 0 4px;font-size:12px;line-height:16px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${farve};">${overskrift}</p>
            <h2 style="margin:0 0 10px;font-size:21px;line-height:28px;font-weight:700;color:#ffffff;">${titel}</h2>
            ${krop}`)}
        </td></tr>${efter}
      </table>
    </td></tr>`;

export function moedeMail(d: MailData): { emne: string; html: string; tekst: string } {
  const fornavn = d.navn.trim().split(/\s+/)[0];
  const tider = [0, 1, 2].map((i) => moedeTekst(d.moeder[i]));
  const foerste = d.moeder[0] ? tider[0].replace(/^./, (c) => c.toLowerCase()) : null;
  const sammen = d.andre.length ? ` sammen med ${liste(d.andre)}` : '';

  const raekker: [string, string, boolean][] = [...tider.map((t, i): [string, string, boolean] => [`${i + 1}. møde`, t, !d.moeder[i]]),
    ['Træningsdag', TRAENINGSDAG, false]];
  // Ét afsnit pr. møde (ingen tabel og ingen ekstra .gmail-screen: se øverst).
  const moedeRaekker = raekker.map(([navn, t, mangler]) => `
            <p style="margin:0 0 10px;color:#ffffff;"><span style="color:#a9b1d6;">${navn}:</span> <b style="color:${mangler ? '#e0af68' : '#ffffff'};">${esc(t)}</b></p>`).join('');
  const emne = (d.rettelse ? 'Rettelse: ' : '') + EMNE;

  const html = `<!DOCTYPE html>
<html lang="da">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${emne}</title>
<style>
  :root { color-scheme: dark; supported-color-schemes: dark; }
  u + .body .gmail-screen { background: #000; mix-blend-mode: screen; }
  u + .body .gmail-diff { background: #000; mix-blend-mode: difference; }
  @media (max-width: 480px) { .px { padding-left: 18px !important; padding-right: 18px !important; } }
</style>
</head>
<body class="body" style="margin:0;padding:0;${flade('#16161e')}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#16161e;">Du er i ${esc(d.gruppe)}.${foerste ? ` Jeres første møde er ${esc(foerste)}.` : ''} Og sådan træner du til Regneteknik-testen.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#16161e" style="${flade('#16161e')}">
<tr><td align="center" style="padding:24px 12px;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#24283b" style="width:100%;max-width:600px;${flade('#24283b')}border:1px solid #414868;border-radius:12px;">

    <tr><td align="center" bgcolor="#16161e" style="${flade('#16161e')}padding:28px 28px 24px;border-radius:12px 12px 0 0;${FONT}">
      <img src="${ASSET_URL}/mail/emblem.png" width="80" height="80" alt="TalentCamp" style="display:block;border:0;width:80px;height:80px;">
      ${gm(`
        <h1 style="margin:12px 0 0;font-size:30px;line-height:36px;font-weight:700;color:#ffffff;">Skriv det i kalenderen!</h1>
        <p style="margin:4px 0 0;font-size:14px;line-height:20px;color:#a9b1d6;">Træn til 2. runde · Mentorgruppen</p>`)}
    </td></tr>

    <tr><td class="px" style="padding:24px 28px 0;${FONT}font-size:15px;line-height:24px;color:#ffffff;">
      ${gm(`
        <p style="margin:0 0 14px;color:#ffffff;">Hej ${esc(fornavn)}</p>${d.rettelse ? `
        <p style="margin:0 0 14px;color:#e0af68;font-weight:700;">${RETTELSE}</p>` : ''}
        <p style="margin:0;color:#ffffff;">Nu er grupperne på plads: du er i <b>${esc(d.gruppe)}</b>${esc(sammen)}${sammen.endsWith('.') ? '' : '.'}</p>`)}
    </td></tr>
${boks('#7aa2f7', 'Jeres møder', `${esc(d.gruppe)}: tre møder og en træningsdag`, `
${moedeRaekker}
            <p style="margin:14px 0 0;color:#ffffff;">De tre møder á 1,5 time foregår online på Mentorgruppens Discord-server. På <b>Min side</b> kan du altid se jeres mødetider og lægge dem i din kalender.${tider.includes(IKKE_AFGJORT) ? ' Når den sidste tid er afgjort, kan du se den dér.' : ''}</p>`, `
        <tr><td style="padding:0 22px 22px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td style="padding:0 10px 0 0;">${knap(`${URL_}#min`, 'Min side', '#7aa2f7')}</td>
            <td>${knap(DISCORD, 'Discord-server', '#bb9af7')}</td>
          </tr></table>
        </td></tr>`)}
${boks('#9ece6a', 'Inden første møde', 'Træn til Regneteknik-testen', `
            <p style="margin:0 0 12px;color:#ffffff;">I 2. runde skal du kunne regne sikkert og hurtigt, så vi starter med regneteknik. På platformen ligger <b>Regneteknik</b> som træets rødder, og <b>Regneteknik-testen</b> sidder på stammen.</p>
            <p style="margin:0 0 6px;color:#ffffff;"><b>Sådan træner du:</b></p>
            <ol style="margin:0 0 12px;padding-left:22px;color:#ffffff;">
              <li style="margin:0 0 6px;">Gå de seks emner igennem: brøker, potenser, ligninger, andengradsligninger, ligningssystemer og kvadratsætninger. Hvert emne har en kort forklaring og opgaver, hvor du får svar med det samme.</li>
              <li style="margin:0 0 6px;">Tag testen, når du føler dig klar: 30 opgaver, fem i hvert emne. Brug ca. en time, med papir og blyant, men uden lommeregner. Du består med ${BESTAAET} af ${MAKS} point.</li>
              <li style="margin:0;">Består du ikke i første forsøg, åbner otte øvesæt. Øv dig på de emner, hvor du fik færrest point, og tag så 2. forsøg.</li>
            </ol>
            <p style="margin:0;color:#ffffff;">Består du, åbner hele træet med det samme. Ellers åbner resten af træet 20. december.</p>`, `
        <tr><td style="padding:0 22px 22px;">${knap(`${URL_}#trae`, 'Til Regneteknik', '#9ece6a')}</td></tr>`)}

    <tr><td class="px" style="padding:22px 28px 0;${FONT}font-size:13px;line-height:20px;color:#a9b1d6;">
      ${gm(`<span style="color:#a9b1d6;">Log ind på platformen med ${esc(d.email)}.</span>`)}
    </td></tr>

    <tr><td class="px" style="padding:20px 28px 0;"><div style="border-top:1px solid #414868;font-size:0;line-height:0;">&nbsp;</div></td></tr>
    <tr><td class="px" style="padding:18px 28px 26px;${FONT}font-size:15px;line-height:24px;color:#ffffff;">
      ${gm(`<span style="color:#ffffff;">Vi glæder os til at se dig.<br><br>Bedste hilsener,<br>Mathias Gilje</span>`)}
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>
`;

  const tekst = `Hej ${fornavn}
${d.rettelse ? `\n${RETTELSE}\n` : ''}
Nu er grupperne på plads: du er i ${d.gruppe}${sammen}${sammen.endsWith(".") ? "" : "."}

JERES MØDER (de tre møder er 1,5 time hver, på Discord)
${tider.map((t, i) => `${i + 1}. møde: ${t}`).join('\n')}
Træningsdag: ${TRAENINGSDAG}

På Min side kan du altid se jeres mødetider og lægge dem i din kalender: ${URL_}#min
Discord-server: ${DISCORD}

INDEN FØRSTE MØDE: TRÆN TIL REGNETEKNIK-TESTEN
I 2. runde skal du kunne regne sikkert og hurtigt, så vi starter med regneteknik. På platformen ligger Regneteknik som træets rødder, og Regneteknik-testen sidder på stammen.

Sådan træner du:
1. Gå de seks emner igennem: brøker, potenser, ligninger, andengradsligninger, ligningssystemer og kvadratsætninger. Hvert emne har en kort forklaring og opgaver, hvor du får svar med det samme.
2. Tag testen, når du føler dig klar: 30 opgaver, fem i hvert emne. Brug ca. en time, med papir og blyant, men uden lommeregner. Du består med ${BESTAAET} af ${MAKS} point.
3. Består du ikke i første forsøg, åbner otte øvesæt. Øv dig på de emner, hvor du fik færrest point, og tag så 2. forsøg.

Består du, åbner hele træet med det samme. Ellers åbner resten af træet 20. december.
${URL_}#trae
(Log ind med ${d.email})

Vi glæder os til at se dig.

Bedste hilsener,
Mathias Gilje`;

  return { emne, html, tekst };
}
