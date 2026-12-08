// Svar som udtryk (fx a^13 eller (a+b)^2) og som løsningsmængder (fx "x = −3 eller x = 2", "(1, 2); (3, −4)").
// Svaret regnes ud i de faste testpunkter i punkter.json og sendes til r2_check som tal; serveren sammenligner med
// facit regnet ud i de samme punkter (tools/build_koncepter.py). Facit kommer aldrig til browseren.
// Formkravene (udfoldet, faktoriseret, reduceret) tjekkes her, så eleven ikke bare kan skrive opgaven af.
import PUNKTER from './punkter.json' with { type: 'json' };

export type Svartype = 'tal' | 'udtryk' | 'loesninger';
type Node =
  | { t: 'num'; v: number; s: string }
  | { t: 'var'; n: string }
  | { t: 'neg'; a: Node }
  | { t: 'op'; o: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { t: 'sqrt'; a: Node }
  | { t: 'par'; a: Node }; // en parentes, som eleven selv har skrevet (bruges kun til visning)

export class SvarFejl extends Error {}

type Tok = { k: 'num'; v: number; s: string } | { k: 'var'; n: string } | { k: 'sqrt' } | { k: 'op'; o: string } | { k: '(' } | { k: ')' };

function tokens(input: string): Tok[] {
  const s = input
    .replace(/[·×∙⋅]/g, '*').replace(/[−–]/g, '-').replace(/:/g, '/')
    .replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁴/g, '^4')
    .replace(/\*\*/g, '^').replace(/[[{]/g, '(').replace(/[\]}]/g, ')')
    .replace(/kvrod|sqrt|rod/gi, '√');
  const ud: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const m = /^(\d+(?:[.,]\d+)?|[.,]\d+)/.exec(s.slice(i));
    if (m) { ud.push({ k: 'num', v: Number(m[1].replace(',', '.')), s: m[1].replace(',', '.') }); i += m[1].length; continue; }
    if (/[a-zæøå]/i.test(c)) {
      if (!/[a-z]/.test(c)) throw new SvarFejl(`Brug kun små bogstaver a–z som variable (ikke "${c}").`);
      ud.push({ k: 'var', n: c }); i++; continue;
    }
    if (c === '√') { ud.push({ k: 'sqrt' }); i++; continue; }
    if ('+-*/^'.includes(c)) { ud.push({ k: 'op', o: c }); i++; continue; }
    if (c === '(') { ud.push({ k: '(' }); i++; continue; }
    if (c === ')') { ud.push({ k: ')' }); i++; continue; }
    throw new SvarFejl(`Tegnet "${c}" forstår jeg ikke.`);
  }
  return ud;
}

// Rekursiv nedstigning: plus/minus < gange/division (også usynligt gange: 2a, a(b+c)) < fortegn < potens.
export function parse(input: string): Node {
  const tk = tokens(input);
  if (!tk.length) throw new SvarFejl('Skriv et svar.');
  let i = 0;
  const peek = () => tk[i];
  const isOp = (o: string) => { const t = tk[i]; return t?.k === 'op' && t.o === o; };
  const startsFactor = () => { const t = tk[i]; return !!t && (t.k === 'num' || t.k === 'var' || t.k === 'sqrt' || t.k === '('); };

  function expr(): Node {
    let a = term();
    while (isOp('+') || isOp('-')) {
      const o = (tk[i++] as { o: '+' | '-' }).o;
      a = { t: 'op', o, a, b: term() };
    }
    return a;
  }
  function term(): Node {
    let a = unary();
    for (;;) {
      if (isOp('*') || isOp('/')) {
        const o = (tk[i++] as { o: '*' | '/' }).o;
        a = { t: 'op', o, a, b: unary() };
      } else if (startsFactor()) {
        a = { t: 'op', o: '*', a, b: power() };
      } else return a;
    }
  }
  function unary(): Node {
    if (isOp('-')) { i++; return { t: 'neg', a: unary() }; }
    if (isOp('+')) { i++; return unary(); }
    return power();
  }
  function power(): Node {
    const a = primary();
    if (isOp('^')) { i++; return { t: 'op', o: '^', a, b: unary() }; }
    return a;
  }
  function primary(): Node {
    const t = peek();
    if (!t) throw new SvarFejl('Svaret slutter for tidligt.');
    i++;
    if (t.k === 'num') return { t: 'num', v: t.v, s: t.s };
    if (t.k === 'var') return { t: 'var', n: t.n };
    if (t.k === 'sqrt') return { t: 'sqrt', a: power() };
    if (t.k === '(') {
      const a = expr();
      if (peek()?.k !== ')') throw new SvarFejl('Der mangler en slutparentes.');
      i++;
      return { t: 'par', a };
    }
    throw new SvarFejl(t.k === ')' ? 'Der er en slutparentes for meget.' : 'Der står to regnetegn efter hinanden.');
  }
  const n = expr();
  if (i < tk.length) throw new SvarFejl(tk[i].k === ')' ? 'Der er en slutparentes for meget.' : 'Svaret kan ikke læses helt.');
  return n;
}

const uden = (n: Node): Node => (n.t === 'par' ? uden(n.a) : n);

export function regn(n: Node, env: Record<string, number>): number {
  switch (n.t) {
    case 'num': return n.v;
    case 'var':
      if (!(n.n in env)) throw new SvarFejl(`Variablen ${n.n} indgår ikke i opgaven.`);
      return env[n.n];
    case 'neg': return -regn(n.a, env);
    case 'par': return regn(n.a, env);
    case 'sqrt': return Math.sqrt(regn(n.a, env));
    case 'op': {
      const a = regn(n.a, env), b = regn(n.b, env);
      return n.o === '+' ? a + b : n.o === '-' ? a - b : n.o === '*' ? a * b : n.o === '/' ? a / b : Math.pow(a, b);
    }
  }
}

export function variable(n: Node, ud = new Set<string>()): Set<string> {
  if (n.t === 'var') ud.add(n.n);
  else if (n.t === 'neg' || n.t === 'sqrt' || n.t === 'par') variable(n.a, ud);
  else if (n.t === 'op') { variable(n.a, ud); variable(n.b, ud); }
  return ud;
}

// Antal tal og bogstaver i udtrykket (et mål for, hvor reduceret det er).
export function blade(n: Node): number {
  if (n.t === 'num' || n.t === 'var') return 1;
  if (n.t === 'op') return blade(n.a) + blade(n.b);
  return blade(n.a);
}

const erSum = (n: Node) => { const m = uden(n.t === 'neg' ? n.a : n); return m.t === 'op' && (m.o === '+' || m.o === '-'); };

// Ganget helt ud: ingen sum står i et produkt, en potens eller under en rod.
export function udfoldet(n: Node): boolean {
  const m = uden(n);
  if (m.t === 'op') {
    if ((m.o === '*' || m.o === '^') && (erSum(m.a) || erSum(m.b))) return false;
    if (m.o === '/' && erSum(m.a)) return false;
    return udfoldet(m.a) && udfoldet(m.b);
  }
  if (m.t === 'sqrt') return !erSum(m.a) && udfoldet(m.a);
  if (m.t === 'neg') return udfoldet(m.a);
  return true;
}

// Faktoriseret: øverst et produkt, en potens eller en brøk (ikke en sum).
export const faktoriseret = (n: Node) => !erSum(n);

// TeX til forhåndsvisningen under svarfeltet.
export function tex(n: Node): string {
  const p = (x: Node) => tex(x);
  switch (n.t) {
    case 'num': return n.s;
    case 'var': return n.n;
    case 'neg': return '-' + p(n.a);
    case 'par': return `\\left(${p(n.a)}\\right)`;
    case 'sqrt': return `\\sqrt{${p(uden(n.a))}}`;
    case 'op':
      if (n.o === '/') return `\\frac{${p(uden(n.a))}}{${p(uden(n.b))}}`;
      if (n.o === '^') return `{${p(n.a)}}^{${p(uden(n.b))}}`;
      if (n.o === '*') {
        const b = uden(n.b);
        const usynlig = (b.t === 'var' || b.t === 'sqrt' || n.b.t === 'par' || (b.t === 'op' && b.o === '^' && uden(b.a).t === 'var')) && uden(n.a).t !== 'neg';
        return p(n.a) + (usynlig ? '' : ' \\cdot ') + p(n.b);
      }
      return `${p(n.a)} ${n.o} ${p(n.b)}`;
  }
}

const PKT = PUNKTER as Record<string, number>[];

// Løsninger: "ingen", "alle", eller en liste af tal/talsæt. vars = opgavens ubekendte, fx ['x'] eller ['x', 'y'].
export type Loesninger = 'alle' | number[][];

function delTopniveau(s: string, sep: RegExp): string[] {
  const ud: string[] = [];
  let dybde = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(' || c === '[' || c === '{') dybde++;
    else if (c === ')' || c === ']' || c === '}') dybde--;
    else if (dybde === 0) {
      const m = sep.exec(s.slice(i));
      if (m && m.index === 0) { ud.push(s.slice(start, i)); i += m[0].length - 1; start = i + 1; }
    }
  }
  ud.push(s.slice(start));
  return ud.map((x) => x.trim()).filter(Boolean);
}

const tal = (s: string): number => {
  const n = parse(s);
  if (variable(n).size) throw new SvarFejl('En løsning skal være et tal, fx −3, 5/2 eller 1+√2.');
  return regn(n, {});
};

export function parseLoesninger(input: string, vars: string[]): { v: Loesninger; tex: string } {
  const s = input.trim().toLowerCase().replace(/[−–]/g, '-');
  if (/^(ingen|∅|tom)/.test(s)) return { v: [], tex: '\\text{ingen løsninger}' };
  if (/^(alle|uendel)/.test(s)) return { v: 'alle', tex: vars.length > 1 ? '\\text{uendeligt mange løsninger}' : '\\text{alle tal er løsninger}' };
  // Dele: adskilt af ; "og" "eller" "∨", og for én ubekendt også af komma efterfulgt af mellemrum eller "x=".
  const sep = vars.length === 1 ? /^(;|\s+og\s+|\s+eller\s+|∨|,(?=\s|[a-z]\s*=))/ : /^(;|\s+og\s+|\s+eller\s+|∨)/;
  const dele = delTopniveau(s, sep);
  if (!dele.length) throw new SvarFejl('Skriv løsningerne, fx −3; 2.');
  const v: number[][] = [];
  const texDele: string[] = [];
  for (const d0 of dele) {
    let d = d0;
    if (vars.length === 1) {
      d = d.replace(new RegExp(`^${vars[0]}\\s*=`), '').trim();
      const x = tal(d);
      v.push([x]);
      texDele.push(`${vars[0]} = ${tex(parse(d))}`);
      continue;
    }
    // Flere ubekendte: (1, 2) eller x = 1, y = 2.
    let stk: string[];
    const m = /^\((.*)\)$/.exec(d);
    if (m && !/=/.test(m[1])) {
      stk = delTopniveau(m[1], /^[,;]/);
    } else {
      const par = delTopniveau(d.replace(/^\((.*)\)$/, '$1'), /^(,|\s+og\s+)/);
      const kort: Record<string, string> = {};
      for (const p of par) {
        const mm = /^([a-z])\s*=\s*(.+)$/.exec(p);
        if (!mm) throw new SvarFejl(`Skriv et talsæt som (1, 2) eller ${vars.map((x, i) => `${x} = ${i + 1}`).join(', ')}.`);
        kort[mm[1]] = mm[2];
      }
      stk = vars.map((x) => { if (!(x in kort)) throw new SvarFejl(`Der mangler en værdi for ${x}.`); return kort[x]; });
    }
    if (stk.length !== vars.length) throw new SvarFejl(`Hvert talsæt skal have ${vars.length} tal: (${vars.join(', ')}).`);
    v.push(stk.map(tal));
    texDele.push(`\\left(${stk.map((x) => tex(parse(x))).join(', ')}\\right)`);
  }
  return { v, tex: texDele.join(vars.length === 1 ? ' \\;\\text{ eller }\\; ' : ',\\; ') };
}

// Tjekker formen og regner svaret ud, klar til r2_check. form: 'udfoldet' | 'faktoriseret' | 'reduceret:<n>' (udtryk)
// eller de ubekendte, fx 'x' / 'x,y' (løsninger).
export function forbered(type: Svartype, form: string | null, input: string): { vaerdier: number[] | Loesninger; tex: string } {
  if (type === 'loesninger') {
    const r = parseLoesninger(input, (form || 'x').split(','));
    return { vaerdier: r.v, tex: r.tex };
  }
  const n = parse(input);
  const vaerdier = PKT.map((p) => regn(n, p));
  if (vaerdier.some((x) => !Number.isFinite(x))) throw new SvarFejl('Udtrykket kan ikke regnes ud (deler du med 0?).');
  for (const f of (form || '').split(',').filter(Boolean)) {
    if (f === 'udfoldet' && !udfoldet(n)) throw new SvarFejl('Gang alle parenteser ud.');
    if (f === 'faktoriseret' && !faktoriseret(n)) throw new SvarFejl('Skriv svaret som et produkt (faktoriseret).');
    if (f.startsWith('reduceret:') && blade(n) > Number(f.slice(10)) + 1) throw new SvarFejl('Reducér udtrykket mere: skriv det så kort som muligt.');
  }
  return { vaerdier, tex: tex(n) };
}
