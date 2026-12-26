// Admin → Notifikationer: send en besked til klokken hos grupper eller enkelte elever (ingen mail), og se alt, der er
// sendt (også fra Løs inden og påmindelserne om Regneteknik-testen), og hvem der har set det.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminNotif as Notif, AdminTider, Api, Gruppe, NotifModtager } from './api';
import { lukket } from './AdminLektier';
import { Card, Spinner } from './App';
import { fmtDateTime } from './format';
import { FELTER, KONCEPTER, koncept } from './koncepter/data';
import { iSaetning, testTitel } from './moeder';
import { BeskedLinje } from './Notifikationer';

type Elev = { id: number; navn: string };
type Hold = { id: number; navn: string; elever: Elev[] }; // id 0 = ikke i en gruppe
const SIDER: [string, string][] = [['trae', 'Træet'], ['min', 'Min side'], ['test', 'Regneteknik-testen'], ['tegn', 'Tegnebræt']];
const linkNavn = (l: string) => SIDER.find(([id]) => id === l)?.[1] ?? koncept(l.replace('koncept/', ''))?.navn ?? l;
const elever = (n: number) => `${n} ${n === 1 ? 'elev' : 'elever'}`;

export default function AdminNotif({ api }: { api: Api }) {
  const [hold, setHold] = useState<Hold[] | null>(null);
  const [noter, setNoter] = useState<Notif[]>([]);
  const [fejl, setFejl] = useState<string | null>(null);
  const hentNoter = useCallback(async () => { setNoter(await api.adminNotifikationer()); }, [api]);
  const hent = useCallback(async () => {
    try {
      const [g, e] = await Promise.all([api.adminGrupper(), api.adminTider(), hentNoter()]);
      setHold(lavHold(g, e)); setFejl(null);
    } catch (e) { setFejl((e as Error).message); }
  }, [api, hentNoter]);
  useEffect(() => {
    void hent();
    const t = setInterval(hent, 60_000);
    return () => clearInterval(t);
  }, [hent]);

  if (!hold) return fejl ? <Card className="text-sm text-red-700">{fejl}</Card> : <Spinner />;
  return (
    <div className="space-y-5">
      {fejl && <Card className="text-sm text-red-700">{fejl}</Card>}
      <Send api={api} hold={hold} onSendt={hent} />
      <Oversigt api={api} noter={noter} hent={hent} />
    </div>
  );
}

function lavHold(grupper: Gruppe[], ansoegere: AdminTider): Hold[] {
  const alle = ansoegere.map((a) => ({ id: Number(a.id), navn: a.name })).sort((a, b) => a.navn.localeCompare(b.navn, 'da'));
  const iGruppe = new Set(grupper.flatMap((g) => g.medlemmer));
  return [
    ...grupper.map((g) => ({ id: g.id, navn: g.navn, elever: alle.filter((e) => g.medlemmer.includes(e.id)) })),
    { id: 0, navn: 'Ikke i en gruppe', elever: alle.filter((e) => !iGruppe.has(e.id)) },
  ].filter((h) => h.elever.length);
}

function Send({ api, hold, onSendt }: { api: Api; hold: Hold[]; onSendt: () => Promise<void> }) {
  const [til, setTil] = useState<Set<number>>(new Set());
  const [titel, setTitel] = useState('');
  const [tekst, setTekst] = useState('');
  const [link, setLink] = useState('');
  const [enkelte, setEnkelte] = useState(false);
  const [sender, setSender] = useState(false);
  const [svar, setSvar] = useState<{ ok: boolean; tekst: string } | null>(null);

  const grupper = hold.filter((h) => h.id !== 0);
  const alle = grupper.flatMap((h) => h.elever);
  // Kun dem, der stadig findes (listen hentes igen hvert minut).
  const valgte = hold.flatMap((h) => h.elever).filter((e) => til.has(e.id));
  const skift = (es: Elev[]) => {
    const fjern = es.every((e) => til.has(e.id));
    setTil((s) => { const n = new Set(s); es.forEach((e) => (fjern ? n.delete(e.id) : n.add(e.id))); return n; });
    setSvar(null);
  };
  const besked = { titel: titel.trim(), tekst: tekst.trim() || null, link: link || null };
  const send = async () => {
    setSender(true); setSvar(null);
    try {
      await api.adminBeskedSend(besked, valgte.map((e) => e.id));
      setSvar({ ok: true, tekst: `Sendt til ${elever(valgte.length)}.` });
      setTitel(''); setTekst(''); setLink(''); setTil(new Set()); setEnkelte(false);
      await onSendt();
    } catch (e) { setSvar({ ok: false, tekst: (e as Error).message }); }
    setSender(false);
  };
  const valgtLukket = link.startsWith('koncept/') && KONCEPTER.some((k) => `koncept/${k.id}` === link && lukket(k));

  return (
    <Card className="space-y-4 text-sm">
      <div>
        <h2 className="text-lg font-bold">Send en notifikation</h2>
        <p className="mt-1 text-slate-600">Den dukker op i elevernes klokke på siden. Der sendes ingen mail.</p>
      </div>
      <div className="space-y-2">
        <span className="font-semibold">Til</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {grupper.length > 1 && <Chip navn="Alle grupper" es={alle} til={til} onClick={() => skift(alle)} />}
          {grupper.map((h) => <Chip key={h.id} navn={h.navn} es={h.elever} til={til} onClick={() => skift(h.elever)} />)}
          <button onClick={() => setEnkelte(!enkelte)} aria-expanded={enkelte} className="px-2 py-0.5 font-medium text-tc hover:underline">
            {enkelte ? 'Skjul elever' : 'Vælg enkelte elever'}
          </button>
        </div>
        {enkelte && (
          <div className="grid gap-x-6 gap-y-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-3">
            {hold.map((h) => (
              <fieldset key={h.id}>
                <legend className="font-semibold text-slate-500">{h.navn}</legend>
                {h.elever.map((e) => (
                  <label key={e.id} className="flex cursor-pointer items-center gap-2 py-0.5">
                    <input type="checkbox" checked={til.has(e.id)} onChange={() => skift([e])} />
                    <span className="truncate">{e.navn}</span>
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
        )}
      </div>
      <label className="block">
        <span className="font-semibold">Overskrift</span>
        <input value={titel} onChange={(e) => { setTitel(e.target.value); setSvar(null); }} maxLength={120} placeholder="Fx: Husk mødet i morgen"
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
      </label>
      <label className="block">
        <span className="font-semibold">Tekst (valgfri)</span>
        <textarea value={tekst} onChange={(e) => setTekst(e.target.value)} maxLength={1000} rows={3}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
      </label>
      <label className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">Åbner, når man trykker på den</span>
        <select value={link} onChange={(e) => setLink(e.target.value)} className="max-w-full rounded-lg border border-slate-300 bg-white px-2 py-1">
          <option value="">Ingenting</option>
          {SIDER.map(([id, navn]) => <option key={id} value={id}>{navn}</option>)}
          {FELTER.map((f) => (
            <optgroup key={f.id} label={f.navn}>
              {KONCEPTER.filter((k) => k.felt === f.id).map((k) => <option key={k.id} value={`koncept/${k.id}`}>{k.navn}{lukket(k) ? ' (lukket)' : ''}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      {valgtLukket && <p className="font-semibold text-amber-800">Konceptet er lukket for de fleste elever. Giv det under <a href="#admin/loes-inden" className="underline">Emner til grupper</a> for at åbne det for en gruppe.</p>}
      {besked.titel && (
        <div>
          <p className="mb-1 font-semibold">Sådan ser notifikationen ud</p>
          <div className="max-w-sm rounded-xl border border-slate-200 p-1"><BeskedLinje ny b={besked} at={new Date().toISOString()} /></div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={!besked.titel || !valgte.length || sender} onClick={() => void send()}
          className="rounded-lg bg-tc px-4 py-2 font-semibold text-white hover:bg-tc-dark disabled:opacity-50">
          {sender ? 'Sender …' : valgte.length ? `Send til ${elever(valgte.length)}` : 'Send'}
        </button>
        {svar && <p role="status" className={svar.ok ? 'font-semibold text-emerald-700' : 'text-red-700'}>{svar.tekst}</p>}
      </div>
    </Card>
  );
}

function Chip({ navn, es, til, onClick }: { navn: string; es: Elev[]; til: Set<number>; onClick: () => void }) {
  const n = es.filter((e) => til.has(e.id)).length;
  const on = n === es.length;
  return (
    <button onClick={onClick} aria-pressed={on} title={es.map((e) => e.navn).join(', ')}
      className={'rounded-full border-2 px-2.5 py-0.5 font-medium transition ' + (n ? 'border-tc bg-tc-light' : 'border-slate-200 hover:border-slate-300')}>
      {on && '✓ '}{navn} <span className="text-slate-500">({n && !on ? `${n}/${es.length}` : es.length})</span>
    </button>
  );
}

type Filter = 'alle' | Notif['type'];
const TYPER: [Filter, string][] = [['alle', 'Alle'], ['besked', 'Beskeder'], ['loes', 'Løs inden'], ['test', 'Regneteknik-test']];

function Oversigt({ api, noter, hent }: { api: Api; noter: Notif[]; hent: () => Promise<void> }) {
  const [filter, setFilter] = useState<Filter>('alle');
  const vist = useMemo(() => noter.filter((n) => filter === 'alle' || n.type === filter), [noter, filter]);
  return (
    <Card className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-lg font-bold">Sendt</h2>
        <div className="flex flex-wrap gap-1">
          {TYPER.filter(([t]) => t === 'alle' || noter.some((n) => n.type === t)).map(([t, navn]) => (
            <button key={t} onClick={() => setFilter(t)} aria-pressed={filter === t}
              className={'rounded-md px-2.5 py-1 font-medium ' + (filter === t ? 'bg-tc text-white' : 'text-slate-600 hover:text-tc')}>{navn}</button>
          ))}
        </div>
      </div>
      <p className="text-slate-500">"Set" betyder, at eleven har åbnet klokken, efter notifikationen kom. Notifikationer om feedback sendes automatisk og står ikke her.</p>
      {vist.length ? (
        <ul className="divide-y divide-slate-200">
          {vist.map((n) => <Raekke key={`${n.type}-${n.id}-${n.oprettet}`} api={api} n={n} hent={hent} />)}
        </ul>
      ) : <p className="py-6 text-center text-slate-500">Intet sendt endnu.</p>}
    </Card>
  );
}

function overskrift(n: Notif) {
  if (n.type === 'besked') return n.titel ?? '';
  if (n.type === 'test') return testTitel(n.moede_tid);
  return `Løs inden ${n.moede_tid ? iSaetning(n.moede_tid) : 'næste gang'}`;
}
// 'Gruppe 1, Gruppe 2' eller 'Eva Jensen, Ole Hansen'
function tilTekst(n: Notif) {
  if (n.gruppe) return n.gruppe;
  if (n.modtagere.length <= 3) return n.modtagere.map((m) => m.navn).join(', ');
  return [...new Set(n.modtagere.map((m) => m.gruppe ?? 'uden gruppe'))].join(', ');
}

function Raekke({ api, n, hent }: { api: Api; n: Notif; hent: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [sikker, setSikker] = useState(false);
  const [fejl, setFejl] = useState<string | null>(null);
  const set = n.modtagere.filter((m) => m.set), ikke = n.modtagere.filter((m) => !m.set);
  const total = n.modtagere.length;
  const undertekst = [n.koncepter?.map((id) => koncept(id)?.navn ?? id).join(', '), n.tekst].filter(Boolean).join(' · ');
  const slet = async () => {
    try { await api.adminBeskedSlet(n.id); await hent(); } catch (e) { setFejl((e as Error).message); }
  };
  return (
    <li className="py-1">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-4 rounded-lg p-2 text-left hover:bg-slate-50">
        <span className="min-w-0 flex-1">
          <span className="block break-words font-semibold">{overskrift(n)}{!n.aktiv && <span className="ml-2 font-normal text-slate-500">(afløst)</span>}</span>
          {undertekst && !open && <span className="block truncate text-slate-600">{undertekst}</span>}
          <span className="block text-xs text-slate-500">{tilTekst(n)} · {fmtDateTime(n.oprettet)}</span>
        </span>
        <span className="w-24 shrink-0">
          <span className="block text-right text-xs tabular-nums"><b className="text-sm">{set.length}</b> af {total} har set</span>
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-200">
            <span className="block h-full rounded-full bg-emerald-600" style={{ width: `${total ? (100 * set.length) / total : 0}%` }} />
          </span>
        </span>
      </button>
      {open && (
        <div className="space-y-3 px-2 pb-3 pt-1">
          {n.koncepter && n.koncepter.length > 0 && <p className="font-medium">{n.koncepter.map((id) => koncept(id)?.navn ?? id).join(', ')}</p>}
          {n.tekst && <p className="whitespace-pre-line break-words text-slate-600">{n.tekst}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Navne titel="Har ikke set den" ms={ikke} />
            <Navne titel="Har set den" ms={set} />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            {n.link && <span>Åbner: {linkNavn(n.link)}</span>}
            {n.afsender && <span>Sendt af {n.afsender}</span>}
            {n.type === 'loes' && n.aktiv && <a href="#admin/loes-inden" className="text-tc hover:underline">Ret under Emner til grupper</a>}
            {n.type === 'besked' && (sikker ? (
              <span className="ml-auto text-sm">
                Fjern den fra elevernes klokke?{' '}
                <button onClick={() => setSikker(false)} className="rounded px-2 py-0.5 font-semibold ring-1 ring-slate-300">Nej</button>{' '}
                <button onClick={() => void slet()} className="rounded px-2 py-0.5 font-semibold text-rose-700 hover:underline">Træk tilbage</button>
              </span>
            ) : <button onClick={() => setSikker(true)} className="ml-auto text-sm hover:underline">Træk tilbage</button>)}
          </div>
          {fejl && <p className="text-red-700">{fejl}</p>}
        </div>
      )}
    </li>
  );
}

function Navne({ titel, ms }: { titel: string; ms: NotifModtager[] }) {
  return (
    <div>
      <p className="font-semibold">{titel} ({ms.length})</p>
      {ms.map((m) => (
        <p key={m.id} className="text-slate-600">{m.navn}{m.gruppe && <span className="text-slate-500"> · {m.gruppe}</span>}{!m.konto && <span className="text-amber-800"> · ingen konto endnu</span>}</p>
      ))}
    </div>
  );
}
