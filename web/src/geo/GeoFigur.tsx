import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Fig, add, afhaengige, cross, cykliskOrden, dist, erRet, find, gemEgne, harStraale, klip, laesEgne, mul, naesteNavn,
  navneRetning, omkreds, paaCirkel, retning, sektorMellem, spoegelser, sub, vinkelGrader, vinkelNavn, type Maal, type Op,
  type PtOp, type Scene, type Vec,
} from './kernel';

// En interaktiv geometrifigur (euklidisk geometri i manim-stil).
// - Når figuren vises, tegnes stregerne op én efter én (som manims Create); et klik springer animationen over.
// - Hold musen over et punkt, en streg, en vinkel eller en skæring: den lyser op, og navnet står ved musen.
// - Klik på et punkt eller en skæring: en lille menu med Linje, Cirkel og Vinkel herfra. Træk fra et punkt til et
//   andet: et linjestykke med det samme. Klik i en vinkel: vinklen markeres (klik igen: to buer, igen: væk).
// - Dobbeltklik på et linjestykke: forlæng det til en hel linje. Højreklik/Delete/langt tryk: slet egne objekter.
// - Taster (musen over figuren): P = parallel og N = vinkelret (normal) gennem et punkt, O = omskreven cirkel gennem tre
//   punkter, F = omskrivelig firkant (tre punkter, det fjerde sættes på cirklen; over en cirkel: fire punkter på den).
//   Er musen over en linje, et punkt eller en cirkel, når tasten trykkes, er den allerede valgt. L/C/V over et punkt:
//   linje, cirkel eller vinkel derfra uden menuen. Samme tast igen eller Esc: afbryd.
// - Elevens egne objekter gemmes i browseren (localStorage) under gemKey; Fortryd/Gendan/Nulstil står under figuren.
// Farverne er CSS-variabler (--geo-* i styles.css), så figuren følger lyst/mørkt tema uden at tegne om.

type Anker = { id?: string; p: Vec }; // et punkt (id) eller en skæring, der først bliver et punkt, når det bruges
type Tilstand =
  | { k: 'fri' }
  | { k: 'menu'; a: Anker }
  | { k: 'linje'; a: Anker }
  | { k: 'cirkel'; a: Anker }
  | { k: 'vinkel'; a: Anker; ben?: Anker }
  | { k: 'traek'; a: Anker }
  | { k: 'konstr'; v: Vaerktoej; pkt: Anker[]; linje?: string; cirkel?: { c: Vec; r: number; id?: string }; fejl?: string };
type Vaerktoej = 'parallel' | 'normal' | 'omskreven' | 'firkant';
const TASTER: Record<string, Vaerktoej> = { p: 'parallel', n: 'normal', o: 'omskreven', f: 'firkant' };
const VAERKTOEJ: [Vaerktoej, string, string, React.ReactNode][] = [
  ['parallel', 'P', 'Parallel', <><path d="M4 14 14 4" /><path d="M10 20 20 10" /></>],
  ['normal', 'N', 'Vinkelret', <><path d="M3 19h18" /><path d="M10 19V4" /><path d="M10 15h4v4" /></>],
  ['omskreven', 'O', 'Omskreven cirkel', <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5 4.6 16.2h14.8z" /></>],
  ['firkant', 'F', 'Omskrivelig firkant', <><circle cx="12" cy="12" r="8.5" /><path d="M10.5 3.6 4 14.9 14.9 20 20.4 9.1z" /></>],
];
const refs = (o: Op): string[] => (o.t === 'seg' || o.t === 'line' || o.t === 'ray' ? [o.a, o.b] : o.t === 'circ' ? [o.c] : o.t === 'ang' ? [o.v] : o.t === 'poly' ? o.pts : []);
const liste = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} og ${xs[xs.length - 1]}`);

const GEO_FARVE: Record<string, string> = {
  ink: 'var(--geo-ink)', blaa: 'var(--geo-blaa)', roed: 'var(--geo-roed)', gul: 'var(--geo-gul)', groen: 'var(--geo-groen)',
  lilla: 'var(--geo-lilla)', orange: 'var(--geo-orange)', graa: 'var(--geo-graa)',
};
const farveAf = (o: Op, standard = 'var(--geo-ink)') => (o.egen ? 'var(--geo-egen)' : o.farve ? GEO_FARVE[o.farve] : standard);
const VINKEL_R = 24; // px

const reduceret = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const grader = (g: number) => {
  const r = Math.round(g);
  return (Math.abs(g - r) < 0.05 ? String(r) : g.toFixed(1).replace('.', ',')) + '°';
};

export default function GeoFigur({ scene, gemKey, redigerbar = true, sandkasse = false, maxH = 380, className }: {
  scene: Scene; gemKey?: string; redigerbar?: boolean; sandkasse?: boolean; maxH?: number; className?: string;
}) {
  const noegle = gemKey ? `geo:v1:${gemKey}` : null;
  const givne = scene.ops;
  const [egne, setEgneRaw] = useState<Op[]>(() => gyldige(givne, laesEgne(noegle ? localStorage.getItem(noegle) : null)));
  const [fortryd, setFortryd] = useState<Op[][]>([]);
  const [gendan, setGendan] = useState<Op[][]>([]);
  const [hover, setHover] = useState<Maal | null>(null);
  const [mus, setMus] = useState<Vec | null>(null); // musen i figurens koordinater
  const [skaerm, setSkaerm] = useState<Vec | null>(null); // musen i px (til navneskiltet)
  const [tilst, setTilst] = useState<Tilstand>({ k: 'fri' });
  const [shift, setShift] = useState(false);
  const [visMaal, setVisMaal] = useState(scene.maal === true || sandkasse);
  const maalKnap = sandkasse || !!scene.maal;
  const [intro, setIntro] = useState(() => !reduceret());
  const [nulstil, setNulstil] = useState(false);
  const [W, setW] = useState(0);
  const boks = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const aktiv = useRef(false); // musen er over figuren, eller den har fokus: så gælder tastaturgenvejene
  const ned = useRef<{ maal: Maal | null; x: number; y: number; t: number; touch: boolean } | null>(null);
  const langtTryk = useRef<number | null>(null);
  const slugKlik = useRef(false);
  const touch = useRef(false);

  // Bredden følger beholderen.
  useLayoutEffect(() => {
    const el = boks.current!;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const setEgne = useCallback((nye: Op[]) => {
    setFortryd((u) => [...u.slice(-49), egne]);
    setGendan([]);
    setEgneRaw(nye);
  }, [egne]);
  useEffect(() => {
    if (!noegle) return;
    try { if (egne.length) localStorage.setItem(noegle, gemEgne(egne)); else localStorage.removeItem(noegle); } catch { /* fuld/privat */ }
  }, [egne, noegle]);

  const alle = useMemo(() => [...givne, ...egne], [givne, egne]);
  const fig = useMemo(() => new Fig(scene, alle), [scene, alle]);
  const gh = useMemo(() => spoegelser(fig), [fig]);

  // Koordinater: figurens enheder → px. Figuren fylder bredden, men højst maxH i højden (så centreres den).
  const [x0, y0, x1, y1] = scene.view;
  const s = W > 0 ? Math.min(W / (x1 - x0), maxH / (y1 - y0)) : 1;
  const H = Math.round((y1 - y0) * s);
  const ox = (W - (x1 - x0) * s) / 2;
  const X = (x: number) => ox + (x - x0) * s;
  const Y = (y: number) => (y1 - y) * s;
  const P = (p: Vec) => `${X(p[0]).toFixed(2)},${Y(p[1]).toFixed(2)}`;
  const tilVerden = (px: number, py: number): Vec => [x0 + (px - ox) / s, y1 - py / s];
  const synlig: [number, number, number, number] = [x0 - ox / s, y0 - 0.02 * (y1 - y0), x1 + ox / s, y1 + 0.02 * (y1 - y0)];

  // ---------------------------------------------------------------- Intro-animationen
  const forloeb = useMemo(() => {
    const tegnes = givne.filter((o) => o.t !== 'pt' && o.t !== 'ang').length;
    const trin = Math.min(0.55, 2.6 / Math.max(1, tegnes));
    const d: Record<string, number> = {};
    let t = 0.15;
    const vist = new Set<string>();
    const punkt = (id: string) => { if (!vist.has(id)) { vist.add(id); d[id] = t; } };
    for (const o of givne) {
      if (o.t === 'pt') continue;
      if (o.t === 'ang') continue;
      if (o.t === 'seg' || o.t === 'line' || o.t === 'ray') { punkt(o.a); d[o.id] = t; t += trin; punkt(o.b); }
      else if (o.t === 'circ') { punkt(o.c); d[o.id] = t; t += trin; }
      else if (o.t === 'poly') { o.pts.forEach(punkt); d[o.id] = t; t += trin * Math.min(2, o.pts.length / 2); }
    }
    for (const o of givne) if (o.t === 'pt' && !vist.has(o.id)) { d[o.id] = t; t += 0.12; }
    t += 0.2;
    for (const o of givne) if (o.t === 'ang') { d[o.id] = t; t += 0.25; }
    return { d, slut: t + 0.7, trin };
  }, [givne]);
  useEffect(() => {
    if (!intro) return;
    const id = setTimeout(() => setIntro(false), forloeb.slut * 1000);
    return () => clearTimeout(id);
  }, [intro, forloeb.slut]);
  const anim = (o: Op, slags: 'tegn' | 'pop' | 'skriv' | 'fyld', ekstra = 0): { className: string; style: React.CSSProperties } | null => {
    if (!intro || o.egen) return o.egen && slags === 'tegn' ? { className: 'geo-ny', style: {} } : null;
    const d = (forloeb.d[o.id] ?? 0) + ekstra;
    const dur = slags === 'tegn' ? Math.max(0.5, forloeb.trin * 1.6) : undefined;
    return { className: `geo-${slags}`, style: { animationDelay: `${d}s`, ...(dur ? { animationDuration: `${dur}s` } : {}) } };
  };

  // ---------------------------------------------------------------- Navne
  const ptNavn = (id?: string) => {
    const o = id ? fig.byId.get(id) : undefined;
    return o && o.t === 'pt' ? o.navn : undefined;
  };
  const kurveNavn = (id: string): string => {
    const [opId, side] = id.split('#');
    const o = fig.byId.get(opId);
    if (!o) return '';
    if (o.t === 'poly') {
      const i = Number(side), a = ptNavn(o.pts[i]), b = ptNavn(o.pts[(i + 1) % o.pts.length]);
      return a && b ? `Siden ${a}${b}` : 'Side';
    }
    if (o.t === 'circ') {
      const c = ptNavn(o.c);
      if (c) return `Cirklen med centrum ${c}`;
      const k = fig.cirkler.find((x) => x.id === o.id);
      const ps = k ? paaCirkel(fig, k.c, k.r).map((p) => p.navn!) : [];
      return ps.length >= 2 ? `Cirklen gennem ${liste(ps)}` : 'Cirkel';
    }
    if (o.t === 'seg' || o.t === 'line' || o.t === 'ray') {
      const a = ptNavn(o.a), b = ptNavn(o.b);
      const ord = o.t === 'seg' ? 'Linjestykket' : o.t === 'line' ? 'Linjen' : 'Halvlinjen';
      if (a && b) return `${ord} ${a}${b}`;
      if ((a || b) && o.t === 'line') return `Linjen gennem ${a || b}`;
      return ord.replace('stykket', 'stykke').replace(/en$/, 'e');
    }
    return '';
  };

  // ---------------------------------------------------------------- Ændringer
  // Gør ankre (skæringer, punkter på kurver, frie punkter) til punkter. Returnerer de nye ops og id'erne.
  const nyId = () => `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const tilPunkt = (a: Anker, ops: Op[]): { id: string; ops: Op[] } => {
    if (a.id) return { id: a.id, ops };
    const id = nyId();
    return { id, ops: [...ops, { id, t: 'pt', x: a.p[0], y: a.p[1], navn: naesteNavn([...givne, ...ops], sandkasse && !givne.length ? 'A' : 'P'), egen: true }] };
  };
  const ankerAf = (m: Maal | null, p: Vec | null): Anker | null => {
    if (m?.k === 'punkt') return { id: m.id, p: m.p };
    if (m?.k === 'spoegelse') return { p: m.p };
    if (m?.k === 'kurve') return { p: m.q };
    return p ? { p } : null;
  };
  const lavLinje = (a: Anker, b: Anker, hel: boolean) => {
    if (dist(a.p, b.p) < 1e-9 * fig.skala) return;
    let r = tilPunkt(a, egne);
    const ia = r.id;
    r = tilPunkt(b, r.ops);
    const findes = alle.some((o) => (o.t === 'seg' || o.t === 'line') && ((o.a === ia && o.b === r.id) || (o.a === r.id && o.b === ia)) && (o.t === 'line' || !hel));
    if (findes && a.id && b.id) return;
    setEgne([...r.ops, { id: nyId(), t: hel ? 'line' : 'seg', a: ia, b: r.id, egen: true }]);
  };
  const lavCirkel = (c: Anker, gennem: Anker | null, p: Vec) => {
    let r = tilPunkt(c, egne);
    const ic = r.id;
    let radius = dist(c.p, gennem ? gennem.p : p);
    if (radius < 1e-6 * fig.skala) return;
    if (gennem && !gennem.id && gennemErSkaering(gennem)) r = tilPunkt(gennem, r.ops); // gennem en skæring: den bliver et punkt
    else if (gennem) radius = dist(c.p, gennem.p);
    setEgne([...r.ops, { id: nyId(), t: 'circ', c: ic, r: radius, egen: true }]);
  };
  const gennemErSkaering = (a: Anker) => gh.some((g) => dist(g.p, a.p) < 1e-9 * fig.skala);
  const lavVinkel = (v: Anker, a: Anker, b: Anker) => {
    const ang = (q: Vec) => Math.atan2(q[1] - v.p[1], q[0] - v.p[0]);
    const sek = sektorMellem(ang(a.p), ang(b.p));
    if (!sek) return;
    let r = tilPunkt(v, egne);
    const iv = r.id;
    let ops = r.ops;
    for (const ben of [a, b]) if (!harStraale(fig, v.p, ang(ben.p))) {
      r = tilPunkt(ben, ops); ops = [...r.ops, { id: nyId(), t: 'seg', a: iv, b: r.id, egen: true }];
    }
    setEgne([...ops, { id: nyId(), t: 'ang', v: iv, a1: sek.a1, a2: sek.a2, buer: 1, egen: true }]);
  };
  // Klik i en vinkel: markér den (1 bue) → 2 buer → 3 buer → væk. Givne vinkler kan ikke ændres.
  const skiftVinkel = (m: Extract<Maal, { k: 'vinkel' }>) => {
    if (m.id) {
      const o = fig.byId.get(m.id);
      if (!o || o.t !== 'ang' || !o.egen) return;
      const n = (o.buer ?? 1) + 1;
      setEgne(n > 3 ? egne.filter((x) => x.id !== o.id) : egne.map((x) => (x.id === o.id ? { ...o, buer: n } : x)));
      return;
    }
    const r = tilPunkt({ id: fig.punktVed(m.v)?.id, p: m.v }, egne);
    setEgne([...r.ops, { id: nyId(), t: 'ang', v: r.id, a1: m.a1, a2: m.a2, buer: 1, egen: true }]);
  };
  const slet = (id: string) => {
    const o = fig.byId.get(id.split('#')[0]);
    if (!o?.egen) return false;
    const ud = afhaengige(egne, o.id);
    const rest = egne.filter((x) => !ud.has(x.id));
    const brugt = new Set(rest.flatMap(refs)); // skjulte hjælpepunkter (parallellers retning, cirklers centrum) ryger med
    setEgne(rest.filter((x) => !(x.t === 'pt' && x.skjult && !brugt.has(x.id))));
    setHover(null);
    return true;
  };
  const forlaeng = (id: string) => {
    const [opId, side] = id.split('#');
    const o = fig.byId.get(opId);
    if (!o) return;
    let a: string, b: string;
    if (o.t === 'poly') { const i = Number(side); a = o.pts[i]; b = o.pts[(i + 1) % o.pts.length]; }
    else if (o.t === 'seg' || o.t === 'ray') { a = o.a; b = o.b; }
    else return;
    if (o.egen && o.t !== 'poly') { setEgne(egne.map((x) => (x.id === o.id ? { ...o, t: 'line' } : x))); return; }
    if (alle.some((x) => x.t === 'line' && ((x.a === a && x.b === b) || (x.a === b && x.b === a)))) return;
    setEgne([...egne, { id: nyId(), t: 'line', a, b, egen: true, stiplet: true }]);
  };
  // ---------------------------------------------------------------- Konstruktioner (P/N/O/F)
  const erRetKurve = (id: string) => fig.rette.some((r) => r.id === id);
  const lavParallel = (linjeId: string, a: Anker, vinkelret: boolean) => {
    const k = fig.rette.find((r) => r.id === linjeId);
    if (!k) return;
    let d = retning(k);
    if (vinkelret) d = [-d[1], d[0]];
    const tol = fig.skala * 1e-6;
    if (fig.rette.some((r) => r.kind === 'line' && Math.abs(cross(retning(r), d)) < 1e-9 && Math.abs(cross(sub(a.p, r.p), retning(r))) < tol)) return;
    const r = tilPunkt(a, egne), hj = nyId(), q = add(a.p, mul(d, fig.skala / 10));
    setEgne([...r.ops, { id: hj, t: 'pt', x: q[0], y: q[1], skjult: true, egen: true }, { id: nyId(), t: 'line', a: r.id, b: hj, egen: true }]);
  };
  // Cirklen (c, r) som eget objekt med skjult centrum, medmindre den allerede findes.
  const medCirkel = (ops: Op[], c: Vec, r: number): Op[] => {
    const tol = fig.skala * 1e-6;
    if (fig.cirkler.some((k) => dist(k.c, c) < tol && Math.abs(k.r - r) < tol)) return ops;
    const ic = nyId();
    return [...ops, { id: ic, t: 'pt', x: c[0], y: c[1], skjult: true, egen: true }, { id: nyId(), t: 'circ', c: ic, r, egen: true }];
  };
  const tilPunkter = (as: Anker[]) => {
    let ops = egne;
    const ids: string[] = [];
    for (const a of as) { const r = tilPunkt(a, ops); ids.push(r.id); ops = r.ops; }
    return { ids, ops };
  };
  const lavOmskreven = (as: Anker[]) => {
    const o = omkreds(as[0].p, as[1].p, as[2].p);
    if (!o) return;
    const { ops } = tilPunkter(as);
    setEgne(medCirkel(ops, o.c, o.r));
  };
  const harSide = (ops: Op[], a: string, b: string) => ops.some((o) =>
    ((o.t === 'seg' || o.t === 'line') && ((o.a === a && o.b === b) || (o.a === b && o.b === a)))
    || (o.t === 'poly' && o.pts.some((p, i) => { const q = o.pts[(i + 1) % o.pts.length]; return (p === a && q === b) || (p === b && q === a); })));
  const lavFirkant = (as: Anker[], k: { c: Vec; r: number; id?: string }) => {
    let { ids, ops } = tilPunkter(as);
    if (!k.id) ops = medCirkel(ops, k.c, k.r);
    const orden = cykliskOrden(k.c, as.map((a) => a.p));
    for (let i = 0; i < orden.length; i++) {
      const a = ids[orden[i]], b = ids[orden[(i + 1) % orden.length]];
      if (!harSide([...givne, ...ops], a, b)) ops = [...ops, { id: nyId(), t: 'seg', a, b, egen: true }];
    }
    setEgne(ops);
  };
  // Det punkt på cirklen, et klik i p betyder: et punkt/en skæring på cirklen under musen, ellers projektionen.
  const paaKreds = (m: Maal | null, p: Vec, k: { c: Vec; r: number }): Anker => {
    const eps = fig.skala * 1e-5;
    if ((m?.k === 'punkt' || m?.k === 'spoegelse') && Math.abs(dist(m.p, k.c) - k.r) < eps) return ankerAf(m, null)!;
    const v = sub(p, k.c), l = Math.hypot(v[0], v[1]);
    const q = l < 1e-12 ? add(k.c, [k.r, 0]) : add(k.c, mul(v, k.r / l));
    const ved = find(fig, gh, q, tol());
    if ((ved?.k === 'punkt' || ved?.k === 'spoegelse') && Math.abs(dist(ved.p, k.c) - k.r) < eps) return ankerAf(ved, null)!;
    return { p: q };
  };
  const startVaerktoej = (v: Vaerktoej, h: Maal | null) => {
    if (tilst.k === 'konstr' && tilst.v === v) { setTilst({ k: 'fri' }); return; }
    const t: Extract<Tilstand, { k: 'konstr' }> = { k: 'konstr', v, pkt: [] };
    if (tilst.k === 'menu') t.pkt = [tilst.a];
    else if (h?.k === 'punkt' || h?.k === 'spoegelse') t.pkt = [ankerAf(h, null)!];
    else if (h?.k === 'kurve') {
      const o = fig.byId.get(h.op);
      if ((v === 'parallel' || v === 'normal') && erRetKurve(h.id)) t.linje = h.id;
      else if (v === 'omskreven' && o?.t === 'poly' && o.pts.length === 3) { // over en trekant: dens omskrevne cirkel med det samme
        lavOmskreven(o.pts.map((id) => ({ id, p: fig.pos(id)! })));
        setTilst({ k: 'fri' });
        return;
      } else if (v === 'firkant' && o?.t === 'circ') {
        const k = fig.cirkler.find((x) => x.id === o.id);
        if (k) t.cirkel = { c: k.c, r: k.r, id: o.id };
      }
    }
    setTilst(t);
  };
  const klikKonstr = (t: Extract<Tilstand, { k: 'konstr' }>, m: Maal | null, p: Vec) => {
    if (t.v === 'parallel' || t.v === 'normal') {
      if (!t.linje && m?.k === 'kurve' && erRetKurve(m.id)) {
        if (t.pkt.length) { lavParallel(m.id, t.pkt[0], t.v === 'normal'); setTilst({ k: 'fri' }); } else setTilst({ ...t, linje: m.id });
        return;
      }
      const a = ankerAf(m, p)!;
      if (t.linje) { lavParallel(t.linje, a, t.v === 'normal'); setTilst({ k: 'fri' }); } else setTilst({ ...t, pkt: [a], fejl: undefined });
      return;
    }
    if (t.cirkel) { // firkant: punkterne sættes på cirklen
      const a = paaKreds(m, p, t.cirkel);
      if (t.pkt.some((b) => dist(a.p, b.p) < fig.skala * 1e-5)) return;
      const pkt = [...t.pkt, a];
      if (pkt.length === 4) { lavFirkant(pkt, t.cirkel); setTilst({ k: 'fri' }); } else setTilst({ ...t, pkt });
      return;
    }
    const a = ankerAf(m, p)!;
    if (t.pkt.some((b) => dist(a.p, b.p) < fig.skala * 1e-5)) return;
    const pkt = [...t.pkt, a];
    if (pkt.length < 3) { setTilst({ ...t, pkt, fejl: undefined }); return; }
    const o = omkreds(pkt[0].p, pkt[1].p, pkt[2].p);
    if (!o) { setTilst({ ...t, fejl: 'De tre punkter ligger på en linje: vælg et andet tredje punkt.' }); return; }
    if (t.v === 'omskreven') { lavOmskreven(pkt); setTilst({ k: 'fri' }); } else setTilst({ ...t, pkt, cirkel: o, fejl: undefined });
  };

  const fortrydEt = () => {
    if (!fortryd.length) return;
    setGendan((g) => [...g, egne]); setEgneRaw(fortryd[fortryd.length - 1]); setFortryd((u) => u.slice(0, -1)); setTilst({ k: 'fri' });
  };
  const gendanEt = () => {
    if (!gendan.length) return;
    setFortryd((u) => [...u, egne]); setEgneRaw(gendan[gendan.length - 1]); setGendan((g) => g.slice(0, -1));
  };

  // ---------------------------------------------------------------- Mus og tastatur
  const tol = () => {
    const f = touch.current ? 1.8 : 1;
    return { punkt: (11 * f) / s, kurve: (7 * f) / s, vinkelMin: 10 / s, vinkelMax: (VINKEL_R * 2.4 * f) / s };
  };
  const findVed = (px: number, py: number) => {
    const p = tilVerden(px, py);
    let m = find(fig, gh, p, tol());
    // Mens man vælger det næste punkt, er vinkler ikke mål, og selve startpunktet heller ikke.
    if (tilst.k !== 'fri' && tilst.k !== 'menu') {
      if (m?.k === 'vinkel') m = null;
      const valgte = tilst.k === 'konstr' ? tilst.pkt : [tilst.a];
      if (m && (m.k === 'punkt' || m.k === 'spoegelse')) { const q = m.p; if (valgte.some((a) => dist(q, a.p) < 1e-9 * fig.skala)) m = null; }
    }
    return { p, m };
  };
  const lokal = (e: React.PointerEvent | React.MouseEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };

  const onMove = (e: React.PointerEvent) => {
    touch.current = e.pointerType === 'touch';
    setShift(e.shiftKey);
    const [px, py] = lokal(e);
    const { p, m } = findVed(px, py);
    setMus(p); setSkaerm([px, py]);
    if (intro) return;
    setHover(m);
    const n = ned.current;
    if (n && Math.hypot(px - n.x, py - n.y) > 6) {
      if (langtTryk.current) { clearTimeout(langtTryk.current); langtTryk.current = null; }
      if (redigerbar && tilst.k === 'fri' && (n.maal?.k === 'punkt' || n.maal?.k === 'spoegelse')) setTilst({ k: 'traek', a: ankerAf(n.maal, null)! });
    }
  };
  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    touch.current = e.pointerType === 'touch';
    if (intro) { setIntro(false); slugKlik.current = true; return; }
    const [px, py] = lokal(e);
    const { m } = findVed(px, py);
    if (touch.current) setHover(m);
    ned.current = { maal: m, x: px, y: py, t: Date.now(), touch: touch.current };
    if (tilst.k === 'fri' && (m?.k === 'punkt' || m?.k === 'spoegelse')) try { svg.current?.setPointerCapture(e.pointerId); } catch { /* pointeren findes ikke længere */ }
    // Langt tryk (touch) på et eget objekt: slet det.
    const egenId = m?.k === 'punkt' ? m.id : m?.k === 'kurve' ? m.op : m?.k === 'vinkel' ? m.id : undefined;
    if (redigerbar && touch.current && egenId && fig.byId.get(egenId)?.egen) {
      langtTryk.current = window.setTimeout(() => {
        langtTryk.current = null;
        if (slet(egenId)) { slugKlik.current = true; ned.current = null; navigator.vibrate?.(15); }
      }, 550);
    }
  };
  const onUp = (e: React.PointerEvent) => {
    if (langtTryk.current) { clearTimeout(langtTryk.current); langtTryk.current = null; }
    const n = ned.current;
    ned.current = null;
    if (slugKlik.current) { slugKlik.current = false; return; }
    if (!n || e.button !== 0) return;
    const [px, py] = lokal(e);
    const { p, m } = findVed(px, py);
    if (tilst.k === 'traek') {
      const b = ankerAf(m, sandkasse ? p : null);
      if (b && !(m?.k === 'punkt' && m.id === tilst.a.id)) lavLinje(tilst.a, b, e.shiftKey);
      setTilst({ k: 'fri' });
      return;
    }
    klik(m, p, e.shiftKey);
  };
  const klik = (m: Maal | null, p: Vec, shiftNede: boolean) => {
    if (!redigerbar) return;
    switch (tilst.k) {
      case 'konstr': klikKonstr(tilst, m, p); return;
      case 'menu': setTilst({ k: 'fri' }); if (m && (m.k === 'punkt' || m.k === 'spoegelse')) aabnMenu(m); return;
      case 'linje': { const b = ankerAf(m, p)!; lavLinje(tilst.a, b, shiftNede); setTilst({ k: 'fri' }); return; }
      case 'cirkel': {
        const b = m && m.k !== 'vinkel' ? ankerAf(m, p) : null;
        lavCirkel(tilst.a, b && m?.k !== 'kurve' ? b : null, b ? b.p : p); setTilst({ k: 'fri' }); return;
      }
      case 'vinkel': {
        const b = ankerAf(m, p)!;
        if (!tilst.ben) setTilst({ k: 'vinkel', a: tilst.a, ben: b });
        else { lavVinkel(tilst.a, tilst.ben, b); setTilst({ k: 'fri' }); }
        return;
      }
    }
    if (m?.k === 'punkt' || m?.k === 'spoegelse') aabnMenu(m);
    else if (m?.k === 'vinkel') skiftVinkel(m);
    else if (!m && sandkasse) setEgne(tilPunkt({ p }, egne).ops);
  };
  const aabnMenu = (m: Extract<Maal, { k: 'punkt' | 'spoegelse' }>) => setTilst({ k: 'menu', a: ankerAf(m, null)! });
  const vaelg = (k: 'linje' | 'cirkel' | 'vinkel') => { if (tilst.k === 'menu') setTilst({ k, a: tilst.a }); };

  const onDbl = (e: React.MouseEvent) => {
    if (!redigerbar) return;
    const [px, py] = lokal(e);
    const { m } = findVed(px, py);
    if (m?.k === 'kurve') { forlaeng(m.id); setTilst({ k: 'fri' }); }
  };
  const onContext = (e: React.MouseEvent) => {
    e.preventDefault();
    if (tilst.k !== 'fri') { setTilst({ k: 'fri' }); return; }
    const [px, py] = lokal(e);
    const { m } = findVed(px, py);
    if (m?.k === 'punkt') slet(m.id); else if (m?.k === 'kurve') slet(m.op); else if (m?.k === 'vinkel' && m.id) slet(m.id);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      setShift(e.shiftKey);
      if (e.type !== 'keydown' || !aktiv.current) return;
      if ((e.target as HTMLElement)?.closest?.('input,textarea')) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === 'Escape' && (tilst.k !== 'fri' || nulstil)) { setTilst({ k: 'fri' }); setNulstil(false); e.stopPropagation(); e.preventDefault(); }
      else if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { fortrydEt(); e.preventDefault(); }
      else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { gendanEt(); e.preventDefault(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && hover) {
        const id = hover.k === 'punkt' ? hover.id : hover.k === 'kurve' ? hover.op : hover.k === 'vinkel' ? hover.id : undefined;
        if (id && slet(id)) e.preventDefault();
      } else if (redigerbar && !intro && !mod && !e.altKey) {
        const t = e.key.toLowerCase();
        const k = ({ l: 'linje', c: 'cirkel', v: 'vinkel' } as const)[t as 'l' | 'c' | 'v'];
        if (TASTER[t]) { startVaerktoej(TASTER[t], hover); e.preventDefault(); }
        else if (k && tilst.k === 'menu') { vaelg(k); e.preventDefault(); }
        else if (k && tilst.k === 'fri' && (hover?.k === 'punkt' || hover?.k === 'spoegelse')) { setTilst({ k, a: ankerAf(hover, null)! }); e.preventDefault(); }
      }
    };
    // Esc fanges før fokus-tilstanden (der lukker opgaven på Esc), når der er noget at fortryde i figuren.
    addEventListener('keydown', key, true);
    addEventListener('keyup', key, true);
    return () => { removeEventListener('keydown', key, true); removeEventListener('keyup', key, true); };
  });

  // ---------------------------------------------------------------- Tegning
  const linjeD = (o: { kind: 'seg' | 'ray' | 'line'; p: Vec; q: Vec }) => {
    const k = klip(o, synlig);
    return k ? `M${P(k[0])}L${P(k[1])}` : '';
  };
  // Cirklen som to halvbuer, der starter til højre og går mod uret (som manim tegner den).
  const cirkelD = (c: Vec, r: number) => {
    const R = r * s, cx = X(c[0]), cy = Y(c[1]);
    return `M${cx + R},${cy}A${R},${R} 0 1 0 ${cx - R},${cy}A${R},${R} 0 1 0 ${cx + R},${cy}`;
  };
  const bueD = (v: Vec, a1: number, a2: number, R: number, sektor: boolean) => {
    const cx = X(v[0]), cy = Y(v[1]);
    const p1 = [cx + R * Math.cos(a1), cy - R * Math.sin(a1)], p2 = [cx + R * Math.cos(a2), cy - R * Math.sin(a2)];
    const stor = a2 - a1 > Math.PI ? 1 : 0;
    const bue = `A${R},${R} 0 ${stor} 0 ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`;
    return sektor ? `M${cx},${cy}L${p1[0].toFixed(2)},${p1[1].toFixed(2)}${bue}Z` : `M${p1[0].toFixed(2)},${p1[1].toFixed(2)}${bue}`;
  };
  const retD = (v: Vec, a1: number, R: number) => {
    const cx = X(v[0]), cy = Y(v[1]), r = R * 0.62;
    const u = [Math.cos(a1), -Math.sin(a1)], w = [Math.cos(a1 + Math.PI / 2), -Math.sin(a1 + Math.PI / 2)];
    const pt = (a: number, b: number) => `${(cx + a * u[0] + b * w[0]).toFixed(2)},${(cy + a * u[1] + b * w[1]).toFixed(2)}`;
    return { kant: `M${pt(r, 0)}L${pt(r, r)}L${pt(0, r)}`, flade: `M${pt(0, 0)}L${pt(r, 0)}L${pt(r, r)}L${pt(0, r)}Z` };
  };

  const vinkelTegning = (key: string, v: Vec, a1: number, a2: number, farve: string, buer: number, navn: string | undefined,
    a: { className: string; style: React.CSSProperties } | null, svag = false) => {
    const ret = erRet(a1, a2) && buer === 1;
    const R = VINKEL_R + (ret ? -4 : 0);
    const mid = (a1 + a2) / 2;
    const tekst = navn ?? (visMaal ? grader(vinkelGrader(a1, a2)) : undefined);
    const tr = R + (buer - 1) * 5 + 13 + (tekst && tekst.length > 3 ? 6 : 0);
    const rd = ret ? retD(v, a1, R) : null;
    return (
      <g key={key} className={a?.className} style={{ ...a?.style, ['--c' as string]: farve }}>
        <path d={rd ? rd.flade : bueD(v, a1, a2, R + (buer - 1) * 5, true)} className={svag ? 'geo-vflade svag' : 'geo-vflade'} />
        {rd ? <path d={rd.kant} className="geo-vbue" />
          : Array.from({ length: buer }, (_, i) => <path key={i} d={bueD(v, a1, a2, R + i * 5, false)} className="geo-vbue" />)}
        {tekst && <text x={X(v[0]) + tr * Math.cos(mid)} y={Y(v[1]) - tr * Math.sin(mid)} className="geo-vtekst" dominantBaseline="central" textAnchor="middle">
          {tekst}
        </text>}
      </g>
    );
  };

  const navnTekst = (navn: string) => {
    const m = /^(.*?)_\{?([^}]*)\}?$/.exec(navn);
    return m ? <>{m[1]}<tspan baselineShift="sub" fontSize="70%">{m[2]}</tspan></> : navn;
  };

  const kurver: React.ReactNode[] = [], flader: React.ReactNode[] = [];
  for (const o of alle) {
    const st = o.stiplet ? 'geo-streg stiplet' : 'geo-streg';
    const a = anim(o, 'tegn');
    if (o.t === 'seg' || o.t === 'line' || o.t === 'ray') {
      const r = fig.rette.find((x) => x.id === o.id);
      if (r) kurver.push(<path key={o.id} d={linjeD(r)} pathLength={o.stiplet ? undefined : 1} className={`${st} ${a?.className ?? ''}`} style={{ ...a?.style, stroke: farveAf(o) }} />);
    } else if (o.t === 'circ') {
      const c = fig.cirkler.find((x) => x.id === o.id);
      if (c) kurver.push(<path key={o.id} d={cirkelD(c.c, c.r)} pathLength={o.stiplet ? undefined : 1} className={`${st} ${a?.className ?? ''}`} style={{ ...a?.style, stroke: farveAf(o) }} />);
    } else if (o.t === 'poly') {
      const ps = o.pts.map((id) => fig.pos(id));
      if (!ps.every(Boolean)) continue;
      const d = `M${ps.map((p) => P(p!)).join('L')}Z`;
      kurver.push(<path key={o.id} d={d} pathLength={o.stiplet ? undefined : 1} className={`${st} ${a?.className ?? ''}`} style={{ ...a?.style, stroke: farveAf(o) }} />);
      if (o.fyld) {
        const f = anim(o, 'fyld', forloeb.trin);
        flader.push(<path key={o.id} d={d} className={`geo-polyfyld ${f?.className ?? ''}`} style={{ ...f?.style, ['--c' as string]: farveAf(o) }} />);
      }
    }
  }
  const vinkler = fig.vinkler.map((o) => {
    const v = fig.pos(o.v);
    return v ? vinkelTegning(o.id, v, o.a1, o.a2, farveAf(o, 'var(--geo-gul)'), o.buer ?? 1, o.navn, anim(o, 'skriv')) : null;
  });
  const punkter = fig.punkter.filter((o) => !o.skjult).map((o) => {
    const a = anim(o, 'pop');
    return <circle key={o.id} cx={X(o.x)} cy={Y(o.y)} r={3.6} className={`geo-punkt ${a?.className ?? ''}`} style={{ ...a?.style, fill: farveAf(o) }} />;
  });
  const navne = fig.punkter.filter((o) => o.navn && !o.skjult).map((o: PtOp) => {
    const a = navneRetning(fig, o), a_ = anim(o, 'skriv', 0.15);
    const r = 15;
    return (
      <text key={o.id} x={X(o.x) + r * Math.cos(a)} y={Y(o.y) - r * Math.sin(a) + 1} dominantBaseline="central" textAnchor="middle"
        className={`geo-navn ${a_?.className ?? ''}`} style={{ ...a_?.style, fill: o.egen ? 'var(--geo-egen)' : undefined }}>
        {navnTekst(o.navn!)}
      </text>
    );
  });

  // Fremhævning af det, musen er over.
  const fremhaev: React.ReactNode[] = [];
  if (hover && !intro) {
    if (hover.k === 'kurve') {
      const k = fig.kurver.find((x) => x.id === hover.id);
      if (k) fremhaev.push(<path key="h" d={k.type === 'cirkel' ? cirkelD(k.c, k.r) : linjeD(k)} className="geo-hover-streg" />);
    } else if (hover.k === 'punkt' || hover.k === 'spoegelse') {
      fremhaev.push(<circle key="h" cx={X(hover.p[0])} cy={Y(hover.p[1])} r={hover.k === 'punkt' ? 8 : 7} className={hover.k === 'punkt' ? 'geo-hover-ring' : 'geo-hover-ring spoegelse'} />);
      if (hover.k === 'spoegelse') fremhaev.push(<circle key="h2" cx={X(hover.p[0])} cy={Y(hover.p[1])} r={2.6} className="geo-spoegelse-prik" />);
    } else if (hover.k === 'vinkel' && tilst.k === 'fri') {
      const o = hover.id ? fig.byId.get(hover.id) : undefined;
      fremhaev.push(vinkelTegning('h', hover.v, hover.a1, hover.a2, 'var(--geo-hover)', o?.t === 'ang' ? o.buer ?? 1 : 1, undefined, null, !hover.id));
    }
  }
  // Mens man vælger næste punkt: alle skæringer vises svagt (de kan rammes), og en forhåndsvisning følger musen.
  const forhaand: React.ReactNode[] = [];
  const malPkt = hover && hover.k !== 'vinkel' ? (hover.k === 'kurve' ? hover.q : hover.p) : mus;
  if (tilst.k === 'konstr') {
    const t = tilst;
    gh.forEach((g, i) => forhaand.push(<circle key={`g${i}`} cx={X(g.p[0])} cy={Y(g.p[1])} r={3} className="geo-spoegelse" />));
    if (t.v === 'parallel' || t.v === 'normal') {
      const lid = t.linje ?? (hover?.k === 'kurve' && erRetKurve(hover.id) ? hover.id : undefined);
      const k = lid ? fig.rette.find((r) => r.id === lid) : undefined;
      if (k && t.linje) forhaand.push(<path key="l" d={linjeD(k)} className="geo-hover-streg" />);
      const gennem = t.pkt[0]?.p ?? (t.linje ? malPkt : null);
      if (k && gennem) {
        let d = retning(k);
        if (t.v === 'normal') d = [-d[1], d[0]];
        forhaand.push(<path key="f" d={linjeD({ kind: 'line', p: gennem, q: add(gennem, d) })} className="geo-forhaand" />);
      }
    } else {
      const k = t.cirkel ?? (t.pkt.length === 2 && malPkt ? omkreds(t.pkt[0].p, t.pkt[1].p, malPkt) : null);
      if (k) forhaand.push(<path key="c" d={cirkelD(k.c, k.r)} className={t.cirkel?.id ? 'geo-hover-streg' : 'geo-forhaand'} />);
      if (t.cirkel && mus) {
        const q = paaKreds(hover, mus, t.cirkel).p;
        const ps = [...t.pkt.map((a) => a.p), q];
        if (ps.length >= 2) {
          const o = cykliskOrden(t.cirkel.c, ps).map((i) => ps[i]);
          forhaand.push(<path key="q" d={`M${o.map(P).join('L')}${ps.length > 2 ? 'Z' : ''}`} className="geo-forhaand" />);
        }
        forhaand.push(<circle key="m" cx={X(q[0])} cy={Y(q[1])} r={3.6} className="geo-spoegelse-prik" />);
      } else if (!hover && mus) forhaand.push(<circle key="m" cx={X(mus[0])} cy={Y(mus[1])} r={3} className="geo-spoegelse-prik" />);
    }
    t.pkt.forEach((a, i) => forhaand.push(<circle key={`a${i}`} cx={X(a.p[0])} cy={Y(a.p[1])} r={8} className="geo-hover-ring" />));
  } else if (tilst.k !== 'fri' && tilst.k !== 'menu') {
    gh.forEach((g, i) => forhaand.push(<circle key={`g${i}`} cx={X(g.p[0])} cy={Y(g.p[1])} r={3} className="geo-spoegelse" />));
    const mal = hover && hover.k !== 'vinkel' ? (hover.k === 'kurve' ? hover.q : hover.p) : mus;
    const a = tilst.a.p;
    if (mal) {
      if (tilst.k === 'linje' || tilst.k === 'traek') {
        forhaand.push(<path key="f" d={linjeD({ kind: shift ? 'line' : 'seg', p: a, q: mal })} className="geo-forhaand" />);
      } else if (tilst.k === 'cirkel') {
        forhaand.push(<path key="f" d={cirkelD(a, dist(a, mal))} className="geo-forhaand" />);
        forhaand.push(<path key="r" d={`M${P(a)}L${P(mal)}`} className="geo-forhaand tynd" />);
      } else if (tilst.k === 'vinkel') {
        if (!tilst.ben) forhaand.push(<path key="f" d={`M${P(a)}L${P(mal)}`} className="geo-forhaand" />);
        else {
          const ang = (q: Vec) => Math.atan2(q[1] - a[1], q[0] - a[0]);
          forhaand.push(<path key="f1" d={`M${P(a)}L${P(tilst.ben.p)}`} className="geo-forhaand" />);
          forhaand.push(<path key="f2" d={`M${P(a)}L${P(mal)}`} className="geo-forhaand" />);
          const sek = sektorMellem(ang(tilst.ben.p), ang(mal));
          if (sek) forhaand.push(vinkelTegning('fv', a, sek.a1, sek.a2, 'var(--geo-hover)', 1, undefined, null, true));
        }
      }
      if (!hover && tilst.k !== 'traek') forhaand.push(<circle key="m" cx={X(mal[0])} cy={Y(mal[1])} r={3} className="geo-spoegelse-prik" />);
    }
    forhaand.push(<circle key="a" cx={X(a[0])} cy={Y(a[1])} r={8} className="geo-hover-ring" />);
  }

  // Navneskiltet ved musen og hjælpeteksten under figuren.
  let skilt: string | null = null;
  if (hover && !intro) {
    if (hover.k === 'punkt') skilt = ptNavn(hover.id) ? `Punktet ${ptNavn(hover.id)}` : 'Punkt';
    else if (hover.k === 'spoegelse') skilt = 'Skæringspunkt';
    else if (hover.k === 'kurve') skilt = kurveNavn(hover.id);
    else if (hover.k === 'vinkel') {
      const n = vinkelNavn(fig, hover.v, hover.a1, hover.a2);
      skilt = visMaal ? `${n} = ${grader(vinkelGrader(hover.a1, hover.a2))}` : n;
    }
  }
  const egenHover = (() => {
    if (!hover) return false;
    const id = hover.k === 'punkt' ? hover.id : hover.k === 'kurve' ? hover.op : hover.k === 'vinkel' ? hover.id : undefined;
    return !!(id && fig.byId.get(id)?.egen);
  })();
  const hjaelp = !redigerbar ? null
    : intro ? 'Klik for at springe animationen over.'
    : tilst.k === 'konstr' ? (tilst.fejl ?? konstrHjaelp(tilst)) + ' Esc: afbryd.'
    : tilst.k === 'menu' ? 'Vælg: Linje (L), Cirkel (C) eller Vinkel (V) herfra. Esc: luk.'
    : tilst.k === 'linje' ? `Klik der, hvor linjen skal ende: et punkt, en skæring eller en streg. Hold Shift for en hel linje. Esc: fortryd.`
    : tilst.k === 'traek' ? 'Slip på et punkt eller en skæring. Shift: hel linje.'
    : tilst.k === 'cirkel' ? 'Klik der, hvor cirklen skal gå igennem. Esc: fortryd.'
    : tilst.k === 'vinkel' ? (tilst.ben ? 'Klik på et punkt på vinklens andet ben.' : 'Klik på et punkt på vinklens første ben.')
    : hover?.k === 'punkt' || hover?.k === 'spoegelse' ? 'Klik (eller L/C/V): linje, cirkel eller vinkel herfra. Træk: tegn et linjestykke.' + (egenHover ? ' Højreklik: slet.' : '')
    : hover?.k === 'vinkel' ? (hover.id ? (fig.byId.get(hover.id)?.egen ? 'Klik: flere buer (lige store vinkler) eller fjern.' : '') : 'Klik: markér vinklen.')
    : hover?.k === 'kurve' ? ((/^(seg|ray|poly)$/.test(fig.byId.get(hover.op)?.t ?? '') ? 'Dobbeltklik: forlæng til en hel linje.' : '') + (egenHover ? ' Højreklik: slet.' : ''))
    : sandkasse ? 'Klik for at sætte et punkt. Klik på et punkt for at tegne derfra. P/N/O/F: parallel, vinkelret, omskreven cirkel, firkant.'
    : 'Hold musen over et punkt, en vinkel eller en skæring.';

  const cursor = intro ? 'pointer' : tilst.k !== 'fri' && tilst.k !== 'menu' ? 'crosshair'
    : hover?.k === 'punkt' || hover?.k === 'spoegelse' || hover?.k === 'vinkel' ? 'pointer' : sandkasse ? 'crosshair' : 'default';

  // Menuen ved et punkt: tre runde knapper i en bue over punktet (under, hvis punktet er tæt på toppen).
  const menu = tilst.k === 'menu' ? (() => {
    const cx = X(tilst.a.p[0]), cy = Y(tilst.a.p[1]);
    const op = cy > 70;
    const vinkler_ = op ? [-145, -90, -35] : [145, 90, 35];
    const knap: [typeof vinkler_[number], 'linje' | 'cirkel' | 'vinkel', string, React.ReactNode][] = [
      [vinkler_[0], 'linje', 'Linje (L)', <path d="M5 19 19 5" />],
      [vinkler_[1], 'cirkel', 'Cirkel (C)', <><circle cx="12" cy="12" r="7.5" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /></>],
      [vinkler_[2], 'vinkel', 'Vinkel (V)', <><path d="M19 18H5l11-12" /><path d="M10.5 18a6 6 0 0 0-1.6-4.2" /></>],
    ];
    return knap.map(([v, k, navn, ikon], i) => {
      const r = 46, x = Math.min(Math.max(cx + r * Math.cos((v * Math.PI) / 180), 22), W - 22), y = cy + r * Math.sin((v * Math.PI) / 180);
      return (
        <button key={k} type="button" title={navn} aria-label={navn} onPointerDown={(e) => e.stopPropagation()} onClick={() => vaelg(k)}
          className="geo-menuknap pop" style={{ left: x - 19, top: y - 19, animationDelay: `${i * 40}ms` }}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{ikon}</svg>
        </button>
      );
    });
  })() : null;

  return (
    <div className={'geo ' + (className ?? '')}>
      {redigerbar && sandkasse && (
        <div className="relative z-10 mb-2 flex flex-wrap items-center gap-1 bg-white text-xs" role="toolbar" aria-label="Konstruktioner">
          {VAERKTOEJ.map(([v, tast, navn, ikon]) => {
            const paa = tilst.k === 'konstr' && tilst.v === v;
            return (
              <button key={v} type="button" aria-pressed={paa} title={`${navn} (${tast})`} onClick={() => startVaerktoej(v, null)}
                className={'flex items-center gap-1.5 rounded-md px-2 py-1 font-semibold transition ' + (paa ? 'bg-tc-light text-tc' : 'text-slate-500 hover:bg-slate-100 hover:text-fg')}>
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{ikon}</svg>
                {navn}
                <kbd className="rounded border border-slate-300 px-1 font-mono text-[10px] font-normal leading-4">{tast}</kbd>
              </button>
            );
          })}
        </div>
      )}
      <div ref={boks} className="relative w-full select-none" style={{ height: W ? H : maxH * 0.6 }}
        onPointerEnter={() => { aktiv.current = true; }} onPointerLeave={() => { aktiv.current = false; if (!ned.current) { setHover(null); setSkaerm(null); } }}>
        {W > 0 && (
          <svg ref={svg} width={W} height={H} className={'geo-svg' + (intro ? ' intro' : '')} style={{ cursor }} role="img"
            aria-label="Interaktiv geometrifigur" tabIndex={-1}
            onPointerMove={onMove} onPointerDown={onDown} onPointerUp={onUp} onDoubleClick={onDbl} onContextMenu={onContext}
            onPointerCancel={() => { ned.current = null; if (tilst.k === 'traek') setTilst({ k: 'fri' }); }}>
            {scene.gitter && <Gitter view={synlig} X={X} Y={Y} />}
            <g>{flader}</g>
            <g>{vinkler}</g>
            <g>{kurver}</g>
            <g>{fremhaev}</g>
            <g>{forhaand}</g>
            <g>{punkter}</g>
            <g>{navne}</g>
          </svg>
        )}
        {menu}
        {skilt && skaerm && tilst.k !== 'menu' && (
          <div className="geo-skilt" style={{ left: Math.min(skaerm[0] + 14, W - 8), top: Math.max(skaerm[1] - 34, 0), transform: skaerm[0] + 14 > W - 160 ? 'translateX(-100%)' : undefined }}>
            {skilt}
          </div>
        )}
      </div>
      {redigerbar && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200 pt-2 text-xs text-slate-500">
          <span className="min-h-4 flex-1 basis-56">{hjaelp}</span>
          <div className="flex items-center gap-1">
            <Knap titel="Fortryd (Ctrl+Z)" off={!fortryd.length} onClick={fortrydEt}><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></Knap>
            <Knap titel="Gendan (Ctrl+Y)" off={!gendan.length} onClick={gendanEt}><path d="m15 14 5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></Knap>
            {maalKnap && <button type="button" onClick={() => setVisMaal(!visMaal)} aria-pressed={visMaal} title="Vis vinklernes størrelse"
              className={'rounded-md px-2 py-1 font-semibold transition ' + (visMaal ? 'bg-tc-light text-tc' : 'hover:bg-slate-100 hover:text-fg')}>
              Vis mål
            </button>}
            {nulstil ? (
              <span className="flex items-center gap-1 pl-1">
                Slet dine tegninger?
                <button type="button" className="rounded-md px-2 py-1 font-semibold text-rose-700 hover:bg-rose-50"
                  onClick={() => { setEgne([]); setNulstil(false); setTilst({ k: 'fri' }); }}>Ja</button>
                <button type="button" className="rounded-md px-2 py-1 font-semibold hover:bg-slate-100" onClick={() => setNulstil(false)}>Nej</button>
              </span>
            ) : (
              <button type="button" disabled={!egne.length} onClick={() => setNulstil(true)}
                className="rounded-md px-2 py-1 font-semibold transition hover:bg-slate-100 hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent">
                Nulstil
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Knap({ titel, off, onClick, children }: { titel: string; off: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" title={titel} aria-label={titel} disabled={off} onClick={onClick}
      className="rounded-md p-1 transition hover:bg-slate-100 hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{children}</svg>
    </button>
  );
}

function Gitter({ view: [x0, y0, x1, y1], X, Y }: { view: [number, number, number, number]; X: (x: number) => number; Y: (y: number) => number }) {
  const d: string[] = [];
  for (let x = Math.ceil(x0); x <= x1; x++) d.push(`M${X(x)},${Y(y0)}V${Y(y1)}`);
  for (let y = Math.ceil(y0); y <= y1; y++) d.push(`M${X(x0)},${Y(y)}H${X(x1)}`);
  return <path d={d.join('')} className="geo-gitter" />;
}

// Gemte objekter, der henviser til noget, der ikke findes længere (forfatteren har ændret figuren), smides væk.
function gyldige(givne: Op[], egne: Op[]): Op[] {
  const ids = new Set(givne.map((o) => o.id));
  const ud: Op[] = [];
  for (const o of egne) {
    const refs = o.t === 'seg' || o.t === 'line' || o.t === 'ray' ? [o.a, o.b] : o.t === 'circ' ? [o.c] : o.t === 'ang' ? [o.v] : o.t === 'poly' ? o.pts : [];
    if (ids.has(o.id) || !refs.every((r) => ids.has(r))) continue;
    ids.add(o.id); ud.push(o);
  }
  return ud;
}

function konstrHjaelp(t: Extract<Tilstand, { k: 'konstr' }>): string {
  if (t.v === 'parallel' || t.v === 'normal') {
    const ord = t.v === 'parallel' ? 'parallel med' : 'vinkelret på';
    const navn = t.v === 'parallel' ? 'Parallel (P)' : 'Vinkelret (N)';
    if (t.linje) return `${navn}: klik på punktet, linjen skal gå igennem.`;
    if (t.pkt.length) return `${navn}: klik på linjen, den skal være ${ord}.`;
    return `${navn}: klik på en linje og på et punkt.`;
  }
  if (t.v === 'omskreven') return `Omskreven cirkel (O): klik på tre punkter (${t.pkt.length}/3).`;
  if (t.cirkel) {
    const n = 4 - t.pkt.length;
    return t.cirkel.id && t.pkt.length < 3 ? `Omskrivelig firkant (F): klik ${n} punkter på cirklen.`
      : `Omskrivelig firkant (F): klik det ${t.pkt.length + 1}. punkt på cirklen.`;
  }
  return `Omskrivelig firkant (F): klik på tre punkter (${t.pkt.length}/3); det fjerde sættes på deres cirkel.`;
}
