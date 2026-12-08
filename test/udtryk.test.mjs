// Svar som udtryk og løsningsmængder (web/src/koncepter/udtryk.ts). Kør: node --test test/udtryk.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as U from '../web/src/koncepter/udtryk.ts';

const P = JSON.parse(readFileSync(new URL('../web/src/koncepter/punkter.json', import.meta.url), 'utf8'));
const env = P[0];
const v = (s) => U.regn(U.parse(s), env);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);

test('punkterne: alle positive og a>b>c>d, x>y>z', () => {
  for (const p of P) {
    for (const x of Object.values(p)) assert.ok(x > 0.2);
    assert.ok(p.a > p.b && p.b > p.c && p.c > p.d && p.x > p.y && p.y > p.z);
  }
});

test('regneregler og usynligt gange', () => {
  const { a, b } = env;
  near(v('a^2·a^4·a^7'), a ** 13);
  near(v('a^13'), a ** 13);
  near(v('2a^2b'), 2 * a * a * b);
  near(v('(a+b)(a-b)'), (a + b) * (a - b));
  near(v('-a^2'), -(a * a));
  near(v('a^-2'), a ** -2);
  near(v('a^(1/2)'), Math.sqrt(a));
  near(v('√(a+b)'), Math.sqrt(a + b));
  near(v('3√2'), 3 * Math.SQRT2);
  near(v('2^3^2'), 512);
  near(v('a²b³'), a * a * b ** 3);
  near(v('6 : 4'), 1.5);
  near(v('2,5a'), 2.5 * a);
  near(v('ab/(a−b)'), (a * b) / (a - b));
  near(v('sqrt(9)'), 3);
});

test('fejlbeskeder', () => {
  assert.throws(() => U.parse('(a+b'), /slutparentes/);
  assert.throws(() => U.parse('a+b)'), /slutparentes for meget/);
  assert.throws(() => U.parse('a+*b'), /to regnetegn/);
  assert.throws(() => U.parse('æ'), /små bogstaver/);
  assert.throws(() => U.parse('a $ b'), /forstår jeg ikke/);
  assert.throws(() => U.parse(''), /Skriv et svar/);
});

test('form: udfoldet, faktoriseret, reduceret', () => {
  assert.ok(U.udfoldet(U.parse('a^2+2ab+b^2')));
  assert.ok(!U.udfoldet(U.parse('(a+b)^2')));
  assert.ok(!U.udfoldet(U.parse('a(b+c)')));
  assert.ok(U.udfoldet(U.parse('ab+ac')));
  assert.ok(U.faktoriseret(U.parse('(a+b)(a-b)')));
  assert.ok(!U.faktoriseret(U.parse('a^2-b^2')));
  assert.equal(U.blade(U.parse('a^13')), 2);
  assert.throws(() => U.forbered('udtryk', 'reduceret:2', 'a^2·a^4·a^7'), /Reducér/);
  assert.equal(U.forbered('udtryk', 'reduceret:2', 'a^13').vaerdier.length, P.length);
  assert.throws(() => U.forbered('udtryk', 'udfoldet', '(a+b)^2'), /Gang alle parenteser ud/);
  assert.throws(() => U.forbered('udtryk', null, 'a/(b-b)'), /kan ikke regnes ud/);
});

test('løsninger', () => {
  const L = (s, vars = ['x']) => U.parseLoesninger(s, vars).v;
  assert.deepEqual(L('x = -3 eller x = 2'), [[-3], [2]]);
  assert.deepEqual(L('-3; 2'), [[-3], [2]]);
  assert.deepEqual(L('-3, 2'), [[-3], [2]]);
  assert.deepEqual(L('x=2,5'), [[2.5]]);
  assert.deepEqual(L('5/2 og −1'), [[2.5], [-1]]);
  near(L('1+√2; 1−√2')[1][0], 1 - Math.SQRT2);
  assert.deepEqual(L('ingen løsninger'), []);
  assert.equal(L('alle tal'), 'alle');
  assert.deepEqual(L('(1, 2); (3, −4)', ['x', 'y']), [[1, 2], [3, -4]]);
  assert.deepEqual(L('x = 1, y = 2 og x = 3, y = -4', ['x', 'y']), [[1, 2], [3, -4]]);
  assert.deepEqual(L('y=2, x=1', ['x', 'y']), [[1, 2]]);
  assert.throws(() => L('(1, 2, 3)', ['x', 'y']), /2 tal/);
  assert.throws(() => L('x+1'), /skal være et tal/);
});

test('TeX til forhåndsvisning', () => {
  assert.equal(U.tex(U.parse('a^13')), '{a}^{13}');
  assert.equal(U.tex(U.parse('3/4')), '\\frac{3}{4}');
  assert.equal(U.tex(U.parse('2a')), '2a');
});
