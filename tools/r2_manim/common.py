"""Fælles hjælpere til Runde 2-videoerne (manim 0.21).

Én fil pr. opgave: tools/r2_manim/<slug>.py, fx 2023-24_runde2-1.py, med to scener:
  class Opgave(OpgaveScene)    15–40 s, viser opsætningen uden at afsløre løsningen
  class Loesning(LoesningScene) 1–3 min, fuldt argument på dansk

Temaet (farver, T, M, box, lab, ang, alab, right_angle) kommer fra ~/TC/GM/mentorgruppen/geometri/manim/theme.py,
så videoerne har samme Tokyo Night-palet som platformen.

Billedet er 1280x720 (manim-enheder: x i [-7.11, 7.11], y i [-4, 4]). Hold alt inden for SAFE (se fit()).
"""
import sys
from pathlib import Path

for _p in Path(__file__).resolve().parents:
    if (_p / "geometri" / "manim" / "theme.py").exists():
        sys.path.insert(0, str(_p / "geometri" / "manim"))
        break
else:
    raise SystemExit("kan ikke finde geometri/manim/theme.py")

from theme import *  # noqa: E402,F401,F403  (BG, FG, BLUE, ..., T, M, box, lab, ang, alab, right_angle)
from theme import T, M, box, BG, FG, MUTED, SUBTLE, BLUE, GREEN, YELLOW, MONO  # noqa: E402

from manim import (  # noqa: E402
    Scene, VGroup, Mobject, FadeIn, FadeOut, Write, Create, ReplacementTransform,
    UL, UR, DOWN, UP, LEFT, RIGHT, ORIGIN, config,
)

config.background_color = BG

# Sikker zone: alt indhold (bortset fra kicker/trinlabel) skal ligge inden for denne kasse.
SAFE_W = 13.0   # bredde i manim-enheder (billedet er 14.22 bredt)
SAFE_H = 6.4    # højde (billedet er 8 højt); toppen er reserveret til kicker
BODY_TOP = 2.9  # overkant for indhold under kicker-linjen


def kilde(slug):
    """'2023-24_runde2-1' -> 'ABEL 2023/24 · 2. RUNDE · OPG. 1'"""
    season, rest = slug.split("_")
    runde, nr = rest.split("-")
    label = "2. RUNDE" if runde == "runde2" else "FINALE"
    return f"ABEL {season[:4]}/{season[5:]} · {label} · OPG. {nr.upper()}"


def fit(mob, w=SAFE_W, h=SAFE_H):
    """Skalér mob ned (aldrig op), så den holder sig inden for w x h."""
    s = min(1.0, w / max(mob.width, 1e-6), h / max(mob.height, 1e-6))
    if s < 1:
        mob.scale(s)
    return mob


def para(s, size=28, color=FG, width=12.0, **kw):
    """Dansk brødtekst, automatisk ombrudt til højst `width` enheder. Brug \\n for egne linjeskift."""
    lines = []
    for chunk in s.split("\n"):
        cur = ""
        for w in chunk.split():
            trial = (cur + " " + w).strip()
            if cur and T(trial, size, color).width > width:
                lines.append(cur)
                cur = w
            else:
                cur = trial
        lines.append(cur or " ")
    g = VGroup(*[T(line, size, color, **kw) for line in lines]).arrange(DOWN, aligned_edge=LEFT, buff=0.16)
    return fit(g, width, SAFE_H)


class R2Scene(Scene):
    """Kicker øverst til venstre (kilde), titel øverst til højre. Sæt slug = '<sæson>_<runde>-<nr>'."""

    slug = "0000-00_runde2-0"
    titel = ""

    def setup(self):
        self.kicker = T(kilde(self.slug), 18, MUTED, font=MONO).to_corner(UL, buff=0.4)
        self.add(self.kicker)
        self.step_label = None
        self.step_n = 0

    def step(self, title):
        """Ny del af videoen: opdaterer labelen øverst til højre."""
        self.step_n += 1
        lab = T(f"{self.step_n} · {title}", 20, BLUE, font=MONO).to_corner(UR, buff=0.4)
        if self.step_label is None:
            self.play(FadeIn(lab, shift=DOWN * 0.15), run_time=0.4)
        else:
            self.play(ReplacementTransform(self.step_label, lab), run_time=0.4)
        self.step_label = lab

    def clear_body(self, *keep, run_time=0.5):
        fixed = {self.kicker, self.step_label, *keep}
        gone = [m for m in self.mobjects if m not in fixed]
        if gone:
            self.play(*[FadeOut(m) for m in gone], run_time=run_time)

    def note(self, s, size=26, color=SUBTLE):
        """Forklarende linje nederst i billedet (ombrydes automatisk)."""
        return para(s, size, color).to_edge(DOWN, buff=0.45)

    def say(self, s, size=26, color=SUBTLE, wait=1.5, old=None):
        """Vis en note nederst, vent, og returnér den. old: tidligere note der skal fjernes."""
        n = self.note(s, size, color)
        anims = [FadeIn(n, shift=UP * 0.15)]
        if old is not None:
            anims.append(FadeOut(old))
        self.play(*anims, run_time=0.5)
        self.wait(wait)
        return n


class OpgaveScene(R2Scene):
    """15–40 s. Viser opsætningen (figur, tal, regler) – ALDRIG løsningen eller svaret.
    Slutter på et roligt slutbillede (videoen stopper på sidste frame i browseren)."""

    def end(self, question=None):
        """Afslut med spørgsmålet nederst og et kort hold."""
        if question:
            q = para(question, 28, YELLOW).to_edge(DOWN, buff=0.45)
            self.play(FadeIn(q, shift=UP * 0.15))
        self.wait(2)


class LoesningScene(R2Scene):
    """1–3 min. Fuldt, stringent argument: hvorfor svaret er rigtigt OG hvorfor der ikke er andre."""

    def conclude(self, mob, svar):
        """Grøn ramme om resultatet og svaret nederst."""
        self.play(Create(box(mob, GREEN)))
        s = T("Svar: " + svar, 30, GREEN).to_edge(DOWN, buff=0.3)
        self.play(FadeIn(s, shift=UP * 0.2))
        self.wait(2)

    def qed(self, mob=None):
        """For bevisopgaver: grøn ramme om konklusionen og et ∎ nederst til højre."""
        if mob is not None:
            self.play(Create(box(mob, GREEN)))
        self.play(FadeIn(T("∎", 40, GREEN).to_corner(DOWN + RIGHT, buff=0.5)))
        self.wait(2)


def row(*parts, size=28, buff=0.15):
    """Linje af blandet dansk tekst (str), matematik (tuple: (tex,) eller (tex, farve)) og færdige mobjects."""
    ms = []
    for p in parts:
        if isinstance(p, tuple):
            ms.append(M(p[0], size=size + 8, color=p[1] if len(p) > 1 else FG))
        elif isinstance(p, str):
            ms.append(T(p, size))
        else:
            ms.append(p)
    return VGroup(*ms).arrange(RIGHT, buff=buff)


def lines(*rows, buff=0.38, top=BODY_TOP, left=True):
    """Stak rækker under hinanden (venstrestillet), skalér ind i SAFE og placér fra `top` og nedefter."""
    g = VGroup(*rows).arrange(DOWN, aligned_edge=LEFT if left else ORIGIN, buff=buff)
    fit(g)
    g.move_to(UP * (top - g.height / 2))
    return g


def reveal(scene, mobs, wait=2.5, run_time=0.7):
    """Vis mobjects ét ad gangen med en pause efter hvert."""
    for m in mobs:
        scene.play(FadeIn(m, shift=UP * 0.1), run_time=run_time)
        scene.wait(wait)
