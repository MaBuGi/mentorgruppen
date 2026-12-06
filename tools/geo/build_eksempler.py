#!/usr/bin/env python3
"""Bygger eksempel-figurerne til Tegnebrættet: tools/geo/eksempler/*.py → web/src/geo/eksempler.json.
Første linje i hver fil (en kommentar) er figurens titel. Kør: python3 tools/geo/build_eksempler.py"""
import json
from pathlib import Path
import mgeo

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / 'web' / 'src' / 'geo' / 'eksempler.json'
ud = []
for f in sorted((HERE / 'eksempler').glob('*.py')):
    titel = f.read_text(encoding='utf-8').split('\n', 1)[0].lstrip('# ').strip()
    ud.append({'id': f.stem.split('_', 1)[1], 'titel': titel, 'scene': mgeo.load(f)})
OUT.write_text(json.dumps(ud, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
print(f'{OUT.name}: {len(ud)} eksempler')
