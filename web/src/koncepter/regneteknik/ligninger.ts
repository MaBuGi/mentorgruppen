// Kapitel 4, "Ligninger", fra Grundlæggende regneteknik (Ryelund, Friis og Friis, TalentCamp 2014).
import type { Laer } from '../data';

const s = String.raw;

export const LIGNINGER: Laer[] = [
  { efter: 0, titel: 'Hvad er en ligning, og hvordan løser man den?', html: s`
<p><b>Definition 4.1 (Ligning).</b> En ligning er et matematisk problem, hvor det påstås, at to størrelser \(A\) og \(B\) er ens. Vi skriver \(A=B\). Problemet løses ved at bestemme de tilfælde, hvor det rent faktisk gælder, at \(A=B\). Disse tilfælde kaldes ligningens <em>løsninger</em>. Det er ikke givet på forhånd, om ligningen har én, flere, uendeligt mange eller slet ingen løsninger.</p>
<p><b>Eksempel 4.2.</b> \(5+x=7\) er en påstand om, at \(5+x\) og \(7\) er ens. For \(x&lt;2\) er \(5+x&lt;7\), og for \(x>2\) er \(5+x>7\). Den eneste mulige løsning er altså \(x=2\), og ved indsættelse finder vi netop \(5+2=7\).</p>
<h3 class="mt-4 font-bold">Løsningsteknik</h3>
<p>I praksis løser vi ligninger ved at <em>isolere</em> \(x\): få \(x\) til at stå alene på den ene side af lighedstegnet. Det gør vi med fire regneoperationer:</p>
<ul class="list-disc space-y-1 pl-6">
<li>Lægge den samme størrelse til på begge sider af lighedstegnet.</li>
<li>Trække den samme størrelse fra på begge sider.</li>
<li>Gange med den samme størrelse, som ikke er 0, på begge sider.</li>
<li>Dividere med den samme størrelse, som ikke er 0, på begge sider.</li>
</ul>
<p>Når vi ganger eller dividerer, skal det gøres på <em>hele</em> højre side og <em>hele</em> venstre side. At glemme at gange ind på alle led er en dødssynd.</p>
<h3 class="mt-4 font-bold">Det simple tilfælde</h3>
<p>Lineære ligninger \(ax+b=0\) med \(a\neq0\) har altid én og kun én løsning. Grundideen:</p>
<ol class="list-decimal space-y-1 pl-6">
<li>Fjern alle brøker ved at gange alle led på begge sider med en fællesnævner.</li>
<li>Saml alle \(x\)'erne på den ene side af lighedstegnet.</li>
<li>Omskriv, så der kun står et enkelt \(x\) på den ene side.</li>
</ol>
<p><b>Eksempel 4.4.</b> \(4x-7=5-2x\). Ingen brøker. Læg \(2x\) til: \(6x-7=5\). Læg 7 til: \(6x=12\). Divider med 6: \(x=2\).</p>
<p><b>Eksempel 4.5.</b> \(\dfrac{19}3+\dfrac x5=4x\). Den mindste fællesnævner er 15:
\[15\cdot\left(\frac{19}3+\frac x5\right)=4x\cdot15\iff95+3x=60x\iff95=57x\iff x=\frac{95}{57}=\frac{5\cdot19}{3\cdot19}=\frac53.\]</p>
<p class="text-slate-500">Skriv svaret som fx <code>x=2</code> eller bare <code>2</code>.</p>
` },
  { efter: 12, titel: 'Når x står i nævneren, og når der er uendeligt mange eller ingen løsninger', html: s`
<p><b>Det lidt sværere tilfælde.</b> Når \(x\) står i en nævner, skal vi være særligt opmærksomme: der er risiko for endnu en dødssynd, nemlig at dividere med 0!</p>
<p><b>Eksempel 4.6.</b> \(\dfrac{x^2+3x-10}{x-2}=3\). Gang med \(x-2\): \(x^2+3x-10=3x-6\), altså \(x^2=4\), så \(x=-2\) eller \(x=2\). Men indsætter vi \(x=2\) i den oprindelige ligning, står der \(\tfrac00=3\), som absolut ingen mening har! \(x=2\) er altså ikke en løsning.</p>
<p><b>Eksempel 4.7.</b> \(\dfrac{4x^2-4x-24}{x-3}=2x+2\). Vi ser straks, at \(x\neq3\). Gang med \(x-3\): \(4x^2-4x-24=2x^2-4x-6\), altså \(2x^2=18\) og \(x^2=9\). Da \(x\neq3\), er den eneste løsning \(x=-3\).</p>
<p>Man undgår dumme fejl ved at tage stilling til, om der er værdier, \(x\) ikke må antage, <em>inden</em> man begynder.</p>
<p><b>Trivielle ligninger.</b> Kan en ligning omskrives, så der står det samme på begge sider, løser ethvert \(x\) ligningen. Løsningsmængden er alle de reelle tal, \(L=\mathbb R\). Fx \(1+3x=\dfrac{2+6x}2\iff1+3x=1+3x\).</p>
<p><b>Ligninger uden løsning.</b> Kan de to sider oplagt ikke være lig hinanden, er løsningsmængden tom, \(L=\emptyset\). Fx \(2x+3=\dfrac{4x-2}2\iff2x+3=2x-1\iff3=-1\). Det er forkert!</p>
<p class="text-slate-500">Skriv <code>alle</code>, hvis alle tal er løsninger, og <code>ingen</code>, hvis der ingen løsninger er.</p>
` },
  { efter: 18, titel: 'Gode eksempler', html: s`
<p><b>Eksempel 4.14.</b> \(\dfrac{4x^2+2x+7}x=\dfrac7x\). Først: \(x\) må ikke være 0. Gang med \(x\) på begge sider: \(4x^2+2x+7=7\), altså \(4x^2+2x=0\).</p>
<p>Her møder vi et problem, for vi kan ikke umiddelbart gøre noget ved venstresiden. Problemet løses ved at <em>faktorisere</em>: \(x\cdot(4x+2)=0\). Skal et produkt give 0, skal en af faktorerne være 0: enten \(x=0\) eller \(4x+2=0\). Men \(x\) må ikke være 0, så den eneste mulighed er \(4x+2=0\), dvs. \(x=-\tfrac12\).</p>
<p><b>Huskeregler.</b></p>
<ul class="list-disc space-y-1 pl-6">
<li>Står \(x\) i en nævner, så skriv først ned, hvilke værdier \(x\) ikke må have.</li>
<li>Er to brøker lig hinanden, kan man gange over kors: \(\dfrac ab=\dfrac cd\iff ad=bc\) (når \(b,d\neq0\)).</li>
<li>Divider aldrig med noget, der kan være 0. Faktorisér i stedet, og brug, at et produkt kun er 0, når en faktor er 0.</li>
</ul>
<p class="text-slate-500">Har en ligning flere løsninger, så skriv dem alle, adskilt af semikolon, fx <code>x=3; x=-3</code>.</p>
` },
];
