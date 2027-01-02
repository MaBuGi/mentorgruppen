import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Fig, add, afhaengige, cykliskOrden, dist, erRet, find, gemEgne, harStraale, klip, laesEgne, laesFaktor, mul, navneRetning, omkreds,
  paaCirkel, projicer, sektorMellem, spoegelser, sub, vinkelGrader, vinkelNavn, type Farve, type Maal, type Op, type PtOp, type Scene, type Vec,
} from './kernel';
import { Flytning, fremme, kanIkkeFlyttes, paaGitter } from './flyt';
import {
  Bygger, firkant, halvering, hoejder, homoteti, indskreven, laengde as laengdeStykke, laengdeEnde, laesLaengde, midtnormal, midtpunkt, nyId, omdoeb, omskreven, parallel, radikal,
  retNavn, spejling, tangent, trekant, tyngde, type Anker, type Cirkel, type HomObjekt,
} from './konstr';
import { tilMgeo } from './mgeo';
import { tilTikz } from './tikz';
import { Kbd, TastOversigt, VAERKTOEJ, VAERKTOEJ_AF, vaerktoejAf, type Vaerktoej } from './taster';

// En interaktiv geometrifigur (euklidisk geometri i manim-stil).
// - Når figuren vises, tegnes stregerne op én efter én (som manims Create); et klik springer animationen over.
//   "Afspil" tegner hele figuren op igen, også det, eleven selv har tegnet.
// - Hold musen over et punkt, en streg, en vinkel eller en skæring: den lyser op, og navnet står ved musen.
// - Klik på et punkt: en lille menu med Linje, Cirkel og Vinkel herfra. Klik på en skæring: den bliver et punkt, og
//   menuen åbner. Træk fra et punkt til et andet: et linjestykke med det samme. Klik i en vinkel: vinklen markeres (klik igen: to buer, igen: væk).
// - Dobbeltklik på et linjestykke: forlæng det til en hel linje. Højreklik/Delete/langt tryk: slet egne objekter.
// - Taster (musen over figuren; listen står i taster.tsx, ? viser oversigten): A trekant ABC, D linjestykke med given længde
//   (også L over et punkt og så et tal), P parallel, N vinkelret, M midtpunkt,
//   Shift+M midtnormal, B vinkelhalvering, S spejling, T tangent, R radikalakse, O/Shift+O omskreven cirkel, I indskreven
//   cirkel, G tyngdepunkt, H højder, F omskrivelig firkant, K homoteti. Er musen over en linje, et punkt, en cirkel eller
//   en vinkel, når tasten trykkes, er den allerede valgt. L/C/V over et punkt: linje, cirkel eller vinkel derfra;
//   R over et punkt: omdøb det (kun elevens egne punkter). 1–8 over noget: farv det, 0: standardfarven (også prikkerne
//   under figuren).
// - Shift+træk i et punkt: flyt det; alt, der er konstrueret ud fra det, følger med (flyt.ts). Tæt på et gitterpunkt
//   sættes (og flyttes) punkter præcis i gitterpunktet.
//   Konstruktionerne ligger i konstr.ts; forhåndsvisningen kører den samme konstruktion på prøve.
// - "LaTeX": tegningen som TikZ (tikz.ts), til en besvarelse. "Åbn i tegnebræt" (aabn): opgavens figur på det store bræt.
// - "Python": tegningen som mgeo-fil (mgeo.ts → tools/geo/mgeo.py), der kan bruges på siden og i manim.
// - Elevens egne objekter gemmes i browseren (localStorage) under gemKey; Fortryd/Gendan/Nulstil står under figuren.
// Farverne er CSS-variabler (--geo-* i styles.css), så figuren følger lyst/mørkt tema uden at tegne om.

type Konstr = { k: 'konstr'; v: Vaerktoej; pkt: Anker[]; linje?: string; cirkler: string[]; cirkel?: Cirkel; obj?: HomObjekt; mod?: Vec; fejl?: string }; // mod: det, et linjestykke med given længde peger mod
type Tilstand =
  | { k: 'fri' }
  | { k: 'menu'; a: Anker }
  | { k: 'linje'; a: Anker }
  | { k: 'cirkel'; a: Anker }
  | { k: 'vinkel'; a: Anker; ben?: Anker }
  | { k: 'traek'; a: Anker }
  | { k: 'flyt'; id: string } // Shift+træk (flytningen selv står i ref'en flytning)
  | { k: 'farve'; farve: Farve | null } // en farveprik er valgt: klik på det, der skal farves
  | { k: 'navn'; a: Anker; id: string; tekst: string; fejl?: string } // omdøb et punkt
  | Konstr;
// De tilstande, hvor der er valgt et punkt, og det næste skal vælges.
const harAnkre = (t: Tilstand): t is Extract<Tilstand, { k: 'linje' | 'cirkel' | 'vinkel' | 'traek' | 'konstr' }> => /^(linje|cirkel|vinkel|traek|konstr)$/.test(t.k);
const TRE = new Set<Vaerktoej>(['omskreven', 'omskrevenO', 'indskreven', 'tyngde', 'hoejde']);
const refs = (o: Op): string[] => (o.t === 'seg' || o.t === 'line' || o.t === 'ray' ? [o.a, o.b] : o.t === 'circ' ? [o.c] : o.t === 'ang' ? [o.v] : o.t === 'poly' ? o.pts : []);
const liste = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} og ${xs[xs.length - 1]}`);

const GEO_FARVE: Record<string, string> = {
  ink: 'var(--geo-ink)', blaa: 'var(--geo-blaa)', roed: 'var(--geo-roed)', gul: 'var(--geo-gul)', groen: 'var(--geo-groen)',
  lilla: 'var(--geo-lilla)', orange: 'var(--geo-orange)', graa: 'var(--geo-graa)',
};
const farveAf = (o: Op, standard = 'var(--geo-ink)') => (o.farve ? GEO_FARVE[o.farve] : o.egen ? 'var(--geo-egen)' : standard);
// Tasterne 1–8 og prikkerne under figuren. 0 (null): standardfarven.
const PALET: [Farve | null, string][] = [['blaa', 'Blå'], ['roed', 'Rød'], ['gul', 'Gul'], ['groen', 'Grøn'], ['lilla', 'Lilla'],
  ['orange', 'Orange'], ['graa', 'Grå'], ['ink', 'Hvid/sort'], [null, 'Standardfarven']];
const GITTER_PX = 7; // så tæt (px) skal musen være på et gitterpunkt, før punktet sættes i det
const VINKEL_R = 24; // px

const reduceret = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const grader = (g: number) => {
  const r = Math.round(g);
  return (Math.abs(g - r) < 0.05 ? String(r) : g.toFixed(1).replace('.', ',')) + '°';
};

// En længde: højst to decimaler, og ≈, når den ikke går op.
const laengdeTekst = (x: number) => {
  const r = Math.round(x * 100) / 100;
  return [Math.abs(x - r) < 1e-6 ? '=' : '≈', String(r).replace('.', ',')];
};

export default function GeoFigur({ scene, gemKey, redigerbar = true, sandkasse = false, maxH = 380, className, aabn, opgave = false }: {
  scene: Scene; gemKey?: string; redigerbar?: boolean; sandkasse?: boolean; maxH?: number; className?: string;
  aabn?: () => void; // "Åbn i tegnebræt" (opgavefigurer)
  opgave?: boolean; // en opgaves figur på tegnebrættet: vinkelmålene følger opgaven (i en vinkeljagt ville de afsløre svaret)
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
  const [visMaal, setVisMaal] = useState(scene.maal === true || (sandkasse && !opgave));
  const maalKnap = (sandkasse && !opgave) || !!scene.maal;
  const [intro, setIntro] = useState(() => !reduceret());
  const [nulstil, setNulstil] = useState(false);
  const [afspil, setAfspil] = useState(false); // intro-animationen kører over hele figuren (også elevens egne)
  const [visTaster, setVisTaster] = useState(false);
  const [eksport, setEksport] = useState<Eksport | null>(null);
  const [faktor, setFaktor] = useState('2'); // homotetifaktoren
  const [laengde, setLaengde] = useState('5'); // linjestykket med given længde
  const laengdeInput = useRef<HTMLInputElement>(null);
  const skrevet = useRef(false); // længden er begyndt med en tast i figuren: markøren skal stå efter cifret
  const [W, setW] = useState(0);
  const boks = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const aktiv = useRef(false); // musen er over figuren, eller den har fokus: så gælder tastaturgenvejene
  const ned = useRef<{ maal: Maal | null; x: number; y: number; t: number; touch: boolean } | null>(null);
  const langtTryk = useRef<number | null>(null);
  const slugKlik = useRef(false);
  const touch = useRef(false);
  const flytning = useRef<Flytning | null>(null);
  const [besked, setBesked] = useState<string | null>(null); // en kort besked i hjælpelinjen
  useEffect(() => {
    if (!besked) return;
    const t = setTimeout(() => setBesked(null), 5000);
    return () => clearTimeout(t);
  }, [besked]);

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

  const alle = useMemo(() => [...givne, ...fremme(egne)], [givne, egne]);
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
    const givne_ = afspil ? alle : givne;
    const tegnes = givne_.filter((o) => o.t !== 'pt' && o.t !== 'ang').length;
    const trin = afspil ? Math.min(0.8, 12 / Math.max(1, tegnes)) : Math.min(0.55, 2.6 / Math.max(1, tegnes)); // Afspil: roligere
    const d: Record<string, number> = {};
    let t = 0.15;
    const vist = new Set<string>();
    const punkt = (id: string) => { if (!vist.has(id)) { vist.add(id); d[id] = t; } };
    for (const o of givne_) {
      if (o.t === 'pt') continue;
      if (o.t === 'ang') continue;
      if (o.t === 'seg' || o.t === 'line' || o.t === 'ray') { punkt(o.a); d[o.id] = t; t += trin; punkt(o.b); }
      else if (o.t === 'circ') { punkt(o.c); d[o.id] = t; t += trin; }
      else if (o.t === 'poly') { o.pts.forEach(punkt); d[o.id] = t; t += trin * Math.min(2, o.pts.length / 2); }
    }
    for (const o of givne_) if (o.t === 'pt' && !o.skjult && !vist.has(o.id)) { d[o.id] = t; t += 0.12; }
    t += 0.2;
    for (const o of givne_) if (o.t === 'ang') { d[o.id] = t; t += 0.25; }
    return { d, slut: t + 0.7, trin };
  }, [givne, alle, afspil]);
  useEffect(() => {
    if (!intro) { setAfspil(false); return; }
    const id = setTimeout(() => setIntro(false), forloeb.slut * 1000);
    return () => clearTimeout(id);
  }, [intro, forloeb.slut]);
  const anim = (o: Op, slags: 'tegn' | 'pop' | 'skriv' | 'fyld', ekstra = 0): { className: string; style: React.CSSProperties } | null => {
    if (!intro || (o.egen && !afspil)) return o.egen && slags === 'tegn' ? { className: 'geo-ny', style: {} } : null;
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
  // Skæringer og punkter på kurver husker, hvor de kommer fra (til Python-eksporten).
  const fra = sandkasse && !givne.length ? 'A' as const : 'P' as const;
  const bygger = (ops: Op[] = egne) => new Bygger(fig, givne, ops, fra);
  const tilPunkt = (a: Anker, ops: Op[]): { id: string; ops: Op[] } => {
    const b = bygger(ops);
    const id = b.punkt(a);
    return { id, ops: b.ops };
  };
  const ankerAf = (m: Maal | null, p: Vec | null): Anker | null => {
    if (m?.k === 'punkt') return { id: m.id, p: m.p };
    if (m?.k === 'spoegelse') return { p: m.p, skaer: [m.a, m.b] };
    if (m?.k === 'kurve') return { p: m.q, paa: m.id };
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
    const radius = dist(c.p, gennem ? gennem.p : p);
    if (radius < 1e-6 * fig.skala) return;
    let ig = gennem?.id;
    if (gennem && !ig && gennemErSkaering(gennem)) { r = tilPunkt(gennem, r.ops); ig = r.id; } // gennem en skæring: den bliver et punkt
    setEgne([...r.ops, { id: nyId(), t: 'circ', c: ic, r: radius, egen: true, ...(ig ? { kon: { f: 'Through', a: [ic, ig] } } : {}) }]);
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
  // Farv det, musen er over (eller det, der klikkes på). null: tilbage til standardfarven.
  const saetFarve = (m: Maal | null, farve: Farve | null) => {
    if (m?.k === 'vinkel' && !m.id) { // en vinkel, der ikke er markeret endnu: markér den i farven
      if (!farve) return;
      const r = tilPunkt({ id: fig.punktVed(m.v)?.id, p: m.v }, egne);
      setEgne([...r.ops, { id: nyId(), t: 'ang', v: r.id, a1: m.a1, a2: m.a2, buer: 1, egen: true, farve }]);
      return;
    }
    const id = m?.k === 'punkt' || m?.k === 'vinkel' ? m.id : m?.k === 'kurve' ? m.op : undefined;
    const o = id ? fig.byId.get(id) : undefined;
    if (!o) { setBesked(m ? 'Klik først på skæringen, så den bliver et punkt.' : 'Hold musen over det, der skal farves.'); return; }
    if (!o.egen) { setBesked('Det hører til figuren og kan ikke farves.'); return; }
    if ((o.farve ?? null) !== farve) setEgne(egne.map((x) => (x.id === o.id ? { ...x, farve: farve ?? undefined } : x)));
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
  // ---------------------------------------------------------------- Konstruktioner (tasterne, se taster.tsx)
  const erRetKurve = (id: string) => fig.rette.some((r) => r.id === id);
  const erCirkel = (opId: string) => fig.byId.get(opId)?.t === 'circ';
  const eps = () => fig.skala * 1e-5;
  // Det punkt på cirklen, et klik i p betyder: et punkt/en skæring på cirklen under musen, ellers projektionen.
  const paaKreds = (m: Maal | null, p: Vec, k: Cirkel): Anker => {
    if ((m?.k === 'punkt' || m?.k === 'spoegelse') && Math.abs(dist(m.p, k.c) - k.r) < eps()) return ankerAf(m, null)!;
    const v = sub(p, k.c), l = Math.hypot(v[0], v[1]);
    const q = l < 1e-12 ? add(k.c, [k.r, 0]) : add(k.c, mul(v, k.r / l));
    const ved = find(fig, gh, q, tol());
    if ((ved?.k === 'punkt' || ved?.k === 'spoegelse') && Math.abs(dist(ved.p, k.c) - k.r) < eps()) return ankerAf(ved, null)!;
    return { p: q };
  };
  // Vælg det, der er klikket på (m, eller et frit sted p), hvis værktøjet mangler det. null: intet at vælge.
  const tag = (t: Konstr, m: Maal | null, p: Vec | null): Konstr | null => {
    if (t.v === 'homoteti') {
      if (!t.pkt.length) { const a = ankerAf(m, p); return a ? { ...t, pkt: [a] } : null; }
      if (t.obj) return null;
      if (m?.k === 'kurve') return { ...t, obj: { kurve: m.id } };
      const a = ankerAf(m, p);
      return a && dist(a.p, t.pkt[0].p) > eps() ? { ...t, obj: { punkt: a } } : null;
    }
    const s_ = VAERKTOEJ_AF[t.v].spec;
    if (s_.linje && !t.linje && m?.k === 'kurve' && erRetKurve(m.id)) return { ...t, linje: m.id };
    if (s_.cirkler && t.cirkler.length < s_.cirkler && m?.k === 'kurve' && erCirkel(m.op) && !t.cirkler.includes(m.op)) return { ...t, cirkler: [...t.cirkler, m.op] };
    if (t.pkt.length >= s_.punkter) return null;
    const a = ankerAf(m, p);
    if (!a || t.pkt.some((b) => dist(a.p, b.p) < eps())) return null;
    return { ...t, pkt: [...t.pkt, a] };
  };
  const faerdig = (t: Konstr) => {
    if (t.v === 'homoteti' || t.v === 'firkant' || t.v === 'laengde') return false;
    const s_ = VAERKTOEJ_AF[t.v].spec;
    return (!s_.linje || !!t.linje) && t.cirkler.length === (s_.cirkler ?? 0) && t.pkt.length === s_.punkter;
  };
  const koer = (b: Bygger, t: Konstr, k?: number): string | void => {
    const [a, c, d] = t.pkt;
    switch (t.v) {
      case 'trekant': return trekant(b, scene.view);
      case 'laengde': return t.mod && k !== undefined ? laengdeStykke(b, a, k, t.mod, synlig) : 'Skriv længden.';
      case 'parallel': case 'normal': return parallel(b, t.linje!, a, t.v === 'normal');
      case 'spejl': return spejling(b, a, t.linje!);
      case 'midt': return midtpunkt(b, a, c);
      case 'midtnormal': return midtnormal(b, a, c);
      case 'halvering': return halvering(b, a, c, d);
      case 'tangent': return tangent(b, t.cirkler[0], a);
      case 'radikal': return radikal(b, t.cirkler[0], t.cirkler[1]);
      case 'omskreven': return omskreven(b, t.pkt, false);
      case 'omskrevenO': return omskreven(b, t.pkt, true);
      case 'indskreven': return indskreven(b, t.pkt);
      case 'tyngde': return tyngde(b, t.pkt);
      case 'hoejde': return hoejder(b, t.pkt);
      case 'firkant': return t.cirkel ? firkant(b, t.pkt, t.cirkel) : 'Vælg tre punkter.';
      case 'homoteti': return t.obj && k !== undefined ? homoteti(b, t.pkt[0], t.obj, k) : 'Vælg centrum og det, der skal afbildes.';
    }
  };
  // Tegn konstruktionen. Ved en fejl bliver værktøjet stående (uden det sidste valg), og fejlen står i hjælpelinjen.
  const udfoer = (foer: Konstr, t: Konstr, k?: number) => {
    const b = bygger();
    const fejl = koer(b, t, k);
    if (fejl) { setTilst({ ...foer, fejl }); return; }
    setEgne(b.ops);
    setTilst({ k: 'fri' });
  };
  // Forhåndsvisning: konstruktionen på prøve med det, musen er over, som sidste valg. De nye objekter tegnes stiplet.
  const proeve = (t: Konstr): Op[] => {
    const naeste = t.v === 'firkant' && t.cirkel ? (mus ? { ...t, pkt: [...t.pkt, paaKreds(hover, mus, t.cirkel)] } : null)
      : t.v === 'homoteti' ? (t.obj ? t : t.pkt.length ? tag(t, hover, mus) : null) : tag(t, hover, mus);
    if (!naeste) return [];
    const k = t.v === 'homoteti' ? laesFaktor(faktor) ?? undefined : undefined;
    const klar = naeste.v === 'firkant' ? naeste.pkt.length === 4 : naeste.v === 'homoteti' ? !!naeste.obj && k !== undefined : faerdig(naeste);
    if (!klar) return [];
    const b = bygger();
    if (koer(b, naeste, k)) return [];
    const gamle = new Set(egne.map((o) => o.id));
    return b.ops.filter((o) => !gamle.has(o.id));
  };
  // Linjestykket med given længde peger mod det, musen er over (et punkt, en skæring, en streg), ellers mod musen; er det
  // næsten vandret eller lodret (3°), så helt. Intet at pege mod: mod højre.
  const pegMod = (a: Vec, m: Maal | null, p: Vec | null): Vec => {
    const q = m && m.k !== 'vinkel' ? (m.k === 'kurve' ? m.q : m.p) : p;
    if (!q || dist(q, a) < tol().punkt) return add(a, [1, 0]);
    const [dx, dy] = sub(q, a), t = Math.tan(Math.PI / 60);
    return m && m.k !== 'vinkel' ? q : Math.abs(dy) < t * Math.abs(dx) ? [q[0], a[1]] : Math.abs(dx) < t * Math.abs(dy) ? [a[0], q[1]] : q;
  };
  const tegnLaengde = (t: Konstr, m: Maal | null, p: Vec | null) => {
    const L = laesLaengde(laengde);
    if (L === null) { setTilst({ ...t, fejl: 'Skriv længden som et positivt tal, fx 5, 2,5 eller √2.' }); return; }
    udfoer(t, { ...t, mod: pegMod(t.pkt[0].p, m, p) }, L);
  };
  // Tasten (eller knappen) for et værktøj. h: det, musen er over – det er allerede valgt, eller konstruktionen laves straks.
  const startVaerktoej = (v: Vaerktoej, h: Maal | null) => {
    if (tilst.k === 'konstr' && tilst.v === v) { setTilst({ k: 'fri' }); return; }
    const t: Konstr = { k: 'konstr', v, pkt: [], cirkler: [] };
    const straks = (pkt: Anker[]) => udfoer(t, { ...t, pkt });
    if (v === 'trekant') { straks([]); return; } // kræver ingen valg
    if (tilst.k === 'menu' || (tilst.k === 'linje' && v === 'laengde')) { setTilst({ ...t, pkt: [tilst.a] }); return; }
    if (h?.k === 'kurve') {
      const o = fig.byId.get(h.op);
      const r = fig.rette.find((x) => x.id === h.id);
      if ((v === 'midt' || v === 'midtnormal') && r && o && o.t !== 'line') { // over et linjestykke: dets endepunkter
        const ends = o.t === 'poly' ? [o.pts[Number(h.id.split('#')[1])], o.pts[(Number(h.id.split('#')[1]) + 1) % o.pts.length]]
          : o.t === 'seg' || o.t === 'ray' ? [o.a, o.b] : [];
        if (ends.length === 2) { straks(ends.map((id) => ({ id, p: fig.pos(id)! }))); return; }
      }
      if (TRE.has(v) && o?.t === 'poly' && o.pts.length === 3) { straks(o.pts.map((id) => ({ id, p: fig.pos(id)! }))); return; }
      if (v === 'firkant' && o?.t === 'circ') {
        const k = fig.cirkler.find((x) => x.id === o.id);
        if (k) { setTilst({ ...t, cirkel: { c: k.c, r: k.r, id: o.id } }); return; }
      }
      if (v === 'homoteti') { setTilst(t); return; }
    }
    if (v === 'halvering' && h?.k === 'vinkel') { // over en vinkel: dens halveringslinje med det samme
      const ben = (a: number): Anker => {
        const u: Vec = [Math.cos(a), Math.sin(a)];
        const p = fig.punkter.filter((o) => !o.skjult && Math.abs((o.x - h.v[0]) * u[1] - (o.y - h.v[1]) * u[0]) < eps()
          && (o.x - h.v[0]) * u[0] + (o.y - h.v[1]) * u[1] > eps())
          .sort((x, y) => dist([x.x, x.y], h.v) - dist([y.x, y.y], h.v))[0];
        if (p) return { id: p.id, p: [p.x, p.y] };
        const q = add(h.v, mul(u, fig.skala / 10)); // et skjult punkt på benet; det husker stregen, så det kan følge med
        const paa = fig.rette.find((r) => [h.v, q].every((x) => projicer({ type: 'ret', ...r, kind: 'line' }, x).d < eps()))?.id;
        return { p: q, skjult: true, paa };
      };
      const top = fig.punktVed(h.v);
      straks([ben(h.a1), top ? { id: top.id, p: h.v } : { p: h.v }, ben(h.a2)]);
      return;
    }
    const t2 = h && h.k !== 'vinkel' ? tag(t, h, null) : null;
    setTilst(t2 ?? t);
  };
  const klikKonstr = (t: Konstr, m: Maal | null, p: Vec) => {
    if (t.v === 'trekant') { setTilst({ k: 'fri' }); return; } // kun fejlen stod tilbage
    if (t.v === 'laengde' && t.pkt.length) { // endepunktet (et klik på selve startpunktet gælder ikke)
      if (dist(p, t.pkt[0].p) > tol().punkt) tegnLaengde(t, m, p);
      return;
    }
    if (t.v === 'firkant' && t.cirkel) { // punkterne sættes på cirklen
      const a = paaKreds(m, p, t.cirkel);
      if (t.pkt.some((b) => dist(a.p, b.p) < eps())) return;
      const pkt = [...t.pkt, a];
      if (pkt.length === 4) udfoer(t, { ...t, pkt }); else setTilst({ ...t, pkt, fejl: undefined });
      return;
    }
    const t2 = tag(t, m, p);
    if (!t2) return;
    if (t.v === 'firkant' && t2.pkt.length === 3) {
      const o = omkreds(t2.pkt[0].p, t2.pkt[1].p, t2.pkt[2].p);
      setTilst(o ? { ...t2, cirkel: o, fejl: undefined } : { ...t, fejl: 'De tre punkter ligger på en linje: vælg et andet tredje punkt.' });
      return;
    }
    if (faerdig(t2)) udfoer(t, t2); else setTilst({ ...t2, fejl: undefined });
  };
  const anvendFaktor = () => {
    if (tilst.k !== 'konstr' || tilst.v !== 'homoteti' || !tilst.obj) return;
    const k = laesFaktor(faktor);
    if (k === null) { setTilst({ ...tilst, fejl: 'Skriv en faktor, fx 2, -1 eller 1/2.' }); return; }
    udfoer(tilst, tilst, k);
  };

  // R over et punkt: skriv et nyt navn ved punktet. Et klik i figuren gemmer navnet, hvis det er gyldigt.
  // Figurens egne punkter (fra opgaven eller eksemplet) kan ikke omdøbes: så siger hjælpelinjen det, og der er intet felt.
  const startNavn = (m: Extract<Maal, { k: 'punkt' }>) => setTilst({
    k: 'navn', a: { id: m.id, p: m.p }, id: m.id, tekst: ptNavn(m.id) ?? '',
    fejl: fig.byId.get(m.id)?.egen ? undefined : 'Punktet hører til figuren og kan ikke omdøbes.',
  });
  const gemNavn = (luk: boolean) => {
    if (tilst.k !== 'navn') return;
    const b = bygger();
    const fejl = omdoeb(b, tilst.id, tilst.tekst);
    if (fejl && !luk) { setTilst({ ...tilst, fejl }); return; }
    if (!fejl && retNavn(tilst.tekst) !== ptNavn(tilst.id)) setEgne(b.ops);
    setTilst({ k: 'fri' });
  };

  // ---------------------------------------------------------------- Flyt et punkt (Shift+træk)
  const startFlyt = (id: string) => {
    const nej = kanIkkeFlyttes(givne, egne, id);
    if (nej) { setBesked(nej); ned.current = null; return; }
    flytning.current = new Flytning(givne, egne, id, fig.skala);
    setTilst({ k: 'flyt', id });
    setSkaerm(null); // navneskiltet skal ikke blive stående, hvor trækket begyndte
  };
  const flytTil = (id: string, p: Vec) => {
    const [a0, b0, a1, b1] = synlig; // punktet kan ikke trækkes ud af figuren
    const q: Vec = [Math.min(Math.max(p[0], a0), a1), Math.min(Math.max(p[1], b0), b1)];
    const nye = flytning.current!.til((scene.gitter && paaGitter(q, GITTER_PX / s)) || q);
    const o = nye.find((x) => x.id === id);
    setEgneRaw(nye);
    if (o?.t === 'pt') setHover({ k: 'punkt', id, p: [o.x, o.y] });
  };
  const slutFlyt = (behold: boolean) => {
    const f = flytning.current;
    flytning.current = null;
    setTilst({ k: 'fri' });
    if (!f) return;
    if (behold) { setFortryd((u) => [...u.slice(-49), f.start]); setGendan([]); } else { setEgneRaw(f.start); setHover(null); ned.current = null; }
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
    if (harAnkre(tilst)) {
      if (m?.k === 'vinkel') m = null;
      const valgte = tilst.k === 'konstr' ? tilst.pkt : [tilst.a];
      if (m && (m.k === 'punkt' || m.k === 'spoegelse')) { const q = m.p; if (valgte.some((a) => dist(q, a.p) < 1e-9 * fig.skala)) m = null; }
    }
    // Meget tæt på et gitterpunkt: præcis dér.
    const g = !m && scene.gitter ? paaGitter(p, (touch.current ? 1.5 : 1) * GITTER_PX / s) : null;
    return { p: g ?? p, m };
  };
  const lokal = (e: React.PointerEvent | React.MouseEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };

  const onMove = (e: React.PointerEvent) => {
    touch.current = e.pointerType === 'touch';
    setShift(e.shiftKey);
    const [px, py] = lokal(e);
    if (tilst.k === 'flyt') { if (e.buttons & 1) flytTil(tilst.id, tilVerden(px, py)); else slutFlyt(true); return; }
    const { p, m } = findVed(px, py);
    setMus(p); setSkaerm([px, py]);
    if (intro) return;
    setHover(m);
    const n = ned.current;
    if (n && Math.hypot(px - n.x, py - n.y) > 6) {
      if (langtTryk.current) { clearTimeout(langtTryk.current); langtTryk.current = null; }
      if (redigerbar && tilst.k === 'fri' && e.shiftKey && n.maal?.k === 'punkt') startFlyt(n.maal.id);
      else if (redigerbar && tilst.k === 'fri' && (n.maal?.k === 'punkt' || n.maal?.k === 'spoegelse')) setTilst({ k: 'traek', a: ankerAf(n.maal, null)! });
    }
  };
  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    setBesked(null);
    touch.current = e.pointerType === 'touch';
    if (intro) { setIntro(false); slugKlik.current = true; return; }
    if (tilst.k === 'navn') { gemNavn(true); slugKlik.current = true; return; }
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
    if (tilst.k === 'flyt') { slutFlyt(true); return; }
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
      case 'farve': if (m) saetFarve(m, tilst.farve); return; // farven bliver valgt, så flere ting kan farves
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
  // Menuen ved punktet. Et klik på en skæring gør den først til et punkt (som bliver stående, også hvis menuen lukkes).
  const aabnMenu = (m: Extract<Maal, { k: 'punkt' | 'spoegelse' }>) => {
    let id = m.k === 'punkt' ? m.id : '';
    if (m.k === 'spoegelse') {
      const r = tilPunkt(ankerAf(m, null)!, egne);
      id = r.id;
      setEgne(r.ops);
      setHover({ k: 'punkt', id, p: m.p }); // så R, Delete osv. gælder det nye punkt, før musen flyttes
    }
    setTilst({ k: 'menu', a: { id, p: m.p } });
  };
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
      if (e.type !== 'keydown') return;
      if (visTaster || eksport !== null) { // oversigten eller eksport-vinduet er åbent
        if (e.key === 'Escape' || (visTaster && e.key === '?')) { setVisTaster(false); setEksport(null); e.preventDefault(); e.stopPropagation(); }
        return;
      }
      if ((e.target as HTMLElement)?.closest?.('input,textarea')) return;
      // ? virker på hele tegnebrættet; resten kun, når musen er over figuren.
      if (e.key === '?' && redigerbar && (aktiv.current || sandkasse)) { setVisTaster(true); e.preventDefault(); return; }
      if (!aktiv.current && tilst.k !== 'flyt' && tilst.k !== 'farve') return;
      if (tilst.k === 'flyt') { // midt i et træk gælder kun Esc
        if (e.key === 'Escape') { slutFlyt(false); e.stopPropagation(); }
        if (e.key !== 'Shift') e.preventDefault();
        return;
      }
      if (e.key !== 'Shift') setBesked(null);
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === 'Escape' && (tilst.k !== 'fri' || nulstil)) { setTilst({ k: 'fri' }); setNulstil(false); e.stopPropagation(); e.preventDefault(); }
      else if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { fortrydEt(); e.preventDefault(); }
      else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { gendanEt(); e.preventDefault(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && hover) {
        const id = hover.k === 'punkt' ? hover.id : hover.k === 'kurve' ? hover.op : hover.k === 'vinkel' ? hover.id : undefined;
        if (id && slet(id)) e.preventDefault();
      } else if (redigerbar && !intro && !mod && !e.altKey) {
        const t = e.key.toLowerCase();
        if (sandkasse && /^[\d.,√]$/.test(t)) { // et tal, mens man tegner en linje: dens længde
          if (tilst.k === 'linje') {
            skrevet.current = true; setLaengde(t); setTilst({ k: 'konstr', v: 'laengde', pkt: [tilst.a], cirkler: [] }); e.preventDefault();
            return;
          }
          if (tilst.k === 'konstr' && tilst.v === 'laengde') { laengdeInput.current?.focus(); return; } // tasten lander i feltet
        }
        if (e.key === 'Enter' && tilst.k === 'konstr' && tilst.v === 'laengde' && tilst.pkt.length) { tegnLaengde(tilst, hover, mus); e.preventDefault(); return; }
        const ciffer = /^[0-8]$/.test(t) ? PALET[t === '0' ? 8 : Number(t) - 1][0] : undefined;
        if (ciffer !== undefined) {
          if (tilst.k === 'fri' || tilst.k === 'menu' || tilst.k === 'farve') {
            saetFarve(hover ?? (tilst.k === 'menu' && tilst.a.id ? { k: 'punkt', id: tilst.a.id, p: tilst.a.p } : null), ciffer);
            setTilst({ k: 'fri' }); e.preventDefault();
          }
          return;
        }
        const k = ({ l: 'linje', c: 'cirkel', v: 'vinkel' } as const)[t as 'l' | 'c' | 'v'];
        const fundet = vaerktoejAf(e), vt = (fundet === 'trekant' || fundet === 'laengde') && !sandkasse ? null : fundet; // kun på tegnebrættet
        if (t === 'r' && hover?.k === 'punkt' && tilst.k !== 'traek') { startNavn(hover); e.preventDefault(); }
        else if (vt) { startVaerktoej(vt, hover); e.preventDefault(); }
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
        className={`geo-navn ${a_?.className ?? ''}`} style={{ ...a_?.style, fill: o.egen ? farveAf(o) : undefined }}>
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
    // Det valgte lyser op.
    const lys = (id: string, key: string) => {
      const k = fig.kurver.find((x) => x.id === id || (x.type === 'cirkel' && x.op.id === id));
      if (k) forhaand.push(<path key={key} d={k.type === 'cirkel' ? cirkelD(k.c, k.r) : linjeD(k)} className="geo-hover-streg" />);
    };
    if (t.linje) lys(t.linje, 'vl');
    t.cirkler.forEach((id, i) => lys(id, `vc${i}`));
    if (t.obj && 'kurve' in t.obj) lys(t.obj.kurve, 'vo');
    if (t.obj && 'punkt' in t.obj) forhaand.push(<circle key="vop" cx={X(t.obj.punkt.p[0])} cy={Y(t.obj.punkt.p[1])} r={8} className="geo-hover-ring" />);
    if (t.cirkel) {
      if (t.cirkel.id) lys(t.cirkel.id, 'vk'); else forhaand.push(<path key="vk" d={cirkelD(t.cirkel.c, t.cirkel.r)} className="geo-forhaand" />);
      if (mus) { // firkant: det næste punkt sættes på cirklen
        const q = paaKreds(hover, mus, t.cirkel).p;
        const ps = [...t.pkt.map((a) => a.p), q];
        if (ps.length >= 2) {
          const o = cykliskOrden(t.cirkel.c, ps).map((i) => ps[i]);
          forhaand.push(<path key="q" d={`M${o.map(P).join('L')}${ps.length > 2 ? 'Z' : ''}`} className="geo-forhaand" />);
        }
        forhaand.push(<circle key="m" cx={X(q[0])} cy={Y(q[1])} r={3.6} className="geo-spoegelse-prik" />);
      }
    } else if (t.v === 'laengde' && t.pkt.length) {
      const a = t.pkt[0].p, L = laesLaengde(laengde);
      if (L !== null) { // alle de steder, det kan ende (cirklen), og dér, hvor det ender nu
        const { q } = laengdeEnde(a, L, pegMod(a, hover, mus));
        forhaand.push(
          <svg key="l" width={W} height={H} overflow="hidden">
            <path d={cirkelD(a, L)} className="geo-forhaand tynd" />
            <path d={linjeD({ kind: 'seg', p: a, q })} className="geo-forhaand" />
            <circle cx={X(q[0])} cy={Y(q[1])} r={3.6} className="geo-spoegelse-prik" />
          </svg>,
        );
      }
    } else {
      if (t.v === 'firkant' && t.pkt.length === 2 && malPkt) {
        const k = omkreds(t.pkt[0].p, t.pkt[1].p, malPkt);
        if (k) forhaand.push(<path key="c" d={cirkelD(k.c, k.r)} className="geo-forhaand" />);
      }
      // Konstruktionen på prøve: de nye streger, cirkler og punkter stiplet.
      const nye = proeve(t);
      if (nye.length) {
        const pf = new Fig(scene, [...alle, ...nye]);
        for (const o of nye) {
          if (o.t === 'seg' || o.t === 'line' || o.t === 'ray') { const r = pf.rette.find((x) => x.id === o.id); if (r) forhaand.push(<path key={`p${o.id}`} d={linjeD(r)} className="geo-forhaand" />); }
          else if (o.t === 'circ') { const c = pf.cirkler.find((x) => x.id === o.id); if (c) forhaand.push(<path key={`p${o.id}`} d={cirkelD(c.c, c.r)} className="geo-forhaand" />); }
          else if (o.t === 'pt' && !o.skjult) forhaand.push(<circle key={`p${o.id}`} cx={X(o.x)} cy={Y(o.y)} r={3.6} className="geo-spoegelse-prik" />);
        }
      } else if (!hover && mus) forhaand.push(<circle key="m" cx={X(mus[0])} cy={Y(mus[1])} r={3} className="geo-spoegelse-prik" />);
    }
    t.pkt.forEach((a, i) => forhaand.push(<circle key={`a${i}`} cx={X(a.p[0])} cy={Y(a.p[1])} r={8} className="geo-hover-ring" />));
  } else if (tilst.k === 'navn') {
    forhaand.push(<circle key="a" cx={X(tilst.a.p[0])} cy={Y(tilst.a.p[1])} r={8} className="geo-hover-ring" />);
  } else if (harAnkre(tilst)) {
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
  } else if (tilst.k === 'fri' && sandkasse && !intro && !hover && skaerm && mus && scene.gitter && paaGitter(mus, 0)) { // et klik sætter punktet i gitterpunktet
    forhaand.push(<circle key="g" cx={X(mus[0])} cy={Y(mus[1])} r={3.6} className="geo-spoegelse-prik" />);
  }

  // Navneskiltet ved musen og hjælpeteksten under figuren.
  let skilt: string | null = null;
  if (hover && !intro) {
    if (hover.k === 'punkt') skilt = ptNavn(hover.id) ? `Punktet ${ptNavn(hover.id)}` : 'Punkt';
    else if (hover.k === 'spoegelse') skilt = 'Skæringspunkt';
    else if (hover.k === 'kurve') {
      skilt = kurveNavn(hover.id);
      const r = visMaal ? fig.rette.find((x) => x.id === hover.id && x.kind === 'seg') : undefined;
      if (r) { // længden af et linjestykke eller en side
        const [tegn, l] = laengdeTekst(dist(r.p, r.q)), ab = / (.+)$/.exec(skilt)?.[1];
        skilt += ab ? `: |${ab}| ${tegn} ${l}` : `, længde ${tegn === '=' ? '' : '≈ '}${l}`;
      }
    }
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
    : tilst.k === 'flyt' ? (egne.some((o) => o.borte) ? 'Noget findes ikke, når punktet står her (fx en skæring). Det kommer igen, når du trækker tilbage.' : 'Alt, der er bygget på punktet, følger med. Esc: fortryd.')
    : besked ? besked
    : tilst.k === 'farve' ? `${PALET.find((x) => x[0] === tilst.farve)![1]}: klik på punkter, streger, cirkler og vinkler for at farve dem. Esc: færdig.`
    : tilst.k === 'konstr' ? (tilst.fejl ?? konstrHjaelp(tilst)) + ' Esc: afbryd.'
    : tilst.k === 'menu' ? 'Vælg: Linje (L), Cirkel (C) eller Vinkel (V) herfra. Esc: luk.'
    : tilst.k === 'navn' ? (tilst.fejl ?? "Skriv det nye navn: et stort bogstav, evt. med mærker (A, A', A''). Enter: gem.") + ' Esc: fortryd.'
    : tilst.k === 'linje' ? `Klik der, hvor linjen skal ende: et punkt, en skæring eller en streg. Hold Shift for en hel linje.${sandkasse ? ' Skriv et tal: linjestykket får den længde.' : ''} Esc: fortryd.`
    : tilst.k === 'traek' ? 'Slip på et punkt eller en skæring. Hold Shift nede nu: hel linje.'
    : tilst.k === 'cirkel' ? 'Klik der, hvor cirklen skal gå igennem. Esc: fortryd.'
    : tilst.k === 'vinkel' ? (tilst.ben ? 'Klik på et punkt på vinklens andet ben.' : 'Klik på et punkt på vinklens første ben.')
    : hover?.k === 'spoegelse' ? 'Klik: sæt et punkt i skæringen. L/C/V: linje, cirkel eller vinkel herfra. Træk: tegn et linjestykke.'
    : hover?.k === 'punkt' ? 'Klik (eller L/C/V): linje, cirkel eller vinkel herfra. Træk: tegn et linjestykke.' + (egenHover ? ' Shift+træk: flyt. 1–8: farve. R: omdøb. Højreklik: slet.' : '')
    : hover?.k === 'vinkel' ? (hover.id ? (fig.byId.get(hover.id)?.egen ? 'Klik: flere buer (lige store vinkler) eller fjern. 1–8: farve.' : '') : 'Klik: markér vinklen.')
    : hover?.k === 'kurve' ? ((/^(seg|ray|poly)$/.test(fig.byId.get(hover.op)?.t ?? '') ? 'Dobbeltklik: forlæng til en hel linje.' : '') + (egenHover ? ' 1–8: farve. Højreklik: slet.' : ''))
    : sandkasse ? 'Klik for at sætte et punkt. Klik på et punkt for at tegne derfra. Tryk ? for alle taster.'
    : 'Hold musen over et punkt, en vinkel eller en skæring.';

  const faktorFelt = tilst.k === 'konstr' && tilst.v === 'homoteti' && tilst.obj ? (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className={tilst.fejl ? 'text-rose-600' : ''}>{tilst.fejl ?? 'Multiplikation (K): skriv faktoren og tryk Enter.'}</span>
      <b className="text-fg">k =</b>
      <input autoFocus value={faktor} inputMode="decimal" aria-label="Faktor k" onChange={(e) => setFaktor(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); anvendFaktor(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setTilst({ k: 'fri' }); } }}
        className="w-16 rounded border border-slate-300 bg-transparent px-1.5 py-0.5 text-fg" />
      {['-1', '1/2', '-1/2', '2', '3'].map((x) => (
        <button key={x} type="button" onClick={() => setFaktor(x)} className={'rounded px-1.5 font-mono hover:bg-slate-100 ' + (faktor === x ? 'text-fg' : '')}>{x}</button>
      ))}
      <button type="button" onClick={anvendFaktor} className="rounded-md bg-tc-light px-2 py-0.5 font-semibold text-tc">Tegn</button>
    </span>
  ) : null;

  const laengdeFelt = tilst.k === 'konstr' && tilst.v === 'laengde' && tilst.pkt.length ? (
    <span className="flex items-center gap-1.5">
      <b className="whitespace-nowrap text-fg">Længde =</b>
      <input ref={laengdeInput} autoFocus value={laengde} aria-label="Linjestykkets længde" aria-invalid={!!tilst.fejl} autoComplete="off" spellCheck={false}
        onFocus={(e) => { const n = e.target.value.length; if (skrevet.current) e.target.setSelectionRange(n, n); else e.target.select(); skrevet.current = false; }}
        onChange={(e) => { setLaengde(e.target.value); if (tilst.fejl) setTilst({ ...tilst, fejl: undefined }); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); tegnLaengde(tilst, hover, mus); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setTilst({ k: 'fri' }); } }}
        className="w-16 shrink-0 rounded border border-slate-300 bg-transparent px-1.5 py-0.5 text-fg" />
      <span className={tilst.fejl ? 'text-rose-600' : ''}>
        {tilst.fejl ?? `${scene.gitter ? '1 = en tern. ' : ''}Klik dér, hvor linjestykket skal pege hen (eller tryk Enter).`}
      </span>
    </span>
  ) : null;

  const cursor = intro ? 'pointer' : tilst.k === 'navn' ? 'default' : tilst.k === 'flyt' ? 'grabbing' : tilst.k === 'farve' ? (hover ? 'pointer' : 'default') : tilst.k !== 'fri' && tilst.k !== 'menu' ? 'crosshair'
    : hover?.k === 'punkt' && shift && fig.byId.get(hover.id)?.egen ? 'grab'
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

  // Feltet til det nye navn, lige over punktet (under, hvis punktet er tæt på toppen).
  const navneFelt = tilst.k === 'navn' && fig.byId.get(tilst.id)?.egen ? (
    <input autoFocus value={tilst.tekst} aria-label="Punktets nye navn" aria-invalid={!!tilst.fejl} spellCheck={false} autoComplete="off" maxLength={8}
      onFocus={(e) => e.target.select()} onChange={(e) => setTilst({ ...tilst, tekst: retNavn(e.target.value), fejl: undefined })}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); gemNavn(false); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setTilst({ k: 'fri' }); }
      }}
      className={'geo-navnefelt' + (tilst.fejl ? ' fejl' : '')}
      style={{ left: Math.min(Math.max(X(tilst.a.p[0]) - 28, 2), W - 58), top: Y(tilst.a.p[1]) > 46 ? Y(tilst.a.p[1]) - 44 : Y(tilst.a.p[1]) + 14 }} />
  ) : null;

  return (
    <div className={'geo ' + (className ?? '')}>
      {redigerbar && sandkasse && (
        <div className="relative z-10 mb-2 flex flex-wrap items-center gap-0.5 bg-white text-xs" role="toolbar" aria-label="Konstruktioner">
          {VAERKTOEJ.filter((x) => x.ikon).map((x) => {
            const paa = tilst.k === 'konstr' && (tilst.v === x.v || (x.v === 'omskreven' && tilst.v === 'omskrevenO') || (x.v === 'midt' && tilst.v === 'midtnormal'));
            return (
              <button key={x.v} type="button" aria-pressed={paa} title={`${x.navn} (${x.tast}): ${x.om}`} aria-label={x.navn} onClick={() => startVaerktoej(x.v, null)}
                className={'flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold transition ' + (paa ? 'bg-tc-light text-tc' : 'text-slate-500 hover:bg-slate-100 hover:text-fg')}>
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{x.ikon}</svg>
                <Kbd>{x.tast}</Kbd>
              </button>
            );
          })}
          <button type="button" onClick={() => setVisTaster(true)} title="Alle taster (?)"
            className="ml-auto flex items-center gap-1.5 rounded-md px-2 py-1 font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-fg">
            Alle taster <Kbd>?</Kbd>
          </button>
        </div>
      )}
      <div ref={boks} className="relative w-full select-none" style={{ height: W ? H : maxH * 0.6 }}
        onPointerEnter={() => { aktiv.current = true; }} onPointerLeave={() => { aktiv.current = false; if (!ned.current) { setHover(null); setSkaerm(null); } }}>
        {W > 0 && (
          <svg ref={svg} width={W} height={H} className={'geo-svg' + (intro ? ' intro' : '')} style={{ cursor }} role="img"
            aria-label="Interaktiv geometrifigur" tabIndex={-1}
            onPointerMove={onMove} onPointerDown={onDown} onPointerUp={onUp} onDoubleClick={onDbl} onContextMenu={onContext}
            onPointerCancel={() => { ned.current = null; if (tilst.k === 'traek') setTilst({ k: 'fri' }); else if (tilst.k === 'flyt') slutFlyt(true); }}>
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
        {navneFelt}
        {skilt && skaerm && tilst.k !== 'menu' && tilst.k !== 'navn' && tilst.k !== 'flyt' && (
          <div className="geo-skilt" style={{ left: Math.min(skaerm[0] + 14, W - 8), top: Math.max(skaerm[1] - 34, 0), transform: skaerm[0] + 14 > W - 160 ? 'translateX(-100%)' : undefined }}>
            {skilt}
          </div>
        )}
      </div>
      {redigerbar && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200 pt-2 text-xs text-slate-500">
          <span className={'flex flex-1 basis-56 items-center ' + (sandkasse ? 'min-h-8' : 'min-h-4')}>{faktorFelt ?? laengdeFelt ?? hjaelp}</span>
          {sandkasse && (
            <div className="flex items-center" role="group" aria-label="Farver">
              {PALET.map(([f, navn], i) => {
                const paa = tilst.k === 'farve' && tilst.farve === f, tast = i === 8 ? 0 : i + 1;
                return (
                  <button key={navn} type="button" aria-pressed={paa} aria-label={navn} disabled={intro} onClick={() => { setBesked(null); setTilst(paa ? { k: 'fri' } : { k: 'farve', farve: f }); }}
                    title={`${navn} (${tast}): hold musen over noget og tryk ${tast}, eller klik her og derefter på det, der skal farves`}
                    className={'grid h-6 w-6 place-items-center rounded-full ' + (paa ? 'ring-2 ring-tc' : 'hover:bg-slate-100')}>
                    <span className="h-3.5 w-3.5 rounded-full" style={f ? { background: GEO_FARVE[f] } : { border: '2px dashed var(--geo-egen)' }} />
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex items-center gap-1">
            <Knap titel="Fortryd (Ctrl+Z)" off={!fortryd.length} onClick={fortrydEt}><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></Knap>
            <Knap titel="Gendan (Ctrl+Y)" off={!gendan.length} onClick={gendanEt}><path d="m15 14 5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></Knap>
            {sandkasse && <button type="button" disabled={!alle.length || intro} title="Tegn hele figuren op igen, som i en manim-video"
              onClick={() => { setTilst({ k: 'fri' }); setAfspil(true); setIntro(true); }}
              className="rounded-md px-2 py-1 font-semibold transition hover:bg-slate-100 hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent">
              Afspil
            </button>}
            {aabn && <button type="button" onClick={aabn} title="Åbn figuren på det store tegnebræt, med alle konstruktionstasterne"
              className="rounded-md px-2 py-1 font-semibold transition hover:bg-slate-100 hover:text-fg">
              Åbn i tegnebræt
            </button>}
            {sandkasse && <button type="button" disabled={!alle.length} title="Figuren som LaTeX (TikZ), til din besvarelse"
              onClick={() => { const t = tilTikz(scene, alle); setEksport({ slags: 'latex', kode: t.figur, fil: t.dokument }); }}
              className="rounded-md px-2 py-1 font-semibold transition hover:bg-slate-100 hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent">
              LaTeX
            </button>}
            {sandkasse && <button type="button" disabled={!alle.length} title="Figuren som Python-fil (mgeo), til siden og til manim"
              onClick={() => { const k = tilMgeo(scene, alle); setEksport({ slags: 'python', kode: k, fil: k }); }}
              className="rounded-md px-2 py-1 font-semibold transition hover:bg-slate-100 hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent">
              Python
            </button>}
            {maalKnap && <button type="button" onClick={() => setVisMaal(!visMaal)} aria-pressed={visMaal} title="Vis vinklernes størrelse, og et linjestykkes længde, når musen er over det"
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
      {visTaster && <TastOversigt onLuk={() => setVisTaster(false)} />}
      {eksport !== null && <EksportVindue {...eksport} onLuk={() => setEksport(null)} />}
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

function konstrHjaelp(t: Konstr): string {
  const x = VAERKTOEJ_AF[t.v], navn = `${x.navn} (${x.tast})`;
  switch (t.v) {
    case 'parallel': case 'normal': case 'spejl':
      return t.linje ? `${navn}: klik på punktet.` : t.pkt.length ? `${navn}: klik på linjen.` : `${navn}: klik på en linje og på et punkt.`;
    case 'tangent':
      return t.cirkler.length ? `${navn}: klik på punktet (på cirklen eller uden for den).` : t.pkt.length ? `${navn}: klik på cirklen.` : `${navn}: klik på en cirkel og på et punkt.`;
    case 'laengde': return `${navn}: klik på startpunktet.`;
    case 'radikal': return `${navn}: klik på to cirkler (${t.cirkler.length}/2).`;
    case 'midt': case 'midtnormal': return `${navn}: klik på to punkter (${t.pkt.length}/2) – eller tryk tasten over et linjestykke.`;
    case 'halvering': return `${navn}: klik på ${['et punkt på det ene ben', 'toppunktet', 'et punkt på det andet ben'][t.pkt.length]} – eller tryk B over en vinkel.`;
    case 'homoteti': return !t.pkt.length ? `${navn}: klik på centrum.` : `${navn}: klik på det, der skal afbildes: et punkt, en streg, en cirkel eller en trekant.`;
    case 'firkant':
      if (t.cirkel) return t.cirkel.id && t.pkt.length < 3 ? `${navn}: klik ${4 - t.pkt.length} punkter på cirklen.` : `${navn}: klik det ${t.pkt.length + 1}. punkt på cirklen.`;
      return `${navn}: klik på tre punkter (${t.pkt.length}/3); det fjerde sættes på deres cirkel.`;
    default: return `${navn}: klik på tre punkter (${t.pkt.length}/3) – eller tryk tasten over en trekants side.`;
  }
}

type Eksport = { slags: 'python' | 'latex'; kode: string; fil: string };
const EKSPORT = {
  python: {
    titel: 'Figuren som Python (mgeo)', filnavn: 'figur.py', mime: 'text/x-python',
    tekst: <>Konstruktionerne står som konstruktioner (Midpoint, Circumcircle, Parallel …), så du kan flytte A, B og C i filen, og resten følger med.
      Filen bruger <code>tools/geo/mgeo.py</code>: på platformen som <code>Figur: figur.py</code> i en opgave, og i manim med <code>to_manim(load("figur.py"))</code>.</>,
  },
  latex: {
    titel: 'Figuren som LaTeX (TikZ)', filnavn: 'figur.tex', mime: 'application/x-tex',
    tekst: <>Kopiér figuren ind i din besvarelse, der hvor den skal stå, og skriv <code>\usepackage{'{tikz}'}</code> i preamblen
      (det står allerede i besvarelses-skabelonen). <i>Hent figur.tex</i> giver et lille dokument med kun figuren.</>,
  },
};

function EksportVindue({ slags, kode, fil, onLuk }: Eksport & { onLuk: () => void }) {
  const e = EKSPORT[slags];
  const [kopieret, setKopieret] = useState(false);
  const kopier = async () => {
    try { await navigator.clipboard.writeText(kode); setKopieret(true); setTimeout(() => setKopieret(false), 1500); } catch { /* ingen adgang: markér selv teksten */ }
  };
  const hent = () => {
    const url = URL.createObjectURL(new Blob([fil], { type: e.mime }));
    const a = document.createElement('a');
    a.href = url; a.download = e.filnavn; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onLuk} role="dialog" aria-label={e.titel}>
      <div className="flex max-h-full w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white p-5 text-sm shadow-xl" onClick={(ev) => ev.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{e.titel}</h2>
          <div className="flex gap-1">
            <button type="button" onClick={kopier} className="rounded-md bg-tc-light px-3 py-1 font-semibold text-tc">{kopieret ? 'Kopieret!' : 'Kopiér'}</button>
            <button type="button" onClick={hent} className="rounded-md px-3 py-1 font-semibold hover:bg-slate-100">Hent {e.filnavn}</button>
            <button type="button" onClick={onLuk} className="rounded-md px-2 py-1 font-semibold hover:bg-slate-100">Luk</button>
          </div>
        </div>
        <p className="mb-3 text-slate-500">{e.tekst}</p>
        <pre className="min-h-0 flex-1 overflow-auto rounded-lg bg-slate-100 p-3 font-mono text-xs leading-5 text-fg">{kode}</pre>
      </div>
    </div>
  );
}
