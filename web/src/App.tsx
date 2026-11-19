import { useCallback, useEffect, useState } from 'react';
import { makeApi, type AdminR2, type Api, type Staff, type User, type Week } from './api';
import Login from './Login';
import NameSetup from './NameSetup';
import Problems from './Problems';
import Admin from './Admin';
import Runde2 from './Runde2';
import Emblem, { MentorTitle } from './Emblem';

// Konkurrence-fanen er lukket (holdkonkurrencen var 15/11); resultatet kan stadig ses under Admin → Konkurrence.
type Tab = 'opgaver' | 'runde2' | 'admin';
// #admin/r2/123 (link i notifikationsmailen) åbner Admin → Runde 2 med løsning 123.
const tabFromHash = (): Tab => {
  const h = location.hash.replace('#', '').split('/')[0];
  return h === 'admin' || h === 'runde2' ? h : 'opgaver';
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
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [tab, setTab] = useState<Tab>(tabFromHash());
  const [unseen, setUnseen] = useState(0); // Runde 2: ny feedback, eleven ikke har set
  const [pending, setPending] = useState(0); // Runde 2: løsninger, der venter på feedback (kun admins)

  useEffect(() => {
    makeApi().then(setApi).catch((e) => setError(String(e.message ?? e)));
    const onHash = () => setTab(tabFromHash());
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!api) return;
    api.currentUser().then(setUser);
    return api.onAuthChange((u) => setUser((old) => (old?.id === u?.id ? old : u)));
  }, [api]);

  const loadUser = useCallback(async () => {
    if (!api || !user) return;
    setName(undefined);
    try {
      const [n, st, w] = await Promise.all([api.getProfile(), api.myStaff().catch(() => null), api.weeks()]);
      setName(n);
      setStaff(st);
      setWeeks(w);
      api.r2Mine().then((s) => setUnseen(s.filter((x) => x.reviewed_at && !x.seen_at).length)).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api, user]);
  useEffect(() => { void loadUser(); }, [loadUser]);

  // Admins og assistenter: tjek hvert minut for nye løsninger (tallet på Admin-fanen og i fanens titel), og vis en
  // skrivebordsnotifikation, når der kommer flere, hvis man har slået det til (Admin → Runde 2).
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

  const go = (t: Tab) => { location.hash = t; setTab(t); };

  if (error) return <Shell><Card><h2 className="text-lg font-semibold text-red-700">Noget gik galt</h2><p className="mt-2 text-sm">{error}</p></Card></Shell>;
  if (!api || user === undefined || (user && name === undefined)) return <Shell><Spinner /></Shell>;
  if (!user) return <Shell><Login api={api} /></Shell>;
  if (!name) return <Shell><NameSetup api={api} email={user.email} onDone={(n) => setName(n)} /></Shell>;

  const shown: Tab = tab === 'admin' && !admin ? 'opgaver' : tab;
  return (
    <Shell
      nav={
        <>
          <NavButton active={shown === 'opgaver'} onClick={() => go('opgaver')}>Opgaver</NavButton>
          <NavButton active={shown === 'runde2'} onClick={() => go('runde2')} badge={unseen}>Runde 2</NavButton>
          {admin && <NavButton active={shown === 'admin'} onClick={() => go('admin')} badge={pending}>Admin</NavButton>}
        </>
      }
      right={
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden font-medium sm:inline">{name}</span>
          {staff?.role === 'assistent' && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-800">Assistent</span>}
          <button className="rounded-md px-2 py-1 text-slate-600 hover:bg-slate-100 hover:text-fg" onClick={() => api.signOut()}>Log ud</button>
        </div>
      }
      mock={api.mock}
    >
      {shown === 'opgaver' && <Problems api={api} weeks={weeks} />}
      {shown === 'runde2' && <Runde2 api={api} onUnseen={setUnseen} />}
      {shown === 'admin' && staff && <Admin api={api} weeks={weeks} staff={staff} onPending={setPending} />}
    </Shell>
  );
}

function Shell({ children, nav, right, mock }: { children: React.ReactNode; nav?: React.ReactNode; right?: React.ReactNode; mock?: boolean }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-200 bg-night text-fg shadow">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <a href="#opgaver" className="flex items-center gap-3">
            <Emblem className="h-11 w-11" />
            <div className="leading-tight">
              <MentorTitle color="text-tc" className="text-lg" />
              <div className="text-[11px] text-slate-500">TalentCamp</div>
            </div>
          </a>
          <nav className="order-3 flex w-full gap-1 sm:order-none sm:w-auto">{nav}</nav>
          <div className="ml-auto">{right}</div>
        </div>
        {mock && <div className="bg-amber-400 px-4 py-1 text-center text-xs font-semibold text-amber-950">Testtilstand: data ligger kun i denne browser. Login-kode: 123456</div>}
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
      <footer className="py-6 text-center text-xs text-slate-500">
        Opgaverne er fra Abelkonkurrencen (første og anden runde samt finalen), oversat til dansk. · <a className="underline" href="https://talentcamp.dk" target="_blank" rel="noreferrer">talentcamp.dk</a>
      </footer>
    </div>
  );
}

function NavButton({ active, onClick, children, badge }: { active: boolean; onClick: () => void; children: React.ReactNode; badge?: number }) {
  return (
    <button onClick={onClick}
      className={'relative rounded-md px-3 py-1.5 text-sm font-medium transition ' + (active ? 'bg-tc text-white' : 'text-slate-700 hover:bg-slate-100 hover:text-fg')}>
      {children}
      {!!badge && <span className="ml-1.5 rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{badge}</span>}
    </button>
  );
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={'rounded-xl border border-slate-200 bg-white p-5 shadow-sm ' + (className ?? '')}>{children}</div>;
}

export function Spinner() {
  return <div className="flex justify-center py-16"><div className="h-8 w-8 animate-spin rounded-full border-4 border-tc-light border-t-tc" /></div>;
}
