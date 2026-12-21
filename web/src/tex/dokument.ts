// Et helt LaTeX-dokument ud fra brødteksten, så en besvarelse kan oversættes med pdflatex/Overleaf.
const SAETN = [['theorem', 'Sætning'], ['lemma', 'Lemma'], ['proposition', 'Proposition'], ['corollary', 'Korollar'], ['definition', 'Definition'], ['claim', 'Påstand'], ['remark', 'Bemærkning'], ['example', 'Eksempel']];

export function texDokument(tex: string, titel: string, navn: string): string {
  if (tex.includes('\\begin{document}')) return tex;
  const tekst = (t: string) => t.replace(/[\\{}$&#%_^~]/g, (c) => (c === '\\' ? '' : c === '^' || c === '~' ? ' ' : `\\${c}`));
  const saetn = SAETN.filter(([k]) => !new RegExp(`\\\\newtheorem\\*?\\{${k}\\}`).test(tex)).map(([k, n]) => `\\newtheorem*{${k}}{${n}}`);
  return `\\documentclass[11pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage[danish]{babel}
\\usepackage{amsmath,amssymb,amsthm}
\\usepackage[margin=2.5cm]{geometry}
\\usepackage{enumitem,graphicx,tikz}
${saetn.join('\n')}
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
