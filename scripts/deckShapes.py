"""What the decks of Slackwater Row are made of: planks, plates, hulls and paint, and how all of it ages. Its name doesn't
begin with that of a kit, as it has no pieces of its own.
"""

import math
import random
from functools import partial

import bmesh
from mathutils import Vector

from slackwaterKit import (
    ALGAE,
    IRON,
    ROPE,
    SEA,
    Piece,
    box,
    line,
    mix,
    puddle,
    ramp,
    rgb,
    ring,
    steps,
    to_plank,
    value_noise,
    wear_edges,
)

# How far hulls reach down, below the lowest swell.
KEEL = -1.0
# How high painted shapes lie on a deck: under where occlusion looks from, so they cast none.
PAINT = 0.003
# Boards aren't level, so what is painted on them lies higher, and so does what is painted over other paint.
ON_BOARDS = 0.01
OVER = 0.0022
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


def add_paint(piece, polygons, color, y=PAINT, vary=0.0, at=(0, 0), turn=0.0, info=None, surface=None):
    if polygons:
        piece.add(flat(polygons), color, at=(at[0], y, at[1]), turn=(turn, 0, 0), vary=vary, info=info, surface=surface)


def moved(polygons, x, z):
    return [[(px + x, pz + z) for px, pz in shape] for shape in polygons]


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
    "K": ((0, 0, 0, 6), (1.2, 3, 4, 6), (2.2, 2.0, 4, 0)),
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
        # What `lay_plate` has put down, as (where, where its surface starts, its info), so that marks fit onto it.
        self.plates = []
        # What cleats, hatches and such are made of, see `surface` in `slackwaterKit.py`.
        self.fittings = None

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


def shade_of(colors):
    """What shows between boards or plates of these colours: a deeper shade of the same deck, as black lines would be the first
    thing one sees of a floor."""
    return tuple(0.64 * sum(rgb(color)[i] for color in colors) / len(colors) for i in range(3))


def add_bed(piece, areas, color, y=-0.035):
    """What shows in the seams of a deck, see `shade_of`."""
    add_paint(
        piece,
        [[(left, top), (right, top), (right, bottom), (left, bottom)] for left, right, top, bottom in areas],
        color,
        y=y,
    )


def add_hatch(piece, x, z, width, depth, color, handle=IRON):
    add = partial(piece.add, surface=piece.fittings)
    add(box(width + 0.12, 0.03, depth + 0.12, chamfer=0.01), tuple(c * 0.72 for c in rgb(color)), at=(x, 0.0, z))
    add(open_below(box(width, 0.05, depth)), color, at=(x, 0.015, z))
    for side in (-1, 1):
        add(box(0.06, 0.03, 0.16, chamfer=0.006), IRON, at=(x + side * width * 0.3, 0.045, z - depth / 2 - 0.02))
    add(line([(x - 0.1, 0.04, z + depth * 0.3), (x - 0.1, 0.07, z + depth * 0.3), (x + 0.1, 0.07, z + depth * 0.3), (x + 0.1, 0.04, z + depth * 0.3)], 0.014), handle, vary=0)


def add_cleat(piece, x, z, along_x=True, y=0.03):
    """Low enough to stand along any edge, with a turn of rope left on it."""
    add = partial(piece.add, surface=getattr(piece, "fittings", None))
    turn = 0 if along_x else math.pi / 2
    add(box(0.34, 0.03, 0.14, chamfer=0.008), 0x7E858C, at=(x, y + 0.01, z), turn=(turn, 0, 0))
    add(box(0.12, 0.1, 0.07), 0x7E858C, at=(x, y + 0.06, z), turn=(turn, 0, 0))
    add(box(0.44, 0.05, 0.07), 0x9298A0, at=(x, y + 0.13, z), turn=(turn, 0, 0))
    piece.add(ring(0.095, 0.028, 6, 4), ROPE, at=(x, y + 0.055, z), turn=(turn, 0, 0))


def lay_edge_bolts(piece, inset, apart, y=0.034, color=(0.36, 0.34, 0.32)):
    half_x, half_z = piece.half
    spots = [(x, side * (half_z - inset)) for x in steps(-half_x, half_x, apart) for side in (-1, 1)]
    spots += [(side * (half_x - inset), z) for z in steps(-half_z, half_z, apart) for side in (-1, 1)]
    lay_bolts(piece, spots, color, y=y)


# Worn floors. Everything that is walked on is flat: a board is one strip, and the game rounds off its edges where it meets the gap
# beside it, see `edges` in `Piece.add`. Boards are cut only where the colour of their corners would not flow by itself.


def to_line(at, start, end):
    """How far a point is from a line between two others, seen from above."""
    x, z = end[0] - start[0], end[1] - start[1]
    t = min(1, max(0, ((at.x - start[0]) * x + (at.z - start[1]) * z) / (x * x + z * z)))
    return math.hypot(at.x - start[0] - x * t, at.z - start[1] - z * t)


def look_at(piece, info, color, at):
    """What a corner here would be given: its colour, how strongly its surface shows, how damp it is and how wet it gets."""
    up = Vector((0, 1, 0))
    piece.infos.append(info)
    part = len(piece.infos) - 1
    seen = (*piece.paint(piece, part, at, up, color, at), *piece.weathering(piece, part, at, up), piece.wet(piece, part, at, up))
    piece.infos.pop()
    return seen


def cut_where_it_changes(look, start, end, shortest=0.4, most=0.09):
    """Places from start to end, close enough together that blending from one to the next is off by no more than `most`."""
    middle = (start + end) / 2
    if end - start < 2 * shortest:
        return [end]
    first, last = look(start), look(end)
    for t in (0.25, 0.5, 0.75):
        off = [abs(a + (b - a) * t - seen) for a, b, seen in zip(first, last, look(start + (end - start) * t))]
        # Colours count in full, and the others by how much one sees of them.
        if max(*off[:3], *(one * 0.4 for one in off[3:])) > most:
            return [*cut_where_it_changes(look, start, middle, shortest, most), *cut_where_it_changes(look, middle, end, shortest, most)]
    return [end]


def lay_board(piece, x, z, width, length, color, along_x=False, y=0.0, skews=(0, 0), short=(0, 0), tilt=0.0, turn=0.0, tall=0.0, info=None, surface="wood"):
    """A flat board, along z unless said otherwise. Its ends are `short` by so much, and askew by so much for each metre across. One that
    lies on top of others is `tall`, so that one sees its sides, and they cast a shadow."""
    half = width / 2
    board = {"x": x, "z": z, "yaw": (math.pi / 2 if along_x else 0) + turn, "width": width, "length": length, "worn": 0, "grain": [(-half, 1), (half, 1)]}

    cos, sin = math.cos(board["yaw"]), math.sin(board["yaw"])

    def spot(along, across):
        return Vector((x + along * sin + across * cos, y + tilt * across, z + along * cos - across * sin))

    def end_at(end, across):
        """Where along it the board ends, `across` its middle."""
        return end * (length / 2 - short[end > 0] - abs(skews[end > 0]) * half - skews[end > 0] * across)

    def to_edges(at, middle):
        across, along = to_plank(board, at)
        _, inside = to_plank(board, middle)
        to_end = end_at(1, across) - along if inside > 0 else end_at(-1, across) - along
        # Exported pictures are upside down, so `v` runs the other way than `across`.
        return (half - across, half + across, to_end)

    info = {"plank": board, "metal": surface == "metal", **(info or {}), "edges": to_edges}

    def look(along):
        return [value for side in (-half, half) for value in look_at(piece, info, rgb(color), spot(along, side))]

    # Always in two, as each half knows only its own end.
    first, last = end_at(-1, 0), end_at(1, 0)
    cuts = [*cut_where_it_changes(look, first, 0), *cut_where_it_changes(look, 0, last)][:-1]
    shape = bmesh.new()
    layer = shape.loops.layers.uv.new("uv")
    start = (piece.starts.uniform(0, 8), piece.starts.uniform(0, 8))
    rows = [[(end_at(-1, side), side) for side in (-half, half)]]
    rows += [[(at, side) for side in (-half, half)] for at in cuts]
    rows += [[(end_at(1, side), side) for side in (-half, half)]]
    made = [[(shape.verts.new(spot(*corner)), corner) for corner in row] for row in rows]
    for (a, b), (c, d) in zip(made, made[1:]):
        corners = (a, c, d, b)
        face = shape.faces.new([vert for vert, _ in corners])
        for loop, (_, (along, across)) in zip(face.loops, corners):
            loop[layer].uv = (start[0] + along, start[1] + across)
    shape.normal_update()
    if shape.faces[:][0].normal.y < 0:
        raise ValueError("A board that faces down")
    piece.add(shape, color, vary=0, info=info, surface=surface)
    if tall:
        sides = [[spot(*row[0]) for row in rows], [spot(*row[1]) for row in rows], [spot(*one) for one in rows[0]], [spot(*one) for one in rows[-1]]]
        middle = spot(0, 0)
        for high in sides:
            out = (high[0] + high[-1]) / 2 - middle
            add_wall(piece, [at - Vector((0, tall, 0)) for at in high], high, tuple(c * 0.8 for c in rgb(color)), (out.x, 0, out.z), {"edge": True}, surface)


def lay_boards(piece, area, colors, width, length, gap, along_x=False, tones=None, odd=0.82):
    """Fills (left, right, top, bottom) with rows of boards that were never quite straight, along z or x. `tones` are what they are worn
    down to, for a piece whose paint() wants to know. One in six comes from another boat, and is `odd` as bright."""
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
            # Apart from the piece's own numbers, so that a board stays as it is when another changes.
            own = random.Random(f"{x:.2f} {z:.2f}")
            shade = odd if own.random() < 0.17 else own.uniform(0.95, 1.06)
            color = own.choice(colors)
            worn = tuple(c * shade for c in own.choice(tones or (color,)))
            lay_board(
                piece,
                x,
                z,
                wide - gap - own.uniform(0, 0.006),
                long - gap,
                color if tones else worn,
                along_x,
                y=own.uniform(-0.004, 0.002),
                skews=(own.uniform(-0.07, 0.07), own.uniform(-0.07, 0.07)),
                short=(own.uniform(0, 0.005), own.uniform(0, 0.005)),
                tilt=own.uniform(-0.014, 0.014),
                info={"trodden": worn} if tones else None,
            )
            at += long
        side += wide


# The sides of a deck that one sees, as the way out of it (x, z) and whether it runs along x.
SIDES = {"south": ((0, 1), True), "west": ((-1, 0), False), "east": ((1, 0), False)}


def lay_rim(piece, edge, height, color, info, cuts=None, broken=None, surface="wood", deep=0.2):
    """What runs around a deck, of several beams, each a flat board above the others with a side to the water. `cuts` says where
    each side is cut, or that is where they happened to end, and `broken` where a stretch of it is gone, as (from, to)."""
    half_x, half_z = piece.half
    dark = tuple(c * 0.62 for c in rgb(color))
    for name, side, along_x in (("south", 1, True), ("north", -1, True), ("west", -1, False), ("east", 1, False)):
        rng = random.Random(f"{piece.name} {name}")
        half = half_x if along_x else half_z - edge
        gaps = sorted((broken or {}).get(name, ()))
        ends = (cuts or {}).get(name) or [at + rng.uniform(-0.7, 0.7) for at in steps(-half, half, 3.6)]
        ends = sorted([-half, half, *(at for at in ends if all(not a - 0.4 < at < b + 0.4 for a, b in gaps)), *(at for gap in gaps for at in gap)])
        middle = side * ((half_z if along_x else half_x) - edge / 2)
        for i, (start, end) in enumerate(zip(ends, ends[1:])):
            if (start, end) in gaps:
                continue
            # Where it broke, it did so along its grain.
            torn = [any(at == one for gap in gaps for one in gap) for at in (start, end)]
            x, z = ((start + end) / 2, middle) if along_x else (middle, (start + end) / 2)
            y = height - 0.008 * (i % 2)
            skews = [rng.choice((-1, 1)) * rng.uniform(0.5, 0.9) if one else 0 for one in torn]
            lay_board(piece, x, z, edge, end - start - 0.016, color, along_x, y=y, skews=skews, info=info, surface=surface)
            reach = [start + 0.008, end - 0.008]

            def strip(at, low, high, shade, out):
                rows = [[(a, one, at) if along_x else (at, one, a) for a in (reach[0], *steps(*reach, 1.6), reach[1])] for one in (low, high)]
                add_wall(piece, *rows, shade, (0, 0, out) if along_x else (out, 0, 0), {**info, "side": True}, surface)

            if name != "north":
                strip(middle + side * edge / 2, -deep, y, color, side)
            if name != "south":
                strip(middle - side * edge / 2, -0.03, y, dark, -side)
            for one, at in zip(torn, (start, end)):
                if one:
                    add_splinters(piece, rng, at, 1 if at == start else -1, middle, edge, y, along_x, color, surface)


def add_splinters(piece, rng, at, way, middle, edge, y, along_x, color, surface):
    """What sticks out of the end of a beam that broke. `way` is where the rest of the beam lies."""
    for i in range(3):
        across, long, wide = ((i + 0.5) / 3 - 0.5) * 0.8 * edge, rng.uniform(0.1, 0.24), rng.uniform(0.02, 0.035)
        base, tip = at + way * 0.12, at - way * long
        rise = rng.uniform(-0.03, 0.05)

        def spot(along, side, up):
            return (along, up, middle + side) if along_x else (middle + side, up, along)

        shape = bmesh.new()
        root = [shape.verts.new(spot(base, across + s * wide, y + u)) for s, u in ((-1, -0.05 - i * 0.004), (1, -0.05 - i * 0.004), (1, -0.014 - i * 0.005), (-1, -0.014 - i * 0.005))]
        end = shape.verts.new(spot(tip, across + rng.uniform(-0.02, 0.02), y - 0.03 - i * 0.004 + rise))
        for a, b in zip(root, [*root[1:], root[0]]):
            shape.faces.new((a, b, end))
        shape.faces.new(root)
        bmesh.ops.recalc_face_normals(shape, faces=shape.faces)
        piece.add(shape, tuple(min(1, c * 1.08) for c in rgb(color)), vary=0.1, surface=surface)


def add_wall(piece, low, high, color, out, info=None, surface=None):
    """A flat strip that stands, between two rows of points."""
    shape = bmesh.new()
    below, above = ([shape.verts.new(p) for p in row] for row in (low, high))
    for a, b, c, d in zip(below, below[1:], above[1:], above):
        shape.faces.new((a, b, c, d))
    shape.normal_update()
    for face in shape.faces:
        if face.normal.dot(Vector(out)) < 0:
            face.normal_flip()
    piece.add(shape, color, vary=0, info=info, surface=surface)


def add_sides(piece, bands, surface=None, size=1.5):
    """The sides of a deck down into the sea, as strips of (top, bottom, how far inside the edge, color)."""
    half_x, half_z = piece.half
    for (out_x, out_z), along_x in SIDES.values():
        for top, bottom, inside, color in bands:
            half = (half_x if along_x else half_z) - inside
            away = (half_z if along_x else half_x) - inside
            along = [-half, *steps(-half, half, size), half]
            heights = [bottom, *(y for y in (SEA - 0.02, SEA + 0.16) if bottom < y < top), top]
            for low, high in zip(heights, heights[1:]):
                rows = [[(a, y, out_z * away) if along_x else (out_x * away, y, a) for a in along] for y in (low, high)]
                info = {"hull": True, **({"side": True} if surface else {})}
                add_wall(piece, *rows, color, (out_x, 0, out_z), info, surface)


def lay_bolts(piece, spots, color, size=0.05, y=0.004):
    """Bolt heads, flat, and turned as they were left."""
    rng = random.Random(f"{piece.name} bolts")
    for x, z in spots:
        turn = rng.uniform(0, math.pi)
        corners = [(x + math.cos(turn + a) * size * 0.7, z + math.sin(turn + a) * size * 0.7) for a in (math.tau * i / 4 for i in range(4))]
        add_paint(piece, [corners], color, y=y, info={"lies": True})


# Age. Where feet go, paint and tar are rubbed off, dirt stays along the edges, and water stands where it always does.


class Age:
    """How a deck has aged, by place, so that it runs on from one plank or plate to the next.

    `ways` are lines that feet follow, and there it is worn down to `bare`, up to `rub`, within `reach` metres. Damp comes in from its open
    sides, `shores`, as far as each says. `stains` are (x, z, radius, color, amount). `rust` is how much of its paint, or of its
    fittings, has gone that way."""

    def __init__(self, ways, bare, rub=0.6, reach=0.8, shores=None, stains=(), rust=0.5):
        self.ways = ways
        self.bare = bare
        self.rub = rub
        self.reach = reach
        self.shores = shores or {}
        self.stains = stains
        self.rust = rust

    def trodden(self, at):
        ragged = 0.16 * value_noise(at, 1.4, 52) + 0.22 * value_noise(at, 0.5, 11)
        return max((ramp(self.reach, 0.25 * self.reach, to_line(at, *way) + ragged) for way in self.ways), default=0)

    def damp(self, piece, at):
        half_x, half_z = piece.half
        to_side = {"west": at.x + half_x, "east": half_x - at.x, "north": at.z + half_z, "south": half_z - at.z}
        tongues = 0.65 + 0.7 * value_noise(Vector((at.x, 0, at.z)), 0.9, 17) + 0.2 * value_noise(at, 1.9, 5)
        most = 0.55 * puddle(piece.puddles, at)
        for side, far in self.shores.items():
            most = max(most, ramp(far * (tongues + 0.35), far * (tongues - 0.25), to_side[side]))
        return most

    def stain(self, color, at):
        for x, z, radius, shade, amount in self.stains:
            away = math.hypot(at.x - x, at.z - z) + 0.3 * radius * value_noise(at, 1.1 / radius, 8)
            color = mix(color, shade, amount * ramp(radius, 0.35 * radius, away))
        return color

    def paint(self, piece, at, normal, color, info):
        if "side" in info:
            # What runs down from the edge.
            runs = ramp(0.05, 0.5, value_noise(Vector((at.x + at.z, 0, at.y * 0.12)), 2.4, 3))
            return mix(color, RUSTED if piece.age.rust > 0.3 else GREY_GREEN, 0.4 * runs * ramp(SEA, -0.1, at.y))
        trodden = self.trodden(at)
        if is_metal(info):
            return self.paint_metal(piece, at, color, info, trodden)
        value = (1 + 0.13 * value_noise(at, 0.5, 41) + 0.05 * value_noise(at, 1.8, 29)) * (0.96 + 0.1 * trodden)
        color = mix(color, self.bare, self.rub * trodden)
        dirt = ramp(1.0, 0.15, piece.to_edge(at) + 0.45 * value_noise(at, 1.2, 66)) * (1 - trodden)
        color = mix(color, tuple(c * 0.72 for c in mix(color, DIRT, 0.35)), 0.5 * dirt)
        color = self.stain(color, at)
        damp = self.damp(piece, at)
        color = mix(color, tuple(c * 0.8 for c in mix(color, GREY_GREEN, 0.25)), 0.5 * damp)
        return tuple(c * value for c in color)

    def paint_metal(self, piece, at, color, info, trodden):
        """One quiet colour that shifts over the length of a plate, as so large and smooth a floor would turn any more into camouflage."""
        value = 1 + 0.07 * value_noise(at, 0.22, 41)
        # Marks are painted again from time to time.
        color = mix(color, self.bare, self.rub * trodden * (0.3 if "mark" in info else 0.7))
        dirt = ramp(1.0, 0.0, piece.to_edge(at)) * (1 - trodden)
        color = mix(color, tuple(c * 0.75 for c in mix(color, DIRT, 0.3)), 0.4 * dirt)
        color = self.stain(color, at)
        # Paint has gone from around rust, or that would take on its colour.
        color = mix(color, (0.60, 0.51, 0.44), 0.7 * self.eaten(at, info))
        return tuple(c * value for c in color)

    def weather(self, piece, part, at, _normal):
        info = piece.infos[part]
        if "still" in info:
            # Smooth as metal, but without its rust.
            return 0.0, 1.0
        damp = self.damp(piece, at)
        if "side" in info:
            return 0.75, ramp(-0.2, SEA + 0.1, at.y)
        if is_metal(info):
            return min(1, 0.04 + 1.2 * self.rust * self.eaten(at, info)), 0.4 * damp
        # Boards are calm, as people, loot and effects have to stand out from them.
        return 0.5 if "plank" in info else 0.85, damp

    def eaten(self, at, info):
        """How much rust there is: in the seams, in some places and not in others, and never far from them."""
        if "plate" in info:
            x, z, width, depth = info["plate"]
            across, along = at.x - x, at.z - z
        else:
            width, depth = info["plank"]["width"], info["plank"]["length"]
            across, along = to_plank(info["plank"], at)
        to_seam = min(width / 2 - abs(across), depth / 2 - abs(along))
        return ramp(min(RUST_REACH, 0.3 * width), 0.0, to_seam) * ramp(-0.05, 0.45, value_noise(at, 0.45, 77))


# How far rust gets from the seams of a plate, which has corners there.
RUST_REACH = 0.22


def is_metal(info):
    return "plate" in info or info.get("metal", False)


GREY_GREEN = (0.34, 0.40, 0.36)
DIRT = (0.30, 0.27, 0.23)


def paint_aged(piece, part, at, normal, color, middle):
    info = piece.infos[part]
    color = paint_deck(piece, part, at, normal, color, middle)
    if info.keys() & {"plank", "plate", "side", "aged"}:
        return piece.age.paint(piece, at, normal, color, info)
    return color


def let_age(piece, age):
    """Before anything is put down on a deck."""
    piece.age = age
    piece.paint = paint_aged
    piece.weathering = age.weather
    piece.fittings = "metal"
    # What little shade there is comes from the colours, as a board's few corners would spread it over all of it.
    piece.occlusion = 0


def lay_surface(shape, start):
    """Lays a surface over what faces up, by where it is on the deck. Exported pictures are upside down, so here `v` grows to the north."""
    layer = shape.loops.layers.uv.new("uv")
    for face in shape.faces:
        for loop in face.loops:
            loop[layer].uv = (start[0] + loop.vert.co.x, start[1] - loop.vert.co.z)


def lay_plate(piece, area, color, gap=0.02, y=0.0, bent=None, tall=0.0, info=None):
    """A steel plate of an old deck, flat as boards are. It rusts from its seams, so it has corners close to those. `bent` lifts one of its
    corners, as (x, z, how far that reaches, how high): then it has a thickness, and casts a shadow, as one that is `tall` does."""
    left, right, top, bottom = (at + side * gap / 2 for at, side in zip(area, (1, -1, 1, -1)))
    x, z, half_x, half_z = (left + right) / 2, (top + bottom) / 2, (right - left) / 2, (bottom - top) / 2

    def cuts(start, end, near):
        inner = [start + RUST_REACH, *steps(start + RUST_REACH, end - RUST_REACH, 1.2), end - RUST_REACH]
        fine = [near + way * far for way in (-1, 1) for far in (0.15, 0.35, 0.6, 0.9)] if near is not None else []
        # One in the middle, as each half knows only its own end, and none right beside another.
        found = [start, (start + end) / 2, end]
        for at in (*inner, *fine):
            if start < at < end and all(abs(at - one) > 0.08 for one in found):
                found.append(at)
        return sorted(found)

    def lift(px, pz):
        if not bent:
            return y
        return y + bent[3] * ramp(bent[2], 0, math.hypot(px - bent[0], pz - bent[1]))

    columns, rows = cuts(left, right, bent and bent[0]), cuts(top, bottom, bent and bent[1])
    shape = bmesh.new()
    spots = {(px, pz): shape.verts.new((px, lift(px, pz), pz)) for px in columns for pz in rows}
    for a, b in zip(columns, columns[1:]):
        for c, d in zip(rows, rows[1:]):
            shape.faces.new((spots[a, c], spots[a, d], spots[b, d], spots[b, c]))
    start = (piece.starts.uniform(0, 8), piece.starts.uniform(0, 8))
    lay_surface(shape, start)

    def to_edges(at, middle):
        # `v` grows to the south, see `lay_surface`.
        return (at.z - top, bottom - at.z, right - at.x if middle.x > x else left - at.x)

    here = {**(info or {}), "plate": (x, z, 2 * half_x, 2 * half_z)}
    piece.plates.append((area, start, here))
    piece.add(shape, color, vary=0.02, info={**here, "edges": to_edges}, surface="metal", smooth=bool(bent))
    if bent or tall:
        for row, out in (([(px, top) for px in columns], (0, 0, -1)), ([(px, bottom) for px in columns], (0, 0, 1)), ([(left, pz) for pz in rows], (-1, 0, 0)), ([(right, pz) for pz in rows], (1, 0, 0))):
            high = [(px, lift(px, pz) - 0.001, pz) for px, pz in row]
            add_wall(piece, [(px, py - (tall or 0.03), pz) for px, py, pz in high], high, tuple(c * 0.8 for c in color), out, surface="metal")


def mark_plates(piece, polygons, color, y=PAINT, vary=0.0):
    """Paint on the plates that `lay_plate` has put down. It rusts and fades with them. Strokes that run along x lie over the others, as they
    cross in letters."""
    along = [shape for shape in polygons if max(x for x, _ in shape) - min(x for x, _ in shape) > max(z for _, z in shape) - min(z for _, z in shape)]
    across = [shape for shape in polygons if shape not in along]
    if along and across:
        mark_plates(piece, across, color, y, vary)
        y += OVER
        polygons = along
    for area, start, info in piece.plates:
        left, right, top, bottom = area

        def is_on(shape):
            x, z = (sum(p[i] for p in shape) / len(shape) for i in (0, 1))
            return left <= x < right and top <= z < bottom

        shapes = [shape for shape in polygons if is_on(shape)]
        if shapes:
            paint = flat(shapes)
            lay_surface(paint, start)
            piece.add(paint, color, at=(0, y, 0), vary=vary, info={**info, "lies": True, "mark": True}, surface="metal")


def add_thick(piece, x, z, width, length, color, y, along_x=False, turn=0.0, surface="wood", tall=0.05):
    """What lies on a deck, and is thick enough for its sides to be seen: its top at `y`."""
    if surface == "metal" and width > 4 * RUST_REACH:
        # Rust stays along its edges only if there are corners where that ends.
        half_x, half_z = (length / 2, width / 2) if along_x else (width / 2, length / 2)
        lay_plate(piece, (x - half_x, x + half_x, z - half_z, z + half_z), color, gap=0, y=y, tall=tall)
        return
    skews = [piece.random.uniform(-0.1, 0.1) for _ in range(2)]
    lay_board(piece, x, z, width, length, color, along_x, y=y, skews=skews, turn=turn, tall=tall, info={"aged": True}, surface=surface)


def add_sprung_board(piece, x, z, width, length, color, high, along_x=False, turn=0.0):
    """A board that has come up at one end, with the nails still in it. It lies in the place of none, so put it where nobody walks."""

    def point(u, v):
        return ((u - 0.5) * width, 0.02 + high * max(0, v - 0.25) ** 1.7 * 1.6, (v - 0.5) * length)

    count = 7
    shape = bmesh.new()
    top, low = ([[shape.verts.new(Vector(point(u, i / count)) - Vector((0, down, 0))) for u in (0, 1)] for i in range(count + 1)] for down in (0, 0.04))
    for i in range(count):
        shape.faces.new((top[i][0], top[i + 1][0], top[i + 1][1], top[i][1]))
        shape.faces.new((low[i][1], low[i + 1][1], low[i + 1][0], low[i][0]))
        for side in (0, 1):
            shape.faces.new((top[i][side], low[i][side], low[i + 1][side], top[i + 1][side]))
    for i in (0, count):
        shape.faces.new((top[i][0], top[i][1], low[i][1], low[i][0]))
    bmesh.ops.recalc_face_normals(shape, faces=shape.faces)
    yaw = (math.pi / 2 if along_x else 0) + turn
    piece.add(shape, color, at=(x, 0, z), turn=(yaw, 0, 0), vary=0.05, info={"aged": True}, surface="wood")
    for u in (0.28, 0.72):
        tip = Vector(point(u, 0.95)) - Vector((0, 0.04, 0))
        nail = line([tip, tip - Vector((0.01, 0.07, 0.015))], 0.007, 3)
        piece.add(nail, RUSTED, at=(x, 0, z), turn=(yaw, 0, 0))


def add_fender(piece, along, side="south", radius=0.27, color=(0.25, 0.26, 0.30)):
    """An old tyre that hangs from the rim on a rope, and keeps boats off."""
    (out_x, out_z), along_x = SIDES[side]
    away = (piece.half[1] if along_x else piece.half[0]) + 0.1

    def spot(across, y, out):
        return (along + across, y, out_z * (away + out)) if along_x else (out_x * (away + out), y, along + across)

    turn = (0 if along_x else math.pi / 2, math.pi / 2, piece.jitter(0.1))
    piece.add(ring(radius, 0.09, 14, 6), color, at=spot(0, -0.38, 0), turn=turn, vary=0.06, info={"hull": True}, surface="canvas", smooth=True)
    for lean in (-1, 1):
        points = [spot(lean * 0.09, 0.045, -0.4), spot(lean * 0.08, 0.05, -0.1), spot(lean * 0.05, -0.16, 0.04), spot(0, -0.38 + radius - 0.08, 0.1)]
        piece.add(line(points, 0.016, 5), ROPE, vary=0.05, surface="canvas", smooth=True)
