# Parallelle linjer
from mgeo import *
config(view=(-4.5, -3.2, 4.5, 3.2))
FullLine(Dot(-4, -1, hidden=True), Dot(4, -1, hidden=True))
FullLine(Dot(-4, 1.4, hidden=True), Dot(4, 1.4, hidden=True))
FullLine(Dot(-2.2, -3, hidden=True), Rotate(Dot(1.8, -3, hidden=True), Dot(-2.2, -3, hidden=True), 60), color="blaa")
