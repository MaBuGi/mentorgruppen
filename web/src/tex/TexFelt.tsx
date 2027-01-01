import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { R2Problem } from '../api';
import MathHtml from '../MathHtml';
import { TexVis } from './TexBesvarelse';
import { TEX_MAX, texTilHtml, type TexFejl } from './tex';

// LaTeX-editoren: kilden til venstre, det satte resultat til højre, opdateret mens man skriver. Knapperne sætter det
// mest brugte ind (‸ er markørens plads, og markeret tekst sættes ind der). "Fuld skærm" viser også opgaven.
const KNAPPER: [string, string, string][] = [
  ['$ $', '$‸$', 'Matematik i teksten'],
  ['a/b', '\\frac{‸}{}', 'Brøk'],
  ['xⁿ', '^{‸}', 'Potens'],
  ['aₙ', '_{‸}', 'Indeks'],
  ['√', '\\sqrt{‸}', 'Kvadratrod'],
  ['∑', '\\sum_{i=1}^{n} ‸', 'Sum'],
  ['·', '\\cdot ', 'Gange'],
  ['≤', '\\le ', 'Mindre end eller lig med'],
  ['≥', '\\ge ', 'Større end eller lig med'],
  ['≠', '\\ne ', 'Forskellig fra'],
  ['∣', '\\mid ', 'Går op i'],
  ['≡', '\\equiv ‸ \\pmod{}', 'Kongruent modulo'],
  ['∈', '\\in ', 'Tilhører'],
  ['ℕ', '\\mathbb{N}', 'De naturlige tal'],
  ['ℤ', '\\mathbb{Z}', 'De hele tal'],
  ['ℚ', '\\mathbb{Q}', 'De rationale tal'],
  ['ℝ', '\\mathbb{R}', 'De reelle tal'],
  ['ℂ', '\\mathbb{C}', 'De komplekse tal'],
  ['⇒', '\\implies ', 'Medfører'],
  ['∠', '\\angle ', 'Vinkel'],
  ['△', '\\triangle ', 'Trekant'],
  ['Udregning', '\\begin{align*}\n  ‸ &=  \\\\\n    &= \n\\end{align*}', 'Udregning over flere linjer, stillet op ved ='],
  ['Liste', '\\begin{enumerate}\n  \\item ‸\n  \\item \n\\end{enumerate}', 'Nummereret liste'],
  ['Lemma', '\\begin{lemma}\n  ‸\n\\end{lemma}', 'Lemma: en hjælpesætning'],
  ['Bevis', '\\begin{proof}\n  ‸\n\\end{proof}', 'Bevis, afsluttet med □'],
];
const EKSEMPEL = `Lad $a$ og $b$ være to ulige tal. Vi viser, at $a+b$ er lige.

\\begin{proof}
Da $a$ og $b$ er ulige, findes hele tal $k$ og $m$, så $a = 2k+1$ og $b = 2m+1$. Altså er
\\begin{align*}
  a + b &= (2k+1) + (2m+1) \\\\
        &= 2(k+m+1),
\\end{align*}
som er lige, da $k+m+1$ er et helt tal.
\\end{proof}`;

export default function TexFelt({ value, onChange, billeder, opgave, disabled }: {
  value: string; onChange: (t: string) => void; billeder: string[]; opgave: R2Problem; disabled?: boolean;
}) {
  const [stor, setStor] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const sen = useDeferredValue(value); // skrivningen venter aldrig på visningen
  const key = billeder.join('|');
  const { html, fejl } = useMemo(() => texTilHtml(sen, billeder), [sen, key]); // eslint-disable-line react-hooks/exhaustive-deps
  // Et ufærdigt ord er ikke en fejl endnu: listen vises først, når eleven holder en lille pause.
  const [vist, setVist] = useState<TexFejl[]>([]);
  useEffect(() => {
    if (!fejl.length) { setVist([]); return; }
    const t = setTimeout(() => setVist(fejl), 700);
    return () => clearTimeout(t);
  }, [fejl]);
  useEffect(() => {
    if (!stor) return;
    const foer = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ta.current?.focus();
    // Escape lukker kun den fulde skærm, også når feltet ikke har fokus (ellers ville den lukke opgaven bagved).
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setStor(false); } };
    addEventListener('keydown', esc, true);
    return () => { document.body.style.overflow = foer; removeEventListener('keydown', esc, true); };
  }, [stor]);

  // Indsæt gennem browserens egen redigering, så Ctrl+Z virker.
  function indsaet(tekst: string, fra: number, til: number, markoer: number) {
    const el = ta.current!;
    el.focus();
    el.setSelectionRange(fra, til);
    if (!document.execCommand('insertText', false, tekst)) {
      el.setRangeText(tekst, fra, til, 'end');
      onChange(el.value);
    }
    el.setSelectionRange(fra + markoer, fra + markoer);
  }
  function knap(skabelon: string) {
    const el = ta.current!;
    const { selectionStart: a, selectionEnd: b } = el;
    const valgt = el.value.slice(a, b);
    const m = skabelon.indexOf('‸');
    // Et miljø begynder på en ny linje.
    const foer = skabelon.startsWith('\\begin') && a > 0 && el.value[a - 1] !== '\n' ? '\n' : '';
    const t = foer + (m < 0 ? skabelon : skabelon.replace('‸', () => valgt));
    indsaet(t, a, b, m < 0 ? t.length : foer.length + m + valgt.length);
  }
  function tast(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;
    const el = e.currentTarget, a = el.selectionStart;
    if (a !== el.selectionEnd) return;
    const linje = el.value.slice(el.value.lastIndexOf('\n', a - 1) + 1, a);
    const ind = /^[ \t]*/.exec(linje)![0];
    const m = /\\begin\{([a-zA-Z]+\*?)\}(?:\[[^\]]*\])?\s*$/.exec(linje);
    const efter = el.value.slice(a);
    // \begin{x} + Enter skriver \end{x}, hvis den mangler.
    const antal = (t: string) => el.value.split(t).length - 1;
    if (m && !/^[^\n]*\S/.test(efter) && antal(`\\begin{${m[1]}}`) > antal(`\\end{${m[1]}}`)) {
      e.preventDefault();
      const krop = `\n${ind}  ${/^(itemize|enumerate)$/.test(m[1]) ? '\\item ' : ''}`;
      indsaet(`${krop}\n${ind}\\end{${m[1]}}`, a, a, krop.length);
    } else if (ind) {
      e.preventDefault();
      indsaet(`\n${ind}`, a, a, ind.length + 1);
    }
  }
  function tilFejl(f: TexFejl) {
    const el = ta.current!;
    const a = value.lastIndexOf('\n', f.pos - 1) + 1, n = value.indexOf('\n', f.pos);
    el.focus();
    el.setSelectionRange(a, n < 0 ? value.length : n);
    el.scrollTop = Math.max(0, (el.scrollHeight * a) / Math.max(1, value.length) - el.clientHeight / 2);
  }

  const kasse = (
    <div className={stor ? 'flex min-h-0 flex-1 flex-col' : '@container mt-3'}>
      <div className="mb-2 flex flex-wrap items-center gap-1">
        {KNAPPER.map(([navn, t, titel]) => (
          <button key={navn} type="button" title={titel} aria-label={titel} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => knap(t)}
            className="min-w-8 rounded-md px-2 py-1 text-sm text-slate-700 ring-1 ring-slate-200 hover:bg-tc-light hover:text-tc hover:ring-tc/40 disabled:opacity-40">{navn}</button>
        ))}
        <button type="button" onClick={() => setStor(!stor)} className="ml-auto rounded-md px-2.5 py-1 text-xs font-semibold text-tc ring-1 ring-tc/40 hover:bg-tc-light">{stor ? 'Luk fuld skærm' : 'Fuld skærm'}</button>
      </div>
      <div className={'grid gap-3 ' + (stor ? 'min-h-0 flex-1 grid-rows-2 md:grid-cols-2 md:grid-rows-1' : '@xl:grid-cols-2')}>
        <textarea ref={ta} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={tast} disabled={disabled} maxLength={TEX_MAX}
          spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-label="Din løsning i LaTeX"
          placeholder={'Skriv din løsning her. Matematik står mellem dollartegn: $x^2 + 1$'}
          className={'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-[13px] leading-relaxed outline-none focus:border-tc focus:ring-2 focus:ring-tc/20 ' + (stor ? 'h-full resize-none' : 'h-80 resize-y')} />
        <div aria-label="Sådan ser løsningen ud" className={'overflow-auto rounded-lg bg-white px-4 py-3 ring-1 ring-slate-200 ' + (stor ? 'min-h-0' : 'h-80')}>
          {html ? <TexVis html={html} /> : (
            <div className="text-sm text-slate-500">
              <p>Her ser du din løsning, mens du skriver.</p>
              <button type="button" onClick={() => indsaet(EKSEMPEL, 0, value.length, EKSEMPEL.length)} className="mt-2 font-semibold text-tc underline">Start med et eksempel</button>
            </div>
          )}
        </div>
      </div>
      {vist.length > 0 && (
        <ul className="mt-2 max-h-28 shrink-0 overflow-auto rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {vist.slice(0, 8).map((f) => (
            <li key={`${f.pos}|${f.tekst}`}><button type="button" onClick={() => tilFejl(f)} className="text-left hover:underline"><b>Linje {f.linje}:</b> {f.tekst}</button></li>
          ))}
        </ul>
      )}
      <p className="mt-1 text-xs text-slate-500">Kladden gemmes i denne browser, indtil du indsender.{value.length > TEX_MAX * 0.9 ? ` ${value.length} af ${TEX_MAX} tegn.` : ''}</p>
    </div>
  );
  if (!stor) return kasse;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Skriv løsningen i LaTeX" className="fixed inset-0 z-50 flex flex-col bg-slate-50 p-3 text-fg sm:p-5">
      <MathHtml html={opgave.text} className="mb-3 max-h-[25vh] shrink-0 space-y-2 overflow-auto rounded-lg bg-white px-4 py-3 text-sm leading-relaxed ring-1 ring-slate-200" />
      {kasse}
    </div>, document.body);
}
