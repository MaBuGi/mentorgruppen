// Tegnebrættets LaTeX-eksport (web/src/geo/tikz.ts). Kør: node --test test/geo_tikz.test.mjs
// Kræver pdflatex for oversættelses-testen (springes over uden).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tilTikz } from '../web/src/geo/tikz.ts';

const eksempler = JSON.parse(readFileSync(new URL('../web/src/geo/eksempler.json', import.meta.url)));
const pt = (id, x, y, navn, ekstra = {}) => ({ id, t: 'pt', x, y, navn, ...ekstra });
const egen = [
  pt('A', 0, 0, 'A'), pt('B', 4, 0, 'B'), pt('C', 1, 3, 'C_1'), pt('h', 9, 9, undefined, { skjult: true }),
  { id: 'p', t: 'poly', pts: ['A', 'B', 'C'], fyld: true, farve: 'blaa' },
  { id: 'l', t: 'line', a: 'A', b: 'C', stiplet: true },
  { id: 'r', t: 'ray', a: 'B', b: 'C', farve: 'roed' },
  { id: 'k', t: 'circ', c: 'A', r: 1.5, egen: true },
  { id: 'v', t: 'ang', v: 'A', a1: 0, a2: Math.PI / 2 },
  { id: 'u', t: 'ang', v: 'C', a1: Math.PI * 1.3, a2: Math.PI * 1.6, navn: '50°' },
  { id: 'x', t: 'ang', v: 'B', a1: Math.PI * 0.6, a2: Math.PI * 0.7, navn: 'α' },
  { id: 'w', t: 'ang', v: 'B', a1: Math.PI * 0.75, a2: Math.PI, buer: 2, navn: '\\beta' },
];
const scene = { v: 1, view: [-8, -5, 8, 5], ops: [] };

test('eksporten: navne, skjulte punkter, farver, stiplet, ret vinkel og dobbeltbue', () => {
  const { figur, dokument } = tilTikz(scene, egen);
  assert.match(figur, /\{\$C_1\$\}/);
  assert.equal((figur.match(/\\fill/g) ?? []).length, 3, 'det skjulte punkt tegnes ikke');
  assert.match(figur, /definecolor\{gmblaa\}\{HTML\}\{2E7DE9\}/);
  assert.match(figur, /definecolor\{gmroed\}/);
  assert.match(figur, /\\draw\[gmblaa, fill=gmblaa!12\]/);
  assert.match(figur, /\\draw\[dashed\]/);
  assert.equal((figur.match(/arc\[/g) ?? []).length, 4, 'dobbeltbuen er to buer, den rette vinkel en firkant');
  assert.ok(!/\\draw\[[^\]]*gm[a-z]*[^\]]*\] \([^)]*\) circle/.test(figur), 'elevens egen cirkel er sort');
  assert.ok(dokument.startsWith('\\documentclass'));
  // Alt ligger inden for figurens kasse (højst 9 x 10 cm).
  for (const [, x, y] of figur.matchAll(/\((-?[\d.]+),(-?[\d.]+)\)/g)) {
    assert.ok(+x >= -0.01 && +x <= 9.01 && +y >= -0.01 && +y <= 10.01, `(${x},${y}) uden for kassen`);
  }
});

let latex = true;
try { execFileSync('pdflatex', ['--version'], { stdio: 'ignore' }); } catch { latex = false; }
test('dokumenterne kan oversættes med pdflatex (egen figur + eksemplerne)', { skip: !latex && 'ingen pdflatex' }, () => {
  const d = mkdtempSync(join(tmpdir(), 'tikz-'));
  const figurer = [['egen', tilTikz(scene, egen)], ...eksempler.map((e) => [e.id, tilTikz(e.scene, e.scene.ops)])];
  for (const [navn, { dokument }] of figurer) {
    writeFileSync(join(d, `${navn}.tex`), dokument);
    execFileSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', `${navn}.tex`], { cwd: d, stdio: 'ignore' });
  }
});

test('navne: grader og græske bogstaver bliver til TeX', async () => {
  const { texNavn } = await import('../web/src/geo/tikz.ts');
  assert.equal(texNavn('50°'), '50^\\circ');
  assert.equal(texNavn('α'), '\\alpha');
  assert.equal(texNavn('2β'), '2\\beta');
  assert.equal(texNavn('A_1'), 'A_1');
});
