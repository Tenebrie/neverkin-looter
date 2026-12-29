"""Innsmouth, the bar of Slackwater Row, in the superstructure of an old car ferry that lists, and what
stands on its terrace. Built from the shapes of `slackwaterKit.py`, for `npm run models:slackwater`.

The game's camera looks down steeply (57 degrees), so the ferry's side and the deck above it are cut
away over the counter, and the sign leans back to face the camera.

She is looked after by many hands and nobody's plan: the hull was painted white over an older name, which shows, the brass is
polished where people hold on to it, the deck's paint is trodden off, and somebody dries their net on the railing. Nobody talks
about what is beside the plate on her side.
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
    cover,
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
from slackwaterFoodStall import add_gull
from wornBuildings import GRIME, OAK, add_flat_boards, block, drop_unseen, pin, quad, start_building, warped
from wornFerry import (
    add_beam_with_mugs,
    add_boards_on_deck,
    add_flags,
    add_flower_box,
    add_keg,
    add_kegs,
    add_kitchen_pipe,
    add_ladder,
    add_lid,
    add_lifeboat,
    add_new_letter,
    add_plates,
    add_porch,
    add_store,
    add_torn_edge,
    add_towels,
    add_tyre,
)

DARK_WINE = 0x6A3A42
BRASS = 0xB48C46
RUST_RUN = (0.46, 0.25, 0.15)
WOOD = 0x86633F
PALE_WOOD = 0x9C8058
CABLE = 0x1E1E20
# What the ferry herself is made of.
PAINTED_WHITE = (0.82, 0.79, 0.71)
WINE_BAND = (0.58, 0.29, 0.36)
DECK_RED = (0.66, 0.33, 0.41)
POLISHED = (0.74, 0.58, 0.32)
TORN = (0.58, 0.36, 0.25)
VARNISHED = (0.70, 0.51, 0.32)
TEAL_PLATE = (0.44, 0.62, 0.62)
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
    if rest.get("surface"):
        # Before it is turned, or its grain won't follow it.
        cover(shape, piece.starts)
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
        bar = block(length, thickness, depth)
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
        add(block(east - west + 0.3, 0.06, 0.05), IRON, Matrix.Translation(((west + east) / 2, height, -0.1)))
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
            add(stroke((a, b), (c, d), 0.21 + j * 0.005, 0.12), body if color else 0x3A4448, bar, vary=0)
            face = bar @ Matrix.Translation((0, 0, 0.078))
            add(stroke((a, b), (c, d), 0.14), color or 0x56646A, face, vary=0, glow=1.9 if color else 0)
        if name == "O":
            # A life ring that somebody put a tube around.
            flat = spot @ Matrix.Translation((0.37, 0.5, 0)) @ Matrix.Rotation(math.pi / 2, 4, "X")
            add(ring(0.4, 0.13, 14, 5), (0.74, 0.71, 0.64), flat, vary=0, surface="canvas", smooth=True)
            add(ring(0.4, 0.06, 14, 4), color, flat @ Matrix.Translation((0, 0.115, 0)), glow=1.9)
        x += width * scale + gap * size


def paint_ferry(piece, part, at, normal, color, middle):
    info = piece.infos[part]
    look = info.get("look")
    if not look:
        return color
    upright = LIST.inverted()
    at, middle = upright @ at, upright @ middle
    if look == "hull":
        # Old ferry white over a wine red band, with rust that runs from the deck's edge and portholes.
        white = middle.y >= BAND
        color = color if white else WINE_BAND
        along = at.x if abs(normal.z) > 0.5 else at.z
        rust = 0.0
        for start, height, length in info["runs"]:
            rust = max(rust, streak(height - at.y, along - start, length, 0.26))
        color = mix(color, RUST_RUN, 0.7 * rust)
        # Soot and salt under the deck's edge, and what boots and waves have left at her foot.
        if white:
            color = mix(color, GRIME, 0.2 * ramp(2.2, 2.7, at.y))
        color = mix(color, GRIME, 0.45 * ramp(0.45, 0.0, at.y + 0.15 * value_noise(at, 1.8, 6)))
        return tuple(c * (1.02 + 0.08 * value_noise(at, 1.0, 11)) for c in color)
    if look == "plate":
        return mix(color, GRIME, 0.16 * ramp(0.1, 0.5, value_noise(at, 0.9, 14)))
    if look == "cloth":
        return tuple(min(1, c * (1.05 + 0.1 * value_noise(at, 1.4, 21))) for c in color)
    if look == "deck":
        # Red paint, trodden off here and there, and most of all where people walk between the railing and the skylight.
        if normal.y > 0.8:
            bare = ramp(0.05, 0.45, value_noise(at, 0.8, 2))
            color = mix(color, (0.58, 0.47, 0.41), 0.6 * bare)
            return tuple(c * (1.05 + 0.1 * value_noise(at, 1.4, 8)) for c in color)
        return color
    if look == "counter":
        # Dark where elbows and wet glasses have been for as long as anybody remembers, pale at the edge.
        worn = ramp(0.05, 0.45, value_noise(at, 1.3, 3)) * ramp(1.95, 1.6, at.z)
        return mix(color, (0.42, 0.29, 0.19), 0.45 * worn)
    if look == "funnel":
        color = mix(color, (0.16, 0.14, 0.15), 0.7 * ramp(4.1, 4.5, at.y + 0.12 * value_noise(at, 2, 1)))
        return tuple(c * (1 + 0.1 * value_noise(at, 1.2, 7)) for c in color)
    # Kicked by everyone who ever sat there.
    return mix(color, GRIME, 0.55 * ramp(0.5, 0.05, at.y))


def weather_ferry(piece, part, at, _normal):
    return piece.infos[part].get("strength", 0.85), 0.5 * ramp(0.35, 0.0, at.y)


def add_hull(piece, outline, bottom, top, runs=()):
    shape = prism(outline, bottom, top, 0)
    xs = [x for x, _ in outline]
    cut(shape, 1, [0.25, BAND, 1.1, 1.5, 1.9, 2.3] if bottom < BAND else [], lambda face: abs(face.normal.y) < 0.1)
    cut(shape, 0, steps(min(xs), max(xs), 0.45), lambda face: face.normal.z > 0.6)
    add_listing(piece, shape, PAINTED_WHITE, vary=0.02, info={"look": "hull", "runs": runs, "strength": 0.22}, surface="metal")


def add_deck(piece, outline, y, size=1.1):
    """The painted deck on top of a part of the ferry, and its edge, which catches the light."""
    shape = prism(outline, y, y + 0.08, 0.018)
    xs, zs = [x for x, _ in outline], [z for _, z in outline]
    cut(shape, 0, steps(min(xs), max(xs), size), facing_up)
    cut(shape, 2, steps(min(zs), max(zs), size), facing_up)
    add_listing(piece, shape, DECK_RED, vary=0.02, info={"look": "deck", "strength": 0.7}, surface="metal")


def add_strake(piece, outline):
    """The timber along the top of her red band, which has met every quay between here and the sea, and shows it."""
    ends = [Vector((x, 0, z)) for x, z in outline]
    for start, end in zip(ends, ends[1:]):
        long = end - start
        # From joint to joint, as it was replaced piece by piece.
        count = max(1, round(long.length / 1.1))
        for i in range(count):
            middle = start + long * ((i + 0.5) / count)
            at = (middle.x, BAND + piece.jitter(0.012), middle.z)
            timber = block(long.length / count - 0.02, 0.13, 0.12)
            add_listing(piece, timber, piece.random.choice(OAK), at=at, turn=(math.atan2(-long.z, long.x), 0, piece.jitter(0.01)), vary=0.1, surface="wood")


def add_porthole(piece, at, radius=0.3, yaw=0.0):
    facing = (yaw, math.pi / 2, 0)
    add_listing(piece, ring(radius, 0.065, 12, 5), POLISHED, at=at, turn=facing, surface="metal", smooth=True, info={"strength": 0.45, "lies": True})
    add_listing(piece, pin(radius, 0.06, 12), WARM, at=at, turn=facing, glow=1.5, info={"lies": True})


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
        add(pin(0.05, 0.03, 6), 0xF0E4C8, at=(x, y + 0.14, z))


def add_railing(add, points, y, height=0.55, bent=()):
    """A ship's railing, white, with two bars. Those of its posts that are `bent` lean out, as somebody leaned on them."""
    middle = Vector((sum(x for x, _ in points) / len(points), 0, sum(z for _, z in points) / len(points)))
    paint = {"surface": "metal", "info": {"strength": 0.6}}
    feet = [Vector((x, y, z)) for x, z in points]
    tops = [foot + Vector((0, height, 0)) + (foot - middle).normalized() * (0.12 if i in bent else 0.0) - Vector((0, middle.y, 0)) for i, foot in enumerate(feet)]
    for foot, top in zip(feet, tops):
        add(line([foot, top], 0.028), 0xC8C2B4, **paint)
    for share in (0.5, 1.0):
        add(line([foot.lerp(top, share) for foot, top in zip(feet, tops)], 0.024), 0xC8C2B4, **paint)


def add_cowl(add, x, y, z, yaw, size=1.0):
    """A ship's ventilator: a pipe that ends in a bell turned to the wind."""
    add(pin(0.13 * size, 0.55 * size, 8), 0xB8B2A4, at=(x, y + 0.27 * size, z), surface="metal", smooth=True)
    bell = lathe(((0.12 * size, -0.2 * size), (0.2 * size, -0.05 * size), (0.29 * size, 0.18 * size)), 8)
    add(bell, 0xC4BEB0, at=(x, y + 0.62 * size, z), turn=(yaw, 1.2, 0), surface="metal")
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
        add(block(width / count - 0.02, 1.75, 0.04), 0xA8603C, at=(x, 1.6, -1.29), glow=glow)
    colors = (0x5E9A58, 0xD08A38, 0xB8463C, 0x6E9A9C, 0xE0C070, 0x7A8A3C, 0xA85A6C)
    for tier, y in enumerate((0.75, 1.3, 1.85)):
        for side in (-1, 1):
            shelf = warped(0.3, 0.05, width / 2 + 0.02, piece.random, 0.0, 0.03, 0.0, 1, 4)
            add(shelf, VARNISHED, at=(middle + side * width / 4, y + 0.012, z), turn=(math.pi / 2, 0, piece.jitter(0.006)), surface="wood")
        x = west + 0.12
        while x < east - 0.1:
            if piece.random.random() < 0.86:
                color = piece.random.choice(colors)
                add_bottle(add, (x, y + 0.025, z), color, piece.random.uniform(0.28, 0.42), glow=0.8)
            x += piece.random.uniform(0.2, 0.34)
        add(line([(west, y + 0.15, z + 0.12), (east, y + 0.15, z + 0.12)], 0.01, 3), BRASS)
    for x in (west, middle, east):
        add(block(0.07, 2.2, 0.32), DARK_WINE, at=(x, 1.3, z), surface="wood")


def add_stool(add, x, z, height, seat, color, legs=IRON, **look):
    add(cylinder(0.2, 0.2, 0.08, 8), color, at=(x, height, z), **look) if seat == "round" else add(
        box(0.36, 0.07, 0.34), color, at=(x, height, z), turn=(0.3, 0, 0), **look
    )
    for a in (0.8, 2.4, 3.9, 5.5):
        foot = (x + 0.2 * math.cos(a), 0, z + 0.2 * math.sin(a))
        add(line([(x + 0.1 * math.cos(a), height, z + 0.1 * math.sin(a)), foot], 0.022), legs)


def add_counter(piece, add):
    west, east, z = -2.2, 1.75, 1.6
    middle, width = (west + east) / 2, east - west
    foot = {"info": {"look": "kicked"}, "surface": "wood"}
    add(block(width, 1.0, 0.5), (0.46, 0.27, 0.31), at=(middle, 0.5, z), **foot)
    count = 6
    for i in range(count):
        x = west + (i + 0.5) * width / count
        panel = block(width / count - 0.1, 0.7, 0.04)
        cut(panel, 1, [-0.1], lambda face: face.normal.z > 0.9)
        # One was put back upside down after a long night, and one is from another bar.
        shade = (0.64, 0.33, 0.39) if i != 4 else (0.36, 0.50, 0.50)
        add(panel, shade, at=(x, 0.55, z + 0.26), turn=(0, 0, piece.jitter(0.015)), **foot)
    # The top, of three boards that have been wiped ever since.
    for i in range(3):
        plank = box(width + 0.14 + piece.random.uniform(0, 0.06), 0.07, 0.68 / 3 - 0.006, chamfer=0.014 if i == 2 else 0)
        cut(plank, 0, steps(-width / 2, width / 2, 0.8), facing_up)
        at = (middle, 1.04 + (0.004, 0, 0.002)[i], z + (i - 1) * 0.68 / 3)
        add(plank, VARNISHED, at=at, vary=0.05, info={"look": "counter"}, surface="wood")
    add(block(width + 0.16, 0.05, 0.03), POLISHED, at=(middle, 1.04, z + 0.355), surface="metal", info={"strength": 0.3})
    # The rail for boots hangs through where most of them rest.
    rail = [(west, 0.2, z + 0.4), (west + width * 0.3, 0.19, z + 0.4), (west + width * 0.55, 0.165, z + 0.41), (west + width * 0.8, 0.19, z + 0.4), (east, 0.2, z + 0.4)]
    add(line(rail, 0.03, 6), POLISHED, surface="metal", smooth=True, info={"strength": 0.3})
    # Rings that glasses left, one within the other.
    for x, dz in ((-0.55, 0.16), (-0.42, 0.21), (0.55, 0.05), (1.05, 0.2)):
        for i in range(8):
            a, b = math.tau * i / 8, math.tau * (i + 1) / 8
            corners = [(math.cos(c) * far, 0, math.sin(c) * far) for c, far in ((a, 0.045), (b, 0.045), (b, 0.056), (a, 0.056))]
            add(quad(corners[::-1]), (0.44, 0.30, 0.20), at=(x, 1.0805, z + dz), info={"lies": True}, vary=0)
    top = 1.075
    # The taps.
    add(block(0.62, 0.09, 0.12), POLISHED, at=(-1.4, top + 0.36, z - 0.05))
    for x in (-1.62, -1.18):
        add(pin(0.045, 0.34, 6), POLISHED, at=(x, top + 0.17, z - 0.05))
    for x, color in ((-1.6, 0xB8463C), (-1.4, 0xD8CCB0), (-1.2, 0x5E9A58)):
        add(pin(0.025, 0.2, 6, 0.04), color, at=(x, top + 0.5, z - 0.05))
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
        add_stool(add, x, 2.3, height, seat, color, surface="wood" if seat == "square" else "canvas")


def add_doorway(piece):
    """The way in, at the low end: a frame and a landing that somebody got level, with planks and wedges
    under everything that the ferry had tilted."""
    west, east, z = 2.15, 3.35, 2.42
    for i in range(5):
        piece.add(block(1.36, 0.05, 0.2), OAK[i % 4], at=(2.74, 0.15 + i % 2 * 0.004, 1.62 + i * 0.22), turn=(piece.jitter(0.03), 0, 0), vary=0.1, surface="wood")
    for x, count in ((2.2, 1), (3.3, 2)):
        for i in range(count):
            piece.add(block(0.26, 0.05, 1.0), OAK[2], at=(x, 0.03 + i * 0.055, 2.05), turn=(0.06 * i, 0, 0), vary=0.15, surface="wood")
    for x in (west, east):
        piece.add(box(0.13, 2.2, 0.13), VARNISHED, at=(x, 1.25, z), turn=(0, 0, piece.jitter(0.012)), surface="wood")
    piece.add(box(1.62, 0.13, 0.17), VARNISHED, at=(2.75, 2.38, z), turn=(0, 0, 0.012), surface="wood")
    # Wedges between the level frame and the leaning side.
    for y, thick in ((0.7, 0.24), (1.4, 0.17), (2.05, 0.1)):
        piece.add(block(thick, 0.09, 0.2), OAK[2], at=(east + 0.05 + thick / 2, y, z - 0.02), turn=(0, 0, 0.12), vary=0.15, surface="wood")
    piece.add(block(0.95, 0.02, 0.55), (0.52, 0.36, 0.31), at=(2.72, 0.191, 2.1), turn=(0.05, 0, 0), surface="canvas")
    # A diver's helmet sits on it as the lantern.
    piece.add(ball(0.2), POLISHED, at=(2.75, 2.56, z + 0.06), surface="metal", info={"strength": 0.5})
    piece.add(pin(0.17, 0.1, 8, 0.19), POLISHED, at=(2.75, 2.4, z + 0.06), surface="metal", info={"strength": 0.5})
    piece.add(pin(0.12, 0.06, 8), CREAM, at=(2.75, 2.6, z + 0.23), turn=(0, 1.1, 0), glow=2.0)
    piece.add(ring(0.12, 0.03, 8, 4), 0x8A6A38, at=(2.75, 2.6, z + 0.235), turn=(0, 1.1, 0))


def add_boots(piece, x, z, color, yaw):
    """A pair of a dredger's boots, left outside."""
    for side in (-0.09, 0.09):
        spot = Matrix.Translation((x, 0, z)) @ Matrix.Rotation(yaw, 4, "Y") @ Matrix.Translation((side, 0, 0))
        for shape, at in ((block(0.13, 0.1, 0.28), (0, 0.05, 0.06)), (pin(0.075, 0.34, 6, 0.09), (0, 0.24, -0.03))):
            bmesh.ops.transform(shape, matrix=spot @ Matrix.Translation(at), verts=shape.verts)
            piece.add(shape, color)


def add_life_ring(add, at, radius=0.3):
    x, y, z = at
    add(ring(radius, 0.085, 12, 5), (0.78, 0.75, 0.68), at=at, turn=(0, math.pi / 2, 0), surface="canvas", smooth=True, info={"lies": True})
    for a in (0.8, 2.37, 3.94, 5.51):
        band = block(0.15, 0.19, 0.19)
        add(band, (0.67, 0.32, 0.31), at=(x + radius * math.cos(a), y + radius * math.sin(a), z), turn=(0, 0, a + math.pi / 2), surface="canvas", info={"lies": True})


def add_funnel(add, x, z):
    """In the bar's colours, with a mug on it, and a cap that a storm has pushed askew."""
    plating = {"surface": "metal", "info": {"look": "funnel", "strength": 0.7}}
    stack = pin(0.66, 1.75, 16, 0.54)
    cut(stack, 1, [-0.1, 0.55], lambda face: abs(face.normal.y) < 0.5)
    # Something large has leaned on it, on the side that everybody sees.
    for vert in stack.verts:
        away = math.hypot(vert.co.x - 0.35, vert.co.y + 0.1)
        if vert.co.z > 0:
            vert.co.z -= 0.09 * ramp(0.45, 0.0, away)
    add(stack, (0.61, 0.30, 0.38), at=(x, 3.6, z), smooth=True, **plating)
    add(pin(0.605, 0.34, 16, 0.585), POLISHED, at=(x, 3.95, z), smooth=True, **plating)
    add(pin(0.72, 0.1, 12), IRON, at=(x, ROOF + 0.1, z), surface="metal")
    add(pin(0.56, 0.08, 16), 0xB8B2A4, at=(x, 4.45, z), **plating)
    add(pin(0.5, 0.03, 10), 0x2A2628, at=(x, 4.5, z))
    for a in (0.6, 2.7, 4.8):
        px, pz = 0.45 * math.cos(a), 0.45 * math.sin(a)
        add(line([(x + px, 4.4, z + pz), (x + px * 1.1 + 0.05, 4.76 - px * 0.3, z + pz)], 0.025), IRON)
    add(pin(0.72, 0.24, 10, 0.16), 0x7A6A5C, at=(x + 0.08, 4.86, z), turn=(0, 0.1, -0.3), surface="metal")
    # The mug.
    front = z + 0.6
    add(block(0.26, 0.26, 0.05), 0xE0D4B8, at=(x - 0.04, 3.4, front + 0.0), turn=(0, -0.07, 0))
    add(block(0.34, 0.1, 0.07), 0xF0E8D4, at=(x - 0.04, 3.57, front - 0.01), turn=(0, -0.07, 0))
    add(ring(0.09, 0.028, 8, 4), 0xE0D4B8, at=(x + 0.14, 3.41, front - 0.01), turn=(0, math.pi / 2, 0))


def add_net(piece, add, start, end, y, long):
    """Somebody's net, hung over the railing to dry, with its floats."""
    (ax, az), (bx, bz) = start, end
    columns, rows = 7, 4
    out = Vector((-(bz - az), 0, bx - ax)).normalized()
    out = out if out.z > 0 else -out

    def knot(c, r):
        u, v = c / columns, r / rows
        # Bunched up on the rail, and wider below, where its lead line sags in bows.
        spread = 0.5 + (u - 0.5) * (0.8 + 0.25 * v)
        reach = long * (0.78 + 0.22 * math.sin(math.pi * 2.5 * u + 0.4) ** 2)
        x, z = ax + (bx - ax) * spread, az + (bz - az) * spread
        return Vector((x, y + 0.03 - reach * v, z)) + out * (0.05 + 0.05 * math.sin(math.pi * v) + 0.03 * math.sin(c * 2.1) * v)

    cord = (0.55, 0.54, 0.44)
    for way in (1, -1):
        for first in range(-rows, columns + 1):
            path = [knot(first + r if way > 0 else columns - first - r, r) for r in range(rows + 1) if 0 <= first + r <= columns]
            if len(path) > 1:
                add(line(path, 0.009, 3), cord, vary=0.1, info={"lies": True})
    add(line([knot(c, rows) for c in range(columns + 1)], 0.016, 3), cord, info={"lies": True})
    add(line([knot(c, 0) + Vector((0, 0.01, 0)) for c in range(columns + 1)], 0.03, 5), cord, surface="canvas")
    for c in (0, 2, 3, 5, 7):
        add(ball(0.055), (0.82, 0.47, 0.26) if c != 3 else (0.80, 0.76, 0.66), at=knot(c, 0) + out * 0.06 - Vector((0, 0.05, 0)))


# Her name when she still went somewhere, which is still there under the white: strokes as in `LETTERS`.
OLD_NAME = (
    (0.72, ((0, 0, 0, 1), (0, 1, 0.36, 0.35), (0.36, 0.35, 0.72, 1), (0.72, 1, 0.72, 0))),
    (0.6, ((0, 0.2, 0, 0.8), (0, 0.8, 0.18, 1), (0.18, 1, 0.42, 1), (0.42, 1, 0.6, 0.8), (0.6, 0.8, 0.6, 0.2), (0.6, 0.2, 0.42, 0), (0.42, 0, 0.18, 0), (0.18, 0, 0, 0.2))),
    (0.6, ((0, 1, 0.6, 1), (0.3, 1, 0.3, 0))),
    (0.54, ((0, 0, 0, 1), (0, 0.5, 0.54, 0.5), (0.54, 0, 0.54, 1))),
)


def add_old_name(add, west, y, z, size):
    x = west
    for width, strokes in OLD_NAME:
        for j, (a, b, c, d) in enumerate(strokes):
            bar = stroke((a * size, b * size), (c * size, d * size), 0.17 * size)
            add(bar, (0.66, 0.60, 0.52), at=(x, y, z + j * 0.002), vary=0.03, info={"lies": True, "strength": 1.0}, surface="metal")
        x += (width + 0.34) * size


def add_handprint(add, x, y, z):
    """In salt, larger than anybody's hand in town, and webbed."""
    salt = (0.72, 0.78, 0.68)
    palm = [(-0.07, -0.09), (0.06, -0.1), (0.1, 0.02), (0.06, 0.07), (-0.07, 0.07), (-0.1, 0.0)]
    parts = [palm]
    tips = ((-0.2, 0.08), (-0.11, 0.21), (0.0, 0.25), (0.11, 0.2), (0.2, 0.03))
    roots = ((-0.08, -0.01), (-0.055, 0.06), (0.0, 0.07), (0.055, 0.06), (0.09, 0.0))
    for (tx, ty), (rx, ry) in zip(tips, roots):
        side = Vector((ry - ty, tx - rx, 0)).normalized() * 0.022
        parts.append([(rx - side.x, ry - side.y), (tx - side.x * 0.6, ty - side.y * 0.6), (tx + side.x * 0.6, ty + side.y * 0.6), (rx + side.x, ry + side.y)])
    for i, outline in enumerate(parts):
        shape = bmesh.new()
        shape.faces.new([shape.verts.new((px, py, 0)) for px, py in outline])
        shape.normal_update()
        for face in shape.faces:
            if face.normal.z < 0:
                face.normal_flip()
        add(shape, salt, at=(x, y, z + i * 0.0018), turn=(0, 0, -0.25), vary=0.02, info={"lies": True})
    # The skin between the fingers has left less.
    for i in range(1, 4):
        (ax, ay), (bx, by) = tips[i - 1], tips[i]
        (cx, cy), (dx, dy) = roots[i - 1], roots[i]
        web = [(cx, cy), (dx, dy), (dx + (bx - dx) * 0.55, dy + (by - dy) * 0.55), (cx + (ax - cx) * 0.55, cy + (ay - cy) * 0.55)]
        add(quad([(px, py, 0) for px, py in web]), (0.64, 0.50, 0.50), at=(x, y, z - 0.002), turn=(0, 0, -0.25), info={"lies": True}, vary=0.02)


def build_innsmouth():
    """The bar: the ferry's west wing with its bridge, the cut with the counter, and the east wing with
    the funnel, all listing to the east. Only the doorway is level, and what hangs."""
    piece = start_building("innsmouth", paint_ferry, weather_ferry)
    piece.wet = lambda _piece, _part, _at, normal: 0.5 if normal.y > 0.9 else 0.1

    def add(shape, color, **rest):
        add_listing(piece, shape, color, **rest)

    middle, width = (CUT_WEST + CUT_EAST) / 2, CUT_EAST - CUT_WEST
    top = ROOF + 0.08
    add_hull(piece, WEST_WING, -0.85, ROOF, runs=((-3.8, 1.3, 0.9), (-2.85, 1.3, 0.7), (-4.6, 2.7, 1.2)))
    add_hull(piece, EAST_WING, -0.3, ROOF, runs=((4.0, 1.3, 0.8), (4.8, 2.7, 1.1)))
    add_deck(piece, spread(WEST_WING, 0.07), ROOF)
    add_deck(piece, spread(EAST_WING, 0.07), ROOF)
    add_strake(piece, spread(WEST_WING, 0.05)[1:])
    add_strake(piece, spread(EAST_WING, 0.05)[1:])
    # The bar's back wall, and the deck that is left above it, its edge still raw from the torch.
    add(block(width, ROOF, 1.2), DARK_WINE, at=(middle, ROOF / 2, -1.9), surface="metal")
    add_deck(piece, ((CUT_WEST, -2.5), (CUT_EAST, -2.5), (CUT_EAST, CUT_BACK), (CUT_WEST, CUT_BACK)), ROOF - 0.005)
    add_torn_edge(piece, add, CUT_WEST, CUT_EAST, CUT_BACK, ROOF)
    # The floor: flat, as people look at who stands on it, over what is left of the car deck.
    add(block(width, 0.02, 3.7), (0.30, 0.20, 0.14), at=(middle, -0.02, 0.55))
    boards = ((0.80, 0.60, 0.41), (0.74, 0.55, 0.37), (0.84, 0.64, 0.45), (0.77, 0.58, 0.40))
    add_flat_boards(piece, (0, 0, 0), width, 3.7, boards, wide=(0.34, 0.46), gap=0.018, lying=True, place=LIST @ Matrix.Translation((middle, 0.02, 0.55)), info={"strength": 0.55}, vary=0.06)
    add_shelves(piece, add)
    add_counter(piece, add)
    add_doorway(piece)
    add_porch(piece, 2.15, 3.35, 2.42)
    add_beam_with_mugs(piece, add, CUT_WEST, CUT_EAST, ROOF)
    add_keg(add, (-2.02, 1.075 + 0.2, 1.62), (0, math.pi / 2), 0.17, 0.4)
    add_ladder(add, (2.75, 0.02, -0.55), (2.7, 2.45, -1.0))
    # The bridge, with its lights on, and somebody's plant in the window.
    add_hull(piece, BRIDGE, ROOF, 4.2)
    add_deck(piece, spread(BRIDGE, 0.16), 4.2)
    for x, glow in ((-4.02, 1.2), (-3.5, 1.5), (-2.98, 1.3)):
        add(block(0.44, 0.62, 0.05), WARM, at=(x, 3.6, -0.54), glow=glow)
    for x in (-4.28, -3.76, -3.24, -2.76):
        add(block(0.07, 0.74, 0.1), 0xC8C2B4, at=(x, 3.6, -0.53), surface="metal", info={"strength": 0.6})
    add(block(1.62, 0.07, 0.14), POLISHED, at=(-3.52, 3.24, -0.5), surface="metal", info={"strength": 0.5})
    add(block(0.5, 0.6, 0.05), WARM, at=(-4.63, 3.6, -0.73), turn=(-math.atan2(0.4, 0.6), 0, 0), glow=1.2)
    add(pin(0.07, 0.13, 6, 0.09), 0xA86A4C, at=(-3.02, 3.34, -0.44), surface="canvas")
    add(ball(0.13), 0x6A8A4A, at=(-3.02, 3.5, -0.42))
    # The mast, with a pennant.
    add(pin(0.05, 0.95, 6, 0.035), 0xC8C2B4, at=(-4.1, 4.7, -1.7), turn=(0, 0, 0.04), surface="metal")
    add(block(0.75, 0.05, 0.05), 0xC8C2B4, at=(-4.1, 4.85, -1.7))
    add(block(0.5, 0.1, 0.12), 0x9AA09C, at=(-3.4, 4.42, -1.6), turn=(0.5, 0, 0))
    add(pin(0.05, 0.14, 6), IRON, at=(-3.4, 4.34, -1.6))
    add(ball(0.07), 0xFF5A48, at=(-4.45, 4.93, -1.7), glow=2.4)
    add_funnel(add, 4.5, -1.35)
    add_flags(piece, lean((-4.05, 5.1, -1.7)), lean((4.35, 4.75, -1.2)))
    box_at = lean((-3.45, 3.13, -0.36))
    add_flower_box(piece, box_at, 1.0, (0xF0C850, 0xE87890, 0xF0C850))
    # The west deck: a skylight over a warm cabin, and the cat who has found it.
    add(box(1.15, 0.2, 0.95, chamfer=0.018), (0.74, 0.71, 0.63), at=(-3.5, top + 0.1, 1.05), surface="metal")
    add(block(0.98, 0.04, 0.78), 0xE08838, at=(-3.5, top + 0.21, 1.05), glow=0.75)
    add(block(0.05, 0.05, 0.8), 0xB8B2A4, at=(-3.5, top + 0.23, 1.05))
    add(block(1.0, 0.05, 0.05), 0xB8B2A4, at=(-3.5, top + 0.23, 1.05))
    add_cat(add, -3.6, top + 0.24, 1.1)
    add_boards_on_deck(add, piece.random, top)
    add_store(piece, add, top)
    add_kegs(add, top)
    add_lifeboat(piece, add, top)
    add_towels(add, top + 0.55, 2.31)
    add_railing(add, ((-2.95, 2.3), (-4.08, 2.3), (-4.88, 1.82), (-5.35, 0.98), (-5.38, 0.0), (-5.4, -0.9)), top, bent=(1,))
    add_cowl(add, -4.72, top, 1.62, 0.3, 0.85)
    # The east deck: a cowl, and a crate with what might be a new S in it.
    add_cowl(add, 3.98, top, 0.35, -0.3, 1.15)
    add(block(0.6, 0.36, 0.45), OAK[0], at=(4.85, top + 0.18, 0.7), turn=(0.25, 0, 0), surface="wood")
    add(warped(0.5, 0.03, 0.68, piece.random, 0.03), OAK[3], at=(4.55, top + 0.18, 1.12), turn=(math.pi / 2 + 0.25, -0.5, 0), surface="wood")
    add_new_letter(add, 4.86, top + 0.2, 0.72, stroke)
    add_kitchen_pipe(add, top, 5.12, -0.35)
    add_railing(add, ((3.75, 2.3), (5.05, 2.3), (5.3, 2.05), (5.32, 0.9), (5.32, -0.2)), top)
    add_net(piece, add, (4.2, 2.3), (5.05, 2.3), top + 0.55, 1.0)
    rng = piece.random
    white = ((0.86, 0.83, 0.75), (0.80, 0.78, 0.71), (0.84, 0.79, 0.69))
    add_plates(add, rng, -4.08, -2.34, 2.04, 2.66, (0, 0, 2.4), 3, colors=white)
    add_plates(add, rng, 3.64, 5.06, 2.0, 2.66, (0, 0, 2.4), 3, colors=white[::-1])
    add_plates(add, rng, 3.64, 4.4, 0.95, 1.28, (0, 0, 2.4), 1, colors=(TEAL_PLATE,))
    add_old_name(add, -3.93, 2.16, 2.494, 0.31)
    add_lid(add, -3.8, 1.6, 2.45, 0.32, 1.15)
    add_lid(add, 4.05, 1.6, 2.45, 0.28, 0.9)
    add_tyre(add, -4.5, 0.36, 2.28, -math.atan2(0.5, 0.85))
    add_tyre(add, 5.36, 0.42, 2.36, 0.8)
    for x in (-3.8, -2.85):
        add_porthole(piece, (x, 1.6, 2.42))
    add_porthole(piece, (-4.55, 1.6, 2.17), yaw=-math.atan2(0.5, 0.85))
    add_porthole(piece, (4.05, 1.6, 2.42), radius=0.26)
    add_life_ring(add, (4.72, 1.65, 2.47))
    # A plate from another ship, over a hole that nobody talks about.
    add(block(0.75, 0.5, 0.04), 0xA4B8B0, at=(-3.3, 0.42, 2.42), turn=(0, 0, 0.09), surface="metal")
    for x, y in ((-3.6, 0.22), (-3.02, 0.26), (-3.6, 0.58), (-3.03, 0.63)):
        add(block(0.05, 0.05, 0.03), IRON, at=(x, y, 2.45))
    add_handprint(add, -2.62, 0.4, 2.406)
    add_sign(piece, -2.4, 4.0, ROOF + 0.14, CUT_BACK + 0.08)
    # Two globes over the counter, plumb where everything else leans.
    for x in (-1.25, 1.3):
        hook = Vector(lean((x, ROOF, -0.1)))
        add(line([(x, ROOF + 0.05, -0.7), (x, ROOF, -0.08)], 0.025), IRON)
        swing = Sway(hook, LAMP_SWAY, 1)
        piece.add(line([hook, hook - Vector((0, 0.45, 0))], 0.012, 3), CABLE, sway=swing)
        piece.add(pin(0.12, 0.09, 6, 0.06), BRASS, at=hook - Vector((0, 0.45, 0)), sway=swing)
        piece.add(ball(0.15), CREAM, at=hook - Vector((0, 0.6, 0)), glow=2.0, sway=swing)
    # A pair of boots, and a lone one's friend.
    add_boots(piece, 3.95, 2.62, 0x8A8048, 0.1)
    add_boots(piece, 4.45, 2.66, 0x54707A, -0.25)
    piece.mark("light", (0, 1.9, 0))
    piece.mark("person", (-0.2, 0, 0.75))
    # On the only letter that is never hot, and on the funnel.
    add_gull(piece, lean((-0.42, 3.78, -1.12)), -1.9)
    add_gull(piece, lean((4.75, 5.0, -1.3)), 2.6)
    drop_unseen(piece, (-1,))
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
