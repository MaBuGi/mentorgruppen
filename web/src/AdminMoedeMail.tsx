// Admin → Grupper → "Mødetider-mail": én personlig mail pr. elev i en gruppe (gruppen, de andre i gruppen, de tre
// mødetider og træning til Regneteknik-testen; se mail/moedetider.ts). Vælg en elev for at se præcis den mail, eleven
// får (HTML eller tekst). "Send" lægger de færdige mails i udbakken; Apps Script sender dem fra mentorens Gmail inden
// for et minut, med kopi til forælderen, hvis det er slået til. Status (i kø/sendt/fejl) opdateres løbende.
// "Send til <elev>" (over forhåndsvisningen) sender mailen igen til kun den valgte elev (og forælderen, hvis kopi er slået til).
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminTider, Api, Application, Gruppe, UdbakkeMail, UdbakkeStatus } from './api';
import { Spinner } from './App';
import { IKKE_AFGJORT, RETTELSE, SLAGS, moedeMail, type MailData } from './mail/moedetider';

type Elev = AdminTider[number];
type Modtager = { e: Elev; g: Gruppe; data: MailData };

// 'Freja Lund Hansen' -> 'Freja H.' (som på Min side)
const kortNavn = (n: string) => {
  const d = n.trim().split(/\s+/);
  return d.length > 1 ? `${d[0]} ${d[d.length - 1][0]}.` : d[0];
};
const tid = (s: string) => new Date(s).toLocaleString('da-DK', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function AdminMoedeMail({ api, grupper, elever, onLuk }: { api: Api; grupper: Gruppe[]; elever: AdminTider; onLuk: () => void }) {
  const [apps, setApps] = useState<Application[] | null>(null);
  const [status, setStatus] = useState<UdbakkeStatus[]>([]);
  const [fejl, setFejl] = useState<string | null>(null);
  const [valgt, setValgt] = useState<number | null>(null);
  const [visning, setVisning] = useState<'html' | 'tekst'>('html');
  const [kopi, setKopi] = useState(true);
  // Rettelse: elever, der allerede har fået mailen, får "Rettelse:" i emnet og en linje om hvorfor.
  const [rettelse, setRettelse] = useState(true);
  const [bekraeft, setBekraeft] = useState<'alle' | 'igen' | null>(null);
  // Send til én elev: id'et på eleven, der venter på "Ja, send".
  const [bekraeftEn, setBekraeftEn] = useState<number | null>(null);
  const [travl, setTravl] = useState(false);
  const [besked, setBesked] = useState<string | null>(null);

  const hentStatus = useCallback(() => api.adminUdbakke(SLAGS).then(setStatus).catch((e) => setFejl((e as Error).message)), [api]);
  useEffect(() => {
    api.adminApply().then((a) => setApps(a.applications)).catch((e) => setFejl((e as Error).message));
    void hentStatus();
  }, [api, hentStatus]);
  // Mens noget står i kø, tjekkes status hvert 5. sekund.
  const iKoe = status.some((s) => !s.sendt_at && !s.fejl);
  useEffect(() => {
    if (!iKoe) return;
    const t = setInterval(hentStatus, 5000);
    return () => clearInterval(t);
  }, [iKoe, hentStatus]);

  const byId = useMemo(() => new Map(elever.map((e) => [e.id, e])), [elever]);
  const modtagere: Modtager[] = useMemo(() => grupper.flatMap((g) => g.medlemmer.map((id) => byId.get(id)).filter((e): e is Elev => !!e)
    .sort((a, b) => a.name.localeCompare(b.name, 'da'))
    .map((e) => ({
      e, g,
      data: {
        navn: e.name, email: e.email, gruppe: g.navn,
        andre: g.medlemmer.filter((m) => m !== e.id).map((m) => byId.get(m)).filter((x): x is Elev => !!x).map((x) => kortNavn(x.name)).sort((a, b) => a.localeCompare(b, 'da')),
        moeder: [g.moeder['1'], g.moeder['2'], g.moeder['3']],
        rettelse: rettelse && status.some((s) => s.application_id === e.id && s.sendt_at),
      },
    }))), [grupper, byId, rettelse, status]);

  if (fejl && !apps) return <p className="text-sm text-red-700">{fejl}</p>;
  if (!apps) return <Spinner />;

  const app = new Map(apps.map((a) => [a.id, a]));
  const st = new Map(status.filter((s) => s.application_id !== null).map((s) => [s.application_id!, s]));
  const test = status.filter((s) => s.application_id === null).at(-1);
  const vist = modtagere.find((m) => m.e.id === valgt) ?? modtagere[0];
  const mail = vist ? moedeMail(vist.data) : null;
  const foraelder = vist ? app.get(vist.e.id)?.parent_email || null : null;
  const enTil = vist ? vist.e.name.split(' ')[0] + (kopi && foraelder ? ' og forælderen' : '') : '';
  const iKoeVist = !!vist && (() => { const s = st.get(vist.e.id); return !!s && !s.sendt_at && !s.fejl; })();
  const mangler = modtagere.filter((m) => { const s = st.get(m.e.id); return !s || s.fejl; });
  const ikkeIGruppe = elever.filter((e) => !grupper.some((g) => g.medlemmer.includes(e.id)));
  const uden12 = grupper.filter((g) => g.medlemmer.length && (!g.moeder['1'] || !g.moeder['2']));
  const uden3 = grupper.filter((g) => g.medlemmer.length && !g.moeder['3']);

  const send = async (hvem: Modtager[] | 'test') => {
    setTravl(true); setFejl(null); setBesked(null); setBekraeft(null); setBekraeftEn(null);
    try {
      const mails: UdbakkeMail[] = hvem === 'test'
        ? [{ application_id: null, ...moedeMail(vist!.data) }]
        : hvem.map((m) => ({ application_id: m.e.id, ...moedeMail(m.data) }));
      const n = await api.adminUdbakkeSend(SLAGS, mails, kopi);
      setBesked(hvem === 'test' ? 'Testmailen (med ' + vist!.e.name.split(' ')[0] + 's indhold) er sendt til dig.'
        : hvem.length === 1 ? `Mailen til ${hvem[0].e.name}${kopi && app.get(hvem[0].e.id)?.parent_email ? ' og forælderen' : ''} er lagt i udbakken og sendes inden for et minut.`
        : `${n} ${n === 1 ? 'mail' : 'mails'} er lagt i udbakken og sendes inden for et minut.`);
      await hentStatus();
    } catch (e) {
      setFejl((e as Error).message);
    } finally {
      setTravl(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold">Mødetider-mail</h3>
          <p className="text-sm text-slate-500">
            Én mail til hver elev i en gruppe: gruppen, de andre i gruppen, de tre mødetider, træningsdagen (lørdag 9. januar) og hvordan man træner til
            Regneteknik-testen. Et møde uden tid står som "{IKKE_AFGJORT}". Mailen bygges af tiderne, som de står lige nu.
          </p>
        </div>
        <button onClick={onLuk} className="rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ring-slate-300 hover:bg-slate-50">Luk</button>
      </div>

      {uden12.length > 0 && <p className="text-sm font-semibold text-amber-500">⚠ {uden12.map((g) => g.navn).join(', ')} mangler 1. eller 2. møde.</p>}
      {uden3.length > 0 && <p className="text-sm text-slate-500">3. møde er ikke valgt for {uden3.map((g) => g.navn).join(', ')}: der står "{IKKE_AFGJORT}".</p>}
      {ikkeIGruppe.length > 0 && <p className="text-sm text-slate-500">Ikke i en gruppe (får ingen mail): {ikkeIGruppe.map((e) => e.name).join(', ')}.</p>}

      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        {/* Modtagerne, gruppe for gruppe */}
        <div className="space-y-3">
          {grupper.filter((g) => g.medlemmer.length).map((g) => (
            <div key={g.id}>
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">{g.navn}</p>
              <ul className="space-y-1">
                {modtagere.filter((m) => m.g.id === g.id).map((m) => {
                  const s = st.get(m.e.id);
                  return (
                    <li key={m.e.id}>
                      <button onClick={() => { setValgt(m.e.id); setBekraeftEn(null); }}
                        className={'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ring-1 '
                          + (vist?.e.id === m.e.id ? 'bg-tc-light ring-2 ring-tc' : 'ring-slate-200 hover:bg-slate-50')}>
                        <span className="min-w-0 flex-1 truncate font-semibold">{m.e.name}</span>
                        <Status s={s} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {modtagere.length === 0 && <p className="text-sm text-slate-500">Ingen elever i grupper endnu.</p>}
        </div>

        {/* Forhåndsvisning */}
        {vist && mail && (
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <span><span className="text-slate-500">Til:</span> {vist.e.email}</span>
              {kopi && <span><span className="text-slate-500">Kopi:</span> {foraelder ?? '—'}</span>}
              <span><span className="text-slate-500">Emne:</span> {mail.emne}</span>
              <span className="ml-auto inline-flex rounded-md bg-white p-0.5 ring-1 ring-slate-200">
                {(['html', 'tekst'] as const).map((v) => (
                  <button key={v} onClick={() => setVisning(v)} className={'rounded px-2 py-0.5 text-xs font-semibold ' + (visning === v ? 'bg-tc text-white' : 'text-slate-600')}>
                    {v === 'html' ? 'Mail' : 'Tekstudgave'}
                  </button>
                ))}
              </span>
            </div>
            {/* Send kun til den valgte elev (og forælderen) */}
            <div className="flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1 ring-slate-200">
              <span className="min-w-0 flex-1 text-slate-500">
                Status for {vist.e.name.split(' ')[0]}: <Status s={st.get(vist.e.id)} />
              </span>
              {bekraeftEn === vist.e.id ? (
                <>
                  <span className="font-semibold">Send mailen til {enTil}?</span>
                  <button onClick={() => setBekraeftEn(null)} className="rounded-lg bg-tc px-3 py-1.5 text-sm font-bold text-white">Nej, vent</button>
                  <button disabled={travl} onClick={() => void send([vist])}
                    className="rounded-lg px-3 py-1.5 text-sm font-semibold text-rose-400 ring-1 ring-rose-400/60 hover:bg-rose-500/10">Ja, send</button>
                </>
              ) : (
                <button disabled={travl || iKoeVist} onClick={() => { setBekraeft(null); setBekraeftEn(vist.e.id); }}
                  className="rounded-lg bg-tc px-3 py-1.5 text-sm font-bold text-white hover:bg-tc-dark disabled:opacity-60">
                  ✉ {st.get(vist.e.id)?.sendt_at ? 'Send igen til' : 'Send til'} {enTil}
                </button>
              )}
            </div>
            {visning === 'html'
              ? <iframe title="Forhåndsvisning af mailen" srcDoc={mail.html} sandbox="allow-popups allow-popups-to-escape-sandbox" className="h-[80vh] w-full rounded-lg border border-slate-200 bg-[#16161e]" />
              : <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm">{mail.tekst}</pre>}
          </div>
        )}
      </div>

      {/* Send */}
      <div className="sticky bottom-0 space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={kopi} onChange={(e) => setKopi(e.target.checked)} /> Kopi til forælderen</label>
          {status.some((x) => x.application_id !== null && x.sendt_at) && (
            <label className="flex items-center gap-2 text-sm" title={RETTELSE}>
              <input type="checkbox" checked={rettelse} onChange={(e) => setRettelse(e.target.checked)} /> Markér som rettelse til dem, der har fået den før
            </label>
          )}
          <button disabled={travl || !vist} onClick={() => void send('test')} className="rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-60">
            Send testmail til mig
          </button>
          {test && <span className="text-xs text-slate-500">Test: <Status s={test} /></span>}
          <span className="ml-auto flex flex-wrap items-center gap-2">
            {bekraeft ? (
              <>
                <span className="text-sm font-semibold">
                  Send {bekraeft === 'alle' ? mangler.length : modtagere.length} mails{kopi ? ' (med kopi til forældrene)' : ''}?
                </span>
                <button onClick={() => setBekraeft(null)} className="rounded-lg bg-tc px-3 py-1.5 text-sm font-bold text-white">Nej, vent</button>
                <button disabled={travl} onClick={() => void send(bekraeft === 'alle' ? mangler : modtagere)}
                  className="rounded-lg px-3 py-1.5 text-sm font-semibold text-rose-400 ring-1 ring-rose-400/60 hover:bg-rose-500/10">Ja, send</button>
              </>
            ) : mangler.length > 0 ? (
              <button disabled={travl} onClick={() => { setBekraeftEn(null); setBekraeft('alle'); }} className="rounded-lg bg-tc px-4 py-2 text-sm font-bold text-white hover:bg-tc-dark disabled:opacity-60">
                Send til {mangler.length === modtagere.length ? 'alle' : 'resten,'} {mangler.length} {mangler.length === 1 ? 'elev' : 'elever'}
              </button>
            ) : iKoe ? (
              <span className="text-sm font-semibold text-amber-500">Sender … ({status.filter((x) => !x.sendt_at && !x.fejl).length} i kø)</span>
            ) : modtagere.length > 0 && (
              <>
                <span className="text-sm text-emerald-600">✓ Alle har fået mailen</span>
                <button disabled={travl} onClick={() => { setBekraeftEn(null); setBekraeft('igen'); }} className="rounded-lg bg-tc px-4 py-2 text-sm font-bold text-white hover:bg-tc-dark disabled:opacity-60">
                  Send igen til alle {modtagere.length} elever
                </button>
              </>
            )}
          </span>
        </div>
        {besked && <p className="text-sm text-emerald-600">{besked}</p>}
        {fejl && <p className="text-sm text-red-700">{fejl}</p>}
      </div>
    </div>
  );
}

function Status({ s }: { s: UdbakkeStatus | undefined }) {
  if (!s) return <span className="shrink-0 text-xs text-slate-500">ikke sendt</span>;
  if (s.fejl) return <span className="shrink-0 text-xs font-semibold text-rose-400" title={s.fejl}>fejl</span>;
  if (!s.sendt_at) return <span className="shrink-0 text-xs font-semibold text-amber-500">i kø …</span>;
  return <span className="shrink-0 text-xs text-emerald-600" title={`Sendt ${tid(s.sendt_at)}`}>✓ sendt {tid(s.sendt_at)}</span>;
}
