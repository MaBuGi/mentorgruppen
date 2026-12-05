import { useCallback, useEffect, useState } from 'react';
import type { AlphaMember, Api, Role, StaffMember, Topic } from './api';
import { fmtDateTime } from './format';
import { Card, Spinner } from './App';
import { TOPICS } from './Runde2';

// Admin → Hold (kun admins): hvem der er admin eller assistent. En assistent har admin-adgang (ser alt og retter),
// får en mail ved hver ny Runde 2-løsning i sine emner og kan ikke ændre holdet. Personen skal logge ind med
// præcis den e-mail, der står her.

export default function AdminStaff({ api }: { api: Api }) {
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [round, setRound] = useState(0); // ny tom formular efter hver gemning

  const load = useCallback(async () => {
    try {
      setStaff(await api.adminStaff());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api]);
  useEffect(() => { void load(); }, [load]);

  if (!staff) return error ? <Card className="text-sm text-red-700">{error}</Card> : <Spinner />;
  return (
    <div className="space-y-5">
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <Card className="p-0">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
            <tr><th className="px-4 py-2">Person</th><th className="px-2 py-2">Rolle</th><th className="px-2 py-2">Retter</th><th className="px-2 py-2">Mail</th><th /></tr>
          </thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.email} className="border-t border-slate-100">
                <td className="px-4 py-2">
                  <div className="font-medium">{s.name ?? <i className="text-slate-400">har ikke logget ind</i>}{s.me && <span className="text-slate-500"> (dig)</span>}</div>
                  <div className="text-xs text-slate-500">{s.email}</div>
                </td>
                <td className="px-2 py-2">
                  <span className={'rounded-full px-2 py-0.5 text-xs font-semibold ' + (s.role === 'admin' ? 'bg-tc-light text-tc' : 'bg-violet-100 text-violet-800')}>
                    {s.role === 'admin' ? 'Admin' : 'Assistent'}
                  </span>
                </td>
                <td className="px-2 py-2 text-xs">{s.topics ? s.topics.map((t) => TOPICS.find(([k]) => k === t)?.[1]).join(', ') : 'Alle emner'}</td>
                <td className="px-2 py-2 text-xs">{s.notify ? '✓' : '–'}</td>
                <td className="px-4 py-2 text-right">
                  <button onClick={() => setEditing(s)} className="text-xs text-slate-500 underline hover:text-tc">Ret</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {error && <p className="px-4 pb-3 text-sm text-rose-700">{error}</p>}
      </Card>
      <StaffForm key={`${editing?.email ?? 'ny'}-${round}`} api={api} member={editing}
        onDone={async () => { setEditing(null); setRound((r) => r + 1); await load(); }} />
    </div>
    <AlphaKort api={api} />
    </div>
  );
}

// Alpha-testere: ser hele siden (træet, Strategier …), mens den ellers kun viser ansøgningen. Ingen admin-adgang.
function AlphaKort({ api }: { api: Api }) {
  const [list, setList] = useState<AlphaMember[] | null>(null);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fjern, setFjern] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setList(await api.adminAlpha()); } catch (e) { setError((e as Error).message); }
  }, [api]);
  useEffect(() => { void load(); }, [load]);
  async function run(f: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try { await f(); await load(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Card>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h3 className="font-semibold text-tc">Alpha-testere</h3>
        <span className="text-xs text-slate-500">
          ser hele siden nu (træet, Strategier, Indstillinger), men intet admin. Alle andre ser kun ansøgningen. De logger ind
          via <code>#login</code> med præcis denne e-mail.
        </span>
      </div>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void run(async () => { await api.adminSetAlpha(email, true); setEmail(''); }); }}>
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required placeholder="navn@eksempel.dk"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-tc" />
        <button disabled={busy || !email.trim()} className="rounded-lg bg-tc px-4 py-2 text-sm font-semibold text-white hover:bg-tc-dark disabled:opacity-50">
          Tilføj
        </button>
      </form>
      {error && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
      {!list ? <Spinner /> : list.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">Ingen Alpha-testere endnu.</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 text-sm">
          {list.map((a) => (
            <li key={a.email} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{a.name ?? <i className="text-slate-400">har ikke logget ind</i>}</div>
                <div className="truncate text-xs text-slate-500">{a.email} · tilføjet {fmtDateTime(a.added_at)}</div>
              </div>
              {fjern === a.email ? (
                <>
                  <span className="text-xs">Fjern adgangen?</span>
                  <button disabled={busy} onClick={() => run(() => api.adminSetAlpha(a.email, false))} className="rounded-md bg-rose-500 px-2.5 py-1 text-xs font-semibold text-white">Ja, fjern</button>
                  <button onClick={() => setFjern(null)} className="rounded-md px-2 py-1 text-xs hover:bg-slate-100">Nej</button>
                </>
              ) : (
                <button onClick={() => setFjern(a.email)} className="text-xs text-slate-500 hover:text-rose-700">Fjern</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function StaffForm({ api, member, onDone }: { api: Api; member: StaffMember | null; onDone: () => Promise<void> }) {
  const [email, setEmail] = useState(member?.email ?? '');
  const [role, setRole] = useState<Role>(member?.role ?? 'assistent');
  const [all, setAll] = useState(member ? !member.topics : true);
  const [topics, setTopics] = useState<Topic[]>(member?.topics ?? []);
  const [notify, setNotify] = useState(member ? member.notify : true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  async function run(f: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try { await f(); await onDone(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const save = () => run(() => {
    if (!all && !topics.length) throw new Error('Vælg mindst ét emne (eller "Alle emner").');
    return api.adminSetStaff(email, role, all ? null : topics, notify);
  });

  return (
    <Card>
      <h3 className="font-semibold text-tc">{member ? `Ret ${member.name ?? member.email}` : 'Tilføj assistent eller admin'}</h3>
      <div className="mt-3 space-y-3 text-sm">
        <label className="block">
          <span className="text-xs text-slate-500">E-mail (den, personen logger ind med)</span>
          <input value={email} onChange={(e) => setEmail(e.target.value)} disabled={!!member} type="email" placeholder="navn@eksempel.dk"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-tc disabled:opacity-60" />
        </label>
        <div className="flex gap-2">
          {(['assistent', 'admin'] as Role[]).map((r) => (
            <button key={r} onClick={() => setRole(r)} disabled={member?.me}
              className={'flex-1 rounded-lg px-3 py-2 text-left ring-1 disabled:opacity-60 ' + (role === r ? 'bg-tc-light ring-tc' : 'bg-white ring-slate-300')}>
              <div className="font-semibold">{r === 'admin' ? 'Admin' : 'Assistent'}</div>
              <div className="text-[11px] text-slate-500">{r === 'admin' ? 'Alt, også holdet' : 'Ser alt og retter; mail ved nye løsninger'}</div>
            </button>
          ))}
        </div>
        <div>
          <span className="text-xs text-slate-500">Retter i Runde 2</span>
          <div className="mt-1 flex flex-wrap gap-2">
            <Chip on={all} onClick={() => setAll(true)}>Alle emner</Chip>
            {TOPICS.map(([t, l]) => (
              <Chip key={t} on={!all && topics.includes(t)} onClick={() => {
                setAll(false);
                setTopics((old) => (old.includes(t) ? old.filter((x) => x !== t) : [...old, t]));
              }}>{l}</Chip>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="h-4 w-4 accent-tc" />
          Mail ved hver ny løsning i disse emner
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button disabled={busy || !email.trim()} onClick={save} className="rounded-lg bg-tc px-4 py-2 font-semibold text-white hover:bg-tc-dark disabled:opacity-50">
            {member ? 'Gem' : 'Tilføj'}
          </button>
          {member && <button onClick={() => onDone()} className="rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100">Fortryd</button>}
          <span className="ml-auto" />
          {member && !member.me && (confirm ? (
            <>
              <span className="text-xs">Fjern adgangen?</span>
              <button disabled={busy} onClick={() => run(() => api.adminRemoveStaff(member.email))} className="rounded-md bg-rose-500 px-2.5 py-1 text-xs font-semibold text-white">Ja, fjern</button>
              <button onClick={() => setConfirm(false)} className="rounded-md px-2 py-1 text-xs hover:bg-slate-100">Nej</button>
            </>
          ) : (
            <button onClick={() => setConfirm(true)} className="text-xs text-slate-500 hover:text-rose-700">Fjern fra holdet</button>
          ))}
        </div>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-rose-800">{error}</p>}
      </div>
    </Card>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={'rounded-full px-3 py-1 text-xs font-semibold ring-1 ' + (on ? 'bg-tc text-white ring-tc' : 'bg-white text-slate-600 ring-slate-300 hover:ring-tc')}>
      {children}
    </button>
  );
}
