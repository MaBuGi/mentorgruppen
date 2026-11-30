import { useCallback, useEffect, useReducer, useState } from 'react';
import { makeApi, type Api, type User, type Week } from './api';
import Login, { ASK_PASSWORD_KEY, remember } from './Login';
import SetPassword from './SetPassword';
import NameSetup from './NameSetup';
import Problems from './Problems';
import Admin from './Admin';
import Runde2 from './Runde2';
import Ansog from './Ansog';
import { ONLY_APPLY } from './config';
import Emblem, { MentorTitle } from './Emblem';
import ThemeToggle from './Theme';

// Konkurrence-fanen er lukket (holdkonkurrencen var 15/11); resultatet kan stadig ses under Admin → Konkurrence.
// #ansog er den offentlige ansøgning til Runde 2-træningen; den virker også uden login.
type Tab = 'opgaver' | 'runde2' | 'ansog' | 'admin';
const tabFromHash = (): Tab => {
  const h = location.hash.replace('#', '');
  return h === 'admin' || h === 'runde2' || h === 'ansog' ? h : 'opgaver';
};

export default function App() {
  const [api, setApi] = useState<Api | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [name, setName] = useState<string | null | undefined>(undefined);
  const [admin, setAdmin] = useState(false);
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [tab, setTab] = useState<Tab>(tabFromHash());
  const [unseen, setUnseen] = useState(0); // Runde 2: ny feedback, eleven ikke har set
  const [pending, setPending] = useState(0); // Runde 2: løsninger, der venter på feedback (kun admins)
  const [pwOpen, setPwOpen] = useState(false); // "Adgangskode" i topbjælken
  const [, rerender] = useReducer((x: number) => x + 1, 0);

  useEffect(() => {
    makeApi().then(setApi).catch((e) => setError(String(e.message ?? e)));
    const onHash = () => { setTab(tabFromHash()); rerender(); }; // rerender: #login er ikke en fane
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
      const [n, a, w] = await Promise.all([api.getProfile(), api.isAdmin(), api.weeks()]);
      setName(n);
      setAdmin(a);
      setWeeks(w);
      api.r2Mine().then((s) => setUnseen(s.filter((x) => x.reviewed_at && !x.seen_at).length)).catch(() => {});
      if (a) api.adminR2().then((d) => setPending(d.submissions.filter((x) => !x.reviewed_at).length)).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api, user]);
  useEffect(() => { void loadUser(); }, [loadUser]);

  const go = (t: Tab) => { location.hash = t; setTab(t); };

  if (error) return <Shell><Card><h2 className="text-lg font-semibold text-red-700">Noget gik galt</h2><p className="mt-2 text-sm">{error}</p></Card></Shell>;
  if (!api || user === undefined || (user && name === undefined)) return <Shell><Spinner /></Shell>;
  // Kun ansøgning (config.ts): elever ser kun ansøgningen; login kun via #login, og kun administratorer ser resten.
  if (ONLY_APPLY && !user && location.hash !== '#login') return <Shell><Ansog api={api} loggedIn={false} /></Shell>;
  if (ONLY_APPLY && user && !admin) {
    return (
      <Shell right={<button className="rounded-md px-2 py-1 text-sm hover:bg-slate-100" onClick={() => api.signOut()}>Log ud</button>}>
        <Ansog api={api} loggedIn={false} email={user.email} />
      </Shell>
    );
  }
  if (!user && tab === 'ansog') {
    return <Shell right={<a href="#opgaver" className="rounded-md px-2 py-1 text-sm hover:bg-slate-100">Log ind</a>}><Ansog api={api} loggedIn={false} /></Shell>;
  }
  if (!user) return <Shell><Login api={api} /></Shell>;
  const ask = sessionStorage.getItem(ASK_PASSWORD_KEY);
  if (pwOpen || ask === 'reset' || (ask === 'new' && !user.hasPassword)) {
    const done = () => { sessionStorage.removeItem(ASK_PASSWORD_KEY); setPwOpen(false); rerender(); };
    return <Shell><SetPassword api={api} email={user.email} change={pwOpen && user.hasPassword} onDone={done} /></Shell>;
  }
  if (ask) sessionStorage.removeItem(ASK_PASSWORD_KEY);
  if (!name) return <Shell><NameSetup api={api} email={user.email} onDone={(n) => setName(n)} /></Shell>;

  const shown: Tab = tab === 'admin' && !admin ? 'opgaver' : tab;
  return (
    <Shell
      nav={
        <>
          <NavButton active={shown === 'opgaver'} onClick={() => go('opgaver')}>Opgaver</NavButton>
          <NavButton active={shown === 'runde2'} onClick={() => go('runde2')} badge={unseen}>Runde 2</NavButton>
          <NavButton active={shown === 'ansog'} onClick={() => go('ansog')}>Ansøg</NavButton>
          {admin && <NavButton active={shown === 'admin'} onClick={() => go('admin')} badge={pending}>Admin</NavButton>}
        </>
      }
      right={
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden font-medium sm:inline">{name}</span>
          <button className="rounded-md px-2 py-1 text-slate-600 hover:bg-slate-100 hover:text-fg" onClick={() => setPwOpen(true)}>Adgangskode</button>
          <button className="rounded-md px-2 py-1 text-slate-600 hover:bg-slate-100 hover:text-fg" onClick={() => api.signOut()}>Log ud</button>
        </div>
      }
      mock={api.mock}
    >
      {shown === 'opgaver' && <Problems api={api} weeks={weeks} />}
      {shown === 'runde2' && <Runde2 api={api} onUnseen={setUnseen} />}
      {shown === 'ansog' && <Ansog api={api} loggedIn email={user.email} />}
      {shown === 'admin' && <Admin api={api} weeks={weeks} onPending={setPending} />}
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
              <MentorTitle color="text-[#ffffff]" className="text-lg" />
              <div className="text-[11px] text-slate-500">TalentCamp</div>
            </div>
          </a>
          <nav className="order-3 flex w-full gap-1 sm:order-none sm:w-auto">{nav}</nav>
          <div className="ml-auto flex items-center gap-2">{right}<ThemeToggle /></div>
        </div>
        {mock && <div className="bg-amber-400 px-4 py-1 text-center text-xs font-semibold text-amber-950">Testtilstand: data ligger kun i denne browser. Login-kode: 123456</div>}
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
      <footer className="py-6 text-center text-xs text-slate-500">
        <a className="underline" href="https://talentcamp.dk" target="_blank" rel="noreferrer">talentcamp.dk</a>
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
