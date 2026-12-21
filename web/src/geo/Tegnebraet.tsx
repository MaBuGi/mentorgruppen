import { useState } from 'react';
import GeoFigur from './GeoFigur';
import type { Scene } from './kernel';
import eksempler from './eksempler.json';

// Tegnebrættet (#tegn): et frit lærred til euklidisk geometri, plus nogle færdige figurer at gå på opdagelse i.
// Eksemplerne skrives i Python (tools/geo/eksempler/*.py) og bygges med tools/geo/build_eksempler.py.
const TOMT: Scene = { v: 1, view: [-8, -5, 8, 5], ops: [], gitter: true };
const FIGURER: { id: string; titel: string; scene: Scene }[] = [{ id: 'tomt', titel: 'Tomt bræt', scene: TOMT }, ...(eksempler as never[])];

const SAADAN: [string, string][] = [
  ['Klik', 'på brættet: et nyt punkt'],
  ['Klik på et punkt', 'eller en skæring: tegn en linje, en cirkel eller en vinkel derfra (eller hold musen over punktet og tryk L, C eller V)'],
  ['Træk', 'fra et punkt til et andet: et linjestykke'],
  ['Klik i en vinkel', 'markér den; klik igen for to eller tre buer (lige store vinkler)'],
  ['Dobbeltklik', 'på et linjestykke: forlæng det til en hel linje'],
  ['Højreklik', 'eller Delete: slet det, du selv har tegnet (langt tryk på telefon)'],
  ['Taster', 'P parallel, N vinkelret, M midtpunkt, B vinkelhalvering, S spejling, T tangent, R radikalakse, O omskreven cirkel, I indskreven cirkel, G tyngdepunkt, H højder, F omskrivelig firkant, K multiplikation. Tryk ? for hele oversigten'],
  ['Afspil', 'tegn hele figuren op igen, som i en manim-video'],
  ['Python', 'figuren som Python-fil (mgeo), som virker både her på siden og i manim'],
  ['Ctrl+Z', 'fortryd · Esc eller samme tast igen: afbryd'],
];

export default function Tegnebraet() {
  const [valgt, setValgt] = useState(FIGURER[0].id);
  const f = FIGURER.find((x) => x.id === valgt) ?? FIGURER[0];
  return (
    <div className="mx-auto max-w-5xl space-y-4" style={{ ['--f' as string]: 'var(--f-geometri)' }}>
      <div>
        <h1 className="text-2xl font-bold">Tegnebræt</h1>
        <p className="mt-1 text-sm text-slate-500">
          Euklidisk geometri: tegn linjer, cirkler og vinkler, og find sammenhængene. Det, du tegner, gemmes i din browser.
          Tryk <kbd className="rounded border border-slate-300 px-1 font-mono text-[11px]">?</kbd> for at se alle tasterne.
        </p>
      </div>
      <div className="flex flex-wrap gap-2" role="tablist">
        {FIGURER.map((x) => (
          <button key={x.id} role="tab" aria-selected={x.id === valgt} onClick={() => setValgt(x.id)}
            className={'rounded-full px-3 py-1.5 text-sm font-semibold transition ' + (x.id === valgt ? 'text-on-f' : 'ring-1 ring-slate-300 hover:bg-slate-100')}
            style={x.id === valgt ? { background: 'var(--f-geometri)' } : undefined}>
            {x.titel}
          </button>
        ))}
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <GeoFigur key={f.id} scene={f.scene} gemKey={`tegn:${f.id}`} sandkasse maxH={Math.max(300, Math.min(540, innerHeight - 300))} />
      </div>
      <details className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
        <summary className="cursor-pointer font-semibold">Sådan bruger du tegnebrættet</summary>
        <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
          {SAADAN.map(([a, b]) => <div key={a} className="contents"><dt className="font-semibold">{a}</dt><dd className="text-slate-600">{b}</dd></div>)}
        </dl>
      </details>
    </div>
  );
}
