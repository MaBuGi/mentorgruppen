// Tale på tegnebrættet (web/src/geo/tale): sætning → kommandoer → geometri, LaTeX-tekster og sætninger ord for ord.
// Kør: node --test test/geo_tale.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../web/src/geo/kernel.ts';
import { fortolk } from '../web/src/geo/tale/fortolk.ts';
import { udfoerAlle } from '../web/src/geo/tale/udfoer.ts';
import { Session } from '../web/src/geo/tale/session.ts';

const scene = { v: 1, view: [-8, -5, 8, 5], ops: [], gitter: true };
const near = (a, b, e = 1e-6) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < e, `${a} ≠ ${b}`);

// Et bræt som GeoFigur, men uden React.
function braet(sc = scene) {
  let egne = [], fortryd = [], gendan = [], kald = 0;
  const b = {
    scene: sc, egne: () => egne,
    saet: (nye, foerst, grund) => { if (foerst) { fortryd.push(grund); gendan = []; } egne = nye; kald++; },
    annuller: (grund) => { egne = grund; fortryd.pop(); },
    fortryd: () => { if (!fortryd.length) return false; gendan.push(egne); egne = fortryd.pop(); return true; },
    gendan: () => { if (!gendan.length) return false; fortryd.push(egne); egne = gendan.pop(); return true; },
    ryd: () => { fortryd.push(egne); egne = []; }, afspil: () => {},
  };
  const s = new Session(b);
  const pt = (n) => { const o = egne.find((x) => x.t === 'pt' && !x.skjult && x.navn === n); assert.ok(o, `intet punkt ${n}`); return [o.x, o.y]; };
  const sig = (t) => { const r = s.slut(t); return r; };
  const ok = (t) => { const r = sig(t); assert.equal(r.status, 'tegnet', `"${t}": ${r.status} ${r.besked ?? ''}`); assert.equal(r.besked, undefined, `"${t}": ${r.besked}`); return r; };
  return { b, s, pt, sig, ok, slags: (t) => egne.filter((o) => o.t === t), fig: () => new K.Fig(sc, [...sc.ops, ...egne]),
    get egne() { return egne; }, get trin() { return fortryd.length; }, get kald() { return kald; } };
}
const paaCirkel = (b, p, c = b.fig().cirkler.at(-1)) => assert.ok(Math.abs(K.dist(p, c.c) - c.r) < 1e-6, 'ikke på cirklen');
const inde = (b) => { for (const o of b.egne) if (o.t === 'pt' && !o.skjult) assert.ok(Math.abs(o.x) < 8 && Math.abs(o.y) < 5, `${o.navn} uden for brættet: ${o.x},${o.y}`); };
// Alle strenge vinkelrette/parallelle
const retn = (b, i = -1) => K.retning(b.fig().rette.at(i));

test('en trekant på mange måder', () => {
  for (const s of ['let a b c be a triangle', 'let a be c be a triangle', 'the a b c be the triangle', 'Let ABC be a triangle.', 'let abc be a triangle',
    'draw triangle a b c', 'triangle ABC', 'a b c is a triangle', 'okay now draw a triangle a b c please', 'alpha bravo charlie triangle', 'please construct a triangle ABC']) {
    const b = braet(); b.ok(s);
    assert.deepEqual(b.slags('pt').map((o) => o.navn), ['A', 'B', 'C'], s);
    assert.equal(b.slags('poly').length, 1); inde(b);
  }
});

test('særlige trekanter og firkanter har de rigtige egenskaber', () => {
  const v = (a, b, c) => K.dot(K.sub(a, b), K.sub(c, b));
  let b = braet(); b.ok('let a b c be a right triangle'); assert.ok(Math.abs(v(b.pt('A'), b.pt('C'), b.pt('B'))) < 1e-9); assert.equal(b.slags('ang').length, 1);
  b = braet(); b.ok('right triangle p q r with right angle at q'); assert.ok(Math.abs(v(b.pt('P'), b.pt('Q'), b.pt('R'))) < 1e-9);
  b = braet(); b.ok('let a b c be an isosceles triangle'); assert.ok(Math.abs(K.dist(b.pt('A'), b.pt('B')) - K.dist(b.pt('A'), b.pt('C'))) < 1e-9);
  b = braet(); b.ok('equilateral triangle a b c'); assert.ok(Math.abs(K.dist(b.pt('A'), b.pt('B')) - K.dist(b.pt('B'), b.pt('C'))) < 1e-9);
  b = braet(); b.ok('a b c d is a cyclic quadrilateral'); for (const n of 'ABCD') paaCirkel(b, b.pt(n)); assert.equal(b.slags('circ').length, 1);
  b = braet(); b.ok('let a b c be a triangle'); b.ok('let a b c d be a cyclic quadrilateral'); paaCirkel(b, b.pt('D'));
  // D ligger på buen CA, som B ikke ligger på: ABCD er ikke overkrydset.
  { const o = K.omkreds(b.pt('A'), b.pt('B'), b.pt('C')); const r = K.cykliskOrden(o.c, ['A', 'B', 'C', 'D'].map(b.pt)); const i = r.indexOf(0); assert.equal(r[(i + 2) % 4], 2); }
  b = braet(); b.ok('let a b c d be a square'); near(K.add(b.pt('A'), b.pt('C')), K.add(b.pt('B'), b.pt('D')));
  b = braet(); b.ok('segment a b'); b.ok('square a b c d'); near(K.add(b.pt('A'), b.pt('C')), K.add(b.pt('B'), b.pt('D'))); assert.ok(Math.abs(v(b.pt('A'), b.pt('B'), b.pt('C'))) < 1e-9); inde(b);
  b = braet(); b.ok('triangle a b c'); b.ok('parallelogram a b c d'); near(K.add(b.pt('A'), b.pt('C')), K.add(b.pt('B'), b.pt('D')));
  for (const f of ['rectangle', 'rhombus', 'trapezoid', 'kite', 'quadrilateral', 'parallelogram']) { b = braet(); b.ok(`${f} a b c d`); assert.equal(b.slags('poly')[0].pts.length, 4); }
  for (const [f, n] of [['regular pentagon a b c d e', 5], ['hexagon a b c d e f', 6]]) { b = braet(); b.ok(f); assert.equal(b.slags('poly')[0].pts.length, n); }
});

test('linjer: parallel, vinkelret, midtnormal, vinkelhalvering, forlæng', () => {
  const b = braet(); b.ok('triangle a b c');
  const AB = K.sub(b.pt('B'), b.pt('A')), BC = K.sub(b.pt('C'), b.pt('B'));
  b.ok('the line through c parallel to a b'); assert.ok(Math.abs(K.cross(retn(b), AB)) < 1e-9);
  b.ok('perpendicular from a to b c'); assert.ok(Math.abs(K.dot(retn(b), BC)) < 1e-9);
  b.ok('draw the perpendicular bi sector of a b'); assert.ok(Math.abs(K.dot(retn(b), AB)) < 1e-9);
  b.ok('angle bi sector of be a c');
  { const u = retn(b), A = b.pt('A'); assert.ok(Math.abs(K.dot(u, K.retning({ p: A, q: b.pt('B') })) - K.dot(u, K.retning({ p: A, q: b.pt('C') }))) < 1e-9); }
  b.ok('bisect angle b'); b.ok('extend a b'); assert.ok(b.slags('line').some((o) => o.stiplet));
  b.ok('draw p q'); b.ok('line p r'); b.ok('ray from q to r'); b.ok('connect p and r');
  b.ok('parallel to b c through a');
});

test('punkter: midtpunkt, på en kurve, skæringer, fodpunkt og centre', () => {
  const b = braet(); b.ok('triangle a b c'); const [A, B, C] = 'ABC'.split('').map(b.pt);
  b.ok('let m be the midpoint of a b'); near(b.pt('M'), K.mul(K.add(A, B), 0.5));
  b.ok('the n be the midpoint of a c'); near(b.pt('N'), K.mul(K.add(A, C), 0.5));
  b.ok('let p be a point on b c'); assert.ok(Math.abs(K.cross(K.sub(b.pt('P'), B), K.sub(C, B))) < 1e-9);
  b.ok('let d be the foot of the altitude from a to b c'); near(b.pt('D'), K.fodpunkt(A, B, C));
  b.ok('let h be the ortho center of a b c'); near(b.pt('H'), K.hoejdepunkt(A, B, C));
  b.ok('centroid called g'); near(b.pt('G'), K.mul(K.add(K.add(A, B), C), 1 / 3));
  b.ok('let i be the in center'); near(b.pt('I'), K.indkreds(A, B, C).c);
  b.ok('let x be the circumcenter of the triangle'); near(b.pt('X'), K.omkreds(A, B, C).c);
  b.ok('let t be a point on the circum circle'); paaCirkel(b, b.pt('T'));
  b.ok('let s be the intersection of a p in c m'); assert.ok(Math.abs(K.cross(K.sub(b.pt('S'), A), K.sub(b.pt('P'), A))) < 1e-6);
  b.ok('let q be the intersection of line a p and the circum circle'); paaCirkel(b, b.pt('Q'));
  assert.match(b.sig('let m be the midpoint of b c').besked, /allerede et punkt M/);
});

test('cirkler, tangenter, radikalakse', () => {
  let b = braet(); b.ok('triangle a b c'); b.ok('draw the circum circle'); for (const n of 'ABC') paaCirkel(b, b.pt(n));
  b.ok('and its in circle'); assert.equal(b.slags('circ').length, 2);
  b.ok('radical axis of the circum circle and the in circle');
  b.ok('tangent to the circum circle at a');
  { const o = K.omkreds(...'ABC'.split('').map(b.pt)); assert.ok(Math.abs(K.dot(retn(b), K.sub(b.pt('A'), o.c))) < 1e-9); }
  b = braet(); b.ok('circle with center o through a'); assert.ok(Math.abs(K.dist(b.pt('O'), b.pt('A')) - b.fig().cirkler[0].r) < 1e-9);
  b.ok('point p'); if (K.dist(b.pt('P'), b.pt('O')) > b.fig().cirkler[0].r) { b.ok('the tangents from p to the circle'); assert.equal(b.slags('line').length, 2); }
  b.ok('tangent at t'); paaCirkel(b, b.pt('T'));
  b = braet(); b.ok('circle with center o and radius three'); assert.equal(b.fig().cirkler[0].r, 3);
  b.ok('circle with diameter a b'); b.ok('radical axis of the two circles');
  b = braet(); b.ok('circle through a b c'); for (const n of 'ABC') paaCirkel(b, b.pt(n));
  b = braet(); b.ok('circum circle of a b c with center o'); near(b.pt('O'), K.omkreds(...'ABC'.split('').map(b.pt)).c);
  b = braet(); b.ok('triangle a b c'); b.ok('altitudes'); b.ok('medians of the triangle'); assert.ok(b.pt('H') && b.pt('G'));
  b = braet(); b.ok('triangle a b c'); b.ok('median from a'); b.ok('altitude from b'); assert.equal(b.slags('seg').length, 2);
  b.ok('mark angle a b c'); b.ok('angle a'); assert.equal(b.slags('ang').length, 2);
});

test('multiplikation og spejling', () => {
  const b = braet(); b.ok('triangle a b c'); b.ok('point d');
  b.ok('multiply a b c around d by minus one half');
  for (const n of 'ABC') near(b.pt(n + "'"), K.add(b.pt('D'), K.mul(K.sub(b.pt(n), b.pt('D')), -0.5)));
  assert.equal(b.slags('poly').length, 2);
  b.ok('multiply the circum circle of a b c around d by one half'); assert.equal(b.slags('circ').length, 2);
  b.ok('double a around b'); near(b.pt("A''"), K.sub(K.mul(b.pt('A'), 2), b.pt('B')));
  const c = braet(); c.ok('triangle a b c'); c.ok('reflect a in b c'); near(c.pt("A'"), K.spejlLinje(c.pt('A'), c.pt('B'), c.pt('C')));
  c.ok('reflect the triangle in a c'); assert.equal(c.slags('poly').length, 2);
  c.ok('let p be the reflection of b in the point a'); near(c.pt('P'), K.sub(K.mul(c.pt('A'), 2), c.pt('B')));
  for (const [s, k] of [['two', 2], ['minus one', -1], ['one third', 1 / 3], ['three over two', 1.5], ['two thirds', 2 / 3], ['one point five', 1.5], ['a half', 0.5], ['a factor of two', 2], ['to', 2]]) {
    const f = fortolk(`multiply a b c around d by ${s}`).kmd[0]; assert.ok(f && Math.abs(f.faktor - k) < 1e-12, s);
  }
});

test('flere kommandoer i samme sætning, og henvisninger', () => {
  const b = braet(); b.ok('let a b c be a triangle and let d be the midpoint of b c then draw a d and the circum circle');
  assert.equal(b.slags('circ').length, 1); assert.equal(b.slags('seg').length, 1); assert.equal(b.trin, 1);
  const c = braet(); c.ok('triangle a b c with its circum circle and its in circle'); assert.equal(c.slags('circ').length, 2);
  c.ok('delete the in circle'); assert.equal(c.slags('circ').length, 1);
  c.ok('undo'); assert.equal(c.slags('circ').length, 2); c.ok('redo'); assert.equal(c.slags('circ').length, 1);
  c.ok('delete point a'); assert.equal(c.slags('poly').length, 0);
  c.ok('clear everything'); assert.equal(c.egne.length, 0); c.ok('undo'); assert.ok(c.egne.length);
});

test('tekst bliver til LaTeX', () => {
  for (const [s, tex] of [
    ['text triangle a b c congruent to d e f', '\\triangle ABC \\equiv DEF'],
    ['text triangle a be c is similar to triangle d e f', '\\triangle ABC \\sim \\triangle DEF'],
    ['text angle a b c equals ninety degrees', '\\angle ABC = 90^\\circ'],
    ['text angle a is sixty five degrees', '\\angle A = 65^\\circ'],
    ['text a b squared plus b c squared equals a c squared', 'AB^2 + BC^2 = AC^2'],
    ['text a b over c d equals one half', '\\frac{AB}{CD} = \\frac{1}{2}'],
    ['text a b is parallel to c d', 'AB \\parallel CD'], ['text a b perpendicular to c d', 'AB \\perp CD'],
    ['text square root of two', '\\sqrt{2}'], ['text alpha plus beta equals one hundred eighty degrees', '\\alpha + \\beta = 180^\\circ'],
    ['text x squared plus two x', 'x^2 + 2 x'], ['Text triangle ABC congruent to DEF', '\\triangle ABC \\equiv DEF'],
    ['text a prime b prime parallel to a b', "A'B' \\parallel AB"], ['text sine of angle a', '\\sin \\angle A'],
    ['write a b c d is cyclic', 'ABCD \\text{ is cyclic}'],
  ]) assert.equal(fortolk(s).kmd[0]?.tex, tex, s);
  const b = braet(); b.ok('triangle a b c'); b.ok('text a b equals a c'); b.ok('text angle b equals angle c');
  const [x, y] = b.slags('txt'); assert.equal(x.x, y.x); assert.ok(y.y < x.y);
  b.ok('delete the text'); assert.equal(b.slags('txt').length, 1);
  assert.equal(K.laesEgne(K.gemEgne(b.egne)).length, b.egne.length); // gemmes og læses igen
});

test('ufuldstændige sætninger tegner intet og siger, hvad der mangler', () => {
  for (const [s, r] of [['parallel to a b', /punktet/], ['multiply a b c', /centrum/], ['triangle a b', /tre hjørner/], ['hello there', /forstod/], ['tangent to the circle', /hvor/]]) {
    const b = braet(); const v = b.sig(s); assert.match(v.besked ?? '', r, s); assert.equal(b.egne.length, 0, s); assert.equal(b.trin, 0, s);
  }
  const b = braet(); assert.equal(b.sig('draw the circum circle').status, 'fejl'); assert.equal(b.egne.length, 0);
  b.ok('triangle a b c'); assert.equal(b.sig('let a b c be a square').status, 'mangler');
  assert.equal(b.sig('a b c is equilateral').status, 'fejl');
});

test('talen hører forkert: slugte og ens bogstaver rettes', () => {
  const J = (s) => JSON.stringify(fortolk(s).kmd);
  for (const [hoert, sagt] of [
    ['the b c d is a cyclic quadrilateral', 'a b c d is a cyclic quadrilateral'], ['b c d is a cyclic quadrilateral', 'a b c d is a cyclic quadrilateral'],
    ['text triangle a b c congruent to d f', 'text triangle a b c congruent to d e f'], ['draw the altitudes of triangle d f', 'draw the altitudes of triangle d e f'],
    ['plus angle b c equals ninety degrees', 'text angle a b c equals ninety degrees'], ['draw the angle bi sector of be the c', 'draw the angle bisector of b a c'],
    ['multiply to b c around d by two', 'multiply a b c around d by two'], ['the perpendicular from at a b c', 'the perpendicular from a to b c'],
    ['reflect h in to r', 'reflect h in q r'], ['multiply triangle p to r around h by one half', 'multiply triangle p q r around h by one half'], ['mark draw its circum circle', 'now draw its circum circle'], ['circle with center over a', 'circle with center o through a'], ['reflect p and the line b c', 'reflect p in the line b c'], ['the tangent to the circle a t', 'the tangent to the circle at t'],
    ['let d be the intersection of a b and d e f', 'let d be the intersection of a b and e f'], ['the m be the midpoint of a be', 'let m be the midpoint of a b'],
  ]) assert.equal(J(hoert), J(sagt), hoert);
  const b = braet(); b.ok('triangle a b c');
  assert.equal(b.s.slut('circum circle of e b c', true).status, 'tegnet'); assert.equal(b.slags('poly').length, 1); for (const n of 'ABC') paaCirkel(b, b.pt(n));
  b.ok('point p'); b.s.slut('connect d and c', true); assert.equal(b.egne.some((o) => o.navn === 'D'), true); b.ok('undo'); // D ligner både B og P: så gættes der ikke
  b.s.slut('segment a e', true); assert.ok(b.pt('E')); // et nyt punkt er stadig et nyt punkt
  b.ok('circum circle of a b d'); assert.ok(b.pt('D')); // og det skrevne rettes aldrig
});

test('alt på tasterne kan også siges, og grammatikken består af sætninger, der forstås', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../web/src/geo/taster.tsx', import.meta.url), 'utf8');
  const SIG = { parallel: 'parallel to a b through c', normal: 'perpendicular from c to a b', midt: 'midpoint of a b', midtnormal: 'perpendicular bi sector of a b', halvering: 'angle bi sector of a b c',
    spejl: 'reflect a in b c', tangent: 'tangent to the circle at a', radikal: 'radical axis of the two circles', omskreven: 'circum circle of a b c', omskrevenO: 'circum circle of a b c with center o',
    indskreven: 'in circle of a b c', tyngde: 'medians of a b c', hoejde: 'altitudes of a b c', firkant: 'a b c d is a cyclic quadrilateral', homoteti: 'multiply a b c around d by two' };
  const v = [...src.matchAll(/\{ v: '(\w+)'/g)].map((m) => m[1]);
  assert.ok(v.length >= 15);
  for (const x of v) { const b = braet(); if (x === 'radikal') b.ok('triangle a b c and its circum circle and its in circle'); else if (x === 'tangent') b.ok('triangle a b c and its circum circle'); b.ok(SIG[x] ?? assert.fail(`ingen sætning for ${x}`)); }
  const { grammatik } = await import('../web/src/geo/tale/grammatik.ts');
  const g = grammatik(['A', 'B', 'C']).filter((s) => !/^(alpha|bravo|\w+ prime|\[)/.test(s));
  const daarlige = g.filter((s) => { const f = fortolk(s); return (!f.kmd.length || f.rest) && !/^(through|(\w+ ){2}\w+$)/.test(s); });
  assert.deepEqual(daarlige.slice(0, 12), []);
});

const SAETN = ['let a b c be a triangle', 'draw the circum circle of a b c', 'let m be the midpoint of a b', 'the line through c parallel to a b', 'circle with center o through a',
  'multiply triangle a b c around d by minus one half', 'let p and q be the intersections of line a m and the circle', 'text triangle a b c congruent to d e f', 'a b c d is a cyclic quadrilateral',
  'reflect o in b c', 'tangents from d to the circum circle', 'perpendicular from o to a c and its in circle'];
test('ord for ord: samme resultat som hele sætningen, ét fortryd-trin, og det tegnede bliver stående', () => {
  const hel = braet(), ord = braet();
  const form = (e) => e.map((o) => (o.t === 'pt' ? [o.navn ?? '', o.x.toFixed(6), o.y.toFixed(6)] : o.t === 'txt' ? o.tex : o.t)).map(String).sort();
  for (const s of SAETN) {
    const foer = new Set(ord.egne.map((o) => o.id)), trin = ord.trin;
    const v1 = hel.sig(s);
    const w = s.split(' '); let sidste = null;
    for (let i = 1; i <= w.length; i++) { ord.s.delvis(w.slice(0, i).join(' ')); if (i === w.length) sidste = new Set(ord.egne.map((o) => o.id)); }
    const v2 = ord.sig(s);
    assert.equal(v1.status, v2.status, s);
    assert.deepEqual(form(ord.egne), form(hel.egne), s);
    if (v2.status === 'tegnet') assert.equal(ord.trin, trin + 1, `${s}: ${ord.trin - trin} trin`);
    for (const id of foer) assert.ok(ord.egne.some((o) => o.id === id), `${s}: noget gammelt forsvandt`);
    assert.deepEqual(new Set(ord.egne.map((o) => o.id)), sidste, `${s}: slutresultatet tegnes om`);
    const ids = ord.egne.map((o) => o.id); assert.equal(new Set(ids).size, ids.length);
  }
});

test('tegnes, så snart kommandoen er hel – ikke ved pausen; en fortsættelse efter pausen retter den', () => {
  const b = braet();
  b.s.delvis('let a b c be a'); assert.equal(b.egne.length, 0);
  b.s.delvis('let a b c be a triangle'); assert.ok(b.egne.length); // før sætningen er slut
  b.sig('let a b c be a triangle');
  b.s.delvis('circle with center o'); assert.equal(b.slags('circ').length, 0); b.ok('circle with center o'); assert.equal(b.slags('circ').length, 1);
  b.ok('through a'); assert.equal(b.slags('circ').length, 1); paaCirkel(b, b.pt('A')); assert.equal(b.trin, 2);
  assert.equal(b.sig('parallel to a b').status, 'mangler'); const n = b.trin; b.ok('through c'); assert.equal(b.slags('line').length, 1); assert.equal(b.trin, n + 1);
  b.ok('text a b'); b.ok('equals c d'); assert.deepEqual(b.slags('txt').map((o) => o.tex), ['AB = CD']);
  b.sig('parallel to b c'); assert.equal(b.slags('txt')[0].tex, 'AB = CD'); // en ny linje, ikke mere tekst
  b.s.delvis('delete the circle'); assert.equal(b.slags('circ').length, 1); // sletning venter på pausen
  b.sig('delete the circle'); assert.equal(b.slags('circ').length, 0);
});

test('eksport til LaTeX og Python med tekst på brættet', async () => {
  const { tilTikz } = await import('../web/src/geo/tikz.ts'), { tilMgeo } = await import('../web/src/geo/mgeo.ts');
  const { execFileSync } = await import('node:child_process'), fs = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path');
  const b = braet(); for (const s of ['triangle a b c and its circum circle', 'altitude from a', 'text therefore triangle a b c is similar to d e f', 'text a b over c d equals one half']) b.ok(s);
  const d = fs.mkdtempSync(join(tmpdir(), 'tale-')), py = tilMgeo(scene, b.egne), tex = tilTikz(scene, b.egne).dokument;
  assert.match(py, /# Tekst på brættet: .*sim/);
  fs.writeFileSync(join(d, 'f.py'), py); fs.writeFileSync(join(d, 'f.tex'), tex);
  execFileSync('python3', [new URL('../tools/geo/mgeo.py', import.meta.url).pathname, join(d, 'f.py'), '--check'], { stdio: 'pipe' });
  try { execFileSync('pdflatex', ['--version'], { stdio: 'pipe' }); } catch { return; }
  execFileSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', 'f.tex'], { cwd: d, stdio: 'pipe' });
});

test('hastighed: under 5 ms i median pr. ord, også på et fyldt bræt', () => {
  const t = [];
  for (let k = 0; k < 6; k++) { const b = braet(); for (const s of SAETN) { const w = s.split(' '); for (let i = 1; i <= w.length; i++) { const v = b.s.delvis(w.slice(0, i).join(' ')); if (k > 0) t.push(v.ms); } b.sig(s); } }
  t.sort((a, b) => a - b);
  const q = (p) => t[Math.floor(p * t.length)];
  console.log(`# pr. ord: median ${q(0.5).toFixed(2)} ms, 95 % ${q(0.95).toFixed(2)} ms, maks ${t.at(-1).toFixed(2)} ms`);
  assert.ok(q(0.5) < 5);
});
