import { useEffect, useMemo, useState } from 'react';
import type { Api } from '../api';
import { hentTex, texDokument } from './dokument';
import { texTilHtml } from './tex';

// Den satte LaTeX. html kommer fra texTilHtml, som escaper al elevens tekst.
export function TexVis({ html, className }: { html: string; className?: string }) {
  return <div className={'tex-vis ' + (className ?? '')} dangerouslySetInnerHTML={{ __html: html }} />;
}

// En indsendt LaTeX-besvarelse: sat, med mulighed for at se og hente kilden. images: de vedhæftede figurer.
export function TexBesvarelse({ api, tex, images, titel, navn }: { api: Api; tex: string; images: string[]; titel?: string; navn?: string }) {
  const [urls, setUrls] = useState<Record<string, string> | null>(images.length ? null : {});
  const [kilde, setKilde] = useState(false);
  const key = images.join('|');
  useEffect(() => {
    if (!images.length) { setUrls({}); return; }
    let live = true;
    api.imageUrls(images).then((u) => live && setUrls(u)).catch(() => live && setUrls({}));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, key]);
  const { html } = useMemo(() => texTilHtml(tex, images.map((p) => urls?.[p])), [tex, urls, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <div className="rounded-lg bg-white px-4 py-3 ring-1 ring-slate-200">
        {kilde ? <pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap break-words font-mono text-xs">{tex}</pre> : <TexVis html={html} />}
      </div>
      <div className="mt-1 flex gap-3 text-xs text-slate-500">
        <button onClick={() => setKilde(!kilde)} className="underline hover:text-tc">{kilde ? 'Vis sat tekst' : 'Vis LaTeX-kilde'}</button>
        <button onClick={() => hentTex(texDokument(tex, titel ?? 'Besvarelse', navn ?? ''), `besvarelse${navn ? `-${navn}` : ''}`)} className="underline hover:text-tc">Hent .tex</button>
      </div>
    </div>
  );
}
