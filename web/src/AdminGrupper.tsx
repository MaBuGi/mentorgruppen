// Admin → Grupper: fordel de optagne elever i grupper på 3–5, og vælg gruppens tre mødetider ud fra elevernes tider
// (Min side → Mine tider). Alle starter i "Ikke i en gruppe endnu", også dem, der ansøger efter fristen.
// Flyt en elev: træk kortet hen på en gruppe, eller tryk på kortet og så "Flyt hertil". Når en elev er valgt, viser hver
// gruppe, hvor mange af de tre møder der stadig har en tid, hvor alle kan, hvis eleven kommer med.
// Hvert møde kan sættes til et hvilket som helst tidspunkt: forslagene, "Alle tider" (et gitter over dagene og
// starttiderne med antallet, der ikke kan) eller dag + klokkeslæt. Vælger man en tid, hvor nogen ikke kan, huskes de
// i moeder.trodsN, og mødet flyttes kun automatisk, hvis en anden elev senere ikke kan.
// Mentoren er med til alle møder: tider, der overlapper en anden gruppes møde, eller hvor mentoren selv er optaget
// (Mine tider), får en gul advarsel og foreslås kun, hvis der ikke er andre tider, hvor alle elever kan.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AdminTider as Tider, Api, Dage, Gruppe } from './api';
import { Card, Spinner } from './App';
import { MOEDER, MOEDE_MINUTTER, TIDER, TIDER3, moederFor, svaretTredje, vindue } from './config';
import { HELLIGDAGE, alleDage as alleFerieDage, dagNavn, kl } from './Tider';
import { MAAL, MAAL_FARVE, optaget } from './AdminTider';
import AdminMoedeMail from './AdminMoedeMail';
import { gruppeMoeder, harKonflikt, konflikt, konfliktTekst, type Konflikt, type MoedeRef } from './moeder';

type Elev = Tider[number];
type Moede = (typeof MOEDER)[number];
type Forslag = { dag: string; fra: number; kanIkke: Elev[]; mentor: Konflikt | null };
// Mentorens konflikter for et bestemt møde i en bestemt gruppe (mødet selv tæller ikke med).
type MentorK = (dag: string, fra: number) => Konflikt;
type Mentor = { moeder: MoedeRef[]; mine: Dage | null };
const mentorK = (mt: Mentor, g: number, nr: string): MentorK => (dag, fra) => konflikt(iso(dag, fra), mt.moeder, mt.mine, { g, nr });

const svaret = (e: Elev) => !!e.updated_at;
const fornavn = (e: Elev) => e.name.split(' ')[0];

// Hvem i gruppen kan ikke et møde, der starter `fra` på dagen `dag`? (Elever uden svar regnes som ledige.)
function kanIkke(medl: Elev[], dag: string, fra: number): Elev[] {
  return medl.filter((e) => optaget(e.dage, dag).some((t) => t.fra < fra + MOEDE_MINUTTER && t.til > fra));
}

// De bedste starttider for et møde: færrest, der ikke kan; så tider, mentoren kan; så den foretrukne dag; så kl. 10–20
// og hele timer. Findes der tider, hvor alle kan (også mentoren), foreslås kun dem; ellers kun dem, hvor alle elever kan.
function forslag(medl: Elev[], m: Moede, antal = 3, mk?: MentorK): Forslag[] {
  const alle: (Forslag & { straf: number })[] = [];
  const helst = new Date(m.helst).getTime();
  for (const dag of m.dage) {
    const afstand = Math.abs(new Date(dag).getTime() - helst) / 864e5;
    const v = vindue(dag);
    for (let fra = v.start; fra + MOEDE_MINUTTER <= v.slut; fra += 30) {
      const ki = kanIkke(medl, dag, fra);
      const mentor = mk ? mk(dag, fra) : null;
      const tid = fra < 600 ? (600 - fra) / 60 : fra > 1200 ? (fra - 1200) / 60 : 0;
      alle.push({ dag, fra, kanIkke: ki, mentor, straf: ki.length * 100 + (mentor && harKonflikt(mentor) ? 50 : 0)
        + afstand * 4 + tid * 2 + (fra % 60 ? 0.5 : 0) + Math.abs(fra - 1080) / 600 });
    }
  }
  alle.sort((a, b) => a.straf - b.straf);
  const ud: Forslag[] = [];
  const godt = (f: Forslag) => !f.mentor || !harKonflikt(f.mentor);
  const alleKan = alle.some((f) => f.kanIkke.length === 0);
  const ogMentor = alle.some((f) => f.kanIkke.length === 0 && godt(f));
  for (const f of alle) {
    if ((alleKan && f.kanIkke.length) || (ogMentor && !godt(f))) continue;
    if (ud.some((u) => u.dag === f.dag && Math.abs(u.fra - f.fra) < 180)) continue;
    ud.push(f);
    if (ud.length === antal) break;
  }
  return ud;
}

const tilTekst = (dag: string, fra: number) => `${dagNavn(dag, true)} kl. ${kl(fra)}–${kl(fra + MOEDE_MINUTTER)}`;
const parse = (v: string | undefined) => (v ? { dag: v.slice(0, 10), fra: Number(v.slice(11, 13)) * 60 + Number(v.slice(14, 16)) } : null);
type Nr = Moede['nr'];
const trodsNoegle = (nr: Nr) => `trods${nr}` as const;
// Sæt (eller fjern, med v = null) møde nr; trods = dem, der ikke kan på den valgte tid, og som mentoren har godtaget.
function medMoede(g: Gruppe, nr: Nr, v: string | null, trods: number[] = []): Gruppe {
  const moeder = { ...g.moeder };
  if (v) moeder[nr] = v; else delete moeder[nr];
  if (v && trods.length) moeder[trodsNoegle(nr)] = trods; else delete moeder[trodsNoegle(nr)];
  return { ...g, moeder };
}
const iso = (dag: string, fra: number) => `${dag}T${String(Math.floor(fra / 60)).padStart(2, '0')}:${String(fra % 60).padStart(2, '0')}`;

export default function AdminGrupper({ api }: { api: Api }) {
  const [elever, setElever] = useState<Tider | null>(null);
  const [grupper, setGrupper] = useState<Gruppe[] | null>(null);
  const [mine, setMine] = useState<Dage | null>(null); // mentorens egne tider (Mine tider)
  const [fejl, setFejl] = useState<string | null>(null);
  const [valgt, setValgt] = useState<number | null>(null); // ansøgningens id
  const [kopieret, setKopieret] = useState(false);
  const [mail, setMail] = useState(false); // Mødetider-mailen (forhåndsvisning og send)

  const hent = useCallback(() => Promise.all([api.adminTider(), api.adminGrupper(), api.mineTider().then((m) => m.dage).catch(() => null)])
    .then(([e, g, mt]) => { setElever(e); setGrupper(g); setMine(mt); })
    .catch((e) => setFejl((e as Error).message)), [api]);
  useEffect(() => {
    void hent();
    const t = setInterval(hent, 60_000);
    addEventListener('focus', hent);
    return () => { clearInterval(t); removeEventListener('focus', hent); };
  }, [hent]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setValgt(null); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, []);

  const run = (f: () => Promise<unknown>) => { setFejl(null); return f().then(hent).catch((e) => setFejl((e as Error).message)); };
  const flyt = (app: number, gruppe: number | null) => {
    setValgt(null);
    // Straks på skærmen; serveren bekræfter ved næste hentning.
    setGrupper((gs) => gs && gs.map((g) => ({ ...g, medlemmer: [...g.medlemmer.filter((m) => m !== app), ...(g.id === gruppe ? [app] : [])] })));
    void run(() => api.adminGruppeFlyt(app, gruppe));
  };
  const gem = (g: Gruppe) => {
    setGrupper((gs) => gs && gs.map((x) => (x.id === g.id ? g : x)));
    void run(() => api.adminGruppeGem(g));
  };

  const byId = useMemo(() => new Map((elever ?? []).map((e) => [e.id, e])), [elever]);

  // Når en elev har markeret nye tider, så en valgt mødetid ikke længere passer alle, flyttes mødet automatisk til den
  // bedste tid, hvor alle kan (hvis der er en). Kører, hver gang tiderne hentes (hvert minut, mens siden er åben).
  const retter = useRef(false);
  const [flyttet, setFlyttet] = useState<Record<string, string>>({}); // `${gruppe}:${møde}` -> hvorfor
  useEffect(() => {
    if (!elever || !grupper || retter.current) return;
    const nye: Gruppe[] = [];
    const hvorfor: Record<string, string> = {};
    let alleM = gruppeMoeder(grupper); // opdateres, når et møde flyttes, så to grupper ikke flyttes oven i hinanden
    for (const g of grupper) {
      const medl = g.medlemmer.map((m) => byId.get(m)).filter((e): e is Elev => !!e);
      let ny = g;
      for (const m of moederFor(g.moeder)) {
        const p = parse(g.moeder[m.nr]);
        if (!p) continue;
        const trods = g.moeder[trodsNoegle(m.nr)] ?? [];
        const ki = kanIkke(medl, p.dag, p.fra).filter((e) => !trods.includes(e.id)); // kun nye konflikter
        if (!ki.length) continue;
        const bedst = forslag(medl, m, 1, mentorK({ moeder: alleM, mine }, g.id, m.nr))[0];
        if (!bedst || bedst.kanIkke.length) continue; // ingen tid, hvor alle kan: behold den valgte
        ny = medMoede(ny, m.nr, iso(bedst.dag, bedst.fra));
        alleM = alleM.map((x) => (x.g === g.id && x.nr === m.nr ? { ...x, t: iso(bedst.dag, bedst.fra) } : x));
        hvorfor[`${g.id}:${m.nr}`] = `Flyttet fra ${tilTekst(p.dag, p.fra)}, fordi ${ki.map(fornavn).join(', ')} ikke kan`;
      }
      if (ny !== g) nye.push(ny);
    }
    if (!nye.length) return;
    retter.current = true;
    setFlyttet((f) => ({ ...f, ...hvorfor }));
    Promise.all(nye.map((g) => api.adminGruppeGem(g)))
      .then(hent).catch((e) => setFejl((e as Error).message))
      .finally(() => { retter.current = false; });
  }, [elever, grupper, byId, api, hent, mine]);
  if (fejl && !elever) return <Card className="text-sm text-red-700">{fejl}</Card>;
  if (!elever || !grupper) return <Spinner />;

  const iGruppe = new Map<number, number>();
  for (const g of grupper) for (const m of g.medlemmer) iGruppe.set(m, g.id);
  const uden = elever.filter((e) => !iGruppe.has(e.id));
  const valgtElev = valgt !== null ? byId.get(valgt) ?? null : null;
  const medlemmer = (g: Gruppe) => g.medlemmer.map((m) => byId.get(m)).filter((e): e is Elev => !!e);
  const mt: Mentor = { moeder: gruppeMoeder(grupper), mine };
  const mentorKonflikter = mt.moeder.filter((m) => harKonflikt(konflikt(m.t, mt.moeder, mine, m))).length;

  const nyGruppe = () => run(() => api.adminGruppeNy(`Gruppe ${grupper.length + 1}`));
  const kopier = () => {
    const tekst = grupper.map((g) => [
      g.navn,
      ...medlemmer(g).map((e) => `  ${e.name} <${e.email}>`),
      ...MOEDER.map((m) => { const p = parse(g.moeder[m.nr]); return `  ${m.navn}: ${p ? tilTekst(p.dag, p.fra) : 'ikke valgt'}`; }),
    ].join('\n')).join('\n\n');
    void navigator.clipboard.writeText(tekst).then(() => { setKopieret(true); setTimeout(() => setKopieret(false), 2000); });
  };

  return (
    <div className="space-y-5">
      <Card className="space-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 className="text-lg font-bold">Grupper</h2>
          <span className="text-sm text-slate-500">
            <b className="tabular-nums text-fg">{elever.length - uden.length}</b> af <b className="tabular-nums text-fg">{elever.length}</b> elever er i en gruppe
          </span>
          <div className="ml-auto flex gap-2">
            {grupper.length > 0 && (
              <button onClick={() => setMail(!mail)} aria-pressed={mail}
                className={'rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ' + (mail ? 'bg-tc text-white ring-tc' : 'ring-slate-300 hover:bg-slate-50')}>
                ✉ Mødetider-mail
              </button>
            )}
            {grupper.length > 0 && (
              <button onClick={kopier} className="rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ring-slate-300 hover:bg-slate-50">
                {kopieret ? 'Kopieret ✓' : 'Kopiér oversigt'}
              </button>
            )}
            <button onClick={() => void nyGruppe()} className="rounded-lg bg-tc px-3 py-1.5 text-sm font-semibold text-white hover:bg-tc-dark">+ Ny gruppe</button>
          </div>
        </div>
        <p className="text-sm text-slate-500">
          Træk en elev hen på en gruppe, eller tryk på eleven og så <b>Flyt hertil</b>. Møderne varer {String(MOEDE_MINUTTER / 60).replace('.', ',')} time
          {' '}og ligger {MOEDER.map((m) => `${Number(m.dage[0].slice(8))}.–${Number(m.dage[m.dage.length - 1].slice(8))}/${Number(m.dage[0].slice(5, 7))}`).join(', ')}.
          {' '}Grupper uden en tid til 3. møde får det 3.–8. januar (hverdage kl. 16–20), og deres elever markerer de dage på Mine tider.
          {' '}Elever, der ikke har svaret, regnes som ledige. Forslagene opdateres, når nogen markerer nye tider, og
          {' '}en valgt mødetid, som en elev ikke længere kan, flyttes automatisk til en tid, hvor alle kan (hvis der er en).
          {' '}<b>Alle tider</b> viser hver dag og starttid med antallet, der ikke kan, og du kan vælge et hvilket som helst tidspunkt;
          {' '}vælger du en tid, hvor nogen ikke kan, bliver den stående.
          {' '}<span className="text-amber-500">Gul</span> = du kan ikke selv: mødet overlapper en anden gruppes møde, eller du har
          {' '}markeret dig optaget under <a href="#min/tider" className="underline">Mine tider</a>.
        </p>
        {mentorKonflikter > 0 && (
          <p className="text-sm font-semibold text-amber-500">
            ⚠ Du kan ikke være med til {mentorKonflikter === 1 ? 'ét af de valgte møder' : `${mentorKonflikter} af de valgte møder`} (se de gule nedenfor).
          </p>
        )}
        {fejl && <p className="text-sm text-red-700">{fejl}</p>}
      </Card>

      {mail && <Card><AdminMoedeMail api={api} grupper={grupper} elever={elever} onLuk={() => setMail(false)} /></Card>}

      <Spand titel="Ikke i en gruppe endnu" antal={uden.length} onDrop={(a) => flyt(a, null)}
        knap={valgtElev && iGruppe.has(valgtElev.id) ? <button onClick={() => flyt(valgtElev.id, null)} className="rounded-lg bg-tc px-3 py-1 text-sm font-semibold text-white">Tag {fornavn(valgtElev)} ud af gruppen</button> : null}>
        {uden.length === 0 ? <p className="text-sm text-slate-500">Alle er i en gruppe.</p> : (
          <div className="flex flex-wrap gap-2">
            {uden.map((e) => <ElevKort key={e.id} e={e} valgt={valgt === e.id} onVaelg={() => setValgt(valgt === e.id ? null : e.id)} />)}
          </div>
        )}
      </Spand>

      <div className="grid gap-4 lg:grid-cols-2">
        {grupper.map((g) => (
          <GruppeKort key={g.id} g={g} medl={medlemmer(g)} valgt={valgt} valgtElev={valgtElev && iGruppe.get(valgtElev.id) !== g.id ? valgtElev : null}
            onVaelg={(id) => setValgt(valgt === id ? null : id)} onFlyt={(a) => flyt(a, g.id)} onUd={(a) => flyt(a, null)} onGem={gem}
            onSlet={() => void run(() => api.adminGruppeSlet(g.id))} flyttet={flyttet} mt={mt} />
        ))}
      </div>
      {grupper.length === 0 && <p className="text-center text-sm text-slate-500">Ingen grupper endnu. Tryk <b>+ Ny gruppe</b>.</p>}
    </div>
  );
}

// En boks, man kan trække elever hen på.
function Spand({ titel, antal, onDrop, knap, children, className }: {
  titel: React.ReactNode; antal?: number; onDrop: (app: number) => void; knap?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  const [over, setOver] = useState(false);
  return (
    <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const a = Number(e.dataTransfer.getData('text/plain')); if (a) onDrop(a); }}
      className={'rounded-xl border bg-white p-4 shadow-sm transition ' + (over ? 'border-tc ring-2 ring-tc/40' : 'border-slate-200') + ' ' + (className ?? '')}>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="font-bold">{titel}</h3>
        {antal !== undefined && <span className="text-sm text-slate-500 tabular-nums">{antal}</span>}
        <div className="ml-auto">{knap}</div>
      </div>
      {children}
    </div>
  );
}

function ElevKort({ e, valgt, onVaelg, onFjern }: { e: Elev; valgt: boolean; onVaelg: () => void; onFjern?: () => void }) {
  return (
    <div draggable onDragStart={(ev) => { ev.dataTransfer.setData('text/plain', String(e.id)); ev.dataTransfer.effectAllowed = 'move'; }}
      onClick={onVaelg} title={[e.email, e.bemaerkning ? `“${e.bemaerkning}”` : ''].filter(Boolean).join('\n')}
      className={'flex cursor-grab select-none items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm ring-1 transition active:cursor-grabbing '
        + (valgt ? 'bg-tc-light ring-2 ring-tc' : 'ring-slate-300 hover:bg-slate-50')}>
      {e.goal && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: MAAL_FARVE[e.goal] }} title={`Mål: opg. ${MAAL[e.goal]}`} />}
      <span className={'font-semibold ' + (svaret(e) ? '' : 'opacity-60')}>{e.name}</span>
      <span className="text-xs text-slate-500">{e.grade}{!svaret(e) && ' · ingen tider'}</span>
      {onFjern && (
        <button onClick={(ev) => { ev.stopPropagation(); onFjern(); }} aria-label={`Tag ${e.name} ud af gruppen`}
          className="-mr-1 rounded px-1 text-slate-500 hover:bg-slate-100 hover:text-fg">×</button>
      )}
    </div>
  );
}

function GruppeKort({ g, medl, valgt, valgtElev, onVaelg, onFlyt, onUd, onGem, onSlet, flyttet, mt }: {
  g: Gruppe; medl: Elev[]; valgt: number | null; valgtElev: Elev | null; onVaelg: (id: number) => void; onFlyt: (app: number) => void; onUd: (app: number) => void;
  onGem: (g: Gruppe) => void; onSlet: () => void; flyttet: Record<string, string>; mt: Mentor;
}) {
  const [navn, setNavn] = useState(g.navn);
  useEffect(() => setNavn(g.navn), [g.navn]);
  const [sletter, setSletter] = useState(false);
  // Med den valgte elev: hvor mange møder har stadig en tid, hvor alle kan?
  // Er mødetiden allerede valgt, tæller kun den; ellers den bedste tid for gruppen med eleven.
  const passer = valgtElev ? moederFor(g.moeder).filter((m) => {
    const p = parse(g.moeder[m.nr]);
    return p ? kanIkke([valgtElev], p.dag, p.fra).length === 0 : forslag([...medl, valgtElev], m, 1)[0]?.kanIkke.length === 0;
  }).length : null;
  const str = medl.length < 3 || medl.length > 5 ? 'text-amber-400' : 'text-slate-500';

  return (
    <Spand onDrop={onFlyt} className={valgtElev ? 'border-dashed' : ''}
      titel={
        <input value={navn} onChange={(e) => setNavn(e.target.value)} onBlur={() => { if (navn.trim() && navn !== g.navn) onGem({ ...g, navn: navn.trim() }); }}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
          className="w-40 rounded bg-transparent px-1 font-bold outline-none hover:ring-1 hover:ring-slate-300 focus:ring-2 focus:ring-tc" aria-label="Gruppens navn" />
      }
      knap={
        <div className="flex items-center gap-2">
          <span className={'text-sm tabular-nums ' + str}>{medl.length} {medl.length === 1 ? 'elev' : 'elever'}</span>
          {valgtElev && (
            <button onClick={() => onFlyt(valgtElev.id)}
              className={'rounded-lg px-3 py-1 text-sm font-semibold text-white ' + (passer === 3 ? 'bg-emerald-600' : passer === 0 ? 'bg-rose-500' : 'bg-tc')}>
              Flyt {fornavn(valgtElev)} hertil · {passer}/3 møder passer
            </button>
          )}
        </div>
      }>
      <div className="flex flex-wrap gap-2">
        {medl.map((e) => <ElevKort key={e.id} e={e} valgt={valgt === e.id} onVaelg={() => onVaelg(e.id)} onFjern={() => onUd(e.id)} />)}
        {medl.length === 0 && <p className="text-sm text-slate-500">Træk elever herhen.</p>}
      </div>
      {medl.length > 0 && (
        <div className="mt-4 space-y-2 border-t border-slate-200 pt-3">
          {moederFor(g.moeder).map((m) => <MoedeRaekke key={m.nr} m={m} medl={medl} valgt={g.moeder[m.nr]} trods={g.moeder[trodsNoegle(m.nr)] ?? []}
            flyttet={flyttet[`${g.id}:${m.nr}`]} mk={mentorK(mt, g.id, m.nr)}
            onValg={(v) => {
              const p = parse(v ?? undefined);
              onGem(medMoede(g, m.nr, v, p ? kanIkke(medl, p.dag, p.fra).map((e) => e.id) : []));
            }} />)}
        </div>
      )}
      <div className="mt-3 text-right">
        {sletter ? (
          <span className="text-sm">
            Slet {g.navn}? Eleverne bliver uden gruppe.{' '}
            <button onClick={() => setSletter(false)} className="rounded px-2 py-0.5 font-semibold ring-1 ring-slate-300">Nej</button>{' '}
            <button onClick={onSlet} className="rounded px-2 py-0.5 font-semibold text-rose-400 hover:underline">Slet</button>
          </span>
        ) : (
          <button onClick={() => setSletter(true)} className="text-xs text-slate-500 hover:text-rose-400 hover:underline">Slet gruppen</button>
        )}
      </div>
    </Spand>
  );
}

function MoedeRaekke({ m, medl, valgt, trods, flyttet, mk, onValg }: {
  m: Moede; medl: Elev[]; valgt: string | undefined; trods: number[]; flyttet?: string; mk: MentorK; onValg: (v: string | null) => void;
}) {
  const [aaben, setAaben] = useState(false);
  const p = parse(valgt);
  const navne = (es: Elev[]) => es.map(fornavn).join(', ');
  const vaelg = (v: string) => { setAaben(false); onValg(v); };
  const knap = (
    <button onClick={() => setAaben(!aaben)} className="text-xs text-slate-500 hover:underline">{aaben ? 'Luk' : 'Alle tider'}</button>
  );

  let linje: React.ReactNode;
  if (p) {
    const ki = kanIkke(medl, p.dag, p.fra);
    const nye = ki.filter((e) => !trods.includes(e.id));
    const mentor = mk(p.dag, p.fra);
    linje = (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="w-16 shrink-0 font-semibold">{m.navn}</span>
        <span className="font-semibold">{tilTekst(p.dag, p.fra)}</span>
        {ki.length
          ? <span className="text-rose-400">{navne(ki)} kan ikke{!nye.length && <span className="text-slate-500"> (valgt alligevel)</span>}</span>
          : <span className="text-emerald-500">alle kan ✓</span>}
        <span className="ml-auto flex gap-3">
          {knap}
          <button onClick={() => onValg(null)} className="text-xs text-slate-500 hover:underline">Skift</button>
        </span>
        {harKonflikt(mentor) && <span className="w-full pl-[4.75rem] text-xs font-semibold text-amber-500">⚠ Du kan ikke: {konfliktTekst(mentor)}</span>}
        {flyttet && <span className="w-full pl-[4.75rem] text-xs text-amber-500">{flyttet}</span>}
      </div>
    );
  } else {
    const fs = forslag(medl, m, 3, mk);
    const mangler = medl.filter((e) => !svaretTredje(e.updated_at));
    linje = (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
        <span className="w-16 shrink-0 font-semibold">{m.navn}</span>
        {fs.map((f) => (
          <button key={f.dag + f.fra} onClick={() => onValg(iso(f.dag, f.fra))}
            title={(f.kanIkke.length ? `${navne(f.kanIkke)} kan ikke` : 'Alle elever kan') + (f.mentor && harKonflikt(f.mentor) ? `\nDu kan ikke: ${konfliktTekst(f.mentor)}` : '')}
            className={'rounded-lg px-2 py-1 ring-1 hover:bg-slate-50 ' + (f.kanIkke.length ? 'ring-rose-400/60' : f.mentor && harKonflikt(f.mentor) ? 'ring-amber-400' : 'ring-emerald-500/60')}>
            {f.mentor && harKonflikt(f.mentor) && <span className="mr-1 text-amber-500">⚠</span>}
            {dagNavn(f.dag, true)} {kl(f.fra)}
            {f.kanIkke.length > 0 && <span className="ml-1 text-xs text-rose-400">−{navne(f.kanIkke)}</span>}
          </button>
        ))}
        {knap}
        {m.dage[0] === TIDER3.fra && (mangler.length
          ? <span className="w-full pl-[4.75rem] text-xs text-amber-500">Har ikke svaret på 3.–8. januar: {navne(mangler)}</span>
          : <span className="w-full pl-[4.75rem] text-xs text-emerald-500">Alle har svaret på 3.–8. januar ✓</span>)}
      </div>
    );
  }
  return (
    <div>
      {linje}
      {aaben && <AlleTider m={m} medl={medl} valgt={p} onValg={vaelg} mk={mk} />}
    </div>
  );
}

const farve = (n: number, i: number) => (n === 0 ? 'bg-emerald-500/70 text-white' : n === 1 ? 'bg-amber-400/70 text-black'
  : n <= Math.max(2, i / 2) ? 'bg-rose-500/60 text-white' : 'bg-rose-700/70 text-white');

// Alle tider for et møde: hver dag × hver halve time (start), med antallet i gruppen, der ikke kan (tomt = alle kan).
// Tryk på en celle for at vælge den. Nederst kan man vælge et vilkårligt tidspunkt (også på andre dage i ferien).
function AlleTider({ m, medl, valgt, onValg, mk }: {
  m: Moede; medl: Elev[]; valgt: { dag: string; fra: number } | null; onValg: (v: string) => void; mk: MentorK;
}) {
  const [alleDage, setAlleDage] = useState(() => !!valgt && !m.dage.includes(valgt.dag));
  const dage = alleDage ? alleFerieDage() : m.dage;
  const starter: number[] = [];
  for (let fra = TIDER.start; fra + MOEDE_MINUTTER <= TIDER.slut; fra += 30) starter.push(fra);
  const [dag, setDag] = useState(valgt?.dag ?? m.helst);
  const [tid, setTid] = useState(valgt ? `${String(Math.floor(valgt.fra / 60)).padStart(2, '0')}:${String(valgt.fra % 60).padStart(2, '0')}` : '19:00');
  const fra = Number(tid.slice(0, 2)) * 60 + Number(tid.slice(3, 5));
  const ki = tid ? kanIkke(medl, dag, fra) : [];
  const mkValgt = tid ? mk(dag, fra) : null;
  const navne = (es: Elev[]) => es.map(fornavn).join(', ');

  return (
    <div className="mt-2 space-y-2 rounded-lg bg-slate-50 p-2">
      <div className="overflow-x-auto">
        <table className="border-separate border-spacing-0.5 text-[10px]">
          <thead>
            <tr>
              <th />
              {starter.map((f) => <th key={f} className="w-5 text-left font-normal text-slate-500">{f % 60 ? '' : f / 60}</th>)}
            </tr>
          </thead>
          <tbody>
            {dage.map((d) => (
              <tr key={d}>
                <th className={'whitespace-nowrap pr-1 text-left font-semibold ' + (m.dage.includes(d) ? '' : 'text-slate-500')}
                  title={HELLIGDAGE[d]}>{dagNavn(d, true)}{HELLIGDAGE[d] ? ' *' : ''}</th>
                {starter.map((f) => {
                  const v = vindue(d);
                  if (f < v.start || f + MOEDE_MINUTTER > v.slut) return <td key={f} />; // uden for dagens tidsrum
                  const k = kanIkke(medl, d, f);
                  const er = valgt?.dag === d && valgt.fra === f;
                  const mkC = mk(d, f);
                  const gul = harKonflikt(mkC);
                  return (
                    <td key={f} className="p-0">
                      <button onClick={() => onValg(iso(d, f))}
                        title={`${tilTekst(d, f)}: ${k.length ? `${navne(k)} kan ikke` : 'alle elever kan'}${gul ? `\nDu kan ikke: ${konfliktTekst(mkC)}` : ''}`}
                        style={gul ? { backgroundImage: 'repeating-linear-gradient(135deg, rgba(0,0,0,.55) 0 2px, transparent 2px 5px)' } : undefined}
                        className={'h-5 w-5 rounded-sm font-semibold tabular-nums hover:ring-2 hover:ring-tc ' + farve(k.length, medl.length)
                          + (er ? ' ring-2 ring-fg' : '')}>
                        {k.length || ''}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
        <span>Tallet = antal, der ikke kan; hold musen over en celle for at se hvem. Kolonnerne er starttider. <span className="text-amber-500">Skraveret</span> = du kan ikke selv (andet gruppemøde, eller du er optaget).</span>
        <label className="flex items-center gap-1"><input type="checkbox" checked={alleDage} onChange={(e) => setAlleDage(e.target.checked)} /> alle dage i ferien</label>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-xs text-slate-500">Andet tidspunkt:</span>
        <select value={dag} onChange={(e) => setDag(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1">
          {[...m.dage, ...alleFerieDage().filter((d) => !m.dage.includes(d))].map((d) => (
            <option key={d} value={d}>{dagNavn(d, true)}{HELLIGDAGE[d] ? ` (${HELLIGDAGE[d]})` : ''}</option>
          ))}
        </select>
        <input type="time" step={300} value={tid} onChange={(e) => setTid(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1" />
        <span className={ki.length ? 'text-rose-400' : 'text-emerald-500'}>{ki.length ? `${navne(ki)} kan ikke` : 'alle kan'}</span>
        {mkValgt && harKonflikt(mkValgt) && <span className="text-amber-500">⚠ du kan ikke: {konfliktTekst(mkValgt)}</span>}
        <button disabled={!tid} onClick={() => onValg(iso(dag, fra))} className="rounded-lg bg-tc px-3 py-1 font-semibold text-white disabled:opacity-60">Vælg</button>
      </div>
    </div>
  );
}
