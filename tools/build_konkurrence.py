#!/usr/bin/env python3
"""Bygger Konkurrence-sættet (30 opgaver) til Mentorgruppen.

Kør fra GM_TC/traeningsgym:  python3 tools/build_konkurrence.py
- læser content/konkurrence.js (algebra-tekster hentes fra ../algebra/arcade/content.js)
- tjekker at ingen Abel-opgave er brugt i breakout, i træningsgym-ugerne (supabase/seed.sql) eller i geometry_smash,
  og at hvert Abel-svar = den officielle løsning i loesninger.txt
- rækkefølgen er den i content/konkurrence.js; tjekker at nøglen (Abel-nr; kval-opgave k = KVAL_KEY(k)) aldrig falder
- klipper figurer ud af opgaver.pdf og tegner alle geometrifigurer med TikZ (content/konkurrence_fig/*.tikz) -> web/public/fig/
- skriver supabase/seed_konkurrence.sql (med svar; .gitignore'd) og konkurrence/{konkurrence,facit}.tex + .pdf

Ekstraopgaver under konkurrencen:  python3 tools/build_konkurrence.py --ekstra
- læser content/konkurrence_ekstra.js; opgaverne bliver nr. N+1, N+2, … (tilføjes bagerst)
- tjekker det samme + at ingen af dem allerede er i content/konkurrence.js
- skriver supabase/seed_konkurrence_ekstra.sql, som KUN indsætter/opdaterer disse opgaver
  (ingen omnummerering og ingen sletning: holdenes forsøg på de første N røres ikke)
  og konkurrence/ekstra.pdf + konkurrence/ekstra_facit.pdf
"""
import base64, json, re, subprocess, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_weeks  # noqa: E402
from build_weeks import GM, HERE, breakout, crop, load_js, official, season  # noqa: E402

CONTEST = 1
TITLE = 'Konkurrence'
OPENS = '2026-11-15 16:15'   # dansk tid
CLOSES = '2026-11-15 17:15'
N = 30
EKSTRA = '--ekstra' in sys.argv
SMASH = Path.home() / 'TC/HowToWinMathCompetitions/Geometri_Runde_1/geometry_smash/abelkonkurransen_geometri.tex'
OUT = HERE / 'konkurrence'
# Figurerne må ikke ligge i det offentlige repo før konkurrencen: de lægges i konkurrence/fig (gitignored)
# og kommer med i seed'en som data-URI, så de er låst bag RLS ligesom opgaveteksten.
FIG = OUT / 'fig'
build_weeks.FIG = FIG


def KVAL_KEY(k):
    """Kval-opgaverne er sværere end Abel: opgave k placeres som Abel-opgave 8 + 2k."""
    return 8 + 2 * k


def gym_ids():
    seed = (HERE / 'supabase' / 'seed.sql').read_text(encoding='utf-8')
    return set(re.findall(r"insert into problems \(id[^']*'(\w+/\d{4}-\d+)'", seed))


def kval_source(year, nr):
    y = f'{year}/{str(year + 1)[2:]}' if year >= 2016 else str(year)
    return f'Skolornas matematiktävling {y}, kval, opg. {nr}'


def kval_figures():
    """Figurer til kval-opgaverne, tegnet med TikZ."""
    figs = {f.stem + '.png': f.read_text(encoding='utf-8') for f in sorted((HERE / 'content' / 'konkurrence_fig').glob('*.tikz'))}
    tmp = OUT / 'fig_build'
    tmp.mkdir(parents=True, exist_ok=True)
    for name, body in figs.items():
        tex = tmp / (Path(name).stem + '.tex')
        tex.write_text('\\documentclass[border=6pt]{standalone}\n\\usepackage{tikz}\n\\usetikzlibrary{calc}\n'
                       '\\begin{document}\n' + body + '\n\\end{document}\n', encoding='utf-8')
        subprocess.run(['pdflatex', '-interaction=nonstopmode', '-halt-on-error', tex.name], cwd=tmp, check=True,
                       capture_output=True)
        subprocess.run(['pdftocairo', '-png', '-singlefile', '-r', '200', tex.with_suffix('.pdf').name,
                        str(FIG / Path(name).stem)], cwd=tmp, check=True)
        subprocess.run(['magick', str(FIG / name), '-resize', '900x520>', '-colors', '16', '-strip', str(FIG / name)], check=True)
    return set(figs)


def load(name='konkurrence.js'):
    probs = load_js(HERE / 'content' / name, 'KONK')
    arcade = {p['id']: p for p in load_js(GM / 'algebra' / 'arcade' / 'content.js', 'ABEL')}
    for p in probs:
        if p['src'] == 'abel' and p['text'] is None:
            a = arcade[p['id']]
            p['text'], p['opts'] = a['text'], a['opts']
            p['arcade_ans'] = a['ans']
    return probs


def main():
    errors = []
    FIG.mkdir(parents=True, exist_ok=True)
    base = load()
    probs = load('konkurrence_ekstra.js') if EKSTRA else base
    start = len(base) + 1 if EKSTRA else 1
    gym = gym_ids()
    smash = set(re.findall(r'label\{opg:(\d{4}-\d+)\}', SMASH.read_text(encoding='utf-8')))
    offs, used = {}, {}
    drawn = kval_figures()

    for p in probs:
        if p['src'] == 'abel':
            t = p['topic']
            if t not in offs:
                offs[t], used[t] = official(t), breakout(t)
            p['pid'] = f"{t}/{p['id']}"
            p['key'] = int(p['id'].split('-')[1])
            p['source'] = season(p['id'])
            p['ans'] = offs[t].get(p['id'])
            if p['ans'] is None:
                errors.append(f"{p['pid']}: intet svar i loesninger.txt")
            if p.get('arcade_ans') and p['arcade_ans'] != p['ans']:
                errors.append(f"{p['pid']}: arcade siger {p['arcade_ans']}, løsningen {p['ans']}")
            if p['id'] in used[t]:
                errors.append(f"{p['pid']}: er brugt i breakout")
            if p['pid'] in gym:
                errors.append(f"{p['pid']}: er brugt i træningsgym-ugerne")
            if p['id'] in smash:
                errors.append(f"{p['pid']}: er i geometry_smash")
            p['figure'] = crop(t, p) if p['fig'] else None
        else:
            p['pid'] = f"geometri/{p['id']}"
            p['key'] = KVAL_KEY(p['nr'])
            p['source'] = kval_source(p['year'], p['nr'])
            if p['figure'] not in drawn:
                errors.append(f"{p['pid']}: mangler TikZ-figur content/konkurrence_fig/{p['figure'][:-4]}.tikz")
        if len(p['opts']) != 5:
            errors.append(f"{p['pid']}: {len(p['opts'])} svarmuligheder")
        if p['ans'] not in list('ABCDE'):
            errors.append(f"{p['pid']}: ugyldigt svar {p['ans']}")
    ids = [p['pid'] for p in probs]
    if len(set(ids)) != len(ids):
        errors.append('dubletter i content/konkurrence.js')
    if EKSTRA:
        old = {f"{p['topic']}/{p['id']}" if p['src'] == 'abel' else f"geometri/{p['id']}" for p in base}
        errors += [f"{i}: er allerede i content/konkurrence.js" for i in ids if i in old]
        if len(base) != N:
            errors.append(f'content/konkurrence.js har {len(base)} opgaver, ventede {N}')
    elif len(probs) != N:
        errors.append(f'{len(probs)} opgaver, ventede {N}')
    if errors:
        print('\n'.join('FEJL: ' + e for e in errors))
        sys.exit(1)

    # Stigende sværhed: rækkefølgen i content-filen, og nøglen må aldrig falde.
    for a, b in zip(probs, probs[1:]):
        if b['key'] < a['key']:
            errors.append(f"{b['pid']} (nøgle {b['key']}) står efter {a['pid']} (nøgle {a['key']})")
    unused = drawn - {p['figure'] for p in base + (probs if EKSTRA else []) if p['src'] == 'kval'}
    if unused:
        errors.append(f'ubrugte TikZ-figurer: {sorted(unused)}')
    if errors:
        print('\n'.join('FEJL: ' + e for e in errors))
        sys.exit(1)

    from collections import Counter
    print('emner:', dict(Counter(p['topic'] for p in probs)), '· svar:', dict(sorted(Counter(p['ans'] for p in probs).items())))
    for nr, p in enumerate(probs, start):
        print(f"{nr:2} {p['topic']:13} {p['source']:45} {p['ans']}{'  [figur]' if p['figure'] else ''}")

    write_sql(probs, start)
    write_tex(probs, start)


def data_uri(name):
    if name is None:
        return None
    return 'data:image/png;base64,' + base64.b64encode((FIG / name).read_bytes()).decode()


def write_sql(probs, start=1):
    def lit(s):
        return '$q$' + s + '$q$' if s is not None else 'null'
    if EKSTRA:
        sql = ['-- GENERERET af tools/build_konkurrence.py --ekstra. Indeholder svarene: må ikke committes.',
               f'-- Tilføjer opgave {start}–{start + len(probs) - 1} bagerst i konkurrencen. Rører ikke de første {start - 1}, holdene eller forsøgene.',
               '-- Eleverne skal genindlæse siden for at se dem.', 'begin;']
    else:
        sql = ['-- GENERERET af tools/build_konkurrence.py. Indeholder svarene: må ikke committes eller lægges på hjemmesiden.',
           '-- Kør efter schema.sql. Kan køres igen: opgaver og svar opdateres; hold og forsøg bevares.', 'begin;',
           f"insert into contests (id, title, opens_at, closes_at) values ({CONTEST}, '{TITLE}', "
           f"timestamptz '{OPENS} Europe/Copenhagen', timestamptz '{CLOSES} Europe/Copenhagen')\n"
           f"  on conflict (id) do update set title = excluded.title, opens_at = excluded.opens_at, closes_at = excluded.closes_at;",
           f"update contest_problems set nr = -nr where contest_id = {CONTEST};"]
    for nr, p in enumerate(probs, start):
        sql.append(f"insert into contest_problems (id, contest_id, nr, topic, source, text, opts, figure) values ('{p['pid']}', "
                   f"{CONTEST}, {nr}, '{p['topic']}', '{p['source']}', {lit(p['text'])}, "
                   f"{lit(json.dumps(p['opts'], ensure_ascii=False))}::jsonb, {lit(data_uri(p['figure']))})\n"
                   f"  on conflict (id) do update set contest_id = excluded.contest_id, nr = excluded.nr, topic = excluded.topic, "
                   f"source = excluded.source, text = excluded.text, opts = excluded.opts, figure = excluded.figure;")
        sql.append(f"insert into contest_answers (problem_id, letter) values ('{p['pid']}', '{p['ans']}') "
                   f"on conflict (problem_id) do update set letter = excluded.letter;")
    if not EKSTRA:
        sql.append(f'delete from contest_problems where contest_id = {CONTEST} and nr < 0;')
    sql.append('commit;')
    name = 'seed_konkurrence_ekstra.sql' if EKSTRA else 'seed_konkurrence.sql'
    (HERE / 'supabase' / name).write_text('\n'.join(sql) + '\n', encoding='utf-8')
    print('skrev supabase/' + name)


EMNE = {'algebra': 'Algebra', 'kombinatorik': 'Kombinatorik', 'talteori': 'Talteori', 'geometri': 'Geometri'}


def tex_math(s):
    return s.replace('\\lt', '<').replace('\\gt', '>').replace('–', '--')


PREAMBLE = r"""\documentclass[11pt]{article}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[danish]{babel}
\usepackage{amsmath,amssymb}
\usepackage[margin=2.3cm]{geometry}
\usepackage{graphicx}
\usepackage{parskip}
\usepackage{xcolor}
\usepackage{newpxtext,newpxmath}
\usepackage[most]{tcolorbox}
\usepackage{fancyhdr}
\usepackage{array,booktabs,longtable}
\definecolor{myblue}{HTML}{004B5E}
\definecolor{lysblaa}{HTML}{EEF4F6}
\definecolor{graa}{HTML}{8A9499}
\pagestyle{fancy}
\fancyhf{}
\renewcommand{\headrulewidth}{0.4pt}
\renewcommand{\headrule}{\hbox to\headwidth{\color{myblue}\leaders\hrule height \headrulewidth\hfill}}
\fancyhead[L]{\small\sffamily\color{myblue}\textbf{HEADER} \textperiodcentered{} Mentorgruppen}
\fancyhead[R]{\small\sffamily\color{graa}TalentCamp \textperiodcentered{} Mentorgruppen}
\fancyfoot[C]{\small\sffamily\color{graa}\thepage}
\newtcolorbox{opgkort}{enhanced, colback=lysblaa, colframe=lysblaa, arc=3pt, boxrule=0pt,
  borderline west={3pt}{0pt}{myblue}, left=14pt, right=12pt, top=10pt, bottom=10pt, before skip=0pt, after skip=0.6cm}
\newcommand{\opg}[3]{\begin{opgkort}{\sffamily\bfseries\large\color{myblue}Opgave #1}\hfill
  {\sffamily\footnotesize\color{graa}#2}\par\smallskip #3\end{opgkort}}
\begin{document}
\begin{center}
  {\sffamily\fontsize{30}{36}\selectfont\bfseries\color{myblue}TITLE}\par\smallskip
  {\sffamily\large\color{graa}SUBTITLE}
\end{center}
\medskip
"""
WHEN = 'søndag 15.\\,november kl.\\,16.15--17.15'


def compile_tex(name, body):
    (OUT / f'{name}.tex').write_text(body, encoding='utf-8')
    for _ in range(2):
        r = subprocess.run(['pdflatex', '-interaction=nonstopmode', '-halt-on-error', f'{name}.tex'], cwd=OUT,
                           capture_output=True, text=True)
        if r.returncode:
            print(r.stdout[-3000:])
            sys.exit(f'FEJL: pdflatex fejlede på {name}.tex')


def head(header, title, subtitle):
    return PREAMBLE.replace('HEADER', header).replace('SUBTITLE', subtitle).replace('TITLE', title)


def write_tex(probs, start=1):
    """konkurrence.tex: opgaverne (uden svar). facit.tex: svarene for sig."""
    OUT.mkdir(exist_ok=True)
    cards = []
    for nr, p in enumerate(probs, start):
        opts = '\\quad '.join(f'\\textbf{{{L}}}\\;{tex_math(o)}' for L, o in zip('ABCDE', p['opts']))
        if sum(len(o) for o in p['opts']) > 110:
            opts = '\\\\\n'.join(f'\\textbf{{{L}}}\\;{tex_math(o)}' for L, o in zip('ABCDE', p['opts']))
        fig = (f"\\par\\smallskip\\begin{{center}}\\includegraphics[height=3.6cm,width=0.6\\linewidth,keepaspectratio]"
               f"{{fig/{p['figure']}}}\\end{{center}}") if p['figure'] else ''
        cards.append(f"\\opg{{{nr}}}{{{p['source']} \\textperiodcentered{{}} {EMNE[p['topic']]}}}{{%\n{tex_math(p['text'])}{fig}\n"
                     f"\\par\\medskip\\noindent{{\\small {opts}}}}}\n")
    intro = (r"""Opgaverne står i stigende sværhedsgrad. Abel-opgaverne er fra Abelkonkurrencens første runde; geometriopgaverne er fra
den svenske Skolornas matematiktävling (kvalifikationsrunden), hvor vi har tilføjet svarmuligheder.
Rigtigt svar giver 30, 15 eller 5 point i 1., 2.\ eller 3.\ forsøg, og forsøgene deles af hele holdet.
\bigskip

""")
    if EKSTRA:
        intro = f"Ekstraopgaver, der lægges til bagerst i konkurrencen som opgave {start}--{start + len(probs) - 1}.\n\\bigskip\n\n"
    pre = 'ekstra' if EKSTRA else 'konkurrence'
    compile_tex(pre, head('Konkurrence', 'Ekstraopgaver' if EKSTRA else 'Konkurrence',
                          f'{len(probs)} opgaver \\textperiodcentered{{}} {WHEN}')
                + intro + '\n'.join(cards) + '\n\\end{document}\n')

    rows = '\n'.join(f"{nr} & \\textbf{{{p['ans']}}} & {tex_math(p['opts']['ABCDE'.index(p['ans'])]).replace(chr(92) + 'dfrac', chr(92) + 'tfrac')} & "
                     f"{EMNE[p['topic']]} & {{\\small {p['source']}}} \\\\"
                     for nr, p in enumerate(probs, start))
    table = (r"""\renewcommand{\arraystretch}{1.2}
{\small
\begin{longtable}{r c >{\raggedright\arraybackslash}p{4.6cm} l l}
\toprule
\textbf{Opg.} & \textbf{Svar} & \textbf{Værdi} & \textbf{Emne} & \textbf{Kilde} \\
\midrule
\endhead
""" + rows + r"""
\bottomrule
\end{longtable}}
\end{document}
""")
    compile_tex('ekstra_facit' if EKSTRA else 'facit', head('Konkurrence', 'Facit' + (' (ekstra)' if EKSTRA else ''), f'Konkurrence \\textperiodcentered{{}} {WHEN}') + table)
    print(f'skrev konkurrence/{pre}.pdf og konkurrence/{"ekstra_facit" if EKSTRA else "facit"}.pdf')


if __name__ == '__main__':
    main()
