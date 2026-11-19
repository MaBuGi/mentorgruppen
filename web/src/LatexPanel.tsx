import { useLayoutEffect, useRef, useState } from 'react';
import renderMathInElement from 'katex/contrib/auto-render';
import type { AdminR2Submission, Api, LatexMeta } from './api';
import { Card } from './App';
import { fmtDateTime } from './format';

// Knappen "LaTeX": en AI-model (Claude, via Edge Function 'latex') læser billederne og skriver løsningen som LaTeX.
// Resultatet gemmes i databasen, så hver løsning højst koster tokens én gang; derefter kan det rettes i hånden,
// kopieres eller hentes som .tex. Det koster ca. 3.300 input- + 1.000 output-tokens pr. side (≈ $0,03 med Opus 5.5).

const PREAMBLE = `\\documentclass[11pt]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage[danish]{babel}
\\usepackage{amsmath,amssymb,amsthm}
\\usepackage[margin=2.5cm]{geometry}
`;
const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',')}k` : String(n));

export default function LatexPanel({ api, sub, source, onChange }: {
  api: Api; sub: AdminR2Submission; source: string; onChange: () => Promise<void>;
}) {
  const [latex, setLatex] = useState(sub.latex);
  const [meta, setMeta] = useState<LatexMeta | null>(sub.latex_meta);
  const [draft, setDraft] = useState<string | null>(null); // under redigering
  const [view, setView] = useState<'vis' | 'kilde'>('vis');
  const [busy, setBusy] = useState(false);
  const [confirmRedo, setConfirmRedo] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function generate(force: boolean) {
    setBusy(true);
    setMsg(null);
    setConfirmRedo(false);
    try {
      const r = await api.adminR2Latex(sub.id, force);
      setLatex(r.latex);
      setMeta(r.meta);
      setDraft(null);
      await onChange();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  async function saveDraft() {
    if (draft === null) return;
    setBusy(true);
    try {
      await api.adminR2SaveLatex(sub.id, draft);
      setLatex(draft.trim() || null);
      setDraft(null);
      setMsg({ ok: true, text: 'Rettelserne er gemt.' });
      await onChange();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  const doc = () => `${PREAMBLE}\\title{${source}}\n\\author{${sub.name ?? ''}}\n\\date{}\n\\begin{document}\n\\maketitle\n\n${latex}\n\n\\end{document}\n`;
  function download() {
    const url = URL.createObjectURL(new Blob([doc()], { type: 'application/x-tex' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `runde2-${sub.id}-${(sub.name ?? 'elev').replace(/\W+/g, '_')}.tex` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(latex ?? '');
      setMsg({ ok: true, text: 'Kopieret.' });
    } catch {
      setMsg({ ok: false, text: 'Kunne ikke kopiere; brug "Kilde" og marker teksten.' });
    }
  }

  const pages = sub.images.length;
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold text-tc">LaTeX</h3>
        {latex && (
          <div className="ml-2 inline-flex rounded-md bg-slate-100 p-0.5 text-xs">
            {(['vis', 'kilde'] as const).map((v) => (
              <button key={v} onClick={() => setView(v)} className={'rounded px-2 py-0.5 ' + (view === v ? 'bg-white text-tc shadow-sm' : 'text-slate-500')}>
                {v === 'vis' ? 'Forhåndsvisning' : 'Kilde'}
              </button>
            ))}
          </div>
        )}
        <span className="ml-auto" />
        {!latex && (
          <button disabled={busy} onClick={() => generate(false)}
            className="rounded-lg bg-tc px-4 py-1.5 text-sm font-semibold text-white hover:bg-tc-dark disabled:opacity-50">
            {busy ? 'Læser håndskriften …' : 'LaTeX'}
          </button>
        )}
        {latex && draft === null && (
          <>
            <button onClick={copy} className="rounded-md px-2.5 py-1 text-xs font-semibold text-tc ring-1 ring-tc/40 hover:bg-tc-light">Kopiér</button>
            <button onClick={download} className="rounded-md px-2.5 py-1 text-xs font-semibold text-tc ring-1 ring-tc/40 hover:bg-tc-light">Hent .tex</button>
            <button onClick={() => { setDraft(latex); setView('kilde'); }} className="rounded-md px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100">Ret</button>
          </>
        )}
      </div>

      {!latex && !busy && (
        <p className="mt-2 text-xs text-slate-500">
          AI læser {pages === 1 ? 'siden' : `de ${pages} sider`} og skriver løsningen som LaTeX (ca. {(0.035 * pages).toFixed(2).replace('.', ',')} $ ≈ {Math.max(1, Math.round(0.24 * pages * 10) / 10).toString().replace('.', ',')} kr.).
          Resultatet gemmes, så det kun sker én gang pr. løsning.
        </p>
      )}
      {busy && !latex && <div className="mt-3 h-24 animate-pulse rounded-lg bg-slate-100" />}

      {latex && draft === null && (view === 'vis'
        ? <LatexPreview latex={latex} className="mt-3 rounded-lg bg-slate-50 px-4 py-3 text-sm leading-relaxed" />
        : <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 px-4 py-3 font-mono text-xs">{latex}</pre>)}
      {draft !== null && (
        <>
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={14} spellCheck={false}
            className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-tc focus:ring-2 focus:ring-tc/20" />
          <div className="mt-2 flex gap-2">
            <button disabled={busy} onClick={saveDraft} className="rounded-lg bg-tc px-3 py-1.5 text-xs font-semibold text-white hover:bg-tc-dark disabled:opacity-50">Gem rettelser</button>
            <button onClick={() => setDraft(null)} className="rounded-lg px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100">Fortryd</button>
          </div>
        </>
      )}

      {latex && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
          {meta && (
            <span title="Tokens brugt, da LaTeX'en blev lavet (output inkluderer modellens tænkning)">
              {meta.model} · {k(meta.input_tokens)} ind / {k(meta.output_tokens)} ud · ${Number(meta.cost_usd).toFixed(3)}{meta.at ? ` · ${fmtDateTime(meta.at)}` : ''}
            </span>
          )}
          <span className="ml-auto" />
          {confirmRedo ? (
            <>
              <span>Lav LaTeX igen med AI? Det koster tokens igen, og dine rettelser forsvinder.</span>
              <button disabled={busy} onClick={() => generate(true)} className="rounded-md bg-tc px-2 py-0.5 font-semibold text-white">Ja</button>
              <button onClick={() => setConfirmRedo(false)} className="rounded-md px-2 py-0.5 hover:bg-slate-100">Nej</button>
            </>
          ) : (
            draft === null && <button disabled={busy} onClick={() => setConfirmRedo(true)} className="underline hover:text-tc disabled:opacity-50">{busy ? 'Arbejder …' : 'Lav igen'}</button>
          )}
        </div>
      )}
      {msg && <p className={'mt-2 rounded-lg px-3 py-1.5 text-xs font-medium ' + (msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800')}>{msg.text}</p>}
    </Card>
  );
}

// Viser LaTeX-brødteksten: matematik sættes med KaTeX, \textbf/\emph som fed/kursiv, "% --- side N ---" som skillelinje.
// Teksten indsættes som tekstnoder (ingen HTML fra modellen), så den ikke kan indeholde scripts.
function LatexPreview({ latex, className }: { latex: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.replaceChildren();
    // Afsnit (adskilt af tomme linjer) bliver ét tekstnode-forløb, så matematik over flere linjer forbliver samlet.
    let lines: string[] = [];
    const flush = () => {
      const text = lines.join('\n').trim();
      lines = [];
      if (!text) return;
      const p = document.createElement('p');
      // \textbf{..}, \emph{..}, \textit{..} -> <b>/<em>; resten som tekst.
      for (const part of text.split(/(\\textbf\{[^{}$]*\}|\\emph\{[^{}$]*\}|\\textit\{[^{}$]*\})/)) {
        const m = /^\\(textbf|emph|textit)\{([^{}]*)\}$/.exec(part);
        if (m) {
          const node = document.createElement(m[1] === 'textbf' ? 'b' : 'em');
          node.textContent = m[2];
          p.append(node);
        } else if (part) {
          p.append(document.createTextNode(part.replace(/~/g, '\u00a0')));
        }
      }
      el.append(p);
    };
    for (const line of latex.split('\n')) {
      const side = /^%\s*-+\s*side\s+(\d+)/i.exec(line);
      if (side) {
        flush();
        const sep = document.createElement('div');
        sep.className = 'border-t border-dashed border-slate-300 pt-1 text-[10px] uppercase tracking-wide text-slate-400';
        sep.textContent = `Side ${side[1]}`;
        el.append(sep);
      } else if (!line.trim()) {
        flush();
      } else if (!/^\s*%/.test(line)) {
        lines.push(line);
      }
    }
    flush();
    renderMathInElement(el, {
      delimiters: [
        { left: '$$', right: '$$', display: true }, { left: '\\[', right: '\\]', display: true },
        { left: '$', right: '$', display: false }, { left: '\\(', right: '\\)', display: false },
      ],
      throwOnError: false,
    });
  }, [latex]);
  return <div ref={ref} className={'prose-math space-y-2 break-words ' + (className ?? '')} />;
}
