import { useState } from 'react';
import type { Api } from './api';
import { Card } from './App';
import Emblem, { MentorTitle } from './Emblem';

// Siden husker den seneste e-mail (og om den har en adgangskode) i localStorage, så næste login er hurtigt.
const REMEMBER_KEY = 'traeningsgym-login';
type Remembered = { email: string; password: boolean };
export function remembered(): Remembered | null {
  try { return JSON.parse(localStorage.getItem(REMEMBER_KEY) ?? 'null'); } catch { return null; }
}
export function remember(email: string, password: boolean) {
  localStorage.setItem(REMEMBER_KEY, JSON.stringify({ email, password }));
}

// Efter login med kode spørger App om en adgangskode: 'new' kun hvis eleven ikke har en, 'reset' altid (glemt adgangskode).
export const ASK_PASSWORD_KEY = 'traeningsgym-ask-password';

const input = 'w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-tc focus:ring-2 focus:ring-tc/20';
const primary = 'w-full rounded-lg bg-tc py-2.5 font-semibold text-white hover:bg-tc-dark disabled:opacity-60';
const link = 'w-full text-sm hover:text-tc';

// Tre trin: e-mail (send kode), adgangskode (direkte login) og kode fra mailen.
export default function Login({ api }: { api: Api }) {
  const saved = remembered();
  const [email, setEmail] = useState(saved?.email ?? '');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'password' | 'code'>(saved?.password ? 'password' : 'email');
  const [reset, setReset] = useState(false); // koden blev bedt om fra adgangskode-trinnet
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(f: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try { await f(); } catch (e) { setError(danish((e as Error).message)); } finally { setBusy(false); }
  }
  const go = (s: typeof step) => { setStep(s); setError(null); };
  const sendCode = (fromPassword: boolean) => run(async () => {
    await api.sendCode(email.trim());
    setReset(fromPassword);
    setCode('');
    go('code');
  });

  return (
    <div className="mx-auto max-w-md pt-6">
      <Card className="p-7 text-[#ffffff]">
        <Emblem draw className="mx-auto h-40 w-40" />
        <h1><MentorTitle draw color="text-[#ffffff]" className="mt-4 text-center text-2xl" /></h1>

        {step === 'email' && (
          <form className="mt-6 space-y-3" onSubmit={(e) => { e.preventDefault(); void sendCode(false); }}>
            <label className="block text-sm font-medium" htmlFor="email">Din e-mail</label>
            <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
              className={input} placeholder="navn@eksempel.dk" />
            <button disabled={busy} className={primary}>{busy ? 'Sender …' : 'Send mig en kode'}</button>
            <button type="button" className={link} onClick={() => go('password')}>Har du en adgangskode? Log ind med den</button>
          </form>
        )}

        {step === 'password' && (
          <form className="mt-6 space-y-3" onSubmit={(e) => { e.preventDefault(); void run(() => api.signInWithPassword(email.trim(), password)); }}>
            <label className="block text-sm font-medium" htmlFor="email">Din e-mail</label>
            <input id="email" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)}
              className={input} placeholder="navn@eksempel.dk" />
            <label className="block text-sm font-medium" htmlFor="password">Adgangskode</label>
            <input id="password" type="password" required autoComplete="current-password" value={password} autoFocus={!!email}
              onChange={(e) => setPassword(e.target.value)} className={input} />
            <button disabled={busy || !password} className={primary}>{busy ? 'Logger ind …' : 'Log ind'}</button>
            <button type="button" className={link} disabled={busy}
              onClick={() => { if (/\S+@\S+/.test(email)) void sendCode(true); else setError('Skriv din e-mail først.'); }}>
              Glemt adgangskoden, eller har du ingen? Få en kode på mail
            </button>
          </form>
        )}

        {step === 'code' && (
          <form className="mt-6 space-y-3" onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              sessionStorage.setItem(ASK_PASSWORD_KEY, reset ? 'reset' : 'new');
              try { await api.verifyCode(email.trim(), code.trim()); } catch (err) { sessionStorage.removeItem(ASK_PASSWORD_KEY); throw err; }
            });
          }}>
            <p className="rounded-lg bg-tc-light p-3 text-sm">
              Vi har sendt en kode til <b>{email}</b>. Tjek også spam. Du kan også bare trykke på linket i mailen.
            </p>
            <label className="block text-sm font-medium" htmlFor="code">Kode fra mailen</label>
            <input id="code" inputMode="numeric" autoComplete="one-time-code" required value={code} autoFocus
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
              className={input + ' text-center font-mono text-2xl tracking-[0.4em]'} placeholder="••••••" />
            <button disabled={busy || code.length < 6} className={primary}>{busy ? 'Logger ind …' : 'Log ind'}</button>
            <button type="button" className={link} onClick={() => go(reset ? 'password' : 'email')}>Tilbage</button>
          </form>
        )}

        {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      </Card>
      <a href="#ansog" className="mt-4 block rounded-xl p-4 text-center ring-1 ring-slate-300 hover:bg-slate-100">
        <span className="font-semibold">Vil du træne til 2. runde?</span> <span className="underline">Ansøg her →</span>
      </a>
    </div>
  );
}

export function danish(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return 'Forkert e-mail eller adgangskode. Har du ikke valgt en adgangskode endnu, så få en kode på mail.';
  if (/expired|invalid.*token|token.*invalid/i.test(msg)) return 'Koden er forkert eller udløbet. Prøv igen, eller få en ny kode.';
  if (/rate limit|security purposes|too many/i.test(msg)) return 'Der er sendt for mange koder lige nu. Vent et minut og prøv igen.';
  if (/invalid.*email|valid email|Ugyldig e-mail/i.test(msg)) return 'Det ligner ikke en gyldig e-mailadresse.';
  if (/should be different/i.test(msg)) return 'Den nye adgangskode skal være forskellig fra den gamle.';
  if (/at least \d+ characters|weak|pwned|leaked/i.test(msg)) return 'Adgangskoden er for svag. Brug mindst 8 tegn, og ikke en almindelig adgangskode.';
  if (/reauthenticat/i.test(msg)) return 'Log ud, log ind igen med en kode på mail, og vælg så adgangskoden.';
  return msg;
}
