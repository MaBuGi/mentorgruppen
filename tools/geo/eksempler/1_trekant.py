# Omskreven cirkel
from mgeo import *
A, B, C = Dot(-3, -1.5, "A"), Dot(3.2, -1.5, "B"), Dot(-0.8, 2.6, "C")
Polygon(A, B, C)
O = Circumcenter(A, B, C, "O")
Circle(O, through=A, color="blaa")
for P, Q in ((A, B), (B, C), (C, A)):
    Line(O, Midpoint(P, Q), dashed=True, color="graa")
