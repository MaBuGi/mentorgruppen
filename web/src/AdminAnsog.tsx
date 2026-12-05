import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminApply, Api, Application, ApplySettings } from './api';
import { Card, Spinner } from './App';
import { Box } from './Admin';
import { APPLY_URL } from './Ansog';
import { fmtDateTime } from './format';

// Admin → Ansøgninger: indstillinger for formularen (#ansog), listen over ansøgere og optagelsesmailen.
// Mailen sendes af Apps Script (mail/optagelsesmail.gs); her sættes den kun i kø, og status opdateres løbende.

export default function AdminAnsog({ api }: { api: Api }) {
  const [data, setData] = useState<AdminApply | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setData(await api.adminApply()); setError(null); } catch (e) { setError((e as Error).message); }
  }, [api]);
  useEffect(() => {
    void load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [load]);
  // Efter "send": hent status igen et par gange, så "Sendt" dukker op, når Apps Script er færdig.
  const soon = () => [3000, 10_000, 30_000].forEach((ms) => setTimeout(load, ms));

  if (error && !data) return <Card className="text-sm text-red-700">{error}</Card>;
  if (!data) return <Spinner />;
  const apps = data.applications;
  const sent = apps.filter((a) => a.mail_sent_at).length;
  const queued = apps.filter((a) => a.mail_requested_at && !a.mail_sent_at && !a.mail_error).length;
  const missing = apps.filter((a) => !a.mail_sent_at && (!a.mail_requested_at || a.mail_error)).length;

  return (
    <div className="space-y-5">
      {error && <Card className="text-sm text-red-700">{error}</Card>}
      <div className="grid gap-4 sm:grid-cols-4">
        <Box label="Ansøgninger" value={apps.length} />
        <Box label="Mail sendt" value={sent} />
        <Box label="I kø" value={queued} />
        <Box label="Mangler mail" value={missing} />
      </div>
      <SendAll api={api} missing={missing} onSent={() => { void load(); soon(); }} />
      <Settings api={api} settings={data.settings} onSaved={load} />
      <List api={api} apps={apps} onChange={() => { void load(); soon(); }} />
    </div>
  );
}

function SendAll({ api, missing, onSent }: { api: Api; missing: number; onSent: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function send() {
    setBusy(true);
    try {
      const n = await api.adminSendAcceptance(null);
      setMsg(`${n} ${n === 1 ? 'mail' : 'mails'} sat i kø. Status opdateres herunder.`);
      onSent();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h2 className="font-semibold">Optagelsesmail</h2>
          <p className="text-sm text-slate-500">Den fælles mail til alle, der ikke har fået den (med kopi til forælderen).</p>
        </div>
        {!confirm ? (
          <button disabled={!missing || busy} onClick={() => { setConfirm(true); setMsg(null); }}
            className="rounded-lg bg-tc px-4 py-2 font-semibold text-white hover:bg-tc-dark disabled:opacity-50">
            Send til {missing} {missing === 1 ? 'ansøger' : 'ansøgere'}
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-sm">Send nu til {missing} + forældre?</span>
            <button disabled={busy} onClick={send} className="rounded-lg bg-tc px-4 py-2 font-semibold text-white hover:bg-tc-dark disabled:opacity-50">
              {busy ? 'Sender …' : 'Ja, send'}
            </button>
            <button onClick={() => setConfirm(false)} className="rounded-lg px-3 py-2 ring-1 ring-slate-300 hover:bg-slate-100">Annuller</button>
          </div>
        )}
      </div>
      {msg && <p className="mt-3 text-sm">{msg}</p>}
    </Card>
  );
}

// ISO-tid ↔ værdien i <input type="datetime-local"> (browserens lokale tid).
const toLocal = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
};

function Settings({ api, settings, onSaved }: { api: Api; settings: ApplySettings; onSaved: () => void }) {
  const [s, setS] = useState(settings);
  const [deadline, setDeadline] = useState(toLocal(settings.deadline));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const dirty = s.open !== settings.open || s.auto_accept !== settings.auto_accept || (s.intro ?? '') !== (settings.intro ?? '')
    || deadline !== toLocal(settings.deadline);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await api.adminApplySettings({ ...s, deadline: deadline ? new Date(deadline).toISOString() : null });
      setMsg('Gemt ✓');
      onSaved();
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    await navigator.clipboard.writeText(APPLY_URL());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Card>
      <form onSubmit={save} className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="mr-auto font-semibold">Formularen</h2>
          <a href="#ansog" target="_blank" rel="noreferrer" className="text-sm underline">Åbn siden</a>
          <button type="button" onClick={copy} className="rounded-md px-3 py-1 text-sm ring-1 ring-slate-300 hover:bg-slate-100">
            {copied ? 'Kopieret ✓' : 'Kopiér link'}
          </button>
        </div>
        <code className="block truncate rounded bg-slate-100 px-3 py-2 text-xs">{APPLY_URL()}</code>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Frist (vises på siden)</span>
            <input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <span className="mt-1 block text-xs text-slate-500">Med nedtælling. Efter fristen forsvinder den, men man kan stadig ansøge.</span>
          </label>
          <div className="space-y-3 text-sm">
            <Toggle checked={s.open} onChange={(v) => setS({ ...s, open: v })} label="Formularen er åben"
              hint="Slå fra for at lukke for ansøgninger helt." />
            <Toggle checked={s.auto_accept} onChange={(v) => setS({ ...s, auto_accept: v })} label="Send optagelsesmail med det samme"
              hint="Nye ansøgere får mailen lige efter, de har ansøgt. Påvirker ikke dem, der allerede har ansøgt." />
          </div>
        </div>

        <label className="block text-sm">
          <span className="mb-1 block font-medium">Tekst øverst på siden</span>
          <textarea rows={6} maxLength={5000} value={s.intro ?? ''} onChange={(e) => setS({ ...s, intro: e.target.value })}
            placeholder="Tom = standardteksten. En tom linje giver et nyt afsnit."
            className="w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>

        <div className="flex items-center gap-3">
          <button disabled={busy || !dirty} className="rounded-lg bg-tc px-4 py-2 font-semibold text-white hover:bg-tc-dark disabled:opacity-50">
            {busy ? 'Gemmer …' : 'Gem'}
          </button>
          {msg && <span className="text-sm">{msg}</span>}
        </div>
      </form>
    </Card>
  );
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer gap-3">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#7aa2f7]" />
      <span><span className="font-medium">{label}</span><span className="block text-xs text-slate-500">{hint}</span></span>
    </label>
  );
}

function MailStatus({ a }: { a: Application }) {
  if (a.mail_sent_at) return <span className="whitespace-nowrap rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold" title={fmtDateTime(a.mail_sent_at)}>Sendt {fmtDateTime(a.mail_sent_at)}</span>;
  if (a.mail_error) return <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold" title={a.mail_error}>Fejl: {a.mail_error.slice(0, 40)}</span>;
  if (a.mail_requested_at) return <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold">I kø</span>;
  return <span className="text-xs text-slate-500">Ikke sendt</span>;
}

function List({ api, apps, onChange }: { api: Api; apps: Application[]; onChange: () => void }) {
  const [filter, setFilter] = useState('');
  const [del, setDel] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const rows = [...apps].reverse(); // nyeste først
    return f ? rows.filter((a) => [a.name, a.email, a.parent_email, a.school, a.grade, a.goal ?? ''].some((x) => x.toLowerCase().includes(f))) : rows;
  }, [apps, filter]);
  const act = (f: () => Promise<unknown>) => f().then(() => { setErr(null); onChange(); }, (e) => setErr((e as Error).message));

  return (
    <Card className="p-0!">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3">
        <h2 className="font-semibold">Ansøgere</h2>
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Søg"
          className="ml-auto w-48 rounded-md border border-slate-300 px-2 py-1 text-sm" />
        <button onClick={() => downloadCsv(apps)} className="rounded-md bg-tc px-3 py-1 text-sm font-medium text-white hover:bg-tc-dark">CSV</button>
      </div>
      {err && <p className="px-4 py-2 text-sm text-red-700">{err}</p>}
      {!apps.length ? <p className="px-4 py-6 text-center text-sm text-slate-500">Ingen ansøgninger endnu.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 text-left text-xs text-slate-500">
                <th className="px-4 py-2 font-semibold">Navn</th>
                <th className="px-2 py-2 font-semibold">Skole</th>
                <th className="px-2 py-2 font-semibold">Mål</th>
                <th className="px-2 py-2 font-semibold">Forælder</th>
                <th className="px-2 py-2 font-semibold">Ansøgt</th>
                <th className="px-2 py-2 font-semibold">Optagelsesmail</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.id} className="border-t border-slate-100 align-top hover:bg-slate-50/60">
                  <td className="px-4 py-2"><div className="font-medium">{a.name}</div><div className="text-xs text-slate-500">{a.email}</div></td>
                  <td className="px-2 py-2"><div>{a.school}</div><div className="text-xs text-slate-500">{a.grade}</div></td>
                  <td className="whitespace-nowrap px-2 py-2 text-xs">{a.goal ?? '–'}</td>
                  <td className="px-2 py-2 text-xs">{a.parent_email}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-xs">{fmtDateTime(a.created_at)}</td>
                  <td className="px-2 py-2"><MailStatus a={a} /></td>
                  <td className="whitespace-nowrap px-4 py-2 text-right text-xs">
                    {del === a.id ? (
                      <>
                        <button onClick={() => { setDel(null); void act(() => api.adminApplicationDelete(a.id)); }} className="rounded px-2 py-1 font-semibold text-red-700 hover:bg-slate-100">Ja, slet</button>
                        <button onClick={() => setDel(null)} className="rounded px-2 py-1 hover:bg-slate-100">Annuller</button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => void act(() => api.adminSendAcceptance([a.id]))} className="rounded px-2 py-1 underline hover:bg-slate-100">
                          {a.mail_sent_at || a.mail_error ? 'Send igen' : a.mail_requested_at ? 'Send nu' : 'Send'}
                        </button>
                        <button onClick={() => setDel(a.id)} className="rounded px-2 py-1 hover:bg-slate-100">Slet</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function downloadCsv(apps: Application[]) {
  const head = ['navn', 'email', 'skole', 'klassetrin', 'foraelder_email', 'maal', 'ansoegt', 'mail_sendt', 'mail_fejl'];
  const rows = apps.map((a) => [a.name, a.email, a.school, a.grade, a.parent_email, a.goal ?? '', a.created_at, a.mail_sent_at ?? '', a.mail_error ?? '']);
  const csv = [head, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
  const el = document.createElement('a');
  el.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  el.download = 'ansoegninger-runde2.csv';
  el.click();
  URL.revokeObjectURL(el.href);
}
