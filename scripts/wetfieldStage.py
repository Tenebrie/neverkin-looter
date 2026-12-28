"""The stage at the end of Wetfield, see docs/lastSale.md: a fountain that has run dry, and the grates in the floor that its
water comes out of. `src/content/actors/fountainDiva/divaStage.ts` knows where those are. Built by `npm run models:wetfield`.
"""

import math

from harbourWalls import polygon
from slackwaterConduit import Nest
from slackwaterInnsmouth import lathe
from slackwaterKit import ball, box, cylinder, line, ring
from wetfieldWalls import ALGAE, COPPER, LILAC, MINT_CORE, PINK_CORE, ROSE, SAGE, STEEL, VOID, WATER, new_piece

CLEAN = {"clean": True}
# How far the grates reach. The water spreads to about twice that.
GRATE = 0.86


def add_bowl(piece, x, z, foot, high, radius, color, segments=14, tube=None):
    """A shallow bowl on a stem, with a dark, dry inside, and a tube of neon under its lip."""
    nest = Nest(piece, (x, 0, z))
    deep = radius * 0.24
    nest.add(lathe([(radius * 0.2, foot), (radius * 0.13, foot + (high - deep - foot) * 0.6), (radius * 0.24, high - deep)], 8), STEEL)
    nest.add(lathe([(radius * 0.24, high - deep), (radius * 0.72, high - deep * 0.62), (radius * 0.97, high - 0.1), (radius, high)], segments), color)
    nest.add(ring(radius - 0.05, 0.075, segments, 5), COPPER, at=(0, high, 0))
    nest.add(cylinder(radius * 0.88, radius * 0.88, 0.02, segments, chamfer=0), VOID, at=(0, high + 0.012, 0), vary=0)
    if tube:
        nest.add(ring(radius * 0.86, 0.035, segments, 4), tube, at=(0, high - deep * 0.62 - 0.06, 0), glow=2.2, info=CLEAN)


def add_spouts(piece, x, z, high, radius, count, start=0.0):
    for i in range(count):
        a = start + math.tau * i / count
        out = (math.cos(a), math.sin(a))
        at = [(x + out[0] * r, y, z + out[1] * r) for r, y in ((radius - 0.12, high + 0.02), (radius - 0.04, high + 0.2), (radius + 0.16, high + 0.18))]
        piece.add(line(at, 0.04, 5), COPPER)


def build_dry_fountain():
    """10 m wide and 6 m deep, in the water behind the diva, who has stepped out of the middle of it."""
    piece = new_piece("dryFountain")
    piece.add(lathe([(2.75, WATER - 0.1), (2.7, -0.35), (2.86, -0.2), (2.86, 0.02), (2.62, 0.04)], 18), ROSE[1])
    piece.add(cylinder(2.45, 2.45, 0.03, 18, chamfer=0), VOID, at=(0, 0.055, 0), vary=0)
    piece.add(ring(2.72, 0.045, 24, 4), PINK_CORE, at=(0, -0.42, 0), glow=2.2, info=CLEAN)
    add_bowl(piece, 0, 0, 0.05, 1.2, 1.7, SAGE[1], 16, MINT_CORE)
    add_bowl(piece, 0, 0, 1.2, 2.15, 0.95, ROSE[1], 12, PINK_CORE)
    add_spouts(piece, 0, 0, 1.2, 1.7, 8, 0.2)
    add_spouts(piece, 0, 0, 2.15, 0.95, 6)
    # What is left of the bud on its top.
    for i in range(6):
        a = math.tau * i / 6
        tall = 0.75 if i % 3 else 0.42
        piece.add(line([(math.cos(a) * 0.12, 2.15, math.sin(a) * 0.12), (math.cos(a) * 0.34, 2.15 + tall * 0.6, math.sin(a) * 0.34), (math.cos(a) * 0.26, 2.15 + tall, math.sin(a) * 0.26)], 0.055, 4), COPPER)
    for side in (-1, 1):
        x = side * 3.75
        piece.add(lathe([(1.1, WATER - 0.1), (1.05, -0.4), (1.18, -0.3), (1.18, -0.12), (1.0, -0.1)], 12), LILAC[1], at=(x, 0, 0.4))
        add_bowl(piece, x, 0.4, WATER, 0.62, 1.12, LILAC[1], 12, MINT_CORE)
        add_spouts(piece, x, 0.4, 0.62, 1.12, 5, 0.6)
    # An arch over it like that of a stage, whose neon is broken at one side.
    def arch(radius, start, end, count=18):
        return [(math.cos(a) * radius, WATER + math.sin(a) * radius * 0.98, -2.45) for a in (start + (end - start) * i / count for i in range(count + 1))]

    piece.add(line(arch(4.75, 0, math.pi), 0.13, 5), STEEL)
    for z, radius, start, end, color in ((-2.28, 4.5, 0.32, 1.98, PINK_CORE), (-2.28, 4.5, 2.2, 2.82, PINK_CORE), (-2.28, 4.2, 0.32, 2.82, MINT_CORE)):
        piece.add(line([(x, y, z) for x, y, _ in arch(radius, start, end, 16)], 0.055, 5), color, glow=2.5, info=CLEAN)
    # The piece that came off, and hangs by its wire.
    piece.add(line([(-1.75, 3.05, -2.25), (-1.95, 2.5, -2.2), (-2.35, 2.05, -2.2)], 0.05, 5), (0.32, 0.26, 0.30))
    piece.add(line([(-1.72, 3.05, -2.27), (-1.7, 3.24, -2.32)], 0.014, 3), STEEL)
    for i in range(9):
        a = piece.random.uniform(0, math.tau)
        piece.add(ball(piece.random.uniform(0.08, 0.17)), ALGAE, at=(math.cos(a) * 2.8, piece.random.uniform(-0.7, -0.25), math.sin(a) * 2.8))
    piece.mark("light", (0, 2.6, 1.4))
    piece.ground = None
    return piece


def add_grate(piece, outline, core, slots):
    """A plate that lies in the floor, with slots in it, and a dim tube along its edge."""
    flat = lambda size, y: polygon([(x * size, y, -z * size) for x, z in outline])
    piece.add(flat(1.0, 0.012), COPPER, vary=0)
    piece.add(flat(0.9, 0.018), VOID, vary=0, info=CLEAN)
    for shape in slots:
        piece.add(shape, STEEL, vary=0.03)
    around = [(x * 0.95, 0.03, -z * 0.95) for x, z in [*outline, outline[0]]]
    piece.add(line(around, 0.026, 4), core, glow=0.75, info=CLEAN)


def build_grate_round():
    """The fields of the first and third beat: round, in mint."""
    piece = new_piece("grateRound")
    outline = [(math.cos(math.tau * i / 18) * GRATE, math.sin(math.tau * i / 18) * GRATE) for i in range(18)]
    slots = [ring(radius, 0.032, 14, 4) for radius in (0.22, 0.42, 0.62)]
    for shape in slots:
        for vertex in shape.verts:
            vertex.co.y += 0.022
    add_grate(piece, outline, MINT_CORE, slots)
    for i in range(4):
        piece.add(box(0.05, 0.03, GRATE * 1.7, chamfer=0), STEEL, at=(0, 0.024 + i * 0.004, 0), turn=(math.pi * i / 4, 0, 0))
    piece.ground = None
    return piece


def build_grate_star():
    """The others: stars with five points, in pink."""
    piece = new_piece("grateStar")
    star = lambda size: [
        (math.sin(math.tau * i / 10) * size * (0.5 if i % 2 else 1.12), math.cos(math.tau * i / 10) * size * (0.5 if i % 2 else 1.12))
        for i in range(10)
    ]
    outline = [(x, z) for x, z in reversed(star(GRATE))]
    slots = []
    for size, high in ((0.32, 0.021), (0.6, 0.027)):
        points = [(x, high, -z) for x, z in star(size)]
        slots.append(line([*points, points[0]], 0.03, 4))
    add_grate(piece, outline, PINK_CORE, slots)
    for i in range(5):
        a = math.tau * i / 5
        piece.add(line([(math.sin(a) * 0.05, 0.034 + i * 0.003, -math.cos(a) * 0.05), (math.sin(a) * GRATE, 0.034 + i * 0.003, -math.cos(a) * GRATE)], 0.024, 4), STEEL)
    piece.ground = None
    return piece


PIECES = [build_dry_fountain, build_grate_round, build_grate_star]
