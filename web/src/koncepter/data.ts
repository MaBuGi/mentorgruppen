// Koncepterne i træet på forsiden. Rækkefølgen inden for et felt er fra grundlæggende (nærmest stammen) til
// avanceret (øverst); hvert koncept bygger på det forrige. Opgaverne til et koncept ligger i databasen
// (r2_problems.concept = id, se tools/build_koncepter.py). Et koncept uden opgaver vises som "kommer snart".
import type { Niveau } from '../api';
import { ANDENGRAD, BROEKER, KVADRAT, LIGNINGER, POTENSER, SYSTEMER } from './regneteknik';
import { DELELIGHED, DIREKTE, FAKTORISERING, FORTAELLING, INDUKTION, KONTRAPOSITION, MODSTRID, MODULAER, STORE_SYSTEMER, TRAEK, UTAG } from './forklaringer';
import KURATOR from './kurator.json';
import SLIDES from './slides_klip.json'; // koncept -> antal klip i hele oplægget (skrevet af ~/TC/GM/forloeb/oplaeg_klip.py)

export type Felt = 'regneteknik' | 'bevisteknikker' | 'algebra' | 'talteori' | 'geometri' | 'kombinatorik';
// Et trin i et video-forløb: en video (fil i bucket 'r2_media' under koncept/<id>/) eller en opgave at tænke over
// før næste video.
export type Trin = { fil: string; titel: string } | { opgave: string }
  | { side: 'binom-notation'; titel: string } // en forklaringsside (React-komponent i Fokus.tsx)
  | { klip: number; titel: string }; // en trinvis gennemgang: koncept/<id>/klip_01.mp4 …, styres med Enter/pilene
// En Runde 2-opgaves video eller et forløb af videoer og opgaver (koncept-videoer i 'r2_media').
// Aldrig YouTube: indlejrede YouTube-videoer viser reklamer. Kun egne videoer fra 'r2_media'.
export type Video = { r2: string } | { forloeb: Trin[] };
// En del af et oplæg, vist mellem to opgaver (efter opgave `efter`; 0 = før den første opgave): enten klippene
// koncept/<id>/<fil>_01.mp4 … i trin, eller en forklaringsside (HTML med \\( \\), som Regneteknik fra
// "Grundlæggende regneteknik", se regneteknik/). Har flere dele samme `efter`, kommer de efter hinanden.
// Under klippene kan der stå beviserne for eksemplerne på slidesene (foldet sammen) og en kort tekstudgave.
export type Laer = { efter: number; titel: string } & ({ fil: string; klip: number; eksempler?: Eksempel[]; tekst?: string } | { html: string });
export type Eksempel = { paastand: string; bevis: string | null; hvor?: string }; // null: det er en opgave (hvor: i et andet koncept), så beviset vises ikke
export type Koncept = { id: string; felt: Felt; navn: string; kort: string; ikon: string; video?: Video; laer?: Laer[] };

// Indtil mentorforløbet starter, er kun Regneteknik åben for eleverne (mentorer kan altid åbne alt).
export const AABNER = { dato: '2026-12-20T00:00:00+01:00', tekst: 'Åbner 20. december – eller så snart du består Regneteknik-testen' };
export const laast = (k: Koncept, staff = false) => !staff && k.felt !== 'regneteknik' && Date.now() < new Date(AABNER.dato).getTime();

// Koncepter, der ikke er tjekket endnu: grå i træet og lukkede for eleverne. Er et koncept tjekket, så slet det her.
export const IKKE_TJEKKET = new Set([
  'foelger', 'teleskopsummer', 'uligheder', 'polynomier', 'funktionalligninger',
  'sfd', 'sidste-ciffer', 'modulaer', 'diofantiske',
  'svaer-kombinatorik',
]);
// Grå koncepter, der alligevel er åbne for nogle grupper (gruppens navn i Admin → Grupper), uden at være sat som Løs inden.
export const AABNE_FOR: Record<string, string[]> = { modulaer: ['Gruppe 1'] };
// Koncepter, der ikke vises i træet for nogen (heller ikke mentorer), medmindre de er valgt til gruppen i Admin → Emner til grupper.
export const SKJULTE_KONCEPTER = new Set(['svaer-kombinatorik', 'svaer-talteori', 'svaer-geometri']);
// Så mange lukkede koncepter ser eleverne højst på hver gren; resten af de lukkede er skjult.
export const LUKKEDE_VIST = 2;
// Grene, eleverne først ser, når de har løst nok opgaver i de felter, der står i krav (alle krav skal være opfyldt).
export const SKJULTE_GRENE: { felter: Felt[]; krav: { felt: Felt; antal: number }[] } = {
  felter: ['kombinatorik', 'geometri'],
  krav: [{ felt: 'talteori', antal: 10 }, { felt: 'algebra', antal: 10 }],
};

export const FELTER: { id: Felt; navn: string; tegn: string }[] = [
  { id: 'regneteknik', navn: 'Regneteknik', tegn: '√' },
  { id: 'bevisteknikker', navn: 'Bevisteknikker', tegn: '∴' },
  { id: 'kombinatorik', navn: 'Kombinatorik', tegn: 'n!' },
  { id: 'geometri', navn: 'Geometri', tegn: '△' },
  { id: 'talteori', navn: 'Talteori', tegn: 'p' },
  { id: 'algebra', navn: 'Algebra', tegn: 'x²' },
];
export const feltNavn = (f: Felt) => FELTER.find((x) => x.id === f)!.navn;
// CSS-farven for et felt (defineret i styles.css for begge temaer).
export const feltFarve = (f: Felt) => `var(--f-${f})`;

const k = (felt: Felt, id: string, navn: string, kort: string, ikon: string, video?: Video): Koncept => ({ id, felt, navn, kort, ikon, video });
const r = (id: string, navn: string, kort: string, ikon: string, laer: Laer[]): Koncept => ({ id, felt: 'regneteknik', navn, kort, ikon, laer });

// Grundlisten. Kuratorens valg (kurator.json, skrevet af ~/TC/GM/kurator/kurator.py) lægges ovenpå i KONCEPTER.
export const GRUND: Koncept[] = [
  // Regneteknik: "Grundlæggende regneteknik" (Ryelund, Friis og Friis, TalentCamp 2014), forklaringerne i regneteknik/.
  r('broeker', 'Brøker', 'Regnereglerne for brøker, og forkortning med primtalsfaktorisering.', 'broeker', BROEKER),
  r('potenser', 'Potenser', 'Potensregnereglerne, negative eksponenter og rødder som potenser.', 'potenser', POTENSER),
  r('ligninger', 'Ligninger', 'Gør det samme på begge sider, og isolér den ubekendte.', 'ligninger', LIGNINGER),
  r('andengradsligninger', 'Andengradsligninger', 'Grundform, nulreglen, løsningsformlen og skjulte andengradsligninger.', 'andengrad', ANDENGRAD),
  r('kvadratsaetninger', 'Kvadratsætninger', '\\((a+b)^2\\), \\((a-b)^2\\), \\((a+b)(a-b)\\) og kvadratkomplementering.', 'kvadratsaetninger', KVADRAT),
  r('ligningssystemer', 'Ligningssystemer', 'Kvadratiske ligningssystemer løst med substitutionsmetoden.', 'ligningssystemer', SYSTEMER),

  { ...k('bevisteknikker', 'direkte-bevis', 'Direkte bevis', 'Fra det, vi ved, til det, vi vil vise. Og sådan skriver du en besvarelse.', 'bevis'), laer: DIREKTE },
  { ...k('bevisteknikker', 'modstrid', 'Modstridsbevis', 'Antag det modsatte, og find noget, der er umuligt.', 'modstrid'), laer: MODSTRID },
  { ...k('bevisteknikker', 'kontraposition', 'Kontraposition', 'Vis i stedet: hvis ikke \\(q\\), så ikke \\(p\\).', 'kontraposition'), laer: KONTRAPOSITION },
  { ...k('bevisteknikker', 'induktion', 'Induktion', 'Den første brik vælter, og hver brik vælter den næste.', 'induktion'), laer: INDUKTION },
  { ...k('bevisteknikker', 'utag', 'Antag uden tab af generalitet', 'Spiller de ubekendte samme rolle, vælger du selv deres rækkefølge.', 'utag'), laer: UTAG },

  { ...k('algebra', 'fortaelling-til-ligning', 'Fortælling til ligning', 'Kald det ukendte \\(x\\), og oversæt historien eller figuren til ligninger.', 'fortaelling'), laer: FORTAELLING },
  { ...k('algebra', 'store-systemer', 'Store ligningssystemer', 'Tre ubekendte og symmetri: læg sammen, gang sammen, sum og produkt.', 'ligningssystemer'), laer: STORE_SYSTEMER },
  k('algebra', 'foelger', 'Følger', 'Mønstre, differenser og rekursive formler.', 'foelger'),
  k('algebra', 'teleskopsummer', 'Teleskopsummer', 'Summer, hvor næsten alt går ud.', 'teleskop'),
  k('algebra', 'uligheder', 'Uligheder', 'Kvadrater er ikke-negative, og AM–GM.', 'uligheder'),
  k('algebra', 'polynomier', 'Polynomier', 'Rødder, faktorer og Vietas formler.', 'polynomier'),
  k('algebra', 'funktionalligninger', 'Funktionalligninger', 'Find alle funktioner: sæt smarte værdier ind.', 'funktional'),

  { ...k('talteori', 'delelighed', 'Delelighed', 'Divisorer og delelighedsregler.', 'delelighed'), laer: DELELIGHED },
  k('talteori', 'primtal', 'Primtalsfaktorisering', 'Hvert tal er et produkt af primtal på én måde.', 'primtal'),
  { ...k('talteori', 'faktorisering', 'Faktorisering', 'Skriv om til et produkt, og gennemgå de mulige faktorer.', 'faktorisering'), laer: FAKTORISERING },
  k('talteori', 'sfd', 'SFD og MFM', 'Største fælles divisor og Euklids algoritme.', 'sfd'),
  k('talteori', 'sidste-ciffer', 'Sidste ciffer', 'Sidste ciffer i store potenser går i ring.', 'sidsteciffer'),
  { ...k('talteori', 'modulaer', 'Modulær aritmetik', 'Regn kun med resterne.', 'modulaer'), laer: MODULAER },
  k('talteori', 'diofantiske', 'Diofantiske ligninger', 'Ligninger, hvor løsningerne skal være heltal.', 'diofantisk'),
  k('talteori', 'svaer-talteori', 'Svær talteori', 'Lige eller ulige? Sværere opgaver, hvor pariteten tit afgør det.', 'bjergtop'),

  k('geometri', 'arealer', 'Arealer', 'Del figuren op, og regn arealer på to måder.', 'arealer'),
  { ...k('geometri', 'vinkeljagten', 'Vinkeljagten', 'Find alle vinklerne: vinkelsum, topvinkler og parallelle linjer.', 'vinkeljagt'), laer: [
    // LAER:vinkeljagten
    { efter: 0, titel: 'Tip til geometri', fil: 'k2_tip', klip: 23 },
    { efter: 3, titel: 'Retvinklede trekanter', fil: 'k2_retvinklede', klip: 20 },
    { efter: 4, titel: 'Et eksempel: de fire første tip', fil: 'k2_eksempel', klip: 15 },
    { efter: 7, titel: 'Udvid figuren', fil: 'k2_udvid', klip: 18 },
  ] },
  k('geometri', 'pythagoras', 'Pythagoras', 'Retvinklede trekanter overalt.', 'pythagoras'),
  k('geometri', 'ligedannethed', 'Ligedannethed', 'Samme form, anden størrelse: forhold mellem sider.', 'ligedannet'),
  // Geometri til videre konkurrence (~/TC/GM/geometri_videre): teori-klip fra manim mellem opgaverne (laer).
  { ...k('geometri', 'trekantens-centre', 'Trekantens centre', 'Midtnormaler, vinkelhalveringslinjer, medianer og højder: O, I, G og H.', 'centre'), laer: [
    // LAER:trekantens-centre
    { efter: 0, titel: 'Ensvinklede trekanter og transversaler', fil: 'k1_transversaler', klip: 23 },
    { efter: 0, titel: 'Midtnormaler', fil: 'k1_midtnormaler', klip: 24 },
    { efter: 4, titel: 'Vinkelhalveringslinjer', fil: 'k1_vinkelhalvering', klip: 43 },
    { efter: 10, titel: 'Medianerne', fil: 'k1_medianer', klip: 20 },
    { efter: 15, titel: 'Højder', fil: 'k1_hoejder', klip: 24 },
    { efter: 18, titel: 'Overblik: de fire centre', fil: 'k1_overblik', klip: 5 },
  ] },
  k('geometri', 'trigonometri', 'Trigonometri', 'Sinus, cosinus og sinusrelationen.', 'trigonometri'),
  { ...k('geometri', 'cirkelsaetninger', 'Cirkelsætninger', 'Periferivinkler, tangenter og røringscirkler.', 'cirkel'), laer: [
    // LAER:cirkelsaetninger
    { efter: 0, titel: 'Periferivinkler', fil: 'k3_periferi', klip: 27 },
    { efter: 7, titel: 'Tangenter', fil: 'k3_tangent', klip: 22 },
    { efter: 9, titel: 'Superpunktet og H spejlet', fil: 'k3_superpunkt', klip: 18 },
    { efter: 12, titel: 'Røringscirkler', fil: 'k3_roering', klip: 16 },
  ] },
  { ...k('geometri', 'indskrivelige', 'Indskrivelige firkanter', 'Fire punkter på en cirkel: vinkeljagt med cirkler.', 'indskrivelig'), laer: [
    // LAER:indskrivelige
    { efter: 0, titel: 'Indskrivelige firkanter', fil: 'k4_kriterier', klip: 20 },
    { efter: 5, titel: 'Højdefodpunkterne', fil: 'k4_hoejder', klip: 17 },
    { efter: 8, titel: 'Miquel og Simson', fil: 'k4_miquel', klip: 21 },
  ] },
  { ...k('geometri', 'punkts-potens', 'Punkts potens', 'Sekanter og tangenter fra samme punkt.', 'punktspotens'), laer: [
    // LAER:punkts-potens
    { efter: 0, titel: 'Punkts potens', fil: 'k5_potens', klip: 22 },
    { efter: 4, titel: 'Den omvendte sætning', fil: 'k5_omvendt', klip: 9 },
    { efter: 6, titel: 'Radikalakser', fil: 'k5_radikal', klip: 21 },
  ] },
  { ...k('geometri', 'homoteti', 'Multiplikation', 'Gang op fra et punkt: rørende cirkler, Eulerlinjen og nipunktscirklen.', 'homoteti'), laer: [
    // LAER:homoteti
    { efter: 0, titel: 'Multiplikation', fil: 'k6_definition', klip: 19 },
    { efter: 2, titel: 'Rørende cirkler', fil: 'k6_tangent', klip: 12 },
    { efter: 5, titel: 'Eulerlinjen og nipunktscirklen', fil: 'k6_euler', klip: 19 },
  ] },
  k('geometri', 'inversion', 'Inversion', 'Spejl i en cirkel: linjer bliver til cirkler.', 'inversion'),
  k('geometri', 'svaer-geometri', 'Svær geometri', 'Sværere opgaver: hjælpepunkter, cirkler og multiplikation.', 'bjergtop'),

  { ...k('kombinatorik', 'taeldet', 'Tæl det!', 'Gange- og additionsprincippet, rækkefølge eller ej.', 'taeldet'), laer: [
    // Hver del af kombinatorik-oplægget kommer efter den første opgave, den handler om, og før den næste.
    { efter: 1, titel: 'Multiplikationsprincippet', fil: 'gange', klip: 10 }, // opg. 1–7, 10
    { efter: 8, titel: 'Spejlinger og det modsatte', fil: 'modsat', klip: 21 }, // opg. 8 (spejling), 9, 12 (det modsatte)
    { efter: 13, titel: 'Rækkefølge og udvalg', fil: 'vaelg', klip: 14 }, // opg. 13–16, 18–20
    { efter: 17, titel: 'Ruter i et gitter', fil: 'ruter', klip: 9 }, // opg. 17 (ens ting i rækkefølge = en rute)
  ] },
  k('kombinatorik', 'pascal', 'Pascals trekant', 'Binomialkoefficienter og tæl på to måder.', 'pascal', { forloeb: [
    { fil: 'del1.mp4', titel: 'Del 1' },
    { opgave: 'Brug 10 min på at finde de mønstre du kan.' },
    { fil: 'del2.mp4', titel: 'Del 2' },
  ] }),
  k('kombinatorik', 'binomialsaetningen', 'Binomialsætningen', 'Udvid \\((a+b)^n\\) med tallene fra Pascals trekant, og bevis det med induktion.', 'binomial', { forloeb: [
    { side: 'binom-notation', titel: 'Notationen' },
    { klip: 33, titel: 'Binomialsætningen' },
  ] }),
  k('kombinatorik', 'spilstrategier', 'Spilstrategier', 'Vindende stillinger og symmetri.', 'spil'),
  k('kombinatorik', 'grafteori', 'Grafteori', 'Punkter og kanter: grader, veje og træer.', 'graf'),
  k('kombinatorik', 'rekursion', 'Rekursion', 'Løs det store problem med de små.', 'rekursion'),
  { ...k('kombinatorik', 'traek', 'Serie af træk', 'Hvad kan man nå? Regn baglæns, find invarianten, og vis at det stopper.', 'traek'), laer: TRAEK },
  k('kombinatorik', 'invarianter', 'Invarianter', 'Find det, der aldrig ændrer sig.', 'invarianter'),
  k('kombinatorik', 'skuffeprincippet', 'Skuffeprincippet', 'Flere duer end huller: to må dele.', 'skuffe'),
  k('kombinatorik', 'farvelaegning', 'Farvelægning', 'Farv brættet, og se, hvad der er umuligt.', 'farve'),
  k('kombinatorik', 'svaer-kombinatorik', 'Svær kombinatorik', 'Del op i tilfælde, og udeluk dem ét for ét.', 'forgrening'),
];

// Kuratorens valg pr. koncept: teori-delenes (laer) placering, titel, og om de er skjult. En del genkendes på sin
// nøgle (fil for klip, ellers den oprindelige titel). Dele, kuratoren ikke nævner, bliver stående som i GRUND.
type Valg = { laer?: { noegle: string; efter: number; titel: string; skjult?: boolean }[] };
export const laerNoegle = (l: Laer) => ('fil' in l ? l.fil : l.titel);
function kurater(k: Koncept): Koncept {
  const v = (KURATOR as Record<string, Valg>)[k.id];
  if (!v?.laer || !k.laer) return k;
  const valg = new Map(v.laer.map((x) => [x.noegle, x]));
  const laer = k.laer.flatMap((l) => {
    const x = valg.get(laerNoegle(l));
    return !x ? [l] : x.skjult ? [] : [{ ...l, efter: x.efter, titel: x.titel }];
  });
  return { ...k, laer: laer.sort((a, b) => a.efter - b.efter) };
}
// Koncepter uden egen video eller dele mellem opgaverne viser hele oplægget fra forløbet bag knappen "Vis slides".
function medSlides(k: Koncept): Koncept {
  const klip = (SLIDES as Record<string, number>)[k.id];
  return !klip || k.video || k.laer ? k : { ...k, video: { forloeb: [{ klip, titel: k.navn }] } };
}
// "Vis slides", når forløbet har slides, der styres trin for trin; ellers "Se video".
export const videoKnap = (v: Video) => ('forloeb' in v && v.forloeb.some((t) => 'klip' in t) ? 'Vis slides' : 'Se video');
export const KONCEPTER: Koncept[] = GRUND.map(kurater).map(medSlides);
export const koncept = (id: string) => KONCEPTER.find((c) => c.id === id);

// Sværhedsgrad som i Georg Mohr 2. runde: opgave 1–2, 3 eller 4–5. Farverne er Tokyo Nights grøn, gul og rød.
export const NIVEAU: Record<Niveau, { navn: string; farve: string }> = {
  '1-2': { navn: 'Som opg. 1–2', farve: 'var(--niv-1)' },
  '3': { navn: 'Som opg. 3', farve: 'var(--niv-3)' },
  '4-5': { navn: 'Som opg. 4–5', farve: 'var(--niv-5)' },
};
