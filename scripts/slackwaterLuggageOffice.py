"""The left-luggage office of Slackwater Row, where players keep their things: a counter, and a wall of
lockers from a drowned railway station. Built from the shapes of `slackwaterKit.py`, for
`npm run models:slackwater`.

The clerk polishes what customers touch: the counter, the bell and the brass. The lockers came out of the water as they are,
and nobody has asked the clerk to mend what is not in the book.
"""

import math

import bmesh
from mathutils import Matrix

from slackwaterInnsmouth import lathe, stroke
from slackwaterKit import ball, box, cover, cut, disc, line, mix, ramp, ring, value_noise
from wornBuildings import GRIME, OAK, RUST, block, drop_unseen, pin, quad, start_building

BRASS = (0.70, 0.55, 0.30)
LEATHER = (0.57, 0.44, 0.31)
ENAMEL = (0.34, 0.51, 0.71)
DEEP = (0.24, 0.35, 0.51)
PALE = (0.54, 0.69, 0.80)
WHITE = 0xE4E0D2
GROWTH = 0x5CB070
# Where the lockers' doors are, and where the counter begins. Between them stands the clerk.
FRONT = -0.52
COUNTER = 0.78

# Which of a digit's seven bars it has: top, upper left, upper right, middle, lower left, lower right, bottom.
DIGITS = ("1110111", "0010010", "1011101", "1011011", "0111010", "1101011", "1101111", "1010010", "1111111", "1111011")
BARS = (
    ((0, 1), (0.5, 1)),
    ((0, 0.5), (0, 1)),
    ((0.5, 0.5), (0.5, 1)),
    ((0, 0.5), (0.5, 0.5)),
    ((0, 0), (0, 0.5)),
    ((0.5, 0), (0.5, 0.5)),
    ((0, 0), (0.5, 0)),
)


def add_number(piece, number, x, y, z, height, color=WHITE):
    """Digits around x, standing on y, as flat bars that face south."""
    text = str(number)
    pitch = 0.8 * height
    west = x - (pitch * (len(text) - 1) + 0.5 * height) / 2
    for i, digit in enumerate(text):
        for j, (on, (start, end)) in enumerate(zip(DIGITS[int(digit)], BARS)):
            if on == "1":
                bar = stroke([v * height for v in start], [v * height for v in end], 0.17 * height)
                # Each a little further out than those it crosses, so that they never flicker there.
                piece.add(bar, color, at=(west + i * pitch, y, z + (0, 0.002, 0.002, 0, 0.004, 0.004, 0)[j]), vary=0, info={"lies": True})


def paint_office(piece, part, at, normal, color, _middle):
    info = piece.infos[part]
    if info.get("enamel"):
        # Chipped to rust along the bottom, and here and there.
        chipped = max(0.6 * ramp(0.5, 0.0, at.y), 0.6 * ramp(0.3, 0.6, value_noise(at, 2.2, 6)))
        return tuple(c * (1 + 0.08 * value_noise(at, 1.5, 3)) for c in mix(color, RUST, chipped))
    if info.get("counter"):
        # Dull where bags are dragged over it, and shining where the clerk leans.
        return mix(color, OAK[2], 0.6 * ramp(0.7, 0.2, abs(at.x)) * ramp(0.5, 1.0, normal.y))
    if info.get("tile"):
        # A way worn from the west end, and the dust of years where nobody treads.
        color = mix(color, GRIME, 0.35 * ramp(0.35, -0.5, at.z) * ramp(0.2, 1.3, abs(at.x)))
        return tuple(c * (1 + 0.08 * value_noise(at, 1.4, 5)) for c in color)
    return color


def weathering(piece, part, at, _normal):
    return piece.infos[part].get("strength", 0.8), 0.4 * ramp(0.25, 0.0, at.y)


def add_door(piece, x, y, width, height, number, color, dent=0.0):
    """A door with its number, a vent and a handle. `y` is its bottom."""
    middle = y + height / 2
    door = block(width - 0.04, height - 0.04, 0.05)
    if dent:
        # Somebody has kicked it.
        bmesh.ops.subdivide_edges(door, edges=[e for e in door.edges if e.calc_length() > 0.2], cuts=2, use_grid_fill=True)
        for vert in door.verts:
            away = math.hypot(vert.co.x - 0.05, vert.co.y + height * 0.1)
            vert.co.z -= dent * ramp(0.26, 0.0, away)
    piece.add(door, color, at=(x, middle, FRONT), turn=(0, 0, 0.02 if dent else piece.jitter(0.008)), info={"enamel": True}, surface="metal")
    size = min(0.2, height * 0.45)
    add_number(piece, number, x - 0.02, y + height - size - 0.1, FRONT + 0.033, size)
    piece.add(block(0.035, 0.1, 0.05), BRASS, at=(x + width / 2 - 0.08, y + min(0.18, height * 0.3), FRONT + 0.04))


def add_cabinet(piece, x, width, height, color):
    piece.add(block(width, height, 0.42), color, at=(x, height / 2, -0.76), info={"enamel": True}, surface="metal")


def add_suitcase(piece, at, size, color, yaw=0.0, trim=LEATHER, stickers=()):
    """Lying flat, its handle to the south, with stickers of where it has been: (x, z, turn, colour) on its lid."""
    width, height, depth = size
    lay = Matrix.Translation(at) @ Matrix.Rotation(yaw, 4, "Y")

    def add(shape, shade, where, turn=0.0, **look):
        if look.get("surface"):
            cover(shape, piece.starts)
        bmesh.ops.transform(shape, matrix=lay @ Matrix.Translation(where) @ Matrix.Rotation(turn, 4, "Y"), verts=shape.verts)
        piece.add(shape, shade, **look)

    # Its lid has given way under what lies on top of it.
    add(box(width, height, depth, chamfer=0.02), color, (0, height / 2, 0), surface="canvas")
    for x, z, turn, shade in stickers:
        add(quad([(-0.06, 0, 0.045), (0.06, 0, 0.045), (0.06, 0, -0.045), (-0.06, 0, -0.045)]), shade, (x, height + 0.003, z), turn, info={"lies": True})
    for x in (-width * 0.3, width * 0.3):
        add(block(0.05, height + 0.02, depth + 0.02), trim, (x, height / 2, 0), surface="canvas")
    add(block(0.16, 0.035, 0.05), trim, (0, height / 2, depth / 2 + 0.025))


def add_open_locker(piece, x):
    """Warm inside, and full of somebody's things. Its door hangs open to the west."""
    add_cabinet(piece, x, 0.7, 1.05, DEEP)
    add_door(piece, x, 0.06, 0.7, 0.96, 7, PALE)
    for side in (x - 0.325, x + 0.325):
        piece.add(block(0.05, 1.0, 0.44), DEEP, at=(side, 1.52, -0.76), info={"enamel": True}, surface="metal")
    piece.add(block(0.72, 0.05, 0.45), DEEP, at=(x, 2.03, -0.76), info={"enamel": True}, surface="metal")
    piece.add(block(0.62, 0.95, 0.03), 0xE8A050, at=(x, 1.53, -0.93), glow=0.9)
    piece.add(block(0.62, 0.03, 0.39), 0xC88848, at=(x, 1.07, -0.74), glow=0.5)
    leaf = block(0.05, 0.92, 0.5)
    piece.add(leaf, ENAMEL, at=(x - 0.42, 1.53, -0.3), turn=(-0.4, 0, -0.02), info={"enamel": True}, surface="metal")
    add_suitcase(piece, (x, 1.085, -0.72), (0.46, 0.16, 0.3), (0.62, 0.36, 0.29), 0.08)
    # A diver's helmet, with its window.
    piece.add(ball(0.17), BRASS, at=(x - 0.06, 1.42, -0.72), surface="metal", info={"strength": 0.5})
    piece.add(pin(0.15, 0.05, 8, 0.17), 0x9A7638, at=(x - 0.06, 1.28, -0.72))
    piece.add(pin(0.1, 0.05, 8), 0x8A6A34, at=(x - 0.06, 1.43, -0.57), turn=(0, 1.3, 0))
    glass = pin(0.07, 0.05, 8)
    piece.add(glass, 0x8AD0C8, at=(x - 0.06, 1.43, -0.565), turn=(0, 1.3, 0), glow=0.6)
    piece.add(line([(x + 0.19, 1.25, -0.66), (x + 0.16, 1.9, -0.86)], 0.022), BRASS)


def add_lockers(piece):
    # From the west: a tall pair, and a bank of small ones under the sign.
    add_cabinet(piece, -1.48, 0.64, 1.95, DEEP)
    add_door(piece, -1.48, 1.0, 0.64, 0.92, 12, ENAMEL)
    add_door(piece, -1.48, 0.08, 0.64, 0.92, 13, ENAMEL, dent=0.07)

    add_cabinet(piece, -0.72, 0.86, 1.72, DEEP)
    for row in range(4):
        for column in range(2):
            number = 20 + row * 2 + column
            color = PALE if number == 23 else ENAMEL
            add_door(piece, -0.935 + column * 0.43, 0.06 + (3 - row) * 0.41, 0.43, 0.41, number, color)

    # An old green bank, behind the clerk.
    add_cabinet(piece, 0.09, 0.72, 1.86, (0.42, 0.50, 0.47))
    for row, number in enumerate((31, 32, 33)):
        add_door(piece, 0.09, 0.06 + (2 - row) * 0.59, 0.72, 0.59, number, (0.53, 0.63, 0.59) if row != 1 else ENAMEL)

    add_open_locker(piece, 0.83)

    add_cabinet(piece, 1.5, 0.6, 2.05, DEEP)
    add_door(piece, 1.5, 1.05, 0.6, 0.95, 48, ENAMEL)
    add_door(piece, 1.5, 0.08, 0.6, 0.95, 49, PALE)


def add_sock(piece, x, y):
    """Stuck in the door, half out."""
    z = FRONT + 0.06
    for i in range(4):
        piece.add(block(0.1, 0.075, 0.035), (0xD87848, 0xE8DCC0)[i % 2], at=(x + i * 0.008, y - i * 0.072, z + i * 0.002), vary=0)
    piece.add(block(0.19, 0.085, 0.045), 0xD87848, at=(x + 0.07, y - 0.29, z + 0.005), turn=(0, 0, -0.15), vary=0)


def add_growth(piece):
    """What number 48 has become, and the chain that somebody has put around it."""
    z = FRONT + 0.05
    for points in (
        ((1.24, 1.9, z), (1.16, 1.7, z + 0.06), (1.2, 1.45, z + 0.03), (1.12, 1.25, z + 0.07)),
        ((1.3, 1.98, z), (1.36, 2.1, z - 0.05), (1.3, 2.13, z - 0.25), (1.42, 2.12, z - 0.35)),
        ((1.77, 1.75, z), (1.82, 1.5, z + 0.06), (1.76, 1.2, z + 0.03), (1.8, 0.95, z + 0.06)),
        ((1.45, 1.07, z), (1.4, 0.9, z + 0.05), (1.5, 0.7, z + 0.03)),
    ):
        piece.add(line(points, 0.03), GROWTH, glow=0.55)
        x, y, depth = points[-1]
        piece.add(ball(0.055), 0x9CF0A0, at=(x, y, depth + 0.02), glow=1.3)
    for x, y, size in ((1.2, 1.62, 0.07), (1.8, 1.62, 0.06), (1.33, 2.09, 0.08), (1.45, 0.98, 0.06)):
        piece.add(ball(size), GROWTH, at=(x, y, z + 0.03), glow=0.4)
    for start, end in (((1.2, 1.85), (1.8, 1.2)), ((1.2, 1.2), (1.8, 1.85))):
        roll = math.atan2(end[1] - start[1], end[0] - start[0])
        for i in range(8):
            t = (i + 0.5) / 8
            x, y = start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t
            link = block(0.13, 0.065, 0.025) if i % 2 else block(0.13, 0.025, 0.065)
            piece.add(link, 0xC0BCB4, at=(x, y, z + 0.07), turn=(0, 0, roll))
    piece.add(block(0.15, 0.13, 0.06), BRASS, at=(1.5, 1.49, z + 0.12))
    piece.add(ring(0.05, 0.015, 6, 4), 0xB0ACA4, at=(1.5, 1.57, z + 0.12), turn=(0, math.pi / 2, 0))


def add_luggage_sign(piece):
    """A lit suitcase, on top of the small lockers, leaning back to the camera."""
    lay = Matrix.Translation((-0.72, 1.76, -0.62)) @ Matrix.Rotation(-0.6, 4, "X")

    def add(shape, color, at, glow=0.0):
        bmesh.ops.transform(shape, matrix=lay @ Matrix.Translation(at), verts=shape.verts)
        piece.add(shape, color, glow=glow, vary=0)

    add(block(0.92, 0.7, 0.07), WHITE, (0, 0.36, 0))
    add(block(0.84, 0.62, 0.03), 0x3C6CB0, (0, 0.36, 0.035), glow=0.7)
    add(block(0.5, 0.32, 0.02), 0xFFF0D0, (0, 0.3, 0.06), glow=1.5)
    for x in (-0.15, 0.15):
        add(block(0.045, 0.314, 0.02), 0x3C6CB0, (x, 0.3, 0.066), glow=0.7)
    for x in (-0.09, 0.09):
        add(block(0.045, 0.11, 0.02), 0xFFF0D0, (x, 0.51, 0.06), glow=1.5)
    add(block(0.225, 0.045, 0.02), 0xFFF0D0, (0, 0.57, 0.06), glow=1.5)


def add_office_counter(piece):
    piece.add(block(3.3, 0.95, 0.36), DEEP, at=(0, 0.475, COUNTER), info={"enamel": True}, surface="metal")
    for i in range(5):
        # The one in the middle was kicked by somebody who had lost their ticket.
        plate = block(0.58, 0.6, 0.03)
        cut(plate, 1, [-0.12], lambda face: face.normal.z > 0.9)
        for vert in plate.verts:
            if i == 2 and vert.co.z > 0 and vert.co.x > 0:
                vert.co.z -= 0.005 + 0.009 * (abs(vert.co.y) < 0.2)
        shade = (0.44, 0.63, 0.85) if i != 3 else PALE
        piece.add(plate, shade, at=(-1.28 + i * 0.64, 0.5, COUNTER + 0.185), turn=(0, 0, piece.jitter(0.014)), info={"enamel": True, "strength": 0.5}, surface="metal")
    piece.add(block(3.29, 0.06, 0.02), WHITE, at=(0, 0.87, COUNTER + 0.185), glow=0.3)
    lid = box(3.46, 0.07, 0.46, chamfer=0.014)
    cut(lid, 0, [-0.8, 0, 0.8], lambda face: face.normal.y > 0.9)
    piece.add(lid, (0.60, 0.44, 0.29), at=(0, 0.985, COUNTER), info={"counter": True, "strength": 0.7}, surface="wood")
    top = 1.02
    # The bell.
    piece.add(pin(0.12, 0.03, 8), 0x4A3A34, at=(0.35, top + 0.015, COUNTER + 0.05))
    piece.add(lathe(((0.11, 0.03), (0.1, 0.09), (0.05, 0.14)), 8), 0xD8AC54, at=(0.35, top, COUNTER + 0.05))
    piece.add(pin(0.018, 0.05, 5), 0xD8AC54, at=(0.35, top + 0.16, COUNTER + 0.05))
    # The desk lamp, its shade green glass.
    piece.add(pin(0.1, 0.04, 8, 0.08), BRASS, at=(-1.35, top + 0.02, COUNTER))
    piece.add(line([(-1.35, top, COUNTER), (-1.35, top + 0.36, COUNTER)], 0.018), BRASS)
    piece.add(lathe(((0.21, 0), (0.17, 0.1), (0.06, 0.15)), 8), 0x4CA868, at=(-1.35, top + 0.3, COUNTER), glow=0.9)
    piece.add(pin(0.17, 0.02, 8), 0xFFE0A0, at=(-1.35, top + 0.295, COUNTER), glow=2.0)
    piece.add(pin(0.26, 0.006, 10), 0xD8B070, at=(-1.35, top + 0.003, COUNTER), glow=0.5)
    # The book that everything is written into, and a tray of tags with keys.
    for side in (-1, 1):
        piece.add(block(0.2, 0.03, 0.28), 0xE0D8C4, at=(-0.62 + side * 0.1, top + 0.025, COUNTER), turn=(0, 0, side * 0.08))
    piece.add(block(0.44, 0.015, 0.32), (0.52, 0.27, 0.29), at=(-0.62, top + 0.006, COUNTER), surface="canvas")
    piece.add(block(0.42, 0.04, 0.26), OAK[1], at=(1.0, top + 0.02, COUNTER), surface="wood")
    for i in range(6):
        piece.add(pin(0.04, 0.012, 6), BRASS, at=(0.87 + (i % 3) * 0.13, top + 0.05, COUNTER - 0.06 + (i // 3) * 0.12), vary=0.15)


def build_luggage_office():
    """The storage: lockers along the north, a clerk's place, and the counter along the south."""
    piece = start_building("luggageOffice", paint_office, weathering)
    # The station's tiles came along.
    for column in range(9):
        for row in range(5):
            if (column, row) in ((8, 4), (0, 0)):
                continue
            color = (0.71, 0.69, 0.62) if (column + row) % 2 else (0.38, 0.49, 0.61)
            tile = disc(0.276, 0.276, 4, 0)
            # Two have come loose.
            loose = 0.12 if (column, row) in ((2, 3), (7, 2)) else 0.0
            at = (-1.6 + column * 0.4, 0.012 + loose * 0.05, -0.8 + row * 0.4)
            piece.add(tile, color, at=at, turn=(loose, 0, 0), info={"tile": True, "strength": 0.35}, vary=0.07, surface="canvas")
    add_lockers(piece)
    add_sock(piece, -1.21, 0.72)
    add_growth(piece)
    add_luggage_sign(piece)
    add_office_counter(piece)
    # What didn't fit into the lockers.
    add_suitcase(piece, (-1.5, 1.95, -0.74), (0.56, 0.18, 0.38), (0.58, 0.41, 0.29), 0.15, stickers=((0.03, 0.02, 0.4, (0.72, 0.60, 0.32)),))
    add_suitcase(piece, (-1.45, 2.13, -0.76), (0.42, 0.14, 0.3), (0.47, 0.58, 0.52), -0.2, stickers=((-0.02, 0.05, -0.5, (0.72, 0.37, 0.30)), (0.03, -0.06, 0.2, (0.80, 0.77, 0.68))))
    add_suitcase(piece, (0.09, 1.86, -0.74), (0.6, 0.22, 0.38), (0.63, 0.35, 0.30), -0.1)
    piece.add(pin(0.17, 0.18, 11), (0.76, 0.67, 0.54), at=(0.05, 2.17, -0.76), surface="canvas", smooth=True)
    piece.add(pin(0.185, 0.05, 11), (0.63, 0.36, 0.43), at=(0.05, 2.26, -0.76), turn=(0, 0, 0.05), surface="canvas")
    piece.mark("light", (-1.35, 1.6, COUNTER))
    piece.mark("person", (0, 0, 0.06))
    drop_unseen(piece, (3,))
    return piece


PIECES = [build_luggage_office]
