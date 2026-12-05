#!/usr/bin/env python3
"""Bygger Runde 2-fanens opgaver til Mentorgruppen.

Kør fra GM/platform/mentorgruppen:  python3 tools/build_runde2.py
- læser de danske oversættelser i ../Runde2/data/ÅÅÅÅ-ÅÅ.txt (Abel 2. runde og finale) og svarene i ../Runde2/data/svar.txt
- udvalget står i PICK nedenfor: fem opgaver pr. emne, lettest først (ingen med figur)
- skriver supabase/seed_runde2.sql (opgaver + svar og idé til den, der retter; .gitignore'd)

Seed-filen kan køres igen. Opgaver med indsendte løsninger bliver aldrig slettet: fjernes en opgave fra PICK,
bliver den kun slettet, hvis ingen har indsendt noget til den (ellers får den nr. 1000+ og ligger bagerst).
"""
import html, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
ROOT = next(d for d in HERE.parents if (d / 'mentorgruppen').is_dir())  # ~/TC/GM
DATA = ROOT / 'opgavebank' / 'abel_runde2' / 'data'
OUT = HERE / 'supabase' / 'seed_runde2.sql'
OPENS = '2026-11-19 00:00'   # dansk tid

PICK = {
    'algebra': ['2023-24 runde2 1', '2024-25 runde2 7', '2025-26 runde2 8', '2022-23 finale 4a', '2024-25 finale 4b'],
    'kombinatorik': ['2024-25 runde2 2', '2023-24 runde2 5', '2019-20 runde2 9', '2024-25 finale 1a', '2022-23 finale 2b'],
    'talteori': ['2024-25 runde2 10', '2021-22 runde2 9', '2025-26 runde2 9', '2021-22 finale 1', '2022-23 finale 3b'],
    'geometri': ['2025-26 runde2 3', '2023-24 runde2 4', '2025-26 runde2 10', '2022-23 finale 1', '2024-25 finale 3a'],
}
EMNE = {'A': 'algebra', 'G': 'geometri', 'K': 'kombinatorik', 'T': 'talteori'}


def parse(season):
    txt = (DATA / f'{season}.txt').read_text(encoding='utf-8')
    out = {}
    for block in re.split(r'^(?=@ )', txt, flags=re.M):
        if not block.startswith('@ '):
            continue
        head, _, body = block.partition('\n')
        fields = [f.strip() for f in head[2:].split('|')]
        runde, nr = fields[0].split()
        lines = body.strip().split('\n')
        idea = lines.pop(0)[len('Idé:'):].strip() if lines and lines[0].startswith('Idé:') else None
        out[(runde, nr)] = {'tech': fields[1], 'figur': any(f.startswith('figur') for f in fields[2:]), 'idea': idea,
                            'text': '\n'.join(lines).strip()}
    return out


def answers():
    svar = {}
    for line in (DATA / 'svar.txt').read_text(encoding='utf-8').splitlines():
        if line.startswith('#') or not line.strip():
            continue
        season, nr, ans = line.split(' ', 2)
        svar[(season, nr)] = ans.strip()
    return svar


MATH = re.compile(r'(\\\[.*?\\\]|\$.*?\$)', re.S)


def to_html(tex, where):
    """LaTeX-tekst -> HTML med matematik i \\( \\) og \\[ \\] (sættes med KaTeX i browseren)."""
    paras = []
    for para in re.split(r'\n\s*\n', tex.strip()):
        parts = MATH.split(para)
        out = []
        for i, part in enumerate(parts):
            if i % 2:  # matematik
                inner = part[1:-1] if part.startswith('$') else part[2:-2]
                inner = html.escape(inner.strip(), quote=False)
                out.append(f'\\({inner}\\)' if part.startswith('$') else f'\\[{inner}\\]')
            else:
                t = html.escape(part, quote=False)
                t = t.replace('---', '—').replace('--', '–').replace('~', '\u00a0')
                t = re.sub(r'\\emph\{([^}]*)\}', r'<em>\1</em>', t)
                t = re.sub(r'\\textbf\{([^}]*)\}', r'<strong>\1</strong>', t)
                t = re.sub(r'\s*\n\s*', ' ', t)
                if '\\' in t:
                    sys.exit(f'{where}: LaTeX uden for matematik: {t!r}')
                out.append(t)
        paras.append('<p>' + ''.join(out).strip() + '</p>')
    return ''.join(paras)


def q(s):
    if s is None:
        return 'null'
    assert '$q$' not in s
    return f'$q${s}$q$'


def main():
    svar = answers()
    seasons = {}
    rows, keys = [], []
    for topic, items in PICK.items():
        for k, item in enumerate(items, 1):
            season, runde, nr = item.split()
            data = seasons.setdefault(season, parse(season))
            if (runde, nr) not in data:
                sys.exit(f'{item}: findes ikke i {season}.txt')
            p = data[(runde, nr)]
            if p['figur']:
                sys.exit(f'{item}: har en figur (den norske original); vælg en anden opgave')
            primary = EMNE[p['tech'][0]]
            if primary != topic:
                print(f'  ! {item} er klassificeret som {primary}, men står under {topic}')
            pid = f'r2/{season}/{runde}-{nr}'
            label = '2. runde' if runde == 'runde2' else 'finale'
            source = f'Abel {season[:4]}/{season[5:]}, {label}, opg. {nr}'
            ans = svar.get((season, nr)) if runde == 'runde2' else None
            if runde == 'runde2' and not ans:
                sys.exit(f'{item}: mangler svar i svar.txt')
            rows.append(f"  ({q(pid)}, '{topic}', {k}, {q(source)}, {q(to_html(p['text'], item))}, null, "
                        f"timestamptz '{OPENS} Europe/Copenhagen')")
            keys.append(f"  ({q(pid)}, {q(to_html(ans, item) if ans else None)}, {q(to_html(p['idea'], item) if p['idea'] else None)})")
            print(f'  {topic:13} {k}  {source}')

    sql = f"""-- GENERERET af tools/build_runde2.py. Indeholder svar og idéer: må ikke ligge offentligt (gitignored).
-- Kør i Supabase SQL Editor efter schema.sql. Kan køres igen; indsendte løsninger bevares.
begin;
update r2_problems set nr = -nr where nr > 0;
insert into r2_problems (id, topic, nr, source, text, figure, opens_at) values
{',\n'.join(rows)}
  on conflict (id) do update set topic = excluded.topic, nr = excluded.nr, source = excluded.source, text = excluded.text,
    figure = excluded.figure, opens_at = excluded.opens_at;
insert into r2_keys (problem_id, answer, idea) values
{',\n'.join(keys)}
  on conflict (problem_id) do update set answer = excluded.answer, idea = excluded.idea;
-- Opgaver, der ikke længere er valgt: slet dem uden løsninger, læg resten bagerst.
delete from r2_problems p where p.nr < 0 and not exists (select 1 from r2_submissions s where s.problem_id = p.id);
update r2_problems set nr = 1000 - nr where nr < 0;
commit;
"""
    OUT.write_text(sql, encoding='utf-8')
    print(f'skrev {OUT.relative_to(HERE)} ({len(rows)} opgaver)')


if __name__ == '__main__':
    main()
