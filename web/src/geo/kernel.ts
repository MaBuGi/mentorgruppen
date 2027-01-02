// Geometri-kernen bag de interaktive figurer (GeoFigur.tsx): ren matematik, ingen React, så den kan testes direkte
// med node (test/geo.test.mjs).
//
// En figur er en liste af objekter (ops) i matematiske koordinater (y opad). Figurerne står stille (man trækker ikke i
// punkterne), så et punkt er blot dets koordinater; linjer, cirkler og vinkler henviser til punkterne via id. Forfatteren
// skriver figuren i Python (tools/geo/mgeo.py, manim-agtigt), som regner konstruktionerne ud og gemmer resultatet
// her. Elevens egne objekter (egen: true) gemmes på samme form i localStorage.

export type Farve = 'ink' | 'blaa' | 'roed' | 'gul' | 'groen' | 'lilla' | 'orange' | 'graa';
// Retning for et punkts navn (som manims UP, UR, …); udeladt = placeres automatisk væk fra stregerne.
export type Ret = 'U' | 'D' | 'L' | 'R' | 'UL' | 'UR' | 'DL' | 'DR';
// kon: hvordan objektet er konstrueret (som mgeo-kald, args = id'er eller tal), så tegningen kan eksporteres til
// Python (mgeo.ts → tools/geo/mgeo.py → manim) som en konstruktion og ikke bare som koordinater.
// i: hvilken af to skæringer (flyt.ts). borte: findes ikke lige nu, fordi et punkt er flyttet (flyt.ts); tegnes ikke.
export type Kon = { f: string; a: (string | number)[]; near?: Vec; i?: number };
type Base = { id: string; farve?: Farve; stiplet?: boolean; egen?: boolean; kon?: Kon; borte?: boolean };
export type PtOp = Base & { t: 'pt'; x: number; y: number; navn?: string; ret?: Ret; skjult?: boolean };
export type LinjeOp = Base & { t: 'seg' | 'line' | 'ray'; a: string; b: string };
export type CirkelOp = Base & { t: 'circ'; c: string; r: number };
export type PolyOp = Base & { t: 'poly'; pts: string[]; fyld?: boolean };
// En vinkel: fra retning a1 mod uret til a2 (radianer, 0 < a2 - a1 < π), med toppunkt i punktet v.
// ben: det, vinklens ben følger, når et punkt flyttes (flyt.ts): en streg (frem eller tilbage), et punkt eller en fast retning.
export type Ben = { k: string; s: 1 | -1 } | { p: string } | { a: number };
export type VinkelOp = Base & { t: 'ang'; v: string; a1: number; a2: number; navn?: string; buer?: number; ben?: [Ben, Ben] };
export type Op = PtOp | LinjeOp | CirkelOp | PolyOp | VinkelOp;
// maal: true = vinklernes størrelse vises fra start; 'knap' = eleven kan slå "Vis mål" til; udeladt = aldrig (i en
// vinkeljagt ville målene afsløre svaret). gitter: tern i baggrunden.
export type Scene = { v: 1; view: [number, number, number, number]; ops: Op[]; maal?: boolean | 'knap'; gitter?: boolean };

export type Vec = [number, number];
// En ret streg, som den er tegnet: p→q, og hvor langt den går (seg: kun mellem p og q; ray: fra p; line: hele vejen).
export type Ret_ = { id: string; kind: 'seg' | 'ray' | 'line'; p: Vec; q: Vec; op: Op };
export type Cirkel = { id: string; c: Vec; r: number; op: CirkelOp };
export type Kurve = ({ type: 'ret' } & Ret_) | ({ type: 'cirkel' } & Cirkel);

const TAU = Math.PI * 2;
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]];
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1]];
export const mul = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1];
export const cross = (a: Vec, b: Vec) => a[0] * b[1] - a[1] * b[0];
export const len = (a: Vec) => Math.hypot(a[0], a[1]);
export const dist = (a: Vec, b: Vec) => len(sub(a, b));
// Punktet i afstanden r fra a i retningen v (grader).
export const afsat = (a: Vec, r: number, v: number): Vec => [a[0] + r * Math.cos((v * Math.PI) / 180), a[1] + r * Math.sin((v * Math.PI) / 180)];
export const norm = (a: number) => ((a % TAU) + TAU) % TAU; // vinkel i [0, 2π)

// Figurens indhold, slået op efter id. Polygoner giver en ret streg pr. side (id "<poly>#<i>").
export class Fig {
  readonly ops: Op[];
  readonly byId = new Map<string, Op>();
  readonly punkter: PtOp[] = [];
  readonly rette: Ret_[] = [];
  readonly cirkler: Cirkel[] = [];
  readonly vinkler: VinkelOp[] = [];
  readonly skala: number; // figurens størrelse (diagonalen af view), til tolerancer
  readonly scene: Scene;

  constructor(scene: Scene, ops: Op[]) {
    this.scene = scene;
    this.ops = ops;
    const [x0, y0, x1, y1] = scene.view;
    this.skala = Math.hypot(x1 - x0, y1 - y0) || 1;
    for (const o of ops) this.byId.set(o.id, o);
    for (const o of ops) {
      if (o.t === 'pt') this.punkter.push(o);
      else if (o.t === 'seg' || o.t === 'line' || o.t === 'ray') {
        const p = this.pos(o.a), q = this.pos(o.b);
        if (p && q && dist(p, q) > 1e-9) this.rette.push({ id: o.id, kind: o.t, p, q, op: o });
      } else if (o.t === 'circ') {
        const c = this.pos(o.c);
        if (c && o.r > 0) this.cirkler.push({ id: o.id, c, r: o.r, op: o });
      } else if (o.t === 'poly') {
        const ps = o.pts.map((id) => this.pos(id));
        if (ps.every(Boolean)) ps.forEach((p, i) => {
          const q = ps[(i + 1) % ps.length]!;
          if (dist(p!, q) > 1e-9) this.rette.push({ id: `${o.id}#${i}`, kind: 'seg', p: p!, q, op: o });
        });
      } else if (o.t === 'ang') this.vinkler.push(o);
    }
  }

  pos(id: string): Vec | null {
    const o = this.byId.get(id);
    return o && o.t === 'pt' ? [o.x, o.y] : null;
  }

  get kurver(): Kurve[] {
    return [...this.rette.map((r) => ({ type: 'ret' as const, ...r })), ...this.cirkler.map((c) => ({ type: 'cirkel' as const, ...c }))];
  }

  eps() { return this.skala * 1e-6; }

  // Det synlige punkt, der ligger (næsten) i p.
  punktVed(p: Vec, tol = this.skala * 1e-4): PtOp | null {
    let best: PtOp | null = null, bd = tol;
    for (const o of this.punkter) {
      if (o.skjult) continue;
      const d = dist([o.x, o.y], p);
      if (d <= bd) { best = o; bd = d; }
    }
    return best;
  }
}

// ---------------------------------------------------------------- Skæringer

// Parameter t langs p→q er tilladt for en streg af denne slags?
function inden(kind: Ret_['kind'], t: number, eps: number) {
  if (kind === 'line') return true;
  if (kind === 'ray') return t >= -eps;
  return t >= -eps && t <= 1 + eps;
}

export function skaerLinjer(a: Ret_, b: Ret_, eps = 1e-9): Vec[] {
  const d1 = sub(a.q, a.p), d2 = sub(b.q, b.p);
  const den = cross(d1, d2);
  if (Math.abs(den) < 1e-12 * len(d1) * len(d2)) return []; // parallelle
  const w = sub(b.p, a.p);
  const t = cross(w, d2) / den, u = cross(w, d1) / den;
  if (!inden(a.kind, t, eps) || !inden(b.kind, u, eps)) return [];
  return [add(a.p, mul(d1, t))];
}

export function skaerLinjeCirkel(a: Ret_, c: Cirkel, eps = 1e-9): Vec[] {
  const d = sub(a.q, a.p), f = sub(a.p, c.c);
  const A = dot(d, d), B = 2 * dot(f, d), C = dot(f, f) - c.r * c.r;
  let D = B * B - 4 * A * C;
  const tangent = Math.abs(D) < 1e-9 * B * B + 1e-12 * A * c.r * c.r;
  if (D < 0 && !tangent) return [];
  D = Math.max(0, D);
  const ts = tangent ? [-B / (2 * A)] : [(-B - Math.sqrt(D)) / (2 * A), (-B + Math.sqrt(D)) / (2 * A)];
  return ts.filter((t) => inden(a.kind, t, eps)).map((t) => add(a.p, mul(d, t)));
}

export function skaerCirkler(a: Cirkel, b: Cirkel): Vec[] {
  const d = dist(a.c, b.c);
  if (d < 1e-12) return [];
  const sum = a.r + b.r, diff = Math.abs(a.r - b.r), tol = 1e-9 * (a.r + b.r);
  if (d > sum + tol || d < diff - tol) return [];
  const x = (d * d + a.r * a.r - b.r * b.r) / (2 * d);
  const h2 = a.r * a.r - x * x;
  const u = mul(sub(b.c, a.c), 1 / d);
  const m = add(a.c, mul(u, x));
  if (h2 <= tol * a.r) return [m]; // tangent
  const h = Math.sqrt(h2), n: Vec = [-u[1], u[0]];
  return [add(m, mul(n, h)), sub(m, mul(n, h))];
}

export function skaer(a: Kurve, b: Kurve): Vec[] {
  if (a.type === 'ret' && b.type === 'ret') return skaerLinjer(a, b);
  if (a.type === 'ret' && b.type === 'cirkel') return skaerLinjeCirkel(a, b);
  if (a.type === 'cirkel' && b.type === 'ret') return skaerLinjeCirkel(b, a);
  return skaerCirkler(a as Cirkel, b as Cirkel);
}

// Skæringspunkter mellem to synlige kurver, som ikke allerede er et punkt: "spøgelser", der kan gøres til punkter.
// Kun inden for view (med lidt luft).
export type Spoegelse = { p: Vec; a: string; b: string };
export function spoegelser(fig: Fig): Spoegelse[] {
  const ks = fig.kurver, out: Spoegelse[] = [];
  const [x0, y0, x1, y1] = fig.scene.view, m = 0.02 * fig.skala;
  const tol = fig.skala * 1e-4;
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
    if (ks[i].type === 'ret' && ks[j].type === 'ret' && ks[i].op === ks[j].op) continue; // to sider i samme polygon mødes i et hjørne, der allerede er et punkt
    for (const p of skaer(ks[i], ks[j])) {
      if (p[0] < x0 - m || p[0] > x1 + m || p[1] < y0 - m || p[1] > y1 + m) continue;
      if (fig.punktVed(p, tol)) continue;
      if (out.some((s) => dist(s.p, p) < tol)) continue;
      out.push({ p, a: ks[i].id, b: ks[j].id });
    }
  }
  return out;
}

// ---------------------------------------------------------------- Afstande og projektioner

// Det nærmeste punkt på kurven, og afstanden dertil.
export function projicer(k: Kurve, p: Vec): { q: Vec; d: number } {
  if (k.type === 'cirkel') {
    const v = sub(p, k.c), l = len(v);
    const q = l < 1e-12 ? add(k.c, [k.r, 0]) : add(k.c, mul(v, k.r / l));
    return { q, d: dist(p, q) };
  }
  const d = sub(k.q, k.p);
  let t = dot(sub(p, k.p), d) / dot(d, d);
  if (k.kind !== 'line') t = Math.max(0, t);
  if (k.kind === 'seg') t = Math.min(1, t);
  const q = add(k.p, mul(d, t));
  return { q, d: dist(p, q) };
}

// ---------------------------------------------------------------- Vinkler

// Retningerne (radianer) ud fra toppunktet v langs de rette streger, der går gennem v. En streg, der går igennem v,
// giver to retninger; en streg, der ender i v, giver én.
export function straaler(fig: Fig, v: Vec): number[] {
  const tol = fig.skala * 1e-5, dirs: number[] = [];
  for (const r of fig.rette) {
    const d = sub(r.q, r.p), L = len(d);
    const t = dot(sub(v, r.p), d) / (L * L);
    const naer = add(r.p, mul(d, t));
    if (dist(naer, v) > tol) continue;
    const e = tol / L; // t-tolerance
    if (!inden(r.kind, t, e)) continue;
    const fwd = Math.atan2(d[1], d[0]), back = norm(fwd + Math.PI);
    const kanFrem = r.kind === 'seg' ? t < 1 - e : true;
    const kanTilbage = r.kind === 'line' ? true : t > e;
    if (kanFrem) dirs.push(norm(fwd));
    if (kanTilbage) dirs.push(back);
  }
  // Fjern dubletter (to streger i samme retning).
  dirs.sort((a, b) => a - b);
  return dirs.filter((a, i) => i === 0 || a - dirs[i - 1] > 1e-6).filter((a, i, all) => !(i === all.length - 1 && all.length > 1 && all[0] + TAU - a < 1e-6));
}

// De vinkler, der kan markeres i v: sektorerne mellem to nabo-stråler, når de er mindre end 180°.
export type Sektor = { a1: number; a2: number };
export function sektorer(fig: Fig, v: Vec): Sektor[] {
  const d = straaler(fig, v);
  if (d.length < 2) return [];
  const out: Sektor[] = [];
  for (let i = 0; i < d.length; i++) {
    const a1 = d[i], a2 = i + 1 < d.length ? d[i + 1] : d[0] + TAU;
    const w = a2 - a1;
    if (w > 1e-4 && w < Math.PI - 1e-4) out.push({ a1, a2: a1 + w });
  }
  return out;
}

export const vinkelGrader = (a1: number, a2: number) => ((a2 - a1) * 180) / Math.PI;
export const erRet = (a1: number, a2: number) => Math.abs(vinkelGrader(a1, a2) - 90) < 0.5;

// Ligger retningen a i sektoren a1→a2 (mod uret)?
export function iSektor(a: number, a1: number, a2: number) {
  return norm(a - a1) <= a2 - a1 + 1e-9;
}

// "∠BAC": toppunktets navn i midten, og på hver stråle det nærmeste navngivne punkt.
export function vinkelNavn(fig: Fig, v: Vec, a1: number, a2: number): string {
  const top = fig.punktVed(v)?.navn;
  const paa = (a: number) => {
    const u: Vec = [Math.cos(a), Math.sin(a)];
    let best: string | undefined, bd = Infinity;
    for (const o of fig.punkter) {
      if (!o.navn || o.skjult) continue;
      const w = sub([o.x, o.y], v), t = dot(w, u);
      if (t <= fig.skala * 1e-5) continue;
      if (Math.abs(cross(u, w)) > fig.skala * 1e-5) continue;
      if (t < bd) { bd = t; best = o.navn; }
    }
    return best;
  };
  const a = paa(a1), b = paa(a2);
  return top && a && b ? `∠${a}${top}${b}` : top ? `Vinkel ved ${top}` : 'Vinkel';
}

// ---------------------------------------------------------------- Navne på punkter

// Retning (radianer) for et punkts navn: den retning, der ligger længst fra alle streger og cirkler ud fra punktet,
// med et lille skub væk fra figurens midte, så navnene står uden for figuren.
const RET: Record<Ret, number> = { R: 0, UR: 45, U: 90, UL: 135, L: 180, DL: 225, D: 270, DR: 315 };
export function navneRetning(fig: Fig, o: PtOp): number {
  if (o.ret) return (RET[o.ret] * Math.PI) / 180;
  const v: Vec = [o.x, o.y];
  const optaget = [...straaler(fig, v)];
  for (const c of fig.cirkler) {
    const w = sub(v, c.c);
    if (Math.abs(len(w) - c.r) < fig.skala * 1e-5) { // punktet ligger på cirklen: tangent-retningerne er optaget
      const a = Math.atan2(w[1], w[0]);
      optaget.push(norm(a + Math.PI / 2), norm(a - Math.PI / 2));
      optaget.push(norm(a + Math.PI)); // og indad mod centrum
    }
  }
  const [x0, y0, x1, y1] = fig.scene.view;
  const midt: Vec = [(x0 + x1) / 2, (y0 + y1) / 2];
  const ud = Math.atan2(v[1] - midt[1], v[0] - midt[0]);
  let best = ud, bs = -Infinity;
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU;
    const fri = optaget.length ? Math.min(...optaget.map((b) => Math.abs(norm(a - b + Math.PI) - Math.PI))) : Math.PI;
    const score = Math.min(fri, 2.2) + 0.2 * Math.cos(a - ud);
    if (score > bs) { bs = score; best = a; }
  }
  return best;
}

// ---------------------------------------------------------------- Hvad er under musen?

export type Maal =
  | { k: 'punkt'; id: string; p: Vec }
  | { k: 'spoegelse'; p: Vec; a: string; b: string } // a, b: de to kurver, der skærer hinanden
  | { k: 'kurve'; id: string; op: string; q: Vec } // id = kurvens id (polygonside: "<poly>#<i>"), op = objektets id
  | { k: 'vinkel'; v: Vec; a1: number; a2: number; id?: string };

// p og tolerancerne er i figurens enheder (pixels / skala). Punkter går forud for streger, og streger for vinkler,
// så man altid kan ramme en streg tæt på et hjørne.
export function find(fig: Fig, gh: Spoegelse[], p: Vec, tol: { punkt: number; kurve: number; vinkelMin: number; vinkelMax: number }): Maal | null {
  let best: Maal | null = null, bd = tol.punkt;
  for (const o of fig.punkter) {
    if (o.skjult) continue;
    const d = dist([o.x, o.y], p);
    if (d < bd) { bd = d; best = { k: 'punkt', id: o.id, p: [o.x, o.y] }; }
  }
  for (const s of gh) {
    const d = dist(s.p, p);
    if (d < bd) { bd = d; best = { k: 'spoegelse', p: s.p, a: s.a, b: s.b }; }
  }
  if (best) return best;

  bd = tol.kurve;
  for (const k of fig.kurver) {
    const { q, d } = projicer(k, p);
    if (d < bd) { bd = d; best = { k: 'kurve', id: k.id, op: k.op.id, q }; }
  }
  if (best) return best;

  // Vinkler: musen i en sektor tæt på et toppunkt (et punkt eller et spøgelse). Den nærmeste top vinder.
  const toppe: Vec[] = [...fig.punkter.filter((o) => !o.skjult).map((o): Vec => [o.x, o.y]), ...gh.map((s) => s.p)];
  let bv = Infinity;
  for (const v of toppe) {
    const d = dist(v, p);
    if (d < tol.vinkelMin || d > tol.vinkelMax || d >= bv) continue;
    const a = Math.atan2(p[1] - v[1], p[0] - v[0]);
    const s = sektorer(fig, v).find((s) => iSektor(a, s.a1, s.a2));
    if (!s) continue;
    bv = d;
    const id = fig.vinkler.find((o) => {
      const w = fig.pos(o.v);
      return w && dist(w, v) < fig.skala * 1e-5 && Math.abs(norm(o.a1 - s.a1 + Math.PI) - Math.PI) < 1e-4
        && Math.abs((o.a2 - o.a1) - (s.a2 - s.a1)) < 1e-4;
    })?.id;
    best = { k: 'vinkel', v, a1: s.a1, a2: s.a2, id };
  }
  return best;
}

// ---------------------------------------------------------------- Elevens objekter

// Næste ledige navn til et nyt punkt: P, Q, R, … (de navne, opgaverne sjældent bruger), derefter resten.
// På tegnebrættet (fra = 'A') begynder navnene forfra: A, B, C, …
export function naesteNavn(ops: Op[], fra: 'P' | 'A' = 'P'): string {
  const brugt = new Set(ops.flatMap((o) => (o.t === 'pt' && o.navn ? [o.navn] : [])));
  for (const c of fra === 'A' ? 'ABCDEFGHJKLMNOPQRSTUVWXYZ' : 'PQRSTUVWXYZKLMNEFGHJ') if (!brugt.has(c)) return c;
  for (let i = 1; ; i++) if (!brugt.has(`P${i}`)) return `P${i}`;
}

// Objekterne, der afhænger af id (rekursivt), inkl. id selv: slettes man et punkt, forsvinder dets streger også.
export function afhaengige(ops: Op[], id: string): Set<string> {
  const ud = new Set([id]);
  let mere = true;
  while (mere) {
    mere = false;
    for (const o of ops) {
      if (ud.has(o.id)) continue;
      const refs = o.t === 'seg' || o.t === 'line' || o.t === 'ray' ? [o.a, o.b] : o.t === 'circ' ? [o.c] : o.t === 'poly' ? o.pts : o.t === 'ang' ? [o.v] : [];
      if (refs.some((r) => ud.has(r))) { ud.add(o.id); mere = true; }
    }
  }
  return ud;
}

// Gemt i localStorage: { v: 1, egne: Op[] }. Ukendte eller ødelagte data ignoreres.
export function laesEgne(raw: string | null): Op[] {
  if (!raw) return [];
  try {
    const d = JSON.parse(raw);
    if (d?.v !== 1 || !Array.isArray(d.egne)) return [];
    return d.egne.filter((o: Op) => o && typeof o.id === 'string' && ['pt', 'seg', 'line', 'ray', 'circ', 'ang'].includes(o.t))
      .map((o: Op) => ({ ...o, egen: true }));
  } catch { return []; }
}
export const gemEgne = (egne: Op[]) => JSON.stringify({ v: 1, egne });

// "geo:{…}" i r2_problems.figure → Scene (eller null, hvis det ikke er en geo-figur).
export function laesScene(figure: string | null | undefined): Scene | null {
  if (!figure?.startsWith('geo:')) return null;
  try {
    const s = JSON.parse(figure.slice(4));
    return s?.v === 1 && Array.isArray(s.ops) && Array.isArray(s.view) ? s : null;
  } catch { return null; }
}

// Den del af en streg, der skal tegnes inden for rektanglet [x0,y0,x1,y1] (halvlinjer og hele linjer klippes).
export function klip(r: Pick<Ret_, 'kind' | 'p' | 'q'>, [x0, y0, x1, y1]: [number, number, number, number]): [Vec, Vec] | null {
  if (r.kind === 'seg') return [r.p, r.q];
  const d = sub(r.q, r.p);
  let lo = r.kind === 'ray' ? 0 : -Infinity, hi = Infinity;
  for (const [pk, dk, a, b] of [[r.p[0], d[0], x0, x1], [r.p[1], d[1], y0, y1]] as const) {
    if (Math.abs(dk) < 1e-12) { if (pk < a || pk > b) return null; continue; }
    let t1 = (a - pk) / dk, t2 = (b - pk) / dk;
    if (t1 > t2) [t1, t2] = [t2, t1];
    lo = Math.max(lo, t1); hi = Math.min(hi, t2);
  }
  if (lo > hi) return null;
  return [add(r.p, mul(d, lo)), add(r.p, mul(d, hi))];
}

// Går der allerede en streg ud fra v i retningen a?
export function harStraale(fig: Fig, v: Vec, a: number) {
  return straaler(fig, v).some((b) => Math.abs(norm(a - b + Math.PI) - Math.PI) < 1e-6);
}

// Vinklen fra retning a til retning b som en sektor under 180° (byttes om, hvis det er den anden vej rundt).
export function sektorMellem(a: number, b: number): Sektor | null {
  const w = norm(b - a);
  if (w < 1e-6 || Math.abs(w - Math.PI) < 1e-6) return null;
  return w < Math.PI ? { a1: norm(a), a2: norm(a) + w } : { a1: norm(b), a2: norm(b) + (TAU - w) };
}

// ---------------------------------------------------------------- Konstruktioner (Tegnebrættets taster P/N/O/F)

// Den omskrevne cirkel gennem a, b og c: centrum og radius. null, hvis punkterne (næsten) ligger på en linje.
export function omkreds(a: Vec, b: Vec, c: Vec): { c: Vec; r: number } | null {
  const ab = sub(b, a), ac = sub(c, a);
  const d = 2 * cross(ab, ac);
  const L = Math.max(len(ab), len(ac), dist(b, c));
  if (L < 1e-12 || Math.abs(d) < 1e-6 * L * L) return null;
  const b2 = dot(ab, ab), c2 = dot(ac, ac);
  const o = add(a, [(ac[1] * b2 - ab[1] * c2) / d, (ab[0] * c2 - ac[0] * b2) / d]);
  return { c: o, r: dist(o, a) };
}

// Enhedsvektoren langs en ret streg (også en polygonside).
export function retning(k: Pick<Ret_, 'p' | 'q'>): Vec {
  const d = sub(k.q, k.p), l = len(d);
  return l < 1e-12 ? [1, 0] : mul(d, 1 / l);
}

// Indeksene for ps sorteret efter vinklen om c (mod uret): rækkefølgen, hvor en firkants sider ikke krydser.
export function cykliskOrden(c: Vec, ps: Vec[]): number[] {
  return ps.map((p, i) => ({ i, a: Math.atan2(p[1] - c[1], p[0] - c[0]) })).sort((x, y) => x.a - y.a).map((x) => x.i);
}

// De synlige, navngivne punkter, der ligger på cirklen (c, r), mod uret fra højre.
export function paaCirkel(fig: Fig, c: Vec, r: number): PtOp[] {
  const tol = fig.skala * 1e-5;
  const ps = fig.punkter.filter((o) => o.navn && !o.skjult && Math.abs(dist([o.x, o.y], c) - r) < tol);
  return cykliskOrden(c, ps.map((o): Vec => [o.x, o.y])).map((i) => ps[i]);
}

export const fodpunkt = (p: Vec, a: Vec, b: Vec): Vec => {
  const d = sub(b, a);
  return add(a, mul(d, dot(sub(p, a), d) / dot(d, d)));
};
export const spejlLinje = (p: Vec, a: Vec, b: Vec): Vec => sub(mul(fodpunkt(p, a, b), 2), p);

// Den indskrevne cirkel (centrum = siderne vægtet med de modstående sidelængder). null for en udartet trekant.
export function indkreds(a: Vec, b: Vec, c: Vec): { c: Vec; r: number } | null {
  const la = dist(b, c), lb = dist(a, c), lc = dist(a, b), s = la + lb + lc;
  const areal = Math.abs(cross(sub(b, a), sub(c, a))) / 2;
  if (s < 1e-12 || areal < 1e-6 * s * s) return null;
  return { c: [(la * a[0] + lb * b[0] + lc * c[0]) / s, (la * a[1] + lb * b[1] + lc * c[1]) / s], r: (2 * areal) / s };
}

// Højdernes skæringspunkt H = A + B + C - 2·O.
export function hoejdepunkt(a: Vec, b: Vec, c: Vec): Vec | null {
  const o = omkreds(a, b, c);
  return o ? [a[0] + b[0] + c[0] - 2 * o.c[0], a[1] + b[1] + c[1] - 2 * o.c[1]] : null;
}

// Røringspunkterne for tangenterne fra p til cirklen (c, r): [] inden i, [p] på cirklen, ellers to (nr. 0 og 1 som
// TouchPoint(k, P, i) i mgeo.py: retningen fra centrum mod p plus/minus arccos(r/d)).
export function tangentPunkter(c: Vec, r: number, p: Vec): Vec[] {
  const v = sub(p, c), d = len(v);
  if (Math.abs(d - r) < 1e-7 * Math.max(r, 1)) return [p];
  if (d < r) return [];
  const phi = Math.atan2(v[1], v[0]), al = Math.acos(r / d);
  return [phi + al, phi - al].map((a): Vec => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
}

// Radikalaksen (potenslinjen) for to cirkler: et punkt på den og dens retning. null for koncentriske cirkler.
export function radikalakse(c1: Vec, r1: number, c2: Vec, r2: number): { p: Vec; d: Vec } | null {
  const u = sub(c2, c1), D = len(u);
  if (D < 1e-9) return null;
  const e = mul(u, 1 / D), x = (D * D + r1 * r1 - r2 * r2) / (2 * D);
  return { p: add(c1, mul(e, x)), d: [-e[1], e[0]] };
}

// Homotetifaktoren, som eleven skriver den: "2", "-1", "1/2", "-0,5", "−3/4". null, hvis den ikke giver mening (0).
export function laesFaktor(s: string): number | null {
  const m = /^\s*([-−]?)\s*(\d*[.,]?\d+)\s*(?:\/\s*(\d*[.,]?\d+))?\s*$/.exec(s);
  if (!m) return null;
  const tal = (x: string) => Number(x.replace(',', '.'));
  const k = (m[1] ? -1 : 1) * tal(m[2]) / (m[3] ? tal(m[3]) : 1);
  return Number.isFinite(k) && Math.abs(k) > 1e-12 ? k : null;
}
