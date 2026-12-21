import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Api, R2Problem, R2Submission, R2VideoKind, Topic, Verdict } from './api';
import { Card, Spinner } from './App';
import MathHtml from './MathHtml';
import UserText from './UserText';
import { compressImage, fmtBytes, MAX_PAGES } from './image';
import { fmtDateTime } from './format';
import Figur from './geo/Figur';
import { TexBesvarelse } from './tex/TexBesvarelse';
import TexFelt from './tex/TexFelt';
import { gemKladde, hentKladde } from './tex/kladde';
import { TEX_MAX } from './tex/tex';

// Runde 2: åbne opgaver fra Abelkonkurrencens 2. runde og finale, ordnet efter emne. Eleven skriver en fuld løsning
// på papir og uploader billeder af den, eller skriver den i LaTeX på siden (tex/), og en mentor giver en vurdering og skriftlig feedback.

export const TOPICS: [Topic, string][] = [['algebra', 'Algebra'], ['kombinatorik', 'Kombinatorik'], ['talteori', 'Talteori'], ['geometri', 'Geometri']];
export const VERDICT: Record<Verdict, { label: string; cls: string }> = {
  loest: { label: 'Løst', cls: 'bg-emerald-100 text-emerald-800' },
  delvis: { label: 'Delvist løst', cls: 'bg-amber-100 text-amber-900' },
  ikke: { label: 'Ikke løst endnu', cls: 'bg-rose-100 text-rose-800' },
};

type Status = 'ny' | 'venter' | Verdict;
// Status for én opgave: løst, hvis en af løsningerne er godkendt; ellers den nyeste løsnings status.
export function statusOf(subs: R2Submission[]): Status {
  if (!subs.length) return 'ny';
  if (subs.some((s) => s.verdict === 'loest')) return 'loest';
  const last = subs[subs.length - 1];
  return last.reviewed_at ? (last.verdict as Verdict) : 'venter';
}

export function StatusBadge({ status }: { status: Status }) {
  if (status === 'ny') return <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">Ikke indsendt</span>;
  if (status === 'venter') return <span className="shrink-0 rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-800">Venter på feedback</span>;
  const v = VERDICT[status];
  return <span className={'shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ' + v.cls}>{status === 'loest' && '✓ '}{v.label}</span>;
}

function sessionGet(k: string) {
  try { return sessionStorage.getItem(k); } catch { return null; }
}
function sessionSet(k: string, v: string) {
  try { sessionStorage.setItem(k, v); } catch { /* ligegyldigt */ }
}

export default function Runde2({ api, onUnseen }: { api: Api; onUnseen: (n: number) => void }) {
  const [problems, setProblems] = useState<R2Problem[] | null>(null);
  const [subs, setSubs] = useState<R2Submission[]>([]);
  const [topic, setTopic] = useState<Topic>(() => (TOPICS.find(([t]) => t === sessionGet('r2-topic'))?.[0] ?? 'algebra'));
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, s] = await Promise.all([api.r2Problems(), api.r2Mine()]);
      const r2 = p.filter((x) => !x.concept);
      const ids = new Set(r2.map((x) => x.id));
      setProblems(r2);
      setSubs(s.filter((x) => ids.has(x.problem_id)));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api]);
  useEffect(() => {
    void load();
    const t = setInterval(load, 120_000); // ny feedback dukker op af sig selv
    return () => clearInterval(t);
  }, [load]);

  const byProblem = useMemo(() => {
    const m: Record<string, R2Submission[]> = {};
    for (const s of subs) (m[s.problem_id] ??= []).push(s);
    return m;
  }, [subs]);
  const unseen = (pid: string) => (byProblem[pid] ?? []).some((s) => s.reviewed_at && !s.seen_at);
  useEffect(() => { onUnseen(subs.filter((s) => s.reviewed_at && !s.seen_at).length); }, [subs, onUnseen]);

  const pick = (t: Topic) => { setTopic(t); sessionSet('r2-topic', t); };
  const shown = (problems ?? []).filter((p) => p.topic === topic);

  return (
    <div className="space-y-5">
      <Card>
        <h1 className="text-lg font-bold text-tc">Runde 2</h1>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">
          Opgaver fra Abelkonkurrencens 2. runde og finale, ordnet efter emne. I Georg Mohr 2. runde skal du skrive
          en <b>fuld løsning med begrundelser</b>, ikke kun svaret. Øv det her: skriv løsningen på papir og tag
          billeder af siderne, eller skriv den i LaTeX her på siden. En mentor læser den og giver dig feedback. Du kan altid indsende en ny version.
        </p>
      </Card>

      <div className="flex flex-wrap gap-2">
        {TOPICS.map(([t, label]) => {
          const ps = (problems ?? []).filter((p) => p.topic === t);
          const solved = ps.filter((p) => statusOf(byProblem[p.id] ?? []) === 'loest').length;
          const news = ps.filter((p) => unseen(p.id)).length;
          return (
            <button key={t} onClick={() => pick(t)}
              className={'relative rounded-lg px-4 py-2 text-left text-sm ' + (topic === t ? 'bg-tc text-white shadow' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:ring-tc')}>
              <div className="font-medium">{label}</div>
              <div className="text-xs opacity-75">{problems ? `${solved}/${ps.length} løst` : '…'}</div>
              {news > 0 && <span className="absolute -right-1.5 -top-1.5 rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white" title="Ny feedback">{news}</span>}
            </button>
          );
        })}
      </div>

      {error && <Card className="text-sm text-red-700">{error}</Card>}
      {!problems && !error && <Spinner />}
      <div className="space-y-4">
        {shown.map((p) => (
          <R2Card key={p.id} api={api} problem={p} subs={byProblem[p.id] ?? []} unseen={unseen(p.id)} reload={load} />
        ))}
      </div>
      {problems && shown.length === 0 && <p className="py-8 text-center text-sm text-slate-500">Ingen opgaver i dette emne endnu.</p>}
    </div>
  );
}

function R2Card({ api, problem, subs, unseen, reload }: {
  api: Api; problem: R2Problem; subs: R2Submission[]; unseen: boolean; reload: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState<{ html?: string; error?: string; busy?: boolean } | null>(null);
  const [solution, setSolution] = useState(false);
  const status = statusOf(subs);
  const pending = subs.find((s) => !s.reviewed_at);
  // Løsningsvideoen kan først ses, når en mentor har givet feedback på en af elevens løsninger.
  const reviewed = subs.some((s) => s.reviewed_at);
  const showHint = async () => {
    if (hint?.html) { setHint(null); return; }
    setHint({ busy: true });
    try { setHint({ html: await api.r2Hint(problem.id) }); } catch (e) { setHint({ error: (e as Error).message }); }
  };

  // Feedback tæller som set, når kortet er åbnet.
  useEffect(() => {
    if (open && unseen) void api.r2Seen(problem.id).then(reload).catch(() => {});
  }, [open, unseen, api, problem.id, reload]);

  const ring = status === 'loest' ? 'ring-2 ring-emerald-500/60' : unseen ? 'ring-2 ring-rose-400/50' : '';
  return (
    <Card className={ring}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-lg font-bold text-tc">Opgave {problem.nr}</div>
          <div className="text-xs text-slate-500">{problem.source}</div>
        </div>
        <div className="flex items-center gap-2">
          {unseen && <span className="rounded-full bg-rose-500 px-2.5 py-1 text-xs font-bold text-white">Ny feedback</span>}
          <StatusBadge status={status} />
        </div>
      </div>
      <MathHtml html={problem.text} className="space-y-2 leading-relaxed" />
      {problem.figure && <Figur figure={problem.figure} opgave={problem.id} imgClass="mt-3 max-h-60" geoClass="mt-3" />}
      <R2Video api={api} problem={problem.id} kind="opgave" autoplay />

      <div className="mt-4 flex flex-wrap gap-2">
        <button onClick={() => setOpen(!open)}
          className={'rounded-lg px-4 py-2 text-sm font-semibold ' + (open ? 'bg-slate-100 text-slate-700 hover:bg-slate-200' : 'bg-tc text-white hover:bg-tc-dark')}>
          {open ? 'Luk' : subs.length ? (unseen ? 'Se feedback' : `Dine løsninger (${subs.length})`) : 'Indsend løsning'}
        </button>
        <button onClick={showHint} disabled={hint?.busy} aria-expanded={!!hint?.html}
          className="rounded-lg px-4 py-2 text-sm font-semibold text-amber-900 ring-1 ring-amber-200 hover:bg-amber-50 disabled:opacity-60">
          {hint?.html ? 'Skjul hint' : 'Hint'}
        </button>
        {reviewed && (
          <button onClick={() => setSolution(!solution)} aria-expanded={solution}
            className="rounded-lg px-4 py-2 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-500/60 hover:bg-emerald-50">
            {solution ? 'Skjul løsning' : 'Vis løsning'}
          </button>
        )}
      </div>
      {hint?.html && (
        <div className="mt-3 rounded-lg bg-amber-50 px-4 py-3 text-sm leading-relaxed ring-1 ring-amber-200">
          <span className="font-semibold text-amber-900">Hint: </span><MathHtml html={hint.html} inline />
          <p className="mt-1 text-xs text-slate-500">Prøv selv videre, før du ser mere. Mentoren kan se, at du har brugt hintet.</p>
        </div>
      )}
      {hint?.error && <p className="mt-2 text-sm text-rose-700">{hint.error}</p>}
      {reviewed && solution && (
        <div className="mt-3 rounded-lg bg-emerald-50 p-3 ring-1 ring-emerald-200">
          <div className="mb-2 text-sm font-semibold text-emerald-800">Løsning</div>
          <R2Video api={api} problem={problem.id} kind="loesning" missing="Løsningsvideoen til denne opgave er ikke klar endnu." />
        </div>
      )}

      {open && (
        <div className="mt-4 space-y-4 border-t border-slate-200 pt-4">
          {[...subs].reverse().map((s, i) => (
            <SubmissionView key={s.id} api={api} sub={s} label={`Løsning ${subs.length - i}`}
              onWithdraw={async () => { await api.r2Withdraw(s.id); await reload(); }} />
          ))}
          {pending
            ? <p className="text-sm text-slate-500">Din løsning venter på feedback. Vil du rette den, kan du trække den tilbage og indsende en ny.</p>
            : <UploadForm api={api} problem={problem} subs={subs} onDone={reload} />}
        </div>
      )}
    </Card>
  );
}

// En Runde 2-video fra den private bucket (signeret link). Opgavevideoen (autoplay) afspilles lydløst én gang, første
// gang kortet ses, og bliver stående på sidste billede; den kan altid afspilles igen. Linket hentes først, når videoen
// nærmer sig skærmen, så siden ikke henter alle videoer på én gang. Uden adgang eller uden video vises intet.
// path: en koncept-video (koncept/<id>/<navn>.mp4) i stedet for en opgaves video. sound: videoen har tale (ikke lydløs).
export function R2Video({ api, problem, kind, path, sound, autoplay, missing, onEnded }: {
  api: Api; problem?: string; kind?: R2VideoKind; path?: string; sound?: boolean; autoplay?: boolean; missing?: string; onEnded?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null | undefined>(undefined); // undefined: ikke hentet endnu
  const [near, setNear] = useState(!autoplay);
  const [ended, setEnded] = useState(false);
  const played = useRef(false);

  useEffect(() => {
    if (near) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setNear(true); }, { rootMargin: '400px 0px' });
    io.observe(box.current!);
    return () => io.disconnect();
  }, [near]);
  useEffect(() => {
    if (!near) return;
    let live = true;
    (path ? api.kVideo(path) : api.r2Video(problem!, kind!)).then((u) => { if (live) setSrc(u); }).catch(() => { if (live) setSrc(null); });
    return () => { live = false; };
  }, [near, api, problem, kind, path]);
  // Start opgavevideoen første gang mindst halvdelen af den er synlig.
  useEffect(() => {
    if (!autoplay || !src) return;
    const v = video.current!;
    const io = new IntersectionObserver((es) => {
      if (!played.current && es.some((e) => e.intersectionRatio >= 0.5)) {
        played.current = true;
        v.play().catch(() => { played.current = false; });
      }
    }, { threshold: [0, 0.5, 1] });
    io.observe(v);
    return () => io.disconnect();
  }, [autoplay, src]);

  if (src === null) return missing ? <p className="text-sm text-slate-500">{missing}</p> : null;
  return (
    <div ref={box} className={src ? 'relative mt-3 overflow-hidden rounded-lg bg-[#1a1b26]' : 'mt-3'}>
      {src && (
        <>
          <video ref={video} src={src} muted={!sound} playsInline controls preload={autoplay ? 'auto' : 'metadata'}
            className="aspect-video w-full" onEnded={() => { setEnded(true); onEnded?.(); }} onPlay={() => setEnded(false)}
            controlsList="nodownload noplaybackrate" disablePictureInPicture onContextMenu={(e) => e.preventDefault()} />
          {ended && (
            <button onClick={() => { const v = video.current!; v.currentTime = 0; void v.play(); }}
              className="absolute right-3 top-3 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-[#e0e6ff] hover:bg-black/80">
              ↻ Se igen
            </button>
          )}
        </>
      )}
    </div>
  );
}

export function SubmissionView({ api, sub, label, onWithdraw }: { api: Api; sub: R2Submission; label: string; onWithdraw: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="text-xs text-slate-500">indsendt {fmtDateTime(sub.created_at)} · {sub.tex ? 'LaTeX' : `${sub.images.length} ${sub.images.length === 1 ? 'side' : 'sider'}`}</span>
        <span className="ml-auto"><StatusBadge status={sub.reviewed_at ? (sub.verdict as Verdict) : 'venter'} /></span>
      </div>
      {sub.tex && <TexBesvarelse api={api} tex={sub.tex} images={sub.images} />}
      {sub.images.length > 0 && <div className={sub.tex ? 'mt-2' : ''}><Thumbs api={api} paths={sub.images} /></div>}
      {sub.note && <div className="mt-2 text-sm text-slate-600"><span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Din kommentar</span><UserText text={sub.note} /></div>}
      {sub.reviewed_at ? (
        <div className="mt-3 rounded-lg border border-tc/40 bg-white p-3">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-tc">Feedback fra {sub.reviewed_by ?? 'mentoren'} · {fmtDateTime(sub.reviewed_at)}</div>
          {sub.feedback ? <UserText text={sub.feedback} className="text-sm leading-relaxed" /> : <p className="text-sm text-slate-500">(ingen kommentar)</p>}
        </div>
      ) : (
        <div className="mt-2 flex items-center gap-2">
          {confirm ? (
            <>
              <span className="text-xs text-slate-600">{sub.tex ? `Træk løsningen tilbage? Din LaTeX gemmes som kladde${sub.images.length ? ', men billederne slettes' : ''}.` : 'Træk løsningen tilbage og slet billederne?'}</span>
              <button disabled={busy} onClick={async () => {
                setBusy(true); setError(null);
                try { if (sub.tex) await gemKladde(api, sub.problem_id, sub.tex); await onWithdraw(); } catch (e) { setError((e as Error).message); setBusy(false); }
              }} className="rounded-md bg-rose-500 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50">Ja, træk tilbage</button>
              <button onClick={() => setConfirm(false)} className="rounded-md px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100">Fortryd</button>
            </>
          ) : (
            <button onClick={() => setConfirm(true)} className="rounded-md px-2.5 py-1 text-xs text-slate-600 ring-1 ring-slate-300 hover:text-rose-700 hover:ring-rose-300">Træk tilbage</button>
          )}
        </div>
      )}
      {error && <p className="mt-2 text-sm text-rose-700">{error}</p>}
    </div>
  );
}

// Miniaturer af billederne; et klik åbner billedet i fuld størrelse i en ny fane.
export function Thumbs({ api, paths, large }: { api: Api; paths: string[]; large?: boolean }) {
  const [urls, setUrls] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState(false);
  const key = paths.join('|');
  useEffect(() => {
    let live = true;
    setUrls(null);
    api.imageUrls(paths).then((u) => live && setUrls(u)).catch(() => live && setError(true));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, key]);
  if (error) return <p className="text-sm text-rose-700">Billederne kunne ikke hentes.</p>;
  return (
    <div className={large ? 'space-y-3' : 'flex flex-wrap gap-2'}>
      {paths.map((p, i) => {
        const u = urls?.[p];
        const box = large ? 'block w-full' : 'block h-28 w-24';
        if (!urls) return <div key={p} className={box + ' animate-pulse rounded-md bg-slate-200 ' + (large ? 'h-96' : '')} />;
        if (!u) return <div key={p} className={box + ' flex items-center justify-center rounded-md bg-slate-100 text-xs text-slate-500'}>mangler</div>;
        return (
          <a key={p} href={u} target="_blank" rel="noreferrer" className={box + ' overflow-hidden rounded-md ring-1 ring-slate-300 hover:ring-tc'} title={`Side ${i + 1}: åbn i fuld størrelse`}>
            <img src={u} alt={`Side ${i + 1}`} loading="lazy" className={large ? 'w-full' : 'h-full w-full object-cover object-top'} />
          </a>
        );
      })}
    </div>
  );
}

type Page = { blob: Blob; url: string };

// Indsend en løsning: enten billeder af papiret eller LaTeX skrevet her med levende visning (og evt. figurer som billeder).
// Kladden gemmes i browseren. Efter feedback starter LaTeX-feltet med den forrige version, så den kan rettes.
const FORM_KEY = 'mentorgruppen-svarform'; // elevens seneste valg
export function UploadForm({ api, problem, subs, onDone }: { api: Api; problem: R2Problem; subs: R2Submission[]; onDone: () => Promise<void> }) {
  const again = subs.length > 0;
  const sidste = subs[subs.length - 1];
  const [form, setForm] = useState<'billeder' | 'tex'>(() => {
    if (sidste) return sidste.tex ? 'tex' : 'billeder';
    try { const v = localStorage.getItem(FORM_KEY); if (v === 'tex' || v === 'billeder') return v; } catch { /* ligegyldigt */ }
    return !problem.numeric && matchMedia('(pointer: fine)').matches ? 'tex' : 'billeder';
  });
  const [tex, setTex] = useState<string | null>(null); // null: kladden er ikke hentet endnu
  useEffect(() => {
    let live = true;
    void hentKladde(api, problem.id).then((k) => {
      if (!live) return;
      setTex(k ?? sidste?.tex ?? '');
      if (k) setForm('tex');
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, problem.id]);
  const skriv = (t: string) => { setTex(t); void gemKladde(api, problem.id, t); };
  const vaelg = (f: 'billeder' | 'tex') => { setForm(f); try { localStorage.setItem(FORM_KEY, f); } catch { /* ligegyldigt */ } };
  const erTex = form === 'tex';
  const [pages, setPages] = useState<Page[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  useEffect(() => () => pagesRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);
  // Under upload: advar, hvis eleven lukker eller forlader siden.
  useEffect(() => {
    if (!busy) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    addEventListener('beforeunload', h);
    return () => removeEventListener('beforeunload', h);
  }, [busy]);

  async function add(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const list = [...files].slice(0, MAX_PAGES - pages.length);
    if (files.length > list.length) setError(`Højst ${MAX_PAGES} sider pr. løsning.`);
    setBusy('Gør billederne klar …');
    try {
      const added: Page[] = [];
      for (const f of list) {
        const blob = await compressImage(f);
        added.push({ blob, url: URL.createObjectURL(blob) });
      }
      setPages((old) => [...old, ...added]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
      if (input.current) input.current.value = '';
    }
  }
  function remove(i: number) {
    URL.revokeObjectURL(pages[i].url);
    setPages(pages.filter((_, j) => j !== i));
  }
  function move(i: number, d: number) {
    const j = i + d;
    if (j < 0 || j >= pages.length) return;
    const next = [...pages];
    [next[i], next[j]] = [next[j], next[i]];
    setPages(next);
  }
  async function send() {
    setBusy('Uploader …');
    setError(null);
    try {
      await api.r2Submit(problem.id, pages.map((p) => p.blob), note, erTex ? tex ?? '' : undefined);
      if (erTex) await gemKladde(api, problem.id, '');
      pages.forEach((p) => URL.revokeObjectURL(p.url));
      setPages([]);
      setNote('');
      setDone(true);
      await onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const size = pages.reduce((s, p) => s + p.blob.size, 0);
  return (
    <div className="rounded-lg border border-dashed border-slate-300 p-4">
      <h3 className="font-semibold text-tc">{again ? 'Indsend en ny løsning' : 'Indsend din løsning'}</h3>
      {done && <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">Tak! Din løsning er sendt. Du får besked her, når der er feedback.</p>}
      <div role="tablist" aria-label="Hvordan vil du indsende?" className="mt-3 inline-flex rounded-lg bg-slate-100 p-1 text-sm">
        {([['billeder', 'Billeder af papir'], ['tex', 'Skriv i LaTeX']] as const).map(([f, label]) => (
          <button key={f} role="tab" aria-selected={form === f} disabled={!!busy} onClick={() => vaelg(f)}
            className={'rounded-md px-3 py-1.5 font-semibold ' + (form === f ? 'bg-tc text-white' : 'text-slate-600 hover:text-tc')}>{label}</button>
        ))}
      </div>
      {erTex && (tex === null ? <Spinner /> : (
        <TexFelt value={tex} onChange={skriv} billeder={pages.map((p) => p.url)} opgave={problem} disabled={!!busy} />
      ))}
      {erTex ? (
        <p className="mt-4 text-xs text-slate-500">
          Har du en figur? Vedhæft den her, og skriv <code>\includegraphics{'{billede1}'}</code>, hvor den skal stå. Tegninger fra
          Tegnebrættet kan også sættes ind som TikZ (knappen LaTeX på brættet).
        </p>
      ) : <p className="mt-3 text-xs text-slate-500">
        Tag et skarpt billede af hver side ovenfra i godt lys (op til {MAX_PAGES} sider). Billederne bliver gjort mindre, før de sendes,
        og kun du og mentorerne kan se dem.
      </p>}
      <div className="mt-3 flex flex-wrap gap-3">
        {pages.map((p, i) => (
          <div key={p.url} className="relative">
            <img src={p.url} alt={`Side ${i + 1}`} className="h-36 w-28 rounded-md object-cover object-top ring-1 ring-slate-300" />
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between rounded-b-md bg-black/70 px-1 py-0.5 text-xs text-[#e0e6ff]">
              <button onClick={() => move(i, -1)} disabled={i === 0} className="px-1 disabled:opacity-30" title="Flyt til venstre">◀</button>
              <span>{erTex ? 'billede' : 'side'} {i + 1}</span>
              <button onClick={() => move(i, 1)} disabled={i === pages.length - 1} className="px-1 disabled:opacity-30" title="Flyt til højre">▶</button>
            </div>
            <button onClick={() => remove(i)} className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-rose-500 text-xs font-bold text-white" title="Fjern">✕</button>
          </div>
        ))}
        {pages.length < MAX_PAGES && (
          <label className={'flex h-36 w-28 cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed border-slate-300 text-center text-xs text-slate-500 hover:border-tc hover:text-tc ' + (busy ? 'pointer-events-none opacity-50' : '')}>
            <span className="text-3xl font-light leading-none">+</span>
            {erTex ? 'Vedhæft figur' : pages.length ? 'Tilføj side' : 'Vælg billeder eller tag et foto'}
            <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={(e) => void add(e.target.files)} />
          </label>
        )}
      </div>
      <label className="mt-3 block text-sm">
        <span className="text-slate-600">Kommentar til mentoren (valgfri)</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={2}
          placeholder="Fx: Jeg er i tvivl om sidste skridt."
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-tc focus:ring-2 focus:ring-tc/20" />
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button disabled={!!busy || (erTex ? !tex?.trim() || tex.length > TEX_MAX : !pages.length)} onClick={send}
          className="rounded-lg bg-tc px-4 py-2 text-sm font-semibold text-white hover:bg-tc-dark disabled:opacity-40">
          {busy ?? (erTex ? 'Indsend løsning' : pages.length ? `Indsend løsning (${pages.length} ${pages.length === 1 ? 'side' : 'sider'})` : 'Vælg mindst ét billede')}
        </button>
        {pages.length > 0 && <span className="text-xs text-slate-500">{fmtBytes(size)} i alt</span>}
      </div>
      {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm font-medium text-rose-800">{error}</p>}
    </div>
  );
}
