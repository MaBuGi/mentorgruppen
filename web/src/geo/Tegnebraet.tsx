import { useMemo, useState } from 'react';
import { AABEN_OPGAVE, type AabenOpgave } from './Figur';
import GeoFigur from './GeoFigur';
import { laesScene, type Scene } from './kernel';
import eksempler from './eksempler.json';

// Tegnebrættet (#tegn): et frit lærred til euklidisk geometri, plus nogle færdige figurer at gå på opdagelse i.
// Eksemplerne skrives i Python (tools/geo/eksempler/*.py) og bygges med tools/geo/build_eksempler.py.
const TOMT: Scene = { v: 1, view: [-8, -5, 8, 5], ops: [], gitter: true };
const FIGURER: { id: string; titel: string; scene: Scene }[] = [{ id: 'tomt', titel: 'Tomt bræt', scene: TOMT }, ...(eksempler as never[])];

const SAADAN: [string, string][] = [
  ['Klik', 'på brættet: et nyt punkt (meget tæt på et gitterpunkt: præcis dér)'],
  ['Shift+træk', 'i et punkt: flyt det. Midtpunkter, cirkler, højder og alt andet, der er bygget på det, følger med'],
  ['1–8', 'over et punkt, en streg, en cirkel eller en vinkel: farv det (0: standardfarven). Eller klik på en farve under figuren og derefter på det, der skal farves'],
  ['Klik på en skæring', 'mellem to streger eller cirkler: sæt et punkt dér'],
  ['Klik på et punkt', 'tegn en linje, en cirkel eller en vinkel derfra (eller hold musen over punktet og tryk L, C eller V)'],
  ['Given længde', 'tryk D (eller knappen |–|), klik på startpunktet, skriv længden, fx 5, 2,5 eller √2, og klik dér, hvor linjestykket skal pege hen. 1 er én tern. Eller tryk L over et punkt og skriv tallet'],
  ['R over et punkt', 'omdøb det: et stort bogstav, evt. med mærker (A, A′, A″)'],
  ['Træk', 'fra et punkt til et andet: et linjestykke'],
  ['Klik i en vinkel', 'markér den; klik igen for to eller tre buer (lige store vinkler)'],
  ['Dobbeltklik', 'på et linjestykke: forlæng det til en hel linje'],
  ['Højreklik', 'eller Delete: slet det, du selv har tegnet (langt tryk på telefon)'],
  ['Taster', 'A trekant ABC, D linjestykke med given længde, P parallel, N vinkelret, M midtpunkt, B vinkelhalvering, S spejling, T tangent, R radikalakse, O omskreven cirkel, I indskreven cirkel, G tyngdepunkt, H højder, F omskrivelig firkant, K multiplikation. Tryk ? for hele oversigten'],
  ['Afspil', 'tegn hele figuren op igen, som i en manim-video'],
  ['LaTeX', 'figuren som TikZ, klar til at kopiere ind i din besvarelse'],
  ['Python', 'figuren som Python-fil (mgeo), som virker både her på siden og i manim'],
  ['Åbn i tegnebræt', 'under en opgaves figur: tegn videre på opgaven her; det, du tegner, står også ved opgaven'],
  ['Ctrl+Z', 'fortryd · Esc eller samme tast igen: afbryd'],
];

// Den opgave, der sidst blev åbnet med "Åbn i tegnebræt" (Figur.tsx).
function aabenOpgave(): (AabenOpgave & { scene: Scene }) | null {
  try {
    const o = JSON.parse(localStorage.getItem(AABEN_OPGAVE) ?? 'null') as AabenOpgave | null;
    const scene = o && laesScene(o.figure);
    return o && scene ? { ...o, scene } : null;
  } catch { return null; }
}

export default function Tegnebraet() {
  const opg = useMemo(aabenOpgave, []);
  const figurer = useMemo(() => (opg ? [{ id: 'opgave', titel: 'Opgavens figur', scene: opg.scene }, ...FIGURER] : FIGURER), [opg]);
  const [valgt, setValgt] = useState(() => (opg && location.hash.startsWith('#tegn/opgave') ? 'opgave' : FIGURER[0].id));
  const f = figurer.find((x) => x.id === valgt) ?? figurer[0];
  const gemKey = f.id === 'opgave' && opg ? `opg:${opg.id}` : `tegn:${f.id}`;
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
        {figurer.map((x) => (
          <button key={x.id} role="tab" aria-selected={x.id === valgt} onClick={() => setValgt(x.id)}
            className={'rounded-full px-3 py-1.5 text-sm font-semibold transition ' + (x.id === valgt ? 'text-on-f' : 'ring-1 ring-slate-300 hover:bg-slate-100')}
            style={x.id === valgt ? { background: 'var(--f-geometri)' } : undefined}>
            {x.titel}
          </button>
        ))}
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        {f.id === 'opgave' && opg && (
          <a href={opg.tilbage} className="mb-2 inline-block text-sm font-semibold text-tc hover:underline">← Tilbage til opgaven</a>
        )}
        <GeoFigur key={gemKey} scene={f.scene} gemKey={gemKey} sandkasse opgave={f.id === 'opgave'} maxH={Math.max(300, Math.min(540, innerHeight - 300))} />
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
