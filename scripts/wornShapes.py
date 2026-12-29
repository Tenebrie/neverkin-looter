"""What the worn pieces of Slackwater Row share, such as the market's stalls: crooked poles, uneven boards, awnings that
sag, and how all of it ages. Its name doesn't begin with that of a kit, as it has no pieces of its own.

Whoever owns a stall treats it their way, which is in the file of each. Here is only what anybody's hands would do.
"""

import math

import bmesh
from mathutils import Vector

from slackwaterKit import CLOTH_SWAY, ROPE, Sway, line, mix, ramp, ring, value_noise
from slackwaterTrades import box, sheet, slab

# Everything around people is a little muted, so that they stand out from it.
SAILCLOTH = (0.66, 0.61, 0.51)
POST = (0.43, 0.35, 0.27)
MENDED = (0.52, 0.43, 0.32)
GRIME = (0.16, 0.14, 0.12)

# The market's stalls, from north to south: the awning, its keeper in the open, and the counter.
KEEPER = -0.4
AWNING = (-1.3, -0.5)
AWNING_WIDTH = 2.7
COUNTER = 0.85
COUNTER_Z = 0.52


def crooked(piece, start, end, thick, bend, sides=6):
    """A pole from one point to another, a little bent, and thinner at its end."""
    start, end = Vector(start), Vector(end)
    side = Vector((piece.jitter(bend), 0, piece.jitter(bend)))
    count = 5
    shape = line([start.lerp(end, i / count) + side * math.sin(math.pi * i / count) for i in range(count + 1)], thick, sides)
    long = (end - start).normalized()
    for vert in shape.verts:
        t = max(0, min(1, (vert.co - start).dot(long) / (end - start).length))
        middle = start.lerp(end, t) + side * math.sin(math.pi * t)
        vert.co = middle + (vert.co - middle) * (1.12 - 0.24 * t)
    return shape


def add_lashing(piece, at, radius, turns=3, turn=(0, 0, 0), color=ROPE):
    for i in range(turns):
        shape = ring(radius + 0.004 * (i % 2), 0.013, 6, 3)
        bmesh.ops.translate(shape, verts=shape.verts, vec=(0, (i - (turns - 1) / 2) * 0.024, 0))
        piece.add(shape, color, at=at, turn=(turn[0], turn[1] + piece.jitter(0.12), turn[2]), vary=0.12)


def board(length, height, depth, rng):
    """A board whose ends were never sawn straight."""
    shape = box(length, height, depth, chamfer=0.012)
    left, right = rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12)
    for vert in shape.verts:
        lean = left if vert.co.x < 0 else right
        vert.co.x += lean * vert.co.z
    return shape


def age_cloth(color, at, down):
    """Bleached where it lies open to the sky, and grimy where water runs down to and stands. `down` is 0 at the highest edge
    and 1 at the lowest."""
    value = 1.06 + 0.1 * value_noise(at, 1.3, 9)
    value *= 1 - 0.2 * ramp(0.55, 1.05, down + 0.25 * value_noise(at, 2.0, 3))
    value *= 1 - 0.14 * ramp(0.12, 0.0, down)
    color = mix(color, (0.62, 0.56, 0.46), 0.16 * ramp(-0.1, 0.4, value_noise(at, 1.1, 21)))
    return tuple(c * value for c in color)


def add_grime(color, at, most=0.55, high=0.42):
    """It creeps up from the deck."""
    return mix(color, GRIME, most * ramp(high, 0.0, at.y + 0.12 * value_noise(at, 3, 5)))


def pick_stripe(info, middle):
    """The colour of the stripe that a face of an awning is in, see `add_awning_cloth`."""
    stripes = info["stripes"]
    return stripes[min(len(stripes) - 1, max(0, int((middle.x / AWNING_WIDTH + 0.5) * len(stripes))))]


def add_awning_cloth(piece, point, stripes, rows=7, torn=(), long=(0.15, 0.23)):
    """An awning, which is where `point(u, v)` says, in stripes of these colours from west to east. Along its front hangs a flap
    for each, no two as long, and those that are `torn` hardly at all. They flutter a little."""
    count = len(stripes)
    piece.add(sheet(point, count * 2, rows, 0.012, rim=False), stripes[0], info={"stripes": stripes}, vary=0, surface="canvas", smooth=True)
    rng = piece.random
    half = AWNING_WIDTH / count / 2
    for i, color in enumerate(stripes):
        deep = 0.05 if i in torn else rng.uniform(*long)
        left, right = Vector(point(i / count, 1)), Vector(point((i + 1) / count, 1))
        middle = (left + right) / 2
        lean = math.atan2(right.y - left.y, right.x - left.x)
        skew = rng.uniform(-0.03, 0.03)
        shape = slab(
            [(-half, 0.015), (-half, -deep * 0.6), (-half * 0.55 + skew, -deep), (half * 0.45 + skew, -deep * rng.uniform(0.85, 1.05)), (half, -deep * 0.62), (half, 0.015)],
            0.012,
        )
        # From its own middle, so that it stays sewn on.
        flutter = Sway(middle, CLOTH_SWAY * 0.6, 0.6)
        piece.add(shape, color, at=middle, turn=(0, rng.uniform(-0.12, 0.05), lean), info={"cloth": True}, vary=0.05, sway=flutter, surface="canvas")


def lay_on(point, left, right, top, bottom, lift=0.012, skew=0.0):
    """What lies on an awning, between these shares of its width and its depth."""

    def lying(u, v):
        x, y, z = point(left + (right - left) * u + skew * v, top + (bottom - top) * v - skew * u)
        return (x, y + lift, z)

    return lying


def recolour(garment, colors):
    """The same garment in other colours, given in the order in which its own appear."""
    panels, pegs, fold = garment
    found = []
    for *_, color, extra in panels:
        for used in [color, *(band[2] for band in extra.get("bands", ()))]:
            if used not in found:
                found.append(used)
    swap = {old: colors[min(i, len(colors) - 1)] for i, old in enumerate(found)}
    changed = []
    for shape, columns, rows, bend, color, extra in panels:
        if "bands" in extra:
            extra = {**extra, "bands": [(start, end, swap[band]) for start, end, band in extra["bands"]]}
        changed.append((shape, columns, rows, bend, swap[color], extra))
    return changed, pegs, fold
