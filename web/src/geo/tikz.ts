// Tegnebrættet → LaTeX (TikZ). Figuren skrives med koordinater, som den ser ud på skærmen: punkter, linjestykker,
// linjer og halvlinjer (klippet til figuren), cirkler, polygoner og vinkelbuer, med navne. Resultatet kan sættes direkte
// ind i en besvarelse (kræver \usepackage{tikz}); "Hent figur.tex" giver et dokument, der kan oversættes alene.
import { erRet, Fig, klip, navneRetning, skaer, type Farve, type Op, type Scene, type Vec } from './kernel.ts';

// Tokyo Night Day (det lyse tema), som passer på hvidt papir. ink og elevens egne streger: sort.
const FARVER: Record<Farve, string> = {
  ink: '000000', blaa: '2E7DE9', roed: 'D6245A', gul: 'A8740D', groen: '587539', lilla: '9854F1', orange: 'B15C00', graa: '8990B3',
};
const BREDDE = 9, HOEJDE = 10; // cm: figuren skaleres, så den højst fylder så meget
const VINKEL_R = 0.45, BUE_SKRIDT = 0.09, NAVN_AFST = 0.32; // cm

const tal = (x: number) => {
  const r = Math.round(x * 1000) / 1000;
  return Object.is(r, -0) || r === 0 ? '0' : String(r);
};
const grad = (a: number) => tal((a * 180) / Math.PI);
// Navne til matematik-tilstand: ° og græske bogstaver, som pdflatex ikke tager som unicode.
const GRAESK = 'αβγδεζηθικλμνξοπρστυφχψω';
const GRAESK_TEX = ['alpha', 'beta', 'gamma', 'delta', 'varepsilon', 'zeta', 'eta', 'theta', 'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'o',
  'pi', 'rho', 'sigma', 'tau', 'upsilon', 'varphi', 'chi', 'psi', 'omega'];
export const texNavn = (n: string) => n.replace(/°/g, '^\\circ').replace(/[α-ω]/g, (c) => {
  const t = GRAESK_TEX[GRAESK.indexOf(c)];
  return t === 'o' ? 'o' : `\\${t} `;
}).replace(/ +$/, '');

export function tilTikz(scene: Scene, ops: Op[]): { figur: string; dokument: string } {
  const fig = new Fig(scene, ops);

  // ---- Figurens udstrækning: synlige punkter, stregernes to punkter, cirklerne og alle skæringer (så det, der sker
  // mellem hele linjer, kommer med; linjerne selv klippes til kassen).
  const xs: number[] = [], ys: number[] = [];
  const med = ([x, y]: Vec) => { xs.push(x); ys.push(y); };
  for (const p of fig.punkter) if (!p.skjult) med([p.x, p.y]);
  for (const r of fig.rette) { med(r.p); med(r.q); }
  const kurver = fig.kurver;
  for (let i = 0; i < kurver.length; i++) for (let j = i + 1; j < kurver.length; j++) skaer(kurver[i], kurver[j]).forEach(med);
  for (const c of fig.cirkler) { med([c.c[0] - c.r, c.c[1] - c.r]); med([c.c[0] + c.r, c.c[1] + c.r]); }
  // Tekster: bredden kendes først i LaTeX, så den skønnes efter antallet af tegn.
  for (const o of ops) if (o.t === 'txt') {
    const tegn = o.tex.replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}^_ ]/g, '').length;
    med([o.x, o.y + 0.3]); med([o.x + Math.min(7, 0.28 * tegn + 0.4), o.y - 0.3]);
  }
  const [vx0, vy0, vx1, vy1] = scene.view;
  if (!xs.length) { med([vx0, vy0]); med([vx1, vy1]); }
  let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const luft = 0.12 * Math.max(x1 - x0, y1 - y0, 1e-6);
  [x0, x1, y0, y1] = [x0 - luft, x1 + luft, y0 - luft, y1 + luft];
  const s = Math.min(BREDDE / (x1 - x0), HOEJDE / (y1 - y0));
  const kasse: [number, number, number, number] = [x0, y0, x1, y1];
  const P = ([x, y]: Vec) => `(${tal((x - x0) * s)},${tal((y - y0) * s)})`;

  // ---- Farver: kun dem, der bruges.
  const brugt = new Set<Farve>();
  const farve = (o: Op) => {
    if (!o.farve || o.farve === 'ink' || o.egen) return '';
    brugt.add(o.farve);
    return `gm${o.farve}`;
  };
  const stil = (o: Op, ekstra: string[] = []) => {
    const d = [farve(o), o.stiplet ? 'dashed' : '', ...ekstra].filter(Boolean);
    return d.length ? `[${d.join(', ')}]` : '';
  };

  const linjer: string[] = [];
  for (const o of ops) {
    if (o.t === 'seg' || o.t === 'line' || o.t === 'ray') {
      const r = fig.rette.find((x) => x.id === o.id);
      const k = r && klip(r, kasse);
      if (k) linjer.push(`  \\draw${stil(o)} ${P(k[0])} -- ${P(k[1])};`);
    } else if (o.t === 'circ') {
      const c = fig.cirkler.find((x) => x.id === o.id);
      if (c) linjer.push(`  \\draw${stil(o)} ${P(c.c)} circle[radius=${tal(c.r * s)}];`);
    } else if (o.t === 'poly') {
      const ps = o.pts.map((id) => fig.pos(id));
      if (!ps.every(Boolean)) continue;
      const f = farve(o) || 'black';
      linjer.push(`  \\draw${stil(o, o.fyld ? [`fill=${f}!12`] : [])} ${ps.map((p) => P(p!)).join(' -- ')} -- cycle;`);
    }
  }
  for (const o of fig.vinkler) {
    const v = fig.pos(o.v);
    if (!v) continue;
    const buer = o.buer ?? 1, f = stil(o);
    if (erRet(o.a1, o.a2) && buer === 1) { // ret vinkel: en lille firkant
      const r = VINKEL_R * 0.75 / s;
      const u: Vec = [Math.cos(o.a1) * r, Math.sin(o.a1) * r], w: Vec = [Math.cos(o.a2) * r, Math.sin(o.a2) * r];
      linjer.push(`  \\draw${f} ${P([v[0] + u[0], v[1] + u[1]])} -- ${P([v[0] + u[0] + w[0], v[1] + u[1] + w[1]])} -- ${P([v[0] + w[0], v[1] + w[1]])};`);
    } else {
      for (let i = 0; i < buer; i++) {
        const r = VINKEL_R + i * BUE_SKRIDT;
        linjer.push(`  \\draw${f} ${P(v)} ++(${grad(o.a1)}:${tal(r)}) arc[start angle=${grad(o.a1)}, end angle=${grad(o.a2)}, radius=${tal(r)}];`);
      }
    }
    if (o.navn) {
      const m = (o.a1 + o.a2) / 2, r = VINKEL_R + (buer - 1) * BUE_SKRIDT + 0.28;
      const fv = farve(o);
      linjer.push(`  \\node[${fv ? fv + ', ' : ''}shift={(${grad(m)}:${tal(r)})}] at ${P(v)} {$${texNavn(o.navn)}$};`);
    }
  }
  for (const p of fig.punkter) {
    if (p.skjult) continue;
    linjer.push(`  \\fill${stil({ ...p, stiplet: false })} ${P([p.x, p.y])} circle[radius=1.4pt];`);
    if (p.navn) linjer.push(`  \\node[shift={(${grad(navneRetning(fig, p))}:${NAVN_AFST})}] at ${P([p.x, p.y])} {$${texNavn(p.navn)}$};`);
  }

  for (const o of ops) if (o.t === 'txt') linjer.push(`  \\node[anchor=west, inner sep=0pt] at ${P([o.x, o.y])} {$${o.tex}$};`);

  // \therefore, \because og \overset kræver ams-pakkerne.
  const ams = ops.some((o) => o.t === 'txt' && /\\(therefore|because|overset|frown|text)\b/.test(o.tex));
  const defs = [...brugt].map((f) => `\\definecolor{gm${f}}{HTML}{${FARVER[f]}}`);
  const figur = [
    '% Tegnet på Mentorgruppens tegnebræt. Kræver \\usepackage{tikz}' + (ams ? ' og \\usepackage{amsmath,amssymb}' : '') + ' i preamblen.',
    ...defs,
    '\\begin{tikzpicture}[line cap=round, line join=round]',
    ...linjer,
    '\\end{tikzpicture}',
  ].join('\n');
  const dokument = ['\\documentclass[border=6pt]{standalone}', '\\usepackage{tikz}', ...(ams ? ['\\usepackage{amsmath,amssymb}'] : []), '\\begin{document}', figur, '\\end{document}', ''].join('\n');
  return { figur, dokument };
}
