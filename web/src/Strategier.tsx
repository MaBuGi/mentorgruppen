import { Card } from './App';

// Strategier: videoer om problemløsning, afspillet direkte på siden (YouTube-indlejring), så eleverne ikke skal over
// på YouTube. youtube-nocookie.com sætter ingen sporings-cookies, før videoen startes.
// Tilføj en video ved at skrive en linje i VIDEOER (id = koden efter "watch?v=" i YouTube-linket).
type Video = { id: string; titel: string; kanal: string; om: string; start?: number };

const VIDEOER: Video[] = [
  {
    id: 'OkmNXy7er84',
    titel: 'The hardest problem on the hardest test',
    kanal: '3Blue1Brown',
    om: 'Strategien »løs en lettere udgave først«: start med en cirkel i stedet for en kugle, find en idé, og brug den så på det oprindelige problem. Engelsk tale; slå danske undertekster til under ⚙ i afspilleren.',
  },
];

export default function Strategier() {
  return (
    <div className="space-y-6">
      <Card>
        <h2 className="text-lg font-semibold text-tc">Strategier</h2>
        <p className="mt-1 text-sm text-slate-600">
          Korte videoer om, hvordan man angriber en svær opgave. Se dem her på siden, og prøv strategien på en opgave under Runde 2 bagefter.
        </p>
        <p className="mt-2 inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">Testside</p>
      </Card>
      {VIDEOER.map((v) => <VideoKort key={v.id} v={v} />)}
    </div>
  );
}

function VideoKort({ v }: { v: Video }) {
  const params = new URLSearchParams({ rel: '0', modestbranding: '1', playsinline: '1', hl: 'da', cc_lang_pref: 'da', ...(v.start ? { start: String(v.start) } : {}) });
  return (
    <Card className="overflow-hidden !p-0">
      <div className="aspect-video w-full bg-black">
        <iframe
          className="h-full w-full"
          src={`https://www.youtube-nocookie.com/embed/${v.id}?${params}`}
          title={v.titel}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
      <div className="p-5">
        <h3 className="font-semibold">{v.titel}</h3>
        <div className="text-xs text-slate-500">{v.kanal}</div>
        <p className="mt-2 text-sm text-slate-700">{v.om}</p>
      </div>
    </Card>
  );
}
