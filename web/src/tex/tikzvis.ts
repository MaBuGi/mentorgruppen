// En lille del af TikZ → SVG: det, Tegnebrættet eksporterer (geo/tikz.ts), og det mest almindelige i håndskrevne figurer:
// \draw, \fill, \filldraw, \node og \coordinate med linjer, cirkler, rektangler, buer og navne. Andet giver en fejl i
// listen, men resten af figuren vises. Navnene lægges som HTML oven på SVG'en, så de kan indeholde KaTeX-matematik.

type Vec = [number, number];
const NAVNE: Record<string, string> = { // pæne i både lyst og mørkt tema
  black: 'currentColor', white: '#ffffff', red: '#d6245a', blue: '#2e7de9', green: '#587539', orange: '#b15c00', purple: '#9854f1', violet: '#9854f1', gray: '#8990b3', grey: '#8990b3', yellow: '#e0af68', brown: '#a8740d', cyan: '#0f8fa8', magenta: '#d6249a', teal: '#118c74',
};
const TYK: Record<string, number> = { 'ultra thin': 0.1, 'very thin': 0.2, thin: 0.4, semithick: 0.6, thick: 0.8, 'very thick': 1.2, 'ultra thick': 1.6 };
const RETNING: Record<string, Vec> = { above: [0, 1], below: [0, -1], left: [-1, 0], right: [1, 0], 'above left': [-1, 1], 'above right': [1, 1], 'below left': [-1, -1], 'below right': [1, -1] };
const LUFT = 0.3; // cm fra et punkt til midten af dets navn

// "a, b={c, d}" -> [["a", ""], ["b", "c, d"]]
function valg(t: string): [string, string][] {
  const ud: string[] = [''];
  let d = 0;
  for (const c of t) {
    if ('{[('.includes(c)) d++; else if ('}])'.includes(c)) d--;
    if (c === ',' && d === 0) ud.push(''); else ud[ud.length - 1] += c;
  }
  return ud.map((x) => x.trim()).filter(Boolean).map((x) => {
    const m = /^([^={]+?)\s*=\s*([\s\S]*)$/.exec(x);
    return m ? [m[1], m[2].replace(/^\{([\s\S]*)\}$/, '$1').trim()] : [x, ''];
  });
}
const cm = (t: string) => { // længde med enhed -> cm
  const m = /^\s*(-?[\d.]+)\s*(cm|mm|pt|em|ex)?\s*$/.exec(t);
  return m ? Number(m[1]) * ({ cm: 1, mm: 0.1, pt: 0.0351, em: 0.35, ex: 0.15 }[m[2] ?? 'cm'] ?? 1) : NaN;
};
const r3 = (x: number) => Math.round(x * 1000) / 1000;

export function tikzTilHtml(kilde: string, farver: Record<string, string>, tekst: (tex: string) => string, fejl: (pos: number, t: string) => void): string {
  const farve = (t: string): string | null => {
    const [n, pct] = t.trim().split('!');
    const f = Object.hasOwn(farver, n) ? farver[n] : Object.hasOwn(NAVNE, n) ? NAVNE[n] : null;
    if (!f) return null;
    const p = pct === undefined ? 100 : Math.min(100, Math.max(0, Number(pct) || 0));
    return p === 100 ? f : `color-mix(in srgb, ${f} ${p}%, transparent)`;
  };
  const navne: Record<string, Vec> = Object.create(null);
  const former: string[] = [], tekster: { p: Vec; html: string; farve: string }[] = [];
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const med = ([x, y]: Vec, m = 0) => { x0 = Math.min(x0, x - m); x1 = Math.max(x1, x + m); y0 = Math.min(y0, y - m); y1 = Math.max(y1, y + m); };
  // Kommentarer erstattes af mellemrum, så positionerne passer.
  const s = kilde.replace(/(^|[^\\])(%.*)$/gm, (_m, a, k) => a + ' '.repeat(k.length));

  let i = 0;
  let skala = 1;
  const hop = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  const klamme = (aab: string, luk: string): string | null => {
    hop();
    if (s[i] !== aab) return null;
    let d = 0;
    for (let j = i; j < s.length; j++) {
      if (s[j] === '\\') { j++; continue; }
      if (s[j] === aab) d++;
      else if (s[j] === luk && --d === 0) { const t = s.slice(i + 1, j); i = j + 1; return t; }
    }
    return null;
  };
  const laes = (t: string): Vec | null => {
    let m = /^\s*(-?[\d.]+)\s*(?:cm)?\s*([,:])\s*(-?[\d.]+)\s*(?:cm)?\s*$/.exec(t);
    if (m) {
      const [a, b] = [Number(m[1]), Number(m[3])];
      if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 1000 || Math.abs(b) > 1000) return null;
      return m[2] === ',' ? [a, b] : [Math.cos((a * Math.PI) / 180) * b, Math.sin((a * Math.PI) / 180) * b];
    }
    m = /^\s*([^,:()]+?)\s*$/.exec(t);
    return m ? navne[m[1]] ?? null : null;
  };
  const stilAf = (o: [string, string][], cmd: string) => {
    let streg = 'currentColor', fyld: string | null = null, tyk = 0.4, stiplet = '', pil = '', tegnes = cmd === 'draw' || cmd === 'filldraw';
    if (cmd === 'fill' || cmd === 'filldraw') fyld = 'currentColor';
    for (const [k, v] of o) {
      if (k === 'draw') { tegnes = true; if (v) streg = farve(v) ?? streg; }
      else if (k === 'color') { streg = farve(v) ?? streg; if (fyld) fyld = streg; }
      else if (k === 'fill') fyld = v ? farve(v) ?? 'currentColor' : fyld ?? streg;
      else if (k === 'line width') tyk = Math.min(10, cm(v) / 0.0351) || tyk;
      else if (TYK[k] !== undefined) tyk = TYK[k];
      else if (k.includes('dashed')) stiplet = '0.11 0.11';
      else if (k.includes('dotted')) stiplet = '0.02 0.08';
      else if (/^(<|\|)?(stealth|latex)?-(>|stealth|latex|\|)$/.test(k) || k === '<->' || k === '<-') pil = k;
      else { const f = farve(k); if (f) { streg = f; if (fyld) fyld = f; } }
    }
    return { streg, fyld, tyk, stiplet, pil, tegnes };
  };
  // Et navn ved et punkt: retning/afstand/shift fra node-valgene.
  const navn = (p: Vec, o: [string, string][], html: string) => {
    if (!html.trim()) return;
    let q: Vec = [...p], f = 'currentColor';
    for (const [k, v] of o) {
      const r = RETNING[k];
      if (r) { const l = Math.hypot(...r), e = LUFT + (v ? cm(v) || 0 : 0); q = [q[0] + (r[0] / l) * e, q[1] + (r[1] / l) * e]; }
      else if (k === 'shift') { const u = laes(v.replace(/^\(|\)$/g, '')); if (u) q = [q[0] + u[0], q[1] + u[1]]; }
      else if (k === 'color' || k === 'text') f = farve(v) ?? f;
      else f = farve(k) ?? f;
    }
    med(q, 0.3);
    tekster.push({ p: q, html, farve: f });
  };

  const hoved = klamme('[', ']');
  if (hoved) for (const [k, v] of valg(hoved)) if (k === 'scale') skala = Math.min(20, Math.max(0.05, Number(v) || 1));
  const sk = (v: Vec): Vec => [v[0] * skala, v[1] * skala];

  while (hop(), i < s.length) {
    const start = i;
    const m = /^\\(draw|fill|filldraw|path|node|coordinate)(?![a-zA-Z])/.exec(s.slice(i, i + 20));
    const slutning = () => { // hop til efter næste ; uden for {}
      let d = 0;
      for (; i < s.length; i++) { if (s[i] === '{') d++; else if (s[i] === '}') d--; else if (s[i] === ';' && d <= 0) { i++; return; } }
    };
    if (s[i] === ';') { i++; continue; }
    if (!m) {
      const n = /^\\[a-zA-Z]+/.exec(s.slice(i, i + 30))?.[0] ?? s.slice(i, i + 12).trim();
      fejl(start, `TikZ: ${n} kan ikke vises her`);
      slutning();
      if (i <= start) i = start + 1;
      continue;
    }
    const cmd = m[1];
    i += m[0].length;
    let o: [string, string][] = [];
    const flere = () => { for (let v = klamme('[', ']'); v !== null; v = klamme('[', ']')) o = o.concat(valg(v)); };
    flere();

    if (cmd === 'node' || cmd === 'coordinate') {
      const id = klamme('(', ')');
      flere();
      hop();
      let p: Vec = [0, 0];
      if (/^at\b/.test(s.slice(i, i + 3))) {
        i += 2;
        const t = klamme('(', ')'), q = t === null ? null : laes(t);
        if (!q) { fejl(start, `TikZ: punktet (${t ?? ''}) kendes ikke`); slutning(); continue; }
        p = /[,:]/.test(t!) ? sk(q) : q;
      }
      if (id) navne[id.trim()] = p;
      med(p);
      if (cmd === 'node') { const t = klamme('{', '}'); if (t !== null) navn(p, o, tekst(t)); }
      for (const [k, v] of o) if (k === 'label') {
        const x = /^(?:([a-z ]+|-?[\d.]+)\s*:)?([\s\S]*)$/.exec(v)!;
        const vinkel = Number(x[1]);
        const t = tekst(x[2].replace(/^\{([\s\S]*)\}$/, '$1'));
        if (x[1] && Number.isFinite(vinkel)) navn([p[0] + LUFT * Math.cos((vinkel * Math.PI) / 180), p[1] + LUFT * Math.sin((vinkel * Math.PI) / 180)], [], t);
        else navn(p, [[x[1]?.trim() || 'above', '']], t);
      }
      slutning();
      continue;
    }

    // En sti
    const st = stilAf(o, cmd);
    let sti = '', nu: Vec | null = null, foerst: Vec | null = null, vent: '' | '--' | 'rect' = '', ok = true;
    const P = (p: Vec) => `${r3(p[0])} ${r3(-p[1])}`;
    while (hop(), i < s.length && s[i] !== ';') {
      const rest = s.slice(i, i + 12);
      const rel = /^\+\+?/.exec(rest)?.[0];
      if (rel) i += rel.length;
      if (s[i] === '(') {
        const t = klamme('(', ')'), q = t === null ? null : laes(t);
        if (!q) { fejl(start, `TikZ: punktet (${t ?? ''}) kendes ikke`); ok = false; break; }
        const c: Vec = rel || /[,:]/.test(t!) ? sk(q) : q;
        const p: Vec = rel && nu ? [nu[0] + c[0], nu[1] + c[1]] : c;
        med(p);
        if (vent === '--') sti += ` L ${P(p)}`;
        else if (vent === 'rect' && nu) { sti += ` L ${P([p[0], nu[1]])} L ${P(p)} L ${P([nu[0], p[1]])} Z`; } else { sti += ` M ${P(p)}`; foerst = p; }
        vent = '';
        nu = p;
      } else if (rest.startsWith('--')) { vent = '--'; i += 2; }
      else if (rest.startsWith('rectangle')) { vent = 'rect'; i += 9; }
      else if (rest.startsWith('cycle')) { sti += ' Z'; nu = foerst; vent = ''; i += 5; }
      else if (rest.startsWith('circle') && nu) {
        i += 6;
        const v = klamme('[', ']'), v2 = v === null ? klamme('(', ')') : null;
        const t = v !== null ? valg(v).find(([k]) => k === 'radius')?.[1] ?? '' : v2 ?? '';
        const r = cm(t) * (/[a-z]/.test(t) ? 1 : skala);
        if (!(r > 0 && r < 1000)) { fejl(start, 'TikZ: skriv circle[radius=…]'); ok = false; break; }
        med(nu, r);
        sti += ` M ${P([nu[0] + r, nu[1]])} A ${r3(r)} ${r3(r)} 0 1 0 ${P([nu[0] - r, nu[1]])} A ${r3(r)} ${r3(r)} 0 1 0 ${P([nu[0] + r, nu[1]])} Z M ${P(nu)}`;
      } else if (rest.startsWith('arc') && nu) {
        i += 3;
        const v = klamme('[', ']'), v2 = v === null ? klamme('(', ')') : null;
        const d = Object.fromEntries(valg(v ?? ''));
        const [a1, a2, rr] = v !== null ? [Number(d['start angle']), Number(d['end angle'] ?? Number(d['start angle']) + Number(d['delta angle'])), cm(d.radius ?? '')] : (v2 ?? '').split(':').map(Number);
        const r = rr * skala;
        if (![a1, a2, r].every(Number.isFinite) || r <= 0 || r > 1000) { fejl(start, 'TikZ: skriv arc[start angle=…, end angle=…, radius=…]'); ok = false; break; }
        const c: Vec = [nu[0] - r * Math.cos((a1 * Math.PI) / 180), nu[1] - r * Math.sin((a1 * Math.PI) / 180)];
        const n = Math.min(72, Math.max(2, Math.ceil(Math.abs(a2 - a1) / 90) + 1));
        for (let k = 1; k <= n; k++) {
          const v3 = ((a1 + ((a2 - a1) * k) / n) * Math.PI) / 180;
          nu = [c[0] + r * Math.cos(v3), c[1] + r * Math.sin(v3)];
          med(nu);
          sti += ` A ${r3(r)} ${r3(r)} 0 ${Math.abs(a2 - a1) / n > 180 ? 1 : 0} ${a2 > a1 ? 0 : 1} ${P(nu)}`;
        }
      } else if (rest.startsWith('node')) {
        i += 4;
        const v = klamme('[', ']') ?? '';
        const id = klamme('(', ')');
        const t = klamme('{', '}');
        if (nu && t !== null) { if (id) navne[id.trim()] = nu; navn(nu, valg(v), tekst(t)); }
      } else { fejl(start, `TikZ: ${/^\S+/.exec(rest)?.[0] ?? 'tegnet'} kan ikke vises her`); ok = false; break; }
    }
    if (!ok || i >= s.length) { if (ok) fejl(start, 'TikZ: der mangler et ; efter kommandoen'); slutning(); if (!sti) continue; } else i++;
    if (!sti || (!st.tegnes && !st.fyld)) continue;
    // Pile: små trekanter via marker (context-stroke understøttes ikke overalt, så de får stregens farve).
    const mk = st.pil && st.tegnes ? `tikz-pil-${former.length}` : '';
    if (mk) former.push(`<marker id="${mk}" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L6 3L0 6z" fill="${st.streg}"/></marker>`);
    former.push(`<path d="${sti.trim()}" fill="${st.fyld ?? 'none'}"${st.tegnes ? ` stroke="${st.streg}" stroke-width="${r3(st.tyk * 0.045)}" stroke-linejoin="round" stroke-linecap="round"` : ''}${st.stiplet ? ` stroke-dasharray="${st.stiplet}"` : ''}`
      + `${mk && /[>]|-(stealth|latex)/.test(st.pil) ? ` marker-end="url(#${mk})"` : ''}${mk && st.pil.startsWith('<') ? ` marker-start="url(#${mk})"` : ''}/>`);
  }
  if (!(x1 >= x0)) return '';
  const m = 0.15;
  const [bx, by, bw, bh] = [x0 - m, y1 + m, Math.max(x1 - x0, 0.1) + 2 * m, Math.max(y1 - y0, 0.1) + 2 * m];
  return `<div class="tex-tikz" style="width:${r3(bw * 2.4)}em"><svg viewBox="${r3(bx)} ${r3(-by)} ${r3(bw)} ${r3(bh)}" role="img" aria-label="Figur">${former.join('')}</svg>`
    + tekster.map((t) => `<span style="left:${r3((100 * (t.p[0] - bx)) / bw)}%;top:${r3((100 * (by - t.p[1])) / bh)}%;color:${t.farve}">${t.html}</span>`).join('') + '</div>';
}
