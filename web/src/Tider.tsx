// Min side → Mine tider (#min/tider): eleven markerer, hvornår hun/han IKKE kan træne i juleferien (dagene fra
// teaseren). Hele dage eller tidsrum på en tidslinje kl. 8–22: træk hen over linjen, eller tryk "+ Tidsrum".
// Alt gemmes af sig selv (gem_tider); mentorerne ser svarene under Admin → Tider.
import { useEffect, useRef, useState } from 'react';
import type { Api, Dage, DagTider, Tidsrum } from './api';
import DinGruppe from './DinGruppe';
import { Card, Spinner } from './App';
import { TIDER } from './config';

const TRIN = 15; // minutter; tidslinjen snapper til et kvarter
const MIN_LAENGDE = 30; // et klik uden at trække giver en time

export const HELLIGDAGE: Record<string, string> = {
  '2026-12-24': 'Juleaften', '2026-12-25': 'Juledag', '2026-12-26': '2. juledag',
  '2026-12-31': 'Nytårsaften', '2027-01-01': 'Nytårsdag',
};

// Dagene i juleferien som 'YYYY-MM-DD' (uden tidszone-besvær: regnes i UTC).
export function ferieDage(): string[] {
  const ud: string[] = [];
  for (let d = new Date(TIDER.fra + 'T00:00:00Z'); d <= new Date(TIDER.til + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) {
    ud.push(d.toISOString().slice(0, 10));
  }
  return ud;
}
const UGEDAG = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
const MDR = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
export const dagNavn = (d: string, kort = false) => {
  const t = new Date(d + 'T00:00:00Z');
  const u = UGEDAG[t.getUTCDay()];
  return `${kort ? u.slice(0, 3) : u[0].toUpperCase() + u.slice(1)} ${t.getUTCDate()}. ${MDR[t.getUTCMonth()]}`;
};
export const kl = (m: number) => `${Math.floor(m / 60)}.${String(m % 60).padStart(2, '0')}`;

// Lægger overlappende tidsrum sammen (noterne bevares).
export function flet(tider: Tidsrum[]): Tidsrum[] {
  const s = [...tider].sort((a, b) => a.fra - b.fra);
  const ud: Tidsrum[] = [];
  for (const t of s) {
    const sidste = ud[ud.length - 1];
    if (sidste && t.fra <= sidste.til) {
      sidste.til = Math.max(sidste.til, t.til);
      if (t.note) sidste.note = sidste.note ? `${sidste.note}, ${t.note}` : t.note;
    } else ud.push({ ...t });
  }
  return ud;
}

type Status = 'henter' | 'gemt' | 'gemmer' | 'fejl' | 'ny';

export default function Tider({ api, name, alene }: { api: Api; name: string; alene?: boolean }) {
  const [dage, setDage] = useState<Dage | null>(null);
  const [bem, setBem] = useState('');
  const [maa, setMaa] = useState(true);
  const [gemtKl, setGemtKl] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>('henter');
  const [fejl, setFejl] = useState<string | null>(null);
  const [faerdig, setFaerdig] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const senest = useRef<{ dage: Dage; bem: string } | null>(null);

  useEffect(() => {
    api.mineTider().then((m) => {
      setDage(m.dage); setBem(m.bemaerkning ?? ''); setMaa(m.maa); setGemtKl(m.updated_at); setStatus(m.updated_at ? 'gemt' : 'ny');
    }).catch((e) => setFejl((e as Error).message));
  }, [api]);

  const gem = async () => {
    if (!senest.current) return;
    const { dage: d, bem: b } = senest.current;
    senest.current = null;
    setStatus('gemmer');
    try {
      setGemtKl(await api.gemTider(d, b));
      setStatus(senest.current ? 'gemmer' : 'gemt');
      setFejl(null);
    } catch (e) {
      setStatus('fejl');
      setFejl((e as Error).message);
    }
  };
  // Gemmer et øjeblik efter sidste ændring.
  const aendr = (d: Dage, b: string) => {
    setDage(d); setBem(b); setFaerdig(false);
    senest.current = { dage: d, bem: b };
    setStatus('gemmer');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(gem, 700);
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  // Gem med det samme, hvis siden lukkes midt i det.
  useEffect(() => {
    const f = () => { if (senest.current) void gem(); };
    addEventListener('pagehide', f);
    return () => removeEventListener('pagehide', f);
  });

  if (fejl && !dage) return <Card className="mx-auto max-w-3xl text-sm text-red-700">{fejl}</Card>;
  if (!dage) return <Spinner />;
  if (!maa) {
    return (
      <Card className="mx-auto max-w-xl text-center">
        <p>Tiderne er kun for elever, der er optaget på Runde 2-træningen.</p>
        <p className="mt-1 text-sm text-slate-500">Har du ansøgt med en anden e-mail? Så log ind med den.</p>
      </Card>
    );
  }

  const alle = ferieDage();
  const saetDag = (d: string, v: DagTider | null) => {
    const ny = { ...dage };
    if (!v || (!v.hele && !v.tider?.length)) delete ny[d]; else ny[d] = v;
    aendr(ny, bem);
  };
  const markeret = alle.filter((d) => dage[d]).length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        {!alene && <a href="#min" className="text-sm text-slate-500 hover:underline">← Min side</a>}
        <h1 className="mt-1 text-2xl font-bold">Mine tider i juleferien</h1>
      </div>

      {/* Mens kun ansøgningen er åben (ONLY_APPLY), er denne side elevens Min side. */}
      {alene && <DinGruppe api={api} />}

      <Card className="space-y-3 border-l-4 border-l-tc">
        <p>
          Hej {name.split(' ')[0]}. Du kommer i en gruppe på 3–5 elever, og I mødes online <b>tre gange á 1,5 time</b> mellem
          20. december og 2. januar. For at finde tider, der passer alle i gruppen, skal vi vide, hvornår du <b>ikke</b> kan.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li><b>Træk</b> hen over en dags tidslinje for at markere, at du skal noget (fx julefrokost, arbejde, rejse).</li>
          <li>Tryk <b>Hele dagen</b>, hvis du ikke kan den dag.</li>
          <li>Alt, du ikke markerer, regner vi med, at du kan. Det gemmes af sig selv.</li>
        </ul>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="font-semibold text-amber-400">Senest {TIDER.frist}</span>
          <GemStatus status={status} kl={gemtKl} />
        </div>
        {fejl && <p className="text-sm text-red-700">{fejl}</p>}
      </Card>

      <div className="space-y-3">
        {alle.map((d) => <Dag key={d} dato={d} v={dage[d]} onChange={(v) => saetDag(d, v)} />)}
      </div>

      <Card className="space-y-3">
        <label className="block">
          <span className="font-semibold">Andet, vi skal vide?</span>
          <span className="block text-sm text-slate-500">Fx "Jeg kan bedst om formiddagen" eller "Jeg vil gerne i gruppe med …"</span>
          <textarea value={bem} maxLength={1000} rows={3} onChange={(e) => aendr(dage, e.target.value)}
            className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-tc focus:ring-2 focus:ring-tc/20" />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-slate-500">
            {markeret ? `Du har markeret noget på ${markeret === 1 ? 'én dag' : `${markeret} dage`}.` : 'Du har ikke markeret noget: så kan du alle dage.'}
          </span>
          <button onClick={() => { if (timer.current) clearTimeout(timer.current); senest.current = { dage, bem }; void gem().then(() => setFaerdig(true)); }}
            className="rounded-xl bg-tc px-5 py-2.5 font-bold text-white hover:bg-tc-dark">Færdig</button>
        </div>
        {faerdig && status === 'gemt' && (
          <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
            Tak! Dine tider er gemt. Du kan altid komme tilbage og rette dem, indtil grupperne er lavet.
          </p>
        )}
      </Card>
    </div>
  );
}

function GemStatus({ status, kl: t }: { status: Status; kl: string | null }) {
  if (status === 'gemmer') return <span className="text-slate-500">Gemmer …</span>;
  if (status === 'fejl') return <span className="text-red-700">Kunne ikke gemme</span>;
  if (status === 'ny' || !t) return <span className="text-slate-500">Ikke gemt endnu</span>;
  const d = new Date(t);
  return <span className="text-emerald-700">✓ Gemt {d.toLocaleString('da-DK', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>;
}

function Dag({ dato, v, onChange }: { dato: string; v: DagTider | undefined; onChange: (v: DagTider | null) => void }) {
  const [valgt, setValgt] = useState<number | null>(null); // indeks i tider, der redigeres
  const tider = v?.tider ?? [];
  const hele = !!v?.hele;
  const fest = HELLIGDAGE[dato];
  const weekend = [0, 6].includes(new Date(dato + 'T00:00:00Z').getUTCDay());

  const tilfoej = (t: Tidsrum) => {
    const ny = flet([...tider, t]);
    onChange({ tider: ny });
    setValgt(ny.findIndex((x) => x.fra <= t.fra && t.fra < x.til));
  };
  const ret = (i: number, t: Tidsrum | null) => {
    const ny = tider.filter((_, j) => j !== i);
    if (t) ny.push(t);
    const f = flet(ny);
    onChange({ tider: f });
    setValgt(t ? f.findIndex((x) => x.fra <= t.fra && t.fra < x.til) : null);
  };

  return (
    <div className={'rounded-2xl border bg-white p-4 shadow-sm ' + (hele ? 'border-rose-300' : 'border-slate-200')}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-36">
          <span className={'font-bold ' + (weekend ? '' : '')}>{dagNavn(dato)}</span>
          {fest && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">{fest}</span>}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {!hele && (
            <button onClick={() => tilfoej({ fra: 12 * 60, til: 14 * 60 })}
              className="rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ring-slate-300 hover:bg-slate-50">+ Tidsrum</button>
          )}
          <button onClick={() => { setValgt(null); onChange(hele ? (tider.length ? { tider } : null) : { hele: true, tider }); }}
            aria-pressed={hele}
            className={'rounded-lg px-3 py-1.5 text-sm font-semibold ' + (hele ? 'bg-rose-400 text-white' : 'ring-1 ring-slate-300 hover:bg-slate-50')}>
            {hele ? '✕ Optaget hele dagen' : 'Hele dagen'}
          </button>
        </div>
      </div>
      <Tidslinje tider={tider} hele={hele} valgt={valgt} onVaelg={setValgt} onNy={tilfoej} />
      {!hele && valgt !== null && tider[valgt] && (
        <Rediger key={`${valgt}-${tider[valgt].fra}-${tider[valgt].til}`} t={tider[valgt]} onGem={(t) => ret(valgt, t)} onSlet={() => ret(valgt, null)} onLuk={() => setValgt(null)} />
      )}
    </div>
  );
}

function Tidslinje({ tider, hele, valgt, onVaelg, onNy }: {
  tider: Tidsrum[]; hele: boolean; valgt: number | null; onVaelg: (i: number | null) => void; onNy: (t: Tidsrum) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [traek, setTraek] = useState<{ a: number; b: number } | null>(null);
  const span = TIDER.slut - TIDER.start;
  const pct = (m: number) => ((m - TIDER.start) / span) * 100;
  // Minuttet under musen; når man trækker mod højre, rundes op, så hele kvarteret under musen kommer med.
  const minut = (x: number, anker?: number) => {
    const r = ref.current!.getBoundingClientRect();
    const m = TIDER.start + ((x - r.left) / r.width) * span;
    const s = (anker !== undefined && m > anker ? Math.ceil : Math.floor)(m / TRIN) * TRIN;
    return Math.min(TIDER.slut, Math.max(TIDER.start, s));
  };
  const timer: number[] = [];
  for (let h = TIDER.start / 60; h <= TIDER.slut / 60; h++) timer.push(h);

  const ned = (e: React.PointerEvent) => {
    if (hele || (e.target as HTMLElement).dataset.blok) return;
    e.preventDefault();
    ref.current!.setPointerCapture(e.pointerId);
    const m = minut(e.clientX);
    setTraek({ a: m, b: m });
    onVaelg(null);
  };
  const flyt = (e: React.PointerEvent) => { if (traek) setTraek({ ...traek, b: minut(e.clientX, traek.a) }); };
  const op = () => {
    if (!traek) return;
    let fra = Math.min(traek.a, traek.b), til = Math.max(traek.a, traek.b);
    if (til - fra < MIN_LAENGDE) { fra = Math.floor(traek.a / 60) * 60; til = Math.min(TIDER.slut, fra + 60); }
    setTraek(null);
    onNy({ fra, til });
  };

  return (
    <div className="mt-3 select-none">
      <div ref={ref} onPointerDown={ned} onPointerMove={flyt} onPointerUp={op} onPointerCancel={() => setTraek(null)}
        className={'relative h-11 touch-none overflow-hidden rounded-lg ring-1 ring-slate-200 ' + (hele ? 'cursor-default' : 'cursor-crosshair')}
        style={{ background: hele ? 'repeating-linear-gradient(135deg, var(--color-rose-200) 0 8px, var(--color-rose-100) 8px 16px)' : 'var(--color-emerald-50)' }}>
        {!hele && timer.slice(1, -1).map((h) => (
          <div key={h} className="pointer-events-none absolute inset-y-0 w-px bg-slate-200" style={{ left: `${pct(h * 60)}%` }} />
        ))}
        {hele && <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm font-semibold text-rose-800">Optaget hele dagen</div>}
        {!hele && tider.map((t, i) => (
          <button key={i} data-blok="1" onClick={() => onVaelg(valgt === i ? null : i)} title={`${kl(t.fra)}–${kl(t.til)}${t.note ? ': ' + t.note : ''}`}
            className={'absolute inset-y-1 overflow-hidden rounded-md px-1.5 text-left text-xs font-semibold text-white ' + (valgt === i ? 'bg-rose-500 ring-2 ring-fg' : 'bg-rose-400 hover:bg-rose-500')}
            style={{ left: `${pct(Math.max(t.fra, TIDER.start))}%`, width: `${pct(Math.min(t.til, TIDER.slut)) - pct(Math.max(t.fra, TIDER.start))}%`, color: '#16161e' }}>
            <span data-blok="1" className="block truncate leading-tight">{kl(t.fra)}–{kl(t.til)}</span>
            {t.note && <span data-blok="1" className="block truncate text-[10px] font-normal leading-tight">{t.note}</span>}
          </button>
        ))}
        {traek && (
          <div className="pointer-events-none absolute inset-y-1 rounded-md bg-rose-400/60 ring-2 ring-rose-400"
            style={{ left: `${pct(Math.min(traek.a, traek.b))}%`, width: `${Math.abs(pct(traek.b) - pct(traek.a))}%` }} />
        )}
      </div>
      <div className="relative mt-1 h-4 text-[10px] text-slate-500">
        {timer.filter((h) => h % 2 === 0).map((h) => (
          <span key={h} className="absolute -translate-x-1/2 tabular-nums" style={{ left: `${pct(h * 60)}%` }}>{h}</span>
        ))}
      </div>
    </div>
  );
}

const MULIGE: number[] = [];
for (let m = TIDER.start; m <= TIDER.slut; m += TRIN) MULIGE.push(m);

function Rediger({ t, onGem, onSlet, onLuk }: { t: Tidsrum; onGem: (t: Tidsrum) => void; onSlet: () => void; onLuk: () => void }) {
  const [note, setNote] = useState(t.note ?? '');
  const sel = 'rounded-lg border border-slate-300 bg-white px-2 py-1.5 tabular-nums outline-none focus:border-tc';
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm">
      <span>Optaget kl.</span>
      <select className={sel} value={t.fra} onChange={(e) => onGem({ ...t, fra: +e.target.value, til: Math.max(t.til, +e.target.value + TRIN), note })}>
        {MULIGE.slice(0, -1).map((m) => <option key={m} value={m}>{kl(m)}</option>)}
      </select>
      <span>–</span>
      <select className={sel} value={t.til} onChange={(e) => onGem({ ...t, til: +e.target.value, fra: Math.min(t.fra, +e.target.value - TRIN), note })}>
        {MULIGE.slice(1).map((m) => <option key={m} value={m}>{kl(m)}</option>)}
      </select>
      <input value={note} maxLength={80} placeholder="Hvad skal du? (valgfrit)" onChange={(e) => setNote(e.target.value)}
        onBlur={() => { if (note !== (t.note ?? '')) onGem({ ...t, note }); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { onGem({ ...t, note }); onLuk(); } }}
        className="min-w-40 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 outline-none focus:border-tc" />
      <button onClick={onSlet} className="rounded-lg px-3 py-1.5 font-semibold text-rose-700 ring-1 ring-rose-300 hover:bg-rose-50">Slet</button>
      <button onClick={() => { if (note !== (t.note ?? '')) onGem({ ...t, note }); onLuk(); }} className="rounded-lg px-3 py-1.5 font-semibold ring-1 ring-slate-300 hover:bg-white">OK</button>
    </div>
  );
}
