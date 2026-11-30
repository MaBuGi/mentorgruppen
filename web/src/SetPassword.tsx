import { useState } from 'react';
import type { Api } from './api';
import { Card } from './App';
import { danish } from './Login';

// Vises efter login med kode (og fra "Adgangskode" i topbjælken). Med en adgangskode kan eleven næste gang logge ind
// direkte uden at vente på en mail.
export default function SetPassword({ api, email, change, onDone }: { api: Api; email: string; change: boolean; onDone: () => void }) {
  const [pw, setPw] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const short = pw.length < 8;
  const mismatch = again.length > 0 && again !== pw;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.setPassword(pw);
      onDone();
    } catch (err) {
      setError(danish((err as Error).message));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md pt-6">
      <Card className="p-7">
        <h1 className="text-xl font-bold text-tc">{change ? 'Skift adgangskode' : 'Vælg en adgangskode'}</h1>
        <p className="mt-2 text-sm text-slate-600">
          Du er logget ind som <b>{email}</b>. Med en adgangskode kan du næste gang logge ind direkte, uden at vente på en kode på mail.
        </p>
        <form className="mt-5 space-y-3" onSubmit={save}>
          {/* Skjult brugernavn, så browserens adgangskode-manager gemmer koden under den rigtige e-mail. */}
          <input type="email" autoComplete="username" value={email} readOnly hidden />
          <label className="block text-sm font-medium" htmlFor="pw">Ny adgangskode (mindst 8 tegn)</label>
          <input id="pw" type="password" autoComplete="new-password" required value={pw} onChange={(e) => setPw(e.target.value)} autoFocus
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-tc focus:ring-2 focus:ring-tc/20" />
          <label className="block text-sm font-medium" htmlFor="pw2">Gentag adgangskoden</label>
          <input id="pw2" type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-tc focus:ring-2 focus:ring-tc/20" />
          {mismatch && <p className="text-sm text-red-700">De to adgangskoder er ikke ens.</p>}
          <button disabled={busy || short || again !== pw} className="w-full rounded-lg bg-tc py-2.5 font-semibold text-white hover:bg-tc-dark disabled:opacity-60">
            {busy ? 'Gemmer …' : 'Gem adgangskode'}
          </button>
          <button type="button" className="w-full text-sm hover:text-tc" onClick={onDone}>
            {change ? 'Annuller' : 'Spring over (du kan altid logge ind med en kode på mail)'}
          </button>
        </form>
        {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      </Card>
    </div>
  );
}
