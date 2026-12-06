# Periferivinkler
from mgeo import *
O = Dot(0, 0, "O")
k = Circle(O, radius=3)
A, B = PointOn(k, 215, "A"), PointOn(k, 325, "B")
C, D = PointOn(k, 120, "C"), PointOn(k, 60, "D")
Line(A, B)
Line(A, C); Line(C, B)
Line(A, D); Line(D, B)
Angle(A, C, B, color="gul")
Angle(A, D, B, color="gul")
