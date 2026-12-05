#!/usr/bin/env python3
"""Uploader Runde 2-videoerne til den PRIVATE Supabase-bucket 'r2_media'.

Kør fra traeningsgym, EFTER at supabase/schema.sql er kørt (den opretter bucket og læseregler):

    export SUPABASE_URL=https://aythcybqrmffpzetfomu.supabase.co
    export SUPABASE_SERVICE_ROLE_KEY=...        # Project Settings → API Keys: secret key (sb_secret_…) eller legacy service_role (eyJ…) (aldrig i git eller i browseren)
    python3 tools/upload_r2_media.py            # viser hvad der ville blive uploadet
    python3 tools/upload_r2_media.py --yes      # uploader (overskriver eksisterende filer)
    python3 tools/upload_r2_media.py --yes 2023-24_runde2-1   # kun én opgave

Filerne: media/runde2/<slug>/opgave.mp4 og loesning.mp4 (bygget med tools/r2_manim/build.py).
I bucketen hedder de '<slug>/opgave.mp4' osv.; schema.sql (r2_media_allowed) afgør, hvem der kan hente dem.
Kontaktark og andre filer uploades ikke.
"""
import argparse
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MEDIA = ROOT / 'media' / 'runde2'
BUCKET = 'r2_media'
KINDS = ('opgave.mp4', 'loesning.mp4')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('slugs', nargs='*', help='kun disse opgaver (fx 2023-24_runde2-1)')
    ap.add_argument('--yes', action='store_true', help='upload for alvor (ellers kun en oversigt)')
    a = ap.parse_args()

    files = sorted(p for p in MEDIA.glob('*/*.mp4') if (p.name in KINDS or re.fullmatch(r'loesning_\d\d\.mp4', p.name))
                   and (not a.slugs or p.parent.name in a.slugs))
    # Koncept-videoer (træet): media/runde2/koncept/<id>/<navn>.mp4 -> 'koncept/<id>/<navn>.mp4' i bucketen.
    files += sorted(p for p in MEDIA.glob('koncept/*/*.mp4') if not a.slugs or f'koncept/{p.parent.name}' in a.slugs)
    if not files:
        sys.exit(f'ingen videoer i {MEDIA}')
    total = sum(p.stat().st_size for p in files)
    for p in files:
        print(f'  {p.relative_to(MEDIA).as_posix()}  {p.stat().st_size / 1e6:.1f} MB')
    print(f'{len(files)} filer, {total / 1e6:.0f} MB')
    if not a.yes:
        print('Intet uploadet. Kør med --yes for at uploade.')
        return

    url = os.environ.get('SUPABASE_URL', '').rstrip('/')
    key = os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '')
    if not key and sys.stdin.isatty():
        import getpass
        key = getpass.getpass('Indsæt service_role-nøglen (vises ikke): ')
    key = ''.join(key.split()).strip('"\'')  # fjern mellemrum/linjeskift fra kopieringen
    art = ('secret key (sb_secret_…)' if key.startswith('sb_secret_') else
           'FORKERT: publishable key – brug en secret key' if key.startswith('sb_publishable_') else
           'legacy JWT (eyJ…)' if key.startswith('eyJ') and key.count('.') == 2 else
           'FORKERT: ukendt format (stadig PASTE_KEY? afskåret ved kopiering?)')
    if key and key.startswith('eyJ'):
        import base64, json as _j
        try:
            rolle = _j.loads(base64.urlsafe_b64decode(key.split('.')[1] + '==')).get('role')
            art += f', rolle={rolle}' + ('' if rolle == 'service_role' else ' – FORKERT: brug service_role, ikke anon')
        except Exception:
            art += ' – FORKERT: kan ikke læses'
    print(f'Nøgle: {art}, {len(key)} tegn')
    if not url or not key:
        sys.exit('Sæt SUPABASE_URL og SUPABASE_SERVICE_ROLE_KEY.')
    for p in files:
        name = p.relative_to(MEDIA).as_posix()
        req = urllib.request.Request(f'{url}/storage/v1/object/{BUCKET}/{name}', data=p.read_bytes(), method='POST', headers={
            **({} if key.startswith('sb_') else {'Authorization': f'Bearer {key}'}), 'apikey': key, 'Content-Type': 'video/mp4', 'x-upsert': 'true',
            'Cache-Control': 'max-age=3600'})
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                print(f'  ✓ {name} ({r.status})')
        except urllib.error.HTTPError as e:
            sys.exit(f'  ✗ {name}: {e.code} {e.read().decode(errors="replace")[:300]}')
    print('Færdig.')


if __name__ == '__main__':
    main()
