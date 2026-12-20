#!/usr/bin/env python3
"""mgeo: geometrifigurer til Mentorgruppen, skrevet som i manim.

En figur er en lille Python-fil (fx content/koncepter/fig/trekant.py):

    from mgeo import *
    A, B, C = Dot(0, 0, "A"), Dot(5, 0, "B"), Dot(1.4, 3.2, "C")
    Polygon(A, B, C)
    O = Circumcenter(A, B, C, "O")
    Circle(O, through=A)
    Angle(B, A, C, label=r"50^\\circ")       # vinklen ved A mellem AB og AC (den under 180°)
    D = Intersection(Line(A, Midpoint(B, C), hidden=True), Circle(O, through=A, hidden=True), "D", near=(4, -1))

Kør  python3 tools/geo/mgeo.py fig.py  → JSON til siden (r2_problems.figure = "geo:" + JSON); build_koncepter.py
gør det selv for "Figur: <fil>.py". Siden tegner figuren op i samme rækkefølge, som objekterne står i filen.
Brug  python3 tools/geo/mgeo.py fig.py --check  for en kort oversigt (punkter, vinkler og view).

Objekter (rækkefølgen i filen er rækkefølgen, de tegnes op i):
  Punkter   Dot(x, y, label, direction=None)  Midpoint(A, B)  Foot(P, linje)  Intersection(k1, k2, i=0 | near=(x, y))
            PointOn(cirkel, grader) / PointOn(linje, t)  Circumcenter / Incenter / Centroid / Orthocenter(A, B, C)
            Rotate(P, centrum, grader)  Reflect(P, linje)
  Streger   Line(A, B) = linjestykke (som i manim)  Segment(A, B)  FullLine(A, B)  Ray(A, B)  Polygon(A, B, C, …, fill=False)
            Parallel(linje, P) / Perpendicular(linje, P) = hel linje gennem P (som tasterne P og N på tegnebrættet)
            PerpBisector(A, B) midtnormal  Bisector(A, V, B) vinkelhalveringslinje (halvlinje fra V)
            Tangent(cirkel, P, i=0) tangent i/fra P  RadicalAxis(k1, k2) radikalakse (potenslinje)
  Mere      TouchPoint(cirkel, P, i=0) røringspunkt for tangent nr. i fra P  Homothety(Z, k, objekt) billede af punkt,
            cirkel, streg eller polygon ved homoteti med centrum Z og faktor k
  Cirkler   Circle(centrum, through=P) / Circle(centrum, radius=r)  Circumcircle(A, B, C)  Incircle(A, B, C)
  Vinkler   Angle(A, V, B, label=None, marks=1)  RightAngle(A, V, B)
  Fælles    label="A", direction="UR" (U, D, L, R, UL, UR, DL, DR; ellers automatisk), color="blaa" (ink, blaa, roed,
            gul, groen, lilla, orange, graa), dashed=True, hidden=True (konstruktion: bruges, men tegnes ikke)
  Figuren   config(measures=False, grid=False, margin=0.6, view=None)  view=(x0, y0, x1, y1) fastlægger udsnittet;
            measures=False: ingen gradtal (standard; i en vinkeljagt afslører de svaret), 'button': eleven kan slå
            "Vis mål" til, True: vist fra start.

Labels: r"50^\\circ" → 50°, \\alpha → α, A_1 → A med 1 sænket. Uden manim kan filen kun beskrive figuren; til videoer:
  from mgeo import to_manim;  VGroup = to_manim(load('fig.py'))   (kræver manim; samme farver som siden).
"""
import json, math, sys
from pathlib import Path

__all__ = ['Dot', 'Point', 'Midpoint', 'Foot', 'Intersection', 'PointOn', 'Circumcenter', 'Incenter', 'Centroid',
           'Orthocenter', 'Rotate', 'Reflect', 'Line', 'Segment', 'FullLine', 'Ray', 'Parallel', 'Perpendicular', 'PerpBisector', 'Bisector',
           'Tangent', 'TouchPoint', 'RadicalAxis', 'Homothety', 'Polygon', 'Circle', 'Circumcircle',
           'Incircle', 'Angle', 'RightAngle', 'config', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'UL', 'UR', 'DL', 'DR']
UP, DOWN, LEFT, RIGHT, UL, UR, DL, DR = 'U', 'D', 'L', 'R', 'UL', 'UR', 'DL', 'DR'
FARVER = {'ink', 'blaa', 'roed', 'gul', 'groen', 'lilla', 'orange', 'graa'}
# Manims farvenavne virker også.
FARVE_ALIAS = {'WHITE': 'ink', 'BLUE': 'blaa', 'RED': 'roed', 'YELLOW': 'gul', 'GOLD': 'gul', 'GREEN': 'groen',
               'PURPLE': 'lilla', 'ORANGE': 'orange', 'GRAY': 'graa', 'GREY': 'graa'}

_objs = []
_cfg = {'measures': False, 'grid': False, 'margin': 0.6}
_n = [0]


def config(measures=None, grid=None, margin=None, view=None):
    for k, v in (('measures', measures), ('grid', grid), ('margin', margin), ('view', view)):
        if v is not None:
            _cfg[k] = v


def _id(prefix):
    _n[0] += 1
    return f'{prefix}{_n[0]}'


def _farve(c):
    if c is None:
        return None
    c = FARVE_ALIAS.get(str(c).upper(), c)
    assert c in FARVER, f'ukendt farve {c!r} (brug {sorted(FARVER)})'
    return c


class _Obj:
    def __init__(self, prefix, color=None, dashed=False, hidden=False):
        self.id = _id(prefix)
        self.color = _farve(color)
        self.dashed = dashed
        self.hidden = hidden
        _objs.append(self)

    def _base(self, t):
        d = {'id': self.id, 't': t}
        if self.color:
            d['farve'] = self.color
        if self.dashed:
            d['stiplet'] = True
        return d


# ---------------------------------------------------------------- Punkter

class Dot(_Obj):
    def __init__(self, x, y=None, label=None, direction=None, color=None, hidden=False):
        if y is None or isinstance(y, str):  # Dot((x, y), "A")
            x, y, label = x[0], x[1], y if isinstance(y, str) else label
        super().__init__('p', color=color, hidden=hidden)
        self.x, self.y = float(x), float(y)
        self.label, self.direction = label, direction
        assert direction in (None, 'U', 'D', 'L', 'R', 'UL', 'UR', 'DL', 'DR'), f'ukendt direction {direction!r}'

    @property
    def xy(self):
        return (self.x, self.y)

    def op(self):
        d = self._base('pt')
        d.update(x=round(self.x, 5), y=round(self.y, 5))
        if self.label:
            d['navn'] = _tekst(self.label)
        if self.direction:
            d['ret'] = self.direction
        if self.hidden:
            d['skjult'] = True
        return d

    def __repr__(self):
        return f'{self.label or self.id}({self.x:.3f}, {self.y:.3f})'


Point = Dot


def _pt(xy, label, direction, color, hidden):
    return Dot(xy[0], xy[1], label, direction=direction, color=color, hidden=hidden or not label)


def _sub(a, b): return (a[0] - b[0], a[1] - b[1])
def _add(a, b): return (a[0] + b[0], a[1] + b[1])
def _mul(a, s): return (a[0] * s, a[1] * s)
def _dot(a, b): return a[0] * b[0] + a[1] * b[1]
def _cross(a, b): return a[0] * b[1] - a[1] * b[0]
def _len(a): return math.hypot(*a)


def Midpoint(A, B, label=None, direction=None, color=None, hidden=False):
    return _pt(_mul(_add(A.xy, B.xy), 0.5), label, direction, color, hidden)


def Foot(P, line, label=None, direction=None, color=None, hidden=False):
    """Fodpunktet for den vinkelrette fra P på linjen (et Line/FullLine/Ray, eller to punkter (A, B))."""
    a, b = _ends(line)
    d = _sub(b, a)
    t = _dot(_sub(P.xy, a), d) / _dot(d, d)
    return _pt(_add(a, _mul(d, t)), label, direction, color, hidden)


def _ends(line):
    if isinstance(line, tuple):
        return line[0].xy, line[1].xy
    assert isinstance(line, _Straight), 'forventede en linje'
    return line.A.xy, line.B.xy


def Circumcenter(A, B, C, label=None, direction=None, color=None, hidden=False):
    return _pt(_omkreds(A.xy, B.xy, C.xy)[0], label, direction, color, hidden)


def _omkreds(a, b, c):
    d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]))
    assert abs(d) > 1e-12, 'punkterne ligger på linje'
    sq = lambda p: p[0] ** 2 + p[1] ** 2
    ux = (sq(a) * (b[1] - c[1]) + sq(b) * (c[1] - a[1]) + sq(c) * (a[1] - b[1])) / d
    uy = (sq(a) * (c[0] - b[0]) + sq(b) * (a[0] - c[0]) + sq(c) * (b[0] - a[0])) / d
    return (ux, uy), _len(_sub(a, (ux, uy)))


def _indskreven(a, b, c):
    la, lb, lc = _len(_sub(b, c)), _len(_sub(c, a)), _len(_sub(a, b))
    s = la + lb + lc
    i = ((la * a[0] + lb * b[0] + lc * c[0]) / s, (la * a[1] + lb * b[1] + lc * c[1]) / s)
    area = abs(_cross(_sub(b, a), _sub(c, a))) / 2
    return i, 2 * area / s


def Incenter(A, B, C, label=None, direction=None, color=None, hidden=False):
    return _pt(_indskreven(A.xy, B.xy, C.xy)[0], label, direction, color, hidden)


def Centroid(A, B, C, label=None, direction=None, color=None, hidden=False):
    return _pt(((A.x + B.x + C.x) / 3, (A.y + B.y + C.y) / 3), label, direction, color, hidden)


def Orthocenter(A, B, C, label=None, direction=None, color=None, hidden=False):
    o, _ = _omkreds(A.xy, B.xy, C.xy)
    return _pt((A.x + B.x + C.x - 2 * o[0], A.y + B.y + C.y - 2 * o[1]), label, direction, color, hidden)


def Rotate(P, center, degrees, label=None, direction=None, color=None, hidden=False):
    a = math.radians(degrees)
    v = _sub(P.xy, center.xy)
    return _pt(_add(center.xy, (v[0] * math.cos(a) - v[1] * math.sin(a), v[0] * math.sin(a) + v[1] * math.cos(a))),
               label, direction, color, hidden)


def Reflect(P, line, label=None, direction=None, color=None, hidden=False):
    a, b = _ends(line)
    d = _sub(b, a)
    t = _dot(_sub(P.xy, a), d) / _dot(d, d)
    f = _add(a, _mul(d, t))
    return _pt(_sub(_mul(f, 2), P.xy), label, direction, color, hidden)


def PointOn(obj, where, label=None, direction=None, color=None, hidden=False):
    """Et punkt på en cirkel (where = vinkel i grader fra centrum, 0 = mod højre) eller en linje (where = t: A + t·AB)."""
    if isinstance(obj, Circle):
        a = math.radians(where)
        return _pt((obj.center.x + obj.r * math.cos(a), obj.center.y + obj.r * math.sin(a)), label, direction, color, hidden)
    a, b = _ends(obj)
    return _pt(_add(a, _mul(_sub(b, a), where)), label, direction, color, hidden)


def Intersection(k1, k2, label=None, direction=None, color=None, hidden=False, i=0, near=None):
    """Skæringspunktet mellem to linjer/cirkler. Er der to, vælges det nærmest `near`, ellers nr. i (0 eller 1)."""
    ps = _skaer(k1, k2)
    assert ps, f'{k1} og {k2} skærer ikke hinanden'
    if near is not None:
        p = min(ps, key=lambda q: _len(_sub(q, near)))
    else:
        assert i < len(ps), f'der er kun {len(ps)} skæringspunkt(er)'
        p = ps[i]
    return _pt(p, label, direction, color, hidden)


def _skaer(k1, k2):
    if isinstance(k1, Circle) and not isinstance(k2, Circle):
        k1, k2 = k2, k1
    if isinstance(k1, _Straight) and isinstance(k2, _Straight):
        p, d1 = k1.A.xy, _sub(k1.B.xy, k1.A.xy)
        q, d2 = k2.A.xy, _sub(k2.B.xy, k2.A.xy)
        den = _cross(d1, d2)
        if abs(den) < 1e-12:
            return []
        t = _cross(_sub(q, p), d2) / den
        return [_add(p, _mul(d1, t))]
    if isinstance(k1, _Straight):
        c, r = k2.center.xy, k2.r
        p, d = k1.A.xy, _sub(k1.B.xy, k1.A.xy)
        f = _sub(p, c)
        A, B, C = _dot(d, d), 2 * _dot(f, d), _dot(f, f) - r * r
        D = B * B - 4 * A * C
        if D < -1e-9:
            return []
        D = max(D, 0)
        return [_add(p, _mul(d, (-B + s * math.sqrt(D)) / (2 * A))) for s in ((-1, 1) if D > 1e-12 else (1,))]
    a, ra, b, rb = k1.center.xy, k1.r, k2.center.xy, k2.r
    d = _len(_sub(b, a))
    if d < 1e-12 or d > ra + rb + 1e-9 or d < abs(ra - rb) - 1e-9:
        return []
    x = (d * d + ra * ra - rb * rb) / (2 * d)
    h = math.sqrt(max(ra * ra - x * x, 0))
    u = _mul(_sub(b, a), 1 / d)
    m = _add(a, _mul(u, x))
    n = (-u[1], u[0])
    return [_add(m, _mul(n, h)), _sub(m, _mul(n, h))] if h > 1e-9 else [m]


# ---------------------------------------------------------------- Streger og cirkler

class _Straight(_Obj):
    kind = 'seg'

    def __init__(self, A, B, color=None, dashed=False, hidden=False):
        super().__init__('l', color, dashed, hidden)
        assert isinstance(A, Dot) and isinstance(B, Dot), 'en linje går mellem to punkter'
        assert _len(_sub(A.xy, B.xy)) > 1e-12, 'linjens to punkter er ens'
        self.A, self.B = A, B

    def op(self):
        d = self._base(self.kind)
        d.update(a=self.A.id, b=self.B.id)
        return d

    def __repr__(self):
        return f'{type(self).__name__}({self.A!r}, {self.B!r})'


class Line(_Straight):
    """Linjestykket AB (som manims Line)."""
    kind = 'seg'


Segment = Line


class FullLine(_Straight):
    kind = 'line'


class Ray(_Straight):
    kind = 'ray'


def Parallel(line, P, color=None, dashed=False, hidden=False):
    """Den hele linje gennem P, parallel med linjen (et Line/FullLine/Ray, eller to punkter (A, B))."""
    a, b = _ends(line)
    d = _sub(b, a)
    return FullLine(P, Dot(*_add(P.xy, _mul(d, 1 / _len(d))), hidden=True), color=color, dashed=dashed, hidden=hidden)


def Perpendicular(line, P, color=None, dashed=False, hidden=False):
    """Den hele linje gennem P, vinkelret på linjen. Fodpunktet: Foot(P, linje)."""
    a, b = _ends(line)
    d = _sub(b, a)
    n = (-d[1] / _len(d), d[0] / _len(d))
    return FullLine(P, Dot(*_add(P.xy, n), hidden=True), color=color, dashed=dashed, hidden=hidden)


def PerpBisector(A, B, color=None, dashed=False, hidden=False):
    """Midtnormalen for AB (hel linje)."""
    m = _mul(_add(A.xy, B.xy), 0.5)
    d = _sub(B.xy, A.xy)
    n = (-d[1] / _len(d), d[0] / _len(d))
    return FullLine(Dot(*m, hidden=True), Dot(*_add(m, n), hidden=True), color=color, dashed=dashed, hidden=hidden)


def Bisector(A, V, B, color=None, dashed=False, hidden=False):
    """Halveringslinjen for vinklen AVB: halvlinjen fra V."""
    u, w = _sub(A.xy, V.xy), _sub(B.xy, V.xy)
    d = _add(_mul(u, 1 / _len(u)), _mul(w, 1 / _len(w)))
    assert _len(d) > 1e-9, 'vinklen er 180°'
    return Ray(V, Dot(*_add(V.xy, _mul(d, 1 / _len(d))), hidden=True), color=color, dashed=dashed, hidden=hidden)


def _roering(circle, P, i):
    c, r = circle.center.xy, circle.r
    v = _sub(P.xy, c)
    d = _len(v)
    if abs(d - r) < 1e-7 * max(r, 1):
        return None  # P ligger på cirklen
    assert d > r, 'punktet ligger inden i cirklen: ingen tangent'
    a = math.atan2(v[1], v[0]) + (1 if i == 0 else -1) * math.acos(r / d)
    return (c[0] + r * math.cos(a), c[1] + r * math.sin(a))


def TouchPoint(circle, P, i=0, label=None, direction=None, color=None, hidden=False):
    """Røringspunktet for tangent nr. i (0 eller 1) fra P til cirklen (som TouchPoint på tegnebrættet)."""
    t = _roering(circle, P, i)
    return _pt(t if t else P.xy, label, direction, color, hidden)


def Tangent(circle, P, i=0, color=None, dashed=False, hidden=False):
    """Tangenten i P (P på cirklen) eller tangent nr. i fra P (P uden for) – en hel linje."""
    t = _roering(circle, P, i)
    if t is None:
        v = _sub(P.xy, circle.center.xy)
        t = _add(P.xy, (-v[1] / _len(v), v[0] / _len(v)))
    return FullLine(P, Dot(*t, hidden=True), color=color, dashed=dashed, hidden=hidden)


def RadicalAxis(k1, k2, color=None, dashed=False, hidden=False):
    """Radikalaksen (potenslinjen) for to cirkler med forskelligt centrum."""
    c1, c2 = k1.center.xy, k2.center.xy
    u = _sub(c2, c1)
    D = _len(u)
    assert D > 1e-9, 'cirklerne har samme centrum'
    e = _mul(u, 1 / D)
    p = _add(c1, _mul(e, (D * D + k1.r ** 2 - k2.r ** 2) / (2 * D)))
    return FullLine(Dot(*p, hidden=True), Dot(*_add(p, (-e[1], e[0])), hidden=True), color=color, dashed=dashed, hidden=hidden)


def Homothety(Z, k, obj, label=None, direction=None, color=None, dashed=False, hidden=False):
    """Billedet af obj (punkt, cirkel, streg eller polygon) ved homotetien med centrum Z og faktor k."""
    f = lambda p: _add(Z.xy, _mul(_sub(p, Z.xy), k))
    if isinstance(obj, Dot):
        return _pt(f(obj.xy), label, direction, color, hidden)
    if isinstance(obj, Circle):
        return Circle(Dot(*f(obj.center.xy), hidden=True), radius=abs(k) * obj.r, color=color, dashed=dashed, hidden=hidden)
    if isinstance(obj, _Straight):
        return type(obj)(Dot(*f(obj.A.xy), hidden=True), Dot(*f(obj.B.xy), hidden=True), color=color, dashed=dashed, hidden=hidden)
    if isinstance(obj, Polygon):
        return Polygon(*[Dot(*f(p.xy), hidden=True) for p in obj.pts], color=color, dashed=dashed, hidden=hidden, fill=obj.fill)
    raise TypeError(f'kan ikke lave homoteti af {obj!r}')


class Polygon(_Obj):
    def __init__(self, *pts, color=None, dashed=False, hidden=False, fill=False):
        super().__init__('g', color, dashed, hidden)
        assert len(pts) >= 3, 'en polygon har mindst tre hjørner'
        self.pts, self.fill = pts, fill

    def op(self):
        d = self._base('poly')
        d['pts'] = [p.id for p in self.pts]
        if self.fill:
            d['fyld'] = True
        return d


class Circle(_Obj):
    def __init__(self, center, through=None, radius=None, color=None, dashed=False, hidden=False):
        super().__init__('c', color, dashed, hidden)
        assert (through is None) != (radius is None), 'Circle(centrum, through=P) eller Circle(centrum, radius=r)'
        self.center = center
        self.r = _len(_sub(through.xy, center.xy)) if through is not None else float(radius)
        assert self.r > 0

    def op(self):
        d = self._base('circ')
        d.update(c=self.center.id, r=round(self.r, 6))
        return d

    def __repr__(self):
        return f'Circle({self.center!r}, r={self.r:.3f})'


def Circumcircle(A, B, C, color=None, dashed=False, hidden=False):
    o, r = _omkreds(A.xy, B.xy, C.xy)
    return Circle(Dot(o[0], o[1], hidden=True), radius=r, color=color, dashed=dashed, hidden=hidden)


def Incircle(A, B, C, color=None, dashed=False, hidden=False):
    i, r = _indskreven(A.xy, B.xy, C.xy)
    return Circle(Dot(i[0], i[1], hidden=True), radius=r, color=color, dashed=dashed, hidden=hidden)


# ---------------------------------------------------------------- Vinkler

class Angle(_Obj):
    """Vinklen ved V mellem strålerne VA og VB (den under 180°)."""

    def __init__(self, A, V, B, label=None, marks=1, color=None, hidden=False):
        super().__init__('v', color, False, hidden)
        a1 = math.atan2(A.y - V.y, A.x - V.x)
        a2 = math.atan2(B.y - V.y, B.x - V.x)
        w = (a2 - a1) % (2 * math.pi)
        assert 1e-6 < w and abs(w - math.pi) > 1e-6, 'vinklen er 0° eller 180°'
        if w > math.pi:
            a1, w = a2, 2 * math.pi - w
        self.V, self.a1, self.a2 = V, a1 % (2 * math.pi), a1 % (2 * math.pi) + w
        self.label, self.marks = label, marks
        assert marks in (1, 2, 3)

    @property
    def degrees(self):
        return math.degrees(self.a2 - self.a1)

    def op(self):
        d = self._base('ang')
        d.update(v=self.V.id, a1=round(self.a1, 6), a2=round(self.a2, 6))
        if self.marks != 1:
            d['buer'] = self.marks
        if self.label:
            d['navn'] = _tekst(self.label)
        return d


def RightAngle(A, V, B, color=None, hidden=False):
    a = Angle(A, V, B, color=color, hidden=hidden)
    assert abs(a.degrees - 90) < 0.5, f'vinklen er {a.degrees:.2f}°, ikke 90°'
    return a


# ---------------------------------------------------------------- Tekst

_GRAESK = {'alpha': 'α', 'beta': 'β', 'gamma': 'γ', 'delta': 'δ', 'epsilon': 'ε', 'theta': 'θ', 'phi': 'φ', 'varphi': 'φ',
           'omega': 'ω', 'pi': 'π', 'mu': 'μ', 'lambda': 'λ', 'sigma': 'σ', 'circ': '°', 'cdot': '·', 'angle': '∠'}


def _tekst(s):
    """r"50^\\circ" → "50°", r"\\alpha" → "α"; A_1 beholdes (siden sænker 1-tallet)."""
    s = str(s).replace('^\\circ', '°').replace('^{\\circ}', '°').replace('$', '')
    for k, v in _GRAESK.items():
        s = s.replace('\\' + k, v)
    return s.replace('{', '').replace('}', '') if '_' not in s else s


# ---------------------------------------------------------------- Ud

def _synlige():
    return [o for o in _objs if not o.hidden]


def scene():
    """Figuren som dict (det, siden læser). Punkter, der kun er hjælpepunkter, tages kun med, hvis noget bruger dem."""
    vis = _synlige()
    brugt = set()
    for o in vis:
        if isinstance(o, _Straight):
            brugt |= {o.A.id, o.B.id}
        elif isinstance(o, Circle):
            brugt.add(o.center.id)
        elif isinstance(o, Polygon):
            brugt |= {p.id for p in o.pts}
        elif isinstance(o, Angle):
            brugt.add(o.V.id)
    ops = []
    for o in _objs:
        if isinstance(o, Dot):
            if not o.hidden or o.id in brugt:
                ops.append(o.op())
        elif not o.hidden:
            ops.append(o.op())
    # View: alt det synlige (punkter, cirkler, stregernes endepunkter) plus en margen, eller config(view=(x0, y0, x1, y1)).
    xs, ys = [], []
    for o in vis:
        if isinstance(o, Dot):
            xs.append(o.x), ys.append(o.y)
        elif isinstance(o, Circle):
            xs += [o.center.x - o.r, o.center.x + o.r]
            ys += [o.center.y - o.r, o.center.y + o.r]
        elif isinstance(o, (_Straight, Polygon)):
            for p in ([o.A, o.B] if isinstance(o, _Straight) else o.pts):
                xs.append(p.x), ys.append(p.y)
    assert xs, 'figuren er tom'
    m = _cfg['margin'] * max(max(xs) - min(xs), max(ys) - min(ys), 1) / 5
    view = list(_cfg['view']) if _cfg.get('view') else [min(xs) - m, min(ys) - m, max(xs) + m, max(ys) + m]
    out = {'v': 1, 'view': [round(v, 4) for v in view], 'ops': ops}
    if _cfg['measures']:
        out['maal'] = 'knap' if _cfg['measures'] == 'button' else True
    if _cfg['grid']:
        out['gitter'] = True
    return out


def load(path):
    """Kør en figurfil og returnér figuren (dict). Nulstiller først, så flere figurer kan læses efter hinanden."""
    _objs.clear()
    _n[0] = 0
    _cfg.update(measures=False, grid=False, margin=0.6, view=None)
    sys.modules.setdefault('mgeo', sys.modules[__name__])
    src = Path(path).read_text(encoding='utf-8')
    exec(compile(src, str(path), 'exec'), {'__name__': '__mgeo_fig__', '__file__': str(path)})
    return scene()


def _navneretning(sc, o):
    """Som navneRetning i web/src/geo/kernel.ts: retningen længst fra stregerne gennem punktet, lidt væk fra midten."""
    pts = {p['id']: (p['x'], p['y']) for p in sc['ops'] if p['t'] == 'pt'}
    v = (o['x'], o['y'])
    stykker = []
    for q in sc['ops']:
        if q['t'] in ('seg', 'line', 'ray'):
            stykker.append((q['t'], pts[q['a']], pts[q['b']]))
        elif q['t'] == 'poly':
            ps = [pts[i] for i in q['pts']]
            stykker += [('seg', ps[i], ps[(i + 1) % len(ps)]) for i in range(len(ps))]
    tol = 1e-5 * math.hypot(sc['view'][2] - sc['view'][0], sc['view'][3] - sc['view'][1])
    optaget = []
    for kind, a, b in stykker:
        d = _sub(b, a)
        L = _len(d)
        t = _dot(_sub(v, a), d) / (L * L)
        if _len(_sub(_add(a, _mul(d, t)), v)) > tol:
            continue
        e = tol / L
        if kind == 'seg' and not -e <= t <= 1 + e or kind == 'ray' and t < -e:
            continue
        f = math.atan2(d[1], d[0])
        if kind != 'seg' or t < 1 - e:
            optaget.append(f)
        if kind == 'line' or t > e:
            optaget.append(f + math.pi)
    for q in sc['ops']:
        if q['t'] == 'circ':
            w = _sub(v, pts[q['c']])
            if abs(_len(w) - q['r']) < tol:
                a = math.atan2(w[1], w[0])
                optaget += [a + math.pi / 2, a - math.pi / 2, a + math.pi]
    x0, y0, x1, y1 = sc['view']
    ud = math.atan2(v[1] - (y0 + y1) / 2, v[0] - (x0 + x1) / 2)
    afst = lambda a, b: abs((a - b + math.pi) % (2 * math.pi) - math.pi)
    return max((i / 32 * 2 * math.pi for i in range(32)),
               key=lambda a: min(min((afst(a, b) for b in optaget), default=math.pi), 2.2) + 0.2 * math.cos(a - ud))


def to_manim(sc, scale=1.0):
    """Figuren som manim-objekter (VGroup) i sidens mørke farver, til videoer. Kræver manim."""
    import manim as M
    farve = {'ink': '#c0caf5', 'blaa': '#7aa2f7', 'roed': '#f7768e', 'gul': '#e0af68', 'groen': '#9ece6a',
             'lilla': '#bb9af7', 'orange': '#ff9e64', 'graa': '#737aa2'}
    pos = {o['id']: (o['x'] * scale, o['y'] * scale, 0) for o in sc['ops'] if o['t'] == 'pt'}
    vx = (sc['view'][0] + sc['view'][2]) / 2 * scale
    vy = (sc['view'][1] + sc['view'][3]) / 2 * scale
    pos = {k: (x - vx, y - vy, 0) for k, (x, y, _) in pos.items()}
    g = M.VGroup()
    for o in sc['ops']:
        c = farve[o.get('farve', 'ink')]
        if o['t'] in ('seg', 'line', 'ray'):
            a, b = M.np.array(pos[o['a']]), M.np.array(pos[o['b']])
            if o['t'] != 'seg':
                d = (b - a) / M.np.linalg.norm(b - a) * 30
                a, b = (a - d if o['t'] == 'line' else a), b + d
            m = (M.DashedLine if o.get('stiplet') else M.Line)(a, b, color=c, stroke_width=3)
        elif o['t'] == 'circ':
            m = M.Circle(radius=o['r'] * scale, color=c, stroke_width=3).move_to(pos[o['c']])
            if o.get('stiplet'):
                m = M.DashedVMobject(m)
        elif o['t'] == 'poly':
            m = M.Polygon(*[pos[p] for p in o['pts']], color=c, stroke_width=3)
            if o.get('fyld'):
                m.set_fill(c, opacity=0.1)
        elif o['t'] == 'ang':
            v = M.np.array(pos[o['v']])
            c = farve[o.get('farve', 'gul')]
            if abs(math.degrees(o['a2'] - o['a1']) - 90) < 0.5 and o.get('buer', 1) == 1:
                u, w = M.np.array([math.cos(o['a1']), math.sin(o['a1']), 0]), M.np.array([math.cos(o['a2']), math.sin(o['a2']), 0])
                m = M.VMobject(color=c, stroke_width=2.5).set_points_as_corners([v + 0.25 * u, v + 0.25 * (u + w), v + 0.25 * w])
            else:
                m = M.VGroup(*[M.Arc(radius=0.4 + 0.08 * i, start_angle=o['a1'], angle=o['a2'] - o['a1'], arc_center=v,
                                     color=c, stroke_width=2.5) for i in range(o.get('buer', 1))])
            if o.get('navn'):
                mid = (o['a1'] + o['a2']) / 2
                m.add(M.Text(o['navn'], font_size=26, color=c).move_to(v + 0.75 * M.np.array([math.cos(mid), math.sin(mid), 0])))
        elif o['t'] == 'pt':
            if o.get('skjult'):
                continue
            m = M.VGroup(M.Dot(pos[o['id']], radius=0.06, color=c))
            if o.get('navn'):
                RET = {'R': 0, 'UR': 45, 'U': 90, 'UL': 135, 'L': 180, 'DL': 225, 'D': 270, 'DR': 315}
                a = math.radians(RET[o['ret']]) if o.get('ret') else _navneretning(sc, o)
                m.add(M.MathTex(o['navn'], color=c, font_size=36).move_to(
                    M.np.array(pos[o['id']]) + 0.3 * M.np.array([math.cos(a), math.sin(a), 0])))
        else:
            continue
        g.add(m)
    return g


def main(argv):
    if len(argv) < 2:
        sys.exit('brug: mgeo.py figur.py [--check]')
    sc = load(argv[1])
    if '--check' in argv:
        pts = [f"{o.get('navn', o['id'])}=({o['x']:g}, {o['y']:g})" for o in sc['ops'] if o['t'] == 'pt' and not o.get('skjult')]
        angs = [f"{o.get('navn') or '?'}: {math.degrees(o['a2'] - o['a1']):.2f}°" for o in sc['ops'] if o['t'] == 'ang']
        print(f"{Path(argv[1]).name}: {len(sc['ops'])} objekter, view {sc['view']}")
        print('  punkter:', ', '.join(pts))
        if angs:
            print('  vinkler:', ', '.join(angs))
        return
    print(json.dumps(sc, separators=(',', ':'), ensure_ascii=False))


if __name__ == '__main__':
    main(sys.argv)
