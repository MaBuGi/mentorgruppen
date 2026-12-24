// Talegenkenderens grammatik: de sætninger, man kan sige. Vosk laver en sprogmodel af dem, så den kun lytter efter de ord
// og de overgange, der giver mening her (uden: 24 % af sætningerne rigtige i testen; med: ca. 80 % før fortolkerens
// rettelser). Punkterne på brættet nævnes oftest, så "BC" ikke bliver til "PC". Ord, modellen ikke kender, staves med
// dem, den kender: "circum circle", "bi sector", "ortho center", "cent roid".

// <1>…<6>: så mange punktnavne. {a|b}: et af ordene (hver sætning laves én gang pr. valg).
const MOENSTRE = `
let <3> be a triangle
let <3> be a {right|isosceles|equilateral} triangle
{draw|construct} {the|a} triangle <3>
triangle <3>
<3> is a triangle
{right|isosceles|equilateral} triangle <3>
right triangle <3> with right angle at <1>
let <4> be a {square|rectangle|rhombus|parallelogram|trapezoid|kite|quadrilateral}
{square|rectangle|parallelogram} <4>
<4> is a cyclic quadrilateral
let <4> be a cyclic quadrilateral
cyclic quadrilateral <4>
regular pentagon <5>
regular hexagon <6>
draw the circum circle of <3>
draw the circum circle of triangle <3>
draw the circum circle
the circum circle of the triangle
the circum circle of <3> with center <1>
draw the in circle of <3>
draw the in circle of the triangle
draw the in circle
triangle <3> and its {circum|in} circle
now draw its {circum|in} circle
now draw the {circum|in} circle
now draw the {line|segment} <2>
please draw the triangle <3>
its circum circle and its in circle
and its {circum|in} circle
let <1> be the midpoint of <2>
the midpoint of <2>
the midpoint of <2> called <1>
draw the line through <1> parallel to <2>
the parallel to <2> through <1>
the line through <1> perpendicular to <2>
the perpendicular from <1> to <2>
the perpendicular to <2> through <1>
the perpendicular bi sector of <2>
draw the angle bi sector of <3>
the bi sector of angle <3>
bisect angle <3>
bisect angle <1>
let <1> be the intersection of <2> and <2>
the intersection of <2> and <2>
let <1> be the intersection of line <2> and the {circle|circum circle|in circle}
let <1> and <1> be the intersections of <2> and the circle
<2> and <2> intersect at <1>
let <1> be a point on <2>
let <1> be a point on the {circle|circum circle|segment}
let <1> be a point
point <1>
points <1> and <1>
draw the {line|segment|ray} <2>
{line|segment|ray} <2>
draw <2>
connect <1> and <1>
connect <2>
extend <2>
circle with center <1> through <1>
circle with center <1> and radius {two|three|four}
circle with center <1> and radius <2>
circle with diameter <2>
circle through <3>
through <1>
draw the altitudes of triangle <3>
draw the altitudes
draw the medians of <3>
draw the medians
the {altitude|median} from <1>
the altitude from <1> to <2>
let <1> be the foot of the altitude from <1> to <2>
let <1> be the foot of the perpendicular from <1> to <2>
let <1> be the {ortho|circum|in} center of <3>
let <1> be the cent roid of <3>
the {ortho center|circum center|in center|cent roid} of the triangle
the tangent to the circle at <1>
the tangent to the circum circle at <1>
the tangents from <1> to the {circle|circum circle|in circle}
tangent at <1>
the radical axis of the two circles
the radical axis of the circum circle and the in circle
mark angle <3>
reflect <1> in the line <2>
reflect <1> in <2>
reflect triangle <3> in <2>
reflect the {triangle|circle} in <2>
let <1> be the reflection of <1> in <2>
multiply <3> around <1> by <k>
multiply triangle <3> around <1> by <k>
multiply <1> around <1> by <k>
multiply the {triangle|circle|circum circle} around <1> by <k>
delete the {circle|triangle|circum circle|in circle|line|text}
delete point <1>
delete <2>
{undo|redo|replay}
{clear everything|clear the board|stop listening}
text triangle <3> congruent to <3>
text triangle <3> is congruent to triangle <3>
text triangle <3> {congruent|similar} to triangle <3>
text angle <3> equals angle <3>
text angle <3> equals <g> degrees
text angle <1> equals <g> degrees
text angle <3> plus angle <3> equals <g> degrees
text <2> equals <2>
text <2> is {parallel|perpendicular} to <2>
text <2> over <2> equals <2> over <2>
text <2> squared plus <2> squared equals <2> squared
text <2> times <2> equals <2> times <2>
text <2> {plus|minus} <2> equals <2>
text {alpha|beta|gamma|theta} plus {alpha|beta|gamma|theta} equals <g> degrees
text angle <3> equals {alpha|beta|gamma|theta}
text <4> is a {cyclic quadrilateral|parallelogram|square}
text square root of {two|three|five}
text therefore <2> equals <2>
text x squared plus y squared equals z squared
`.trim().split('\n');
const FAKTOR = ['two', 'three', 'minus one', 'one half', 'minus one half', 'minus two', 'one third', 'two thirds', 'three over two', 'four'];
const GRADER = ['thirty', 'forty five', 'sixty', 'ninety', 'one hundred twenty', 'one hundred eighty', 'three hundred sixty', 'twenty', 'fifty', 'seventy', 'eighty'];
const NATO = 'alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike november oscar papa quebec romeo sierra tango uniform victor whiskey yankee zulu'.split(' ');
const ALFABET = 'abcdefghijklmnopqrstuvwxyz';

const valg = (m: string): string[] => {
  const x = /\{([^}]+)\}/.exec(m);
  return x ? x[1].split('|').flatMap((v) => valg(m.slice(0, x.index) + v + m.slice(x.index + x[0].length))) : [m];
};

// `navne`: punkterne på brættet (de seneste sidst).
export function grammatik(navne: string[] = []): string[] {
  let fro = 7; // en lille fast tilfældighedsgenerator, så grammatikken altid er den samme
  const tilf = (n: number) => { fro = (fro * 48271) % 2147483647; return fro % n; };
  const kendte = [...new Set(navne.filter((n) => /^[A-Z]$/.test(n)).map((n) => n.toLowerCase()))];
  // Rækker som "a b c", "p q r": alfabetisk sammenhængende (oftest), ellers blandet fra brættet eller hele alfabetet.
  const raekke = (n: number, gammel: boolean): string => {
    const t = tilf(10);
    const kilde = gammel && kendte.length >= n && t < 4 ? kendte : null;
    if (!kilde && t < 6 && n > 1) { const i = [0, 0, 0, 3, 15, 23 - n + 3, tilf(27 - n)][tilf(7)]; return [...ALFABET.slice(Math.min(i, 26 - n), Math.min(i, 26 - n) + n)].join(' '); }
    const ud: string[] = [];
    while (ud.length < n) { const b = kilde ? kilde[tilf(kilde.length)] : ALFABET[tilf(26)]; if (!ud.includes(b)) ud.push(b); }
    return ud.join(' ');
  };
  const ud = new Set<string>();
  for (const m of MOENSTRE) for (const v of valg(m)) {
    const huller = (v.match(/<\d>/g) ?? []).length, frie = huller || /<[kg]>/.test(v);
    const gange = !frie ? 1 : Math.max(5, Math.round(26 / valg(m).length));
    for (let i = 0; i < gange; i++) {
      let nr = 0;
      // "let M be …": det første navn er nyt, resten er for det meste kendte.
      ud.add(v.replace(/<(\d|k|g)>/g, (_, x: string) => (x === 'k' ? FAKTOR[tilf(FAKTOR.length)] : x === 'g' ? GRADER[tilf(GRADER.length)] : raekke(Number(x), !(nr++ === 0 && /^let|^points?|called/.test(v))))));
    }
  }
  for (const n of NATO) ud.add(`${n} ${NATO[tilf(26)]} ${NATO[tilf(26)]}`.replace(/undefined/g, 'alpha'));
  for (const b of ALFABET) ud.add(`point ${b}`);
  for (const n of kendte) ud.add(`${n} prime`);
  return [...ud, '[unk]'];
}
