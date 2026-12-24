// LaTeX → HTML i browseren: den del af LaTeX, man bruger i en besvarelse (afsnit, overskrifter, lister, lemma/bevis,
// align m.m. med numre og \eqref, tabeller, egne \newcommand og TikZ-figurer fra Tegnebrættet). Matematikken sættes med
// KaTeX. Oversættelsen stopper aldrig ved en fejl: resten vises, og fejlene returneres med linjenummer.
// Al tekst fra eleven escapes, og KaTeX kører uden "trust", så resultatet kan sættes ind som innerHTML hos mentoren.
import katex from 'katex';
import { tikzTilHtml } from './tikzvis.ts';

export type TexFejl = { linje: number; pos: number; tekst: string };
export type TexResultat = { html: string; fejl: TexFejl[] };
export const TEX_MAX = 50_000; // tegn (samme grænse i r2_submit)

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const MAT_ENV = new Set(['equation', 'align', 'gather', 'multline', 'alignat', 'eqnarray', 'displaymath', 'math']);
const nul = <T,>(o: Record<string, T>): Record<string, T> => Object.assign(Object.create(null), o); // opslag på elevens egne ord: uden prototype
const SAETNING: Record<string, string> = {
  theorem: 'Sætning', saetning: 'Sætning', lemma: 'Lemma', proposition: 'Proposition', corollary: 'Korollar', korollar: 'Korollar',
  definition: 'Definition', claim: 'Påstand', paastand: 'Påstand', remark: 'Bemærkning', example: 'Eksempel',
};
const STIL = nul<string>({
  textbf: 'b', emph: 'em', textit: 'em', textsl: 'em', underline: 'u', texttt: 'code', textsc: 'span', textrm: 'span', textnormal: 'span', text: 'span', mbox: 'span',
});
const SKIFT = nul<string>({ bfseries: 'b', bf: 'b', itshape: 'em', it: 'em', em: 'em', ttfamily: 'code' });
const TEGN = nul<string>({
  ae: 'æ', AE: 'Æ', o: 'ø', O: 'Ø', aa: 'å', AA: 'Å', ss: 'ß', dots: '…', ldots: '…', textellipsis: '…', S: '§', LaTeX: 'LaTeX', TeX: 'TeX',
  textbackslash: '\\', textasciitilde: '~', textasciicircum: '^', textendash: '–', textemdash: '—', quad: '\u2003', qquad: '\u2003\u2003',
  textquotedblleft: '“', textquotedblright: '”', copyright: '©', textdegree: '°', today: '', newline: '\n',
});
const ACCENT = nul<string>({ "'": '\u0301', '`': '\u0300', '^': '\u0302', '"': '\u0308', '~': '\u0303' });
// Kommandoer uden betydning på skærmen: antallet af {}-argumenter, der springes over.
const INTET = nul<number>({
  noindent: 0, centering: 0, raggedright: 0, smallskip: 0, medskip: 0, bigskip: 0, newpage: 0, clearpage: 0, pagebreak: 0, linebreak: 0, tableofcontents: 0,
  small: 0, footnotesize: 0, large: 0, Large: 0, LARGE: 0, huge: 0, Huge: 0, normalsize: 0, normalfont: 0, rmfamily: 0, sffamily: 0, hfill: 0, vfill: 0, par: 0,
  hline: 0, protect: 0, relax: 0, selectfont: 0, displaystyle: 0, frenchspacing: 0, null: 0,
  vspace: 1, hspace: 1, usepackage: 1, documentclass: 1, pagestyle: 1, thispagestyle: 1, usetikzlibrary: 1, setlist: 1, geometry: 1, setlength: 2, addtolength: 2, theoremstyle: 1,
  selectlanguage: 1, hypersetup: 1, input: 1, include: 1, bibliographystyle: 1, bibliography: 1, setcounter: 2, cline: 1,
});

const NIVEAU = nul<number>({ section: 0, subsection: 1, subsubsection: 2, paragraph: 3, subparagraph: 3 });

// Genveje til talmængderne og andre pakkers dobbeltstregede bogstaver (dsfont, bbm). amssymb's \mathbb kan KaTeX selv.
// Elevens egne \newcommand går forud. texDokument skriver dem i preamblen, så den hentede fil også kan oversættes.
export const MAENGDER: Record<string, string> = {
  '\\N': '\\mathbb{N}', '\\Z': '\\mathbb{Z}', '\\Q': '\\mathbb{Q}', '\\R': '\\mathbb{R}', '\\C': '\\mathbb{C}', '\\F': '\\mathbb{F}',
  '\\mathds': '\\mathbb{#1}', '\\mathbbm': '\\mathbb{#1}',
};

const cache = new Map<string, { html: string } | { fejl: string; pos: number }>();
function saetMat(tex: string, display: boolean, makroer: Record<string, string>) {
  const noegle = (display ? 'D' : 'I') + tex + '\u0001' + JSON.stringify(makroer);
  let r = cache.get(noegle);
  if (!r) {
    const valg = { displayMode: display, strict: false as const, trust: false, maxSize: 20, maxExpand: 500 };
    try {
      r = { html: katex.renderToString(tex, { ...valg, macros: { ...MAENGDER, ...makroer } }) };
    } catch (e) {
      const p = (e as { position?: number }).position;
      r = { fejl: String((e as Error).message).replace(/^KaTeX parse error:\s*/, ''), pos: typeof p === 'number' ? p : 0 };
    }
    if (cache.size > 3000) cache.clear();
    cache.set(noegle, r);
  }
  return r;
}
// De almindeligste KaTeX-fejl på dansk.
function dansk(m: string): string {
  let x: RegExpExecArray | null;
  if ((x = /Undefined control sequence: (\S+)/.exec(m))) return `Ukendt kommando: ${x[1]}`;
  if ((x = /Expected '(.+?)', got '(.+?)'/.exec(m))) return x[2] === 'EOF' ? `Mangler ${x[1]} i matematikken` : `Forventede ${x[1]}, men fandt ${x[2]}`;
  if (/Double superscript/.test(m)) return 'To ^ i træk: brug {}, fx a^{b^c}';
  if (/Double subscript/.test(m)) return 'To _ i træk: brug {}, fx a_{b_c}';
  if ((x = /Expected group after '(.+?)'/.exec(m))) return `Der mangler noget efter ${x[1]}`;
  if ((x = /No such environment: (\S+)/.exec(m))) return `Ukendt miljø: ${x[1]}`;
  return m.replace(/ at (position \d+|end of input):[\s\S]*$/, '');
}

type Faelles = {
  makroer: Record<string, string>; saetninger: Record<string, { navn: string; nr: boolean }>; farver: Record<string, string>;
  labels: Record<string, string>; kendte: Record<string, string>; fejl: TexFejl[]; billeder: (string | undefined)[];
  titel: string; forfatter: string; dato: string; ligning: number; afsnit: number[]; saetNr: number; senest: string; udvidelser: number;
};

export function texTilHtml(kilde: string, billeder: (string | undefined)[] = []): TexResultat {
  const s = kilde.slice(0, TEX_MAX).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ');
  const koer = (kendte: Record<string, string>) => {
    const f: Faelles = {
      makroer: nul({}), farver: nul({}), labels: nul({}), kendte, fejl: [], billeder, titel: '', forfatter: '', dato: '', ligning: 0, afsnit: [0, 0, 0], saetNr: 0, senest: '', udvidelser: 0,
      saetninger: nul(Object.fromEntries(Object.entries(SAETNING).map(([k, navn]) => [k, { navn, nr: false }]))),
    };
    let [a, b] = [0, s.length];
    const start = /^[^%\n]*?\\begin\{document\}/m.exec(s);
    if (start) { // et helt dokument: preamblen læses kun for \newcommand, \newtheorem, \title …
      new Parser(s, f).preamble(start.index);
      a = start.index + start[0].length;
      const slut = s.indexOf('\\end{document}', a);
      if (slut >= 0) b = slut;
    }
    const html = new Parser(s, f).omraade(a, b, true);
    return { f, html };
  };
  let r = koer(nul({}));
  if (/\\(eq|c)?ref\b/.test(s)) r = koer(r.f.labels); // anden gang kendes alle labels, også dem længere nede
  const set = new Set<string>();
  const fejl = r.f.fejl.filter((e) => { const k = `${e.linje}|${e.tekst}`; return !set.has(k) && !!set.add(k); }).sort((x, y) => x.pos - y.pos);
  return { html: r.html, fejl };
}

class Parser {
  s: string; f: Faelles; fast: number | null; dybde: number;
  // fast: positionen i kilden, når s er en udfoldet makro (så fejl peger på stedet, hvor den bruges).
  constructor(s: string, f: Faelles, fast: number | null = null, dybde = 0) { this.s = s; this.f = f; this.fast = fast; this.dybde = dybde; }

  fejl(i: number, tekst: string) {
    const pos = this.fast ?? i;
    // Linjenummeret tælles kun i den rigtige kilde; for makroer sættes det af kalderen gennem linjeAf.
    this.f.fejl.push({ pos, linje: this.linjeAf(pos), tekst });
  }
  kilde: string | null = null; // den oprindelige kilde, når s er en udfoldet makro
  linjeAf(pos: number) {
    const k = this.kilde ?? this.s;
    let n = 1;
    for (let j = k.indexOf('\n'); j >= 0 && j < pos; j = k.indexOf('\n', j + 1)) n++;
    return n;
  }
  under(s: string, i: number) {
    const p = new Parser(s, this.f, this.fast ?? i, this.dybde + 1);
    p.kilde = this.kilde ?? this.s;
    return p;
  }

  // Den } der lukker { ved i (eller -1). Kommentarer og \{ \} springes over.
  lukket(i: number, b: number, aab = '{', luk = '}'): number {
    let d = 0;
    for (let j = i; j < b; j++) {
      const c = this.s[j];
      if (c === '\\') j++;
      else if (c === '%') { const n = this.s.indexOf('\n', j); if (n < 0 || n >= b) return -1; j = n; }
      else if (c === '{' && aab !== '{') { const n = this.lukket(j, b); if (n < 0) return -1; j = n; }
      else if (c === aab) d++;
      else if (c === luk && --d === 0) return j;
    }
    return -1;
  }
  blanke(i: number, b: number) { while (i < b && /[ \t\n]/.test(this.s[i])) i++; return i; }
  // Et argument efter i: {…} eller ét tegn. Returnerer indholdets grænser og positionen efter.
  arg(i: number, b: number, navn: string): { a: number; b: number; til: number } | null {
    const j = this.blanke(i, b);
    if (this.s[j] !== '{' || j >= b) { this.fejl(i, `Der mangler {…} efter ${navn}`); return null; }
    const e = this.lukket(j, b);
    if (e < 0) { this.fejl(j, `Der mangler en } efter ${navn}{`); return null; }
    return { a: j + 1, b: e, til: e + 1 };
  }
  valg(i: number, b: number): { tekst: string; a: number; b: number; til: number } | null {
    const j = this.blanke(i, b);
    if (j >= b || this.s[j] !== '[') return null;
    const e = this.lukket(j, b, '[', ']');
    return e < 0 ? null : { tekst: this.s.slice(j + 1, e), a: j + 1, b: e, til: e + 1 };
  }
  // \end{navn}, der hører til et \begin{navn}, hvis indhold starter ved i.
  slutPaa(navn: string, i: number, b: number): number {
    const re = new RegExp(`\\\\(begin|end)\\{${navn.replace(/[^\w ]/g, '\\$&')}\\}`, 'g');
    re.lastIndex = i;
    let d = 1;
    for (let m = re.exec(this.s); m && m.index < b; m = re.exec(this.s)) {
      const linje = this.s.slice(this.s.lastIndexOf('\n', m.index) + 1, m.index);
      if (navn !== 'verbatim' && /(^|[^\\])%/.test(linje)) continue;
      d += m[1] === 'begin' ? 1 : -1;
      if (d === 0) return m.index;
    }
    return -1;
  }

  preamble(b: number) {
    const re = /\\(newcommand|renewcommand|providecommand|DeclareMathOperator|def|newtheorem|title|author|date|definecolor)(?![a-zA-Z])\*?/g;
    for (let m = re.exec(this.s); m && m.index < b; m = re.exec(this.s)) {
      if (/(^|[^\\])%/.test(this.s.slice(this.s.lastIndexOf('\n', m.index) + 1, m.index))) continue;
      const til = this.definition(m[1], m[0].endsWith('*'), m.index, m.index + m[0].length, b);
      if (til !== null) re.lastIndex = Math.max(re.lastIndex, til);
    }
  }
  // Kommandoer, der definerer noget. Returnerer positionen efter, eller null hvis navnet ikke er en definition.
  definition(navn: string, stjerne: boolean, i: number, j: number, b: number): number | null {
    const s = this.s, f = this.f;
    if (navn === 'newcommand' || navn === 'renewcommand' || navn === 'providecommand' || navn === 'def' || navn === 'DeclareMathOperator') {
      const k = this.blanke(j, b);
      const m = /^(?:\{\s*(\\(?:[a-zA-Z]+|.))\s*\}|(\\[a-zA-Z]+))/.exec(s.slice(k, Math.min(b, k + 60)));
      if (!m) { this.fejl(i, `Skriv \\${navn}{\\navn}{…}`); return j; }
      let e = k + m[0].length;
      for (let v = this.valg(e, b); v; v = this.valg(e, b)) e = v.til; // [antal]
      while (navn === 'def' && /[#\d]/.test(s[e] ?? '') && e < b) e++;
      const krop = this.arg(e, b, `\\${navn}`);
      if (!krop) return e;
      const tekst = s.slice(krop.a, krop.b);
      f.makroer[m[1] ?? m[2]] = navn === 'DeclareMathOperator' ? `\\operatorname${stjerne ? '*' : ''}{${tekst}}` : tekst;
      return krop.til;
    }
    if (navn === 'newtheorem') {
      const a1 = this.arg(j, b, '\\newtheorem');
      if (!a1) return j;
      const v = this.valg(a1.til, b);
      const a2 = this.arg(v?.til ?? a1.til, b, '\\newtheorem');
      if (!a2) return a1.til;
      f.saetninger[s.slice(a1.a, a1.b)] = { navn: s.slice(a2.a, a2.b), nr: !stjerne };
      return this.valg(a2.til, b)?.til ?? a2.til;
    }
    if (navn === 'title' || navn === 'author' || navn === 'date') {
      const a1 = this.arg(j, b, `\\${navn}`);
      if (!a1) return j;
      const h = this.omraade(a1.a, a1.b, false);
      if (navn === 'title') f.titel = h; else if (navn === 'author') f.forfatter = h; else f.dato = h;
      return a1.til;
    }
    if (navn === 'definecolor') {
      const m = /^\s*\{(\w+)\}\s*\{HTML\}\s*\{([0-9A-Fa-f]{6})\}/.exec(s.slice(j, Math.min(b, j + 100)));
      if (m) { f.farver[m[1]] = `#${m[2]}`; return j + m[0].length; }
      this.fejl(i, 'Skriv \\definecolor{navn}{HTML}{RRGGBB}');
      return j;
    }
    return null;
  }

  mat(tex: string, i: number, display: boolean, omgiv: [string, string] = ['', '']): string {
    const ren = tex.replace(/(^|[^\\])%.*$/gm, '$1').replace(/\\label\s*\{[^{}]*\}/g, '')
      .replace(/\\(eq)?ref\s*\{([^{}]*)\}/g, (_m, eq, k) => { const n = this.f.kendte[k] ?? '?'; return `\\text{${eq ? `(${n})` : n}}`; });
    if (!ren.trim()) return '';
    const r = saetMat(omgiv[0] + ren + omgiv[1], display, this.f.makroer);
    if ('html' in r) return r.html;
    const ned = ren.slice(0, Math.max(0, r.pos - omgiv[0].length)).split('\n').length - 1; // linjer nede i formlen
    let pos = i;
    for (let k = 0; k < ned && this.fast === null; k++) { const n = this.s.indexOf('\n', pos); if (n < 0) break; pos = n + 1; }
    this.fejl(pos, dansk(r.fejl));
    return `<code class="tex-fejl"${display ? ' data-blok' : ''} title="${esc(dansk(r.fejl))}">${esc(tex.trim())}</code>`;
  }
  // Rækkerne i align/gather, delt ved \\ uden for {} og indre miljøer.
  raekker(t: string): string[] {
    const ud: string[] = [];
    let d = 0, fra = 0;
    for (let j = 0; j < t.length; j++) {
      if (t[j] === '{') d++;
      else if (t[j] === '}') d--;
      else if (t[j] === '\\') {
        if (t.startsWith('\\begin', j)) d++;
        else if (t.startsWith('\\end{', j)) d--;
        else if (t[j + 1] === '\\' && d === 0) { ud.push(t.slice(fra, j)); fra = j + 2; }
        j++;
      }
    }
    ud.push(t.slice(fra));
    return ud;
  }
  matMiljoe(fuldt: string, a: number, b: number): string {
    const s = this.s;
    let navn = fuldt.replace('*', '');
    const nr = !fuldt.endsWith('*') && navn !== 'displaymath' && navn !== 'math';
    if (navn === 'math') return this.mat(s.slice(a, b), a, false);
    if (navn === 'eqnarray') navn = 'align';
    if (navn === 'multline') navn = 'gather';
    let foer = '';
    if (navn === 'alignat') { const k = this.arg(a, b, '\\begin{alignat}'); if (k) { foer = `{${s.slice(k.a, k.b)}}`; a = k.til; } }
    const et = navn === 'equation' || navn === 'displaymath';
    const indhold = s.slice(a, b).replace(/(^|[^\\])%.*$/gm, '$1');
    if (!indhold.trim()) return '';
    const rk = et ? [indhold] : this.raekker(indhold);
    // multline har kun ét nummer (sidste række).
    const kunSidste = fuldt === 'multline';
    const ud = rk.map((r, i) => {
      const label = /\\label\s*\{([^{}]*)\}/.exec(r)?.[1];
      const egen = /\\tag\*?\s*\{([^{}]*)\}/.exec(r)?.[1];
      let t = r.replace(/\\(notag|nonumber)(?![a-zA-Z])/g, '');
      const uden = t !== r || !r.replace(/\\label\s*\{[^{}]*\}/g, '').trim() || (kunSidste && i < rk.length - 1);
      let n = egen;
      if (!egen && nr && !uden) { n = String(++this.f.ligning); t += `\\tag{${n}}`; }
      if (label) { if (n) this.f.labels[label] = n; else this.fejl(a, `\\label{${label}} står på en ligning uden nummer`); }
      return t;
    }).join('\\\\');
    return this.mat(ud, a, true, et ? ['', ''] : [`\\begin{${navn}*}${foer}`, `\\end{${navn}*}`]);
  }

  // Oversætter s[a..b). blok: del i afsnit; ellers løbende tekst (argumenter til \emph{…} osv.).
  omraade(a: number, b: number, blok: boolean): string {
    if (this.dybde > 40) { this.fejl(a, 'Makroen kalder sig selv for mange gange'); return ''; }
    const s = this.s, f = this.f;
    let ud = '', afs = '';
    const luk = () => { if (afs.trim()) ud += `<p>${afs.trim()}</p>`; afs = ''; };
    const klods = (h: string) => { if (blok) { luk(); ud += h; } else afs += h; };
    const faerdig = () => { if (!blok) return afs; luk(); return ud; };
    let i = a;
    while (i < b) {
      const c = s[i];
      if (c === '%') { // kommentar: resten af linjen
        const n = s.indexOf('\n', i);
        i = n < 0 || n >= b ? b : n + 1;
        while (i < b && /[ \t]/.test(s[i])) i++;
        if (s[i] === '\n' && blok) luk();
        continue;
      }
      if (c === '\n') {
        const m = /^\n[ \t]*\n\s*/.exec(s.slice(i, b));
        if (m) { if (blok) luk(); else afs += ' '; i += m[0].length; } else { afs += ' '; i++; }
        continue;
      }
      if (c === '$') {
        const dob = s[i + 1] === '$' && i + 1 < b, start = i + (dob ? 2 : 1);
        const e = this.matSlut(start, b, dob ? '$$' : '$');
        if (e < 0) {
          const st = s.slice(start, b).search(/\n[ \t]*\n/);
          const til = st < 0 ? b : start + st;
          this.fejl(i, `Der mangler et ${dob ? '$$' : '$'}: matematikken bliver ikke afsluttet`);
          afs += `<code class="tex-fejl">${esc(s.slice(i, til))}</code>`;
          i = til;
        } else { afs += this.mat(s.slice(start, e), start, dob); i = e + (dob ? 2 : 1); }
        continue;
      }
      if (c === '{') {
        const e = this.lukket(i, b);
        if (e < 0) { this.fejl(i, 'Der mangler en }'); i++; continue; }
        afs += this.omraade(i + 1, e, false);
        i = e + 1;
        continue;
      }
      if (c === '}') { this.fejl(i, 'Der er en } for meget'); i++; continue; }
      if (c === '^' || c === '_') { this.fejl(i, `${c} kan kun bruges i matematik: skriv fx $a${c}2$`); afs += `<code class="tex-fejl">${c}</code>`; i++; continue; }
      if (c === '&' || c === '#') { this.fejl(i, `${c} har en særlig betydning: skriv \\${c}`); afs += esc(c); i++; continue; }
      if (c === '~') { afs += '&nbsp;'; i++; continue; }
      if (c === '`' || c === "'") {
        if (s[i + 1] === c) { afs += c === '`' ? '“' : '”'; i += 2; } else { afs += c === '`' ? '‘' : '’'; i++; }
        continue;
      }
      if (c === '-' && s[i + 1] === '-') { const tre = s[i + 2] === '-'; afs += tre ? '—' : '–'; i += tre ? 3 : 2; continue; }
      if (c !== '\\') {
        let j = i + 1;
        while (j < b && !/[\\%\n${}^_&#~`'-]/.test(s[j])) j++;
        afs += esc(s.slice(i, j));
        i = j;
        continue;
      }

      // ---- Kommandoer
      const m = /^\\([a-zA-Z]+)(\*?)/.exec(s.slice(i, Math.min(b, i + 80)));
      if (!m) {
        const t = s[i + 1] ?? '';
        if (t === '[' || t === '(') {
          const slut = t === '[' ? '\\]' : '\\)';
          const e = s.indexOf(slut, i + 2);
          const st = s.slice(i + 2, b).search(/\n[ \t]*\n/);
          if (e < 0 || e >= b) {
            const til = st < 0 ? b : i + 2 + st;
            this.fejl(i, `Der mangler ${slut} efter \\${t}`);
            afs += `<code class="tex-fejl">${esc(s.slice(i, til))}</code>`;
            i = til;
          } else { afs += this.mat(s.slice(i + 2, e), i + 2, t === '['); i = e + 2; }
        } else if (t === ']' || t === ')') { this.fejl(i, `\\${t} uden \\${t === ']' ? '[' : '('}`); i += 2; }
        else if (t === '\\') { afs += '<br>'; i = this.valg(i + 2, Math.min(b, i + 20))?.til ?? i + 2; if (s[i] === '*') i++; }
        else if (ACCENT[t] !== undefined) {
          const x = /^\{?\\?([a-zA-Z])\}?/.exec(s.slice(i + 2, Math.min(b, i + 7)));
          if (x) { afs += esc((x[1] + ACCENT[t]).normalize('NFC')); i += 2 + x[0].length; } else i += 2;
        } else if (/[%$&#_{}]/.test(t)) { afs += esc(t); i += 2; }
        else if (t === ',' || t === ';' || t === ':' || t === ' ' || t === '\n') { afs += t === ' ' || t === '\n' ? ' ' : '\u2009'; i += 2; }
        else if (t === '-' || t === '/' || t === '!' || t === '@') i += 2;
        else { this.fejl(i, `Ukendt kommando: \\${t}`); i += 2; }
        continue;
      }
      const navn = m[1], stjerne = m[2] === '*';
      let j = i + 1 + navn.length; // efter navnet, uden stjernen

      if (navn === 'begin') {
        const g = this.arg(j, b, '\\begin');
        if (!g) { i = j; continue; }
        const miljoe = s.slice(g.a, g.b);
        const e = this.slutPaa(miljoe, g.til, b);
        if (e < 0) {
          this.fejl(i, `Der mangler \\end{${miljoe}}`);
          const st = s.slice(g.til, b).search(/\n[ \t]*\n/);
          const til = st < 0 ? b : g.til + st;
          if (MAT_ENV.has(miljoe.replace('*', '')) || miljoe === 'tikzpicture') afs += `<code class="tex-fejl" data-blok>${esc(s.slice(i, til))}</code>`;
          else { i = g.til; continue; }
          i = til;
          continue;
        }
        const til = e + `\\end{${miljoe}}`.length;
        if (MAT_ENV.has(miljoe.replace('*', ''))) afs += this.matMiljoe(miljoe, g.til, e);
        else klods(this.miljoe(miljoe, i, g.til, e));
        i = til;
        continue;
      }
      if (navn === 'end') {
        const g = this.arg(j, b, '\\end');
        this.fejl(i, g ? `\\end{${s.slice(g.a, g.b)}} uden \\begin{${s.slice(g.a, g.b)}}` : '\\end uden \\begin');
        i = g?.til ?? j;
        continue;
      }
      const egen = f.makroer[`\\${navn}`];
      if (egen !== undefined && navn !== 'qedsymbol') {
        // Egen makro i teksten: sæt argumenterne ind, og oversæt resultatet.
        const antal = Math.max(0, ...[...egen.matchAll(/#(\d)/g)].map((x) => Number(x[1])));
        const args: string[] = [];
        for (let n = 0; n < antal; n++) { const g = this.arg(j, b, `\\${navn}`); if (!g) break; args.push(s.slice(g.a, g.b)); j = g.til; }
        if (++f.udvidelser > 2000) { if (f.udvidelser === 2001) this.fejl(i, 'For mange makroer'); i = j; continue; }
        const t = egen.replace(/#(\d)/g, (_x, n) => args[Number(n) - 1] ?? '');
        afs += this.under(t, i).omraade(0, t.length, false);
        if (!antal) j = this.efterNavn(j, b);
        i = j;
        continue;
      }
      const def = this.definition(navn, stjerne, i, j + (stjerne ? 1 : 0), b);
      if (def !== null) { i = def; continue; }
      const overskrift = NIVEAU[navn];
      if (overskrift !== undefined) {
        const g = this.arg(j + (stjerne ? 1 : 0), b, `\\${navn}`);
        if (!g) { i = j; continue; }
        const h = this.omraade(g.a, g.b, false);
        if (overskrift === 3) { if (blok) luk(); afs += `<b>${h}</b>&ensp;`; } else {
          let nr = '';
          if (!stjerne) {
            f.afsnit[overskrift]++;
            for (let n = overskrift + 1; n < 3; n++) f.afsnit[n] = 0;
            nr = f.senest = f.afsnit.slice(0, overskrift + 1).join('.');
          }
          klods(`<h${overskrift + 3}>${nr ? `${nr}&ensp;` : ''}${h}</h${overskrift + 3}>`);
        }
        i = g.til;
        continue;
      }
      if (STIL[navn]) {
        const g = this.arg(j, b, `\\${navn}`);
        if (!g) { i = j; continue; }
        const tag = STIL[navn];
        afs += `<${tag}${navn === 'textsc' ? ' class="tex-sc"' : ''}>${this.omraade(g.a, g.b, false)}</${tag}>`;
        i = g.til;
        continue;
      }
      if (SKIFT[navn]) { // gælder resten af gruppen
        if (blok) { i = this.efterNavn(j, b); continue; }
        return `${afs}<${SKIFT[navn]}>${this.omraade(this.efterNavn(j, b), b, false)}</${SKIFT[navn]}>`;
      }
      if (navn === 'par') { if (blok) luk(); i = this.efterNavn(j, b); continue; }
      if (TEGN[navn] !== undefined) {
        afs += navn === 'newline' ? '<br>' : navn === 'today' ? esc(new Date().toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' })) : esc(TEGN[navn]);
        i = s.startsWith('{}', j) ? j + 2 : this.efterNavn(j, b);
        continue;
      }
      if (navn === 'maketitle') {
        klods(`<div class="tex-titel">${f.titel ? `<h2>${f.titel}</h2>` : ''}${f.forfatter ? `<div>${f.forfatter}</div>` : ''}${f.dato ? `<div>${f.dato}</div>` : ''}</div>`);
        i = j;
        continue;
      }
      if (navn === 'label') {
        const g = this.arg(j, b, '\\label');
        if (g) f.labels[s.slice(g.a, g.b)] = f.senest || '?';
        i = g?.til ?? j;
        continue;
      }
      if (navn === 'ref' || navn === 'eqref' || navn === 'cref') {
        const g = this.arg(j, b, `\\${navn}`);
        if (!g) { i = j; continue; }
        const k = s.slice(g.a, g.b), n = f.kendte[k];
        if (n === undefined) this.fejl(i, `Der er ingen \\label{${k}}`);
        afs += esc(navn === 'eqref' ? `(${n ?? '??'})` : n ?? '??');
        i = g.til;
        continue;
      }
      if (navn === 'qed' || navn === 'qedhere') { afs += this.qed(); i = this.efterNavn(j, b); continue; }
      if (navn === 'item') { this.fejl(i, '\\item skal stå i en liste (itemize eller enumerate)'); i = this.efterNavn(j, b); continue; }
      if (navn === 'verb') {
        const k = j + (stjerne ? 1 : 0), e = s.indexOf(s[k], k + 1);
        if (e < 0 || e >= b) { this.fejl(i, '\\verb bliver ikke afsluttet'); i = j; continue; }
        afs += `<code>${esc(s.slice(k + 1, e))}</code>`;
        i = e + 1;
        continue;
      }
      if (navn === 'footnote') {
        const g = this.arg(j, b, '\\footnote');
        if (!g) { i = j; continue; }
        afs += ` <small>[${this.omraade(g.a, g.b, false)}]</small>`;
        i = g.til;
        continue;
      }
      if (navn === 'textcolor' || navn === 'href') { // farven/linket vises ikke, kun teksten
        const g1 = this.arg(j, b, `\\${navn}`), g2 = g1 && this.arg(g1.til, b, `\\${navn}`);
        if (g2) afs += this.omraade(g2.a, g2.b, false);
        i = g2?.til ?? g1?.til ?? j;
        continue;
      }
      if (navn === 'url') { const g = this.arg(j, b, '\\url'); if (g) afs += `<code>${esc(s.slice(g.a, g.b))}</code>`; i = g?.til ?? j; continue; }
      if (navn === 'caption') { const g = this.arg(j, b, '\\caption'); if (g) klods(`<div class="tex-caption">${this.omraade(g.a, g.b, false)}</div>`); i = g?.til ?? j; continue; }
      if (navn === 'includegraphics') {
        const v = this.valg(j, b), g = this.arg(v?.til ?? j, b, '\\includegraphics');
        if (!g) { i = j; continue; }
        const fil = s.slice(g.a, g.b).trim();
        const nr = Number(/^(?:billede|figur)?\s*(\d+)(?:\.\w+)?$/i.exec(fil)?.[1]);
        const url = nr ? f.billeder[nr - 1] : undefined;
        const br = /width\s*=\s*([\d.]*)\s*\\(?:text|line|column)width/.exec(v?.tekst ?? '');
        const w = br ? Math.min(100, Math.round(100 * (br[1] ? Number(br[1]) || 1 : 1))) : 0;
        if (url) afs += `<img src="${esc(url)}" alt="Billede ${nr}"${w ? ` style="width:${w}%"` : ''}>`;
        else {
          afs += `<span class="tex-mangler">${nr ? `Billede ${nr}` : esc(fil)}</span>`;
          this.fejl(i, nr ? `Billede ${nr} er ikke vedhæftet` : `Vedhæft billedet herunder, og skriv \\includegraphics{billede1}`);
        }
        i = g.til;
        continue;
      }
      if (INTET[navn] !== undefined) {
        j += stjerne ? 1 : 0;
        for (let v = INTET[navn] ? this.valg(j, b) : null; v; v = this.valg(j, b)) j = v.til;
        for (let n = 0; n < INTET[navn]; n++) j = this.arg(j, b, `\\${navn}`)?.til ?? j;
        i = INTET[navn] ? j : this.efterNavn(j, b);
        continue;
      }
      // Ukendt i tekst. Er det en matematik-kommando, mangler der $.
      const erMat = 'html' in saetMat(`\\${navn}`, false, {}) || ['frac', 'sqrt', 'binom', 'overline', 'pmod', 'mathbb', 'mathds', 'mathbbm', 'vec', 'dfrac', 'tfrac', 'widehat'].includes(navn);
      this.fejl(i, erMat ? `\\${navn} er matematik og skal stå mellem $ og $` : `Ukendt kommando: \\${navn}`);
      afs += `<code class="tex-fejl">\\${navn}</code>`;
      i = j;
    }
    return faerdig();
  }
  // Mellemrummet efter en kommando uden argumenter hører til kommandoen (men ikke en blank linje).
  efterNavn(j: number, b: number) {
    const m = /^[ \t]*(\n(?![ \t]*\n)[ \t]*)?/.exec(this.s.slice(j, Math.min(b, j + 200)));
    return j + (m?.[0].length ?? 0);
  }
  // Det $ (eller $$), der afslutter matematikken fra i: ikke \$ og ikke inde i \text{… $x$ …}; højst til næste blanke linje.
  matSlut(i: number, b: number, tegn: '$' | '$$'): number {
    let d = 0, foerste = -1;
    for (let j = i; j < b; j++) {
      const c = this.s[j];
      if (c === '\\') { j++; continue; }
      if (c === '{') d++;
      else if (c === '}') d--;
      else if (c === '\n' && /^\n[ \t]*\n/.test(this.s.slice(j, j + 80))) break;
      else if (this.s.startsWith(tegn, j)) { if (d <= 0) return j; if (foerste < 0) foerste = j; }
    }
    return foerste;
  }
  qed() {
    const t = this.f.makroer['\\qedsymbol'];
    return `<span class="tex-qed">${t !== undefined && this.dybde < 30 ? this.under(t, 0).omraade(0, t.length, false) : '□'}</span>`;
  }

  miljoe(navn: string, i: number, a: number, b: number): string {
    const s = this.s, f = this.f;
    if (navn === 'itemize' || navn === 'enumerate' || navn === 'description') return this.liste(navn, a, b);
    if (navn === 'proof' || navn === 'bevis') {
      const v = this.valg(a, b);
      const titel = v ? this.omraade(v.a, v.b, false) : 'Bevis';
      const har = /\\qed(here)?(?![a-zA-Z])/.test(s.slice(a, b));
      return `<div class="tex-bevis">${this.indled(this.omraade(v?.til ?? a, b, true), `<em>${titel}.</em> `)}${har ? '' : this.qed()}</div>`;
    }
    const th = f.saetninger[navn] ?? (navn.endsWith('*') ? f.saetninger[navn.slice(0, -1)] : undefined);
    if (th) {
      const v = this.valg(a, b);
      const nr = th.nr && !navn.endsWith('*') ? ` ${(f.senest = String(++f.saetNr))}` : '';
      const titel = `<b>${esc(th.navn)}${nr}${v ? ` (${this.omraade(v.a, v.b, false)})` : ''}.</b> `;
      return `<div class="tex-saetning">${this.indled(this.omraade(v?.til ?? a, b, true), titel)}</div>`;
    }
    if (navn === 'center' || navn === 'figure' || navn === 'figure*' || navn === 'table') return `<div class="tex-midt">${this.omraade(this.valg(a, b)?.til ?? a, b, true)}</div>`;
    if (navn === 'quote' || navn === 'quotation' || navn === 'abstract') return `<blockquote>${this.omraade(a, b, true)}</blockquote>`;
    if (navn === 'flushleft' || navn === 'flushright' || navn === 'samepage' || navn === 'document') return this.omraade(a, b, true);
    if (navn === 'minipage') { const v = this.valg(a, b); return this.omraade(this.arg(v?.til ?? a, b, '\\begin{minipage}')?.til ?? a, b, true); }
    if (navn === 'verbatim') return `<pre>${esc(s.slice(a, b).replace(/^\n/, ''))}</pre>`;
    if (navn === 'comment') return '';
    if (navn === 'tabular') return this.tabel(a, b);
    if (navn === 'tikzpicture') {
      return tikzTilHtml(s.slice(a, b), f.farver, (tex) => this.under(tex, i).omraade(0, tex.length, false), (pos, t) => this.fejl(a + pos, t));
    }
    if (/^(aligned|gathered|cases|array|split|[pbvBV]?matrix|smallmatrix)$/.test(navn)) {
      this.fejl(i, `\\begin{${navn}} skal stå inde i matematik, fx \\[ … \\]`);
      return this.mat(s.slice(a, b), a, true, [`\\begin{${navn}}`, `\\end{${navn}}`]);
    }
    this.fejl(i, `Ukendt miljø: ${navn}`);
    return this.omraade(a, b, true);
  }
  indled(html: string, titel: string) { return html.startsWith('<p>') ? `<p>${titel}${html.slice(3)}` : `<p>${titel}</p>${html}`; }

  liste(navn: string, a: number, b: number): string {
    const s = this.s, v = this.valg(a, b);
    a = v?.til ?? a;
    // \item på listens eget niveau (ikke dem i indre lister).
    const punkter: number[] = [];
    let d = 0;
    for (let j = a; j < b; j++) {
      if (s[j] === '%') { const n = s.indexOf('\n', j); if (n < 0 || n >= b) break; j = n; continue; }
      if (s[j] !== '\\') { if (s[j] === '{') d++; else if (s[j] === '}') d--; continue; }
      if (s.startsWith('\\begin{', j)) d += 1;
      else if (s.startsWith('\\end{', j)) d -= 1;
      else if (d === 0 && /^\\item(?![a-zA-Z])/.test(s.slice(j, j + 6))) punkter.push(j);
      j++;
    }
    if (!punkter.length) { if (s.slice(a, b).trim()) this.fejl(a, 'Skriv \\item foran hvert punkt i listen'); return this.omraade(a, b, true); }
    // Nummereringen: enumitem-stil ([label=(\alph*)] eller [(a)]).
    const m = /(?:label\s*=\s*)?(.*?)(\\alph\*|\\Alph\*|\\roman\*|\\Roman\*|\\arabic\*|\b[aAiI1]\b)([^,]*)/.exec(v?.tekst ?? '');
    const rent = (t: string) => t.replace(/[{}$]|\\text\w+/g, '');
    const maerke = (n: number) => {
      if (!m) return `${n}.`;
      const k = m[2].replace(/[\\*]/g, '');
      const rom = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'][n - 1] ?? String(n);
      const t = k === 'alph' || k === 'a' ? String.fromCharCode(96 + n) : k === 'Alph' || k === 'A' ? String.fromCharCode(64 + n)
        : k === 'roman' || k === 'i' ? rom : k === 'Roman' || k === 'I' ? rom.toUpperCase() : String(n);
      return rent(m[1]) + t + rent(m[3]);
    };
    let n = 0;
    const li = punkter.map((p, q) => {
      const til = punkter[q + 1] ?? b;
      const e = this.valg(p + 5, til);
      let mk: string;
      if (e) mk = this.omraade(e.a, e.b, false);
      else { n++; mk = navn === 'enumerate' ? esc((this.f.senest = maerke(n)).trim()) : navn === 'itemize' ? '•' : ''; }
      return `<li><span class="tex-maerke">${navn === 'description' ? `<b>${mk}</b>` : mk}</span><div>${this.omraade(e?.til ?? p + 5, til, true)}</div></li>`;
    }).join('');
    return `<ul class="tex-liste${navn === 'description' ? ' tex-beskriv' : ''}">${li}</ul>`;
  }

  tabel(a: number, b: number): string {
    const g = this.arg(this.valg(a, b)?.til ?? a, b, '\\begin{tabular}');
    if (!g) return '';
    const s = this.s, raekker: string[][] = [[]];
    let fra = g.til, d = 0, mat = false;
    const celle = (til: number) => raekker[raekker.length - 1].push(this.omraade(fra, til, false).trim());
    for (let j = g.til; j < b; j++) {
      const c = s[j];
      if (c === '{') d++;
      else if (c === '}') d--;
      else if (c === '$') mat = !mat;
      else if (c === '&' && d === 0 && !mat) { celle(j); fra = j + 1; }
      else if (c === '\\') { if (s[j + 1] === '\\' && d === 0 && !mat) { celle(j); raekker.push([]); fra = j + 2; } j++; }
    }
    celle(b);
    const r = raekker.filter((x) => x.length > 1 || x[0]);
    return `<div class="tex-tabel"><table>${r.map((x) => `<tr>${x.map((y) => `<td>${y}</td>`).join('')}</tr>`).join('')}</table></div>`;
  }
}
