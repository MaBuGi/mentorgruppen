import { useEffect, useRef, useState } from 'react';
import { GOALS, GRADES, type Api, type ApplyForm, type ApplyInfo, type ApplyResult } from './api';
import { Card, Spinner } from './App';
import Emblem from './Emblem';
import { fmtLong } from './format';
import { remember, remembered } from './Login';
import { ONLY_APPLY } from './config';

// Offentlig ansøgning til Runde 2-træningen (#ansog). Kræver ikke login. Alle bliver optaget; den fælles optagelsesmail
// sendes fra Admin → Ansøgninger (eller med det samme, hvis det er slået til).

const DONE_KEY = 'traeningsgym-ansog'; // husker, at man har ansøgt fra denne browser
type Done = { name: string; email: string; mail: boolean; again: boolean };
const DEFAULT_INTRO = `Vil du gerne gøre det godt i 2. runde af Georg Mohr? Så træn med Mentorgruppen. Alle kan ansøge, også selvom du ikke gik videre fra 1. runde.

Formatet er anderledes end det netop afholdte forløb i november. Du er i en gruppe på 3-5 elever, sat sammen efter mål og niveau, og vi mødes tre gange online i 1.5 time i juleferien. Mellem møderne får du opgaver på hjemmesiden og videoer der gennemgår Teorien. Desuden afholder vi en fælles online træningsdag Lørdag 9. januar kl. 9–16, hvor du får et opgavesæt svarende til Runde 2.

Forløbet foregår på Mentorgruppens Discord-server og hjemmeside og undervises af Mathias Gilje. Det koster 500 kr at deltage. Efter fristen får du en mail med betalingsinformation og link til Discord.
Aspirantgruppen og 8.–9. klasse har hver deres separate forløb.

NB: Er du gået videre til 2. runde, deltager du i selve konkurrencen via din egen skole. Vi afholder ikke konkurrencen.`;

const input = 'w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-tc focus:ring-2 focus:ring-tc/20';
const BASE = import.meta.env.BASE_URL; // './' (se vite.config.ts)
export const APPLY_URL = () => `${location.origin}${location.pathname}#ansog`;
// Linket i invitationsmailen (…/mentorgruppen/?video#ansog) starter teaseren med det samme.
const AUTOPLAY = new URLSearchParams(location.search).has('video');

export default function Ansog({ api, loggedIn, email: myEmail }: { api: Api; loggedIn: boolean; email?: string }) {
  const [info, setInfo] = useState<ApplyInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(() => {
    try { return JSON.parse(localStorage.getItem(DONE_KEY) ?? 'null'); } catch { return null; }
  });

  useEffect(() => { api.applyInfo().then(setInfo).catch((e) => setError((e as Error).message)); }, [api]);

  const finish = (f: ApplyForm, r: ApplyResult) => {
    const d = { name: f.name.trim(), email: f.email.trim().toLowerCase(), mail: r.mail, again: r.status === 'exists' };
    localStorage.setItem(DONE_KEY, JSON.stringify(d));
    if (!remembered()) remember(d.email, false); // så login-siden kender e-mailen
    setDone(d);
    setInfo((i) => (i && r.status === 'new' ? { ...i, count: i.count + 1 } : i));
    scrollTo({ top: 0, behavior: 'smooth' });
  };
  const reset = () => { localStorage.removeItem(DONE_KEY); setDone(null); };

  if (error) return <Card className="mx-auto max-w-xl text-sm text-red-700">{error}</Card>;
  if (!info) return <Spinner />;

  return (
    <div className="mx-auto max-w-xl space-y-5 pt-2">
      <Card className="overflow-hidden p-0!">
        <div className="bg-night px-7 pb-6 pt-7 text-center">
          <Emblem className="mx-auto h-20 w-20" />
          <h1 className="mt-3 text-3xl font-bold">Træn til 2. runde</h1>
          <p className="mt-1 text-sm text-slate-500">Mentorgruppen · TalentCamp</p>
          {info.count >= 5 && <p className="mt-3 text-sm"><b className="tabular-nums">{info.count}</b> har allerede ansøgt</p>}
        </div>
        {done ? <Success done={done} loggedIn={loggedIn} onReset={reset} /> : (
          <div className="px-7 py-6">
            <Teaser />
            <div className="space-y-3 whitespace-pre-line text-[15px] leading-relaxed">{info.intro ?? DEFAULT_INTRO}</div>
            {info.open ? <Form api={api} myEmail={myEmail} deadline={info.deadline} onDone={finish} /> : (
              <p className="mt-6 rounded-lg bg-slate-100 p-4 text-center font-medium">Ansøgningen er lukket. Tak for interessen!</p>
            )}
          </div>
        )}
      </Card>
      {!loggedIn && !ONLY_APPLY && (
        <p className="text-center text-sm"><a href="#opgaver" className="font-medium underline">Log ind</a></p>
      )}
    </div>
  );
}

// Teaservideoen. Med ?video i adressen starter den af sig selv. Browsere tillader kun automatisk afspilning med lyd,
// hvis siden har fået et klik, så afvises det, starter den uden lyd med en tydelig "Tryk for lyd"-knap.
function Teaser() {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!AUTOPLAY || !v) return;
    v.scrollIntoView({ block: 'center' });
    v.play().catch(() => { v.muted = true; setMuted(true); return v.play(); }).catch(() => {});
  }, []);
  const unmute = () => { const v = ref.current; if (v) { v.muted = false; v.play().catch(() => {}); } setMuted(false); };
  return (
    <div className="relative mb-6">
      <video ref={ref} controls playsInline preload={AUTOPLAY ? 'auto' : 'metadata'} poster={BASE + 'teaser_poster.jpg'}
        onVolumeChange={(e) => { if (!e.currentTarget.muted) setMuted(false); }}
        className="aspect-video w-full rounded-lg bg-black ring-1 ring-slate-300">
        <source src={BASE + 'teaser.mp4'} type="video/mp4" />
      </video>
      {muted && (
        <button type="button" onClick={unmute} style={{ background: 'rgba(0,0,0,.78)', color: '#fff' }}
          className="absolute left-3 top-3 z-10 rounded-full px-4 py-2 text-sm font-semibold shadow-lg ring-1 ring-white/40">
          <svg viewBox="0 0 24 24" className="mr-1.5 inline h-4 w-4 align-[-3px]" fill="currentColor" aria-hidden="true">
            <path d="M3 9v6h4l5 5V4L7 9H3z" /><path d="M16 8.5a5 5 0 0 1 0 7" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
          </svg>
          Tryk for lyd
        </button>
      )}
    </div>
  );
}

function Deadline({ deadline }: { deadline: string | null }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  if (!deadline) return null;
  const left = new Date(deadline).getTime() - now;
  if (left <= 0) return null; // efter fristen kan man stadig ansøge; fristen vises bare ikke længere
  const d = Math.floor(left / 864e5), h = Math.floor((left % 864e5) / 36e5), m = Math.floor((left % 36e5) / 6e4);
  const parts = d > 0 ? [`${d} ${d === 1 ? 'dag' : 'dage'}`, `${h} ${h === 1 ? 'time' : 'timer'}`] : h > 0 ? [`${h} ${h === 1 ? 'time' : 'timer'}`, `${m} min.`] : [`${m} min.`];
  return (
    <p className="text-center text-xs">
      Ansøgningsfrist: {fmtLong(deadline)} · <span className="tabular-nums">{parts.join(' ')} tilbage</span>
    </p>
  );
}

function Form({ api, myEmail, deadline, onDone }: { api: Api; myEmail?: string; deadline: string | null; onDone: (f: ApplyForm, r: ApplyResult) => void }) {
  const [f, setF] = useState<ApplyForm>({ name: '', email: myEmail ?? '', school: '', grade: '', parent_email: '', goal: '' });
  const [trap, setTrap] = useState(''); // usynligt felt: udfyldes kun af spam-robotter
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof ApplyForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const same = !!f.parent_email && f.parent_email.trim().toLowerCase() === f.email.trim().toLowerCase();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (same) return;
    setBusy(true);
    setError(null);
    try {
      onDone(f, trap ? { status: 'new', mail: false } : await api.apply(f));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="mt-6 space-y-4" onSubmit={submit}>
      <Field id="a-name" label="Dit fulde navn">
        <input id="a-name" required minLength={2} maxLength={100} autoComplete="name" value={f.name} onChange={set('name')} className={input} />
      </Field>
      <Field id="a-email" label="Din e-mail">
        <input id="a-email" type="email" required maxLength={200} autoComplete="email" value={f.email} onChange={set('email')} className={input} placeholder="navn@eksempel.dk" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
        <Field id="a-school" label="Skole">
          <input id="a-school" required minLength={2} maxLength={120} autoComplete="organization" value={f.school} onChange={set('school')} className={input} placeholder="Fx Aarhus Katedralskole" />
        </Field>
        <Field id="a-grade" label="Klassetrin">
          <select id="a-grade" required value={f.grade} onChange={set('grade')} className={input}>
            <option value="" disabled>Vælg</option>
            {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </Field>
      </div>
      <Field id="a-parent" label="En forælders e-mail" hint="Din forælder får en kopi af optagelsesmailen.">
        <input id="a-parent" type="email" required maxLength={200} value={f.parent_email} onChange={set('parent_email')} className={input} />
      </Field>
      {same && <p className="text-sm text-red-700">Din forælders e-mail skal være en anden end din egen.</p>}
      <fieldset>
        <legend className="mb-1 block text-sm font-medium">Hvad er dit mål til runde 2?</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {GOALS.map((g) => (
            <label key={g} className={'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm '
              + (f.goal === g ? 'border-tc bg-tc-light font-semibold' : 'border-slate-300 hover:bg-slate-100')}>
              <input type="radio" name="goal" required value={g} checked={f.goal === g} onChange={set('goal')} className="accent-[#7aa2f7]" />
              {g}
            </label>
          ))}
        </div>
        <p className="mt-1 text-xs text-slate-500">Vi bruger udelukkende målet til at sammensætte grupper, ikke til at vurdere ansøgningen.</p>
      </fieldset>
      <input tabIndex={-1} autoComplete="off" aria-hidden value={trap} onChange={(e) => setTrap(e.target.value)} name="website"
        className="absolute -left-[9999px] h-px w-px opacity-0" />
      <button disabled={busy || same} className="w-full rounded-lg bg-tc py-3 text-lg font-semibold text-white hover:bg-tc-dark disabled:opacity-60">
        {busy ? 'Sender …' : 'Send ansøgning'}
      </button>
      <Deadline deadline={deadline} />
      <p className="text-center text-xs text-slate-500">Vi gemmer kun oplysningerne til brug for træningen og sletter dem, når den er slut.</p>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    </form>
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium" htmlFor={id}>{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function Success({ done, loggedIn, onReset }: { done: Done; loggedIn: boolean; onReset: () => void }) {
  const [copied, setCopied] = useState(false);
  const first = done.name.split(' ')[0];
  async function share() {
    const url = APPLY_URL();
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) { try { await nav.share({ title: 'Træn til 2. runde', text: 'Træn til 2. runde af Georg Mohr med Mentorgruppen:', url }); } catch { /* annulleret */ } return; }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }
  return (
    <div className="px-7 py-7 text-center">
      <div className="pop mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-3xl font-bold text-white">✓</div>
      <h2 className="mt-4 text-2xl font-bold">{done.again ? 'Du har allerede ansøgt' : `Tak, ${first}!`}</h2>
      <p className="mt-2">
        {done.again ? <>Der er en ansøgning med <b>{done.email}</b>, så du er på listen.</> : <>Din ansøgning er modtaget, og du er på listen.</>}
      </p>
      <p className="mt-1 text-sm text-slate-500">
        {done.mail ? 'Du og din forælder får en mail om et øjeblik. Tjek også spam.' : 'Du og din forælder hører fra os på mail kort efter fristen. Tjek også spam.'}
      </p>

      <div className={'mt-6 grid gap-3 text-left ' + (ONLY_APPLY ? '' : 'sm:grid-cols-2')}>
        {!ONLY_APPLY && (
          <a href={loggedIn ? '#runde2' : '#opgaver'} className="rounded-xl bg-tc p-4 text-white hover:bg-tc-dark">
            <div className="font-semibold">Start træningen nu →</div>
            <div className="mt-1 text-sm opacity-90">{loggedIn ? 'Prøv Runde 2-opgaverne og få feedback.' : 'Log ind med din e-mail og prøv opgaverne allerede i dag.'}</div>
          </a>
        )}
        <button onClick={share} className="rounded-xl p-4 text-left ring-1 ring-slate-300 hover:bg-slate-100">
          <div className="font-semibold">{copied ? 'Linket er kopieret ✓' : 'Del med en ven →'}</div>
          <div className="mt-1 text-sm text-slate-500">Kender du en, der også skal med? Send linket.</div>
        </button>
      </div>
      <button onClick={onReset} className="mt-5 text-sm underline">Ansøg for en anden</button>
    </div>
  );
}
