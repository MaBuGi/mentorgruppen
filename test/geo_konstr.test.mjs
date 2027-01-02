// Tegnebrættets konstruktioner (web/src/geo/konstr.ts) og eksporten til Python (web/src/geo/mgeo.ts → tools/geo/mgeo.py).
// Kør: node --test test/geo_konstr.test.mjs  (kræver python3; eksporten køres gennem mgeo.py, og punkterne skal ligge
// samme sted som på siden).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as K from '../web/src/geo/kernel.ts';
import * as C from '../web/src/geo/konstr.ts';
import { tilMgeo } from '../web/src/geo/mgeo.ts';

const ROD = join(dirname(fileURLToPath(import.meta.url)), '..');
const near = (a, b, e = 1e-6) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < e, `${a} ≠ ${b}`);
const scene = { v: 1, view: [-6, -5, 7, 6], ops: [] };

// Byg trin for trin som på siden: hver konstruktion får en ny Fig med alt det, der er tegnet indtil nu.
function tegn() {
  let egne = [];
  const fig = () => new K.Fig(scene, egne);
  const trin = (f) => {
    const b = new C.Bygger(fig(), [], egne, 'A');
    const fejl = f(b);
    assert.equal(fejl, undefined, fejl);
    egne = b.ops;
  };
  const pt = (navn) => egne.find((o) => o.t === 'pt' && o.navn === navn);
  const anker = (navn) => { const o = pt(navn); return { id: o.id, p: [o.x, o.y] }; };
  const xy = (navn) => { const o = pt(navn); assert.ok(o, `intet punkt ${navn}`); return [o.x, o.y]; };
  return { trin, pt, anker, xy, fig, get egne() { return egne; } };
}

test('trekantens centre, tangenter, radikalakse, spejling og homoteti', () => {
  const t = tegn();
  t.trin((b) => { for (const [x, y] of [[-3, -2], [4, -2], [0, 3]]) b.punkt({ p: [x, y] }); });
  const ABC = ['A', 'B', 'C'].map(t.anker);
  t.trin((b) => C.tyngde(b, ABC));
  near(t.xy("G"), [1 / 3, -1 / 3]);
  t.trin((b) => C.hoejder(b, ABC));
  near(t.xy('H'), K.hoejdepunkt(...ABC.map((a) => a.p)));
  t.trin((b) => C.indskreven(b, ABC));
  near(t.xy('I'), K.indkreds(...ABC.map((a) => a.p)).c);
  t.trin((b) => C.omskreven(b, ABC, true));
  const O = K.omkreds(...ABC.map((a) => a.p));
  near(t.xy('O'), O.c);
  // Eulerlinjen: O, G og H ligger på linje (og OH = 3·OG).
  near(K.sub(t.xy('H'), t.xy('O')), K.mul(K.sub(t.xy('G'), t.xy('O')), 3));

  const omk = t.egne.find((o) => o.t === 'circ' && o.kon?.f === 'Circumcircle').id;
  t.trin((b) => C.tangent(b, omk, { p: [6, 4] }));
  const touch = t.egne.filter((o) => o.kon?.f === 'TouchPoint');
  assert.equal(touch.length, 2);
  for (const o of touch) assert.ok(Math.abs(K.dist([o.x, o.y], O.c) - O.r) < 1e-9);
  t.trin((b) => C.tangent(b, omk, t.anker('C')));

  const ind = t.egne.find((o) => o.kon?.f === 'Incircle').id;
  t.trin((b) => C.radikal(b, omk, ind));
  t.trin((b) => { b.ops.push({ id: 'AB', t: 'seg', a: t.pt('A').id, b: t.pt('B').id, egen: true }); });
  t.trin((b) => C.spejling(b, t.anker('H'), 'AB'));
  // Spejlingen af H i AB ligger på den omskrevne cirkel.
  assert.ok(Math.abs(K.dist(t.xy("H'"), O.c) - O.r) < 1e-9);

  assert.match(C.midtpunkt(new C.Bygger(t.fig(), [], t.egne, 'A'), t.anker('A'), t.anker('C')), /findes/);
  t.trin((b) => C.midtpunkt(b, t.anker('H'), t.anker('O'))); // nipunktscirklens centrum
  const N = t.egne.find((o) => o.kon?.f === 'Midpoint' && o.kon.a.includes(t.pt('H').id));
  near([N.x, N.y], K.mul(K.add(t.xy('H'), t.xy('O')), 0.5));
  t.trin((b) => C.midtnormal(b, t.anker('A'), t.anker('B')));
  t.trin((b) => C.halvering(b, t.anker('B'), t.anker('A'), t.anker('C')));
  t.trin((b) => C.homoteti(b, t.anker('G'), { kurve: omk }, -0.5)); // nipunktscirklen
  t.trin((b) => C.homoteti(b, t.anker('O'), { punkt: t.anker('A') }, -1)); // A's antipode
  near(t.xy("A'"), K.sub(K.mul(O.c, 2), t.xy('A')));
  t.trin((b) => C.parallel(b, 'AB', t.anker('C'), false));
  t.trin((b) => C.parallel(b, 'AB', t.anker('C'), true));

  // Eksport → mgeo.py → samme punkter.
  const kode = tilMgeo(scene, t.egne);
  const dir = mkdtempSync(join(tmpdir(), 'mgeo-'));
  const fil = join(dir, 'figur.py');
  writeFileSync(fil, kode);
  const ud = JSON.parse(execFileSync('python3', [join(ROD, 'tools/geo/mgeo.py'), fil], { encoding: 'utf8' }));
  const py = new Map(ud.ops.filter((o) => o.t === 'pt' && o.navn).map((o) => [o.navn, [o.x, o.y]]));
  for (const o of t.egne) if (o.t === 'pt' && o.navn) near(py.get(o.navn) ?? [NaN, NaN], [o.x, o.y], 1e-3);
  assert.match(kode, /Centroid\(A, B, C, "G"\)/);
  assert.match(kode, /Circumcircle\(A, B, C\)/);
  assert.match(kode, /Homothety\(G, -0\.5, k\d\)/);
  assert.match(kode, /RadicalAxis\(k\d, k\d\)/);
  // Lige så mange cirkler og streger på siden og i Python.
  const tael = (ops, t) => ops.filter((o) => o.t === t).length;
  assert.equal(tael(ud.ops, 'circ'), tael(t.egne, 'circ'));
  assert.equal(tael(ud.ops, 'line') + tael(ud.ops, 'seg') + tael(ud.ops, 'ray'), tael(t.egne, 'line') + tael(t.egne, 'seg') + tael(t.egne, 'ray'));
});

test('omskrivelig firkant: punkter på cirklen og sider i cyklisk orden; skæringer husker kurverne', () => {
  const t = tegn();
  t.trin((b) => { for (const [x, y] of [[-3, 0], [3, 0], [0, 3]]) b.punkt({ p: [x, y] }); });
  const k = K.omkreds([-3, 0], [3, 0], [0, 3]);
  t.trin((b) => C.firkant(b, [...['A', 'B', 'C'].map(t.anker), { p: [k.c[0], k.c[1] - k.r] }], k));
  const D = t.pt('D');
  assert.equal(D.kon.f, 'PointOn');
  assert.equal(t.egne.filter((o) => o.t === 'seg').length, 4);
  // ingen sider krydser: A-D-B-C rundt
  const navn = (id) => t.egne.find((o) => o.id === id).navn;
  const sider = t.egne.filter((o) => o.t === 'seg').map((o) => [navn(o.a), navn(o.b)].sort().join(''));
  assert.deepEqual(sider.sort(), ['AC', 'AD', 'BC', 'BD']);
  const kode = tilMgeo(scene, t.egne);
  assert.match(kode, /D = PointOn\(k1, -90(\.0+)?, "D"\)/);
  const dir = mkdtempSync(join(tmpdir(), 'mgeo-'));
  writeFileSync(join(dir, 'f.py'), kode);
  execFileSync('python3', [join(ROD, 'tools/geo/mgeo.py'), join(dir, 'f.py')]);
});

test('fejl: kollineære punkter, punkt inden i cirklen, koncentriske cirkler; laesFaktor', () => {
  const t = tegn();
  t.trin((b) => { for (const [x, y] of [[0, 0], [1, 1], [2, 2]]) b.punkt({ p: [x, y] }); });
  const b = new C.Bygger(t.fig(), [], t.egne, 'A');
  assert.match(C.omskreven(b, ['A', 'B', 'C'].map(t.anker), false), /linje/);
  assert.match(C.tyngde(b, ['A', 'B', 'C'].map(t.anker)), /linje/);
  t.trin((b) => { b.ops.push({ id: 'k1', t: 'circ', c: t.pt('A').id, r: 2, egen: true }, { id: 'k2', t: 'circ', c: t.pt('A').id, r: 1, egen: true }); });
  const b2 = new C.Bygger(t.fig(), [], t.egne, 'A');
  assert.match(C.tangent(b2, 'k1', { p: [0.5, 0] }), /inden i/);
  assert.match(C.radikal(b2, 'k1', 'k2'), /samme centrum/);
  assert.equal(K.laesFaktor('-1/2'), -0.5);
  assert.equal(K.laesFaktor('0,25'), 0.25);
  assert.equal(K.laesFaktor('−3'), -3);
  assert.equal(K.laesFaktor('0'), null);
  assert.equal(K.laesFaktor('to'), null);
});

test("omdøb: ét stort bogstav med mærker, entydigt, og navnet følger med i Python-eksporten", () => {
  const t = tegn();
  t.trin((b) => { for (const [x, y] of [[-3, -2], [4, -2], [0, 3]]) b.punkt({ p: [x, y] }); });
  t.trin((b) => C.midtpunkt(b, t.anker('A'), t.anker('B')));
  const id = t.pt('A').id, antal = t.egne.length;
  const fejl = (navn, hvem = id) => { const b = new C.Bygger(t.fig(), [], t.egne, 'A'); const f = C.omdoeb(b, hvem, navn); assert.deepEqual(b.ops, t.egne); return f; };
  for (const n of ['', "'", 'AB', 'P1', "A'B", 'Æ', '1']) assert.match(fejl(n), /stort bogstav/, n);
  assert.match(fejl('b'), /hedder B/);
  assert.match(fejl('Q', 'findes-ikke'), /kan ikke omdøbes/);
  assert.equal(fejl('A'), undefined);
  for (const [ind, ud] of [['x', 'X'], ["X'", "X'"], ['X″', "X''"], ['x´´´', "X'''"], ['B’', "B'"]]) {
    t.trin((b) => C.omdoeb(b, id, ind));
    assert.equal(t.pt(ud)?.id, id, ind);
  }
  assert.equal(t.egne.length, antal);
  const kode = tilMgeo(scene, t.egne);
  assert.match(kode, /Bp = Dot\(-3, -2, "B'"\)/);
  assert.match(kode, /Midpoint\(Bp, B, "D"\)/);
});

test('trekant ABC: hverken ligebenet, retvinklet eller stump; passer i udsnittet; ledige navne', () => {
  for (const view of [[-8, -5, 8, 5], [0, 0, 4, 9]]) {
    const t = tegn();
    t.trin((b) => C.trekant(b, view));
    const [A, B, D] = ['A', 'B', 'C'].map(t.xy);
    for (const [x, y] of [A, B, D]) assert.ok(x > view[0] && x < view[2] && y > view[1] && y < view[3]);
    const sider = [K.dist(B, D), K.dist(A, D), K.dist(A, B)].sort((x, y) => x - y);
    assert.ok(sider[1] / sider[0] > 1.1 && sider[2] / sider[1] > 1.1, 'siderne er tydeligt forskellige');
    const v = Math.acos((sider[0] ** 2 + sider[1] ** 2 - sider[2] ** 2) / (2 * sider[0] * sider[1])) * 180 / Math.PI;
    assert.ok(v < 80, `største vinkel ${v}`);
    assert.equal(t.egne.filter((o) => o.t === 'seg').length, 3);
    assert.match(C.trekant(new C.Bygger(t.fig(), [], t.egne, 'A'), view), /allerede/);
  }
  const t = tegn();
  t.trin((b) => { b.punkt({ p: [-7, -4] }); });
  t.trin((b) => C.trekant(b, [-8, -5, 8, 5]));
  assert.deepEqual(t.egne.filter((o) => o.t === 'pt').map((o) => o.navn), ['A', 'B', 'C', 'D']);
});

test('linjestykke med given længde: længden er præcis, retningen følger målet, og eksporten beholder længden', () => {
  for (const [s, v] of [['5', 5], ['2,5', 2.5], ['1/2', 0.5], ['√2', Math.SQRT2], ['3sqrt(2)', 3 * Math.SQRT2], [' 4 ', 4]]) assert.ok(Math.abs(C.laesLaengde(s) - v) < 1e-12, s);
  for (const s of ['', '0', '-3', 'x', '1/0', '5,', 'AB']) assert.equal(C.laesLaengde(s), null, s);
  const t = tegn(), kasse = scene.view;
  t.trin((b) => C.laengde(b, { p: [0, 0] }, 5, [3, 4], kasse)); // A og B er nye punkter
  near(t.xy('B'), [3, 4], 1e-7);
  assert.equal(t.egne.filter((o) => o.t === 'seg').length, 1);
  t.trin((b) => C.laengde(b, t.anker('A'), Math.SQRT2, [-1, -1], kasse));
  near(t.xy('C'), [-1, -1], 1e-7);
  t.trin((b) => C.laengde(b, t.anker('B'), 2, [3, 9], kasse) ?? undefined); // lodret: præcis
  assert.ok(Math.abs(t.xy('D')[0] - t.xy('B')[0]) < 1e-12 && Math.abs(K.dist(t.xy('B'), t.xy('D')) - 2) < 1e-12);
  // Ender det i et punkt, der findes, bruges punktet; findes linjestykket, kommer der ikke et til.
  t.trin((b) => { b.punkt({ p: [5, 0] }); });
  const n = t.egne.filter((o) => o.t === 'pt').length;
  t.trin((b) => C.laengde(b, t.anker('A'), 5, [5, 0], kasse));
  assert.equal(t.egne.filter((o) => o.t === 'pt').length, n);
  const fejl = (...a) => C.laengde(new C.Bygger(t.fig(), [], t.egne, 'A'), ...a);
  assert.match(fejl(t.anker('A'), 5, [5, 0], kasse), /findes allerede/);
  assert.match(fejl(t.anker('A'), 50, [5, 0], kasse), /uden for/);

  const kode = tilMgeo(scene, t.egne);
  assert.match(kode, /B = PointOn\(Circle\(A, radius=5, hidden=True\), 53\.1301, "B"\)/);
  const fil = join(mkdtempSync(join(tmpdir(), 'mgeo-')), 'figur.py');
  writeFileSync(fil, kode);
  const ud = JSON.parse(execFileSync('python3', [join(ROD, 'tools/geo/mgeo.py'), fil], { encoding: 'utf8' }));
  assert.equal(ud.ops.filter((o) => o.t === 'circ').length, 0, 'hjælpecirklerne tegnes ikke');
  for (const navn of ['A', 'B', 'C', 'D', 'E']) { const o = ud.ops.find((x) => x.navn === navn); near([o.x, o.y], t.xy(navn), 1e-3); }
});
