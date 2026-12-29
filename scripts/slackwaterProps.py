"""What stands around on the decks of Slackwater Row and floats beside them, for `npm run models:slackwater`.

Each has been out in the weather for years. What tells them apart from afar is their outline and one clear colour, as the
decks below are calm.
"""

import math

import bmesh
from mathutils import Matrix, Vector

from slackwaterConduit import prism, sector
from slackwaterDecks import add_bloom
from slackwaterInnsmouth import add_bottle, add_glass, lathe, stroke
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
    cover,
    cut,
    cylinder,
    line,
    mix,
    ramp,
    ring,
    sag,
    steps,
    value_noise,
)
from slackwaterTrades import box, loft, new_piece, sheet, slab, weather
from wornBuildings import add_bush, add_moss
from wornRoofs import add_sunflower
from wornShapes import GRIME, MENDED, POST, add_lashing, board, crooked, recolour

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
    # Grime from the deck, only as far up as boots splash, or all of what is low would be black.
    return mix(color, GRIME, 0.45 * ramp(0.16, 0.0, at.y + 0.05 * value_noise(at, 3, 5)))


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
            panel = cloth(shape, columns, rows, fold, top, bottom, extra.get("lift", 0.0))
            piece.add(panel, band, at=(x, line_y, 0.014), turn=(0, 0, roll), vary=0.03, sway=sway, info={"cloth": True}, surface="canvas", smooth=True)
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


# The terrace of Innsmouth, where whatever washed up became furniture.

WARM = 0xFFB35C
PALE_BULB = 0xFFD9A0
OAK = (0.62, 0.48, 0.33)
DARK_OAK = (0.46, 0.35, 0.25)
CRATE_RED = (0.70, 0.31, 0.27)
CRATE_GREEN = (0.38, 0.56, 0.53)
LEATHER = (0.60, 0.33, 0.28)
WORN_LEATHER = (0.72, 0.47, 0.38)
PAPER = (0.92, 0.88, 0.80)
LAMP_BRASS = (0.78, 0.60, 0.32)
CLEAN = {"strength": 0.15}


def add_tabletop(piece, radius, y, thick, color, count):
    """Round, of boards next to each other that were sawn into a circle together."""
    wide = 2 * radius / count
    for i in range(count):
        left, right = -radius + i * wide + 0.006, -radius + (i + 1) * wide - 0.006
        xs = [left + (right - left) * k / 3 for k in range(4)]
        far = [math.sqrt(max(0.0, radius**2 - x * x)) for x in xs]
        outline = [*((x, z) for x, z in zip(xs, far)), *((x, -z) for x, z in reversed(list(zip(xs, far))))]
        clean = [at for k, at in enumerate(outline) if math.dist(at, outline[k - 1]) > 0.004]
        shape = slab(clean, thick)
        bmesh.ops.rotate(shape, verts=shape.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.pi / 2, 3, "X"))
        piece.add(shape, color, at=(0, y + piece.jitter(0.003), 0), vary=0.1, surface="wood")


def add_ring_mark(piece, x, y, z, radius=0.05):
    """Where a wet glass stood."""
    shape = bmesh.new()
    inner, outer = ([shape.verts.new((math.cos(a) * r, 0, math.sin(a) * r)) for a in (math.tau * i / 9 for i in range(9))] for r in (radius - 0.008, radius))
    for i in range(9):
        k = (i + 1) % 9
        shape.faces.new((inner[i], inner[k], outer[k], outer[i]))
    shape.normal_update()
    for face in shape.faces:
        if face.normal.y < 0:
            face.normal_flip()
    piece.add(shape, (0.45, 0.33, 0.23), at=(x, y, z), info={"lies": True}, vary=0)


def add_card(piece, x, y, z, turn, color):
    piece.add(box(0.09, 0.005, 0.13, chamfer=0), color, at=(x, y, z), turn=(turn, 0, 0), info={"lies": True})


def build_drum_table():
    """A cable drum on its side, with two glasses, a bottle and a candle in a tin."""
    piece = start("drumTable")
    add_tabletop(piece, 0.5, 0.045, 0.06, DARK_OAK, 5)
    # Staves around its core, one of which is missing, and what is left of the cable.
    for i in range(11):
        if i == 3:
            continue
        a = math.tau * i / 11
        piece.add(box(0.128, 0.6, 0.03, chamfer=0), DARK_OAK, at=(math.sin(a) * 0.225, 0.37, math.cos(a) * 0.225), turn=(a, 0, 0), vary=0.14, surface="wood")
    piece.add(cylinder(0.2, 0.2, 0.58, 9, chamfer=0), (0.16, 0.12, 0.10), at=(0, 0.37, 0))
    for i, y in enumerate((0.2, 0.27, 0.34, 0.41, 0.475)):
        piece.add(ring(0.262, 0.036, 14, 5), CRATE_RED, at=(0, y, 0), turn=(y * 9, 0.02 * (i % 2), 0.04), vary=0.05, surface="canvas", smooth=True)
    end = [(0.27, 0.45, 0.1), (0.36, 0.3, 0.2), (0.42, 0.12, 0.26), (0.55, 0.1, 0.34), (0.66, 0.036, 0.42)]
    piece.add(line(end, 0.032, 6), CRATE_RED, surface="canvas", smooth=True)
    add_tabletop(piece, 0.62, 0.7, 0.065, OAK, 6)
    # An iron band holds it, and bolts go through to the bottom.
    piece.add(cylinder(0.085, 0.085, 0.014, 9, chamfer=0), IRON_PALE, at=(0, 0.739, 0), surface="metal")
    for i in range(4):
        a = math.tau * (i + 0.4) / 4
        piece.add(cylinder(0.024, 0.018, 0.02, 6, chamfer=0), OLD_RUST, at=(math.cos(a) * 0.3, 0.742, math.sin(a) * 0.3), info={"lies": True})
    top = 0.735
    add_glass(piece.add, (-0.33, top, 0.2))
    add_glass(piece.add, (0.36, top, 0.12), False)
    add_ring_mark(piece, -0.16, top + 0.007, 0.36)
    add_ring_mark(piece, 0.42, top + 0.007, -0.12)
    add_bottle(piece.add, (0.18, top, -0.3), 0x5E9A58, 0.38, glow=0.15)
    # The candle has run over its tin more than once.
    piece.add(cylinder(0.075, 0.07, 0.08, 9, chamfer=0), (0.60, 0.61, 0.58), at=(-0.05, 0.778, -0.02), surface="metal")
    piece.add(cylinder(0.062, 0.05, 0.05, 8, chamfer=0), PAPER, at=(-0.05, 0.835, -0.02))
    for a, long in ((0.5, 0.05), (2.2, 0.07), (4.0, 0.04)):
        side = Vector((math.cos(a) * 0.074, 0, math.sin(a) * 0.074))
        piece.add(line([Vector((-0.05, 0.82, -0.02)) + side, Vector((-0.05, 0.82 - long, -0.02)) + side], 0.01, 4), PAPER)
    piece.add(ball(0.045), WARM, at=(-0.05, 0.885, -0.02), glow=2.5)
    piece.mark("person", (0.1, 0, -1.2))
    return piece


def add_beer_crate(piece, x, turn, color):
    """With slots to hold it by, and necks of bottles behind them."""
    across = Vector((math.cos(turn), 0, -math.sin(turn)))
    ahead = Vector((math.sin(turn), 0, math.cos(turn)))
    piece.add(box(0.36, 0.42, 0.48, chamfer=0), (0.17, 0.15, 0.15), at=(x, 0.24, 0), turn=(turn, 0, 0))
    for y in (0.06, 0.2, 0.46):
        for side in (-1, 1):
            piece.add(box(0.39, 0.1, 0.035, chamfer=0.008), color, at=Vector((x, y, 0)) + ahead * side * 0.262, turn=(turn, 0, 0), vary=0.06, surface="canvas")
            piece.add(box(0.035, 0.1, 0.5, chamfer=0.008), color, at=Vector((x, y, 0)) + across * side * 0.202, turn=(turn, 0, 0), vary=0.06, surface="canvas")
    for dx in (-1, 1):
        for dz in (-1, 1):
            piece.add(box(0.06, 0.5, 0.06, chamfer=0.01), color, at=Vector((x, 0.25, 0)) + across * dx * 0.192 + ahead * dz * 0.252, turn=(turn, 0, 0), vary=0.04, surface="canvas")
    for i in range(3):
        piece.add(cylinder(0.03, 0.02, 0.13, 6, chamfer=0), (0.36, 0.50, 0.30), at=Vector((x, 0.335, 0)) + across * (i - 1) * 0.1 + ahead * 0.25, vary=0.1)


def build_hatch_table():
    """A ship's hatch cover on two beer crates, in the middle of a card game that nobody won."""
    piece = start("hatchTable")
    add_beer_crate(piece, -0.48, 0.12, CRATE_RED)
    add_beer_crate(piece, 0.48, -0.08, CRATE_GREEN)
    # The cover: planks in a steel frame, which still has its ring.
    frame = (0.50, 0.65, 0.67)
    for z in (-0.44, 0.44):
        piece.add(box(1.72, 0.1, 0.07, chamfer=0.012), frame, at=(0, 0.555, z), info={"rust": 0.45}, surface="metal")
    for x in (-0.825, 0.825):
        piece.add(box(0.07, 0.1, 0.81, chamfer=0.012), frame, at=(x, 0.553, 0), info={"rust": 0.45}, surface="metal")
    for i in range(5):
        color = (0.68, 0.75, 0.70) if i != 3 else (0.72, 0.58, 0.41)
        piece.add(board(1.57, 0.05, 0.158, piece.random), color, at=(0, 0.587 + piece.jitter(0.002), -0.324 + i * 0.162), vary=0.07, surface="wood")
    grip = [(-0.68, 0.61, -0.1), (-0.68, 0.67, -0.085), (-0.68, 0.68, 0), (-0.68, 0.67, 0.085), (-0.68, 0.61, 0.1)]
    piece.add(line(grip, 0.018, 5), LAMP_BRASS, surface="metal", smooth=True, info=CLEAN)
    top = 0.615
    for i, (x, z, turn, red) in enumerate(((0.0, 0.02, 0.2, False), (0.1, 0.07, 0.7, False), (-0.12, -0.05, -0.4, True), (0.42, 0.26, 0.1, True), (0.5, 0.25, -0.2, True), (-0.3, 0.24, 0.3, False), (0.05, -0.12, 1.1, True))):
        add_card(piece, x, top + 0.006 + i * 0.002, z, turn, (0.76, 0.27, 0.24) if red else PAPER)
    # What they played for.
    for x, z, high in ((0.2, 0.0, 3), (0.27, 0.06, 1), (-0.02, 0.2, 2)):
        for i in range(high):
            piece.add(cylinder(0.028, 0.028, 0.01, 8, chamfer=0), LAMP_BRASS, at=(x + piece.jitter(0.004), top + 0.02 + i * 0.0115, z), vary=0.12)
    add_glass(piece.add, (0.62, top, -0.05))
    add_glass(piece.add, (-0.45, top, -0.25))
    add_ring_mark(piece, 0.55, top + 0.007, -0.24)
    add_bottle(piece.add, (0.3, top, -0.25), 0xD08A38, 0.36, glow=0.2)
    # Dinner: a fish, down to the bones.
    x, z = -0.42, 0.12
    piece.add(cylinder(0.12, 0.165, 0.022, 14, chamfer=0), PAPER, at=(x, top + 0.013, z), surface="metal", info={"strength": 0.0})
    bone = (0.62, 0.58, 0.50)
    piece.add(box(0.2, 0.012, 0.014, chamfer=0), bone, at=(x, top + 0.034, z), turn=(0.3, 0, 0))
    for i, long in enumerate((0.05, 0.09, 0.1, 0.075, 0.05)):
        way = Vector((math.cos(0.3), 0, -math.sin(0.3))) * (i - 2) * 0.034
        piece.add(box(0.01, 0.01, long, chamfer=0), bone, at=Vector((x, top + 0.036, z)) + way, turn=(0.55, 0, 0))
    return piece


def build_bucket_stool():
    """A bucket upside down with a cushion tied on."""
    piece = start("bucketStool")
    zinc = (0.66, 0.79, 0.78)
    piece.add(cylinder(0.225, 0.168, 0.4, 14, chamfer=0), zinc, at=(0, 0.2, 0), info={"rust": 0.3}, vary=0.02, surface="metal", smooth=True)
    for y, radius in ((0.014, 0.226), (0.13, 0.208), (0.3, 0.184)):
        piece.add(ring(radius, 0.012, 14, 4), zinc, at=(0, y, 0), info={"rust": 0.4}, surface="metal", smooth=True)
    # Its handle has fallen to one side.
    handle = [(math.cos(a) * 0.236, 0.03 + 0.03 * math.sin(a), 0.03 + math.sin(a) * 0.24) for a in (math.pi * i / 8 for i in range(9))]
    piece.add(line(handle, 0.009, 4), IRON_PALE, surface="metal")

    def plump(sections, color, y):
        shape = lathe(sections, 14)
        piece.add(shape, color, at=(0, y, 0), info={"cloth": True}, vary=0.02, surface="canvas", smooth=True)

    plump(((0.12, 0.0), (0.198, 0.014), (0.215, 0.045), (0.195, 0.078), (0.11, 0.096), (0.02, 0.088)), (0.76, 0.36, 0.36), 0.4)
    piece.add(ball(0.018), PAPER, at=(0, 0.49, 0))
    for a in (0.6, 2.7, 4.8):
        out = Vector((math.cos(a), 0, math.sin(a)))
        piece.add(line([out * 0.2 + Vector((0, 0.42, 0)), out * 0.196 + Vector((0, 0.33, 0)), out * 0.215 + Vector((0.02, 0.26, 0))], 0.009, 4), PAPER)
    return piece


def build_wood_stool():
    """Three boards on four legs that were each cut by eye."""
    piece = start("woodStool")
    for i in range(3):
        across = (i - 1) * 0.118
        spot = (math.sin(0.3) * across, 0.475 + piece.jitter(0.003), math.cos(0.3) * across)
        piece.add(board(0.38 + piece.jitter(0.015), 0.045, 0.11, piece.random), OAK, at=spot, turn=(0.3, 0, 0), vary=0.12, surface="wood")
    feet = []
    for a in (0.8, 2.4, 3.9, 5.5):
        foot = Vector((0.2 * math.cos(a), 0, 0.2 * math.sin(a)))
        feet.append(foot)
        piece.add(crooked(piece, (foot.x * 0.6, 0.455, foot.z * 0.6), foot, 0.026, 0.008), DARK_OAK, vary=0.1, surface="wood", smooth=True)
    for a, b, y in ((0, 1, 0.17), (2, 3, 0.2), (1, 2, 0.25)):
        share = 1 - 0.4 * y / 0.455
        one, other = (feet[i] * share + Vector((0, y, 0)) for i in (a, b))
        piece.add(line([one, other], 0.013, 5), MENDED, vary=0.1, surface="wood")
    # One leg was too short.
    piece.add(box(0.08, 0.02, 0.06, chamfer=0), CRATE_RED, at=(feet[0].x, 0.01, feet[0].z), turn=(0.5, 0, 0))
    add_lashing(piece, tuple(feet[2] * 0.85 + Vector((0, 0.17, 0))), 0.031, 3)
    return piece


def build_cushion(width, height, depth, channels):
    """A padded seat of a car, facing up, sewn into channels from front to back."""
    columns, rows = channels * 4, 4
    shape = bmesh.new()

    def point(u, v):
        round_off = (1 - (2 * u - 1) ** 6) * (1 - (2 * v - 1) ** 6)
        sewn = 0.72 + 0.28 * abs(math.sin(math.pi * channels * u)) ** 0.5
        return ((u - 0.5) * width, height * (0.45 + 0.55 * round_off * sewn), (v - 0.5) * depth)

    grid = [[shape.verts.new(point(c / columns, r / rows)) for r in range(rows + 1)] for c in range(columns + 1)]
    for c in range(columns):
        for r in range(rows):
            shape.faces.new((grid[c][r], grid[c][r + 1], grid[c + 1][r + 1], grid[c + 1][r]))
    rim = [*(grid[c][0] for c in range(columns)), *(grid[columns][r] for r in range(rows)), *(grid[c][rows] for c in range(columns, 0, -1)), *(grid[0][r] for r in range(rows, 0, -1))]
    low = [shape.verts.new((vert.co.x, 0, vert.co.z)) for vert in rim]
    for i in range(len(rim)):
        j = (i + 1) % len(rim)
        shape.faces.new((rim[i], rim[j], low[j], low[i]))
    bmesh.ops.recalc_face_normals(shape, faces=shape.faces)
    return shape


def build_car_bench():
    """The back seat of a car that missed the last ferry, on two sleepers."""
    piece = start("carBench")
    for x in (-0.55, 0.55):
        piece.add(board(0.72, 0.16, 0.2, piece.random), DARK_OAK, at=(x, 0.08, 0), turn=(math.pi / 2 + x * 0.1, 0, 0), vary=0.08, surface="wood")
    piece.add(box(1.7, 0.1, 0.7, chamfer=0.012), (0.30, 0.31, 0.34), at=(0, 0.21, 0), info={"rust": 0.6}, surface="metal")
    leaning = -0.22
    for x in (-0.55, 0, 0.55):
        color = LEATHER if x else WORN_LEATHER
        padded = {"info": {"cloth": True, "strength": 0.5}, "vary": 0.04, "surface": "canvas", "smooth": True}
        piece.add(build_cushion(0.535, 0.18, 0.62, 3), color, at=(x, 0.26, 0.06), **padded)
        back = build_cushion(0.535, 0.17, 0.64, 3)
        piece.add(back, color, at=(x, 0.66, -0.37), turn=(0, math.pi / 2 + leaning, 0), **padded)
        # The shell behind it.
        piece.add(box(0.535, 0.62, 0.03, chamfer=0), (0.24, 0.21, 0.22), at=(x, 0.655, -0.39), turn=(0, leaning, 0))
    for x in (-0.55, 0.55):
        for dx in (-0.06, 0.06):
            piece.add(line([(x + dx, 0.92, -0.43), (x + dx, 1.02, -0.45)], 0.009, 4), IRON_PALE, surface="metal")
        piece.add(build_cushion(0.27, 0.11, 0.18, 2), LEATHER, at=(x, 1.075, -0.49), turn=(0, math.pi / 2 + leaning, 0), info={"cloth": True, "strength": 0.5}, surface="canvas", smooth=True)
    # Tape over a tear, a seat belt that still hangs, and a blanket for when it gets cold.
    for turn in (0.5, -0.4):
        piece.add(box(0.2, 0.006, 0.045, chamfer=0), (0.68, 0.69, 0.66), at=(0.53, 0.443 + 0.004 * (turn > 0), 0.1), turn=(turn, 0, 0), info={"lies": True})
    belt = [(-0.28, 0.45, -0.12), (-0.275, 0.455, 0.1), (-0.272, 0.445, 0.34), (-0.27, 0.36, 0.41), (-0.25, 0.12, 0.43)]
    piece.add(line(belt, 0.02, 4), (0.27, 0.28, 0.32), surface="canvas")
    piece.add(box(0.06, 0.08, 0.02, chamfer=0), (0.62, 0.64, 0.66), at=(-0.25, 0.09, 0.43), surface="metal")

    def draped(u, v):
        """Over the back at the west end, and down onto the seat."""
        path = ((0.62, -0.56), (1.0, -0.55), (1.01, -0.32), (0.75, -0.16), (0.49, -0.07), (0.475, 0.2))
        i = min(int(v * 5), 4)
        y, z = (a + (b - a) * (v * 5 - i) for a, b in zip(path[i], path[i + 1]))
        fold = 0.007 * math.sin(u * 14 + v * 3)
        return (-0.79 + 0.3 * u + 0.03 * math.sin(v * 5), y + 0.018 + fold * (v > 0.75), z + 0.02 + fold * (v <= 0.75))

    piece.add(sheet(draped, 8, 10, 0.01, rim=False), (0.32, 0.55, 0.56), info={"cloth": True}, vary=0, surface="canvas", smooth=True)
    return piece


def build_menu_board():
    """A standing board: a fish in chalk, and what it costs."""
    piece = start("menuBoard")
    lay = Matrix.Translation((0, 0.0, 0.2)) @ Matrix.Rotation(-0.3, 4, "X")

    def add(shape, color, at, **more):
        bmesh.ops.transform(shape, matrix=lay @ Matrix.Translation(at), verts=shape.verts)
        piece.add(shape, color, **more)

    wood = {"surface": "wood", "vary": 0.08}
    slate = (0.21, 0.27, 0.26)
    add(cover(box(0.64, 0.96, 0.03, chamfer=0), piece.starts), slate, (0, 0.6, 0.0), surface="canvas", info={"strength": 0.35})
    for x in (-0.335, 0.335):
        add(cover(box(0.065, 1.16, 0.055, chamfer=0.01), piece.starts), OAK, (x, 0.57, 0), **wood)
    for y, wide in ((1.1, 0.8), (0.11, 0.66)):
        add(cover(box(wide, 0.075, 0.065, chamfer=0.01), piece.starts), OAK, (0, y, 0), **wood)
    # The back, of what was left, and the chain that keeps both apart.
    for x in (-0.3, 0.3):
        piece.add(box(0.06, 1.12, 0.05, chamfer=0.01), DARK_OAK, at=(x, 0.53, -0.32), turn=(0, 0.3, 0), surface="wood")
    for y in (0.3, 0.72):
        piece.add(board(0.6, 0.12, 0.03, piece.random), DARK_OAK, at=(0, y, -0.32 + (y - 0.53) * 0.3), turn=(0, 0.3, 0), surface="wood")
    for x in (-0.31, 0.31):
        piece.add(line(sag((x, 0.4, 0.06), (x, 0.4, -0.34), 0.05, 5), 0.009, 4), IRON_PALE, surface="metal")
    chalk, pink = PAPER, (0.92, 0.62, 0.55)
    drawn = {"info": {"lies": True}, "vary": 0}
    fish = [(-0.22, 0.86), (-0.1, 0.94), (0.06, 0.9), (0.2, 0.78), (0.2, 0.94), (0.06, 0.82), (-0.1, 0.78), (-0.22, 0.86)]
    for i, (a, b) in enumerate(zip(fish, fish[1:])):
        add(stroke(a, b, 0.024), chalk, (0, 0, 0.0175 + 0.002 * (i % 3)), **drawn)
    add(stroke((-0.14, 0.875), (-0.13, 0.875), 0.02), chalk, (0, 0, 0.0175), **drawn)
    for i, (width, price, color) in enumerate(((0.26, 0.08, chalk), (0.2, 0.1, pink), (0.3, 0.06, chalk))):
        y = 0.62 - i * 0.13
        # Written by hand, so in waves.
        steps_ = [(-0.24 + width * k / 5, y + (0.012 if k % 2 else -0.012)) for k in range(6)]
        for k, (a, b) in enumerate(zip(steps_, steps_[1:])):
            add(stroke(a, b, 0.016), color, (0, 0, 0.0175 + 0.002 * (k % 2)), **drawn)
        add(stroke((0.15, y), (0.15 + price, y), 0.036), color, (0, 0, 0.0175), **drawn)
    # The last line is struck through. It was the good one.
    add(stroke((-0.27, 0.35), (0.26, 0.37), 0.014), pink, (0, 0, 0.0225), **drawn)
    # A lantern's hook without its lantern.
    piece.add(line([(0.0, 1.13, -0.12), (0.0, 1.2, -0.1), (0.0, 1.19, -0.05)], 0.01, 4), IRON_PALE, surface="metal")
    return piece


def build_barrel_lantern():
    """A wooden barrel to stand at, with a storm lantern and somebody's glass."""
    piece = start("barrelLantern")
    staves = 13
    profile = ((0.27, 0.0), (0.325, 0.16), (0.352, 0.36), (0.35, 0.56), (0.32, 0.74), (0.28, 0.88))
    for i in range(staves):
        a, b = (math.tau * (i + side) / staves for side in (0.02, 0.98))
        stave = bmesh.new()
        rows = [[stave.verts.new((math.sin(t) * r, y, math.cos(t) * r)) for t in (a, b)] for r, y in profile]
        for (p, q), (s, t) in zip(rows, rows[1:]):
            stave.faces.new((p, q, t, s))
        stave.normal_update()
        piece.add(stave, OAK, vary=0.13, surface="wood", smooth=True)
    piece.add(lathe([(r - 0.012, y * 0.96) for r, y in profile], 10), (0.20, 0.15, 0.11))
    for y, r in ((0.1, 0.312), (0.27, 0.348), (0.63, 0.348), (0.8, 0.312)):
        hoop = cylinder(r, r + (0.006 if y < 0.45 else -0.006), 0.045, 15, chamfer=0)
        piece.add(hoop, (0.36, 0.40, 0.42), at=(0, y, 0), info={"rust": 0.5}, surface="metal", smooth=True)
    add_tabletop(piece, 0.262, 0.872, 0.022, (0.70, 0.56, 0.38), 4)
    # A tap, which has dripped for years.
    piece.add(line([(0.0, 0.2, 0.33), (0.0, 0.2, 0.42), (0.0, 0.16, 0.425)], 0.018, 6), LAMP_BRASS, surface="metal", info=CLEAN)
    piece.add(box(0.06, 0.012, 0.016, chamfer=0), LAMP_BRASS, at=(0.0, 0.226, 0.4))
    x, z, y = -0.04, -0.04, 0.885
    brass = {"surface": "metal", "smooth": True, "info": CLEAN}
    piece.add(lathe(((0.115, 0), (0.12, 0.03), (0.095, 0.07), (0.06, 0.085)), 12), LAMP_BRASS, at=(x, y, z), **brass)
    piece.add(lathe(((0.062, 0), (0.1, 0.055), (0.098, 0.1), (0.055, 0.2)), 10), WARM, at=(x, y + 0.08, z), glow=2.2)
    piece.add(lathe(((0.062, 0), (0.09, 0.02), (0.05, 0.06), (0.045, 0.085), (0.06, 0.1), (0.01, 0.12)), 10), LAMP_BRASS, at=(x, y + 0.275, z), **brass)
    for side in (-1, 1):
        wire = [(x + side * 0.1, y + 0.03, z), (x + side * 0.128, y + 0.12, z), (x + side * 0.122, y + 0.24, z), (x + side * 0.07, y + 0.32, z)]
        piece.add(line(wire, 0.01, 5), LAMP_BRASS, **brass)
    handle = [(x + math.cos(a) * 0.12, y + 0.24 + math.sin(a) * 0.24, z - 0.02) for a in (math.pi * i / 8 for i in range(9))]
    piece.add(line(handle, 0.007, 4), IRON_PALE, surface="metal")
    add_glass(piece.add, (0.15, y, 0.1))
    add_ring_mark(piece, 0.02, y + 0.004, 0.17)
    piece.mark("light", (0, 1.5, 0))
    piece.mark("person", (0.95, 0, -0.1))
    return piece


def build_terrace_lights():
    """Two masts, 9 m apart along x so that nothing stands before the bar, with big bulbs in Innsmouth's
    colours on one long wire. One has gone out."""
    piece = start("terraceLights")
    tops = []
    for x, height, tilt in ((-4.5, 3.4, 0.05), (4.5, 3.3, -0.04)):
        foot, top = Vector((x + tilt * height / 2, 0.02, 0)), Vector((x - tilt * height / 2, height, 0))
        # Each stands in half a drum of concrete, wedged with stones.
        piece.add(cylinder(0.245, 0.235, 0.3, 12, chamfer=0), (0.36, 0.45, 0.47), at=(x + tilt * height / 2, 0.15, 0), info={"rust": 0.55}, surface="metal", smooth=True)
        piece.add(ring(0.243, 0.014, 12, 4), IRON_PALE, at=(x + tilt * height / 2, 0.295, 0), surface="metal")
        piece.add(cylinder(0.225, 0.225, 0.02, 10, chamfer=0), (0.56, 0.55, 0.52), at=(x + tilt * height / 2, 0.285, 0), surface="canvas")
        piece.add(crooked(piece, foot, top, 0.06, 0.035, sides=8), (0.56, 0.44, 0.31), surface="wood", smooth=True)
        for share, turns in ((0.42, 4), (0.97, 3)):
            at = foot.lerp(top, share)
            add_lashing(piece, tuple(at), 0.066 - 0.012 * share, turns)
        cap = foot.lerp(top, 0.995)
        piece.add(ball(0.05), LAMP_BRASS, at=cap + Vector((0, 0.03, 0)), surface="metal", info=CLEAN)
        tops.append(Vector((top.x, height - 0.1, 0)))
        # A stay to the deck's edge, away from the terrace.
        out = 1 if x > 0 else -1
        piece.add(line([Vector((top.x, height - 0.2, 0)), Vector((x + out * 0.34, 0.3, -0.05))], 0.01, 4), ROPE)
    colors = (PALE_BULB, WARM, 0xFF7A60)
    wire = sag(*tops, 0.75, steps=14)
    swing = Sway((0, 3.3, 0), LAMP_SWAY * 0.6, 0.9, along_x=True)
    piece.add(line(wire, 0.012, 3), 0x1E1E20, sway=swing)
    for i, at in enumerate(wire[1:-1]):
        dead = i == 9
        bulb = Sway((at.x, 3.3, 0), LAMP_SWAY * 0.6, 0.9)
        piece.add(cylinder(0.038, 0.032, 0.075, 7, chamfer=0), IRON_PAINT, at=at - Vector((0, 0.05, 0)), sway=bulb, surface="metal")
        color = 0x7A7670 if dead else colors[i * 2 % 3]
        glass = lathe(((0.03, 0.0), (0.075, 0.035), (0.09, 0.085), (0.07, 0.135), (0.034, 0.17)), 9)
        piece.add(glass, color, at=at - Vector((0, 0.245, 0)), glow=0 if dead else 2.2, sway=bulb)
    piece.mark("light", (0, 2.5, 0))
    return piece


# Around the cabins of Home.


def build_bench():
    """Two planks on beer crates, with a cushion, a blanket that somebody left, and their cup of tea."""
    piece = start("bench")
    for x, color in ((-0.6, CRATE_RED), (0.6, CRATE_GREEN)):
        turn = x * 0.14
        piece.add(box(0.31, 0.36, 0.27, chamfer=0), (0.17, 0.15, 0.15), at=(x, 0.19, 0), turn=(turn, 0, 0))
        across, ahead = Vector((math.cos(turn), 0, -math.sin(turn))), Vector((math.sin(turn), 0, math.cos(turn)))
        for y in (0.05, 0.18, 0.33):
            for side in (-1, 1):
                piece.add(box(0.352, 0.085, 0.03, chamfer=0), color, at=Vector((x, y, 0)) + ahead * side * 0.15, turn=(turn, 0, piece.jitter(0.02)), vary=0.08, surface="canvas")
                piece.add(box(0.03, 0.085, 0.3, chamfer=0), color, at=Vector((x, y, 0)) + across * side * 0.172, turn=(turn, 0, 0), vary=0.08, surface="canvas")
    wood = {"vary": 0.1, "surface": "wood"}
    for z, long, color in ((-0.112, 1.76, OAK), (0.108, 1.84, (0.68, 0.53, 0.37))):
        plank = board(long, 0.06, 0.205, piece.random)
        cut(plank, 0, [-0.4, 0.4], lambda _face: True)
        for vert in plank.verts:
            # It has given way under those who sat there.
            vert.co.y -= 0.022 * (1 - min(1, abs(vert.co.x) / 0.6))
        piece.add(plank, color, at=(0, 0.42 + piece.jitter(0.003), z), turn=(piece.jitter(0.012), 0, 0), **wood)
    for x in (-0.68, 0.64):
        piece.add(crooked(piece, (x, 0.3, -0.225), (x + piece.jitter(0.03), 0.95, -0.31), 0.032, 0.015, 6), DARK_OAK, smooth=True, **wood)
        add_lashing(piece, (x, 0.78, -0.285), 0.045, 3, (0, 0.1, 0))
    piece.add(board(1.72, 0.17, 0.045, piece.random), OAK, at=(0, 0.79, -0.235), turn=(0, -0.13, 0.018), **wood)
    padded = {"info": {"cloth": True, "strength": 0.5}, "vary": 0.04, "surface": "canvas", "smooth": True}
    piece.add(build_cushion(0.43, 0.15, 0.37, 2), (0.84, 0.62, 0.30), at=(-0.5, 0.445, 0.0), turn=(0.12, 0, 0), **padded)

    def draped(u, v):
        """Over the back, and down onto the seat."""
        path = ((0.62, -0.31), (0.895, -0.29), (0.9, -0.22), (0.62, -0.15), (0.47, -0.08), (0.462, 0.16))
        i = min(int(v * 5), 4)
        y, z = (a + (b - a) * (v * 5 - i) for a, b in zip(path[i], path[i + 1]))
        fold = 0.007 * math.sin(u * 13 + v * 3)
        return (0.36 + 0.36 * u + 0.03 * math.sin(v * 5), y + 0.014 + fold * (v > 0.75), z + 0.02 + fold * (v <= 0.75))

    for start_row, end_row, color in ((0, 4, (0.72, 0.40, 0.44)), (4, 5, PAPER), (5, 9, (0.72, 0.40, 0.44)), (9, 10, PAPER)):
        piece.add(sheet(draped, 7, 10, 0.01, top=start_row, bottom=end_row, rim=False), color, info={"cloth": True}, vary=0, surface="canvas", smooth=True)
    piece.add(cylinder(0.042, 0.05, 0.1, 9, chamfer=0), PAPER, at=(0.1, 0.5, 0.06), vary=0)
    piece.add(cylinder(0.04, 0.04, 0.008, 9, chamfer=0), (0.48, 0.29, 0.16), at=(0.1, 0.549, 0.06))
    piece.add(ring(0.028, 0.008, 7, 3), PAPER, at=(0.152, 0.5, 0.07), turn=(0.3, math.pi / 2, 0), vary=0)
    return piece


def add_bucket(piece, x, z, low, high, tall, color):
    """With two hoops and earth in it, a little out of true."""
    lean = (0, piece.jitter(0.03), piece.jitter(0.04))
    piece.add(lathe(((low, 0), (high, tall), (high - 0.02, tall), (high - 0.028, tall - 0.04)), 12), color, at=(x, 0, z), turn=lean, info={"rust": 0.15, "strength": 0.2}, vary=0.02, surface="metal", smooth=True)
    for share in (0.12, 0.98):
        piece.add(ring(low + (high - low) * share + 0.002, 0.011, 12, 3), color, at=(x, tall * share, z), turn=lean, surface="metal", info={"strength": 0.2})
    piece.add(cylinder(high - 0.026, high - 0.026, 0.02, 12, chamfer=0), (0.30, 0.23, 0.18), at=(x, tall - 0.035, z), turn=lean, surface="canvas")


def build_bucket_plants():
    """A sunflower that has outgrown its bucket, tomatoes on canes, and herbs in a cooking pot, with the watering can that keeps
    them all going."""
    piece = start("bucketPlants")
    add_bucket(piece, -0.42, -0.05, 0.15, 0.195, 0.34, (0.40, 0.62, 0.68))
    add_bucket(piece, 0.2, -0.12, 0.17, 0.215, 0.32, (0.80, 0.48, 0.32))
    add_bucket(piece, -0.08, 0.32, 0.155, 0.175, 0.18, (0.74, 0.76, 0.72))
    add_bush(piece, (-0.08, 0.17, 0.32), 0.19, 0xC0A0E0, 10, 5)
    add_sunflower(piece, (-0.42, 0.3, -0.05), 1.02, 0.1, 0.24, Sway((-0.42, 0.3, -0.05), 0.03, 0.6))
    tops = []
    for x, z in ((0.08, -0.22), (0.33, -0.2), (0.21, 0.02)):
        tops.append(Vector((0.2 + (x - 0.2) * 0.2 + piece.jitter(0.02), 1.12 + piece.jitter(0.06), -0.12 + (z + 0.12) * 0.2)))
        piece.add(crooked(piece, (x, 0.28, z), tops[-1], 0.013, 0.012, 5), MENDED, surface="wood")
    add_lashing(piece, (0.2, 1.0, -0.12), 0.036, 3)
    for y, size in ((0.32, 0.23), (0.52, 0.2), (0.72, 0.17), (0.9, 0.12)):
        add_bush(piece, (0.2, y, -0.12), size, None, 6)
        for i in range(2 if y < 0.8 else 0):
            a = 0.5 + i * 1.5 + y * 2
            piece.add(cylinder(0.03, 0.042, 0.06, 7, chamfer=0), 0xD8452E if (i + round(y * 10)) % 3 else 0xE89A40, at=(0.2 + math.cos(a) * size * 0.75, y + 0.07, -0.12 + math.sin(a) * size * 0.75), turn=(0, 0.2, 0))
    brass = (0.84, 0.68, 0.32)
    look = {"surface": "metal", "info": {"strength": 0.2}}
    can = Matrix.Translation((0.52, 0, 0.28)) @ Matrix.Rotation(-0.5, 4, "Y")

    def add(shape, color, smooth=False, vary=0.02):
        shape.transform(can)
        piece.add(shape, color, vary=vary, smooth=smooth, **look)

    add(lathe(((0.13, 0), (0.135, 0.03), (0.115, 0.2), (0.1, 0.22)), 11), brass, True)
    add(line([(0.1, 0.06, 0), (0.18, 0.15, 0), (0.28, 0.27, 0)], 0.02, 6), brass, True)
    rose = cylinder(0.02, 0.055, 0.05, 8, chamfer=0)
    rose.transform(Matrix.Translation((0.295, 0.285, 0)) @ Matrix.Rotation(-0.75, 4, "Z"))
    add(rose, (0.74, 0.56, 0.26))
    add(line([(-0.11, 0.05, 0), (-0.2, 0.12, 0), (-0.19, 0.24, 0), (-0.08, 0.31, 0), (0.06, 0.24, 0)], 0.013, 5), (0.74, 0.56, 0.26))
    return piece


def build_toy_boat():
    """A child's harbour: a zinc tub of the glowing sea, and a boat with a paper sail in it."""
    piece = start("toyBoat")
    zinc = {"surface": "metal", "info": {"strength": 0.2}}
    # Outside, over its rim, and down inside as far as one sees.
    piece.add(lathe(((0.4, 0), (0.43, 0.08), (0.5, 0.3), (0.535, 0.315), (0.53, 0.335), (0.47, 0.32), (0.455, 0.22)), 16), (0.68, 0.76, 0.76), vary=0.02, smooth=True, **zinc)
    for radius, y in ((0.428, 0.06), (0.478, 0.21)):
        piece.add(ring(radius, 0.013, 16, 3), (0.62, 0.70, 0.70), at=(0, y, 0), turn=(0, 0.01, 0), **zinc)
    for i in range(12):
        a, b = math.tau * i / 12, math.tau * (i + 1) / 12
        for n, (inner, outer) in enumerate(((0, 0.24), (0.24, 0.462))):
            bright = piece.random.uniform(0.3, 0.6) + (0.15 if n == 0 else 0)
            color = mix((0.12, 0.54, 0.36), (0.32, 0.82, 0.54), piece.random.random())
            piece.add(sector(inner, outer, a, b, 0.24), color, glow=bright)
    for side in (-1, 1):
        # One handle stands, the other hangs.
        piece.add(ring(0.075, 0.014, 9, 4), (0.62, 0.70, 0.70), at=(side * 0.545, 0.25 + 0.04 * side, 0), turn=(math.pi / 2, math.pi / 2, 0.3 * side), **zinc)
    boat = Matrix.Translation((0.04, 0.24, 0.03)) @ Matrix.Rotation(0.5, 4, "Y") @ Matrix.Rotation(0.06, 4, "Z")
    sway = Sway(boat @ Vector((0, -0.1, 0)), 0.09, 0.8)

    def add(shape, color, **look):
        if look.get("surface"):
            cover(shape, piece.starts)
        shape.transform(boat)
        piece.add(shape, color, sway=sway, **look)

    # Carved from one block, with a knife that was too large.
    for bottom, height, grow, color in ((0, 0.06, 0.0, (0.90, 0.86, 0.76)), (0.06, 0.05, 0.012, CRATE_RED)):
        outline = [(-0.22 - grow, -0.085 - grow), (0.1, -0.09 - grow), (0.2, -0.05 - grow), (0.28 + grow, 0), (0.2, 0.05 + grow), (0.1, 0.09 + grow), (-0.22 - grow, 0.085 + grow)]
        hull = prism(outline, height, 0.006)
        hull.transform(Matrix.Translation((0, bottom, 0)))
        add(hull, color, surface="wood")
    deck = prism([(-0.19, -0.06), (0.09, -0.06), (0.2, 0), (0.09, 0.06), (-0.19, 0.06)], 0.012, 0)
    deck.transform(Matrix.Translation((0, 0.11, 0)))
    add(deck, OAK, surface="wood")
    cabin = box(0.1, 0.06, 0.08, chamfer=0.006)
    cabin.transform(Matrix.Translation((-0.12, 0.15, 0)))
    add(cabin, (0.42, 0.62, 0.68), surface="wood")
    add(line([(0.03, 0.11, 0), (0.02, 0.35, 0), (0.035, 0.58, 0)], 0.012, 5), DARK_OAK, surface="wood")
    add(line([(0.03, 0.18, 0), (-0.22, 0.2, 0.02)], 0.008, 4), DARK_OAK, surface="wood")
    # A page out of a school book, full of wind.
    for way in (1, -1):
        sail = bmesh.new()
        rows = []
        for i in range(4):
            t = i / 3
            y, wide = 0.2 + 0.34 * t, 0.22 * (1 - t) + 0.005
            rows.append([sail.verts.new((0.018 - wide * s, y, 0.045 * math.sin(math.pi * s * 0.8) * (1 - t) + 0.003 * way)) for s in (0, 0.5, 1)])
        for here, there in zip(rows, rows[1:]):
            for i in (0, 1):
                corners = (here[i + 1], here[i], there[i], there[i + 1])
                sail.faces.new(corners[::way])
        add(sail, 0xF0E0C0, glow=0.3)
        flag = bmesh.new()
        flag.faces.new([flag.verts.new((x, y, 0.003 * way)) for x, y in ((0.035, 0.6), (0.035, 0.53), (0.15, 0.55))[:: -way]])
        add(flag, (0.90, 0.72, 0.30))
    # The next one of the fleet, folded from paper, waits on the deck.
    paper = Matrix.Translation((0.62, 0, 0.42)) @ Matrix.Rotation(-0.6, 4, "Y")
    for side in (-1, 1):
        fold = bmesh.new()
        bow, stern, low, high, top = ((0.18, 0.09, 0), (-0.18, 0.09, 0), (0, 0.0, 0.05 * side), (0, 0.075, 0.075 * side), (0, 0.19, 0))
        for corners in ((bow, high, low), (high, stern, low), (bow, top, high), (top, stern, high)):
            corners = [Vector(corner) for corner in corners]
            normal = (corners[1] - corners[0]).cross(corners[2] - corners[0])
            fold.faces.new([fold.verts.new(corner) for corner in (corners if normal.z * side > 0 else corners[::-1])])
        fold.transform(paper)
        piece.add(fold, PAPER, vary=0.05)
    return piece


def build_rain_barrel():
    """A blue barrel under a downpipe, which comes from the eaves of the cabin behind it: a gutter's end at 2.4 m. Bricks under it,
    a ladle on it."""
    piece = start("rainBarrel")
    for x, z in ((-0.15, -0.08), (0.14, -0.1), (-0.13, 0.15), (0.16, 0.13)):
        piece.add(box(0.21, 0.12, 0.17, chamfer=0.01), (0.72, 0.44, 0.36), at=(x, 0.06, z), turn=(piece.jitter(0.2), 0, 0), vary=0.14, surface="canvas")
    blue, iron = (0.30, 0.53, 0.68), (0.66, 0.68, 0.65)
    # Staves, which the sun has bleached one by one, bent around what they hold.
    count = 13
    body = ((0.25, 0), (0.31, 0.22), (0.328, 0.42), (0.31, 0.64), (0.27, 0.84))
    for i in range(count):
        a, b = math.tau * (i + 0.03) / count, math.tau * (i + 0.97) / count
        stave = bmesh.new()
        end = 0.84 + piece.random.uniform(-0.012, 0.02)
        rows = [[stave.verts.new((math.sin(c) * radius, min(y, end) if y < 0.84 else end, math.cos(c) * radius)) for c in (a, b)] for radius, y in body]
        rows.append([stave.verts.new((math.sin(c) * 0.232, end, math.cos(c) * 0.232)) for c in (a, b)])
        rows.append([stave.verts.new((math.sin(c) * 0.236, 0.74, math.cos(c) * 0.236)) for c in (a, b)])
        for here, there in zip(rows, rows[1:]):
            stave.faces.new((here[0], here[1], there[1], there[0]))
        piece.add(stave, blue, at=(0, 0.12, 0), vary=0.12, surface="wood")
    piece.add(cylinder(0.235, 0.235, 0.74, 11, chamfer=0), (0.12, 0.17, 0.20), at=(0, 0.5, 0))
    for y, radius in ((0.09, 0.281), (0.27, 0.32), (0.6, 0.319), (0.76, 0.292)):
        piece.add(ring(radius, 0.014, 14, 4), iron, at=(0, 0.12 + y, 0), turn=(0, piece.jitter(0.015), piece.jitter(0.015)), surface="metal", info={"strength": 0.2, "rust": 0.2})
    piece.add(cylinder(0.236, 0.236, 0.01, 13, chamfer=0), (0.46, 0.68, 0.74), at=(0, 0.9, 0))
    # Three lengths of pipe that were never the same width, tied to a post.
    pipe = [(0.02, 1.06, -0.02), (0.03, 1.26, -0.14), (0.02, 1.4, -0.24), (0.045, 1.82, -0.235), (0.02, 2.3, -0.24)]
    for i, (radius, start_at, end_at) in enumerate(((0.056, 0, 3), (0.05, 2, 4), (0.055, 3, 5))):
        piece.add(line(pipe[start_at:end_at], radius, 8), ((0.72, 0.74, 0.69), (0.66, 0.44, 0.32), (0.72, 0.74, 0.69))[i], surface="metal", smooth=True, info={"strength": 0.2})
    for at in (pipe[2], pipe[3]):
        piece.add(ring(0.062, 0.014, 9, 4), iron, at=at, turn=(0, 0.1, piece.jitter(0.1)), surface="metal", info={"strength": 0.2})
    add_lashing(piece, (0.03, 2.1, -0.24), 0.062, 3)
    piece.add(lathe(((0.055, 0), (0.115, 0.1), (0.125, 0.16)), 8), (0.72, 0.74, 0.69), at=(0.02, 2.28, -0.24), turn=(0, 0, 0.05), surface="metal", info={"strength": 0.2})
    # The ladle, the tap with a rag on it, and moss where it drips.
    piece.add(line([(0.1, 0.92, 0.1), (0.24, 1.0, 0.18), (0.37, 1.03, 0.26)], 0.012, 5), (0.62, 0.64, 0.64), surface="metal")
    piece.add(lathe(((0.02, 0), (0.055, 0.02), (0.06, 0.055)), 8), (0.62, 0.64, 0.64), at=(0.08, 0.9, 0.09), surface="metal")
    piece.add(line([(0, 0.36, 0.29), (0, 0.36, 0.38), (0, 0.31, 0.39)], 0.02, 6), LAMP_BRASS, surface="metal")
    piece.add(line([(-0.05, 0.4, 0.36), (0.05, 0.4, 0.36)], 0.012, 4), LAMP_BRASS)
    for x, y, z, size in ((0.05, 0.12, 0.27, 0.05), (-0.18, 0.12, 0.22, 0.045), (0.12, 0.97, -0.2, 0.035)):
        add_moss(piece, (x, y, z), size)
    # A frog has moved in.
    green = (0.52, 0.72, 0.34)
    frog = Vector((-0.21, 0.97, 0.13))
    body = loft([(-0.075, 0, 0.02, 0.03), (-0.03, 0.012, 0.05, 0.062), (0.04, 0.03, 0.042, 0.055), (0.08, 0.03, 0.015, 0.03)], 7)
    piece.add(body, green, at=frog, turn=(-1.0, 0, 0.15), vary=0.02)
    for side in (-1, 1):
        across = Vector((math.cos(-1.0 + math.pi / 2), 0, -math.sin(-1.0 + math.pi / 2))) * side
        ahead = Vector((math.cos(-1.0), 0, -math.sin(-1.0)))
        piece.add(cylinder(0.017, 0.012, 0.024, 6, chamfer=0), 0xE8E0A0, at=frog + ahead * 0.045 + across * 0.032 + Vector((0, 0.08, 0)), vary=0)
        piece.add(line([frog - ahead * 0.05 + across * 0.05, frog - ahead * 0.0 + across * 0.085 + Vector((0, 0.03, 0)), frog - ahead * 0.02 + across * 0.09 - Vector((0, 0.03, 0))], 0.016, 4), green, vary=0.02)
    return piece


PIECES = [
    build_coiled_rope,
    build_lamp_post,
    build_fire_barrel,
    build_washing_line,
    build_low_rail,
    build_floating_crate,
    build_drum_table,
    build_hatch_table,
    build_bucket_stool,
    build_wood_stool,
    build_car_bench,
    build_menu_board,
    build_barrel_lantern,
    build_terrace_lights,
    build_bench,
    build_bucket_plants,
    build_toy_boat,
    build_rain_barrel,
]
