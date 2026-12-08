// Kapitel 3, "Kvadratsætninger", fra Grundlæggende regneteknik (Ryelund, Friis og Friis, TalentCamp 2014).
import type { Laer } from '../data';

const s = String.raw;

export const KVADRAT: Laer[] = [
  { efter: 0, titel: 'De tre kvadratsætninger, forlæns og baglæns', html: s`
<p>På overfladen kan de tre kvadratsætninger synes en smule magiske, og det er de måske også, for de er skræmmende anvendelige. For at afmystificere dem en smule gennemgår vi det teoretiske grundlag.</p>
<p><b>Sætning 3.1 (Første kvadratsætning).</b> \(\quad(a+b)^2=(a+b)(a+b)=a^2+ab+ba+b^2=a^2+b^2+2ab\qquad(3.1)\)<br>
I ord: <em>kvadratet på en toleddet sum er lig kvadratet på første led, \(a^2\), kvadratet på andet led, \(b^2\), samt det dobbelte produkt, \(2ab\).</em></p>
<p><b>Sætning 3.2 (Anden kvadratsætning).</b> \(\quad(a-b)^2=a^2+b^2-2ab\qquad(3.2)\)<br>
<em>Kvadratet på en toleddet differens er kvadratet på første led plus kvadratet på andet led minus det dobbelte produkt.</em> Begge kvadrater er positive, mens det dobbelte produkt skifter fortegn.</p>
<p><b>Sætning 3.3 (Tredje kvadratsætning).</b> \(\quad(a+b)(a-b)=a^2-ab+ba-b^2=a^2-b^2\qquad(3.3)\)<br>
<em>Produktet af en toleddet sum og en toleddet differens er kvadratet på første led minus kvadratet på andet led.</em> De blandede led går ud med hinanden.</p>
<p>De tre kvadratsætninger er blot multiplikation af to parenteser. Pointen er at kunne springe direkte fra venstresiden til højresiden, uanset hvad \(a\) og \(b\) er.</p>
<p><b>Eksempel 3.4–3.6.</b> \((x+3)^2=x^2+2\cdot3x+3^2=x^2+6x+9\). &nbsp; \((2-a)(2+a)=2^2-a^2=4-a^2\): her har 2 taget \(a\)'s plads i (3.3). &nbsp; \((4x-3)^2=(4x)^2-2\cdot4x\cdot3+3^2=16x^2-24x+9\): husk at opløfte <em>hele</em> \(4x\).</p>
<h3 class="mt-4 font-bold">Kvadratkomplementering</h3>
<p>Kvadratkomplementering handler helt simpelt om at bruge kvadratsætningerne <em>baglæns</em>: vi leder efter mønstre fra <em>højresiderne</em> i (3.1)–(3.3).</p>
<p><b>Eksempel 3.7.</b> Tre positive led kan kun matche højresiden af (3.1): \(4x+4+x^2=x^2+2\cdot2x+2^2=(x+2)^2\).</p>
<p><b>Eksempel 3.8.</b> To positive og et negativt led må komme fra (3.2): \(9a^2+b^2-6ab=(3a)^2-2\cdot3a\cdot b+b^2=(3a-b)^2\).</p>
<p><b>Eksempel 3.9.</b> Et kvadrat minus et kvadrat er (3.3): \(16x^2-4=(4x)^2-2^2=(4x+2)(4x-2)\).</p>
<p><b>Generelt.</b> Sammenlign dit udtryk med højresiderne i (3.1)–(3.3).</p>
<ul class="list-disc space-y-1 pl-6">
<li>(3.1): led efter det dobbelte produkt \(2ab\), typisk det mest blandede led. Kvadratrødderne af de to øvrige led giver \(a\) og \(b\).</li>
<li>(3.2): leddet med negativt fortegn er det dobbelte produkt. Kvadratrødderne af de to andre led giver \(a\) og \(b\).</li>
<li>(3.3): tag kvadratroden af begge led.</li>
</ul>
<p class="text-slate-500">Skriv svaret så kort som muligt, fx <code>a-b</code> eller <code>(x-y)/(x+y)</code>.</p>
` },
  { efter: 12, titel: 'Gode eksempler', html: s`
<p>Kvadratsætninger er ikke i sig selv videre interessante, men de er et fremragende og kraftfuldt værktøj til reduktion.</p>
<p><b>Eksempel 3.10.</b> Tælleren er højresiden af (3.2) med \(a=x\) og \(b=3\):
\[\frac{x^2+9-6x}{x-3}=\frac{(x-3)^2}{x-3}=x-3.\]</p>
<p><b>Eksempel 3.11.</b> Første faktor er (3.1) med \(a=2x\), \(b=2\), anden faktor er (3.2), og nævneren er (3.3):
\[\frac{(4x^2+4+8x)(4x^2+4-8x)}{4x^2-4}=\frac{(2x+2)^2(2x-2)^2}{(2x+2)(2x-2)}=(2x+2)(2x-2)=4x^2-4.\]</p>
<p><b>Eksempel 3.12.</b> Tælleren er (3.3), og nævneren er (3.1):
\[(a+b)\left(\frac{a^2-b^2}{a^2+b^2+2ab}+1\right)=(a+b)\left(\frac{(a+b)(a-b)}{(a+b)^2}+1\right)=a-b+a+b=2a.\]</p>
` },
  { efter: 18, titel: 'Flere gode eksempler', html: s`
<p><b>Eksempel 3.13.</b> Under kvadratrodstegnet står højresiden af (3.1), og bagefter matcher tælleren (3.2):
\[\frac{\sqrt{16x^4+y^4+8x^2y^2}-4xy}{2x-y}=\frac{\sqrt{(4x^2+y^2)^2}-4xy}{2x-y}=\frac{4x^2+y^2-4xy}{2x-y}=\frac{(2x-y)^2}{2x-y}=2x-y.\]</p>
<p><b>Eksempel 3.14.</b> Man kan fristes til at genkende de to første led i tælleren som (3.3), men det viser sig ufrugtbart (prøv selv!). I stedet:
\[\frac{b^2-a^2-9-6a}{b-a-3}=\frac{b^2-(a^2+9+6a)}{b-a-3}=\frac{b^2-(a+3)^2}{b-a-3}=\frac{(b+a+3)(b-a-3)}{b-a-3}=b+a+3.\]
Tælleren er en differens mellem to kvadrater, og det genkendes som (3.3).</p>
` },
];
