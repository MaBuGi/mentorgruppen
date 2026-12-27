import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { makeApi, type AdminR2, type Api, type Staff, type User, type Week } from './api';
import Login, { ASK_PASSWORD_KEY, remember } from './Login';
import SetPassword from './SetPassword';
import Ansog from './Ansog';
import { ONLY_APPLY } from './config';
import NameSetup from './NameSetup';
import Admin from './Admin';
import Emblem, { MentorTitle } from './Emblem';
import { ThemeToggle } from './theme';
import Trae from './koncepter/Trae';
import Fokus, { parseFokus, vagt } from './koncepter/Fokus';
import Test from './koncepter/Test';
import { BESTAAET, parseTest, testScore } from './koncepter/test';
import { adgang, useKData } from './koncepter/state';
import { IkonAdmin, IkonMig, IkonTegn, IkonTrae, IkonVideoer } from './koncepter/icons';
import Videoer from './koncepter/Videoer';
import Tegnebraet from './geo/Tegnebraet';
import { AABNER } from './koncepter/data';
import Klokke from './Notifikationer';
import MinSide from './MinSide';
import Tider from './Tider';
import Indstillinger, { Menu } from './Indstillinger';

// Forsiden er træet med koncepterne (#trae); et koncept åbnes i fokus-tilstand (#koncept/<id>…, uden menuen).
// Koncepter (#koncepter, #koncepter/<id>) er videoerne; de lægges op i Admin → Videoer.
// Konkurrence-fanen er lukket (holdkonkurrencen var 15/11); resultatet kan stadig ses på #admin/konkurrence (skjult i menuen).
// Opgaver-fanen (1. runde, ugeopgaverne) er lukket nu, hvor 1. runde er overstået; administratorerne kan stadig se
// ugeopgaverne og elevernes fremskridt på #admin/ugeopgaver (skjult i menuen). Gamle links til #opgaver åbner Runde 2.
// Strategier-fanen (indlejrede YouTube-videoer) er fjernet: YouTube viste reklamer. Ingen YouTube på siden.
type Tab = 'trae' | 'koncept' | 'koncepter' | 'test' | 'tegn' | 'min' | 'ansog' | 'indstillinger' | 'admin';
// #admin/r2/123 (link i notifikationsmailen) åbner Admin → Besvarelser med løsning 123.
const tabFromHash = (): Tab => {
  const h = location.hash.replace('#', '').split('/')[0];
  // #ansog er den offentlige ansøgning til Runde 2-træningen; den virker også uden login.
  // Runde 2-fanen og Min træningsplan er skjult for eleverne (mentorerne ser planerne under Admin → Træningsplaner);
  // gamle links (#runde2, #opgaver, #plan) åbner træet.
  return h === 'admin' || h === 'min' || h === 'ansog' || h === 'indstillinger' || h === 'koncept' || h === 'koncepter' || h === 'test' || h === 'tegn' ? h : 'trae';
};

// Løsninger uden feedback i de emner, man retter (assistenter med valgte emner ser kun deres egne i tallet).
export const myPending = (d: AdminR2, staff: Staff | null) => {
  const topic = Object.fromEntries(d.problems.map((p) => [p.id, p.topic]));
  return d.submissions.filter((s) => !s.reviewed_at && (!staff?.topics || staff.topics.includes(topic[s.problem_id]))).length;
};

export default function App() {
  const [api, setApi] = useState<Api | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [name, setName] = useState<string | null | undefined>(undefined);
  const [staff, setStaff] = useState<Staff | null>(null); // admin eller assistent; null for elever
  const admin = staff !== null;
  const [alpha, setAlpha] = useState(false); // Alpha-tester: ser hele siden nu, men intet admin
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [tab, setTab] = useState<Tab>(tabFromHash());
  const [hash, setHash] = useState(location.hash);
  const [pending, setPending] = useState(0); // Runde 2: løsninger, der venter på feedback (kun admins)
  const [pwOpen, setPwOpen] = useState(false); // "Adgangskode" i menuen
  const [, rerender] = useReducer((x: number) => x + 1, 0);

  useEffect(() => {
    makeApi().then(setApi).catch((e) => setError(String(e.message ?? e)));
    // Vagten i fokus-tilstanden kan stoppe et skift væk fra en uløst opgave (fx browserens tilbage-knap): så sættes
    // den gamle adresse tilbage, og fokus-tilstanden spørger "Er du sikker?".
    let last = location.hash;
    const onHash = (e: HashChangeEvent) => {
      if (vagt.fn && vagt.fn(location.hash)) {
        history.replaceState(null, '', new URL(e.oldURL).hash || '#trae');
        return;
      }
      last = location.hash;
      setTab(tabFromHash());
      setHash(last);
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!api) return;
    api.currentUser().then(setUser);
    return api.onAuthChange((u) => setUser((old) => (old?.id === u?.id && old?.hasPassword === u?.hasPassword ? old : u)));
  }, [api]);

  // Husk e-mailen (og om der er en adgangskode) til næste login, også efter "Log ud".
  useEffect(() => { if (user) remember(user.email, user.hasPassword); }, [user]);

  const loadUser = useCallback(async () => {
    if (!api || !user) return;
    setName(undefined);
    try {
      const [n, st, al, w] = await Promise.all([api.getProfile(), api.myStaff().catch(() => null), api.isAlpha().catch(() => false), api.weeks()]);
      setName(n);
      setStaff(st);
      setAlpha(al);
      setWeeks(w);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api, user]);
  useEffect(() => { void loadUser(); }, [loadUser]);

  // Admins og assistenter: tjek hvert minut for nye løsninger (tallet på Admin-fanen og i fanens titel), og vis en
  // skrivebordsnotifikation, når der kommer flere, hvis man har slået det til (Admin → Besvarelser).
  useEffect(() => {
    if (!api || !staff) return;
    let last: number | null = null;
    const check = () => api.adminR2().then((d) => {
      const n = myPending(d, staff);
      if (last !== null && n > last && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const note = new Notification('Mentorgruppen: ny løsning', { body: `${n} ${n === 1 ? 'løsning venter' : 'løsninger venter'} på feedback.`, tag: 'r2' });
        note.onclick = () => { focus(); location.hash = 'admin/r2'; };
      }
      last = n;
      setPending(n);
    }).catch(() => {});
    void check();
    const t = setInterval(check, 60_000);
    return () => clearInterval(t);
  }, [api, staff]);
  useEffect(() => {
    document.title = (pending && admin ? `(${pending}) ` : '') + 'Mentorgruppen · TalentCamp';
  }, [pending, admin]);

  if (error) return <Shell><Card><h2 className="text-lg font-semibold text-red-700">Noget gik galt</h2><p className="mt-2 text-sm">{error}</p></Card></Shell>;
  if (!api || user === undefined || (user && name === undefined)) return <Shell><Spinner /></Shell>;
  // Kun ansøgning (config.ts): alle ser kun ansøgningen; login kun via #login, og kun administratorer, assistenter og
  // Alpha-testere ser resten (Alpha uden admin-delen).
  // Undtagelse: optagelsesmailen linker til #min/tider (Mine tider i juleferien), så den adresse viser login.
  const tiderLink = location.hash.startsWith('#min');
  if (ONLY_APPLY && !user && location.hash !== '#login' && !tiderLink) return <Shell><Ansog api={api} loggedIn={false} /></Shell>;
  if (ONLY_APPLY && user && !admin && !alpha) {
    // Optagne elever (har ansøgt) ser Mine tider; alle andre ansøgningen.
    return (
      <Shell right={<button className="rounded-md px-2 py-1 text-sm hover:bg-slate-100" onClick={() => api.signOut()}>Log ud</button>}>
        <KunTider api={api} name={name ?? null} email={user.email} onName={setName} />
      </Shell>
    );
  }
  if (!user && tab === 'ansog') {
    return <Shell right={<a href="#trae" className="rounded-md px-2 py-1 text-sm hover:bg-slate-100">Log ind</a>}><Ansog api={api} loggedIn={false} /></Shell>;
  }
  if (!user) return <Shell><Login api={api} /></Shell>;
  const ask = sessionStorage.getItem(ASK_PASSWORD_KEY);
  if (pwOpen || ask === 'reset' || (ask === 'new' && !user.hasPassword)) {
    const done = () => { sessionStorage.removeItem(ASK_PASSWORD_KEY); setPwOpen(false); rerender(); };
    return <Shell><SetPassword api={api} email={user.email} change={pwOpen && user.hasPassword} onDone={done} /></Shell>;
  }
  if (ask) sessionStorage.removeItem(ASK_PASSWORD_KEY);
  if (!name) return <Shell><NameSetup api={api} email={user.email} onDone={(n) => setName(n)} /></Shell>;
  return <Indlogget api={api} name={name} email={user.email} onPassword={() => setPwOpen(true)} staff={staff} alpha={alpha} weeks={weeks} tab={tab} hash={hash} pending={pending} setPending={setPending} />;
}

function Indlogget({ api, name, email, onPassword, staff, alpha, weeks, tab, hash, pending, setPending }: {
  api: Api; name: string; email: string; onPassword: () => void; staff: Staff | null; alpha: boolean; weeks: Week[]; tab: Tab; hash: string; pending: number; setPending: (n: number) => void;
}) {
  const admin = staff !== null;
  const kd = useKData(api);
  const nyFane = useNyFane(tab === 'koncepter');
  // Hele træet (og Tegnebrættet) før 20/12: mentorer, Alpha-testere og alle, der har bestået Regneteknik-testen
  // (uanset hvornår). Ingen admin-adgang.
  const ts = testScore(kd);
  const helTrae = admin || alpha || (ts !== null && ts >= BESTAAET);
  const adg = adgang(kd, admin || alpha, helTrae); // skjulte grene og grå koncepter gælder også dem, der har bestået testen
  const kIds = new Set(kd.problems.map((p) => p.id));
  const nye = kd.subs.filter((s) => s.reviewed_at && !s.seen_at);
  const unseenK = nye.filter((s) => kIds.has(s.problem_id)).length;
  const go = (t: Tab) => { location.hash = t; };

  const sti = tab === 'koncept' ? parseFokus(hash) : null;
  if (sti) return <Fokus api={api} data={kd} sti={sti} adg={adg} />;
  if (tab === 'test') return <Test api={api} data={kd} sti={parseTest(hash)} />; // Regneteknik-testen (fuld skærm)

  // Tegnebrættet hører til geometrien: elever ser det først, når de andre felter end Regneteknik åbner (20/12).
  const tegn = helTrae || Date.now() >= new Date(AABNER.dato).getTime();
  const shown: Tab = (tab === 'admin' && !admin) || (tab === 'tegn' && !tegn) || tab === 'koncept' ? 'trae' : tab;
  return (
    <Shell
      nav={[
        { id: 'trae', label: 'Træet', icon: <IkonTrae /> },
        { id: 'koncepter', label: 'Koncepter', icon: <IkonVideoer />, ny: nyFane },
        ...(tegn ? [{ id: 'tegn', label: 'Tegnebræt', icon: <IkonTegn /> }] : []),
        { id: 'min', label: 'Min side', icon: <IkonMig />, badge: unseenK },
        ...(admin ? [{ id: 'admin', label: 'Admin', icon: <IkonAdmin />, badge: pending }] : []),
      ]}
      active={shown}
      onNav={(t) => go(t as Tab)}
      right={
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden font-medium sm:inline">{name}</span>
          {staff?.role === 'assistent' && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-800">Assistent</span>}
        </div>
      }
      klokke={<Klokke api={api} data={kd} />}
      menu={<Menu name={name} onPassword={onPassword} onSignOut={() => api.signOut()} />}
      mock={api.mock}
    >
      {shown === 'trae' && <Trae data={kd} adg={adg} />}
      {shown === 'koncepter' && <Videoer api={api} data={kd} adg={adg} hash={hash} staff={admin} />}
      {shown === 'tegn' && <Tegnebraet />}
      {shown === 'min' && (hash.startsWith('#min/tider') ? <Tider api={api} name={name} staff={admin} /> : <MinSide api={api} data={kd} name={name} staff={admin} />)}
      {shown === 'ansog' && <Ansog api={api} loggedIn email={email} />}
      {shown === 'indstillinger' && <Indstillinger />}
      {shown === 'admin' && staff && <Admin api={api} weeks={weeks} staff={staff} onPending={setPending} />}
    </Shell>
  );
}

// Mens kun ansøgningen er åben (ONLY_APPLY): elever, der har ansøgt, ser Mine tider; andre ansøgningen.
function KunTider({ api, name, email, onName }: { api: Api; name: string | null; email: string; onName: (n: string) => void }) {
  const [maa, setMaa] = useState<boolean | null>(null);
  useEffect(() => { api.mineTider().then((m) => setMaa(m.maa)).catch(() => setMaa(false)); }, [api]);
  if (maa === null) return <Spinner />;
  if (!maa) return <Ansog api={api} loggedIn={false} email={email} />;
  if (!name) return <NameSetup api={api} email={email} onDone={onName} />;
  return <Tider api={api} name={name} alene />;
}

type NavItem = { id: string; label: string; icon: React.ReactNode; badge?: number; ny?: boolean };
const NyMaerke = () => <span className="ny-maerke rounded-full px-1.5 py-0.5 text-[10px] font-black leading-none tracking-wide">NY</span>;
// Fanen Koncepter lyser med "NY", til den er åbnet første gang i denne browser. Fjern det igen, når den ikke er ny længere.
const NY_KEY = 'mentorgruppen-koncepter-set';
function useNyFane(aktiv: boolean): boolean {
  const [ny, setNy] = useState(() => { try { return !localStorage.getItem(NY_KEY); } catch { return false; } });
  useEffect(() => {
    if (!aktiv) return;
    setNy(false);
    try { localStorage.setItem(NY_KEY, '1'); } catch { /* privat vindue */ }
  }, [aktiv]);
  return ny && !aktiv;
}

function Shell({ children, nav, active, onNav, right, klokke, menu, mock }: {
  children: React.ReactNode; nav?: NavItem[]; active?: string; onNav?: (id: string) => void; right?: React.ReactNode; klokke?: React.ReactNode; menu?: React.ReactNode; mock?: boolean;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-night/95 text-fg shadow backdrop-blur">
        <div className="mx-auto flex h-[60px] max-w-7xl items-center gap-x-6 px-4">
          <a href="#trae" className="flex shrink-0 items-center gap-3">
            <Emblem className="h-10 w-10" />
            <div className="leading-tight">
              <MentorTitle className="text-lg" />
              <div className="text-[11px] text-slate-500">TalentCamp</div>
            </div>
          </a>
          {nav && <TopNav items={nav} active={active!} onNav={onNav!} className="hidden h-full md:flex" />}
          <div className="ml-auto flex items-center gap-2">{right}{klokke}<ThemeToggle />{menu}</div>
        </div>
        {mock && <div className="bg-amber-400 px-4 py-1 text-center text-xs font-semibold text-amber-950">Testtilstand: data ligger kun i denne browser. Login-kode: 123456</div>}
      </header>
      <main className={'mx-auto w-full max-w-6xl flex-1 px-4 py-6 ' + (nav ? 'pb-24 md:pb-6' : '')}>{children}</main>
      <footer className={'py-6 text-center text-xs text-slate-500 ' + (nav ? 'mb-16 md:mb-0' : '')}>
        Mentorgruppen · TalentCamp · <a className="underline" href="https://talentcamp.dk" target="_blank" rel="noreferrer">talentcamp.dk</a>
      </footer>
      {/* På mobil: menuen som en ikonbjælke nederst. */}
      {nav && (
        <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-night/95 backdrop-blur md:hidden">
          {nav.map((n) => (
            <button key={n.id} onClick={() => onNav!(n.id)}
              className={'relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ' + (active === n.id ? 'text-tc' : 'text-slate-500')}>
              <span className={n.ny ? 'ny-ikon' : undefined}>{n.icon}</span>{n.label}
              {n.ny && <span className="absolute left-[calc(50%+8px)] top-1"><NyMaerke /></span>}
              {!!n.badge && <span className="absolute right-[calc(50%-20px)] top-1 rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">{n.badge}</span>}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

// Menuen øverst (som hos Brilliant): ikon + tekst, og en streg under den aktive fane, der glider hen til den nye.
function TopNav({ items, active, onNav, className }: { items: NavItem[]; active: string; onNav: (id: string) => void; className?: string }) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [line, setLine] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[active];
      if (el) setLine({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    addEventListener('resize', measure);
    return () => removeEventListener('resize', measure);
  }, [active, items.length]);
  return (
    <nav className={'relative items-stretch gap-1 ' + (className ?? '')}>
      {items.map((n) => (
        <button key={n.id} ref={(el) => { refs.current[n.id] = el; }} onClick={() => onNav(n.id)}
          className={'group relative flex items-center gap-2 whitespace-nowrap px-3 text-sm font-semibold transition ' + (active === n.id ? 'text-fg' : 'text-slate-500 hover:text-fg')}>
          <span className="transition group-hover:-translate-y-0.5 group-hover:scale-110"><span className={'block ' + (n.ny ? 'ny-ikon' : '')}>{n.icon}</span></span>
          {n.label}
          {n.ny && <NyMaerke />}
          {!!n.badge && <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{n.badge}</span>}
        </button>
      ))}
      {line && <span className="absolute bottom-0 h-[3px] rounded-full bg-tc transition-all duration-300 ease-out" style={{ left: line.left + 8, width: line.width - 16 }} />}
    </nav>
  );
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={'rounded-xl border border-slate-200 bg-white p-5 shadow-sm ' + (className ?? '')}>{children}</div>;
}

export function Spinner() {
  return <div className="flex justify-center py-16"><div className="h-8 w-8 animate-spin rounded-full border-4 border-tc-light border-t-tc" /></div>;
}
