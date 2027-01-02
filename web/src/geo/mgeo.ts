// Tegnebrættet → Python (tools/geo/mgeo.py) → manim. Figuren skrives som en konstruktion (Midpoint(A, B), Parallel(…),
// Circumcircle(A, B, C) …), når objekterne husker, hvordan de blev lavet (`kon`), ellers med koordinater. Filen kan
// lægges direkte i fx geometri_videre/fig/ eller content/koncepter/fig/ og bruges både på siden og i manim:
//   from mgeo import load, to_manim;  figur = to_manim(load("figur.py"))
import type { Op, Scene, Vec } from './kernel.ts';

const MGEO_NAVNE = new Set(['UP', 'DOWN', 'LEFT', 'RIGHT', 'UL', 'UR', 'DL', 'DR', 'Dot', 'Point', 'Line', 'Circle', 'Angle',
  'Polygon', 'Ray', 'Segment', 'FullLine', 'config', 'math', 'json', 'sys', 'Path', 'None', 'True', 'False', 'and', 'or',
  'not', 'in', 'is', 'if', 'as', 'def', 'del', 'for']);
const tal = (x: number) => {
  const r = Math.round(x * 1e4) / 1e4;
  return Object.is(r, -0) ? '0' : String(r);
};
const py = (s: string) => JSON.stringify(s); // "A'" → "A'" (JSON-strenge er gyldige Python-strenge)
const RETTE = new Set(['seg', 'line', 'ray']);

export function tilMgeo(scene: Scene, ops: Op[], titel = 'Tegnet på Mentorgruppens tegnebræt'): string {
  const byId = new Map(ops.map((o) => [o.id, o]));
  const pos = (id: string): Vec | null => { const o = byId.get(id); return o?.t === 'pt' ? [o.x, o.y] : null; };
  const kurve = (id: string) => byId.get(id.split('#')[0]);
  // Et kon-kald kan kun bruges, hvis alt det henviser til findes endnu (ellers: koordinater).
  const konOk = (o: Op) => !!o.kon && o.kon.a.every((x) => typeof x === 'number' || !!kurve(x));

  // ---- Hvilke objekter skal med? Alle synlige, plus det de bygger på.
  const brug = new Set<string>();
  const kraev = (id: string) => {
    const base = id.split('#')[0];
    if (brug.has(base)) return;
    const o = byId.get(base);
    if (!o) return;
    brug.add(base);
    if (o.kon && konOk(o)) { for (const x of o.kon.a) if (typeof x === 'string') kraev(x); return; }
    if (o.t === 'seg' || o.t === 'line' || o.t === 'ray') { kraev(o.a); kraev(o.b); }
    else if (o.t === 'circ') kraev(o.c);
    else if (o.t === 'poly') o.pts.forEach(kraev);
    else if (o.t === 'ang') kraev(o.v);
  };
  for (const o of ops) if (o.t !== 'pt' || !o.skjult) kraev(o.id);

  // ---- Variabelnavne: punkter efter navnet (A_1 → A1, A' → Ap), streger l1, cirkler k1, polygoner g1.
  const navne = new Map<string, string>(), brugte = new Set<string>();
  const giv = (id: string, oenske: string) => {
    let n = oenske.replace(/'/g, 'p').replace(/[^A-Za-z0-9_]/g, '');
    if (!n || /^\d/.test(n)) n = 'P' + n;
    let m = n, i = 2;
    while (brugte.has(m) || MGEO_NAVNE.has(m)) m = `${n}_${i++}`;
    brugte.add(m); navne.set(id, m);
    return m;
  };
  const taeller: Record<string, number> = {};
  const naeste = (p: string) => `${p}${(taeller[p] = (taeller[p] ?? 0) + 1)}`;
  for (const o of ops) if (o.t === 'pt' && o.navn && brug.has(o.id)) giv(o.id, o.navn);

  const linjer: string[] = [];
  const skrevet = new Set<string>();
  const v = (id: string) => navne.get(id) ?? '?';
  // En ret kurve som argument: en polygonside er (A, B) – eller et skjult linjestykke, hvor der kræves et objekt.
  const ret = (id: string, objekt = false) => {
    const [op, side] = id.split('#');
    const o = byId.get(op);
    if (o?.t === 'poly' && side !== undefined) {
      const a = v(o.pts[Number(side)]), b = v(o.pts[(Number(side) + 1) % o.pts.length]);
      return objekt ? `Line(${a}, ${b}, hidden=True)` : `(${a}, ${b})`;
    }
    return v(op);
  };
  const stil = (o: Op) => `${o.farve ? `, color=${py(o.farve)}` : ''}${o.stiplet ? ', dashed=True' : ''}`;
  const etiket = (o: Op) => (o.t === 'pt' && !o.skjult && o.navn ? `, ${py(o.navn)}` : '') + (o.t === 'pt' && o.ret ? `, direction=${py(o.ret)}` : '');
  const skjul = (o: Op) => (o.t === 'pt' && o.skjult ? ', hidden=True' : '');

  const punkt = (o: Extract<Op, { t: 'pt' }>) => {
    const n = navne.get(o.id) ?? giv(o.id, naeste(o.skjult ? 'h' : 'p'));
    const k = konOk(o) ? o.kon! : null;
    const a = k?.a ?? [];
    const s = (i: number) => v(a[i] as string);
    const rest = `${etiket(o)}${stil(o)}${skjul(o)}`;
    let udtryk: string | null = null;
    switch (k?.f) {
      case 'Midpoint': udtryk = `Midpoint(${s(0)}, ${s(1)}${rest})`; break;
      case 'Centroid': case 'Orthocenter': case 'Incenter': case 'Circumcenter':
        udtryk = `${k.f}(${s(0)}, ${s(1)}, ${s(2)}${rest})`; break;
      case 'Foot': udtryk = `Foot(${s(0)}, (${s(1)}, ${s(2)})${rest})`; break;
      case 'Reflect': udtryk = `Reflect(${s(0)}, ${ret(a[1] as string)}${rest})`; break;
      case 'PointOn': {
        const kk = kurve(a[0] as string);
        udtryk = `PointOn(${kk?.t === 'circ' ? v(kk.id) : ret(a[0] as string)}, ${tal(a[1] as number)}${rest})`; break;
      }
      case 'Distance': udtryk = `PointOn(Circle(${s(0)}, radius=${tal(a[1] as number)}, hidden=True), ${tal(a[2] as number)}${rest})`; break;
      case 'Intersection': {
        const arg = (x: string) => (kurve(x)?.t === 'circ' ? v(x) : ret(x, true));
        const near = k.near ? `, near=(${tal(k.near[0])}, ${tal(k.near[1])})` : '';
        udtryk = `Intersection(${arg(a[0] as string)}, ${arg(a[1] as string)}${rest}${near})`; break;
      }
      case 'TouchPoint': udtryk = `TouchPoint(${v(a[0] as string)}, ${s(1)}, ${a[2]}${rest})`; break;
      case 'Homothety': udtryk = `Homothety(${s(0)}, ${tal(a[1] as number)}, ${s(2)}${rest})`; break;
    }
    linjer.push(`${n} = ${udtryk ?? `Dot(${tal(o.x)}, ${tal(o.y)}${rest})`}`);
    skrevet.add(o.id);
  };

  const vinkel = (o: Extract<Op, { t: 'ang' }>, fig: { punkter: { id: string; x: number; y: number; skjult?: boolean }[] }) => {
    const V = pos(o.v);
    if (!V) return;
    // Et punkt på hvert ben: det nærmeste, der allerede er med, ellers et skjult hjælpepunkt.
    const ben = (a: number) => {
      const u: Vec = [Math.cos(a), Math.sin(a)];
      let best: string | undefined, bd = Infinity;
      for (const p of fig.punkter) {
        if (!skrevet.has(p.id) || p.id === o.v) continue;
        const w: Vec = [p.x - V[0], p.y - V[1]], t = w[0] * u[0] + w[1] * u[1];
        if (t > 1e-9 && Math.abs(w[0] * u[1] - w[1] * u[0]) < 1e-6 * Math.max(1, t) && t < bd) { bd = t; best = p.id; }
      }
      return best ? v(best) : `Dot(${tal(V[0] + u[0])}, ${tal(V[1] + u[1])}, hidden=True)`;
    };
    const navn = o.navn ? `, label=${py(o.navn)}` : '';
    const buer = o.buer && o.buer !== 1 ? `, marks=${o.buer}` : '';
    linjer.push(`Angle(${ben(o.a1)}, ${v(o.v)}, ${ben(o.a2)}${navn}${buer}${o.farve ? `, color=${py(o.farve)}` : ''})`);
  };

  const pts = ops.filter((o): o is Extract<Op, { t: 'pt' }> => o.t === 'pt');
  for (const o of ops) {
    if (!brug.has(o.id)) continue;
    if (o.t === 'pt') { punkt(o); continue; }
    const k = konOk(o) ? o.kon! : null;
    const a = k?.a ?? [];
    if (RETTE.has(o.t) && (o.t === 'seg' || o.t === 'line' || o.t === 'ray')) {
      const n = giv(o.id, naeste('l'));
      const st = stil(o);
      let u: string;
      switch (k?.f) {
        case 'Parallel': case 'Perpendicular': u = `${k.f}(${ret(a[0] as string)}, ${v(a[1] as string)}${st})`; break;
        case 'PerpBisector': u = `PerpBisector(${v(a[0] as string)}, ${v(a[1] as string)}${st})`; break;
        case 'Bisector': u = `Bisector(${v(a[0] as string)}, ${v(a[1] as string)}, ${v(a[2] as string)}${st})`; break;
        case 'Tangent': u = `Tangent(${v(a[0] as string)}, ${v(a[1] as string)}${st})`; break;
        case 'RadicalAxis': u = `RadicalAxis(${v(a[0] as string)}, ${v(a[1] as string)}${st})`; break;
        default: u = `${o.t === 'seg' ? 'Line' : o.t === 'line' ? 'FullLine' : 'Ray'}(${v(o.a)}, ${v(o.b)}${st})`;
      }
      linjer.push(`${n} = ${u}`);
    } else if (o.t === 'circ') {
      const n = giv(o.id, naeste('k'));
      const st = stil(o);
      let u: string;
      switch (k?.f) {
        case 'Circumcircle': case 'Incircle': u = `${k.f}(${v(a[0] as string)}, ${v(a[1] as string)}, ${v(a[2] as string)}${st})`; break;
        case 'Homothety': u = `Homothety(${v(a[0] as string)}, ${tal(a[1] as number)}, ${v(a[2] as string)}${st})`; break;
        case 'Through': u = `Circle(${v(a[0] as string)}, through=${v(a[1] as string)}${st})`; break;
        default: u = `Circle(${v(o.c)}, radius=${tal(o.r)}${st})`;
      }
      linjer.push(`${n} = ${u}`);
    } else if (o.t === 'poly') {
      linjer.push(`${giv(o.id, naeste('g'))} = Polygon(${o.pts.map(v).join(', ')}${o.fyld ? ', fill=True' : ''}${stil(o)})`);
    } else if (o.t === 'ang') vinkel(o, { punkter: pts });
  }

  // Udsnittet: mgeo finder selv et, der passer til figuren (tegnebrættets udsnit følger skærmen og er ofte for stort).
  const cfg: string[] = [];
  if (scene.maal) cfg.push(scene.maal === 'knap' ? "measures='button'" : 'measures=True');
  return [
    `# ${titel}`,
    '# Platformen: "Figur: <fil>.py" i en koncept-opgave.  manim: from mgeo import load, to_manim; to_manim(load("<fil>.py"))',
    'from mgeo import *',
    '',
    ...(cfg.length ? [`config(${cfg.join(', ')})`] : []),
    ...linjer,
    '',
  ].join('\n');
}
