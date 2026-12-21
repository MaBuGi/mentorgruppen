// Forklaringssider til forløbenes nye koncepter (Bevisteknikker, Opdeling i tilfælde, Store ligningssystemer, Serie
// af træk). Hver side står mellem to opgaver (efter = opgavens nr.; 0 = før den første). Opgaverne og løsningerne
// ligger i content/koncepter/<id>.txt (gitignored); kilden er ~/TC/GM/forloeb/koncepter og GM/opgavebank/koncepttag.
import type { Laer } from './data';

const s = String.raw;
const LATEX = `${import.meta.env.BASE_URL}latex/`;  // web/public/latex: skabelon + guide (kilde: ~/TC/GM/latex_guide)

export const BEVIS: Laer[] = [
  { efter: 0, titel: 'Hvad er et bevis?', html: s`
<p>Et bevis er en kæde af argumenter, hvor hvert skridt følger af de foregående eller af noget, vi allerede ved. Målet er at overbevise en skeptisk læser, der ikke vil tro på noget, du ikke har begrundet.</p>
<p><b>Eksempler er ikke et bevis.</b> \(n^2+n+41\) er et primtal for \(n=0,1,\dots,39\), men for \(n=40\) er det \(41^2\). Skal noget gælde for <em>alle</em> tal, regner vi med en variabel.</p>
<p><b>Direkte bevis.</b> <em>Påstand:</em> summen af to ulige tal er lige.<br>
<em>Bevis:</em> Et ulige tal kan skrives som \(2k+1\). Lad \(a=2k+1\) og \(b=2m+1\), hvor \(k,m\) er heltal. Så er \(a+b=2k+2m+2=2(k+m+1)\), som er lige. \(\square\)</p>
<p>Læg mærke til opbygningen: vi skriver, hvad vi ved (antagelserne) med symboler, regner, og slutter med præcis det, vi skulle vise. Firkanten \(\square\) betyder "bevis slut".</p>
<p><b>Modeksempel.</b> Vil du vise, at en "for alle"-påstand er <em>falsk</em>, er ét modeksempel et fuldt bevis.</p>
` },
  { efter: 1, titel: 'Sådan skriver (og TeX\'er) du en besvarelse', html: s`
<p>En god besvarelse kan læses af en, der ikke har set din kladde.</p>
<ol class="list-decimal space-y-1 pl-6">
<li><b>Svaret først</b>, hvis der spørges om et tal eller "find alle": "Svaret er \(n=25\)."</li>
<li><b>Indfør dine betegnelser:</b> "Lad \(a=2k+1\) ...", "Lad \(M\) være midtpunktet af \(AB\)".</li>
<li><b>Ét skridt pr. linje</b>, og skriv <em>hvorfor</em>: "da \(3\mid a^2\) og \(3\) er et primtal, går \(3\) op i \(a\)".</li>
<li><b>"Find alle"</b> kræver to dele: (a) de fundne løsninger virker, og (b) der er ikke andre.</li>
<li><b>Slut</b> med det, der skulle vises, og \(\square\).</li>
</ol>
<p><b>Typiske fejl:</b> at regne baglæns fra konklusionen ("antag at påstanden er sand, så ..."), "det er oplagt", kun eksempler, og glemte tilfælde.</p>
<p><b>LaTeX.</b> Du må gerne skrive i hånden, men med LaTeX bliver det pænt, og det er det, man bruger til matematik. Du kan skrive det direkte her på siden: Tryk <em>Indsend løsning</em> under opgaven, og vælg <em>Skriv i LaTeX</em>. Så ser du resultatet, mens du skriver. Der er en kort guide her: <a class="underline" href="${LATEX}latex_guide.pdf" target="_blank" rel="noopener">Sådan TeX'er du en besvarelse (PDF)</a>. Det vigtigste:</p>
<pre class="whitespace-pre-wrap rounded bg-slate-100 p-2 text-sm">$x^2$  $a_n$  $\frac{a}{b}$  $\sqrt{2}$  $a \cdot b$  $\le$  $\ge$  $\ne$
$3 \mid n$  $a \equiv 1 \pmod 4$  $\angle ABC = 90^\circ$  $\triangle ABC$

\begin{align*}
  (x-2)(y-2) &= 4 \\
  x - 2 &\in \{1, 2, 4\}
\end{align*}</pre>
<p>Vil du hellere arbejde i <a class="underline" href="https://www.overleaf.com" target="_blank" rel="noopener">Overleaf</a>, så hent skabelonen <a class="underline" href="${LATEX}besvarelse.tex" download>besvarelse.tex</a>. Når du er færdig, kan du kopiere hele dokumentet ind i LaTeX-feltet under opgaven og indsende det.</p>
` },
  { efter: 7, titel: 'Tilfælde, skuffer og ekstremer', html: s`
<p><b>Opdeling i tilfælde.</b> Del problemet op i tilfælde, der tilsammen dækker <em>alt</em>, og vis påstanden i hvert tilfælde, fx \(n\) lige / \(n\) ulige, eller resten ved division med \(3\). Mere om det i konceptet <em>Opdeling i tilfælde</em>.</p>
<p><b>Skuffeprincippet.</b> Lægges \(n+1\) ting i \(n\) skuffer, er der en skuffe med mindst to. Kunsten er at vælge skufferne.</p>
<p><b>Ekstremalprincippet.</b> Se på det største eller mindste element (den korteste afstand, det mindste modeksempel ...). Det har ofte en ekstra egenskab, du kan udnytte.</p>
` },
  { efter: 13, titel: 'Kontraposition', html: s`
<p>"Hvis \(A\), så \(B\)" betyder det samme som "hvis ikke \(B\), så ikke \(A\)". Den anden form kaldes den <em>kontraponerede</em> påstand, og den er tit lettere at vise.</p>
<p><b>Eksempel.</b> <em>Påstand:</em> hvis \(n^2\) er lige, så er \(n\) lige.<br>
Direkte er det svært: hvad gør man med "\(n^2=2k\)"? Kontraponeret: hvis \(n\) er ulige, så er \(n^2\) ulige. Og det er let: \(n=2k+1\) giver \(n^2=4k^2+4k+1=2(2k^2+2k)+1\). \(\square\)</p>
<p><b>Pas på:</b> "hvis \(A\), så \(B\)" er <em>ikke</em> det samme som "hvis \(B\), så \(A\)" (den omvendte påstand). Hvis det regner, er vejen våd; men vejen kan være våd, uden at det regner.</p>
` },
  { efter: 16, titel: 'Modstrid', html: s`
<p>Antag det modsatte af det, du vil vise, og ræsonnér dig frem til noget, der er umuligt. Så må antagelsen være forkert.</p>
<p><b>Eksempel 1.</b> Der findes ikke heltal \(a,b\) med \(a^2-4b=2\).<br>
Antag, at der gør. Så er \(a^2=4b+2\) lige, og dermed er \(a\) lige (se Kontraposition): \(a=2c\). Så er \(4c^2=4b+2\), dvs. \(2c^2=2b+1\). Men venstresiden er lige, og højresiden er ulige. Modstrid. \(\square\)</p>
<p><b>Eksempel 2 (Euklid).</b> Der er uendeligt mange primtal.<br>
Antag, at \(p_1,\dots,p_k\) er alle primtallene, og se på \(N=p_1p_2\cdots p_k+1\). \(N\) har en primfaktor \(q\), men ingen af \(p_i\)'erne går op i \(N\) (de giver alle resten \(1\)). Så er \(q\) et primtal, der ikke er på listen. Modstrid. \(\square\)</p>
` },
  { efter: 19, titel: 'Induktion', html: s`
<p>Vil du vise, at en påstand \(P(n)\) gælder for alle \(n\ge1\), er det nok at vise to ting:</p>
<ol class="list-decimal space-y-1 pl-6">
<li><b>Basis:</b> \(P(1)\) er sand.</li>
<li><b>Induktionsskridt:</b> hvis \(P(n)\) er sand, så er \(P(n+1)\) sand.</li>
</ol>
<p>Som dominobrikker: den første vælter, og hver brik vælter den næste, så alle vælter.</p>
<p><b>Eksempel.</b> \(1+3+5+\dots+(2n-1)=n^2\).<br>
<em>Basis:</em> \(1=1^2\). <em>Skridt:</em> antag \(1+3+\dots+(2n-1)=n^2\). Så er \(1+3+\dots+(2n-1)+(2n+1)=n^2+2n+1=(n+1)^2\). \(\square\)</p>
<p>I skridtet skal du <em>bruge</em> antagelsen \(P(n)\). Gør du ikke det, er det et tegn på, at noget er galt (eller at du ikke behøvede induktion).</p>
<p><b>Fuldstændig induktion.</b> I skridtet må du gerne antage påstanden for <em>alle</em> de tidligere tal, ikke kun det sidste. Bruger skridtet fx de to foregående tal, skal du også have to basistilfælde.</p>
` },
  { efter: 33, titel: 'Antag uden tab af generalitet', html: s`
<p>Spiller nogle af de ubekendte <em>samme rolle</em> i opgaven, kan du bestemme deres rækkefølge selv: "Antag uden tab af generalitet (u.t.a.g.), at \(a\le b\le c\)." De andre rækkefølger giver det samme, bare med bogstaverne byttet om.</p>
<p><b>Eksempel.</b> Find alle positive heltal \(a,b,c\) med \(\frac1a+\frac1b+\frac1c=1\).<br>
Ligningen ændrer sig ikke, hvis vi bytter om på \(a,b,c\), så antag u.t.a.g. \(a\le b\le c\). Så er \(\frac1a\) det største af de tre led, og
\[1=\tfrac1a+\tfrac1b+\tfrac1c\le\tfrac3a,\quad\text{dvs. } a\le3.\]
Nu er der kun få tilfælde: \(a=1\) er umuligt, \(a=2\) giver \(\frac1b+\frac1c=\frac12\) med \(b\le4\), og \(a=3\) giver \(b=c=3\). Løsningerne er \(\{2,3,6\}\), \(\{2,4,4\}\) og \(\{3,3,3\}\) i en vilkårlig rækkefølge.</p>
<p><b>Sådan bruger du det:</b></p>
<ul class="list-disc space-y-1 pl-6">
<li>Skriv <em>hvorfor</em> du må: "da udtrykket er symmetrisk i \(a,b,c\)".</li>
<li>Ordningen giver en ulighed (her \(\frac1a\ge\frac1b\ge\frac1c\)), som skærer tilfældene ned.</li>
<li>Husk til sidst at tage alle rækkefølger med, hvis der spørges om tripler \((a,b,c)\).</li>
</ul>
<p><b>Pas på:</b> rollerne skal være helt symmetriske. I \(a^2b+b^2c+c^2a\) må du kun "rotere" \(a\to b\to c\to a\), så her kan du antage, at \(a\) er størst, men ikke at \(a\ge b\ge c\).</p>
` },
];

export const TILFAELDE: Laer[] = [
  { efter: 0, titel: 'Del op i tilfælde', html: s`
<p>Når en opgave er svær "på én gang", så del den op i tilfælde, der tilsammen dækker alle muligheder, og løs hvert tilfælde for sig. Typiske opdelinger:</p>
<ul class="list-disc space-y-1 pl-6">
<li><b>Fortegn:</b> \(|x-a|\) er \(x-a\) for \(x\ge a\) og \(a-x\) for \(x<a\).</li>
<li><b>Rester:</b> \(n\) lige/ulige; \(n\equiv0,1,2\pmod3\); sidste ciffer \(0,\dots,9\).</li>
<li><b>Små værdier for sig:</b> \(p=2\) eller \(p=3\) og "alle andre primtal".</li>
<li><b>Faktorpar:</b> er \((x-2)(y-2)=4\), gennemgår man alle måder at skrive \(4\) som et produkt, også negative.</li>
</ul>
<p><b>Eksempel.</b> Løs \(|x-1|+|x+2|=5\). Tallene \(-2\) og \(1\) deler tallinjen i tre:</p>
<ul class="list-disc space-y-1 pl-6">
<li>\(x<-2\): \(-(x-1)-(x+2)=-2x-1=5\), så \(x=-3\). Det er \(<-2\), så det tæller.</li>
<li>\(-2\le x\le1\): \(-(x-1)+(x+2)=3\ne5\). Ingen løsning.</li>
<li>\(x>1\): \(2x+1=5\), så \(x=2\).</li>
</ul>
<p>Løsningerne er \(-3\) og \(2\). Husk at tjekke, at en løsning ligger i det tilfælde, den kom fra.</p>
` },
  { efter: 4, titel: 'Tilfælde efter rester', html: s`
<p><b>Eksempel.</b> Find alle primtal \(p\), så både \(p+10\) og \(p+14\) er primtal.</p>
<p>Prøv små tal: \(p=2\) giver \(12\), \(p=3\) giver \(13\) og \(17\) (virker!), \(p=5\) giver \(15\), \(p=7\) giver \(21\). Mistanke: \(3\) går op i et af dem, når \(p\ne3\).</p>
<p>Tilfælde efter resten ved division med \(3\): giver \(p\) resten \(1\), giver \(p+14\) resten \(15\equiv0\); giver \(p\) resten \(2\), giver \(p+10\) resten \(12\equiv0\). I begge tilfælde er et af tallene deleligt med \(3\) og større end \(3\). Resten \(0\) betyder \(p=3\). Svaret er \(p=3\).</p>
<p><b>Nyttige fakta:</b> et kvadrattal giver resten \(0\) eller \(1\) ved division med \(3\) og med \(4\), og \(0\), \(1\) eller \(4\) ved division med \(8\) og med \(5\).</p>
` },
];

export const STORE_SYSTEMER: Laer[] = [
  { efter: 0, titel: 'Tre ubekendte og symmetri', html: s`
<p>Substitutionsmetoden fra Regneteknik virker altid, men i 2. runde er der som regel en genvej. Se efter <em>symmetri</em>:</p>
<ul class="list-disc space-y-1 pl-6">
<li><b>Læg alle ligningerne sammen:</b> \(x+y=3,\ y+z=5,\ z+x=6\) giver \(2(x+y+z)=14\), så \(x+y+z=7\), og \(z=7-3=4\) osv.</li>
<li><b>Gang dem sammen:</b> \(xy=2,\ yz=6,\ zx=3\) giver \((xyz)^2=36\), så \(xyz=\pm6\).</li>
<li><b>Træk dem fra hinanden og faktorisér:</b> fx \(x^2+y=y^2+x\iff(x-y)(x+y-1)=0\), så \(x=y\) eller \(x+y=1\) (to tilfælde).</li>
<li><b>Sum og produkt:</b> sæt \(s=x+y\) og \(p=xy\). Så er \(x^2+y^2=s^2-2p\), og \(x,y\) er rødderne i \(t^2-st+p\).</li>
</ul>
<p>Skriv altid løsningerne som talsæt, fx \((1,2,3)\), og tjek dem ved indsættelse.</p>
` },
  { efter: 7, titel: 'Vietas formler med tre ubekendte', html: s`
<p>\((t-x)(t-y)(t-z)=t^3-(x+y+z)\,t^2+(xy+yz+zx)\,t-xyz\).</p>
<p>Kender du \(x+y+z\), \(xy+yz+zx\) og \(xyz\), er \(x,y,z\) altså rødderne i et tredjegradspolynomium. Gæt en rod (prøv divisorerne i konstantleddet), og faktorisér.</p>
<p>Og husk: \(x^2+y^2+z^2=(x+y+z)^2-2(xy+yz+zx)\).</p>
` },
];

export const TRAEK: Laer[] = [
  { efter: 0, titel: 'Serie af træk', html: s`
<p>Mange opgaver handler om en proces: man gentager et træk (visker tal ud, flytter brikker, skifter lamper) og spørger, hvad man kan nå. Tre spørgsmål og tre redskaber:</p>
<ul class="list-disc space-y-1 pl-6">
<li><b>Kan man nå det?</b> Vis det med en konkret serie af træk. Det er tit lettest at <em>regne baglæns</em> fra målet.</li>
<li><b>Kan man ikke?</b> Find en <em>invariant</em>: en størrelse, der ikke ændrer sig i et træk (en sum, en paritet, en rest, et produkt). Har start og mål forskellig værdi, er målet umuligt.</li>
<li><b>Stopper det?</b> Find en <em>monovariant</em>: en størrelse, der vokser (eller falder) i hvert træk og kun kan antage endeligt mange værdier.</li>
</ul>
<p><b>Eksempel.</b> Tallene \(1,\dots,10\) står på tavlen. Man visker \(a\) og \(b\) ud og skriver \(a+b-1\). Hvert træk gør summen \(1\) mindre, så efter \(9\) træk står der \(55-9=46\), lige meget hvordan man gør.</p>
` },
];
