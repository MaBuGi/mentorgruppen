// Admin → Emner til grupper: vælg, hvad hver gruppe skal arbejde med i træet til næste gang. Koncepterne lyser i gruppens træ, og
// eleverne får en notifikation i klokken (ingen mail).
import { useCallback, useEffect, useState } from 'react';
import type { Api, Gruppe, Lektie } from './api';
import { Card, Spinner } from './App';
import { fmtDateTime } from './format';
import { FELTER, IKKE_TJEKKET, KONCEPTER, SKJULTE_GRENE, SKJULTE_KONCEPTER, feltFarve, koncept, type Koncept } from './koncepter/data';
import { LektieLinje } from './Notifikationer';
import { lektieTitel, moedeTid, startMs } from './moeder';

type Nr = '1' | '2' | '3';
const NR: Nr[] = ['1', '2', '3'];
// Lukket for eleverne til daglig (gråt eller på en skjult gren); som lektie åbnes det kun for gruppen.
export const lukket = (k: Koncept) => IKKE_TJEKKET.has(k.id) || SKJULTE_KONCEPTER.has(k.id) || SKJULTE_GRENE.felter.includes(k.felt);
const naesteMoede = (g: Gruppe): Nr | null =>
  NR.filter((nr) => g.moeder[nr] && startMs(g.moeder[nr]!) > Date.now()).sort((a, b) => g.moeder[a]!.localeCompare(g.moeder[b]!))[0] ?? null;

export default function AdminLektier({ api }: { api: Api }) {
  const [grupper, setGrupper] = useState<Gruppe[] | null>(null);
  const [lektier, setLektier] = useState<Lektie[]>([]);
  const [navne, setNavne] = useState<Record<number, string>>({});
  const [fejl, setFejl] = useState<string | null>(null);
  const hent = useCallback(async () => {
    try {
      const [g, l, e] = await Promise.all([api.adminGrupper(), api.adminLektier(), api.adminTider()]);
      setGrupper(g); setLektier(l); setNavne(Object.fromEntries(e.map((x) => [x.id, x.name]))); setFejl(null);
    } catch (e) { setFejl((e as Error).message); }
  }, [api]);
  useEffect(() => { void hent(); }, [hent]);

  if (fejl && !grupper) return <Card className="text-sm text-red-700">{fejl}</Card>;
  if (!grupper) return <Spinner />;
  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-lg font-bold">Emner til grupper</h2>
        <p className="mt-1 text-sm text-slate-600">
          Vælg, hvilke koncepter hver gruppe skal arbejde med til næste gang. De lyser i gruppens træ, og eleverne får en notifikation på siden (ingen mail).
        </p>
        {fejl && <p className="mt-2 text-sm text-red-700">{fejl}</p>}
      </Card>
      {grupper.map((g) => (
        <GruppeLektie key={g.id} api={api} g={g} l={lektier.find((x) => x.gruppe_id === g.id) ?? null} hent={hent}
          navne={g.medlemmer.map((m) => navne[m]?.split(' ')[0]).filter(Boolean).join(', ')} />
      ))}
      {!grupper.length && <p className="text-center text-sm text-slate-500">Ingen grupper endnu. Lav dem under <a href="#admin/grupper" className="underline">Grupper</a>.</p>}
    </div>
  );
}

function GruppeLektie({ api, g, l, navne, hent }: { api: Api; g: Gruppe; l: Lektie | null; navne: string; hent: () => Promise<void> }) {
  const [ret, setRet] = useState(false);
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="font-bold">{g.navn}</h3>
        <span className="text-sm text-slate-500">{navne || 'Ingen elever'}</span>
        {!ret && (
          <button onClick={() => setRet(true)} className={'ml-auto rounded-lg px-3 py-1.5 text-sm font-semibold ' + (l ? 'ring-1 ring-slate-300 hover:bg-slate-50' : 'bg-tc text-white hover:bg-tc-dark')}>
            {l ? 'Ret eller giv nye' : 'Vælg koncepter'}
          </button>
        )}
      </div>
      {ret ? <Editor api={api} g={g} l={l} onFaerdig={async () => { await hent(); setRet(false); }} onLuk={() => setRet(false)} />
        : l ? (
          <div className="space-y-2 text-sm">
            <p className="font-semibold">{lektieTitel(l.moede ? g.moeder[l.moede] ?? null : null)}</p>
            <div className="flex flex-wrap gap-2">{l.koncepter.map((id) => <Maerke key={id} id={id} />)}</div>
            {l.besked && <p className="whitespace-pre-line break-words text-slate-600">{l.besked}</p>}
            <p className="text-xs text-slate-500">Givet {fmtDateTime(l.oprettet)}{l.rettet && ` · rettet ${fmtDateTime(l.rettet)}`}</p>
          </div>
        ) : <p className="text-sm text-slate-500">Intet valgt endnu.</p>}
    </Card>
  );
}

function Maerke({ id }: { id: string }) {
  const k = koncept(id);
  const farve = k ? feltFarve(k.felt) : 'var(--color-slate-300)';
  return <span className="rounded-full border-2 px-3 py-0.5 font-semibold" style={{ borderColor: farve, background: `color-mix(in srgb, ${farve} 16%, transparent)` }}>{k?.navn ?? id}</span>;
}

function Editor({ api, g, l, onFaerdig, onLuk }: { api: Api; g: Gruppe; l: Lektie | null; onFaerdig: () => Promise<void>; onLuk: () => void }) {
  const [valgt, setValgt] = useState<string[]>(l?.koncepter ?? []);
  const [besked, setBesked] = useState(l?.besked ?? '');
  // Er de nuværende lektiers møde overstået, foreslås det næste.
  const [moede, setMoede] = useState<Nr | null>(() => {
    const t = l?.moede && g.moeder[l.moede];
    return t && startMs(t) > Date.now() ? l!.moede : naesteMoede(g);
  });
  const [gemmer, setGemmer] = useState(false);
  const [fjerner, setFjerner] = useState(false);
  const [fejl, setFejl] = useState<string | null>(null);
  const skift = (id: string) => setValgt((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
  const run = async (f: () => Promise<void>) => {
    setGemmer(true); setFejl(null);
    try { await f(); await onFaerdig(); } catch (e) { setFejl((e as Error).message); setGemmer(false); }
  };
  const gem = (giv: boolean) => run(() => api.adminLektieGem({ gruppe_id: g.id, koncepter: valgt, besked: besked.trim() || null, moede }, giv));
  const tom = !valgt.length && !besked.trim();
  const aabnes = valgt.map(koncept).filter((k): k is Koncept => !!k && lukket(k));

  return (
    <div className="space-y-4 border-t border-slate-200 pt-3 text-sm">
      <div className="space-y-2">
        {FELTER.map((f) => (
          <div key={f.id} className="flex flex-wrap items-center gap-1.5">
            <span className="w-28 shrink-0 font-semibold" style={{ color: feltFarve(f.id) }}>{f.navn}</span>
            {KONCEPTER.filter((k) => k.felt === f.id).map((k) => {
              const on = valgt.includes(k.id);
              return (
                <button key={k.id} onClick={() => skift(k.id)} aria-pressed={on} title={lukket(k) ? 'Lukket for eleverne – åbnes for denne gruppe' : undefined}
                  className={'rounded-full border-2 px-2.5 py-0.5 font-medium transition ' + (on ? '' : 'border-slate-200 hover:border-slate-300 ') + (lukket(k) && !on ? 'border-dashed opacity-70' : '')}
                  style={on ? { borderColor: feltFarve(f.id), background: `color-mix(in srgb, ${feltFarve(f.id)} 22%, transparent)` } : undefined}>
                  {on && '✓ '}{k.navn}
                </button>
              );
            })}
          </div>
        ))}
        <p className="text-xs text-slate-500">Stiplet = lukket for eleverne.</p>
        {aabnes.length > 0 && <p className="font-semibold text-amber-800">{aabnes.map((k) => k.navn).join(', ')}: lukket for eleverne – åbnes for denne gruppe.</p>}
      </div>
      <label className="block">
        <span className="font-semibold">Besked (valgfri)</span>
        <textarea value={besked} onChange={(e) => setBesked(e.target.value)} maxLength={1000} rows={2} placeholder="Fx: Lav opgave 1–5, og send mindst ét bevis ind."
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
      </label>
      <label className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">Løs inden</span>
        <select value={moede ?? ''} onChange={(e) => setMoede((e.target.value || null) as Nr | null)} className="rounded-lg border border-slate-300 bg-white px-2 py-1">
          {NR.filter((nr) => g.moeder[nr]).map((nr) => <option key={nr} value={nr}>{nr}. møde: {moedeTid(g.moeder[nr]!)}</option>)}
          <option value="">Næste gang (uden dato)</option>
        </select>
      </label>
      {!tom && (
        <div>
          <p className="mb-1 font-semibold">Sådan ser notifikationen ud</p>
          <div className="max-w-sm rounded-xl border border-slate-200 p-1">
            <LektieLinje ny l={{ koncepter: valgt, besked: besked.trim() || null, aktiv: true, oprettet: new Date().toISOString(), moede_tid: moede ? g.moeder[moede] ?? null : null }} />
          </div>
        </div>
      )}
      {fejl && <p className="text-red-700">{fejl}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={tom || gemmer} onClick={() => void gem(true)} className="rounded-lg bg-tc px-4 py-2 font-semibold text-white hover:bg-tc-dark disabled:opacity-50">Gem og giv besked</button>
        {l && <button disabled={tom || gemmer} onClick={() => void gem(false)} className="rounded-lg px-3 py-2 font-semibold ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-50">Gem uden ny besked</button>}
        <button disabled={gemmer} onClick={onLuk} className="rounded-lg px-3 py-2 font-semibold hover:bg-slate-50">Annullér</button>
        {l && (fjerner ? (
          <span className="ml-auto">
            Fjern det, gruppen skal løse?{' '}
            <button onClick={() => setFjerner(false)} className="rounded px-2 py-0.5 font-semibold ring-1 ring-slate-300">Nej</button>{' '}
            <button disabled={gemmer} onClick={() => void run(() => api.adminLektieFjern(g.id))} className="rounded px-2 py-0.5 font-semibold text-rose-700 hover:underline">Fjern</button>
          </span>
        ) : <button onClick={() => setFjerner(true)} className="ml-auto text-slate-500 hover:underline">Fjern</button>)}
      </div>
    </div>
  );
}
