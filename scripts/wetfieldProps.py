"""The props of Wetfield, the drowned shopping mall, see docs/lastSale.md: what stands on its floors, in its water, and in
the one window that is lit. Built with the shapes of `slackwaterKit.py`, by `npm run models:wetfield`.

Nothing but the signposts shines in their colours, or in red, because those say something. The tubes of the signposts are a
neutral white, and the game gives them their colours. Parts with `glass` are drawn as panes that one sees through.
"""

import math

import bmesh
from mathutils import Vector

from harbourProps import strokes
from harbourWalls import polygon
from slackwaterConduit import Nest
from slackwaterInnsmouth import lathe
from slackwaterKit import ball, box, cylinder, line, ring, sag
from wetfieldWalls import (
    ALGAE, COPPER, FRAME, LILAC, MINT, MINT_CORE, PANE, PINK, PINK_CORE, ROSE, SAGE, SEAM, STEEL, VOID, WATER,
    add_ragged, add_shards, add_tube, new_piece,
)

CLEAN = {"clean": True}
GLASS = {"clean": True, "glass": True}
GLAZING = (0.45, 0.70, 0.68)
LIT_GLAZING = (0.75, 0.98, 0.95)
PALE = (0.68, 0.64, 0.66)
BLACK = (0.09, 0.10, 0.12)
SKIN = ((0.60, 0.56, 0.56), (0.66, 0.62, 0.61), (0.52, 0.49, 0.51))
CREAM = (0.80, 0.70, 0.56)
WARM = 0xFFE9C4
SOIL = (0.13, 0.11, 0.10)
DEAD = ((0.40, 0.33, 0.18), (0.33, 0.29, 0.17), (0.46, 0.37, 0.20), (0.27, 0.28, 0.16))
BARK = (0.34, 0.27, 0.23)
TERRACOTTA = (0.50, 0.38, 0.34)
STEP = 0xA6EC62
TABLE = ((0.60, 0.57, 0.58), (0.55, 0.59, 0.57), (0.64, 0.60, 0.61), (0.58, 0.61, 0.59), (0.62, 0.58, 0.59), (0.53, 0.56, 0.55))
BENCH = ((0.57, 0.50, 0.51), (0.51, 0.55, 0.53))


def both(bm):
    """Every face from behind as well, for leaves and cloth."""
    for face in list(bm.faces):
        bm.faces.new([bm.verts.new(v.co) for v in reversed(face.verts)])
    return bm


def stack(sections, sides=8, turn=0.0):
    """Ellipses on top of each other, joined and closed: each (y, x, z, half width, half depth), from the bottom up."""
    bm = bmesh.new()
    rings = []
    for y, x, z, wide, deep in sections:
        angles = [math.tau * (i + 0.5) / sides + turn for i in range(sides)]
        rings.append([bm.verts.new((x + wide * math.sin(a), y, z + deep * math.cos(a))) for a in angles])
    for low, up in zip(rings, rings[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((low[i], low[j], up[j], up[i]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    return bm


def limb(points, radii, sides=5):
    """A tapering arm or leg through points."""
    bm = bmesh.new()
    points = [Vector(p) for p in points]
    rings = []
    for i, (point, radius) in enumerate(zip(points, radii)):
        along = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        side = along.cross(Vector((0, 0, 1)) if abs(along.z) < 0.9 else Vector((1, 0, 0))).normalized()
        up = side.cross(along)
        rings.append([
            bm.verts.new(point + (side * math.cos(a) + up * math.sin(a)) * radius)
            for a in (math.tau * (j + 0.5) / sides for j in range(sides))
        ])
    for here, there in zip(rings, rings[1:]):
        for j in range(sides):
            k = (j + 1) % sides
            bm.faces.new((here[j], here[k], there[k], there[j]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


# The lamps.


def add_post(piece, high):
    piece.add(cylinder(0.24, 0.2, 0.1, 8), ROSE[2], at=(0, 0.05, 0))
    piece.add(box(0.1, high, 0.1, chamfer=0.015), SAGE[1], at=(0, high / 2 + 0.05, 0))
    piece.add(cylinder(0.05, 0.12, 0.07, 8, chamfer=0), STEEL, at=(0, high + 0.07, 0))


def build_signpost_way():
    """This way: a tall post with two arrows of neon above each other, which are arrows from every side."""
    piece = new_piece("signpostWay")
    add_post(piece, 1.05)
    for turn in (0, math.pi / 2):
        nest = Nest(piece, turn=(turn, 0, 0))
        for y in (1.5, 1.86):
            nest.add(line([(-0.36, y - 0.26, 0), (0, y + 0.1, 0), (0.36, y - 0.26, 0)], 0.065, 5), 0xFFFAF0, glow=2.4, info=CLEAN)
    piece.add(line([(0, 1.1, 0), (0, 1.94, 0)], 0.022, 4), STEEL)
    piece.mark("light", (0, 1.85, 0))
    return piece


def build_signpost_side():
    """There is something in here: a low post with a ring of neon that lies on it, like the lid of a round bin."""
    piece = new_piece("signpostSide")
    add_post(piece, 0.8)
    piece.add(ring(0.38, 0.065, 10, 5), 0xFFFAF0, at=(0, 1.12, 0), glow=2.4, info=CLEAN)
    for i in range(3):
        a = math.tau * i / 3 + 0.4
        piece.add(line([(0, 0.92, 0), (math.cos(a) * 0.38, 1.1, math.sin(a) * 0.38)], 0.018, 3), STEEL)
    piece.mark("light", (0, 1.4, 0))
    return piece


# Plants.


def add_fronds(nest, count, length, droop, colors, rng, width=0.24, lift=0.35):
    """The dead leaves of a palm from its top, folded along their middle and torn at the ends."""
    for i in range(count):
        a = math.tau * i / count + rng.uniform(-0.25, 0.25)
        far = length * rng.uniform(0.8, 1.1)
        bend = droop * rng.uniform(0.8, 1.2)
        spots = [(0.0, 0.0, 0.05), (0.32, lift * 0.75, 1.0), (0.68, lift * 0.45 - bend * 0.35, 0.85), (1.0, -bend, 0.0)]
        bm = bmesh.new()
        rows = []
        for t, y, wide in spots:
            half = width * wide / 2
            rows.append([bm.verts.new((x, y * far - abs(x) * 0.5, t * far)) for x in (-half, 0, half)])
        for low, up in zip(rows, rows[1:]):
            for k in range(2):
                bm.faces.new((low[k], up[k], up[k + 1], low[k + 1]))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        nest.add(both(bm), colors[i % len(colors)], turn=(a, 0, 0), vary=0.12)


def build_planter():
    """A square planter with a palm that nobody waters, in the one place with enough water."""
    piece = new_piece("planter")
    half, high = 0.78, 0.62
    for turn in range(4):
        nest = Nest(piece, turn=(turn * math.pi / 2, 0, 0))
        shape = polygon([(-half, 0, half), (half * 0.2, 0, half), (-half * 0.3, high, half), (-half, high, half)])
        nest.add(shape, ROSE[(turn + 1) % 4], vary=0)
        shape = polygon([(half * 0.2, 0, half), (half, 0, half), (half, high, half), (-half * 0.3, high, half)])
        nest.add(shape, ROSE[turn % 4], vary=0)
        nest.add(box(half * 2 + (0.08 if turn % 2 else -0.24), 0.1, 0.16, chamfer=0), LILAC[1], at=(0, high + 0.03, half - 0.04), vary=0.04)
    piece.add(polygon([(-half, high - 0.06, half), (half, high - 0.06, half), (half, high - 0.06, -half), (-half, high - 0.06, -half)]), SOIL, vary=0)
    trunk = [(0, 0.5, 0), (0.05, 1.1, 0.03), (0.16, 1.62, 0.02), (0.2, 2.0, 0)]
    piece.add(limb(trunk, (0.11, 0.08, 0.065, 0.08), 6), BARK)
    add_fronds(Nest(piece, trunk[-1]), 8, 1.05, 0.75, DEAD, piece.random, lift=0.4)
    for x, z in ((-0.42, 0.4), (0.4, -0.35), (-0.35, -0.42)):
        add_fronds(Nest(piece, (x, high - 0.06, z)), 4, 0.42, 0.25, (ALGAE, DEAD[3]), piece.random, 0.12, 0.9)
    add_ragged(Moved(piece, (0, 0, half + 0.012)), -half, half, 0, 0.26, 0, 0.5)
    return piece


class Moved:
    """A piece for functions that only add parts to it, all of them somewhere else."""

    def __init__(self, piece, at=(0, 0, 0), turn=(0, 0, 0)):
        self.nest = Nest(piece, at, turn)
        self.random = piece.random
        self.jitter = piece.jitter

    def add(self, *args, **more):
        self.nest.add(*args, **more)


def build_upside_down_palm():
    """A potted palm that hangs upside down from nothing. The Bloom saw it in the water and took that for the palm."""
    piece = new_piece("upsideDownPalm")
    nest = Nest(piece, (0, 3.35, 0), (0, math.pi, 0))
    nest.add(lathe(((0.26, 0), (0.4, 0.5), (0.44, 0.5), (0.44, 0.6), (0.36, 0.6)), 7), TERRACOTTA, vary=0)
    nest.add(limb([(0, 0.5, 0), (0.06, 1.0, 0), (0.02, 1.5, 0.04)], (0.09, 0.07, 0.07), 5), BARK)
    inner = Nest(piece)
    inner.matrix = nest.matrix.copy()
    # Its leaves hang the way they should, and so they reach up around it.
    add_fronds(Nest(piece, (-0.02, 1.86, -0.04)), 9, 1.15, 0.62, (SAGE[1], (0.33, 0.45, 0.25), (0.40, 0.50, 0.27)), piece.random, 0.3, 0.5)
    for i in range(3):
        a = math.tau * i / 3 + 0.4
        piece.add(line([(math.cos(a) * 0.36, 2.8, math.sin(a) * 0.36), (0, 2.2, 0)], 0.012, 3), COPPER)
    piece.ground = None
    return piece


# The mannequins. Their hands are empty, which tells everyone that they are only that.


def add_figure_stand(nest):
    nest.add(cylinder(0.27, 0.25, 0.035, 8, chamfer=0), STEEL, at=(0, 0.018, 0), vary=0)
    nest.add(line([(0, 0.03, -0.05), (0, 0.9, -0.05)], 0.018, 4), STEEL)


def build_figure_stand():
    """What a Doorbuster walks off."""
    piece = new_piece("figureStand")
    add_figure_stand(piece)
    return piece


def add_mannequin(piece, arms, lean=0.0, head=0.0, at=(0, 0, 0), turn=0.0, stand=True, skin=SKIN, wearing=None, sits=False):
    """1.85 m, facing +z. `arms` has points for each arm from the shoulder on, left as seen from the front first."""
    nest = Nest(piece, at, (turn, 0, 0))
    base = 0.0
    if stand:
        add_figure_stand(nest)
    if not sits:
        for side in (-1, 1):
            knee = 0.07 * side + (0.03 if side > 0 else 0)
            nest.add(limb([(side * 0.085, 0.95, 0), (knee, 0.5, 0.03), (side * 0.06, 0.09, -0.02), (side * 0.065, 0.045, 0.1)], (0.1, 0.066, 0.036, 0.03)), skin[0], vary=0.03)
    body = [
        (0.86, 0, 0, 0.12, 0.09), (0.98, 0, 0, 0.17, 0.115), (1.18, lean * 0.3, 0, 0.115, 0.085),
        (1.38, lean * 0.7, 0.015, 0.165, 0.105), (1.49, lean, 0, 0.2, 0.08), (1.54, lean, 0, 0.07, 0.055), (1.62, lean, 0.005, 0.05, 0.048),
    ]
    nest.add(stack(body, 7), skin[1], vary=0.02)
    skull = [(-0.02, 0, 0.012, 0.055, 0.06), (0.07, 0, 0.02, 0.088, 0.1), (0.17, 0, 0.0, 0.092, 0.105), (0.26, 0, -0.02, 0.05, 0.06)]
    if head is not None:
        nest.add(stack(skull, 6), skin[1], at=(lean, 1.61, 0), turn=(head, 0.0, 0.0), vary=0.02)
    for side, points in zip((-1, 1), arms):
        whole = [(side * 0.19 + lean, 1.47, 0), *points]
        radii = [0.05, 0.042, 0.03, 0.022][: len(whole)]
        nest.add(limb(whole, radii), skin[2] if side < 0 else skin[0], vary=0.03)
    if wearing:
        coat = [(0.42 if not sits else 0.7, 0, 0, 0.27, 0.2), (0.95, 0, 0, 0.2, 0.14), (1.18, lean * 0.3, 0, 0.14, 0.11), (1.4, lean * 0.8, 0.01, 0.2, 0.125), (1.51, lean, 0, 0.2, 0.085), (1.53, lean, 0, 0.09, 0.07)]
        nest.add(stack(coat, 7), wearing, vary=0.02)
    return nest


def build_mannequin_waiting():
    """Its arms at its sides, as they come from the box."""
    piece = new_piece("mannequinWaiting")
    add_mannequin(piece, ([(-0.25, 1.18, -0.02), (-0.24, 0.92, 0.06), (-0.23, 0.8, 0.08)], [(0.26, 1.2, -0.03), (0.27, 0.94, 0.05), (0.26, 0.82, 0.08)]), head=0.0)
    return piece


def build_mannequin_listening():
    """One hand behind its ear."""
    piece = new_piece("mannequinListening")
    add_mannequin(piece, ([(-0.25, 1.18, -0.03), (-0.22, 0.93, 0.07), (-0.2, 0.81, 0.09)], [(0.38, 1.33, 0.08), (0.2, 1.62, 0.08), (0.14, 1.72, 0.06)]), lean=0.05, head=-0.25)
    return piece


def build_mannequin_longing():
    """One hand held out, for something that never came."""
    piece = new_piece("mannequinLonging")
    add_mannequin(piece, ([(-0.27, 1.22, 0.1), (-0.22, 1.24, 0.38), (-0.2, 1.27, 0.5)], [(0.29, 1.21, -0.08), (0.17, 1.02, 0.05), (0.12, 1.0, 0.12)]), lean=-0.02, head=0.1)
    return piece


# Escalators. They go down towards +z from the back edge of their cells.

SLOPE = math.tan(math.radians(31))


def add_escalator(piece, x, width, back, front, going=-1, flat=0.7, floor=0.0, landing=0.0, lit=False):
    """One moving stair from z = `back` to `front`, down if `going` is -1 and up if it is 1. `landing` is flat at the far end.
    With `lit`, its steps still glow, but only under water."""
    run = 0.42
    half = width / 2
    belt = half - 0.17
    count = int((front - back - flat - landing) / run)

    def level(z):
        return floor + going * SLOPE * max(0.0, min(z, front - landing) - back - flat)

    piece.add(polygon([(x - half, floor + 0.012, back + flat), (x + half, floor + 0.012, back + flat), (x + half, floor + 0.012, back), (x - half, floor + 0.012, back)]), STEEL, vary=0)
    for i in range(5):
        z = back + 0.12 + i * 0.11
        piece.add(polygon([(x - belt, floor + 0.016, z + 0.03), (x + belt, floor + 0.016, z + 0.03), (x + belt, floor + 0.016, z), (x - belt, floor + 0.016, z)]), BLACK, vary=0, info=CLEAN)
    rise = SLOPE * run
    for i in range(count + 1):
        z0 = back + flat + i * run
        z1 = min(z0 + run, front)
        if z1 - z0 < 0.05:
            break
        y = floor + going * rise * (i + (1 if going > 0 else 0))
        if z0 >= front - landing - 0.01:
            break
        top = y if going > 0 else y - rise
        piece.add(polygon([(x - belt, top, z1), (x + belt, top, z1), (x + belt, top, z0), (x - belt, top, z0)]), (0.15, 0.17, 0.19), vary=0.05, info=CLEAN)
        riser = [(x - belt, top, z0), (x + belt, top, z0), (x + belt, top + rise, z0), (x - belt, top + rise, z0)]
        if going < 0:
            piece.add(polygon(riser), (0.08, 0.09, 0.11), vary=0, info=CLEAN)
        # A line along each step. Nothing is seen through black water but light, so what glows below lies on top of it.
        edge = z1 if going < 0 else z0 + 0.065
        deep = WATER - top
        if deep > 0 and not lit:
            continue
        at = WATER + 0.02 if deep > 0 else top + 0.006
        inset = 0.06 + deep * 0.12 if deep > 0 else 0.0
        nosing = [(x - belt + inset, at, edge), (x + belt - inset, at, edge), (x + belt - inset, at, edge - 0.065), (x - belt + inset, at, edge - 0.065)]
        glow = max(0.12, 0.95 - deep * 0.85) if deep > 0 else 0.0
        piece.add(polygon(nosing), STEP if deep > 0 else SAGE[1], glow=glow, vary=0, info=CLEAN)
    # The sides: a dark body, a pane, and the belt that one holds on to.
    marks = [back + 0.12, back + flat, front - landing - 0.05]
    if landing:
        marks.append(front - 0.1)
    for side in (-1, 1):
        inner, outer = x + side * belt, x + side * half
        for a, b in zip(marks, marks[1:]):
            ya, yb = level(a), level(b)
            deep = 0.42
            for at, sign in ((inner, -side), (outer, side)):
                quad = [(at, ya - deep, a), (at, yb - deep, b), (at, yb + 0.22, b), (at, ya + 0.22, a)]
                piece.add(polygon(quad if sign < 0 else quad[::-1]), SAGE[2] if at == outer else BLACK, vary=0)
            top = [(x + side * belt, ya + 0.22, a), (x + side * belt, yb + 0.22, b), (x + side * half, yb + 0.22, b), (x + side * half, ya + 0.22, a)]
            piece.add(polygon(top if side > 0 else top[::-1]), PALE, vary=0)
            middle = (inner + outer) / 2
            pane = [(middle, ya + 0.22, a), (middle, yb + 0.22, b), (middle, yb + 0.88, b), (middle, ya + 0.88, a)]
            piece.add(polygon(pane), LIT_GLAZING, vary=0, info=GLASS)
        middle = (inner + outer) / 2
        rail = [(middle, level(z) + 0.92, z) for z in marks]
        start = [(middle, floor + 0.3, back + 0.08), (middle, floor + 0.62, back - 0.0 + 0.01), (middle, floor + 0.85, back + 0.04)]
        piece.add(line([*start, *rail], 0.045, 5), BLACK, vary=0, info=CLEAN)
    # Closed, with a cord across, as this was the only way anybody thought of to stop the sea.
    if going < 0:
        for side in (-1, 1):
            piece.add(cylinder(0.035, 0.03, 0.8, 5, chamfer=0), COPPER, at=(x + side * (belt - 0.08), 0.4, back + 0.2), vary=0)
        piece.add(line(sag((x - belt + 0.08, 0.76, back + 0.2), (x + belt - 0.08, 0.76, back + 0.2), 0.16, 5), 0.022, 3), ROSE[3], vary=0)


def build_escalator():
    """A pair of them, 4 m wide and 6 m long, that goes down into the water."""
    piece = new_piece("escalator")
    for x in (-0.95, 0.95):
        add_escalator(piece, x, 1.7, -3, 3)
    piece.add(box(0.2, 0.3, 0.7, chamfer=0), SAGE[2], at=(0, 0.02, -2.65), vary=0)
    piece.ground = None
    return piece


def build_escalator_narrow():
    """A single one, 2 m wide and 4 m long."""
    piece = new_piece("escalatorNarrow")
    add_escalator(piece, 0, 1.7, -2, 2, flat=0.5, lit=True)
    piece.ground = None
    return piece


def build_escalator_to_nowhere():
    """Goes up from the floor, and ends in the air. Somebody has put a sign there that says to mind the step."""
    piece = new_piece("escalatorToNowhere")
    # Built towards +z and turned around, so that one looks up its steps.
    around = Moved(piece, (0, 0, 0), (math.pi, 0, 0))
    for x in (-0.92, 0.92):
        add_escalator(around, x, 1.7, -2, 1.8, going=1, flat=0.6, landing=0.35)
    for x in (-1.6, -0.15, 0.15, 1.6):
        piece.add(box(0.12, 1.4, 0.12, chamfer=0), STEEL, at=(x, 0.7, -1.45), vary=0)
    # Where it was torn off.
    for i in range(7):
        x = -1.6 + i * 0.53
        long = piece.random.uniform(0.15, 0.4)
        piece.add(line([(x, 1.55, -1.7), (x + piece.jitter(0.1), 1.5, -1.8 - long)], 0.025, 3), COPPER)
    return piece


# What is for sale, and what one sells it with.


def add_garment(piece, x, y, long, wide, color, tone=0):
    """A coat on a hanger, seen from the side as it hangs on a rail along x."""
    rng = piece.random
    lean = rng.uniform(-0.05, 0.05)
    half = wide / 2
    shape = [
        (y, x, 0, 0.025, half * 0.35), (y - 0.09, x, 0, 0.05, half), (y - long * 0.55, x + lean * 0.5, 0, 0.055, half * 0.86),
        (y - long, x + lean, 0, 0.075, half * 1.02),
    ]
    piece.add(stack(shape[::-1], 6, math.pi / 6), color, vary=0.05)


def build_clothes_rack():
    """4 m of rail, half empty. What is left are the colours that nobody wanted."""
    piece = new_piece("clothesRack")
    colors = (ROSE[1], SAGE[1], LILAC[1], ROSE[2], CREAM, SAGE[2])
    for side, high, xs in ((-0.42, 1.5, (-1.55, -1.38, -1.2, 0.3, 0.46, 0.66, 1.5)), (0.42, 1.22, (-0.9, -0.72, 0.95, 1.14, 1.32))):
        around = Moved(piece, (0, 0, side))
        around.add(line([(-1.8, high, 0), (1.8, high, 0)], 0.028, 4), COPPER, vary=0)
        for x in (-1.75, 1.75):
            around.add(box(0.05, high, 0.05, chamfer=0), STEEL, at=(x, high / 2, 0), vary=0)
            around.add(box(0.07, 0.05, 0.75, chamfer=0), STEEL, at=(x, 0.05, 0), vary=0)
        for i, x in enumerate(xs):
            add_garment(around, x, high - 0.03, piece.random.uniform(0.7, 1.0), piece.random.uniform(0.5, 0.62), colors[(i + (side > 0)) % 6])
        for x in (-0.45, -0.1, 0.12) if side < 0 else (-0.3, 0.4):
            around.add(line([(x, high - 0.12, -0.2), (x, high - 0.01, 0), (x, high - 0.12, 0.2)], 0.013, 3), COPPER)
    return piece


def add_trolley(piece, x, isFirst=False, z=0.0):
    """One of a row, pushed into the next, facing +x."""
    low, high = 0.42, 0.95
    nest = Nest(piece, (x, 0, z))
    wire = PALE
    # The basket is wider at the top and towards its back.
    back = [(-0.42, high, 0.31), (-0.42, high, -0.31), (-0.36, low, -0.24), (-0.36, low, 0.24)]
    tip = [(0.48, high - 0.06, 0.22), (0.48, high - 0.06, -0.22), (0.36, low + 0.04, -0.17), (0.36, low + 0.04, 0.17)]
    nest.add(both(polygon([back[0], back[3], tip[3], tip[0]])), (0.56, 0.59, 0.60), vary=0.04)
    nest.add(both(polygon([back[1], tip[1], tip[2], back[2]])), (0.56, 0.59, 0.60), vary=0.04)
    nest.add(polygon([back[3], back[2], tip[2], tip[3]][::-1]), (0.46, 0.49, 0.50), vary=0)
    if isFirst:
        nest.add(both(polygon([tip[0], tip[3], tip[2], tip[1]])), (0.60, 0.63, 0.64), vary=0)
    for side in (0, 1):
        nest.add(line([back[side], tip[side]], 0.022, 3), wire)
        a, b = (0, 3) if side == 0 else (1, 2)
        for t in (0.35, 0.7) if isFirst else (0.5,):
            start, end = Vector(back[a]).lerp(Vector(back[b]), t), Vector(tip[a]).lerp(Vector(tip[b]), t)
            nest.add(line([start, end], 0.012, 3), wire)
    nest.add(line([tip[0], tip[1]], 0.022, 3), wire)
    nest.add(line([(-0.5, high + 0.07, 0.3), (-0.5, high + 0.07, -0.3)], 0.035, 4), ROSE[1])
    for side in (-0.26, 0.26):
        nest.add(line([(-0.5, high + 0.07, side), (-0.3, 0.16, side * 0.9), (0.42, 0.14, side * 0.75)], 0.02, 3), STEEL)
        for at in (-0.28, 0.4) if side > 0 else ():
            nest.add(cylinder(0.065, 0.065, 0.04, 5, chamfer=0), BLACK, at=(at, 0.065, side * 0.85), turn=(0, math.pi / 2, 0), vary=0)


def build_parked_trolleys():
    """2 m of a row that goes on, of trolleys that are pushed into each other. They are only parked."""
    piece = new_piece("parkedTrolleys")
    for z in (-0.45, 0.45):
        for i in range(3):
            add_trolley(piece, -0.68 + i * 0.667, z=z)
    return piece


def build_parked_trolleys_end():
    """The end of a row. The last one has been given something."""
    piece = new_piece("parkedTrolleysEnd")
    for z, count in ((-0.45, 3), (0.45, 2)):
        for i in range(count):
            add_trolley(piece, -0.68 + i * 0.667, isFirst=i == count - 1, z=z)
    add_bag(piece, (0.02, 0.5, 0.45), 0.2, ROSE[1], 0.3)
    return piece


def build_table_island():
    """4 by 4 m of a canteen: two long tables with their benches, which are part of them. Two dozen people sat here."""
    piece = new_piece("tableIsland")
    half, deep = 1.86, 0.42
    for side, z in enumerate((-0.98, 0.98)):
        nest = Nest(piece, (0, 0, z), (math.pi * side, 0, 0))
        nest.add(box(half * 2, 0.07, deep * 2, chamfer=0.015), ROSE[2], at=(0, 0.745, 0), vary=0)
        # Their tops are cut into shards, as the floor is.
        edge = half - 0.02
        cuts = ((-edge, -edge), (-0.9 + side * 0.4, -0.5 + side * 0.4), (0.75 - side * 0.3, 0.3 - side * 0.3), (edge, edge))
        for i, ((a, c), (b, d)) in enumerate(zip(cuts, cuts[1:])):
            face = [(a, 0.785, deep - 0.03), (b, 0.785, deep - 0.03), (d, 0.785, 0.03 - deep), (c, 0.785, 0.03 - deep)]
            nest.add(polygon(face), TABLE[i + side * 3], vary=0.02)
        for x in (-1.25, 1.25):
            nest.add(box(0.12, 0.7, 0.5, chamfer=0), STEEL, at=(x, 0.36, 0), vary=0)
            nest.add(box(0.08, 0.07, 1.5, chamfer=0), STEEL, at=(x, 0.16, 0), vary=0)
            for out in (-0.7, 0.7):
                nest.add(box(0.06, 0.28, 0.06, chamfer=0), STEEL, at=(x, 0.3, out), vary=0)
        for i, out in enumerate((-0.74, 0.74)):
            nest.add(box(half * 2 - 0.1, 0.07, 0.3, chamfer=0.012), BENCH[(i + side) % 2], at=(0, 0.46, out), vary=0)
        # What was left on them.
        x = -0.8 if side else 0.7
        nest.add(box(0.42, 0.03, 0.3, chamfer=0), CREAM, at=(x, 0.8, 0.12), turn=(0.35, 0, 0), vary=0)
        nest.add(cylinder(0.05, 0.065, 0.14, 6, chamfer=0), ROSE[1], at=(x - 0.08, 0.87, 0.1), vary=0)
        nest.add(cylinder(0.05, 0.065, 0.14, 6, chamfer=0), CREAM, at=(-x * 1.4, 0.86, -0.2), vary=0)
    return piece


def build_counter():
    """2 m of a counter, with trays that are still stacked for the evening."""
    piece = new_piece("counter")
    add_shards(piece, -1, 0, 1, 0.92, SAGE, ((0.2, 0.0, 0.45, 1.0), (0.6, 1.0, 1.0, 0.2)), 0.62)
    piece.add(box(2, 0.08, 1.5, chamfer=0), ROSE[1], at=(0, 0.96, -0.08), vary=0)
    piece.add(box(2, 0.05, 0.28, chamfer=0), STEEL, at=(0, 0.78, 0.76), vary=0)
    piece.add(box(2, 0.92, 0.02, chamfer=0), SEAM, at=(0, 0.46, -0.8), vary=0)
    # A glass hood with nothing kept warm in it.
    piece.add(polygon([(-0.95, 1.0, 0.3), (0.35, 1.0, 0.3), (0.35, 1.42, 0.1), (-0.95, 1.42, 0.1)]), GLAZING, vary=0, info=GLASS)
    piece.add(box(1.36, 0.04, 0.55, chamfer=0), STEEL, at=(-0.3, 1.43, -0.16), vary=0)
    for x in (-0.95, 0.35):
        piece.add(box(0.04, 0.43, 0.04, chamfer=0), STEEL, at=(x, 1.21, -0.4), vary=0)
    for i in range(6):
        piece.add(box(0.46, 0.03, 0.34, chamfer=0), (ROSE[3], SAGE[1], CREAM)[i % 3], at=(0.68 + piece.jitter(0.02), 1.02 + i * 0.035, 0.2 + piece.jitter(0.02)), turn=(piece.jitter(0.15), 0, 0), vary=0.04)
    add_ragged(Moved(piece, (0, 0, 0.635)), -1, 1, 0, 0.22, 0, 0.4)
    return piece


def build_glass_front():
    """2 m of a low shop window, along the back of its cell, so that everyone sees in from outside and from above."""
    piece = new_piece("glassFront")
    z = -0.88
    piece.add(box(2, 0.32, 0.2, chamfer=0), ROSE[1], at=(0, 0.16, z), vary=0)
    piece.add(box(2, 0.05, 0.12, chamfer=0), COPPER, at=(0, 1.2, z), vary=0)
    for x in (-0.97, 0):
        piece.add(box(0.05, 0.9, 0.06, chamfer=0), FRAME, at=(x, 0.75, z), vary=0)
    piece.add(polygon([(-1, 0.32, z), (1, 0.32, z), (1, 1.18, z), (-1, 1.18, z)]), GLAZING, vary=0, info=GLASS)
    # A shelf on the outside, with what fell from it.
    add_shards(piece, -1, 0, 1, 0.3, ROSE, ((0.3, 0.0, 0.6, 1.0),), z + 0.105)
    return piece


# Bags.


def add_bag(piece, at, size, color, turn=0.0, roll=0.0, isOpen=True):
    """A paper bag, open at the top, `size` wide."""
    nest = Nest(piece, at, (turn, 0, roll))
    half, deep, high = size / 2, size * 0.3, size * 1.15
    corners = [(-half, deep), (half, deep), (half, -deep), (-half, -deep)]
    for i in range(4):
        (ax, az), (bx, bz) = corners[i], corners[(i + 1) % 4]
        face = polygon([(ax, 0, az), (bx, 0, bz), (bx, high, bz), (ax, high, az)])
        nest.add(both(face) if isOpen else face, color, vary=0.06)
    nest.add(polygon([(x, 0.01, z) for x, z in corners]), tuple(c * 0.5 for c in color), vary=0)
    for z in (deep, -deep):
        handle = [(-half * 0.45, high, z), (-half * 0.3, high * 1.28, z), (half * 0.3, high * 1.28, z), (half * 0.45, high, z)]
        nest.add(line(handle, size * 0.02, 3), COPPER, vary=0)
    return nest


def build_fallen_bags():
    """Somebody let go of them. One has a smaller bag in it, which has a smaller bag in it."""
    piece = new_piece("fallenBags")
    add_bag(piece, (0.05, 0, 0.1), 0.62, ROSE[1], 0.2)
    add_bag(piece, (0.05, 0.3, 0.1), 0.44, SAGE[1], 0.35)
    add_bag(piece, (0.05, 0.55, 0.1), 0.29, CREAM, 0.1)
    add_bag(piece, (0.05, 0.75, 0.1), 0.17, ROSE[3], 0.5)
    # Two that lie on their sides.
    add_bag(piece, (-0.5, 0.16, 0.42), 0.5, LILAC[1], 0.9, math.pi / 2)
    add_bag(piece, (0.62, 0.12, 0.5), 0.36, SAGE[0], -0.6, -math.pi / 2)
    piece.add(box(0.3, 0.12, 0.2, chamfer=0), CREAM, at=(-0.82, 0.06, 0.1), turn=(0.7, 0, 0))
    return piece


def build_fallen_palm():
    """A small one that somebody knocked over, on the way out."""
    piece = new_piece("fallenPalm")
    pot = Nest(piece, (-0.25, 0.27, 0.1), (0.5, 0, -math.pi / 2 + 0.12))
    pot.add(lathe(((0.2, 0), (0.29, 0.42), (0.33, 0.42), (0.33, 0.5)), 7), TERRACOTTA, vary=0)
    add_fronds(Nest(piece, (0.28, 0.22, -0.2), (0.5, 0, -1.2)), 7, 0.72, 0.5, DEAD, piece.random, 0.2, 0.7)
    heap = polygon([(0.0, 0.03, 0.45), (0.5, 0.03, 0.3), (0.6, 0.03, -0.15), (0.1, 0.03, -0.3), (-0.15, 0.03, 0.1)])
    piece.add(heap, SOIL, vary=0)
    return piece


# The entrance.

LETTERS = {
    "W": ((0, 6, 1, 0), (1, 0, 2, 4), (2, 4, 3, 0), (3, 0, 4, 6)),
    "E": ((0, 0, 0, 6), (0, 6, 3.6, 6), (0, 3, 3, 3), (0, 0, 3.6, 0)),
    "T": ((0, 6, 4, 6), (2, 6, 2, 0)),
    "F": ((0, 0, 0, 6), (0, 6, 3.6, 6), (0, 3.2, 3, 3.2)),
    "I": ((2, 0, 2, 6),),
    "L": ((0, 6, 0, 0), (0, 0, 3.6, 0)),
    "D": ((0, 0, 0, 6), (0, 6, 2.6, 6), (2.6, 6, 4, 4.4), (4, 4.4, 4, 1.6), (4, 1.6, 2.6, 0), (2.6, 0, 0, 0)),
}


def build_mall_sign():
    """The name of the mall over its doors, 8 m wide, with a gap where a letter was. Two more are dark, and one hangs."""
    piece = new_piece("mallSign")
    wide = 3.98
    # The doors are closed, and have been turning people away since.
    piece.add(box(wide * 2, 0.06, 1.7, chamfer=0), LILAC[2], at=(0, 0.03, -0.12), vary=0)
    for x in (-2.0, 2.0):
        drum = Nest(piece, (x, 0, -0.1))
        for i in range(8):
            a, b = math.pi * i / 8 - math.pi / 2, math.pi * (i + 1) / 8 - math.pi / 2
            p, q = (math.sin(a), math.cos(a)), (math.sin(b), math.cos(b))
            drum.add(polygon([(p[0], 0.05, p[1] * 0.85), (q[0], 0.05, q[1] * 0.85), (q[0], 1.85, q[1] * 0.85), (p[0], 1.85, p[1] * 0.85)]), PANE[(i * 3 + int(x)) % 4], vary=0, info=CLEAN)
            if i % 2 == 0:
                drum.add(box(0.05, 1.8, 0.05, chamfer=0), COPPER, at=(p[0] * 1.01, 0.95, p[1] * 0.87), vary=0)
        top = [(math.sin(math.pi * i / 8 - math.pi / 2) * 1.06, 1.93, math.cos(math.pi * i / 8 - math.pi / 2) * 0.93) for i in range(9)]
        drum.add(polygon(top), ROSE[2], vary=0)
        for a, b in zip(top, top[1:]):
            drum.add(polygon([(a[0], 1.8, a[2]), (b[0], 1.8, b[2]), b, a]), ROSE[1], vary=0.03)
    for i, (x0, x1) in enumerate(((-wide, -3.05), (-0.95, 0.95), (3.05, wide))):
        add_shards(piece, x0, 0, x1, 2.0, ROSE if i != 1 else SAGE, ((0.1, 0.0, 0.6, 1.0), (0.0, 0.8, 1.0, 0.3)), 0.12, order=i)
    # The board of the sign.
    low, high = 1.95, 3.25
    piece.add(box(wide * 2, high - low, 0.5, chamfer=0), ROSE[2], at=(0, (low + high) / 2, -0.12), vary=0)
    add_shards(piece, -wide, low, wide, high, (ROSE[0], ROSE[2], ROSE[3], LILAC[2]), ((0.12, 0, 0.3, 1), (0.4, 1, 0.52, 0), (0.7, 0, 0.78, 1), (0.85, 1, 1, 0.2)), 0.14)
    piece.add(polygon([(-wide, high + 0.012, 0.13), (wide, high + 0.012, 0.13), (wide, high + 0.012, -0.37), (-wide, high + 0.012, -0.37)]), tuple(c * 0.4 for c in ROSE[2]), vary=0, info=CLEAN)
    unit = 0.118
    for i, letter in enumerate("WE_TFIELD"):
        x = (i - 4) * 0.83
        if letter == "_":
            for dx, dy in ((-0.14, 0.12), (0.16, 0.52)):
                piece.add(box(0.05, 0.05, 0.1, chamfer=0), COPPER, at=(x + dx, low + 0.3 + dy, 0.18), vary=0)
            continue
        isDark = i in (1, 6)
        roll = -0.32 if i == 6 else 0.0
        flat = strokes([((a - 2) * unit, b * unit, (c - 2) * unit, d * unit) for a, b, c, d in LETTERS[letter]], 0.11)
        behind = strokes([((a - 2) * unit, b * unit, (c - 2) * unit, d * unit) for a, b, c, d in LETTERS[letter]], 0.2)
        at = (x + (0.1 if i == 6 else 0), low + 0.3 - (0.12 if i == 6 else 0), 0.215 if i == 6 else 0.2)
        if isDark:
            piece.add(flat, (0.36, 0.25, 0.31), at=at, turn=(0, 0, roll), vary=0)
        else:
            piece.add(behind, PINK, at=(at[0], at[1], 0.17), turn=(0, 0, roll), glow=0.6, info=CLEAN)
            piece.add(flat, PINK_CORE, at=at, turn=(0, 0, roll), glow=2.3, info=CLEAN)
    add_ragged(Moved(piece, (0, 0, 0.15)), -wide, -1.9, high, -0.5, 0, 0.6, ends=(0.8, 0.05))
    add_ragged(Moved(piece, (0, 0, 0.13)), 2.9, wide, 0, 0.7, 0, 0.5, ends=(0.05, 0.9))
    piece.mark("light", (0, 2.4, 1.6))
    return piece


# The quiet room.


def build_tea_window():
    """The one window that is lit, 8 m wide and 2 m deep. Three mannequins sit at tea, and one has a lampshade for a head.
    They have been waiting for somebody."""
    piece = new_piece("teaWindow")
    wide, sill, high = 2.65, 0.42, 1.5
    front, back, top = 0.8, -0.85, 2.75
    # The shop around it. The window has no ceiling, or nobody would see in from above.
    for side in (-1, 1):
        x0, x1 = sorted((side * wide, side * 4))
        add_shards(piece, x0, 0, x1, high + 0.12, SAGE if side > 0 else ROSE, ((0.0, 0.3, 1.0, 0.7), (0.3, 1.0, 0.8, 0.0)), front)
        lid = [(x0, high + 0.12, front), (x1, high + 0.12, front), (x1, high + 0.12, back), (x0, high + 0.12, back)]
        piece.add(polygon(lid), tuple(c * 0.6 for c in LILAC[2]), vary=0, info=CLEAN)
        inner = [(side * wide, sill, front), (side * wide, sill, back), (side * wide, high + 0.12, back), (side * wide, high + 0.12, front)]
        piece.add(polygon(inner if side < 0 else inner[::-1]), CREAM, glow=0.16, vary=0, info=CLEAN)
        add_shards(piece, x0, high + 0.12, x1, top, SAGE if side > 0 else ROSE, ((0.2, 0.0, 0.7, 1.0),), back)
    add_shards(piece, -wide, 0, wide, sill, (BLACK, (0.12, 0.13, 0.15)), ((0.3, 0, 0.5, 1),), front, info=CLEAN)
    piece.add(polygon([(-4, top, back), (4, top, back), (4, top - 0.05, -1), (-4, top - 0.05, -1)]), (0.16, 0.12, 0.15), vary=0, info=CLEAN)
    # The room inside, as bright as nothing else in this place.
    piece.add(polygon([(-wide, sill, front), (wide, sill, front), (wide, sill, back), (-wide, sill, back)]), (0.62, 0.50, 0.42), glow=0.14, vary=0, info=CLEAN)
    for x0, x1, color in ((-wide, -0.9, (0.56, 0.47, 0.42)), (-0.9, 1.1, (0.66, 0.55, 0.46)), (1.1, wide, (0.52, 0.45, 0.42))):
        piece.add(polygon([(x0, sill, back), (x1, sill, back), (x1, 1.95, back), (x0, 1.95, back)]), color, glow=0.2, vary=0, info=CLEAN)
    add_shards(piece, -wide, 1.95, wide, top, ROSE, ((0.1, 0, 0.3, 1), (0.45, 1, 0.6, 0), (0.75, 0, 0.9, 1)), back)
    for x in (-wide, wide):
        piece.add(box(0.06, high - sill, 0.06, chamfer=0), COPPER, at=(x, (high + sill) / 2, front), vary=0)
    for y in (sill, high):
        piece.add(box(wide * 2 + 0.1, 0.06, 0.09, chamfer=0), COPPER, at=(0, y, front), vary=0)
    piece.add(polygon([(-wide, sill, front), (wide, sill, front), (wide, high, front), (-wide, high, front)]), GLAZING, vary=0, info=GLASS)
    # The table.
    floor = sill
    table = Nest(piece, (0, floor, 0.02))
    table.add(cylinder(0.62, 0.62, 0.05, 9, chamfer=0), (0.40, 0.22, 0.20), at=(0, 0.6, 0), vary=0)
    table.add(cylinder(0.05, 0.05, 0.58, 5, chamfer=0), (0.33, 0.18, 0.17), at=(0, 0.3, 0), vary=0)
    for x, z in ((-0.4, 0.1), (0.4, 0.12), (0.0, -0.32)):
        add_cup(table, x, 0.63, z)
    pot = [(0.05, 0, 0, 0.07, 0.07), (0.1, 0, 0, 0.1, 0.1), (0.18, 0, 0, 0.08, 0.08), (0.22, 0, 0, 0.03, 0.03)]
    table.add(stack(pot, 7), CREAM, at=(0.04, 0.58, 0.04), vary=0)
    # Those who have it. They look at the empty place, which is on this side of the glass.
    bright = ((0.74, 0.68, 0.64), (0.80, 0.74, 0.69), (0.66, 0.60, 0.58))
    lap = ([(-0.24, 1.2, 0.08), (-0.12, 1.08, 0.3)], [(0.24, 1.2, 0.08), (0.12, 1.08, 0.3)])
    for x, z, turn, head, coat, chair in ((-1.15, 0.0, 0.95, -0.35, SAGE[1], ROSE[2]), (1.15, 0.0, -0.95, 0.35, ROSE[1], SAGE[2]), (0.0, -0.55, 0.0, None, LILAC[1], COPPER)):
        nest = add_mannequin(piece, lap, at=(x, floor - 0.42, z), turn=turn, head=head, stand=False, skin=bright, wearing=coat, sits=True)
        for side in (-1, 1):
            nest.add(limb([(side * 0.1, 0.92, 0.05), (side * 0.11, 0.9, 0.42), (side * 0.1, 0.44, 0.44)], (0.1, 0.07, 0.04)), coat, vary=0.03)
        nest.add(box(0.44, 0.06, 0.42, chamfer=0), chair, at=(0, 0.82, 0.02), vary=0)
        nest.add(box(0.44, 0.5, 0.05, chamfer=0), chair, at=(0, 1.1, -0.21), vary=0)
        if head is None:
            nest.add(lathe(((0.24, 1.58), (0.2, 1.68), (0.1, 1.9)), 8), WARM, glow=1.15, info=CLEAN)
            nest.add(ring(0.24, 0.014, 8, 3), COPPER, at=(0, 1.58, 0), vary=0)
            nest.add(cylinder(0.02, 0.015, 0.08, 4, chamfer=0), COPPER, at=(0, 1.94, 0), vary=0)
        elif x > 0:
            nest.add(cylinder(0.17, 0.17, 0.02, 8, chamfer=0), ROSE[2], at=(0, 1.84, 0), turn=(0, 0, 0.12), vary=0)
            nest.add(cylinder(0.1, 0.09, 0.1, 7, chamfer=0), ROSE[2], at=(0, 1.89, 0), turn=(0, 0, 0.12), vary=0)
    # The tube on the wall above them, which goes over the middle in an arch.
    arch = [(-3.6, 2.12), (-1.15, 2.12), (-0.85, 2.38), (-0.35, 2.56), (0.35, 2.56), (0.85, 2.38), (1.15, 2.12), (3.6, 2.12)]
    add_tube(Moved(piece, (0, 0, back)), arch, PINK, PINK_CORE, halo=ROSE[0])
    add_ragged(Moved(piece, (0, 0, front + 0.02)), -4, -2.6, 0, 0.8, 0, 0.5, ends=(0.9, 0.05))
    add_ragged(Moved(piece, (0, 0, front + 0.02)), 2.7, 4, high + 0.12, -0.6, 0, 0.65, ends=(0.05, 0.9))
    piece.mark("light", (0, 1.5, 1.7))
    return piece


def add_cup(nest, x, y, z):
    nest.add(cylinder(0.085, 0.1, 0.015, 7, chamfer=0), (0.85, 0.80, 0.74), at=(x, y + 0.008, z), vary=0)
    nest.add(cylinder(0.035, 0.06, 0.07, 7, chamfer=0), (0.88, 0.83, 0.77), at=(x, y + 0.05, z), vary=0)


def build_cup(name, x, z):
    """One more cup on the table of the window, where nobody sits."""
    piece = new_piece(name)
    add_cup(Nest(piece, (0, 0.42, 0.02)), x, 0.63, z)
    piece.ground = None
    return piece


def build_tea_cup_first():
    return build_cup("teaCupFirst", 0.0, 0.46)


def build_tea_cup_second():
    return build_cup("teaCupSecond", -0.24, 0.4)


def build_tea_cup_third():
    return build_cup("teaCupThird", 0.24, 0.4)


def build_tea_cup_fourth():
    return build_cup("teaCupFourth", 0.52, -0.12)


def build_shop_bench():
    """In front of the window, for whoever wants to look for a while. It faces -z, and 4 m of floor are around it."""
    piece = new_piece("shopBench")
    for i, z in enumerate((-0.24, -0.04, 0.16)):
        piece.add(box(2.3, 0.05, 0.17, chamfer=0.01), ROSE[1] if i != 1 else ROSE[3], at=(0, 0.45, z))
    for i, y in enumerate((0.66, 0.86)):
        piece.add(box(2.3, 0.16, 0.05, chamfer=0.01), ROSE[3] if i else ROSE[1], at=(0, y, 0.3 + i * 0.05), turn=(0, 0.2, 0))
    for x in (-0.95, 0.95):
        piece.add(box(0.07, 0.44, 0.5, chamfer=0), STEEL, at=(x, 0.22, -0.02), vary=0)
        piece.add(line([(x, 0.4, 0.31), (x, 1.0, 0.43)], 0.03, 4), STEEL)
    # Somebody left one behind, and it is not a bag.
    piece.add(cylinder(0.14, 0.12, 0.05, 7, chamfer=0), SAGE[1], at=(0.72, 0.5, -0.05), vary=0)
    piece.add(cylinder(0.09, 0.08, 0.12, 7, chamfer=0), SAGE[1], at=(0.72, 0.57, -0.05), vary=0)
    return piece


def build_moonlight():
    """Where the moon falls on the water: panes of the skylight that came down, and lie just below."""
    piece = new_piece("moonlight")
    for i, (x, z, turn, size) in enumerate(((-1.0, 0.1, 0.3, 0.62), (0.5, -0.3, -0.5, 0.8), (1.2, 0.4, 1.0, 0.45), (-0.2, 0.5, 2.1, 0.5), (0.35, 0.62, 0.4, 0.3), (-0.55, -0.5, 1.3, 0.34))):
        nest = Nest(piece, (x, WATER + 0.02 + i * 0.004, z), (turn, 0, 0))
        points = [(-size * 0.6, 0, size * 0.3), (size * 0.5, 0, size * 0.42), (size * 0.62, 0, -size * 0.2)]
        nest.add(polygon(points if i % 2 else [*points, (-size * 0.2, 0, -size * 0.4)]), (0.30, 0.35, 0.40), glow=0.12 + 0.05 * (i % 3), vary=0, info=CLEAN)
        if i < 3:
            nest.add(line([(-size * 0.6, 0.03, size * 0.3), (size * 0.5, 0.05, size * 0.42)], 0.025, 3), STEEL)
    piece.mark("light", (0, 1.4, 0.4))
    piece.mark("moon", (0, WATER, 0))
    piece.ground = None
    return piece


PIECES = [
    build_figure_stand,
    build_signpost_way,
    build_signpost_side,
    build_planter,
    build_upside_down_palm,
    build_mannequin_waiting,
    build_mannequin_listening,
    build_mannequin_longing,
    build_escalator,
    build_escalator_narrow,
    build_escalator_to_nowhere,
    build_clothes_rack,
    build_parked_trolleys,
    build_parked_trolleys_end,
    build_table_island,
    build_counter,
    build_glass_front,
    build_fallen_bags,
    build_fallen_palm,
    build_mall_sign,
    build_tea_window,
    build_tea_cup_first,
    build_tea_cup_second,
    build_tea_cup_third,
    build_tea_cup_fourth,
    build_shop_bench,
    build_moonlight,
]
