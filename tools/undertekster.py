#!/usr/bin/env python3
"""Lav danske undertekster (.vtt) til en video på din egen computer med faster-whisper. Intet sendes ud på nettet.

    uv run --no-project --with faster-whisper tools/undertekster.py video.mp4                # -> video.vtt
    uv run --no-project --with faster-whisper tools/undertekster.py video.mp4 --ord "Modulær aritmetik, primtalslemmaet"

Læs altid underteksterne igennem bagefter: fagord og bogstaver bliver tit hørt forkert (primtal -> "prinsal"). Ret dem i
.vtt-filen eller i Admin -> Videoer, hvor filen lægges op. Første gang hentes modellen (ca. 500 MB). Det tager omtrent
lige så lang tid, som videoen varer. Kræver ffmpeg.
"""
import argparse
import subprocess
from pathlib import Path


def tid(s: float) -> str:
    ms = round(s * 1000)
    return f'{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d}.{ms % 1000:03d}'


def cues(ord_, maks=84, pause=1.2):
    """Del ordene op i undertekster på højst to linjer; helst ved punktum, ellers ved komma eller en pause."""
    ud, nu = [], []
    for i, w in enumerate(ord_):
        nu.append(w)
        tekst = ''.join(x.word for x in nu).strip()
        naeste = ord_[i + 1] if i + 1 < len(ord_) else None
        if (naeste is None or tekst[-1] in '.?!' or naeste.start - w.end > pause
                or len(tekst) + len(naeste.word) > maks or (tekst[-1] == ',' and len(tekst) > maks * 0.6)):
            ud.append([nu[0].start, w.end, tekst])
            nu = []
    for a, b in zip(ud, ud[1:]):  # lad teksten stå lidt længere, så den kan nås
        a[1] = min(max(a[1] + 0.3, a[0] + 1.2), b[0])
    return ud


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('video', type=Path)
    ap.add_argument('--ord', default='', help='fagord i videoen, så de bliver stavet rigtigt')
    ap.add_argument('--model', default='small', help='small (standard), medium eller large-v3 (bedre, men langsommere)')
    a = ap.parse_args()
    import numpy as np
    from faster_whisper import WhisperModel
    pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(a.video), '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'],
                         check=True, capture_output=True).stdout
    lyd = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768
    model = WhisperModel(a.model, device='cpu', compute_type='int8')
    dele, _ = model.transcribe(lyd, language='da', word_timestamps=True, vad_filter=True, initial_prompt=a.ord or None)
    ord_ = []
    for d in dele:
        print(f'{d.start:6.1f}  {d.text.strip()}', flush=True)
        ord_ += d.words
    ud = a.video.with_suffix('.vtt')
    ud.write_text('WEBVTT\n\n' + '\n\n'.join(f'{tid(s)} --> {tid(e)}\n{t}' for s, e, t in cues(ord_)) + '\n')
    print('->', ud)


if __name__ == '__main__':
    main()
