"""The shapes that everything where people trade on Slackwater Row is made of, besides those of `slackwaterKit.py`.

The game's camera looks down steeply from the south, so roofs and awnings stay over the northern part
of a piece. What it sells or mends lies in the south, and between them is a free place for the person
who works there, marked with `person`.
"""

import math

import bmesh
from mathutils import Vector

import slackwaterKit as kit
from slackwaterKit import LAMP_SWAY, Piece, Sway, ball, line, mix, ramp, value_noise, wear_edges

BONE = 0xB9B09C
CREAM = 0xD8CBAA
WOOD = 0x8F7657
DARK_WOOD = 0x6B5540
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
    shape = slab(outline, thick)
    # From its middle, as triangles from tooth to tooth would be as thin as needles.
    bmesh.ops.poke(shape, faces=[face for face in shape.faces if len(face.verts) > 4])
    return shape


def fish(length):
    """Flat, facing +z, its head to the west."""
    outline = [(-0.5, 0.0), (-0.25, 0.15), (0.15, 0.12), (0.32, 0.03), (0.5, 0.15), (0.46, -0.14), (0.32, -0.03), (0.1, -0.13), (-0.25, -0.13)]
    return slab([(x * length, y * length) for x, y in outline], 0.03)


# Each trade has a file of its own.
PIECES = []
