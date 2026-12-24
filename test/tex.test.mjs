// LaTeX-visningen af besvarelser (web/src/tex). Kør: node --test test/tex.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { texTilHtml } from '../web/src/tex/tex.ts';
import { texDokument } from '../web/src/tex/dokument.ts';
import { tilTikz } from '../web/src/geo/tikz.ts';

const ren = (s, b) => { const r = texTilHtml(s, b); assert.deepEqual(r.fejl, [], s); return r.html; };
const fejl = (s) => texTilHtml(s).fejl.map((f) => `${f.linje}: ${f.tekst}`);
const uden = (h) => h.replace(/<annotation[\s\S]*?<\/annotation>/g, '').replace(/<[^>]*>/g, '');

test('skabelonen besvarelse.tex vises uden fejl', () => {
  const h = ren(readFileSync(new URL('../web/public/latex/besvarelse.tex', import.meta.url), 'utf8'));
  assert.match(h, /<h2>Besvarelse<\/h2>/);
  assert.match(h, /<h3>Opgave<\/h3>/);
  assert.match(h, /<em>Kontrol\.<\/em>/);
  assert.match(h, /tex-qed"><span class="katex/, 'qedsymbol fra preamblen');
  assert.doesNotMatch(h, /usepackage|Skriv i hele/);
});
test('afsnit, stil, kommentarer og tegn', () => {
  assert.equal(ren('Et \\textbf{to \\emph{tre}} % væk\nfire\n\nfem'), '<p>Et <b>to <em>tre</em></b> fire</p><p>fem</p>');
  assert.equal(ren('50\\% -- ``ja\'\' \\ae{}ble, dvs.\\ nej'), '<p>50% – “ja” æble, dvs. nej</p>');
  assert.equal(ren('{\\bfseries fed} ikke'), '<p><b>fed</b> ikke</p>');
});
test('matematik: $, $$, \\( \\[, \\text med $ og display over flere linjer', () => {
  const h = ren('$a$ og $$b$$ og \\(c\\) og \\[d\n+ 1\\] og $\\text{hvis $x$ er}$');
  assert.equal((h.match(/class="katex"/g) ?? []).length, 5);
  assert.equal((h.match(/katex-display/g) ?? []).length, 2);
});
test('talmængder: \\mathbb, genveje, andre pakker og tegn', () => {
  for (const t of ['\\mathbb{Q}', '\\mathbb Q', '\\Q', '\\mathds{Q}', '\\mathbbm{Q}']) assert.match(ren(`$x \\in ${t}$`), /class="mord mathbb"[^>]*>Q</, t);
  for (const t of 'NZQRCF') ren(`$\\${t}_0 \\cup \\mathbb{${t}}^+$`);
  ren('\\usepackage{amssymb} $ℕ \\subset ℤ$ og ℝ');
  assert.match(ren('\\newcommand{\\Q}{\\mathcal{Q}}$\\Q$'), /mathcal/, 'elevens egen går forud');
  assert.deepEqual(fejl('\\Q'), ['1: \\Q er matematik og skal stå mellem $ og $']);
  const d = texDokument('$\\N \\Q \\mathds{1}$ ℝ \\newcommand{\\Q}{q}', 't', 'n');
  assert.ok(d.includes('\\providecommand{\\N}{\\mathbb{N}}') && d.includes('\\providecommand{\\mathds}[1]{\\mathbb{#1}}'));
  assert.ok(d.includes('\\DeclareUnicodeCharacter{211D}{\\ensuremath{\\mathbb{R}}}'));
  assert.ok(!d.includes('\\providecommand{\\Q}') && !d.includes('\\providecommand{\\Z}'));
});
test('ligningsnumre, \\notag, \\label og \\eqref (også fremad)', () => {
  const h = uden(ren('Af \\eqref{b} og (\\ref{a}):\n\\begin{align}\na &= 1 \\label{a} \\\\\nb &= \\begin{pmatrix}1\\\\2\\end{pmatrix} \\notag \\\\\nc &= 3 \\label{b}\n\\end{align}\n\\begin{equation} x \\end{equation}\n\\begin{align*} y &= 2 \\end{align*}'));
  assert.match(h, /^Af \(2\) og \(1\):/);
  assert.match(h, /\(3\)|3/);
  assert.deepEqual(fejl('\\eqref{x}'), ['1: Der er ingen \\label{x}']);
});
test('lister, indlejret, med (a)-mærker', () => {
  const h = ren('\\begin{enumerate}[label=(\\alph*)]\n\\item Et\n\\begin{itemize}\\item i\\end{itemize}\n\\item To\n\\end{enumerate}');
  assert.match(h, /\(a\)<\/span><div><p>Et<\/p><ul/);
  assert.match(h, /\(b\)<\/span><div><p>To/);
});
test('sætninger, bevis og \\newtheorem', () => {
  const h = ren('\\newtheorem{hj}{Hjælpesætning}\\begin{hj}[Euklid] A\\end{hj}\\begin{lemma}B\\end{lemma}\\begin{proof}C\\end{proof}');
  assert.match(h, /<b>Hjælpesætning 1 \(Euklid\)\.<\/b> A/);
  assert.match(h, /<b>Lemma\.<\/b> B/);
  assert.match(h, /<em>Bevis\.<\/em> C<\/p><span class="tex-qed">□/);
});
test('egne makroer i matematik og tekst', () => {
  const h = ren('\\newcommand{\\R}{\\mathbb{R}}\\newcommand{\\del}[2]{$#1 \\mid #2$}\\DeclareMathOperator{\\ord}{ord}\n$x \\in \\R$, \\del{3}{n}, $\\ord(a)$');
  assert.equal((h.match(/class="katex"/g) ?? []).length, 3);
  assert.ok(fejl('\\newcommand{\\a}{\\a\\a}\\a').length > 0, 'uendelig makro stopper');
});
test('fejl på dansk med linjenummer; resten vises stadig', () => {
  assert.deepEqual(fejl('et\nto $x\n\ntre'), ['2: Der mangler et $: matematikken bliver ikke afsluttet']);
  assert.match(texTilHtml('to $x\n\ntre').html, /<p>tre<\/p>/);
  assert.deepEqual(fejl('a\n$\\fracc{1}{2}$'), ['2: Ukendt kommando: \\fracc']);
  assert.deepEqual(fejl('\\alpha er'), ['1: \\alpha er matematik og skal stå mellem $ og $']);
  assert.deepEqual(fejl('x^2'), ['1: ^ kan kun bruges i matematik: skriv fx $a^2$']);
  assert.deepEqual(fejl('\n\\begin{proof} hej'), ['2: Der mangler \\end{proof}']);
  assert.deepEqual(fejl('\\end{proof}'), ['1: \\end{proof} uden \\begin{proof}']);
  assert.deepEqual(fejl('\\begin{align*}\na &= 1 \\\\\nb &= \\foo\n\\end{align*}'), ['3: Ukendt kommando: \\foo']);
});
test('billeder: \\includegraphics{billede1}', () => {
  assert.match(ren('\\includegraphics[width=0.5\\textwidth]{billede1.png}', ['blob:x"y']), /<img src="blob:x&quot;y" alt="Billede 1" style="width:50%">/);
  assert.deepEqual(fejl('\\includegraphics{billede2}'), ['1: Billede 2 er ikke vedhæftet']);
});
test('ingen HTML eller scripts fra eleven slipper igennem', () => {
  for (const s of ['<img src=x onerror=alert(1)>', '$<img src=x onerror=alert(1)>$', '\\textbf{<script>}', '\\begin{<b onclick=1>}x\\end{<b onclick=1>}', '\\verb|<i onclick=1>|',
    '\\newtheorem{a}{<svg onload=1>}\\begin{a}x\\end{a}', '\\includegraphics{"><svg onload=1>}', '$\\href{javascript:alert(1)}{x}$', '$\\foo<svg onload=1>$', '$\\htmlStyle{position:fixed}{x}$',
    '\\begin{tikzpicture}[scale="><svg onload=1>]\\draw["><svg onload=1>, red] (0,0) -- (1,1) node[color="><svg onload=1>] {<svg onload=1>};\\end{tikzpicture}', '\\ref{<svg onload=1>}', '\\title{<svg onload=1>}\\maketitle',
    '\\begin{enumerate}[label=<svg onload=1>\\alph*]\\item x\\end{enumerate}']) {
    const h = texTilHtml(s).html;
    const tags = [...h.matchAll(/<([a-z]+)((?:[^>"]|"[^"]*")*)>/gi)];
    assert.ok(tags.every(([, t, a]) => !/^(script|i)$/i.test(t) && !/\son\w+=/i.test(a.replace(/"[^"]*"/g, '""')) && !/href|position:\s*fixed/.test(a)), `${s}\n${h}`);
    assert.doesNotMatch(h.replace(/"[^"]*"/g, '""'), /<svg onload|<img src=x|<script/, s);
  }
});
test('ord fra Object.prototype og halvt skrevet kilde får den aldrig til at gå ned', () => {
  for (const s of ['\\constructor', '\\begin{constructor}x\\end{constructor}', '\\ref{__proto__}\\label{__proto__}', '\\toString', '\\begin{tikzpicture}\\draw[constructor] (toString) -- (0,0);\\end{tikzpicture}']) texTilHtml(s);
  const t = readFileSync(new URL('../web/public/latex/besvarelse.tex', import.meta.url), 'utf8').split('\\maketitle')[1]
    + '\\begin{tikzpicture}[scale=2]\\coordinate[label=above:$A$] (A) at (0,1);\\draw[thick,->] (A) -- ++(1,0) arc (0:90:1) node[above]{$B$};\\end{tikzpicture}\\begin{tabular}{c|c}a & $b$ \\\\ c & d\\end{tabular}\\footnote{x}\\verb|y|';
  for (let i = 0; i <= t.length; i++) texTilHtml(t.slice(0, i)); // som når man skriver tegn for tegn
  for (let i = 0; i < t.length; i++) texTilHtml(t.slice(0, i) + t.slice(i + 1));
});
test('TikZ fra Tegnebrættet vises', () => {
  const eks = JSON.parse(readFileSync(new URL('../web/src/geo/eksempler.json', import.meta.url)));
  let n = 0;
  for (const e of eks) {
    const scene = e.scene ?? (typeof e.figur === 'string' ? JSON.parse(e.figur.replace(/^geo:/, '')) : e.figur ?? e);
    const { figur } = tilTikz(scene, scene.ops);
    const h = ren(figur);
    assert.match(h, /<svg viewBox/);
    assert.equal((h.match(/<path d=/g) ?? []).length, (figur.match(/\\(draw|fill) ?[[(]/g) ?? []).length);
    n++;
  }
  assert.ok(n > 0);
  assert.match(ren('\\begin{tikzpicture}\\draw[blue, dashed, fill=blue!12] (0,0) -- (4,0) -- (1,3) -- cycle;\\node[above] at (1,3) {$C$};\\end{tikzpicture}'), /color-mix\(in srgb, #2e7de9 12%/);
});
test('en lang besvarelse oversættes hurtigt', () => {
  const a = 'Lad $a_{NR} = \\frac{1}{NR}$ og \\textbf{så} videre med $b^{NR}$.\n\n';
  const s = Array.from({ length: 300 }, (_, i) => a.replaceAll('NR', i)).join('');
  texTilHtml(s);
  const t = performance.now();
  texTilHtml(s + 'x');
  assert.ok(performance.now() - t < 100, 'under 100 ms med cache');
});
