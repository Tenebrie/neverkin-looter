"""Innsmouth, the bar of Slackwater Row, in the superstructure of an old car ferry that lists, and what
stands on its terrace. Built from the shapes of `slackwaterKit.py`, for `npm run models:slackwater`.

The game's camera looks down steeply (57 degrees), so the ferry's side and the deck above it are cut
away over the counter, and the sign leans back to face the camera.
"""

import math

import bmesh
from mathutils import Matrix, Vector

from slackwaterKit import (
    IRON,
    LAMP_SWAY,
    ROPE,
    Piece,
    Sway,
    ball,
    bevel,
    box,
    cut,
    cylinder,
    disc,
    facing_up,
    line,
    mix,
    ramp,
    ring,
    sag,
    steps,
    streak,
    value_noise,
)

WINE = 0x924A5C
DARK_WINE = 0x6A3A42
BRASS = 0xB48C46
FERRY_WHITE = 0xB8B2A4
RUST_RUN = (0.46, 0.25, 0.15)
WOOD = 0x86633F
PALE_WOOD = 0x9C8058
CABLE = 0x1E1E20
WARM = 0xFFB35C
CREAM = 0xFFD9A0

# How far the ferry lists: down to the east. Raised, so that its floor stays above the deck there.
LIST = Matrix.Translation((0, 0.26, 0)) @ Matrix.Rotation(math.radians(-4), 4, "Z")
ROOF = 2.7
BAND = 0.8
# The cut in the ferry's side, from west to east, and how far north the deck above is gone.
CUT_WEST, CUT_EAST, CUT_BACK = -2.3, 3.6, -0.6


def prism(outline, bottom, top, chamfer=0.02):
    """An outline of (x, z) points seen from above, pulled up from `bottom` to `top`."""
    bm = bmesh.new()
    low = [bm.verts.new((x, bottom, z)) for x, z in outline]
    high = [bm.verts.new((x, top, z)) for x, z in outline]
    bm.faces.new(low)
    bm.faces.new(high)
    for i in range(len(outline)):
        j = (i + 1) % len(outline)
        bm.faces.new((low[i], low[j], high[j], high[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bevel(bm, chamfer)


def lathe(profile, segments=6):
    """Turned around the up axis from (radius, height) points, from the bottom up, closed at both ends."""
    bm = bmesh.new()
    rings = [
        [
            bm.verts.new((radius * math.cos(a), height, radius * math.sin(a)))
            for a in (math.tau * i / segments for i in range(segments))
        ]
        for radius, height in profile
    ]
    for here, there in zip(rings, rings[1:]):
        for i in range(segments):
            j = (i + 1) % segments
            bm.faces.new((here[i], here[j], there[j], there[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def turned(turn):
    """The rotation that `Piece.add` makes of (yaw, pitch, roll)."""
    return (
        Matrix.Rotation(turn[0], 4, "Y") @ Matrix.Rotation(turn[1], 4, "X") @ Matrix.Rotation(turn[2], 4, "Z")
    )


def add_listing(piece, shape, color, at=(0, 0, 0), turn=(0, 0, 0), **rest):
    """As `Piece.add`, for what leans with the ferry."""
    bmesh.ops.transform(shape, matrix=LIST @ Matrix.Translation(at) @ turned(turn), verts=shape.verts)
    piece.add(shape, color, **rest)


def lean(at):
    """Where a point of the ferry ends up when it lists."""
    return tuple(LIST @ Vector(at))


# Salvaged letters: strokes between points in a box one high, how wide it is, its colour and its size.
# The S is dark, which leaves INN MOUTH.
LETTERS = (
    ("I", 0.1, ((0.05, 0, 0.05, 1),), WARM, 1.0),
    ("N", 0.6, ((0, 0, 0, 1), (0, 1, 0.6, 0), (0.6, 0, 0.6, 1)), 0xFF6A58, 0.9),
    ("N", 0.52, ((0, 0, 0, 1), (0, 1, 0.52, 0), (0.52, 0, 0.52, 1)), CREAM, 1.06),
    ("S", 0.5, ((0.5, 1, 0, 1), (0, 1, 0, 0.5), (0, 0.5, 0.5, 0.5), (0.5, 0.5, 0.5, 0), (0.5, 0, 0, 0)), None, 0.94),
    ("M", 0.72, ((0, 0, 0, 1), (0, 1, 0.36, 0.35), (0.36, 0.35, 0.72, 1), (0.72, 1, 0.72, 0)), WARM, 0.92),
    ("O", 0.74, (), 0xFF8A70, 0.9),
    ("U", 0.5, ((0, 1, 0, 0.18), (0, 0.18, 0.14, 0), (0.14, 0, 0.36, 0), (0.36, 0, 0.5, 0.18), (0.5, 0.18, 0.5, 1)), CREAM, 0.96),
    ("T", 0.6, ((0, 1, 0.6, 1), (0.3, 1, 0.3, 0)), 0xFF6A58, 1.04),
    ("H", 0.54, ((0, 0, 0, 1), (0, 0.5, 0.54, 0.5), (0.54, 0, 0.54, 1)), WARM, 0.94),
)
CROOKED = (0.02, -0.04, 0.03, 0.09, -0.03, 0, 0.03, -0.05, 0.04)
LIFTED = (0.02, 0.06, 0, -0.03, 0.05, 0.02, 0, 0.04, 0)


def stroke(start, end, thickness, depth=0.0):
    """A bar in the plane facing south, from one point to another and a little past both, so that strokes
    join. Without a depth, only its front."""
    (x, y), (u, v) = start, end
    # A slanted one would stick out of the corners.
    past = thickness if x == u or y == v else thickness * 0.3
    length = math.hypot(u - x, v - y) + past
    if depth:
        bar = box(length, thickness, depth, chamfer=0)
    else:
        bar = bmesh.new()
        sides = ((-1, -1), (1, -1), (1, 1), (-1, 1))
        bar.faces.new([bar.verts.new((a * length / 2, b * thickness / 2, 0)) for a, b in sides])
    turn = Matrix.Rotation(math.atan2(v - y, u - x), 4, "Z")
    bmesh.ops.transform(bar, matrix=Matrix.Translation(((x + u) / 2, (y + v) / 2, 0)) @ turn, verts=bar.verts)
    return bar


def add_sign(piece, west, east, y, z, back=-0.55):
    """The letters side by side, on two rails, leaning back towards the camera's height."""
    gap = 0.32
    natural = sum(width * scale for _, width, _, _, scale in LETTERS) + gap * (len(LETTERS) - 1)
    size = (east - west) / natural
    lay = Matrix.Translation((0, y, z)) @ Matrix.Rotation(back, 4, "X")

    def add(shape, color, matrix=None, **rest):
        bmesh.ops.transform(shape, matrix=lay @ (matrix or Matrix()), verts=shape.verts)
        add_listing(piece, shape, color, **rest)

    for height in (0.22, 0.8):
        add(box(east - west + 0.3, 0.06, 0.05), IRON, Matrix.Translation(((west + east) / 2, height, -0.1)))
    x = west
    for i, (name, width, strokes, color, scale) in enumerate(LETTERS):
        scale *= size
        spot = (
            Matrix.Translation((x, LIFTED[i], 0)) @ Matrix.Rotation(CROOKED[i], 4, "Z") @ Matrix.Scale(scale, 4)
        )
        body = (0x6A4A30, DARK_WINE, 0x5A5650)[i % 3]
        for j, (a, b, c, d) in enumerate(strokes):
            # Each bar a little further out than the last, so that they never flicker where they cross.
            bar = spot @ Matrix.Translation((0, 0, j * 0.003))
            add(stroke((a, b), (c, d), 0.21, 0.12), body if color else 0x3A4448, bar, vary=0)
            face = bar @ Matrix.Translation((0, 0, 0.068))
            add(stroke((a, b), (c, d), 0.14), color or 0x56646A, face, vary=0, glow=1.9 if color else 0)
        if name == "O":
            # A life ring that somebody put a tube around.
            flat = spot @ Matrix.Translation((0.37, 0.5, 0)) @ Matrix.Rotation(math.pi / 2, 4, "X")
            add(ring(0.4, 0.13, 12, 4), 0xB4AEA0, flat, vary=0)
            add(ring(0.4, 0.06, 12, 4), color, flat @ Matrix.Translation((0, 0.115, 0)), glow=1.9)
        x += width * scale + gap * size


def paint_ferry(piece, part, at, normal, color, middle):
    look = piece.infos[part].get("look")
    if not look:
        return color
    upright = LIST.inverted()
    at, middle = upright @ at, upright @ middle
    if look == "hull":
        # Old ferry white over a wine red band, with rust that runs from the deck's edge and portholes.
        if middle.y < BAND:
            color = mix(color, (0.55, 0.27, 0.34), 0.95)
        along = at.x if abs(normal.z) > 0.5 else at.z
        rust = 0.0
        for start, height, length in piece.infos[part]["runs"]:
            rust = max(rust, streak(height - at.y, along - start, length, 0.2))
        rust = max(rust, ramp(0.1, 0.55, value_noise(at, 1.1, 4)) * 0.6, 0.6 * ramp(0.35, 0.0, at.y))
        color = mix(color, RUST_RUN, 0.8 * rust)
        return tuple(c * (1 + 0.06 * value_noise(at, 1.7, 11)) for c in color)
    # Decks: red paint, trodden off here and there.
    if normal.y > 0.8:
        bare = ramp(0.12, 0.5, value_noise(at, 0.9, 2))
        color = mix(color, (0.52, 0.42, 0.37), 0.7 * bare)
        return tuple(c * (1 + 0.1 * value_noise(at, 2.3, 8)) for c in color)
    return color


def add_hull(piece, outline, bottom, top, runs=()):
    shape = prism(outline, bottom, top)
    xs = [x for x, _ in outline]
    cut(shape, 1, [BAND, 1.45, 2.1] if bottom < BAND else [], lambda face: abs(face.normal.y) < 0.1)
    cut(shape, 0, steps(min(xs), max(xs), 0.4), lambda face: face.normal.z > 0.6)
    add_listing(piece, shape, FERRY_WHITE, vary=0.02, info={"look": "hull", "runs": runs})


def add_deck(piece, outline, y, size=0.6):
    """The painted deck on top of a part of the ferry, and its edge."""
    shape = prism(outline, y, y + 0.08)
    xs, zs = [x for x, _ in outline], [z for _, z in outline]
    cut(shape, 0, steps(min(xs), max(xs), size), facing_up)
    cut(shape, 2, steps(min(zs), max(zs), size), facing_up)
    add_listing(piece, shape, WINE, vary=0.02, info={"look": "deck"})


def add_porthole(piece, at, radius=0.3, yaw=0.0):
    facing = (yaw, math.pi / 2, 0)
    add_listing(piece, ring(radius, 0.065, 10, 4), BRASS, at=at, turn=facing)
    add_listing(piece, cylinder(radius, radius, 0.06, 10, chamfer=0), WARM, at=at, turn=facing, glow=1.5)


WEST_WING = ((-2.3, -2.5), (-2.3, 2.4), (-4.1, 2.4), (-4.95, 1.9), (-5.45, 1.0), (-5.5, -2.5))
EAST_WING = ((3.6, -2.5), (5.4, -2.5), (5.4, 2.1), (5.1, 2.4), (3.6, 2.4))
BRIDGE = ((-2.75, -2.4), (-2.75, -0.55), (-4.3, -0.55), (-4.9, -0.95), (-5.1, -1.6), (-5.1, -2.4))


def spread(outline, by):
    """The outline pushed outwards from its middle."""
    xs, zs = [x for x, _ in outline], [z for _, z in outline]
    x, z = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2
    wide, deep = max(xs) - x, max(zs) - z
    return [(x + (a - x) * (1 + by / wide), z + (b - z) * (1 + by / deep)) for a, b in outline]


def add_bottle(add, at, color, height=0.34, glow=0.0):
    x, y, z = at
    r = height * 0.15
    profile = ((r, 0), (r, height * 0.55), (r * 0.36, height * 0.74), (r * 0.36, height))
    add(lathe(profile, 5), color, at=(x, y, z), glow=glow)


def add_glass(add, at, full=True):
    x, y, z = at
    add(lathe(((0.04, 0), (0.052, 0.13)), 6), 0xD09A40 if full else 0xA8B4B0, at=(x, y, z), glow=0.35 if full else 0.1)
    if full:
        add(cylinder(0.05, 0.05, 0.03, 6, chamfer=0), 0xF0E4C8, at=(x, y + 0.14, z))


def add_railing(add, points, y, height=0.55):
    """A ship's railing, white, with two bars."""
    for x, z in points:
        add(line([(x, y, z), (x, y + height, z)], 0.028), 0xC8C2B4)
    for up in (height * 0.5, height):
        add(line([(x, y + up, z) for x, z in points], 0.024), 0xC8C2B4)


def add_cowl(add, x, y, z, yaw, size=1.0):
    """A ship's ventilator: a pipe that ends in a bell turned to the wind."""
    add(cylinder(0.13 * size, 0.13 * size, 0.55 * size, 8), 0xB8B2A4, at=(x, y + 0.27 * size, z))
    bell = lathe(((0.12 * size, -0.2 * size), (0.2 * size, -0.05 * size), (0.29 * size, 0.18 * size)), 8)
    add(bell, 0xC4BEB0, at=(x, y + 0.62 * size, z), turn=(yaw, 1.2, 0))
    mouth = disc(0.22 * size, 0.22 * size, 8, 0.185 * size)
    add(mouth, 0x4A2C34, at=(x, y + 0.62 * size, z), turn=(yaw, 1.2, 0))


def add_cat(add, x, y, z):
    """Curled up asleep, with its tail around it."""
    fur, pale = 0xA49CA0, 0xE0D8CC
    body = ball(1)
    bmesh.ops.scale(body, vec=(0.33, 0.17, 0.25), verts=body.verts)
    add(body, fur, at=(x, y + 0.13, z))
    add(ball(0.15), pale, at=(x + 0.22, y + 0.17, z + 0.17))
    for dx in (-0.09, 0.08):
        add(lathe(((0.06, 0), (0.008, 0.13)), 4), fur, at=(x + 0.22 + dx, y + 0.26, z + 0.11))
    curl = [(x + 0.36 * math.cos(a), y + 0.06, z + 0.3 * math.sin(a)) for a in (3.6, 3.0, 2.5, 2.0, 1.5)]
    add(line(curl, 0.05), fur)


def add_shelves(piece, add):
    """Behind the counter: bottles lit from behind, held by a wire on every shelf."""
    west, east, z = -1.95, 3.25, -1.12
    middle, width = (west + east) / 2, east - west
    # Panels that glow from the lamps under the shelves, unevenly.
    count = 12
    for i in range(count):
        glow = (0.55, 0.75, 0.62, 0.9, 0.7)[i % 5]
        x = west + (i + 0.5) * width / count
        add(box(width / count - 0.02, 1.75, 0.04, chamfer=0), 0xA8603C, at=(x, 1.6, -1.29), glow=glow)
    colors = (0x5E9A58, 0xD08A38, 0xB8463C, 0x6E9A9C, 0xE0C070, 0x7A8A3C, 0xA85A6C)
    for tier, y in enumerate((0.75, 1.3, 1.85)):
        add(box(width, 0.05, 0.3, chamfer=0.01), WOOD, at=(middle, y, z))
        x = west + 0.12
        while x < east - 0.1:
            if piece.random.random() < 0.86:
                color = piece.random.choice(colors)
                add_bottle(add, (x, y + 0.025, z), color, piece.random.uniform(0.28, 0.42), glow=0.8)
            x += piece.random.uniform(0.2, 0.34)
        add(line([(west, y + 0.15, z + 0.12), (east, y + 0.15, z + 0.12)], 0.01, 3), BRASS)
    for x in (west, middle, east):
        add(box(0.07, 2.2, 0.32, chamfer=0.01), DARK_WINE, at=(x, 1.3, z))


def add_stool(add, x, z, height, seat, color, legs=IRON):
    add(cylinder(0.2, 0.2, 0.08, 8), color, at=(x, height, z)) if seat == "round" else add(
        box(0.36, 0.07, 0.34), color, at=(x, height, z), turn=(0.3, 0, 0)
    )
    for a in (0.8, 2.4, 3.9, 5.5):
        foot = (x + 0.2 * math.cos(a), 0, z + 0.2 * math.sin(a))
        add(line([(x + 0.1 * math.cos(a), height, z + 0.1 * math.sin(a)), foot], 0.022), legs)


def add_counter(piece, add):
    west, east, z = -2.2, 1.75, 1.6
    middle, width = (west + east) / 2, east - west
    add(box(width, 1.0, 0.5), 0x80505A, at=(middle, 0.5, z))
    count = 6
    for i in range(count):
        x = west + (i + 0.5) * width / count
        add(box(width / count - 0.1, 0.7, 0.04), 0xA85868, at=(x, 0.55, z + 0.26))
    add(box(width + 0.14, 0.07, 0.68), PALE_WOOD, at=(middle, 1.04, z))
    add(box(width + 0.16, 0.05, 0.03, chamfer=0.008), BRASS, at=(middle, 1.04, z + 0.35))
    add(line([(west, 0.2, z + 0.4), (east, 0.2, z + 0.4)], 0.03), BRASS)
    top = 1.075
    # The taps.
    add(box(0.62, 0.09, 0.12), BRASS, at=(-1.4, top + 0.36, z - 0.05))
    for x in (-1.62, -1.18):
        add(cylinder(0.045, 0.045, 0.34, 6, chamfer=0), BRASS, at=(x, top + 0.17, z - 0.05))
    for x, color in ((-1.6, 0xB8463C), (-1.4, 0xD8CCB0), (-1.2, 0x5E9A58)):
        add(cylinder(0.025, 0.04, 0.2, 6, chamfer=0), color, at=(x, top + 0.5, z - 0.05))
    # Every glass has slid down to the low end, where somebody has put up a little fence.
    for x, dz, full in (
        (1.62, -0.2, True), (1.6, -0.05, False), (1.63, 0.1, True), (1.6, 0.22, False),
        (1.48, -0.12, False), (1.47, 0.05, True), (1.36, -0.02, False), (0.35, 0.18, True),
    ):
        add_glass(add, (x, top, z + dz), full)
    add(line([(1.76, top + 0.12, z - 0.3), (1.76, top + 0.12, z + 0.3)], 0.014), BRASS)
    for dz in (-0.3, 0, 0.3):
        add(line([(1.76, top, z + dz), (1.76, top + 0.13, z + dz)], 0.014), BRASS)
    add_bottle(add, (0.75, top, z - 0.15), 0x5E9A58, 0.4, glow=0.2)
    for x, height, seat, color in ((-1.6, 0.74, "round", 0xA85A5C), (-0.45, 0.68, "square", 0x9C8058), (0.75, 0.76, "round", 0x6A8A88)):
        add_stool(add, x, 2.3, height, seat, color)


def add_doorway(piece):
    """The way in, at the low end: a frame and a landing that somebody got level, with planks and wedges
    under everything that the ferry had tilted."""
    west, east, z = 2.15, 3.35, 2.42
    for i in range(5):
        piece.add(box(1.36, 0.05, 0.2, chamfer=0), (0x9C8058, 0x86704C, 0xA88C62)[i % 3], at=(2.74, 0.15, 1.62 + i * 0.22), vary=0.1)
    for x, count in ((2.2, 1), (3.3, 2)):
        for i in range(count):
            piece.add(box(0.26, 0.05, 1.0, chamfer=0), PALE_WOOD, at=(x, 0.03 + i * 0.055, 2.05), turn=(0.06 * i, 0, 0), vary=0.15)
    for x in (west, east):
        piece.add(box(0.13, 2.2, 0.13), WOOD, at=(x, 1.25, z))
    piece.add(box(1.62, 0.13, 0.17), WOOD, at=(2.75, 2.38, z))
    # Wedges between the level frame and the leaning side.
    for y, thick in ((0.7, 0.24), (1.4, 0.17), (2.05, 0.1)):
        piece.add(box(thick, 0.09, 0.2, chamfer=0), PALE_WOOD, at=(east + 0.05 + thick / 2, y, z - 0.02), turn=(0, 0, 0.12), vary=0.15)
    piece.add(box(0.95, 0.02, 0.55, chamfer=0), 0x7A5A48, at=(2.72, 0.185, 2.1))
    # A diver's helmet sits on it as the lantern.
    piece.add(ball(0.2), BRASS, at=(2.75, 2.56, z + 0.06))
    piece.add(cylinder(0.17, 0.19, 0.1, 8), BRASS, at=(2.75, 2.4, z + 0.06))
    piece.add(cylinder(0.12, 0.12, 0.06, 8, chamfer=0), CREAM, at=(2.75, 2.6, z + 0.23), turn=(0, 1.1, 0), glow=2.0)
    piece.add(ring(0.12, 0.03, 8, 4), 0x8A6A38, at=(2.75, 2.6, z + 0.235), turn=(0, 1.1, 0))


def add_boots(piece, x, z, color, yaw):
    """A pair of a dredger's boots, left outside."""
    for side in (-0.09, 0.09):
        spot = Matrix.Translation((x, 0, z)) @ Matrix.Rotation(yaw, 4, "Y") @ Matrix.Translation((side, 0, 0))
        for shape, at in ((box(0.13, 0.1, 0.28, chamfer=0), (0, 0.05, 0.06)), (cylinder(0.075, 0.09, 0.34, 6, chamfer=0), (0, 0.24, -0.03))):
            bmesh.ops.transform(shape, matrix=spot @ Matrix.Translation(at), verts=shape.verts)
            piece.add(shape, color)


def add_life_ring(add, at, radius=0.3):
    x, y, z = at
    add(ring(radius, 0.085, 12, 5), 0xC8C0B0, at=at, turn=(0, math.pi / 2, 0))
    for a in (0.8, 2.37, 3.94, 5.51):
        band = box(0.15, 0.19, 0.19, chamfer=0)
        add(band, 0xB04A48, at=(x + radius * math.cos(a), y + radius * math.sin(a), z), turn=(0, 0, a + math.pi / 2))


def add_funnel(add, x, z):
    """In the bar's colours, with a mug on it, and a cap that a storm has pushed askew."""
    add(cylinder(0.66, 0.54, 1.75, 12), WINE, at=(x, 3.6, z))
    add(cylinder(0.605, 0.585, 0.34, 12), BRASS, at=(x, 3.95, z))
    add(cylinder(0.72, 0.72, 0.1, 12), IRON, at=(x, ROOF + 0.1, z))
    add(cylinder(0.56, 0.56, 0.08, 12), 0xB8B2A4, at=(x, 4.45, z))
    add(cylinder(0.5, 0.5, 0.03, 10, chamfer=0), 0x2A2628, at=(x, 4.5, z))
    for a in (0.6, 2.7, 4.8):
        px, pz = 0.45 * math.cos(a), 0.45 * math.sin(a)
        add(line([(x + px, 4.4, z + pz), (x + px * 1.1 + 0.05, 4.76 - px * 0.3, z + pz)], 0.025), IRON)
    add(cylinder(0.72, 0.16, 0.24, 10), 0x7A6A5C, at=(x + 0.08, 4.86, z), turn=(0, 0.1, -0.3))
    # The mug.
    front = z + 0.6
    add(box(0.26, 0.26, 0.05, chamfer=0), 0xE0D4B8, at=(x - 0.04, 3.4, front + 0.0), turn=(0, -0.07, 0))
    add(box(0.34, 0.1, 0.07, chamfer=0), 0xF0E8D4, at=(x - 0.04, 3.57, front - 0.01), turn=(0, -0.07, 0))
    add(ring(0.09, 0.028, 8, 4), 0xE0D4B8, at=(x + 0.14, 3.41, front - 0.01), turn=(0, math.pi / 2, 0))


def build_innsmouth():
    """The bar: the ferry's west wing with its bridge, the cut with the counter, and the east wing with
    the funnel, all listing to the east. Only the doorway is level, and what hangs."""
    piece = Piece("innsmouth")
    piece.paint = paint_ferry
    piece.wet = lambda _piece, _part, _at, normal: 0.5 if normal.y > 0.9 else 0.1

    def add(shape, color, **rest):
        add_listing(piece, shape, color, **rest)

    middle, width = (CUT_WEST + CUT_EAST) / 2, CUT_EAST - CUT_WEST
    top = ROOF + 0.08
    add_hull(piece, WEST_WING, -0.85, ROOF, runs=((-3.8, 1.3, 0.9), (-2.85, 1.3, 0.7), (-4.6, 2.7, 1.2)))
    add_hull(piece, EAST_WING, -0.3, ROOF, runs=((4.0, 1.3, 0.8), (4.8, 2.7, 1.1)))
    add_deck(piece, spread(WEST_WING, 0.07), ROOF)
    add_deck(piece, spread(EAST_WING, 0.07), ROOF)
    # The bar's back wall, and the deck that is left above it, its edge still raw from the torch.
    add(box(width, ROOF, 1.2), DARK_WINE, at=(middle, ROOF / 2, -1.9))
    add_deck(piece, ((CUT_WEST, -2.5), (CUT_EAST, -2.5), (CUT_EAST, CUT_BACK), (CUT_WEST, CUT_BACK)), ROOF)
    for i in range(11):
        x = CUT_WEST + (i + 0.5) * width / 11
        add(box(width / 11 + 0.03, 0.1, piece.random.uniform(0.08, 0.24), chamfer=0), 0x9A5A3C, at=(x, ROOF + 0.02, CUT_BACK + 0.03), turn=(piece.jitter(0.2), 0, 0), vary=0.15)
    for x in (CUT_WEST - 0.02, CUT_EAST + 0.02):
        for i in range(6):
            add(box(piece.random.uniform(0.1, 0.22), 0.1, 0.54, chamfer=0), 0x9A5A3C, at=(x, ROOF + 0.045 + i % 2 * 0.006, CUT_BACK + 0.25 + i * 0.5), turn=(piece.jitter(0.12), 0, 0), vary=0.15)
    # The floor: boards, warm from the lamps.
    count = 15
    for i in range(count):
        x = CUT_WEST + (i + 0.5) * width / count
        glow = 0.3 + 0.12 * piece.random.random()
        add(box(width / count - 0.02, 0.6, 3.7, chamfer=0), (0x8A6A4A, 0x7E5E42, 0x947450)[i % 3], at=(x, -0.28, 0.55), glow=glow)
    add_shelves(piece, add)
    add_counter(piece, add)
    add_doorway(piece)
    # The bridge, with its lights on, and somebody's plant in the window.
    add_hull(piece, BRIDGE, ROOF, 4.2)
    add_deck(piece, spread(BRIDGE, 0.16), 4.2)
    for x, glow in ((-4.02, 1.2), (-3.5, 1.5), (-2.98, 1.3)):
        add(box(0.44, 0.62, 0.05, chamfer=0), WARM, at=(x, 3.6, -0.54), glow=glow)
    for x in (-4.28, -3.76, -3.24, -2.76):
        add(box(0.07, 0.74, 0.1, chamfer=0.01), 0xC8C2B4, at=(x, 3.6, -0.53))
    add(box(1.62, 0.07, 0.14), BRASS, at=(-3.52, 3.24, -0.5))
    add(box(0.5, 0.6, 0.05, chamfer=0), WARM, at=(-4.63, 3.6, -0.73), turn=(-math.atan2(0.4, 0.6), 0, 0), glow=1.2)
    add(cylinder(0.07, 0.09, 0.13, 6), 0xA86A4C, at=(-3.02, 3.34, -0.44))
    add(ball(0.13), 0x6A8A4A, at=(-3.02, 3.5, -0.42))
    # The mast, with a pennant.
    add(cylinder(0.05, 0.035, 0.95, 6), 0xC8C2B4, at=(-4.1, 4.7, -1.7))
    add(box(0.75, 0.05, 0.05), 0xC8C2B4, at=(-4.1, 4.85, -1.7))
    add(box(0.5, 0.1, 0.12), 0x9AA09C, at=(-3.4, 4.42, -1.6), turn=(0.5, 0, 0))
    add(cylinder(0.05, 0.05, 0.14, 6), IRON, at=(-3.4, 4.34, -1.6))
    add(ball(0.07), 0xFF5A48, at=(-4.45, 4.93, -1.7), glow=2.4)
    add_funnel(add, 4.5, -1.35)
    # The west deck: a skylight over a warm cabin, and the cat who has found it.
    add(box(1.15, 0.2, 0.95), 0xB8B2A4, at=(-3.5, top + 0.1, 1.05))
    add(box(0.98, 0.04, 0.78, chamfer=0), 0xE08838, at=(-3.5, top + 0.21, 1.05), glow=0.75)
    add(box(0.05, 0.05, 0.8, chamfer=0), 0xB8B2A4, at=(-3.5, top + 0.23, 1.05))
    add(box(1.0, 0.05, 0.05, chamfer=0), 0xB8B2A4, at=(-3.5, top + 0.23, 1.05))
    add_cat(add, -3.6, top + 0.24, 1.1)
    add_railing(add, ((-2.95, 2.3), (-4.08, 2.3), (-4.88, 1.82), (-5.35, 0.98), (-5.38, 0.0), (-5.4, -0.9)), top)
    add_cowl(add, -5.0, top, 0.2, 0.3)
    # The east deck: a cowl, and a crate with what might be a new S in it.
    add_cowl(add, 3.98, top, 0.35, -0.3, 1.15)
    add(box(0.6, 0.36, 0.45), 0x8A7050, at=(4.85, top + 0.18, 0.7), turn=(0.25, 0, 0))
    add(box(0.66, 0.06, 0.5, chamfer=0.01), 0x6A5844, at=(4.85, top + 0.2, 0.7), turn=(0.25, 0, 0))
    add_railing(add, ((3.75, 2.3), (5.05, 2.3), (5.3, 2.05), (5.32, 0.9), (5.32, -0.2)), top)
    for x in (-3.8, -2.85):
        add_porthole(piece, (x, 1.6, 2.42))
    add_porthole(piece, (-4.55, 1.6, 2.17), yaw=-math.atan2(0.5, 0.85))
    add_porthole(piece, (4.05, 1.6, 2.42), radius=0.26)
    add_life_ring(add, (4.72, 1.65, 2.47))
    # A plate from another ship, over a hole that nobody talks about.
    add(box(0.75, 0.5, 0.04), 0xA4B8B0, at=(-3.3, 0.62, 2.42), turn=(0, 0, 0.09))
    for x, y in ((-3.6, 0.42), (-3.02, 0.46), (-3.6, 0.78), (-3.03, 0.83)):
        add(box(0.05, 0.05, 0.03, chamfer=0), IRON, at=(x, y, 2.45))
    add_sign(piece, -2.4, 4.0, ROOF + 0.14, CUT_BACK + 0.08)
    # Two globes over the counter, plumb where everything else leans.
    for x in (-1.25, 1.3):
        hook = Vector(lean((x, ROOF, -0.1)))
        add(line([(x, ROOF + 0.05, -0.7), (x, ROOF, -0.08)], 0.025), IRON)
        swing = Sway(hook, LAMP_SWAY, 1)
        piece.add(line([hook, hook - Vector((0, 0.45, 0))], 0.012, 3), CABLE, sway=swing)
        piece.add(cylinder(0.12, 0.06, 0.09, 6), BRASS, at=hook - Vector((0, 0.45, 0)), sway=swing)
        piece.add(ball(0.15), CREAM, at=hook - Vector((0, 0.6, 0)), glow=2.0, sway=swing)
    # A pair of boots, and a lone one's friend.
    add_boots(piece, 3.95, 2.62, 0x8A8048, 0.1)
    add_boots(piece, 4.45, 2.66, 0x54707A, -0.25)
    piece.mark("light", (0, 1.9, 0))
    piece.mark("person", (-0.2, 0, 0.75))
    return piece


# The terrace.


def build_drum_table():
    """A cable drum on its side, with two glasses, a bottle and a candle in a tin."""
    piece = Piece("drumTable")
    piece.add(cylinder(0.5, 0.5, 0.07, 12), 0x86704C, at=(0, 0.035, 0))
    piece.add(cylinder(0.24, 0.24, 0.6, 8), 0x7A6448, at=(0, 0.37, 0))
    for y in (0.25, 0.36, 0.47):
        piece.add(ring(0.25, 0.04, 8, 4), 0xA85048, at=(0, y, 0), turn=(y * 9, 0, 0.05))
    piece.add(cylinder(0.62, 0.62, 0.07, 12), 0xA08660, at=(0, 0.7, 0))
    for x in (-0.36, -0.12, 0.12, 0.36):
        piece.add(box(0.014, 0.004, 2 * math.sqrt(0.6**2 - x * x), chamfer=0), 0x5C4A36, at=(x, 0.737, 0), vary=0)
    piece.add(cylinder(0.08, 0.08, 0.012, 6, chamfer=0), IRON, at=(0, 0.74, 0))
    add_glass(piece.add, (-0.33, 0.735, 0.2))
    add_glass(piece.add, (0.36, 0.735, 0.12), False)
    add_bottle(piece.add, (0.18, 0.735, -0.3), 0x5E9A58, 0.38, glow=0.15)
    piece.add(cylinder(0.07, 0.07, 0.09, 6, chamfer=0), 0xA8A498, at=(-0.05, 0.78, -0.02))
    piece.add(ball(0.05), WARM, at=(-0.05, 0.86, -0.02), glow=2.5)
    piece.mark("person", (0.1, 0, -1.2))
    return piece


def build_hatch_table():
    """A ship's hatch cover on two beer crates, in the middle of a card game that nobody won."""
    piece = Piece("hatchTable")
    for x, turn, color in ((-0.48, 0.12, 0xA85048), (0.48, -0.08, 0x6E8E8A)):
        piece.add(box(0.44, 0.5, 0.56), color, at=(x, 0.25, 0), turn=(turn, 0, 0))
        piece.add(box(0.3, 0.12, 0.02, chamfer=0), 0x3A3436, at=(x, 0.36, 0.285), turn=(turn, 0, 0))
        piece.add(box(0.46, 0.05, 0.58, chamfer=0.01), color, at=(x, 0.2, 0), turn=(turn, 0, 0), vary=0.15)
    piece.add(box(1.7, 0.09, 0.95), 0x8E9A94, at=(0, 0.55, 0))
    piece.add(box(1.5, 0.03, 0.75), 0xA4ACA2, at=(0, 0.6, 0))
    piece.add(line([(-0.66, 0.61, -0.1), (-0.66, 0.68, -0.1), (-0.66, 0.68, 0.1), (-0.66, 0.61, 0.1)], 0.018), BRASS)
    for i, (x, z, turn, color) in enumerate(((0.0, 0.02, 0.2, 0xE8E0CC), (0.1, 0.07, 0.7, 0xE8E0CC), (-0.12, -0.05, -0.4, 0xB8463C), (0.42, 0.26, 0.1, 0xB8463C), (0.5, 0.25, -0.2, 0xB8463C), (-0.3, 0.24, 0.3, 0xE8E0CC))):
        piece.add(box(0.09, 0.006, 0.13, chamfer=0), color, at=(x, 0.62 + i * 0.002, z), turn=(turn, 0, 0))
    add_glass(piece.add, (0.62, 0.615, -0.05))
    add_glass(piece.add, (-0.45, 0.615, -0.25))
    add_bottle(piece.add, (0.3, 0.615, -0.25), 0xD08A38, 0.36, glow=0.2)
    # Dinner: a fish, down to the bones.
    piece.add(cylinder(0.14, 0.17, 0.025, 8, chamfer=0), 0xD8D0C0, at=(-0.42, 0.63, 0.12))
    piece.add(box(0.18, 0.015, 0.015, chamfer=0), 0x8A8478, at=(-0.42, 0.65, 0.12))
    for dx in (-0.05, 0, 0.05):
        piece.add(box(0.012, 0.012, 0.09, chamfer=0), 0x8A8478, at=(-0.42 + dx, 0.65, 0.12))
    return piece


def build_bucket_stool():
    """A bucket upside down with a cushion tied on."""
    piece = Piece("bucketStool")
    piece.add(cylinder(0.22, 0.17, 0.4, 10), 0x9CB4AE, at=(0, 0.2, 0))
    piece.add(ring(0.225, 0.02, 10, 4), 0x9AA8A2, at=(0, 0.03, 0))
    piece.add(cylinder(0.2, 0.18, 0.09, 8, chamfer=0.02), 0xA85A5C, at=(0, 0.45, 0))
    return piece


def build_wood_stool():
    piece = Piece("woodStool")
    add_stool(piece.add, 0, 0, 0.47, "square", 0xA08660, 0x7A6448)
    return piece


def build_car_bench():
    """The back seat of a car that missed the last ferry, on two sleepers."""
    piece = Piece("carBench")
    for x in (-0.55, 0.55):
        piece.add(box(0.2, 0.16, 0.7), 0x7A6448, at=(x, 0.08, 0), turn=(x * 0.1, 0, 0))
    leather, worn = 0x8E5A50, 0xA8746A
    piece.add(box(1.7, 0.12, 0.72), 0x5A5254, at=(0, 0.22, 0))
    for x in (-0.55, 0, 0.55):
        piece.add(box(0.52, 0.16, 0.6), leather if x else worn, at=(x, 0.35, 0.06), vary=0.08)
        piece.add(box(0.52, 0.6, 0.16), leather if x else worn, at=(x, 0.66, -0.3), turn=(0, -0.22, 0), vary=0.08)
    for x in (-0.55, 0.55):
        piece.add(box(0.26, 0.17, 0.11), leather, at=(x, 1.06, -0.4), turn=(0, -0.22, 0))
    # Tape over a tear, and a seat belt that still hangs.
    piece.add(box(0.2, 0.01, 0.05, chamfer=0), 0xA8A8A0, at=(0.5, 0.436, 0.1), turn=(0.5, 0, 0))
    piece.add(line([(-0.28, 0.44, -0.1), (-0.27, 0.45, 0.2), (-0.27, 0.36, 0.4), (-0.25, 0.1, 0.42)], 0.025), 0x4A4A50)
    return piece


def build_menu_board():
    """A standing board: a fish in chalk, and what it costs."""
    piece = Piece("menuBoard")
    lean_back = -0.3
    lay = Matrix.Translation((0, 0.0, 0.2)) @ Matrix.Rotation(lean_back, 4, "X")

    def add(shape, color, at):
        bmesh.ops.transform(shape, matrix=lay @ Matrix.Translation(at), verts=shape.verts)
        piece.add(shape, color)

    add(box(0.72, 1.1, 0.05), WOOD, (0, 0.58, 0))
    add(box(0.6, 0.92, 0.02, chamfer=0), 0x34403E, (0, 0.6, 0.025))
    piece.add(box(0.66, 1.0, 0.04), WOOD, at=(0, 0.5, -0.32), turn=(0, 0.3, 0))
    chalk, pink = 0xE8E4D4, 0xE8A090
    fish = [(-0.22, 0.86), (-0.1, 0.94), (0.06, 0.9), (0.2, 0.78), (0.2, 0.94), (0.06, 0.82), (-0.1, 0.78), (-0.22, 0.86)]
    for start, end in zip(fish, fish[1:]):
        bar = stroke(start, end, 0.028, 0.008)
        add(bar, chalk, (0, 0, 0.038))
    for i, (width, price, color) in enumerate(((0.26, 0.08, chalk), (0.2, 0.1, pink), (0.3, 0.06, chalk))):
        y = 0.62 - i * 0.13
        add(box(width, 0.035, 0.008, chamfer=0), color, (-0.22 + width / 2, y, 0.038))
        add(box(price, 0.05, 0.008, chamfer=0), color, (0.18, y, 0.038))
    # The last line is struck through. It was the good one.
    add(box(0.5, 0.018, 0.008, chamfer=0), pink, (0, 0.36, 0.042))
    return piece


def build_barrel_lantern():
    """A wooden barrel to stand at, with a storm lantern and somebody's glass."""
    piece = Piece("barrelLantern")
    barrel = lathe(((0.27, 0), (0.35, 0.3), (0.35, 0.58), (0.28, 0.88)), 12)
    piece.add(barrel, 0x94704A)
    for y, r in ((0.13, 0.315), (0.44, 0.355), (0.74, 0.322)):
        piece.add(cylinder(r + 0.008, r + 0.008, 0.055, 12, chamfer=0), 0x6A6460, at=(0, y, 0))
    piece.add(cylinder(0.25, 0.25, 0.02, 10, chamfer=0), 0xB09468, at=(0, 0.885, 0))
    x, z, y = -0.04, -0.04, 0.895
    piece.add(cylinder(0.11, 0.1, 0.07, 8), BRASS, at=(x, y + 0.035, z))
    piece.add(lathe(((0.07, 0), (0.1, 0.08), (0.06, 0.2)), 8), WARM, at=(x, y + 0.07, z), glow=2.2)
    piece.add(cylinder(0.075, 0.04, 0.07, 8), BRASS, at=(x, y + 0.3, z))
    for dx in (-0.11, 0.11):
        piece.add(line([(x + dx, y + 0.05, z), (x + dx, y + 0.3, z), (x, y + 0.4, z)], 0.011), BRASS)
    add_glass(piece.add, (0.15, y, 0.1))
    piece.mark("light", (0, 1.5, 0))
    piece.mark("person", (0.95, 0, -0.1))
    return piece


def build_terrace_lights():
    """Two masts, 9 m apart along x so that nothing stands before the bar, with big bulbs in Innsmouth's
    colours on one long wire. One has gone out."""
    piece = Piece("terraceLights")
    tops = []
    for x, height, tilt in ((-4.5, 3.4, 0.05), (4.5, 3.3, -0.04)):
        piece.add(cylinder(0.24, 0.21, 0.3, 8), 0x8A857C, at=(x, 0.15, 0))
        piece.add(cylinder(0.065, 0.05, height, 6), 0x86704C, at=(x, height / 2, 0), turn=(0, 0, tilt))
        tops.append(Vector((x - tilt * height / 2, height - 0.06, 0)))
        piece.add(ring(0.07, 0.025, 6, 4), ROPE, at=tops[-1])
    colors = (CREAM, WARM, 0xFF7A60)
    wire = sag(*tops, 0.75, steps=14)
    swing = Sway((0, 3.3, 0), LAMP_SWAY * 0.6, 0.9, along_x=True)
    piece.add(line(wire, 0.012, 3), CABLE, sway=swing)
    for i, at in enumerate(wire[1:-1]):
        dead = i == 9
        bulb = Sway((at.x, 3.3, 0), LAMP_SWAY * 0.6, 0.9)
        piece.add(cylinder(0.035, 0.03, 0.07, 4, chamfer=0), CABLE, at=at - Vector((0, 0.05, 0)), sway=bulb)
        color = 0x7A7670 if dead else colors[i * 2 % 3]
        piece.add(ball(0.085), color, at=at - Vector((0, 0.15, 0)), glow=0 if dead else 2.2, sway=bulb)
    piece.mark("light", (0, 2.5, 0))
    return piece


PIECES = [
    build_innsmouth,
    build_drum_table,
    build_hatch_table,
    build_bucket_stool,
    build_wood_stool,
    build_car_bench,
    build_menu_board,
    build_barrel_lantern,
    build_terrace_lights,
]
