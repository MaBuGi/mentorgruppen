import { useCallback, useEffect, useState } from 'react';
import type { Api, KVideoKommentar } from '../api';
import UserText from '../UserText';
import { fmtDate, fmtDateTime } from '../format';

// Kommentarer til en video. Anonymt (standard): kun mentorerne ser dem, og databasen gemmer ikke, hvem der skrev.
// Med navn: alle, der kan se videoen, kan læse dem.
export default function Kommentarer({ api, video, staff, kunLaes }: { api: Api; video: number; staff: boolean; kunLaes?: boolean }) {
  const [liste, setListe] = useState<KVideoKommentar[] | null>(null);
  const [tekst, setTekst] = useState('');
  const [anonym, setAnonym] = useState(true);
  const [sender, setSender] = useState(false);
  const [sendt, setSendt] = useState<string | null>(null);
  const [fejl, setFejl] = useState<string | null>(null);
  const [slet, setSlet] = useState<string | null>(null);
  const hent = useCallback(() => api.kVideoKommentarer(video).then((l) => { setListe(l); }).catch((e) => setFejl((e as Error).message)), [api, video]);
  useEffect(() => { void hent(); }, [hent]);

  const send = async () => {
    setSender(true); setFejl(null); setSendt(null);
    try {
      await api.kVideoKommenter(video, tekst, anonym);
      setTekst('');
      setSendt(anonym ? 'Tak! Mentorerne kan nu læse den, uden at se hvem der skrev.' : 'Tak for din kommentar!');
      await hent();
    } catch (e) { setFejl((e as Error).message); } finally { setSender(false); }
  };
  const fjern = async (id: string) => {
    setSlet(null);
    try { await api.kVideoKommentarSlet(id); await hent(); } catch (e) { setFejl((e as Error).message); }
  };
  const valg = (v: boolean, navn: string) => (
    <button type="button" role="radio" aria-checked={anonym === v} onClick={() => setAnonym(v)}
      className={'rounded-md px-3 py-1.5 text-sm font-semibold transition ' + (anonym === v ? 'bg-tc text-white' : 'text-slate-600 hover:text-tc')}>{navn}</button>
  );

  return (
    <section aria-label="Kommentarer">
      {!kunLaes && (
        <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <textarea value={tekst} onChange={(e) => { setTekst(e.target.value); setSendt(null); }} rows={3} maxLength={2000} aria-label="Hvad kan gøres bedre i den her video?"
            placeholder="Hvad kan gøres bedre i den her video?"
            className="skygge-tekst w-full resize-y rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-tc" />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <div role="radiogroup" aria-label="Hvem kan se kommentaren?" className="inline-flex rounded-lg bg-slate-50 p-1 ring-1 ring-slate-200">
              {valg(true, 'Anonymt')}{valg(false, 'Med navn')}
            </div>
            <span className="order-last w-full text-xs text-slate-500 sm:order-none sm:w-auto sm:min-w-0 sm:flex-1">
              {anonym ? 'Kun mentorerne kan læse den. Dit navn gemmes ikke.' : 'Alle på siden kan læse den sammen med dit navn.'}
            </span>
            <button disabled={sender || !tekst.trim()} className="ml-auto rounded-lg bg-tc px-4 py-2 text-sm font-bold text-white transition hover:bg-tc-dark disabled:opacity-40">{sender ? 'Sender …' : 'Send'}</button>
          </div>
          <div aria-live="polite">
            {sendt && <p className="pop-ind mt-3 text-sm font-semibold text-emerald-700">{sendt}</p>}
            {fejl && <p className="mt-3 text-sm text-red-700">{fejl}</p>}
          </div>
        </form>
      )}
      {kunLaes && fejl && <p className="text-sm text-red-700">{fejl}</p>}
      {kunLaes && liste?.length === 0 && <p className="text-sm text-slate-500">Ingen kommentarer endnu.</p>}
      <ul className={'space-y-3 ' + (kunLaes ? '' : 'mt-4')}>
        {liste?.map((c, i) => (
          <li key={c.id} className="pop-ind rounded-xl border border-slate-200 bg-white p-3" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
            <div className="mb-1 flex items-center gap-2 text-xs">
              <span className="text-sm font-semibold">{c.anonym ? 'Anonym' : c.navn ?? 'Uden navn'}</span>
              {c.anonym && <span className="rounded-full bg-violet-100 px-2 py-0.5 font-semibold text-violet-800">Kun for mentorer</span>}
              <span className="text-slate-500">{c.anonym ? fmtDate(c.oprettet) : fmtDateTime(c.oprettet)}</span>
              {(c.min || staff) && (slet === c.id
                ? <span className="ml-auto flex gap-3"><button className="font-semibold text-red-700" onClick={() => void fjern(c.id)}>Ja, slet</button><button onClick={() => setSlet(null)}>Behold</button></span>
                : <button className="ml-auto text-slate-500 underline" onClick={() => setSlet(c.id)}>Slet</button>)}
            </div>
            <UserText text={c.tekst} className="text-sm" />
          </li>
        ))}
      </ul>
    </section>
  );
}
