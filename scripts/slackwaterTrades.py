"""The trades of Slackwater Row: the workshop and the curio stall. Built with the shapes of
`slackwaterKit.py`, by `npm run models:slackwater`.

The game's camera looks down steeply from the south, so roofs and awnings stay over the northern part
of a piece. What it sells or mends lies in the south, and between them is a free place for the person
who works there, marked with `person`.
"""

import math

import bmesh
from mathutils import Matrix, Vector

import slackwaterKit as kit
from slackwaterKit import (
    IRON,
    LAMP_SWAY,
    ROPE,
    Piece,
    Sway,
    ball,
    line,
    mix,
    ramp,
    ring,
    value_noise,
    wear_edges,
)

BONE = 0xB9B09C
CREAM = 0xD8CBAA
OXIDE = 0x8E4A3A
TARP = 0xC87840
STEEL = 0x7C878C
WOOD = 0x8F7657
DARK_WOOD = 0x6B5540
PALE_WOOD = 0xA88F6A
COPPER = 0xC0764A
BRASS = 0xB8924A
TEAL = 0x3E8886
RED = 0xB4483C
BULB = 0xFFD28A
WINDOW = 0xFFC070
RUSTED = (0.45, 0.25, 0.16)


# The kit's shapes, with chamfers only where they are wide enough to be seen: these pieces are large,
# and full of small things.


def box(width, height, depth, chamfer=kit.CHAMFER):
    return kit.box(width, height, depth, chamfer if min(width, height, depth) > 0.13 else 0)


def cylinder(bottom, top, height, segments=8, chamfer=kit.CHAMFER):
    return kit.cylinder(bottom, top, height, segments, chamfer if min(max(bottom, top), height / 2) > 0.13 else 0)


# Shapes that the kit doesn't have.


def sheet(point, columns, rows, thickness=0.012, start=0, end=None, top=0, bottom=None, rim=True, back=True):
    """A bent sheet with a front and a back: `point(u, v)`, each from 0 to 1, says where it is. The
    front is the side from which u runs to the right and v runs down. Only the columns from `start` to
    `end` and the rows from `top` to `bottom`, so that a pattern can be several parts. Without a `rim` its edges stay open, as nobody sees them on
    thin cloth, and without a `back` there is only the front, for what nobody sees from behind."""
    end = columns if end is None else end
    bottom = rows if bottom is None else bottom
    bm = bmesh.new()
    front, behind = {}, {}
    small = 1e-3
    for c in range(start, end + 1):
        for r in range(top, bottom + 1):
            u, v = c / columns, r / rows
            at = Vector(point(u, v))
            right = Vector(point(min(1, u + small), v)) - Vector(point(max(0, u - small), v))
            down = Vector(point(u, min(1, v + small))) - Vector(point(u, max(0, v - small)))
            normal = down.cross(right).normalized()
            front[c, r] = bm.verts.new(at)
            if back:
                behind[c, r] = bm.verts.new(at - normal * thickness)
    for c in range(start, end):
        for r in range(top, bottom):
            bm.faces.new((front[c, r + 1], front[c + 1, r + 1], front[c + 1, r], front[c, r]))
            if back:
                bm.faces.new((behind[c, r], behind[c + 1, r], behind[c + 1, r + 1], behind[c, r + 1]))
    # Closed along its four edges.
    for edge, flip in (
        ([(c, bottom) for c in range(start, end + 1)], False),
        ([(c, top) for c in range(start, end + 1)], True),
        ([(start, r) for r in range(top, bottom + 1)], False),
        ([(end, r) for r in range(top, bottom + 1)], True),
    ):
        if not (rim and back):
            break
        for a, b in zip(edge, edge[1:]):
            corners = [front[b], front[a], behind[a], behind[b]]
            bm.faces.new(corners[::-1] if flip else corners)
    return bm


def loft(sections, sides=10, start=0, end=None):
    """Ellipses along x, joined: each (x, y, half height, half width). With `start` and `end`, only
    those of its sides, counted from the top."""
    end = sides if end is None else end
    closed = end - start == sides
    bm = bmesh.new()
    rings = []
    for x, y, tall, wide in sections:
        angles = [math.tau * i / sides for i in range(start, end + (0 if closed else 1))]
        rings.append([bm.verts.new((x, y + tall * math.cos(a), wide * math.sin(a))) for a in angles])
    count = len(rings[0])
    for here, there in zip(rings, rings[1:]):
        for j in range(count if closed else count - 1):
            k = (j + 1) % count
            bm.faces.new((here[j], here[k], there[k], there[j]))
    if closed:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def hoop(points, radius, sides=5):
    """A bent pole that stays about upright, facing south, without the twists that a line can get."""
    bm = bmesh.new()
    points = [Vector(p) for p in points]
    rings = []
    for i, point in enumerate(points):
        along = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        side = along.cross(Vector((0, 0, 1))).normalized()
        front = side.cross(along)
        angles = [math.tau * j / sides for j in range(sides)]
        rings.append([bm.verts.new(point + (side * math.cos(a) + front * math.sin(a)) * radius) for a in angles])
    for here, there in zip(rings, rings[1:]):
        for j in range(sides):
            k = (j + 1) % sides
            bm.faces.new((here[j], here[k], there[k], there[j]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def slab(outline, thickness):
    """A flat shape from its outline of (x, y), facing +z, half its thickness to each side."""
    bm = bmesh.new()
    front = [bm.verts.new((x, y, thickness / 2)) for x, y in outline]
    back = [bm.verts.new((x, y, -thickness / 2)) for x, y in outline]
    bm.faces.new(front)
    bm.faces.new(back[::-1])
    for i in range(len(outline)):
        j = (i + 1) % len(outline)
        bm.faces.new((front[i], back[i], back[j], front[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def leaf(length, width, droop=0.3):
    """Grows along +z from the origin and bends down, folded a little along its middle."""

    def point(u, v):
        wide = width * math.sin(math.pi * (0.12 + 0.83 * v)) * (u - 0.5)
        return (wide, length * (0.55 * v - droop * v * v) + abs(u - 0.5) * width * 0.3, length * v)

    return sheet(point, 2, 2, thickness=0.004, rim=False)


def tube(piece, points, radius, color, sides=6, **more):
    piece.add(line(points, radius, sides), color, **more)


def beam(piece, start, end, size, color, **more):
    """A square beam between two points."""
    start, end = Vector(start), Vector(end)
    along = end - start
    shape = box(size, along.length, size, chamfer=0.014)
    turn = Vector((0, 1, 0)).rotation_difference(along).to_matrix().to_4x4()
    bmesh.ops.transform(shape, matrix=turn, verts=shape.verts)
    piece.add(shape, color, at=(start + end) / 2, **more)


# Wear.


def weather(piece, part, at, normal, color, _middle):
    """What all of these pieces share: worn edges, uneven paint, rust in patches where `info` says how
    much, and cloth that is bleached where it faces the sky."""
    info = piece.infos[part]
    value = 1 + 0.08 * value_noise(at, 1.6, 4)
    if info.get("cloth"):
        color = mix(color, (0.93, 0.84, 0.70), 0.22 * ramp(0.7, 1.0, normal.y) * info["cloth"])
        value *= 1 + 0.12 * value_noise(at, 2.7, 9)
        return tuple(c * value for c in color)
    rust = info.get("rust", 0)
    if rust:
        creeping = ramp(0.0, 0.35, value_noise(at, 1.9, 12) + rust - 0.5)
        color = mix(color, RUSTED, 0.75 * creeping)
    return wear_edges(tuple(c * value for c in color), normal, 0.22)


def new_piece(name, ground=0.0):
    piece = Piece(name, ground=ground)
    piece.paint = weather
    # Lighter than the kit, so that corners don't sink into murk.
    piece.occlusion = 0.6
    return piece


# Things that several pieces use.


def add_bulb(piece, hook, drop=0.22, color=BULB, size=0.06, glow=3.0):
    swing = Sway(hook, LAMP_SWAY, 1)
    x, y, z = hook
    piece.add(line([(x, y, z), (x, y - drop, z)], 0.008, 3), 0x3A3A3C, sway=swing)
    piece.add(cylinder(0.03, 0.022, 0.05, 6, chamfer=0), 0x4A4A4C, at=(x, y - drop, z), sway=swing)
    piece.add(ball(size), color, at=(x, y - drop - 0.06, z), glow=glow, sway=swing)


def add_table(piece, x, z, width, depth, height, color=WOOD):
    """Three thick boards on four legs."""
    for i in range(3):
        piece.add(
            kit.box(width + piece.jitter(0.06), 0.08, depth / 3 - 0.01),
            color,
            at=(x + piece.jitter(0.02), height - 0.04, z + (i - 1) * depth / 3),
            vary=0.1,
        )
    for dx in (-width / 2 + 0.1, width / 2 - 0.1):
        for dz in (-depth / 2 + 0.08, depth / 2 - 0.08):
            piece.add(box(0.1, height - 0.08, 0.1), DARK_WOOD, at=(x + dx, (height - 0.08) / 2, z + dz))


def gear(radius, teeth=8, thick=0.05):
    """Flat, facing +z."""
    outline = []
    for i in range(teeth):
        for step, reach in ((0.0, 1), (0.4, 1), (0.5, 0.78), (0.9, 0.78)):
            a = math.tau * (i + step) / teeth
            outline.append((math.cos(a) * radius * reach, math.sin(a) * radius * reach))
    return slab(outline, thick)


def add_tin(piece, at, color, radius=0.05, height=0.12):
    x, y, z = at
    piece.add(cylinder(radius, radius, height, 7, chamfer=0.006), color, at=(x, y + height / 2, z), vary=0.12)


# The workshop. Its deck is level with the deck around it, so that players can walk in from the south
# up to the workbench.


def stern(u):
    """The trawler's west side seen from above, from the north to the opening at the stern, and which
    way is out."""
    if u < 0.55:
        return Vector((-3.85, 0, -2.25 + 3.15 * u / 0.55)), Vector((-1, 0, 0))
    a = (u - 0.55) / 0.45 * math.pi / 2
    out = Vector((-math.cos(a), 0, math.sin(a)))
    return Vector((-2.65, 0, 0.9)) + out * 1.2, out


def add_trawler(piece):
    """Its deck, its bulwarks with an opening at the stern, and what is left of the wheelhouse."""
    for i in range(15):
        x = -3.5 + i * 0.5
        length = 4.4 if abs(x) < 2.6 else 3.3
        piece.add(
            box(0.48, 0.1, length, chamfer=0),
            piece.random.choice((0x7F7C76, 0x787672, 0x888278)),
            at=(x, -0.03, -2.25 + length / 2),
        )
    for side in (-1, 1):

        def wall(u, v, side=side):
            spot, out = stern(u if side < 0 else 1 - u)
            # Leans out towards the rail.
            spot = spot - out * 0.3 * v
            y = 0.72 - 1.35 * v + 0.25 * ramp(0.6, -2.2, spot.z) * (1 - v)
            return (spot.x if side < 0 else -spot.x, y, spot.z)

        for top, bottom, color, rust in ((0, 1, 0x4F7F86, 0.3), (1, 3, BONE, 0.42), (3, 4, OXIDE, 0.5)):
            piece.add(sheet(wall, 7, 4, 0.1, top=top, bottom=bottom, rim=False), color, info={"rust": rust}, vary=0.02)
        tube(piece, [Vector(wall(i / 7, 0)) + Vector((0, 0.03, 0)) for i in range(8)], 0.085, PALE_WOOD)
        piece.add(box(0.2, 0.86, 0.16), STEEL, at=(2.6 * side, 0.36, 2.05), info={"rust": 0.4})
        piece.add(
            ring(0.23, 0.085, 9, 4), 0x55555C, at=(3.5 * side, 0.12, 1.82), turn=(0.8 * side, math.pi / 2, 0)
        )
    piece.add(box(2.4, 2.35, 0.5), BONE, at=(2.4, 1.17, -2.0), info={"rust": 0.3})
    piece.add(box(2.7, 0.12, 0.8), OXIDE, at=(2.4, 2.4, -1.88), info={"rust": 0.35})
    piece.add(box(0.8, 1.75, 0.06), OXIDE, at=(1.8, 0.9, -1.74), info={"rust": 0.2})
    for x in (1.8, 3.05):
        piece.add(ring(0.2, 0.045, 9, 3), BRASS, at=(x, 1.4, -1.72), turn=(0, math.pi / 2, 0))
        piece.add(
            cylinder(0.18, 0.18, 0.02, 10, chamfer=0),
            WINDOW,
            at=(x, 1.4, -1.705),
            turn=(0, math.pi / 2, 0),
            glow=1.5,
        )
    piece.add(cylinder(0.12, 0.12, 0.9, 7), STEEL, at=(3.2, 2.88, -2.0), info={"rust": 0.6})
    piece.add(cylinder(0.2, 0.05, 0.16, 7), STEEL, at=(3.2, 3.4, -2.0), info={"rust": 0.6})


BEAM = 3.95


def add_gantry(piece):
    blue = 0x7E929C
    for side in (-1, 1):
        beam(piece, (3.45 * side, 0, -0.55), (2.95 * side, BEAM, -0.75), 0.24, blue, info={"rust": 0.42})
        beam(piece, (3.4 * side, 0, -1.7), (3.0 * side, 3.2, -0.72), 0.13, blue, info={"rust": 0.45})
        piece.add(box(0.5, 0.1, 0.5), blue, at=(3.45 * side, 0.06, -0.55), info={"rust": 0.7})
    piece.add(box(6.6, 0.28, 0.26), blue, at=(0, BEAM, -0.75), info={"rust": 0.35})


def add_tarp(piece):
    left, right = -3.8, 1.15
    ties = [0, 0.25, 0.5, 0.75, 1]

    def tarp(u, v):
        belly = math.sin(math.pi * ((u * 4) % 1))
        # Between its ties the edges hang in, and the middle sags with old rain.
        edge = abs(2 * v - 1)
        x = left + (right - left) * u + 0.05 * math.sin(v * 5)
        y = 3.8 - 0.75 * v - 0.16 * belly * (0.4 + 0.6 * edge) - 0.26 * math.sin(math.pi * v)
        z = -2.4 + 1.4 * v - 0.12 * belly * (2 * v - 1)
        return (x, y, z)

    def lifted(u, v):
        x, y, z = tarp(u, v)
        return (x, y + 0.018, z + 0.006)

    # Two old tarps sewn together, and patches of other cloth.
    piece.add(sheet(tarp, 16, 7, 0.015, 0, 9, back=False), TARP, info={"cloth": 1}, vary=0.02)
    piece.add(sheet(tarp, 16, 7, 0.015, 9, 16, back=False), 0xDC9450, info={"cloth": 1}, vary=0.02)
    piece.add(sheet(lifted, 16, 7, 0.01, 3, 5, 1, 3, back=False), 0x6E8E94, info={"cloth": 1})
    piece.add(sheet(lifted, 16, 7, 0.01, 12, 14, 0, 2, back=False), CREAM, info={"cloth": 1})
    for u in ties:
        front, back = Vector(tarp(u, 1)), Vector(tarp(u, 0))
        tube(piece, [front, (front.x * 0.99, BEAM - 0.05, -0.75)], 0.018, ROPE, sides=4)
        piece.add(ring(0.17, 0.022, 4, 3), ROPE, at=(front.x * 0.99, BEAM, -0.75), turn=(0, 0, math.pi / 2))
        if u in (0, 0.5, 1):
            tube(piece, [(back.x, 0, -2.2), (back.x, back.y + 0.12, -2.36)], 0.045, DARK_WOOD, sides=5)


def add_whale(piece, at):
    """A coin-operated whale that children rode, hoisted up to have its side mended."""
    x, y, z = at
    swing = Sway((x, BEAM, z), 0.025, 0.5, stiff=True)
    tilt = 0.1
    blue, belly = 0x4C86B4, 0xD2CDBC
    body = [
        (-0.78, 0.02, 0.10, 0.10),
        (-0.72, 0.03, 0.28, 0.28),
        (-0.5, 0.04, 0.42, 0.42),
        (-0.15, 0.04, 0.46, 0.45),
        (0.2, 0.05, 0.38, 0.37),
        (0.5, 0.14, 0.23, 0.22),
        (0.78, 0.32, 0.12, 0.10),
        (0.95, 0.5, 0.05, 0.07),
    ]

    def spot_of(spot):
        """Tilted as a whole around where it hangs."""
        dx, dy, dz = spot
        return Vector(at) + Vector(
            (dx * math.cos(tilt) - dy * math.sin(tilt), dx * math.sin(tilt) + dy * math.cos(tilt), dz)
        )

    def put(shape, color, spot=(0, 0, 0), turn=(0, 0, 0)):
        bmesh.ops.rotate(shape, verts=shape.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(turn[1], 3, "X"))
        bmesh.ops.rotate(shape, verts=shape.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(turn[0], 3, "Y"))
        piece.add(shape, color, at=spot_of(spot), turn=(0, 0, turn[2] + tilt), sway=swing)

    put(loft(body, 12, -4, 4), blue)
    put(loft(body, 12, 4, 8), belly)
    put(ball(0.1), blue, (-0.76, 0.03, 0))
    for side in (-1, 1):
        fluke = [(0, -0.08), (0.18, 0.02), (0.42, 0.42), (0.2, 0.36), (0, 0.16)]
        put(slab(fluke, 0.06), blue, (0.95, 0.5, 0), (0, math.pi / 2 * side, 0))
        fin = [(-0.1, 0), (0.14, 0), (0.3, -0.42), (0.14, -0.4)]
        put(slab(fin, 0.05), blue, (-0.2, -0.12, 0.42 * side), (0, -0.7 * side, 0))
        put(ball(0.06), 0xF0E8D8, (-0.52, 0.12, 0.38 * side))
        put(ball(0.038), 0x22242C, (-0.545, 0.13, 0.425 * side))
        smile = [(-0.74, -0.06, 0.2 * side), (-0.62, -0.13, 0.36 * side), (-0.45, -0.08, 0.435 * side)]
        put(line(smile, 0.014, 3), 0x2E4A66)
    # A saddle, with a bar to hold on to.
    saddle = [(-0.22, 0.42, 0.13, 0.26), (-0.1, 0.44, 0.09, 0.3), (0.1, 0.4, 0.09, 0.28), (0.24, 0.4, 0.15, 0.2)]
    put(loft(saddle, 8), RED)
    put(line([(-0.34, 0.42, -0.2), (-0.36, 0.72, -0.2), (-0.36, 0.72, 0.2), (-0.34, 0.42, 0.2)], 0.022, 5), BRASS)
    # New copper riveted on where its side had rusted through, and what hangs out of its belly.
    put(box(0.36, 0.3, 0.04), COPPER, (0.1, 0.02, 0.405), (0.12, 0.05, 0.05))
    for dx in (-0.14, 0.14):
        for dy in (-0.11, 0.11):
            put(box(0.03, 0.03, 0.03, chamfer=0), BRASS, (0.1 + dx, 0.02 + dy, 0.43))
    for i, color in enumerate((0xC8503C, 0x5AA07A, 0xD8A848)):
        dx, low = -0.12 + i * 0.1, -0.66 - i * 0.07
        put(line([(dx, -0.36, 0.08), (dx + 0.03, low, 0.12), (dx + 0.12, low - 0.06, 0.1)], 0.015, 3), color)
    # Slings, up to the hook.
    for dx, radius in ((-0.42, 0.46), (0.3, 0.36)):
        put(ring(radius, 0.025, 10, 3), 0xD8B070, (dx, 0.05, 0), (0, 0, math.pi / 2))
        piece.add(line([spot_of((dx, 0.05 + radius, 0)), (x, y + 1.05, z)], 0.02, 4), 0xD8B070, sway=swing)
    piece.add(box(0.2, 0.26, 0.16), OXIDE, at=(x, y + 1.22, z), sway=swing)
    piece.add(line([(x, y + 1.3, z), (x, BEAM - 0.1, z)], 0.025, 4), IRON, sway=swing)
    # Its stand, and the box for the coins.
    stand = (0.15, 0, 0)
    piece.add(box(0.9, 0.3, 0.62), RED, at=(x + 0.05, 0.17, z + 0.15), turn=stand, info={"rust": 0.2})
    piece.add(box(0.96, 0.07, 0.68), 0xC8A040, at=(x + 0.05, 0.34, z + 0.15), turn=stand)
    piece.add(cylinder(0.05, 0.05, 0.25, 6), STEEL, at=(x + 0.05, 0.48, z + 0.15))
    piece.add(box(0.24, 0.5, 0.2), BRASS, at=(x + 0.75, 0.27, z + 0.5), turn=(-0.2, 0, 0))
    piece.add(box(0.03, 0.14, 0.02, chamfer=0), 0x2A2A2C, at=(x + 0.73, 0.38, z + 0.6), turn=(-0.2, 0, 0))


def spanner(length):
    end = length / 2
    return [
        (-0.03, -end), (0.03, -end), (0.035, end - 0.2), (0.1, end - 0.12), (0.08, end), (0.03, end - 0.1),
        (-0.03, end - 0.1), (-0.08, end), (-0.1, end - 0.12), (-0.035, end - 0.2),
    ]


def add_tool_board(piece, x, y, z):
    tilt = -0.25
    piece.add(box(2.9, 1.05, 0.05), 0x7FA09A, at=(x, y, z), turn=(0, tilt, 0))
    for side in (-1, 1):
        piece.add(box(0.08, 1.9, 0.08), DARK_WOOD, at=(x + side * 1.3, 0.95, z - 0.1))
    tool = 0xB8BEC0

    def hang(shape, color, dx, dy, roll=0.0, lift=0.045):
        middle = Vector((x + dx, y + dy * math.cos(tilt), z + dy * math.sin(tilt)))
        middle += Vector((0, -math.sin(tilt), math.cos(tilt))) * lift
        piece.add(shape, color, at=middle, turn=(0, tilt, roll))

    hang(box(0.05, 0.42, 0.03, chamfer=0), RED, -1.2, -0.08)
    hang(box(0.28, 0.11, 0.07), tool, -1.2, 0.2)
    hang(slab(spanner(0.72), 0.035), tool, -0.85, 0.0)
    hang(slab(spanner(0.5), 0.035), tool, -0.58, 0.08)
    hang(slab([(-0.3, 0.1), (0.3, 0.03), (0.3, -0.04), (-0.3, -0.13)], 0.02), tool, 0.0, 0.25)
    hang(box(0.16, 0.24, 0.05), PALE_WOOD, -0.36, 0.23)
    # The outline of the one that isn't there, because it is in use.
    hang(slab(spanner(0.6), 0.008), CREAM, 0.0, -0.18, math.pi / 2, 0.03)
    # A child's drawing of a whale.
    hang(box(0.62, 0.48, 0.012, chamfer=0), 0xE8E0CC, 0.85, 0.06, 0.06, 0.035)
    whale = [(-0.2, 0), (-0.14, 0.11), (0.02, 0.12), (0.14, 0.03), (0.24, 0.14), (0.23, 0.0), (0.12, -0.06), (-0.12, -0.1)]
    hang(slab(whale, 0.01), 0x3E7CB8, 0.85, 0.03, 0.06, 0.05)


def add_workbench(piece, x, z):
    """Wide and pale, in the middle of the light, with the mechanic behind it."""
    top = 0.95
    add_table(piece, x, z, 2.7, 0.85, top, 0xCBAE80)
    # Drawers below, one of them pulled out.
    piece.add(box(0.8, 0.6, 0.6), 0x6E8E94, at=(x + 0.8, 0.55, z))
    for i in range(3):
        out = 0.16 if i == 1 else 0.0
        piece.add(box(0.72, 0.17, 0.06 + out, chamfer=0), 0x86A4A8, at=(x + 0.8, 0.36 + i * 0.19, z + 0.32 + out / 2))
        piece.add(box(0.16, 0.03, 0.04, chamfer=0), BRASS, at=(x + 0.8, 0.36 + i * 0.19, z + 0.37 + out))
    piece.add(box(1.7, 0.05, 0.6), WOOD, at=(x - 0.45, 0.25, z))
    for dx, color in ((-0.9, RED), (-0.5, 0x7FA09A), (-0.05, 0xC8A040)):
        piece.add(box(0.36, 0.24, 0.42, chamfer=0), color, at=(x + dx, 0.4, z + 0.05), turn=(piece.jitter(0.1), 0, 0))
    # The vice, at the corner.
    vice = 0x3F7C9C
    vx, vz = x - 1.1, z + 0.12
    piece.add(cylinder(0.16, 0.13, 0.12, 8), vice, at=(vx, top + 0.06, vz))
    piece.add(box(0.2, 0.16, 0.46), vice, at=(vx, top + 0.18, vz + 0.06))
    piece.add(box(0.38, 0.2, 0.1), vice, at=(vx, top + 0.33, vz - 0.08))
    piece.add(box(0.38, 0.26, 0.1), vice, at=(vx, top + 0.3, vz + 0.18))
    tube(piece, [(vx, top + 0.2, vz + 0.2), (vx, top + 0.2, vz + 0.48)], 0.028, STEEL)
    tube(piece, [(vx - 0.2, top + 0.25, vz + 0.46), (vx + 0.2, top + 0.15, vz + 0.46)], 0.018, STEEL)
    tube(piece, [(vx, top + 0.34, vz + 0.05), (vx + 0.16, top + 0.7, vz + 0.02)], 0.035, COPPER)
    # A work lamp on an arm, plans, gears and tins.
    lamp = Vector((x + 0.95, top + 0.62, z + 0.02))
    tube(piece, [(x + 1.22, top, z - 0.3), (x + 1.28, top + 0.5, z - 0.34), lamp + Vector((0.03, 0.12, 0))], 0.022, STEEL)
    piece.add(cylinder(0.19, 0.07, 0.18, 8), 0xD0A840, at=lamp, turn=(0, 0.3, -0.25))
    piece.add(cylinder(0.16, 0.14, 0.05, 8, chamfer=0), 0xFFF0D0, at=lamp - Vector((0.02, 0.09, -0.02)), turn=(0, 0.3, -0.25), glow=3)
    piece.add(box(0.74, 0.012, 0.5, chamfer=0), 0x5E86B8, at=(x + 0.02, top + 0.008, z + 0.05), turn=(0.12, 0, 0))
    for dx, dz, w, d in ((-0.1, 0, 0.3, 0.02), (-0.1, 0.12, 0.3, 0.02), (0.05, 0.06, 0.02, 0.14), (-0.25, 0.06, 0.02, 0.14), (0.2, 0.0, 0.12, 0.12)):
        piece.add(box(w, 0.006, d, chamfer=0), 0xE0E4DC, at=(x + 0.02 + dx, top + 0.018, z + 0.02 + dz), turn=(0.12, 0, 0))
    piece.add(gear(0.17), BRASS, at=(x + 0.58, top + 0.03, z + 0.2), turn=(0, math.pi / 2, 0))
    piece.add(gear(0.12), COPPER, at=(x + 0.62, top + 0.03, z - 0.13), turn=(0, math.pi / 2, 0.3))
    piece.add(gear(0.09), STEEL, at=(x + 0.8, top + 0.03, z + 0.28), turn=(0, math.pi / 2, 0.1))
    for dx, dz, color in ((-0.62, -0.28, RED), (-0.48, -0.31, 0xC8A040), (1.18, 0.22, 0x7FA09A)):
        add_tin(piece, (x + dx, top, z + dz), color, 0.06, 0.14)


def add_anvil(piece, x, z):
    piece.add(cylinder(0.32, 0.28, 0.5, 9), DARK_WOOD, at=(x, 0.27, z))
    iron = 0x828A92
    piece.add(box(0.46, 0.1, 0.28), iron, at=(x, 0.57, z))
    piece.add(box(0.24, 0.14, 0.18), iron, at=(x, 0.68, z))
    piece.add(box(0.6, 0.15, 0.26), iron, at=(x + 0.06, 0.82, z))
    piece.add(cylinder(0.12, 0.02, 0.36, 7, chamfer=0), iron, at=(x - 0.41, 0.83, z), turn=(0, 0, math.pi / 2))
    # A hook, still hot, and the hammer.
    hook = [(x - 0.14, 0.92, z), (x + 0.06, 0.92, z), (x + 0.14, 0.92, z + 0.05), (x + 0.07, 0.92, z + 0.1)]
    piece.add(line(hook, 0.022, 4), 0xFF7A30, glow=1.8)
    piece.add(box(0.05, 0.05, 0.46, chamfer=0), PALE_WOOD, at=(x + 0.3, 0.95, z + 0.14), turn=(0.5, 0.1, 0))
    piece.add(box(0.24, 0.1, 0.1), 0x5A626A, at=(x + 0.2, 0.95, z - 0.06), turn=(0.5, 0, 0))


def add_welding(piece, x, z):
    """Gas bottles, and an old arm that welds a ship's propeller by itself."""
    bottles = z - 1.1
    for dx, color in ((-0.17, TEAL), (0.17, 0xA8483C)):
        piece.add(cylinder(0.14, 0.14, 1.05, 8), color, at=(x + dx, 0.6, bottles))
        piece.add(cylinder(0.12, 0.05, 0.12, 8), color, at=(x + dx, 1.18, bottles))
        piece.add(cylinder(0.05, 0.05, 0.12, 6), BRASS, at=(x + dx, 1.28, bottles))
    piece.add(box(0.74, 0.08, 0.4), STEEL, at=(x, 0.06, bottles))
    tube(piece, [(x - 0.34, 0.87, bottles + 0.16), (x + 0.34, 0.87, bottles + 0.16)], 0.02, IRON)
    piece.add(cylinder(0.3, 0.3, 0.4, 9), 0x7C6A58, at=(x, 0.22, z), info={"rust": 0.6})
    for i in range(3):
        blade = [(0.05, -0.07), (0.3, -0.2), (0.5, -0.12), (0.52, 0.08), (0.36, 0.17), (0.05, 0.08)]
        shape = slab(blade, 0.035)
        bmesh.ops.rotate(shape, verts=shape.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2 + 0.35, 3, "X"))
        piece.add(shape, BRASS, at=(x, 0.54, z), turn=(math.tau * i / 3 + 0.4, 0, 0))
    piece.add(cylinder(0.12, 0.07, 0.24, 8), BRASS, at=(x, 0.56, z))
    # The arm, bolted to the bulwark's side.
    yellow = 0xC8A040
    joints = [Vector((x - 0.45, 0.2, z - 0.5)), Vector((x - 0.5, 1.05, z - 0.45)), Vector((x + 0.05, 1.2, z - 0.25))]
    tip = Vector((x + 0.2, 0.68, z + 0.08))
    piece.add(box(0.3, 0.2, 0.3), yellow, at=(x - 0.45, 0.12, z - 0.5))
    beam(piece, joints[0], joints[1], 0.1, yellow)
    beam(piece, joints[1], joints[2], 0.085, yellow)
    for joint in joints[1:]:
        piece.add(ball(0.09), STEEL, at=joint)
    beam(piece, joints[2], tip + Vector((-0.01, 0.06, -0.03)), 0.045, STEEL)
    tube(piece, [joints[2], (x + 0.1, 0.9, z - 0.6), (x + 0.1, 0.95, bottles + 0.1)], 0.016, 0xA8483C, sides=4)
    # Sparks fly up and out from the tip.
    piece.add(ball(0.07), 0xD8ECFF, at=tip, glow=6)
    for i in range(16):
        a = i * 2.4
        way = Vector((math.cos(a), piece.random.uniform(-0.2, 0.9), math.sin(a))).normalized()
        near, far = piece.random.uniform(0.1, 0.2), piece.random.uniform(0.28, 0.6)
        fall = Vector((0, far * far * 0.4, 0))
        color = 0x9FD0FF if i % 3 else 0xFFE0A0
        piece.add(line([tip + way * near, tip + way * far - fall], 0.009, 3), color, glow=4)


def build_workshop():
    """The stern of a small trawler, open to the south, with a tarp from its gantry."""
    piece = new_piece("workshop", ground=-0.6)
    add_trawler(piece)
    add_gantry(piece)
    add_tarp(piece)
    add_tool_board(piece, -0.95, 1.5, -1.75)
    add_workbench(piece, -0.75, 0.45)
    add_whale(piece, (2.05, 1.9, -0.6))
    add_anvil(piece, 1.25, 0.95)
    add_welding(piece, -2.95, 0.75)
    # A toolbox left open.
    piece.add(box(0.55, 0.24, 0.28), RED, at=(2.95, 0.14, 1.1), turn=(-0.35, 0, 0))
    piece.add(box(0.55, 0.05, 0.26), RED, at=(3.02, 0.34, 0.88), turn=(-0.35, -1.1, 0))
    for i in range(3):
        piece.add(box(0.04, 0.05, 0.3, chamfer=0), STEEL, at=(2.82 + i * 0.12, 0.28, 1.08 + i * 0.03), turn=(1.3 + i * 0.4, 0, 0))
    piece.mark("light", (0, 2.6, 0))
    piece.mark("person", (-0.75, 0, -0.5))
    return piece


def fish(length):
    """Flat, facing +z, its head to the west."""
    outline = [(-0.5, 0.0), (-0.25, 0.15), (0.15, 0.12), (0.32, 0.03), (0.5, 0.15), (0.46, -0.14), (0.32, -0.03), (0.1, -0.13), (-0.25, -0.13)]
    return slab([(x * length, y * length) for x, y in outline], 0.03)


# The curio stall.


LIFEBOAT = 3.3
LEAN = 0.35


def half_width(t):
    """How wide the lifeboat is inside, from its cut middle at 0 to its bow at 1."""
    return 1.14 * math.sqrt(max(0.0, 1 - max(0.0, (t - 0.3) / 0.7) ** 1.8)) ** 1.4


def lifeboat(grow):
    """Its hull, from west to east and from the bow down, standing and leaning back."""

    def point(u, v):
        t, a = 1 - v, math.pi * (u - 0.5)
        wide = half_width(t)
        deep = 0.95 * (wide / 1.14) ** 0.7 + grow
        return ((wide + grow) * math.sin(a), t * LIFEBOAT, -0.1 - deep * math.cos(a) - LEAN * t)

    return point


def add_lifeboat(piece):
    inside, outside = lifeboat(0), lifeboat(0.07)
    shades = (0x4A5CB0, 0x4256A6, 0x3A4C9A, 0x354690, 0x304088)
    for c in range(10):
        piece.add(sheet(inside, 10, 8, start=c, end=c + 1, back=False), shades[min(c, 9 - c)], vary=0.02)
    for top, bottom, color in ((0, 3, 0x4A60A8), (3, 6, BONE), (6, 8, 0x4A60A8)):
        shape = sheet(lambda u, v: outside(1 - u, v), 10, 8, top=top, bottom=bottom, back=False)
        piece.add(shape, color, info={"rust": 0.25})
    edge = [outside(0, 1 - i / 12) for i in range(13)] + [outside(1, i / 12) for i in range(1, 13)]
    piece.add(hoop(edge, 0.08), CREAM)
    for side in (-1, 1):
        piece.add(box(0.3, 0.26, 0.8), DARK_WOOD, at=(side * 1.02, 0.13, -0.55), turn=(0, 0, side * 0.12))
    # Stars, painted by hand.
    for i in range(34):
        u, v = piece.random.uniform(0.14, 0.86), piece.random.uniform(0.1, 0.62)
        size = 0.028 + 0.02 * (i % 3)
        at = Vector(inside(u, v)) + Vector((0, 0, 0.03))
        turn = (-math.pi * (u - 0.5) * 0.9, 0, math.pi / 4)
        piece.add(box(size, size, 0.012, chamfer=0), 0xF0D890, at=at, turn=turn, glow=1.0)


def add_jar(piece, at, color, glow=1.0):
    """What is in it shines."""
    x, y, z = at
    piece.add(cylinder(0.085, 0.085, 0.19, 8, chamfer=0), color, at=(x, y + 0.095, z), glow=glow)
    piece.add(cylinder(0.068, 0.068, 0.045, 8), BRASS, at=(x, y + 0.21, z))


def add_teapot(piece, at):
    """With two spouts, and no handle to pour with."""
    x, y, z = at
    pink = 0xE0B4C0
    body = [(-0.13, 0, 0.06, 0.06), (-0.08, 0, 0.11, 0.11), (0.08, 0, 0.11, 0.11), (0.13, 0, 0.06, 0.06)]
    piece.add(loft(body, 8), pink, at=(x, y + 0.11, z))
    piece.add(cylinder(0.07, 0.02, 0.05, 7), 0xB8788A, at=(x, y + 0.24, z))
    for side in (-1, 1):
        spout = [(x + side * 0.1, y + 0.08, z), (x + side * 0.19, y + 0.13, z), (x + side * 0.23, y + 0.22, z)]
        piece.add(line(spout, 0.024, 5), pink)


def add_clock(piece, at):
    """With five hands, none of which agree."""
    x, y, z = at
    back = (0, math.pi / 2 - 0.3, 0)
    piece.add(cylinder(0.21, 0.21, 0.08, 12), BRASS, at=(x, y + 0.21, z), turn=back)
    piece.add(cylinder(0.17, 0.17, 0.02, 12, chamfer=0), 0xE8F0DC, at=(x, y + 0.225, z + 0.042), turn=back, glow=0.5)
    for i, a in enumerate((0.3, 1.5, 2.6, 4.1, 5.2)):
        long = 0.14 if i % 2 else 0.09
        hand = box(0.02, long, 0.01, chamfer=0)
        bmesh.ops.translate(hand, verts=hand.verts, vec=(0, long / 2, 0))
        piece.add(hand, 0x3A2A3A, at=(x, y + 0.23, z + 0.06), turn=(0, -0.3, a))
    for side in (-1, 1):
        piece.add(ball(0.05), BRASS, at=(x + side * 0.11, y + 0.42, z - 0.05))


def add_duck(piece, at, yaw=0.0):
    """A bath duck with a head at each end."""
    x, y, z = at
    yellow = 0xE8C040
    along = Vector((math.cos(yaw), 0, -math.sin(yaw)))
    body = [(-0.13, 0.02, 0.04, 0.05), (-0.07, 0, 0.075, 0.1), (0.07, 0, 0.075, 0.1), (0.13, 0.02, 0.04, 0.05)]
    piece.add(loft(body, 7), yellow, at=(x, y + 0.075, z), turn=(yaw, 0, 0))
    for side in (-1, 1):
        head = Vector((x, y + 0.19, z)) + along * side * 0.11
        piece.add(ball(0.07), yellow, at=head)
        piece.add(box(0.06, 0.025, 0.06, chamfer=0), 0xE0642C, at=head + along * side * 0.08, turn=(yaw, 0, 0))


def add_stairs(piece, at):
    """A little staircase up to a door that has no house."""
    x, y, z = at
    for i in range(5):
        tall = 0.05 * (i + 1)
        piece.add(box(0.06, tall, 0.14, chamfer=0), 0xD8CCB4, at=(x - 0.12 + i * 0.06, y + tall / 2, z))
    piece.add(box(0.03, 0.2, 0.14, chamfer=0), RED, at=(x + 0.17, y + 0.33, z))
    piece.add(box(0.012, 0.15, 0.1, chamfer=0), 0x8AF0C0, at=(x + 0.15, y + 0.33, z), glow=1.6)


def add_telephone(piece, at):
    """Its receiver is a fish."""
    x, y, z = at
    piece.add(cylinder(0.14, 0.09, 0.1, 6), RED, at=(x, y + 0.05, z))
    piece.add(cylinder(0.06, 0.06, 0.02, 8, chamfer=0), CREAM, at=(x, y + 0.07, z + 0.11), turn=(0, 1.0, 0))
    piece.add(fish(0.38), 0x74B4C8, at=(x, y + 0.14, z), turn=(0.1, -0.9, 0))


def add_globe(piece, at):
    """A snow globe with a house under water, where a light is still on."""
    x, y, z = at
    piece.add(cylinder(0.14, 0.12, 0.07, 9), DARK_WOOD, at=(x, y + 0.035, z))
    glass = bmesh.new()
    bmesh.ops.create_uvsphere(glass, u_segments=8, v_segments=5, radius=0.15)
    piece.add(glass, 0x4C9CC8, at=(x, y + 0.19, z), glow=0.45)
    piece.add(box(0.055, 0.055, 0.03, chamfer=0), WINDOW, at=(x, y + 0.2, z + 0.14), glow=2.4)


def add_curio_table(piece, x, z):
    """With a cloth over it that has stars along its hem, a tray of bright stones, and a mirror in which
    there is only the sea."""
    width, top = 1.45, 0.78
    add_table(piece, x, z, width, 0.62, top)
    path = ((top + 0.02, z - 0.33), (top + 0.02, z + 0.34), (top - 0.36, z + 0.38))

    def spread(u, v):
        i = min(int(v * 2), 1)
        y, depth = (a + (b - a) * (v * 2 - i) for a, b in zip(path[i], path[i + 1]))
        ripple = 0.03 * math.sin(u * 31) * max(0, v * 2 - 1)
        return (x + (u - 0.5) * (width - 0.2), y, depth + ripple)

    piece.add(sheet(spread, 14, 4, 0.012), 0x6E5AA4, info={"cloth": 0.4})
    for i in range(6):
        at = Vector(spread((i + 0.5) / 6, 0.92)) + Vector((0, 0, 0.015))
        piece.add(box(0.06, 0.06, 0.012, chamfer=0), 0xE8C850, at=at, turn=(0, 0, math.pi / 4))
    top += 0.03
    piece.add(box(0.5, 0.03, 0.36), DARK_WOOD, at=(x - 0.36, top + 0.01, z + 0.04))
    for i, color in enumerate((0x7CF0B0, 0xF090B0, 0xF0D070, 0x80C0FF, 0xC890F0, 0x7CF0B0)):
        at = (x - 0.51 + (i % 3) * 0.15, top + 0.05, z - 0.04 + (i // 3) * 0.16)
        piece.add(ball(0.045), color, at=at, glow=1.2)
    piece.add(cylinder(0.17, 0.17, 0.03, 10), BRASS, at=(x + 0.12, top + 0.015, z - 0.02))
    piece.add(cylinder(0.135, 0.135, 0.02, 10, chamfer=0), 0x40C890, at=(x + 0.12, top + 0.03, z - 0.02), glow=0.9)
    piece.add(box(0.05, 0.03, 0.22), BRASS, at=(x + 0.17, top + 0.01, z + 0.24), turn=(0.2, 0, 0))
    add_duck(piece, (x + 0.47, top, z + 0.05), 0.5)


def build_curio_stall():
    """Half a lifeboat on its end, midnight blue inside, with shelves of things from the rifts."""
    piece = new_piece("curioStall")
    add_lifeboat(piece)
    spots = []
    for y, depth in ((0.82, 0.62), (1.36, 0.42), (1.88, 0.34)):
        t = y / LIFEBOAT
        front = -0.18 - LEAN * t
        piece.add(box(half_width(t) * 2 - 0.2, 0.05, depth), PALE_WOOD, at=(0, y - 0.025, front - depth / 2), vary=0.08)
        spots.append((y, front - 0.14))
    y, z = spots[0]
    add_globe(piece, (-0.72, y, z))
    add_jar(piece, (-0.4, y, z), 0xF090B0)
    add_stairs(piece, (0.0, y, z))
    y, z = spots[1]
    add_clock(piece, (-0.62, y, z))
    add_jar(piece, (-0.24, y, z), 0x7CF0B0, 0.9)
    add_duck(piece, (0.14, y, z + 0.02))
    add_jar(piece, (0.46, y, z), 0xC890F0)
    add_teapot(piece, (0.78, y, z))
    y, z = spots[2]
    piece.add(ring(0.13, 0.034, 9, 4), 0xE8C850, at=(-0.55, y + 0.15, z), turn=(0, math.pi / 2 - 0.3, 0))
    add_jar(piece, (-0.24, y, z - 0.02), 0x70C8F0)
    add_jar(piece, (0.02, y, z), 0xF0B070)
    add_telephone(piece, (0.42, y, z))
    # A small moon on a string, which somebody has mended with a plaster.
    hook = Vector((0, 3.15, -0.42))
    swing = Sway(hook, LAMP_SWAY, 0.5)
    piece.add(line([hook, hook - Vector((0, 0.4, 0))], 0.008, 3), BRASS, sway=swing)
    moon = hook - Vector((0, 0.55, 0))
    piece.add(ball(0.17), 0xE8F0FF, at=moon, glow=1.4, sway=swing)
    for turn in (0.5, -0.9):
        piece.add(box(0.16, 0.04, 0.02, chamfer=0), 0xD8A080, at=moon + Vector((0.03, 0.09, 0.14)), turn=(0.2, -0.6, turn), sway=swing)
    # The dealer stands on the other side, where people come from.
    add_curio_table(piece, 0.5, 0.72)
    piece.mark("light", (0, 1.8, 0))
    piece.mark("person", (-0.85, 0, 0.55))
    return piece


PIECES = [
    build_workshop,
    build_curio_stall,
]
