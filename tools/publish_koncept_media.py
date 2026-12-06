#!/usr/bin/env python3
"""Læg koncept-videoerne (media/runde2/koncept/**.mp4) på GitHub Pages i repoet MaBuGi/mentorgruppen-media.

Hvorfor: Supabase Free har kun 5 GB udgående trafik om måneden, og koncept-videoerne ses af alle elever.
GitHub Pages er gratis (ca. 100 GB/md.) og ligger på samme domæne som siden (mabugi.github.io).
Koncept-videoerne er alligevel åbne for alle indloggede; løsningsvideoerne bliver i Supabase (låst til
eleven har løst opgaven / brugt hint). Repoet er OFFENTLIGT: læg aldrig løsningsvideoer eller elevbilleder dér.

Kør fra GM/platform/mentorgruppen:  python3 tools/publish_koncept_media.py
Klonen ligger i media/.pages-media (gitignored via media/). Siden henter videoerne fra MEDIA_URL i web/src/api.ts.
"""
import shutil
import subprocess
import sys
from pathlib import Path

REPO = 'MaBuGi/mentorgruppen-media'
ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'media' / 'runde2' / 'koncept'
CLONE = ROOT / 'media' / '.pages-media'


def git(*args: str) -> str:
    return subprocess.run(['git', '-C', str(CLONE), *args], check=True, capture_output=True, text=True).stdout


def main() -> None:
    if not SRC.is_dir():
        sys.exit(f'Ingen videoer i {SRC}')
    if not CLONE.exists():
        subprocess.run(['gh', 'repo', 'clone', REPO, str(CLONE)], check=True)
    git('pull', '-q', '--ff-only')
    dst = CLONE / 'koncept'
    if dst.exists():
        shutil.rmtree(dst)
    shutil.copytree(SRC, dst, ignore=lambda d, names: [n for n in names if not (n.endswith('.mp4') or (Path(d) / n).is_dir())])
    (CLONE / '.nojekyll').touch()
    git('add', '-A')
    if not git('status', '--porcelain').strip():
        print('Ingen ændringer.')
        return
    git('commit', '-q', '-m', 'Opdater koncept-videoer')
    git('push', '-q')
    print(git('show', '--stat', '--format=%h %s', 'HEAD').strip())
    print('Pages bygger nu; om ca. et minut ligger videoerne på https://mabugi.github.io/mentorgruppen-media/koncept/')


if __name__ == '__main__':
    main()
