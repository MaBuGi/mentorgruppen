import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Api, KStatus, Notifikationer, R2Problem, R2Submission } from '../api';
import { AABNER, AABNE_FOR, IKKE_TJEKKET, KONCEPTER, LUKKEDE_VIST, SKJULTE_GRENE, SKJULTE_KONCEPTER, feltNavn, koncept, laast, type Felt, type Koncept } from './data';

// Alt, træet og fokus-tilstanden skal bruge: koncept-opgaverne, elevens status og indsendelser.
export type KData = {
  problems: R2Problem[];                 // kun koncept-opgaver, sorteret efter nr
  status: Record<string, KStatus>;       // pr. opgave-id
  subs: R2Submission[];
  notif: Notifikationer | null;          // lektier og feedback til klokken (null: kunne ikke hentes)
  gruppe: string | null;                 // navnet på elevens egen gruppe
  reload: () => Promise<void>;
  reloadNotif: () => Promise<void>;
  loaded: boolean;
  error: string | null;
};

export function useKData(api: Api): KData {
  const [problems, setProblems] = useState<R2Problem[]>([]);
  const [status, setStatus] = useState<KStatus[]>([]);
  const [subs, setSubs] = useState<R2Submission[]>([]);
  const [notif, setNotif] = useState<Notifikationer | null>(null);
  const [gruppe, setGruppe] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      // Fejler notifikationerne, virker træet stadig (de gamle bliver stående).
      const [p, st, s, n, g] = await Promise.all([api.r2Problems(), api.kStatus(), api.r2Mine(), api.notifikationer().catch(() => null), api.minGruppe().catch(() => null)]);
      if (n) setNotif(n);
      if (g) setGruppe(g.gruppe?.navn ?? null);
      setProblems(p.filter((x) => x.concept).sort((a, b) => a.nr - b.nr));
      setStatus(st);
      setSubs(s);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoaded(true);
    }
  }, [api]);
  useEffect(() => {
    void reload();
    const t = setInterval(reload, 120_000); // ny feedback dukker op af sig selv
    return () => clearInterval(t);
  }, [reload]);
  const reloadNotif = useCallback(async () => { await api.notifikationer().then(setNotif).catch(() => {}); }, [api]);
  const byId = useMemo(() => Object.fromEntries(status.map((s) => [s.problem_id, s])), [status]);
  return { problems, status: byId, subs, notif, gruppe, reload, reloadNotif, loaded, error };
}

// Gruppens nuværende lektier (sat af en mentor i Admin → Emner til grupper).
export const lektieNu = (d: KData) => d.notif?.lektier.find((l) => l.aktiv) ?? null;

export type Fremdrift = { total: number; loest: number; venter: number };
export function fremdrift(d: KData, concept: string): Fremdrift {
  const ps = d.problems.filter((p) => p.concept === concept);
  return {
    total: ps.length,
    loest: ps.filter((p) => d.status[p.id]?.solved).length,
    venter: ps.filter((p) => !d.status[p.id]?.solved && d.status[p.id]?.pending).length,
  };
}

// Det første koncept med opgaver, som ikke er klaret endnu (forslaget øverst på forsiden).
export function naeste(d: KData, adg: Adgang) {
  return adg.koncepter.find((c) => { const f = fremdrift(d, c.id); return !adg.laas(c) && f.total > 0 && f.loest < f.total; });
}

// Hvad eleven kan se og åbne i træet. alt = mentorer og Alpha-testere (kan åbne alt); foer = må åbne de andre felter end
// Regneteknik før AABNER.dato. Skjulte grene vises slet ikke i træet; grå koncepter vises, men er lukkede for elever.
export type Adgang = {
  alt: boolean;
  krav: { felt: Felt; antal: number; loest: number }[]; // elevens vej til de skjulte grene
  skjult: (f: Felt) => boolean;
  graa: (k: Koncept) => boolean;
  koncepter: Koncept[];                                 // dem, der vises i træet: højst LUKKEDE_VIST lukkede pr. gren
  laas: (k: Koncept) => string | null;                  // hvorfor konceptet er lukket, eller null
};
export const kravTekst = () => {
  const [a, ...b] = SKJULTE_GRENE.krav;
  return [`${a.antal} opgaver i ${feltNavn(a.felt)}`, ...b.map((x) => `${x.antal} i ${feltNavn(x.felt)}`)].join(' og ');
};
// Antal forskellige løste opgaver i et felt. Samme opgave kan ligge i flere koncepter (løst ét sted = løst alle steder);
// ens_fra peger på en af dem, der er løst, så opgave() giver samme id for dem alle, og den tæller kun én gang.
function loestIFelt(d: KData, felt: Felt) {
  const opgave = (id: string) => {
    const q = d.status[id]?.ens_fra, r = q && d.status[q]?.ens_fra;
    return !q ? id : !r ? q : q < r ? q : r;
  };
  const ids = d.problems.filter((p) => koncept(p.concept!)?.felt === felt && d.status[p.id]?.solved).map((p) => opgave(p.id));
  return new Set(ids).size;
}
export function adgang(d: KData, alt: boolean, foer: boolean): Adgang {
  const krav = SKJULTE_GRENE.krav.map((x) => ({ ...x, loest: loestIFelt(d, x.felt) }));
  const aabnet = alt || krav.every((x) => x.loest >= x.antal);
  // Lektier er altid åbne for gruppen, også et gråt koncept eller ét på en skjult gren (så vises grenen, men resten af
  // den er stadig lukket). Det gælder også Alpha-testere: deres emner må ikke stå grå eller mangle i træet.
  const lektier = new Set(lektieNu(d)?.koncepter);
  const lukket = (f: Felt) => !aabnet && SKJULTE_GRENE.felter.includes(f);
  const skjult = (f: Felt) => lukket(f) && !KONCEPTER.some((k) => k.felt === f && lektier.has(k.id));
  const graa = (k: Koncept) => IKKE_TJEKKET.has(k.id) && !lektier.has(k.id) && !(d.gruppe && AABNE_FOR[k.id]?.includes(d.gruppe));
  const laas = (k: Koncept) => alt || lektier.has(k.id) ? null : lukket(k.felt) ? `Åbner, når du har løst ${kravTekst()}`
      : graa(k) ? 'Kommer snart' : laast(k, foer) ? AABNER.tekst : null;
  const lukkede: Partial<Record<Felt, number>> = {};
  const koncepter = KONCEPTER.filter((k) => {
    if (SKJULTE_KONCEPTER.has(k.id) && !lektier.has(k.id)) return false;
    if (!laas(k)) return true;
    lukkede[k.felt] = (lukkede[k.felt] ?? 0) + 1;
    return lukkede[k.felt]! <= LUKKEDE_VIST;
  });
  return { alt, krav, skjult, graa, laas, koncepter };
}
