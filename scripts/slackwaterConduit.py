"""The conduit in the middle of Slackwater Row, the cabins of Home, and the small things around them.
For `npm run models:slackwater`, with the shapes of `slackwaterKit.py`.

The strangest thing in the world stands in the middle of town, and next to it somebody waters their
flowers. Besides the kit's marks, `column` is where the renderer lets light rise from the sea, and
`person` where somebody can stand later.
"""

import math

import bmesh
from mathutils import Matrix, Vector

from slackwaterKit import (
    IRON,
    Piece,
    Sway,
    ball,
    bevel,
    box,
    cut,
    cylinder,
    facing_up,
    line,
    mix,
    ramp,
    ring,
    rgb,
    sag,
    steps,
    value_noise,
)

# Shapes beyond those of the kit.


def prism(outline, height, chamfer=0.02):
    """Upright from y = 0, from an outline of (x, z)."""
    bm = bmesh.new()
    low = [bm.verts.new((x, 0, z)) for x, z in outline]
    high = [bm.verts.new((x, height, z)) for x, z in outline]
    bm.faces.new(low)
    bm.faces.new(high)
    for i in range(len(outline)):
        j = (i + 1) % len(outline)
        bm.faces.new((low[i], low[j], high[j], high[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bevel(bm, chamfer)


def wedge(inner, outer, start, end, height, chamfer=0.0):
    """A piece of a flat ring around the up axis, between two angles from east towards south."""
    return prism(
        [
            (math.cos(start) * inner, math.sin(start) * inner),
            (math.cos(start) * outer, math.sin(start) * outer),
            (math.cos(end) * outer, math.sin(end) * outer),
            (math.cos(end) * inner, math.sin(end) * inner),
        ],
        height,
        chamfer,
    )


def sector(inner, outer, start, end, height):
    """The top of a wedge alone, for what lies flat."""
    bm = bmesh.new()
    corners = ((inner, start), (inner, end), (outer, end), (outer, start))
    made = [bm.verts.new((math.cos(a) * r, height, math.sin(a) * r)) for r, a in corners if r > 0 or a == start]
    bm.faces.new(made)
    return bm


def lathe(profile, segments):
    """(radius, y) points turned around the up axis, closed from the last point to the first. Points
    on the axis become one corner."""
    bm = bmesh.new()
    rings = []
    for radius, y in profile:
        if radius < 1e-5:
            rings.append([bm.verts.new((0, y, 0))] * segments)
        else:
            angles = (math.tau * (i + 0.5) / segments for i in range(segments))
            rings.append([bm.verts.new((math.cos(a) * radius, y, math.sin(a) * radius)) for a in angles])
    for here, there in zip(rings, rings[1:] + rings[:1]):
        for i in range(segments):
            j = (i + 1) % segments
            corners = list(dict.fromkeys((here[i], here[j], there[j], there[i])))
            if len(corners) > 2:
                bm.faces.new(corners)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def scaled(bm, x, y, z):
    bmesh.ops.scale(bm, vec=(x, y, z), verts=bm.verts)
    return bm


class Nest:
    """Adds parts to a piece from a frame of its own, for things that are built upright and then put
    somewhere at an angle."""

    def __init__(self, piece, at=(0, 0, 0), turn=(0, 0, 0)):
        self.piece = piece
        self.matrix = Matrix.Translation(at) @ self.rotate(turn)

    @staticmethod
    def rotate(turn):
        return (
            Matrix.Rotation(turn[0], 4, "Y")
            @ Matrix.Rotation(turn[1], 4, "X")
            @ Matrix.Rotation(turn[2], 4, "Z")
        )

    def add(self, shape, color, at=(0, 0, 0), turn=(0, 0, 0), **options):
        shape.transform(self.matrix @ Matrix.Translation(at) @ self.rotate(turn))
        self.piece.add(shape, color, **options)

    def spot(self, at):
        return self.matrix @ Vector(at)


def bar(piece, start, end, radius=0.03, color=IRON, sides=4, **options):
    piece.add(line([start, end], radius, sides), color, **options)


def add_truss(piece, start, end, size, bays, color):
    """A lattice boom of a crane: four chords, and struts that zigzag between them."""
    start, end = Vector(start), Vector(end)
    along = (end - start).normalized()
    side = along.cross(Vector((0, 1, 0)) if abs(along.y) < 0.9 else Vector((0, 0, 1))).normalized()
    up = side.cross(along)
    corners = [(side * a + up * b) * size / 2 for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for corner in corners:
        bar(piece, start + corner, end + corner, size * 0.12, color, vary=0.05)
    for i in range(bays):
        here, there = start.lerp(end, i / bays), start.lerp(end, (i + 1) / bays)
        for j in range(4):
            a, b = corners[j], corners[(j + 1) % 4]
            if (i + j) % 2:
                a, b = b, a
            bar(piece, here + a, there + b, size * 0.065, color, sides=3, vary=0.1)


# Growth of the Bloom, from its shaded folds to the tips that glow.

BLOOM = (0x2F8A68, 0x4CAE70, 0x86C86E)
BLOOM_LIT = 0x4CFF90


def add_growth(piece, spots, frond=0.5):
    """Soft clumps where the Bloom creeps over things: (x, y, z, size), with fronds that sway."""
    rng = piece.random
    for x, y, z, size in spots:
        for i in range(2):
            out = 0 if i == 0 else size * 0.8
            angle = rng.uniform(0, math.tau)
            part = size * (1 if i == 0 else rng.uniform(0.45, 0.7))
            at = (x + math.cos(angle) * out, y + part * 0.2, z + math.sin(angle) * out)
            piece.add(
                scaled(ball(part), 1, 0.62, 1), rng.choice(BLOOM), at=at, turn=(angle, 0, 0), vary=0.12
            )
        if rng.random() < frond:
            foot = Vector((x, y + size * 0.4, z))
            sway = Sway(foot, 0.2, 0.5)
            tall = size * rng.uniform(1.4, 2.2)
            lean = Vector((piece.jitter(0.5), 1, piece.jitter(0.5))) * tall
            piece.add(line([foot, foot + lean * 0.6, foot + lean], size * 0.1, 3), BLOOM[2], sway=sway)
            piece.add(ball(size * 0.26), BLOOM_LIT, at=foot + lean, glow=1.5, sway=sway)


# The conduit.

CRANE = 0xE8A032
CRANE_WORN = 0xD08A34
STEEL = 0x6E7674
COPPER = 0xB87044
HOLE = 0.8
PLAIN = {"plain": True}


def paint_conduit(piece, part, at, _normal, color, middle):
    """Chipped paint, face by face, and rust from below."""
    if piece.infos[part].get("plain"):
        return color
    chipped = ramp(0.25, 0.5, value_noise(middle, 5.0, 3))
    rust = 0.45 * chipped + 0.3 * ramp(0.35, 0.0, at.y)
    return mix(color, rgb(0x8A5A3C), rust)


def add_coil(piece, x, z, height):
    """Copper wound around a post, humming, with a glass cap that glows."""
    piece.add(cylinder(0.17, 0.15, 0.1, 8, chamfer=0), STEEL, at=(x, 0.05, z))
    piece.add(cylinder(0.085, 0.085, height, 6, chamfer=0), 0x4A4C50, at=(x, height / 2, z))
    count = round((height - 0.25) / 0.12)
    for i in range(count):
        piece.add(ring(0.115, 0.052, 8, 3), COPPER, at=(x, 0.18 + i * 0.12, z), vary=0.12, info=PLAIN)
    piece.add(cylinder(0.14, 0.11, 0.05, 8, chamfer=0), 0xB8B4A4, at=(x, height - 0.03, z))
    piece.add(ball(0.09), 0x5CFF9C, at=(x, height + 0.07, z), glow=1.3)


def add_hung_ring(piece, y, radius, thickness, coils, turn=0.0):
    """A steel ring around the light, with copper sleeves, and lamps between them."""
    piece.add(ring(radius, thickness, 16, 5), 0x8A9290, at=(0, y, 0))
    for i in range(coils):
        a = turn + math.tau * i / coils
        piece.add(
            cylinder(thickness * 1.9, thickness * 1.9, radius * 0.42, 7, chamfer=0),
            COPPER,
            at=(math.cos(a) * radius, y, math.sin(a) * radius),
            turn=(-a, math.pi / 2, 0),
            vary=0.1,
            info=PLAIN,
        )
        for end in (-1, 1):
            b = a + end * 0.24
            piece.add(
                cylinder(thickness * 2.3, thickness * 2.3, 0.035, 7, chamfer=0),
                0xB8B4A4,
                at=(math.cos(b) * radius, y, math.sin(b) * radius),
                turn=(-b, math.pi / 2, 0),
            )
        c = a + math.pi / coils
        piece.add(ball(thickness * 1.35), BLOOM_LIT, at=(math.cos(c) * radius, y, math.sin(c) * radius), glow=1.8)


def add_hole(piece):
    """The hole that somebody cut in the deck, with a raised rim, and the sea shining in it."""
    rng = piece.random
    sides = 14
    for i in range(sides):
        a, b = math.tau * i / sides, math.tau * (i + 1) / sides
        piece.add(
            wedge(HOLE + 0.02, HOLE + 0.17, a, b, 0.3 + rng.uniform(-0.03, 0.05), chamfer=0.015), STEEL, vary=0.1
        )
        # The inside of the rim, lit from below.
        piece.add(wedge(HOLE - 0.02, HOLE + 0.03, a, b, 0.2), 0x2FA868, glow=0.55)
    # The water in facets, brighter towards the middle.
    rings = [(0, 1), (0.26, 1), (0.52, 0.85), (HOLE, 0.6)]
    for n, ((inner, _), (outer, bright)) in enumerate(zip(rings, rings[1:])):
        for i in range(sides):
            a, b = math.tau * i / sides, math.tau * (i + 1) / sides
            color = mix(rgb(0x0C6A40), rgb(0x3CE088), (1 - n / 2.6) * rng.uniform(0.45, 1))
            piece.add(
                sector(inner, outer, a, b, 0.05 - n * 0.012), color, glow=0.8 * bright * rng.uniform(0.7, 1.15)
            )
    # Stripes painted around it by someone careful, worn off by everyone else.
    for i in range(28):
        a, b = math.tau * i / 28, math.tau * (i + 1) / 28
        worn = i in (6, 7, 15, 22)
        color = 0x5A5650 if worn or i % 2 else 0xC79C40
        piece.add(sector(0.96, 1.5, a, b, 0.012), color, vary=0.12)


def add_dish(piece, at, turn):
    """A satellite dish that listens to the column instead of the sky."""
    nest = Nest(piece, at, turn)
    # Panels of worn paint, one of them from another dish.
    segments = 12
    for i in range(segments):
        a, b = math.tau * i / segments, math.tau * (i + 1) / segments
        for n, ((near, low), (far, high)) in enumerate((((0, 0), (0.36, 0.06)), ((0.36, 0.06), (0.7, 0.25)))):
            panel = bmesh.new()
            for lower in (0, -0.03):
                corners = [(near, low, a), (near, low, b), (far, high, b), (far, high, a)]
                if near == 0:
                    corners = corners[1:]
                made = [panel.verts.new((math.cos(c) * r, y + lower, math.sin(c) * r)) for r, y, c in corners]
                panel.faces.new(made if lower == 0 else list(reversed(made)))
            other = i in (1, 2) and n == 1
            nest.add(panel, 0xB8703E if other else 0x9CA49C, info=PLAIN, vary=0.09)
    nest.add(ring(0.7, 0.022, 12, 3), 0x6E7674, at=(0, 0.24, 0))
    for x, z in ((0.26, 0.24), (-0.3, 0.22), (0, -0.4)):
        nest.add(line([(x * 1.7, 0.2, z * 1.7), (0, 0.62, 0)], 0.016, 3), IRON)
    nest.add(cylinder(0.07, 0.1, 0.16, 6), 0x9A5A3A, at=(0, 0.64, 0))
    nest.add(ball(0.05), BLOOM_LIT, at=(0, 0.53, 0), glow=2)
    nest.add(cylinder(0.12, 0.08, 0.16, 6), IRON, at=(0, -0.1, 0))


def add_desk(piece, at, yaw):
    """The control desk: a sloping panel, an old screen tilted up at whoever stands there, a mug, and a
    rubber duck that knows the answers."""
    nest = Nest(piece, at, (yaw, 0, 0))
    cream, grey = 0xD8C8A0, 0xA4B8B4
    side = [(-0.3, 0), (0.24, 0), (0.3, 0.62), (-0.08, 0.82), (-0.3, 0.82)]
    body = prism(side, 1.15, chamfer=0.02)
    # From its side view, (z, y), stood up along x.
    body.transform(Matrix(((0, 1, 0, -0.575), (0, 0, 1, 0), (1, 0, 0, 0), (0, 0, 0, 1))))
    bmesh.ops.recalc_face_normals(body, faces=body.faces)
    nest.add(body, grey)
    slope = math.atan2(0.2, 0.38)
    panel = Nest(piece, nest.spot((0, 0.735, 0.11)), (yaw, slope, 0))
    panel.add(box(1.05, 0.02, 0.36, chamfer=0), 0x56666A)
    lit = {0: 0xFFB040, 3: BLOOM_LIT, 5: 0xFF5A3A, 8: BLOOM_LIT, 10: 0xFFB040, 12: BLOOM_LIT}
    for i in range(14):
        x, z = -0.44 + (i % 7) * 0.095, -0.08 + (i // 7) * 0.13
        color = lit.get(i)
        panel.add(box(0.06, 0.035, 0.07, chamfer=0), color or 0xB8B09A, at=(x, 0.02, z), glow=1.6 if color else 0)
    # The big lever.
    panel.add(box(0.12, 0.03, 0.24, chamfer=0), 0x2E3234, at=(0.36, 0.02, 0))
    panel.add(line([(0.36, 0.02, 0.02), (0.36, 0.2, -0.06)], 0.018), IRON)
    panel.add(ball(0.05), 0xC04A34, at=(0.36, 0.22, -0.07), vary=0)
    screen = Nest(piece, nest.spot((-0.2, 1.04, -0.12)), (yaw + 0.12, -0.5, 0))
    screen.add(box(0.58, 0.48, 0.32), cream, info=PLAIN)
    screen.add(box(0.4, 0.32, 0.2), cream, at=(0, 0, -0.24), info=PLAIN)
    screen.add(box(0.46, 0.35, 0.03, chamfer=0), 0x0E5A3C, at=(-0.02, 0.03, 0.16), glow=0.8)
    wave = [(-0.21, 0), (-0.13, 0.01), (-0.09, 0.11), (-0.04, -0.1), (0.01, 0.07), (0.05, 0), (0.17, 0.0)]
    screen.add(line([(x, y + 0.03, 0.18) for x, y in wave], 0.013, 3), 0xB0FFD0, glow=2.4)
    screen.add(box(0.16, 0.12, 0.012, chamfer=0), 0xE0C860, at=(0.24, -0.2, 0.17), turn=(0, 0, 0.15))
    duck = Nest(piece, nest.spot((-0.1, 1.33, -0.2)), (yaw - 0.5, 0, 0))
    duck.add(scaled(ball(0.1), 1.25, 0.8, 0.9), 0xF0C030, at=(0, 0.03, 0), info=PLAIN, vary=0)
    duck.add(ball(0.065), 0xF0C030, at=(0.07, 0.14, 0), info=PLAIN, vary=0)
    duck.add(box(0.07, 0.025, 0.05, chamfer=0), 0xD8702C, at=(0.14, 0.13, 0), info=PLAIN)
    nest.add(cylinder(0.05, 0.055, 0.11, 7, chamfer=0.006), 0xB05A4A, at=(0.42, 0.875, -0.19), info=PLAIN)
    nest.add(cylinder(0.04, 0.04, 0.01, 7, chamfer=0), 0x3A2618, at=(0.42, 0.93, -0.19))


def add_batteries(piece, at, yaw):
    """Car batteries on a pallet, wired together with jump leads."""
    nest = Nest(piece, at, (yaw, 0, 0))
    for z in (-0.2, 0, 0.2):
        nest.add(box(0.85, 0.07, 0.14, chamfer=0.01), 0x8A6E4C, at=(0, 0.045, z), vary=0.12)
    tops = []
    for i, color in enumerate((0x4A5A66, 0x5C4A48, 0x4A5A66, 0x54604E)):
        x, z = -0.2 + (i % 2) * 0.4, -0.13 + (i // 2) * 0.27
        nest.add(box(0.34, 0.24, 0.2), color, at=(x, 0.2, z), turn=(piece.jitter(0.12), 0, 0), info=PLAIN)
        nest.add(box(0.35, 0.04, 0.21, chamfer=0), 0xB0AC9C, at=(x, 0.31, z), info=PLAIN)
        for end, pole in ((-0.1, 0xC04434), (0.1, 0x2E3236)):
            nest.add(cylinder(0.03, 0.025, 0.06, 5, chamfer=0), pole, at=(x + end, 0.345, z), info=PLAIN)
            tops.append(Vector((x + end, 0.37, z)))
    for a, b, color in ((0, 3, 0xB84030), (1, 6, 0x34383C), (4, 7, 0xB84030)):
        nest.add(line(sag(tops[a], tops[b], -0.12, 4), 0.017, 3), color, info=PLAIN)


def add_umbrella(piece, foot, top, turn, colors, radius=0.62):
    bar(piece, foot, top, 0.018, 0xB0AC9C)
    nest = Nest(piece, top, turn)
    for i in range(8):
        a, b = math.tau * i / 8, math.tau * (i + 1) / 8
        rim = [(math.cos(c) * radius, -0.2, math.sin(c) * radius) for c in (a, b)]
        middle = [(math.cos(c) * radius * 0.55, -0.06, math.sin(c) * radius * 0.55) for c in (a, b)]
        bm = bmesh.new()
        for lower in (0, -0.012):
            tip = bm.verts.new((0, 0.03 + lower, 0))
            m = [bm.verts.new((x, y + lower, z)) for x, y, z in middle]
            r = [bm.verts.new((x, y + lower, z)) for x, y, z in rim]
            for corners in ((tip, m[1], m[0]), (m[0], m[1], r[1], r[0])):
                bm.faces.new(corners if lower == 0 else tuple(reversed(corners)))
        nest.add(bm, colors[i % len(colors)], info=PLAIN, vary=0.04)
    nest.add(cylinder(0.02, 0.01, 0.1, 5, chamfer=0), IRON, at=(0, 0.06, 0))


def add_washing_machine(piece, at, turn):
    """The crane's counterweight, which is a washing machine."""
    nest = Nest(piece, at, turn)
    nest.add(box(0.56, 0.6, 0.5, chamfer=0.03), 0xC4C8C2, info=PLAIN, vary=0.02)
    nest.add(ring(0.17, 0.035, 10, 4), 0x8A9494, at=(0, -0.04, 0.255), turn=(0, math.pi / 2, 0), info=PLAIN)
    nest.add(cylinder(0.16, 0.16, 0.02, 10, chamfer=0), 0x3A5560, at=(0, -0.04, 0.255), turn=(0, math.pi / 2, 0))
    nest.add(box(0.5, 0.09, 0.02, chamfer=0), 0x6A8A94, at=(0, 0.22, 0.255), info=PLAIN)
    for x in (-0.16, 0.16):
        nest.add(box(0.05, 0.63, 0.53, chamfer=0), 0xB05A34, at=(x, 0, 0), info=PLAIN)


def add_floor_cable(piece, points, color, radius=0.045):
    """A cable over the deck, down through a plate at its end."""
    piece.add(line(points, radius, 4), color, vary=0.05, info=PLAIN)
    x, _, z = points[-1]
    piece.add(cylinder(0.17, 0.17, 0.025, 8, chamfer=0), 0x8A8274, at=(x, 0.0125, z), info=PLAIN)
    piece.add(cylinder(0.075, 0.075, 0.05, 6, chamfer=0), 0x3A3A3C, at=(x, 0.03, z), info=PLAIN)


def build_conduit():
    """A homemade rig around a hole in the deck, where a column of light comes up from the sea: a crane
    that holds a ring of coils over it, scaffolding with a second ring and a dish, coils, batteries, and
    the desk where rifts are opened, with room for one of the team beside it."""
    piece = Piece("conduit")
    piece.paint = paint_conduit
    piece.occlusion = 0.6
    add_hole(piece)
    # The crane, whose arm reaches over the middle, with its weight behind it.
    mast = Vector((-1.12, 0, -0.78))
    reach = Vector((1.12, 0, 0.78)).normalized()
    piece.add(box(0.62, 0.08, 0.62), STEEL, at=(mast.x, 0.04, mast.z), turn=(0.6, 0, 0))
    add_truss(piece, mast, mast + Vector((0, 4.05, 0)), 0.36, 9, CRANE)
    arm = mast + Vector((0, 4.18, 0))
    add_truss(piece, arm - reach * 0.95, arm + reach * 1.6, 0.27, 7, CRANE)
    piece.add(box(0.46, 0.12, 0.46), CRANE_WORN, at=(mast.x, 4.05, mast.z), turn=(0.6, 0, 0))
    yaw = math.atan2(reach.x, reach.z)
    back = arm - reach * 0.78
    add_washing_machine(piece, (back.x, 3.72, back.z), (yaw - 0.9, 0, 0))
    # The hook, and three chains to the upper ring.
    hook = Vector((0, 4.0, 0))
    piece.add(cylinder(0.1, 0.1, 0.07, 8), 0x9A5A3A, at=(0, 4.03, 0), turn=(yaw, 0, math.pi / 2))
    for i in range(3):
        a = 0.4 + math.tau * i / 3
        bar(piece, hook, (math.cos(a) * 0.58, 3.38, math.sin(a) * 0.58), 0.018, IRON, sides=3)
    add_hung_ring(piece, 3.35, 0.58, 0.05, 4, 0.8)
    # Scaffolding: two poles to the right, one at the front left, that carry the lower ring.
    ring_height = 2.25
    add_hung_ring(piece, ring_height, 0.98, 0.065, 6, 0.3)
    poles = [(1.18, -0.92, 3.05), (1.5, 0.1, 2.9), (-1.12, 0.92, 2.55)]
    for x, z, height in poles:
        piece.add(cylinder(0.13, 0.13, 0.04, 6, chamfer=0), STEEL, at=(x, 0.02, z))
        piece.add(cylinder(0.05, 0.05, height, 6, chamfer=0), CRANE, at=(x, height / 2, z), vary=0.08)
        out = Vector((x, 0, z)).normalized() * 0.98
        bar(piece, (x, ring_height - 0.02, z), (out.x, ring_height, out.z), 0.04, CRANE_WORN)
        piece.add(box(0.15, 0.12, 0.15), STEEL, at=(x, ring_height, z), turn=(math.atan2(x, z), 0, 0))
    inner = mast + reach * 0.42
    bar(piece, (mast.x, ring_height, mast.z), (inner.x, ring_height, inner.z), 0.05, CRANE_WORN)
    (ax, az, _), (bx, bz, _), _ = poles
    for low, high in ((0.45, 1.9), (1.9, 0.45)):
        bar(piece, (ax, low, az), (bx, high, bz), 0.028, CRANE_WORN)
    for y in (0.4, 2.7):
        bar(piece, (ax - 0.08, y, az - 0.25), (bx + 0.08, y, bz + 0.25), 0.04, CRANE)
    add_dish(piece, (1.36, 3.05, -0.42), (-0.5, 0.62, 0.42))
    for x, z, height in ((-1.24, 0.1, 0.85), (-0.12, -1.24, 0.95), (0.62, -1.12, 0.8), (1.2, -0.34, 0.7), (-0.35, 1.18, 0.55)):
        add_coil(piece, x, z, height)
    add_desk(piece, (0.78, 0, 1.12), 0.12)
    # Beside the desk, one hand on it, where nothing stands in front.
    piece.mark("person", (1.95, 0, 1.15))
    add_batteries(piece, (-1.0, 0, 1.12), -0.55)
    add_umbrella(piece, (-1.3, 0.1, 0.95), (-1.22, 1.5, 1.0), (0.3, 0.16, 0.12), (0xE8D8B8, 0xD86A4A))
    # Thick cables off to every deck, around whoever stands at the desk.
    low = 0.045
    for color, points in (
        (0x44484E, [(1.45, 0.2, 0.0), (1.75, low, 0.1), (2.2, low, -0.1), (2.7, low, 0.12)]),
        (0xB06A34, [(0.95, 0.15, 1.35), (1.0, low, 1.7), (1.35, low, 2.05), (1.7, low, 2.35)]),
        (0x44484E, [(-1.25, 0.15, 1.2), (-1.6, low, 1.5), (-1.9, low, 1.45), (-2.2, low, 1.8)]),
        (0x4E7A80, [(-1.3, 0.2, 0.1), (-1.7, low, 0.2), (-2.1, low, -0.05), (-2.5, low, 0.1)]),
        (0xB06A34, [(-0.2, 0.15, -1.3), (-0.3, low, -1.65), (0.05, low, -2.05), (-0.1, low, -2.5)]),
    ):
        add_floor_cable(piece, points, color)
    # Wires that sag from one thing to the next.
    for start, end, depth, color in (
        ((-1.24, 0.9, 0.1), (-1.12, 1.9, 0.92), 0.2, 0x3E4246),
        ((0.55, 0.95, 1.0), (1.5, 2.4, 0.1), 0.35, 0x3E4246),
        ((1.36, 2.9, -0.42), (1.2, 0.8, -0.34), 0.0, 0xB84030),
        ((-0.12, 1.0, -1.24), (0.62, 0.85, -1.12), 0.2, 0x3E4246),
        ((-1.12, 2.5, 0.92), (-0.98, 3.95, -0.65), 0.3, 0x3E4246),
    ):
        piece.add(line(sag(start, end, depth, 6), 0.018, 3), color, info=PLAIN)
    # The Bloom comes up over the rim at the back, where nobody has scraped lately, and up the crane.
    rng = piece.random
    growth = []
    for i in range(12):
        a = math.radians(128 + i * 16)
        growth.append((math.cos(a) * 0.93, 0.31, math.sin(a) * 0.93, rng.uniform(0.11, 0.2)))
    for degrees, far, size in ((166, 1.62, 0.2), (184, 1.85, 0.13), (196, 1.6, 0.22), (243, 1.5, 0.22), (281, 1.5, 0.2), (326, 1.6, 0.17)):
        a = math.radians(degrees)
        growth.append((math.cos(a) * far, 0, math.sin(a) * far, size))
    for i in range(9):
        turn = i * 1.3 + 0.4
        growth.append(
            (mast.x + math.cos(turn) * 0.19, 0.2 + i * 0.27, mast.z + math.sin(turn) * 0.19, 0.23 - i * 0.014)
        )
    add_growth(piece, growth, frond=0.8)
    piece.mark("light", (0, 1.7, 0))
    piece.mark("column", (0, 0.06, 0))
    return piece


# The cabins of Home. Each stands with its front to the south, in a row with the others.

WARM = 0xFFAA4E
CREAM = 0xCFC4A4
WOOD = 0x8E6E4C
LEAVES = (0x5E8A4A, 0x6E9A52, 0x4E7A48)


def corrugated(width, height, wave=0.2, depth=0.045):
    """A sheet of ribbed steel facing south, ribs upright, around its middle, 4 cm thick behind."""
    count = max(1, round(width / wave))
    wave = width / count
    front = []
    for i in range(count):
        left = -width / 2 + i * wave
        for part, z in ((0, 0), (0.3, 0), (0.5, depth), (0.8, depth)):
            front.append((left + part * wave, z))
    front.append((width / 2, 0))
    bm = prism([*front, (width / 2, -0.04), (-width / 2, -0.04)], height, chamfer=0)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, -height / 2, 0))
    return bm


def paint_home(piece, part, at, normal, color, middle):
    """Painted walls: patches that the sun bleached, grime at the foot, rust that runs from the eaves
    where the wall is steel. Everything else keeps its colour."""
    wall = piece.infos[part].get("wall")
    if not wall:
        return color
    bleached = 0.16 * value_noise(middle, 1.6, 5)
    color = tuple(min(1, c * (1 + bleached)) for c in color)
    grime = 0.35 * ramp(0.45, 0.0, at.y)
    color = mix(color, rgb(0x5E5A4C), grime)
    if wall == "steel":
        runs = ramp(0.35, 0.6, value_noise((middle.x * 2.2, middle.y * 0.35, middle.z * 2.2), 1.7, 11))
        color = mix(color, rgb(0x9A5E3E), 0.5 * runs)
    return color


def add_wall(piece, width, height, depth, color, at, kind="steel", turn=(0, 0, 0)):
    """A wall in facets small enough to take wear, and the shade under eaves."""
    wall = box(width, height, depth)
    sides = lambda face: abs(face.normal.y) < 0.5
    cut(wall, 1, [-height / 2 + 0.3, 0, height / 2 - 0.25], sides)
    cut(wall, 0, steps(-width / 2, width / 2, 0.6), lambda face: abs(face.normal.z) > 0.9)
    piece.add(wall, color, at=at, turn=turn, info={"wall": kind}, vary=0.03)


def add_window(piece, at, width, height, frame=CREAM, curtain=0xC06A50, turn=(0, 0, 0), open_part=0.5, bars=(1, 1)):
    """A lit window, its middle on the face of a wall, with curtains drawn as far as people like."""
    nest = Nest(piece, at, turn)
    nest.add(box(width, height, 0.03, chamfer=0), WARM, glow=0.95)
    share = (1 - open_part) / 2
    for side in (-1, 1):
        for i in range(2):
            strip = width * share / 2
            x = side * (width / 2 - strip * (i + 0.5))
            nest.add(
                box(strip * 0.94, height, 0.02, chamfer=0), curtain, at=(x, 0, 0.022 + 0.012 * (i % 2)), glow=0.62 - 0.17 * i
            )
    for x in (-width / 2, width / 2):
        nest.add(box(0.07, height + 0.07, 0.08, chamfer=0.01), frame, at=(x, 0, 0.03))
    nest.add(box(width + 0.07, 0.07, 0.08, chamfer=0.01), frame, at=(0, height / 2, 0.03))
    nest.add(box(width + 0.2, 0.06, 0.15, chamfer=0.01), frame, at=(0, -height / 2 - 0.02, 0.06))
    across, up = bars
    for i in range(across):
        nest.add(box(0.035, height, 0.03, chamfer=0), frame, at=(width * ((i + 1) / (across + 1) - 0.5), 0, 0.05))
    for i in range(up):
        nest.add(box(width, 0.035, 0.03, chamfer=0), frame, at=(0, height * ((i + 1) / (up + 1) - 0.5), 0.05))


def add_plant(piece, at, size, blossom=None, count=3):
    """Leaves in a clump, and blossoms where the camera sees them."""
    rng = piece.random
    x, y, z = at
    piece.add(scaled(ball(size), 1.1, 0.85, 1), rng.choice(LEAVES), at=(x, y + size * 0.6, z), turn=(rng.uniform(0, 6), 0, 0), vary=0.15)
    for i in range(count if blossom else 0):
        a = 0.5 + math.tau * i / count + rng.uniform(-0.3, 0.3)
        spot = (x + math.cos(a) * size * 0.7, y + size * rng.uniform(1.05, 1.4), z + math.sin(a) * size * 0.65)
        piece.add(ball(size * 0.36), blossom, at=spot, vary=0.08)


def add_tins(piece, at, width, blossoms, turn=0.0):
    """A shelf of flowers that grow in tins and paint pots, each of another make."""
    nest = Nest(piece, at, (turn, 0, 0))
    nest.add(box(width, 0.045, 0.24, chamfer=0.01), WOOD, at=(0, 0, 0.12))
    nest.add(box(width, 0.05, 0.02, chamfer=0), WOOD, at=(0, 0.09, 0.24))
    tins = (0xB8543E, 0xB8BCB4, 0x4E8088, 0xD0A848)
    for i, blossom in enumerate(blossoms):
        x = width * ((i + 0.5) / len(blossoms) - 0.5)
        radius = piece.random.uniform(0.08, 0.1)
        nest.add(cylinder(radius, radius, 0.18, 7, chamfer=0), tins[i % len(tins)], at=(x, 0.11, 0.12))
        add_plant(piece, nest.spot((x, 0.2, 0.12)), 0.13, blossom)


def add_boots(piece, at, turn, color):
    """A pair of rubber boots, one of which has fallen over."""
    for x, fallen in ((-0.1, False), (0.12, True)):
        nest = Nest(piece, (at[0] + x, at[1] + (0.07 if fallen else 0), at[2]), (turn, 0, math.pi / 2 if fallen else 0))
        nest.add(cylinder(0.065, 0.08, 0.32, 7, chamfer=0), color, at=(0, 0.19, 0))
        nest.add(box(0.12, 0.1, 0.27), color, at=(0, 0.06, 0.07))
        nest.add(box(0.13, 0.03, 0.29, chamfer=0), 0x4A4640, at=(0, 0.015, 0.07))
        nest.add(cylinder(0.055, 0.07, 0.012, 7, chamfer=0), 0x2E2A28, at=(0, 0.35, 0))


def add_doormat(piece, at, color, stripe, turn=0.0):
    nest = Nest(piece, at, (turn, 0, 0))
    nest.add(box(0.8, 0.03, 0.48, chamfer=0), color, at=(0, 0.015, 0))
    for z in (-0.17, 0.17):
        nest.add(box(0.8, 0.004, 0.05, chamfer=0), stripe, at=(0, 0.032, z))


def add_stovepipe(piece, at, top, color=0x6A6460, elbow=None):
    """From the roof up to `top`, with a collar, a band of rust and a hat."""
    x, y, z = at
    piece.add(cylinder(0.17, 0.12, 0.1, 8, chamfer=0), 0x7E7466, at=(x, y + 0.04, z))
    piece.add(cylinder(0.09, 0.09, top - y - 0.12, 8, chamfer=0), color, at=(x, (top + y - 0.12) / 2, z))
    piece.add(cylinder(0.1, 0.1, 0.1, 8, chamfer=0), 0x9A5E3E, at=(x, y + (top - y) * 0.55, z))
    for a in (0, 2.1, 4.2):
        bar(piece, (x + math.cos(a) * 0.08, top - 0.14, z + math.sin(a) * 0.08), (x + math.cos(a) * 0.08, top - 0.02, z + math.sin(a) * 0.08), 0.01, IRON, sides=3)
    piece.add(cylinder(0.17, 0.03, 0.11, 8, chamfer=0), color, at=(x, top - 0.055, z))


def add_lamp(piece, at):
    """A bulkhead lamp over a door."""
    x, y, z = at
    piece.add(box(0.2, 0.1, 0.1, chamfer=0.01), IRON, at=(x, y + 0.08, z + 0.04))
    piece.add(ball(0.09), 0xFFD28A, at=(x, y, z + 0.09), glow=2.4)


def add_shark(piece, at):
    """A big soft toy shark that somebody sat behind a window, its face against the glass. It is taller
    than a real one, because the camera looks down on it."""
    x, y, z = at
    blue, white, pink = 0x5C93B6, 0xF4F1EA, 0xF0A898

    def put(points, color, depth, glow=0.4):
        shape = prism([(px, -py) for px, py in points], 0.012, 0)
        # Stood up, to face the south.
        shape.transform(Matrix.Rotation(math.pi / 2, 4, "X"))
        piece.add(shape, color, at=(x, y, z + depth), glow=glow, vary=0)

    def oval(cx, cy, wide, tall, count=14):
        turns = [math.tau * i / count for i in range(count)]
        return [(cx + wide * math.cos(a), cy + tall * math.sin(a)) for a in turns]

    # Fins pressed to the glass on both sides, then the head, with a crease up to its fin.
    for side in (-1, 1):
        fin = [(0.13, -0.17), (0.2, -0.13), (0.275, -0.33), (0.25, -0.385), (0.2, -0.37)]
        put([(px * side, py) for px, py in fin], blue, 0.0)
    head = [
        (-0.17, -0.27), (0.17, -0.27), (0.225, -0.12), (0.235, 0.06), (0.2, 0.22), (0.12, 0.34), (0.03, 0.4),
        (-0.03, 0.4), (-0.12, 0.34), (-0.2, 0.22), (-0.235, 0.06), (-0.225, -0.12),
    ]
    put(head, blue, 0.004)
    put([(-0.012, 0.25), (0.012, 0.25), (0.008, 0.39), (-0.008, 0.39)], 0x3F7394, 0.01)
    put(oval(0, -0.09, 0.185, 0.29), white, 0.01)
    # The mouth: a wide arch that says "oh", with teeth that never met a dentist.
    arch = [(-0.155, -0.1), (-0.13, -0.01), (-0.07, 0.055), (0, 0.075), (0.07, 0.055), (0.13, -0.01), (0.155, -0.1), (0.08, -0.065), (0, -0.055), (-0.08, -0.065)]
    put(arch, pink, 0.016, 0.5)
    for tx, ty, size in ((-0.105, 0.012, 0.02), (-0.06, 0.047, 0.022), (-0.015, 0.062, 0.02), (0.035, 0.058, 0.03), (0.085, 0.032, 0.02), (0.122, -0.012, 0.018)):
        put([(tx - size, ty + 0.012), (tx + size, ty + 0.012), (tx + size * 0.5, ty - size * 1.5), (tx - size * 0.5, ty - size * 1.5)], 0xFFFFFF, 0.02, 0.6)
    for tx in (-0.045, 0.0, 0.045):
        put([(tx - 0.02, -0.066), (tx + 0.02, -0.066), (tx + 0.013, -0.03), (tx - 0.013, -0.03)], 0xFFFFFF, 0.02, 0.6)
    # Eyes far out to the sides, one a little higher than the other.
    for ex, ey in ((-0.203, 0.05), (0.203, 0.065)):
        put(oval(ex, ey, 0.03, 0.058, 10), 0xC86A5C, 0.012, 0)
        put(oval(ex, ey, 0.022, 0.048, 10), 0x14161C, 0.017, 0)
        put(oval(ex + 0.004, ey + 0.018, 0.009, 0.014, 6), 0xFFFFFF, 0.022, 1)


def add_cat(piece, at, turn, color=0x6A6672, white=0xE0DCD0):
    """Asleep, curled up around its white paws, wherever it is warm."""
    nest = Nest(piece, at, (turn, 0, 0))
    body = bmesh.new()
    bmesh.ops.create_icosphere(body, subdivisions=2, radius=0.28)
    nest.add(scaled(body, 1.1, 0.6, 0.8), color, at=(-0.03, 0.15, 0), vary=0)
    nest.add(scaled(ball(0.125), 1.1, 0.9, 1), color, at=(0.15, 0.14, 0.2), vary=0)
    for x in (0.08, 0.22):
        nest.add(cylinder(0.05, 0, 0.11, 4, chamfer=0), color, at=(x, 0.27, 0.18), vary=0)
    nest.add(scaled(ball(0.05), 1.2, 0.7, 1), white, at=(0.15, 0.11, 0.31), vary=0)
    tail = [(-0.33, 0.06, -0.02), (-0.3, 0.05, 0.19), (-0.14, 0.05, 0.29)]
    nest.add(line(tail, 0.045, 5), color, vary=0)
    nest.add(line([tail[-1], (0.0, 0.05, 0.31)], 0.042, 5), white, vary=0)


def add_life_ring(piece, at, turn, radius=0.27):
    x, y, z = at
    nest = Nest(piece, at, turn)
    nest.add(ring(radius, 0.065, 12, 5), 0xD8D0BC, vary=0.02)
    for i in range(4):
        a = math.tau * (i + 0.5) / 4
        nest.add(
            box(0.16, 0.145, 0.15, chamfer=0), 0xC25A38, at=(math.cos(a) * radius, 0, math.sin(a) * radius), turn=(-a, 0, 0)
        )


def build_deckhouse():
    """The deckhouse of a ship that needed it no longer, in ochre: portholes, a round-cornered door, a
    lit skylight and a rail on its roof, and a cat beside the warm stovepipe."""
    piece = Piece("deckhouse")
    piece.paint = paint_home
    piece.occlusion = 0.6
    ochre, trim, dark = 0xD09A48, 0xD6CCAE, 0x9A5844
    front = 1.05
    outline = [(-1.7, -1.15), (1.7, -1.15), (1.7, 0.7), (1.35, front), (-1.35, front), (-1.7, 0.7)]
    walls = prism(outline, 2.3)
    sides = lambda face: abs(face.normal.y) < 0.5
    cut(walls, 1, [0.32, 0.8, 1.4, 2.05], sides)
    cut(walls, 0, steps(-1.35, 1.35, 0.45), lambda face: abs(face.normal.z) > 0.9)
    piece.add(walls, ochre, info={"wall": "steel"}, vary=0)

    def larger(by):
        return [(x + math.copysign(by, x), z + math.copysign(by, z)) for x, z in outline]

    piece.add(prism(larger(0.03), 0.22, 0.01), dark, vary=0.02)
    piece.add(prism(larger(0.04), 0.08, 0.01), trim, at=(0, 2.08, 0), vary=0.02)
    piece.add(prism(larger(0.16), 0.11), dark, at=(0, 2.3, 0), vary=0.02)
    roof = prism(larger(0.09), 0.05, 0.01)
    cut(roof, 0, steps(-1.8, 1.8, 0.6), facing_up)
    cut(roof, 2, steps(-1.24, 1.14, 0.6), facing_up)
    piece.add(roof, 0xA4B4AE, at=(0, 2.4, 0), info={"wall": "roof"}, vary=0)
    top = 2.45
    # The door, with a sill to step over, and a porthole of its own.
    door = 0.62
    shape = [(-0.42, 0), (0.42, 0), (0.42, 1.75), (0.27, 1.95), (-0.27, 1.95), (-0.42, 1.75)]

    def upright(points, thick, color, y, z, **options):
        slab = prism(points, thick, 0.012)
        slab.transform(Matrix.Rotation(-math.pi / 2, 4, "X"))
        bmesh.ops.recalc_face_normals(slab, faces=slab.faces)
        piece.add(slab, color, at=(door, y, z), **options)

    upright([(x * 1.18, y * 1.04) for x, y in shape], 0.06, trim, 0.1, front + 0.05)
    upright(shape, 0.06, 0x4E8088, 0.14, front + 0.09)
    piece.add(box(1.05, 0.14, 0.2), dark, at=(door, 0.07, front + 0.1))
    for x, y, size in ((door, 1.62, 0.15), (-0.12, 1.5, 0.19)):
        out = front + (0.09 if x == door else 0.0)
        piece.add(cylinder(size, size, 0.03, 10, chamfer=0), WARM, at=(x, y, out + 0.01), turn=(0, math.pi / 2, 0), glow=1.3)
        piece.add(ring(size, 0.04, 10, 4), 0xC09040, at=(x, y, out + 0.02), turn=(0, math.pi / 2, 0))
        piece.add(box(size * 2, 0.02, 0.02, chamfer=0), 0xC09040, at=(x, y, out + 0.035))
    piece.add(ring(0.09, 0.018, 8, 3), 0xC8B070, at=(door - 0.24, 1.08, front + 0.13), turn=(0, math.pi / 2, 0))
    add_lamp(piece, (door, 2.2, front + 0.06))
    add_doormat(piece, (door, 0, front + 0.46), 0x8A4A3E, 0xC8B48A, 0.08)
    add_boots(piece, (door + 0.68, 0, front + 0.2), -0.3, 0xD8B040)
    add_window(piece, (-0.86, 1.45, front + 0.01), 0.72, 0.72, trim, 0xB85A48)
    add_tins(piece, (-0.86, 0.92, front + 0.02), 0.86, (0xD8583E, 0xE8C050, 0xD8583E))
    # On the roof: a rail, a skylight with its two wings, the stovepipe, and who sleeps beside it.
    posts = [(-1.62, 1.0), (-1.62, -1.1), (1.62, -1.1), (1.62, 1.0)]
    for x, z in [*posts, (-1.62, 0), (1.62, 0), (0, -1.1)]:
        bar(piece, (x, top, z), (x, top + 0.36, z), 0.022, trim)
    for (ax, az), (bx, bz) in zip(posts, posts[1:]):
        bar(piece, (ax, top + 0.36, az), (bx, top + 0.36, bz), 0.026, trim)
    piece.add(box(1.0, 0.16, 0.8), WOOD, at=(-0.55, top + 0.08, -0.1))
    for side in (-1, 1):
        wing = Nest(piece, (-0.55, top + 0.26, -0.1 + side * 0.2), (0, side * 0.45, 0))
        wing.add(box(0.98, 0.04, 0.46, chamfer=0.01), 0x9A7650)
        for i in range(3):
            wing.add(box(0.25, 0.012, 0.32, chamfer=0), WARM, at=(-0.31 + i * 0.31, 0.024, 0), glow=0.6)
    add_stovepipe(piece, (0.95, top, -0.6), 3.2)
    add_cat(piece, (0.86, top, 0.1), 0.35)
    add_life_ring(piece, (1.7, 1.45, 0.0), (0, 0, math.pi / 2))
    add_life_ring(piece, (0.35, top + 0.05, -0.62), (0.4, 0, 0), 0.24)
    piece.mark("light", (0.2, 1.9, front + 0.5))
    # In front of the wall between the window and the door, for whoever waters the flowers.
    piece.mark("person", (-0.86, 0, front + 0.85))
    return piece


def build_container_home():
    """Half a shipping container in pale blue, its cut end closed with planks. The piece cut out for the
    door is the awning over it, and somebody has a garden and a deck chair on the roof."""
    piece = Piece("containerHome")
    piece.paint = paint_home
    piece.occlusion = 0.6
    blue, frame = 0x9AC4DA, 0x6E9CB4
    width, height, front, back = 3.3, 2.5, 1.1, -1.15
    left, right = -width / 2, width / 2
    # Planks close the last part on the right.
    seam = 0.78
    door = -0.62
    middle = (front + back) / 2
    piece.add(box(width - 0.12, height - 0.1, front - back - 0.16, chamfer=0), 0x7A6A54, at=(0, height / 2, middle))

    def add_sheet(start, end, low, high, z=front - 0.05, color=blue):
        sheet = corrugated(end - start, high - low)
        cut(sheet, 1, steps(-(high - low) / 2, (high - low) / 2, 0.7), lambda face: face.normal.z > 0.1)
        piece.add(sheet, color, at=((start + end) / 2, (low + high) / 2, z), info={"wall": "steel"}, vary=0)

    add_sheet(left + 0.1, door - 0.46, 0.12, height - 0.12)
    add_sheet(door - 0.46, door + 0.46, 2.14, height - 0.12)
    add_sheet(door + 0.46, seam, 0.12, height - 0.12)
    for x, turn in ((left + 0.05, -math.pi / 2), (right - 0.05, math.pi / 2)):
        if x > 0:
            for i in range(9):
                z = back + 0.13 + i * 0.25
                piece.add(box(0.05, height - 0.1, 0.24, chamfer=0.01), WOOD, at=(x, height / 2, z), vary=0.14, info={"wall": "wood"})
        else:
            piece.add(corrugated(front - back - 0.2, height - 0.24), blue, at=(x, height / 2, middle), turn=(turn, 0, 0), info={"wall": "steel"}, vary=0)
    # The frame of the container, with its corner castings, up to where it was cut.
    for y in (0.07, height - 0.06):
        piece.add(box(seam - left, 0.14, 0.12), frame, at=((left + seam) / 2, y, front))
    for x in (left + 0.06,):
        piece.add(box(0.14, height, 0.14), frame, at=(x, height / 2, front))
        for y in (0.08, height - 0.05):
            piece.add(box(0.2, 0.17, 0.2), 0x587E92, at=(x, y, front))
    # Teeth where the torch went through, still bare.
    for i in range(9):
        piece.add(
            box(0.07 + piece.random.uniform(0, 0.08), 0.27, 0.02, chamfer=0), 0xA8785A, at=(seam, 0.14 + i * 0.28, front + 0.03), turn=(0, 0, piece.jitter(0.25)), vary=0.15
        )
    planks = 4
    for i in range(planks):
        wide = (right - seam) / planks
        tall = height + piece.random.uniform(-0.05, 0.12)
        piece.add(
            box(wide - 0.012, tall, 0.06, chamfer=0.01), (WOOD, 0x9E7C56, 0x84684A, 0xA88A68)[i], at=(seam + wide * (i + 0.5), tall / 2, front - 0.01), info={"wall": "wood"}, vary=0.06
        )
    # The roof's ribs run from front to back.
    roof = corrugated(seam - left, front - back, wave=0.24, depth=0.05)
    roof.transform(Matrix.Rotation(-math.pi / 2, 4, "X"))
    cut(roof, 2, steps(-1.1, 1.1, 0.55), lambda face: face.normal.y > 0.1)
    piece.add(roof, blue, at=((left + seam) / 2, height, middle), info={"wall": "steel"}, vary=0)
    piece.add(box(right - seam + 0.14, 0.06, front - back + 0.2), 0x5E6468, at=((right + seam) / 2 + 0.03, height + 0.06, middle), turn=(0, 0.03, 0))
    for i in range(3):
        piece.add(box(right - seam + 0.16, 0.02, 0.05, chamfer=0), 0x8A8A84, at=((right + seam) / 2 + 0.03, height + 0.1 - (i - 1) * 0.02, middle + (i - 1) * 0.8))
    top = height + 0.05
    # A wooden door from some other house, and the sheet that was cut out for it above.
    piece.add(box(1.0, 2.06, 0.08, chamfer=0), 0x5E4E40, at=(door, 1.09, front - 0.08))
    piece.add(box(0.84, 1.96, 0.07), 0xCC8A4A, at=(door, 1.07, front - 0.03))
    piece.add(box(0.5, 0.6, 0.02, chamfer=0), WARM, at=(door, 1.52, front + 0.01), glow=1.2)
    piece.add(box(0.5, 0.26, 0.02, chamfer=0), 0xE0D4B0, at=(door, 1.69, front + 0.022), glow=0.8)
    for x, y, w, h in ((0, 1.52, 0.035, 0.6), (0, 1.52, 0.5, 0.035)):
        piece.add(box(w, h, 0.03, chamfer=0), 0xCC8A4A, at=(door + x, y, front + 0.03))
    piece.add(box(0.56, 0.5, 0.02, chamfer=0.006), 0xB87A40, at=(door, 0.62, front + 0.01))
    piece.add(ball(0.04), 0xD0B060, at=(door + 0.34, 1.02, front + 0.05))
    awning = corrugated(1.15, 0.62)
    awning.transform(Matrix.Rotation(-1.15, 4, "X"))
    piece.add(awning, 0xAED4E2, at=(door, 2.32, front + 0.3), vary=0)
    for x in (-0.5, 0.5):
        bar(piece, (door + x, 2.44, front), (door + x, 2.2, front + 0.52), 0.014, IRON, sides=3)
    add_doormat(piece, (door, 0, front + 0.34), 0x5E7A5A, 0xC8C0A0, -0.05)
    add_window(piece, (0.32, 1.5, front + 0.02), 0.5, 0.62, 0xE0D8C0, 0x4E7E9A, bars=(0, 1))
    add_window(piece, ((seam + right) / 2, 1.55, front + 0.03), 0.52, 0.8, 0xE0D8C0, 0xC8A048, open_part=0.35)
    add_tins(piece, ((seam + right) / 2, 1.0, front + 0.03), 0.7, (0xE8E0D0, 0xB070A0))
    # Drawn with chalk as high as a child reaches: the sun, a boat on the waves, and a fish.
    chalk, z = 0xF0ECDC, front + 0.012
    x, y = 0.3, 0.62
    drawing = [
        [(-0.22, 0.08), (0.16, 0.08), (0.08, -0.04), (-0.14, -0.04), (-0.22, 0.08)],
        [(-0.03, 0.08), (-0.03, 0.34), (0.13, 0.13), (-0.03, 0.13)],
        [(-0.3, -0.12), (-0.2, -0.07), (-0.1, -0.13), (0.0, -0.08), (0.1, -0.13), (0.2, -0.07), (0.3, -0.12)],
    ]
    for points in drawing:
        piece.add(line([(x + a, y + b, z) for a, b in points], 0.014, 3), chalk, vary=0)
    piece.add(cylinder(0.07, 0.07, 0.015, 8, chamfer=0), 0xE8C050, at=(x + 0.24, y + 0.32, z), turn=(0, math.pi / 2, 0), vary=0)
    # The roof: a deck chair, beans on canes, and a crate of salad.
    chair = Nest(piece, (-0.95, top, 0.25), (0.35, 0, 0))
    for side in (-0.27, 0.27):
        chair.add(line([(side, 0.02, 0.42), (side, 0.5, -0.42)], 0.022), WOOD)
        chair.add(line([(side, 0.02, -0.3), (side, 0.36, 0.2)], 0.022), WOOD)
    seat = [(0.32, 0.32), (0.16, 0.14), (-0.08, 0.16), (-0.26, 0.34), (-0.4, 0.5)]
    for i, ((az, ay), (bz, by)) in enumerate(zip(seat, seat[1:])):
        long = math.hypot(bz - az, by - ay)
        for j, x in enumerate((-0.2, -0.1, 0, 0.1, 0.2)):
            chair.add(
                box(0.1, 0.015, long, chamfer=0), 0xC05A48 if j % 2 == 0 else CREAM, at=(x, (ay + by) / 2, (az + bz) / 2), turn=(0, math.atan2(by - ay, az - bz), 0), vary=0.02
            )
    for i, x in enumerate((-0.25, 0.1, 0.45)):
        piece.add(box(0.3, 0.2, 0.3), (0x7A6448, 0xB8543E, 0x4E8088)[i], at=(x, top + 0.1, -0.75), turn=(piece.jitter(0.2), 0, 0))
        add_plant(piece, (x, top + 0.2, -0.75), 0.17, (0xC8402E, None, 0xE0C050)[i], 4)
    add_stovepipe(piece, (1.25, height + 0.05, -0.55), 3.2)
    piece.mark("steam", (1.25, 3.2, -0.55))
    piece.mark("light", (door, 1.9, front + 0.5))
    return piece


def build_doors_home():
    """A cabin of doors and windows in every shade of rose, from houses that are gone. Half of its roof
    is windows too, lit from below. Only one of the doors opens, and the mat tells which."""
    piece = Piece("doorsHome")
    piece.paint = paint_home
    piece.occlusion = 0.6
    front, back = 1.05, -1.15
    half = 1.8
    low, high = 2.62, 3.05
    slope = math.atan2(high - low, front - back)
    # What is behind the doors, higher at the back.
    core = prism([(back + 0.05, 0), (front - 0.05, 0), (front - 0.05, low - 0.06), (back + 0.05, high - 0.06)], half * 2 - 0.1, 0)
    core.transform(Matrix(((0, 1, 0, -half + 0.05), (0, 0, 1, 0), (1, 0, 0, 0), (0, 0, 0, 1))))
    bmesh.ops.recalc_face_normals(core, faces=core.faces)
    piece.add(core, 0x8A5E58)
    roses = (0xE0A2AA, 0xC47C8A, 0xEAD0C4, 0xD08C9A, 0xE2B0B4)
    doors = [(-1.42, 0.7, 2.1), (-0.7, 0.68, 2.16), (0.02, 0.7, 2.08), (0.74, 0.7, 2.12), (1.43, 0.64, 2.02)]
    real = 2
    for i, (x, width, tall) in enumerate(doors):
        color = roses[i]
        lit = i in (0, 3)
        add_wall(piece, width, tall, 0.07, color, (x, tall / 2 + 0.04, front), "wood")
        face = front + 0.04
        shade = tuple(c * 0.84 for c in rgb(color))
        if lit:
            glass = 0.6 if i == 0 else width * 0.66
            piece.add(box(glass, 0.9, 0.02, chamfer=0), WARM, at=(x, 1.45, face), glow=1.15)
            if i == 0:
                # One clear pane, for whoever sits behind it.
                for y in (0.985, 1.915):
                    piece.add(box(glass + 0.06, 0.04, 0.05, chamfer=0), color, at=(x, y, face + 0.02))
                for dx in (-glass / 2, glass / 2):
                    piece.add(box(0.04, 0.95, 0.05, chamfer=0), color, at=(x + dx, 1.45, face + 0.02))
                add_shark(piece, (x, 1.4, face + 0.012))
            else:
                piece.add(box(glass, 0.42, 0.02, chamfer=0), 0x8A6A9A, at=(x, 1.21, face + 0.012), glow=0.75)
                piece.add(box(0.035, 0.9, 0.03, chamfer=0), color, at=(x, 1.45, face + 0.02))
                for y in (1.2, 1.55):
                    piece.add(box(glass, 0.035, 0.03, chamfer=0), color, at=(x, y, face + 0.02))
            piece.add(box(width * 0.66, 0.5, 0.025, chamfer=0), shade, at=(x, 0.55, face))
        elif i == 1:
            for px in (-0.15, 0.15):
                for y, h in ((0.5, 0.62), (1.15, 0.45), (1.72, 0.5)):
                    piece.add(box(0.21, h, 0.025, chamfer=0), shade, at=(x + px, y, face))
        elif i == real:
            piece.add(cylinder(0.17, 0.17, 0.025, 8, chamfer=0), WARM, at=(x, 1.62, face), turn=(0, math.pi / 2, 0), glow=1.3)
            piece.add(ring(0.17, 0.03, 8, 4), 0xA85E68, at=(x, 1.62, face + 0.01), turn=(0, math.pi / 2, 0))
            piece.add(box(0.44, 0.75, 0.025, chamfer=0), shade, at=(x, 0.72, face))
        else:
            for y in (0.42, 0.85, 1.28, 1.7):
                piece.add(box(width * 0.7, 0.3, 0.025, chamfer=0), shade, at=(x, y, face))
        piece.add(ball(0.045), 0xD0B060, at=(x + width * 0.38, 1.02, face + 0.04))
        # Seams between them, stopped with laths.
        if i:
            piece.add(box(0.05, 2.1, 0.04, chamfer=0), 0x7A5048, at=(x - width / 2 - 0.02, 1.05, front + 0.03))
    # Windows laid on their sides above the doors.
    x = -half + 0.05
    for i, width in enumerate((0.95, 0.6, 1.1, 0.75)):
        glass = (WARM, 0xFFC070, WARM, 0xF09060)[i]
        piece.add(box(width - 0.12, 0.26, 0.03, chamfer=0), glass, at=(x + width / 2, 2.4, front + 0.01), glow=1.15)
        frame = (CREAM, 0xA85E68, CREAM, 0x6E8E8C)[i]
        for dx in (0.04, width - 0.04):
            piece.add(box(0.07, 0.4, 0.07, chamfer=0.01), frame, at=(x + dx, 2.4, front + 0.02))
        for y in (2.235, 2.565):
            piece.add(box(width - 0.02, 0.06, 0.07, chamfer=0.01), frame, at=(x + width / 2, y, front + 0.02))
        x += width + 0.02
    # The sides are doors too, taller towards the back.
    for side in (-1, 1):
        for i in range(3):
            z = back + 0.4 + i * 0.7
            tall = high - (z - back) * math.tan(slope) - 0.12
            add_wall(piece, 0.06, tall, 0.67, roses[(i * 2 + side) % 5], (side * half, tall / 2, z), "wood")
    # The roof, seen most of all: greenhouse windows on the left, whatever kept rain out on the right.
    roof = Nest(piece, (0, (low + high) / 2 + 0.02, (front + back) / 2), (0, slope, 0))
    length = math.hypot(front - back, high - low) + 0.3
    split = -0.1
    roof.add(box(half * 2 + 0.24, 0.06, length), 0x9A6A74, at=(0, 0, 0))
    for i in range(2):
        for j in range(2):
            w, d = (split + half + 0.05) / 2, (length - 0.1) / 2
            cx, cz = -half - 0.02 + w * (i + 0.5), -length / 2 + 0.05 + d * (j + 0.5)
            frame = (CREAM, 0xE0A2AA, 0x8AB0B4, CREAM)[i + j * 2]
            for n in range(4):
                bright = piece.random.uniform(0.7, 1.05)
                px, pz = (n % 2 - 0.5) * w * 0.46, (n // 2 - 0.5) * d * 0.46
                roof.add(box(w * 0.42, 0.02, d * 0.42, chamfer=0), 0xFFA850, at=(cx + px, 0.045, cz + pz), glow=bright * 0.55)
            for dx, dz, bw, bd in ((-0.47, 0, 0.08, d), (0.47, 0, 0.08, d), (0, -0.47, w, 0.08), (0, 0.47, w, 0.08), (0, 0, 0.05, d), (0, 0, w, 0.05)):
                roof.add(box(bw, 0.05, bd, chamfer=0), frame, at=(cx + dx * w, 0.06, cz + dz * d))
    # Plants press against the glass from inside.
    for px, pz, size in ((-1.5, 0.85, 0.16), (-1.32, 0.6, 0.11), (-0.45, -0.72, 0.15), (-0.3, -0.45, 0.1), (-0.62, 0.9, 0.1)):
        roof.add(cylinder(size, size, 0.008, 6, chamfer=0), 0x4E7030, at=(px, 0.057, pz), glow=0.2)
    patches = [
        (0.42, -0.65, 0.95, 1.15, 0xD8A0A8), (1.35, -0.62, 1.0, 1.2, 0xBC7C88), (0.4, 0.55, 0.9, 1.3, 0xC48C94), (1.33, 0.5, 1.05, 1.25, 0xE2B4B4),
        (0.9, 0.05, 0.6, 0.55, 0x6E9AA4),
    ]
    for i, (px, pz, w, d, color) in enumerate(patches):
        roof.add(box(w, 0.04, d, chamfer=0.008), color, at=(px, 0.045 + i * 0.008, pz), turn=(piece.jitter(0.05), 0, 0), vary=0.03, info={"wall": "wood"})
        for nx in (-0.42, 0.42):
            for nz in (-0.42, 0.42):
                roof.add(box(0.035, 0.012, 0.035, chamfer=0), 0x5A4A44, at=(px + nx * w, 0.07 + i * 0.008, pz + nz * d))
    # Bricks and a tyre keep the sheets down when it blows.
    roof.add(ring(0.25, 0.085, 10, 5), 0x4A4C50, at=(1.32, 0.15, 0.62))
    roof.add(box(0.24, 0.1, 0.12), 0xA8604A, at=(0.3, 0.14, 0.85), turn=(0.5, 0, 0))
    pipe = roof.spot((0.75, 0.06, -0.75))
    add_stovepipe(piece, pipe, 3.2 + 0.25)
    piece.mark("steam", (pipe.x, 3.45, pipe.z))
    # The real door: a mat, a step, a lamp, and slippers rather than boots.
    door = doors[real][0]
    add_doormat(piece, (door, 0, front + 0.38), 0x5E7E84, 0xD8C8A0, 0.04)
    add_lamp(piece, (door, 2.2, front + 0.05))
    add_tins(piece, (-1.05, 0.34, front + 0.06), 1.2, (0xE8E0D0, 0xD87090, 0xE8E0D0, 0xD87090))
    add_boots(piece, (0.62, 0, front + 0.22), 0.2, 0x4E7A8A)
    # A rose, trained up the corner.
    stem = [(1.66, 0, front + 0.16), (1.72, 0.7, front + 0.12), (1.6, 1.4, front + 0.1), (1.7, 2.1, front + 0.1), (1.45, 2.62, front + 0.1)]
    piece.add(cylinder(0.17, 0.2, 0.3, 8), 0xB8BCB4, at=(1.66, 0.15, front + 0.2))
    piece.add(line(stem, 0.025, 3), 0x5E5A38)
    for i, (px, y, z) in enumerate([*stem[1:], (1.62, 1.05, front + 0.12), (1.68, 1.78, front + 0.1), (1.05, 2.72, front + 0.08)]):
        add_plant(piece, (px, y - 0.08, z), 0.14 + 0.02 * (i % 2), 0xE07888, 2)
    piece.mark("light", (door, 1.9, front + 0.5))
    return piece


# Small things around the cabins.


def build_bench():
    """A plank on two beer crates, with a cushion, a folded blanket and somebody's cup of tea."""
    piece = Piece("bench")
    for x, color in ((-0.6, 0xB8543E), (0.6, 0x4E8088)):
        piece.add(box(0.36, 0.38, 0.32), color, at=(x, 0.19, 0), turn=(x * 0.12, 0, 0))
        for y in (0.13, 0.27):
            piece.add(box(0.3, 0.06, 0.34, chamfer=0), tuple(c * 0.55 for c in rgb(color)), at=(x, y, 0), turn=(x * 0.12, 0, 0))
    piece.add(box(1.75, 0.07, 0.42), 0xA88660, at=(0, 0.415, 0), turn=(0.02, 0, 0))
    piece.add(box(1.7, 0.2, 0.05), 0x967450, at=(0, 0.78, -0.2), turn=(0, -0.12, 0))
    for x in (-0.65, 0.65):
        piece.add(box(0.07, 0.5, 0.05), 0x7E6244, at=(x, 0.63, -0.21), turn=(0, -0.12, 0))
    piece.add(scaled(box(0.42, 0.42, 0.36, chamfer=0.02), 1, 0.28, 1), 0xCC9A48, at=(-0.52, 0.505, 0.0), turn=(0.12, 0, 0))
    for i, color in enumerate((0xA8606A, 0xD8C8A8, 0x5E8A8E)):
        piece.add(box(0.36 - i * 0.02, 0.045, 0.32), color, at=(0.55, 0.475 + i * 0.045, -0.02), turn=(-0.1, 0, 0))
    piece.add(cylinder(0.045, 0.05, 0.1, 7, chamfer=0), 0xE0D8C4, at=(0.12, 0.5, 0.06))
    piece.add(cylinder(0.038, 0.038, 0.01, 7, chamfer=0), 0x7A4A28, at=(0.12, 0.548, 0.06))
    return piece


def build_bucket_plants():
    """A sunflower that has outgrown its bucket, tomatoes on canes, and herbs in a cooking pot, with the
    watering can that keeps them all going."""
    piece = Piece("bucketPlants")
    for x, z, low, high, tall, color in ((-0.42, -0.05, 0.15, 0.19, 0.34, 0x5E8E9A), (0.2, -0.12, 0.17, 0.21, 0.32, 0xC87848)):
        piece.add(cylinder(low, high, tall, 9), color, at=(x, tall / 2, z))
        piece.add(cylinder(high - 0.03, high - 0.03, 0.02, 9, chamfer=0), 0x5A4436, at=(x, tall, z))
    piece.add(cylinder(0.17, 0.17, 0.18, 9), 0xB8BCB4, at=(-0.08, 0.09, 0.32))
    add_plant(piece, (-0.08, 0.16, 0.32), 0.15, 0xC8B8E0, 4)
    # The sunflower faces the camera, or the light.
    stem = [Vector(p) for p in ((-0.42, 0.34, -0.05), (-0.45, 0.8, -0.07), (-0.4, 1.2, -0.03), (-0.38, 1.3, 0.02))]
    sway = Sway((-0.42, 0.34, -0.05), 0.03, 0.6)
    piece.add(line(stem, 0.024, 4), 0x5E8A4A, sway=sway)
    head = Nest(piece, stem[-1], (0, 0.75, 0))
    for i in range(10):
        a = math.tau * i / 10
        head.add(
            box(0.17, 0.015, 0.09, chamfer=0), 0xE8B838, at=(math.cos(a) * 0.17, 0.01 * (i % 2), math.sin(a) * 0.17), turn=(-a, 0, 0), sway=sway
        )
    head.add(cylinder(0.12, 0.1, 0.05, 9, chamfer=0.01), 0x6A4426, at=(0, 0.02, 0), sway=sway)
    for y, side in ((0.65, 1), (0.88, -1)):
        leaf = Nest(piece, (-0.44 + side * 0.13, y, 0.02), (0, 0.3, side * 0.35))
        leaf.add(scaled(ball(0.13), 1.1, 0.14, 0.7), LEAVES[1], sway=sway)
    for x, z in ((0.1, -0.2), (0.3, -0.18), (0.2, 0.0)):
        bar(piece, (x, 0.3, z), (0.2, 1.15, -0.12), 0.012, 0xA88660, sides=3)
    for y, size in ((0.42, 0.2), (0.64, 0.17), (0.84, 0.13)):
        piece.add(scaled(ball(size), 1, 0.8, 1), piece.random.choice(LEAVES), at=(0.2, y, -0.12), turn=(y * 7, 0, 0), vary=0.1)
        for i in range(2):
            a = 0.6 + i * 1.5 + y
            piece.add(ball(0.05), 0xD04A32, at=(0.2 + math.cos(a) * size * 0.9, y + 0.04, -0.12 + math.sin(a) * size * 0.9))
    can = Nest(piece, (0.52, 0, 0.28), (-0.5, 0, 0))
    can.add(cylinder(0.13, 0.11, 0.22, 8), 0xD0A848, at=(0, 0.11, 0))
    can.add(line([(0.1, 0.07, 0), (0.27, 0.26, 0)], 0.02), 0xD0A848)
    can.add(cylinder(0.02, 0.05, 0.05, 6, chamfer=0), 0xB88C3E, at=(0.285, 0.275, 0), turn=(0, 0, -0.75))
    can.add(line([(-0.1, 0.06, 0), (-0.21, 0.16, 0), (-0.12, 0.3, 0), (0.06, 0.25, 0)], 0.014), 0xB88C3E)
    return piece


def build_toy_boat():
    """A child's harbour: a zinc tub of the glowing sea, and a boat with a paper sail in it."""
    piece = Piece("toyBoat")
    wall = [(0.4, 0), (0.5, 0.3), (0.54, 0.31), (0.53, 0.33), (0.47, 0.32), (0.38, 0.04)]
    piece.add(lathe([(0, 0), *wall, (0, 0.04)], 12), 0xA4B0B0)
    for i in range(12):
        a, b = math.tau * i / 12, math.tau * (i + 1) / 12
        for n, (inner, outer) in enumerate(((0, 0.24), (0.24, 0.462))):
            bright = piece.random.uniform(0.3, 0.6) + (0.15 if n == 0 else 0)
            piece.add(sector(inner, outer, a, b, 0.235), mix(rgb(0x1E8A5C), rgb(0x52D08A), piece.random.random()), glow=bright)
    for x in (-0.55, 0.55):
        piece.add(ring(0.07, 0.014, 6, 3), 0x7E8A8A, at=(x, 0.24, 0), turn=(math.pi / 2, math.pi / 2, 0))
    boat = Nest(piece, (0.04, 0.24, 0.03), (0.5, 0, 0.06))
    sway = Sway(boat.spot((0, -0.1, 0)), 0.09, 0.8)
    hull = prism([(-0.22, -0.085), (0.1, -0.085), (0.27, 0), (0.1, 0.085), (-0.22, 0.085)], 0.1, 0.01)
    boat.add(hull, 0xC2503C, sway=sway)
    boat.add(prism([(-0.19, -0.06), (0.09, -0.06), (0.2, 0), (0.09, 0.06), (-0.19, 0.06)], 0.012, 0), 0xD8C498, at=(0, 0.1, 0), sway=sway)
    boat.add(line([(0.02, 0.1, 0), (0.02, 0.55, 0)], 0.012, 4), WOOD, sway=sway)
    sail = bmesh.new()
    corners = [(0.0, 0.17), (-0.21, 0.19), (0.0, 0.53)]
    faces = [[sail.verts.new((x, y, z)) for x, y in corners] for z in (0.006, -0.006)]
    sail.faces.new(faces[0])
    sail.faces.new(faces[1])
    bmesh.ops.recalc_face_normals(sail, faces=sail.faces)
    sail.faces.ensure_lookup_table()
    for face, z in zip(sail.faces, (1, -1)):
        face.normal_update()
        if face.normal.z * z < 0:
            face.normal_flip()
    boat.add(sail, 0xF0E0C0, glow=0.3, sway=sway)
    boat.add(box(0.09, 0.05, 0.012, chamfer=0), 0xE0B040, at=(0.07, 0.54, 0), sway=sway)
    # The next one of the fleet, folded from paper, waits on the deck.
    paper = Nest(piece, (0.62, 0, 0.42), (-0.6, 0, 0))
    paper.add(prism([(-0.17, 0), (0, -0.06), (0.17, 0), (0, 0.06)], 0.07, 0), 0xE8E0CC)
    paper.add(cylinder(0.075, 0, 0.15, 4, chamfer=0), 0xDCD4C0, at=(0, 0.13, 0))
    return piece


def build_rain_barrel():
    """A blue barrel under a downpipe, which comes from the eaves of the cabin behind it: a gutter's end
    at 2.4 m. Bricks under it, a ladle on it."""
    piece = Piece("rainBarrel")
    for x in (-0.14, 0.14):
        piece.add(box(0.2, 0.12, 0.4), 0xA8685A, at=(x, 0.06, 0), turn=(x * 0.5, 0, 0))
    body = [(0, 0), (0.25, 0), (0.31, 0.22), (0.325, 0.42), (0.31, 0.64), (0.27, 0.84), (0.225, 0.84), (0.225, 0.76), (0, 0.76)]
    piece.add(lathe(body, 12), 0x4E7E9C, at=(0, 0.12, 0), vary=0.02)
    for y, radius in ((0.24, 0.315), (0.6, 0.317)):
        piece.add(ring(radius, 0.018, 12, 3), 0xB0B4AC, at=(0, 0.12 + y, 0))
    piece.add(cylinder(0.225, 0.225, 0.01, 12, chamfer=0), 0x6EA0B0, at=(0, 0.91, 0))
    pipe = [(0.02, 1.06, -0.02), (0.03, 1.28, -0.16), (0.03, 1.36, -0.24), (0.03, 2.3, -0.24)]
    piece.add(line(pipe, 0.055, 6), 0xB4B8AC)
    for y in (1.5, 2.05):
        piece.add(cylinder(0.075, 0.075, 0.05, 6, chamfer=0), 0x9A6A48, at=(0.03, y, -0.24))
    piece.add(cylinder(0.055, 0.12, 0.16, 6, chamfer=0), 0xB4B8AC, at=(0.03, 2.36, -0.24))
    piece.add(line([(0.1, 0.92, 0.1), (0.26, 1.02, 0.2), (0.36, 1.04, 0.26)], 0.012, 3), 0x7E8284)
    piece.add(cylinder(0.03, 0.02, 0.09, 6, chamfer=0), 0xC0A060, at=(0, 0.36, 0.34), turn=(0, math.pi / 2, 0))
    # A frog has moved in.
    piece.add(scaled(ball(0.06), 1.1, 0.8, 1.2), 0x7AA848, at=(-0.2, 1.0, 0.13))
    for x in (-0.23, -0.17):
        piece.add(ball(0.02), 0xE0D890, at=(x, 1.05, 0.17))
    return piece


PIECES = [
    build_conduit,
    build_deckhouse,
    build_container_home,
    build_doors_home,
    build_bench,
    build_bucket_plants,
    build_toy_boat,
    build_rain_barrel,
]
