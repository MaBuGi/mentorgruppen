// Tale → geometri, trin 2: den normaliserede sætning (ordbog.ts) → kommandoer. Ingen geometri her; den ligger i udfoer.ts.
// En sætning må indeholde flere kommandoer efter hinanden ("triangle ABC and its incircle"). Det, der endnu ikke giver
// mening (sætningen er måske ikke færdig), kommer tilbage som `rest`.
import { normaliser, tokens } from './ordbog.ts';
import { mattekst } from './mattekst.ts';

// En henvisning til noget på brættet: ved navn eller "the triangle", "the circumcircle", "it" …
export type Ref =
  | { r: 'navne'; n: string[]; som?: 'punkt' | 'streg' | 'figur' | 'cirkel' }
  | { r: 'cirkelOm'; n: string } // cirklen med centrum O
  | { r: 'om' | 'ind'; trekant?: string[] } // den omskrevne/indskrevne cirkel
  | { r: 'seneste'; af: 'trekant' | 'figur' | 'cirkel' | 'ret' | 'tekst' | 'vinkel' | 'alt'; kon?: string; nr?: number }; // nr: 0 første, 1 anden, -1 sidste, -2 næstsidste
export type FigurSlags = 'trekant' | 'retvinklet' | 'ligebenet' | 'ligesidet' | 'firkant' | 'cyklisk' | 'kvadrat' | 'rektangel' | 'rombe'
  | 'parallelogram' | 'trapez' | 'drage' | 'femkant' | 'sekskant';
export type Radius = { tal: number } | { som: [string, string] };
export type Kmd =
  | { k: 'punkter'; navne: string[]; paa?: Ref }
  | { k: 'streg'; t: 'seg' | 'line' | 'ray'; a: string; b: string; forbind?: boolean } // forbind: "connect A and B", så punkterne findes nok
  | { k: 'forlaeng'; ref: Ref }
  | { k: 'figur'; slags: FigurSlags; navne?: string[]; hjoerne?: string }
  | { k: 'parallel' | 'normal'; ref: Ref; p: string }
  | { k: 'midt' | 'midtnormal'; ref: Ref; navn?: string }
  | { k: 'halvering' | 'vinkel'; n: string[] }
  | { k: 'spejl'; obj: Ref; i: Ref; navne?: string[] }
  | { k: 'tangent'; cirkel?: Ref; p: string; navne?: string[] }
  | { k: 'radikal'; a?: Ref; b?: Ref }
  | { k: 'omskreven'; ref?: Ref; centrum?: boolean; navn?: string }
  | { k: 'indskreven'; ref?: Ref; navn?: string }
  | { k: 'center'; f: 'Circumcenter' | 'Incenter' | 'Centroid' | 'Orthocenter'; ref?: Ref; navn?: string }
  | { k: 'medianer' | 'hoejder'; ref?: Ref }
  | { k: 'fra'; f: 'hoejde' | 'median' | 'fod'; p: string; ref?: Ref; navn?: string }
  | { k: 'cirkel'; c?: string; gennem?: string; radius?: Radius; diameter?: [string, string] }
  | { k: 'multiplicer'; obj: Ref; om: string; faktor: number; navne?: string[] }
  | { k: 'skaering'; a: Ref; b: Ref; navne?: string[] }
  | { k: 'tekst'; tex: string }
  | { k: 'slet'; ref: Ref }
  | { k: 'fortryd' | 'gendan' | 'ryd' | 'afspil' | 'stop' };
// Kommandoer, der først må køre, når sætningen er slut (de sletter eller styrer noget).
export const TIL_SIDST = new Set<Kmd['k']>(['fortryd', 'gendan', 'ryd', 'afspil', 'stop', 'slet']);

// En figur uden navne ("a triangle") og en cirkel uden radius: færdige nok, når sætningen er slut, men mens der tales,
// kommer der sikkert mere.
const noegen = (k: Kmd) => (k.k === 'figur' && !k.navne) || (k.k === 'punkter' && !k.navne.length) || (k.k === 'cirkel' && !k.c && !k.radius && !k.diameter);
export const venter = (k: Kmd) => TIL_SIDST.has(k.k) || noegen(k) || (k.k === 'cirkel' && !k.gennem && !k.radius && !k.diameter);

export type Fortolkning = { kmd: Kmd[]; rest: string; s: string };

const G = '\\[([^\\]]+)\\]'; // en gruppe navne
const P1 = "\\[([^\\] ]+)\\]"; // ét navn
const P2 = "\\[([^\\] ]+) ([^\\] ]+)\\]"; // to navne
const navne = (s: string) => s.split(' ');
const re = (s: string) => new RegExp(`^${s}$`);

const FIGURER: Record<string, FigurSlags> = {
  triangle: 'trekant', 'scalene triangle': 'trekant', 'acute triangle': 'trekant', 'right triangle': 'retvinklet', 'isosceles triangle': 'ligebenet',
  'equilateral triangle': 'ligesidet', 'regular triangle': 'ligesidet', quadrilateral: 'firkant', 'cyclic quadrilateral': 'cyklisk', square: 'kvadrat', rectangle: 'rektangel',
  rhombus: 'rombe', parallelogram: 'parallelogram', trapezoid: 'trapez', kite: 'drage', pentagon: 'femkant', 'regular pentagon': 'femkant',
  hexagon: 'sekskant', 'regular hexagon': 'sekskant',
};
const HJOERNER: Partial<Record<FigurSlags, number>> = { trekant: 3, retvinklet: 3, ligebenet: 3, ligesidet: 3, femkant: 5, sekskant: 6 };
export const hjoerner = (f: FigurSlags) => HJOERNER[f] ?? 4;
const FIG_ORD = Object.keys(FIGURER).sort((a, b) => b.length - a.length).join('|');
const NR: Record<string, number> = { first: 0, second: 1, last: -1, other: -2 };

const RET_KON: Record<string, string> = {
  parallel: 'Parallel', perpendicular: 'Perpendicular', 'perpendicular bisector': 'PerpBisector', bisector: 'Bisector', 'angle bisector': 'Bisector',
  tangent: 'Tangent', 'radical axis': 'RadicalAxis',
};
const R = {
  navne: re(`(?:(point|segment|line|ray|circle|${FIG_ORD}) )?${G}`),
  om: re(`circumcircle(?: (?:of )?(?:triangle )?${G})?(?: of triangle)?`),
  ind: re(`incircle(?: (?:of )?(?:triangle )?${G})?(?: of triangle)?`),
  cirkelOm: re(`circle (?:with )?center (?:at )?${P1}`),
  cirkelGennem: re(`circle through ${G}`),
  nr: /^(?:(first|second|last|other) )?(triangle|circle|line|segment|ray|quadrilateral|square|figure|text|angle|parallel|perpendicular|perpendicular bisector|angle bisector|bisector|tangent|radical axis)$/,
};
export function laesRef(s: string): Ref | null {
  let m;
  if ((m = R.navne.exec(s))) {
    const n = navne(m[2]), o = m[1];
    if (o === 'circle') return n.length === 1 ? { r: 'cirkelOm', n: n[0] } : { r: 'navne', n, som: 'cirkel' };
    if (o === 'point') return n.length === 1 ? { r: 'navne', n, som: 'punkt' } : null;
    if (o === 'segment' || o === 'line' || o === 'ray') return n.length === 2 ? { r: 'navne', n, som: 'streg' } : null;
    if (o) return n.length === hjoerner(FIGURER[o]) ? { r: 'navne', n, som: 'figur' } : null;
    return { r: 'navne', n };
  }
  if ((m = R.om.exec(s))) return m[1] && navne(m[1]).length !== 3 ? null : { r: 'om', ...(m[1] ? { trekant: navne(m[1]) } : {}) };
  if ((m = R.ind.exec(s))) return m[1] && navne(m[1]).length !== 3 ? null : { r: 'ind', ...(m[1] ? { trekant: navne(m[1]) } : {}) };
  if ((m = R.cirkelOm.exec(s))) return { r: 'cirkelOm', n: m[1] };
  if ((m = R.cirkelGennem.exec(s))) return { r: 'navne', n: navne(m[1]), som: 'cirkel' };
  if (/^(it|this|that|that one|last one|last)$/.test(s)) return { r: 'seneste', af: 'alt' };
  if ((m = R.nr.exec(s))) {
    const nr = m[1] ? { nr: NR[m[1]] } : {}, o = m[2];
    if (RET_KON[o]) return { r: 'seneste', af: 'ret', kon: RET_KON[o], ...nr };
    const af = o === 'triangle' ? 'trekant' : o === 'circle' ? 'cirkel' : o === 'text' ? 'tekst' : o === 'angle' ? 'vinkel'
      : o === 'line' || o === 'segment' || o === 'ray' ? 'ret' : 'figur';
    return { r: 'seneste', af, ...nr };
  }
  return null;
}
const erRet = (r: Ref | null): r is Ref => !!r && ((r.r === 'navne' && r.n.length === 2 && r.som !== 'cirkel') || (r.r === 'seneste' && (r.af === 'ret' || r.af === 'alt')));
const erCirkel = (r: Ref | null): r is Ref => !!r && (r.r === 'om' || r.r === 'ind' || r.r === 'cirkelOm' || (r.r === 'navne' && r.som === 'cirkel' && r.n.length === 3) || (r.r === 'seneste' && (r.af === 'cirkel' || r.af === 'alt')));
const erTrekant = (r: Ref | null): r is Ref => !!r && ((r.r === 'navne' && r.n.length === 3 && (!r.som || r.som === 'figur')) || (r.r === 'seneste' && (r.af === 'trekant' || r.af === 'alt')));
const erKurve = (r: Ref | null): r is Ref => erRet(r) || erCirkel(r);
const ret = (s: string) => { const r = laesRef(s); return erRet(r) ? r : null; };
const cirkel = (s: string) => { const r = laesRef(s); return erCirkel(r) ? r : null; };
const trekant = (s?: string) => { if (!s) return undefined; const r = laesRef(s); return erTrekant(r) ? r : null; };
// "X and Y" delt i to henvisninger.
function par(s: string, ok: (r: Ref | null) => r is Ref): [Ref, Ref] | null {
  for (const m of s.matchAll(/ (?:and|with) /g)) {
    const a = laesRef(s.slice(0, m.index)), b = laesRef(s.slice(m.index + m[0].length));
    if (ok(a) && ok(b)) return [a, b];
  }
  return null;
}
const faktor = (s: string): number | null => { const m = /^(?:with |by )?(?:scale )?(?:factor )?(?:of )?#(-?[\d.]+)$/.exec(s); return m && Number(m[1]) ? Number(m[1]) : null; };

const HOVED = re(`(?:points? )?((?:${G}(?:,? and |(?= \\[)| ))*${G}) (?:be|as) (.+)`);
const EFTER = re(`(.+?) (?:called|as) ((?:${G}(?: and )?)+)`);
const alleNavne = (s: string) => [...s.matchAll(/\[([^\]]+)\]/g)].flatMap((m) => navne(m[1]));

const K = {
  figur: re(`(${FIG_ORD})(?: ${G})?(?: with right angle at ${P1})?`),
  figurOm: re(`(triangle|quadrilateral) ${G} be (right|isosceles|equilateral|cyclic)(?: (?:triangle|quadrilateral))?(?: with right angle)?(?: at ${P1})?`),
  punkter: re(`points? ((?:${G}(?: and )?)+)`),
  punktPaa: re(`points? ((?:${G}(?: and )?)+) (?:on|at) (.+)`),
  streg: re(`(segment|line|ray) (?:from |through |between )?(?:${P2}|${P1} (?:and|to|through) ${P1})`),
  forbind: re(`(?:connect|draw) (?:${P2}|${P1} (?:and|to|with) ${P1})`),
  forlaeng: /^extend (.+)$/,
  parallelA: re(`(?:line )?(parallel|perpendicular) (?:to |on )?(.+?) (?:through|from|at|in) (?:point )?${P1}`),
  parallelB: re(`(?:line |segment |ray )?(?:through |from |at )(?:point )?${P1} (parallel|perpendicular) (?:to|on|with) (.+)`),
  parallelC: re(`(parallel|perpendicular) (?:through|from|at|in) (?:point )?${P1} (?:to|on|with) (.+)`),
  midt: /^midpoint (?:of |between )?(.+)$/,
  topunkt: re(`(?:segment )?(?:${P2}|${P1} (?:and|to) ${P1})`),
  midtnormal: /^perpendicular bisector (?:of |to )?(.+)$/,
  halvering: re(`(?:angle )?(?:bisector|bisect)(?: of)?(?: angle)? ${G}`),
  halveringVed: re(`(?:angle )?bisector (?:from|at|through) ${P1}`),
  vinkel: re(`(?:mark )?angle ${G}`),
  markVinkel: re(`mark ${G}`),
  spejl: /^(?:reflect|reflection of) (.+?) (?:in|across|over|through|around|on) (.+)$/,
  tangentA: re(`tangent (?:to )?(.+?) (?:at|from|through|in) (?:point )?${P1}`),
  tangentB: re(`tangent (?:at|from|through|in) (?:point )?${P1}(?: (?:to|on) (.+))?`),
  radikal: /^radical axis(?: (?:of|for|between) (.+))?$/,
  omskreven: re(`circumcircle(?: of)?(?: (.+?))?( (?:with|and) center(?: ${P1})?)?`),
  indskreven: re(`incircle(?: of)?(?: (.+?))?(?: (?:with|and) center(?: ${P1})?)?`),
  center: /^(circumcenter|incenter|centroid|orthocenter)(?: of)?(?: (.+))?$/,
  linjer: /^(medians?|altitudes?)(?: of)?(?: (.+))?$/,
  fra: re(`(altitude|median|foot) (?:from|through|of) (?:point )?${P1}(?: (?:to|on|in|of) (.+))?`),
  cirkelC: re(`circle (?:(?:with )?center (?:at |in )?|around |at |#?)?(?:point )?${P1}(?: (?:and |with )?(?:through (?:point )?${P1}|radius (?:of )?(?:#([\\d.]+)|${P2})))?`),
  cirkelR: re(`circle (?:with |of )?radius (?:of )?(?:#([\\d.]+)|${P2})(?: (?:and |with )?(?:center (?:at )?|around |at )${P1})?`),
  cirkelD: re(`circle (?:with |on )?(?:diameter )(?:of )?${P2}`),
  cirkelT: re(`circle (?:through|around) (?:points? )?((?:${G}(?: and )?)+)`),
  mul: re(`multiply (.+?) (?:around|from|at|with center) (?:point )?${P1} (.+)`),
  mulB: re(`multiply (.+?) (by .+|with factor .+) (?:around|from|at|with center) (?:point )?${P1}`),
  mulC: re(`(double|triple|halve) (.+?) (?:around|from|at) (?:point )?${P1}`),
  skaering: /^(?:intersection (?:of|between)|intersect) (.+)$/,
  moedes: re(`(.+) (?:meet|intersect)(?: (?:at|in) ((?:${G}(?: and )?)+))?`),
  slet: /^delete (.+)$/,
};
const FIG_FORM: Record<string, FigurSlags> = { right: 'retvinklet', isosceles: 'ligebenet', equilateral: 'ligesidet', cyclic: 'cyklisk' };
const slagsT = { segment: 'seg', line: 'line', ray: 'ray' } as const;

// Én kommando. nv: navnene fra "let M be …" eller "… called M".
function klausul(s: string, nv?: string[]): Kmd | null {
  let m: RegExpExecArray | null;
  if (!nv) {
    if ((m = K.figurOm.exec(s))) { const n = navne(m[2]), f = FIG_FORM[m[3]]; if (hjoerner(f) === n.length) return { k: 'figur', slags: f, navne: n, ...(m[4] ? { hjoerne: m[4] } : {}) }; }
    if ((m = HOVED.exec(s))) return klausul(m[4], alleNavne(m[1]));
    if ((m = EFTER.exec(s))) { const r = klausul(m[1], alleNavne(m[2])); if (r) return r; }
  }
  s = s.replace(/^draw (?!\[)/, '');
  const navn = nv?.length === 1 ? { navn: nv[0] } : {};
  const nn = nv ? { navne: nv } : {};
  if (nv && nv.length !== 1 && !/^(point|intersection|tangent|reflection|cyclic|right|isosceles|equilateral|concyclic)|^(?:(?:regular|scalene|acute) )?(?:triangle|quadrilateral|square|rectangle|rhombus|parallelogram|trapezoid|kite|pentagon|hexagon|segment|line|ray)/.test(s)) return null;

  if (/^(undo|go back)( that| it| last)?$/.test(s)) return { k: 'fortryd' };
  if (s === 'redo') return { k: 'gendan' };
  if (/^(clear|clear (everything|all|board|it|screen)|delete (everything|all)|reset|start over)$/.test(s)) return { k: 'ryd' };
  if (/^(replay|play|play again|play it)$/.test(s)) return { k: 'afspil' };
  if (/^stop( listening)?$/.test(s)) return { k: 'stop' };

  if ((m = K.figur.exec(s))) {
    const slags = FIGURER[m[1]], n = m[2] ? navne(m[2]) : nv;
    if (n && n.length !== hjoerner(slags)) return null;
    if (n && new Set(n).size !== n.length) return null;
    return { k: 'figur', slags, ...(n ? { navne: n } : {}), ...(m[3] ? { hjoerne: m[3] } : {}) };
  }
  if (!nv && (m = re(`${G} (${FIG_ORD})`).exec(s)) && navne(m[1]).length === hjoerner(FIGURER[m[2]])) return { k: 'figur', slags: FIGURER[m[2]], navne: navne(m[1]) }; // "ABC triangle"
  if (nv && (m = /^(right|isosceles|equilateral|cyclic)(?: with right angle at \[([^\] ]+)\])?$/.exec(s)) && hjoerner(FIG_FORM[m[1]]) === nv.length) return { k: 'figur', slags: FIG_FORM[m[1]], navne: nv, ...(m[2] ? { hjoerne: m[2] } : {}) };
  if (nv && /^points?$/.test(s)) return { k: 'punkter', navne: nv };
  if (s === 'point') return { k: 'punkter', navne: [] };
  if ((m = K.punkter.exec(s))) return { k: 'punkter', navne: alleNavne(m[1]) };
  if ((m = K.punktPaa.exec(s))) { const r = laesRef(m[3]); if (erKurve(r)) return { k: 'punkter', navne: alleNavne(m[1]), paa: r }; }
  if ((m = /^(?:points? )?on (.+)$/.exec(s)) ) { const r = laesRef(m[1]); if (erKurve(r)) return { k: 'punkter', navne: nv ?? [], paa: r }; }
  if (nv?.length === 2 && (m = /^(segment|line|ray)$/.exec(s))) return { k: 'streg', t: slagsT[m[1] as 'line'], a: nv[0], b: nv[1] };
  if ((m = K.streg.exec(s))) return { k: 'streg', t: slagsT[m[1] as 'line'], a: m[2] ?? m[4], b: m[3] ?? m[5] };
  if ((m = K.forbind.exec(s))) return { k: 'streg', t: 'seg', a: m[1] ?? m[3], b: m[2] ?? m[4], ...(s.startsWith('connect') ? { forbind: true } : {}) };
  if ((m = K.forlaeng.exec(s))) { const r = ret(m[1]); return r ? { k: 'forlaeng', ref: r } : null; }

  if ((m = K.midtnormal.exec(s))) { const r = toPunkter(m[1]) ?? ret(m[1]); return r ? { k: 'midtnormal', ref: r } : null; }
  if ((m = K.parallelB.exec(s))) { const r = ret(m[3]); if (r) return { k: m[2] === 'parallel' ? 'parallel' : 'normal', ref: r, p: m[1] }; }
  if ((m = K.parallelC.exec(s))) { const r = ret(m[3]); if (r) return { k: m[1] === 'parallel' ? 'parallel' : 'normal', ref: r, p: m[2] }; }
  if ((m = K.parallelA.exec(s))) { const r = ret(m[2]); if (r) return { k: m[1] === 'parallel' ? 'parallel' : 'normal', ref: r, p: m[3] }; }
  if ((m = K.midt.exec(s))) { const r = toPunkter(m[1]) ?? ret(m[1]); return r ? { k: 'midt', ref: r, ...navn } : null; }
  if ((m = K.halvering.exec(s) ?? K.halveringVed.exec(s))) { const n = navne(m[1]); return n.length === 1 || n.length === 3 ? { k: 'halvering', n } : null; }
  if ((m = K.vinkel.exec(s) ?? K.markVinkel.exec(s))) { const n = navne(m[1]); return n.length === 1 || n.length === 3 ? { k: 'vinkel', n } : null; }
  if ((m = K.spejl.exec(s))) {
    const o = laesRef(m[1]), i = laesRef(m[2]);
    if (o && i && ((i.r === 'navne' && i.n.length === 1) || erRet(i))) return { k: 'spejl', obj: o, i, ...nn };
  }
  if ((m = K.tangentB.exec(s))) { const c = m[2] ? cirkel(m[2]) : undefined; if (c !== null) return { k: 'tangent', p: m[1], ...(c ? { cirkel: c } : {}), ...nn }; }
  if ((m = K.tangentA.exec(s))) { const c = cirkel(m[1]); if (c) return { k: 'tangent', p: m[2], cirkel: c, ...nn }; }
  if ((m = K.radikal.exec(s))) {
    if (!m[1] || m[1] === 'circle' || m[1] === '#2 circle' || m[1] === 'them') return { k: 'radikal' };
    const p = par(m[1], (r): r is Ref => (!!r && r.r === 'navne' && r.n.length === 1) || erCirkel(r));
    const c = (r: Ref): Ref => (r.r === 'navne' && r.n.length === 1 ? { r: 'cirkelOm', n: r.n[0] } : r);
    return p ? { k: 'radikal', a: c(p[0]), b: c(p[1]) } : null;
  }
  if ((m = K.omskreven.exec(s))) { const t = trekant(m[1]); if (t !== null) return { k: 'omskreven', ...(t ? { ref: t } : {}), ...(m[2] ? { centrum: true } : {}), ...(m[3] ? { navn: m[3] } : {}) }; }
  if ((m = K.indskreven.exec(s))) { const t = trekant(m[1]); if (t !== null) return { k: 'indskreven', ...(t ? { ref: t } : {}), ...(m[2] ? { navn: m[2] } : {}) }; }
  if ((m = K.center.exec(s))) {
    const t = trekant(m[2]);
    const f = ({ circumcenter: 'Circumcenter', incenter: 'Incenter', centroid: 'Centroid', orthocenter: 'Orthocenter' } as const)[m[1] as 'incenter'];
    if (t !== null) return { k: 'center', f, ...(t ? { ref: t } : {}), ...navn };
    const x = /^\[([^\] ]+)\](?: of (.+))?$/.exec(m[2]); // "orthocenter H of ABC"
    if (x && !nv) { const t2 = trekant(x[2]); return t2 === null ? null : { k: 'center', f, ...(t2 ? { ref: t2 } : {}), navn: x[1] }; }
    return null;
  }
  if ((m = K.fra.exec(s))) {
    const f = ({ altitude: 'hoejde', median: 'median', foot: 'fod' } as const)[m[1] as 'foot'];
    const r = m[3] ? laesRef(m[3]) : undefined;
    if (r === undefined || erTrekant(r) || erRet(r)) return { k: 'fra', f, p: m[2], ...(r ? { ref: r } : {}), ...navn };
  }
  if ((m = K.linjer.exec(s))) { const t = trekant(m[2]); return t !== null ? { k: m[1][0] === 'm' ? 'medianer' : 'hoejder', ...(t ? { ref: t } : {}) } : null; }
  if ((m = K.cirkelD.exec(s))) return { k: 'cirkel', diameter: [m[1], m[2]] };
  if ((m = K.cirkelT.exec(s))) { const n = alleNavne(m[1]); if (n.length === 3) return { k: 'omskreven', ref: { r: 'navne', n } }; if (/^circle through/.test(s)) return null; }
  const rad = (tal?: string, a?: string, b?: string): { radius?: Radius } => (tal ? { radius: { tal: Number(tal) } } : a && b ? { radius: { som: [a, b] } } : {});
  if ((m = K.cirkelC.exec(s))) return { k: 'cirkel', c: m[1], ...(m[2] ? { gennem: m[2] } : {}), ...rad(m[3], m[4], m[5]) };
  if ((m = K.cirkelR.exec(s))) return { k: 'cirkel', ...(m[4] ? { c: m[4] } : {}), ...rad(m[1], m[2], m[3]) };
  if (s === 'circle') return { k: 'cirkel', ...(nv ? { c: nv[0] } : {}) };

  if ((m = K.mul.exec(s))) { const o = laesRef(m[1]), f = faktor(m[3]); if (o && f) return { k: 'multiplicer', obj: o, om: m[2], faktor: f, ...nn }; }
  if ((m = K.mulB.exec(s))) { const o = laesRef(m[1]), f = faktor(m[2]); if (o && f) return { k: 'multiplicer', obj: o, om: m[3], faktor: f, ...nn }; }
  if ((m = K.mulC.exec(s))) { const o = laesRef(m[2]); if (o) return { k: 'multiplicer', obj: o, om: m[3], faktor: { double: 2, triple: 3, halve: 0.5 }[m[1]]!, ...nn }; }
  if ((m = K.skaering.exec(s))) { const p = par(m[1], erKurve); return p ? { k: 'skaering', a: p[0], b: p[1], ...nn } : null; }
  if (!nv && (m = K.moedes.exec(s))) { const p = par(m[1], erKurve); if (p) return { k: 'skaering', a: p[0], b: p[1], ...(m[2] ? { navne: alleNavne(m[2]) } : {}) }; }
  if ((m = K.slet.exec(s))) { const r = laesRef(m[1]); return r ? { k: 'slet', ref: r } : null; }
  return null;
}
function toPunkter(s: string): Ref | null {
  const m = K.topunkt.exec(s);
  return m ? { r: 'navne', n: [m[1] ?? m[3], m[2] ?? m[4]], som: 'streg' } : null;
}

// Her må en ny kommando begynde (ellers ville "circle with center O" kunne deles midt i).
const START = /^(?:\[|draw|triangle|right|isosceles|equilateral|scalene|acute|regular|square|rectangle|rhombus|parallelogram|trapezoid|kite|quadrilateral|cyclic|pentagon|hexagon|points?|segment|line|ray|connect|extend|parallel|perpendicular|midpoint|bisector|bisect|angle|mark|reflect|reflection|tangent|radical|circumcircle|incircle|circumcenter|incenter|centroid|orthocenter|medians?|altitudes?|foot|circle|multiply|double|triple|halve|intersection|intersect|delete|undo|redo|clear|reset|replay|play|stop|go)(?= |$|[A-Z])/;

export function fortolk(tekst: string): Fortolkning {
  const { s, raa } = normaliser(tekst);
  // "text …": resten af sætningen er matematik.
  const i = raa.findIndex((x) => 'w' in x && (x.w === 'text' || x.w === 'write'));
  if (i >= 0 && !/^delete/.test(s)) {
    const foran = i > 0 ? fortolk(raa.slice(0, i).filter((x, j) => !(j === i - 1 && 'w' in x && (x.w === 'and' || x.w === 'the'))).map((x) => ('l' in x ? x.l : 'n' in x ? String(x.n) : x.w)).join(' ')) : { kmd: [], rest: '', s: '' };
    const tex = mattekst(raa.slice(i + 1));
    return { kmd: [...foran.kmd, ...(tex ? [{ k: 'tekst' as const, tex }] : [])], rest: foran.rest, s };
  }
  // Længste kommando først; resten læses på samme måde.
  const ord: string[] = s.match(/\[[^\]]+\]|\S+/g) ?? [];
  const d = ord.indexOf('draw');
  if ((d === 1 || d === 2) && !ord[0].startsWith('[') && ord[d - 1] !== 'and') ord.splice(0, d); // "mark draw …" (now draw)
  const kmd: Kmd[] = [];
  let fra = 0;
  while (fra < ord.length) {
    while (/^(and|then|with|draw)$/.test(ord[fra] ?? '') && !(ord[fra] === 'draw' && ord[fra + 1]?.startsWith('['))) fra++;
    let fundet = 0;
    for (let til = ord.length; til > fra; til--) {
      if (til < ord.length && !START.test(ord[til]) && !/^(and|then)$/.test(ord[til]) && !(ord[til] === 'with' && START.test(ord[til + 1] ?? ''))) continue;
      const k = klausul(ord.slice(fra, til).join(' '));
      if (k && noegen(k) && ord[til]?.startsWith('[')) continue; // "triangle [A B]" er ikke en trekant uden navne
      if (k) { kmd.push(k); fundet = til; break; }
    }
    if (!fundet) break;
    fra = fundet;
  }
  return { kmd, rest: ord.slice(fra).join(' '), s };
}
// Begynder sætningen med et ord, der hører til den forrige ("… through A" efter en pause)?
// En tekst fortsættes kun af det, der hører til i en formel; "parallel to AB" er nok en ny linje.
export const fortsaetter = (tekst: string, efterTekst = false) => {
  const f = tokens(tekst)[0];
  if (efterTekst) return !!f && 'w' in f && /^(equals?|plus|minus|times|over|squared|cubed|degrees|congruent|similar|be|implies|divided)$/.test(f.w);
  return !!f && 'w' in f && /^(through|with|by|around|at|from|to|on|of|and|parallel|perpendicular|radius|called|as)$/.test(f.w);
};

// Bogstaver, der lyder ens. Peger en kommando på noget, der skal findes i forvejen ("circumcircle of EBC"), og findes
// ABC, men ikke E, så blev der sagt A. Kun for tale, og kun når resten af gruppen findes.
const ENS = ['BDEPTVGCZ', 'AEKJH', 'MN', 'FSX', 'QU', 'IY', 'AORL'];
const ligner = (x: string, y: string) => ENS.some((g) => g.includes(x) && g.includes(y));
export function retBogstaver(kmd: Kmd[], paaBraet: string[]): Kmd[] {
  const kendt = new Set(paaBraet);
  const ret = (n: string[], mindst: number): string[] => {
    const nye = n.filter((x) => !kendt.has(x));
    if (nye.length !== 1 || n.length - 1 < mindst) return n;
    const mulige = [...kendt].filter((x) => !n.includes(x) && ligner(x, nye[0]));
    return mulige.length === 1 ? n.map((x) => (x === nye[0] ? mulige[0] : x)) : n;
  };
  const ref = <T extends Ref | undefined>(r: T): T => (r?.r === 'navne' && r.n.length > 1 ? { ...r, n: ret(r.n, r.n.length - 1) }
    : (r?.r === 'om' || r?.r === 'ind') && r.trekant ? { ...r, trekant: ret(r.trekant, 2) } : r) as T;
  return kmd.map((k): Kmd => {
    let ud = k;
    switch (k.k) {
      case 'omskreven': case 'indskreven': case 'center': case 'medianer': case 'hoejder': case 'midt': case 'midtnormal': ud = { ...k, ...(k.ref ? { ref: ref(k.ref) } : {}) }; break;
      case 'streg': if (k.forbind) { const [a, b] = ret([k.a, k.b], 1); ud = { ...k, a, b }; } break;
      case 'parallel': case 'normal': ud = { ...k, ref: ref(k.ref) }; break;
      case 'fra': ud = { ...k, p: ret([k.p], 0)[0], ...(k.ref ? { ref: ref(k.ref) } : {}) }; break;
      case 'halvering': case 'vinkel': ud = { ...k, n: ret(k.n, k.n.length - 1) }; break;
      case 'multiplicer': ud = { ...k, obj: ref(k.obj) }; break;
      case 'spejl': ud = { ...k, obj: ref(k.obj), i: ref(k.i) }; break;
      case 'skaering': ud = { ...k, a: ref(k.a), b: ref(k.b) }; break;
      case 'punkter': ud = { ...k, ...(k.paa ? { paa: ref(k.paa) } : {}) }; break;
    }
    const nyt = 'navne' in ud ? ud.navne : 'navn' in ud && ud.navn ? [ud.navn] : k.k === 'figur' ? k.navne : k.k === 'streg' ? [k.a, k.b] : k.k === 'cirkel' ? [k.c, k.gennem] : [];
    for (const n of nyt ?? []) if (n) kendt.add(n);
    return ud;
  });
}
