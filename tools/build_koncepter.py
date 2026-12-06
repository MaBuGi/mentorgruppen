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

Opgave nr. n i filen får id'et r2/k-<koncept>/<n>. Seed-filen kan køres igen; opgaver, der er fjernet fra filen,
slettes kun, hvis ingen har indsendt eller svaret på dem.
"""
import base64, re, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
SRC = HERE / 'content' / 'koncepter'
OUT = HERE / 'supabase' / 'seed_koncepter.sql'
FIG = SRC / 'fig'
MGEO = HERE / 'tools' / 'geo' / 'mgeo.py'
MEDIA = HERE / 'media' / 'runde2'
OPENS = '2026-12-01 00:00'
TOPICS = {'algebra', 'kombinatorik', 'talteori', 'geometri'}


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
        head, _, lvl = head.partition('|')
        head, lvl = head.strip(), lvl.strip().removeprefix('opg').strip().replace('–', '-') or '1-2'
        assert lvl in ('1-2', '3', '4-5'), f'{path.name}: ukendt niveau "{lvl}"'
        if head.startswith('tal:'):
            tal = head[4:].strip()
            assert num_ok(tal), f'{path.name}: "{tal}" er ikke et tal'
        elif head == 'bevis':
            tal = None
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
        parts = re.split(r'^(Hint|Løsning):', body, flags=re.M)
        text, fields = parts[0], dict(zip(parts[1::2], parts[2::2]))
        assert text.strip(), f'{path.name}: opgave uden tekst'
        nr = len(out) + 1
        klip = len(list((MEDIA / f'k-{concept}_{nr}').glob('loesning_[0-9][0-9].mp4')))
        out.append(dict(concept=concept, name=name, topic=topic, nr=nr, niveau=lvl, text=html(text), tal=tal, fig=fig, klip=klip,
                        hint=html(fields['Hint'], inline=True) if 'Hint' in fields else None,
                        loesning=html(fields['Løsning']) if 'Løsning' in fields else None))
    assert out, f'{path.name}: ingen opgaver'
    return out


def main():
    probs = [p for f in sorted(SRC.glob('*.txt')) for p in parse(f)]
    ids = [f"r2/k-{p['concept']}/{p['nr']}" for p in probs]
    rows = ',\n'.join(
        f"  ({lit(i)}, '{p['topic']}', {p['nr']}, {lit(p['name'])}, {lit(p['text'])}, {lit(p['fig'])}, '{OPENS}', {lit(p['concept'])}, {'true' if p['tal'] else 'false'}, '{p['niveau']}', {p['klip']})"
        for i, p in zip(ids, probs))
    keys = ',\n'.join(f"  ({lit(i)}, {lit(p['hint'])}, {lit(p['tal'])}, {lit(p['loesning'])})" for i, p in zip(ids, probs))
    keep = ', '.join(lit(i) for i in ids)
    sql = f"""-- Bygget af tools/build_koncepter.py fra content/koncepter/*.txt. Indeholder facit: må aldrig committes.
begin;
delete from r2_problems p where p.concept is not null and p.id not in ({keep})
  and not exists (select 1 from r2_submissions s where s.problem_id = p.id)
  and not exists (select 1 from r2_attempts a where a.problem_id = p.id);
insert into r2_problems (id, topic, nr, source, text, figure, opens_at, concept, numeric, niveau, klip) values
{rows}
  on conflict (id) do update set topic = excluded.topic, nr = excluded.nr, source = excluded.source, text = excluded.text,
    figure = excluded.figure, concept = excluded.concept, numeric = excluded.numeric, niveau = excluded.niveau, klip = excluded.klip;
insert into r2_keys (problem_id, idea, tal, loesning) values
{keys}
  on conflict (problem_id) do update set idea = excluded.idea, tal = excluded.tal, loesning = excluded.loesning;
commit;
"""
    OUT.write_text(sql, encoding='utf-8')
    print(f'{OUT.relative_to(HERE)}: {len(probs)} opgaver i {len({p["concept"] for p in probs})} koncepter')


if __name__ == '__main__':
    main()
