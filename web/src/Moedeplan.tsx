// Min side for mentorer: alle gruppers mødetider i tidsrækkefølge, dag for dag, med gruppens elever og hvem der
// ikke kan på den valgte tid. Grupper, der mangler en mødetid, står nederst. Kalenderfil med alle møderne.
// Mentoren er med til alle møder: et møde, der overlapper et andet gruppemøde, eller hvor mentoren selv har markeret sig
// optaget (Mine tider), får en advarsel, og antallet står øverst. På Mine tider gives mentorens tider (`mine`) direkte,
// så advarslerne følger med, mens man retter.
import { useEffect, useState } from 'react';
import type { AdminTider, Api, Dage, Gruppe } from './api';
import { Card, Spinner } from './App';
import { MOEDER, MOEDE_MINUTTER } from './config';
import { dagNavn } from './Tider';
import { optaget } from './AdminTider';
import { downloadIcs, gruppeMoeder, harKonflikt, klTekst, konflikt, konfliktTekst, naeste, slutMs, startMin, type Konflikt } from './moeder';

type Elev = AdminTider[number];
type Moede = { t: string; nr: string; g: Gruppe; medl: Elev[]; kanIkke: Elev[]; mentor: Konflikt };

export default function Moedeplan({ api, mine }: { api: Api; mine?: Dage }) {
  const [data, setData] = useState<{ elever: AdminTider; grupper: Gruppe[]; mine: Dage | null } | null>(null);
  const [fejl, setFejl] = useState<string | null>(null);
  const [gamle, setGamle] = useState(false);
  useEffect(() => {
    Promise.all([api.adminTider(), api.adminGrupper(), api.mineTider().then((m) => m.dage).catch(() => null)])
      .then(([elever, grupper, mine]) => setData({ elever, grupper, mine }))
      .catch((e) => setFejl((e as Error).message));
  }, [api]);

  if (fejl) return <Card className="text-sm text-red-700">Mødeplan: {fejl}</Card>;
  if (!data) return <Card><Spinner /></Card>;

  const byId = new Map(data.elever.map((e) => [e.id, e]));
  const alle = gruppeMoeder(data.grupper);
  const mineDage = mine ?? data.mine;
  const moeder: Moede[] = [];
  const mangler: { g: Gruppe; navn: string }[] = [];
  for (const g of data.grupper) {
    const medl = g.medlemmer.map((m) => byId.get(m)).filter((e): e is Elev => !!e);
    for (const m of MOEDER) {
      const t = g.moeder[m.nr];
      if (!t) { if (medl.length) mangler.push({ g, navn: m.navn }); continue; }
      const fra = startMin(t), dag = t.slice(0, 10);
      const kanIkke = medl.filter((e) => optaget(e.dage, dag).some((x) => x.fra < fra + MOEDE_MINUTTER && x.til > fra));
      moeder.push({ t, nr: m.nr, g, medl, kanIkke, mentor: konflikt(t, alle, mineDage, { g: g.id, nr: m.nr }) });
    }
  }
  moeder.sort((a, b) => a.t.localeCompare(b.t) || a.g.navn.localeCompare(b.g.navn, 'da'));
  const nu = Date.now();
  const forbi = moeder.filter((m) => slutMs(m.t) < nu);
  const vist = gamle ? moeder : moeder.filter((m) => slutMs(m.t) >= nu);
  const naesteT = naeste(moeder.map((m) => m.t), nu);
  const dage = [...new Set(vist.map((m) => m.t.slice(0, 10)))];
  const konflikter = moeder.filter((m) => slutMs(m.t) >= nu && harKonflikt(m.mentor));

  return (
    <Card className="space-y-4 border-l-4 border-l-tc">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-tc">Mødeplan</p>
          <h2 className="text-xl font-bold">Hvornår mødes grupperne?</h2>
          <p className="text-sm text-slate-500">Alle gruppers møder (1,5 time på Discord). Tiderne vælges under Admin → Grupper.</p>
        </div>
        {moeder.length > 0 && (
          <button onClick={() => downloadIcs('mentorgruppen-alle-moeder.ics', moeder.map((m) => ({
            t: m.t, titel: `${m.g.navn}: ${Number(m.nr)}. møde`, tekst: m.medl.map((e) => e.name).join(', '),
          })))} className="rounded-lg px-3 py-1 text-sm font-semibold ring-1 ring-slate-300 hover:bg-slate-50">Tilføj alle til kalender</button>
        )}
      </div>

      {konflikter.length > 0 && (
        <div className="rounded-lg bg-amber-400/10 p-3 text-sm ring-1 ring-amber-400/60">
          <p className="font-semibold text-amber-500">
            ⚠ Du kan ikke være med til {konflikter.length === 1 ? 'ét møde' : `${konflikter.length} møder`}
          </p>
          <p className="mt-0.5 text-slate-600">
            Møderne overlapper hinanden, eller du har markeret dig optaget. Ret mødetiden under{' '}
            <a href="#admin/grupper" className="font-semibold underline">Admin → Grupper</a>
            {mine ? '.' : <> eller dine tider under <a href="#min/tider" className="font-semibold underline">Mine tider</a>.</>}
          </p>
        </div>
      )}

      {data.grupper.length === 0 && <p className="text-sm text-slate-500">Der er ingen grupper endnu.</p>}
      {data.grupper.length > 0 && moeder.length === 0 && <p className="text-sm text-slate-500">Der er ikke valgt nogen mødetider endnu.</p>}

      {dage.map((d) => (
        <section key={d}>
          <h3 className="mb-1 text-sm font-bold text-slate-600">{dagNavn(d)}</h3>
          <ul className="space-y-1.5">
            {vist.filter((m) => m.t.startsWith(d)).map((m) => {
              const slut = slutMs(m.t) < nu;
              return (
                <li key={m.g.id + m.nr} className={'flex flex-wrap items-baseline gap-x-3 rounded-lg px-3 py-2 ring-1 '
                  + (m.t === naesteT ? 'ring-2 ring-tc' : harKonflikt(m.mentor) ? 'ring-amber-400' : 'ring-slate-200') + (slut ? ' opacity-50' : '')}>
                  <span className="w-28 shrink-0 font-semibold tabular-nums">{klTekst(m.t).replace('kl. ', '')}</span>
                  <span className="font-semibold">{m.g.navn}</span>
                  <span className="text-xs text-slate-500">{Number(m.nr)}. møde</span>
                  {m.t === naesteT && <span className="rounded-full bg-tc px-2 py-0.5 text-[11px] font-semibold text-white">Næste</span>}
                  <span className="w-full pl-0 text-sm text-slate-600 sm:w-auto sm:flex-1 sm:text-right">
                    {m.medl.map((e) => e.name.split(' ')[0]).join(', ') || 'ingen elever'}
                  </span>
                  {m.kanIkke.length > 0 && <span className="w-full text-xs text-rose-400 sm:pl-[8.75rem]">{m.kanIkke.map((e) => e.name.split(' ')[0]).join(', ')} kan ikke</span>}
                  {harKonflikt(m.mentor) && <span className="w-full text-xs font-semibold text-amber-500 sm:pl-[8.75rem]">⚠ Du kan ikke: {konfliktTekst(m.mentor)}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {forbi.length > 0 && (
        <button onClick={() => setGamle(!gamle)} className="text-xs text-slate-500 hover:underline">
          {gamle ? 'Skjul afholdte møder' : `Vis afholdte møder (${forbi.length})`}
        </button>
      )}

      {mangler.length > 0 && (
        <p className="text-sm text-amber-500">
          Mangler mødetid: {mangler.map((x) => `${x.g.navn} (${x.navn})`).join(', ')}.
        </p>
      )}
    </Card>
  );
}
