// Tale → geometri, trin 4: én sætning ad gangen, mens den bliver sagt. Hvert nyt ord fortolkes med det samme, og en færdig
// kommando tegnes straks – der ventes ikke på en pause. Ændrer de næste ord meningen ("circle with center O" → "… through
// A"), tegnes sætningen om fra det, der var på brættet, før den begyndte. Hele sætningen er ét trin i Fortryd.
import type { Op, Scene } from '../kernel.ts';
import { fortolk, fortsaetter, retBogstaver, TIL_SIDST, venter, type Fortolkning, type Kmd } from './fortolk.ts';
import { bevarId, udfoerAlle } from './udfoer.ts';

// Brættet, set fra talen (GeoFigur.tsx).
export type Braet = {
  scene: Scene;
  egne: () => Op[];
  // Vis `nye`. `foerst`: det første i sætningen, så `grund` (det, der var før) lægges i Fortryd.
  saet: (nye: Op[], foerst: boolean, grund: Op[]) => void;
  // Sætningen blev til ingenting alligevel: tilbage til `grund`, uden et trin i Fortryd.
  annuller: (grund: Op[]) => void;
  fortryd: () => boolean; gendan: () => boolean; ryd: () => void; afspil: () => void;
};
export type Svar = { ord: string; status: 'lytter' | 'tegnet' | 'mangler' | 'fejl'; besked?: string; stop?: boolean; ms: number };

const FORTSAET_MS = 6000;

export class Session {
  private braet: Braet;
  private grund: Op[] | null = null; // egne objekter, før sætningen begyndte
  private vist: Op[] | null = null; // det, sætningen har tegnet indtil nu
  private sidst = ''; // de kommandoer, der er vist (JSON)
  private resultat: { fejl?: string } = {};
  private spring = 0; // kommandoer, der ligger fast, fordi musen har tegnet videre midt i sætningen
  private forrige: { tekst: string; grund: Op[]; vist: Op[]; t: number; tom?: boolean } | null = null;
  constructor(braet: Braet) { this.braet = braet; }

  // Et foreløbigt resultat: tegn det, der allerede giver mening.
  delvis(tekst: string, tale = false): Svar { return this.koer(tekst, false, tale); }
  // Sætningen er slut.
  slut(tekst: string, tale = false): Svar {
    const svar = this.koer(tekst, true, tale);
    if (this.vist && this.grund) this.forrige = { tekst: this.samlet(tekst), grund: this.grund, vist: this.vist, t: Date.now() };
    else if (svar.status === 'mangler') { const e = this.braet.egne(); this.forrige = { tekst: this.samlet(tekst), grund: e, vist: e, t: Date.now(), tom: true }; } // "parallel to AB" … "through C"
    else this.forrige = null;
    this.grund = this.vist = null; this.sidst = ''; this.spring = 0; this.resultat = {}; this.saml = false;
    return svar;
  }
  // Er der sagt en hel sætning (så optageren kan slutte den uden at vente på en lang pause)?
  static hel(tekst: string) { const f = fortolk(tekst); return f.kmd.length > 0 && !f.rest; }

  private saml = false; // sætningen fortsætter den forrige ("… through A" efter en pause)
  private samlet(tekst: string) { return this.saml && this.forrige ? `${this.forrige.tekst} ${tekst}` : tekst; }

  private koer(tekst: string, slut: boolean, tale: boolean): Svar {
    const t0 = performance.now();
    const ms = () => performance.now() - t0;
    if (!tekst.trim()) return { ord: '', status: 'lytter', ms: 0 };
    const b = this.braet;
    if (!this.vist) { this.grund = b.egne(); this.saml = false; }
    let f: Fortolkning = fortolk(tekst);
    const g = this.forrige;
    if (g && !this.vist && !f.kmd.length && fortsaetter(tekst, fortolk(g.tekst).kmd.at(-1)?.k === 'tekst') && Date.now() - g.t < FORTSAET_MS && b.egne() === g.vist) {
      const f2 = fortolk(`${g.tekst} ${tekst}`);
      if (!f2.rest && f2.kmd.length) this.saml = true;
    }
    if (this.saml) f = fortolk(this.samlet(tekst));

    if (tale && f.kmd.length) {
      const foer = this.saml && g ? g.grund : this.grund!;
      f = { ...f, kmd: retBogstaver(f.kmd, [...b.scene.ops, ...foer].flatMap((o) => (o.t === 'pt' && o.navn && !o.skjult ? [o.navn] : []))) };
    }

    // Styring (undo, clear …), sletning og det, der nok kommer mere til, venter, til sætningen er slut.
    const styr = f.kmd.findIndex(venter);
    const kmd = slut || styr < 0 ? f.kmd : f.kmd.slice(0, styr);
    if (this.vist && b.egne() !== this.vist) { // nogen har brugt musen imens: behold det, og gå videre derfra
      this.spring = Math.max(this.spring, (JSON.parse(this.sidst || '[]') as Kmd[]).length);
      this.grund = b.egne(); this.vist = null; this.sidst = '';
    }
    const tegn = kmd.slice(this.spring);
    const noegle = JSON.stringify(tegn);
    let stop = false, besked: string | undefined;
    // Midt i et nyt led ("… with its") giver sætningen måske mindre mening end før: lad det tegnede stå så længe.
    const holder = !slut && !!this.vist && tegn.length < (JSON.parse(this.sidst || '[]') as Kmd[]).length;
    if (!holder && noegle !== this.sidst && (tegn.length || this.vist)) {
      const grund = this.saml && g ? g.grund : this.grund!;
      let egne = grund, fejl: string | undefined, styret = false;
      const buf: Kmd[] = [];
      const toem = () => { if (!buf.length) return; const r = udfoerAlle(b.scene, egne, buf.splice(0)); egne = r.egne; fejl ??= r.fejl; };
      for (const k of tegn) {
        if (!TIL_SIDST.has(k.k) || k.k === 'slet') { buf.push(k); continue; }
        toem(); styret = true;
        this.vis(egne, grund);
        if (k.k === 'fortryd') { if (!b.fortryd()) besked = 'Der er ikke mere at fortryde.'; }
        else if (k.k === 'gendan') { if (!b.gendan()) besked = 'Der er ikke mere at gendanne.'; }
        else if (k.k === 'ryd') b.ryd();
        else if (k.k === 'afspil') b.afspil();
        else if (k.k === 'stop') stop = true;
        egne = b.egne();
      }
      const rest = buf.length > 0;
      toem();
      if (!styret || rest) this.vis(egne, grund); else { this.vist = null; this.forrige = null; }
      this.sidst = noegle; this.resultat = { fejl };
    }
    if (this.saml && this.vist) this.grund = g!.grund;
    const fejl = this.resultat.fejl;
    // Mens der tales, er en fejl foreløbig; den vises først, når sætningen er slut.
    if (slut && fejl) return { ord: tekst, status: 'fejl', besked: fejl, stop, ms: ms() };
    if (slut && f.rest) return { ord: tekst, status: f.kmd.length ? 'tegnet' : 'mangler', besked: mangler(f), stop, ms: ms() };
    return { ord: tekst, status: f.kmd.length && !fejl ? 'tegnet' : 'lytter', besked, stop, ms: ms() };
  }

  private vis(egne: Op[], grund: Op[]) {
    const b = this.braet;
    if (egne === grund) { if (this.vist) b.annuller(grund); this.vist = null; return; }
    const forrige = this.vist ?? (this.saml ? this.forrige!.vist : null);
    const nye = forrige ? bevarId(forrige, egne) : egne;
    const foerst = !this.vist && (!this.saml || !!this.forrige!.tom);
    this.vist = nye;
    b.saet(nye, foerst, grund);
  }
}

// Hvad mangler der i en sætning, der ikke gav mening?
function mangler(f: Fortolkning): string {
  const s = f.rest;
  const hj: [RegExp, string][] = [
    [/parallel|perpendicular/, 'Sig både linjen og punktet, fx "parallel to AB through C".'],
    [/tangent/, 'Sig hvor, fx "tangent to the circle at T" eller "tangents from P to the circle".'],
    [/multiply/, 'Sig centrum og faktor, fx "multiply ABC around D by two".'],
    [/reflect/, 'Sig hvad og i hvilken linje, fx "reflect P in BC".'],
    [/intersection|meet/, 'Sig de to linjer eller cirkler, fx "intersection of AB and CD".'],
    [/circle/, 'Prøv fx "circle with center O through A" eller "circumcircle of ABC".'],
    [/bisector/, 'Prøv fx "angle bisector of BAC" eller "perpendicular bisector of AB".'],
    [/triangle/, 'En trekant har tre hjørner, fx "triangle ABC".'],
    [/quadrilateral|square|rectangle|rhombus|parallelogram|trapezoid|kite/, 'En firkant har fire hjørner, fx "square ABCD".'],
    [/midpoint/, 'Prøv fx "midpoint of AB".'],
  ];
  return hj.find(([r]) => r.test(s))?.[1] ?? 'Det forstod jeg ikke.';
}
