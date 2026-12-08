// "Din gruppe" på Min side (og på Mine tider, mens kun ansøgningen er åben): gruppens navn, de andre i gruppen og
// de tre mødetider, når mentorerne har valgt dem. Vises kun for dem, der har ansøgt.
import { useEffect, useState } from 'react';
import type { Api, MinGruppe } from './api';
import { Card } from './App';
import { dagNavn, kl } from './Tider';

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
          <p className="font-semibold">Jeres møder (1,5 time på Discord)</p>
          <ul className="mt-1 space-y-0.5 text-sm">
            {moeder.map((t, i) => (
              <li key={i}><span className="text-slate-500">Møde {i + 1}:</span> {t ? moedeTid(t) : 'kommer snart'}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-slate-600">Jeres tre mødetider kommer her, når alle har markeret deres tider.</p>
      )}
    </Card>
  );
}

// '2026-12-21T19:00' -> 'Mandag 21. dec kl. 19.00–20.30'
function moedeTid(t: string) {
  const [d, hm] = t.split('T');
  const [h, m] = hm.split(':').map(Number);
  const start = h * 60 + m;
  return `${dagNavn(d)} kl. ${kl(start)}–${kl(start + 90)}`;
}
