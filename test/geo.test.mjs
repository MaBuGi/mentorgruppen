// Geometri-kernen (web/src/geo/kernel.ts). Kør: node --test test/geo.test.mjs (Node ≥ 23 læser .ts direkte).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../web/src/geo/kernel.ts';

const near = (a, b, e = 1e-6) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < e, `${a} ≠ ${b}`);
const pt = (id, x, y, navn) => ({ id, t: 'pt', x, y, navn });
const scene = (ops) => ({ v: 1, view: [-5, -5, 5, 5], ops });
const fig = (ops) => new K.Fig(scene(ops), ops);

test('linje/linje: skæring, parallelle og stykker der ikke når hinanden', () => {
  const r = (kind, p, q) => ({ id: 'x', kind, p, q });
  near(K.skaerLinjer(r('seg', [0, 0], [2, 2]), r('seg', [0, 2], [2, 0]))[0], [1, 1]);
  assert.equal(K.skaerLinjer(r('seg', [0, 0], [1, 0]), r('seg', [0, 1], [1, 1])).length, 0);
  assert.equal(K.skaerLinjer(r('seg', [0, 0], [1, 1]), r('seg', [3, 0], [3, 1])).length, 0);
  assert.equal(K.skaerLinjer(r('line', [0, 0], [1, 1]), r('seg', [3, 0], [3, 4])).length, 1);
  assert.equal(K.skaerLinjer(r('ray', [0, 0], [1, 1]), r('line', [-3, 0], [-3, 4])).length, 0);
});

test('linje/cirkel: to punkter, tangent og ingen', () => {
  const c = { id: 'c', c: [0, 0], r: 1 };
  assert.equal(K.skaerLinjeCirkel({ id: 'l', kind: 'line', p: [-2, 0], q: [2, 0] }, c).length, 2);
  const t = K.skaerLinjeCirkel({ id: 'l', kind: 'line', p: [-2, 1], q: [2, 1] }, c);
  assert.equal(t.length, 1); near(t[0], [0, 1]);
  assert.equal(K.skaerLinjeCirkel({ id: 'l', kind: 'line', p: [-2, 2], q: [2, 2] }, c).length, 0);
  assert.equal(K.skaerLinjeCirkel({ id: 'l', kind: 'seg', p: [0, 0], q: [0.5, 0] }, c).length, 0);
});

test('cirkel/cirkel: to punkter, tangent, ingen og koncentriske', () => {
  const a = { c: [0, 0], r: 1 };
  const s = K.skaerCirkler(a, { c: [1, 0], r: 1 });
  assert.equal(s.length, 2); near(s[0], [0.5, Math.sqrt(3) / 2]);
  const t = K.skaerCirkler(a, { c: [2, 0], r: 1 }); assert.equal(t.length, 1); near(t[0], [1, 0]);
  assert.equal(K.skaerCirkler(a, { c: [3, 0], r: 1 }).length, 0);
  assert.equal(K.skaerCirkler(a, { c: [0, 0], r: 2 }).length, 0);
});

test('spøgelser: skæringer, der ikke er punkter; hjørner tæller ikke', () => {
  const ops = [pt('A', -2, 0, 'A'), pt('B', 2, 0, 'B'), pt('C', 0, 3, 'C'), { id: 'p', t: 'poly', pts: ['A', 'B', 'C'] },
    pt('M', 0, 0, 'M'), { id: 'm', t: 'seg', a: 'C', b: 'M' }, { id: 'k', t: 'circ', c: 'M', r: 1 }];
  const g = K.spoegelser(fig(ops));
  // cirklen skærer AB i (±1,0) og CM i (0,1); CM ender i M (et punkt) og C (et punkt)
  assert.equal(g.length, 3);
  for (const want of [[1, 0], [-1, 0], [0, 1]]) assert.ok(g.some((s) => Math.hypot(s.p[0] - want[0], s.p[1] - want[1]) < 1e-9));
});

test('vinkler: sektorer i et hjørne og ved et kryds; ret vinkel', () => {
  const ops = [pt('A', 0, 0, 'A'), pt('B', 2, 0, 'B'), pt('C', 0, 2, 'C'), { id: 'p', t: 'poly', pts: ['A', 'B', 'C'] }];
  const f = fig(ops);
  const s = K.sektorer(f, [0, 0]);
  assert.equal(s.length, 1);
  assert.ok(K.erRet(s[0].a1, s[0].a2));
  assert.equal(K.vinkelNavn(f, [0, 0], s[0].a1, s[0].a2), '∠BAC');
  const x = fig([pt('A', -1, -1), pt('B', 1, 1), pt('C', -1, 1), pt('D', 1, -1), { id: 'a', t: 'seg', a: 'A', b: 'B' }, { id: 'b', t: 'seg', a: 'C', b: 'D' }]);
  assert.equal(K.sektorer(x, [0, 0]).length, 4); // et kryds: fire vinkler
  const lige = fig([pt('A', -1, 0), pt('B', 1, 0), pt('C', 0, 0), { id: 'a', t: 'seg', a: 'A', b: 'B' }]);
  assert.equal(K.sektorer(lige, [0, 0]).length, 0); // en lige linje er ikke en vinkel
});

test('find: punkt før streg før vinkel', () => {
  const ops = [pt('A', 0, 0, 'A'), pt('B', 4, 0, 'B'), pt('C', 0, 4, 'C'), { id: 'p', t: 'poly', pts: ['A', 'B', 'C'] }];
  const f = fig(ops), gh = K.spoegelser(f);
  const tol = { punkt: 0.3, kurve: 0.15, vinkelMin: 0.2, vinkelMax: 1.2 };
  assert.equal(K.find(f, gh, [0.1, 0.1], tol).k, 'punkt');
  assert.equal(K.find(f, gh, [2, 0.1], tol).k, 'kurve');
  const v = K.find(f, gh, [0.5, 0.5], tol);
  assert.equal(v.k, 'vinkel'); near(v.v, [0, 0]);
  assert.equal(K.find(f, gh, [2.5, 2.5], tol), null);
});

test('elevens objekter: navne, afhængige og gem/læs', () => {
  const ops = [pt('A', 0, 0, 'A'), pt('P', 1, 0, 'P'), { id: 's', t: 'seg', a: 'A', b: 'P', egen: true }, { id: 'v', t: 'ang', v: 'P', a1: 0, a2: 1, egen: true }];
  assert.equal(K.naesteNavn(ops), 'Q');
  assert.deepEqual([...K.afhaengige(ops, 'P')].sort(), ['P', 's', 'v']);
  const back = K.laesEgne(K.gemEgne(ops.slice(1)));
  assert.equal(back.length, 3);
  assert.deepEqual(K.laesEgne('{"v":2}'), []);
  assert.deepEqual(K.laesEgne('ikke json'), []);
  assert.equal(K.laesScene('geo:{"v":1,"view":[0,0,1,1],"ops":[]}').v, 1);
  assert.equal(K.laesScene('data:image/svg'), null);
});

test('navne: placeres væk fra stregerne', () => {
  const ops = [pt('A', 0, 0, 'A'), pt('B', 4, 0, 'B'), pt('C', 0, 4, 'C'), { id: 'p', t: 'poly', pts: ['A', 'B', 'C'] }];
  const f = fig(ops);
  const a = K.navneRetning(f, ops[0]); // hjørnet A: stregerne går mod øst og nord → navnet mod sydvest
  assert.ok(Math.cos(a) < 0 && Math.sin(a) < 0, `A-navn i retning ${a}`);
});

test('omkreds: retvinklet trekant har centrum i hypotenusens midtpunkt; kollineære giver null', () => {
  const o = K.omkreds([0, 0], [4, 0], [0, 3]);
  near(o.c, [2, 1.5]); assert.ok(Math.abs(o.r - 2.5) < 1e-9);
  const e = K.omkreds([1, 2], [-3, 0.5], [2, -4]);
  for (const p of [[1, 2], [-3, 0.5], [2, -4]]) assert.ok(Math.abs(Math.hypot(p[0] - e.c[0], p[1] - e.c[1]) - e.r) < 1e-9);
  assert.equal(K.omkreds([0, 0], [1, 1], [3, 3]), null);
  assert.equal(K.omkreds([0, 0], [0, 0], [1, 2]), null);
});

test('cykliskOrden og retning', () => {
  const ps = [[0, -1], [1, 0], [-1, 0], [0, 1]];
  assert.deepEqual(K.cykliskOrden([0, 0], ps), [0, 1, 3, 2]);
  near(K.retning({ p: [1, 1], q: [1, 4] }), [0, 1]);
  const f = fig([pt('A', 0, 0, 'A'), pt('B', 3, 4, 'B'), pt('C', 3, 0, 'C'), { id: 'T', t: 'poly', pts: ['A', 'B', 'C'] }]);
  near(K.retning(f.rette.find((r) => r.id === 'T#0')), [0.6, 0.8]);
});

test('paaCirkel: navngivne punkter på cirklen i rækkefølge', () => {
  const f = fig([pt('A', 1, 0, 'A'), pt('B', -1, 0, 'B'), pt('C', 0, 1, 'C'), pt('D', 0.5, 0.5, 'D'), { id: 'O', t: 'pt', x: 0, y: 0, skjult: true }]);
  assert.deepEqual(K.paaCirkel(f, [0, 0], 1).map((o) => o.navn), ['A', 'C', 'B']);
});
