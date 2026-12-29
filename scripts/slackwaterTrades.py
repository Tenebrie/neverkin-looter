"""The curio stall of Slackwater Row, and the shapes that everything where people trade is made of, besides those of
`slackwaterKit.py`. Built by `npm run models:slackwater`.

The game's camera looks down steeply from the south, so roofs and awnings stay over the northern part
of a piece. What it sells or mends lies in the south, and between them is a free place for the person
who works there, marked with `person`.
"""

import math

import bmesh
from mathutils import Vector

import slackwaterKit as kit
from slackwaterKit import (
    LAMP_SWAY,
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
WOOD = 0x8F7657
DARK_WOOD = 0x6B5540
PALE_WOOD = 0xA88F6A
BRASS = 0xB8924A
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
    build_curio_stall,
]
