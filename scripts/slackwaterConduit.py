"""The conduit in the middle of Slackwater Row, and the small things around the cabins of `slackwaterHomes.py`.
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
    cover,
    cylinder,
    line,
    mix,
    ramp,
    ring,
    rgb,
    sag,
    value_noise,
)
from wornBuildings import OAK, RUST, block, drop_unseen, pin, start_building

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
        if options.get("surface"):
            # Before it is turned, or its grain won't follow it.
            cover(shape, self.piece.starts)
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

# The strongest colours around, as this is what everybody looks for.
CRANE = (0.92, 0.65, 0.22)
CRANE_WORN = (0.83, 0.56, 0.23)
STEEL = (0.46, 0.50, 0.49)
COPPER = (0.75, 0.46, 0.29)
VERDIGRIS = (0.38, 0.62, 0.53)
HOLE = 0.8
PLAIN = {"plain": True}
# What was wound by hand from what the sea gave back.
WOUND = {"wound": True, "strength": 0.4}


def paint_conduit(piece, part, at, _normal, color, middle):
    """Chipped paint, face by face, and rust from below. Copper is green where it stays wet."""
    info = piece.infos[part]
    if info.get("plain"):
        return color
    if info.get("wound"):
        return mix(color, VERDIGRIS, 0.7 * ramp(0.05, 0.4, value_noise(middle, 2.4, 31)))
    chipped = ramp(0.25, 0.5, value_noise(middle, 5.0, 3))
    rust = 0.4 * chipped + 0.35 * ramp(0.5, 0.0, at.y)
    return mix(color, RUST, rust)


def weather_conduit(piece, part, at, _normal):
    return piece.infos[part].get("strength", 0.8), 0.6 * ramp(0.3, 0.0, at.y)


def add_coil(piece, x, z, height):
    """Copper wound around a post, humming, with a glass cap that glows."""
    piece.add(pin(0.17, 0.1, 8, 0.15), STEEL, at=(x, 0.05, z), surface="metal")
    piece.add(pin(0.085, height, 6), 0x4A4C50, at=(x, height / 2, z))
    count = round((height - 0.25) / 0.12)
    for i in range(count):
        piece.add(ring(0.115, 0.052, 8, 3), COPPER, at=(x + piece.jitter(0.008), 0.18 + i * 0.12, z), turn=(0, piece.jitter(0.05), 0), vary=0.12, info=WOUND, surface="metal", smooth=True)
    piece.add(pin(0.14, 0.05, 8, 0.11), 0xB8B4A4, at=(x, height - 0.03, z))
    piece.add(ball(0.09), 0x5CFF9C, at=(x, height + 0.07, z), glow=1.3)


def add_hung_ring(piece, y, radius, thickness, coils, turn=0.0):
    """A steel ring around the light, with copper sleeves, and lamps between them."""
    piece.add(ring(radius, thickness, 16, 5), 0x8A9290, at=(0, y, 0), surface="metal", smooth=True)
    for i in range(coils):
        a = turn + math.tau * i / coils
        piece.add(
            pin(thickness * 1.9, radius * 0.42, 7),
            COPPER,
            at=(math.cos(a) * radius, y, math.sin(a) * radius),
            turn=(-a, math.pi / 2, 0),
            vary=0.1,
            info=WOUND,
            surface="metal",
        )
        for end in (-1, 1):
            b = a + end * 0.24
            piece.add(
                pin(thickness * 2.3, 0.035, 7),
                0xB8B4A4,
                at=(math.cos(b) * radius, y, math.sin(b) * radius),
                turn=(-b, math.pi / 2, 0),
            )
        c = a + math.pi / coils
        piece.add(ball(thickness * 1.35), BLOOM_LIT, at=(math.cos(c) * radius, y, math.sin(c) * radius), turn=(0.35, 0, 0), glow=1.8)


def add_hole(piece):
    """The hole that somebody cut in the deck, with a raised rim, and the sea shining in it."""
    rng = piece.random
    sides = 14
    for i in range(sides):
        a, b = math.tau * i / sides, math.tau * (i + 1) / sides
        piece.add(
            wedge(HOLE + 0.035, HOLE + 0.17, a, b, 0.3 + rng.uniform(-0.05, 0.06)), STEEL, vary=0.1, surface="metal"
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
            nest.add(panel, 0xB8703E if other else 0x9CA49C, info={"plain": True, "strength": 0.6}, vary=0.09, surface="metal")
    nest.add(ring(0.7, 0.022, 12, 3), 0x6E7674, at=(0, 0.24, 0))
    for x, z in ((0.26, 0.24), (-0.3, 0.22), (0, -0.4)):
        nest.add(line([(x * 1.7, 0.2, z * 1.7), (0, 0.62, 0)], 0.016, 3), IRON)
    nest.add(pin(0.07, 0.16, 6, 0.1), 0x9A5A3A, at=(0, 0.64, 0))
    nest.add(ball(0.05), BLOOM_LIT, at=(0, 0.53, 0), glow=2)
    nest.add(pin(0.12, 0.16, 6, 0.08), IRON, at=(0, -0.1, 0))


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
    nest.add(body, grey, surface="metal")
    slope = math.atan2(0.2, 0.38)
    panel = Nest(piece, nest.spot((0, 0.735, 0.11)), (yaw, slope, 0))
    panel.add(block(1.05, 0.02, 0.36), 0x56666A)
    lit = {0: 0xFFB040, 3: BLOOM_LIT, 5: 0xFF5A3A, 8: BLOOM_LIT, 10: 0xFFB040, 12: BLOOM_LIT}
    for i in range(14):
        x, z = -0.44 + (i % 7) * 0.095, -0.08 + (i // 7) * 0.13
        color = lit.get(i)
        panel.add(block(0.06, 0.035, 0.07), color or 0xB8B09A, at=(x, 0.02, z), glow=1.6 if color else 0)
    # The big lever.
    panel.add(block(0.12, 0.03, 0.24), 0x2E3234, at=(0.36, 0.02, 0))
    panel.add(line([(0.36, 0.02, 0.02), (0.36, 0.2, -0.06)], 0.018), IRON)
    panel.add(ball(0.05), 0xC04A34, at=(0.36, 0.22, -0.07), vary=0)
    screen = Nest(piece, nest.spot((-0.2, 1.04, -0.12)), (yaw + 0.12, -0.5, 0))
    screen.add(block(0.58, 0.48, 0.32), cream, info=PLAIN)
    screen.add(block(0.4, 0.32, 0.2), cream, at=(0, 0, -0.24), info=PLAIN)
    screen.add(block(0.46, 0.35, 0.03), 0x0E5A3C, at=(-0.02, 0.03, 0.16), glow=0.8)
    wave = [(-0.21, 0), (-0.13, 0.01), (-0.09, 0.11), (-0.04, -0.1), (0.01, 0.07), (0.05, 0), (0.17, 0.0)]
    screen.add(line([(x, y + 0.03, 0.18) for x, y in wave], 0.013, 3), 0xB0FFD0, glow=2.4)
    screen.add(block(0.16, 0.12, 0.012), 0xE0C860, at=(0.24, -0.2, 0.17), turn=(0, 0, 0.15))
    duck = Nest(piece, nest.spot((-0.1, 1.33, -0.2)), (yaw - 0.5, 0, 0))
    duck.add(scaled(ball(0.1), 1.25, 0.8, 0.9), 0xF0C030, at=(0, 0.03, 0), info=PLAIN, vary=0)
    duck.add(ball(0.065), 0xF0C030, at=(0.07, 0.14, 0), info=PLAIN, vary=0)
    duck.add(block(0.07, 0.025, 0.05), 0xD8702C, at=(0.14, 0.13, 0), info=PLAIN)
    nest.add(pin(0.05, 0.11, 7, 0.055), 0xB05A4A, at=(0.42, 0.875, -0.19), info=PLAIN)
    nest.add(pin(0.04, 0.01, 7), 0x3A2618, at=(0.42, 0.93, -0.19))


def add_batteries(piece, at, yaw):
    """Car batteries on a pallet, wired together with jump leads."""
    nest = Nest(piece, at, (yaw, 0, 0))
    for z in (-0.2, 0, 0.2):
        nest.add(block(0.85, 0.07, 0.14), OAK[0], at=(0, 0.045, z), vary=0.12, surface="wood")
    tops = []
    for i, color in enumerate((0x4A5A66, 0x5C4A48, 0x4A5A66, 0x54604E)):
        x, z = -0.2 + (i % 2) * 0.4, -0.13 + (i // 2) * 0.27
        nest.add(block(0.34, 0.24, 0.2), color, at=(x, 0.2, z), turn=(piece.jitter(0.12), 0, 0), info=PLAIN)
        nest.add(block(0.35, 0.04, 0.21), 0xB0AC9C, at=(x, 0.31, z), info=PLAIN)
        for end, pole in ((-0.1, 0xC04434), (0.1, 0x2E3236)):
            nest.add(pin(0.03, 0.06, 5, 0.025), pole, at=(x + end, 0.345, z), info=PLAIN)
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
        # One that the wind tore out was sewn in again, from a coat.
        nest.add(bm, colors[i % len(colors)] if i != 1 else (0.36, 0.52, 0.58), info=PLAIN, vary=0.04, surface="canvas", smooth=True)
    nest.add(pin(0.02, 0.1, 5, 0.01), IRON, at=(0, 0.06, 0))


def add_washing_machine(piece, at, turn):
    """The crane's counterweight, which is a washing machine."""
    nest = Nest(piece, at, turn)
    nest.add(box(0.56, 0.6, 0.5, chamfer=0.02), 0xC4C8C2, info=PLAIN, vary=0.02, surface="metal")
    nest.add(ring(0.17, 0.035, 10, 4), 0x8A9494, at=(0, -0.04, 0.255), turn=(0, math.pi / 2, 0), info=PLAIN)
    nest.add(pin(0.16, 0.02, 10), 0x3A5560, at=(0, -0.04, 0.255), turn=(0, math.pi / 2, 0))
    nest.add(block(0.5, 0.09, 0.02), 0x6A8A94, at=(0, 0.22, 0.251), info=PLAIN)
    for x in (-0.16, 0.16):
        nest.add(block(0.05, 0.63, 0.53), 0xB05A34, at=(x, 0, 0), info=PLAIN, surface="canvas")


def add_floor_cable(piece, points, color, radius=0.045):
    """A cable over the deck, down through a plate at its end."""
    piece.add(line(points, radius, 4), color, vary=0.05, info=PLAIN)
    x, _, z = points[-1]
    piece.add(pin(0.17, 0.025, 8), 0x8A8274, at=(x, 0.0125, z), info=PLAIN, surface="metal")
    piece.add(pin(0.075, 0.05, 6), 0x3A3A3C, at=(x, 0.03, z), info=PLAIN)


def build_conduit():
    """A homemade rig around a hole in the deck, where a column of light comes up from the sea: a crane
    that holds a ring of coils over it, scaffolding with a second ring and a dish, coils, batteries, and
    the desk where rifts are opened, with room for one of the team beside it."""
    piece = start_building("conduit", paint_conduit, weather_conduit)
    add_hole(piece)
    # The crane, whose arm reaches over the middle, with its weight behind it.
    mast = Vector((-1.12, 0, -0.78))
    reach = Vector((1.12, 0, 0.78)).normalized()
    piece.add(block(0.62, 0.08, 0.62), STEEL, at=(mast.x, 0.04, mast.z), turn=(0.6, 0, 0), surface="metal")
    add_truss(piece, mast, mast + Vector((0, 4.05, 0)), 0.36, 9, CRANE)
    arm = mast + Vector((0, 4.18, 0))
    add_truss(piece, arm - reach * 0.95, arm + reach * 1.6, 0.27, 7, CRANE)
    piece.add(block(0.46, 0.12, 0.46), CRANE_WORN, at=(mast.x, 4.05, mast.z), turn=(0.6, 0, 0), surface="metal")
    yaw = math.atan2(reach.x, reach.z)
    back = arm - reach * 0.78
    add_washing_machine(piece, (back.x, 3.72, back.z), (yaw - 0.9, 0, 0))
    # The hook, and three chains to the upper ring.
    hook = Vector((0, 4.0, 0))
    piece.add(pin(0.1, 0.07, 8), 0x9A5A3A, at=(0, 4.03, 0), turn=(yaw, 0, math.pi / 2))
    for i in range(3):
        a = 0.4 + math.tau * i / 3
        bar(piece, hook, (math.cos(a) * 0.58, 3.38, math.sin(a) * 0.58), 0.018, IRON, sides=3)
    add_hung_ring(piece, 3.35, 0.58, 0.05, 4, 0.8)
    # Scaffolding: two poles to the right, one at the front left, that carry the lower ring.
    ring_height = 2.25
    add_hung_ring(piece, ring_height, 0.98, 0.065, 6, 0.3)
    poles = [(1.18, -0.92, 3.05), (1.5, 0.1, 2.9), (-1.12, 0.92, 2.55)]
    for x, z, height in poles:
        piece.add(pin(0.13, 0.04, 6), STEEL, at=(x, 0.02, z), surface="metal")
        piece.add(pin(0.05, height, 6), CRANE, at=(x, height / 2, z), turn=(0, piece.jitter(0.012), piece.jitter(0.012)), vary=0.08)
        out = Vector((x, 0, z)).normalized() * 0.98
        bar(piece, (x, ring_height - 0.02, z), (out.x, ring_height, out.z), 0.04, CRANE_WORN)
        piece.add(block(0.15, 0.12, 0.15), STEEL, at=(x, ring_height, z), turn=(math.atan2(x, z), 0, 0), surface="metal")
    inner = mast + reach * 0.42
    bar(piece, (mast.x, ring_height, mast.z), (inner.x, ring_height, inner.z), 0.05, CRANE_WORN)
    (ax, az, _), (bx, bz, _), _ = poles
    for low, high, thick in ((0.45, 1.9, 0.028), (1.9, 0.45, 0.032)):
        bar(piece, (ax, low, az), (bx, high, bz), thick, CRANE_WORN)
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
    drop_unseen(piece)
    return piece


# Small things around the cabins.

CREAM = 0xCFC4A4
WOOD = 0x8E6E4C
LEAVES = (0x5E8A4A, 0x6E9A52, 0x4E7A48)


def add_plant(piece, at, size, blossom=None, count=3):
    """Leaves in a clump, and blossoms where the camera sees them."""
    rng = piece.random
    x, y, z = at
    piece.add(scaled(ball(size), 1.1, 0.85, 1), rng.choice(LEAVES), at=(x, y + size * 0.6, z), turn=(rng.uniform(0, 6), 0, 0), vary=0.15)
    for i in range(count if blossom else 0):
        a = 0.5 + math.tau * i / count + rng.uniform(-0.3, 0.3)
        spot = (x + math.cos(a) * size * 0.7, y + size * rng.uniform(1.05, 1.4), z + math.sin(a) * size * 0.65)
        piece.add(ball(size * 0.36), blossom, at=spot, vary=0.08)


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
    build_bench,
    build_bucket_plants,
    build_toy_boat,
    build_rain_barrel,
]
