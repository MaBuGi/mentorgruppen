// Træk i et punkt (Shift+træk på tegnebrættet): alt, der er konstrueret ud fra punktet, regnes ud igen. Ren logik uden
// React (test/geo_flyt.test.mjs). Objekterne husker i `kon`, hvordan de er lavet (se konstr.ts), og står i den
// rækkefølge, de blev lavet i, så ét gennemløb er nok; vinklerne regnes til sidst.
// Findes noget ikke længere (fx en skæring, når linjen slipper cirklen), får det `borte`: det tegnes ikke, men kommer
// igen, når punktet trækkes tilbage.
import {
  add, afsat, cross, dist, dot, fodpunkt, hoejdepunkt, indkreds, mul, norm, omkreds, projicer, radikalakse, retning, sektorMellem,
  skaerCirkler, skaerLinjeCirkel, skaerLinjer, spejlLinje, sub, tangentPunkter,
  type Ben, type CirkelOp, type Kon, type Kurve, type LinjeOp, type Op, type PtOp, type Vec, type VinkelOp,
} from './kernel.ts';

const base = (id: string) => id.split('#')[0];
const rund = (x: number, n: number) => Math.round(x * 10 ** n) / 10 ** n;
const erLinje = (o?: Op): o is LinjeOp => o?.t === 'seg' || o?.t === 'line' || o?.t === 'ray';

// Alle objekter slået op efter id, med geometrien for punkter og kurver. null: findes ikke (eller er borte).
class Opslag {
  readonly m: Map<string, Op>;
  constructor(ops: Op[]) { this.m = new Map(ops.map((o) => [o.id, o])); }
  pos(id: string): Vec | null {
    const o = this.m.get(id);
    return o?.t === 'pt' && !o.borte ? [o.x, o.y] : null;
  }
  kurve(id: string): Kurve | null {
    const [op, side] = id.split('#');
    const o = this.m.get(op);
    if (!o || o.borte) return null;
    if (o.t === 'circ') {
      const c = this.pos(o.c);
      return c ? { type: 'cirkel', id, c, r: o.r, op: o } : null;
    }
    const [a, b] = erLinje(o) ? [o.a, o.b] : o.t === 'poly' ? [o.pts[Number(side)], o.pts[(Number(side) + 1) % o.pts.length]] : [];
    const p = a && this.pos(a), q = b && this.pos(b);
    return p && q ? { type: 'ret', id, kind: erLinje(o) ? o.t : 'seg', p, q, op: o } : null;
  }
  harKon(o: Op): o is Op & { kon: Kon } { return !!o.kon && o.kon.a.every((x) => typeof x === 'number' || this.m.has(base(x))); }
}

// Skæringerne i fast rækkefølge, uanset hvor langt stregerne går (så nr. 0 bliver ved med at være nr. 0 under trækket).
function skaeringer(a: Kurve, b: Kurve): Vec[] {
  const hel = (k: Kurve) => (k.type === 'ret' ? { ...k, kind: 'line' as const } : k);
  const x = hel(a), y = hel(b);
  if (x.type === 'ret') return y.type === 'ret' ? skaerLinjer(x, y) : skaerLinjeCirkel(x, y);
  return y.type === 'ret' ? skaerLinjeCirkel(y, x) : skaerCirkler(x, y);
}
function indenfor(k: Kurve, p: Vec): boolean {
  if (k.type === 'cirkel' || k.kind === 'line') return true;
  const d = sub(k.q, k.p), t = dot(sub(p, k.p), d) / dot(d, d);
  return t >= -1e-7 && (k.kind === 'ray' || t <= 1 + 1e-7);
}

// Ligger punktet q på kurven, fordi den er lavet sådan (og ikke bare tilfældigt)?
function paaKurven(s: Opslag, kurve: string, q: PtOp): boolean {
  const o = s.m.get(base(kurve));
  if (q.kon && /^(PointOn|Intersection|TouchPoint)$/.test(q.kon.f) && q.kon.a.slice(0, 2).includes(kurve)) return true;
  if (erLinje(o)) return o.a === q.id || o.b === q.id;
  if (o?.t === 'poly') { const i = Number(kurve.split('#')[1]); return o.pts[i] === q.id || o.pts[(i + 1) % o.pts.length] === q.id; }
  return o?.t === 'circ' && (o.kon?.f === 'Circumcircle' ? o.kon.a.includes(q.id) : o.kon?.f === 'Through' && o.kon.a[1] === q.id);
}

// Må punktet flyttes? undefined: ja; ellers teksten til eleven.
export function kanIkkeFlyttes(givne: Op[], egne: Op[], id: string): string | undefined {
  const o = egne.find((x) => x.id === id);
  if (o?.t !== 'pt') return 'Punktet hører til figuren og kan ikke flyttes.';
  if (new Opslag([...givne, ...egne]).harKon(o) && !/^(PointOn|Distance)$/.test(o.kon.f)) return 'Punktet er konstrueret ud fra andre punkter: flyt dem i stedet, så følger det med.';
  return undefined;
}

export class Flytning {
  readonly start: Op[];
  private readonly givne: Op[];
  private readonly id: string;
  // Skæringer: nr. i den faste rækkefølge, eller "den, der ikke er punktet q" (linjen gennem A skærer cirklen gennem A igen).
  private readonly valg = new Map<string, { i: number; ikke?: string }>();
  private readonly ben = new Map<string, [Ben, Ben]>();

  constructor(givne: Op[], egne: Op[], id: string, skala: number) {
    this.givne = givne; this.start = egne; this.id = id;
    const s = new Opslag([...givne, ...egne]), tol = skala * 1e-5;
    const foer: PtOp[] = givne.filter((o): o is PtOp => o.t === 'pt');
    for (const o of egne) {
      if (o.t === 'pt') {
        if (o.kon?.f === 'Intersection' && s.harKon(o)) this.valg.set(o.id, this.find(s, o, foer, tol));
        foer.push(o);
      } else if (o.t === 'ang') this.ben.set(o.id, this.findBen(s, o, tol));
    }
  }

  private find(s: Opslag, o: PtOp & { kon: Kon }, foer: PtOp[], tol: number): { i: number; ikke?: string } {
    const [a, b] = o.kon.a as string[];
    const k1 = s.kurve(a), k2 = s.kurve(b);
    const ps = k1 && k2 && !o.borte ? skaeringer(k1, k2) : [];
    if (ps.length < 2) return { i: o.kon.i ?? 0 };
    const p: Vec = [o.x, o.y], i = dist(p, ps[0]) <= dist(p, ps[1]) ? 0 : 1;
    const samme = (q: PtOp) => q.kon?.f === 'Intersection' && q.kon.a.includes(a) && q.kon.a.includes(b);
    const ikke = foer.find((q) => !q.borte && !samme(q) && dist([q.x, q.y], ps[1 - i]) < tol && paaKurven(s, a, q) && paaKurven(s, b, q))?.id;
    return { i, ikke };
  }

  // Hvad vinklens ben følger: en streg gennem toppunktet, ellers et punkt på benet, ellers en fast retning.
  private findBen(s: Opslag, o: VinkelOp, tol: number): [Ben, Ben] {
    const findes = (b: Ben) => ('k' in b ? s.m.has(base(b.k)) : 'p' in b ? s.m.has(b.p) : true);
    if (o.ben && (o.borte || o.ben.every(findes))) return o.ben;
    const v = s.pos(o.v);
    if (!v) return [{ a: o.a1 }, { a: o.a2 }];
    const ben = (a: number): Ben => {
      const u: Vec = [Math.cos(a), Math.sin(a)];
      let bedst: Ben | null = null;
      for (const x of s.m.values()) {
        const ids = erLinje(x) ? [x.id] : x.t === 'poly' ? x.pts.map((_, i) => `${x.id}#${i}`) : [];
        for (const id of ids) {
          const k = s.kurve(id);
          if (k?.type !== 'ret' || dist(k.p, k.q) < tol) continue;
          const r = retning(k), t = dot(sub(v, k.p), r), L = dist(k.p, k.q);
          if (Math.abs(cross(r, u)) > 1e-5 || Math.abs(cross(sub(v, k.p), r)) > tol) continue;
          const frem = dot(r, u) > 0; // går stregen faktisk ud i den retning fra v?
          if (frem ? k.kind === 'seg' && t > L - tol : k.kind !== 'line' && t < tol) continue;
          const fraV = (erLinje(x) && (x.a === o.v || x.b === o.v)) || (x.t === 'poly' && x.pts.includes(o.v));
          if (!bedst || fraV) bedst = { k: id, s: frem ? 1 : -1 };
          if (fraV) return bedst;
        }
      }
      if (bedst) return bedst;
      for (const x of s.m.values()) {
        if (x.t !== 'pt' || x.skjult || x.borte || x.id === o.v) continue;
        const w = sub([x.x, x.y], v);
        if (dot(w, u) > tol && Math.abs(cross(w, u)) < tol) return { p: x.id };
      }
      return { a };
    };
    return [ben(o.a1), ben(o.a2)];
  }

  // Elevens objekter, når punktet trækkes til p (et punkt på en kurve bliver på kurven).
  til(p: Vec): Op[] {
    const s = new Opslag([...this.givne, ...this.start]);
    const gl = new Map(this.start.map((o) => [o.id, o]));
    const glPos = (id: string): Vec | null => { const o = gl.get(id) ?? s.m.get(id); return o?.t === 'pt' ? [o.x, o.y] : null; };
    const saet = (id: string, q: Vec) => { const o = s.m.get(id); if (o?.t === 'pt' && o.skjult && !o.kon) s.m.set(id, { ...o, x: q[0], y: q[1], borte: undefined }); };
    for (const o of this.start) {
      if (o.t === 'pt') s.m.set(o.id, this.punkt(s, o, p));
      else if (erLinje(o)) {
        // Et skjult hjælpepunkt følger med det andet endepunkt (retningen er den samme, til konstruktionen siger andet).
        const a0 = glPos(o.a), b0 = glPos(o.b), a1 = s.pos(o.a);
        if (a0 && b0 && a1) saet(o.b, add(a1, sub(b0, a0)));
        const d = this.linje(s, o);
        if (d && a0 && b0) { if (d.p) saet(o.a, d.p); const a = s.pos(o.a); if (a) saet(o.b, add(a, mul(d.d, dist(a0, b0)))); }
        const a = s.pos(o.a), b = s.pos(o.b);
        s.m.set(o.id, { ...o, borte: d === null || !a || !b || dist(a, b) < 1e-9 || undefined });
      } else if (o.t === 'circ') {
        const c = this.cirkel(s, o);
        if (c?.c) saet(o.c, c.c);
        s.m.set(o.id, c && s.pos(o.c) && c.r > 1e-9 ? { ...o, r: c.r, borte: undefined } : { ...o, borte: true });
      }
    }
    for (const o of this.start) if (o.t === 'ang') s.m.set(o.id, this.vinkel(s, o));
    return this.start.map((o) => s.m.get(o.id)!);
  }

  private punkt(s: Opslag, o: PtOp, mus: Vec): PtOp {
    const ved = (q: Vec | null | undefined, kon = o.kon): PtOp => (q && q.every(Number.isFinite) ? { ...o, x: q[0], y: q[1], kon, borte: undefined } : { ...o, borte: true });
    const k = s.harKon(o) ? o.kon : null;
    if (!k) return o.id === this.id ? { ...o, x: mus[0], y: mus[1], kon: undefined } : o;
    const a = k.a as string[];
    const P = () => { const ps = a.slice(0, 3).map((id) => s.pos(id)); return ps.every(Boolean) ? (ps as [Vec, Vec, Vec]) : null; };
    switch (k.f) {
      case 'Midpoint': { const x = s.pos(a[0]), y = s.pos(a[1]); return ved(x && y && mul(add(x, y), 0.5)); }
      case 'Centroid': { const t = P(); return ved(t && mul(add(add(t[0], t[1]), t[2]), 1 / 3)); }
      case 'Orthocenter': { const t = P(); return ved(t && hoejdepunkt(...t)); }
      case 'Incenter': { const t = P(); return ved(t && indkreds(...t)?.c); }
      case 'Circumcenter': { const t = P(); return ved(t && omkreds(...t)?.c); }
      case 'Foot': { const t = P(); return ved(t && dist(t[1], t[2]) > 1e-9 ? fodpunkt(...t) : null); }
      case 'Reflect': { const x = s.pos(a[0]), l = s.kurve(a[1]); return ved(x && l?.type === 'ret' ? spejlLinje(x, l.p, l.q) : null); }
      case 'Homothety': { const z = s.pos(a[0]), x = s.pos(a[2]); return ved(z && x && add(z, mul(sub(x, z), k.a[1] as number))); }
      case 'TouchPoint': {
        const c = s.kurve(a[0]), x = s.pos(a[1]);
        const ts = c?.type === 'cirkel' && x ? tangentPunkter(c.c, c.r, x) : [];
        return ved(ts[k.a[2] as number] ?? ts[0]);
      }
      case 'Distance': { // i en fast afstand fra a[0]: musen drejer punktet rundt om det
        const x = s.pos(a[0]), L = k.a[1] as number;
        let t = k.a[2] as number;
        if (x && o.id === this.id && dist(mus, x) > 1e-9) t = rund((Math.atan2(mus[1] - x[1], mus[0] - x[0]) * 180) / Math.PI, 6);
        return ved(x && afsat(x, L, t), { ...k, a: [k.a[0], L, t] });
      }
      case 'PointOn': {
        const c = s.kurve(a[0]);
        if (!c) return ved(null);
        let t = k.a[1] as number;
        if (o.id === this.id) { // musen trækker punktet langs kurven
          const q = projicer(c, mus).q;
          t = c.type === 'cirkel' ? rund((Math.atan2(q[1] - c.c[1], q[0] - c.c[0]) * 180) / Math.PI, 6)
            : rund(dot(sub(q, c.p), sub(c.q, c.p)) / dot(sub(c.q, c.p), sub(c.q, c.p)), 6);
        }
        const v = (t * Math.PI) / 180;
        return ved(c.type === 'cirkel' ? add(c.c, [c.r * Math.cos(v), c.r * Math.sin(v)]) : add(c.p, mul(sub(c.q, c.p), t)), { ...k, a: [k.a[0], t] });
      }
      case 'Intersection': {
        const k1 = s.kurve(a[0]), k2 = s.kurve(a[1]), valg = this.valg.get(o.id)!;
        const ps = k1 && k2 ? skaeringer(k1, k2) : [];
        const q = valg.ikke ? s.pos(valg.ikke) : null;
        const x = ps.length < 2 ? ps[0] : q ? (dist(ps[0], q) > dist(ps[1], q) ? ps[0] : ps[1]) : ps[valg.i];
        if (!x || !indenfor(k1!, x) || !indenfor(k2!, x)) return { ...o, borte: true, kon: { ...k, i: valg.i } };
        return ved(x, { ...k, near: [rund(x[0], 4), rund(x[1], 4)], i: ps.length < 2 ? valg.i : ps.indexOf(x) });
      }
    }
    return o;
  }

  // Retningen (og evt. et punkt) for en konstrueret linje. undefined: ingen konstruktion; null: findes ikke lige nu.
  private linje(s: Opslag, o: LinjeOp): { p?: Vec; d: Vec } | null | undefined {
    if (!s.harKon(o)) return undefined;
    const a = o.kon.a as string[];
    const enhed = (v: Vec): Vec | null => { const l = Math.hypot(...v); return l < 1e-9 ? null : mul(v, 1 / l); };
    switch (o.kon.f) {
      case 'Parallel': case 'Perpendicular': {
        const k = s.kurve(a[0]);
        if (k?.type !== 'ret' || dist(k.p, k.q) < 1e-9) return null;
        const d = retning(k);
        return { d: o.kon.f === 'Parallel' ? d : [-d[1], d[0]] };
      }
      case 'PerpBisector': {
        const x = s.pos(a[0]), y = s.pos(a[1]), u = x && y && enhed(sub(y, x));
        return u ? { p: mul(add(x!, y!), 0.5), d: [-u[1], u[0]] } : null;
      }
      case 'Bisector': {
        const x = s.pos(a[0]), v = s.pos(a[1]), y = s.pos(a[2]);
        const e = x && v && enhed(sub(x, v)), f = y && v && enhed(sub(y, v)), d = e && f && enhed(add(e, f));
        return d ? { d } : null;
      }
      case 'Tangent': {
        const k = s.kurve(a[0]), x = s.pos(a[1]), v = k?.type === 'cirkel' && x ? enhed(sub(x, k.c)) : null;
        return v ? { d: [-v[1], v[0]] } : null;
      }
      case 'RadicalAxis': {
        const k = s.kurve(a[0]), l = s.kurve(a[1]);
        return k?.type === 'cirkel' && l?.type === 'cirkel' ? radikalakse(k.c, k.r, l.c, l.r) : null;
      }
    }
    return undefined;
  }

  private cirkel(s: Opslag, o: CirkelOp): { c?: Vec; r: number } | null {
    if (!s.harKon(o)) return { r: o.r };
    const a = o.kon.a as string[];
    switch (o.kon.f) {
      case 'Circumcircle': case 'Incircle': {
        const ps = a.slice(0, 3).map((id) => s.pos(id));
        return ps.every(Boolean) ? (o.kon.f === 'Incircle' ? indkreds : omkreds)(ps[0]!, ps[1]!, ps[2]!) : null;
      }
      case 'Through': { const c = s.pos(a[0]), p = s.pos(a[1]); return c && p ? { r: dist(c, p) } : null; }
      case 'Homothety': {
        const z = s.pos(a[0]), k = s.kurve(a[2]), f = o.kon.a[1] as number;
        return z && k?.type === 'cirkel' ? { c: add(z, mul(sub(k.c, z), f)), r: Math.abs(f) * k.r } : null;
      }
    }
    return { r: o.r };
  }

  private vinkel(s: Opslag, o: VinkelOp): VinkelOp {
    const ben = this.ben.get(o.id)!, v = s.pos(o.v);
    const ret = (b: Ben): number | null => {
      if ('a' in b) return b.a;
      if ('p' in b) { const p = s.pos(b.p); return p && v && dist(p, v) > 1e-9 ? Math.atan2(p[1] - v[1], p[0] - v[0]) : null; }
      const k = s.kurve(b.k);
      if (k?.type !== 'ret' || dist(k.p, k.q) < 1e-9) return null;
      const d = retning(k);
      return Math.atan2(b.s * d[1], b.s * d[0]);
    };
    const a1 = ret(ben[0]), a2 = ret(ben[1]);
    // Uændret: behold tallene, som de er.
    if (v && a1 !== null && a2 !== null && Math.abs(norm(a1 - o.a1 + 1) - 1) < 1e-12 && Math.abs(norm(a2 - o.a2 + 1) - 1) < 1e-12) return { ...o, borte: undefined };
    const sek = v && a1 !== null && a2 !== null ? sektorMellem(a1, a2) : null;
    return sek ? { ...o, a1: sek.a1, a2: sek.a2, ben, borte: undefined } : { ...o, ben, borte: true };
  }
}

// Det, der skal tegnes (og kan rammes, eksporteres osv.).
export const fremme = (ops: Op[]) => (ops.some((o) => o.borte) ? ops.filter((o) => !o.borte) : ops);

// Gitteret: er p meget tæt på et gitterpunkt (hele koordinater), så gitterpunktet.
export function paaGitter(p: Vec, tol: number): Vec | null {
  const g: Vec = [Math.round(p[0]) + 0, Math.round(p[1]) + 0];
  return dist(g, p) <= tol ? g : null;
}
