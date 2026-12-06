# Thales
from mgeo import *
O = Dot(0, 0, "O")
k = Circle(O, radius=3)
A, B = PointOn(k, 180, "A"), PointOn(k, 0, "B")
C = PointOn(k, 62, "C")
Polygon(A, B, C)
RightAngle(A, C, B, color="roed")
