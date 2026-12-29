"""The gate beside the conduit, where rifts open, and the growth that holds the way back open inside
one. For `npm run models:slackwater`, with the shapes of `slackwaterKit.py`.

Both stand around the sheet of `src/client/render/three/models/portalModel.ts`. `OPENING` and `LEAN`
have to match its outline and lean. Besides the kit's marks, `portal` is where the renderer puts that
sheet, for what always has it.
"""

import math

from mathutils import Vector

from slackwaterConduit import (
    BLOOM,
    BLOOM_LIT,
    COPPER,
    CRANE,
    CRANE_WORN,
    PLAIN,
    RIBBONS,
    STEEL,
    WOUND,
    Nest,
    add_floor_cable,
    add_growth,
    add_truss,
    bar,
    paint_conduit,
    scaled,
    weather_conduit,
)
from slackwaterKit import IRON, Piece, ball, cylinder, line, ring, sag
from wornBuildings import OAK, add_ribbons, add_sandbags, bend_since, block, drop_unseen, pin, start_building, warped
from wornShapes import add_lashing, crooked

# Around the opening, from the foot on the left over the top, before it leans back.
OPENING = ((-1.3, 0.0), (-1.3, 2.6), (-0.75, 3.2), (0.75, 3.2), (1.3, 2.6), (1.3, 0.0))
LEAN = 0.35


def along_opening(out, step):
    """Points about `step` apart along the opening, `out` metres outside it, each with the angle of
    its side."""
    # Moved away from a point in the lower middle, which keeps the sides about parallel.
    corners = [Vector((x + math.copysign(out, x), y + (out if y > 0 else 0), 0)) for x, y in OPENING]
    for start, end in zip(corners, corners[1:]):
        way = end - start
        count = max(1, round(way.length / step))
        for i in range(count):
            yield start.lerp(end, (i + 0.5) / count), math.atan2(-way.x, way.y)


def add_windings(piece, frame):
    """The pipe around the opening, wound with copper in groups, with glass between them."""
    pipe = [Vector((x + math.copysign(0.1, x), y + (0.1 if y > 0 else 0), 0)) for x, y in OPENING]
    frame.add(line(pipe, 0.055, 6), 0x4A4C50)
    for i, (at, angle) in enumerate(along_opening(0.1, 0.132)):
        if i % 7 == 6:
            frame.add(pin(0.12, 0.07, 8), 0xB8B4A4, at=at, turn=(0, 0, angle))
        elif i % 7 != 5 or piece.random.random() < 0.6:
            frame.add(ring(0.09, 0.045, 6, 3), COPPER, at=at, turn=(piece.jitter(0.06), 0, angle + piece.jitter(0.08)), vary=0.14, info=WOUND, surface="metal", smooth=True)


def add_warning_light(frame, at):
    """An amber light off a road works lorry, in a cage."""
    x, y, z = at
    frame.add(pin(0.17, 0.1, 8, 0.15), IRON, at=(x, y + 0.05, z))
    frame.add(pin(0.12, 0.2, 8, 0.09), 0xFF8A20, at=(x, y + 0.2, z), glow=1.0)
    for a in range(4):
        side = math.tau * (a + 0.5) / 4
        out = Vector((math.cos(side) * 0.15, 0, math.sin(side) * 0.15))
        foot = Vector((x, y + 0.08, z)) + out
        frame.add(line([foot, foot + Vector((0, 0.22, 0)), (x, y + 0.36, z)], 0.012, 3), IRON)


def add_threshold(piece):
    """A plate one walks onto from the south, with stripes, and a doormat, because it is a door."""
    # In three, so that the shade under the masts, which goes by corners, stays off the middle.
    piece.add(block(2.6, 0.05, 0.95), 0x8A9290, at=(0, 0.025, 0.02), vary=0.03, surface="metal", info={"strength": 0.6})
    for x in (-1.53, 1.53):
        piece.add(block(0.44, 0.05, 0.95), 0x8A9290, at=(x, 0.025, 0.02), vary=0.03, surface="metal", info={"strength": 0.6})
    for i in range(13):
        color = CRANE if i % 2 == 0 else 0x4A4A4C
        piece.add(block(0.24, 0.012, 0.13), color, at=(-1.5 + i * 0.25, 0.052, 0.4), vary=0.1, surface="metal", info={"lies": True})
    piece.add(block(1.1, 0.025, 0.5), 0xA88458, at=(0.08, 0.06, 0.06), turn=(0.07, 0, 0), info=PLAIN, surface="canvas")
    for z in (-0.05, 0.17):
        piece.add(block(1.0, 0.008, 0.035), 0xB84A38, at=(0.08, 0.075, z), turn=(0.07, 0, 0), info=PLAIN)


def add_mends(piece, frame):
    """What keeps it up, and what those who stay have tied to it. All of it is outside the opening, which stays clear."""
    # A log where the east mast has bent, and a plank across the corner.
    splint = (Vector((1.86, 0.02, 0.0)), frame.spot((1.84, 2.5, 0.0)))
    piece.add(crooked(piece, *splint, 0.075, 0.05, 7), (0.72, 0.60, 0.45), surface="wood", smooth=True, info=PLAIN)
    for share in (0.35, 0.86):
        add_lashing(piece, splint[0].lerp(splint[1], share) - Vector((0.08, 0, 0)), 0.2, 4, (0, -LEAN, 0))
    frame.add(warped(0.16, 0.04, 1.05, piece.random, 0.02), OAK[2], at=(1.62, 3.32, 0.19), turn=(math.pi / 2, 0, 0.75), surface="wood", info=PLAIN)
    for side in (-1, 1):
        add_sandbags(piece, (side * 1.6, 0.06, -1.75), ((0.02, 0, 0.2, 0.2), (-0.2, 0, -0.04, 1.5), (0.22, 0, -0.06, 1.7), (0.0, 0.1, 0.0, 0.5))[: 4 if side < 0 else 3])
    # Wires from the corners down to the struts' feet, one with a turnbuckle.
    for side in (-1, 1):
        start, end = frame.spot((side * 1.95, 3.7, 0.1)), Vector((side * 2.0, 0.05, -1.7))
        piece.add(line([start, end], 0.011, 3), IRON, info=PLAIN)
    # More cables than it needs, along the header and off its end.
    for points, color in (
        (((-1.9, 3.82, 0.08), (-1.2, 3.83, 0.09), (-0.5, 3.82, 0.1), (0.3, 3.77, 0.17), (1.2, 3.8, 0.1), (1.9, 3.76, 0.14)), 0x6A93A0),
        (((1.9, 3.76, 0.14), (2.06, 3.4, 0.16), (1.95, 2.9, 0.18), (1.78, 2.5, 0.18)), 0x6A93A0),
        (((1.5, 3.78, 0.16), (1.9, 3.35, 0.2), (1.86, 2.95, 0.2), (1.7, 3.3, 0.2)), 0xB05A34),
    ):
        frame.add(line(points, 0.022, 4), color, info=PLAIN)
    knots = []
    for i in range(5):
        knots.append((frame.spot((-1.76, 1.95 + 0.27 * i, 0.16)), (-0.5 + 0.2 * (i % 3), 0, 1)))
    for i in range(6):
        knots.append((frame.spot((1.74, 0.95 + 0.25 * i, 0.16)), (0.5 - 0.2 * (i % 3), 0, 1)))
    add_ribbons(piece, knots, RIBBONS)


def build_rift_gate():
    """The frame that rifts open in: two crane masts that lean back on struts, with a wound pipe
    around an opening of 2.6 x 3.2 m, and cables off its west side to the conduit. Origin in the
    middle of the threshold."""
    piece = start_building("riftGate", paint_conduit, weather_conduit)
    frame = Nest(piece, (0, 0, 0), (0, -LEAN, 0))
    add_threshold(piece)
    for side in (-1, 1):
        piece.add(block(0.5, 0.09, 0.56), STEEL, at=(side * 1.6, 0.045, -0.02), surface="metal")
        count = len(piece.bm.verts)
        add_truss(frame, (side * 1.6, 0.05, -0.02), (side * 1.6, 3.62, -0.02), 0.3, 7, CRANE)
        # Bent outwards, as if something had been too wide for it.
        bend_since(piece, count, 0.05, 3.4, (side * (0.05 if side < 0 else 0.1), 0, 0))
        # The struts that hold it up, with their feet welded down.
        foot = Vector((side * 1.6, 0.05, -1.75))
        bar(piece, foot, frame.spot((side * 1.6, 2.75, -0.1)), 0.045, CRANE_WORN)
        bar(piece, foot.lerp(frame.spot((side * 1.6, 2.75, -0.1)), 0.45), frame.spot((side * 1.6, 0.95, -0.1)), 0.03, CRANE_WORN)
        piece.add(block(0.34, 0.06, 0.34), STEEL, at=(foot.x, 0.03, foot.z), surface="metal")
        # Clamps from the masts to the pipe.
        for y in (0.7, 1.75):
            frame.add(block(0.16, 0.1, 0.16), IRON, at=(side * 1.45, y, 0))
        bar(frame, (side * 1.5, 3.4, 0), (side * 1.1, 2.98, 0), 0.04, CRANE_WORN)
    add_truss(frame, (-1.95, 3.6, -0.02), (1.95, 3.6, -0.02), 0.31, 8, CRANE)
    add_mends(piece, frame)
    add_windings(piece, frame)
    add_warning_light(frame, (0, 3.76, -0.02))
    piece.mark("light", tuple(frame.spot((0, 4.0, 0.3))))
    # Its number plate, off a bus stop: somebody thought it should have a name.
    frame.add(block(0.9, 0.34, 0.03), 0x2E5A78, at=(-0.95, 3.6, 0.17), turn=(0, 0, 0.06), info=PLAIN, surface="metal")
    for x, w in ((-1.27, 0.09), (-1.08, 0.2), (-0.82, 0.12), (-0.63, 0.16)):
        frame.add(block(w, 0.1, 0.01), 0xD8D4C0, at=(x, 3.6 + (x + 0.95) * 0.06, 0.19), turn=(0, 0, 0.06), info=PLAIN)
    # The box that everything is plugged into, on the west mast, with a breaker switched off.
    frame.add(block(0.4, 0.55, 0.22), 0xA4B8B4, at=(-1.68, 1.35, 0.24), info=PLAIN, surface="metal")
    frame.add(block(0.3, 0.2, 0.02), 0x2E3234, at=(-1.68, 1.46, 0.355))
    frame.add(block(0.05, 0.14, 0.05), 0xC04A34, at=(-1.6, 1.24, 0.37), info=PLAIN)
    frame.add(ball(0.035), 0xFF5A3A, at=(-1.76, 1.24, 0.36), glow=1.4)
    # Cables down from the box, and flat along the deck to the conduit.
    for x, z, color, bend in ((-1.8, 0.3, 0x3A3A3C, 0.34), (-1.7, 0.3, 0xB05A34, 0.12), (-1.6, 0.3, 0x4A6A74, -0.1)):
        start = frame.spot((x, 1.1, z))
        down = [start, (x - 0.12, 0.45, z - 0.05), (x - 0.3, 0.05, bend)]
        add_floor_cable(piece, [*down, (-2.4, 0.045, bend * 1.3), (-2.62 - abs(bend) * 0.4, 0.045, bend * 1.6 + 0.02)], color, 0.04)
    # Two that hang from the header to the box, never tidied away.
    for x, depth, color in ((-0.35, -0.3, 0x3A3A3C), (0.55, -0.42, 0xB05A34)):
        frame.add(line(sag((-1.8 - depth * 0.25, 3.42, 0.2 - (depth + 0.3) * 0.2), (x, 3.46, 0.225), depth, 7), 0.022, 3), color, info=PLAIN)
    # The Bloom has found it already.
    add_growth(piece, ((1.72, 0.05, 0.3, 0.17), (1.9, 0.02, 0.05, 0.13), (1.36, 0.04, -0.3, 0.12), (-1.42, 0.05, -0.35, 0.13), (1.6, 0.05, -1.6, 0.14)), 0.8)
    for y, x in ((1.0, 1.72), (2.1, 1.55)):
        add_growth(piece, ((*frame.spot((x, y, 0.16)), 0.09),), 1)
    drop_unseen(piece)
    return piece


def build_bloom_arch():
    """Stems of the Bloom that climbed around a sheet of the sea, and hold it open: thick at the foot,
    twisted around each other, with buds that glow, on a mat of pads. Origin below the sheet."""
    piece = Piece("bloomArch")
    piece.occlusion = 0.6
    rng = piece.random
    frame = Nest(piece, (0, 0, 0), (0, -LEAN, 0))
    path = [at for at, _ in along_opening(0.13, 0.3)]
    middle = Vector((0, 1.5, 0))
    for n, (thick, spread, color) in enumerate(((0.17, 0.07, BLOOM[0]), (0.12, 0.14, BLOOM[1]), (0.075, 0.19, BLOOM[2]))):
        for side in (1, -1):
            # Each climbs its own side, and they reach across each other at the top.
            climb = path if side > 0 else path[::-1]
            climb = climb[: round(len(climb) * (0.62 - n * 0.04))]
            points = []
            for i, at in enumerate(climb):
                turn = i * 0.95 + n * math.tau / 3
                out = (at - middle).normalized() * (math.cos(turn) * spread + 0.05)
                points.append(at + out + Vector((0, 0, math.sin(turn) * spread)))
            # Thinner towards the tip, in three lengths.
            third = len(points) // 3
            for part, (a, b) in enumerate(((0, third), (third, 2 * third), (2 * third, len(points) - 1))):
                frame.add(line(points[a : b + 1], thick * (1 - part * 0.26), 6), color, vary=0.1)
            # The tip curls away.
            tip = points[-1]
            curl = tip + Vector((side * 0.16, 0.22, 0.05))
            frame.add(line([tip, curl, curl + Vector((side * -0.06, 0.14, 0.02))], thick * 0.3, 4), color)
            frame.add(ball(thick * 0.6), BLOOM_LIT, at=curl + Vector((side * -0.06, 0.16, 0.02)), glow=1.3)
    # Clumps and buds along the stems.
    for i, at in enumerate(path):
        out = (at - middle).normalized()
        if i % 2 == 0:
            x, y, z = frame.spot(at + out * 0.2 + Vector((0, 0, 0.08)))
            add_growth(piece, ((x, y, z, rng.uniform(0.1, 0.2)),), 0.7)
        else:
            frame.add(ball(rng.uniform(0.05, 0.085)), BLOOM_LIT, at=at + out * 0.12 + Vector((0, 0, 0.22)), glow=1.4)
    # The mat it grows from, low where one walks in.
    for x, z, size in ((-1.5, 0.15, 0.5), (1.55, 0.1, 0.55), (-1.15, -0.45, 0.45), (1.2, -0.4, 0.42), (-1.95, -0.2, 0.34), (2.0, -0.25, 0.3), (-1.75, 0.55, 0.28), (1.7, 0.6, 0.24)):
        piece.add(scaled(ball(size), 1, 0.42, 0.9), rng.choice(BLOOM[:2]), at=(x, 0.02, z), turn=(rng.uniform(0, 3), 0, 0), vary=0.1)
    # Each a little higher than the last, where they overlap.
    for i, (x, z, size) in enumerate(((-0.6, 0.3, 0.5), (0.45, 0.35, 0.6), (0.0, -0.2, 0.55), (-1.1, 0.8, 0.32), (1.05, 0.85, 0.3), (0.1, 0.85, 0.22))):
        piece.add(cylinder(size, size * 0.86, 0.05, 9, chamfer=0), BLOOM[0], at=(x, 0.025 + i * 0.002, z), vary=0.14)
    add_growth(piece, ((-2.1, 0.03, 0.2, 0.16), (2.15, 0.03, 0.2, 0.17), (-1.45, 0.1, 0.7, 0.13), (1.4, 0.1, 0.75, 0.14)), 1)
    piece.mark("portal", (0, 0, 0))
    piece.mark("light", (0, 1.7, 0.4))
    return piece


PIECES = [build_rift_gate, build_bloom_arch]
