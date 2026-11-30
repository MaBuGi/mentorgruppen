import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminR2, AdminR2Submission, Api, StorageUse, Topic, Verdict } from './api';
import { Card, Spinner } from './App';
import { Box } from './Admin';
import MathHtml from './MathHtml';
import UserText from './UserText';
import { StatusBadge, Thumbs, TOPICS, VERDICT } from './Runde2';
import { fmtBytes } from './image';
import { fmtDateTime } from './format';

// Admin → Runde 2: alle indsendte løsninger. Vælg en løsning, se billederne, svaret/idéen og elevens tidligere forsøg,
// og giv en vurdering og skriftlig feedback. "Gem og næste" springer videre til den ældste løsning uden feedback.

type Filter = 'venter' | 'alle' | 'feedback';
const FREE_PLAN = 1024 ** 3; // Supabase Free: 1 GB fil-lager
const TOPIC_SHORT: Record<Topic, string> = { algebra: 'Alg', kombinatorik: 'Komb', talteori: 'Tal', geometri: 'Geo' };

export default function AdminRunde2({ api, onPending }: { api: Api; onPending?: (n: number) => void }) {
  const [data, setData] = useState<AdminR2 | null>(null);
  const [use, setUse] = useState<StorageUse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('venter');
  const [topic, setTopic] = useState<Topic | ''>('');
  const [selected, setSelected] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const [d, u] = await Promise.all([api.adminR2(), api.adminR2Storage().catch(() => null)]);
      setData(d);
      setUse(u);
      setError(null);
      onPending?.(d.submissions.filter((s) => !s.reviewed_at).length);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api, onPending]);
  useEffect(() => {
    void load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const problems = useMemo(() => Object.fromEntries((data?.problems ?? []).map((p) => [p.id, p])), [data]);
  const list = useMemo(() => {
    const subs = (data?.submissions ?? []).filter((s) => (!topic || problems[s.problem_id]?.topic === topic)
      && (filter === 'alle' || (filter === 'venter' ? !s.reviewed_at : !!s.reviewed_at)));
    // Ventende: ældste først (dem, der har ventet længst). Ellers nyeste først.
    return filter === 'venter' ? subs : [...subs].reverse();
  }, [data, filter, topic, problems]);

  const sel = data?.submissions.find((s) => s.id === selected) ?? null;
  const pending = (data?.submissions ?? []).filter((s) => !s.reviewed_at);
  const students = new Set((data?.submissions ?? []).map((s) => s.user_id)).size;

  function next(after: number) {
    const rest = pending.filter((s) => s.id !== after && (!topic || problems[s.problem_id]?.topic === topic));
    setSelected(rest[0]?.id ?? null);
  }

  if (error && !data) return <Card className="text-sm text-red-700">{error}</Card>;
  if (!data) return <Spinner />;
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-4">
        <Box label="Venter på feedback" value={pending.length} />
        <Box label="Indsendelser i alt" value={data.submissions.length} />
        <Box label="Elever" value={students} />
        <Card className="py-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Billeder (lager)</div>
          <div className="text-3xl font-bold tabular-nums text-tc">{use ? fmtBytes(use.bytes) : '–'}</div>
          {use && (
            <>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-tc" style={{ width: `${Math.min(100, (100 * use.bytes) / FREE_PLAN)}%` }} /></div>
              <div className="mt-1 text-[11px] text-slate-500">{use.files} filer · {((100 * use.bytes) / FREE_PLAN).toFixed(1)} % af 1 GB</div>
            </>
          )}
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        {([['venter', `Venter (${pending.length})`], ['feedback', 'Med feedback'], ['alle', 'Alle']] as [Filter, string][]).map(([k, label]) => (
          <button key={k} onClick={() => setFilter(k)}
            className={'rounded-full px-3 py-1 ' + (filter === k ? 'bg-tc text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-tc')}>{label}</button>
        ))}
        <select value={topic} onChange={(e) => setTopic(e.target.value as Topic | '')} className="ml-auto rounded-md border border-slate-300 bg-white px-2 py-1">
          <option value="">Alle emner</option>
          {TOPICS.map(([t, l]) => <option key={t} value={t}>{l}</option>)}
        </select>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Card className="max-h-[75vh] overflow-y-auto p-0">
          {list.length === 0 && <p className="p-5 text-center text-sm text-slate-500">{filter === 'venter' ? 'Alt er rettet 🎉' : 'Ingen løsninger.'}</p>}
          <ul>
            {list.map((s) => {
              const p = problems[s.problem_id];
              return (
                <li key={s.id}>
                  <button onClick={() => setSelected(s.id)}
                    className={'flex w-full items-center gap-3 border-b border-slate-100 px-4 py-2.5 text-left hover:bg-slate-50 ' + (selected === s.id ? 'bg-tc-light' : '')}>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{s.name ?? s.email}</div>
                      <div className="truncate text-xs text-slate-500">{p ? `${TOPIC_SHORT[p.topic]} ${p.nr} · ${p.source}` : s.problem_id}</div>
                      <div className="text-[11px] text-slate-500">{fmtDateTime(s.created_at)} · {s.images.length} s.</div>
                    </div>
                    {filter !== 'venter' && <StatusBadge status={s.reviewed_at ? (s.verdict as Verdict) : 'venter'} />}
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>

        {sel
          ? <Review key={sel.id} api={api} data={data} sub={sel} onSaved={async (goNext) => { await load(); if (goNext) next(sel.id); }}
              onDeleted={async () => { setSelected(null); await load(); }} />
          : <Card className="text-center text-sm text-slate-500">Vælg en løsning til venstre.</Card>}
      </div>
      {error && <Card className="text-sm text-red-700">{error}</Card>}
    </div>
  );
}

function Review({ api, data, sub, onSaved, onDeleted }: {
  api: Api; data: AdminR2; sub: AdminR2Submission; onSaved: (next: boolean) => Promise<void>; onDeleted: () => Promise<void>;
}) {
  const p = data.problems.find((x) => x.id === sub.problem_id);
  const [verdict, setVerdict] = useState<Verdict | null>(sub.verdict);
  const [text, setText] = useState(sub.feedback ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showKey, setShowKey] = useState(true);
  const earlier = data.submissions.filter((s) => s.user_id === sub.user_id && s.problem_id === sub.problem_id && s.id !== sub.id);

  async function save(goNext: boolean) {
    if (!verdict) return setMsg({ ok: false, text: 'Vælg en vurdering.' });
    setBusy(true);
    setMsg(null);
    try {
      await api.adminR2Feedback(sub.id, verdict, text);
      setMsg({ ok: true, text: 'Feedback gemt. Eleven kan se den nu.' });
      await onSaved(goNext);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-lg font-bold text-tc">{p ? `${TOPICS.find(([t]) => t === p.topic)?.[1]} · opgave ${p.nr}` : sub.problem_id}</div>
            <div className="text-xs text-slate-500">{p?.source}</div>
          </div>
          <button onClick={() => setShowKey(!showKey)} className="text-xs text-slate-500 underline hover:text-tc">{showKey ? 'Skjul svar/idé' : 'Vis svar/idé'}</button>
        </div>
        {p && <MathHtml html={p.text} className="mt-3 space-y-2 leading-relaxed" />}
        {p && showKey && (p.answer || p.idea) && (
          <div className="mt-3 space-y-1 rounded-lg bg-amber-50 px-3 py-2 text-sm">
            {p.answer && <div><b className="text-amber-900">Svar:</b> <MathHtml html={p.answer} inline /></div>}
            {p.idea && <div><b className="text-amber-900">Idé:</b> <MathHtml html={p.idea} inline /></div>}
          </div>
        )}
      </Card>

      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div>
            <div className="font-semibold">{sub.name ?? <i className="text-slate-400">intet navn</i>}</div>
            <div className="text-xs text-slate-500">{sub.email} · indsendt {fmtDateTime(sub.created_at)}</div>
          </div>
          <span className="ml-auto"><StatusBadge status={sub.reviewed_at ? (sub.verdict as Verdict) : 'venter'} /></span>
        </div>
        {sub.note && (
          <div className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Elevens kommentar</div>
            <UserText text={sub.note} />
          </div>
        )}
        <Thumbs api={api} paths={sub.images} large />
      </Card>

      {earlier.length > 0 && (
        <Card>
          <h3 className="mb-2 font-semibold text-tc">Tidligere løsninger fra {sub.name ?? 'eleven'} til denne opgave</h3>
          <div className="space-y-3">
            {earlier.map((s) => (
              <div key={s.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                <div className="mb-2 flex items-center gap-2">
                  <span className="text-xs text-slate-500">{fmtDateTime(s.created_at)}</span>
                  <span className="ml-auto"><StatusBadge status={s.reviewed_at ? (s.verdict as Verdict) : 'venter'} /></span>
                </div>
                <Thumbs api={api} paths={s.images} />
                {s.feedback && <UserText text={s.feedback} className="mt-2 text-slate-600" />}
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card>
        <h3 className="font-semibold text-tc">Feedback</h3>
        {sub.reviewed_at && <p className="text-xs text-slate-500">Givet af {sub.reviewed_by} {fmtDateTime(sub.reviewed_at)}{sub.seen_at ? ` · set af eleven ${fmtDateTime(sub.seen_at)}` : ' · ikke set endnu'}. Gemmer du igen, får eleven den som ny feedback.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(VERDICT) as Verdict[]).map((v) => (
            <button key={v} onClick={() => setVerdict(v)}
              className={'rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ' + (verdict === v ? VERDICT[v].cls + ' ring-current' : 'bg-white text-slate-600 ring-slate-300 hover:ring-tc')}>
              {VERDICT[v].label}
            </button>
          ))}
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={5000}
          placeholder="Hvad er godt, og hvad mangler? Matematik skrives som $x^2+1$."
          className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-tc focus:ring-2 focus:ring-tc/20" />
        {/\$|\\\(/.test(text) && (
          <div className="mt-1 rounded-lg bg-slate-50 px-3 py-2 text-sm"><span className="text-xs text-slate-500">Forhåndsvisning: </span><UserText text={text} /></div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button disabled={busy} onClick={() => save(true)} className="rounded-lg bg-tc px-4 py-2 text-sm font-semibold text-white hover:bg-tc-dark disabled:opacity-50">Gem og næste</button>
          <button disabled={busy} onClick={() => save(false)} className="rounded-lg px-4 py-2 text-sm font-semibold text-tc ring-1 ring-tc/40 hover:bg-tc-light disabled:opacity-50">Gem</button>
          <span className="ml-auto" />
          {confirmDelete ? (
            <>
              <span className="text-xs text-slate-600">Slet løsningen og billederne for altid?</span>
              <button disabled={busy} onClick={async () => {
                setBusy(true);
                try { await api.adminR2Delete(sub.id); await onDeleted(); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); setBusy(false); }
              }} className="rounded-md bg-rose-500 px-2.5 py-1 text-xs font-semibold text-white">Ja, slet</button>
              <button onClick={() => setConfirmDelete(false)} className="rounded-md px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100">Fortryd</button>
            </>
          ) : (
            <button onClick={() => setConfirmDelete(true)} className="rounded-md px-2.5 py-1 text-xs text-slate-500 hover:text-rose-700">Slet løsning</button>
          )}
        </div>
        {msg && <p className={'mt-3 rounded-lg px-3 py-2 text-sm font-medium ' + (msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800')}>{msg.text}</p>}
      </Card>
    </div>
  );
}
