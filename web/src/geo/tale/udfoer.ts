// Tale → geometri, trin 3: kommandoer (fortolk.ts) → objekter på brættet, med de samme konstruktioner (konstr.ts) som
// tasterne. Ren logik uden React. Navngivne punkter, der mangler, sættes et sted med god plads; det sker uden tilfældige
// tal, så den samme sætning altid giver den samme figur (den tegnes om for hvert nyt ord, mens man taler).
import {
  Fig, add, afhaengige, dist, dot, fodpunkt, harStraale, mul, norm, omkreds, sektorMellem, skaer, sub, tangentPunkter, cross, len,
  type Kon, type Kurve, type Op, type PolyOp, type PtOp, type Scene, type Vec,
} from '../kernel.ts';
import {
  Bygger, halvering, hoejder, homoteti, indskreven, midtnormal, midtpunkt, nyId, omskreven, parallel, radikal, spejling, tangent, tyngde,
  type Anker,
} from '../konstr.ts';
import { type FigurSlags, type Kmd, type Ref } from './fortolk.ts';

class TaleFejl extends Error {}
const fejl = (s: string): never => { throw new TaleFejl(s); };
const tjek = (s: string | void) => { if (s && !/findes allerede/.test(s)) fejl(s); }; // findes den allerede, er ønsket opfyldt
const roter = (v: Vec, a: number): Vec => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
const pol = (r: number, g: number): Vec => [r * Math.cos((g * Math.PI) / 180), r * Math.sin((g * Math.PI) / 180)];
const midt = (a: Vec, b: Vec) => mul(add(a, b), 0.5);

// Figurerne, som de tegnes på et tomt bræt (midt omkring 0,0). Trekanten er med vilje hverken retvinklet eller ligebenet.
const FORM: Record<FigurSlags, Vec[]> = {
  trekant: [[-3.1, -2.1], [3.3, -2.1], [-1.1, 2.7]],
  retvinklet: [[-3, -1.8], [3, -1.8], [-3, 2.4]],
  ligebenet: [[0, 2.7], [-2.2, -2.1], [2.2, -2.1]],
  ligesidet: [pol(3, 90), pol(3, 210), pol(3, 330)],
  firkant: [[-3.2, -1.9], [2.9, -2.2], [2, 1.6], [-1.9, 2.5]],
  cyklisk: [pol(2.9, 205), pol(2.9, 322), pol(2.9, 48), pol(2.9, 118)],
  kvadrat: [[-2.2, -2.2], [2.2, -2.2], [2.2, 2.2], [-2.2, 2.2]],
  rektangel: [[-3.2, -1.8], [3.2, -1.8], [3.2, 1.8], [-3.2, 1.8]],
  rombe: [[-3.4, 0], [0, -2.1], [3.4, 0], [0, 2.1]],
  parallelogram: [[-3.4, -1.7], [1.8, -1.7], [3.4, 1.7], [-1.8, 1.7]],
  trapez: [[-3.4, -1.8], [3.2, -1.8], [1.5, 1.9], [-1.7, 1.9]],
  drage: [[0, 2.5], [-2, 0.8], [0, -3], [2, 0.8]],
  femkant: [0, 1, 2, 3, 4].map((i) => pol(2.9, 234 + 72 * i)),
  sekskant: [0, 1, 2, 3, 4, 5].map((i) => pol(2.9, 240 + 60 * i)),
};
const RET_FORM = new Set<Op['t']>(['seg', 'line', 'ray']);

export class Tegner {
  egne: Op[];
  readonly scene: Scene;
  readonly fra: 'A' | 'P';
  constructor(scene: Scene, egne: Op[]) { this.scene = scene; this.egne = egne; this.fra = scene.ops.length ? 'P' : 'A'; }

  get alle(): Op[] { return [...this.scene.ops, ...this.egne]; }
  fig() { return new Fig(this.scene, this.alle); }
  get eps() { const [a, b, c, d] = this.scene.view; return Math.hypot(c - a, d - b) * 1e-6; }
  // Kør en konstruktion (konstr.ts) på det, der er tegnet indtil nu.
  trin(f: (b: Bygger) => string | void) {
    const b = new Bygger(this.fig(), this.scene.ops, this.egne, this.fra);
    const r = f(b);
    if (!r) this.egne = b.ops;
    tjek(r);
  }
  tilfoej(o: Op) { this.egne = [...this.egne, o]; }

  // ---------------------------------------------------------------- Punkter
  punkt(navn: string): PtOp | undefined { return this.alle.find((o): o is PtOp => o.t === 'pt' && !o.skjult && o.navn === navn); }
  pos(navn: string): Vec | null { const o = this.punkt(navn); return o ? [o.x, o.y] : null; }
  nyt(p: Vec, navn?: string, kon?: Kon): PtOp {
    this.trin((b) => { b.pt(p, { navn, kon }); });
    return this.egne[this.egne.length - 1] as PtOp;
  }
  // Punktet med det navn; findes det ikke, sættes det et godt sted (eller der, `hvor` siger).
  hent(navn: string, hvor?: () => Vec): PtOp { return this.punkt(navn) ?? this.nyt(hvor ? hvor() : this.frit(), navn); }
  anker(navn: string, hvor?: () => Vec): Anker { const o = this.hent(navn, hvor); return { id: o.id, p: [o.x, o.y] }; }
  // Giv resultatet af en konstruktion et navn: punktet i p, som lige er lavet.
  doeb(p: Vec, navn: string | undefined, foer: Set<string>) {
    if (!navn) return;
    const o = this.alle.find((x): x is PtOp => x.t === 'pt' && !x.skjult && dist([x.x, x.y], p) < this.eps * 10);
    if (!o || o.navn === navn) return;
    if (this.punkt(navn)) fejl(`Der er allerede et punkt ${navn}.`);
    if (foer.has(o.id)) fejl(`Punktet findes allerede og hedder ${o.navn}.`);
    this.egne = this.egne.map((x) => (x.id === o.id ? { ...o, navn } : x));
  }
  ids() { return new Set(this.alle.map((o) => o.id)); }
  ledigtNavn(navn?: string) { if (navn && this.punkt(navn)) fejl(`Der er allerede et punkt ${navn}.`); }

  // Afstanden fra p til det nærmeste på brættet, højst `max` (punkter tæller mest; kanten og teksterne tæller også).
  plads(p: Vec, fig = this.fig()): number {
    const [x0, y0, x1, y1] = this.scene.view;
    let d = Math.min(p[0] - x0, x1 - p[0], p[1] - y0, y1 - p[1]) - 0.4;
    for (const o of fig.punkter) if (!o.skjult) d = Math.min(d, 0.8 * dist(p, [o.x, o.y]));
    for (const r of fig.rette) {
      const u = sub(r.q, r.p), t = dot(sub(p, r.p), u) / dot(u, u);
      const k = r.kind === 'line' ? t : r.kind === 'ray' ? Math.max(0, t) : Math.min(1, Math.max(0, t));
      d = Math.min(d, 1.3 * dist(p, add(r.p, mul(u, k))));
    }
    for (const c of fig.cirkler) d = Math.min(d, 1.3 * Math.abs(dist(p, c.c) - c.r));
    for (const o of this.alle) if (o.t === 'txt') d = Math.min(d, Math.max(o.x - 0.3 - p[0], p[0] - o.x - 4, Math.abs(p[1] - o.y) - 0.4));
    return d;
  }
  // Det bedste sted på et fint gitter; `score` lægger krav til (fx en pæn trekant). Lidt trukket mod midten.
  frit(score: (p: Vec) => number = () => 0): Vec {
    const fig = this.fig(), [x0, y0, x1, y1] = this.scene.view;
    const c: Vec = [(x0 + x1) / 2, (y0 + y1) / 2], S = Math.min(x1 - x0, y1 - y0) / 10;
    let bedst: Vec = c, bs = -Infinity;
    const nx = 32, ny = 20;
    for (let i = 1; i < nx; i++) for (let j = 1; j < ny; j++) {
      const p: Vec = [x0 + ((x1 - x0) * i) / nx, y0 + ((y1 - y0) * j) / ny];
      const v = Math.min(1.6 * S, this.plads(p, fig)) - 0.12 * dist(p, c) + score(p);
      if (v > bs) { bs = v; bedst = p; }
    }
    return bedst;
  }
  // Et tredje hjørne til a og b: en spids trekant, der ikke ligner en speciel.
  tredje(a: Vec, b: Vec): Vec {
    const ab = dist(a, b);
    return this.frit((p) => {
      const pa = dist(p, a), pb = dist(p, b), h = Math.abs(cross(sub(b, a), sub(p, a))) / ab;
      if (h < 0.3 * ab) return -8;
      const v = (x: number, y: number, z: number) => Math.acos(Math.max(-1, Math.min(1, (x * x + y * y - z * z) / (2 * x * y))));
      const vs = [v(ab, pa, pb), v(ab, pb, pa), v(pa, pb, ab)].map((x) => (x * 180) / Math.PI);
      return -Math.abs(h - 0.75 * ab) * 0.6 - Math.max(0, Math.max(...vs) - 78) / 8 - Math.max(0, 40 - Math.min(...vs)) / 8 - (Math.abs(vs[0] - vs[1]) < 7 ? 1 : 0);
    });
  }

  // ---------------------------------------------------------------- Figurer
  figur(slags: FigurSlags, navne?: string[], hjoerne?: string) {
    let form = FORM[slags];
    const n = form.length;
    if (hjoerne && navne) { // den rette vinkel sidder i det første hjørne i FORM
      const i = navne.indexOf(hjoerne);
      if (i < 0) fejl(`${hjoerne} er ikke et hjørne i trekanten.`);
      form = [0, 1, 2].map((k) => form[(k - i + 3) % 3]);
    } else if (slags === 'retvinklet' && navne?.join('') === 'ABC') form = [form[1], form[2], form[0]]; // som man plejer: C = 90°
    const fast = navne ? navne.map((x) => this.pos(x)) : form.map(() => null);
    const kendte = fast.flatMap((p, i) => (p ? [i] : []));
    const ps: Vec[] = this.placer(slags, form, fast, kendte);

    // Fire punkter på en cirkel: cirklen først, så punkterne "på" den.
    let kreds: string | undefined;
    const ids: string[] = [];
    if (slags === 'cyklisk') {
      const o = omkreds(ps[0], ps[1], ps[2]) ?? fejl('Punkterne ligger på en linje.');
      for (let i = 0; i < 4; i++) {
        if (i === 3 || fast[i]) continue;
        this.nyt(ps[i], navne?.[i]);
      }
      const ids3 = [0, 1, 2].map((i) => this.ved(ps[i])!);
      this.trin((b) => {
        const f = b.harCirkel(o.c, o.r);
        if (f) { kreds = f; return; }
        kreds = nyId();
        b.ops.push({ id: kreds, t: 'circ', c: b.pt(o.c, { skjult: true }), r: o.r, egen: true, kon: { f: 'Circumcircle', a: ids3 } });
      });
      this.trin((b) => { ids.push(...ids3, this.ved(ps[3]) ?? b.pt(ps[3], { navn: navne?.[3], kon: b.paaKon(kreds!, ps[3]) })); });
    } else for (let i = 0; i < n; i++) ids.push(fast[i] ? this.punkt(navne![i])!.id : this.nyt(ps[i], navne?.[i]).id);

    const findes = this.alle.some((o) => o.t === 'poly' && o.pts.length === n && ids.every((id) => o.pts.includes(id)));
    if (!findes) this.tilfoej({ id: nyId(), t: 'poly', pts: ids, egen: true });
    if (slags === 'retvinklet') { const i = ps.findIndex((_, k) => Math.abs(dot(sub(ps[(k + 1) % 3], ps[k]), sub(ps[(k + 2) % 3], ps[k]))) < 1e-6); if (i >= 0) this.markér(ids[i], ps[i], ps[(i + 1) % 3], ps[(i + 2) % 3]); }
  }
  ved(p: Vec): string | undefined { return this.alle.find((o) => o.t === 'pt' && !o.skjult && dist([o.x, o.y], p) < this.eps * 10)?.id; }

  placer(slags: FigurSlags, form: Vec[], fast: (Vec | null)[], kendte: number[]): Vec[] {
    const n = form.length;
    const [x0, y0, x1, y1] = this.scene.view, c: Vec = [(x0 + x1) / 2, (y0 + y1) / 2], S = Math.min(x1 - x0, y1 - y0) / 10;
    if (kendte.length === n) {
      const ps = fast as Vec[];
      if (!this.passer(slags, ps)) fejl(`Punkterne ligger fast, og de danner ikke ${NAVN_PAA[slags]}.`);
      return ps;
    }
    const inde = (p: Vec) => Math.min(p[0] - x0, x1 - p[0], p[1] - y0, y1 - p[1]);
    const vurder = (ps: Vec[], fig: Fig) => Math.min(...ps.map((p, i) => (fast[i] ? 9 : Math.min(this.plads(p, fig), inde(p) < 0.3 ? -9 : 9))));
    if (!kendte.length) { // hele figuren: først midt på og stor, ellers mindre og til siden
      const fig = this.fig();
      let bedst: Vec[] = form, bs = -Infinity;
      if (!this.alle.some((o) => o.t !== 'txt')) return form.map((p) => add(c, mul(p, S)));
      for (const z of [0.85, 0.7, 0.55, 0.42]) for (let i = -6; i <= 6; i++) for (let j = -4; j <= 4; j++) {
        const m = add(c, [(i * (x1 - x0)) / 16, (j * (y1 - y0)) / 13]);
        const ps = form.map((p) => add(m, mul(p, S * z)));
        // Figuren skal helst ikke krydse det, der er der: hjørnerne, sidernes midtpunkter og midten skal have plads.
        const v = Math.min(1.1 * S, vurder([...ps, ...ps.map((p, k) => midt(p, ps[(k + 1) % n])), m], fig)) + 0.9 * z - 0.05 * dist(m, c);
        if (v > bs) { bs = v; bedst = ps; }
      }
      return bedst;
    }
    if (slags === 'trekant' && kendte.length === 2) return fast.map((p) => p ?? this.tredje(fast[kendte[0]]!, fast[kendte[1]]!));
    if (n === 4 && kendte.length === 3) {
      const m = fast.findIndex((p) => !p), [f, o, e] = [fast[(m + 3) % 4]!, fast[(m + 2) % 4]!, fast[(m + 1) % 4]!];
      const D = add(f, sub(e, o));
      let p: Vec = D;
      if (slags === 'cyklisk') {
        const k = omkreds(f, o, e) ?? fejl('Punkterne ligger på en linje.');
        const a = (q: Vec) => Math.atan2(q[1] - k.c[1], q[0] - k.c[0]); // buen fra f til e, som o ikke ligger på
        const uden = norm(a(o) - a(f)) > norm(a(e) - a(f));
        const v = uden ? a(f) + 0.45 * norm(a(e) - a(f)) : a(f) - 0.45 * norm(a(f) - a(e));
        p = add(k.c, pol(k.r, (v * 180) / Math.PI));
      } else if (slags === 'trapez') p = add(e, mul(sub(D, e), 0.55));
      else if (slags === 'firkant') p = add(o, mul(sub(D, o), 0.82));
      else if (slags === 'drage') { const u = sub(e, f), t = dot(sub(o, f), u) / dot(u, u); p = sub(mul(add(f, mul(u, t)), 2), o); }
      const ps = fast.map((q) => q ?? p);
      if (!this.passer(slags, ps)) fejl(`De tre punkter kan ikke være hjørner i ${NAVN_PAA[slags]}.`);
      return ps;
    }
    if (kendte.length === 1) { // flyt figuren hen til punktet: den størrelse og drejning, der giver bedst plads
      const k = kendte[0], fig = this.fig();
      let bedst: Vec[] = form, bs = -Infinity;
      for (const z of [0.9, 0.65, 0.45]) for (let d = 0; d < 12; d++) {
        const ps = form.map((p, i) => fast[i] ?? add(fast[k]!, mul(roter(sub(p, form[k]), (d * Math.PI) / 6), S * z)));
        const v = Math.min(1.1 * S, vurder(ps, fig)) + z - (d ? 0.3 : 0);
        if (v > bs) { bs = v; bedst = ps; }
      }
      return bedst;
    }
    if (kendte.length === 2) { // drej og skalér figuren, så to hjørner passer (på den side, hvor der er bedst plads)
      const [i, j] = kendte, a = fast[i]!, b = fast[j]!, fig = this.fig();
      const muligheder = [1, -1].map((sp) => {
        const f = form.map((p): Vec => [p[0], sp * p[1]]);
        const u = sub(f[j], f[i]), w = sub(b, a), q = dot(u, u);
        const re = dot(u, w) / q, im = cross(u, w) / q;
        return f.map((p, k): Vec => { const d = sub(p, f[i]); return fast[k] ?? add(a, [re * d[0] - im * d[1], re * d[1] + im * d[0]]); });
      });
      return vurder(muligheder[0], fig) >= vurder(muligheder[1], fig) - 0.2 ? muligheder[0] : muligheder[1];
    }
    return fejl(`Punkterne ligger fast, og de danner ikke ${NAVN_PAA[slags]}.`);
  }
  passer(slags: FigurSlags, ps: Vec[]): boolean {
    const L = Math.max(...ps.map((p, i) => dist(p, ps[(i + 1) % ps.length]))), t = 1e-3 * L;
    const d = (i: number, j: number) => dist(ps[i], ps[j]);
    const par = (a: number, b: number, c: number, e: number) => Math.abs(cross(sub(ps[b], ps[a]), sub(ps[e], ps[c]))) < t * L;
    if (Math.abs(cross(sub(ps[1], ps[0]), sub(ps[2], ps[0]))) < t * L) return false;
    const ens = ps.every((_, i) => Math.abs(dist(ps[i], ps[(i + 1) % ps.length]) - d(0, 1)) < t);
    const pgram = () => len(sub(add(ps[0], ps[2]), add(ps[1], ps[3]))) < t;
    switch (slags) {
      case 'trekant': case 'firkant': return true;
      case 'retvinklet': return [0, 1, 2].some((i) => Math.abs(dot(sub(ps[(i + 1) % 3], ps[i]), sub(ps[(i + 2) % 3], ps[i]))) < t * L);
      case 'ligebenet': return Math.abs(d(0, 1) - d(0, 2)) < t || Math.abs(d(0, 1) - d(1, 2)) < t || Math.abs(d(0, 2) - d(1, 2)) < t;
      case 'ligesidet': case 'femkant': case 'sekskant': return ens;
      case 'cyklisk': { const o = omkreds(ps[0], ps[1], ps[2]); return !!o && Math.abs(dist(o.c, ps[3]) - o.r) < t; }
      case 'kvadrat': return pgram() && ens && Math.abs(d(0, 2) - d(1, 3)) < t;
      case 'rektangel': return pgram() && Math.abs(d(0, 2) - d(1, 3)) < t;
      case 'rombe': return pgram() && ens;
      case 'parallelogram': return pgram();
      case 'trapez': return par(0, 1, 3, 2) || par(1, 2, 0, 3);
      case 'drage': return (Math.abs(d(0, 1) - d(0, 3)) < t && Math.abs(d(2, 1) - d(2, 3)) < t) || (Math.abs(d(1, 0) - d(1, 2)) < t && Math.abs(d(3, 0) - d(3, 2)) < t);
    }
  }

  // ---------------------------------------------------------------- Henvisninger
  // Trekantens hjørner: de nævnte (tegnes, hvis de mangler) eller den seneste trekant.
  trekant(r?: Ref): Anker[] {
    if (r?.r === 'navne') {
      if (r.n.some((x) => !this.punkt(x))) this.figur('trekant', r.n);
      return r.n.map((x) => this.anker(x));
    }
    const o = this.polyer(3).at(r?.r === 'seneste' && r.nr !== undefined ? r.nr : -1);
    if (o) return o.pts.map((id) => this.ankerId(id));
    const pt = this.alle.filter((x): x is PtOp => x.t === 'pt' && !x.skjult && !!x.navn && !x.kon);
    if (pt.length === 3) return pt.map((x) => ({ id: x.id, p: [x.x, x.y] }));
    return fejl('Hvilken trekant? Sig fx "triangle ABC" først.');
  }
  ankerId(id: string): Anker { const o = this.alle.find((x) => x.id === id) as PtOp; return { id, p: [o.x, o.y] }; }
  polyer(n?: number) { return this.alle.filter((o): o is PolyOp => o.t === 'poly' && (!n || o.pts.length === n)); }
  // Kurven (id) for en ret linje. Findes AB ikke som streg, tegnes linjestykket.
  ret(r: Ref, t: 'seg' | 'line' = 'seg'): string {
    if (r.r === 'seneste') {
      const l = this.alle.filter((o) => (RET_FORM.has(o.t) && (!r.kon || o.kon?.f === r.kon)));
      const o = l.at(r.nr ?? -1);
      return o?.id ?? fejl('Hvilken linje? Sig fx "AB".');
    }
    if (r.r !== 'navne' || r.n.length !== 2) return fejl('Hvilken linje? Sig fx "AB".');
    const [a, b] = this.to(r.n[0], r.n[1]);
    const f = this.streg(a.id!, b.id!);
    if (f) return f;
    this.tilfoej({ id: nyId(), t, a: a.id!, b: b.id!, egen: true });
    return this.egne[this.egne.length - 1].id;
  }
  // En streg, der ligger på linjen gennem a og b (gerne den mellem dem).
  streg(a: string, b: string): string | undefined {
    const fig = this.fig(), p = fig.pos(a)!, q = fig.pos(b)!, L = dist(p, q);
    const paa = fig.rette.filter((r) => Math.abs(cross(sub(q, p), sub(r.p, p))) < 1e-6 * L * L && Math.abs(cross(sub(q, p), sub(r.q, p))) < 1e-6 * L * L);
    const e = (r: { p: Vec; q: Vec }) => Math.min(dist(r.p, p) + dist(r.q, q), dist(r.p, q) + dist(r.q, p));
    return paa.sort((x, y) => e(x) - e(y))[0]?.id;
  }
  // To punkter; mangler de begge, bliver det et pænt, let skråt linjestykke.
  to(a: string, b: string): [Anker, Anker] {
    if (a === b) fejl(`Der skal være to forskellige punkter (jeg hørte ${a} og ${b}).`);
    const A = this.pos(a), B = this.pos(b), S = Math.min(this.scene.view[2] - this.scene.view[0], this.scene.view[3] - this.scene.view[1]) / 10;
    if (!A && !B) {
      const fig = this.fig();
      const u: Vec = [2.2 * S, 0];
      // På et tomt bræt lidt under midten, så der er plads til resten af figuren over linjestykket.
      const v = this.scene.view, m: Vec = !this.alle.length ? [(v[0] + v[2]) / 2 - 0.4 * S, (v[1] + v[3]) / 2 - 1.8 * S] : this.frit((p) => Math.min(1.2, this.plads(sub(p, u), fig), this.plads(add(p, u), fig)));
      return [this.anker(a, () => sub(m, u)), this.anker(b, () => add(m, u))];
    }
    const langt = (o: Vec) => () => this.frit((p) => -0.5 * Math.abs(dist(p, o) - 4 * S));
    const x = this.anker(a, B ? langt(B) : undefined);
    return [x, this.anker(b, langt(x.p))];
  }
  cirkel(r?: Ref): string {
    const kon = (f: string, as?: string[]) => this.alle.filter((o) => o.t === 'circ' && o.kon?.f === f && (!as || as.every((x) => o.kon!.a.includes(x)))).at(-1)?.id;
    if (r?.r === 'om' || r?.r === 'ind') {
      const as = r.trekant ? this.trekant({ r: 'navne', n: r.trekant }) : undefined;
      const f = r.r === 'om' ? 'Circumcircle' : 'Incircle';
      const find = () => kon(f, as?.map((a) => a.id!));
      const k = find();
      if (k) return k;
      const t = as ?? this.trekant();
      const { fig } = { fig: this.fig() };
      if (r.r === 'om') { const o = omkreds(t[0].p, t[1].p, t[2].p); const g = o && fig.cirkler.find((x) => dist(x.c, o.c) < this.eps && Math.abs(x.r - o.r) < this.eps); if (g) return g.id; }
      this.trin((b) => (r.r === 'om' ? omskreven(b, t, false) : indskreven(b, t)));
      return find()!;
    }
    if (r?.r === 'cirkelOm') {
      const p = this.pos(r.n);
      const c = p && this.fig().cirkler.filter((k) => dist(k.c, p) < this.eps * 10).at(-1);
      return c ? c.id : fejl(`Der er ingen cirkel med centrum ${r.n}.`);
    }
    if (r?.r === 'navne' && r.n.length === 3) return this.cirkel({ r: 'om', trekant: r.n });
    return this.alle.filter((o) => o.t === 'circ').at(r?.r === 'seneste' && r.nr !== undefined ? r.nr : -1)?.id ?? fejl('Der er ingen cirkel endnu.');
  }
  kurve(r: Ref): string {
    if (r.r === 'seneste' && r.af === 'alt') {
      const o = this.alle.filter((x) => RET_FORM.has(x.t) || x.t === 'circ').at(-1);
      return o?.id ?? fejl('Der er ingen linje eller cirkel endnu.');
    }
    return (r.r === 'navne' && r.som !== 'cirkel') || (r.r === 'seneste' && r.af === 'ret') ? this.ret(r) : this.cirkel(r);
  }
  // Det, der skal afbildes: punkter (med figuren gennem dem) eller en kurve.
  objekt(r: Ref): { punkter: Anker[]; lukket: boolean } | { kurve: string } {
    if (r.r === 'seneste') {
      if (r.af === 'ret' || r.af === 'cirkel') return { kurve: this.kurve(r) };
      const o = r.af === 'trekant' ? this.polyer(3).at(r.nr ?? -1) : r.af === 'figur' ? this.polyer().at(r.nr ?? -1)
        : this.alle.filter((x) => x.t === 'poly' || x.t === 'circ' || RET_FORM.has(x.t)).at(-1);
      if (!o) return fejl('Der er ikke noget at afbilde endnu.');
      return o.t === 'poly' ? { punkter: o.pts.map((id) => this.ankerId(id)), lukket: true } : { kurve: o.id };
    }
    if (r.r !== 'navne' || r.som === 'cirkel') return { kurve: this.cirkel(r) };
    if (r.n.length === 1) return { punkter: [this.anker(r.n[0])], lukket: false };
    if (r.n.length === 2) return { kurve: this.ret(r) };
    if (r.n.some((x) => !this.punkt(x))) this.figur(r.n.length === 3 ? 'trekant' : 'firkant', r.n);
    return { punkter: r.n.map((x) => this.anker(x)), lukket: true };
  }
  // Tegn billedet af en lukket figur som én figur og ikke som løse punkter.
  lukBillede(ps: Vec[]) {
    const ids = ps.map((p) => this.ved(p));
    if (ids.every(Boolean) && !this.polyer(ids.length).some((o) => ids.every((x) => o.pts.includes(x!)))) this.tilfoej({ id: nyId(), t: 'poly', pts: ids as string[], egen: true });
  }

  // Skæringspunkterne; linjestykker, der ikke når hinanden (eller kun mødes i et punkt, der allerede er der), forlænges (stiplet).
  skaering(a: string, b: string): { ps: Vec[]; a: string; b: string } {
    if (a === b) fejl('Det er den samme linje.');
    const k = (id: string) => this.fig().kurver.find((x) => x.id === id) as Kurve;
    let ps = skaer(k(a), k(b));
    const nyt = (q: Vec[]) => q.some((p) => !this.ved(p));
    if (!nyt(ps)) {
      const foerste = ps, a0 = a, b0 = b;
      const forl = (id: string) => {
        const x = k(id);
        if (x.type !== 'ret' || x.kind === 'line') return id;
        const o = x.op, [i, j] = o.t === 'poly' ? [o.pts[Number(id.split('#')[1])], o.pts[(Number(id.split('#')[1]) + 1) % o.pts.length]] : [(o as { a: string }).a, (o as { b: string }).b];
        const n = nyId();
        this.tilfoej({ id: n, t: 'line', a: i, b: j, egen: true, stiplet: true });
        return n;
      };
      const foer = this.egne;
      [a, b] = [forl(a), forl(b)];
      ps = skaer(k(a), k(b));
      if (!nyt(ps)) {
        this.egne = foer;
        if (!foerste.length && !ps.length) fejl('De skærer ikke hinanden.');
        return { ps: ps.length ? ps : foerste, a: a0, b: b0 };
      }
      // En forlængelse, der ikke var nødvendig, fjernes igen.
      for (const o of this.egne.filter((x) => !foer.includes(x))) {
        const l = o as { a: string; b: string }, p = this.fig().pos(l.a)!, q = this.fig().pos(l.b)!;
        const seg = { type: 'ret' as const, id: '', kind: 'seg' as const, p, q, op: o };
        const org = this.streg(l.a, l.b);
        if (org && org !== o.id && nyt(skaer(seg, k(o.id === a ? b : a)))) { this.egne = this.egne.filter((x) => x !== o); if (o.id === a) a = org; else b = org; }
      }
    }
    return { ps, a, b };
  }
  markér(v: string, V: Vec, a: Vec, b: Vec) {
    const w = (q: Vec) => Math.atan2(q[1] - V[1], q[0] - V[0]);
    const s = sektorMellem(w(a), w(b)) ?? fejl('Punkterne ligger på en linje.');
    if (this.egne.some((o) => o.t === 'ang' && o.v === v && Math.abs(o.a1 - s.a1) < 1e-6 && Math.abs(o.a2 - s.a2) < 1e-6)) return;
    this.tilfoej({ id: nyId(), t: 'ang', v, a1: s.a1, a2: s.a2, buer: 1, egen: true });
  }
  // ∠ABC, eller ∠A i den figur, A er et hjørne i.
  vinkel(n: string[]): Anker[] {
    if (n.length === 3) return n.some((x) => !this.punkt(x)) ? this.trekant({ r: 'navne', n }) : n.map((x) => this.anker(x));
    const v = this.punkt(n[0]) ?? fejl(`Der er intet punkt ${n[0]}.`);
    const o = this.polyer().filter((p) => p.pts.includes(v.id)).at(-1) ?? fejl(`Hvilken vinkel ved ${n[0]}? Sig fx "angle BAC".`);
    const i = o.pts.indexOf(v.id), m = o.pts.length;
    return [o.pts[(i + m - 1) % m], v.id, o.pts[(i + 1) % m]].map((id) => this.ankerId(id));
  }

  // ---------------------------------------------------------------- Kommandoerne
  udfoer(k: Kmd) {
    const foer = this.ids();
    switch (k.k) {
      case 'punkter': return this.punkter(k.navne, k.paa);
      case 'streg': {
        const [a, b] = this.to(k.a, k.b);
        if (this.alle.some((o) => o.t === k.t && 'a' in o && ((o.a === a.id && o.b === b.id) || (k.t !== 'ray' && o.a === b.id && o.b === a.id)))) return;
        if (k.t === 'seg') { this.trin((x) => x.side(a.id!, b.id!)); return; }
        this.tilfoej({ id: nyId(), t: k.t, a: a.id!, b: b.id!, egen: true });
        return;
      }
      case 'forlaeng': {
        const id = this.ret(k.ref, 'line'), o = this.fig().byId.get(id.split('#')[0])!;
        if (o.t === 'poly') { const i = Number(id.split('#')[1]); this.tilfoej({ id: nyId(), t: 'line', a: o.pts[i], b: o.pts[(i + 1) % o.pts.length], egen: true, stiplet: true }); }
        else if (o.egen) this.egne = this.egne.map((x) => (x.id === o.id && RET_FORM.has(x.t) ? { ...x, t: 'line' } as Op : x));
        else if ('a' in o && 'b' in o) this.tilfoej({ id: nyId(), t: 'line', a: o.a, b: o.b, egen: true, stiplet: true });
        return;
      }
      case 'figur': return this.figur(k.slags, k.navne, k.hjoerne);
      case 'parallel': case 'normal': {
        const l = this.ret(k.ref), a = this.anker(k.p);
        const r = this.fig().rette.find((x) => x.id === l)!;
        if (k.k === 'parallel' && dist(fodpunkt(a.p, r.p, r.q), a.p) < this.eps * 10) fejl(`${k.p} ligger på linjen.`);
        return this.trin((b) => parallel(b, l, a, k.k === 'normal'));
      }
      case 'midt': case 'midtnormal': {
        const [a, b] = this.ender(k.ref);
        if (k.k === 'midtnormal') return this.trin((x) => midtnormal(x, a, b));
        this.nyFor(k.navn, midt(a.p, b.p));
        this.trin((x) => midtpunkt(x, a, b));
        return this.doeb(midt(a.p, b.p), k.navn, foer);
      }
      case 'halvering': { const [a, v, b] = this.vinkel(k.n); return this.trin((x) => halvering(x, a, v, b)); }
      case 'vinkel': {
        const [a, v, b] = this.vinkel(k.n), fig = this.fig();
        for (const x of [a, b]) if (!harStraale(fig, v.p, Math.atan2(x.p[1] - v.p[1], x.p[0] - v.p[0]))) this.trin((y) => y.side(v.id!, x.id!));
        return this.markér(v.id!, v.p, a.p, b.p);
      }
      case 'spejl': return this.spejl(k);
      case 'tangent': return this.tangent(k);
      case 'radikal': {
        const c = this.fig().cirkler;
        if (!k.a && c.length < 2) fejl('Der skal være to cirkler.');
        const a = k.a ? this.cirkel(k.a) : c[c.length - 2].id, b = k.b ? this.cirkel(k.b) : c[c.length - 1].id;
        return this.trin((x) => radikal(x, a, b));
      }
      case 'omskreven': {
        const t = this.trekant(k.ref);
        if (!k.centrum) return this.trin((b) => omskreven(b, t, false));
        this.ledigtNavn(k.navn);
        const o = omkreds(t[0].p, t[1].p, t[2].p);
        this.trin((b) => omskreven(b, t, true));
        return o ? this.doeb(o.c, k.navn, foer) : undefined;
      }
      case 'indskreven': {
        const t = this.trekant(k.ref);
        this.trin((b) => indskreven(b, t));
        const i = this.fig().cirkler.find((c) => c.op.kon?.f === 'Incircle' && t.every((a) => c.op.kon!.a.includes(a.id!)));
        return i ? this.doeb(i.c, k.navn, foer) : undefined;
      }
      case 'center': return this.center(k);
      case 'medianer': { const t = this.trekant(k.ref); return this.trin((b) => tyngde(b, t)); }
      case 'hoejder': { const t = this.trekant(k.ref); return this.trin((b) => hoejder(b, t)); }
      case 'fra': return this.fra_(k);
      case 'cirkel': return this.nyCirkel(k);
      case 'multiplicer': return this.multiplicer(k);
      case 'skaering': {
        const a0 = this.kurve(k.a), b0 = this.kurve(k.b);
        for (const n of k.navne ?? []) this.ledigtNavn(n);
        const { ps, a, b } = this.skaering(a0, b0);
        // Med ét navn: det punkt, der ikke er der i forvejen (linjen AB og cirklen skærer måske allerede i A).
        const nye = ps.filter((p) => !this.ved(p));
        const valgt = k.navne ? (nye.length ? nye : fejl(`De skærer hinanden i ${ps.map((p) => (this.alle.find((o) => o.id === this.ved(p)) as PtOp).navn).join(' og ')}, som findes allerede.`)).slice(0, k.navne.length) : nye;
        valgt.forEach((p, i) => this.nyt(p, k.navne?.[i], { f: 'Intersection', a: [a, b], near: p.map((x) => Math.round(x * 1e4) / 1e4) as Vec }));
        return;
      }
      case 'tekst': return this.tekst(k.tex);
      case 'slet': return this.slet(k.ref);
      case 'ryd': this.egne = []; return;
    }
  }
  nyFor(navn: string | undefined, p: Vec) { if (navn && this.pos(navn) && dist(this.pos(navn)!, p) > this.eps * 10) this.ledigtNavn(navn); }
  ender(r: Ref): [Anker, Anker] {
    if (r.r === 'navne' && r.n.length === 2) return this.to(r.n[0], r.n[1]);
    const o = this.fig().byId.get(this.ret(r).split('#')[0])!;
    if (o.t !== 'seg') return fejl('Hvilke to punkter? Sig fx "midpoint of AB".');
    return [this.ankerId(o.a), this.ankerId(o.b)];
  }

  punkter(navne: string[], paa?: Ref) {
    if (!navne.length) { this.nyt(paa ? this.paa(this.kurve(paa)).p : this.frit(), undefined); return; }
    if (!paa) { for (const n of navne) this.hent(n); return; }
    const id = this.kurve(paa);
    for (const n of navne) {
      const p = this.pos(n);
      const { p: q, k } = this.paa(id);
      if (p) { const f = k.type === 'cirkel' ? Math.abs(dist(p, k.c) - k.r) : dist(p, fodpunkt(p, k.p, k.q)); if (f > this.eps * 10) fejl(`${n} ligger allerede et andet sted.`); continue; }
      this.trin((b) => { b.pt(q, { navn: n, kon: b.paaKon(id, q) }); });
    }
  }
  // Et ledigt sted på en kurve (gerne ikke midt på, så det ikke ligner et midtpunkt).
  paa(id: string): { p: Vec; k: Kurve } {
    const fig = this.fig(), k = fig.kurver.find((x) => x.id === id)!;
    const ps: Vec[] = k.type === 'cirkel' ? Array.from({ length: 36 }, (_, i) => add(k.c, pol(k.r, 72 + i * 10)))
      : [0.38, 0.62, 0.3, 0.7, 0.22, 0.78, 0.45, 0.55, 0.14, 0.86].map((t) => add(k.p, mul(sub(k.q, k.p), k.kind === 'line' ? 1.8 * t - 0.4 : t)));
    const [x0, y0, x1, y1] = this.scene.view;
    let bedst = ps[0], bs = -Infinity;
    ps.forEach((p, i) => {
      const inde = p[0] > x0 + 0.3 && p[0] < x1 - 0.3 && p[1] > y0 + 0.3 && p[1] < y1 - 0.3;
      const v = Math.min(1.2, ...fig.punkter.filter((o) => !o.skjult).map((o) => dist([o.x, o.y], p))) - i * 0.02 - (inde ? 0 : 9);
      if (v > bs) { bs = v; bedst = p; }
    });
    return { p: bedst, k };
  }

  spejl(k: Extract<Kmd, { k: 'spejl' }>) {
    const foer = this.ids();
    const o = this.objekt(k.obj);
    if (k.i.r === 'navne' && k.i.n.length === 1) return this.multiplicer({ k: 'multiplicer', obj: k.obj, om: k.i.n[0], faktor: -1, navne: k.navne });
    const l = this.ret(k.i);
    if ('kurve' in o) {
      const x = this.fig().byId.get(o.kurve.split('#')[0])!;
      if (x.t === 'circ') { // centrum spejles, radius er den samme
        const c = this.fig().pos(x.c)!, r = this.fig().rette.find((y) => y.id === l)!, f = fodpunkt(c, r.p, r.q), q = sub(mul(f, 2), c);
        if (dist(q, c) < this.eps * 10) fejl('Cirklen er sit eget spejlbillede.');
        this.trin((b) => { b.ops.push({ id: nyId(), t: 'circ', c: b.pt(q, { skjult: true }), r: x.r, egen: true }); });
        return;
      }
      const e = x.t === 'poly' ? (() => { const i = Number(o.kurve.split('#')[1]); return [x.pts[i], x.pts[(i + 1) % x.pts.length]]; })() : [(x as { a: string }).a, (x as { b: string }).b];
      const bil = e.map((id) => this.spejlPunkt(this.ankerId(id), l));
      this.trin((b) => { b.ops.push({ id: nyId(), t: x.t === 'line' || x.t === 'ray' ? x.t : 'seg', a: bil[0].id, b: bil[1].id, egen: true }); });
      return;
    }
    const bil = o.punkter.map((a) => this.spejlPunkt(a, l));
    bil.forEach((x, i) => this.doeb(x.p, k.navne?.[i], foer));
    if (o.lukket) this.lukBillede(bil.map((x) => x.p));
    else if (o.punkter.length === 1 && dist(bil[0].p, o.punkter[0].p) < this.eps * 10) fejl('Punktet ligger på linjen.');
  }
  spejlPunkt(a: Anker, linje: string): { id: string; p: Vec } {
    const r = this.fig().rette.find((x) => x.id === linje)!, p = sub(mul(fodpunkt(a.p, r.p, r.q), 2), a.p);
    if (dist(p, a.p) < this.eps * 10) return { id: a.id!, p: a.p };
    const o = this.alle.find((x) => x.id === a.id) as PtOp;
    if (o.skjult) { this.trin((b) => { b.pt(p, { skjult: true, kon: { f: 'Reflect', a: [a.id!, linje] } }); }); return { id: this.egne[this.egne.length - 1].id, p }; }
    this.trin((b) => spejling(b, a, linje));
    return { id: this.ved(p)!, p };
  }
  multiplicer(k: Extract<Kmd, { k: 'multiplicer' }>) {
    const foer = this.ids();
    const o = this.objekt(k.obj), Z = this.anker(k.om);
    if ('kurve' in o) {
      const x = this.fig().byId.get(o.kurve.split('#')[0])!;
      if (x.t === 'poly') { // en side: kun den, ikke hele figuren
        const i = Number(o.kurve.split('#')[1]), ps = [x.pts[i], x.pts[(i + 1) % x.pts.length]].map((id) => this.ankerId(id));
        for (const a of ps) if (a.id !== Z.id) this.trin((b) => homoteti(b, Z, { punkt: a }, k.faktor));
        const ids = ps.map((a) => this.ved(add(Z.p, mul(sub(a.p, Z.p), k.faktor)))!);
        return this.trin((b) => b.side(ids[0], ids[1]));
      }
      return this.trin((b) => homoteti(b, Z, { kurve: o.kurve }, k.faktor));
    }
    if (o.punkter.length === 1 && o.punkter[0].id === Z.id) fejl('Vælg et andet punkt end centrum.');
    const bil = o.punkter.map((a) => {
      if (a.id !== Z.id) this.trin((b) => homoteti(b, Z, { punkt: a }, k.faktor));
      return add(Z.p, mul(sub(a.p, Z.p), k.faktor));
    });
    bil.forEach((p, i) => this.doeb(p, k.navne?.[i], foer));
    if (o.lukket) this.lukBillede(bil);
  }

  tangent(k: Extract<Kmd, { k: 'tangent' }>) {
    const foer = this.ids();
    const id = this.cirkel(k.cirkel), c = this.fig().cirkler.find((x) => x.id === id)!;
    let a: Anker;
    if (this.punkt(k.p)) a = this.anker(k.p);
    else if (k.navne) a = this.anker(k.p, () => this.frit((p) => (dist(p, c.c) < 1.4 * c.r ? -9 : 0)));
    else { this.punkter([k.p], { r: 'seneste', af: 'cirkel', nr: this.alle.filter((o) => o.t === 'circ').findIndex((o) => o.id === id) }); a = this.anker(k.p); }
    if (Math.abs(dist(a.p, c.c) - c.r) < 1e-5 * c.r) a = { ...a, p: add(c.c, mul(sub(a.p, c.c), c.r / dist(a.p, c.c))) };
    this.trin((b) => tangent(b, id, a));
    tangentPunkter(c.c, c.r, a.p).forEach((p, i) => this.doeb(p, k.navne?.[i], foer));
  }
  center(k: Extract<Kmd, { k: 'center' }>) {
    const foer = this.ids(), t = this.trekant(k.ref), [A, B, C] = t.map((a) => a.p);
    const o = omkreds(A, B, C) ?? fejl('De tre punkter ligger på en linje.');
    const [la, lb, lc] = [dist(B, C), dist(A, C), dist(A, B)], s = la + lb + lc;
    const p: Vec = k.f === 'Circumcenter' ? o.c : k.f === 'Centroid' ? mul(add(add(A, B), C), 1 / 3)
      : k.f === 'Orthocenter' ? sub(add(add(A, B), C), mul(o.c, 2)) : mul(add(add(mul(A, la), mul(B, lb)), mul(C, lc)), 1 / s);
    if (!this.ved(p)) this.ledigtNavn(k.navn);
    this.trin((b) => { b.nytPunkt(p, k.navn ?? { Circumcenter: 'O', Incenter: 'I', Centroid: 'G', Orthocenter: 'H' }[k.f], { f: k.f, a: t.map((a) => a.id!) }); });
    this.doeb(p, k.navn, foer);
  }
  // Højden, medianen eller fodpunktet fra ét hjørne.
  fra_(k: Extract<Kmd, { k: 'fra' }>) {
    const foer = this.ids(), v = this.anker(k.p);
    let a: Anker, b: Anker, kon: Kon;
    if (k.ref?.r === 'navne' && k.ref.n.length === 2) { [a, b] = this.to(k.ref.n[0], k.ref.n[1]); if (!this.streg(a.id!, b.id!)) this.trin((x) => x.side(a.id!, b.id!)); }
    else if (k.ref?.r === 'seneste' && k.ref.af === 'ret') { const o = this.fig().byId.get(this.ret(k.ref)) as { a: string; b: string }; [a, b] = [this.ankerId(o.a), this.ankerId(o.b)]; }
    else {
      const t = k.ref ? this.trekant(k.ref) : this.polyer(3).filter((o) => o.pts.includes(v.id!)).at(-1)?.pts.map((id) => this.ankerId(id)) ?? fejl(`${k.p} er ikke et hjørne i en trekant.`);
      const r = t.filter((x) => x.id !== v.id);
      if (r.length !== 2) fejl(`${k.p} er ikke et hjørne i trekanten.`);
      [a, b] = r;
    }
    const p = k.f === 'median' ? midt(a.p, b.p) : fodpunkt(v.p, a.p, b.p);
    kon = k.f === 'median' ? { f: 'Midpoint', a: [a.id!, b.id!] } : { f: 'Foot', a: [v.id!, a.id!, b.id!] };
    if (!this.ved(p)) this.ledigtNavn(k.navn);
    this.trin((x) => { x.nytPunkt(p, k.navn, kon); });
    this.doeb(p, k.navn, foer);
    const f = this.ved(p)!;
    if (f !== v.id) this.trin((x) => x.side(v.id!, f));
  }
  nyCirkel(k: Extract<Kmd, { k: 'cirkel' }>) {
    const S = Math.min(this.scene.view[2] - this.scene.view[0], this.scene.view[3] - this.scene.view[1]) / 10;
    if (k.diameter) {
      const [a, b] = this.to(...k.diameter), m = midt(a.p, b.p);
      return this.trin((x) => { if (!x.harCirkel(m, dist(m, a.p))) x.ops.push({ id: nyId(), t: 'circ', c: x.findes(m) ?? x.pt(m, { skjult: true }), r: dist(m, a.p), egen: true }); });
    }
    let r = k.radius ? ('tal' in k.radius ? k.radius.tal : (([a, b]) => dist(a.p, b.p))(this.to(...k.radius.som))) : 2.4 * S;
    if (!(r > 0)) fejl('Radius skal være større end 0.');
    const kendt = k.gennem ? this.pos(k.gennem) : null;
    const hel = (p: Vec) => { const [x0, y0, x1, y1] = this.scene.view; return Math.min(0, Math.min(p[0] - x0, x1 - p[0], p[1] - y0, y1 - p[1]) - r) * 2; }; // hele cirklen på brættet
    const c = k.c ? this.anker(k.c, () => this.frit(kendt ? (p) => -Math.abs(dist(p, kendt) - 2.4 * S) : hel)) : null;
    if (k.gennem) { if (k.gennem === k.c) fejl('Centrum og punktet er det samme.'); const a = this.anker(k.gennem, () => add(c!.p, roter([r, 0], 0.6))); r = dist(a.p, c!.p); }
    const p = c?.p ?? this.frit(hel);
    this.trin((x) => { if (!x.harCirkel(p, r)) x.ops.push({ id: nyId(), t: 'circ', c: c?.id ?? x.pt(p, { skjult: true }), r, egen: true }); });
  }

  // Teksterne står i en kolonne i det hjørne, hvor der er bedst plads; den næste kommer under den sidste.
  tekst(tex: string) {
    const [x0, y0, x1, y1] = this.scene.view, dy = (y1 - y0) * 0.085, x = x0 + 0.03 * (x1 - x0);
    const tidl = this.alle.filter((o) => o.t === 'txt');
    const sidst = tidl.at(-1);
    let p: Vec | undefined;
    if (sidst && sidst.t === 'txt' && sidst.y - dy > y0 + 0.3) p = [sidst.x, sidst.y - dy];
    if (!p || tidl.some((o) => o.t === 'txt' && dist([o.x, o.y], p!) < dy / 2)) {
      const fig = this.fig(), bred = 0.24 * (x1 - x0);
      const hj: Vec[] = [[x, y1 - dy * 0.8], [x1 - bred, y1 - dy * 0.8], [x, y0 + dy * 3.5], [x1 - bred, y0 + dy * 3.5]];
      const v = (h: Vec) => Math.min(1, ...[0, 0.5, 1].flatMap((i) => [0, 1, 2].map((j) => this.plads([h[0] + 0.5 + i * (bred - 1), h[1] - j * dy], fig) + 0.5)));
      p = hj.map((h, i) => ({ h, s: v(h) - i * 0.05 })).sort((a, b) => b.s - a.s)[0].h;
    }
    this.tilfoej({ id: nyId(), t: 'txt', x: p[0], y: p[1], tex, egen: true });
  }

  slet(r: Ref) {
    let id: string | undefined;
    const e = this.egne;
    if (r.r === 'seneste') {
      const ok = (o: Op) => (r.af === 'alt' ? o.t !== 'pt' || !o.skjult : r.af === 'tekst' ? o.t === 'txt' : r.af === 'vinkel' ? o.t === 'ang' : r.af === 'cirkel' ? o.t === 'circ'
        : r.af === 'ret' ? RET_FORM.has(o.t) && (!r.kon || o.kon?.f === r.kon) : o.t === 'poly' && (r.af !== 'trekant' || o.pts.length === 3));
      id = e.filter(ok).at(r.nr ?? -1)?.id;
    } else if (r.r === 'om' || r.r === 'ind') {
      const f = r.r === 'om' ? 'Circumcircle' : 'Incircle', as = r.trekant?.map((n) => this.punkt(n)?.id);
      id = e.filter((o) => o.t === 'circ' && o.kon?.f === f && (!as || as.every((x) => x && o.kon!.a.includes(x)))).at(-1)?.id;
    } else if (r.r !== 'navne') id = this.cirkel(r);
    else if (r.n.length === 1) id = this.punkt(r.n[0])?.id;
    else {
      const ids = r.n.map((n) => this.punkt(n)?.id);
      id = r.n.length === 2 ? e.find((o) => RET_FORM.has(o.t) && 'a' in o && ids.includes((o as { a: string }).a) && ids.includes((o as { b: string }).b))?.id
        : e.find((o) => o.t === 'poly' && o.pts.length === ids.length && ids.every((x) => x && o.pts.includes(x)))?.id;
    }
    const o = this.alle.find((x) => x.id === id);
    if (!id || !o) return fejl('Det kan jeg ikke finde på brættet.');
    if (!e.includes(o)) fejl('Det hører til den givne figur og kan ikke slettes.');
    this.egne = sletOp(e, id);
  }
}
const NAVN_PAA: Record<FigurSlags, string> = {
  trekant: 'en trekant', retvinklet: 'en retvinklet trekant', ligebenet: 'en ligebenet trekant', ligesidet: 'en ligesidet trekant', firkant: 'en firkant',
  cyklisk: 'en indskrivelig firkant', kvadrat: 'et kvadrat', rektangel: 'et rektangel', rombe: 'en rombe', parallelogram: 'et parallelogram', trapez: 'et trapez',
  drage: 'en drage', femkant: 'en regulær femkant', sekskant: 'en regulær sekskant',
};

// Slet et objekt og alt, der afhænger af det; skjulte hjælpepunkter, som ingen bruger mere, ryger med.
export function sletOp(egne: Op[], id: string): Op[] {
  const ud = afhaengige(egne, id), rest = egne.filter((x) => !ud.has(x.id));
  const brugt = new Set(rest.flatMap((o) => ('a' in o && 'b' in o ? [o.a, o.b] : o.t === 'circ' ? [o.c] : o.t === 'ang' ? [o.v] : o.t === 'poly' ? o.pts : [])));
  return rest.filter((x) => !(x.t === 'pt' && x.skjult && !brugt.has(x.id)));
}

export type Resultat = { egne: Op[]; fejl?: string; antal: number };
// Kør kommandoerne i rækkefølge på `egne`. Ved en fejl beholdes det, der lykkedes før den.
export function udfoerAlle(scene: Scene, egne: Op[], kmd: Kmd[]): Resultat {
  const t = new Tegner(scene, egne);
  let antal = 0;
  for (const k of kmd) {
    const foer = t.egne;
    try { t.udfoer(k); antal++; } catch (e) {
      t.egne = foer;
      if (!(e instanceof TaleFejl)) console.error(e);
      return { egne: foer, fejl: e instanceof TaleFejl ? e.message : 'Det kunne jeg ikke tegne.', antal };
    }
  }
  return { egne: t.egne, antal };
}

// Når en sætning tegnes om (et nyt ord er kommet til), beholder uændrede objekter deres id. Så bliver de stående, og kun
// det nye tegnes op.
export function bevarId(gamle: Op[], nye: Op[]): Op[] {
  const kendt = new Set(nye.map((o) => o.id));
  const fri = gamle.filter((o) => !kendt.has(o.id));
  const map = new Map<string, string>();
  const g = (id: string) => { const [a, b] = id.split('#'); return (map.get(a) ?? a) + (b === undefined ? '' : `#${b}`); };
  const aftryk = (o: Op): string => {
    const { id: _id, kon: _kon, ...r } = o;
    // En tekst er den samme, mens den vokser; et punkt er det samme, selv om det skifter navn.
    return JSON.stringify(o.t === 'txt' ? ['txt', o.x, o.y] : o.t === 'pt' ? ['pt', o.x.toFixed(6), o.y.toFixed(6), !!o.skjult] : r);
  };
  const gemt = new Map<string, string[]>();
  for (const o of fri) { const k = aftryk(o); gemt.set(k, [...(gemt.get(k) ?? []), o.id]); }
  return nye.map((o) => {
    const n = { ...o } as Op & { a?: string; b?: string; c?: string; v?: string; pts?: string[] };
    if (n.a) n.a = g(n.a); if (n.b) n.b = g(n.b); if (n.c) n.c = g(n.c); if (n.v) n.v = g(n.v); if (n.pts) n.pts = n.pts.map(g);
    if (n.kon) n.kon = { ...n.kon, a: n.kon.a.map((x) => (typeof x === 'string' ? g(x) : x)) };
    const id = gamle.some((x) => x.id === o.id) ? undefined : gemt.get(aftryk(n as Op))?.shift();
    if (id) { map.set(o.id, id); n.id = id; }
    return n as Op;
  });
}
