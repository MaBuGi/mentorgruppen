// Kapitel 5, "Andengradsligninger", fra Grundlæggende regneteknik (Ryelund, Friis og Friis, TalentCamp 2014).
import type { Laer } from '../data';

const s = String.raw;

export const ANDENGRAD: Laer[] = [
  { efter: 0, titel: 'Grundform og nulreglen', html: s`
<p><b>Definition 5.1 (Andengradsligning).</b> En ligning kaldes en andengradsligning, hvis den kan skrives på formen
\[ax^2+bx+c=0,\qquad a\neq0\qquad(5.1)\]
hvor \(a\), \(b\) og \(c\) er reelle tal, og \(x\) er en variabel. Vi har løst ligningen, når vi har fundet <em>alle</em> de \(x\)-værdier, der gør udsagnet sandt.</p>
<p>Den almindelige løsningsteknik virker ofte ikke: i \(x^2+2x-3=0\) kan vi lægge 3 til, men så går vi i stå ved \(x^2+2x=3\). En andengradsligning kan have én, to eller slet ingen løsninger. Har den to løsninger, \(x_1\) og \(x_2\), taler vi om løsnings<em>mængden</em> \(L=\{x_1,x_2\}\). Det er <em>ikke</em> tilstrækkeligt blot at finde den ene.</p>
<h3 class="mt-4 font-bold">Nulreglen</h3>
<p>Et produkt af to tal kan kun være 0, hvis det ene af de to tal selv er 0. Ligninger på formen \(ax^2+bx=0\) kan faktoriseres ved at sætte \(x\) uden for en parentes:
\[x\cdot(ax+b)=0\quad\iff\quad x=0\quad\text{eller}\quad ax+b=0.\]</p>
<p><b>Eksempel 5.4.</b> \(2x^2-x=0\iff x\cdot(2x-1)=0\), så \(x=0\) eller \(2x-1=0\): \(L=\{0,\tfrac12\}\).</p>
<p><b>Eksempel 5.5.</b> \(4x^2-8x=0\iff4x\cdot(x-2)=0\), så \(L=\{0,2\}\).</p>
<p><b>Eksempel 5.16.</b> \((x-3)(x+4)=0\): venstresiden er et produkt af to tal, så \(x-3=0\) eller \(x+4=0\), og \(L=\{-4,3\}\).</p>
<p class="text-slate-500">Skriv alle løsningerne, adskilt af semikolon, fx <code>x=4; x=1</code> eller <code>4; 1</code>. Rækkefølgen er ligegyldig.</p>
` },
  { efter: 6, titel: 'Løsningsformlen', html: s`
<p><b>Sætning 5.6 (Løsningsformlen).</b> Enhver løsning til andengradsligningen \(ax^2+bx+c=0\), hvor \(a\neq0\), kan findes ved
\[x=\frac{-b\pm\sqrt{b^2-4ac}}{2a}\qquad(5.3)\]</p>
<p><em>Bevis.</em> Gang \(ax^2+bx+c=0\) igennem med \(4a\): \(4a^2x^2+4abx+4ac=0\). Læg \(b^2\) til og træk \(4ac\) fra: \(4a^2x^2+4abx+b^2=b^2-4ac\). Venstresiden er første kvadratsætning:
\[(2ax+b)^2=b^2-4ac.\]
Venstresiden er altid \(\ge0\). Er \(b^2-4ac&lt;0\), skal noget positivt være lig noget negativt, så \(L=\emptyset\). Ellers er \(2ax+b=\sqrt{b^2-4ac}\) eller \(2ax+b=-\sqrt{b^2-4ac}\), og vi isolerer \(x\).</p>
<p><b>Eksempel 5.15.</b> \(x^2+2x-3=0\) har \(a=1\), \(b=2\), \(c=-3\):
\[x=\frac{-2\pm\sqrt{2^2-4\cdot1\cdot(-3)}}{2\cdot1}=\frac{-2\pm\sqrt{16}}2=-1\pm2,\]
så \(L=\{-3,1\}\).</p>
<p><b>Eksempel 5.9.</b> \(2x^2+4x+2=0\): \(x=\dfrac{-4\pm\sqrt{16-16}}4=\dfrac{-4\pm0}4=-1\). Kun én løsning, fordi \(b^2-4ac=0\).</p>
<p><b>Eksempel 5.10.</b> \(-4x^2+2x-5=0\): \(x=\dfrac{-2\pm\sqrt{4-80}}{-8}=\dfrac{-2\pm\sqrt{-76}}{-8}\). Man kan ikke tage kvadratroden af et negativt tal, så \(L=\emptyset\).</p>
<p><b>Korollar 5.11.</b> For \(ax^2+bx+c=0\), \(a\neq0\), gælder:</p>
<ul class="list-disc space-y-1 pl-6">
<li>\(b^2-4ac&lt;0\iff\) ligningen har ingen løsninger,</li>
<li>\(b^2-4ac=0\iff\) ligningen har netop én løsning,</li>
<li>\(b^2-4ac>0\iff\) ligningen har to løsninger.</li>
</ul>
<p>Husk at samle alt på den ene side først: \(2x^2+2x=12\) skal skrives \(2x^2+2x-12=0\).</p>
<p class="text-slate-500">Skriv <code>ingen</code>, hvis ligningen ingen løsninger har.</p>
` },
  { efter: 18, titel: 'Skjulte andengradsligninger og substitution', html: s`
<p>Der findes ingen løsningsformler til ligninger af højere grad end 4, og formlerne for grad 3 og 4 er lange og bruges meget sjældent. Men ser ligningerne ud på bestemte måder, kan vi omskrive dem til andengradsligninger ved <em>substitution</em>.</p>
<p><b>Eksempel 5.13.</b> \(2x^4-20x^2+18=0\). Sæt \(t=x^2\), så er \(t^2=x^4\), og ligningen bliver \(2t^2-20t+18=0\). Løsningsformlen giver
\[t=\frac{20\pm\sqrt{(-20)^2-4\cdot2\cdot18}}{2\cdot2}=\frac{20\pm\sqrt{256}}4=\frac{20\pm16}4,\]
altså \(t_1=9\) og \(t_2=1\). Nu skal \(x^2=9\iff x=\pm3\) eller \(x^2=1\iff x=\pm1\), så \(L=\{-3,-1,1,3\}\).</p>
<p>Metoden virker på alle ligninger af formen \(ax^4+bx^2+c=0\), og generelt \(ax^{2k}+bx^k+c=0\) med \(t=x^k\).</p>
<p><b>Eksempel 5.14.</b> \(\dfrac1{x^2}+\dfrac1x-6=0\). Sæt \(t=\tfrac1x\): \(t^2+t-6=0\) giver \(t=2\) eller \(t=-3\), og så er \(L=\{-\tfrac13,\tfrac12\}\).</p>
<p>Husk: giver \(t\) en negativ værdi, har \(x^2=t\) ingen løsninger.</p>
` },
  { efter: 24, titel: 'Diskriminanten som værktøj', html: s`
<p>Korollar 5.11 fortæller, hvor mange løsninger en andengradsligning har, helt uden at bruge løsningsformlen og uden at finde løsningerne. Tallet \(d=b^2-4ac\) kaldes <em>diskriminanten</em>.</p>
<p><b>Eksempel 5.12.</b> \(8x^2+x+10=0\) har \(b^2-4ac=1-320=-319&lt;0\), så \(L=\emptyset\).</p>
<p>Er en ligning givet med en ukendt koefficient, kan vi derfor bestemme koefficienten, så ligningen får netop én (\(d=0\)), to (\(d>0\)) eller ingen (\(d&lt;0\)) løsninger. Og kender vi en løsning, kan vi sætte den ind i ligningen og få en ligning for koefficienten.</p>
` },
];
