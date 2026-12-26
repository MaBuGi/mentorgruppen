// Klokken i topbjælken: beskeder fra mentorerne (Admin → Notifikationer), gruppens lektier (Admin → Emner til grupper), påmindelse om Regneteknik-testen og feedback, samlet til én notifikation. Kun på siden, ingen
// mail. Tallet er de ulæste, siden klokken sidst blev åbnet; mere feedback, før eleven har set den første (Min side),
// tæller ikke igen (se mine_notifikationer() i schema.sql).
import { useEffect, useRef, useState } from 'react';
import type { Api, Besked, NotifLektie, Notifikationer } from './api';
import { fmtDate } from './format';
import { koncept } from './koncepter/data';
import { IkonKlokke, IkonRunde2, IkonTrae } from './koncepter/icons';
import type { KData } from './koncepter/state';
import { lektieTitel, testTitel } from './moeder';

// Nøgle i sessionStorage og navn på hændelsen, der får træet til at fremhæve lektierne.
export const VIS_LEKTIER = 'vis-lektier';

const senere = (a: string, b: string | null) => !b || new Date(a).getTime() > new Date(b).getTime();
const nyLektie = (l: NotifLektie, aabnet: string | null) => l.aktiv && senere(l.oprettet, aabnet);
const nyTest = (n: Notifikationer, aabnet: string | null) => !!n.test && senere(n.test.oprettet, aabnet);
const nyFeedback = (n: Notifikationer, aabnet: string | null) => !!n.feedback.fra && senere(n.feedback.fra, aabnet);

export default function Klokke({ api, data }: { api: Api; data: KData }) {
  const n = data.notif;
  const [open, setOpen] = useState(false);
  const [foer, setFoer] = useState<string | null>(null); // hvornår klokken sidst var åbnet, før denne gang (de blå prikker)
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const ud = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const luk = () => setOpen(false);
    addEventListener('mousedown', ud);
    addEventListener('keydown', key);
    addEventListener('hashchange', luk);
    return () => { removeEventListener('mousedown', ud); removeEventListener('keydown', key); removeEventListener('hashchange', luk); };
  }, [open]);

  const beskeder = n?.beskeder ?? [];
  const antal = n ? beskeder.filter((b) => senere(b.oprettet, n.aabnet_at)).length + n.lektier.filter((l) => nyLektie(l, n.aabnet_at)).length + (nyTest(n, n.aabnet_at) ? 1 : 0) + (nyFeedback(n, n.aabnet_at) ? 1 : 0) : 0;
  const skift = () => {
    if (!open) {
      setFoer(n?.aabnet_at ?? null);
      if (antal) void api.notifSet(false).then(data.reloadNotif).catch(() => {});
    }
    setOpen(!open);
  };
  const tilLektier = () => {
    setOpen(false);
    sessionStorage.setItem(VIS_LEKTIER, '1');
    dispatchEvent(new Event(VIS_LEKTIER)); // er træet åbent, fjerner det nøglen igen
    if (sessionStorage.getItem(VIS_LEKTIER)) location.hash = 'trae';
  };
  const tilFeedback = () => {
    setOpen(false);
    void api.notifSet(true).then(data.reloadNotif).catch(() => {});
    location.hash = 'min';
  };

  const linjer = n ? [
    ...beskeder.map((b) => ({ at: b.oprettet, el: (
      <BeskedLinje key={`b${b.id}`} b={b} at={b.oprettet} ny={senere(b.oprettet, foer)}
        onClick={b.link ? () => { setOpen(false); location.hash = b.link!; } : undefined} />
    ) })),
    ...n.lektier.map((l) => ({ at: l.oprettet, el: <LektieLinje key={l.id} l={l} ny={nyLektie(l, foer)} onClick={l.aktiv ? tilLektier : undefined} /> })),
    ...(n.test ? [{ at: n.test.oprettet, el: (
      <Linje key="test" ikon={<IkonTest />} farve="var(--color-tc)" at={n.test.oprettet} ny={nyTest(n, foer)} titel={testTitel(n.test.moede_tid)}
        onClick={() => { setOpen(false); location.hash = 'test'; }}>
        Regneteknik-testen
      </Linje>
    ) }] : []),
    ...(n.feedback.seneste ? [{ at: n.feedback.seneste, el: (
      <Linje key="feedback" ikon={<IkonRunde2 />} farve="var(--color-emerald-600)" at={n.feedback.seneste} ny={nyFeedback(n, foer)} onClick={tilFeedback}
        titel={n.feedback.ny ? `Du har fået feedback på ${n.feedback.ny === 1 ? 'en opgave' : `${n.feedback.ny} opgaver`}` : 'Du har fået feedback på dine løsninger'}>
        {n.feedback.ny ? 'Se, hvad mentorerne skriver.' : 'Du har set det hele.'}
      </Linje>
    ) }] : []),
  ].sort((a, b) => b.at.localeCompare(a.at)) : [];

  return (
    <div ref={box} className="relative">
      <button onClick={skift} aria-expanded={open} title="Notifikationer" aria-label={antal ? `Notifikationer, ${antal} ${antal === 1 ? 'ny' : 'nye'}` : 'Notifikationer'}
        className={'relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-fg ' + (open ? 'bg-slate-100' : '')}>
        <IkonKlokke className="h-[22px] w-[22px]" />
        {antal > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-rose-500 px-1 text-center text-[11px] font-bold leading-[18px] text-white">{antal}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label="Notifikationer"
          className="fixed inset-x-2 top-[64px] z-40 max-h-[70vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-2xl md:absolute md:inset-x-auto md:right-0 md:top-11 md:w-96">
          <h2 className="px-2 pb-1 pt-1.5 text-lg font-bold">Notifikationer</h2>
          {linjer.length ? linjer.map((x) => x.el)
            : <p className="px-2 py-8 text-center text-sm text-slate-500">{n || !data.loaded ? 'Ingen notifikationer endnu' : 'Notifikationerne kunne ikke hentes'}</p>}
        </div>
      )}
    </div>
  );
}

// En notifikation om lektier (også forhåndsvisningen i Admin → Emner til grupper).
export function LektieLinje({ l, ny, onClick }: { l: Omit<NotifLektie, 'id'>; ny?: boolean; onClick?: () => void }) {
  const navne = l.koncepter.map((id) => koncept(id)?.navn).filter(Boolean).join(', ');
  return (
    <Linje ikon={<IkonTrae />} farve="var(--color-amber-400)" at={l.oprettet} ny={ny} onClick={onClick}
      titel={l.aktiv ? lektieTitel(l.moede_tid) : 'Tidligere opgaver'}>
      {navne && <span className="block font-semibold">{navne}</span>}
      {l.besked && <span className="block whitespace-pre-line break-words">{l.besked}</span>}
    </Linje>
  );
}

// En besked fra en mentor (også forhåndsvisningen og oversigten i Admin → Notifikationer).
export function BeskedLinje({ b, at, ny, onClick }: { b: Besked; at: string; ny?: boolean; onClick?: () => void }) {
  return (
    <Linje ikon={<IkonKlokke className="h-6 w-6" />} farve="var(--color-violet-300)" titel={b.titel} at={at} ny={ny} onClick={onClick}>
      {b.tekst && <span className="block whitespace-pre-line break-words">{b.tekst}</span>}
    </Linje>
  );
}

function Linje({ ikon, farve, titel, children, at, ny, onClick }: {
  ikon: React.ReactNode; farve: string; titel: string; children: React.ReactNode; at: string; ny?: boolean; onClick?: () => void;
}) {
  const indhold = (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#16161e]" style={{ background: farve }}>{ikon}</span>
      <span className="min-w-0 flex-1">
        <span className={'block break-words text-sm leading-snug ' + (ny ? 'font-bold' : 'font-semibold')}>{titel}</span>
        <span className="mt-0.5 block text-sm text-slate-600">{children}</span>
        <span className="mt-0.5 block text-xs text-slate-500">{sidenTekst(at)}</span>
      </span>
      {ny && <span className="mt-3 h-3 w-3 shrink-0 rounded-full bg-tc" aria-label="Ny" />}
    </>
  );
  const css = 'flex w-full items-start gap-3 rounded-lg p-2 text-left ' + (ny ? 'bg-tc-light ' : '');
  return onClick ? <button onClick={onClick} className={css + 'hover:bg-slate-100'}>{indhold}</button> : <div className={css}>{indhold}</div>;
}

const IkonTest = () => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3l7 2.5v5.5c0 4.5-3 7.8-7 10-4-2.2-7-5.5-7-10V5.5z" /><path d="M9 11.5l2.2 2.2L15.2 9.5" />
  </svg>
);

function sidenTekst(at: string) {
  const min = Math.floor((Date.now() - new Date(at).getTime()) / 60_000);
  if (min < 1) return 'Lige nu';
  if (min < 60) return `${min} min. siden`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} t. siden`;
  const d = Math.floor(min / 1440);
  return d < 7 ? `${d} ${d === 1 ? 'dag' : 'dage'} siden` : fmtDate(at);
}
