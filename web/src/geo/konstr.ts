// Konstruktionerne bag tegnebrættets taster (A, D, P, N, M, B, S, T, R, O, I, G, H, F, K). Ren logik uden React, så den kan
// testes med node (test/geo_konstr.test.mjs). En Bygger samler de nye objekter; hver konstruktion lægger sine objekter
// i b.ops og returnerer en fejltekst, hvis den ikke kan laves. Alt får `kon` (mgeo-kaldet), så mgeo.ts kan eksportere
// tegningen som en Python-konstruktion til manim.
import {
  Fig, add, afsat, cykliskOrden, dist, fodpunkt, hoejdepunkt, indkreds, len, mul, naesteNavn, omkreds, radikalakse, retning,
  spejlLinje, sub, tangentPunkter, cross, type Kon, type Op, type Vec,
} from './kernel.ts';
import { parse, regn } from '../koncepter/udtryk.ts';

// Et sted, man har klikket: et punkt (id), en skæring (skaer), et sted på en kurve (paa) eller et frit sted.
// skjult: punktet er kun et hjælpepunkt (fx et punkt på en vinkels ben).
export type Anker = { id?: string; p: Vec; paa?: string; skaer?: [string, string]; skjult?: boolean };
export type Cirkel = { c: Vec; r: number; id?: string };

export const nyId = () => `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const rund = (x: number, n = 4) => Math.round(x * 10 ** n) / 10 ** n;
const enhed = (v: Vec): Vec => { const l = len(v); return l < 1e-12 ? [1, 0] : mul(v, 1 / l); };

export class Bygger {
  ops: Op[];
  readonly fig: Fig;
  readonly givne: Op[];
  readonly fra: 'A' | 'P';
  constructor(fig: Fig, givne: Op[], egne: Op[], fra: 'A' | 'P' = 'P') {
    this.fig = fig; this.givne = givne; this.ops = [...egne]; this.fra = fra;
  }

  get alle(): Op[] { return [...this.givne, ...this.ops]; }
  op(id: string): Op | undefined { return this.ops.find((o) => o.id === id) ?? this.fig.byId.get(id); }
  pos(id: string): Vec | null {
    const o = this.op(id);
    return o && o.t === 'pt' ? [o.x, o.y] : null;
  }
  ledigt(navn: string) { return !this.alle.some((o) => o.t === 'pt' && o.navn === navn); }
  navn(foretrukket?: string) { return foretrukket && this.ledigt(foretrukket) ? foretrukket : naesteNavn(this.alle, this.fra); }
  // A → A', A' → A'' … (billedet ved en spejling eller homoteti)
  prim(id: string) {
    const o = this.op(id);
    if (!o || o.t !== 'pt' || !o.navn) return this.navn();
    let n = o.navn + "'";
    while (!this.ledigt(n)) n += "'";
    return n;
  }
  // Et synligt punkt, der allerede ligger i p (blandt de givne, de gamle og de nye).
  findes(p: Vec): string | undefined {
    const tol = this.fig.skala * 1e-6;
    return this.alle.find((o) => o.t === 'pt' && !o.skjult && !o.borte && dist([o.x, o.y], p) < tol)?.id;
  }

  pt(p: Vec, o: { navn?: string; skjult?: boolean; kon?: Kon } = {}): string {
    const id = nyId();
    this.ops.push({
      id, t: 'pt', x: p[0], y: p[1], ...(o.skjult ? { skjult: true } : { navn: o.navn ?? this.navn() }),
      ...(o.kon ? { kon: o.kon } : {}), egen: true,
    });
    return id;
  }
  // Et konstrueret punkt: genbrug et, der allerede ligger der.
  nytPunkt(p: Vec, navn: string | undefined, kon: Kon): string { return this.findes(p) ?? this.pt(p, { navn: navn ? this.navn(navn) : undefined, kon }); }

  // Ankeret som punkt (laves, hvis det ikke findes). Skæringer og punkter på kurver husker, hvor de kommer fra.
  punkt(a: Anker): string {
    if (a.id) return a.id;
    const f = this.findes(a.p);
    if (f && !a.skjult) return f;
    const kon: Kon | undefined = a.skaer ? { f: 'Intersection', a: [...a.skaer], near: [rund(a.p[0]), rund(a.p[1])] }
      : a.paa ? this.paaKon(a.paa, a.p) : undefined;
    return this.pt(a.p, { skjult: a.skjult, kon });
  }
  paaKon(kurve: string, p: Vec): Kon | undefined {
    const k = this.cirkel(kurve);
    if (k) return { f: 'PointOn', a: [kurve, rund((Math.atan2(p[1] - k.c[1], p[0] - k.c[0]) * 180) / Math.PI, 6)] };
    const r = this.ret(kurve);
    if (!r) return undefined;
    const d = sub(r.q, r.p);
    return { f: 'PointOn', a: [kurve, rund((d[0] * (p[0] - r.p[0]) + d[1] * (p[1] - r.p[1])) / (d[0] * d[0] + d[1] * d[1]), 6)] };
  }
  // Geometrien for en kurve (også en, der er lavet i denne Bygger).
  cirkel(id: string): Cirkel | null {
    const k = this.fig.cirkler.find((x) => x.id === id);
    if (k) return { c: k.c, r: k.r, id };
    const o = this.ops.find((x) => x.id === id);
    const c = o?.t === 'circ' ? this.pos(o.c) : null;
    return o?.t === 'circ' && c ? { c, r: o.r, id } : null;
  }
  ret(id: string): { p: Vec; q: Vec } | null {
    const r = this.fig.rette.find((x) => x.id === id);
    if (r) return r;
    const o = this.ops.find((x) => x.id === id);
    if (!o || (o.t !== 'seg' && o.t !== 'line' && o.t !== 'ray')) return null;
    const p = this.pos(o.a), q = this.pos(o.b);
    return p && q ? { p, q } : null;
  }

  // Hel linje (eller halvlinje) gennem p i retningen d, med et skjult hjælpepunkt.
  linjeGennem(ip: string, p: Vec, d: Vec, kon: Kon, t: 'line' | 'ray' = 'line') {
    const h = this.pt(add(p, mul(enhed(d), this.fig.skala / 10)), { skjult: true });
    this.ops.push({ id: nyId(), t, a: ip, b: h, egen: true, kon });
  }
  harLinje(p: Vec, d: Vec) {
    const u = enhed(d), tol = this.fig.skala * 1e-6;
    return this.fig.rette.some((r) => r.kind === 'line' && Math.abs(cross(retning(r), u)) < 1e-9 && Math.abs(cross(sub(p, r.p), retning(r))) < tol);
  }
  harSide(a: string, b: string) {
    return this.alle.some((o) => ((o.t === 'seg' || o.t === 'line') && ((o.a === a && o.b === b) || (o.a === b && o.b === a)))
      || (o.t === 'poly' && o.pts.some((p, i) => { const q = o.pts[(i + 1) % o.pts.length]; return (p === a && q === b) || (p === b && q === a); })));
  }
  side(a: string, b: string) { if (a !== b && !this.harSide(a, b)) this.ops.push({ id: nyId(), t: 'seg', a, b, egen: true }); }
  harCirkel(c: Vec, r: number) {
    const tol = this.fig.skala * 1e-6;
    return this.fig.cirkler.find((k) => dist(k.c, c) < tol && Math.abs(k.r - r) < tol)?.id;
  }
}

type Fejl = string | void;

// ---------------------------------------------------------------- Omdøb et punkt

// Det, eleven skriver, som punktnavn: store bogstaver, og alle slags mærker (’ ′ ´ ` ″ ") bliver til '.
export const retNavn = (s: string) => s.replace(/\s/g, '').replace(/[″"”“]/g, "''").replace(/[’‘′´`]/g, "'").toUpperCase();
export function omdoeb(b: Bygger, id: string, skrevet: string): Fejl {
  const navn = retNavn(skrevet), o = b.ops.find((x) => x.id === id);
  if (!o || o.t !== 'pt') return 'Punktet hører til figuren og kan ikke omdøbes.';
  if (navn === o.navn) return;
  if (!/^[A-Z]'*$/.test(navn)) return "Skriv ét stort bogstav, evt. med mærker: A, A' eller A''.";
  if (!b.ledigt(navn)) return `Der er allerede et punkt, der hedder ${navn}.`;
  b.ops = b.ops.map((x) => (x.id === id ? { ...o, navn } : x));
}

// ---------------------------------------------------------------- Linjestykke med given længde

// Længden, som eleven skriver den: "5", "2,5", "1/2", "√2", "3sqrt(2)". null, hvis det ikke er et positivt tal.
export function laesLaengde(s: string): number | null {
  try {
    const L = regn(parse(s), {});
    return Number.isFinite(L) && L > 1e-6 ? L : null;
  } catch { return null; }
}
// Endepunktet, når man går L fra a i retningen mod m (retningen i grader gemmes, så punktet kan regnes ud igen).
export function laengdeEnde(a: Vec, L: number, m: Vec): { q: Vec; grader: number } {
  const d = sub(m, a), grader = len(d) < 1e-9 ? 0 : rund((Math.atan2(d[1], d[0]) * 180) / Math.PI, 6);
  return { q: afsat(a, L, grader), grader };
}
// Linjestykket fra A med længden L i retningen mod m. Det nye endepunkt husker længden: trækkes det, drejer det om A.
export function laengde(b: Bygger, A: Anker, L: number, m: Vec, [x0, y0, x1, y1]: [number, number, number, number]): Fejl {
  const { q, grader } = laengdeEnde(A.p, L, m);
  if (q[0] < x0 || q[0] > x1 || q[1] < y0 || q[1] > y1) return 'Det når uden for brættet: peg en anden vej, eller skriv en kortere længde.';
  const ia = b.punkt(A), f = b.findes(q);
  if (f && b.harSide(ia, f)) return 'Linjestykket findes allerede.';
  b.side(ia, f ?? b.pt(q, { kon: { f: 'Distance', a: [ia, L, grader] } }));
}

// ---------------------------------------------------------------- Linjer gennem et punkt

export function parallel(b: Bygger, linje: string, a: Anker, vinkelret: boolean): Fejl {
  const k = b.ret(linje);
  if (!k) return 'Vælg en linje.';
  let d = retning(k);
  if (vinkelret) d = [-d[1], d[0]];
  if (b.harLinje(a.p, d)) return 'Den linje findes allerede.';
  const ip = b.punkt(a);
  b.linjeGennem(ip, a.p, d, { f: vinkelret ? 'Perpendicular' : 'Parallel', a: [linje, ip] });
}

export function midtpunkt(b: Bygger, A: Anker, B: Anker): Fejl {
  const m = mul(add(A.p, B.p), 0.5);
  if (b.findes(m)) return 'Midtpunktet findes allerede.';
  const ia = b.punkt(A), ib = b.punkt(B);
  b.pt(m, { kon: { f: 'Midpoint', a: [ia, ib] } });
}

export function midtnormal(b: Bygger, A: Anker, B: Anker): Fejl {
  const m = mul(add(A.p, B.p), 0.5), u = sub(B.p, A.p);
  if (b.harLinje(m, [-u[1], u[0]])) return 'Midtnormalen findes allerede.';
  const ia = b.punkt(A), ib = b.punkt(B);
  const im = b.pt(m, { skjult: true });
  b.linjeGennem(im, m, [-u[1], u[0]], { f: 'PerpBisector', a: [ia, ib] });
}

// Vinkelhalveringslinjen for ∠AVB (halvlinje fra V).
export function halvering(b: Bygger, A: Anker, V: Anker, B: Anker): Fejl {
  const d = add(enhed(sub(A.p, V.p)), enhed(sub(B.p, V.p)));
  if (len(d) < 1e-6) return 'Vinklen er 180°: halveringslinjen er den vinkelrette.';
  const ia = b.punkt(A), iv = b.punkt(V), ib = b.punkt(B);
  b.linjeGennem(iv, V.p, d, { f: 'Bisector', a: [ia, iv, ib] }, 'ray');
}

export function spejling(b: Bygger, a: Anker, linje: string): Fejl {
  const k = b.ret(linje);
  if (!k) return 'Vælg en linje.';
  const q = spejlLinje(a.p, k.p, k.q);
  if (dist(q, a.p) < b.fig.skala * 1e-6) return 'Punktet ligger på linjen.';
  const ip = b.punkt(a);
  if (b.findes(q)) return 'Spejlbilledet findes allerede.';
  b.pt(q, { navn: b.prim(ip), kon: { f: 'Reflect', a: [ip, linje] } });
}

// Tangenten i et punkt på cirklen, eller de to tangenter fra et punkt uden for (med røringspunkterne).
export function tangent(b: Bygger, cirkel: string, a: Anker): Fejl {
  const k = b.cirkel(cirkel);
  if (!k) return 'Vælg en cirkel.';
  const ts = tangentPunkter(k.c, k.r, a.p);
  if (!ts.length) return 'Punktet ligger inden i cirklen: der er ingen tangent.';
  if (ts.length === 1) {
    const v = sub(a.p, k.c), d: Vec = [-v[1], v[0]];
    if (b.harLinje(a.p, d)) return 'Tangenten findes allerede.';
    const ip = b.punkt({ ...a, paa: a.paa ?? cirkel });
    b.linjeGennem(ip, a.p, d, { f: 'Tangent', a: [cirkel, ip] });
    return;
  }
  const ip = b.punkt(a);
  ts.forEach((t, i) => {
    const it = b.findes(t) ?? b.pt(t, { kon: { f: 'TouchPoint', a: [cirkel, ip, i] } });
    if (!b.harLinje(a.p, sub(t, a.p))) b.ops.push({ id: nyId(), t: 'line', a: ip, b: it, egen: true });
  });
}

export function radikal(b: Bygger, k1: string, k2: string): Fejl {
  const a = b.cirkel(k1), c = b.cirkel(k2);
  if (!a || !c) return 'Vælg to cirkler.';
  const ax = radikalakse(a.c, a.r, c.c, c.r);
  if (!ax) return 'Cirklerne har samme centrum: der er ingen radikalakse.';
  if (b.harLinje(ax.p, ax.d)) return 'Radikalaksen findes allerede.';
  const ip = b.pt(ax.p, { skjult: true });
  b.linjeGennem(ip, ax.p, ax.d, { f: 'RadicalAxis', a: [k1, k2] });
}

// ---------------------------------------------------------------- Trekanter

// En vilkårlig trekant ABC midt i udsnittet: spidsvinklet, men tydeligt hverken ligebenet eller retvinklet
// (vinklerne er ca. 59°, 73° og 48°). Er A, B eller C brugt, får hjørnerne de næste ledige navne.
const ABC: Vec[] = [[-1.5, 3], [-3, -2], [3, -2]];
export function trekant(b: Bygger, [x0, y0, x1, y1]: [number, number, number, number]): Fejl {
  const k = Math.min((x1 - x0) / 16, (y1 - y0) / 10), m: Vec = [(x0 + x1) / 2, (y0 + y1) / 2];
  const ps = ABC.map((p) => add(m, mul(p, k)));
  if (ps.some((p) => b.findes(p))) return 'Der står allerede en trekant midt på brættet.';
  const frie = ['A', 'B', 'C'].every((n) => b.ledigt(n));
  const ids = ps.map((p, i) => b.pt(p, { navn: frie ? 'ABC'[i] : undefined }));
  for (let i = 0; i < 3; i++) b.side(ids[i], ids[(i + 1) % 3]);
}

export function omskreven(b: Bygger, as: Anker[], medCentrum: boolean): Fejl {
  const o = omkreds(as[0].p, as[1].p, as[2].p);
  if (!o) return 'De tre punkter ligger på en linje: vælg et andet tredje punkt.';
  const ids = as.map((a) => b.punkt(a));
  const findes = b.harCirkel(o.c, o.r);
  if (findes && (!medCentrum || b.findes(o.c))) return 'Cirklen findes allerede.';
  const centrum = medCentrum ? b.nytPunkt(o.c, 'O', { f: 'Circumcenter', a: ids }) : b.pt(o.c, { skjult: true });
  if (!findes) b.ops.push({ id: nyId(), t: 'circ', c: centrum, r: o.r, egen: true, kon: { f: 'Circumcircle', a: ids } });
}

export function indskreven(b: Bygger, as: Anker[]): Fejl {
  const ic = indkreds(as[0].p, as[1].p, as[2].p);
  if (!ic) return 'De tre punkter ligger på en linje: vælg et andet tredje punkt.';
  if (b.harCirkel(ic.c, ic.r)) return 'Den indskrevne cirkel findes allerede.';
  const ids = as.map((a) => b.punkt(a));
  const I = b.nytPunkt(ic.c, 'I', { f: 'Incenter', a: ids });
  b.ops.push({ id: nyId(), t: 'circ', c: I, r: ic.r, egen: true, kon: { f: 'Incircle', a: ids } });
}

// Medianerne og tyngdepunktet G.
export function tyngde(b: Bygger, as: Anker[]): Fejl {
  if (!omkreds(as[0].p, as[1].p, as[2].p)) return 'De tre punkter ligger på en linje: vælg et andet tredje punkt.';
  const ids = as.map((a) => b.punkt(a));
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3, k = (i + 2) % 3;
    const m = b.nytPunkt(mul(add(as[j].p, as[k].p), 0.5), undefined, { f: 'Midpoint', a: [ids[j], ids[k]] });
    b.side(ids[i], m);
  }
  const g: Vec = [(as[0].p[0] + as[1].p[0] + as[2].p[0]) / 3, (as[0].p[1] + as[1].p[1] + as[2].p[1]) / 3];
  b.nytPunkt(g, 'G', { f: 'Centroid', a: ids });
}

// Højderne og højdernes skæringspunkt H. Hver højde tegnes fra hjørnet til fodpunktet og videre til H, hvis H ligger
// uden for (stump trekant).
export function hoejder(b: Bygger, as: Anker[]): Fejl {
  const H = hoejdepunkt(as[0].p, as[1].p, as[2].p);
  if (!H) return 'De tre punkter ligger på en linje: vælg et andet tredje punkt.';
  const ids = as.map((a) => b.punkt(a));
  const iH = b.nytPunkt(H, 'H', { f: 'Orthocenter', a: ids });
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3, k = (i + 2) % 3;
    const F = fodpunkt(as[i].p, as[j].p, as[k].p);
    const iF = b.nytPunkt(F, undefined, { f: 'Foot', a: [ids[i], ids[j], ids[k]] });
    // De tre punkter V, F, H ligger på højden: tegn stykket mellem de to yderste.
    const pkt: [string, Vec][] = [[ids[i], as[i].p], [iF, F], [iH, H]];
    const u = sub(F, as[i].p);
    if (len(u) < 1e-12) continue;
    pkt.sort((x, y) => (x[1][0] - as[i].p[0]) * u[0] + (x[1][1] - as[i].p[1]) * u[1] - ((y[1][0] - as[i].p[0]) * u[0] + (y[1][1] - as[i].p[1]) * u[1]));
    b.side(pkt[0][0], pkt[2][0]);
  }
}

// ---------------------------------------------------------------- Firkant og homoteti

// Fire punkter på cirklen k (k.id: cirklen findes; ellers laves den gennem de tre første) og siderne i cyklisk orden.
export function firkant(b: Bygger, as: Anker[], k: Cirkel): Fejl {
  const ids: string[] = [];
  let kid = k.id;
  const forTre = kid ? 0 : 3;
  for (let i = 0; i < forTre; i++) ids.push(b.punkt(as[i]));
  if (!kid) {
    kid = b.harCirkel(k.c, k.r);
    if (!kid) {
      kid = nyId();
      b.ops.push({ id: kid, t: 'circ', c: b.pt(k.c, { skjult: true }), r: k.r, egen: true, kon: { f: 'Circumcircle', a: ids.slice(0, 3) } });
    }
  }
  for (let i = forTre; i < as.length; i++) ids.push(b.punkt(as[i].id || as[i].skaer ? as[i] : { ...as[i], paa: kid }));
  const orden = cykliskOrden(k.c, as.map((a) => a.p));
  for (let i = 0; i < orden.length; i++) b.side(ids[orden[i]], ids[orden[(i + 1) % orden.length]]);
}

export type HomObjekt = { punkt: Anker } | { kurve: string };
// Homoteti med centrum Z og faktor k: billedet af et punkt, en cirkel, en streg eller en hel polygon (som linjestykker).
export function homoteti(b: Bygger, Z: Anker, obj: HomObjekt, k: number): Fejl {
  const iz = b.punkt(Z);
  const billede = (pid: string): string => {
    if (pid === iz) return iz;
    const p = b.pos(pid)!, q = add(Z.p, mul(sub(p, Z.p), k));
    const o = b.op(pid);
    const kon: Kon = { f: 'Homothety', a: [iz, k, pid] };
    if (o?.t === 'pt' && o.skjult) return b.pt(q, { skjult: true, kon });
    return b.findes(q) ?? b.pt(q, { navn: b.prim(pid), kon });
  };
  if ('punkt' in obj) {
    const ip = b.punkt(obj.punkt);
    if (ip === iz) return 'Vælg et andet punkt end centrum.';
    billede(ip);
    return;
  }
  const id = obj.kurve.split('#')[0];
  const o = b.op(id);
  if (!o) return 'Vælg et punkt, en streg eller en cirkel.';
  if (o.t === 'circ') {
    const c = b.cirkel(id)!;
    b.ops.push({ id: nyId(), t: 'circ', c: b.pt(add(Z.p, mul(sub(c.c, Z.p), k)), { skjult: true }), r: Math.abs(k) * c.r, egen: true, kon: { f: 'Homothety', a: [iz, k, id] } });
  } else if (o.t === 'seg' || o.t === 'line' || o.t === 'ray') {
    b.ops.push({ id: nyId(), t: o.t, a: billede(o.a), b: billede(o.b), egen: true });
  } else if (o.t === 'poly') {
    const nye = o.pts.map(billede);
    nye.forEach((p, i) => b.side(p, nye[(i + 1) % nye.length]));
  } else return 'Vælg et punkt, en streg eller en cirkel.';
}
