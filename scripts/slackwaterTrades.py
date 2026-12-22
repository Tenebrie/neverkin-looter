"""The trades of Slackwater Row: the workshop, the tailor's barge, the market stalls and the curio
stall. Built with the shapes of `slackwaterKit.py`, by `npm run models:slackwater`.

The game's camera looks down steeply from the south, so roofs and awnings stay over the northern part
of a piece. What it sells or mends lies in the south, and between them is a free place for the person
who works there, marked with `person`.
"""

import math

import bmesh
from mathutils import Matrix, Vector

import slackwaterKit as kit
from slackwaterKit import (
    CLOTH_SWAY,
    IRON,
    LAMP_SWAY,
    ROPE,
    Piece,
    Sway,
    ball,
    bilinear,
    build_shirt,
    build_trousers,
    cloth,
    folds,
    line,
    mix,
    ramp,
    rgb,
    ring,
    sag,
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
PLUM = 0x7E4470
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
            at=(x, 1.4, -1.72),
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


# The tailor's barge.


CABIN = (-3.3, 2.55)
ROOF = 1.0


def half_beam(x):
    if x < -3.2:
        return 1.08 * math.sqrt(max(0.0, 1 - ((-3.2 - x) / 1.8) ** 2.2)) + 0.02
    if x > 4.2:
        return 1.08 - 0.42 * ((x - 4.2) / 0.8) ** 2
    return 1.08


def add_narrowboat(piece):
    hull = 0x6A4A66
    for side in (-1, 1):

        def wall(u, v, side=side):
            x = -5 + 10 * (u if side > 0 else 1 - u)
            sheer = 0.28 * ramp(-3.6, -5, x)
            return (x, 0.14 + sheer - (0.8 + sheer) * v, side * half_beam(x) * (1 - 0.1 * v))

        for top, bottom, color in ((0, 1, CREAM), (1, 3, hull), (3, 4, OXIDE)):
            info = {"rust": 0.25 if top else 0}
            piece.add(sheet(wall, 14, 4, 0.06, top=top, bottom=bottom, rim=False), color, vary=0.02, info=info)
        tube(piece, [wall(i / 14, 0) for i in range(15)], 0.05, PALE_WOOD, sides=4)
    piece.add(box(0.07, 0.74, 1.3), hull, at=(4.97, -0.23, 0))
    piece.add(box(0.09, 0.09, 1.34), PALE_WOOD, at=(4.98, 0.14, 0))
    # Boards along both open ends, level with the decks of the town.
    for start, end in ((-4.7, CABIN[0]), (CABIN[1], 4.94)):
        count = round((end - start) / 0.3)
        width = (end - start) / count
        for i in range(count):
            x = start + i * width
            wide = (half_beam(x) + half_beam(x + width)) - 0.1
            wood = piece.random.choice((0xB09A7C, 0xA48E72, 0xB8A488))
            piece.add(box(width - 0.012, 0.06, wide, chamfer=0.01), wood, at=(x + width / 2, -0.03, 0))


def add_button_window(piece, x):
    """A porthole with a cross in it, like a button with four holes."""
    y, z = 0.55, 0.875
    flat = (0, math.pi / 2, 0)
    piece.add(cylinder(0.2, 0.2, 0.05, 10, chamfer=0), CREAM, at=(x, y, z), turn=flat)
    piece.add(ring(0.2, 0.035, 10, 3), BRASS, at=(x, y, z + 0.02), turn=flat)
    for dx in (-0.065, 0.065):
        for dy in (-0.065, 0.065):
            hole = box(0.075, 0.075, 0.02, chamfer=0)
            piece.add(hole, WINDOW, at=(x + dx, y + dy, z + 0.03), glow=1.8)


def add_cabin(piece):
    left, right = CABIN
    middle, length = (left + right) / 2, right - left
    piece.add(box(length, 0.84, 1.7), TEAL, at=(middle, 0.5, 0), vary=0, info={"rust": 0.1})
    # Panels in plum with a cream line around them, as canal boats have. Only on the south side, as the
    # camera never sees the other.
    for i in range(3):
        x = left + length * (i + 0.5) / 3
        piece.add(box(length / 3 - 0.24, 0.56, 0.02, chamfer=0), CREAM, at=(x, 0.55, 0.852))
        piece.add(box(length / 3 - 0.3, 0.5, 0.03, chamfer=0), PLUM, at=(x, 0.55, 0.855))
        if i != 1:
            for dx in (-0.45, 0.45):
                add_button_window(piece, x + dx)
    for i in (-1, 0, 1):
        y = ROOF - 0.05 + (0.02 if i == 0 else 0)
        piece.add(box(length + 0.2, 0.08, 0.61), 0xB5A894, at=(middle, y, i * 0.6), turn=(0, i * 0.05, 0), vary=0.03)
    # A rail along each edge of the roof, with a gap where the gown lies over it.
    for start, end, z in ((left, right, -0.82), (left, -1.3, 0.82), (1.2, right, 0.82)):
        tube(piece, [(start, ROOF + 0.07, z), (end, ROOF + 0.07, z)], 0.025, BRASS, sides=5)
    for z in (-0.96, 0.96):
        piece.add(box(length + 0.1, 0.05, 0.24), 0xA08868, at=(middle, 0.09, z))
    piece.add(box(0.05, 0.78, 0.62), PLUM, at=(right + 0.02, 0.48, 0))
    piece.add(box(0.04, 0.3, 0.4), WINDOW, at=(right + 0.035, 0.62, 0), glow=1.3)
    piece.add(box(0.06, 0.32, 0.04, chamfer=0), PLUM, at=(right + 0.04, 0.62, 0))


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


def build_skirt(seed, color, trim):
    swirl = folds(seed, 0.08, billow=0.05)
    shape = bilinear((-0.15, 0), (0.15, 0), (-0.36, -0.7), (0.36, -0.7))
    bands = [(0, 1, trim), (1, 5, color), (5, 6, trim)]
    return [(shape, 8, 6, swirl, color, {"bands": bands})], (-0.13, 0.13), swirl


def add_clothes(piece):
    """Work clothes on a line above the roof, blown towards the south, so that they show from above."""
    left, right, z, top = CABIN[0] + 0.15, CABIN[1] - 0.1, -0.5, 1.94
    for x in (left, right):
        piece.add(cylinder(0.04, 0.035, top - ROOF + 0.02, 6), PALE_WOOD, at=(x, (top + ROOF) / 2, z))
    swing = Sway((0, top, z), CLOTH_SWAY * 0.6, 0.55, along_x=True)

    def height(x):
        t = (x - left) / (right - left)
        return top - 0.05 * 4 * t * (1 - t)

    def blown(bend):
        return lambda u, v, x, y: bend(u, v, x, y) + 0.6 * max(0, -y) ** 1.3

    points = [left + (right - left) * i / 12 for i in range(13)]
    piece.add(line([(x, height(x), z) for x in points], 0.01, 3), 0xD0C0A0, sway=swing)
    for x, (panels, pegs, _) in (
        (1.95, recolour(build_shirt(11), (TEAL, 0x8FC0B4, 0x2F6E70))),
        (1.32, recolour(build_trousers(12), (0x5E5880, 0x7A7498))),
        (0.85, recolour(build_shirt(16), (PLUM, 0xC8A0C0, 0x6A3860))),
        (-1.55, recolour(build_shirt(13), (0xA8688E, 0xD8B0C0, 0x8E4E78))),
        (-2.2, build_skirt(14, TEAL, 0xC8B070)),
        (-2.8, recolour(build_shirt(15), (0xC0B49A, 0xD8CDB4, 0xA89C84))),
    ):
        for shape, columns, rows, bend, color, extra in panels:
            for start, end, band in extra.get("bands") or [(0, rows, color)]:
                sewn = cloth(shape, columns, rows, blown(bend), start, end, extra.get("lift", 0.0))
                # Nobody sees their backs, which are the second half of the faces.
                bmesh.ops.delete(sewn, geom=list(sewn.faces)[len(sewn.faces) // 2 :], context="FACES")
                piece.add(
                    sewn,
                    band,
                    at=(x, height(x) - 0.005, z + 0.014),
                    vary=0.03,
                    sway=swing,
                    info={"cloth": 0.5},
                )
        for peg in pegs:
            piece.add(box(0.02, 0.08, 0.05, chamfer=0), PALE_WOOD, at=(x + peg, height(x), z), sway=swing)


# The gown from its shoulders to its hem: y, z, half its width, and how deep its folds are.
GOWN = (
    (1.80, -0.42, 0.13, 0.0),
    (1.66, -0.38, 0.17, 0.0),
    (1.50, -0.36, 0.115, 0.01),
    (1.38, -0.28, 0.24, 0.03),
    (1.24, -0.10, 0.44, 0.05),
    (1.16, 0.18, 0.62, 0.06),
    (1.14, 0.52, 0.80, 0.06),
    (1.10, 0.88, 0.95, 0.05),
    (0.86, 1.05, 1.06, 0.05),
    (0.56, 1.12, 1.14, 0.06),
    (0.30, 1.20, 1.22, 0.08),
)
# Plum at the top, with a sash, turning teal towards the hem.
GOWN_COLORS = (0x8A4A86, 0x8A4A86, 0xC8B070, 0x8A4A86, 0x864C8A, 0x7C58A0, 0x7068B0, 0x5C84B8, 0x50A4BC, 0x64CCC0)


def add_gown(piece, x):
    """The gown that nobody has ordered: from a hanger on the line, over the roof, and down the side of
    the cabin."""
    rows = len(GOWN) - 1

    def point(u, v):
        i = min(int(v * rows), rows - 1)
        y, z, half, deep = (a + (b - a) * (v * rows - i) for a, b in zip(GOWN[i], GOWN[i + 1]))
        across = 2 * u - 1
        wave = math.cos(math.tau * 4.5 * u + 0.8 * v) * deep
        # Folds rise from the roof, and stand out from the cabin's side.
        lying = ramp(0.8, 1.1, y) * ramp(1.45, 1.2, y)
        # It sweeps to the east, as if it had just stopped turning.
        sweep = 0.45 * v**2.2
        return (x + across * half + sweep, y + wave * lying, z + wave * (1 - lying))

    for row in range(rows):
        shape = sheet(point, 16, rows, 0.012, top=row, bottom=row + 1, back=False)
        piece.add(shape, GOWN_COLORS[row], vary=0, info={"cloth": 0.4})
    # Beads that catch the light, more of them towards the hem.
    for i in range(26):
        u, v = 0.06 + 0.88 * ((i * 0.618) % 1), 0.36 + 0.6 * math.sqrt((i + 0.5) / 26)
        at = Vector(point(u, v)) + Vector((0, 0.02, 0.02))
        piece.add(box(0.028, 0.028, 0.028, chamfer=0), 0xE8F4FF, at=at, turn=(0.7, 0.6, 0), glow=1.1)
    piece.add(line([(x - 0.17, 1.8, -0.43), (x, 1.88, -0.45), (x + 0.17, 1.8, -0.43)], 0.018, 4), PALE_WOOD)
    piece.add(line([(x, 1.88, -0.45), (x, 1.93, -0.5)], 0.01, 3), STEEL)


def add_cat(piece, at):
    """Asleep, curled up around its tail."""
    x, y, z = at
    white, ginger = 0xE8DECB, 0xCC8444
    body = [(-0.25, 0.0, 0.06, 0.1), (-0.17, 0.02, 0.12, 0.19), (0.02, 0.03, 0.15, 0.23), (0.2, 0.02, 0.12, 0.19), (0.27, 0.0, 0.06, 0.1)]
    piece.add(loft(body, 9), white, at=(x, y + 0.11, z))
    patch = [(-0.22, 0.02, 0.1, 0.165), (-0.12, 0.04, 0.146, 0.216), (0.0, 0.04, 0.156, 0.236)]
    piece.add(loft(patch, 9, -2, 2), ginger, at=(x, y + 0.112, z))
    head = Vector((x + 0.2, y + 0.16, z + 0.16))
    piece.add(ball(0.13), white, at=head)
    for dx in (-0.075, 0.075):
        piece.add(cylinder(0.05, 0.0, 0.11, 4), ginger, at=head + Vector((dx, 0.13, -0.02)))
        piece.add(box(0.045, 0.012, 0.012), 0x4A3A34, at=head + Vector((dx * 0.7, 0.045, 0.115)))
    tail = [(x - 0.26, y + 0.07, z + 0.02), (x - 0.26, y + 0.06, z + 0.22), (x - 0.08, y + 0.06, z + 0.3), (x + 0.06, y + 0.06, z + 0.3)]
    piece.add(line(tail, 0.042, 5), ginger)


def add_bolt(piece, at, color, length=0.8, radius=0.1, yaw=0.0):
    """A bolt of cloth, lying north to south unless turned."""
    lying = (yaw, math.pi / 2, 0)
    piece.add(cylinder(radius, radius, length, 9, chamfer=0), color, at=at, turn=lying, info={"cloth": 0.6})
    for end in (-1, 1):
        away = Vector((math.sin(yaw), 0, math.cos(yaw))) * end * (length / 2 + 0.02)
        piece.add(cylinder(0.035, 0.035, 0.06, 6, chamfer=0), PALE_WOOD, at=Vector(at) + away, turn=lying)


# A dress form, from its hips to its neck: y, half its width and half its depth.
FORM = ((0.78, 0.2, 0.17), (0.95, 0.21, 0.16), (1.12, 0.145, 0.115), (1.32, 0.2, 0.15), (1.46, 0.19, 0.11), (1.53, 0.07, 0.06), (1.6, 0.06, 0.055))


def add_dress_form(piece, x, z):
    """In half a coat."""
    piece.add(cylinder(0.24, 0.05, 0.06, 7), DARK_WOOD, at=(x, 0.03, z))
    piece.add(cylinder(0.03, 0.03, 0.8, 6), DARK_WOOD, at=(x, 0.42, z))

    def around(grow, high):
        def point(u, v):
            t = (1 - v) * high * 6
            i = min(int(t), 5)
            y, wide, deep = (a + (b - a) * (t - i) for a, b in zip(FORM[i], FORM[i + 1]))
            a = math.tau * (u + 0.5)
            return (x + math.sin(a) * (wide + grow), y, z + math.cos(a) * (deep + grow))

        return point

    piece.add(sheet(around(0, 1), 8, 6, 0.01, rim=False), 0xCDB99A, vary=0)
    piece.add(sheet(around(0.025, 0.8), 8, 5, 0.01, 0, 4, rim=False), PLUM, info={"cloth": 0.5})
    piece.add(sheet(around(0.022, 0.8), 8, 5, 0.01, 4, 6, rim=False), 0xC8B070, info={"cloth": 0.5})
    piece.add(ball(0.045), BRASS, at=(x, 1.64, z))
    # The measuring tape around its neck.
    tape = [(0.09, 1.1, 0.17), (0.1, 1.4, 0.19), (0.07, 1.54, 0.05), (-0.07, 1.54, 0.05), (-0.1, 1.4, 0.19), (-0.12, 1.2, 0.18)]
    piece.add(line([(x + dx, y, z + dz) for dx, y, dz in tape], 0.014, 3), 0xE0C860)


def add_paper_lantern(piece, hook, radius=0.25):
    x, y, z = hook
    swing = Sway(hook, LAMP_SWAY, 0.8)
    middle = y - radius - 0.1
    piece.add(line([(x, y, z), (x, middle + radius * 0.8, z)], 0.008, 3), IRON, sway=swing)
    levels = [(-0.85, 0.42), (-0.55, 0.84), (0, 1.0), (0.55, 0.84), (0.85, 0.42)]
    for (low, a), (high, b) in zip(levels, levels[1:]):
        shape = cylinder(a * radius, b * radius, (high - low) * radius, 10, chamfer=0)
        piece.add(shape, 0xFFB890, at=(x, middle + (low + high) / 2 * radius, z), glow=1.5, sway=swing)
    for level, wide in levels[1:4]:
        piece.add(ring(wide * radius, 0.009, 9, 3), 0x9A5A5A, at=(x, middle + level * radius, z), sway=swing)
    for level in (-0.88, 0.88):
        cap = cylinder(0.1, 0.1, 0.03, 8, chamfer=0)
        piece.add(cap, 0x5A3040, at=(x, middle + level * radius, z), sway=swing)
    piece.add(line([(x, middle - radius * 0.9, z), (x, middle - radius * 0.9 - 0.18, z)], 0.02, 4), PLUM, sway=swing)


def build_tailor_barge():
    """A narrowboat lying east to west, its roof full of clothes, its east deck free."""
    piece = new_piece("tailorBarge", ground=-0.6)
    add_narrowboat(piece)
    add_cabin(piece)
    add_clothes(piece)
    add_gown(piece, -0.3)
    # Bolts of cloth, with the cat on them.
    for i, color in enumerate((0xC8A050, PLUM, 0x9A5488, TEAL)):
        add_bolt(piece, (-3.0 + i * 0.27, ROOF + 0.13, 0.42), color, 0.68, 0.128)
    add_cat(piece, (-2.6, ROOF + 0.24, 0.4))
    add_bolt(piece, (1.95, ROOF + 0.12, 0.55), 0xB8607C, 0.66, 0.115, 1.2)
    # Folded cloth, and the shears it is cut with.
    for x, z, colors in ((-1.75, 0.5, (TEAL, 0xD0C4AC, 0x9A5488)), (-1.7, 0.08, (PLUM, 0x8FC0B4)), (1.3, 0.5, (0x8FC0B4, PLUM, 0xC8A050, TEAL)), (0.95, 0.3, (0xA85A6A, 0x5E5880))):
        for i, color in enumerate(colors):
            piece.add(box(0.36, 0.055, 0.3, chamfer=0.012), color, at=(x, ROOF + 0.045 + i * 0.058, z), turn=(piece.jitter(0.15), 0, 0))
    for side in (-1, 1):
        at, turn = (2.1, ROOF + 0.05, 0.05), (0.9 + side * 0.16, -math.pi / 2, 0)
        for shape, color, spot in (
            (slab([(-0.035, 0), (0.035, 0), (0, 0.36)], 0.02), 0xC8CED0, (0, 0, 0.012 * side)),
            (ring(0.07, 0.02, 7, 4), RED, (side * 0.06, -0.1, 0)),
        ):
            if color == RED:
                bmesh.ops.rotate(shape, verts=shape.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"))
            bmesh.ops.translate(shape, verts=shape.verts, vec=spot)
            piece.add(shape, color, at=at, turn=turn)
    add_dress_form(piece, -3.95, 0.05)
    # A reel for cable, wound with yarn.
    for y in (0.03, 0.4):
        piece.add(cylinder(0.25, 0.25, 0.05, 9), PALE_WOOD, at=(-3.6, y, -0.55))
    piece.add(cylinder(0.19, 0.19, 0.33, 9), 0xC8A050, at=(-3.6, 0.21, -0.55))
    tube(piece, [(2.5, ROOF, -0.78), (2.52, 1.75, -0.78), (2.7, 1.95, -0.78), (2.95, 1.93, -0.78)], 0.025, DARK_WOOD)
    add_paper_lantern(piece, (2.95, 1.93, -0.78))
    piece.mark("light", (0, 1.9, 0))
    piece.mark("person", (3.9, 0, 0))
    return piece


# The market. From north to south: the awning, its keeper in the open, and the counter.


KEEPER = -0.4
AWNING = (-1.3, -0.5)


def add_awning(piece, color, back, front, width=2.7, stripes=9, sagging=0.05, curve=0.0):
    """A striped awning from the height `back` to the height `front`, with a scalloped edge."""

    def point(u, v):
        sunk = sagging * math.sin(math.pi * u) * v
        y = back + (front - back) * v + curve * math.sin(math.pi * v) - sunk
        return ((u - 0.5) * width, y, AWNING[0] + (AWNING[1] - AWNING[0]) * v)

    half = width / stripes / 2
    scallop = [(-half, 0.02), (-half, -0.13), (-half * 0.5, -0.2), (half * 0.5, -0.2), (half, -0.13), (half, 0.02)]
    for i in range(stripes):
        shade = CREAM if i % 2 else color
        piece.add(sheet(point, stripes, 4, 0.02, i, i + 1), shade, info={"cloth": 0.6}, vary=0.04)
        x, y, z = point((i + 0.5) / stripes, 1)
        flutter = Sway((x, y, z), 0.05, 0.6)
        piece.add(slab(scallop, 0.015), shade, at=(x, y, z + 0.005), info={"cloth": 0.4}, sway=flutter)
    return point


def add_frame(piece, back, front, color=DARK_WOOD, width=2.5):
    for side in (-1, 1):
        x = side * width / 2
        beam(piece, (x, 0, AWNING[0]), (x, back, AWNING[0]), 0.08, color)
        beam(piece, (x, 0, AWNING[1] - 0.05), (x, front - 0.03, AWNING[1] - 0.05), 0.08, color)
        beam(piece, (x, back - 0.05, AWNING[0]), (x, front - 0.05, AWNING[1]), 0.06, color)
    piece.add(box(width, 0.06, 0.06), color, at=(0, back - 0.05, AWNING[0]))


COUNTER = 0.85
COUNTER_Z = 0.52


def add_counter(piece, color, front_color, width=2.5, depth=0.76):
    for i in range(3):
        at = (0, COUNTER - 0.03, COUNTER_Z + (i - 1) * depth / 3)
        piece.add(box(width + piece.jitter(0.05), 0.06, depth / 3 - 0.008), color, at=at, vary=0.08)
    count = 8
    tall = COUNTER - 0.1
    for i in range(count):
        at = ((i + 0.5 - count / 2) * width / count, tall / 2 + 0.03, COUNTER_Z + depth / 2 - 0.05)
        piece.add(box(width / count - 0.012, tall, 0.05), front_color, at=at, vary=0.14)
    for side in (-1, 1):
        at = (side * (width / 2 - 0.03), tall / 2 + 0.03, COUNTER_Z)
        piece.add(box(0.05, tall, depth - 0.1), front_color, at=at, vary=0.1)


def add_gull(piece, at, yaw=0.0):
    x, y, z = at
    white, grey, orange = 0xD8D8D2, 0x8E98A0, 0xD89030
    facing = Vector((math.cos(yaw), 0, -math.sin(yaw)))
    body = [(-0.2, 0.02, 0.02, 0.03), (-0.1, 0.0, 0.07, 0.08), (0.05, 0.0, 0.09, 0.095), (0.15, 0.04, 0.05, 0.05)]
    wings = [(-0.27, 0.05, 0.012, 0.03), (-0.1, 0.045, 0.05, 0.095), (0.06, 0.04, 0.06, 0.1)]
    piece.add(loft(body, 7), white, at=(x, y + 0.18, z), turn=(yaw, 0, 0))
    piece.add(loft(wings, 7), grey, at=(x, y + 0.185, z), turn=(yaw, 0, 0))
    head = Vector((x, y + 0.31, z)) + facing * 0.16
    piece.add(ball(0.065), white, at=head)
    piece.add(cylinder(0.024, 0.0, 0.1, 4, chamfer=0), orange, at=head + facing * 0.1, turn=(yaw, 0, -math.pi / 2))
    for dz in (-0.03, 0.03):
        piece.add(line([(x, y + 0.12, z + dz), (x, y, z + dz)], 0.008, 3), orange)


def fish(length):
    """Flat, facing +z, its head to the west."""
    outline = [(-0.5, 0.0), (-0.25, 0.15), (0.15, 0.12), (0.32, 0.03), (0.5, 0.15), (0.46, -0.14), (0.32, -0.03), (0.1, -0.13), (-0.25, -0.13)]
    return slab([(x * length, y * length) for x, y in outline], 0.03)


def add_pot(piece, x, z):
    """Soup, on a drum with a fire in it."""
    piece.add(cylinder(0.33, 0.33, 0.2, 10), 0x6A6460, at=(x, COUNTER + 0.1, z))
    for i in range(5):
        a = -0.9 + i * 0.45
        hole = box(0.08, 0.09, 0.03, chamfer=0)
        at = (x + math.sin(a) * 0.325, COUNTER + 0.1, z + math.cos(a) * 0.325)
        piece.add(hole, 0xFF7A30, at=at, turn=(a, 0, 0), glow=2)
    rim = COUNTER + 0.58
    piece.add(cylinder(0.34, 0.41, 0.38, 12), 0x9AA6A8, at=(x, rim - 0.19, z))
    piece.add(ring(0.4, 0.03, 12, 4), 0xB8C2C2, at=(x, rim, z))
    piece.add(cylinder(0.375, 0.375, 0.03, 12, chamfer=0), 0xD88438, at=(x, rim - 0.005, z))
    for i, color in enumerate((0xE8D8A0, 0x7FA050, 0xC8503C, 0xE8D8A0, 0x7FA050, 0xE0A050, 0xC8503C)):
        a, away = i * 2.4, 0.08 + 0.035 * i
        at = (x + math.cos(a) * away, rim + 0.015, z + math.sin(a) * away)
        piece.add(box(0.08, 0.03, 0.07, chamfer=0), color, at=at, turn=(a, 0, 0))
    for side in (-1, 1):
        piece.add(ring(0.07, 0.018, 6, 4), IRON, at=(x + 0.44 * side, rim - 0.1, z), turn=(0, math.pi / 2, 0))
    tube(piece, [(x + 0.1, rim - 0.03, z + 0.05), (x + 0.4, rim + 0.34, z + 0.2)], 0.018, PALE_WOOD, sides=4)
    # Steam, in soft curls.
    for dx, dz, lean, size in ((-0.12, -0.05, 0.6, 1.0), (0.14, 0.05, -0.4, 0.8), (0.02, -0.14, 0.2, 1.15)):

        def curl(u, v, dx=dx, dz=dz, lean=lean, size=size):
            wide = 0.13 * size * math.sin(math.pi * (0.08 + 0.87 * v)) * (u - 0.5)
            middle = x + dx + 0.09 * math.sin(v * 5 + lean * 4)
            return (middle + wide, rim + 0.85 * size * (1 - v), z + dz + 0.05 * math.sin(v * 6) + wide * 0.4)

        steam = Sway((x + dx, rim, z + dz), 0.1, 0.9)
        piece.add(sheet(curl, 1, 7, 0.01), 0xD8D4C8, glow=0.28, sway=steam)


def add_drying_things(piece, y, z):
    """Fish, peppers and garlic on a string along the edge of the awning, above the keeper."""
    string = sag((-1.22, y, z), (1.22, y, z), 0.07, 12)
    piece.add(line(string, 0.012, 3), ROPE)
    for i, (x, high, _) in enumerate(string[1:-1]):
        swing = Sway((x, high, z), 0.08, 0.7)
        if i % 3 == 0:
            piece.add(fish(0.44), 0xD0A870, at=(x, high - 0.22, z), turn=(0, 0, math.pi / 2), sway=swing)
        elif i % 3 == 1:
            for j in range(6):
                at = (x + (j % 2 - 0.5) * 0.09, high - 0.08 - j * 0.055, z + (j % 3 - 1) * 0.02)
                pepper = cylinder(0.0, 0.036, 0.15, 4)
                piece.add(pepper, 0xD04030, at=at, sway=swing, turn=(0, 0, (j % 2 - 0.5) * 0.9))
        else:
            for j in range(4):
                at = (x + (j % 2 - 0.5) * 0.07, high - 0.08 - j * 0.085, z)
                piece.add(ball(0.06), 0xE4DCC8, at=at, sway=swing)


def build_market_stall_food():
    """Soup from a big pot, things that dry on a string, and a gull with an eye on them."""
    piece = new_piece("marketStallFood")
    red = 0xC05A48
    add_frame(piece, 2.75, 2.45)
    awning = add_awning(piece, red, 2.75, 2.45)
    add_counter(piece, PALE_WOOD, 0xC07C5C)
    add_pot(piece, 0.72, COUNTER_Z)
    add_drying_things(piece, 2.36, AWNING[1] + 0.06)
    # Bowls, a board with a fish and a knife, and one bowl put aside for somebody, with a lid on.
    for i, color in enumerate((0x6E98A8, CREAM, 0xC87858, CREAM)):
        at = (0.06 + piece.jitter(0.01), COUNTER + 0.03 + i * 0.045, COUNTER_Z + 0.16)
        piece.add(cylinder(0.07, 0.13, 0.06, 9, chamfer=0.008), color, at=at)
    piece.add(box(0.66, 0.04, 0.38), 0xC4AC80, at=(-0.55, COUNTER + 0.02, COUNTER_Z + 0.08), turn=(0.1, 0, 0))
    piece.add(fish(0.54), 0x7FA8C0, at=(-0.57, COUNTER + 0.06, COUNTER_Z + 0.04), turn=(0.15, -math.pi / 2, 0))
    piece.add(box(0.2, 0.012, 0.05, chamfer=0), 0xC8CED0, at=(-0.42, COUNTER + 0.05, COUNTER_Z + 0.21), turn=(0.4, 0, 0))
    piece.add(box(0.12, 0.03, 0.035, chamfer=0), DARK_WOOD, at=(-0.57, COUNTER + 0.055, COUNTER_Z + 0.275), turn=(0.4, 0, 0))
    piece.add(cylinder(0.08, 0.13, 0.08, 9), 0x5078A8, at=(0.1, COUNTER + 0.04, COUNTER_Z - 0.2))
    piece.add(cylinder(0.14, 0.03, 0.05, 9), 0x5078A8, at=(0.1, COUNTER + 0.105, COUNTER_Z - 0.2))
    add_gull(piece, awning(0.72, 0.6), -2.4)
    add_bulb(piece, (1.08, 2.42, -0.42))
    piece.mark("light", (0, 2.0, 0))
    piece.mark("person", (-0.3, 0, KEEPER))
    return piece


def add_coil(piece, at, radius, turns, color, turn=(0, 0, 0), thick=0.028, sway=None):
    for i in range(turns):
        shape = ring(radius, thick, 9, 3)
        bmesh.ops.translate(shape, verts=shape.verts, vec=(0, (i + 0.5) * thick * 1.9, 0))
        piece.add(shape, color, at=at, turn=turn, vary=0.08, sway=sway)


def add_circuit_board(piece, at, turn, width=0.36, depth=0.24):
    parts = ((-0.07, 0.03, 0.12, 0.09, 0x2A2E34), (0.1, -0.05, 0.07, 0.07, 0xD8A840), (0.08, 0.06, 0.11, 0.03, 0xD8D0BC), (-0.1, -0.07, 0.05, 0.05, 0xC8503C))
    piece.add(box(width, 0.015, depth, chamfer=0), 0x3E9A5E, at=at, turn=turn)
    for dx, dz, wide, deep, color in parts:
        shape = box(wide, 0.03, deep, chamfer=0)
        bmesh.ops.translate(shape, verts=shape.verts, vec=(dx, 0.022, dz))
        piece.add(shape, color, at=at, turn=turn)


def add_screen(piece, at, turn):
    """A screen from before the water, which still smiles."""

    def put(shape, color, spot=(0, 0, 0), glow=0.0):
        bmesh.ops.translate(shape, verts=shape.verts, vec=spot)
        piece.add(shape, color, at=at, turn=turn, glow=glow)

    put(box(0.66, 0.54, 0.42), 0xC4B898)
    put(box(0.54, 0.4, 0.02, chamfer=0), 0x2F9C90, (-0.02, 0.02, 0.21), 0.7)
    for dx in (-0.12, 0.08):
        put(box(0.05, 0.11, 0.02, chamfer=0), 0xF0FFE8, (dx, 0.09, 0.225), 2.4)
    smile = [(-0.16, -0.03, 0.225), (-0.09, -0.1, 0.225), (0.05, -0.1, 0.225), (0.12, -0.03, 0.225)]
    put(line(smile, 0.022, 4), 0xF0FFE8, glow=2.4)
    for side in (-1, 1):
        put(line([(0, 0.27, -0.05), (side * 0.24, 0.6, -0.12)], 0.014, 3), STEEL)
        put(ball(0.035), 0xC8503C, (side * 0.24, 0.6, -0.12))


def build_market_stall_parts():
    """Copper, coils and circuit boards from the drowned cities, and a screen that still smiles."""
    piece = new_piece("marketStallParts")
    add_frame(piece, 2.5, 2.42, STEEL)
    add_awning(piece, 0x5078A8, 2.5, 2.42, curve=0.32, sagging=0.0)
    add_counter(piece, 0xA0ACB2, 0x8CA4B4)
    # A tray of boards, tipped towards the customer.
    tilt = 0.35
    x, y, z = -0.72, COUNTER + 0.14, COUNTER_Z
    for shape, at in (
        (box(1.0, 0.04, 0.68), (0, 0, 0)),
        (box(0.04, 0.12, 0.68), (-0.5, 0.05, 0)),
        (box(0.04, 0.12, 0.68), (0.5, 0.05, 0)),
        (box(1.0, 0.12, 0.04), (0, 0.05, 0.34)),
    ):
        bmesh.ops.translate(shape, verts=shape.verts, vec=at)
        piece.add(shape, PALE_WOOD, at=(x, y, z), turn=(0, tilt, 0))
    for i in range(4):
        dx, dz = (i % 2 - 0.5) * 0.45, (i // 2 - 0.5) * 0.3
        at = (x + dx, y + 0.045 - dz * math.sin(tilt), z + dz * math.cos(tilt))
        add_circuit_board(piece, at, (piece.jitter(0.15), tilt, 0))
    add_coil(piece, (0.1, COUNTER, COUNTER_Z + 0.14), 0.18, 4, COPPER)
    add_coil(piece, (0.1, COUNTER, COUNTER_Z - 0.22), 0.11, 5, 0xD08A54)
    add_coil(piece, (0.42, COUNTER, COUNTER_Z + 0.24), 0.1, 3, 0xD08A54)
    add_screen(piece, (0.86, COUNTER + 0.27, COUNTER_Z - 0.05), (-0.18, -0.2, 0))
    # Pipes in a bucket, and a reel of cable.
    piece.add(cylinder(0.13, 0.17, 0.42, 8), 0x7E98A0, at=(1.05, 0.21, 1.12))
    for i in range(5):
        a = i * 1.26
        foot = (1.05 + math.cos(a) * 0.04, 0.1, 1.12 + math.sin(a) * 0.04)
        tip = (1.05 + math.cos(a) * 0.17, 0.75 + 0.09 * (i % 3), 1.12 + math.sin(a) * 0.14)
        tube(piece, [foot, tip], 0.026, COPPER, sides=5)
    for dz in (-0.12, 0.12):
        piece.add(cylinder(0.27, 0.27, 0.05, 10), PALE_WOOD, at=(-0.95, 0.28, 1.14 + dz), turn=(0, math.pi / 2, 0))
    piece.add(cylinder(0.18, 0.18, 0.2, 10, chamfer=0), 0xC8503C, at=(-0.95, 0.28, 1.14), turn=(0, math.pi / 2, 0))
    # Hanging beside the keeper: a coil, a fan and a gear.
    for x, kind in ((-1.05, "fan"), (-0.65, "coil"), (0.62, "gear"), (1.0, "coil")):
        hook = Vector((x, 2.25, -0.44))
        swing = Sway(hook, LAMP_SWAY, 0.8)
        piece.add(line([hook, hook - Vector((0, 0.3, 0))], 0.008, 3), IRON, sway=swing)
        middle = hook - Vector((0, 0.46, 0))
        if kind == "coil":
            add_coil(piece, middle, 0.15, 3, COPPER, (0, math.pi / 2, 0), 0.024, swing)
        elif kind == "gear":
            piece.add(gear(0.17), BRASS, at=middle, sway=swing)
        else:
            piece.add(ring(0.18, 0.02, 10, 4), 0x9AA6AC, at=middle, turn=(0, math.pi / 2, 0), sway=swing)
            for i in range(4):
                blade = slab([(0.02, -0.02), (0.15, -0.06), (0.16, 0.03), (0.02, 0.03)], 0.012)
                piece.add(blade, 0xD8D0BC, at=middle, turn=(0, 0, i * math.pi / 2 + 0.4), sway=swing)
    add_bulb(piece, (0.35, 2.4, -0.5), color=0xFFE6B8)
    piece.mark("light", (0, 2.0, 0))
    piece.mark("person", (0, 0, KEEPER))
    return piece


GREENS = (0x6FA04A, 0x86B04E, 0x5A9050)


def add_plant(piece, at, kind):
    x, y, z = at
    rng = piece.random
    if kind == "lettuce":
        for layer, (count, length, color) in enumerate(((6, 0.25, 0x5E9A48), (4, 0.18, 0x8CBC54), (3, 0.11, 0xB4D070))):
            for i in range(count):
                shape = leaf(length, 0.2, 0.28 - 0.1 * layer)
                turn = (math.tau * i / count + layer * 0.5, 0, 0)
                piece.add(shape, color, at=(x, y + layer * 0.035, z), turn=turn, vary=0.1)
    elif kind == "chard":
        for i in range(6):
            a = math.tau * i / 6 + rng.random()
            tip = Vector((x + math.sin(a) * 0.09, y + 0.18, z + math.cos(a) * 0.09))
            piece.add(line([(x, y, z), tip], 0.014, 3), 0xD84870)
            piece.add(leaf(0.26, 0.17, 0.25), rng.choice(GREENS), at=tip, turn=(a, -0.3, 0))
    elif kind == "tomato":
        piece.add(line([(x, y, z), (x + 0.02, y + 0.62, z)], 0.015, 3), PALE_WOOD)
        for i in range(9):
            piece.add(leaf(0.25, 0.17, 0.6), rng.choice(GREENS), at=(x, y + 0.08 + 0.06 * i, z), turn=(i * 2.4, 0, 0))
        for i in range(5):
            a = i * 0.9 - 1.7
            at = (x + math.sin(a) * 0.16, y + 0.12 + 0.1 * i, z + math.cos(a) * 0.16)
            piece.add(ball(0.055), 0xD8A040 if i == 3 else 0xDC4A34, at=at)
    else:
        for i in range(7):
            shape = leaf(0.28, 0.08, -0.4 + 0.1 * (i % 4))
            piece.add(shape, rng.choice(GREENS), at=(x, y, z), turn=(i * 2.4, 0, 0))


def add_jerrycan(piece, at, color, yaw, size=(0.52, 0.22, 0.34)):
    """On its side, cut open and filled with earth, with the cross that is pressed into jerrycans."""
    x, y, z = at
    width, height, depth = size
    turn = (yaw, 0, 0)
    piece.add(box(width, height, depth), color, at=(x, y + height / 2, z), turn=turn, vary=0.05)
    piece.add(box(width - 0.05, 0.02, depth - 0.05, chamfer=0), 0x5A4636, at=(x, y + height + 0.004, z), turn=turn)
    along = Vector((math.cos(yaw), 0, -math.sin(yaw)))
    front = Vector((x, y + height / 2, z)) + Vector((math.sin(yaw), 0, math.cos(yaw))) * (depth / 2 + 0.004)
    spout = Vector((x, y + height * 0.6, z)) + along * (width / 2 + 0.03)
    piece.add(cylinder(0.045, 0.045, 0.08, 6), 0x4A4A50, at=spout, turn=(yaw, 0, math.pi / 2))
    lighter = mix(rgb(color), (1, 0.95, 0.85), 0.3)
    for side in (-1, 1):
        roll = side * math.atan2(height * 0.7, width * 0.7)
        piece.add(box(width * 0.7, 0.03, 0.01, chamfer=0), lighter, at=front, turn=(yaw, 0, roll))


def add_squash(piece, x, y, z):
    """The biggest of the year, on a cushion, with its rosette."""
    piece.add(box(0.72, 0.1, 0.44), 0xA04858, at=(x, y + 0.05, z), turn=(0.05, 0, 0))
    rib = [(-0.02, 0.0, 0.02, 0.04), (0.06, 0.0, 0.17, 0.1), (0.2, 0, 0.19, 0.12), (0.3, 0, 0.1, 0.07)]
    for i in range(8):
        color = 0xE08C34 if i % 2 else 0xD07A2C
        piece.add(loft(rib, 6), color, at=(x, y + 0.27, z), turn=(math.tau * i / 8, 0, 0), vary=0.02)
    tube(piece, [(x, y + 0.42, z), (x + 0.02, y + 0.5, z), (x + 0.09, y + 0.54, z + 0.02)], 0.03, 0x6A8040, sides=5)
    # Tipped up, so that it can be read from above.
    pin = Vector((x + 0.06, y + 0.35, z + 0.29))
    tilt = -0.7
    for i in range(10):
        a = math.tau * i / 10
        petal = box(0.06, 0.06, 0.02, chamfer=0)
        bmesh.ops.translate(petal, verts=petal.verts, vec=(0.08, 0, 0))
        bmesh.ops.rotate(petal, verts=petal.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(a, 3, "Z"))
        piece.add(petal, 0xF0E8D4 if i % 2 else 0x4C78C0, at=pin, turn=(0, tilt, 0))
    piece.add(cylinder(0.055, 0.055, 0.03, 8, chamfer=0), 0xE8C850, at=pin, turn=(0, math.pi / 2 + tilt, 0))
    for dx in (-0.04, 0.04):
        at = pin + Vector((dx, -0.15, 0.05))
        piece.add(box(0.05, 0.2, 0.012, chamfer=0), 0x4C78C0, at=at, turn=(0, -0.3, dx * 5))


def build_market_stall_greens():
    """Vegetables in cut-open jerrycans, and the squash that won."""
    piece = new_piece("marketStallGreens")
    add_frame(piece, 2.3, 2.6, PALE_WOOD)
    add_awning(piece, 0x7A9A4A, 2.3, 2.6, sagging=0.12)
    # Steps instead of a counter.
    levels = ((0.78, 0.3), (0.42, 0.72))
    for height, z in levels:
        for dz in (-0.1, 0.1):
            piece.add(box(2.45, 0.05, 0.19), PALE_WOOD, at=(piece.jitter(0.02), height - 0.025, z + dz), vary=0.1)
        for x in (-1.1, 0, 1.1):
            piece.add(box(0.07, height - 0.05, 0.32), WOOD, at=(x, (height - 0.05) / 2, z))
    red, blue, yellow, olive = 0xB85444, 0x5A86A4, 0xCCA448, 0x8C9460
    # The tall ones at the sides, so that they don't hide the keeper.
    for (height, z), cans in zip(
        levels,
        (
            ((-0.94, blue, "tomato"), (-0.31, red, "lettuce"), (0.31, olive, "herbs"), (0.94, yellow, "tomato")),
            ((-0.94, yellow, "lettuce"), (-0.31, blue, "chard")),
        ),
    ):
        for x, color, kind in cans:
            add_jerrycan(piece, (x, height, z), color, piece.jitter(0.08))
            for dx in (0.0,) if kind == "tomato" else (-0.13, 0.13):
                add_plant(piece, (x + dx, height + 0.22, z), kind)
    add_squash(piece, 0.68, levels[1][0], levels[1][1] + 0.03)
    # Cans that hang beside the keeper, with trailing leaves.
    for x, color in ((-0.9, red), (0.95, blue)):
        hook = Vector((x, 2.5, -0.46))
        swing = Sway(hook, 0.05, 0.7)
        for dx in (-0.13, 0.13):
            piece.add(line([hook, (x + dx, 2.02, -0.46)], 0.008, 3), ROPE, sway=swing)
        piece.add(box(0.38, 0.2, 0.24), color, at=(x, 1.92, -0.46), sway=swing)
        for i in range(7):
            at = (x + (i % 4 - 1.5) * 0.09, 2.0, -0.42)
            piece.add(leaf(0.24, 0.13, 1.1), GREENS[i % 3], at=at, turn=((i - 3) * 0.5, 0, 0), sway=swing)
    add_bulb(piece, (0.4, 2.5, -0.5))
    piece.mark("light", (0, 2.0, 0))
    piece.mark("person", (0, 0, KEEPER))
    return piece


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
    add_curio_table(piece, -0.5, 0.72)
    piece.mark("light", (0, 1.8, 0))
    piece.mark("person", (0.85, 0, 0.55))
    return piece


PIECES = [
    build_workshop,
    build_tailor_barge,
    build_market_stall_food,
    build_market_stall_parts,
    build_market_stall_greens,
    build_curio_stall,
]
