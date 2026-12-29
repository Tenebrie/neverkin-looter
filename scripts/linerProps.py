"""The props of the Long Waltz, a sunken ocean liner, see docs/longWaltz.md: its lamps, its furniture and where that has
slid to, luggage, and what grows in. Built with the shapes of `slackwaterKit.py`, by `npm run models:liner`.

The ship leans to the west, which is -x. So what fell lies on that side, and has left scratches in the parquet to its east.
Nothing but the lamps of the passages shines in their colours: their glass is a neutral white, and the game gives it its colour.
"""

import math

import bmesh
from mathutils import Vector

from harbourWalls import boss, polygon
from linerWalls import (
    BRASS, BURGUNDY, CLEAN, DARK_WOOD, KELP, METAL, PILASTER, SEA, WOOD, add_bolts, add_fish, add_holed, add_kelp, add_ring,
    add_sea, new_piece, oval,
)
from slackwaterConduit import Nest
from slackwaterInnsmouth import lathe
from slackwaterKit import box, cylinder, line, ring, sag
from wetfieldWalls import split

GLASS = 0xFFF2DC
VELVET = BURGUNDY
CHINA = (0.72, 0.68, 0.60)
LEATHER = ((0.46, 0.20, 0.21), (0.40, 0.29, 0.25), (0.24, 0.34, 0.36), (0.52, 0.40, 0.27), (0.35, 0.22, 0.29))
SCRATCH = (0.60, 0.50, 0.42)
# Luggage that is seen in front of burgundy, and a rope that is seen in front of parquet.
PALE = (0.76, 0.69, 0.57)
ROPE = (0.72, 0.13, 0.17)
FLAT = 0.012


def flat(points, y=FLAT):
    """One face on the floor, from (x, z) points in any order around it."""
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(points, [*points[1:], points[0]]))
    around = points if area < 0 else points[::-1]
    return polygon([(x, y, z) for x, z in around])


# The lamps.


def add_lantern(piece, y, radius, tall, sides, color=GLASS):
    """The lantern of a ship: glass between brass bars, under a cap that shines through from above."""
    piece.add(cylinder(radius * 0.55, radius * 1.1, 0.07, sides, chamfer=0), BRASS[2], at=(0, y, 0), vary=0, info=METAL)
    piece.add(lathe(((radius * 0.8, y + 0.04), (radius, y + tall * 0.45), (radius * 0.82, y + tall)), sides), color, glow=1.5)
    piece.add(lathe(((radius * 0.84, y + tall), (radius * 0.3, y + tall + 0.13)), sides), 0xFFF8EC, glow=1.9)
    for i in range(sides // 2):
        a = math.tau * (i * 2) / sides
        out = Vector((math.cos(a), 0, math.sin(a)))
        points = [out * r * radius + Vector((0, h, 0)) for r, h in ((0.84, y + 0.03), (1.05, y + tall * 0.45), (0.88, y + tall), (0.32, y + tall + 0.14))]
        piece.add(line(points, 0.016, 3), BRASS[1], vary=0, info=METAL)
    piece.add(cylinder(radius * 0.42, radius * 0.2, 0.06, sides, chamfer=0), BRASS[1], at=(0, y + tall + 0.15, 0), vary=0, info=METAL)
    piece.add(ring(0.055, 0.014, 7, 3), BRASS[1], at=(0, y + tall + 0.24, 0), turn=(0.5, math.pi / 2, 0), info=METAL)


def build_lantern_way():
    """This way: a tall brass post, turned like the leg of a piano, with a lantern of eight sides."""
    piece = new_piece("lanternWay")
    piece.add(lathe(((0.24, 0), (0.24, 0.06), (0.15, 0.12), (0.075, 0.2), (0.11, 0.34), (0.06, 0.48), (0.05, 1.1), (0.085, 1.18), (0.05, 1.26), (0.05, 1.36)), 8), BRASS[0], vary=0, info=METAL)
    add_lantern(piece, 1.36, 0.19, 0.38, 8)
    piece.mark("light", (0, 1.65, 0))
    return piece


def build_lantern_side():
    """There is something in here: a low bollard with a round globe under a cage, for whoever doesn't see the colours."""
    piece = new_piece("lanternSide")
    piece.add(lathe(((0.27, 0), (0.27, 0.07), (0.17, 0.13), (0.15, 0.52), (0.22, 0.6), (0.22, 0.68)), 6), BRASS[2], vary=0, info=METAL)
    piece.add(lathe(((0.14, 0.68), (0.23, 0.82), (0.23, 0.96), (0.12, 1.1)), 8), GLASS, glow=1.6)
    for turn in (0, math.pi / 2):
        nest = Nest(piece, (0, 0.89, 0), (turn, math.pi / 2, 0))
        nest.add(ring(0.25, 0.016, 10, 3), BRASS[1], vary=0, info=METAL)
    piece.mark("light", (0, 1.25, 0))
    return piece


# Furniture. Each piece stands on the floor around its own middle, facing +z.


def add_chair(piece, at, turn=(0, 0, 0), tone=0):
    """A dining chair: burgundy velvet between gilded wood, with a pointed back."""
    nest = Nest(piece, at, turn)
    gold, cloth = BRASS[tone % 4], VELVET[tone % 4]
    for x in (-0.23, 0.23):
        nest.add(line([(x * 1.05, 0, 0.23), (x, 0.42, 0.21)], 0.03, 4), gold, vary=0.05, info=METAL)
        nest.add(line([(x * 1.05, 0, -0.27), (x, 0.42, -0.21), (x * 0.95, 0.95, -0.28), (x * 0.6, 1.1, -0.3)], 0.034, 4), gold, vary=0.05, info=METAL)
    nest.add(box(0.54, 0.06, 0.5, chamfer=0), gold, at=(0, 0.42, 0), vary=0.05, info=METAL)
    nest.add(box(0.48, 0.09, 0.45), cloth, at=(0, 0.485, 0.0), vary=0.04)
    back = [(-0.19, 0.56), (0.19, 0.56), (0.21, 0.92), (0.0, 1.13), (-0.21, 0.92)]
    for z, order in ((-0.215, 1), (-0.285, -1)):
        face = [(x, y, z - (y - 0.56) * 0.12) for x, y in back][::order]
        nest.add(polygon(face), cloth if order > 0 else VELVET[2], vary=0.03)
    crest = [(-0.21, 0.94, -0.29), (-0.12, 1.08, -0.3), (0, 1.2, -0.31), (0.12, 1.08, -0.3), (0.21, 0.94, -0.29)]
    nest.add(line(crest, 0.035, 4), gold, vary=0.05, info=METAL)


def add_top(nest, rx, rz, y, sides, cuts, thick=0.06, tone=0):
    """A round table top: burgundy leather in large shards, in a gilded rim."""
    outer = oval(0, 0, rx, rz, sides, 0.5)
    inner = [(x * (1 - 0.1 / rx), z * (1 - 0.1 / rz)) for x, z in outer]
    bm = bmesh.new()
    loops = [[bm.verts.new((x, h, z)) for x, z in points] for points, h in ((inner, y), (outer, y), (outer, y - thick), (inner, y - thick))]
    for a, b in zip(loops, loops[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((a[i], a[j], b[j], b[i]))
    nest.add(bm, BRASS[tone % 4], vary=0.03, info=METAL)
    nest.add(flat(inner, y - thick), DARK_WOOD[1], turn=(0, math.pi, 0), at=(0, 2 * (y - thick), 0), vary=0.03)
    shapes = [inner]
    for x0, y0, x1, y1 in cuts:
        shapes = [part for shape in shapes for part in split(shape, (x0 * rx, y0 * rz), (x1 * rx, y1 * rz))]
    for i, shape in enumerate(shapes):
        nest.add(flat(shape, y + 0.004), VELVET[(i + tone) % 4], vary=0.02)


def add_round_table(piece, at, turn=(0, 0, 0), radius=0.85, tone=0, nest=None):
    nest = nest or Nest(piece, at, turn)
    nest.add(lathe(((0.34, 0), (0.3, 0.07), (0.09, 0.16), (0.07, 0.35), (0.13, 0.48), (0.07, 0.6), (0.2, 0.71)), 8), PILASTER[1], vary=0.04)
    add_top(nest, radius, radius, 0.77, 12, ((-1, -0.4, 1, 0.2), (0.3, -1, -0.2, 1)), tone=tone)
    return nest


def drop(at, turn, corners):
    """Where something has to be so that the lowest of its corners is as high as `at` says, once it is turned."""
    lowest = min((Nest.rotate(turn) @ Vector(corner)).y for corner in corners)
    return (at[0], at[1] - lowest, at[2])


CHAIR_CORNERS = ((-0.24, 0, 0.25), (0.24, 0, 0.25), (-0.24, 0, -0.29), (0.24, 0, -0.29), (-0.24, 0.95, -0.31), (0.24, 0.95, -0.31), (0, 1.22, -0.33), (-0.27, 0.5, 0.25), (0.27, 0.5, 0.25))


def drop_chair(piece, at, turn, tone):
    add_chair(piece, drop(at, turn, CHAIR_CORNERS), turn, tone)


def drop_table(piece, at, turn, radius, tone):
    rims = [(math.cos(a) * size, y, math.sin(a) * size) for a in (math.tau * i / 12 for i in range(12)) for size, y in ((0.34, 0), (radius, 0.77), (radius, 0.71))]
    return add_round_table(piece, drop(at, turn, rims), turn, radius, tone)


def add_plate(nest, x, y, z, size=0.13):
    nest.add(cylinder(size * 0.6, size, 0.025, 8, chamfer=0), CHINA, at=(x, y + 0.013, z), vary=0.03)


def add_glass(nest, x, y, z):
    nest.add(lathe(((0.035, 0), (0.01, 0.02), (0.01, 0.09), (0.04, 0.13), (0.035, 0.2)), 5), (0.52, 0.66, 0.62), at=(x, y, z), vary=0.04)


def add_candelabra(nest, x, y, z):
    """Nobody has lit it, as only lamps shine here."""
    nest.add(lathe(((0.09, 0), (0.03, 0.05), (0.02, 0.3)), 6), BRASS[1], at=(x, y, z), vary=0, info=METAL)
    for side in (-1, 0, 1):
        foot = (x + side * 0.13, y + 0.3 + (0.05 if side == 0 else 0), z)
        if side:
            nest.add(line([(x, y + 0.2, z), (x + side * 0.1, y + 0.2, z), foot], 0.014, 3), BRASS[1], vary=0, info=METAL)
        nest.add(cylinder(0.022, 0.018, 0.13, 5, chamfer=0), CHINA, at=(foot[0], foot[1] + 0.065, z), vary=0)


def add_scratches(piece, spots):
    """Where something slid from: long scratches to the east, each (x, z, how long, how wide)."""
    for x, z, long, wide in spots:
        rng = piece.random
        drift = rng.uniform(-0.12, 0.12)
        points = [(x, z - wide), (x + long * 0.6, z + drift * 0.4 - wide * 0.7), (x + long, z + drift), (x + long * 0.6, z + drift * 0.4 + wide * 0.7), (x, z + wide)]
        piece.add(flat(points, 0.008), SCRATCH, vary=0.15, info=CLEAN)


def build_long_table():
    """4 m of a table for forty, set end to end from north to south. All chairs still wait on the upper side, and two have gone
    downhill."""
    piece = new_piece("longTable")
    half, top = 0.82, 0.8
    # Its top runs on into the next one.
    frame = [(-half, top - 0.09), (half, top - 0.09), (half, top), (-half, top)]
    bm = bmesh.new()
    rows = [[bm.verts.new((x, y, z)) for x, y in frame] for z in (-2, 2)]
    for i in (0, 1, 3):
        j = (i + 1) % 4
        bm.faces.new((rows[0][i], rows[0][j], rows[1][j], rows[1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    piece.add(bm, WOOD[1], vary=0)
    for side in (-1, 1):
        piece.add(flat([(side * half, -2), (side * (half - 0.13), -2), (side * (half - 0.13), 2), (side * half, 2)], top + 0.002), BRASS[0], vary=0, info=METAL)
    inner = half - 0.13
    shapes = [[(-inner, -2), (inner, -2), (inner, 2), (-inner, 2)]]
    for start, end in (((-1, -1.3), (1, -0.5)), ((-1, 0.9), (1, 0.1)), ((-0.5, -2), (0.4, 2)), ((-1, 1.5), (1, 1.9))):
        shapes = [part for shape in shapes for part in split(shape, start, end)]
    for i, shape in enumerate(shapes):
        piece.add(flat(shape, top + 0.004), VELVET[(i * 3) % 4], vary=0.03)
    for z in (-1.1, 1.1):
        piece.add(lathe(((0.36, 0), (0.32, 0.07), (0.12, 0.16), (0.09, 0.36), (0.16, 0.5), (0.1, 0.62), (0.24, 0.72)), 8), PILASTER[1], at=(0, 0, z), vary=0.03)
    y = top + 0.004
    for i, z in enumerate((-1.35, -0.05, 1.25)):
        add_chair(piece, (1.2, 0, z), (-math.pi / 2 + piece.jitter(0.12), 0, 0), i)
        for side in (-1, 1):
            add_plate(piece, side * 0.42, y, z)
            add_glass(piece, side * 0.27, y, z + 0.22)
    add_candelabra(piece, 0.02, y, 0.55)
    add_chair(piece, (-1.22, 0, -1.3), (math.pi / 2 + 0.1, 0, 0), 1)
    # One has fallen over, away from the table.
    drop_chair(piece, (-1.05, 0, 1.0), (math.pi / 2 - 0.5, -math.pi / 2 + 0.05, 0), 3)
    return piece


def add_heap(piece, tables, chairs):
    """Each with where it is, how high its lowest point lies, and how it is turned."""
    for i, (at, turn, radius) in enumerate(tables):
        drop_table(piece, at, turn, radius, i + 1)
    for i, (at, turn) in enumerate(chairs):
        drop_chair(piece, at, turn, i)


def build_table_heap():
    """4 m of everything that wasn't bolted down, against the lower side of the room."""
    piece = new_piece("tableHeap")
    add_heap(piece, (
        ((-0.95, 0, -0.95), (0.3, 0.12, 1.15), 0.95), ((-0.9, 0.35, 0.6), (0.9, 0.8, 0.45), 0.9), ((0.85, 0, -1.05), (-0.4, -1.1, 0.3), 0.8),
        ((0.75, 0, 0.75), (2.4, 0.3, -1.25), 0.85),
    ), (
        ((-1.35, 0, 1.5), (0.6, 1.5, 0.2)), ((-0.1, 0.6, -0.4), (2.2, -0.6, 0.5)), ((-1.3, 0.85, -0.2), (-0.8, 0.5, -0.9)),
        ((0.0, 0, 1.6), (1.9, -1.5, 0.0)), ((1.6, 0, -0.1), (0.4, 1.55, 0.3)), ((0.0, 0, -1.65), (2.7, 1.2, 0.4)),
        ((0.35, 0.75, 0.6), (3.6, 0.9, 0.7)), ((-1.65, 0, 0.45), (1.2, -1.3, 0.3)), ((1.6, 0, 1.6), (-2.2, 1.4, 0.5)),
    ))
    add_scratches(piece, ((1.9, -1.5, 1.7, 0.035), (1.7, -1.2, 2.3, 0.045), (1.75, -0.35, 1.5, 0.03), (1.9, 0.3, 2.6, 0.05), (1.85, 0.62, 1.9, 0.03), (1.8, 1.45, 1.3, 0.04)))
    return piece


def build_table_heap_laid():
    """The same with one table in it that is still laid, and nothing on it has slipped. Once in a room."""
    piece = new_piece("tableHeapLaid")
    add_heap(piece, (((-0.95, 0, -0.95), (0.3, 0.12, 1.15), 0.95), ((-0.95, 0.3, 0.6), (0.9, 0.9, 0.5), 0.85), ((0.9, 0, -1.2), (-0.4, -1.1, 0.3), 0.75)), (
        ((-1.35, 0, 1.5), (0.6, 1.5, 0.2)), ((-0.3, 0.5, -0.5), (2.2, -0.6, 0.5)), ((-1.3, 0.92, -0.2), (-0.8, 0.5, -0.9)),
        ((-0.2, 0, 1.65), (1.9, -1.5, 0.0)), ((0.0, 0, -1.65), (2.7, 1.2, 0.4)), ((-1.65, 0, 0.45), (1.2, -1.3, 0.3)),
    ))
    laid = add_round_table(piece, (0.68, 0, 0.6), (0.2, 0, 0), 0.98, 0)
    for a in (0.4, 2.5, 4.6):
        add_plate(laid, math.cos(a) * 0.6, 0.775, math.sin(a) * 0.6, 0.15)
        add_glass(laid, math.cos(a + 0.45) * 0.55, 0.775, math.sin(a + 0.45) * 0.55)
    add_candelabra(laid, 0, 0.775, 0)
    add_chair(piece, (1.62, 0, 1.45), (-2.3, 0, 0), 1)
    add_scratches(piece, ((1.7, -1.5, 1.7, 0.035), (1.75, -1.1, 2.3, 0.045), (1.6, -0.5, 1.5, 0.03)))
    return piece


def build_fallen_chairs():
    """The same for a corner: a small table on its side, and two chairs that came along."""
    piece = new_piece("fallenChairs")
    drop_table(piece, (-0.15, 0, -0.15), (0.5, 0.35, 1.2), 0.62, 1)
    drop_chair(piece, (0.5, 0, 0.4), (0.9, -math.pi / 2, 0.1), 2)
    drop_chair(piece, (-0.6, 0, 0.5), (-0.5, 1.45, 0.25), 0)
    add_scratches(piece, ((0.5, 0.1, 1.5, 0.035), (0.6, -0.25, 1.1, 0.03), (0.8, 0.5, 1.2, 0.03)))
    return piece


def build_lost_chair():
    """One chair, which nobody has moved."""
    piece = new_piece("lostChair")
    add_chair(piece, (0, 0, 0))
    return piece


def build_velvet_sofa():
    """A sofa for the walls of the promenade, for two who never sat close enough."""
    piece = new_piece("velvetSofa")
    for x in (-0.95, 0.95):
        for z in (-0.3, 0.32):
            piece.add(lathe(((0.03, 0), (0.055, 0.1), (0.04, 0.2)), 5), BRASS[1], at=(x, 0, z), info=METAL)
    piece.add(box(2.1, 0.1, 0.78), BRASS[0], at=(0, 0.23, 0), vary=0, info=METAL)
    for i, x in enumerate((-0.68, 0.0, 0.68)):
        piece.add(box(0.66, 0.18, 0.7), VELVET[(1, 3, 0)[i]], at=(x, 0.36, 0.02), vary=0.03)
    back = [(-1.04, 0.42), (1.04, 0.42), (1.04, 0.78), (0.6, 0.86), (0.3, 1.04), (-0.3, 1.04), (-0.6, 0.86), (-1.04, 0.78)]
    shapes = [back]
    for start, end in (((-0.7, 0.4), (-0.2, 1.1)), ((0.2, 0.4), (0.75, 1.1))):
        shapes = [part for shape in shapes for part in split(shape, start, end)]
    for i, shape in enumerate(shapes):
        piece.add(polygon([(x, y, -0.24 - (y - 0.42) * 0.12) for x, y in shape]), VELVET[(i + 1) % 4], vary=0.02)
    piece.add(polygon([(x, y, -0.36 - (y - 0.42) * 0.12) for x, y in back][::-1]), VELVET[2], vary=0)
    crest = [(x, y + 0.02, -0.3 - (y - 0.42) * 0.12) for x, y in (back[2], back[3], back[4], back[5], back[6], back[7])]
    piece.add(line([(1.06, 0.4, -0.3), *crest, (-1.06, 0.4, -0.3)], 0.05, 5), BRASS[1], vary=0.04, info=METAL)
    for side in (-1, 1):
        piece.add(box(0.13, 0.26, 0.68), VELVET[2 if side < 0 else 0], at=(side * 0.98, 0.52, 0.0), vary=0.02)
        piece.add(line([(side * 0.98, 0.67, -0.32), (side * 0.98, 0.68, 0.3), (side * 0.98, 0.52, 0.4)], 0.045, 5), BRASS[3], vary=0.04, info=METAL)
    return piece


# Luggage.


def add_case(piece, at, size, turn=0.0, tone=0, straps=2, tilt=0.0, color=None):
    """A suitcase or a trunk with brass corners and leather straps, standing on what `at` says. `color` instead of a tone."""
    wide, tall, deep = size
    nest = Nest(piece, at, (turn, 0, tilt))
    nest.add(box(wide, tall, deep, chamfer=0.02), color or LEATHER[tone % 5], at=(0, tall / 2, 0), vary=0.08)
    # The seam where it opens, and the corners.
    nest.add(box(wide + 0.028, 0.035, deep + 0.028, chamfer=0), BRASS[2], at=(0, tall * 0.68, 0), vary=0.05, info=METAL)
    for x in (-1, 1):
        for z in (-1, 1):
            nest.add(box(0.12, tall + 0.02, 0.12, chamfer=0), BRASS[(x + z) % 4], at=(x * (wide / 2 - 0.05), tall / 2, z * (deep / 2 - 0.05)), vary=0.05, info=METAL)
    for i in range(straps):
        x = (i + 1) / (straps + 1) * wide - wide / 2
        nest.add(box(0.08, tall + 0.035, deep + 0.035, chamfer=0), DARK_WOOD[1], at=(x, tall / 2, 0), vary=0.05)
        nest.add(box(0.1, 0.08, 0.02, chamfer=0), BRASS[1], at=(x, tall * 0.68, deep / 2 + 0.024), vary=0, info=METAL)
    return nest


def add_hat_box(piece, at, radius, tall, tone, color=None):
    x, y, z = at
    piece.add(cylinder(radius, radius, tall, 10), color or LEATHER[tone], at=(x, y + tall / 2, z), vary=0.04)
    piece.add(cylinder(radius + 0.02, radius + 0.02, tall * 0.3, 10), LEATHER[(tone + 1) % 5], at=(x, y + tall * 0.87, z), vary=0.04)
    for i, turn in enumerate((0.5, 0.5 + math.pi / 2)):
        ribbon = box(0.06, 0.02, radius * 2.0, chamfer=0)
        piece.add(ribbon, BRASS[1], at=(x, y + tall * 1.03 + i * 0.012, z), turn=(turn, 0, 0), vary=0)


def add_trunk(piece, at, turn=0.0, tone=0, size=1.0):
    """A steamer trunk with a vaulted lid, banded with brass."""
    nest = Nest(piece, at, (turn, 0, 0))
    wide, tall, deep = 1.5 * size, 0.55 * size, 0.86 * size
    nest.add(box(wide, tall, deep), VELVET[2 + tone % 2], at=(0, tall / 2 + 0.05, 0), vary=0.03)

    def lid(grow, length):
        bm = bmesh.new()
        arc = [(math.cos(a) * (deep / 2 + grow), math.sin(a) * (0.34 * size + grow)) for a in (math.pi * i / 5 for i in range(6))]
        ends = [[bm.verts.new((x, tall + 0.05 + y, z)) for z, y in arc] for x in (-length / 2, length / 2)]
        for i in range(5):
            bm.faces.new((ends[0][i], ends[1][i], ends[1][i + 1], ends[0][i + 1]))
        for row in ends:
            bm.faces.new(row)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return bm

    nest.add(lid(0, wide), VELVET[tone % 4], vary=0.03)
    for x in (-0.41, 0.0, 0.41):
        nest.add(lid(0.03, 0.13 * size), BRASS[0 if x else 1], at=(x * wide, 0, 0), vary=0.04, info=METAL)
        nest.add(box(0.13 * size, tall - 0.04, deep + 0.06, chamfer=0), BRASS[0 if x else 1], at=(x * wide, tall / 2 + 0.04, 0), vary=0.04, info=METAL)
    nest.add(box(wide + 0.05, 0.08, deep + 0.05, chamfer=0), BRASS[2], at=(0, tall + 0.03, 0), vary=0.03, info=METAL)
    nest.add(box(0.26, 0.28, 0.05), BRASS[3], at=(0, tall - 0.02, deep / 2 + 0.06), vary=0, info=METAL)
    nest.add(box(0.05, 0.1, 0.012, chamfer=0), DARK_WOOD[2], at=(0, tall - 0.03, deep / 2 + 0.088), vary=0)
    return nest


def build_steamer_trunk():
    """Its lock is dull. Whoever looks for one that is polished will learn why."""
    piece = new_piece("steamerTrunk")
    add_trunk(piece, (0, 0, 0), 0.06, 0, 1.08)
    add_case(piece, (0.12, 0.98, 0.02), (0.7, 0.2, 0.46), 0.35, 3, 1)
    return piece


def build_luggage_stack():
    """4 m of trunks and cases, higher than a person. A rope holds them, or did."""
    piece = new_piece("luggageStack")
    add_trunk(piece, (-0.95, 0, 1.2), 0.05, 0, 1.12)
    add_trunk(piece, (-1.0, 0, -1.2), 0.1, 1, 1.1)
    add_case(piece, (0.9, 0, 1.15), (1.5, 0.75, 1.1), -0.08, 2)
    add_case(piece, (0.95, 0, -0.05), (1.45, 0.9, 1.0), 0.04, 1)
    add_case(piece, (0.85, 0, -1.25), (1.6, 0.7, 1.05), -0.05, 4)
    add_case(piece, (-0.95, 0, 0.0), (1.6, 0.95, 1.1), 0.02, 3)
    add_case(piece, (-0.8, 0.95, 0.0), (1.3, 0.5, 0.95), -0.12, 0)
    add_case(piece, (0.85, 0.75, 1.1), (1.2, 0.34, 0.85), 0.12, 3)
    add_case(piece, (0.8, 1.09, 1.08), (0.85, 0.26, 0.6), -0.25, 0, 1)
    add_case(piece, (0.85, 0.9, -0.1), (1.15, 0.55, 0.85), -0.06, 2)
    add_case(piece, (0.75, 0.7, -1.2), (1.2, 0.45, 0.85), 0.14, 1)
    add_case(piece, (-0.55, 1.45, 0.02), (0.95, 0.4, 0.7), 0.2, 4)
    add_case(piece, (0.72, 1.45, -0.12), (0.9, 0.3, 0.62), 0.22, 3, 1)
    add_hat_box(piece, (-0.55, 1.85, 0.02), 0.3, 0.3, 0)
    add_hat_box(piece, (0.72, 1.15, -1.2), 0.33, 0.28, 3)
    # One has come down on the lower side.
    add_case(piece, (-1.75, 0.0, 0.62), (0.5, 0.34, 0.3), 0.7, 2, 1)
    return piece


def build_dropped_luggage():
    """For a corner: a few cases that somebody meant to fetch."""
    piece = new_piece("droppedLuggage")
    add_case(piece, (-0.2, 0, -0.25), (1.1, 0.5, 0.7), 0.15, 1)
    add_case(piece, (-0.1, 0.5, -0.25), (0.8, 0.28, 0.55), -0.2, 0, 1)
    add_case(piece, (0.55, 0, 0.35), (0.7, 0.36, 0.42), -0.5, 2, 1)
    add_hat_box(piece, (-0.55, 0, 0.5), 0.27, 0.26, 3)
    # It has come open, and somebody's shirt looks out.
    cloth = polygon([(-0.3, 0.375, 0.56), (0.42, 0.375, 0.3), (0.5, 0.2, 0.62), (0.2, 0.05, 0.75), (-0.1, 0.16, 0.7)])
    piece.add(cloth, CHINA, at=(0.45, 0, 0.05), vary=0)
    return piece


def build_evening_shoes():
    """A pair before a cabin, to be polished by the morning."""
    piece = new_piece("eveningShoes")
    for x, turn in ((-0.14, 0.12), (0.14, -0.25)):
        nest = Nest(piece, (x, 0, 0), (turn, 0, 0))
        sole = [(-0.16, 0.13), (0.02, 0.03), (0.2, 0.02)]
        for side in (-1, 1):
            points = [(side * 0.05, 0.13, -0.17), (side * 0.06, 0.03, 0.03), (side * 0.045, 0.02, 0.19), (side * 0.04, 0.05, 0.19), (side * 0.055, 0.12, 0.05), (side * 0.05, 0.21, -0.17)]
            nest.add(polygon(points[::-side]), VELVET[1], vary=0.04)
        nest.add(polygon([(-0.055, 0.12, 0.05), (-0.04, 0.05, 0.19), (0.04, 0.05, 0.19), (0.055, 0.12, 0.05)]), VELVET[1], vary=0)
        nest.add(polygon([(-0.05, 0.21, -0.17), (0.05, 0.21, -0.17), (0.05, 0.13, -0.17), (-0.05, 0.13, -0.17)]), VELVET[2], vary=0)
        nest.add(polygon([(-0.05, 0.13, -0.16), (-0.06, 0.04, 0.05), (0.06, 0.04, 0.05), (0.05, 0.13, -0.16)]), DARK_WOOD[2], vary=0)
        nest.add(line([(0, 0.13, -0.15), (0, 0, -0.16)], 0.022, 4), BRASS[1], vary=0, info=METAL)
    return piece


# What came in.


def build_kelp_growth():
    """The Bloom, in through a porthole that has given way: its ring lies on the floor, and kelp stands up through it."""
    piece = new_piece("kelpGrowth")
    tilted = Nest(piece, (0.1, 0.2, 0.15), (0.2, -1.2, 0.1))
    add_ring(tilted, 0, 0, 0.52, 0.52, 0.16, 12, front=0.06, back=-0.06, info={"brass": 0.55})
    add_ring(Nest(tilted, (0, 0, 0), (math.pi, 0, 0)), 0, 0, 0.535, 0.535, 0.13, 12, front=0.045, back=-0.03, info={"brass": 0.55})
    # Shards of its glass, which still have some of the sea in them.
    for x, z, size, turn in ((0.75, 0.5, 0.2, 0.3), (0.45, 0.85, 0.15, 1.2), (-0.55, 0.8, 0.17, 2.0), (0.95, 0.1, 0.12, 0.9)):
        points = [(x + math.cos(turn + a) * size * r, z + math.sin(turn + a) * size * r) for a, r in ((0, 1), (1.9, 0.7), (3.6, 1.1))]
        piece.add(flat(points, 0.02), SEA[3], glow=0.45, vary=0, info=CLEAN)
    # Each with where it stands, how high and wide it is, its colour, and which way it leans.
    plants = (
        (-0.1, -0.2, 2.0, 0.3, 1, 0.15, -0.1), (0.3, -0.1, 1.75, 0.28, 0, 0.55, 0.05), (-0.42, 0.0, 1.65, 0.27, 3, -0.5, 0.15),
        (0.08, 0.3, 1.2, 0.25, 1, 0.25, 0.5), (0.6, -0.4, 1.5, 0.24, 0, 0.7, -0.3), (-0.62, -0.45, 1.85, 0.27, 0, -0.3, -0.25),
        (-0.3, 0.5, 0.95, 0.22, 3, -0.45, 0.5), (0.6, 0.35, 0.85, 0.2, 1, 0.6, 0.45), (-0.85, 0.3, 0.7, 0.18, 0, -0.4, 0.3),
    )
    for i, (x, z, high, wide, tone, lean, depth) in enumerate(plants):
        add_kelp(piece, x, z, high, wide, tone, lean, depth, glow=0.9 if i in (0, 3) else 0.0)
    # What creeps on over the floor.
    for i in range(7):
        a = 0.2 + i * 0.85
        far = piece.random.uniform(0.8, 1.35)
        wide = 0.24
        points = [(math.cos(a - wide) * 0.45, math.sin(a - wide) * 0.45), (math.cos(a) * far, math.sin(a) * far), (math.cos(a + wide) * 0.45, math.sin(a + wide) * 0.45)]
        piece.add(flat(points, 0.012 + i * 0.001), KELP[(i * 2) % 3], vary=0.1, info={"kelp": 0.05})
    piece.mark("light", (0, 1.1, 0.4))
    return piece


def build_crystal_drops():
    """What has come off a chandelier that nobody sees: it hangs too high for the picture, and only its light and its crystals
    reach the floor."""
    piece = new_piece("crystalDrops")
    rng = piece.random
    for i in range(16):
        a = i * 2.4 + rng.uniform(-0.3, 0.3)
        far = 0.25 + 0.95 * math.sqrt(i / 16)
        size = rng.uniform(0.7, 1.7)
        shape = lathe(((0.0, -0.1 * size), (0.04 * size, 0), (0.0, 0.05 * size)), 4)
        piece.add(shape, (0.84, 0.80, 0.72), at=(math.cos(a) * far, 0.035 * size, math.sin(a) * far), turn=(a * 1.7, math.pi / 2, 0), glow=0.45, vary=0)
    piece.mark("light", (0, 3.1, 0))
    return piece


# The landmark.


def add_rope(piece, places, high):
    """A thick velvet rope from one place to the next, each (x, z), with a brass post at all but the first and the last."""
    for x, z in places[1:-1]:
        piece.add(lathe(((0.27, 0), (0.27, 0.05), (0.1, 0.13), (0.05, 0.22), (0.05, high - 0.08), (0.14, high), (0.06, high + 0.09), (0.12, high + 0.17), (0.0, high + 0.29)), 8), BRASS[1], at=(x, 0, z), vary=0, info={"brass": 0.0})
    for (x0, z0), (x1, z1) in zip(places, places[1:]):
        ends = (x0, high, z0), (x1, high, z1)
        piece.add(line(sag(*ends, 0.38, 9), 0.08, 6), ROPE, vary=0, info=CLEAN)
        # A brass sleeve near either end.
        along = sag(*ends, 0.38, 20)
        for start, end in ((along[1], along[3]), (along[-4], along[-2])):
            piece.add(line([start, end], 0.105, 6), BRASS[3], vary=0, info={"brass": 0.0})


def add_luggage_slide(piece, height):
    """What came down the stairs and stuck at their foot. `height` says how high the steps are at a place."""

    def on(x, z, more=0.0):
        return (x, height(x, z) + more, z)

    add_trunk(piece, on(-1.15, 3.35), 0.45, 1, 1.25)
    add_case(piece, on(-3.2, 4.55), (1.7, 0.8, 1.05), 0.75, 2, 2, 0.06)
    add_case(piece, on(-0.35, 4.75), (1.5, 0.62, 0.95), -0.25, 3)
    add_case(piece, on(-2.55, 4.1, 0.78), (1.25, 0.42, 0.85), 0.2, 0, 2, 0.2, color=PALE)
    add_case(piece, on(-1.0, 4.3, 0.95), (1.1, 0.36, 0.7), -0.5, 1, 1, -0.3)
    add_case(piece, on(1.05, 3.6), (1.2, 0.5, 0.8), 0.9, 0, 2, 0.05, color=PALE)
    add_hat_box(piece, on(0.75, 2.35), 0.4, 0.42, 2, color=PALE)
    add_hat_box(piece, on(-2.35, 2.75), 0.36, 0.36, 3)
    add_case(piece, on(2.1, 4.75), (1.0, 0.36, 0.6), 0.35, 2, 1)
    # What got as far as the floor.
    add_case(piece, on(-4.15, 2.6), (1.05, 0.44, 0.65), 0.5, 1)
    add_case(piece, on(-3.35, 1.35), (0.85, 0.3, 0.55), -0.45, 3, 1)
    add_hat_box(piece, on(-4.3, 1.1), 0.34, 0.34, 2, color=PALE)
    for x, z, more, turn in (
        (-1.75, 1.95, 0, (0.7, 1.75, 0.25)), (-4.6, 4.0, 0, (2.2, -math.pi / 2, 0.1)), (0.55, 4.6, 0.25, (0.5, 2.6, 0.5)),
        (-1.7, 3.6, 1.15, (-0.6, 2.75, -0.35)), (2.35, 3.7, 0, (-0.9, math.pi / 2, 0.15)),
    ):
        drop_chair(piece, on(x, z, more), turn, 1)


def build_grand_staircase():
    """12 m of stairs that turn once around their middle and end in a solid wall: the whale knew the sound of feet going up,
    and never heard where they went. The first steps are at the front, and the last ones at the back. A rope and a slide of luggage
    say that nobody goes up."""
    piece = new_piece("grandStaircase")
    piece.ground = 0.0
    edge, high = 5.75, 2.25
    count = 20
    first, sweep = math.radians(-135), math.radians(292)
    rise = high / count

    def out(a, size):
        """Where the way from the middle meets a square this large. Angles go from east by north, as seen from above."""
        x, z = math.cos(a), -math.sin(a)
        far = size / max(abs(x), abs(z))
        return (x * far, z * far)

    def corners(a, b, size):
        between = [t for t in (math.radians(45 + 90 * k) for k in range(-4, 5)) if a < t < b]
        return [out(t, size) for t in (a, *between, b)]

    def band(a, b, inner, outer, y, color, info=None, lift=0.0):
        points = [*corners(a, b, outer), *corners(a, b, inner)[::-1]]
        bm = bmesh.new()
        bm.faces.new([bm.verts.new((x, y + lift, z)) for x, z in points])
        bm.normal_update()
        for face in bm.faces:
            if face.normal.y < 0:
                face.normal_flip()
        piece.add(bm, color, vary=0.035, info=info)

    def upright(p, q, low, up, color, info=None, towards=None):
        """A wall between two places, seen from the side of `towards`."""
        face = [(p[0], low, p[1]), (q[0], low, q[1]), (q[0], up, q[1]), (p[0], up, p[1])]
        normal = Vector((q[1] - p[1], 0, -(q[0] - p[0])))
        middle = Vector(((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2))
        # A face whose corners go p, q, up has its front on the side of (dz, -dx) turned around.
        if (Vector((towards[0], 0, towards[1])) - middle).dot(normal) > 0:
            face = face[::-1]
        piece.add(polygon(face), color, vary=0.03, info=info)

    core = 1.15
    marks = (core, 1.75, 1.9, 4.65, 4.8, edge)
    for i in range(count):
        a, b = first + sweep * i / count, first + sweep * (i + 1) / count
        y = rise * (i + 1)
        tones = (WOOD[1], BRASS[1], VELVET[(i * 3) % 4], BRASS[1], WOOD[(i % 2) * 3])
        for (inner, outer), color, info in zip(zip(marks, marks[1:]), tones, (None, METAL, None, METAL, None)):
            band(a, b, inner, outer, y, color, info)
        # The front of the step, and a brass rod where it holds the carpet.
        before = out(a - 0.3, 3)
        for (inner, outer), color in zip(((core, 1.9), (1.9, 4.65), (4.65, edge)), (WOOD[2], VELVET[2], WOOD[2])):
            upright(out(a, inner), out(a, outer), y - rise, y, color, towards=before)
        rod = [(x, y + 0.012, z) for x, z in (out(a + 0.012, 1.9), out(a + 0.012, 4.65))]
        piece.add(line(rod, 0.022, 3), BRASS[3], vary=0, info=METAL)
        # The outside: panels of dark wood under the steps.
        ring_ = corners(a, b, edge)
        for p, q in zip(ring_, ring_[1:]):
            far = (p[0] * 2, p[1] * 2)
            upright(p, q, 0, y, WOOD[2 if i % 2 else 0], towards=far)
        # The rail on the outside: turned posts, and brass to hold on to.
        for t in (0.2, 0.7):
            post = out(a + (b - a) * t, edge - 0.12)
            piece.add(lathe(((0.09, 0), (0.05, 0.1), (0.1, 0.28), (0.045, 0.5), (0.06, 0.74 + rise * (t - 0.4))), 5), PILASTER[(i + int(t * 2)) % 3], at=(post[0], y, post[1]), vary=0.04)
    rail = []
    for i in range(count * 2 + 1):
        a = first + sweep * i / (count * 2)
        x, z = out(a, edge - 0.12)
        rail.append((x, rise * (i / 2 + 0.6) + 0.74, z))
    piece.add(line(rail, 0.075, 6), BRASS[1], vary=0.03, info=METAL)
    inside = [(p[0], rise * (i / 2 + 0.6) + 0.7, p[1]) for i, p in ((i, out(first + sweep * i / (count * 2), core + 0.12)) for i in range(count * 2 + 1))]
    piece.add(line(inside, 0.05, 5), BRASS[0], vary=0.03, info=METAL)
    # A post at every corner, with a brass urn, down to the floor.
    for k in range(4):
        a = math.radians(45 + 90 * k)
        x, z = out(a, edge - 0.12)
        turns = (a - first) % math.tau
        y = high * min(1, turns / sweep) if turns < sweep else 0
        piece.add(box(0.44, y + 0.98, 0.44), PILASTER[k % 3], at=(x, (y + 0.98) / 2, z), vary=0.03)
        piece.add(box(0.54, 0.1, 0.54), BRASS[0], at=(x, y + 1.0, z), vary=0, info=METAL)
        piece.add(lathe(((0.1, 0), (0.06, 0.06), (0.2, 0.2), (0.22, 0.32), (0.1, 0.42), (0.0, 0.62)), 8), BRASS[1], at=(x, y + 1.05, z), vary=0.03, info=METAL)
    # Where it ends: a piece of wall, with a frame around nothing.
    a = first + sweep
    p, q = out(a, core), out(a, edge)
    over = high + 1.5
    before, behind = out(a - 0.4, 3), out(a + 0.4, 3)
    thick = 0.3
    away = Vector((behind[0] - before[0], 0, behind[1] - before[1])).normalized() * thick
    p2, q2 = (p[0] + away.x, p[1] + away.z), (q[0] + away.x, q[1] + away.z)
    along = Vector((q[0] - p[0], 0, q[1] - p[1]))

    def at(t):
        return (p[0] + along.x * t, p[1] + along.z * t)

    for i, (t0, t1) in enumerate(((0, 0.35), (0.35, 0.7), (0.7, 1))):
        upright(at(t0), at(t1), high, over, WOOD[i], towards=before)
    for i, (t0, t1) in enumerate(((0, 0.3), (0.3, 0.62), (0.62, 1))):
        s, e = at(t0), at(t1)
        s, e = (s[0] + away.x, s[1] + away.z), (e[0] + away.x, e[1] + away.z)
        upright(s, e, 0, over, WOOD[2], towards=behind)
        # Its panels, which stand out a little.
        out_ = away.normalized() * 0.02

        def inner(t, more=0.0):
            return (s[0] + (e[0] - s[0]) * t + out_.x * (1 + more), s[1] + (e[1] - s[1]) * t + out_.z * (1 + more))

        for low, up, tone in ((0.2, 0.95, 0), (1.2, over - 0.5, i % 2)):
            upright(inner(0.08), inner(0.92), low, up, BRASS[2], METAL, towards=behind)
            upright(inner(0.1, 0.6), inner(0.55, 0.6), low + 0.04, up - 0.04, WOOD[tone], towards=behind)
            upright(inner(0.55, 0.6), inner(0.9, 0.6), low + 0.04, up - 0.04, WOOD[3 - tone], towards=behind)
        upright(inner(0.0, 0.8), inner(1.0, 0.8), 1.03, 1.12, BRASS[1], METAL, towards=behind)
        upright(inner(0.0, 0.8), inner(1.0, 0.8), over - 0.3, over - 0.12, PILASTER[1], towards=behind)
    for one, two, side in ((q, q2, (q[0] * 2, q[1] * 2)), (p, p2, (0, 0))):
        upright(one, two, 0, over, PILASTER[1], towards=side)
    lid = [(p[0], p[1]), (q[0], q[1]), (q2[0], q2[1]), (p2[0], p2[1])]
    piece.add(flat(lid, over), BRASS[2], vary=0, info=METAL)
    # The middle: a column of brass and wood, with the light of the hall on it, pale as a candle.
    piece.add(cylinder(core * 1.38, core * 1.38, high + 0.75, 4, chamfer=0.02), DARK_WOOD[1], at=(0, (high + 0.75) / 2, 0), turn=(math.pi / 4, 0, 0), vary=0)
    piece.add(box(core * 2 + 0.14, 0.12, core * 2 + 0.14), BRASS[0], at=(0, high + 0.78, 0), vary=0, info=METAL)
    piece.add(box(core * 1.7, 0.1, core * 1.7), PILASTER[0], at=(0, high + 0.86, 0), vary=0)
    for turn in range(4):
        side = Nest(piece, (0, 0, 0), (turn * math.pi / 2, 0, 0))
        for low, up in ((0.25, 1.35), (1.5, high + 0.6)):
            tall, middle = up - low, (up + low) / 2
            side.add(boss(1.9, tall, 0.03, 0.015), BRASS[2], at=(0, middle, core * 0.976), vary=0, info=METAL)
            side.add(boss(1.8, tall - 0.1, 0.03, 0.03), WOOD[(turn + int(low)) % 4], at=(0, middle, core * 0.976 + 0.012), vary=0)
    piece.add(lathe(((0.6, 0), (0.5, 0.12), (0.2, 0.25), (0.16, 0.5), (0.34, 0.62)), 8), BRASS[1], at=(0, high + 0.9, 0), vary=0.02, info=METAL)
    piece.add(lathe(((0.3, 0), (0.44, 0.22), (0.4, 0.48), (0.18, 0.68)), 8), 0xFFE9CC, at=(0, high + 1.46, 0), glow=1.25)
    for turn in (0, math.pi / 2):
        nest = Nest(piece, (0, high + 1.8, 0), (turn, math.pi / 2, 0))
        nest.add(ring(0.47, 0.025, 12, 3), BRASS[3], vary=0, info=METAL)
    piece.mark("light", (0, high + 1.7, 0))
    # A rope around all of it that is open, and what came down behind it: nobody goes up here.
    add_rope(piece, ((-5.5, 5.36), (-5.5, 3.1), (-5.5, 0.45), (-5.5, -2.1)), 0.95)

    def height(x, z):
        a = (math.atan2(-z, x) - first) % math.tau
        return rise * (int(a / sweep * count) + 1) if a < sweep else 0.0

    add_luggage_slide(piece, height)
    return piece


# The music room.


def build_grand_piano():
    """A grand piano, a little larger than any: the whale only knew how it sounded. The one thing here that is perfect."""
    piece = new_piece("grandPiano")
    lacquer = ((0.13, 0.10, 0.13), (0.17, 0.125, 0.16), (0.10, 0.08, 0.105), (0.21, 0.155, 0.19))
    # Its outline from above, keys to the front (+z), the long side on the left.
    outline = [(-0.95, 1.15), (0.95, 1.15), (0.98, 0.35), (0.72, -0.25), (0.42, -0.75), (0.2, -1.35), (-0.15, -1.68), (-0.6, -1.68), (-0.95, -1.35)]
    low, up = 0.62, 1.0
    for i, (a, b) in enumerate(zip(outline, [*outline[1:], outline[0]])):
        face = [(a[0], low, a[1]), (b[0], low, b[1]), (b[0], up, b[1]), (a[0], up, a[1])]
        if i == 0:
            continue
        piece.add(polygon(face), lacquer[(i * 2 + 1) % 4], vary=0.04, info=CLEAN)
    piece.add(polygon([(x, low, z) for x, z in outline][::-1]), lacquer[2], vary=0, info=CLEAN)
    # Inside: the golden frame, and the strings.
    piece.add(flat([(x * 0.93, z * 0.93 if z < 1 else 0.55) for x, z in outline], up - 0.08), BRASS[1], vary=0, info=METAL)
    rim = [(x, up, z) for x, z in [*outline[2:], outline[0]]]
    piece.add(line([(0.95, up, 0.55), *rim[:-1], (-0.95, up, 0.55)], 0.045, 4), lacquer[3], vary=0, info=CLEAN)
    for i in range(9):
        x = -0.8 + i * 0.17
        far = -1.5 + max(0, x + 0.35) * 1.5
        piece.add(line([(x, up - 0.05, 0.45), (x * 0.9 - 0.04, up - 0.05, far)], 0.009, 3), CHINA, vary=0, info=CLEAN)
    # The part in front of the player.
    piece.add(box(1.92, 0.12, 0.42, chamfer=0.01), lacquer[1], at=(0, up - 0.01, 0.68), vary=0, info=CLEAN)
    piece.add(box(1.94, 0.16, 0.36, chamfer=0.01), lacquer[0], at=(0, 0.7, 1.05), vary=0, info=CLEAN)
    piece.add(flat([(-0.82, 0.88), (0.82, 0.88), (0.82, 1.2), (-0.82, 1.2)], 0.786), (0.92, 0.88, 0.78), vary=0, info=CLEAN)
    for i in range(24):
        if i % 7 in (2, 6):
            continue
        piece.add(box(0.034, 0.03, 0.19, chamfer=0), lacquer[2], at=(-0.79 + (i + 1) * 0.0655, 0.8, 0.98), vary=0, info=CLEAN)
    for side in (-1, 1):
        piece.add(box(0.12, 0.26, 0.42, chamfer=0.01), lacquer[3], at=(side * 0.9, 0.8, 1.02), vary=0, info=CLEAN)
    # The lid, open towards the right, on its stick.
    lean = 0.72
    lid = [(-0.95, 0.45), (0.98, 0.35), (0.72, -0.25), (0.42, -0.75), (0.2, -1.35), (-0.15, -1.68), (-0.6, -1.68), (-0.95, -1.35)]
    raised = [(-0.97 + (x + 0.97) * math.cos(lean), up + 0.03 + (x + 0.97) * math.sin(lean), z) for x, z in lid]
    piece.add(polygon(raised), lacquer[3], vary=0, info=CLEAN)
    piece.add(polygon([(x + 0.03, y - 0.035, z) for x, y, z in raised][::-1]), lacquer[1], vary=0, info=CLEAN)
    piece.add(line([(x, y - 0.015, z) for x, y, z in [*raised[1:], raised[0]]], 0.028, 4), BRASS[2], vary=0, info=METAL)
    piece.add(line([(0.7, up, 0.1), (0.38, up + 1.12, 0.05)], 0.025, 4), BRASS[1], vary=0, info=METAL)
    # The music that was on it.
    piece.add(polygon([(-0.32, up + 0.07, 0.62), (0.32, up + 0.07, 0.62), (0.32, up + 0.42, 0.5), (-0.32, up + 0.42, 0.5)]), CHINA, vary=0, info=CLEAN)
    piece.add(box(0.75, 0.42, 0.02, chamfer=0), lacquer[1], at=(0, up + 0.24, 0.53), turn=(0, -0.33, 0), vary=0, info=CLEAN)
    for x, z in ((-0.72, 0.85), (0.72, 0.85), (-0.35, -1.25)):
        piece.add(lathe(((0.05, 0), (0.07, 0.1), (0.05, 0.16), (0.11, 0.62)), 6), lacquer[1], at=(x, 0, z), vary=0.04, info=CLEAN)
        piece.add(cylinder(0.075, 0.075, 0.07, 6, chamfer=0), BRASS[1], at=(x, 0.05, z), vary=0, info=METAL)
    piece.add(line([(0, 0.62, 0.55), (0, 0.12, 0.6)], 0.03, 4), BRASS[2], vary=0, info=METAL)
    return piece


def build_great_window():
    """The largest window of the ship, 8 m, for one chair. It takes the place of the wall."""
    piece = new_piece("greatWindow")
    front, half, high = 0.95, 3.95, 3.05
    wall = Nest(piece, (0, 0, front))
    cx, cy, rx, ry, count = 0, 1.62, 3.1, 1.12, 28
    add_holed(wall, -half, 0.0, half, high - 0.18, oval(cx, cy, rx + 0.06, ry + 0.06, count, 0.5), (WOOD[0], WOOD[3], WOOD[1], WOOD[2]))
    cuts = (
        (-1, 0.5, -0.45, -1), (-0.75, 1, -0.1, -1), (-0.2, 1, 0.5, -1), (0.25, 1, 1, -0.7), (0.6, 1, 1, 0.1),
        (-1, -0.35, 1, -0.05), (-1, 0.25, 1, 0.55),
    )
    add_sea(wall, cx, cy, rx, ry, cuts, (0, 1, 0, 1, 2, 1, 2, 3, 1, 2, 3, 2, 1, 3, 2), count, z=-0.3)
    # A shoal that turns as one, and kelp taller than the window.
    for i in range(22):
        t = i / 21
        x = -2.3 + t * 4.3
        y = 1.75 + 0.42 * math.sin(t * 4.4 + 0.4) + 0.17 * ((i * 7) % 5 - 2) / 2
        add_fish(wall, x, y, 0.24 + 0.12 * ((i * 3) % 4) / 3, z=-0.26 + 0.001 * i)
    for x, up, wide, tone in ((-2.35, 1.5, 0.3, 2), (-2.0, 1.95, 0.34, 0), (2.1, 1.7, 0.32, 0), (2.45, 1.35, 0.26, 2), (1.75, 1.3, 0.24, 1)):
        rows = 5
        low = cy - ry * math.sqrt(1 - (x / (rx + 0.05)) ** 2)
        for k in range(rows):
            y0, y1 = low + (up - low) * k / rows, low + (up - low) * (k + 1) / rows
            w0, w1 = wide / 2 * (1 - k / rows) + 0.02, wide / 2 * (1 - (k + 1) / rows) + 0.005
            s0, s1 = (wide * 0.3 * (1 if (k + n) % 2 else -1) for n in (0, 1))
            z = -0.24 + x * 0.012
            face = [(x + s0 - w0, y0, z), (x + s0 + w0, y0, z), (x + s1 + w1, y1, z), (x + s1 - w1, y1, z)]
            wall.add(polygon(face), KELP[tone if k % 2 else 2], glow=0.4, vary=0, info=CLEAN)
    add_ring(wall, cx, cy, rx, ry, 0.2, count, front=0.16, back=-0.3)
    add_bolts(wall, cx, cy, rx + 0.1, ry + 0.1, 24, 0.16, 0.06)
    for x in (-1.55, 0.0, 1.55):
        tall = ry * math.sqrt(1 - (x / rx) ** 2)
        wall.add(box(0.07, tall * 2 + 0.04, 0.07, chamfer=0), BRASS[2], at=(x, cy, -0.12), vary=0, info=METAL)
    wall.add(box(rx * 2, 0.06, 0.06, chamfer=0), BRASS[2], at=(0, cy + 0.2, -0.13), vary=0, info=METAL)
    # Its posts, the cornice with its brass, and what is behind it all.
    for x in (-half + 0.19, half - 0.19):
        wall.add(box(0.32, high - 0.2, 0.26), PILASTER[1], at=(x, (high - 0.2) / 2, 0.05), vary=0.02)
        wall.add(box(0.42, 0.18, 0.34), BRASS[1], at=(x, high - 0.35, 0.06), vary=0, info=METAL)
    wall.add(box(half * 2 + 0.06, 0.2, 0.36), PILASTER[0], at=(0, high - 0.1, 0.02), vary=0)
    wall.add(box(half * 2 - 0.08, 0.05, 0.42, chamfer=0), BRASS[0], at=(0, high - 0.215, 0.02), vary=0, info=METAL)
    back, thick = -0.95, front - 0.02
    top = [(-half, thick), (half, thick), (half, back), (-half, back)]
    piece.add(flat(top, high - 0.06), (0.10, 0.075, 0.08), vary=0, info=CLEAN)
    for side in (-1, 1):
        face = [(side * half, 0, front), (side * half, 0, back), (side * half, high - 0.06, back), (side * half, high - 0.06, front)]
        piece.add(polygon(face if side > 0 else face[::-1]), DARK_WOOD[1], vary=0)
    piece.mark("light", (0, 1.7, front + 1.0))
    return piece


PIECES = [
    build_lantern_way,
    build_lantern_side,
    build_long_table,
    build_table_heap,
    build_table_heap_laid,
    build_fallen_chairs,
    build_lost_chair,
    build_velvet_sofa,
    build_steamer_trunk,
    build_luggage_stack,
    build_dropped_luggage,
    build_evening_shoes,
    build_kelp_growth,
    build_crystal_drops,
    build_grand_staircase,
    build_grand_piano,
    build_great_window,
]
