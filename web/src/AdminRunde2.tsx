import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminR2, AdminR2Submission, AiUsage, Api, Staff, StorageUse, Topic, Verdict } from './api';
import { Card, Spinner, myPending } from './App';
import { Box } from './Admin';
import MathHtml from './MathHtml';
import UserText from './UserText';
import LatexPanel from './LatexPanel';
import { TexBesvarelse } from './tex/TexBesvarelse';
import { StatusBadge, Thumbs, TOPICS, VERDICT } from './Runde2';
import { fmtBytes } from './image';
import { fmtDateTime } from './format';

// Admin → Besvarelser: alle indsendte løsninger. Øverst rettebunken: hvor mange løsninger der venter, pr. emne og opgave
// (assistenter ser som standard kun deres egne emner). Vælg en løsning, se billederne, svaret/idéen og elevens
// tidligere forsøg, lav evt. en LaTeX-udgave med AI, og giv en vurdering og skriftlig feedback.
// "Gem og næste" springer videre til den ældste løsning uden feedback.

type Filter = 'venter' | 'alle' | 'feedback';
type Scope = 'mine' | 'alle' | Topic;
const FREE_PLAN = 1024 ** 3; // Supabase Free: 1 GB fil-lager
const TOPIC_SHORT: Record<Topic, string> = { algebra: 'Alg', kombinatorik: 'Komb', talteori: 'Tal', geometri: 'Geo' };
const topicName = (t: Topic) => TOPICS.find(([k]) => k === t)?.[1] ?? t;

// #admin/r2/123: linket i notifikationsmailen.
const idFromHash = () => {
  const m = /^#admin\/r2\/(\d+)/.exec(location.hash);
  return m ? Number(m[1]) : null;
};
const ago = (iso: string) => {
  const h = (Date.now() - new Date(iso).getTime()) / 3600e3;
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min.` : h < 48 ? `${Math.round(h)} timer` : `${Math.round(h / 24)} dage`;
};

export default function AdminRunde2({ api, staff, onPending }: { api: Api; staff: Staff; onPending?: (n: number) => void }) {
  const [data, setData] = useState<AdminR2 | null>(null);
  const [use, setUse] = useState<StorageUse | null>(null);
  const [ai, setAi] = useState<AiUsage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>(() => (idFromHash() ? 'alle' : 'venter'));
  const [scope, setScope] = useState<Scope>(staff.topics ? 'mine' : 'alle');
  const [only, setOnly] = useState<string | null>(null); // kun løsninger til én opgave (klik i rettebunken)
  const [selected, setSelected] = useState<number | null>(idFromHash);

  const load = useCallback(async () => {
    try {
      const [d, u, a] = await Promise.all([api.adminR2(), api.adminR2Storage().catch(() => null), api.adminR2AiUsage().catch(() => null)]);
      setData(d);
      setUse(u);
      setAi(a);
      setError(null);
      onPending?.(myPending(d, staff));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api, onPending, staff]);
  useEffect(() => {
    void load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => {
    const onHash = () => { const id = idFromHash(); if (id) { setSelected(id); setFilter('alle'); } };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  const select = (id: number | null) => {
    setSelected(id);
    history.replaceState(null, '', id ? `#admin/r2/${id}` : '#admin');
  };

  const problems = useMemo(() => Object.fromEntries((data?.problems ?? []).map((p) => [p.id, p])), [data]);
  const isMine = useCallback((t: Topic | undefined) => !!t && (!staff.topics || staff.topics.includes(t)), [staff]);
  const inScope = useCallback((pid: string) => {
    const t = problems[pid]?.topic;
    return scope === 'alle' || (scope === 'mine' ? isMine(t) : t === scope);
  }, [problems, scope, isMine]);
  const list = useMemo(() => {
    const subs = (data?.submissions ?? []).filter((s) => inScope(s.problem_id) && (!only || s.problem_id === only)
      && (filter === 'alle' || (filter === 'venter' ? !s.reviewed_at : !!s.reviewed_at)));
    // Ventende: ældste først (dem, der har ventet længst). Ellers nyeste først.
    return filter === 'venter' ? subs : [...subs].reverse();
  }, [data, filter, only, inScope]);

  const sel = data?.submissions.find((s) => s.id === selected) ?? null;
  const pending = (data?.submissions ?? []).filter((s) => !s.reviewed_at);
  const minePending = pending.filter((s) => isMine(problems[s.problem_id]?.topic));
  const students = new Set((data?.submissions ?? []).map((s) => s.user_id)).size;

  function next(after: number) {
    const rest = pending.filter((s) => s.id !== after && inScope(s.problem_id));
    select((rest.find((s) => !only || s.problem_id === only) ?? rest[0])?.id ?? null);
  }

  if (error && !data) return <Card className="text-sm text-red-700">{error}</Card>;
  if (!data) return <Spinner />;
  return (
    <div className="space-y-5">
      <Queue data={data} staff={staff} only={only} onPick={(pid) => {
        setOnly(pid === only ? null : pid);
        setFilter('venter');
        if (!inScope(pid)) setScope('alle');
      }} />
      <Notify api={api} staff={staff} />

      <div className="grid gap-4 sm:grid-cols-4">
        <Box label={staff.topics ? 'Venter i dine emner' : 'Venter på feedback'} value={minePending.length} />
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
          {ai && ai.conversions > 0 && (
            <div className="mt-1 text-[11px] text-slate-500" title={`${ai.input_tokens.toLocaleString('da-DK')} input- og ${ai.output_tokens.toLocaleString('da-DK')} output-tokens`}>
              LaTeX med AI: {ai.conversions} stk.{Number(ai.cost_usd) > 0 ? ` · $${Number(ai.cost_usd).toFixed(2)}` : ''}
            </div>
          )}
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        {([['venter', `Venter (${pending.filter((s) => inScope(s.problem_id) && (!only || s.problem_id === only)).length})`], ['feedback', 'Med feedback'], ['alle', 'Alle']] as [Filter, string][]).map(([k, label]) => (
          <button key={k} onClick={() => setFilter(k)}
            className={'rounded-full px-3 py-1 ' + (filter === k ? 'bg-tc text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-tc')}>{label}</button>
        ))}
        {only && (
          <button onClick={() => setOnly(null)} className="rounded-full bg-tc-light px-3 py-1 text-tc ring-1 ring-tc/40" title="Vis alle opgaver igen">
            {problems[only] ? `${topicName(problems[only].topic)} ${problems[only].nr}` : only} ✕
          </button>
        )}
        <select value={scope} onChange={(e) => { setScope(e.target.value as Scope); setOnly(null); }} className="ml-auto rounded-md border border-slate-300 bg-white px-2 py-1">
          {staff.topics && <option value="mine">Mine emner ({staff.topics.map((t) => TOPIC_SHORT[t]).join(', ')})</option>}
          <option value="alle">Alle emner</option>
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
                  <button onClick={() => select(s.id)}
                    className={'flex w-full items-center gap-3 border-b border-slate-100 px-4 py-2.5 text-left hover:bg-slate-50 ' + (selected === s.id ? 'bg-tc-light' : '')}>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{s.name ?? s.email}</div>
                      <div className="truncate text-xs text-slate-500">{p ? (p.concept ? `Koncept · ${p.source} ${p.nr}` : `${TOPIC_SHORT[p.topic]} ${p.nr} · ${p.source}`) : s.problem_id}</div>
                      <div className="text-[11px] text-slate-500">
                        {fmtDateTime(s.created_at)} · {s.tex ? 'skrevet i LaTeX' : `${s.images.length} s.${s.latex ? ' · LaTeX' : ''}`}{s.hint_at ? ' · brugte hint' : ''}{!s.reviewed_at ? ` · venter ${ago(s.created_at)}` : ''}
                      </div>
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
              onChanged={load} onDeleted={async () => { select(null); await load(); }} />
          : <Card className="text-center text-sm text-slate-500">{selected ? 'Løsningen findes ikke længere.' : 'Vælg en løsning til venstre.'}</Card>}
      </div>
      {error && <Card className="text-sm text-red-700">{error}</Card>}
    </div>
  );
}

// Rettebunken: for hvert emne hvor mange løsninger der venter, fordelt på opgaverne. Et klik på en opgave viser kun
// dens løsninger. Assistenter ser deres egne emner først; de andre er nedtonede.
function Queue({ data, staff, only, onPick }: { data: AdminR2; staff: Staff; only: string | null; onPick: (pid: string) => void }) {
  const topicOf = Object.fromEntries(data.problems.map((p) => [p.id, p.topic]));
  const mine = (t: Topic | undefined) => !!t && (!staff.topics || staff.topics.includes(t));
  const pending = data.submissions.filter((s) => !s.reviewed_at);
  const minePending = pending.filter((s) => mine(topicOf[s.problem_id]));
  const topics = [...TOPICS].sort(([a], [b]) => Number(mine(b)) - Number(mine(a)));
  const total = minePending.length;
  return (
    <Card>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-lg font-bold text-tc">
          {total === 0 ? 'Intet at rette lige nu 🎉' : `Du har ${total} ${total === 1 ? 'løsning' : 'løsninger'} at rette`}
        </h2>
        {minePending[0] && <span className="text-sm text-slate-500">den ældste har ventet {ago(minePending[0].created_at)}</span>}
        {staff.topics && <span className="ml-auto text-xs text-slate-500">Dine emner: {staff.topics.map(topicName).join(', ')}</span>}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {topics.map(([t, label]) => {
          const probs = data.problems.filter((p) => p.topic === t && p.nr < 1000 && !p.concept);
          const n = pending.filter((s) => topicOf[s.problem_id] === t).length;
          return (
            <div key={t} className={'rounded-lg border border-slate-200 p-3 ' + (mine(t) ? 'bg-slate-50' : 'opacity-60')}>
              <div className="flex items-baseline justify-between">
                <span className="font-semibold">{label}</span>
                <span className={'text-2xl font-bold tabular-nums ' + (n ? 'text-amber-400' : 'text-slate-400')}>{n}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {probs.map((p) => {
                  const k = pending.filter((s) => s.problem_id === p.id).length;
                  return (
                    <button key={p.id} onClick={() => onPick(p.id)} title={`${p.source}: ${k} venter på feedback`}
                      className={'rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 '
                        + (only === p.id ? 'ring-tc ' : 'ring-transparent ')
                        + (k ? 'bg-amber-200 text-amber-950 hover:ring-tc' : 'bg-white text-slate-400 hover:ring-slate-300')}>
                      Opg. {p.nr}{k ? ` · ${k}` : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// Notifikationer: en mail ved hver ny løsning i ens emner (sendes af databasen, også når siden er lukket) og
// skrivebordsnotifikationer, mens siden er åben.
function Notify({ api, staff }: { api: Api; staff: Staff }) {
  const [mail, setMail] = useState(staff.notify);
  const [perm, setPerm] = useState<NotificationPermission>(typeof Notification === 'undefined' ? 'denied' : Notification.permission);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
      <label className="flex cursor-pointer items-center gap-2">
        <input type="checkbox" checked={mail} className="h-4 w-4 accent-tc" onChange={async (e) => {
          const v = e.target.checked;
          setMail(v);
          try {
            await api.staffSetNotify(v);
            staff.notify = v;
            setErr(null);
          } catch (x) {
            setMail(!v);
            setErr((x as Error).message);
          }
        }} />
        Send mig en mail ved hver ny løsning{staff.topics ? ' i mine emner' : ''}
      </label>
      {perm === 'default' && (
        <button onClick={async () => setPerm(await Notification.requestPermission())}
          className="rounded-md px-2 py-1 text-tc ring-1 ring-tc/40 hover:bg-tc-light">Slå skrivebordsnotifikationer til</button>
      )}
      {perm === 'granted' && <span className="text-xs text-slate-500">Skrivebordsnotifikationer er slået til (mens siden er åben).</span>}
      {err && <span className="text-rose-700">{err}</span>}
    </div>
  );
}

function Review({ api, data, sub, onSaved, onChanged, onDeleted }: {
  api: Api; data: AdminR2; sub: AdminR2Submission; onSaved: (next: boolean) => Promise<void>; onChanged: () => Promise<void>;
  onDeleted: () => Promise<void>;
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
            <div className="text-lg font-bold text-tc">{p ? (p.concept ? `${p.source} · opgave ${p.nr}` : `${topicName(p.topic)} · opgave ${p.nr}`) : sub.problem_id}</div>
            <div className="text-xs text-slate-500">{p?.source}</div>
          </div>
          <button onClick={() => setShowKey(!showKey)} className="text-xs text-slate-500 underline hover:text-tc">{showKey ? 'Skjul svar/idé' : 'Vis svar/idé'}</button>
        </div>
        {p && <MathHtml html={p.text} className="mt-3 space-y-2 leading-relaxed" />}
        {p && showKey && (p.answer || p.idea || p.tal) && (
          <div className="mt-3 space-y-1 rounded-lg bg-amber-50 px-3 py-2 text-sm">
            {p.answer && <div><b className="text-amber-900">Svar:</b> <MathHtml html={p.answer} inline /></div>}
            {p.tal && <div><b className="text-amber-900">Talsvar:</b> {p.tal}</div>}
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
          {sub.hint_at && (
            <span className="ml-auto rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900"
              title={`Eleven åbnede hintet ${fmtDateTime(sub.hint_at)}`}>Brugte hint</span>
          )}
          <span className={sub.hint_at ? '' : 'ml-auto'}><StatusBadge status={sub.reviewed_at ? (sub.verdict as Verdict) : 'venter'} /></span>
        </div>
        {sub.note && (
          <div className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Elevens kommentar</div>
            <UserText text={sub.note} />
          </div>
        )}
        {sub.tex && <TexBesvarelse api={api} tex={sub.tex} images={sub.images} titel={p ? `${p.source}, opgave ${p.nr}` : sub.problem_id} navn={sub.name ?? ''} />}
        {sub.tex && sub.images.length > 0 && <div className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Vedhæftede billeder</div>}
        {sub.images.length > 0 && <Thumbs api={api} paths={sub.images} large={!sub.tex} />}
      </Card>

      {!sub.tex && <LatexPanel api={api} sub={sub} source={p?.source ?? sub.problem_id} onChange={onChanged} />}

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
                {s.tex && <TexBesvarelse api={api} tex={s.tex} images={s.images} navn={s.name ?? ''} />}
                {s.images.length > 0 && <Thumbs api={api} paths={s.images} />}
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
              <span className="text-xs text-slate-600">Slet løsningen for altid?</span>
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
