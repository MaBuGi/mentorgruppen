#!/usr/bin/env python3
"""Bygger koncept-opgaverne (træet på forsiden) til Mentorgruppen.

Kør fra GM/platform/mentorgruppen:  python3 tools/build_koncepter.py
- læser content/koncepter/<koncept>.txt (gitignored: indeholder facit og løsninger)
- skriver supabase/seed_koncepter.sql (gitignored)

Format for content/koncepter/<koncept>.txt (filnavnet = koncept-id'et i web/src/koncepter/data.ts):
    # kommentar
    navn: Brøker                 (vises for mentorerne under Admin → Runde 2)
    emne: algebra                (algebra | kombinatorik | talteori | geometri; styrer hvilke assistenter der retter)

    @ tal: 3/4 | opg 3           (en opgave, der kan besvares med et tal; facit som heltal, decimal eller brøk)
                                 (| opg 1-2, | opg 3 eller | opg 4-5: sværhedsgrad som i GM 2. runde; standard opg 1-2)
    Opgavetekst, HTML med \\( \\) og \\[ \\]. Flere linjer er tilladt; en tom linje = nyt afsnit.
    Figur: fliser.svg            (valgfri, første linje: content/koncepter/fig/<fil>, lægges ind som data-URI)
    Figur: trekant.py            (eller en interaktiv geometrifigur skrevet med tools/geo/mgeo.py, manim-agtigt)
    Hint: kort hint (valgfrit)
    Løsning: løsningen (valgfri), vises når den er låst op

Facit må også skrives som potenser og simple udtryk, fx 5^65 eller 2^98-1 (se r2_num i schema.sql).
Animeret gennemgang: media/runde2/k-<koncept>_<n>/loesning_01.mp4, _02 … (gitignored; uploades med
tools/upload_r2_media.py). Antallet af klip tælles her og gemmes i r2_problems.klip, så siden kan vise afspilleren.

    @ bevis                      (kun indsendelse af billeder)
    ...

    @ udtryk: a^13 | opg 1-2 | form: reduceret
                                 (svaret er et udtryk; facit i sympy-syntaks med ^ og usynligt gange, fx 2ab, (a+b)^2)
                                 (form: reduceret = højst ét tal/bogstav mere end facit; udfoldet = ganget helt ud;
                                  faktoriseret = et produkt. Formen tjekkes i browseren, se web/src/koncepter/udtryk.ts)
    @ løsninger: -3; 2 | opg 3   (løsningsmængden: tal adskilt af ;, "ingen" eller "alle")
    @ løsninger: (1,2); (3,-4) | x,y   (talsæt for et ligningssystem; de ubekendte står efter |;
                                  "alle" betyder her uendeligt mange løsninger)
    Kontrol: a^2*a^4*a^7         (valgfri, aldrig vist: opgaven i sympy-syntaks; bygningen stopper, hvis den ikke
                                  giver facit. For løsninger: ligningerne adskilt af ;, fx x+y=3; x*y=2)

Udtryk og løsninger regnes ud i testpunkterne web/src/koncepter/punkter.json og gemmes i r2_keys.vaerdier.

Opgave nr. n i filen får id'et r2/k-<koncept>/<n>. Seed-filen kan køres igen; opgaver, der er fjernet fra filen,
slettes kun, hvis ingen har indsendt eller svaret på dem.
"""
import base64, json, re, subprocess, sys
from pathlib import Path
import sympy as sp
from sympy.parsing.sympy_parser import (parse_expr, standard_transformations, implicit_multiplication_application,
                                        convert_xor, split_symbols)

HERE = Path(__file__).resolve().parent.parent
SRC = HERE / 'content' / 'koncepter'
OUT = HERE / 'supabase' / 'seed_koncepter.sql'
FIG = SRC / 'fig'
MGEO = HERE / 'tools' / 'geo' / 'mgeo.py'
MEDIA = HERE / 'media' / 'runde2'
OPENS = '2026-12-01 00:00'
TOPICS = {'algebra', 'kombinatorik', 'talteori', 'geometri'}
PUNKTER = json.loads((HERE / 'web' / 'src' / 'koncepter' / 'punkter.json').read_text())
TRANS = standard_transformations + (split_symbols, implicit_multiplication_application, convert_xor)
SYMS = {c: sp.Symbol(c, positive=True) for c in 'abcdkmnpqrstuvwxyz'}


def sym(s):
    """Et udtryk i sympy (^ = potens, usynligt gange, √ og sqrt)."""
    s = s.strip().replace('√', 'sqrt').replace('·', '*').replace('−', '-').replace(':', '/').replace(',', '.')
    try:
        return parse_expr(s, local_dict=dict(SYMS, sqrt=sp.sqrt), transformations=TRANS)
    except Exception as e:
        sys.exit(f'kan ikke læse udtrykket "{s}": {e}')


def blade(s):
    """Antal tal og bogstaver i et udtryk (som blade() i udtryk.ts)."""
    return len(re.findall(r'\d+(?:[.,]\d+)?|[a-z]', re.sub(r'sqrt', '', s)))


def i_punkter(e, where):
    vals = []
    for pt in PUNKTER:
        v = complex(e.subs({SYMS[k]: sp.Rational(str(x)) for k, x in pt.items() if k in SYMS}).evalf(30))
        assert abs(v.imag) < 1e-12, f'{where}: facit er ikke reelt i testpunkterne'
        vals.append(round(v.real, 12))
    return vals


def topsplit(s, sep=','):
    """Del ved sep, men ikke inde i parenteser: '-sqrt(10),-3*sqrt(10)' -> to dele."""
    dele, dybde, cur = [], 0, ''
    for ch in s:
        dybde += (ch == '(') - (ch == ')')
        if ch == sep and dybde == 0:
            dele.append(cur)
            cur = ''
        else:
            cur += ch
    return dele + [cur]


def loesninger(s, vars_, where):
    """'-3; 2', '(1,2); (3,-4)', 'ingen' eller 'alle' -> 'alle' | [[tal, …], …]."""
    s = s.strip()
    if s == 'alle':
        return 'alle'
    if s == 'ingen':
        return []
    ud = []
    for d in [x.strip() for x in s.split(';') if x.strip()]:
        stk = [x.strip() for x in topsplit(d[1:-1])] if d.startswith('(') and d.endswith(')') else [d]
        assert len(stk) == len(vars_), f'{where}: løsningen {d} skal have {len(vars_)} tal'
        ud.append([float(sp.N(sym(re.sub(r'^[a-z]\s*=', '', x)), 20)) for x in stk])
    return ud


def kontrol_loesninger(k, vars_, where):
    xs = [SYMS[v] for v in vars_]
    xs_r = [sp.Symbol(v, real=True) for v in vars_]
    eqs = []
    for e in [x for x in k.split(';') if x.strip()]:
        l, _, r = e.partition('=')
        eqs.append(sp.Eq(sym(l).subs(dict(zip(xs, xs_r))), sym(r).subs(dict(zip(xs, xs_r)))))
    if len(xs_r) == 1:
        m = sp.solveset(eqs[0], xs_r[0], domain=sp.S.Reals)
        for e in eqs[1:]:
            m = m.intersect(sp.solveset(e, xs_r[0], domain=sp.S.Reals))
        if m == sp.S.Reals:
            return 'alle'
        if isinstance(m, sp.Complement) and m.args[0] == sp.S.Reals:
            return 'alle'  # alle tal undtagen dem, der giver 0 i en nævner
        assert m.is_FiniteSet, f'{where}: kontrol gav {m}'
        return [[float(sp.N(x, 20))] for x in m]
    sols = sp.solve(eqs, xs_r, dict=True)
    ud = []
    for so in sols:
        t = [so.get(x) for x in xs_r]
        if any(v is None or v.free_symbols for v in t):
            return 'alle'  # uendeligt mange løsninger (en hel linje af talsæt)
        if all(sp.N(v).is_real for v in t):
            ud.append([float(sp.N(v, 20)) for v in t])
    return ud


def samme(a, b):
    if a == 'alle' or b == 'alle':
        return a == b
    if len(a) != len(b):
        return False
    rest = list(b)
    for t in a:
        hit = next((u for u in rest if all(abs(x - y) <= 1e-9 * max(1, abs(y)) for x, y in zip(t, u))), None)
        if hit is None:
            return False
        rest.remove(hit)
    return True


def lit(s):
    if s is None:
        return 'null'
    tag = '$q$'
    assert tag not in s
    return f'{tag}{s}{tag}'


def html(text, inline=False):
    paras = [p.strip() for p in re.split(r'\n\s*\n', text.strip()) if p.strip()]
    if inline and len(paras) == 1:
        return paras[0]  # hint: vises inde i en linje
    return ''.join(f'<p>{p}</p>' for p in paras)


def num_ok(s):
    s = s.replace(' ', '').replace(',', '.').replace('−', '-')
    return (re.fullmatch(r'[+-]?(\d+\.?\d*|\.\d+)', s) or re.fullmatch(r'[+-]?\d+/[+-]?[1-9]\d*', s)
            or re.fullmatch(r'[+-]?\d+(\^\d+)?([*·×]\d+(\^\d+)?)*([+-]\d+(\^\d+)?([*·×]\d+(\^\d+)?)*)*', s))


def parse(path):
    concept = path.stem
    assert re.fullmatch(r'[a-z0-9-]+', concept), f'{path.name}: koncept-id må kun have a–z, 0–9 og -'
    txt = path.read_text(encoding='utf-8')
    lines = [l for l in txt.split('\n') if not l.startswith('#')]
    m = re.search(r'^emne:\s*(\w+)', '\n'.join(lines), re.M)
    topic = m.group(1) if m else None
    assert topic in TOPICS, f'{path.name}: emne mangler eller er ukendt'
    m = re.search(r'^navn:\s*(.+)$', '\n'.join(lines), re.M)
    name = m.group(1).strip() if m else concept
    out = []
    for block in re.split(r'^@ ', '\n'.join(lines), flags=re.M)[1:]:
        head, _, body = block.partition('\n')
        head, *opts = [x.strip() for x in head.split('|')]
        lvl, form, vars_ = '1-2', None, ['x']
        for o in opts:
            if o.startswith('opg'):
                lvl = o.removeprefix('opg').strip().replace('–', '-')
            elif o.startswith('form:'):
                form = o[5:].strip()
            elif re.fullmatch(r'[a-z](,[a-z])*', o.replace(' ', '')):
                vars_ = o.replace(' ', '').split(',')
            else:
                sys.exit(f'{path.name}: ukendt tilvalg "| {o}"')
        assert lvl in ('1-2', '3', '4-5'), f'{path.name}: ukendt niveau "{lvl}"'
        nr = len(out) + 1
        where = f'{path.name} opg. {nr}'
        svartype, vaerdier, tal = 'tal', None, None
        if head.startswith('tal:'):
            tal = head[4:].strip()
            assert num_ok(tal), f'{path.name}: "{tal}" er ikke et tal'
        elif head == 'bevis':
            tal = None
        elif head.startswith('udtryk:'):
            svartype, facit = 'udtryk', head[7:].strip()
            e = sym(facit)
            vaerdier = i_punkter(e, where)
            if form == 'reduceret':
                form = f'reduceret:{blade(facit)}'
            assert form is None or form in ('udfoldet', 'faktoriseret') or form.startswith('reduceret:'), f'{where}: ukendt form {form}'
        elif head.startswith('løsninger:'):
            svartype = 'loesninger'
            assert form is None, f'{where}: form bruges ikke til løsninger'
            vaerdier = loesninger(head[10:], vars_, where)
            form = ','.join(vars_)
        else:
            sys.exit(f'{path.name}: ukendt opgavetype "@ {head}"')
        fig = None
        m = re.match(r'Figur:\s*(\S+)\s*\n', body)
        if m:
            f = FIG / m.group(1)
            assert f.suffix in ('.svg', '.py') and f.exists(), f'{path.name}: figuren {f} findes ikke (.svg eller .py)'
            if f.suffix == '.py':  # interaktiv geometrifigur (tools/geo/mgeo.py)
                r = subprocess.run([sys.executable, '-I', str(MGEO), str(f)], capture_output=True, text=True)
                assert r.returncode == 0, f'{path.name}: figuren {f.name} fejler:\n{r.stderr}'
                fig = 'geo:' + r.stdout.strip()
            else:
                fig = 'data:image/svg+xml;base64,' + base64.b64encode(f.read_bytes()).decode()
            body = body[m.end():]
        parts = re.split(r'^(Hint|Løsning|Kontrol):', body, flags=re.M)
        text, fields = parts[0], dict(zip(parts[1::2], parts[2::2]))
        assert text.strip(), f'{path.name}: opgave uden tekst'
        if 'Kontrol' in fields:
            k = fields['Kontrol'].strip()
            if svartype == 'loesninger':
                fundet = kontrol_loesninger(k, vars_, where)
                assert samme(fundet, vaerdier), f'{where}: facit {vaerdier} passer ikke med kontrollen, som giver {fundet}'
            else:
                assert head != 'bevis', f'{where}: kontrol på en bevisopgave'
                fac = sym(tal) if svartype == 'tal' else sym(head[7:])
                d = sp.simplify(sym(k) - fac)
                assert d == 0 or all(abs(x) < 1e-9 for x in i_punkter(d, where)), f'{where}: facit passer ikke med kontrollen (forskel {d})'
        klip = len(list((MEDIA / f'k-{concept}_{nr}').glob('loesning_[0-9][0-9].mp4')))
        out.append(dict(concept=concept, name=name, topic=topic, nr=nr, niveau=lvl, text=html(text), tal=tal, fig=fig, klip=klip,
                        svartype=svartype, form=form, vaerdier=vaerdier, numeric=bool(tal) or svartype != 'tal',
                        hint=html(fields['Hint'], inline=True) if 'Hint' in fields else None,
                        loesning=html(fields['Løsning']) if 'Løsning' in fields else None))
    assert out, f'{path.name}: ingen opgaver'
    return out


def main():
    probs = [p for f in sorted(SRC.glob('*.txt')) for p in parse(f)]
    ids = [f"r2/k-{p['concept']}/{p['nr']}" for p in probs]
    rows = ',\n'.join(
        f"  ({lit(i)}, '{p['topic']}', {p['nr']}, {lit(p['name'])}, {lit(p['text'])}, {lit(p['fig'])}, '{OPENS}', {lit(p['concept'])}, {'true' if p['numeric'] else 'false'}, '{p['niveau']}', {p['klip']}, '{p['svartype']}', {lit(p['form'])})"
        for i, p in zip(ids, probs))
    keys = ',\n'.join(f"  ({lit(i)}, {lit(p['hint'])}, {lit(p['tal'])}, {lit(p['loesning'])}, {lit(json.dumps(p['vaerdier'])) + '::jsonb' if p['vaerdier'] is not None else 'null'})" for i, p in zip(ids, probs))
    keep = ', '.join(lit(i) for i in ids)
    sql = f"""-- Bygget af tools/build_koncepter.py fra content/koncepter/*.txt. Indeholder facit: må aldrig committes.
begin;
delete from r2_problems p where p.concept is not null and p.id not in ({keep})
  and not exists (select 1 from r2_submissions s where s.problem_id = p.id)
  and not exists (select 1 from r2_attempts a where a.problem_id = p.id);
insert into r2_problems (id, topic, nr, source, text, figure, opens_at, concept, numeric, niveau, klip, svartype, form) values
{rows}
  on conflict (id) do update set topic = excluded.topic, nr = excluded.nr, source = excluded.source, text = excluded.text,
    figure = excluded.figure, concept = excluded.concept, numeric = excluded.numeric, niveau = excluded.niveau, klip = excluded.klip,
    svartype = excluded.svartype, form = excluded.form;
insert into r2_keys (problem_id, idea, tal, loesning, vaerdier) values
{keys}
  on conflict (problem_id) do update set idea = excluded.idea, tal = excluded.tal, loesning = excluded.loesning, vaerdier = excluded.vaerdier;
commit;
"""
    OUT.write_text(sql, encoding='utf-8')
    print(f'{OUT.relative_to(HERE)}: {len(probs)} opgaver i {len({p["concept"] for p in probs})} koncepter')


if __name__ == '__main__':
    main()
