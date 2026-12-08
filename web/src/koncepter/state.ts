import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Api, KStatus, R2Problem, R2Submission } from '../api';
import { KONCEPTER, laast } from './data';

// Alt, træet og fokus-tilstanden skal bruge: koncept-opgaverne, elevens status og indsendelser.
export type KData = {
  problems: R2Problem[];                 // kun koncept-opgaver, sorteret efter nr
  status: Record<string, KStatus>;       // pr. opgave-id
  subs: R2Submission[];
  reload: () => Promise<void>;
  loaded: boolean;
  error: string | null;
};

export function useKData(api: Api): KData {
  const [problems, setProblems] = useState<R2Problem[]>([]);
  const [status, setStatus] = useState<KStatus[]>([]);
  const [subs, setSubs] = useState<R2Submission[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      const [p, st, s] = await Promise.all([api.r2Problems(), api.kStatus(), api.r2Mine()]);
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
  const byId = useMemo(() => Object.fromEntries(status.map((s) => [s.problem_id, s])), [status]);
  return { problems, status: byId, subs, reload, loaded, error };
}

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
export function naeste(d: KData, staff = false) {
  return KONCEPTER.find((c) => { const f = fremdrift(d, c.id); return !laast(c, staff) && f.total > 0 && f.loest < f.total; });
}
