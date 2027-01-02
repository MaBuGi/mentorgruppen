// Træk i et punkt (web/src/geo/flyt.ts): hele figuren regnes ud igen. Kør: node --test test/geo_flyt.test.mjs
// Kontrollen er uafhængig: figuren eksporteres efter trækket til Python, og mgeo.py regner konstruktionerne ud forfra.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as K from '../web/src/geo/kernel.ts';
import * as C from '../web/src/geo/konstr.ts';
import { Flytning, fremme, kanIkkeFlyttes, paaGitter } from '../web/src/geo/flyt.ts';
import { tilMgeo } from '../web/src/geo/mgeo.ts';
import { tilTikz } from '../web/src/geo/tikz.ts';

const ROD = join(dirname(fileURLToPath(import.meta.url)), '..');
const scene = { v: 1, view: [-8, -5, 8, 5], ops: [] };
const near = (a, b, e = 1e-9, m = '') => assert.ok(a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) < e, `${m} ${a} ≠ ${b}`);

function tegn() {
  let egne = [];
  const t = {
    get egne() { return egne; },
    fig: () => new K.Fig(scene, fremme(egne)),
    trin(f) { const b = new C.Bygger(t.fig(), [], egne, 'A'); const fejl = f(b); assert.equal(fejl, undefined, fejl); egne = b.ops; },
    pt: (navn) => egne.find((o) => o.t === 'pt' && o.navn === navn),
    anker: (navn) => { const o = t.pt(navn); return { id: o.id, p: [o.x, o.y] }; },
    xy: (navn) => { const o = t.pt(navn); return o && !o.borte ? [o.x, o.y] : null; },
    seg: (id, a, b, slags = 'seg') => t.trin((x) => { x.ops.push({ id, t: slags, a: t.pt(a).id, b: t.pt(b).id, egen: true }); }),
    // Et træk i små skridt fra det sted, punktet står, til p.
    traek(navn, p, n = 40) {
      const o = t.pt(navn), fra = [o.x, o.y], f = new Flytning([], egne, o.id, t.fig().skala);
      for (let i = 1; i <= n; i++) egne = f.til(K.add(fra, K.mul(K.sub(p, fra), i / n)));
    },
  };
  return t;
}
const mapper = mkdtempSync(join(tmpdir(), 'flyt-'));
function python(t, m) { // samme punkter og cirkler i mgeo.py
  const fil = join(mapper, `f${Math.random().toString(36).slice(2)}.py`);
  writeFileSync(fil, tilMgeo(scene, fremme(t.egne)));
  const ud = JSON.parse(execFileSync('python3', [join(ROD, 'tools/geo/mgeo.py'), fil], { encoding: 'utf8' }));
  const py = new Map(ud.ops.filter((o) => o.t === 'pt').map((o) => [o.navn ?? o.id, [o.x, o.y]]));
  for (const o of fremme(t.egne)) if (o.t === 'pt' && o.navn) near(py.get(o.navn), [o.x, o.y], 2e-3, `${m}: ${o.navn}`);
  const r = (ops) => ops.filter((o) => o.t === 'circ').map((o) => o.r);
  const [a, b] = [r(ud.ops), r(fremme(t.egne))];
  assert.equal(a.length, b.length);
  a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 2e-3, `${m}: radius ${x} ≠ ${b[i]}`));
}

test('hele værktøjskassen følger med, når A, B og C trækkes (kontrol: mgeo.py)', () => {
  const t = tegn();
  t.trin((b) => C.trekant(b, scene.view));
  const ABC = () => ['A', 'B', 'C'].map(t.anker);
  t.trin((b) => C.tyngde(b, ABC()));
  t.trin((b) => C.hoejder(b, ABC()));
  t.trin((b) => C.indskreven(b, ABC()));
  t.trin((b) => C.omskreven(b, ABC(), true));
  const side = t.egne.find((o) => o.t === 'seg' && o.a === t.pt('A').id && o.b === t.pt('B').id).id;
  const omk = t.egne.find((o) => o.kon?.f === 'Circumcircle').id, ind = t.egne.find((o) => o.kon?.f === 'Incircle').id;
  t.trin((b) => C.spejling(b, t.anker('H'), side));
  t.trin((b) => C.tangent(b, omk, t.anker('C')));
  t.trin((b) => C.tangent(b, omk, { p: [7, 4] }));
  t.trin((b) => C.radikal(b, omk, ind));
  t.trin((b) => C.midtnormal(b, t.anker('A'), t.anker('B')));
  t.trin((b) => C.halvering(b, t.anker('B'), t.anker('A'), t.anker('C')));
  t.trin((b) => C.parallel(b, side, t.anker('C'), false));
  t.trin((b) => C.parallel(b, side, t.anker('C'), true));
  t.trin((b) => C.homoteti(b, t.anker('G'), { kurve: omk }, -0.5));
  t.trin((b) => C.homoteti(b, t.anker('O'), { punkt: t.anker('A') }, -1));
  t.trin((b) => { b.ops.push({ id: 'kBA', t: 'circ', c: t.pt('B').id, r: K.dist(t.xy('A'), t.xy('B')), egen: true, kon: { f: 'Through', a: [t.pt('B').id, t.pt('A').id] } }); });
  python(t, 'før');
  for (const [navn, p] of [['A', [1.2, 3.4]], ['B', [-5, -1]], ['C', [4, -3.5]], ['A', [-4.5, 2.5]]]) { // det sidste: stump
    t.traek(navn, p);
    near(t.xy(navn), p);
    python(t, `${navn} → ${p}`);
    const [A, B, D] = ['A', 'B', 'C'].map(t.xy), O = K.omkreds(A, B, D);
    near(t.xy('O'), O.c);
    assert.ok(Math.abs(K.dist(t.xy("H'"), O.c) - O.r) < 1e-9, 'H′ bliver på den omskrevne cirkel');
    near(K.sub(t.xy('H'), t.xy('O')), K.mul(K.sub(t.xy('G'), t.xy('O')), 3), 1e-9, 'Eulerlinjen');
    // De konstruerede linjers retninger.
    const f = t.fig(), ret = (k) => K.retning(f.rette.find((r) => r.op.kon?.f === k));
    const AB = K.retning({ p: A, q: B });
    assert.ok(Math.abs(K.cross(ret('Parallel'), AB)) < 1e-9);
    assert.ok(Math.abs(K.dot(ret('Perpendicular'), AB)) < 1e-9);
    assert.ok(Math.abs(K.dot(ret('PerpBisector'), AB)) < 1e-9);
    assert.ok(Math.abs(K.dot(ret('Tangent'), K.sub(D, O.c))) < 1e-9);
    const I = t.xy('I');
    assert.ok(Math.abs(K.cross(ret('Bisector'), K.sub(I, A))) < 1e-9, 'halveringslinjen går gennem I');
  }
  assert.equal(t.egne.filter((o) => o.borte).length, 0);
});

test('skæringer: væk, når de ikke findes, og tilbage på samme sted; "den anden" skæring bliver ikke til A', () => {
  const t = tegn();
  t.trin((b) => { for (const p of [[-4, 0], [4, 0], [0, 0], [2, 0]]) b.punkt({ p }); }); // A B C D
  t.seg('l', 'A', 'B', 'line');
  t.trin((b) => { b.ops.push({ id: 'k', t: 'circ', c: t.pt('C').id, r: 2, egen: true, kon: { f: 'Through', a: [t.pt('C').id, t.pt('D').id] } }); });
  t.trin((b) => { b.punkt({ p: [-2, 0], skaer: ['l', 'k'] }); }); // E
  t.seg('s', 'E', 'D');
  const foer = t.egne;
  t.traek('D', [0.5, 0]); near(t.xy('E'), [-0.5, 0]);
  t.traek('D', [2, 0]);
  t.traek('C', [0, 3.5]); // linjen rammer ikke cirklen (radius CD følger med, så flyt D med op)
  t.traek('D', [0, 2]);
  assert.equal(t.xy('E'), null);
  assert.ok(t.egne.find((o) => o.id === 's').borte, 'linjestykket til E er også væk');
  assert.ok(!tilMgeo(scene, fremme(t.egne)).includes('"E"'));
  t.traek('D', [2, 0]); t.traek('C', [0, 0]);
  near(t.xy('E'), [-2, 0], 1e-9, 'E er tilbage på samme side');
  assert.equal(t.egne.filter((o) => o.borte).length, 0);
  assert.equal(t.egne.length, foer.length);

  // Linjen AX skærer cirklen ABC i A og P: P må aldrig hoppe over i A, heller ikke når linjen passerer tangenten.
  const u = tegn();
  u.trin((b) => { for (const p of [[0, 3], [-3, -2], [3, -2], [1, -3]]) b.punkt({ p }); });
  u.trin((b) => C.omskreven(b, ['A', 'B', 'C'].map(u.anker), false));
  u.seg('ax', 'A', 'D', 'line');
  const k = u.egne.find((o) => o.t === 'circ').id;
  const P = K.skaer(...[u.fig().kurver.find((x) => x.id === 'ax'), u.fig().kurver.find((x) => x.id === k)]).find((p) => K.dist(p, [0, 3]) > 0.1);
  u.trin((b) => { b.punkt({ p: P, skaer: ['ax', k] }); });
  for (const p of [[6, 2.5], [6, 4], [-6, 4.5], [-6, 0], [-1, -4]]) {
    u.traek('D', p);
    assert.ok(K.dist(u.xy('E'), u.xy('A')) > 0.05, `E ≠ A ved ${p}`);
    const o = K.omkreds(...['A', 'B', 'C'].map(u.xy));
    assert.ok(Math.abs(K.dist(u.xy('E'), o.c) - o.r) < 1e-9);
  }
});

test('punkter på kurver bliver på kurven; linjestykkets ender er grænsen; bundne punkter kan ikke flyttes', () => {
  const t = tegn();
  t.trin((b) => { for (const p of [[-3, 0], [3, 0]]) b.punkt({ p }); });
  t.seg('s', 'A', 'B');
  t.trin((b) => { b.punkt({ p: [1, 0], paa: 's' }); });
  t.trin((b) => C.midtpunkt(b, t.anker('A'), t.anker('C')));
  t.traek('C', [2, 3]); near(t.xy('C'), [2, 0], 1e-5); near(t.xy('D'), [-0.5, 0], 1e-5);
  t.traek('C', [9, 1]); near(t.xy('C'), [3, 0]);
  t.traek('C', [0, 0]); t.traek('B', [3, 4]); near(t.xy('C'), [0, 2], 1e-5);
  const nej = (n, givne = []) => kanIkkeFlyttes(givne, t.egne, t.pt(n)?.id ?? n);
  assert.equal(nej('A'), undefined); assert.equal(nej('C'), undefined);
  assert.match(nej('D'), /konstrueret/); assert.match(nej('ukendt'), /hører til figuren/);
});

test('et linjestykke med given længde beholder længden, uanset hvilken ende der trækkes i', () => {
  const t = tegn();
  t.trin((b) => C.laengde(b, { p: [0, 0] }, 2.5, [1, 1], scene.view));
  t.trin((b) => C.midtpunkt(b, t.anker('A'), t.anker('B')));
  const L = () => K.dist(t.xy('A'), t.xy('B')), ok = (m) => { assert.ok(Math.abs(L() - 2.5) < 1e-9, m); near(t.xy('C'), K.mul(K.add(t.xy('A'), t.xy('B')), 0.5)); python(t, m); };
  ok('før');
  assert.equal(kanIkkeFlyttes([], t.egne, t.pt('B').id), undefined);
  t.traek('B', [0, -4]); near(t.xy('B'), [0, -2.5], 1e-6); ok('B trukket: drejer om A');
  t.traek('A', [3, 2]); near(t.xy('B'), [3, -0.5], 1e-6); ok('A trukket: B følger med');
  t.traek('B', [3, 2]); ok('B trukket ind i A');
});

test('vinkler følger deres ben, og en ret vinkel bliver ret', () => {
  const t = tegn();
  t.trin((b) => C.trekant(b, scene.view));
  const v = (top, a, b) => { const r = (q) => Math.atan2(t.xy(q)[1] - t.xy(top)[1], t.xy(q)[0] - t.xy(top)[0]); return K.sektorMellem(r(a), r(b)); };
  t.trin((b) => { b.ops.push({ id: 'vA', t: 'ang', v: t.pt('A').id, ...v('A', 'B', 'C'), buer: 2, farve: 'roed', egen: true }); });
  t.trin((b) => C.hoejder(b, ['A', 'B', 'C'].map(t.anker)));
  const F = t.egne.find((o) => o.kon?.f === 'Foot' && o.kon.a[0] === t.pt('A').id).navn;
  t.trin((b) => { b.ops.push({ id: 'vF', t: 'ang', v: t.pt(F).id, ...v(F, 'A', 'C'), buer: 1, egen: true }); });
  for (const [n, p] of [['A', [1, 2]], ['C', [5, 1]], ['A', [0, -4]], ['B', [-2, 3]]]) {
    t.traek(n, p);
    const o = t.egne.find((x) => x.id === 'vA'), w = v('A', 'B', 'C');
    assert.ok(Math.abs(K.norm(o.a1 - w.a1 + 1) - 1) < 1e-9 && Math.abs(o.a2 - o.a1 - (w.a2 - w.a1)) < 1e-9, `vinkel A efter ${n}`);
    const f = t.egne.find((x) => x.id === 'vF');
    if (!f.borte) assert.ok(K.erRet(f.a1, f.a2), 'højdens fodpunkt: 90°');
    assert.equal(o.farve, 'roed');
  }
  assert.match(tilTikz(scene, fremme(t.egne)).figur, /gmroed/);
  assert.match(tilMgeo(scene, fremme(t.egne)), /color="roed"/);
});

test('slettede forældre: konstruktionen løsnes, men punkterne kan flyttes', () => {
  const t = tegn();
  t.trin((b) => { for (const p of [[-3, 0], [3, 0], [0, 2]]) b.punkt({ p }); });
  t.seg('s', 'A', 'B');
  t.trin((b) => C.parallel(b, 's', t.anker('C'), false));
  const uden = t.egne.filter((o) => o.id !== 's');
  const c = t.pt('C').id, ny = new Flytning([], uden, c, 18).til([1, 4]);
  const l = ny.find((o) => o.kon?.f === 'Parallel'), pos = (id) => { const o = ny.find((x) => x.id === id); return [o.x, o.y]; };
  near(pos(l.a), [1, 4]);
  assert.ok(Math.abs(pos(l.b)[1] - 4) < 1e-9, 'linjen beholder retningen');
});

test('gitteret griber kun meget tæt på', () => {
  assert.deepEqual(paaGitter([2.05, -0.96], 0.13), [2, -1]);
  assert.deepEqual(paaGitter([-0.01, 0.02], 0.13), [0, 0]);
  assert.equal(paaGitter([2.2, -1], 0.13), null);
  assert.equal(paaGitter([2.1, -0.9], 0.13), null);
});
