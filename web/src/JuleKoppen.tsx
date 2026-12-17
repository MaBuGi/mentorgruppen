// JuleKoppen 2026 på elevernes Mine tider (under Din gruppe): en online matematikkonkurrence 3. januar 2027 kl. 14–16,
// som ikke er Mentorgruppens egen. Kortet forsvinder af sig selv, når konkurrencen er slut.
import { Card } from './App';

const TILMELD = 'http://46.101.209.238/register';
const SLUT = Date.parse('2027-01-03T16:00:00+01:00');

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
      <p className="text-sm text-slate-500">Tag en ven eller et familiemedlem under armen, og tilmeld dig selv og dit hold på hjemmesiden.</p>
      <a href={TILMELD} target="_blank" rel="noopener noreferrer"
        className="inline-block rounded-xl bg-amber-400 px-5 py-2.5 font-bold text-[#16161e] hover:bg-amber-300">Tilmeld dig JuleKoppen</a>
    </Card>
  );
}
