// Kapitel 6, "Kvadratiske ligningssystemer", fra Grundlæggende regneteknik (Ryelund, Friis og Friis, TalentCamp 2014).
import type { Laer } from '../data';

const s = String.raw;

export const SYSTEMER: Laer[] = [
  { efter: 0, titel: 'Substitutionsmetoden', html: s`
<p>Et ligningssystem er to eller flere ligninger, der skal løses samtidig. Vi kalder ligningssystemet <em>kvadratisk</em>, hvis antallet af ligninger er det samme som antallet af ubekendte. Her løser vi to ligninger med to ubekendte.</p>
<p>Prøver vi at løse ligningerne én ad gangen, når vi ikke frem til en løsning (prøv selv!). Ideen i <em>substitutionsmetoden</em> er at skrive om på systemet, så en af ligningerne kun har én ubekendt: vi isolerer den ene variabel i den ene ligning og indsætter udtrykket i den anden.</p>
<p><b>Eksempel 6.1.</b> \(\;2x-y=7,\;\;4x+4y=8.\)<br>
\(y\) er lettest at isolere: \(y=2x-7\quad(\star)\). Indsæt i den anden ligning:
\[4x+4(2x-7)=8\iff12x-28=8\iff12x=36\iff x=3.\]
Vi er ikke færdige: en løsning er et talsæt \((x,y)\). Af \((\star)\) er \(y=2\cdot3-7=-1\), så løsningen er \((x,y)=(3,-1)\). Det er altid en god idé at tjekke ved indsættelse: \(2\cdot3-(-1)=7\) og \(4\cdot3+4\cdot(-1)=8\).</p>
<p><b>Substitutionsmetoden i fire trin:</b></p>
<ol class="list-decimal space-y-1 pl-6">
<li>Isolér en ubekendt i en ligning efter eget valg.</li>
<li>Indsæt udtrykket for denne ubekendte i den anden ligning.</li>
<li>Løs ligningen med én ubekendt.</li>
<li>Indsæt løsningen i det fundne udtryk for den anden variabel.</li>
</ol>
<p><b>Eksempel 6.2.</b> \(\;3x+2y=4,\;\;3y+3x=9.\) Her indgår \(3x\) i begge ligninger, så det er lettere at isolere \(3x=4-2y\). Indsat: \(3y+4-2y=9\iff y=5\), og \(3x=4-10=-6\iff x=-2\). Løsningen er \((-2,5)\).</p>
<p class="text-slate-500">Skriv svaret som et talsæt, fx <code>(3, -1)</code> eller <code>x=3, y=-1</code>.</p>
` },
  { efter: 12, titel: 'Antallet af løsninger', html: s`
<p>Kvadratiske ligningssystemer, hvor alle ligninger er lineære, har tre mulige løsningstyper: én løsning, ingen løsning eller uendeligt mange løsninger.</p>
<p><b>Eksempel 6.3 (Ingen løsning).</b> \(\;3x+y=2+2y,\;\;2x-5=y-x\;\) kan omskrives til \(3x-y=2\) og \(3x-y=5\). Det kan aldrig være sandt, at \(3x-y\) er lig 2 og også lig 5. Med substitution: \(y=3x-2\) giver \(2x-5=2x-2\iff-5=-2\), som er sludder. Systemet er <em>inkonsistent</em>: der findes ingen løsning.</p>
<p><b>Eksempel 6.4 (Uendeligt mange løsninger).</b> \(\;x-2y=5,\;\;y+2x-2=3y+x+3\;\) omskrives til \(x-2y=5\) og \(x-2y=5\). De to ligninger er ens! Ligegyldigt hvilket \(x\) vi vælger, kan vi finde et \(y\), der løser begge. Med substitution får vi \(5y+8=5y+8\): en triviel ligning.</p>
<h3 class="mt-4 font-bold">Ikke-lineære ligningssystemer</h3>
<p>Er mindst én af ligningerne ikke lineær, kan systemet have to, tre eller flere løsninger.</p>
<p><b>Eksempel 6.5.</b> \(\;y=x^2-2x-10,\;\;y+2=x-8.\) Indsæt \(y\): \(x^2-2x-8=x-8\iff x^2-3x=0\iff x(x-3)=0\), så \(x=0\) eller \(x=3\). For hver \(x\)-værdi finder vi \(y\): \((x,y)=(0,-10)\) eller \((3,-7)\).</p>
<p class="text-slate-500">Skriv <code>ingen</code>, hvis systemet ingen løsninger har, og <code>uendeligt mange</code>, hvis det har uendeligt mange. Flere talsæt adskilles af semikolon: <code>(0, -10); (3, -7)</code>.</p>
` },
  { efter: 24, titel: 'Gode eksempler', html: s`
<p><b>Eksempel 6.6.</b> \(\;x=3y,\;\;2x-5y=2.\) \(x\) er allerede isoleret: \(2(3y)-5y=2\iff y=2\), og \(x=3\cdot2=6\). Løsningen er \((6,2)\).</p>
<p><b>Brøker.</b> Står der brøker, så fjern dem først ved at gange med fællesnævneren, præcis som i kapitlet om ligninger. Står en ubekendt i en nævner, så skriv først ned, hvad den ikke må være, og tjek til sidst, at løsningerne er tilladte.</p>
<p><b>Når \(\tfrac1x\) og \(\tfrac1y\) optræder.</b> I et system som \(\tfrac5x-\tfrac3y=1,\ \tfrac2x+\tfrac1y=7\) kan man sætte \(u=\tfrac1x\) og \(v=\tfrac1y\). Så bliver systemet lineært i \(u\) og \(v\): substitution, ligesom i afsnittet om skjulte andengradsligninger.</p>
<p><b>Med bogstaver.</b> Står der andre bogstaver end \(x\) og \(y\), fx \(a\) og \(b\), behandler vi dem som tal: isolér, indsæt og reducér som sædvanligt.</p>
` },
];
