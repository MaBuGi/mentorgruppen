// Admin → Videoer: læg videoer op til fanen Koncepter, vælg opgaverne rundt om dem, ret undertekster, og læs kommentarerne.
// Store filer (OBS) komprimeres i browseren først, for Supabase tager højst 50 MB pr. fil. Nye videoer er skjult.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Api, KVideo, KVideoVisninger, R2Problem } from './api';
import { Card, Spinner } from './App';
import { compressImage, fmtBytes } from './image';
import Afspiller, { tid } from './koncepter/Afspiller';
import Kommentarer from './koncepter/Kommentarer';
import { FELTER, KONCEPTER, NIVEAU, feltFarve, koncept } from './koncepter/data';
import { MUSIK, musik as findMusik, naesteMusik } from './koncepter/musik';
import { useObjektUrl } from './koncepter/objektUrl';
import { sorter, useFil } from './koncepter/Videoer';
import { tilVtt } from './koncepter/vtt';
import { KanIkkeKomprimere, MAX_VIDEO } from './videograense';

const felt = 'w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-tc';
const knap = 'rounded-lg px-3 py-2 text-sm font-semibold ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-40';
const primaer = 'rounded-lg bg-tc px-4 py-2 text-sm font-bold text-white hover:bg-tc-dark disabled:opacity-40';

export default function AdminVideoer({ api }: { api: Api }) {
  const [videoer, setVideoer] = useState<KVideo[] | null>(null);
  const [visninger, setVisninger] = useState<KVideoVisninger[] | null>(null); // null = kunne ikke hentes
  const [probs, setProbs] = useState<R2Problem[]>([]);
  const [fejl, setFejl] = useState<string | null>(null);
  const [ret, setRet] = useState<number | 'ny' | null>(null);
  const hent = useCallback(async () => {
    try {
      const [v, p, s] = await Promise.all([api.kVideoer(), api.r2Problems(), api.adminKVideoVisninger().catch(() => null)]);
      setVisninger(s);
      setVideoer(sorter(v)); setProbs(p.filter((x) => x.concept).sort((a, b) => a.nr - b.nr)); setFejl(null);
    } catch (e) { setFejl((e as Error).message); }
  }, [api]);
  useEffect(() => { void hent(); }, [hent]);
  if (!videoer) return fejl ? <Card className="text-sm text-red-700">{fejl}</Card> : <Spinner />;
  const faerdig = async () => { setRet(null); await hent(); };
  return (
    <div className="space-y-4">
      {fejl && <Card className="text-sm text-red-700">{fejl}</Card>}
      {ret === 'ny' ? <Formular api={api} probs={probs} nyMusik={naesteMusik(videoer.map((x) => x.musik))} onFaerdig={faerdig} onLuk={() => setRet(null)} />
        : <button className={primaer} disabled={ret !== null} onClick={() => setRet('ny')}>+ Ny video</button>}
      {!videoer.length && ret !== 'ny' && <Card><p className="text-sm">Der er ingen videoer endnu.</p></Card>}
      {videoer.map((v) => (ret === v.id
        ? <Formular key={v.id} api={api} probs={probs} v={v} onFaerdig={faerdig} onLuk={() => setRet(null)} />
        : <Linje key={v.id} api={api} v={v} set={visninger && (visninger.find((s) => s.video_id === v.id) ?? { video_id: v.id, startet: 0, faerdig: 0 })} kanRettes={ret === null} onRet={() => setRet(v.id)} onAendret={hent} />))}
    </div>
  );
}

const uden = ({ id: _i, oprettet: _o, ...v }: KVideo) => v;

function Linje({ api, v, set, kanRettes, onRet, onAendret }: { api: Api; v: KVideo; set: KVideoVisninger | null; kanRettes: boolean; onRet: () => void; onAendret: () => Promise<void> }) {
  const billede = useFil(api, v.miniature);
  const [slet, setSlet] = useState(false);
  const [vis, setVis] = useState(false);
  const [optaget, setOptaget] = useState(false);
  const [fejl, setFejl] = useState<string | null>(null);
  const goer = async (f: () => Promise<unknown>) => {
    setOptaget(true); setFejl(null);
    try { await f(); await onAendret(); } catch (e) { setFejl((e as Error).message); } finally { setOptaget(false); setSlet(false); }
  };
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-4">
        <div className="aspect-video w-40 shrink-0 overflow-hidden rounded-lg bg-[#1a1b26]">{billede && <img src={billede} alt="" className="h-full w-full object-cover" />}</div>
        <div className="min-w-0 flex-1">
          <a href={`#koncepter/${v.id}`} className="font-bold hover:underline">{v.titel}</a>
          <p className="text-xs text-slate-500">{koncept(v.koncept)?.navn ?? v.koncept} · {tid(v.varighed)} · {v.undertekster ? 'undertekster' : 'ingen undertekster'} · {findMusik(v.musik)?.titel ?? 'ingen musik'}</p>
          <p className="mt-1 text-sm" title="Set = mindst 80 % af videoen er afspillet. Hver elev tæller én gang, og mentorer tæller ikke med.">
            {set ? <><b>Set af {set.faerdig} {set.faerdig === 1 ? 'elev' : 'elever'}</b> · startet af {set.startet}</> : 'Antal visninger kunne ikke hentes.'}
          </p>
          <span className={'mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-bold ' + (v.synlig ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800')}>{v.synlig ? 'Vises for elever' : 'Skjult for elever'}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={v.synlig ? knap : primaer} disabled={optaget} onClick={() => void goer(() => api.adminKVideoGem(v.id, { ...uden(v), synlig: !v.synlig }))}>{v.synlig ? 'Skjul' : 'Vis for elever'}</button>
          <button className={knap} aria-expanded={vis} onClick={() => setVis(!vis)}>Kommentarer</button>
          <button className={knap} disabled={!kanRettes} onClick={onRet}>Ret</button>
          {slet ? (
            <span className="flex items-center gap-2 text-sm">Slet video og kommentarer?
              <button className="font-bold text-red-700" disabled={optaget} onClick={() => void goer(() => api.adminKVideoSlet(v.id))}>Ja, slet</button>
              <button onClick={() => setSlet(false)}>Behold</button>
            </span>
          ) : <button className={knap} onClick={() => setSlet(true)}>Slet</button>}
        </div>
      </div>
      {fejl && <p className="mt-3 text-sm text-red-700">{fejl}</p>}
      {vis && <div className="mt-4 border-t border-slate-200 pt-4"><Kommentarer api={api} video={v.id} staff kunLaes /></div>}
    </Card>
  );
}

async function billedeFra(v: HTMLVideoElement): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = 1280; c.height = Math.round((1280 * v.videoHeight) / v.videoWidth);
  c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
  const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.85));
  if (!b) throw new Error('Billedet kunne ikke laves.');
  return b;
}

function Formular({ api, probs, v, nyMusik = '', onFaerdig, onLuk }: { api: Api; probs: R2Problem[]; v?: KVideo; nyMusik?: string; onFaerdig: () => Promise<void>; onLuk: () => void }) {
  const [fil, setFil] = useState<File | null>(null);
  const [konceptId, setKonceptId] = useState(v?.koncept ?? '');
  const [titel, setTitel] = useState(v?.titel ?? '');
  const [beskrivelse, setBeskrivelse] = useState(v?.beskrivelse ?? '');
  const [tekster, setTekster] = useState(v?.undertekster ?? '');
  const [musik, setMusik] = useState<string>(v ? v.musik ?? '' : nyMusik);
  const [opgaver, setOpgaver] = useState<string[]>(v?.opgaver ?? []);
  const [loeser, setLoeser] = useState<string[]>(v?.loeser ?? []);
  const [nr, setNr] = useState(v?.nr ?? 0);
  const [fra, setFra] = useState(0);
  const [til, setTil] = useState<number | null>(null);
  const [laengde, setLaengde] = useState(0);
  const [mini, setMini] = useState<Blob | null>(null);
  const [trin, setTrin] = useState<string | null>(null); // hvad der sker lige nu; null = klar
  const [pct, setPct] = useState<number | null>(null);
  const [fejl, setFejl] = useState<string | null>(null);
  const [kanIkke, setKanIkke] = useState(false);
  const afbryd = useRef<AbortController | null>(null);
  const afspil = useRef<HTMLVideoElement | null>(null);

  const gammel = useFil(api, fil ? null : v?.fil ?? null);
  const nyUrl = useObjektUrl(fil);
  const miniUrl = useObjektUrl(mini);
  const gammelMini = useFil(api, v?.miniature ?? null);
  const src = nyUrl ?? gammel;
  const vtt = useMemo(() => { try { return { tekst: tilVtt(tekster), fejl: null }; } catch (e) { return { tekst: null, fejl: (e as Error).message }; } }, [tekster]);

  // Advar, hvis siden lukkes midt i det hele, og stop komprimeringen, hvis man går et andet sted hen.
  useEffect(() => {
    if (!trin) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', f);
    return () => removeEventListener('beforeunload', f);
  }, [trin]);
  useEffect(() => () => afbryd.current?.abort(), []);

  const vaelgFil = (f: File | undefined) => {
    if (!f) return;
    setFil(f); setFra(0); setTil(null); setMini(null); setFejl(null); setKanIkke(false);
  };
  const iKoncept = probs.filter((p) => p.concept === konceptId);
  const skift = (id: string) => (o: string[]) => (o.includes(id) ? o.filter((x) => x !== id) : o.length < 8 ? [...o, id] : o);
  const klar = konceptId && titel.trim() && src && !vtt.fejl && (laengde > 0 || !fil);

  const gem = async () => {
    setFejl(null);
    const lagtOp: string[] = [];
    const ctrl = new AbortController();
    afbryd.current = ctrl;
    try {
      let { fil: filSti, miniature, varighed } = v ?? { fil: '', miniature: null as string | null, varighed: 0 };
      let billede = mini;
      if (fil) {
        const slut = til ?? laengde;
        if (slut <= fra) throw new Error('"Slut" skal være efter "Start".');
        const klippet = fra > 0 || slut < laengde - 0.1;
        // En fil, der allerede er lille nok (fx komprimeret med ffmpeg), lægges op, som den er.
        const smaa = fil.type === 'video/mp4' && fil.size <= MAX_VIDEO && (fil.size * 8) / laengde < 600_000;
        let blob: Blob = fil;
        varighed = laengde;
        if (!billede) { setTrin('Laver miniature'); billede = await billedeFra(afspil.current!); }
        if (klippet || !smaa) {
          setTrin('Komprimerer'); setPct(0);
          const { komprimer } = await import('./komprimer');
          const r = await komprimer(fil, { fra, til: slut, fremdrift: setPct, afbryd: ctrl.signal });
          blob = r.fil; varighed = r.varighed;
        }
        setPct(null);
        if (blob.size > MAX_VIDEO) throw new Error(`Videoen fylder ${fmtBytes(blob.size)}, og grænsen er 50 MB. Del den op i to.`);
        setTrin(`Lægger videoen op (${fmtBytes(blob.size)})`);
        filSti = `${konceptId}/${crypto.randomUUID()}.mp4`;
        await api.adminKVideoUpload(filSti, blob);
        lagtOp.push(filSti);
      }
      if (ctrl.signal.aborted) throw new Error('Afbrudt.');
      if (billede) {
        miniature = `${konceptId}/${crypto.randomUUID()}.jpg`;
        await api.adminKVideoUpload(miniature, billede);
        lagtOp.push(miniature);
      }
      setTrin('Gemmer');
      await api.adminKVideoGem(v?.id ?? null, {
        koncept: konceptId, titel, beskrivelse, fil: filSti, miniature, varighed: Math.round(varighed * 100) / 100,
        undertekster: vtt.tekst || null, musik: musik || null, opgaver, loeser, nr, synlig: v?.synlig ?? false,
      });
      lagtOp.length = 0;
      const gamle = v ? [filSti !== v.fil ? v.fil : null, miniature !== v.miniature ? v.miniature : null].filter((x): x is string => !!x) : [];
      await api.adminKVideoSletFiler(gamle).catch(() => {}); // den nye video er gemt, også hvis oprydningen fejler
      await onFaerdig();
    } catch (e) {
      if (lagtOp.length) await api.adminKVideoSletFiler(lagtOp).catch(() => {});
      setKanIkke(e instanceof KanIkkeKomprimere);
      setFejl(ctrl.signal.aborted ? 'Afbrudt. Intet er gemt.' : (e as Error).message);
      setTrin(null); setPct(null);
    }
  };

  return (
    <Card className="space-y-5">
      <h2 className="text-lg font-bold">{v ? 'Ret video' : 'Ny video'}</h2>
      <fieldset disabled={trin !== null} className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3" style={{ ['--farve' as string]: koncept(konceptId) ? feltFarve(koncept(konceptId)!.felt) : 'var(--color-tc)' }}>
          <label className="block text-sm font-semibold">{v ? 'Udskift videoen (valgfrit)' : 'Video'}
            <input type="file" accept="video/*" onChange={(e) => vaelgFil(e.target.files?.[0])} className="mt-1 block w-full text-sm font-normal file:mr-3 file:rounded-lg file:border-0 file:bg-tc file:px-3 file:py-2 file:font-semibold file:text-white" />
          </label>
          {src && (
            <>
              <Afspiller key={src} src={src} vtt={vtt.tekst} musik={musik || null} varighed={v?.varighed ?? 1} titel={titel || 'Video'} videoRef={afspil} />
              <Laengde video={afspil} src={src} onLaengde={setLaengde} />
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <button type="button" className={knap} onClick={() => void billedeFra(afspil.current!).then(setMini).catch((e) => setFejl((e as Error).message))}>Brug billedet her som miniature</button>
                {fil && <>
                  <button type="button" className={knap} onClick={() => setFra(afspil.current!.currentTime)}>Start her: {tid(fra)}</button>
                  <button type="button" className={knap} onClick={() => setTil(afspil.current!.currentTime)}>Slut her: {tid(til ?? laengde)}</button>
                </>}
              </div>
              <label className="block text-sm font-semibold">Eller vælg et billede som miniature
                <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) void compressImage(f, 1280, 0.85).then(setMini).catch((x) => setFejl((x as Error).message)); }} className="mt-1 block w-full text-sm font-normal" />
              </label>
              {(miniUrl ?? gammelMini) && <img src={(miniUrl ?? gammelMini)!} alt="Miniature" className="w-48 rounded-lg ring-1 ring-slate-200" />}
              {fil && <p className="text-xs text-slate-500">{fmtBytes(fil.size)}. Fylder den for meget, komprimeres den her på computeren, før den lægges op. Det tager cirka halvt så lang tid, som videoen varer.{fra > 0 && ' Underteksterne skal passe til videoen, efter at starten er klippet af.'}</p>}
            </>
          )}
        </div>
        <div className="space-y-3">
          <label className="block text-sm font-semibold">Koncept
            <select value={konceptId} onChange={(e) => { setKonceptId(e.target.value); setOpgaver([]); setLoeser([]); if (!titel) setTitel(koncept(e.target.value)?.navn ?? ''); }} className={felt + ' mt-1 font-normal'}>
              <option value="">Vælg …</option>
              {FELTER.map((f) => <optgroup key={f.id} label={f.navn}>{KONCEPTER.filter((k) => k.felt === f.id).map((k) => <option key={k.id} value={k.id}>{k.navn}</option>)}</optgroup>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">Titel
            <input value={titel} maxLength={120} onChange={(e) => setTitel(e.target.value)} className={felt + ' mt-1 font-normal'} />
          </label>
          <label className="block text-sm font-semibold">Beskrivelse (valgfri, matematik i \( \))
            <textarea value={beskrivelse} maxLength={1000} rows={2} onChange={(e) => setBeskrivelse(e.target.value)} className={felt + ' mt-1 font-normal'} />
          </label>
          {iKoncept.length > 0 && (
            <>
              <VaelgOpgaver titel="Opgaver rundt om videoen" hjaelp="Vælg højst 8. Vælger du ingen, vises de første." probs={iKoncept} valgte={opgaver} onSkift={(id) => setOpgaver(skift(id))} />
              <VaelgOpgaver titel="Videoen er løsningen på" hjaelp={'"Se video løsning" vises under opgaven alle steder, den står i træet. Vælg ingen, hvis videoen ikke løser en opgave.'} probs={iKoncept} valgte={loeser} onSkift={(id) => setLoeser(skift(id))} />
            </>
          )}
          <div className="flex gap-3">
            <label className="block flex-1 text-sm font-semibold">Musik
              <select value={musik} onChange={(e) => setMusik(e.target.value)} className={felt + ' mt-1 font-normal'}>
                {MUSIK.map((m) => <option key={m.id} value={m.id}>{m.titel} ({m.af})</option>)}
                <option value="">Ingen musik</option>
              </select>
            </label>
            <label className="block w-28 text-sm font-semibold">Rækkefølge
              <input type="number" value={nr} onChange={(e) => setNr(Math.round(Number(e.target.value)) || 0)} className={felt + ' mt-1 font-normal'} />
            </label>
          </div>
          <div>
            <label className="block text-sm font-semibold">Undertekster (.vtt eller .srt)
              <input type="file" accept=".vtt,.srt,text/vtt" onChange={(e) => { const f = e.target.files?.[0]; if (f) void f.text().then(setTekster); }} className="mt-1 block w-full text-sm font-normal" />
            </label>
            <textarea value={tekster} onChange={(e) => setTekster(e.target.value)} rows={8} spellCheck={false} aria-label="Undertekster" placeholder={'WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nVelkommen til …'}
              className={felt + ' skygge-tekst mt-2 font-mono text-xs'} />
            {vtt.fejl && <p className="text-sm text-red-700">{vtt.fejl}</p>}
          </div>
        </div>
      </fieldset>
      <div aria-live="polite">
        {trin && (
          <div>
            <p className="text-sm font-semibold">{trin}{pct !== null ? `: ${Math.round(pct * 100)} %` : ' …'}</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"><div className={'h-full rounded-full bg-tc transition-all ' + (pct === null ? 'animate-pulse' : '')} style={{ width: `${pct === null ? 100 : pct * 100}%` }} /></div>
            <p className="mt-1 text-xs text-slate-500">Lad fanen stå åben så længe.</p>
          </div>
        )}
        {fejl && <p className="text-sm text-red-700">{fejl}</p>}
        {kanIkke && <p className="mt-2 text-sm">Prøv i Chrome, eller komprimer filen selv, og vælg den nye fil her:<br />
          <code className="mt-1 block select-all rounded bg-slate-50 p-2 text-xs">ffmpeg -i optagelse.mp4 -c:v libx264 -crf 23 -preset medium -pix_fmt yuv420p -c:a aac -b:a 96k -movflags +faststart klar.mp4</code></p>}
      </div>
      <div className="flex gap-2">
        <button className={primaer} disabled={!klar || trin !== null} onClick={() => void gem()}>{v ? 'Gem' : 'Læg op (skjult for elever)'}</button>
        <button className={knap} onClick={() => (trin ? afbryd.current?.abort() : onLuk())}>{trin ? 'Afbryd' : 'Annuller'}</button>
      </div>
    </Card>
  );
}

function VaelgOpgaver({ titel, hjaelp, probs, valgte, onSkift }: { titel: string; hjaelp: string; probs: R2Problem[]; valgte: string[]; onSkift: (id: string) => void }) {
  return (
    <div role="group" aria-label={titel}>
      <p className="text-sm font-semibold">{titel}</p>
      <p className="text-xs text-slate-500">{hjaelp}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {probs.map((p, i) => {
          const til = valgte.includes(p.id), farve = p.niveau ? NIVEAU[p.niveau].farve : 'var(--color-tc)';
          return <button key={p.id} type="button" aria-pressed={til} aria-label={`Opgave ${i + 1}`} title={p.text.replace(/<[^>]*>/g, '').slice(0, 160)} onClick={() => onSkift(p.id)}
            className="h-9 w-9 rounded-full text-sm font-bold" style={{ border: `3px solid ${farve}`, ...(til ? { background: farve, color: 'var(--on-f)' } : {}) }}>{i + 1}</button>;
        })}
      </div>
    </div>
  );
}

// Videoens længde, når den er indlæst. Står videoen på 0, hoppes lidt ind, så miniaturen ikke bliver et tomt billede.
function Laengde({ video, src, onLaengde }: { video: React.MutableRefObject<HTMLVideoElement | null>; src: string; onLaengde: (s: number) => void }) {
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const f = () => { onLaengde(v.duration); if (!v.currentTime) v.currentTime = Math.min(12, v.duration / 4); };
    if (v.readyState >= 1) f();
    v.addEventListener('loadedmetadata', f);
    return () => v.removeEventListener('loadedmetadata', f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);
  return null;
}
