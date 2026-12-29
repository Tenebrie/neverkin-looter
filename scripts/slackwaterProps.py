"""What stands around on the decks of Slackwater Row and floats beside them, for `npm run models:slackwater`.

Each has been out in the weather for years. What tells them apart from afar is their outline and one clear colour, as the
decks below are calm.
"""

import math

import bmesh
from mathutils import Matrix, Vector

from slackwaterDecks import add_bloom
from slackwaterKit import (
    CLOTH_SWAY,
    LAMP_SWAY,
    ROPE,
    SEA,
    Sway,
    add_peg,
    ball,
    build_shirt,
    build_sock,
    build_towel,
    build_trousers,
    cloth,
    cylinder,
    line,
    mix,
    ramp,
    ring,
    steps,
    value_noise,
)
from slackwaterTrades import box, new_piece, weather
from wornShapes import MENDED, POST, add_grime, add_lashing, board, crooked, recolour

IRON_PAINT = (0.27, 0.36, 0.40)
IRON_PALE = (0.36, 0.45, 0.48)
OLD_RUST = (0.45, 0.27, 0.18)
RAIL_PAINT = (0.70, 0.71, 0.67)
SOOT = (0.16, 0.13, 0.12)


def paint(piece, part, at, normal, color, middle):
    info = piece.infos[part]
    if "cloth" in info:
        # Bleached where the sun reaches it, and heavy with water towards its hem.
        value = 1.03 + 0.1 * value_noise(at, 2.2, 9) - 0.1 * ramp(1.7, 1.2, at.y)
        return tuple(c * value for c in color)
    color = weather(piece, part, at, normal, color, middle)
    if "scorched" in info:
        # Fire has burnt the paint off around its mouth.
        color = mix(color, OLD_RUST, 0.8 * ramp(0.45, 0.8, at.y + 0.14 * value_noise(at, 4, 2)))
        color = mix(color, SOOT, 0.7 * ramp(0.82, 0.97, at.y + 0.05 * value_noise(at, 6, 4)))
    if "afloat" in info:
        # Weed below, and pale salt where it dries.
        return mix(color, (0.24, 0.36, 0.26), 0.8 * ramp(SEA + 0.3, SEA + 0.05, at.y + 0.08 * value_noise(at, 3, 7)))
    return add_grime(color, at)


def weathering(piece, part, at, _normal):
    info = piece.infos[part]
    if "afloat" in info:
        return 1.0, ramp(SEA + 0.5, SEA + 0.1, at.y)
    return info.get("strength", 1.0), 0.6 * ramp(0.2, 0.0, at.y)


def start(name, ground=0.0):
    piece = new_piece(name, ground=ground)
    piece.paint = paint
    piece.weathering = weathering
    return piece


def add_coil(piece, x, z, radius, turns, thick=0.034):
    """A rope laid down in a spiral, the way one learns it: from the outside in, and once more on top."""
    points = []
    sides = 11
    for i in range(round(turns * sides) + 1):
        a = math.tau * i / sides
        layer = min(1, i / (turns * sides))
        far = radius * (1 - 0.4 * layer) + 0.012 * math.sin(a * 2.3)
        points.append((x + math.cos(a) * far, thick + 0.15 * layer + 0.008 * math.sin(a * 3.1), z + math.sin(a) * far))
    piece.add(line(points, thick, 5), ROPE, vary=0.03, surface="canvas", smooth=True)


def build_coiled_rope():
    piece = start("coiledRope")
    add_coil(piece, 0, 0, 0.35, 3.4)
    tail = [(0.34, 0.036, 0.03), (0.44, 0.036, 0.2), (0.6, 0.036, 0.32), (0.76, 0.036, 0.3), (0.86, 0.036, 0.18)]
    piece.add(line(tail, 0.034, 5), ROPE, vary=0.03, surface="canvas", smooth=True)
    # Its end is whipped with red yarn, so that it doesn't fray.
    piece.add(line([(0.83, 0.036, 0.22), (0.86, 0.036, 0.18)], 0.04, 6), (0.68, 0.30, 0.25))
    return piece


def build_lamp_post():
    """A ship's pipe with an arm, and a lantern hanging from it to the east."""
    piece = start("lampPost")
    piece.add(box(0.36, 0.05, 0.36), IRON_PAINT, at=(0, 0.025, 0), info={"rust": 0.6}, surface="metal")
    for x in (-0.13, 0.13):
        for z in (-0.13, 0.13):
            piece.add(cylinder(0.026, 0.02, 0.03, 6, chamfer=0), OLD_RUST, at=(x, 0.06, z), info={"lies": True})
    # Two lengths, with a flange in between.
    piece.add(cylinder(0.068, 0.06, 1.1, 8, chamfer=0), IRON_PAINT, at=(0, 0.58, 0), info={"rust": 0.45}, surface="metal", smooth=True)
    piece.add(cylinder(0.056, 0.048, 1.9, 8, chamfer=0), IRON_PAINT, at=(0, 2.05, 0), info={"rust": 0.25}, surface="metal", smooth=True)
    for y, wide, tall in ((0.07, 0.1, 0.05), (1.12, 0.09, 0.045), (2.99, 0.062, 0.05)):
        piece.add(cylinder(wide, wide * 0.92, tall, 8, chamfer=0), IRON_PALE, at=(0, y, 0), surface="metal")
    arm = [(0, 2.93, 0), (0.3, 2.965, 0), (0.6, 2.95, 0)]
    piece.add(line(arm, 0.028, 6), IRON_PAINT, surface="metal", smooth=True)
    scroll = [(0.03, 2.45, 0), (0.13, 2.66, 0), (0.3, 2.83, 0), (0.46, 2.93, 0)]
    piece.add(line(scroll, 0.018, 5), IRON_PALE, surface="metal", smooth=True)
    # The lantern swings from its hook.
    swing = Sway((0.52, 2.95, 0), LAMP_SWAY, 1)
    cage = {"sway": swing, "surface": "metal"}
    piece.add(line([(0.52, 2.95, 0), (0.52, 2.78, 0)], 0.012), IRON_PAINT, sway=swing)
    piece.add(cylinder(0.07, 0.03, 0.07, 6, chamfer=0), IRON_PALE, at=(0.52, 2.79, 0), **cage)
    piece.add(cylinder(0.21, 0.06, 0.12, 6, chamfer=0), IRON_PAINT, at=(0.52, 2.705, 0), info={"rust": 0.4}, **cage)
    piece.add(cylinder(0.105, 0.135, 0.29, 6, chamfer=0), 0xFFC070, at=(0.52, 2.5, 0), glow=2.2, sway=swing)
    for i in range(6):
        a = math.tau * (i + 0.5) / 6
        out = Vector((math.cos(a), 0, math.sin(a)))
        bar = line([Vector((0.52, 2.35, 0)) + out * 0.112, Vector((0.52, 2.65, 0)) + out * 0.142], 0.012, 3)
        piece.add(bar, IRON_PAINT, sway=swing)
    piece.add(cylinder(0.12, 0.13, 0.035, 6, chamfer=0), IRON_PAINT, at=(0.52, 2.335, 0), **cage)
    # A cable, tied to the post, and a rag that somebody left.
    piece.add(line([(0.066, 2.9, 0.03), (0.082, 1.5, 0.05), (0.07, 0.3, 0.06), (0.3, 0.02, 0.3)], 0.014), 0x1E1E20)
    for y in (0.75, 1.75):
        add_lashing(piece, (0, y, 0), 0.075, 2)
    piece.mark("light", (0.52, 2.5, 0))
    return piece


def build_fire_barrel():
    """A drum with holes punched in, on two bricks, embers in its mouth, tins beside it."""
    piece = start("fireBarrel")
    for x in (-0.15, 0.15):
        piece.add(box(0.22, 0.1, 0.42), (0.55, 0.34, 0.27), at=(x, 0.05, 0), turn=(x, 0, 0), surface="canvas")
    drum = (0.30, 0.40, 0.42)
    # In rings, so that it can be scorched towards its mouth.
    for low, high in ((0.1, 0.34), (0.34, 0.64), (0.64, 0.8), (0.8, 0.95)):
        side = cylinder(0.3, 0.3, high - low, 14, chamfer=0)
        side.normal_update()
        bmesh.ops.delete(side, geom=[f for f in side.faces if abs(f.normal.y) > 0.5], context="FACES")
        piece.add(side, drum, at=(0, (low + high) / 2, 0), vary=0, info={"scorched": True}, surface="metal", smooth=True)
    for y in (0.115, 0.36, 0.64, 0.945):
        piece.add(ring(0.302, 0.017, 14, 4), drum, at=(0, y, 0), info={"scorched": True}, vary=0.02, surface="metal", smooth=True)
    for i in range(7):
        angle = i / 7 * math.tau + 0.2
        y = 0.34 if i % 2 else 0.6
        piece.add(cylinder(0.042, 0.042, 0.016, 7, chamfer=0), 0xFF7A30, at=(math.sin(angle) * 0.3, y, math.cos(angle) * 0.3), turn=(angle, math.pi / 2, 0), glow=1.6)
    piece.add(cylinder(0.28, 0.28, 0.04, 12, chamfer=0), 0xFF6A20, at=(0, 0.9, 0), glow=1.2)
    for i in range(5):
        angle = i / 5 * math.tau
        piece.add(ball(0.06), 0xFF9A40, at=(math.cos(angle) * 0.13, 0.94, math.sin(angle) * 0.13), glow=2.5)
    # What burns next: ends of planks that reach out of it.
    for a, b in (((0.12, 0.8, -0.1), (0.27, 1.16, -0.2)), ((-0.1, 0.8, -0.05), (-0.3, 1.1, -0.14))):
        piece.add(crooked(piece, a, b, 0.032, 0.0, sides=4), POST, info={"scorched": True}, surface="wood")
    for x, z, color in ((0.5, 0.25, (0.60, 0.60, 0.57)), (0.58, 0.05, (0.62, 0.34, 0.26)), (0.42, -0.2, (0.36, 0.50, 0.48))):
        piece.add(cylinder(0.05, 0.05, 0.11, 8, chamfer=0), color, at=(x, 0.055, z), vary=0.1, surface="metal")
    piece.mark("light", (0, 1.4, 0))
    piece.mark("flame", (0, 0.9, 0))
    return piece


def hang(piece, x, line_y, roll, panels, sway, pegs):
    """Panels of one garment, pegged to the line at x, tilted to follow it."""
    for shape, columns, rows, fold, color, extra in panels:
        for top, bottom, band in extra.get("bands") or [(0, rows, color)]:
            sheet = cloth(shape, columns, rows, fold, top, bottom, extra.get("lift", 0.0))
            piece.add(sheet, band, at=(x, line_y, 0.014), turn=(0, 0, roll), vary=0.03, sway=sway, info={"cloth": True}, surface="canvas", smooth=True)
    for peg in pegs:
        add_peg(piece, x + peg * math.cos(roll), line_y + peg * math.sin(roll), sway)


def build_washing_line():
    """Two posts 5 m apart along x, with clothes on a line that sags under them: a shirt, trousers,
    a towel and a pair of odd socks, all moving slowly in the wind."""
    piece = start("washingLine")
    post = 2.12
    for x in (-2.4, 2.4):
        piece.add(box(0.3, 0.05, 0.3), IRON_PAINT, at=(x, 0.025, 0), info={"rust": 0.5}, surface="metal")
        piece.add(crooked(piece, (x, 0.04, 0), (x + piece.jitter(0.02), 2.2, 0), 0.05, 0.02, sides=7), POST, surface="wood", smooth=True)
        piece.add(board(0.5, 0.05, 0.06, piece.random), MENDED, at=(x, 2.14, 0), turn=(math.pi / 2, 0, 0), surface="wood")
        add_lashing(piece, (x, 2.09, 0), 0.058, 3)
    clothes = [
        (-1.55, *recolour(build_shirt(1), ((0.45, 0.64, 0.76), (0.70, 0.80, 0.83), (0.36, 0.53, 0.66))), 1.0),
        (-0.62, *recolour(build_trousers(2), ((0.72, 0.56, 0.34), (0.82, 0.66, 0.40))), 1.3),
        (0.42, *build_towel(3), 1.1),
        (1.28, *build_sock(4, (0.68, 0.33, 0.29), (0.80, 0.74, 0.62)), 0.2),
        (1.52, *build_sock(5, (0.33, 0.56, 0.53), (0.76, 0.52, 0.30)), 0.2),
    ]

    def height(x):
        """The line sags a little by itself, and more under each piece of clothing."""
        t = (x + 2.4) / 4.8
        y = post - 0.14 * 4 * t * (1 - t)
        # Each peg pulls the line down into a kink, with straight line between.
        for at, _panels, pegs, _fold, weight in clothes:
            for peg in pegs:
                middle = (at + peg + 2.4) / 4.8
                tent = t / middle if t < middle else (1 - t) / (1 - middle)
                y -= 0.05 * weight / len(pegs) * tent
        return y

    swing = Sway((0, post, 0), CLOTH_SWAY, 0.55, along_x=True)
    stops = sorted({-2.4, 2.4, *steps(-2.4, 2.4, 0.3), *(at + peg for at, _, pegs, _, _ in clothes for peg in pegs)})
    piece.add(line([(x, height(x), 0) for x in stops], 0.008), 0xB0A890, sway=swing)
    for at, panels, pegs, _fold, _weight in clothes:
        left, right = at + pegs[0], at + pegs[-1]
        roll = math.atan2(height(right) - height(left), right - left) if right > left else 0
        hang(piece, at, (height(left) + height(right)) / 2 - 0.005, roll, panels, swing, pegs)
    return piece


def build_low_rail():
    """A steel rail along a deck's edge, 3 m long and half a metre high. Something once leaned on it."""
    piece = start("lowRail")
    for x in (-1.42, 0.0, 1.42):
        piece.add(box(0.16, 0.025, 0.12, chamfer=0), IRON_PALE, at=(x, 0.012, 0), info={"rust": 0.6}, surface="metal")
        piece.add(cylinder(0.032, 0.03, 0.52, 7, chamfer=0), RAIL_PAINT, at=(x, 0.27, 0), turn=(0, 0.06 if x == 0 else 0, 0), info={"rust": 0.4}, surface="metal", smooth=True)
    bent = [(-1.5, 0.53, 0), (-0.9, 0.53, 0), (-0.3, 0.53, 0), (0.05, 0.52, 0.02), (0.35, 0.5, 0.05), (0.6, 0.488, 0.062), (0.8, 0.49, 0.06), (1.0, 0.505, 0.035), (1.2, 0.53, 0.01), (1.5, 0.53, 0)]
    piece.add(line(bent, 0.036, 7), RAIL_PAINT, vary=0, info={"rust": 0.5}, surface="metal", smooth=True)
    piece.add(line([(-1.42, 0.28, 0), (-0.5, 0.276, 0), (0.5, 0.28, 0), (1.42, 0.28, 0)], 0.022, 6), RAIL_PAINT, vary=0.03, info={"rust": 0.45}, surface="metal", smooth=True)
    # Whoever ties up here has left a rope's end on it.
    add_lashing(piece, (-0.78, 0.53, 0), 0.042, 4, turn=(0, 0, math.pi / 2))
    piece.add(line([(-0.78, 0.5, 0.035), (-0.8, 0.36, 0.06), (-0.77, 0.24, 0.05)], 0.012, 4), ROPE, surface="canvas", sway=Sway((-0.78, 0.5, 0.035), 0.08, 0.7))
    return piece


def build_floating_crate():
    """A crate that somebody lost, afloat on one corner, 1 m wide, with a bottle that rides along."""
    piece = start("floatingCrate", ground=None)
    bob = Sway((0, -1.0, 0), 0.04, 0.5, stiff=True)
    lean = (0.5, 0.16, -0.22)
    turn = Matrix.Rotation(lean[0], 3, "Y") @ Matrix.Rotation(lean[1], 3, "X") @ Matrix.Rotation(lean[2], 3, "Z")
    wood, pale = (0.62, 0.52, 0.39), (0.72, 0.61, 0.46)
    afloat = {"afloat": True}

    def put(shape, color, at, vary=0.08):
        piece.add(shape, color, at=Vector((0, -0.52, 0)) + turn @ Vector(at), turn=lean, vary=vary, sway=bob, info=afloat, surface="wood")

    put(box(0.78, 0.6, 0.68, chamfer=0), (0.25, 0.22, 0.20), (0, 0, 0))
    for i in range(4):
        # One has come off, and shows how dark it is inside.
        if i != 2:
            put(turn_board(0.175, 0.035, 0.72, piece), wood, (-0.3 + i * 0.2, 0.325, 0))
    for z in (-0.3, 0.3):
        put(board(0.84, 0.03, 0.09, piece.random), pale, (0, 0.357, z))
    for i in range(3):
        put(board(0.8, 0.17, 0.03, piece.random), wood, (0, 0.2 - i * 0.2, 0.36))
        for x in (-0.41, 0.41):
            put(turn_board(0.03, 0.17, 0.7, piece), wood, (x, 0.2 - i * 0.2, 0))
    bottle = (0.42, 0.68, 0.50)
    piece.add(cylinder(0.055, 0.055, 0.24, 9, chamfer=0), bottle, at=(0.85, -0.42, 0.35), turn=(0.6, 0.2, 1.25), sway=bob)
    piece.add(cylinder(0.05, 0.022, 0.12, 9, chamfer=0), bottle, at=(0.72, -0.37, 0.43), turn=(0.6, 0.2, 1.25), sway=bob)
    add_bloom(piece, ((-0.55, 0.35, 0.22), (-0.35, 0.55, 0.16)), ((-0.5, 0.38, 0.08),))
    return piece


def turn_board(width, height, length, piece):
    """A board along z."""
    shape = board(length, height, width, piece.random)
    bmesh.ops.rotate(shape, verts=shape.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"))
    return shape


PIECES = [
    build_coiled_rope,
    build_lamp_post,
    build_fire_barrel,
    build_washing_line,
    build_low_rail,
    build_floating_crate,
]
