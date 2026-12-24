// Et helt LaTeX-dokument ud fra brødteksten, så en besvarelse kan oversættes med pdflatex/Overleaf.
import { MAENGDER } from './tex.ts';

const SAETN = [['theorem', 'Sætning'], ['lemma', 'Lemma'], ['proposition', 'Proposition'], ['corollary', 'Korollar'], ['definition', 'Definition'], ['claim', 'Påstand'], ['remark', 'Bemærkning'], ['example', 'Eksempel']];

export function texDokument(tex: string, titel: string, navn: string): string {
  if (tex.includes('\\begin{document}')) return tex;
  const tekst = (t: string) => t.replace(/[\\{}$&#%_^~]/g, (c) => (c === '\\' ? '' : c === '^' || c === '~' ? ' ' : `\\${c}`));
  const saetn = SAETN.filter(([k]) => !new RegExp(`\\\\newtheorem\\*?\\{${k}\\}`).test(tex)).map(([k, n]) => `\\newtheorem*{${k}}{${n}}`);
  // Talmængderne: genvejene (\N, \Q …) og tegnene (ℕ, ℚ …), som siden kan, men LaTeX ikke kender.
  const brugt = (k: string) => new RegExp(`\\${k}(?![a-zA-Z])`).test(tex);
  const defineret = (k: string) => new RegExp(`\\\\(?:(?:new|renew|provide)command\\*?|def)\\s*\\{?\\s*\\${k}(?![a-zA-Z])`).test(tex);
  const maengder = [
    ...Object.entries(MAENGDER).filter(([k]) => brugt(k) && !defineret(k)).map(([k, v]) => `\\providecommand{${k}}${v.includes('#1') ? '[1]' : ''}{${v}}`),
    ...[...'ℕℤℚℝℂ'].filter((c) => tex.includes(c)).map((c) => `\\DeclareUnicodeCharacter{${c.codePointAt(0)!.toString(16).toUpperCase()}}{\\ensuremath{\\mathbb{${c.normalize('NFKC')}}}}`),
  ];
  return `\\documentclass[11pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage[danish]{babel}
\\usepackage{amsmath,amssymb,amsthm}
\\usepackage[margin=2.5cm]{geometry}
\\usepackage{enumitem,graphicx,tikz}
${[...saetn, ...maengder].join('\n')}
\\title{${tekst(titel)}}
\\author{${tekst(navn)}}
\\date{}
\\begin{document}
\\maketitle

${tex}

\\end{document}
`;
}
export function hentTex(dokument: string, navn: string) {
  const url = URL.createObjectURL(new Blob([dokument], { type: 'application/x-tex' }));
  Object.assign(document.createElement('a'), { href: url, download: `${navn.replace(/[^\wæøåÆØÅ-]+/g, '_')}.tex` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
