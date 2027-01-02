// Tegnebrættets værktøjer og taster: værktøjslinjen, hjælpeteksterne og oversigten (?) bygger alle på listen her.
export type Vaerktoej = 'trekant' | 'laengde' | 'parallel' | 'normal' | 'midt' | 'midtnormal' | 'halvering' | 'spejl' | 'tangent' | 'radikal'
  | 'omskreven' | 'omskrevenO' | 'indskreven' | 'tyngde' | 'hoejde' | 'firkant' | 'homoteti';
// Hvad værktøjet skal have valgt, før det kan tegne: en ret linje, et antal cirkler og et antal punkter.
export type Spec = { linje?: boolean; cirkler?: number; punkter: number };
type V = { v: Vaerktoej; tast: string; navn: string; om: string; spec: Spec; ikon?: React.ReactNode };

const TREKANT = 'M12 3.5 3.5 19h17z';
export const VAERKTOEJ: V[] = [
  { v: 'trekant', tast: 'A', navn: 'Trekant ABC', om: 'en vilkårlig trekant, hverken ligebenet eller retvinklet (på tegnebrættet)', spec: { punkter: 0 },
    ikon: <path d="M8 4 3.5 19h17z" /> },
  { v: 'laengde', tast: 'D', navn: 'Linjestykke med given længde', om: 'klik startpunktet, skriv længden, og klik dér, hvor det skal pege hen (på tegnebrættet)', spec: { punkter: 1 },
    ikon: <><path d="M4 12h16" /><path d="M4 7.5v9M20 7.5v9" /></> },
  { v: 'parallel', tast: 'P', navn: 'Parallel', om: 'linjen gennem et punkt, parallel med en linje', spec: { linje: true, punkter: 1 },
    ikon: <><path d="M4 14 14 4" /><path d="M10 20 20 10" /></> },
  { v: 'normal', tast: 'N', navn: 'Vinkelret', om: 'linjen gennem et punkt, vinkelret på en linje (fodpunktet bliver en skæring)', spec: { linje: true, punkter: 1 },
    ikon: <><path d="M3 19h18" /><path d="M10 19V4" /><path d="M10 15h4v4" /></> },
  { v: 'midt', tast: 'M', navn: 'Midtpunkt', om: 'midtpunktet mellem to punkter (over et linjestykke: med det samme)', spec: { punkter: 2 },
    ikon: <><path d="M4 18 20 6" /><circle cx="12" cy="12" r="2.2" fill="currentColor" /></> },
  { v: 'midtnormal', tast: 'Shift+M', navn: 'Midtnormal', om: 'midtnormalen for to punkter eller et linjestykke', spec: { punkter: 2 } },
  { v: 'halvering', tast: 'B', navn: 'Vinkelhalvering', om: 'halveringslinjen: klik et punkt på hvert ben og toppunktet i midten (A, V, B) – eller tryk B over en vinkel', spec: { punkter: 3 },
    ikon: <><path d="M20 19H4l9-13" /><path d="M4 19 19 11" strokeDasharray="2.5 2.5" /></> },
  { v: 'spejl', tast: 'S', navn: 'Spejling', om: 'spejlbilledet P′ af et punkt i en linje', spec: { linje: true, punkter: 1 },
    ikon: <><path d="M12 3v18" strokeDasharray="2.5 2.5" /><circle cx="6.5" cy="10" r="2.2" fill="currentColor" /><circle cx="17.5" cy="10" r="2.2" /></> },
  { v: 'tangent', tast: 'T', navn: 'Tangent', om: 'tangenten i et punkt på en cirkel, eller de to tangenter fra et punkt udenfor (med røringspunkterne)', spec: { cirkler: 1, punkter: 1 },
    ikon: <><circle cx="11" cy="14.5" r="6" /><path d="M3 8.5h18" /></> },
  { v: 'radikal', tast: 'R', navn: 'Radikalakse', om: 'radikalaksen (potenslinjen) for to cirkler', spec: { cirkler: 2, punkter: 0 },
    ikon: <><circle cx="8" cy="12" r="5" /><circle cx="16.5" cy="12" r="4" /><path d="M12.6 3v18" /></> },
  { v: 'omskreven', tast: 'O', navn: 'Omskreven cirkel', om: 'cirklen gennem tre punkter (over en trekants side: med det samme)', spec: { punkter: 3 },
    ikon: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5 4.6 16.2h14.8z" /></> },
  { v: 'omskrevenO', tast: 'Shift+O', navn: 'Omskreven cirkel med centrum', om: 'som O, men centrum O tegnes med', spec: { punkter: 3 } },
  { v: 'indskreven', tast: 'I', navn: 'Indskreven cirkel', om: 'den indskrevne cirkel og dens centrum I', spec: { punkter: 3 },
    ikon: <><path d={TREKANT} /><circle cx="12" cy="14" r="5" /></> },
  { v: 'tyngde', tast: 'G', navn: 'Tyngdepunkt', om: 'medianerne og tyngdepunktet G', spec: { punkter: 3 },
    ikon: <><path d={TREKANT} /><path d="M12 3.5V19M3.5 19l12.75-7.75M20.5 19 7.75 11.25" strokeWidth={1.2} /></> },
  { v: 'hoejde', tast: 'H', navn: 'Højder', om: 'højderne, fodpunkterne og højdernes skæringspunkt H', spec: { punkter: 3 },
    ikon: <><path d="M8 4 3.5 19h17z" /><path d="M8 4v15" strokeDasharray="2.5 2" /><path d="M8 16h3v3" strokeWidth={1.2} /></> },
  { v: 'firkant', tast: 'F', navn: 'Omskrivelig firkant', om: 'tre punkter, og det fjerde sættes på deres cirkel (over en cirkel: fire punkter på den)', spec: { punkter: 3 },
    ikon: <><circle cx="12" cy="12" r="8.5" /><path d="M10.5 3.6 4 14.9 14.9 20 20.4 9.1z" /></> },
  { v: 'homoteti', tast: 'K', navn: 'Multiplikation', om: 'klik centrum, så det der skal afbildes (punkt, streg, cirkel eller trekant), og skriv faktoren k', spec: { punkter: 1 },
    ikon: <><circle cx="3.5" cy="20.5" r="1.4" fill="currentColor" /><path d="M8 16 10 11.5 12.5 15z" /><path d="M13 11 17 2 21.5 10z" /><path d="M3.5 20.5 13 11M3.5 20.5 21.5 10" strokeDasharray="2 2" strokeWidth={1.2} /></> },
];
export const VAERKTOEJ_AF = Object.fromEntries(VAERKTOEJ.map((x) => [x.v, x])) as Record<Vaerktoej, V>;

// Tasten → værktøjet. Store bogstaver = med Shift.
export function vaerktoejAf(e: KeyboardEvent): Vaerktoej | null {
  if (e.key.length !== 1) return null;
  const lille = e.key.toLowerCase();
  const stor = e.shiftKey ? `Shift+${lille.toUpperCase()}` : null;
  return VAERKTOEJ.find((x) => x.tast === stor)?.v ?? VAERKTOEJ.find((x) => x.tast === lille.toUpperCase())?.v ?? null;
}

const ANDET: [string, string][] = [
  ['Klik', 'et nyt punkt (på tegnebrættet); meget tæt på et gitterpunkt: præcis dér'],
  ['Klik på en skæring', 'sæt et punkt dér'],
  ['Klik på et punkt', 'linje, cirkel eller vinkel derfra – eller hold musen over punktet og tryk L, C eller V'],
  ['L og et tal', 'over et punkt: et linjestykke med den længde, fx L, 5 og et klik (på tegnebrættet)'],
  ['R over et punkt', 'omdøb det: et stort bogstav, evt. med mærker (A, A′, A″)'],
  ['Shift+træk', 'flyt et punkt; alt, der er bygget på det, følger med'],
  ['1–8 over noget', 'farv det (0: standardfarven)'],
  ['Træk', 'fra et punkt til et andet: et linjestykke (tryk Shift undervejs: hel linje)'],
  ['Klik i en vinkel', 'markér den; igen: to eller tre buer'],
  ['Dobbeltklik', 'på et linjestykke: forlæng det'],
  ['Højreklik / Delete', 'slet det, du selv har tegnet'],
  ['Ctrl+Z / Ctrl+Y', 'fortryd / gendan'],
  ['Esc', 'afbryd (eller tryk samme tast igen)'],
  ['?', 'vis eller skjul denne oversigt'],
];

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-slate-300 px-1 font-mono text-[10px] font-normal leading-4">{children}</kbd>;
}

// Oversigten over alle taster (tasten ?). GeoFigur lukker den på Esc og ?.
export function TastOversigt({ onLuk }: { onLuk: () => void }) {
  const tast = (t: string) => t.split('+').map((x, i) => <span key={i}>{i > 0 && '+'}<Kbd>{x}</Kbd></span>);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/40 p-4" onClick={onLuk} role="dialog" aria-label="Taster">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 text-sm shadow-xl sm:my-auto" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">Taster på tegnebrættet</h2>
          <button type="button" onClick={onLuk} className="rounded-md px-2 py-1 font-semibold hover:bg-slate-100" aria-label="Luk">Luk <Kbd>Esc</Kbd></button>
        </div>
        <p className="mb-3 text-slate-500">Hold musen over figuren og tryk tasten. Er musen over en linje, et punkt, en cirkel eller en vinkel, er den allerede valgt.</p>
        <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
          {VAERKTOEJ.map((x) => (
            <div key={x.v} className="flex gap-2">
              <span className="w-16 shrink-0 text-right">{tast(x.tast)}</span>
              <span><b className="font-semibold">{x.navn}</b> <span className="text-slate-500">– {x.om}</span></span>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-x-6 gap-y-1.5 border-t border-slate-200 pt-3 sm:grid-cols-2">
          {ANDET.map(([a, b]) => (
            <div key={a} className="flex gap-2"><span className="w-36 shrink-0 font-semibold">{a}</span><span className="text-slate-500">{b}</span></div>
          ))}
        </div>
      </div>
    </div>
  );
}
