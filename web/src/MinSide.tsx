// Min side: elevens indsendte løsninger, samlet pr. opgave. Øverst dem med ny feedback, så dem, der venter på
// feedback, og til sidst dem, der allerede har fået feedback. Et klik åbner opgaven i fokus-tilstand.
import { useEffect, useRef, useState } from 'react';
import type { Api, R2Problem, R2Submission } from './api';
import DinGruppe from './DinGruppe';
import Moedeplan from './Moedeplan';
import MathHtml from './MathHtml';
import UserText from './UserText';
import { StatusBadge, Thumbs, statusOf } from './Runde2';
import { fmtDateTime } from './format';
import { feltFarve, koncept } from './koncepter/data';
import { KONCEPT_IKON } from './koncepter/icons';
import type { KData } from './koncepter/state';

type Raekke = { p: R2Problem; nr: number; subs: R2Submission[]; sidste: R2Submission; ny: boolean };

// staff: mentorer ser også Mødeplanen (alle gruppers mødetider).
export default function MinSide({ api, data, name, staff }: { api: Api; data: KData; name: string; staff?: boolean }) {
  // Siden viser al ny feedback, så notifikationen i klokken er set; den næste feedback giver en ny.
  const set = useRef(false);
  useEffect(() => {
    if (!data.loaded || set.current) return;
    set.current = true;
    if (data.notif?.feedback.ny) void api.notifSet(true).then(data.reloadNotif).catch(() => {});
  }, [api, data]);
  const raekker: Raekke[] = [];
  for (const p of data.problems) {
    const subs = data.subs.filter((s) => s.problem_id === p.id);
    if (!subs.length) continue;
    const nr = data.problems.filter((x) => x.concept === p.concept).indexOf(p) + 1;
    const sidste = subs[subs.length - 1];
    raekker.push({ p, nr, subs, sidste, ny: subs.some((s) => s.reviewed_at && !s.seen_at) });
  }
  const nyeste = (a: Raekke, b: Raekke) => (b.sidste.reviewed_at ?? b.sidste.created_at).localeCompare(a.sidste.reviewed_at ?? a.sidste.created_at);
  const ny = raekker.filter((r) => r.ny).sort(nyeste);
  const venter = raekker.filter((r) => !r.ny && !r.sidste.reviewed_at).sort(nyeste);
  const feedback = raekker.filter((r) => !r.ny && r.sidste.reviewed_at).sort(nyeste);

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Min side</h1>
        <p className="mt-1 text-slate-600">Hej {name.split(' ')[0]}. Her er de løsninger, du har sendt ind, og mentorernes feedback.</p>
      </div>
      {staff && <Moedeplan api={api} />}
      <DinGruppe api={api} />
      <a href="#min/tider" className="flex items-center gap-4 rounded-2xl border border-tc bg-white p-4 shadow-sm hover:bg-slate-50">
        <span className="text-3xl" aria-hidden>📅</span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">Mine tider i juleferien</span>
          <span className="block text-sm text-slate-500">Marker, hvornår du ikke kan, så vi kan finde gode træningstider for din gruppe.</span>
        </span>
        <span className="font-semibold">→</span>
      </a>
      {!data.loaded ? (
        <div className="py-12 text-center text-slate-500">Henter …</div>
      ) : !raekker.length ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center">
          <p className="text-slate-600">Du har ikke sendt nogen løsninger ind endnu.</p>
          <p className="mt-1 text-sm text-slate-500">Tryk på <b>Indsend løsning</b> under en opgave for at få feedback fra en mentor.</p>
          <a href="#trae" className="mt-4 inline-block rounded-xl bg-tc px-5 py-2.5 font-bold text-white">Til træet →</a>
        </div>
      ) : (
        <>
          <Gruppe titel="Ny feedback" tekst="Du har fået feedback, som du ikke har set endnu." rk={ny} api={api} fremhaev />
          <Gruppe titel="Venter på feedback" tekst="En mentor kigger på din løsning. Du får besked her, når der er feedback." rk={venter} api={api} />
          <Gruppe titel="Har fået feedback" rk={feedback} api={api} />
        </>
      )}
    </div>
  );
}

function Gruppe({ titel, tekst, rk, api, fremhaev }: { titel: string; tekst?: string; rk: Raekke[]; api: Api; fremhaev?: boolean }) {
  if (!rk.length) return null;
  return (
    <section>
      <h2 className="flex items-center gap-2 text-lg font-bold">
        {fremhaev && <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-tc" />}{titel}
      </h2>
      {tekst && <p className="mb-3 text-sm text-slate-500">{tekst}</p>}
      <div className="space-y-3">{rk.map((r) => <Kort key={r.p.id} r={r} api={api} />)}</div>
    </section>
  );
}

function Kort({ r, api }: { r: Raekke; api: Api }) {
  const arkiv = r.p.concept!.startsWith('arkiv-'); // taget ud af træet, men løsning og feedback bliver her
  const k = koncept(r.p.concept!.replace(/^arkiv-/, ''));
  const farve = k ? feltFarve(k.felt) : 'var(--color-tc)';
  const [aaben, setAaben] = useState(r.ny);
  const s = r.sidste;
  const link = k && !arkiv ? `#koncept/${k.id}/opg/${r.nr}` : '#trae';
  return (
    <div className={'rounded-2xl border bg-white p-4 shadow-sm ' + (r.ny ? 'border-tc' : 'border-slate-200')} style={{ borderLeft: `4px solid ${farve}` }}>
      <div className="flex items-start gap-3">
        {k && <div className="h-10 w-10 shrink-0" style={{ ['--c' as string]: farve }}>{KONCEPT_IKON[k.ikon]}</div>}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <a href={link} className="font-bold hover:underline" style={{ color: farve }}>{k?.navn ?? 'Opgave'} · {arkiv ? 'tidligere opgave' : `Opgave ${r.nr}`}</a>
            {r.ny && <span className="rounded-full bg-tc px-2 py-0.5 text-[11px] font-bold text-white">Ny</span>}
            <span className="ml-auto"><StatusBadge status={statusOf(r.subs)} /></span>
          </div>
          <MathHtml html={r.p.text} className="mt-1 line-clamp-2 text-sm text-slate-600" />
          <div className="mt-1 text-xs text-slate-500">
            Sendt ind {fmtDateTime(s.created_at)}{r.subs.length > 1 && ` (${r.subs.length}. forsøg)`}
            {s.reviewed_at && <> · feedback {fmtDateTime(s.reviewed_at)}</>}
          </div>
        </div>
      </div>
      {s.reviewed_at && (
        <div className="mt-3">
          <button onClick={() => setAaben(!aaben)} className="text-sm font-semibold text-tc hover:underline">
            {aaben ? 'Skjul feedback ▴' : 'Vis feedback ▾'}
          </button>
          {aaben && (
            <div className="mt-2 rounded-lg border border-tc/40 bg-slate-50 p-3">
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-tc">Feedback fra {s.reviewed_by ?? 'mentoren'}</div>
              {s.feedback ? <UserText text={s.feedback} className="text-sm leading-relaxed" /> : <p className="text-sm text-slate-500">(ingen kommentar)</p>}
              <div className="mt-3"><Thumbs api={api} paths={s.images} /></div>
            </div>
          )}
        </div>
      )}
      <div className="mt-3 flex justify-end">
        <a href={link} className="rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ring-slate-300 hover:bg-slate-50">
          {r.ny ? 'Se feedback ved opgaven →' : 'Åbn opgaven →'}
        </a>
      </div>
    </div>
  );
}
