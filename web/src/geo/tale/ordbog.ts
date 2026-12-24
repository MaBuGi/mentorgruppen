// Tale → geometri, trin 1: ordene. Teksten (fra talegenkenderen eller tekstfeltet) bliver til en normaliseret sætning,
// som fortolk.ts kan læse: bogstaver samles til navne i kantede parenteser, tal bliver til #tal, synonymer til ét ord,
// og fyldord forsvinder. "let a be c be a triangle" → "[A B C] be triangle". Ren logik uden React (test/geo_tale.test.mjs).

export type Tok = { l: string } | { n: number } | { w: string };

export const NATO: Record<string, string> = {
  alpha: 'A', alfa: 'A', bravo: 'B', charlie: 'C', delta: 'D', echo: 'E', foxtrot: 'F', golf: 'G', hotel: 'H', india: 'I', juliet: 'J',
  kilo: 'K', lima: 'L', mike: 'M', november: 'N', oscar: 'O', papa: 'P', quebec: 'Q', romeo: 'R', sierra: 'S', tango: 'T', uniform: 'U',
  victor: 'V', whiskey: 'W', yankee: 'Y', zulu: 'Z',
};
export const TAL: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const BROEK: Record<string, number> = { half: 2, halves: 2, third: 3, thirds: 3, quarter: 4, quarters: 4, fourth: 4, fourths: 4, fifth: 5, fifths: 5 };

// Ord, der står foran et navn: efter dem er "a" og "be" bogstaver.
const FORAN = new Set(('through from of around about at to on in by with and point points center segment line ray angle triangle circle square rectangle '
  + 'rhombus parallelogram trapezoid quadrilateral kite connect join extend reflect multiply foot sub vertex side equals congruent similar called label '
  + 'name it draw double triple halve mark bisect text parallel perpendicular radius diameter length arc delete over plus minus times').split(' '));
// Navneord og tillægsord: et "a" lige foran er en artikel.
const NAVNEORD = new Set(('triangle point line segment ray circle square rectangle rhombus parallelogram trapezoid trapezium kite quadrilateral quad polygon '
  + 'right isosceles equilateral scalene acute obtuse general random cyclic regular pentagon hexagon tangent chord diameter radius median altitude bisector '
  + 'new half third quarter fourth fifth factor scale perpendicular parallel midpoint text common straight big small little').split(' '));
// Alle andre ord, vi kender (så "abc" på tastaturet kan kendes som bogstaver).
const KENDTE = new Set([...FORAN, ...NAVNEORD, ...Object.keys(NATO), ...Object.keys(TAL), ...Object.keys(BROEK), ...(
  'sine cosine let be is are the an a please now make create put place then also its this that one other first second last undo redo clear all go back '
  + 'play stop end write note text sin cos tan pi phi psi rho tau eta mu nu xi chi beta gamma theta omega sigma lambda epsilon squared cubed root power '
  + 'mid ortho circum cent sent roid bi two not less than or so we us me can you add okay ok um uh hey just want have give mark ab bisect scale mirror meet cross '
  + 'for call into both side edge if then thus since because length area arc has my off out up down prime double triple halve oh new onto inside erase reset '
  + 'draw drop take find show pass each every open close done name label them they their there here when where will do does equal exactly').split(' ')]);
KENDTE.add('axis'); KENDTE.delete('ab');

const erOrd = (t: Tok | undefined, ...ws: string[]) => !!t && 'w' in t && ws.includes(t.w);
const L = (l: string): Tok => ({ l });

// Tekst → tokens. Store bogstaver (fra tekstfeltet) er altid navne; det talte "a" og "be" afgøres af sammenhængen.
export function tokens(tekst: string): Tok[] {
  const raa: Tok[] = [];
  const rent = tekst.replace(/[’´`′]/g, "'").replace(/−/g, '-').replace(/°/g, ' degrees ').replace(/\[unk\]/g, ' ');
  for (const m of rent.matchAll(/\d+(?:[.,]\d+)?|[A-Za-z](?:_\d+)?(?:'+)?(?=[A-Z_])|[A-Za-z]+(?:-[a-z]+)?(?:_\d+)?(?:'+(?!s\b))?|[-+/=]/g)) {
    const s = m[0];
    if (/^\d/.test(s)) { raa.push({ n: Number(s.replace(',', '.')) }); continue; }
    if (/^[-+/=]$/.test(s)) { raa.push({ w: { '-': 'minus', '+': 'plus', '/': 'over', '=': 'equals' }[s]! }); continue; }
    const navn = /^([A-Z])((?:_\d+)?'*)$/.exec(s);
    if (navn && !(s === 'A' && /^A [a-z]/.test(rent.slice(m.index)) && NAVNEORD.has(/^A ([a-z]+)/.exec(rent.slice(m.index))?.[1] ?? ''))) { raa.push(L(s)); continue; }
    const lille = s.toLowerCase();
    const blokke = /^[A-Z]{2,}(_\d+)?'*$/.test(s) && !KENDTE.has(lille);
    const ukendt = /^[a-z]{2,4}'*$/.test(s) && !KENDTE.has(lille.replace(/'/g, ''));
    if (blokke || ukendt) for (const x of s.toUpperCase().matchAll(/[A-Z](?:_\d+)?'*/g)) raa.push(L(x[0]));
    else if (lille.length === 1 && lille !== 'a') raa.push(L(lille.toUpperCase()));
    else raa.push({ w: lille });
  }

  // "B as in bravo" og bravo → B; "double u" → W.
  const t: Tok[] = [];
  for (let i = 0; i < raa.length; i++) {
    const x = raa[i];
    const n3 = raa[i + 3];
    if (erOrd(raa[i + 1], 'as') && erOrd(raa[i + 2], 'in') && n3 && 'w' in n3 && NATO[n3.w]) { t.push(L(NATO[n3.w])); i += 3; continue; }
    if ('w' in x && x.w !== 'alpha' && x.w !== 'delta' && NATO[x.w]) { t.push(L(NATO[x.w])); continue; }
    if ('w' in x && x.w === 'oh') { t.push(L('O')); continue; }
    t.push(x);
  }

  // Et kort A høres let som "the" eller "to": mellem to bogstaver og lige efter multiply er det A.
  for (let i = 1; i + 1 < t.length; i++) {
    const f = t[i - 1], n = t[i + 1];
    if ((erOrd(t[i], 'the') && ('l' in f || erOrd(f, 'be')) && 'l' in n && !erOrd(t[i + 2], 'be')) || (erOrd(t[i], 'to') && erOrd(f, 'multiply') && 'l' in n)) t[i] = L('A');
  }
  // Q høres som "to": "in to R" → QR, "triangle P to R" → PQR.
  for (let i = 1; i + 1 < t.length; i++) {
    if (erOrd(t[i], 'to') && 'l' in t[i + 1] && (erOrd(t[i - 1], 'in', 'plus', 'over', 'equals', 'triangle') || ('l' in t[i - 1] && erOrd(t[i - 2], 'triangle')))) t[i] = L('Q');
  }
  if (erOrd(t[0], 'plus')) t[0] = { w: 'text' };
  if (erOrd(t[0], 'the') && t[1] && 'l' in t[1] && t[1].l === 'B' && t.some((x) => erOrd(x, 'is')) && !erOrd(t[2], 'is')) t[0] = L('A'); // "the b c d is …"

  // Det talte "a" (artikel eller A) og "be" (verbet eller B).
  const ud: Tok[] = [];
  let let_ = -99, verbum = false;
  for (let i = 0; i < t.length; i++) {
    const x = t[i], f = ud[ud.length - 1], n = t[i + 1];
    if (!('w' in x)) { ud.push(x); continue; }
    const efterBogstav = !!f && 'l' in f;
    const nBogstav = !!n && ('l' in n || erOrd(n, 'be', 'a'));
    // "the m be the midpoint": let hørt som the.
    if (x.w === 'let' || (x.w === 'the' && n && 'l' in n && (erOrd(t[i + 2], 'be') || (t[i + 2] && 'l' in t[i + 2])))) { let_ = i; verbum = false; ud.push({ w: 'let' }); continue; }
    if (x.w === 'is' || x.w === 'are') { verbum = true; ud.push({ w: 'be' }); continue; }
    if (x.w === 'be') {
      const harLet = i - let_ < 12;
      const artikel = erOrd(n, 'the', 'an') || (erOrd(n, 'a') && !!t[i + 2] && 'w' in t[i + 2] && NAVNEORD.has((t[i + 2] as { w: string }).w));
      const bogstavNu = n && ('l' in n || (erOrd(n, 'be') || (erOrd(n, 'a') && !artikel && !!t[i + 2])));
      if (efterBogstav && !verbum && (artikel || (harLet && !bogstavNu))) { verbum = true; ud.push(x); continue; }
      if (efterBogstav || nBogstav || (f && 'w' in f && FORAN.has(f.w)) || erOrd(f, 'let')) { ud.push(L('B')); continue; }
      ud.push(x); continue;
    }
    if (x.w === 'a') {
      const foerNavneord = !!n && 'w' in n && NAVNEORD.has(n.w);
      const foran = !!f && 'w' in f && FORAN.has(f.w);
      if (foerNavneord && !efterBogstav && !(foran && erOrd(n, 'parallel', 'perpendicular'))) { ud.push(x); continue; } // artikel
      if (n && 'n' in n) continue;
      if (efterBogstav || nBogstav || foran || erOrd(f, 'let')) ud.push(L('A'));
      continue;
    }
    ud.push(x);
  }

  // A prime → A', A sub one → A_1.
  const v: Tok[] = [];
  for (let i = 0; i < ud.length; i++) {
    const x = ud[i], f = v[v.length - 1];
    if (f && 'l' in f && erOrd(x, 'prime')) { v[v.length - 1] = L(f.l + "'"); continue; }
    if (f && 'l' in f && erOrd(x, 'double') && erOrd(ud[i + 1], 'prime')) { v[v.length - 1] = L(f.l + "''"); i++; continue; }
    const n = ud[i + 1];
    const tal = n && ('n' in n ? n.n : 'w' in n ? TAL[n.w] : undefined);
    if (f && 'l' in f && erOrd(x, 'sub') && tal !== undefined) { v[v.length - 1] = L(`${f.l}_${tal}`); i++; continue; }
    v.push(x);
  }
  return v;
}

// Talord → tal: "minus one half" → -0.5, "three over two" → 1.5, "one point five" → 1.5, "two thirds", "a hundred".
export function medTal(t: Tok[]): Tok[] {
  const ud: Tok[] = [];
  const tal = (x: Tok | undefined) => (!x ? undefined : 'n' in x ? x.n : 'w' in x ? TAL[x.w] : undefined);
  for (let i = 0; i < t.length; i++) {
    let j = i, tegn = 1;
    if (erOrd(t[j], 'minus', 'negative')) { tegn = -1; j++; }
    let v = tal(t[j]);
    const b = t[j];
    if (v === undefined && b && 'w' in b && BROEK[b.w] && b.w !== 'second') { ud.push({ n: tegn / BROEK[b.w] }); i = j; continue; }
    if (v === undefined) { ud.push(t[i]); continue; }
    if (v >= 20 && v < 100 && v % 10 === 0) { const e = tal(t[j + 1]); if (e !== undefined && e > 0 && e < 10 && !('n' in t[j])) { v += e; j++; } }
    if (erOrd(t[j + 1], 'hundred')) { v *= 100; j++; const e = tal(t[j + 1]); if (e !== undefined && e < 100) { v += e; j++; } }
    if (erOrd(t[j + 1], 'point')) { // decimaler
      let s = '', k = j + 2;
      while (tal(t[k]) !== undefined && tal(t[k])! < 10) s += tal(t[k++]);
      if (s) { v = Number(`${v}.${s}`); j = k - 1; }
    }
    const n = t[j + 1];
    if (erOrd(n, 'over') && tal(t[j + 2])) { v /= tal(t[j + 2])!; j += 2; }
    else if (n && 'w' in n && BROEK[n.w]) { v /= BROEK[n.w]; j++; }
    else if (erOrd(n, 'and') && erOrd(t[j + 2], 'half')) { v += 0.5; j += 2; }
    ud.push({ n: tegn * v }); i = j;
  }
  return ud;
}

const FYLD = new Set(('let please now the an a construct make create put place consider we have us me my given so okay ok um uh hey want can you just new some '
  + 'there also straight common general random big small little add give show find take us').split(' '));
// Synonymer på den normaliserede sætning; rækkefølgen betyder noget.
const SYN: [RegExp, string][] = ([
  ['right angled', 'right'], ['centre', 'center'], ['centered', 'center'], ['centers', 'center'], ['circles', 'circle'],
  ['(?:circum|circumscribed) circles?', 'circumcircle'], ['(?:in|inscribed) circles?', 'incircle'], ['circum center', 'circumcenter'], ['in center', 'incenter'],
  ['(?:circumcentre)', 'circumcenter'], ['incentre', 'incenter'], ['orthocentre|ortho center', 'orthocenter'],
  ['(?:cent|sent) roid|center of (?:mass|gravity)', 'centroid'], ['(?:bi|by|buy) sectors?|bisectors', 'bisector'], ['mid points?|midpoints', 'midpoint'],
  ['(?:that |which )?(?:passing|passes|going|goes|pass) through', 'through'], ['quad', 'quadrilateral'], ['trapezium', 'trapezoid'], ['cycling', 'cyclic'],
  ['inscribed quadrilateral', 'cyclic quadrilateral'], ['concyclic', 'cyclic'], ['power line', 'radical axis'], ['heights?', 'altitude'], ['altitudes', 'altitudes'],
  ['scale|dilate|enlarge', 'multiply'], ['about', 'around'], ['mirror', 'reflect'], ['side|edge|line segment|chord', 'segment'], ['sides|edges', 'segment'],
  ['erase|remove', 'delete'], ['join', 'connect'], ['(?:that|which) be', ''], ['tangents', 'tangent'], ['perpendiculars', 'perpendicular'], ['normal', 'perpendicular'],
  ['perpendicular line', 'perpendicular'], ['parallel line', 'parallel'], ['tangent line', 'tangent'], ['orthogonal', 'perpendicular'],
  ['foot of (?:perpendicular|altitude)', 'foot'], ['intersections', 'intersection'], ['intersections? points?|points? of intersection', 'intersection'],
  ['meets|crosses|intersects|cross', 'meet'], ['its|of it', ''], ['pair', ''], ['both', ''], ['two circle', 'circle'], ['call it|named|call|name it|label it|name|label', 'called'],
  ['onto', 'on'], ['by to', 'by #2'], ['by for', 'by #4'],
] as [string, string][]).map(([a, b]) => [new RegExp(`(?<=^| )(?:${a})(?= |$)`, 'g'), b]);

// Det hørte, som det skal stå på skærmen: "let a be c be a triangle" → "let ABC be a triangle".
export function paent(tekst: string): string {
  const ud: string[] = [];
  let g = '';
  for (const x of tokens(tekst)) {
    if ('l' in x) { g += x.l; continue; }
    if (g) { ud.push(g); g = ''; }
    ud.push('n' in x ? String(x.n) : x.w);
  }
  if (g) ud.push(g);
  return ud.join(' ').replace(/\b(circum|in|ortho) (circle|center)\b/g, '$1$2').replace(/\bbi sector/g, 'bisector').replace(/\bcent roid/g, 'centroid');
}

// Et bogstav, genkenderen har slugt: "triangle D F" kan kun være DEF, og "angle B C" kan kun være ABC.
const nr = (x: string) => (/^[A-Z]$/.test(x) ? x.charCodeAt(0) : NaN);
function fyld(n: string[], antal: number): string[] {
  if (n.length !== antal - 1) return n;
  for (let i = 0; i + 1 < n.length; i++) if (nr(n[i + 1]) - nr(n[i]) === 2) return [...n.slice(0, i + 1), String.fromCharCode(nr(n[i]) + 1), ...n.slice(i + 1)];
  return n[0] === 'B' && n.every((x, i) => nr(x) === 66 + i) ? ['A', ...n] : n;
}
const gr = (s: string, antal: number) => `[${fyld(s.split(' '), antal).join(' ')}]`;
function ret(s: string): string {
  return s
    .replace(/((?:triangle|angle|(?<!perpendicular )bisector of|circumcircle of|incircle of) )\[([^\]]+)\]/g, (_, a: string, n: string) => a + gr(n, 3))
    .replace(/^\[([^\]]+)\](?= be (?:cyclic|square|rectangle|rhombus|parallelogram|trapezoid|kite|quadrilateral))/, (_, n: string) => gr(n, 4))
    .replace(/^(perpendicular|altitude|foot) from (?:at )?\[(\S+) (\S+ \S+)\]$/, '$1 from [$2] to [$3]')
    .replace(/^(perpendicular|altitude|foot) from to \[B C\]$/, '$1 from [A] to [B C]')
    .replace(/center over \[/, 'center [O] through [')
    .replace(/^(tangent (?:to )?(?:circle|circumcircle|incircle)) \[A (\S+)\]$/, '$1 at [$2]')
    .replace(/^(reflect .+?) and (?=(?:line |segment )?\[\S+ \S+\]$)/, '$1 in ')
    .replace(/(intersection of \[\S+ \S+\] and )\[\S+ (\S+ \S+)\]/, '$1[$2]')
    .replace(/^segment \[P\] (?:to|#2)$/, 'segment [P Q]');
}
// Det samme i "text …", hvor ordene bruges, som de er.
function retRaa(t: Tok[]): Tok[] {
  const ud: Tok[] = [];
  for (let i = 0; i < t.length;) {
    let j = i;
    while (t[j] && 'l' in t[j]) j++;
    if (j === i) { ud.push(t[i++]); continue; }
    const f = t[i - 1], n = t.slice(i, j).map((x) => (x as { l: string }).l);
    ud.push(...(erOrd(f, 'triangle', 'angle') || (erOrd(f, 'to') && erOrd(t[i - 2], 'congruent', 'similar')) ? fyld(n, 3) : n).map(L));
    i = j;
  }
  return ud;
}

export type Saetning = { s: string; raa: Tok[] };
// Den normaliserede sætning. `raa` er tokens før synonymer (til "text …", hvor alle ord skal med).
export function normaliser(tekst: string): Saetning {
  const raa = tokens(tekst);
  const ud: string[] = [];
  let gruppe: string[] = [];
  const luk = () => { if (gruppe.length) ud.push(`[${gruppe.join(' ')}]`); gruppe = []; };
  for (const x of medTal(raa)) {
    if ('l' in x) { gruppe.push(x.l); continue; }
    if ('w' in x && NATO[x.w]) { gruppe.push(NATO[x.w]); continue; } // alpha og delta er kun græske i "text …"
    if ('w' in x && FYLD.has(x.w)) { if (x.w === 'let') luk(); continue; }
    luk();
    ud.push('n' in x ? `#${x.n}` : x.w);
  }
  luk();
  let s = ud.join(' ');
  for (const [a, b] of SYN) s = s.replace(a, b);
  s = s.replace(/ +/g, ' ').trim()
    .replace(/(intersection of (?:(?! (?:and|with) ).)+) in (?=[[a-z])/, '$1 and ') // "and" hørt som "in"
    .replace(/ and to (?=\[)/g, ' and ').replace(/ and and /g, ' and ');
  return { s: ret(s), raa: retRaa(raa) };
}
