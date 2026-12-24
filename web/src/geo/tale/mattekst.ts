// "text triangle A B C congruent to D E F" → \triangle ABC \equiv DEF. Talt matematik → LaTeX (sat med KaTeX på brættet).
import { TAL, type Tok } from './ordbog.ts';

const KONGRUENT = '\\equiv'; // tegnet for "congruent"
const REL: [string, string][] = [ // længste først
  ['be less than or equal to', '\\leq'], ['less than or equal to', '\\leq'], ['be greater than or equal to', '\\geq'], ['greater than or equal to', '\\geq'],
  ['be congruent to', KONGRUENT], ['congruent to', KONGRUENT], ['be congruent with', KONGRUENT], ['congruent', KONGRUENT], ['equivalent to', '\\equiv'],
  ['be similar to', '\\sim'], ['similar to', '\\sim'], ['similar', '\\sim'], ['be parallel to', '\\parallel'], ['parallel to', '\\parallel'], ['parallel', '\\parallel'],
  ['be perpendicular to', '\\perp'], ['perpendicular to', '\\perp'], ['perpendicular', '\\perp'],
  ['be not equal to', '\\neq'], ['not equal to', '\\neq'], ['be equal to', '='], ['equal to', '='], ['equals', '='], ['equal', '='],
  ['be less than', '<'], ['less than', '<'], ['be greater than', '>'], ['greater than', '>'],
  ['implies', '\\Rightarrow'], ['if and only if', '\\Leftrightarrow'], ['therefore', '\\therefore'], ['because', '\\because'],
  ['plus', '+'], ['minus', '-'], ['times', '\\cdot'], ['comma', ','], ['be on', '\\in'], ['open parenthesis', '('], ['close parenthesis', ')'],
];
const REL_ORD = REL.map(([a, b]) => [a.split(' '), b] as const);
const GRAESK = new Set('alpha beta gamma delta epsilon theta lambda mu pi rho sigma phi psi omega'.split(' '));
const FUNK: Record<string, string> = { sine: '\\sin', sin: '\\sin', cosine: '\\cos', cos: '\\cos', tan: '\\tan' };
const BROEK: Record<string, number> = { half: 2, halves: 2, third: 3, thirds: 3, quarter: 4, quarters: 4 };

export function mattekst(t: Tok[]): string {
  const ord = (i: number) => { const x = t[i]; return x && 'w' in x ? x.w : undefined; };
  const passer = (i: number, ws: readonly string[]) => ws.every((w, k) => ord(i + k) === w);
  // Et led: AB, 90, √…, vinkel ABC, sin …; returnerer LaTeX og det næste indeks.
  const led = (i: number): [string, number] | null => {
    const x = t[i];
    if (!x) return null;
    if ('l' in x) {
      let j = i, s = '';
      while (t[j] && 'l' in t[j]) s += (t[j++] as { l: string }).l;
      if (j - i === 1 && /^[XYZNK]$/.test(s)) s = s.toLowerCase(); // variable: x, y, z, n, k
      return [s, j];
    }
    if ('n' in x) return [String(x.n), i + 1];
    const w = x.w;
    if (TAL[w] !== undefined) {
      let v = TAL[w], j = i + 1;
      const e = ord(j);
      if (v >= 20 && e && TAL[e] > 0 && TAL[e] < 10) { v += TAL[e]; j++; }
      if (ord(j) === 'hundred') { v *= 100; j++; const r = ord(j); if (r && TAL[r]) { v += TAL[r]; j++; const q = ord(j); if (q && TAL[r] >= 20 && TAL[q] < 10) { v += TAL[q]; j++; } } }
      const b = ord(j);
      if (b && BROEK[b]) return [`\\frac{${v}}{${BROEK[b]}}`, j + 1];
      return [String(v), j];
    }
    if (GRAESK.has(w)) return [`\\${w}`, i + 1];
    if (BROEK[w]) return [`\\frac{1}{${BROEK[w]}}`, i + 1];
    if (w === 'triangle' || w === 'angle' || FUNK[w]) {
      const j = ord(i + 1) === 'of' ? i + 2 : i + 1, r = led(j);
      const f = w === 'triangle' ? '\\triangle' : w === 'angle' ? '\\angle' : FUNK[w];
      return r ? [`${f} ${r[0]}`, r[1]] : [f, i + 1];
    }
    if (w === 'root' || (w === 'square' && ord(i + 1) === 'root')) {
      let j = i + (w === 'root' ? 1 : 2);
      if (ord(j) === 'of') j++;
      const r = medPotens(j);
      return r ? [`\\sqrt{${r[0]}}`, r[1]] : null;
    }
    if (w === 'length' || w === 'segment' || w === 'arc') {
      const r = led(ord(i + 1) === 'of' ? i + 2 : i + 1);
      return r ? [w === 'length' ? `|${r[0]}|` : w === 'arc' ? `\\overset{\\frown}{${r[0]}}` : r[0], r[1]] : null;
    }
    return null;
  };
  const medPotens = (i: number): [string, number] | null => {
    const r = led(i);
    if (!r) return null;
    let [s, j] = r;
    for (;;) {
      if (ord(j) === 'squared') { s += '^2'; j++; } else if (ord(j) === 'cubed') { s += '^3'; j++; }
      else if (ord(j) === 'degrees') { s += '^\\circ'; j++; }
      else if (passer(j, ['to', 'power']) || passer(j, ['to', 'the', 'power'])) {
        j += ord(j + 1) === 'the' ? 3 : 2;
        if (ord(j) === 'of') j++;
        const e = led(j);
        if (!e) break;
        s += `^{${e[0]}}`; j = e[1];
      } else break;
    }
    return [s, j];
  };

  const ud: string[] = [];
  let tekst: string[] = [];
  const luk = () => { if (tekst.length) ud.push(`\\text{${ud.length ? ' ' : ''}${tekst.join(' ')} }`); tekst = []; };
  for (let i = 0; i < t.length;) {
    const r = medPotens(i);
    if (r) {
      luk();
      let [s, j] = r;
      while (ord(j) === 'over' || passer(j, ['divided', 'by'])) { // brøk
        const n = medPotens(j + (ord(j) === 'over' ? 1 : 2));
        if (!n) break;
        s = `\\frac{${s}}{${n[0]}}`; j = n[1];
      }
      ud.push(s); i = j; continue;
    }
    const rel = REL_ORD.find(([ws]) => passer(i, ws));
    if (rel) { luk(); ud.push(rel[1]); i += rel[0].length; continue; }
    const w = ord(i)!;
    // "is" foran en størrelse er et lighedstegn.
    const n = t[i + 1];
    if (w === 'be' && n && ('n' in n || 'l' in n || ('w' in n && (TAL[n.w] !== undefined || n.w === 'angle')))) { luk(); ud.push('='); i++; continue; }
    tekst.push((w === 'be' ? 'is' : w).replace(/[^a-z-]/g, '')); i++;
  }
  luk();
  return ud.join(' ').replace(/ \}$/, '}').trim();
}
