// Kapitel 2, "Regning med potenser", fra Grundlæggende regneteknik (Ryelund, Friis og Friis, TalentCamp 2014).
import type { Laer } from '../data';

const s = String.raw;

export const POTENSER: Laer[] = [
  { efter: 0, titel: 'Potensregnereglerne', html: s`
<p>I dette kapitel arbejder vi med potensregneregler på en anvendt, færdighedsorienteret måde: mest med <em>hvordan</em> man regner med potenser. For at bevare intuitionen skitserer vi dog, <em>hvorfor</em> reglerne ser ud, som de gør.</p>
<p><b>Definition 2.1.</b> For et naturligt tal \(n\) definerer vi
\[a^n=\underbrace{a\cdot a\cdots a}_{n\text{ gange}},\qquad a^0=1,\qquad a^{-n}=\frac1{\underbrace{a\cdot a\cdots a}_{n\text{ gange}}}\]
\(a\) kaldes <em>grundtallet</em> og \(n\) <em>eksponenten</em>. \(a^n\) betyder \(a\) ganget med sig selv \(n\) gange, og \(a^{-n}\) betyder, at vi <em>dividerer</em> med \(a\) i alt \(n\) gange.</p>
<p><b>Sætning 2.2.</b> Samme grundtal, forskellige eksponenter: \(\quad a^n\cdot a^m=a^{n+m}\qquad(2.2)\)<br>
Vi har først \(a\) ganget med sig selv \(n\) gange og ganger det med \(a\) ganget med sig selv \(m\) gange, altså i alt \(n+m\) gange.</p>
<p><b>Eksempel 2.3–2.4.</b> \(7^3\cdot7^2=7^{3+2}=7^5\) og \(5^2\cdot5^{-3}\cdot5^6=5^{2-3+6}=5^5\). Vær opmærksom på, hvordan vi håndterede den <em>negative</em> eksponent.</p>
<p><b>Sætning 2.5.</b> Division med samme grundtal: \(\quad\dfrac{a^n}{a^m}=a^{n-m}\qquad(2.3)\)<br>
Er \(n>m\), er der flest \(a\)'er i tælleren, og vi kan forkorte, indtil der ikke er flere i nævneren: så er der \(n-m\) tilbage.</p>
<p><b>Eksempel 2.6–2.7.</b> \(\dfrac{3^4}{3^2}=3^{4-2}=3^2\) og \(\dfrac{5^2}{5^{-3}}=5^{2-(-3)}=5^{2+3}=5^5\).</p>
<p><b>Sætning 2.8.</b> Forskellige grundtal, samme eksponent: \(\quad a^n\cdot b^n=(a\cdot b)^n\qquad(2.4)\)<br>
Den eneste forskel er rækkefølgen, vi multiplicerer i. Fx \(4^4\cdot7^4=(4\cdot7)^4=28^4\).</p>
<p><b>Sætning 2.10.</b> \(\quad\dfrac{a^n}{b^n}=\left(\dfrac ab\right)^n\qquad(2.5)\qquad\) Fx \(\dfrac{4^3}{2^3}=\left(\dfrac42\right)^3=2^3\).</p>
<p><b>Sætning 2.12</b> (potens af en potens, "potens-ception"): \(\quad(a^n)^m=a^{n\cdot m}\qquad(2.6)\)<br>
Vi kan tænke på \((a^n)^m\) som \(a\)'erne grupperet i \(m\) klynger af størrelse \(n\): i alt \(n\cdot m\) \(a\)'er. Fx \((a^2)^3=a^2\cdot a^2\cdot a^2=a^6\).</p>
<p>Reglerne gælder for alle eksponenter, ikke kun hele tal.</p>
<p class="text-slate-500">Skriv svarene med <code>^</code>, fx <code>a^13</code>, <code>a^4b^2</code> eller <code>1/b^2</code>. Svaret skal være reduceret så meget som muligt.</p>
` },
  { efter: 12, titel: 'Rationale eksponenter og rødder', html: s`
<p>Vi har ikke engang defineret, hvad vi mener med ikke-heltallige eksponenter. For \(a>0\) indfører vi
\[a^{\frac rs}=\sqrt[s]{a^r}\qquad(2.7)\]
Nævneren i eksponenten angiver, hvilken rod vi tager af grundtallet \(a\), mens tælleren angiver den heltallige eksponent af \(a\). De tidligere regler gælder også for rationale eksponenter.</p>
<p><b>Eksempel 2.14.</b> \(3^{\frac42}=\sqrt{3^4}=\sqrt{81}=9\). Den anden rod (kvadratroden) noteres uden 2-tal i rodtegnet. Det kunne også gøres uden (2.7), da \(\tfrac42=2\), så \(3^{\frac42}=3^2=9\): vi må gerne forkorte brøken i eksponenten.</p>
<p><b>Eksempel 2.15.</b>
\[\sqrt[4]{16a^2b^4}\overset{2.7}=\left(16a^2b^4\right)^{1/4}\overset{2.5}=16^{1/4}\cdot\left(a^2\right)^{1/4}\cdot\left(b^4\right)^{1/4}\overset{2.6}=16^{1/4}a^{1/2}b\]
\(16^{1/4}=\sqrt[4]{16}\) er det tal, der ganget med sig selv 4 gange er 16, og \(2^4=16\). Altså \(\sqrt[4]{16a^2b^4}=2\sqrt ab\).</p>
<p><b>Eksempel 2.18.</b> \(\left(5^2+2\right)^{\frac13}=27^{\frac13}=\sqrt[3]{27}=3\).</p>
<p>Du vil gerne have en formelsamling med alle regnereglerne? Det får du ikke! Regnereglerne er ikke noget, man skal huske, men noget, man skal kunne tænke sig frem til. Genlæs eksemplerne, hvis du er i tvivl.</p>
<p class="text-slate-500">Svarene her er hele tal.</p>
` },
  { efter: 18, titel: 'Gode eksempler', html: s`
<p>Nogle lidt mere interessante eksempler, taget fra TalentCamp Bornholms test.</p>
<p><b>Eksempel 2.17.</b> Betragter vi \(a^3\) og \(b^2\) som grundtal, giver (2.4) og (2.6)
\[\left(a^3\cdot b^2\right)^2=\left(a^3\right)^2\cdot\left(b^2\right)^2=a^6\cdot b^4.\]</p>
<p><b>Eksempel 2.19.</b> \((ab)^2=a^2b^2\) og \(b^4\cdot b^{-2}=b^{4-2}=b^2\). Samlet
\[\frac{(ab)^2+b^4\cdot b^{-2}}{b^2}=\frac{a^2b^2+b^2}{b^2}=a^2+1.\]</p>
<p><b>Eksempel 2.20.</b> Før vi reducerer, ganger vi ind i parentesen. Af (2.2) er \(a^2\cdot b\cdot a^{-2}=a^0\cdot b=b\) og \(a^2\cdot a^{-1}=a\):
\[\frac{a^2\cdot(b\cdot a^{-2}+a^{-1})}{\sqrt{a+b}}=\frac{a^0\cdot b+a}{\sqrt{a+b}}=\frac{a+b}{(a+b)^{\frac12}}=(a+b)^{1-\frac12}=\sqrt{a+b}.\]</p>
<p class="text-slate-500">Skriv svaret så kort som muligt, fx <code>a^2+1</code> eller <code>(a+1)/b</code>.</p>
` },
];
