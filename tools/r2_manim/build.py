#!/usr/bin/env python3
"""Renderer Runde 2-videoerne.

Kør fra traeningsgym (worktree-roden):
  python3 tools/r2_manim/build.py                      # alle opgaver, begge scener
  python3 tools/r2_manim/build.py 2023-24_runde2-1     # én opgave
  python3 tools/r2_manim/build.py 2023-24_runde2-1 --scene Opgave --draft --sheet

Output (gitignored, må ALDRIG i git/web/public – repoet er offentligt):
  media/runde2/<slug>/opgave.mp4   og   loesning.mp4      720p30, H.264, +faststart, helst < 8 MB
  media/runde2/<slug>/<scene>_sheet.jpg                    kontaktark (--sheet)
--draft renderer i 480p15 til build/r2_draft/ (hurtigt, til at tjekke layout).

Højst RENDER_SLOTS renders kører samtidig (maskinen har kun ~5 GB RAM); andre venter på en ledig plads.
"""
import argparse, fcntl, os, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
MEDIA = ROOT / 'media' / 'runde2'
CACHE = ROOT / 'build' / 'r2_manim'
DRAFT = ROOT / 'build' / 'r2_draft'
LOCKS = ROOT / 'build' / 'r2_locks'
RENDER_SLOTS = int(os.environ.get('R2_RENDER_SLOTS', '3'))
SCENES = {'Opgave': 'opgave', 'Loesning': 'loesning'}
MAX_MB = 8


def slugs():
    return sorted(p.stem for p in HERE.glob('[0-9][0-9][0-9][0-9]-[0-9][0-9]_*.py'))


def slot():
    """Vent på en ledig render-plads (fil-lås). Returnerer det åbne låsefil-objekt."""
    LOCKS.mkdir(parents=True, exist_ok=True)
    waited = False
    while True:
        for i in range(RENDER_SLOTS):
            f = open(LOCKS / f'slot{i}', 'w')
            try:
                fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                return f
            except BlockingIOError:
                f.close()
        if not waited:
            print('  (venter på en ledig render-plads ...)', flush=True)
            waited = True
        time.sleep(3)


def render(slug, scene, draft):
    src = HERE / f'{slug}.py'
    media_dir = CACHE / slug
    quality = ['-ql'] if draft else ['-r', '1280,720', '--frame_rate', '30']
    cmd = ['manim', 'render', *quality, '--disable_caching', '--media_dir', str(media_dir), str(src), scene]
    lock = slot()
    try:
        t = time.time()
        r = subprocess.run(cmd, cwd=HERE, capture_output=True, text=True)
    finally:
        lock.close()
    if r.returncode:
        sys.stdout.write(r.stdout[-4000:] + r.stderr[-6000:])
        sys.exit(f'{slug} {scene}: manim fejlede')
    found = sorted(media_dir.rglob(f'videos/**/{scene}.mp4'), key=lambda p: p.stat().st_mtime)
    if not found:
        sys.exit(f'{slug} {scene}: fandt ingen mp4 i {media_dir}')
    print(f'  rendret {slug} {scene} på {time.time() - t:.0f} s')
    return found[-1]


def encode(raw, out, draft):
    out.parent.mkdir(parents=True, exist_ok=True)
    crf = '30' if draft else '23'
    for c in (crf, '27', '30'):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(raw), '-an', '-c:v', 'libx264', '-preset', 'slow',
                        '-crf', c, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(out)], check=True)
        mb = out.stat().st_size / 1e6
        if mb <= MAX_MB or draft:
            break
    dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(out)],
                               capture_output=True, text=True).stdout or 0)
    flag = '' if mb <= MAX_MB else f'  !! over {MAX_MB} MB'
    print(f'  -> {out.relative_to(ROOT)}  {dur:.1f} s  {mb:.1f} MB{flag}')
    return dur


def sheet(video, out, n=24):
    """Kontaktark: n jævnt fordelte frames i et 6-kolonne-gitter."""
    dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(video)],
                               capture_output=True, text=True).stdout)
    tmp = CACHE / '_sheet' / f'{out.parent.name}_{out.stem}'
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    for i in range(n):
        t = dur * (i + 0.5) / n
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{t:.2f}', '-i', str(video), '-frames:v', '1',
                        '-vf', 'scale=480:-1', str(tmp / f'{i:02d}.png')], check=True)
    # sidste frame (det eleven ser, når videoen er slut)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-sseof', '-0.1', '-i', str(video), '-frames:v', '1',
                    '-vf', 'scale=480:-1', str(tmp / f'{n:02d}_last.png')], check=True)
    subprocess.run(['magick', 'montage', *sorted(map(str, tmp.glob('*.png'))), '-tile', '5x', '-geometry', '+4+4',
                    '-background', '#000000', str(out)], check=True)
    print(f'  kontaktark: {out.relative_to(ROOT)}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('slugs', nargs='*', help='fx 2023-24_runde2-1 (default: alle)')
    ap.add_argument('--scene', choices=list(SCENES), action='append', help='kun denne scene (kan gentages)')
    ap.add_argument('--draft', action='store_true', help='480p15 til build/r2_draft (hurtigt)')
    ap.add_argument('--sheet', action='store_true', help='lav kontaktark efter rendering')
    a = ap.parse_args()
    todo = a.slugs or slugs()
    for slug in todo:
        if not (HERE / f'{slug}.py').exists():
            sys.exit(f'ukendt opgave {slug}; findes: {", ".join(slugs())}')
        for scene in a.scene or SCENES:
            raw = render(slug, scene, a.draft)
            out = (DRAFT if a.draft else MEDIA) / slug / f'{SCENES[scene]}.mp4'
            encode(raw, out, a.draft)
            if a.sheet:
                sheet(out, out.with_name(f'{SCENES[scene]}_sheet.jpg'))


if __name__ == '__main__':
    main()
