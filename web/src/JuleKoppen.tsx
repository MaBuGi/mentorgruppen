// JuleKoppen 2026 på elevernes Mine tider (under Din gruppe): en online matematikkonkurrence 3. januar 2027 kl. 14–16,
// som ikke er Mentorgruppens egen. Kortet forsvinder af sig selv, når konkurrencen er slut.
import { Card } from './App';

const TILMELD = 'http://46.101.209.238/register';
const SLUT = Date.parse('2027-01-03T16:00:00+01:00');
// Arrangørens vejledning (web/public/julekoppen): regler, point og hvordan man opretter et hold.
const VEJLEDNING = `${import.meta.env.BASE_URL}julekoppen/vejledning_julekoppen_2026.pdf`;

export default function JuleKoppen() {
  if (Date.now() > SLUT) return null;
  return (
    <Card className="space-y-3 border-l-4 border-l-amber-400">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-amber-400">Søndag 3. januar kl. 14–16 · online</p>
        <h2 className="text-xl font-bold">JuleKoppen 2026</h2>
      </div>
      <p>
        En online matematikkonkurrence med sjove opgaver og dyster om de legendariske <b>JuleKopper</b>. En perfekt måde at
        holde sig i matematikform hen over juledagene og ses online med et par gode venner.
      </p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
        <li>Man deltager i hold. Tag en ven eller et familiemedlem under armen: mindst én på holdet skal være eller have været med i et af TalentCamps forløb.</li>
        <li>JuleKopperne går til det bedste hold med højst 3 deltagere, som alle er med i et af TalentCamps forløb nu.</li>
        <li>Alle på holdet registrerer sig på hjemmesiden. Brug dit eget navn, men en <b>falsk</b> mailadresse.</li>
      </ul>
      <div className="flex flex-wrap gap-3">
        <a href={TILMELD} target="_blank" rel="noopener noreferrer"
          className="inline-block rounded-xl bg-amber-400 px-5 py-2.5 font-bold text-[#16161e] hover:bg-amber-300">Tilmeld dig JuleKoppen</a>
        <a href={VEJLEDNING} target="_blank" rel="noopener noreferrer"
          className="inline-block rounded-xl px-5 py-2.5 font-semibold ring-1 ring-slate-300 hover:bg-slate-50">Læs vejledningen (PDF)</a>
      </div>
    </Card>
  );
}
