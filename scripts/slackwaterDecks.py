"""The decks of Slackwater Row, what holds them together, and what floats around them, for
`npm run models:slackwater`. The map they fit into is in docs/slackwaterRow.md.

The decks are most of what players see, and what monsters and items have to stand out from. So their
middles are large, quiet and mid-valued, and what there is to look at gathers along edges and seams.
Wear is painted as flat shapes with straight edges, lying on the deck, rather than as soft clouds.
Everything stays inside the deck's size on the map. Tops are at y = 0, trim at most 4 cm higher.
"""

import math
import random

import bmesh
from mathutils import Matrix, Vector

from slackwaterKit import (
    ALGAE,
    IRON,
    LAMP_SWAY,
    ROPE,
    SEA,
    TO_BLENDER,
    Piece,
    Sway,
    add_bolts,
    ball,
    box,
    cut,
    cylinder,
    disc,
    line,
    mix,
    puddle,
    ramp,
    rgb,
    ring,
    sag,
    steps,
    to_plank,
    value_noise,
    wear_edges,
)

# How far hulls reach down, below the lowest swell.
KEEL = -1.0
# How high painted shapes lie on a deck: under where occlusion looks from, so they cast none.
PAINT = 0.003
SEAM = (0.13, 0.12, 0.12)
RUSTED = (0.42, 0.31, 0.26)
CREAM = (0.74, 0.73, 0.68)
MUSTARD = (0.66, 0.62, 0.48)


# Flat shapes that lie on a deck: paint, rust, stains.


def flat(polygons):
    """Polygons of (x, z) points, all facing up."""
    bm = bmesh.new()
    for points in polygons:
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(points, [*points[1:], points[0]]))
        turned = points if area < 0 else list(reversed(points))
        bm.faces.new([bm.verts.new((x, 0, z)) for x, z in turned])
    return bm


def add_paint(piece, polygons, color, y=PAINT, vary=0.0, at=(0, 0), turn=0.0, info=None):
    if polygons:
        piece.add(flat(polygons), color, at=(at[0], y, at[1]), turn=(turn, 0, 0), vary=vary, info=info)


def blot(rng, x, z, radius_x, radius_z, sides=8, turn=0.0):
    """An uneven patch with straight edges."""
    points = []
    for i in range(sides):
        angle = math.tau * (i + rng.uniform(-0.3, 0.3)) / sides
        far = rng.uniform(0.7, 1.1)
        px, pz = math.cos(angle) * far * radius_x, math.sin(angle) * far * radius_z
        points.append(
            (x + px * math.cos(turn) - pz * math.sin(turn), z + px * math.sin(turn) + pz * math.cos(turn))
        )
    return points


def worn_strip(rng, start, end, width, wear=0.3, step=0.4):
    """A painted line in lengths of about `step`, some rubbed off, some nibbled at a corner."""
    (x0, z0), (x1, z1) = start, end
    length = math.hypot(x1 - x0, z1 - z0)
    along = ((x1 - x0) / length, (z1 - z0) / length)
    across = (-along[1], along[0])

    def point(t, side):
        return (x0 + along[0] * t + across[0] * side, z0 + along[1] * t + across[1] * side)

    count = max(1, round(length / step))
    cuts = [0.0, *(length * (i + rng.uniform(-0.3, 0.3)) / count for i in range(1, count)), length]
    phase = rng.uniform(0, 50)
    shapes = []
    for a, b in zip(cuts, cuts[1:]):
        middle = (a + b) / 2
        # From 0 to 1, in stretches, so the line is whole in places and gone in others.
        worn = 0.5 + 0.5 * value_noise(Vector((middle * 0.7, phase, 0)), 1) + rng.uniform(-0.2, 0.2)
        if worn < wear:
            continue
        half = width / 2
        corners = [point(a, -half), point(b, -half), point(b, half), point(a, half)]
        if worn < wear + 0.25:
            bite = rng.uniform(0.3, 0.8)
            side = rng.choice((-1, 1))
            t = a + (b - a) * bite
            keep = half * rng.uniform(-0.3, 0.5)
            corners = [point(a, -side * half), point(b, -side * half), point(b, side * keep), point(t, side * half), point(a, side * half)]
        shapes.append(corners)
    return shapes


def worn_ring(rng, x, z, inner, outer, wear=0.3, segments=36, start=0.0, end=math.tau):
    shapes = []
    phase = rng.uniform(0, 50)
    for i in range(segments):
        a, b = (start + (end - start) * (i + d) / segments for d in (0, 1))
        worn = 0.5 + 0.5 * value_noise(Vector((math.cos(a) * 1.5, math.sin(a) * 1.5, phase)), 1)
        if worn + rng.uniform(-0.15, 0.15) < wear:
            continue
        shapes.append(
            [
                (x + math.cos(angle) * radius, z + math.sin(angle) * radius)
                for angle, radius in ((a, inner), (b, inner), (b, outer), (a, outer))
            ]
        )
    return shapes


# Letters as strokes on a grid 4 wide and 6 high, from the bottom left, as a stencil has them.
LETTERS = {
    "A": ((0, 0, 0, 5), (4, 0, 4, 5), (1, 6, 3, 6), (1, 3, 3, 3)),
    "C": ((0, 1, 0, 5), (1, 6, 4, 6), (1, 0, 4, 0)),
    "E": ((0, 0, 0, 6), (1, 6, 4, 6), (1, 3, 3, 3), (1, 0, 4, 0)),
    "I": ((2, 0, 2, 6),),
    "K": ((0, 0, 0, 6), (1.2, 3, 4, 6), (1.2, 3, 4, 0)),
    "L": ((0, 0, 0, 6), (1, 0, 4, 0)),
    "N": ((0, 0, 0, 6), (4, 0, 4, 6), (0.8, 5.4, 3.2, 0.6)),
    "P": ((0, 0, 0, 6), (1, 6, 3, 6), (4, 4, 4, 5), (1, 3, 3, 3)),
    "R": ((0, 0, 0, 6), (1, 6, 3, 6), (4, 4, 4, 5), (1, 3, 3, 3), (2.4, 2.4, 4, 0)),
    "T": ((0, 6, 4, 6), (2, 0, 2, 5)),
    "7": ((0, 6, 4, 6), (3.8, 5, 1.6, 0)),
}


def stencil(rng, text, height, wear=0.0):
    """Letters around the origin, to be read from the south."""
    unit = height / 7
    shapes = []
    left = -(len(text) * 6 - 2) / 2
    for i, letter in enumerate(text):
        for x0, y0, x1, y1 in LETTERS.get(letter, ()):
            length = math.hypot(x1 - x0, y1 - y0)
            over = 0.42
            dx, dy = (x1 - x0) / length * over, (y1 - y0) / length * over
            ends = [
                ((left + i * 6 + x) * unit, (3 - y) * unit)
                for x, y in ((x0 - dx, y0 - dy), (x1 + dx, y1 + dy))
            ]
            shapes += worn_strip(rng, *ends, unit * 0.95, wear, step=unit * 2.2)
    return shapes


# Decks.


class Deck(Piece):
    """A deck of this size, with puddles as (x, z, radius)."""

    def __init__(self, name, width, depth, puddles=()):
        super().__init__(name, ground=None)
        self.half = (width / 2, depth / 2)
        self.puddles = puddles
        self.face_variation = 0
        self.smooth_tops = True
        self.occlusion = 0.4
        self.paint = paint_deck
        self.wet = wet_deck_top

    def to_edge(self, at):
        return min(self.half[0] - abs(at.x), self.half[1] - abs(at.z))


def wet_deck_top(piece, _part, at, normal):
    if normal.y > 0.9:
        return 0.6 + 0.4 * puddle(piece.puddles, at)
    return 0.45 if normal.y > 0.2 else 0.15


def paint_deck(piece, part, at, normal, color, middle):
    info = piece.infos[part]
    if "plank" in info:
        return paint_board(piece, info["plank"], at, normal, color)
    if "plate" in info:
        return paint_plate(piece, info["plate"], at, normal, color)
    if "hull" in info:
        return paint_hull(at, color)
    return color


def paint_board(piece, info, at, normal, color):
    """As the kit's planks, but quieter: soft grain, and darker only at the ends and the deck's edge."""
    across, along = to_plank(info, at)
    grain = info["grain"]
    band = min(grain, key=lambda one: abs(one[0] - across))[1]
    value = band * (1 + 0.04 * value_noise(at, 0.45, 7))
    value *= 1 - 0.1 * ramp(0.3, 0.0, info["length"] / 2 - abs(along))
    value *= 1 - 0.12 * ramp(1.1, 0.0, piece.to_edge(at))
    return wear_edges(tuple(c * value for c in color), normal, info["worn"])


def paint_plate(piece, info, at, normal, color):
    x, z, width, depth = info
    to_seam = min(width / 2 - abs(at.x - x), depth / 2 - abs(at.z - z))
    value = (1 + 0.05 * value_noise(at, 0.4, 13)) * (1 - 0.08 * ramp(0.3, 0, to_seam))
    value *= 1 - 0.1 * ramp(1.1, 0.0, piece.to_edge(at))
    return wear_edges(tuple(c * value for c in color), normal, 0.12)


def paint_hull(at, color):
    weed = ramp(SEA + 0.16, SEA - 0.02, at.y)
    return mix(color, ALGAE, 0.85 * weed)


def open_below(shape):
    """Without the faces that nobody sees."""
    shape.normal_update()
    bmesh.ops.delete(shape, geom=[f for f in shape.faces if f.normal.y < -0.3], context="FACES")
    return shape


def keep_top(shape):
    """Only the top and its chamfers, which is all that shows of what lies in a row."""
    shape.normal_update()
    bmesh.ops.delete(shape, geom=[f for f in shape.faces if f.normal.y < 0.3], context="FACES")
    return shape


def anywhere(_face):
    """For `cut`: chamfers as well. Left whole beside a cut top, they'd become needles that sparkle."""
    return True


def cuts_for(piece, start, end, middle, size, axis, wide):
    """Where to cut a top of a deck: every `size`, and closer where a puddle needs corners."""
    cuts = steps(start, end, size)
    for x, z, radius in piece.puddles:
        here, there = (x, z) if axis == 0 else (z, x)
        reach = 1.35 * radius
        if abs(there - wide[0]) > reach + wide[1]:
            continue
        low, high = max(start, here - middle - reach), min(end, here - middle + reach)
        if low < high:
            cuts = [at for at in cuts if not low <= at <= high] + steps(low - 0.14, high + 0.14, 0.14)
    return sorted(at for at in cuts if start + 0.05 < at < end - 0.05)


def add_board(piece, x, z, width, length, color, yaw=0.0, lift=0.0, vary=0.05, worn=0.1, y=0.0):
    """A plank for large decks, with fewer cuts than the kit's. Its length is along z unless turned."""
    rng = piece.random
    edges = sorted(rng.uniform(-0.38, 0.38) * width for _ in range(2 if width > 0.2 else 1))
    info = {
        "x": x,
        "z": z,
        "yaw": yaw,
        "width": width,
        "length": length,
        "worn": worn,
        "grain": [(at, rng.uniform(0.95, 1.04)) for at in (-width / 2, *edges, width / 2)],
    }
    board = keep_top(box(width, 0.05, length, chamfer=0.01))
    lies_along_x = abs(math.sin(yaw)) > 0.7
    middle, wide = (x, (z, width / 2)) if lies_along_x else (z, (x, width / 2))
    cut(board, 2, cuts_for(piece, -length / 2, length / 2, middle, 1.3, 0 if lies_along_x else 2, wide), anywhere)
    cut(board, 0, edges, anywhere)
    piece.add(
        board,
        color,
        at=(x, y - 0.025 + lift + piece.jitter(0.002), z),
        turn=(yaw, 0, piece.jitter(0.006)),
        vary=vary,
        info={"plank": info},
    )


def add_planks(piece, area, colors, width=(0.3, 0.4), length=(2.2, 4.2), along_x=False, gap=0.014, **look):
    """Fills (left, right, top, bottom) with rows of planks, along z or x."""
    rng = piece.random
    left, right, top, bottom = area
    low, high, start, end = (top, bottom, left, right) if along_x else (left, right, top, bottom)
    side = low
    while side < high - 0.02:
        wide = rng.uniform(*width)
        if high - side - wide < width[0] * 0.7:
            wide = high - side
        at = start
        while at < end - 0.02:
            # The first in a row may be short, so that the ends don't line up.
            long = rng.uniform(*length) * (rng.uniform(0.35, 1) if at == start else 1)
            if end - at - long < 0.8:
                long = end - at
            across, along = side + wide / 2, at + long / 2
            x, z = (along, across) if along_x else (across, along)
            add_board(piece, x, z, wide - gap, long - gap, rng.choice(colors), yaw=math.pi / 2 if along_x else 0, **look)
            at += long
        side += wide


def add_plate(piece, area, color, y=0.0, gap=0.02, vary=0.03, size=1.5, wear=True):
    left, right, top, bottom = area
    width, depth = right - left - gap, bottom - top - gap
    x, z = (left + right) / 2, (top + bottom) / 2
    plate = keep_top(box(width, 0.04, depth, chamfer=0.014))
    inner = 0.3
    for axis, long, middle, wide in ((0, width, x, (z, depth / 2)), (2, depth, z, (x, width / 2))):
        cuts = cuts_for(piece, -long / 2, long / 2, middle, size, axis, wide)
        if long > 1.2:
            cuts = sorted({*cuts, -long / 2 + inner, long / 2 - inner})
        cut(plate, axis, cuts, anywhere)
    piece.add(plate, color, at=(x, y - 0.02, z), vary=vary, info={"plate": (x, z, width, depth)} if wear else None)


def add_bed(piece, areas, color=SEAM, y=-0.035):
    """What shows in the seams of a deck."""
    add_paint(
        piece,
        [[(left, top), (right, top), (right, bottom), (left, bottom)] for left, right, top, bottom in areas],
        color,
        y=y,
    )


def add_seam_rust(piece, start, end, count, size=(0.12, 0.5), color=RUSTED):
    """Rust that creeps out from a seam to one side, as slivers with straight edges."""
    rng = piece.random
    shapes = []
    for _ in range(count):
        t = rng.uniform(0.05, 0.95)
        x, z = start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t
        long, wide = rng.uniform(*size), rng.uniform(0.04, 0.11)
        side = rng.choice((-1, 1))
        a, b, c = -long / 2, long / 2, rng.uniform(-0.2, 0.3) * long
        points = [(a, 0.012), (b, 0.012), (c + long * 0.15, wide), (c, wide * 0.8)]
        if start[0] == end[0]:
            shapes.append([(x + side * v, z + u) for u, v in points])
        else:
            shapes.append([(x + u, z + side * v) for u, v in points])
    add_paint(piece, shapes, color, vary=0.05)


def add_hull(piece, color, stripe, trim, stripe_y=-0.32, inset=0.07, trim_width=0.34, trim_height=0.03, lay_trim=None):
    """The sides of a deck down into the sea, a painted stripe, a rub rail, and the trim along the edge. `lay_trim(x, z, along_x)` puts down the trim of
    the side whose middle is there, instead, and then everything ends where it meets the next, rather than inside of it."""
    half_x, half_z = piece.half
    for x, z, along_x, long in (
        (0, half_z, True, half_x),
        (0, -half_z, True, half_x),
        (half_x, 0, False, half_z),
        (-half_x, 0, False, half_z),
    ):
        def place(inward, y, thick, tall, shade, short=0.0, info=None, vary=0.03, chamfer=0.02):
            size = (2 * long - 2 * short, tall, thick) if along_x else (thick, tall, 2 * long - 2 * short)
            shape = box(*size, chamfer=chamfer)
            if info:
                cut(shape, 1, [SEA + 0.16 - y, SEA - 0.02 - y], lambda face: abs(face.normal.y) < 0.5)
            shift = inward + thick / 2
            at = (x, y, z - math.copysign(shift, z)) if along_x else (x - math.copysign(shift, x), y, z)
            piece.add(shape, shade, at=at, vary=vary, info=info)

        ends = lay_trim and not along_x
        place(inset, (KEEL - 0.06) / 2, 0.08, -KEEL - 0.06, color, short=inset + 0.08 if ends else inset, info={"hull": True}, chamfer=0)
        place(inset - 0.012, stripe_y, 0.03, 0.1, stripe, short=inset + 0.018 if ends else inset - 0.012, chamfer=0.005)
        place(0, -0.15, 0.1, 0.11, trim, short=0.1 if ends else 0)
        # Mitred by letting the sides stop short.
        if lay_trim:
            lay_trim(x, z, along_x)
            continue
        place(0, trim_height - 0.05, trim_width, 0.1, trim, short=0 if along_x else trim_width)


# The square's opening for the conduit: its middle and its radius.
OPENING = (0.0, -5.0, 1.0)
SQUARE_PUDDLES = ((-3.4, 1.6, 0.8), (3.2, -2.4, 0.6), (1.4, 6.4, 0.7), (-4.0, -6.6, 0.55))
STEEL_PAINTS = ((0.50, 0.59, 0.65), (0.53, 0.61, 0.65), (0.48, 0.57, 0.63))


def holed(area, x, z, radius, segments=32):
    """A square plate with a round hole, as quads from the hole to the rim, facing up."""
    left, right, top, bottom = area
    polygons = []

    def rim(angle):
        dx, dz = math.cos(angle), math.sin(angle)
        far = min(
            ((right if dx > 0 else left) - x) / dx if abs(dx) > 1e-6 else 1e9,
            ((bottom if dz > 0 else top) - z) / dz if abs(dz) > 1e-6 else 1e9,
        )
        return (x + dx * far, z + dz * far)

    for i in range(segments):
        a, b = math.tau * i / segments, math.tau * (i + 1) / segments
        polygons.append(
            [
                (x + math.cos(a) * radius, z + math.sin(a) * radius),
                (x + math.cos(b) * radius, z + math.sin(b) * radius),
                rim(b),
                rim(a),
            ]
        )
    return polygons


def add_opening(piece, area):
    """The plate around the opening: a raised steel lip, a wall down into the sea, a warning ring."""
    rng = piece.random
    x, z, radius = OPENING
    left, right, top, bottom = area
    inside = (left + 0.01, right - 0.01, top + 0.01, bottom - 0.01)
    # In two rings, so that the lip's shade stays beside it.
    near = [
        [(x + math.cos(t) * r, z + math.sin(t) * r) for t, r in ((a, radius), (b, radius), (b, 1.25), (a, 1.25))]
        for a, b in ((math.tau * i / 32, math.tau * (i + 1) / 32) for i in range(32))
    ]
    piece.add(
        flat(near + holed(inside, x, z, 1.25)),
        STEEL_PAINTS[0],
        vary=0,
        info={"plate": (x, z, right - left, bottom - top)},
    )
    add_paint(piece, holed(area, x, z, radius), SEAM, y=-0.035)
    segments = 32
    wall = bmesh.new()
    for i in range(segments):
        a, b = math.tau * i / segments, math.tau * (i + 1) / segments
        corners = [(math.cos(t) * radius, y, math.sin(t) * radius) for t, y in ((a, 0.0), (b, 0.0), (b, KEEL), (a, KEEL))]
        wall.faces.new([wall.verts.new(corner) for corner in corners])
    wall.normal_update()
    for face in wall.faces:
        middle = face.calc_center_median()
        if face.normal.x * middle.x + face.normal.z * middle.z > 0:
            face.normal_flip()
    piece.add(wall, 0x4A4E4E, at=(x, 0, z), info={"hull": True})
    piece.add(ring(radius + 0.05, 0.045, segments, 6), 0x6A6E6C, at=(x, 0.0, z), vary=0)
    # Yellow, with dark bars, as around anything that people keep falling into.
    add_paint(piece, worn_ring(rng, x, z, 1.28, 1.56, wear=0.18, segments=48), MUSTARD, vary=0.02)
    bars = []
    for i in range(16):
        a = math.tau * i / 16
        if rng.random() < 0.8:
            bars.append(
                [
                    (x + math.cos(t) * r, z + math.sin(t) * r)
                    for t, r in ((a, 1.28), (a + 0.13, 1.28), (a + 0.23, 1.56), (a + 0.1, 1.56))
                ]
            )
    add_paint(piece, bars, (0.27, 0.27, 0.27), y=PAINT + 0.0008)


def add_tide_mark(piece, x, z, color):
    """The town's own mark, painted by hand: slack water, between the tide that rises and the one that
    falls."""
    rng = piece.random
    shapes = worn_ring(rng, x, z, 1.62, 1.78, wear=0.22, segments=44)
    for row, reach in ((-0.42, 0.95), (0.0, 1.25), (0.42, 0.95)):
        count = 6
        points = [
            (x - reach + 2 * reach * i / count, z + row + (0.11 if i % 2 else -0.11)) for i in range(count + 1)
        ]
        for a, b in zip(points, points[1:]):
            shapes += worn_strip(rng, a, b, 0.13, wear=0.12, step=0.5)
    for dz in (-1, 1):
        shapes.append([(x - 0.24, z + dz * 0.88), (x + 0.24, z + dz * 0.88), (x, z + dz * 1.25)])
    add_paint(piece, shapes, color, vary=0)


def add_hatch(piece, x, z, width, depth, color, handle=IRON):
    piece.add(box(width + 0.12, 0.03, depth + 0.12, chamfer=0.01), tuple(c * 0.72 for c in rgb(color)), at=(x, 0.0, z))
    piece.add(open_below(box(width, 0.05, depth)), color, at=(x, 0.015, z))
    for side in (-1, 1):
        piece.add(box(0.06, 0.03, 0.16, chamfer=0.006), IRON, at=(x + side * width * 0.3, 0.045, z - depth / 2 - 0.02))
    piece.add(line([(x - 0.1, 0.04, z + depth * 0.3), (x - 0.1, 0.07, z + depth * 0.3), (x + 0.1, 0.07, z + depth * 0.3), (x + 0.1, 0.04, z + depth * 0.3)], 0.014), handle, vary=0)


def add_cleat(piece, x, z, along_x=True, y=0.03):
    """Low enough to stand along any edge, with a turn of rope left on it."""
    turn = 0 if along_x else math.pi / 2
    piece.add(box(0.34, 0.03, 0.14, chamfer=0.008), 0x7E858C, at=(x, y + 0.01, z), turn=(turn, 0, 0))
    piece.add(box(0.12, 0.1, 0.07), 0x7E858C, at=(x, y + 0.06, z), turn=(turn, 0, 0))
    piece.add(box(0.44, 0.05, 0.07), 0x9298A0, at=(x, y + 0.13, z), turn=(turn, 0, 0))
    piece.add(ring(0.095, 0.028, 6, 4), ROPE, at=(x, y + 0.055, z), turn=(turn, 0, 0))


def build_square_deck():
    """The square, 12 x 18 m: a steel pontoon of large plates in greyed paint, with the opening for the
    conduit and the town's mark where everyone arrives."""
    piece = Deck("squareDeck", 12, 18, SQUARE_PUDDLES)
    piece.metal = 0.6
    rng = piece.random
    edge = 0.34
    columns = (-6 + edge, -2, 2, 6 - edge)
    rows = (
        (-9 + edge, -5.4, -1.2, 3.2, 6.6, 9 - edge),
        (-9 + edge, -7, -3, 1.2, 4.8, 9 - edge),
        (-9 + edge, -6.6, -2.2, 1.8, 6.0, 9 - edge),
    )
    # Plates that were painted again, later, with what there was.
    repainted = {(0, 1): (0.46, 0.62, 0.62), (2, 3): (0.62, 0.64, 0.61), (0, 4): (0.62, 0.64, 0.62), (2, 0): (0.46, 0.60, 0.61)}
    for column, (left, right) in enumerate(zip(columns, columns[1:])):
        for row, (top, bottom) in enumerate(zip(rows[column], rows[column][1:])):
            area = (left, right, top, bottom)
            if (column, row) == (1, 1):
                add_opening(piece, area)
                continue
            add_bed(piece, [area])
            add_plate(piece, area, repainted.get((column, row)) or rng.choice(STEEL_PAINTS))
            corners = [(x, 0.004, z) for x in (left + 0.12, right - 0.12) for z in (top + 0.12, bottom - 0.12)]
            add_bolts(piece, corners, color=0x565450, size=0.05)
            if row > 0:
                add_seam_rust(piece, (left, top), (right, top), rng.randint(1, 3))
        if column > 0:
            add_seam_rust(piece, (left, -8.6), (left, 8.6), 5)
    add_tide_mark(piece, 0, 3, (0.70, 0.73, 0.72))
    # A worn line just inside the edge, to say where the deck ends.
    for start, end in (
        ((-5.4, 8.4), (5.4, 8.4)),
        ((-5.4, -8.4), (5.4, -8.4)),
        ((-5.4, -8.3), (-5.4, 8.3)),
        ((5.4, -8.3), (5.4, 8.3)),
    ):
        add_paint(piece, worn_strip(rng, start, end, 0.1, wear=0.36, step=0.9), MUSTARD, vary=0.03)
    # Doubler plates over old holes, and two hatches, near the edges.
    for x, z, width, depth, turn, color in (
        (-4.5, 4.6, 0.9, 1.2, 0.0, (0.52, 0.47, 0.45)),
        (4.4, -7.6, 1.2, 0.8, 0.0, (0.60, 0.58, 0.50)),
        (4.7, 0.4, 0.7, 0.9, 0.0, (0.44, 0.54, 0.60)),
    ):
        piece.add(open_below(box(width, 0.03, depth, chamfer=0.012)), color, at=(x, 0.005, z), turn=(turn, 0, 0))
        add_bolts(piece, [(x + dx * width * 0.42, 0.024, z + dz * depth * 0.42) for dx in (-1, 0, 1) for dz in (-1, 1)], color=0x565450, size=0.045)
    add_hatch(piece, 4.3, 7.3, 1.0, 1.0, (0.60, 0.56, 0.44))
    add_hatch(piece, -4.4, -7.6, 1.1, 0.8, (0.45, 0.50, 0.50))
    add_hull(piece, (0.50, 0.30, 0.24), (0.66, 0.60, 0.48), (0.42, 0.50, 0.57), trim_width=edge)
    add_edge_bolts(piece, 0.17, 1.0)
    for x, z, along_x in ((-5.83, -3.2, False), (5.83, -6.4, False), (-5.83, 5.6, False), (5.83, 3.6, False), (-3.4, 8.83, True), (3.0, 8.83, True)):
        add_cleat(piece, x, z, along_x)
    return piece


def add_edge_bolts(piece, inset, apart, y=0.034, color=0x5E5A54):
    half_x, half_z = piece.half
    spots = []
    for x in steps(-half_x, half_x, apart):
        spots += [(x, y, half_z - inset), (x, y, inset - half_z)]
    for z in steps(-half_z, half_z, apart):
        spots += [(half_x - inset, y, z), (inset - half_x, y, z)]
    add_bolts(piece, spots, color=color, size=0.05)


FERRY_BLUES = ((0.46, 0.59, 0.70), (0.48, 0.61, 0.71), (0.45, 0.57, 0.68))
FERRY_PUDDLES = ((-3.6, 3.4, 0.7), (2.6, 0.8, 0.6), (4.2, 4.6, 0.5), (-5.0, -1.6, 0.5))


def add_sockets(piece, spots):
    """Where the cars were lashed down: a sunken cross in a ring, in rows along the lanes."""
    rings, wells = [], []
    for x, z in spots:
        rings.append([(x + math.cos(a) * 0.11, z + math.sin(a) * 0.11) for a in (math.tau * i / 8 for i in range(8))])
        wells += [
            [(x - 0.075, z - 0.022), (x + 0.075, z - 0.022), (x + 0.075, z + 0.022), (x - 0.075, z + 0.022)],
            [(x - 0.022, z - 0.075), (x + 0.022, z - 0.075), (x + 0.022, z + 0.075), (x - 0.022, z + 0.075)],
        ]
    add_paint(piece, rings, (0.37, 0.47, 0.56))
    add_paint(piece, wells, (0.20, 0.25, 0.30), y=PAINT + 0.0008)


def build_ferry_deck():
    """The car deck of an old ferry, 13 x 12 m: blue paint, the lanes still on it, and the ramp at its
    eastern end, where the cars drove off. Her name is on her southern side."""
    piece = Deck("ferryDeck", 13, 12, FERRY_PUDDLES)
    piece.metal = 0.35
    rng = piece.random
    edge = 0.3
    ramp_at = 5.1
    columns = (-6.5 + edge, -2.6, 1.3, ramp_at)
    rows = (
        (-6 + edge, -3.4, 0.5, 3.3, 6 - edge),
        (-6 + edge, -2.2, 1.9, 6 - edge),
        (-6 + edge, -3.4, 0.5, 4.0, 6 - edge),
    )
    odd = {(0, 2): (0.50, 0.65, 0.69), (2, 1): (0.51, 0.63, 0.71)}
    for column, (left, right) in enumerate(zip(columns, columns[1:])):
        for row, (top, bottom) in enumerate(zip(rows[column], rows[column][1:])):
            area = (left, right, top, bottom)
            add_bed(piece, [area], color=(0.12, 0.15, 0.19))
            add_plate(piece, area, odd.get((column, row)) or rng.choice(FERRY_BLUES), gap=0.014, vary=0.02)
            if row > 0:
                add_seam_rust(piece, (left, top), (right, top), rng.randint(1, 2))
    # Paint that tyres wore through, down to an older, paler coat.
    for z in (0.05, 0.75, 2.45, 3.85):
        add_paint(piece, worn_strip(rng, (-5.9, z), (4.6, z), 0.2, wear=0.62, step=1.1), (0.52, 0.64, 0.73), y=PAINT - 0.001)
    for z in (-0.9, 1.7, 4.6):
        add_paint(piece, worn_strip(rng, (-6.0, z), (ramp_at - 0.2, z), 0.14, wear=0.27, step=0.8), CREAM, vary=0.02)
    add_sockets(piece, [(x, z) for z in (0.4, 3.15) for x in (-5.4, -3.6, -1.8, 0.0, 1.8, 3.6) if z < 1 or x < -4.5])
    add_paint(piece, stencil(rng, "KEEP CLEAR", 0.72, wear=0.12), CREAM, at=(-1.6, 3.15))
    # An arrow towards the ramp.
    arrow = [[(-0.9, -0.1), (0.2, -0.1), (0.2, 0.1), (-0.9, 0.1)], [(0.26, -0.34), (0.95, 0.0), (0.26, 0.34)]]
    add_paint(piece, arrow, CREAM, at=(3.5, 3.15))
    # The ramp: ribbed plates behind a hinge, and stripes that say so.
    bays = (-6 + edge, -2.0, 2.0, 6 - edge)
    for top, bottom in zip(bays, bays[1:]):
        area = (ramp_at, 6.5 - edge, top, bottom)
        add_bed(piece, [area], color=(0.12, 0.15, 0.19))
        add_plate(piece, area, (0.47, 0.53, 0.58), gap=0.03, size=2.5)
        for x in (5.45, 5.65, 5.85, 6.05):
            piece.add(open_below(box(0.05, 0.03, bottom - top - 0.3, chamfer=0.01)), (0.54, 0.59, 0.62), at=(x, 0.006, (top + bottom) / 2), vary=0.03)
    for z in steps(-6, 6, 1.0):
        piece.add(cylinder(0.035, 0.035, 0.42, 6, chamfer=0), 0x55606A, at=(ramp_at, 0.0, z), turn=(0, math.pi / 2, 0))
    slants = []
    z = -5.5
    while z < 5.4:
        if rng.random() < 0.85:
            slants.append([(ramp_at - 0.34, z + 0.2), (ramp_at - 0.08, z), (ramp_at - 0.08, z + 0.22), (ramp_at - 0.34, z + 0.42)])
        z += 0.46
    add_paint(piece, slants, MUSTARD, vary=0.03)
    add_hull(piece, (0.70, 0.71, 0.68), (0.34, 0.46, 0.60), (0.62, 0.64, 0.63), stripe_y=-0.24, trim_width=edge)
    add_edge_bolts(piece, 0.15, 1.5)
    name = flat(stencil(rng, "PATIENCE", 0.3))
    piece.add(name, (0.22, 0.31, 0.42), at=(-3.4, -0.45, 5.934), turn=(0, math.pi / 2, 0), vary=0)
    for x, z, along_x in ((-6.35, 2.4, False), (6.35, -4.6, False), (6.35, 4.6, False), (-3.0, 5.85, True), (2.4, 5.85, True)):
        add_cleat(piece, x, z, along_x)
    return piece


TARRED = ((0.49, 0.50, 0.55), (0.51, 0.52, 0.56), (0.47, 0.48, 0.53), (0.53, 0.52, 0.55))
FRESH_TAR = (0.27, 0.28, 0.33)
YARD_PUDDLES = ((-3.8, 2.6, 0.7), (0.6, -0.4, 0.6), (-1.6, 4.9, 0.5), (4.6, -3.6, 0.5))
SLIP = (3.3, 1.5)  # The middle of the slip's rails, and how far they are apart.


def add_overspray(piece, x, z, long, wide, color):
    """What is left of painting a boat: colour on the deck all around where her hull stood."""
    rng = piece.random

    def outline(t):
        # From the bow in the south, up one side and down the other. The stern is cut off square.
        side = 1 if t < 0.5 else -1
        along = 1 - 2 * (2 * t if t < 0.5 else 2 - 2 * t)
        beam = wide / 2 * (1 - max(0, along) ** 2.2) * (1 - 0.25 * max(0, -along))
        return Vector((x + side * beam, z + along * long / 2))

    count = 34
    shapes = []
    for i in range(count):
        a, b = outline(i / count), outline((i + 1) / count)
        if (b - a).length < 0.02 or rng.random() < 0.22 or 0.44 < i / count < 0.56:
            continue
        away = ((a + b) / 2 - Vector((x, z))).normalized()
        far = [rng.uniform(0.05, 0.3) for _ in range(2)]
        shapes.append([tuple(a), tuple(b), tuple(b + away * far[1]), tuple((a + b) / 2 + away * max(far) * 1.25), tuple(a + away * far[0])])
    add_paint(piece, shapes, color, vary=0)
    drops = [blot(rng, *(outline(rng.random()) * 1.0 + Vector((rng.uniform(-0.6, 0.6), rng.uniform(-0.5, 0.5)))), 0.05, 0.04, 5) for _ in range(9)]
    add_paint(piece, [d for d in drops if abs(d[0][0] - x) > wide / 2], color, vary=0)


def build_yard_deck():
    """The boatyard, 12 x 12 m: broad tarred planks, a slip with rails for hauling boats up, and the
    outline of the last one that was painted here."""
    piece = Deck("yardDeck", 12, 12, YARD_PUDDLES)
    rng = piece.random
    edge = 0.32
    inner = 6 - edge
    middle, apart = SLIP
    rails = (middle - apart / 2, middle + apart / 2)
    slip_top = -1.4
    look = {"along_x": True, "width": (0.4, 0.52), "length": (2.6, 4.6), "gap": 0.016, "vary": 0.035, "worn": 0.12}
    add_bed(piece, [(-inner, inner, -inner, inner)])
    add_planks(piece, (-inner, inner, -inner, slip_top), TARRED, **look)
    add_planks(piece, (-inner, rails[0] - 0.09, slip_top, inner), TARRED, **look)
    add_planks(piece, (rails[1] + 0.09, inner, slip_top, inner), TARRED, **look)
    # Between the rails, sleepers rubbed pale by keels.
    add_planks(piece, (rails[0] + 0.09, rails[1] - 0.09, slip_top, inner), ((0.57, 0.57, 0.58), (0.60, 0.59, 0.59)), **{**look, "length": (5, 6)})
    for x in rails:
        piece.add(open_below(box(0.07, 0.05, inner - slip_top, chamfer=0.012)), (0.56, 0.58, 0.60), at=(x, -0.012, (slip_top + inner) / 2), vary=0.02)
        for z in steps(slip_top, inner, 1.4):
            piece.add(open_below(box(0.17, 0.02, 0.12, chamfer=0.005)), (0.40, 0.36, 0.35), at=(x, 0.002, z))
    piece.add(box(apart + 0.5, 0.05, 0.16), (0.60, 0.54, 0.38), at=(middle, 0.012, slip_top - 0.02))
    add_overspray(piece, middle, 2.4, 5.0, 2.35, (0.70, 0.57, 0.50))
    # Tar, where it was poured into the seams last and where the bucket stood.
    add_paint(
        piece,
        [
            blot(rng, x, z, rx, rz, 9)
            for x, z, rx, rz in ((-5.1, 4.9, 0.42, 0.34), (-4.5, 5.3, 0.16, 0.12), (-5.3, -0.6, 0.2, 0.42), (5.2, 4.2, 0.24, 0.3), (0.2, 5.3, 0.4, 0.16))
        ],
        FRESH_TAR,
        vary=0.04,
    )
    # A few seams caulked anew.
    for z, start, end in ((3.55, -5.2, -2.6), (1.2, -5.6, -3.4), (4.6, -1.8, 1.4)):
        add_paint(piece, worn_strip(rng, (start, z), (end, z), 0.05, wear=0.1, step=0.5), FRESH_TAR)
    # A square of newer wood let in, and a hatch.
    add_plate(piece, (-3.0, -2.0, 4.1, 4.9), (0.59, 0.58, 0.57), y=0.022, wear=False)
    add_bolts(piece, [(x, 0.026, z) for x in (-2.9, -2.1) for z in (4.2, 4.8)], color=0x55504C, size=0.05)
    add_hatch(piece, -5.0, 2.2, 0.8, 1.0, (0.52, 0.52, 0.54))
    add_hull(piece, (0.27, 0.27, 0.30), (0.60, 0.44, 0.36), (0.52, 0.51, 0.51), trim_width=edge)
    add_edge_bolts(piece, 0.16, 1.5, color=0x4E4A48)
    for x, z, along_x in ((-5.84, 0.6, False), (-5.84, -4.4, False), (5.84, 1.0, False), (-3.6, 5.84, True), (0.6, 5.84, True)):
        add_cleat(piece, x, z, along_x)
    return piece


SCRUBBED = ((0.63, 0.62, 0.58), (0.66, 0.64, 0.60), (0.61, 0.60, 0.57), (0.64, 0.61, 0.56))
CHALK = (0.84, 0.84, 0.82)
MARKET_PUDDLES = ((-2.2, 1.8, 0.6), (1.6, 0.2, 0.5), (-4.8, 2.6, 0.45))


def add_hopscotch(piece, x, z, turn):
    """Somebody small lives here."""
    rng = piece.random
    size = 0.46
    shapes = []
    cells = [(0, 0), (0, 1), (-0.5, 2), (0.5, 2), (0, 3), (-0.5, 4), (0.5, 4)]
    for cx, row in cells:
        left, top = (cx - 0.5) * size, -row * size
        corners = [(left, top), (left + size, top), (left + size, top - size), (left, top - size)]
        for a, b in zip(corners, [*corners[1:], corners[0]]):
            shapes += worn_strip(rng, a, b, 0.035, wear=0.1, step=0.25)
    top = -5 * size
    arc = [(math.cos(a) * size, top - math.sin(a) * size * 0.8) for a in (math.pi * i / 7 for i in range(8))]
    for a, b in zip(arc, arc[1:]):
        shapes += worn_strip(rng, a, b, 0.035, wear=0.05, step=0.3)
    # A sun beside it, drawn by someone who was waiting for their turn.
    sun = (0.95, -0.5)
    shapes += worn_ring(rng, *sun, 0.13, 0.165, wear=0, segments=9)
    for i in range(7):
        a = math.tau * i / 7
        near, far = 0.21, 0.32
        shapes += worn_strip(rng, (sun[0] + math.cos(a) * near, sun[1] + math.sin(a) * near), (sun[0] + math.cos(a) * far, sun[1] + math.sin(a) * far), 0.03, wear=0)
    # Above boards that aren't quite level.
    add_paint(piece, shapes, CHALK, y=0.007, at=(x, z), turn=turn, info={"lies": True})
    # Its shade would fall on one of two lines that share a place, and not on the other.
    piece.add(ball(0.05), (0.42, 0.44, 0.47), at=(x + 0.1, 0.03, z - 1.1), info={"lies": True})


# All of the market's planks are made of the shared surfaces, and those around its stalls are worn the most. Each stall leaves
# something of its own on them. The far corner is still close to what it was, as the decks beside it are.
TRODDEN = ((0.46, 0.41, 0.35), (0.40, 0.36, 0.31), (0.48, 0.42, 0.35), (0.42, 0.39, 0.35), (0.44, 0.37, 0.30))
FOOD, PARTS, PLANTS = (-0.75, 2.75), (2.75, -1.9), (4.6, 1.3)
# Where feet go: along the counters, and from there to the gangway, the seams and each other.
WAYS = (
    ((0.9, 1.25), (-1.9, 1.35)),
    ((-1.9, 1.35), (-3.3, 2.5)),
    ((-3.3, 2.5), (-4.1, 4.0)),
    ((-1.2, 1.3), (-0.6, 0.0)),
    ((-0.6, 0.0), (-2.6, -2.4)),
    ((-2.6, -2.4), (-6.0, -2.9)),
    ((-0.6, 0.0), (0.7, 0.1)),
    ((0.7, 0.1), (2.3, 1.05)),
    ((2.3, 1.05), (2.75, 2.2)),
)
POT_AT = (-1.3, 2.13)
# Oil, as (x, z, radius): in front of the parts stall, under its bucket, and where something was dragged away.
OIL_SPOTS = ((1.55, 0.05, 0.4), (3.05, 0.45, 0.34), (2.35, 0.55, 0.16), (2.9, -1.9, 0.35), (0.85, -1.1, 0.2))
OIL = (0.25, 0.23, 0.27)
MOSSY = (0.27, 0.33, 0.18)


def to_line(at, start, end):
    """How far a point is from a line between two others, seen from above."""
    x, z = end[0] - start[0], end[1] - start[1]
    t = min(1, max(0, ((at.x - start[0]) * x + (at.z - start[1]) * z) / (x * x + z * z)))
    return math.hypot(at.x - start[0] - x * t, at.z - start[1] - z * t)


def around(at, stall, inner, outer):
    """1 around a stall, and 0 further out."""
    away = math.hypot((at.x - stall[0]) / 1.15, at.z - stall[1])
    return ramp(outer, inner, away + 0.35 * value_noise(at, 0.8, 31))


def wear(at):
    """How worn planks are, from about a half in the far corner to 1 around the stalls."""
    return 0.45 + 0.55 * max(around(at, FOOD, 2.1, 3.6), around(at, PARTS, 1.9, 3.4), around(at, PLANTS, 1.9, 3.4))


def dampness(at):
    """Along the water in the south, further in here and there, and wherever plants are watered."""
    tongues = 0.65 + 0.7 * value_noise(Vector((at.x, 0, 0)), 0.9, 17) + 0.2 * value_noise(at, 1.9, 5)
    along = ramp(tongues + 0.35, tongues - 0.25, 4 - at.z)
    return max(along, ramp(0.35, 0.8, around(at, PLANTS, 0.9, 2.2) + 0.5 * value_noise(at, 1.6, 23)))


def oil_on(at):
    ragged = 0.12 * value_noise(at, 3.1, 12)
    return max(ramp(radius, radius * 0.45, math.hypot(at.x - x, (at.z - z) * 1.2) + ragged) for x, z, radius in OIL_SPOTS)


def paint_market(piece, part, at, normal, color, middle):
    color = paint_deck(piece, part, at, normal, color, middle)
    worn = piece.infos[part].get("trodden")
    if worn is None:
        return color
    # Feet rub planks pale, and dirt stays where nobody walks. Close to the lamp in the west more of it, as its light hides much.
    trodden = max(ramp(0.72, 0.22, to_line(at, *way) + 0.14 * value_noise(at, 1.4, 52)) for way in WAYS)
    lit = ramp(4.2, 1.6, math.hypot(at.x + 5.0, at.z - 3.0))
    shade = (1 + 0.18 * value_noise(at, 0.7, 41)) * (0.92 - 0.22 * lit + (0.14 + 0.2 * lit) * trodden)
    old = mix(worn, (0.67, 0.62, 0.54), 0.85 * trodden)
    under = ramp(1.5, 0.9, abs(at.x - FOOD[0] - 0.15)) * ramp(0.6, 0.15, abs(at.z - 2.2))
    shade *= 1 - 0.26 * under
    spilled = ramp(0.75, 0.2, math.hypot(at.x - POT_AT[0], at.z - POT_AT[1]) + 0.25 * value_noise(at, 2.2, 8))
    old = mix(old, (0.27, 0.20, 0.15), 0.35 * spilled)
    # Damp shows as a shine more than as a stain, or it turns to murk in the shade.
    old = mix(old, (0.32, 0.35, 0.33), 0.42 * dampness(at))
    old = mix(old, OIL, 0.6 * oil_on(at))
    # Moss, in the seams first.
    info = piece.infos[part].get("plank")
    if info:
        across, _ = to_plank(info, at)
        in_seam = ramp(0.25, 0.5, abs(across) / info["width"])
        grown = ramp(0.25, 0.75, around(at, PLANTS, 0.7, 2.3) + 0.45 * value_noise(at, 1.5, 60)) * (1 - 0.8 * trodden)
        old = mix(old, MOSSY, grown * (0.2 + 0.55 * in_seam))
    return mix(color, tuple(c * shade for c in wear_edges(old, normal, 0.1)), wear(at))


def weather_market(piece, part, at, _normal):
    if piece.infos[part].get("still"):
        # Smooth as metal, but without its rust.
        return 0.0, 1.0
    return ramp(0.2, 0.8, wear(at)), max(dampness(at), oil_on(at))


def add_trodden_planks(piece, area, width, length, gap):
    """As `add_planks`, along z, but worn: ends that were never straight, wider seams, and here and there a board that sank or was
    let in later."""
    rng = piece.random
    left, right, top, bottom = area
    side = left
    while side < right - 0.02:
        wide = rng.uniform(*width)
        if right - side - wide < width[0] * 0.7:
            wide = right - side
        at = top
        while at < bottom - 0.02:
            long = rng.uniform(*length) * (rng.uniform(0.35, 1) if at == top else 1)
            if bottom - at - long < 0.8:
                long = bottom - at
            add_trodden_board(piece, side + wide / 2, at + long / 2, wide - gap, long - gap, rng.choice(SCRUBBED))
            at += long
        side += wide


def add_trodden_board(piece, x, z, width, length, color):
    # Apart from the piece's own numbers, so that a board stays as it is when another changes.
    rng = random.Random(f"{x:.2f} {z:.2f}")
    near = wear(Vector((x, 0, z)))
    board = keep_top(box(width - rng.uniform(0, 0.014) * near, 0.05, length, chamfer=0.01))
    cut(board, 2, steps(-length / 2, length / 2, 0.24), anywhere)
    cut(board, 0, [rng.uniform(-0.1, 0.1) * width], anywhere)
    skews = [rng.uniform(-0.13, 0.13) for _ in range(2)]
    short = [rng.uniform(0, 0.02) for _ in range(2)]
    bend = rng.uniform(-0.006, 0.006)
    for vert in board.verts:
        end = 0 if vert.co.z < 0 else 1
        if abs(vert.co.z) > length / 2 - 0.03:
            way = 1 if end else -1
            here = wear(Vector((x, 0, z + vert.co.z)))
            inward = short[end] + abs(skews[end]) * width / 2 + skews[end] * vert.co.x
            # The deck's own edge covers the last ones.
            vert.co.z -= way * here * max(0, inward)
        vert.co.x += bend * math.cos(math.pi * vert.co.z / length) * near
    info = {"x": x, "z": z, "yaw": 0, "width": width, "length": length, "worn": 0.08, "grain": [(-width / 2, 1), (width / 2, 1)]}
    tone = rng.choice(TRODDEN)
    # One in six comes from another boat, and is much darker.
    dark = 0.7 if rng.random() < 0.17 else rng.uniform(0.92, 1.1)
    sunk = -0.006 * near if rng.random() < 0.25 else 0
    piece.add(
        board,
        color,
        at=(x, -0.025 + sunk + rng.uniform(-0.002, 0.002), z),
        turn=(rng.uniform(-0.003, 0.003) * near, 0, rng.uniform(-0.012, 0.012) * near),
        vary=0.025,
        info={"plank": info, "trodden": tuple(c * dark for c in tone)},
        surface="wood",
    )
    for end in (-1, 1):
        at = Vector((x, 0, z + end * (length / 2 - 0.09)))
        if wear(at) < 0.7 or abs(at.z) > 3.6:
            continue
        for across in (-0.27, 0.27):
            nail = (x + across * width, 0.0035 + sunk, at.z + rng.uniform(-0.012, 0.012))
            piece.add(disc(0.013, 0.013, 5, 0), (0.20, 0.17, 0.15), at=nail, vary=0.1, info={"lies": True})


def add_litter(piece):
    """What each trade drops: leaves and earth around the plants, screws and bits of wire around the parts."""
    rng = random.Random("litter")
    for _ in range(14):
        a, far = rng.uniform(0, math.tau), rng.uniform(0.9, 1.9)
        x, z = PLANTS[0] + math.cos(a) * far, PLANTS[1] + math.sin(a) * far * 1.2
        if abs(x) > 5.6 or z > 3.6:
            continue
        long, yaw = rng.uniform(0.05, 0.09), rng.uniform(0, math.tau)
        shape = [(0, -long), (long * 0.45, -long * 0.1), (0, long), (-long * 0.45, long * 0.1)]
        color = rng.choice(((0.36, 0.42, 0.20), (0.48, 0.38, 0.19), (0.42, 0.30, 0.17)))
        add_paint(piece, [shape], color, y=0.008, vary=0.1, at=(x, z), turn=yaw, info={"lies": True})
    for x, z, size in ((3.45, 0.75, 0.13), (3.6, 1.75, 0.17), (3.35, 2.3, 0.1)):
        add_paint(piece, [blot(rng, x, z, size, size * 0.8, 7)], (0.27, 0.21, 0.16), y=0.007, info={"lies": True})
    # Oil has soaked in around its edges, and stands in the middle.
    for x, z, radius in OIL_SPOTS:
        still = flat([blot(rng, x, z, radius * 0.62, radius * 0.5, 9)])
        piece.add(still, OIL, at=(0, 0.0065, 0), vary=0.05, info={"lies": True, "still": True}, surface="metal")
    for x, z in ((1.75, 0.45), (2.3, 0.2), (0.95, -0.3), (3.2, 0.85)):
        piece.add(disc(0.022, 0.022, 6, 0), (0.42, 0.40, 0.38), at=(x, 0.008, z), info={"lies": True})


def build_market_deck():
    """The market, 12 x 8 m: pale planks, scrubbed every morning, with the corners of the stalls' plots
    painted on them, and a game drawn in chalk."""
    piece = Deck("marketDeck", 12, 8, MARKET_PUDDLES)
    rng = piece.random
    edge = 0.28
    left, right, top, bottom = -6 + edge, 6 - edge, -4 + edge, 4 - edge
    add_bed(piece, [(left, right, top, bottom)], color=(0.25, 0.24, 0.23))
    piece.paint = paint_market
    piece.weathering = weather_market
    add_trodden_planks(piece, (left, right, top, bottom), width=(0.25, 0.31), length=(2.4, 4.4), gap=0.013)
    # Two iron straps that hold it together, flush with the wood.
    for x in (-2.02, 2.02):
        piece.add(open_below(box(0.1, 0.014, bottom - top, chamfer=0.004)), (0.50, 0.53, 0.55), at=(x, 0.002, 0), vary=0.02, info={"lies": True}, surface="metal")
        add_bolts(piece, [(x, 0.012, z) for z in steps(top, bottom, 0.8)], color=0x4A4C50, size=0.04)
    add_hopscotch(piece, -3.4, 0.7, 0.09)
    # Planks from somewhere else, still in their old paint.
    for x, z, long, color in ((-5.35, 2.5, 1.7, (0.38, 0.48, 0.50)), (0.9, 3.0, 1.2, (0.48, 0.40, 0.40)), (3.0, -2.9, 1.4, (0.38, 0.48, 0.50))):
        piece.add(open_below(box(0.27, 0.02, long, chamfer=0.006)), color, at=(x, 0.002, z), vary=0.02, info={"lies": True}, surface="wood")
        add_bolts(piece, [(x + dx, 0.014, z + dz * (long / 2 - 0.08)) for dx in (-0.08, 0.08) for dz in (-1, 1)], color=0x55504C, size=0.025)
    add_litter(piece)
    trim = (0.54, 0.51, 0.47)

    def lay_trim(x, z, along_x):
        """Of several beams, most of them in the south, as that side takes the most weather."""
        if along_x:
            cuts = (-6, -2.61, 0.94, 6) if z > 0 else (-6, 1.3, 6)
        else:
            cuts = (-4 + edge, -0.6 if x < 0 else 1.9, 4 - edge)
        for i, (start, end) in enumerate(zip(cuts, cuts[1:])):
            long, middle = end - start - 0.02, (start + end) / 2
            beam = box(long, 0.1, edge, chamfer=0.02)
            cut(beam, 0, steps(-long / 2, long / 2, 0.3), anywhere)
            side = (4 - edge / 2) if along_x else (6 - edge / 2)
            at = (middle, 0, math.copysign(side, z)) if along_x else (math.copysign(side, x), 0, middle)
            piece.add(beam, trim, at=(at[0], -0.02 - 0.006 * (i % 2), at[2]), turn=(0 if along_x else math.pi / 2, 0, 0), vary=0.03, info={"trodden": (0.42, 0.37, 0.32)}, surface="wood")

    add_hull(piece, (0.36, 0.54, 0.55), (0.70, 0.66, 0.58), trim, trim_width=edge, lay_trim=lay_trim)
    add_edge_bolts(piece, 0.14, 1.5, color=0x5A5652)
    for x, z, along_x in ((-5.86, -1.6, False), (5.86, 1.0, False), (-3.4, 3.86, True), (1.8, 3.86, True)):
        add_cleat(piece, x, z, along_x)
    return piece


HOME_PUDDLES = ((-0.4, 0.3, 0.55), (4.5, 2.9, 0.5), (-4.4, 2.2, 0.5))


def add_door(piece, x, z, turn, color, number=None):
    """A door that is a floor now: its panels, its handle and its hinges are still on it."""
    cos, sin = math.cos(turn), math.sin(turn)

    def put(shape, shade, dx, y, dz, vary=0.02):
        piece.add(shape, shade, at=(x + dx * cos + dz * sin, y, z - dx * sin + dz * cos), turn=(turn, 0, 0), vary=vary)

    put(open_below(box(0.94, 0.05, 2.04, chamfer=0.014)), color, 0, 0.0, 0)
    dark = tuple(c * 0.84 for c in color)
    pale = tuple(c * 1.07 for c in color)
    for dz, long in ((-0.52, 0.72), (0.46, 0.8)):
        for dx in (-0.21, 0.21):
            put(flat([[(-0.17, -long / 2), (0.17, -long / 2), (0.17, long / 2), (-0.17, long / 2)]]), dark, dx, 0.0268, dz)
            put(open_below(box(0.25, 0.012, long - 0.1, chamfer=0.005)), pale, dx, 0.028, dz)
    put(open_below(box(0.06, 0.02, 0.18, chamfer=0.005)), (0.62, 0.56, 0.42), 0.41, 0.03, 0.0)
    put(ball(0.035), (0.68, 0.62, 0.46), 0.41, 0.05, 0.03)
    for dz in (-0.8, 0.8):
        put(open_below(box(0.05, 0.02, 0.14, chamfer=0.004)), (0.40, 0.40, 0.42), -0.45, 0.03, dz)
    if number:
        put(flat(stencil(piece.random, number, 0.17)), CREAM, 0, 0.0268, -0.955 + 0.03)


def build_home_deck():
    """Home, 12 x 9 m: a floor of whatever there was. Planks of three boats, plates of a fourth, and two
    doors."""
    piece = Deck("homeDeck", 12, 9, HOME_PUDDLES)
    rng = piece.random
    edge = 0.3
    left, right, top, bottom = -6 + edge, 6 - edge, -4.5 + edge, 4.5 - edge
    add_bed(piece, [(left, right, top, bottom)], color=(0.17, 0.16, 0.16))
    greyed = ((0.57, 0.56, 0.55), (0.55, 0.54, 0.53), (0.59, 0.57, 0.55))
    honey = ((0.60, 0.54, 0.47), (0.58, 0.52, 0.46), (0.62, 0.55, 0.48))
    washed = ((0.52, 0.60, 0.64), (0.55, 0.62, 0.65), (0.50, 0.58, 0.62))
    dusky = ((0.51, 0.49, 0.50), (0.53, 0.51, 0.51), (0.49, 0.47, 0.49))
    quiet = {"vary": 0.03, "worn": 0.1}
    add_planks(piece, (left, -1.9, top, -0.6), greyed, width=(0.3, 0.38), **quiet)
    add_planks(piece, (1.3, right, top, -1.0), honey, width=(0.32, 0.4), along_x=True, **quiet)
    add_planks(piece, (left, -2.9, -0.6, bottom), washed, width=(0.34, 0.42), along_x=True, **quiet)
    add_planks(piece, (-2.9, 1.3, 1.55, bottom), honey, width=(0.26, 0.32), **quiet)
    add_planks(piece, (3.4, right, -1.0, 1.4), dusky, width=(0.3, 0.36), **quiet)
    add_planks(piece, (1.3, 3.4, 2.42, bottom), greyed, width=(0.3, 0.4), along_x=True, **quiet)
    # Plates, with a frame of rivets.
    for area, color in (
        ((-1.9, 1.3, top, -1.2), (0.49, 0.63, 0.63)),
        ((-1.9, 1.3, -1.2, 1.55), (0.62, 0.61, 0.57)),
        ((1.3, 3.4, -1.0, 1.4), (0.50, 0.60, 0.69)),
        ((3.4, right, 1.4, bottom), (0.56, 0.58, 0.59)),
    ):
        add_plate(piece, area, color, y=0.004, vary=0.02)
        x0, x1, z0, z1 = area
        spots = [(x, 0.009, z) for x in (x0 + 0.1, x1 - 0.1) for z in steps(z0 - 0.35, z1 + 0.35, 0.7)]
        spots += [(x, 0.009, z) for z in (z0 + 0.1, z1 - 0.1) for x in steps(x0 + 0.1, x1 - 0.1, 0.7)]
        add_bolts(piece, spots, color=0x5E5E5E, size=0.035)
    add_seam_rust(piece, (-1.9, -1.2), (1.3, -1.2), 3)
    add_seam_rust(piece, (3.4, 1.5), (3.4, 4.1), 3)
    # The last one is a tread plate: rows of small bars, turned one way and the other.
    bars = []
    for i, x in enumerate(steps(3.4, right, 0.26)):
        for j, z in enumerate(steps(1.4, bottom, 0.26)):
            lean = 0.05 if (i + j) % 2 else -0.05
            bars.append([(x - 0.05, z - lean - 0.012), (x + 0.05, z + lean - 0.012), (x + 0.05, z + lean + 0.012), (x - 0.05, z - lean + 0.012)])
    add_paint(piece, bars, (0.65, 0.66, 0.66), y=0.004 + PAINT)
    add_door(piece, -2.4, 0.47, 0.0, (0.40, 0.53, 0.63), "7")
    add_door(piece, 2.35, 1.91, math.pi / 2, (0.64, 0.51, 0.53))
    add_hull(piece, (0.60, 0.50, 0.34), (0.66, 0.65, 0.60), (0.52, 0.52, 0.54), trim_width=edge)
    add_edge_bolts(piece, 0.15, 1.5, color=0x5A5652)
    for x, z, along_x in ((-5.85, 1.6, False), (5.85, -2.0, False), (-3.2, 4.35, True), (3.6, 4.35, True)):
        add_cleat(piece, x, z, along_x)
    return piece


# What holds the decks together. They cross a gap from east to west, or stand along an edge that faces
# south, unless said otherwise.

TIMBER = (0.56, 0.54, 0.52)
STEEL = (0.46, 0.52, 0.57)
BLOOM = (0.20, 0.52, 0.40)
BLOOM_LIGHT = 0x6CE0A8


def add_seam(piece, half, pick):
    """Covers the gap between two decks that were joined for good, from north to south: whatever plate or
    board was at hand, one after the other, each reaching onto both decks."""
    rng = piece.random
    z, last = -half, None
    while z < half - 0.05:
        kind = rng.choice([one for one in pick if one != last])
        last = kind
        long = rng.uniform(1.5, 2.6) if kind == "steel" else rng.uniform(0.9, 1.9)
        if half - z - long < 0.8:
            long = half - z
        wide, middle = rng.uniform(1.35, 1.7), z + long / 2
        x = piece.jitter(0.07)
        if kind == "steel":
            color = rng.choice(((0.42, 0.48, 0.53), (0.50, 0.53, 0.53), (0.36, 0.44, 0.52), (0.52, 0.47, 0.40)))
            piece.add(open_below(box(wide, 0.05, long - 0.03, chamfer=0.014)), color, at=(x, 0.045, middle), vary=0.03)
            along = steps(z + 0.14, z + long - 0.14, 0.55)
            add_bolts(piece, [(x + side * (wide / 2 - 0.1), 0.072, at) for side in (-1, 1) for at in along], color=0x5E5A54, size=0.045)
        else:
            count = max(3, round(long / 0.27))
            for i in range(count):
                deep = long / count
                color = rng.choice(((0.60, 0.56, 0.50), (0.54, 0.50, 0.46), (0.64, 0.60, 0.53)))
                piece.add(open_below(box(wide - rng.uniform(0, 0.16), 0.05, deep - 0.02, chamfer=0.01)), color, at=(x + piece.jitter(0.04), 0.045, z + (i + 0.5) * deep), turn=(piece.jitter(0.015), 0, 0), vary=0.04)
        z += long


def build_long_seam():
    """What joins two decks along 11 m, 1.6 m wide, flat enough to walk over without noticing."""
    piece = Piece("longSeam", ground=None)
    piece.wet = wet_deck_edge
    add_seam(piece, 5.5, ("steel", "boards"))
    return piece


def build_short_seam():
    """As the long one, along 4 m."""
    piece = Piece("shortSeam", ground=None)
    piece.wet = wet_deck_edge
    add_seam(piece, 2, ("steel", "boards"))
    return piece


def build_seam_patch():
    """Boards over the corner where three decks meet, 1.4 m long."""
    piece = Piece("seamPatch", ground=None)
    piece.wet = wet_deck_edge
    # Above the seams whose ends it covers.
    for i in range(5):
        color = piece.random.choice(((0.60, 0.56, 0.50), (0.54, 0.50, 0.46), (0.64, 0.60, 0.53)))
        at = (piece.jitter(0.05), 0.075, (i - 2) * 0.29)
        piece.add(open_below(box(2.1 - piece.random.uniform(0, 0.2), 0.06, 0.27, chamfer=0.01)), color, at=at, turn=(piece.jitter(0.02), 0, 0), vary=0.04)
    return piece


def build_plank_gangway():
    """Planks across the gap between two decks, 2.5 x 1.7 m, with rope to hold on to."""
    piece = Piece("plankGangway", ground=None)
    piece.wet = wet_deck_edge
    rng = piece.random
    half = 1.25
    for z in (-0.6, 0.6):
        piece.add(box(2 * half, 0.1, 0.1), (0.42, 0.40, 0.39), at=(0, -0.03, z))
    x = -half
    for i in range(9):
        wide = 2 * half / 9
        color = rng.choice(((0.60, 0.58, 0.55), (0.57, 0.55, 0.53), (0.62, 0.59, 0.55)))
        if i == 5:
            color = (0.50, 0.62, 0.64)
        piece.add(
            box(wide - 0.018, 0.045, 1.7 - rng.uniform(0, 0.09), chamfer=0.01),
            color,
            at=(x + wide / 2, 0.045 + piece.jitter(0.004), piece.jitter(0.03)),
            turn=(piece.jitter(0.012), 0, 0),
            vary=0.03,
        )
        for z in (-0.6, 0.6):
            nail = disc(0.014, 0.014, 4, 0.073)
            piece.add(nail, 0x4A4644, at=(x + wide / 2, 0, z), vary=0)
        x += wide
    for z in (-0.78, 0.78):
        tops = []
        for x in (-half + 0.12, half - 0.12):
            piece.add(cylinder(0.042, 0.036, 0.82, 6), TIMBER, at=(x, 0.44, z), turn=(0, 0, piece.jitter(0.06)))
            piece.add(ring(0.05, 0.02, 6, 4), ROPE, at=(x, 0.76, z))
            tops.append((x, 0.76, z))
        piece.add(line(sag(*tops, 0.15), 0.022), 0xA09272, vary=0.03)
    return piece


def wet_deck_edge(_piece, _part, _at, normal):
    return 0.6 if normal.y > 0.9 else 0.3


def build_steel_gangway():
    """A ribbed steel ramp across the gap between two decks, 2.5 x 2 m, with a kerb on both sides."""
    piece = Piece("steelGangway", ground=None)
    piece.metal = 0.6
    piece.wet = wet_deck_edge
    rng = piece.random
    plate = keep_top(box(2.1, 0.05, 1.9))
    # With corners away from the kerbs, whose shade would otherwise spread over all of it.
    cut(plate, 0, (-0.92, 0.92), anywhere)
    cut(plate, 2, (-0.82, 0.82), anywhere)
    piece.add(plate, STEEL, at=(0, 0.035, 0))
    # A flap at both ends, down onto the decks.
    for side in (-1, 1):
        piece.add(box(0.24, 0.03, 1.9, chamfer=0.01), (0.54, 0.58, 0.61), at=(side * 1.14, 0.04, 0), turn=(0, 0, -side * 0.12))
        piece.add(cylinder(0.028, 0.028, 1.8, 6, chamfer=0), 0x55606A, at=(side * 1.03, 0.055, 0), turn=(0, math.pi / 2, 0))
    for i in range(7):
        piece.add(box(0.045, 0.025, 1.6, chamfer=0.008), (0.55, 0.60, 0.63), at=(-0.84 + i * 0.28, 0.065, 0), vary=0.03)
    for z in (-0.92, 0.92):
        piece.add(box(2.14, 0.1, 0.07), MUSTARD, at=(0, 0.075, z), vary=0.02)
        for x in (-0.95, -0.2, 0.55):
            tall = rng.uniform(0.1, 0.35)
            piece.add(box(tall, 0.104, 0.074, chamfer=0), RUSTED, at=(x + rng.uniform(0, 0.4), 0.075, z), vary=0.06)
    return piece


def add_tyre(piece, x, y, z, radius, tilt, drop, lean=0.0):
    piece.add(ring(radius, 0.095, 10, 5), (0.24, 0.25, 0.28), at=(x, y, z), turn=(lean, math.pi / 2, tilt), vary=0.08)
    piece.add(ring(radius - 0.05, 0.035, 10, 3), (0.32, 0.33, 0.36), at=(x, y, z + 0.075), turn=(lean, math.pi / 2, 0), vary=0.04)
    for side in (-1, 1):
        piece.add(line([(x + side * 0.05, drop, -0.12), (x + side * 0.07, drop, 0.02), (x + side * 0.05, y + radius - 0.1, z), (x, y + radius - 0.12, z + 0.06)], 0.016), ROPE)


def build_tyre_fenders():
    """Three old tyres that keep two hulls apart, 2.4 m wide. Its back is at the deck's edge."""
    piece = Piece("tyreFenders", ground=None)
    piece.wet = wet_deck_edge
    add_tyre(piece, -0.85, -0.36, 0.14, 0.27, 0.1, 0.05)
    add_tyre(piece, -0.08, -0.3, 0.15, 0.31, -0.08, 0.05)
    add_tyre(piece, 0.8, -0.42, 0.14, 0.25, 0.14, 0.05)
    return piece


def build_boat_fenders():
    """Three fenders off nicer boats, 1.8 m wide. Its back is at the deck's edge."""
    piece = Piece("boatFenders", ground=None)
    for x, color, y, lean in ((-0.65, (0.70, 0.52, 0.42), -0.32, 0.08), (0.0, (0.74, 0.74, 0.70), -0.38, -0.05), (0.62, (0.46, 0.58, 0.68), -0.3, 0.12)):
        piece.add(cylinder(0.12, 0.12, 0.42, 8), color, at=(x, y, 0.13), turn=(0, 0, lean))
        for side in (-1, 1):
            piece.add(cylinder(0.12 if side > 0 else 0.05, 0.05 if side > 0 else 0.12, 0.09, 8, chamfer=0), color, at=(x - side * 0.25 * math.sin(lean), y + side * 0.25 * math.cos(lean), 0.13), turn=(0, 0, lean), vary=0.02)
        piece.add(line([(x - 0.02, 0.05, -0.14), (x - 0.02, 0.05, 0.05), (x - 0.29 * math.sin(lean), y + 0.27, 0.13)], 0.014), ROPE)
    return piece


def build_mooring_ropes():
    """Two ropes that sag across the gap between two decks, 3 m from cleat to cleat, crossing."""
    piece = Piece("mooringRopes", ground=None)
    for start, end, depth, color in (((-1.5, 0.09, -0.4), (1.5, 0.09, 0.35), 0.3, 0xA09272), ((-1.5, 0.09, 0.45), (1.5, 0.09, -0.3), 0.42, 0x8C8068)):
        piece.add(line(sag(start, end, depth, 8), 0.036, 5), color, vary=0.02)
        for x, y, z in (start, end):
            add_cleat(piece, x, z, along_x=False, y=0.0)
            piece.add(ring(0.13, 0.026, 8, 3), color, at=(x + math.copysign(0.24, x), 0.026, z + 0.05))
    return piece


def build_low_rail():
    """A steel rail along a deck's edge, 3 m long and half a metre high. Something once leaned on it."""
    piece = Piece("lowRail")
    piece.metal = 0.3
    paint = (0.70, 0.71, 0.67)
    for x in (-1.42, 0.0, 1.42):
        piece.add(box(0.16, 0.025, 0.12, chamfer=0.006), 0x5A6068, at=(x, 0.012, 0))
        piece.add(cylinder(0.03, 0.03, 0.52, 6), paint, at=(x, 0.27, 0), turn=(0, 0.06 if x == 0 else 0, 0), vary=0.02)
    bent = [(-1.5, 0.53, 0), (-0.3, 0.53, 0), (0.35, 0.5, 0.05), (0.8, 0.49, 0.06), (1.2, 0.53, 0.01), (1.5, 0.53, 0)]
    piece.add(line(bent, 0.034, 6), paint, vary=0)
    piece.add(line([(-1.42, 0.28, 0), (1.42, 0.28, 0)], 0.022, 5), paint, vary=0.03)
    for x, wide in ((-0.95, 0.16), (0.55, 0.24), (1.3, 0.1)):
        piece.add(cylinder(0.037, 0.037, wide, 6, chamfer=0), RUSTED, at=(x, 0.53 - (0.035 if x == 0.55 else 0), 0.05 if x == 0.55 else 0), turn=(0, 0, math.pi / 2))
    return piece


def build_rope_rail():
    """Rope between three posts along a deck's edge, 3 m long, with a lifebuoy and a rag drying on it."""
    piece = Piece("ropeRail")
    tops = []
    for x, lean in ((-1.42, 0.05), (0.0, -0.03), (1.42, -0.06)):
        piece.add(box(0.2, 0.05, 0.2), (0.46, 0.45, 0.45), at=(x, 0.025, 0))
        piece.add(cylinder(0.05, 0.042, 0.8, 6), TIMBER, at=(x, 0.42, 0), turn=(0, 0, lean))
        tops.append((x - lean * 0.35, 0.74, 0))
        piece.add(ring(0.055, 0.02, 6, 4), 0xA09272, at=tops[-1])
    for a, b in zip(tops, tops[1:]):
        piece.add(line(sag(a, b, 0.13, 5), 0.022), 0xA09272, vary=0.03)
        low = [(p[0], p[1] - 0.36, p[2]) for p in (a, b)]
        piece.add(line(sag(*low, 0.1, 4), 0.018), 0x9A8C70, vary=0.03)
    # The lifebuoy: a ring in quarters, cream and faded red.
    for i in range(8):
        a, b = math.tau * i / 8, math.tau * (i + 1) / 8
        points = [(math.cos(a + (b - a) * t) * 0.2, 0.43 + math.sin(a + (b - a) * t) * 0.2, 0.1) for t in (0, 0.5, 1)]
        piece.add(line(points, 0.062, 5), (0.74, 0.45, 0.40) if i % 4 == 0 else (0.80, 0.78, 0.72), vary=0.01)
    swing = Sway((0.75, 0.62, 0), 0.12, 0.7, along_x=True)
    rag = bmesh.new()
    for side in (1, -1):
        rows = [[(0.55 + 0.13 * c, 0.625 - 0.12 * r, 0.02 + 0.022 * math.sin(c * 2.1 + r) + side * 0.004) for c in range(4)] for r in range(4)]
        for r in range(3):
            for c in range(3):
                quad = [rows[r + 1][c], rows[r + 1][c + 1], rows[r][c + 1], rows[r][c]]
                rag.faces.new([rag.verts.new(v) for v in (quad if side > 0 else reversed(quad))])
    piece.add(rag, (0.48, 0.60, 0.66), sway=swing)
    return piece


# The water's edge. The sea swells up to about -0.4, so what floats is deeper than it looks.


def tilt_part(piece, start, pivot, yaw=0.0, pitch=0.0, roll=0.0):
    """Turns everything added since `start` (a number of vertices) around a point: how things float."""
    piece.bm.verts.ensure_lookup_table()
    turn = Matrix.Rotation(yaw, 4, "Y") @ Matrix.Rotation(pitch, 4, "X") @ Matrix.Rotation(roll, 4, "Z")
    around = Matrix.Translation(pivot) @ turn @ Matrix.Translation(-Vector(pivot))
    matrix = TO_BLENDER @ around @ TO_BLENDER.inverted()
    for vert in piece.bm.verts[start:]:
        vert.co = matrix @ vert.co


def move_origin(piece, x, z):
    """Puts the origin at (x, z). A piece's light shines from above its origin, so where windows light
    up a wall, that has to be in front of them."""
    for vert in piece.bm.verts:
        vert.co += TO_BLENDER.to_3x3() @ Vector((-x, 0, -z))
    for sway in {id(one): one for one in piece.sways if one}.values():
        sway.pivot -= Vector((x, 0, z))
    piece.markers = {name: (0, at[1], 0) for name, at in piece.markers.items()}


def add_hull_shape(piece, length, beam, sheer, floor, colors, keel=-1.0, stations=10, stern=0.6, blunt=2.4, wall=0.05):
    """A boat along x with her bow in the east. `colors` are those of the sheer strake, the sides, the
    inside and the floor. `sheer(t)` is the gunwale's height, from -1 at the stern to 1 at the bow."""
    loops = []
    for i in range(stations + 1):
        t = -1 + 2 * i / stations
        half = beam / 2 * (1 - max(0, t) ** blunt * 0.97) * (1 - (1 - stern) * max(0, -t) ** 2)
        x, top = t * length / 2, sheer(t)
        inner = max(half - wall, 0.01)
        x_in = max(-length / 2 + wall, min(length / 2 - wall * 3, x))
        deep = top + (keel - top) * 0.32
        side = [(x, top, half), (x * 0.99, deep, half * 0.95), (x * 0.9, keel, half * 0.45)]
        inside = [(x_in * 0.93, floor, inner * 0.72), (x_in, top, inner)]
        loops.append([*side, *[(px, py, -pz) for px, py, pz in reversed(side)], *[(px, py, -pz) for px, py, pz in reversed(inside)], *inside][:10])
    # Around: strake, side, bottom, side, strake, gunwale, inside, floor, inside, gunwale.
    kinds = (0, 1, 1, 1, 0, 0, 2, 3, 2, 0)
    shape = bmesh.new()
    kind_of = shape.faces.layers.int.new("kind")
    rings = [[shape.verts.new(p) for p in loop] for loop in loops]
    for here, there in zip(rings, rings[1:]):
        for j, kind in enumerate(kinds):
            k = (j + 1) % 10
            shape.faces.new((here[j], here[k], there[k], there[j]))[kind_of] = kind
    for end in (rings[0], rings[-1]):
        # The transom: a wall between the outside and the inside.
        for a, b, kind in ((0, 1, 0), (1, 2, 1)):
            shape.faces.new((end[a], end[b], end[5 - b], end[5 - a]))[kind_of] = kind
        shape.faces.new((end[0], end[5], end[6], end[9]))[kind_of] = 0
        shape.faces.new((end[9], end[6], end[7], end[8]))[kind_of] = 2
    bmesh.ops.remove_doubles(shape, verts=shape.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(shape, faces=shape.faces)
    for kind, color in enumerate(colors):
        part = bmesh.new()
        for face in shape.faces:
            if face[kind_of] == kind:
                part.faces.new([part.verts.new(vert.co) for vert in face.verts])
        piece.add(part, color, vary=0.02)
    shape.free()


def build_rowing_boat():
    """A rowing boat, 3.2 m long, with her bow in the east, oars shipped and a blanket on the thwart."""
    piece = Piece("rowingBoat", ground=None)
    piece.occlusion = 0.55

    def sheer(t):
        return -0.1 + 0.16 * max(0, t) ** 2 + 0.05 * max(0, -t) ** 2

    add_hull_shape(piece, 3.2, 1.3, sheer, -0.36, ((0.72, 0.70, 0.62), (0.42, 0.56, 0.62), (0.58, 0.52, 0.45), (0.52, 0.47, 0.42)))
    for x, wide in ((-1.0, 1.02), (0.05, 1.12), (0.95, 0.8)):
        piece.add(box(0.26, 0.05, wide), (0.64, 0.57, 0.48), at=(x, -0.17, 0))
    for z, slide, turn in ((-0.22, 0.1, 0.04), (0.2, -0.1, -0.05)):
        piece.add(cylinder(0.024, 0.024, 2.0, 6, chamfer=0), (0.68, 0.61, 0.50), at=(slide, -0.11, z), turn=(turn, 0, math.pi / 2))
        piece.add(box(0.46, 0.022, 0.14, chamfer=0.006), (0.74, 0.70, 0.62), at=(slide + 1.1, -0.11, z - turn * 1.1), turn=(turn, 0, 0))
    piece.add(box(0.3, 0.09, 0.44), (0.62, 0.46, 0.47), at=(-0.98, -0.1, -0.05), turn=(0.15, 0, 0))
    piece.add(box(0.31, 0.04, 0.12, chamfer=0.006), (0.76, 0.72, 0.64), at=(-0.98, -0.085, 0.06), turn=(0.15, 0, 0))
    piece.add(cylinder(0.1, 0.12, 0.2, 8), (0.54, 0.60, 0.62), at=(-0.5, -0.25, 0.2))
    piece.add(ring(0.13, 0.03, 8, 4), 0xA09272, at=(1.05, -0.13, 0.05))
    # Her line, over the bow and up to whoever tied her.
    piece.add(line([(1.1, -0.1, 0.05), (1.5, 0.09, 0.0), (1.78, -0.1, -0.05), (2.05, 0.03, -0.12)], 0.02), 0xA09272)
    tilt_part(piece, 0, (0, -0.4, 0), roll=0.012, pitch=0.035)
    return piece


def add_bloom(piece, spots, buds, y=-0.46):
    """The Bloom: soft pads that ride on the swell, overlapping, each with a rim that glows a little,
    and buds that glow more."""
    rng = piece.random
    for index, (x, z, radius) in enumerate(spots):
        sides = 8
        level = y + 0.012 * (index % 4)
        outline = blot(rng, 0, 0, radius, radius, sides)
        for scale, lift, drop, color, glow in (
            (1.0, 0.0, 0.3, (0.16, 0.56, 0.42), 0.34),
            (0.84, 0.035, 0.03, BLOOM, 0.11),
            (0.45, 0.065, 0.03, (0.30, 0.62, 0.48), 0.13),
        ):
            if scale < 0.5 and radius < 0.3:
                continue
            pad = bmesh.new()
            rim = [pad.verts.new((px * scale, lift, pz * scale)) for px, pz in outline]
            foot = [pad.verts.new((px * scale * 1.04, lift - drop, pz * scale * 1.04)) for px, pz in outline]
            middle = pad.verts.new((0, lift + 0.03 * radius, 0))
            for i in range(sides):
                k = (i + 1) % sides
                pad.faces.new((rim[k], rim[i], middle))
                pad.faces.new((rim[i], rim[k], foot[k], foot[i]))
            piece.add(pad, color, at=(x, level, z), glow=glow, vary=0.08)
    for x, z, tall in buds:
        base = y + 0.05
        lean = rng.uniform(-0.08, 0.08)
        tip = (x + lean, base + tall, z + lean * 0.5)
        sway = Sway((x, base, z), 0.05, 0.4)
        piece.add(line([(x, base - 0.05, z), tip], 0.016), (0.22, 0.46, 0.36), sway=sway)
        piece.add(ball(rng.uniform(0.045, 0.075)), BLOOM_LIGHT, at=tip, glow=1.3, sway=sway)


def build_bloom_patch():
    """A raft of the Bloom that drifts by itself, about 2.6 m across."""
    piece = Piece("bloomPatch", ground=None)
    piece.wet = wet_deck_edge
    spots = ((-0.6, 0.1, 0.62), (0.35, -0.3, 0.7), (0.5, 0.5, 0.45), (-0.25, -0.65, 0.36), (1.05, 0.15, 0.3), (-1.1, -0.35, 0.24), (-0.25, 0.8, 0.27))
    add_bloom(piece, spots, ((0.35, -0.3, 0.2), (0.5, -0.15, 0.12), (-0.6, 0.15, 0.16), (-0.45, 0.0, 0.1), (0.55, 0.5, 0.13), (-0.25, -0.62, 0.1)))
    return piece


def build_bloom_fringe():
    """The Bloom along the foot of a hull, 3 m wide. Its back is at the hull."""
    piece = Piece("bloomFringe", ground=None)
    piece.wet = wet_deck_edge
    spots = ((-1.2, 0.12, 0.34), (-0.65, 0.2, 0.44), (-0.05, 0.1, 0.36), (0.5, 0.18, 0.3), (1.0, 0.12, 0.42), (1.42, 0.05, 0.22), (-0.35, 0.55, 0.2), (0.8, 0.5, 0.16))
    add_bloom(piece, spots, ((-0.7, 0.2, 0.16), (-0.55, 0.12, 0.1), (0.0, 0.1, 0.12), (1.0, 0.15, 0.18), (1.12, 0.05, 0.1)))
    # Threads of it, climbing.
    rng = piece.random
    for x in (-1.1, -0.72, -0.1, 0.42, 0.95, 1.2):
        tall = rng.uniform(0.18, 0.42)
        bend = rng.uniform(-0.1, 0.1)
        points = [(x, -0.5, -0.02), (x + bend, -0.5 + tall * 0.55, -0.015), (x + bend * 0.4, -0.5 + tall, -0.02)]
        piece.add(line(points, 0.018, 4), (0.24, 0.62, 0.46), glow=0.35)
        piece.add(ball(0.03), BLOOM_LIGHT, at=points[-1], glow=1.1)
    return piece


def build_light_buoy():
    """A channel buoy with a lamp in a cage, 1.6 m above the water, rocking. Its light is in the lamp."""
    piece = Piece("lightBuoy", ground=None)
    rock = Sway((0, -0.9, 0), 0.05, 0.6)

    def add(shape, color, at, turn=(0, 0, 0), glow=0.0, vary=0.03):
        piece.add(shape, color, at=at, turn=turn, glow=glow, vary=vary, sway=rock)

    red, cream = (0.68, 0.42, 0.38), (0.78, 0.76, 0.70)
    add(cylinder(0.5, 0.52, 0.55, 10), red, (0, -0.55, 0))
    add(cylinder(0.53, 0.53, 0.06, 10, chamfer=0.01), (0.34, 0.36, 0.40), (0, -0.4, 0))
    add(cylinder(0.5, 0.3, 0.14, 10), cream, (0, -0.21, 0))
    for i in range(4):
        a = math.tau * (i + 0.5) / 4
        add(line([(math.cos(a) * 0.27, -0.15, math.sin(a) * 0.27), (math.cos(a) * 0.13, 0.55, math.sin(a) * 0.13)], 0.022), red, (0, 0, 0))
    add(cylinder(0.21, 0.19, 0.16, 8), cream, (0, 0.2, 0))
    add(cylinder(0.18, 0.18, 0.04, 8, chamfer=0.01), (0.38, 0.40, 0.44), (0, 0.56, 0))
    add(cylinder(0.1, 0.1, 0.2, 8, chamfer=0), 0xFF8A70, (0, 0.68, 0), glow=2.6)
    for i in range(4):
        a = math.tau * i / 4
        add(box(0.018, 0.24, 0.018, chamfer=0), (0.34, 0.36, 0.40), (math.cos(a) * 0.14, 0.69, math.sin(a) * 0.14))
    add(cylinder(0.17, 0.04, 0.1, 8), red, (0, 0.85, 0))
    piece.mark("light", (0, 0.68, 0))
    add_bloom(piece, ((0.55, 0.3, 0.26), (0.2, 0.62, 0.2), (-0.55, 0.35, 0.18)), ((0.55, 0.32, 0.1),))
    return piece


def build_floating_crate():
    """A crate that somebody lost, afloat on one corner, 1 m wide, with a bottle that rides along."""
    piece = Piece("floatingCrate", ground=None)
    bob = Sway((0, -1.0, 0), 0.04, 0.5)
    lean = (0.5, 0.16, -0.22)
    wood = (0.62, 0.56, 0.48)
    piece.add(box(0.8, 0.62, 0.7), (0.46, 0.42, 0.38), at=(0, -0.52, 0), turn=lean, sway=bob)
    turn = Matrix.Rotation(lean[0], 3, "Y") @ Matrix.Rotation(lean[1], 3, "X") @ Matrix.Rotation(lean[2], 3, "Z")

    def put(shape, color, at, vary=0.05):
        piece.add(shape, color, at=Vector((0, -0.52, 0)) + turn @ Vector(at), turn=lean, vary=vary, sway=bob)

    for i in range(4):
        slat = open_below(box(0.18, 0.035, 0.72, chamfer=0.008))
        cut(slat, 2, (-0.2, 0.2), anywhere)
        put(slat, wood, (-0.3 + i * 0.2, 0.325, 0))
    for z in (-0.3, 0.3):
        put(box(0.84, 0.03, 0.09, chamfer=0.008), (0.68, 0.62, 0.53), (0, 0.355, z))
    for i in range(3):
        put(box(0.8, 0.17, 0.03, chamfer=0), wood, (0, 0.2 - i * 0.2, 0.36))
        for x in (-0.41, 0.41):
            put(box(0.03, 0.17, 0.7, chamfer=0), wood, (x, 0.2 - i * 0.2, 0))
    put(flat(stencil(piece.random, "7", 0.26)), (0.40, 0.48, 0.54), (0.0, 0.345, 0.02), vary=0)
    piece.add(cylinder(0.055, 0.055, 0.24, 7), (0.42, 0.58, 0.46), at=(0.85, -0.42, 0.35), turn=(0.6, 0.2, 1.25), sway=bob)
    piece.add(cylinder(0.05, 0.022, 0.12, 7, chamfer=0), (0.42, 0.58, 0.46), at=(0.72, -0.37, 0.43), turn=(0.6, 0.2, 1.25), sway=bob)
    add_bloom(piece, ((-0.55, 0.35, 0.22), (-0.35, 0.55, 0.16)), ((-0.5, 0.38, 0.08),))
    return piece


def build_water_ladder():
    """A ladder down into the water, half a metre wide, with hoops to hold at the top. Its back is at
    the deck's edge."""
    piece = Piece("waterLadder", ground=None)
    piece.metal = 0.4
    paint = (0.68, 0.66, 0.56)
    for x in (-0.24, 0.24):
        points = [(x, -1.0, 0.1), (x, 0.0, 0.1), (x, 0.36, 0.1), (x, 0.5, -0.02), (x, 0.46, -0.2), (x, 0.02, -0.28)]
        piece.add(line(points, 0.026, 6), paint, vary=0.02)
        piece.add(box(0.14, 0.025, 0.14, chamfer=0.006), 0x5A6068, at=(x, 0.012, -0.28))
    for i in range(5):
        piece.add(box(0.46, 0.03, 0.07, chamfer=0.008), (0.56, 0.60, 0.62), at=(0, -0.08 - i * 0.2, 0.1))
    # Weed where the tide reaches.
    for x in (-0.24, 0.24):
        piece.add(cylinder(0.036, 0.036, 0.16, 6, chamfer=0), (0.24, 0.40, 0.32), at=(x, -0.42, 0.1), vary=0.1)
    return piece


# Neighbours, close by in the dark water. The game's camera sees about 13 m to the north and never as
# far as the horizon. Nobody ever walks on these.


def add_window(piece, x, y, z, width, height, glow=1.5, color=0xFFC070, frame=(0.74, 0.70, 0.62), faces_east=False):
    """A window with a cross in it, facing south, or east."""
    turn = (math.pi / 2, 0, 0) if faces_east else (0, 0, 0)
    out = Vector((1, 0, 0)) if faces_east else Vector((0, 0, 1))
    at = Vector((x, y, z))
    if glow:
        piece.add(box(width, height, 0.03, chamfer=0), color, at=at, turn=turn, glow=glow)
    else:
        piece.add(box(width, height, 0.03, chamfer=0), (0.18, 0.22, 0.28), at=at, turn=turn)
    piece.add(box(width + 0.12, 0.06, 0.07, chamfer=0.01), frame, at=at + Vector((0, height / 2 + 0.02, 0)), turn=turn, vary=0.02)
    piece.add(box(width + 0.16, 0.06, 0.11, chamfer=0.01), frame, at=at - Vector((0, height / 2 + 0.02, 0)) + out * 0.02, turn=turn, vary=0.02)
    piece.add(box(0.03, height, 0.04, chamfer=0), frame, at=at + out * 0.005, turn=turn, vary=0)
    side = Vector((0, 0, 1)) if faces_east else Vector((1, 0, 0))
    for way in (-1, 1):
        piece.add(box(0.06, height, 0.06, chamfer=0.01), frame, at=at + side * way * (width / 2 + 0.02), turn=turn, vary=0.02)


def add_roof(piece, x, y, z, width, depth, rise, color):
    """A shallow roof with its ridge along x, seen mostly from above: boards on both slopes."""
    half = depth / 2
    slope = math.atan2(rise, half)
    long = math.hypot(rise, half)
    count = max(2, round(width / 0.55))
    for side in (-1, 1):
        for i in range(count):
            wide = width / count
            piece.add(
                box(wide - 0.015, 0.05, long + 0.06, chamfer=0.012),
                color,
                at=(x - width / 2 + wide * (i + 0.5), y + rise / 2, z + side * half / 2),
                turn=(0, side * slope, 0),
                vary=0.05,
            )
    piece.add(box(width + 0.04, 0.06, 0.16), tuple(c * 0.85 for c in rgb(color)), at=(x, y + rise + 0.02, z))


def add_chimney(piece, x, y, z, tall=0.8):
    piece.add(cylinder(0.09, 0.09, tall, 8), (0.36, 0.38, 0.42), at=(x, y + tall / 2, z))
    piece.add(cylinder(0.2, 0.04, 0.12, 8), (0.42, 0.44, 0.48), at=(x, y + tall + 0.12, z))
    piece.add(cylinder(0.12, 0.12, 0.05, 8, chamfer=0.01), (0.42, 0.44, 0.48), at=(x, y + 0.02, z))


def build_neighbour_barge():
    """A cargo barge that lies at anchor close by, 12 x 4 m, her bow in the east: tarps over her hold,
    and someone is home aft. The origin is in front of the cabin, 3.2 m west and 2.4 m south of her middle."""
    piece = Piece("neighbourBarge", ground=None)
    rng = piece.random

    def sheer(t):
        return -0.02 + 0.3 * max(0, t) ** 3 + 0.08 * max(0, -t) ** 3

    add_hull_shape(piece, 12, 4, sheer, -0.12, ((0.56, 0.44, 0.40), (0.34, 0.37, 0.42), (0.40, 0.40, 0.42), (0.47, 0.49, 0.51)), stations=14, stern=0.82, blunt=4, wall=0.14)
    # The hold, under tarps on hoops, one of them blown back from the hoops underneath.
    for i in range(5):
        x = -0.6 + i * 0.95
        color = (0.45, 0.55, 0.60) if i != 2 else (0.56, 0.54, 0.47)
        if i == 4:
            for a in (0, 0.45):
                points = [(x - 0.3 + a, -0.1 + 0.82 * math.sin(t) ** 0.8, -1.25 * math.cos(t)) for t in (math.pi * k / 8 for k in range(9))]
                piece.add(line(points, 0.03), (0.50, 0.46, 0.42))
            continue
        tarp = bmesh.new()
        profile = [(math.pi * k / 8) for k in range(9)]
        ends = []
        for side, shrink in ((-0.48, 0.0), (0.0, 0.05), (0.48, 0.0)):
            ends.append([tarp.verts.new((side, -0.1 + (0.86 - shrink) * max(0, math.sin(t)) ** 0.8, 1.3 * math.cos(t))) for t in profile])
        for a, b in zip(ends, ends[1:]):
            for k in range(8):
                tarp.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
        tarp.normal_update()
        for face in tarp.faces:
            if face.normal.dot(face.calc_center_median() + Vector((0, 0.1, 0))) < 0:
                face.normal_flip()
        piece.add(tarp, color, at=(x, 0, 0), vary=0.05)
        rope = [(x - 0.48, -0.09 + 0.89 * max(0, math.sin(t)) ** 0.8, 1.33 * math.cos(t)) for t in profile]
        piece.add(line(rope, 0.018), 0xA09272)
    # The cabin.
    x, z = -3.6, -0.1
    piece.add(box(3.2, 1.6, 2.5), (0.66, 0.60, 0.48), at=(x, 0.65, z))
    piece.add(box(3.26, 0.24, 2.56), (0.44, 0.50, 0.56), at=(x, 0.0, z))
    add_roof(piece, x, 1.45, z, 3.6, 2.9, 0.3, (0.50, 0.42, 0.42))
    add_window(piece, x - 0.95, 0.8, z + 1.26, 0.6, 0.55)
    add_window(piece, x + 0.05, 0.8, z + 1.26, 0.6, 0.55, glow=1.2, color=0xFFB058)
    add_window(piece, x + 1.61, 0.85, z + 0.55, 0.5, 0.5, faces_east=True)
    piece.add(box(0.7, 1.4, 0.05), (0.44, 0.54, 0.58), at=(x + 1.05, 0.62, z + 1.26))
    piece.add(ball(0.03), (0.70, 0.62, 0.44), at=(x + 0.8, 0.6, z + 1.31))
    add_chimney(piece, x - 1.0, 1.55, z - 0.5)
    # Life on board: pots with something green in them, a crate, a coil of rope, a bicycle's worth of junk.
    for px, pz, tall in ((-5.35, 0.9, 0.22), (-5.45, 0.35, 0.3), (-5.35, -0.3, 0.2)):
        piece.add(cylinder(0.13, 0.16, 0.22, 7), (0.62, 0.46, 0.38), at=(px, 0.0, pz))
        for _ in range(3):
            piece.add(ball(rng.uniform(0.1, 0.15)), (0.36, 0.52, 0.36), at=(px + piece.jitter(0.08), 0.14 + tall * rng.uniform(0.4, 1), pz + piece.jitter(0.08)))
    piece.add(box(0.5, 0.4, 0.5), (0.60, 0.54, 0.46), at=(4.5, 0.08, -0.3), turn=(0.4, 0, 0))
    piece.add(ring(0.26, 0.05, 10, 4), 0xA09272, at=(4.4, -0.06, 0.6))
    piece.add(cylinder(0.08, 0.08, 0.4, 8), (0.36, 0.38, 0.42), at=(5.2, 0.14, 0))
    # Tyres along her side.
    for tx in (-4.4, -1.6, 1.4, 3.8):
        piece.add(ring(0.26, 0.09, 10, 5), (0.24, 0.25, 0.28), at=(tx, -0.32, 2.05 - (0.12 if tx > 3 else 0)), turn=(0, math.pi / 2, 0))
    piece.mark("light", (0, 1.3, 0))
    move_origin(piece, -3.2, 2.4)
    return piece


def build_neighbour_houseboat():
    """A house that floats, 6 x 4.5 m: two storeys that were never meant to stand on each other, on a raft
    of drums. The origin is on the terrace, 0.8 m west and 1.7 m south of the middle."""
    piece = Piece("neighbourHouseboat", ground=None)
    rng = piece.random
    for x in (-2.4, -1.2, 0.0, 1.2, 2.4):
        piece.add(cylinder(0.32, 0.32, 4.3, 9), (0.42, 0.50, 0.56) if x != 1.2 else (0.62, 0.48, 0.40), at=(x, -0.5, 0), turn=(0, math.pi / 2, 0))
    z = -2.25
    while z < 2.2:
        wide = rng.uniform(0.36, 0.46)
        piece.add(box(rng.uniform(5.7, 6.0), 0.07, wide - 0.02), rng.choice(((0.56, 0.53, 0.50), (0.52, 0.50, 0.48), (0.60, 0.56, 0.52))), at=(piece.jitter(0.08), -0.14, z + wide / 2))
        z += wide
    # Below, wide and pale blue; above, set back, askew and rose.
    piece.add(box(4.2, 1.9, 2.5), (0.50, 0.60, 0.68), at=(-0.4, 0.85, -0.8))
    piece.add(box(4.5, 0.1, 2.9), (0.56, 0.52, 0.48), at=(-0.4, 1.84, -0.75))
    piece.add(box(2.6, 1.5, 1.9), (0.66, 0.52, 0.52), at=(-1.0, 2.64, -1.0), turn=(0.06, 0, 0))
    start = len(piece.bm.verts)
    add_roof(piece, -1.0, 3.36, -1.0, 3.0, 2.3, 0.35, (0.46, 0.50, 0.55))
    tilt_part(piece, start, (-1.0, 3.36, -1.0), yaw=0.06)
    add_window(piece, -1.75, 1.0, 0.46, 0.7, 0.65)
    add_window(piece, -0.65, 1.0, 0.46, 0.7, 0.65, glow=1.2, color=0xFFB058)
    add_window(piece, -1.0, 2.7, -0.03, 0.75, 0.6, glow=0.9, color=0xFF9E60)
    piece.add(box(0.76, 1.6, 0.06), (0.62, 0.50, 0.36), at=(0.7, 0.72, 0.46))
    piece.add(ball(0.035), (0.74, 0.68, 0.50), at=(0.45, 0.68, 0.51))
    # A ladder to the balcony, its rail, and washing.
    for x in (1.95, 2.3):
        piece.add(line([(x, -0.1, 0.75), (x - 0.02, 2.2, 0.45)], 0.026), (0.62, 0.57, 0.50))
    for i in range(6):
        piece.add(box(0.36, 0.03, 0.05, chamfer=0.006), (0.62, 0.57, 0.50), at=(2.12, 0.2 + i * 0.33, 0.7 - i * 0.043))
    for x in (0.6, 1.6):
        piece.add(cylinder(0.03, 0.03, 0.7, 6, chamfer=0), (0.62, 0.57, 0.50), at=(x, 2.24, 0.55))
    piece.add(line([(0.6, 2.55, 0.55), (1.6, 2.55, 0.55)], 0.02), (0.62, 0.57, 0.50))
    swing = Sway((0, 2.55, 0.55), 0.12, 0.6, along_x=True)
    for x, wide, tall, color in ((0.85, 0.34, 0.5, (0.74, 0.70, 0.62)), (1.3, 0.4, 0.42, (0.62, 0.48, 0.50))):
        piece.add(box(wide, tall, 0.012, chamfer=0), color, at=(x, 2.54 - tall / 2, 0.58), sway=swing)
    add_chimney(piece, -2.0, 3.5, -1.3, tall=0.6)
    # Rain barrel, pots, and a chair for the evenings.
    piece.add(cylinder(0.3, 0.3, 0.8, 9), (0.46, 0.55, 0.60), at=(2.2, 0.3, -0.6))
    piece.add(cylinder(0.27, 0.27, 0.02, 9, chamfer=0), (0.20, 0.30, 0.32), at=(2.2, 0.71, -0.6))
    piece.add(box(0.5, 0.06, 0.46), (0.64, 0.54, 0.38), at=(-2.1, 0.22, 1.35), turn=(0.3, 0, 0))
    piece.add(box(0.5, 0.5, 0.05), (0.64, 0.54, 0.38), at=(-2.17, 0.48, 1.13), turn=(0.3, -0.15, 0))
    for dx, dz in ((-0.2, -0.17), (0.2, -0.17), (-0.2, 0.17), (0.2, 0.17)):
        piece.add(box(0.04, 0.32, 0.04, chamfer=0), (0.56, 0.48, 0.36), at=(-2.1 + dx, 0.05, 1.35 + dz))
    for x in (-0.1, 0.25):
        piece.add(cylinder(0.12, 0.15, 0.2, 7), (0.62, 0.46, 0.38), at=(x, -0.01, 0.75))
        piece.add(ball(0.16), (0.36, 0.52, 0.36), at=(x, 0.2, 0.75))
    piece.mark("light", (0, 1.1, 0))
    move_origin(piece, -0.8, 1.7)
    return piece


def build_leaning_mast():
    """All that shows of a sailing boat: her mast, leaning east, 5 m above the water, with a scrap of
    sail. Somebody keeps a lamp burning on it, 3 m up."""
    piece = Piece("leaningMast", ground=None)
    lean = -0.3

    def on(up, across=0.0, z=0.0):
        return (up * math.sin(-lean) + across * math.cos(lean), -0.9 + up * math.cos(lean) + across * math.sin(-lean) * -1, z)

    wood = (0.60, 0.54, 0.47)
    piece.add(cylinder(0.13, 0.08, 6.2, 8), wood, at=on(3.1), turn=(0, 0, lean))
    piece.add(cylinder(0.05, 0.05, 2.4, 6), wood, at=on(4.5), turn=(0, 0, lean + math.pi / 2 - 0.12))
    piece.add(cylinder(0.12, 0.12, 0.1, 8), (0.42, 0.46, 0.50), at=on(4.5), turn=(0, 0, lean))
    top = on(6.0)
    for end in ((-1.6, -0.75, 1.2), (-1.7, -0.75, -1.1), (3.4, -0.75, 0.2)):
        piece.add(line(sag(top, end, 0.08, 4), 0.016), 0x9A8C70)
    # What is left of the sail, hanging from the yard.
    a, b = Vector(on(4.5, -1.1)), Vector(on(4.5, 0.1))
    swing = Sway((a.x, a.y, 0), 0.1, 0.45)
    sail = bmesh.new()
    lengths = (1.7, 1.25, 1.45, 0.7, 0.95)
    for side in (1, -1):
        rows = []
        for r in range(4):
            row = []
            for c, long in enumerate(lengths):
                p = a.lerp(b, c / 4)
                row.append((p.x, p.y - long * r / 3, 0.05 + 0.035 * math.sin(c * 1.2 + r * 0.6) + side * 0.004))
            rows.append(row)
        for r in range(3):
            for c in range(4):
                quad = [rows[r + 1][c], rows[r + 1][c + 1], rows[r][c + 1], rows[r][c]]
                sail.faces.new([sail.verts.new(v) for v in (quad if side > 0 else reversed(quad))])
    piece.add(sail, (0.70, 0.67, 0.60), sway=swing)
    # The lamp, on a nail.
    x, y, _ = on(3.6)
    hook = (x + 0.28, y, 0.1)
    lamp = Sway(hook, LAMP_SWAY, 1)
    piece.add(line([(x, y + 0.05, 0), hook], 0.018), IRON)
    piece.add(cylinder(0.13, 0.04, 0.1, 6), (0.34, 0.36, 0.40), at=(hook[0], y - 0.12, 0.1), sway=lamp)
    piece.add(box(0.14, 0.2, 0.14, chamfer=0), 0xFFC070, at=(hook[0], y - 0.26, 0.1), glow=2.2, sway=lamp)
    piece.add(box(0.18, 0.04, 0.18), (0.34, 0.36, 0.40), at=(hook[0], y - 0.38, 0.1), sway=lamp)
    piece.mark("light", (hook[0], y - 0.26, 0.1))
    add_bloom(piece, ((0.1, 0.3, 0.4), (-0.35, 0.05, 0.3), (0.5, -0.1, 0.26)), ((0.1, 0.35, 0.14), (-0.3, 0.1, 0.1)))
    return piece


def build_sunken_wreck():
    """A fishing boat that went down by the stern, 7 m long, her bow in the east and out of the water.
    Planks are missing, the ribs show, and the Bloom has moved in."""
    piece = Piece("sunkenWreck", ground=None)
    rng = piece.random
    length, beam = 7.4, 2.8

    def half_at(t):
        return beam / 2 * (1 - max(0, t) ** 2.4 * 0.95) * (1 - 0.3 * max(0, -t) ** 2)

    def rib_point(t, angle, inset=0.0):
        """Around the hull from one gunwale (0) under the keel (pi / 2) to the other (pi)."""
        rise = 0.25 * max(0, t) ** 2
        side = math.copysign(abs(math.cos(angle)) ** 0.7, math.cos(angle))
        return (t * length / 2, rise + 0.2 - (1.35 - inset) * max(0, math.sin(angle)) ** 0.8, (half_at(t) - inset) * side)

    # The hull inside, dark, then strakes of planks over it, with some gone.
    count, around = 9, 10
    stations = [-1 + 2 * i / count for i in range(count + 1)]
    ts = [math.pi * j / around for j in range(around + 1)]
    for j in range(around):
        for i in range(count):
            gone = rng.random() < (0.3 if 1 <= j <= 2 or 7 <= j <= 8 else 0.08)
            if gone or (j in (2, 3) and i in (4, 5)):
                continue
            t0, t1 = stations[i], stations[i + 1]
            a0, a1 = ts[j] + 0.012, ts[j + 1] - 0.012
            plank = bmesh.new()
            outside = [Vector(rib_point(t, a)) for t, a in ((t0, a0), (t1, a0), (t1, a1), (t0, a1))]
            inside = [Vector(rib_point(t, a, 0.06)) for t, a in ((t0, a0), (t1, a0), (t1, a1), (t0, a1))]
            for quad, out in ((outside, 1), (inside, -1)):
                face = plank.faces.new([plank.verts.new(v) for v in quad])
                face.normal_update()
                if face.normal.dot(face.calc_center_median() - Vector((0, 0.3, 0))) * out < 0:
                    face.normal_flip()
            shade = (0.46, 0.56, 0.58) if j in (0, 9) else (0.58, 0.45, 0.40) if j in (1, 8) else (0.46, 0.44, 0.43)
            piece.add(plank, shade, vary=0.08)
    for t in (-0.75, -0.5, -0.25, 0.0, 0.25, 0.5, 0.72):
        piece.add(line([rib_point(t, a, 0.1) for a in ts], 0.05), (0.62, 0.57, 0.50), vary=0.06)
    for side in (0, math.pi):
        piece.add(line([rib_point(t, side) for t in stations if not (side == 0 and t > 0.95)], 0.055), (0.68, 0.64, 0.56))
    piece.add(line([(length / 2 - 0.05, 0.75, 0), (length / 2, 0.3, 0), (length / 2 - 0.4, -0.7, 0)], 0.09), (0.58, 0.53, 0.47))
    # A foredeck, and a wheelhouse without its glass.
    for i in range(4):
        x = 1.55 + i * 0.36
        half = half_at((x + 0.18) / (length / 2)) - 0.08
        piece.add(box(0.33, 0.05, 2 * half), (0.56, 0.54, 0.52), at=(x + 0.18, 0.2 + 0.25 * (x / 3.7) ** 2, 0), vary=0.08)
    x = -0.9
    for px in (x - 0.65, x + 0.65):
        for z in (-0.6, 0.6):
            piece.add(box(0.1, 1.7, 0.1), (0.66, 0.64, 0.58), at=(px, 0.55, z))
    piece.add(box(1.36, 0.75, 1.26), (0.66, 0.64, 0.58), at=(x, 0.05, 0))
    piece.add(box(1.7, 0.08, 1.6), (0.58, 0.45, 0.40), at=(x, 1.42, 0), turn=(0, 0.04, 0.05))
    piece.add(cylinder(0.05, 0.04, 1.6, 6), (0.60, 0.54, 0.47), at=(x + 0.3, 2.2, 0.2), turn=(0, 0, 0.12))
    tilt_part(piece, 0, (0, -0.4, 0), yaw=0.0, pitch=0.24, roll=0.2)
    add_bloom(
        piece,
        ((-2.3, 0.9, 0.55), (-1.6, 1.5, 0.45), (-2.9, 0.1, 0.45), (-0.8, 1.7, 0.32), (0.2, 1.6, 0.36), (-2.4, -0.9, 0.4), (-3.4, -0.6, 0.25)),
        ((-2.3, 0.9, 0.24), (-2.1, 1.05, 0.14), (-1.55, 1.5, 0.18), (-2.9, 0.15, 0.2), (0.2, 1.6, 0.14), (-2.4, -0.85, 0.14)),
    )
    # It climbs what is left of her.
    for px, py, pz in ((-1.55, 0.1, 0.72), (-1.5, 0.35, 0.7), (-0.3, 0.2, 0.75), (0.8, -0.1, 1.25), (1.2, 0.05, 1.2)):
        piece.add(ball(rng.uniform(0.05, 0.09)), BLOOM_LIGHT, at=(px, py, pz), glow=1.1)
    return piece


PIECES = [
    build_square_deck,
    build_ferry_deck,
    build_yard_deck,
    build_market_deck,
    build_home_deck,
    build_long_seam,
    build_short_seam,
    build_seam_patch,
    build_plank_gangway,
    build_steel_gangway,
    build_tyre_fenders,
    build_boat_fenders,
    build_mooring_ropes,
    build_low_rail,
    build_rope_rail,
    build_rowing_boat,
    build_light_buoy,
    build_floating_crate,
    build_bloom_patch,
    build_bloom_fringe,
    build_water_ladder,
    build_neighbour_barge,
    build_neighbour_houseboat,
    build_leaning_mast,
    build_sunken_wreck,
]
