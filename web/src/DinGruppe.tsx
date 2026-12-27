// "Din gruppe" på Min side (og på Mine tider, mens kun ansøgningen er åben): gruppens navn, de andre i gruppen og
// de tre mødetider, når mentorerne har valgt dem. Vises kun for dem, der har ansøgt.
import { useEffect, useState } from 'react';
import type { Api, MinGruppe } from './api';
import { Card } from './App';
import { downloadIcs, moedeTid, naeste, slutMs } from './moeder';

export default function DinGruppe({ api }: { api: Api }) {
  const [gruppe, setGruppe] = useState<MinGruppe | undefined>(undefined); // undefined: henter (eller fejl)
  useEffect(() => { api.minGruppe().then(setGruppe).catch(() => setGruppe(undefined)); }, [api]);
  return gruppe?.ansoegt ? <Kort gruppe={gruppe.gruppe} /> : null;
}

// Elevens gruppe: navn, de andre i gruppen og de tre mødetider (når mentorerne har valgt dem).
function Kort({ gruppe }: { gruppe: MinGruppe['gruppe'] }) {
  if (!gruppe) {
    return (
      <Card className="text-sm text-slate-600">
        <span className="font-semibold">Din gruppe:</span> Du er ikke i en gruppe endnu. Når grupperne er lavet, kan du se din gruppe og jeres mødetider her.
      </Card>
    );
  }
  const moeder = (['1', '2', '3'] as const).map((nr) => gruppe.moeder[nr]);
  return (
    <Card className="space-y-3 border-l-4 border-l-emerald-500">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">Din gruppe</p>
        <h2 className="text-xl font-bold">{gruppe.navn}</h2>
      </div>
      <ul className="flex flex-wrap gap-2">
        {gruppe.medlemmer.map((m, i) => (
          <li key={i} className={`rounded-full px-3 py-1 text-sm ${m.mig ? 'bg-emerald-100 font-semibold text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>
            {m.mig ? `${m.navn} (dig)` : m.navn}
          </li>
        ))}
      </ul>
      {moeder.some(Boolean) ? (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">Jeres møder (1,5 time på Discord)</p>
            <button onClick={() => downloadIcs('mentorgruppen-moeder.ics', moeder.filter((t): t is string => !!t)
              .map((t) => ({ t, titel: `Mentorgruppen: ${gruppe.navn}`, tekst: 'Møde på Discord (1,5 time).' })))}
              className="rounded-lg px-3 py-1 text-sm font-semibold ring-1 ring-slate-300 hover:bg-slate-50">Tilføj til kalender</button>
          </div>
          <ul className="mt-2 space-y-1 text-sm">
            {moeder.map((t, i) => {
              const slut = t && slutMs(t) < Date.now();
              const er = t && t === naeste(moeder.filter((x): x is string => !!x));
              return (
                <li key={i} className={'flex flex-wrap items-center gap-x-2 ' + (slut ? 'text-slate-500 line-through' : '')}>
                  <span className="w-16 text-slate-500">Møde {i + 1}:</span>
                  <span className={er ? 'font-semibold' : ''}>{t ? moedeTid(t) : i === 2 ? <>findes 3.–8. januar: <a href="#min/tider" className="font-semibold text-tc underline">marker, hvornår du ikke kan</a></> : 'kommer snart'}</span>
                  {er && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">Næste</span>}
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-slate-600">Jeres tre mødetider kommer her, når alle har markeret deres tider.</p>
      )}
    </Card>
  );
}
