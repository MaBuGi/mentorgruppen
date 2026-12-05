import { useEffect, useRef, type ReactNode } from 'react';

// "Er du sikker?" når eleven vil forlade en opgave, der ikke er løst. "Bliv" er den store, farvede knap og har fokus,
// så både Enter og Escape betyder "bliv"; "Forlad" er lille og grå.
export default function Forlad({ farve, ikon, onBliv, onForlad }: { farve: string; ikon: ReactNode; onBliv: () => void; onForlad: () => void }) {
  const bliv = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    bliv.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onBliv(); } };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [onBliv]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" onClick={onBliv}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="forlad-titel" onClick={(e) => e.stopPropagation()}
        className="pop w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xl">
        <div className="svaev mx-auto mb-3 h-20 w-20">{ikon}</div>
        <h2 id="forlad-titel" className="text-xl font-bold">Er du sikker?</h2>
        <p className="mt-2 text-sm text-slate-600">Du er godt i gang – bliv og prøv lidt endnu. Et hint kan hjælpe dig videre.</p>
        <button ref={bliv} onClick={onBliv}
          className="bliv-puls mt-5 w-full rounded-xl px-5 py-3 text-base font-bold text-on-f shadow-lg outline-none ring-offset-2 ring-offset-white focus-visible:ring-2"
          style={{ background: farve, ['--puls' as string]: farve }}>
          Bliv
        </button>
        <button onClick={onForlad} className="mt-3 text-xs text-slate-500 underline-offset-2 hover:underline">Forlad opgaven</button>
      </div>
    </div>
  );
}
