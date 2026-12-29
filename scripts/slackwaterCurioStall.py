"""The curio stall of Slackwater Row, in the yard's south-east corner, for `npm run models:slackwater`.

Half a lifeboat stands on its end, midnight blue inside, and whoever deals here has hung it full of things from the rifts,
each of them a little wrong. Everything has been rowed here, so ropes hold it together, and only what is for sale is polished.
"""

import math

import bmesh
from mathutils import Vector

from slackwaterKit import LAMP_SWAY, ROPE, Sway, ball, cylinder, line, mix, ramp, ring, sag, value_noise
from slackwaterTrades import WINDOW, box, fish, hoop, loft, new_piece, sheet, slab, weather
from wornShapes import MENDED, POST, add_grime, add_lashing, board

LIFEBOAT = 3.3
LEAN = 0.35
STRAKES = 10

MIDNIGHT = ((0.29, 0.36, 0.72), (0.26, 0.33, 0.67), (0.23, 0.29, 0.61), (0.21, 0.26, 0.56), (0.19, 0.24, 0.52))
HULL_BLUE = (0.27, 0.37, 0.66)
BONE = (0.74, 0.69, 0.58)
CREAM = (0.82, 0.76, 0.63)
RIB = (0.36, 0.42, 0.72)
SHELF = (0.60, 0.50, 0.37)
VELVET = (0.42, 0.33, 0.66)
GOLD = (0.97, 0.82, 0.32)
BRASS = (0.82, 0.65, 0.34)
RED = (0.71, 0.28, 0.22)
CORK = (0.66, 0.48, 0.32)
STRING = (0.62, 0.55, 0.42)


def half_width(t):
    """How wide the lifeboat is inside, from its cut middle at 0 to its bow at 1."""
    return 1.14 * math.sqrt(max(0.0, 1 - max(0.0, (t - 0.3) / 0.7) ** 1.8)) ** 1.4


def lifeboat(grow):
    """Its hull, from west to east and from the bow down, standing and leaning back."""

    def point(u, v):
        # Its planks end just before they would meet in one point.
        t, a = min(0.985, 1 - v), math.pi * (u - 0.5)
        wide = half_width(t)
        deep = 0.95 * (wide / 1.14) ** 0.7 + grow
        return ((wide + grow) * math.sin(a), t * LIFEBOAT, -0.1 - deep * math.cos(a) - LEAN * t)

    return point


def paint(piece, part, at, normal, color, middle):
    info = piece.infos[part]
    if "velvet" in info:
        # It has lain in the sun on top, and dust stays in its folds.
        value = 1 + 0.14 * value_noise(at, 2.3, 5) + 0.12 * ramp(0.6, 1.0, normal.y)
        return tuple(c * value for c in mix(color, (0.55, 0.47, 0.62), 0.25 * ramp(0.0, 0.4, value_noise(at, 1.7, 9))))
    color = weather(piece, part, at, normal, color, middle)
    if "inside" in info:
        # Darker towards the back, where the shelves keep the light away.
        color = tuple(c * (1.08 - 0.2 * ramp(-0.4, -1.1, at.z)) for c in color)
    if "outside" in info:
        # Where it lay on beaches, the paint has come off down to the wood.
        bare = ramp(0.12, 0.42, value_noise(at, 1.5, 21) + 0.25 * ramp(1.0, 0.0, at.y))
        color = mix(color, (0.55, 0.48, 0.40), 0.6 * bare)
    return add_grime(color, at)


def weathering(piece, part, at, _normal):
    info = piece.infos[part]
    return info.get("strength", 1.0), info.get("damp", 0.6 * ramp(0.22, 0.0, at.y))


POLISHED = {"strength": 0.08, "damp": 0.35}


def polished(piece, shape, color, **more):
    """What is for sale is smooth and clean."""
    piece.add(shape, color, info=POLISHED, surface="metal", smooth=True, **more)


def add_lifeboat(piece):
    inside, outside = lifeboat(0), lifeboat(0.055)
    for strake in range(STRAKES):

        def planked(u, v, strake=strake):
            """Each strake lies over the edge of the one before, on both sides from the keel."""
            x, y, z = outside((strake + u) / STRAKES, v)
            lap = 0.026 * (u if strake < STRAKES / 2 else 1 - u)
            a = math.pi * ((strake + u) / STRAKES - 0.5)
            return (x + lap * math.sin(a), y, z - lap * math.cos(a))

        shade = MIDNIGHT[min(strake, STRAKES - 1 - strake)]
        piece.add(
            sheet(lambda u, v, strake=strake: inside((strake + u) / STRAKES, v), 1, 8, back=False),
            shade,
            vary=0.04,
            info={"inside": True, "strength": 0.7},
            surface="wood",
        )
        for top, bottom, color in ((0, 3, HULL_BLUE), (3, 5, BONE), (5, 8, HULL_BLUE)):
            shape = sheet(lambda u, v: planked(1 - u, v), 1, 8, top=top, bottom=bottom, back=False)
            piece.add(shape, color, vary=0.05, info={"outside": True}, surface="wood")
    # Its ribs, which the shelves rest on.
    for v in (0.24, 0.44, 0.62, 0.8, 0.95):
        ribbed = lifeboat(-0.025)
        points = [ribbed(0.03 + 0.94 * i / 10, v) for i in range(11)]
        piece.add(line(points, 0.024, 4), RIB, vary=0.05, info={"inside": True}, surface="wood")
    edge = [outside(0, 1 - i / 14) for i in range(15)] + [outside(1, i / 14) for i in range(1, 15)]
    piece.add(hoop(edge, 0.075, 7), CREAM, info={"outside": True}, surface="wood", smooth=True)
    # The bow's fitting, by which it was once hoisted.
    x, y, z = outside(0.5, 0)
    piece.add(ring(0.07, 0.018, 10, 5), BRASS, at=(0, y + 0.1, z + 0.02), turn=(0, math.pi / 2, 0), surface="metal", smooth=True, info={"strength": 0.5})
    for side in (-1, 1):
        piece.add(board(0.3, 0.2, 0.8, piece.random), POST, at=(side * 1.02, 0.1, -0.55), turn=(0, 0, side * 0.12), surface="wood")
        piece.add(board(0.26, 0.12, 0.66, piece.random), MENDED, at=(side * 1.0, 0.25, -0.52), turn=(side * 0.1, 0, side * 0.1), surface="wood")
    add_grab_line(piece, outside)
    # Stars, painted by hand.
    for i in range(38):
        u, v = piece.random.uniform(0.12, 0.88), piece.random.uniform(0.1, 0.64)
        size = 0.024 + 0.016 * (i % 3)
        at = Vector(inside(u, v)) + Vector((0, 0, 0.03))
        piece.add(build_star(size), 0xF0D890, at=at, turn=(-math.pi * (u - 0.5) * 0.9, 0, piece.jitter(0.5)), glow=1.0)


def build_star(size):
    """With four points, flat, facing +z."""
    shape = bmesh.new()
    shape.faces.new([shape.verts.new((math.cos(a) * r, math.sin(a) * r, 0)) for a, r in ((math.pi * k / 4, size * (0.43 if k % 2 else 1)) for k in range(8))])
    return shape


def add_grab_line(piece, outside):
    """What people in the water held on to: a rope that hangs in loops along the edge, with a cork in each."""
    for side in (0, 1):
        spots = [Vector(outside(side, v)) + Vector(((side * 2 - 1) * 0.07, 0, 0.02)) for v in (0.16, 0.36, 0.56, 0.76, 0.93)]
        for high, low in zip(spots, spots[1:]):
            out = Vector((side * 2 - 1, 0, 0)) * 0.13
            loop = [high.lerp(low, t) + out * math.sin(math.pi * t) - Vector((0, 0.09 * math.sin(math.pi * t), 0)) for t in (i / 6 for i in range(7))]
            piece.add(line(loop, 0.015, 4), ROPE, vary=0.05, surface="canvas", smooth=True)
            way = (loop[4] - loop[2]).normalized()
            cork = cylinder(0.036, 0.036, 0.13, 7, chamfer=0.01)
            turn = Vector((0, 1, 0)).rotation_difference(way).to_matrix().to_4x4()
            bmesh.ops.transform(cork, matrix=turn, verts=cork.verts)
            piece.add(cork, CORK if side else RED, at=loop[3], vary=0.12, surface="wood")
        for spot in spots:
            piece.add(ring(0.03, 0.011, 6, 3), BRASS, at=spot, turn=(0, math.pi / 2, 0.4), surface="metal")


def add_shelf(piece, y, depth):
    """Two boards that never matched, tied to the ribs. Returns where things stand on it."""
    t = y / LIFEBOAT
    front = -0.18 - LEAN * t
    wide = half_width(t) * 2 - 0.2
    for i, (share, color) in enumerate(((0.56, SHELF), (0.44, MENDED))):
        deep = depth * share
        z = front - deep / 2 - (depth * 0.56 if i else 0)
        piece.add(board(wide - 0.05 * i, 0.045, deep - 0.012, piece.random), color, at=(piece.jitter(0.015), y - 0.0235, z), turn=(piece.jitter(0.012), 0, 0), vary=0.08, surface="wood")
    for side in (-1, 1):
        x = side * (wide / 2 - 0.09)
        piece.add(line([(x, y - 0.05, front + 0.004), (x + side * 0.02, y - 0.05, front - depth + 0.04)], 0.012, 4), ROPE, surface="canvas")
        add_lashing(piece, (x, y - 0.025, front - 0.035), 0.034, 2, turn=(0, 0, math.pi / 2))
    return (y, front - 0.14)


def add_jar(piece, at, color, glow=1.0):
    """What is in it shines."""
    x, y, z = at
    piece.add(cylinder(0.078, 0.085, 0.15, 10, chamfer=0), color, at=(x, y + 0.082, z), glow=glow)
    piece.add(cylinder(0.085, 0.06, 0.03, 10, chamfer=0), color, at=(x, y + 0.172, z), glow=glow * 0.7)
    piece.add(cylinder(0.064, 0.058, 0.05, 9, chamfer=0.008), CORK, at=(x, y + 0.208, z), surface="wood")
    piece.add(ring(0.066, 0.008, 8, 3), STRING, at=(x, y + 0.187, z), turn=(0, 0.05, 0))


def add_teapot(piece, at):
    """With two spouts, and no handle to pour with."""
    x, y, z = at
    pink = (0.88, 0.69, 0.75)
    body = [(-0.135, 0, 0.045, 0.045), (-0.1, 0, 0.09, 0.09), (-0.035, 0, 0.118, 0.118), (0.035, 0, 0.118, 0.118), (0.1, 0, 0.09, 0.09), (0.135, 0, 0.045, 0.045)]
    polished(piece, loft(body, 10), pink, at=(x, y + 0.115, z))
    polished(piece, cylinder(0.068, 0.03, 0.045, 9, chamfer=0), (0.72, 0.47, 0.55), at=(x, y + 0.24, z))
    polished(piece, ball(0.022), GOLD, at=(x, y + 0.275, z))
    for side in (-1, 1):
        spout = [(x + side * 0.1, y + 0.08, z), (x + side * 0.165, y + 0.105, z), (x + side * 0.21, y + 0.15, z), (x + side * 0.245, y + 0.205, z)]
        polished(piece, line(spout, 0.024, 6), pink)


def add_clock(piece, at):
    """With five hands, none of which agree."""
    x, y, z = at
    back = (0, math.pi / 2 - 0.3, 0)
    polished(piece, cylinder(0.2, 0.2, 0.08, 16, chamfer=0.012), BRASS, at=(x, y + 0.21, z), turn=back)
    piece.add(cylinder(0.17, 0.17, 0.02, 16, chamfer=0), 0xE8F0DC, at=(x, y + 0.225, z + 0.042), turn=back, glow=0.5)
    for i, a in enumerate((0.3, 1.5, 2.6, 4.1, 5.2)):
        long = 0.14 if i % 2 else 0.09
        hand = box(0.02, long, 0.01, chamfer=0)
        bmesh.ops.translate(hand, verts=hand.verts, vec=(0, long / 2, 0))
        piece.add(hand, 0x3A2A3A, at=(x, y + 0.23, z + 0.06), turn=(0, -0.3, a), info={"lies": True})
    for side in (-1, 1):
        polished(piece, ball(0.05), BRASS, at=(x + side * 0.11, y + 0.42, z - 0.05))
        piece.add(line([(x + side * 0.1, y + 0.05, z), (x + side * 0.13, y, z + 0.02)], 0.014, 4), BRASS, surface="metal")


def add_duck(piece, at, yaw=0.0):
    """A bath duck with a head at each end."""
    x, y, z = at
    yellow = (0.92, 0.75, 0.26)
    along = Vector((math.cos(yaw), 0, -math.sin(yaw)))
    body = [(-0.135, 0.02, 0.03, 0.04), (-0.09, 0.005, 0.066, 0.086), (-0.03, 0, 0.078, 0.104), (0.03, 0, 0.078, 0.104), (0.09, 0.005, 0.066, 0.086), (0.135, 0.02, 0.03, 0.04)]
    polished(piece, loft(body, 9), yellow, at=(x, y + 0.078, z), turn=(yaw, 0, 0))
    for side in (-1, 1):
        head = Vector((x, y + 0.19, z)) + along * side * 0.11
        polished(piece, ball(0.07), yellow, at=head)
        piece.add(box(0.06, 0.022, 0.06, chamfer=0), 0xE0642C, at=head + along * side * 0.08, turn=(yaw, 0, 0))
        for eye in (-1, 1):
            piece.add(ball(0.011), 0x22242C, at=head + along * side * 0.045 + Vector((0, 0.025, 0)) + along.cross(Vector((0, 1, 0))) * eye * 0.05)


def add_stairs(piece, at):
    """A little staircase up to a door that has no house."""
    x, y, z = at
    for i in range(5):
        tall = 0.05 * (i + 1)
        piece.add(box(0.06, tall, 0.14, chamfer=0), (0.85, 0.80, 0.70), at=(x - 0.12 + i * 0.06, y + tall / 2, z), vary=0.04)
    piece.add(box(0.03, 0.2, 0.14, chamfer=0), RED, at=(x + 0.17, y + 0.33, z))
    piece.add(box(0.012, 0.15, 0.1, chamfer=0), 0x8AF0C0, at=(x + 0.15, y + 0.33, z), glow=1.6)
    piece.add(ball(0.01), GOLD, at=(x + 0.142, y + 0.32, z + 0.03))


def add_telephone(piece, at):
    """Its receiver is a fish."""
    x, y, z = at
    polished(piece, cylinder(0.14, 0.09, 0.1, 9, chamfer=0.01), RED, at=(x, y + 0.05, z))
    piece.add(cylinder(0.06, 0.06, 0.02, 10, chamfer=0), CREAM, at=(x, y + 0.07, z + 0.11), turn=(0, 1.0, 0))
    for i in range(6):
        a = math.tau * i / 8
        piece.add(ball(0.008), 0x3A2A3A, at=(x + math.cos(a) * 0.036, y + 0.074 + math.sin(a) * 0.02, z + 0.122 - math.sin(a) * 0.03))
    piece.add(fish(0.38), (0.45, 0.71, 0.78), at=(x, y + 0.14, z), turn=(0.1, -0.9, 0), info=POLISHED, surface="metal")
    cord = [(x - 0.1, y + 0.05, z - 0.02), (x - 0.17, y + 0.02, z + 0.04), (x - 0.2, y + 0.07, z + 0.03), (x - 0.15, y + 0.13, z)]
    piece.add(line(cord, 0.009, 4), 0x3A2A3A)


def add_globe(piece, at):
    """A snow globe with a house under water, where a light is still on."""
    x, y, z = at
    piece.add(cylinder(0.14, 0.12, 0.07, 11, chamfer=0.01), POST, at=(x, y + 0.035, z), surface="wood")
    polished(piece, ring(0.115, 0.014, 12, 4), BRASS, at=(x, y + 0.075, z))
    glass = bmesh.new()
    bmesh.ops.create_uvsphere(glass, u_segments=10, v_segments=7, radius=0.15)
    piece.add(glass, 0x4C9CC8, at=(x, y + 0.2, z), glow=0.45)
    piece.add(box(0.055, 0.055, 0.03, chamfer=0), WINDOW, at=(x, y + 0.2, z + 0.14), glow=2.4)


def add_curio_table(piece, x, z):
    """With a velvet cloth that has stars along its hem, a tray of bright stones, and a mirror in which there is only the sea."""
    width, top = 1.45, 0.78
    for i in range(3):
        deep = 0.62 / 3
        piece.add(board(width + piece.jitter(0.04), 0.06, deep - 0.012, piece.random), SHELF, at=(x + piece.jitter(0.02), top - 0.03, z + (i - 1) * deep), vary=0.1, surface="wood")
    for dx in (-width / 2 + 0.1, width / 2 - 0.1):
        for dz in (-0.23, 0.23):
            foot = (x + dx + math.copysign(0.035, dx), 0, z + dz + piece.jitter(0.02))
            piece.add(line([foot, (x + dx, top - 0.06, z + dz)], 0.045, 4), POST, vary=0.1, surface="wood")

    def spread(u, v):
        """Over the table and down its front, in folds that open towards the hem."""
        down = max(0, v - 0.5) * 2
        y = top + 0.018 - 0.42 * down ** 1.15 - 0.02 * math.sin(u * 9 + 1) * down
        ahead = z - 0.33 + 0.7 * min(1, v * 2)
        fold = (0.034 * math.sin(u * 27) + 0.018 * math.sin(u * 43 + 1)) * down
        return (x + (u - 0.5) * (width - 0.16 + 0.05 * down), y + 0.012 * math.sin(math.pi * min(1, v * 2)) * math.sin(u * 7), ahead + 0.05 * down + fold)

    piece.add(sheet(spread, 22, 6, 0.012, back=False), VELVET, vary=0, info={"velvet": True}, surface="canvas", smooth=True)
    hem = [Vector(spread(i / 24, 0.985)) + Vector((0, 0, 0.004)) for i in range(25)]
    piece.add(line(hem, 0.011, 4), GOLD, surface="canvas", smooth=True)
    for i in range(7):
        at = Vector(spread((i + 0.5) / 7, 0.86)) + Vector((0, 0, 0.018))
        piece.add(build_star(0.045), GOLD, at=at, turn=(0, -0.1, piece.jitter(0.4)), info={"lies": True})
    top += 0.03
    tray = (x - 0.36, z + 0.04)
    piece.add(box(0.5, 0.016, 0.36, chamfer=0), POST, at=(tray[0], top + 0.008, tray[1]), surface="wood")
    for dx, dz, wide, deep in ((0, -0.18, 0.52, 0.02), (0, 0.18, 0.52, 0.02), (-0.25, 0, 0.02, 0.338), (0.25, 0, 0.02, 0.338)):
        piece.add(box(wide, 0.045, deep, chamfer=0), SHELF, at=(tray[0] + dx, top + 0.022, tray[1] + dz), surface="wood")
    for i, color in enumerate((0x7CF0B0, 0xF090B0, 0xF0D070, 0x80C0FF, 0xC890F0, 0x7CF0B0)):
        at = (x - 0.51 + (i % 3) * 0.15, top + 0.05, z - 0.04 + (i // 3) * 0.16)
        piece.add(ball(0.045), color, at=at, glow=1.2)
    polished(piece, ring(0.15, 0.02, 14, 5), BRASS, at=(x + 0.12, top + 0.018, z - 0.02))
    piece.add(cylinder(0.14, 0.14, 0.02, 14, chamfer=0), 0x40C890, at=(x + 0.12, top + 0.021, z - 0.02), glow=0.9)
    polished(piece, line([(x + 0.15, top + 0.018, z + 0.14), (x + 0.165, top + 0.02, z + 0.22), (x + 0.19, top + 0.02, z + 0.33)], 0.02, 6), BRASS)
    add_duck(piece, (x + 0.47, top, z + 0.05), 0.5)


def add_charm(piece, hook, drop, shape, color, turn=(0, 0, 0)):
    """Something small that turns on a thread."""
    hook = Vector(hook)
    swing = Sway(hook, LAMP_SWAY * 1.3, 0.8 + piece.random.uniform(-0.2, 0.3))
    piece.add(line([hook, hook - Vector((0, drop, 0))], 0.005, 3), STRING, sway=swing)
    piece.add(shape, color, at=hook - Vector((0, drop, 0)), turn=turn, info=POLISHED, surface="metal", sway=swing)


def add_bow(piece):
    """What hangs in the bow: a small moon, which somebody has mended with a plaster, charms, and lights of every colour."""
    hook = Vector((0, 3.15, -0.42))
    swing = Sway(hook, LAMP_SWAY, 0.5)
    piece.add(line([hook, hook - Vector((0, 0.4, 0))], 0.008, 3), BRASS, sway=swing)
    moon = hook - Vector((0, 0.55, 0))
    globe = bmesh.new()
    bmesh.ops.create_icosphere(globe, subdivisions=2, radius=0.17)
    piece.add(globe, 0xE8F0FF, at=moon, glow=1.4, sway=swing)
    for i, turn in enumerate((0.5, -0.9)):
        piece.add(box(0.16, 0.04, 0.02, chamfer=0), 0xD8A080, at=moon + Vector((0.03, 0.09, 0.14 + 0.006 * i)), turn=(0.2, -0.6, turn), sway=swing)
    key = slab([(-0.012, 0), (0.012, 0), (0.012, -0.12), (0.05, -0.12), (0.05, -0.145), (0.012, -0.145), (0.012, -0.17), (-0.012, -0.17)], 0.012)
    add_charm(piece, (-0.42, 2.8, -0.24), 0.24, key, GOLD)
    add_charm(piece, (0.38, 2.84, -0.3), 0.3, fish(0.2), (0.45, 0.71, 0.78), turn=(0.4, 0, 0))
    wire = [Vector(lifeboat(0.0)(u, v)) + Vector((0, -0.05, 0.07)) for u, v in ((0.01, 0.5), (0.01, 0.38), (0.01, 0.27), (0.02, 0.17), (0.98, 0.17), (0.99, 0.27), (0.99, 0.38), (0.99, 0.5))]
    bright = (0xFFB060, 0x7CF0B0, 0xF090B0, 0x80C0FF)
    count = 0
    for a, b in zip(wire, wire[1:]):
        hung = sag(a, b, 0.06, 4)
        piece.add(line(hung, 0.006, 3), 0x2A2A34)
        for at in hung[1:4:2]:
            piece.add(ball(0.03), bright[count % 4], at=at - Vector((0, 0.035, 0)), glow=2.0)
            count += 1


def build_curio_stall():
    """Half a lifeboat on its end, midnight blue inside, with shelves of things from the rifts."""
    piece = new_piece("curioStall")
    piece.paint = paint
    piece.weathering = weathering
    add_lifeboat(piece)
    spots = [add_shelf(piece, y, depth) for y, depth in ((0.82, 0.62), (1.36, 0.42), (1.88, 0.34))]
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
    polished(piece, ring(0.13, 0.034, 14, 6), GOLD, at=(-0.55, y + 0.15, z), turn=(0, math.pi / 2 - 0.3, 0))
    add_jar(piece, (-0.24, y, z - 0.02), 0x70C8F0)
    add_jar(piece, (0.02, y, z), 0xF0B070)
    add_telephone(piece, (0.42, y, z))
    add_bow(piece)
    # The dealer stands on the other side, where people come from.
    add_curio_table(piece, 0.5, 0.72)
    piece.mark("light", (0, 1.8, 0))
    piece.mark("person", (-0.85, 0, 0.55))
    return piece


PIECES = [build_curio_stall]
