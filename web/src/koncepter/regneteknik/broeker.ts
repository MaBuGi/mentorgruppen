// Kapitel 1, "Regning med brøker", fra Grundlæggende regneteknik (Ryelund, Friis og Friis, TalentCamp 2014).
import type { Laer } from '../data';

const s = String.raw;

export const BROEKER: Laer[] = [
  { efter: 0, titel: 'Addition og subtraktion af brøker', html: s`
<p>I dette kapitel arbejder vi med brøker på en anvendt, færdighedsorienteret måde: vi beskæftiger os mere med <em>hvordan</em> man regner med brøker end med <em>hvorfor</em> brøkregning fungerer, som den gør.</p>
<p><b>Sætning 1.1 (Addition af brøker).</b> Lad \(a,b,c,d\) være vilkårlige tal med \(b\) og \(d\) forskellige fra 0. Så gælder
\[\frac ab+\frac cd=\frac{a\cdot d}{b\cdot d}+\frac{b\cdot c}{b\cdot d}=\frac{a\cdot d+b\cdot c}{b\cdot d}\qquad(1.1)\]
Det første lighedstegn giver brøkerne en <em>fælles nævner</em>: vi <em>forlænger</em> den første brøk med \(d\) og den anden med \(b\). Derefter lægger vi de to brøker sammen ved at addere <em>tællerne</em>, mens vi bevarer samme <em>nævner</em>.</p>
<p>(1.1) virker ALTID. Men tit er det lettere blot at forlænge den <em>ene</em> brøk, så de to brøker får fælles nævner.</p>
<p><b>Eksempel 1.2.</b> Med (1.1) direkte får vi
\[\frac24+\frac3{16}=\frac{2\cdot16+4\cdot3}{4\cdot16}=\frac{44}{64}=\frac{11}{16},\]
hvor det sidste lighedstegn er en forkortning. Men da \(4\) går op i \(16\), kan vi i stedet blot forlænge den første brøk:
\[\frac24+\frac3{16}=\frac{2\cdot4}{4\cdot4}+\frac3{16}=\frac8{16}+\frac3{16}=\frac{11}{16},\]
og så løber vi slet ikke ind i forkortningsproblemer.</p>
<p><b>Eksempel 1.3.</b> Subtraktion af brøker forløber på helt tilsvarende vis. Her går \(6\) ikke op i \(22\), så vi bruger (1.1):
\[\frac56-\frac{15}{22}=\frac{5\cdot22}{6\cdot22}-\frac{15\cdot6}{22\cdot6}=\frac{110}{132}-\frac{90}{132}=\frac{20}{132}=\frac5{33}.\]
Den sidste forkortning ser næsten ud som magi. Senere i kapitlet ser vi en teknik (primtalsfaktorisering), der gør den slags overskuelig.</p>
<p><b>Eksempel 1.19.</b> \(\dfrac23+\dfrac16=\dfrac46+\dfrac16=\dfrac56\): vi forlænger blot \(\tfrac23\) med 2. Det er klart at foretrække frem for at bruge (1.1) direkte, som giver \(\tfrac{12}{18}+\tfrac3{18}=\tfrac{15}{18}=\tfrac56\).</p>
` },
  { efter: 6, titel: 'Multiplikation af brøker', html: s`
<p><b>Sætning 1.4 (Multiplikation af brøker).</b> Lad \(a,b,c,d\) være tal med \(b,d\neq0\). Så gælder
\[\frac ab\cdot\frac cd=\frac{a\cdot c}{b\cdot d}\qquad(1.2)\]
Med ord: produktet af to brøker er produktet af tællerne over produktet af nævnerne. Regning med produkter er altså simplere end addition, men der kan opstå store tal.</p>
<p><b>Eksempel 1.5.</b> \(\dfrac79\cdot\dfrac85=\dfrac{7\cdot8}{9\cdot5}=\dfrac{56}{45}\).</p>
<p><b>Eksempel 1.20.</b> Først multiplikation (1.2), derefter subtraktion (1.1):
\[\frac34\cdot\frac32-\frac34=\frac{3\cdot3}{4\cdot2}-\frac34=\frac98-\frac68=\frac38.\]
Husk: gange før plus og minus.</p>
<p><b>Eksempel 1.21.</b> Det synes måske mest naturligt at lægge brøkerne i parentesen sammen først, men vi kan også gange ind i parentesen først (Sætning 1.4) og så lægge sammen (Sætning 1.1):
\[\frac15\left(\frac{30}7+\frac{25}4\right)=\frac15\cdot\frac{30}7+\frac15\cdot\frac{25}4=\frac{30}{5\cdot7}+\frac{25}{5\cdot4}=\frac67+\frac54=\frac{24+35}{28}=\frac{49}{28}=\frac74.\]</p>
` },
  { efter: 18, titel: 'Division af brøker', html: s`
<p><b>Sætning 1.6 (Division af brøker).</b> Lad \(a,b,c,d\) være tal med \(b,c,d\neq0\). Så gælder
\[\frac{\;\frac ab\;}{\frac cd}=\frac ab\cdot\frac dc\qquad(1.3)\]
En brøk divideret med en anden brøk er altså det samme som at gange den første brøk med den <em>reciprokke</em> (omvendte) af den anden: i stedet for at dividere med \(\tfrac cd\) ganger vi med \(\tfrac dc\). Ethvert problem med division af brøker kan altså omskrives til et produkt af brøker.</p>
<p><b>Eksempel 1.7.</b>
\[\frac{\;\frac32\;}{\frac79}\overset{(1.3)}=\frac32\cdot\frac97\overset{(1.2)}=\frac{3\cdot9}{2\cdot7}=\frac{27}{14}.\]</p>
<p><b>Eksempel 1.22.</b> Reducér først de enkelte brøker, og brug så reglerne én ad gangen:
\[\frac{\frac{18}{48}+\frac{12}{16}}{\frac18}\cdot\left(\frac8{18}-\frac29\right)=\frac{\frac38+\frac68}{\frac18}\cdot\left(\frac49-\frac29\right)=\frac{\frac98}{\frac18}\cdot\frac29=\frac98\cdot\frac81\cdot\frac29=\frac{9\cdot8\cdot2}{8\cdot9}=2.\]</p>
<p><b>En lille reprimande.</b> Når man forkorter brøker, er det kun <em>faktorer</em>, der kan fjernes: størrelser, der indgår i et produkt. Udtryk som
\[\frac{a^2+b^2+4}{a^2+b^2+2}\]
kan altså <em>ikke</em> forkortes og sættes lig 2. Derimod har vi
\[\frac{a^2\cdot b^2\cdot4}{a^2\cdot b^2\cdot2}=\frac42=2.\]</p>
` },
  { efter: 24, titel: 'Primtalsfaktorisering', html: s`
<p><b>Definition 1.8.</b> Et naturligt tal \(p\) kaldes et <em>primtal</em>, hvis \(p\ge2\) og \(p\) kun har de trivielle divisorer 1 og \(p\). De mindste primtal er \(2,3,5,7,11,13,17,19,23,29,\dots\)</p>
<p><b>Sætning 1.9 (Aritmetikkens fundamentalsætning).</b> Alle naturlige tal større end 1 kan skrives som et produkt af primtal på netop én måde (når vi ser bort fra rækkefølgen): \(n=p_1\cdot p_2\cdots p_k\). For eksempel er \(4=2^2\), \(18=2\cdot3^2\) og \(21=3\cdot7\).</p>
<p>Vi finder primtalsfaktoriseringen ved at undersøge, om hvert enkelt primtal \(p\) går op i \(n\), og i så fald "faktorisere \(p\) ud". Fx er \(24=2\cdot12=2\cdot2\cdot6=2\cdot2\cdot2\cdot3=2^3\cdot3\).</p>
<p><b>Tværsum.</b> Tværsummen \(\overline n\) af et tal er summen af dets cifre, fx \(\overline{375490}=3+7+5+4+9+0=28\).</p>
<p><b>Sætning 1.12.</b> \(3\) går op i \(n\) hvis og kun hvis \(3\) går op i tværsummen \(\overline n\).<br>
<b>Sætning 1.14.</b> \(5\) går op i \(n\) hvis og kun hvis det sidste ciffer i \(n\) er 0 eller 5.</p>
<p><b>Eksempel 1.13.</b> \(1458\) er lige, så \(1458=2\cdot729\). Tværsummen af 729 er \(18\), så 3 går op: \(729=3\cdot243\). Tværsummen af 243 er 9, så \(243=3\cdot81\), og \(81=3^4\). Altså \(1458=2\cdot3^6\).</p>
<p><b>Primtalsfaktorisering i brøkregning.</b> Nu kan vi forkorte uden magi. I Eksempel 1.3 fik vi \(\tfrac{20}{132}\), og
\[\frac{20}{132}=\frac{2^2\cdot5}{2^2\cdot3\cdot11}=\frac5{3\cdot11}=\frac5{33}.\]</p>
<p><b>Eksempel 1.18.</b> Med \(15=3\cdot5\), \(105=3\cdot5\cdot7\), \(165=3\cdot5\cdot11\) og \(195=3\cdot5\cdot13\) får vi
\[\frac{15}{105}+\frac{15}{165}-\frac{15}{195}=\frac17+\frac1{11}-\frac1{13}=\frac{11\cdot13+7\cdot13-7\cdot11}{7\cdot11\cdot13}=\frac{143+91-77}{1001}=\frac{157}{1001}.\]
Uden faktoriseringen skulle vi have regnet med nævneren \(105\cdot165\cdot195=3378375\) og lavet en voldsomt ubehagelig forkortning bagefter. Primtalsfaktorisering kan altså være ret smart!</p>
` },
];
