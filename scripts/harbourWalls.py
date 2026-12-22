"""The walls and pillars of the drowned harbour, see docs/drownedHarbour.md. Built with the shapes of
`slackwaterKit.py`, by `npm run models:harbour`.

A wall's front is at z = 0 and faces +z, and it reaches back to z = -0.5. All walls share how they end:
a flat front, the same coping, and the same height of growth at the foot, so that any two fit together.
Where nobody can see it, a face is left out.
"""

import math

import bmesh
from mathutils import Vector

import slackwaterKit as kit
from slackwaterKit import IRON, ROPE, Piece, ball, cylinder, line, mix, ramp, ring, sag, steps, value_noise

BACK = -0.5
# The coping: where it starts, how far it stands out, and its height at the front and at the back. Its
# top slopes, so that where two walls overlap at an outer corner, they meet in a mitre.
COPING, OVERHANG, TOP, TOP_BACK = 2.12, 0.05, 2.3, 2.25
# How high the growth is at both ends of a wall, and how far it stands out.
FOOT = (0.12, 0.07)
# Up to where the sea stood for longest.
TIDE = 1.35

BRICKS = ((0.47, 0.40, 0.41), (0.44, 0.39, 0.42), (0.50, 0.42, 0.41), (0.42, 0.38, 0.40))
MORTAR = (0.29, 0.26, 0.31)
CONCRETE = (0.47, 0.51, 0.54)
PILING = (0.40, 0.45, 0.50)
PLASTER = (0.52, 0.56, 0.56)
TIMBER = ((0.44, 0.41, 0.38), (0.41, 0.40, 0.39), (0.46, 0.42, 0.38), (0.40, 0.40, 0.40))
POST = (0.36, 0.33, 0.33)
CORAL = 0xC4745F
MUSTARD = 0xC09A4C
TEAL = 0x4F8A8A
CREAM = 0xD8CDB2
STEEL = 0x76828A
DARK = 0x23222C
RUSTED = (0.44, 0.28, 0.22)
ALGAE = (0.27, 0.37, 0.30)
MOSS = 0x4C7A4C
FRESH = 0x6C9E58
WEED = 0x46573F
BUD = 0x74E08C


# Shapes. Those that are part of a wall have no back.


def polygon(points):
    """One face, counterclockwise as seen from where it shows."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(p) for p in points])
    return bm


def panel(left, bottom, right, top, z=0.0):
    return polygon([(left, bottom, z), (right, bottom, z), (right, top, z), (left, top, z)])


def boss(width, height, depth, slope=0.02, bottom=True):
    """Stands out from a wall, from z = 0 to `depth`, narrower at the front, so its edges catch light."""
    bm = bmesh.new()
    x, y = width / 2, height / 2
    corners = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    behind = [bm.verts.new((a * x, b * y, 0)) for a, b in corners]
    front = [bm.verts.new((a * (x - slope), b * (y - slope), depth)) for a, b in corners]
    bm.faces.new(front)
    for i in range(0 if bottom else 1, 4):
        j = (i + 1) % 4
        bm.faces.new((behind[i], behind[j], front[j], front[i]))
    return bm


def extrusion(section, positions, inset=0.0, closed=True, skip=()):
    """A section of (z, y), counterclockwise as seen from +x, along x. Its ends are hollow: they go to
    a point `inset` further in, so they never lie in the plane of the wall around the corner."""
    bm = bmesh.new()
    rows = [[bm.verts.new((x, y, z)) for z, y in section] for x in positions]
    count = len(section)
    edges = [i for i in range(count if closed else count - 1) if i not in skip]
    for here, there in zip(rows, rows[1:]):
        for i in edges:
            j = (i + 1) % count
            bm.faces.new((here[i], here[j], there[j], there[i]))
    if inset:
        z = sum(p[0] for p in section) / count
        y = sum(p[1] for p in section) / count
        for row, x, flip in ((rows[0], positions[0] + inset, True), (rows[-1], positions[-1] - inset, False)):
            tip = bm.verts.new((x, y, z))
            for i in range(count):
                a, b = row[i], row[(i + 1) % count]
                bm.faces.new((b, a, tip) if flip else (a, b, tip))
    return bm


def corrugation(left, right, bottom, top, periods, depth, rows=()):
    """Bent sheet steel between two flat ends, with lids on its ridges."""
    bm = bmesh.new()
    size = (right - left) / periods
    line_of = [(left, 0.0)]
    for i in range(periods):
        start = left + i * size
        line_of += [(start + size * t, z) for t, z in ((0.2, 0), (0.34, depth), (0.66, depth), (0.8, 0))]
    line_of.append((right, 0.0))
    heights = [bottom, *rows, top]
    grid = [[bm.verts.new((x, y, z)) for x, z in line_of] for y in heights]
    for low, high in zip(grid, grid[1:]):
        for i in range(len(line_of) - 1):
            bm.faces.new((low[i], low[i + 1], high[i + 1], high[i]))
    for i in range(periods):
        bm.faces.new([grid[-1][1 + i * 4 + k] for k in range(4)])
    return bm


def frond(points, width):
    """A strand of weed that hangs through the points, facing the front, to a tip."""
    bm = bmesh.new()
    *body, tip = points
    rows = []
    for i, (x, y, z) in enumerate(body):
        half = width / 2 * (1 - 0.25 * i / len(body))
        rows.append((bm.verts.new((x - half, y, z)), bm.verts.new((x + half, y, z))))
    for (a, b), (c, d) in zip(rows, rows[1:]):
        bm.faces.new((c, d, b, a))
    end = bm.verts.new(tip)
    bm.faces.new((end, rows[-1][1], rows[-1][0]))
    return bm


def stretched(shape, x, y, z):
    bmesh.ops.scale(shape, vec=(x, y, z), verts=shape.verts)
    return shape


def beam(piece, start, end, size, color, sides=4, **more):
    piece.add(line([start, end], size * 0.7, sides), color, **more)


# Painting.


# How much lighter than their colours above the pieces are painted, because the rift is a dark place.
WALL_LIFT, PILLAR_LIFT = 1.22, 1.4


def paint(lift):
    def lifted(piece, part, at, normal, color, middle):
        painted = weather(piece, part, at, normal, color, middle)
        if piece.infos[part].get("clean"):
            return painted
        return tuple(min(0.95, c * lift) for c in painted)

    return lifted


def weather(piece, part, at, normal, color, middle):
    """What decades of sea did: paler above the tide's line, darker and greener below, and rust in
    patches where `info` says how much. The backs of tops are darker, where the memory ends."""
    info = piece.infos[part]
    if info.get("clean"):
        return color
    if info.get("moss"):
        # Fresh at the tips, dark at the ground.
        return tuple(c * (0.95 + 0.4 * ramp(0, 0.3, at.y)) for c in color)
    if info.get("stones"):
        shade = next((value for end, value in info["stones"] if middle.x < end), 1)
        color = tuple(c * shade for c in color)
    rust = info.get("rust", 0)
    if rust:
        color = mix(color, RUSTED, 0.8 * ramp(0.0, 0.4, value_noise(at, 1.7, 12) + rust - 0.5))
    if info.get("top") and normal.y > 0.9:
        return tuple(c * (0.75 + 0.25 * ramp(BACK, -0.1, at.z)) for c in color)
    wet = ramp(TIDE + 0.25, TIDE - 0.35, at.y)
    color = mix(color, ALGAE, 0.16 * wet + 0.38 * ramp(0.7, 0.0, at.y))
    value = (1.04 - 0.1 * wet) * (1 + 0.05 * value_noise(at, 1.3, 4))
    return tuple(c * value for c in color)


def new_piece(name, lift=WALL_LIFT):
    piece = Piece(name)
    piece.paint = paint(lift)
    piece.occlusion = 0.52
    piece.face_variation = 0.025
    return piece


# What all walls have.


def add_body(piece, width, color, coping, joints=(), rust=0.0, front=True):
    """The wall itself behind what covers it, and the coping, in stones between the joints."""
    half = width / 2
    # Counterclockwise from +x. The coping covers the top, and nobody sees the bottom.
    section = [(0, 0), (BACK, 0), (BACK, COPING + 0.02), (0, COPING + 0.02)]
    skip = (0, 2) if front else (0, 2, 3)
    piece.add(extrusion(section, (-half, half), 0.06, skip=skip), color, vary=0)
    profile = [
        (BACK, COPING), (OVERHANG, COPING), (OVERHANG, TOP - 0.035), (OVERHANG - 0.03, TOP), (BACK, TOP_BACK),
    ][::-1]
    stones = [(joint, 1 + piece.jitter(0.06)) for joint in (*joints, half)]
    info = {"top": True, "rust": rust, "stones": stones}
    piece.add(extrusion(profile, (-half, *joints, half), 0.02), coping, vary=0.03, info=info)


def add_growth(piece, width, gap=None, buds=2):
    """The Bloom where the wall meets the ground: a ragged seam of moss, blades, and buds that shine.
    `gap` is a stretch of x that stays free."""
    rng = piece.random
    half = width / 2
    spans = [(-half, half)] if gap is None else [(-half, gap[0]), (gap[1], half)]
    for left, right in spans:
        xs = [left, *steps(left, right, 0.3), right]
        rows = []
        for i, x in enumerate(xs):
            tall, out = (rng.uniform(0.07, 0.30), rng.uniform(0.06, 0.14)) if 0 < i < len(xs) - 1 else FOOT
            x += rng.uniform(-0.06, 0.06) if 0 < i < len(xs) - 1 else 0
            rows.append(((x, 0, out), (x, tall * 0.55, out * 0.8), (x, tall, 0.0)))
        bm = bmesh.new()
        made = [[bm.verts.new(p) for p in row] for row in rows]
        for a, b in zip(made, made[1:]):
            for k in range(2):
                bm.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
        for row, flip in ((rows[0], True), (rows[-1], False)):
            corner = (row[0][0], 0, 0)
            points = [row[0], corner, row[2], row[1]]
            bm.faces.new([bm.verts.new(p) for p in (points[::-1] if flip else points)])
        piece.add(bm, MOSS, vary=0.04, info={"moss": True})
    spots = []
    while len(spots) < buds + 2:
        x = rng.uniform(-half + 0.15, half - 0.15)
        if gap is None or not gap[0] - 0.08 < x < gap[1] + 0.08:
            spots.append(x)
    for i, x in enumerate(spots):
        tall = rng.uniform(0.26, 0.46)
        lean = rng.uniform(-0.12, 0.12)
        blade = polygon([(-0.045, 0, 0), (0.045, 0, 0), (lean, tall, 0.02)])
        piece.add(blade, FRESH, at=(x, 0.02, 0.12), vary=0.1, info={"moss": True})
        if i < buds:
            piece.add(cylinder(0.03, 0.0, 0.07, 3, chamfer=0), BUD, at=(x + lean, tall + 0.02, 0.125), glow=0.8)


def add_bricks(piece, left, right, bottom, top, courses, skip=None, proud=(), z=0.012, size=0.5):
    """Large old bricks with the mortar showing between them. `skip(x0, x1, y0, y1)` leaves some out,
    and those in `proud`, as (course, number), stand out a little."""
    tall = (top - bottom) / courses
    seam = 0.011
    for row in range(courses):
        first = left + (size / 2 if row % 2 else size)
        joints = [left]
        while first < right - 0.01:
            joints.append(first)
            first += size
        joints.append(right)
        low, high = bottom + row * tall, bottom + (row + 1) * tall
        for i, (a, b) in enumerate(zip(joints, joints[1:])):
            if skip and skip(a, b, low, high):
                continue
            color = piece.random.choice(BRICKS)
            # Up to the very end of the wall, where the next one goes on.
            x0, x1 = a + (seam if a > left else 0), b - (seam if b < right else 0)
            if (row, i) in proud:
                shape = boss(x1 - x0, tall - 2 * seam, 0.045, 0.012, bottom=False)
                piece.add(shape, color, at=((x0 + x1) / 2, (low + high) / 2, 0), vary=0.05)
            else:
                piece.add(panel(x0, low + seam, x1, high - seam, z), color, vary=0.05)


def add_weed(piece, spots, z, top=COPING):
    """Weed that hangs from under the coping, each (x, how long)."""
    for x, length in spots:
        sway = piece.random.uniform(-0.03, 0.03)
        points = [
            (x, top, z),
            (x + sway, top - length * 0.4, z + 0.012),
            (x + sway * 0.4, top - length * 0.75, z + 0.008),
            (x + sway * 1.6, top - length, z),
        ]
        piece.add(frond(points, piece.random.uniform(0.05, 0.08)), WEED, vary=0.1, info={"clean": True})


# The common walls.


def build_wall_piling():
    """Rusty sheet piling, hung with weed."""
    piece = new_piece("wallPiling")
    add_body(piece, 2, PILING, (0.43, 0.46, 0.49), rust=0.35, front=False)
    sheet = corrugation(-1, 1, 0, 2.06, 4, 0.1, (0.6, 1.4))
    piece.add(sheet, PILING, vary=0, info={"rust": 0.55})
    piece.add(panel(-1, 2.04, 1, COPING + 0.02), PILING, vary=0, info={"rust": 0.55})
    add_weed(piece, ((-0.78, 0.8), (-0.72, 0.45), (-0.25, 1.05), (0.22, 0.4), (0.28, 0.7), (0.75, 0.95)), 0.106, 2.07)
    add_growth(piece, 2)
    return piece


def build_wall_brick():
    """A warehouse's old bricks, a few of them pushed out."""
    piece = new_piece("wallBrick")
    add_body(piece, 2, MORTAR, (0.45, 0.45, 0.50), joints=(0.1,))

    add_bricks(piece, -1, 1, 0, COPING, 10, proud=((3, 1), (6, 2), (8, 0), (4, 3)))
    add_growth(piece, 2)
    return piece


def build_wall_concrete():
    """A quay wall, cast in panels, with a tyre as a fender."""
    piece = new_piece("wallConcrete")
    add_body(piece, 2, (0.33, 0.36, 0.40), (0.50, 0.53, 0.55), joints=(0,))
    for left, right in ((-1, 0), (0, 1)):
        for low, high in ((0, 0.72), (0.72, 1.44), (1.44, COPING)):
            x0, x1 = left + (0.009 if left else 0), right - (0 if right else 0.009)
            piece.add(panel(x0, low + 0.009, x1, high - 0.009, 0.012), CONCRETE, vary=0.05)
            if low:
                for x in (left + 0.2, right - 0.2):
                    hole = polygon([(x - 0.025, high - 0.14, 0.016), (x, high - 0.165, 0.016), (x + 0.025, high - 0.14, 0.016), (x, high - 0.115, 0.016)])
                    piece.add(hole, (0.30, 0.32, 0.36), vary=0)
    x, y = -0.38, 1.18
    tyre = ring(0.25, 0.07, 10, 4)
    piece.add(tyre, 0x4A4C56, at=(x, y, 0.085), turn=(0, math.pi / 2, 0), vary=0.03)
    for dx in (-0.08, 0.08):
        beam(piece, (x + dx, y + 0.24, 0.13), (x + dx * 2.2, COPING, 0.04), 0.022, ROPE, sides=3)
    add_weed(piece, ((x - 0.05, 0.4), (x + 0.12, 0.28)), 0.1, y - 0.3)
    add_growth(piece, 2)
    return piece


def build_wall_timber():
    """Tarred planks behind posts."""
    piece = new_piece("wallTimber")
    add_body(piece, 2, (0.24, 0.23, 0.24), (0.42, 0.39, 0.36), joints=(-0.25,))
    courses = 7
    tall = COPING / courses
    for row in range(courses):
        low = row * tall
        # Planks end behind the posts.
        joints = (-1, -0.5, 1) if row % 3 == 0 else (-1, 0.5, 1) if row % 3 == 1 else (-1, 1)
        for left, right in zip(joints, joints[1:]):
            lap = [(0.0, low + tall), (0.034, low + 0.014), (0.0, low + 0.014)]
            plank = extrusion(lap, (left, right), closed=False)
            for x in (left, right):
                if abs(x) == 1:
                    corners = [plank.verts.new((x, y, z)) for z, y in lap]
                    plank.faces.new(corners[::-1] if x < 0 else corners)
            piece.add(plank, piece.random.choice(TIMBER), vary=0.07)
    for x in (-0.5, 0.5):
        lean = piece.jitter(0.012)
        piece.add(stretched(cylinder(0.125, 0.11, 2.0, 7, chamfer=0), 1, 1, 0.95), POST, at=(x, 1.001, 0.025), turn=(0.2, 0, lean))
        for y in (0.62, 1.72):
            piece.add(boss(0.07, 0.07, 0.03, 0.015, bottom=False), IRON, at=(x, y, 0.128), info={"rust": 0.7})
    add_growth(piece, 2)
    return piece


# The rare ones.


def add_glyphs(piece, x, y, z, size, color, words, gap=0.28):
    """Letters that nobody can read, from strokes in a square of 1: the Bloom has seen letters."""
    for i, strokes in enumerate(words):
        for left, bottom, right, top in strokes:
            at = x + i * size * (1 + gap)
            shape = panel(at + left * size, y + bottom * size, at + right * size, y + top * size, z)
            piece.add(shape, color, vary=0.04)


# Almost an E with one arm too many, a mirrored F, a T on its head with a dot, and so on.
ALMOST = (
    ((0, 0, 0.22, 1), (0.22, 0.8, 0.8, 1), (0.22, 0.4, 0.8, 0.6), (0.58, 0, 0.8, 0.4)),
    ((0.55, 0, 0.77, 1), (0, 0.8, 0.55, 1), (0.15, 0.36, 0.55, 0.56)),
    ((0, 0, 0.85, 0.2), (0.32, 0.2, 0.54, 0.72), (0.32, 0.82, 0.54, 1)),
    ((0, 0.3, 0.22, 1), (0.6, 0, 0.82, 1), (0.22, 0.4, 0.6, 0.6)),
    ((0, 0.8, 0.8, 1), (0, 0, 0.22, 0.65), (0.22, 0.22, 0.8, 0.42)),
)


def add_fish(piece, at, size, color):
    """Seen from its side, swimming to the left, through the air."""
    x, y, z = at
    piece.add(stretched(ball(1), size * 0.5, size * 0.3, size * 0.16), color, at=at, vary=0, info={"clean": True})
    tail = polygon([(x + size * 0.38, y, z), (x + size * 0.85, y - size * 0.28, z), (x + size * 0.72, y, z), (x + size * 0.85, y + size * 0.3, z)])
    piece.add(tail, color, vary=0, info={"clean": True})
    eye = size * 0.05
    piece.add(panel(x - size * 0.3 - eye, y + size * 0.02, x - size * 0.3 + eye, y + size * 0.02 + eye * 2, z + size * 0.15), DARK, vary=0, info={"clean": True})


def build_wall_containers():
    """Two containers, one on the other. Somebody has cut a window into the upper one, with curtains.
    The fishbowl on its sill is empty, because the fish is out."""
    piece = new_piece("wallContainers")
    add_body(piece, 4, DARK, CORAL, rust=0.3, joints=(1.0,), front=False)
    middle = 1.06
    piece.add(corrugation(-2, 2, 0.1, middle - 0.1, 10, 0.055), TEAL, vary=0, info={"rust": 0.25})
    piece.add(corrugation(-2, 2, middle + 0.12, COPING - 0.03, 10, 0.055), CORAL, vary=0, info={"rust": 0.25})
    piece.add(panel(-2, COPING - 0.05, 2, COPING + 0.02), CORAL, vary=0)
    for y, tall, color in ((0.06, 0.12, TEAL), (middle - 0.055, 0.11, TEAL), (middle + 0.06, 0.12, CORAL)):
        piece.add(boss(4, tall, 0.085, 0.012), color, at=(0, y, 0), vary=0.1, info={"rust": 0.35})
    for x, low, high, color in ((-1.93, 0, middle, TEAL), (1.93, 0, middle, TEAL), (-1.93, middle, COPING, CORAL), (1.93, middle, COPING, CORAL)):
        piece.add(boss(0.14, high - low - 0.01, 0.1, 0.015), color, at=(x, (low + high) / 2, 0), vary=0.1, info={"rust": 0.4})
    add_glyphs(piece, -1.62, 1.42, 0.062, 0.4, CREAM, ALMOST[:4])
    # The window.
    x, y = 1.12, 1.66
    piece.add(boss(0.86, 0.66, 0.075, 0.015), CREAM, at=(x, y, 0), vary=0.02)
    piece.add(panel(x - 0.36, y - 0.26, x + 0.36, y + 0.26, 0.079), 0x34404E, vary=0, info={"clean": True})
    for side in (-1, 1):
        edge, inner, tied = x + side * 0.36, x + side * 0.04, x + side * 0.27
        points = [(edge, y - 0.26, 0.085), (tied, y - 0.26, 0.085), (tied - side * 0.02, y - 0.08, 0.1), (inner, y + 0.26, 0.085), (edge, y + 0.26, 0.085)]
        piece.add(polygon(points if side < 0 else points[::-1]), MUSTARD, vary=0.05, info={"clean": True})
    piece.add(boss(0.98, 0.06, 0.155, 0.006), CREAM, at=(x, y - 0.35, 0), vary=0.05)
    piece.add(stretched(cylinder(0.085, 0.115, 0.13, 7, chamfer=0), 1, 1, 0.5), 0xA9C4C8, at=(x + 0.12, y - 0.255, 0.1), vary=0, info={"clean": True})
    add_fish(piece, (x - 0.17, y, 0.125), 0.2, 0xE88A4A)
    add_growth(piece, 4, buds=3)
    return piece


def add_sock(piece, x, y, z, size):
    """The other one of the pair: its twin is stuck in locker 13, in Slackwater Row."""
    for i in range(4):
        band = boss(0.1 * size, 0.076 * size, 0.035 * size, 0.004, bottom=False)
        piece.add(band, (0xD87848, 0xE8DCC0)[i % 2], at=(x, y - i * 0.072 * size, z), vary=0, info={"clean": True})
    foot = boss(0.19 * size, 0.085 * size, 0.045 * size, 0.008)
    piece.add(foot, 0xD87848, at=(x + 0.045 * size, y - 0.29 * size, z), turn=(0, 0, -0.15), vary=0, info={"clean": True})


def build_wall_warehouse():
    """A warehouse's front. Its sliding door stands open, and behind it is another one, and behind that
    another. The hoist holds a sock."""
    piece = new_piece("wallWarehouse")
    add_body(piece, 4, MORTAR, (0.45, 0.45, 0.50), joints=(-0.7, 0.65))
    left, right, high = -0.45, 1.55, 1.82

    def behind_door(a, b, low, _high):
        return a > left - 0.3 and b < right + 0.3 and low < high - 0.1

    add_bricks(piece, -2, 2, 0, COPING, 10, skip=behind_door)
    # The opening, and the doors in it, each a little smaller.
    piece.add(panel(left - 0.02, 0, right + 0.02, high, 0.016), DARK, vary=0, info={"clean": True})
    piece.add(panel(1.0, 0, 1.36, 1.6, 0.026), CORAL, vary=0)
    piece.add(panel(1.2, 0, 1.345, 1.4, 0.03), DARK, vary=0, info={"clean": True})
    piece.add(panel(1.2, 0, 1.29, 1.24, 0.036), MUSTARD, vary=0)
    piece.add(boss(0.035, 0.2, 0.03, 0.006), CREAM, at=(1.13, 0.85, 0.026))
    piece.add(boss(0.022, 0.12, 0.02, 0.004), CREAM, at=(1.25, 0.72, 0.036))
    # The door, of planks, on its rail.
    start, end, count = -0.62, 1.0, 5
    wide = (end - start) / count
    piece.add(boss(end - start, high - 0.08, 0.06, 0.004), (0.20, 0.33, 0.35), at=((start + end) / 2, (high + 0.08) / 2, 0.0), vary=0)
    for i in range(count):
        x = start + i * wide
        piece.add(panel(x + 0.012, 0.1, x + wide - 0.012, high - 0.02, 0.064), TEAL, vary=0.08, info={"rust": 0.1})
    for y in (0.36, 1.5):
        piece.add(boss(end - start - 0.04, 0.13, 0.03, 0.012), 0x5E9696, at=((start + end) / 2, y, 0.064), vary=0.05)
    piece.add(boss(0.05, 0.34, 0.06, 0.012), STEEL, at=(end - 0.12, 0.92, 0.064), info={"rust": 0.4})
    add_glyphs(piece, -0.32, 0.72, 0.068, 0.42, CREAM, (ALMOST[4], ALMOST[1]), gap=0.35)
    piece.add(boss(2.5, 0.08, 0.1, 0.012), STEEL, at=(0.42, high + 0.05, 0.012), info={"rust": 0.45})
    for x in (start + 0.25, end - 0.25):
        piece.add(boss(0.09, 0.24, 0.03, 0.01), IRON, at=(x, high, 0.112), info={"rust": 0.5})
    # The hoist, folded against the wall, and its hook.
    piece.add(boss(0.12, 1.0, 0.07, 0.012), STEEL, at=(-1.82, 1.5, 0.012), info={"rust": 0.4})
    beam(piece, (-1.8, 1.88, 0.09), (-0.9, 1.88, 0.09), 0.09, MUSTARD, info={"rust": 0.25})
    beam(piece, (-1.8, 1.2, 0.08), (-1.15, 1.84, 0.08), 0.06, MUSTARD, info={"rust": 0.25})
    x = -1.0
    piece.add(cylinder(0.1, 0.1, 0.05, 8, chamfer=0), IRON, at=(x, 1.86, 0.125), turn=(0, math.pi / 2, 0))
    beam(piece, (x, 1.78, 0.11), (x, 1.34, 0.11), 0.025, ROPE, sides=3)
    hook = [(x, 1.36, 0.11), (x, 1.24, 0.11), (x + 0.09, 1.16, 0.11), (x + 0.02, 1.08, 0.11), (x - 0.08, 1.14, 0.11)]
    piece.add(line(hook, 0.026, 3), STEEL, vary=0)
    add_sock(piece, x, 1.06, 0.098, 1.35)
    add_growth(piece, 4, gap=(0.95, 1.45), buds=3)
    return piece


def footprint(x, y, size, turn):
    """Three toes and a heel, one web between them, pointing up."""
    outline = [(-0.13, -0.5), (0.13, -0.5), (0.5, 0.36), (0.2, 0.2), (0, 0.6), (-0.2, 0.2), (-0.5, 0.36)]
    cos, sin = math.cos(turn), math.sin(turn)
    return polygon([(x + (a * cos - b * sin) * size, y + (a * sin + b * cos) * size, 0.02) for a, b in outline])


def build_wall_door_too_high():
    """A door halfway up, with a doormat on its sill. Wet footprints go up the wall to it, and the
    bell pull is long enough for guests who can't do that."""
    piece = new_piece("wallDoorTooHigh")
    add_body(piece, 2, (0.40, 0.42, 0.44), (0.50, 0.52, 0.54), joints=(0.3,), front=False)
    xs, ys = (-1, -0.45, 0.45, 1), (0, 0.5, 1.2, COPING)
    for x0, x1 in zip(xs, xs[1:]):
        for y0, y1 in zip(ys, ys[1:]):
            piece.add(panel(x0, y0, x1, y1, 0), PLASTER, vary=0.02)
    # Where the plaster came off.
    for x, y, wide in ((-0.78, 1.62, 0.34), (-0.68, 1.42, 0.38), (0.8, 0.52, 0.36), (0.72, 0.32, 0.3)):
        piece.add(panel(x - wide / 2, y - 0.085, x + wide / 2, y + 0.085, 0.01), BRICKS[0], vary=0.08)
    low, high = 0.98, 2.07
    middle = (low + high) / 2
    piece.add(boss(0.94, high - low + 0.02, 0.09, 0.015), CREAM, at=(0, middle, 0), vary=0.02)
    piece.add(panel(-0.37, low, 0.37, high - 0.08, 0.094), CORAL, vary=0)
    for y, tall in ((1.25, 0.34), (1.7, 0.36)):
        piece.add(boss(0.52, tall, 0.022, 0.022), 0xD08470, at=(0, y, 0.094), vary=0.02)
    piece.add(boss(0.07, 0.07, 0.05, 0.02), MUSTARD, at=(0.31, 1.43, 0.094), vary=0)
    piece.add(boss(1.06, 0.08, 0.155, 0.006), (0.50, 0.53, 0.55), at=(0, low - 0.04, 0))
    # The mat, over the edge of the sill.
    for i, color in enumerate((MUSTARD, CREAM, MUSTARD)):
        x0 = -0.3 + i * 0.2
        mat = bmesh.new()
        rows = [
            [mat.verts.new((x, y, z)) for x in (x0, x0 + 0.2)]
            for y, z in ((low - 0.13, 0.158), (low + 0.012, 0.16), (low + 0.018, 0.095))
        ]
        for a, b in zip(rows, rows[1:]):
            mat.faces.new((a[0], a[1], b[1], b[0]))
        piece.add(mat, color, vary=0.03, info={"clean": True})
    for i in range(4):
        side = -1 if i % 2 else 1
        piece.add(footprint(-0.02 + side * 0.11, 0.12 + i * 0.15, 0.17, -side * 0.12), 0x34485A, vary=0.05, info={"clean": True})
    x = 0.66
    piece.add(boss(0.12, 0.12, 0.07, 0.03), MUSTARD, at=(x, 1.86, 0), vary=0)
    beam(piece, (x, 1.84, 0.06), (x + 0.02, 0.86, 0.05), 0.02, ROPE, sides=3)
    piece.add(cylinder(0.045, 0.02, 0.12, 5, chamfer=0), CORAL, at=(x + 0.02, 0.82, 0.05), vary=0)
    # Nothing grows where so many feet have passed.
    add_growth(piece, 2, gap=(-0.32, 0.3))
    return piece


def add_boot(piece, x, y, z, color):
    """From behind: whoever wore it was on the way in."""
    clean = {"clean": True}
    shaft = bmesh.new()
    low, high = [[shaft.verts.new((math.sin(a) * r, up, math.cos(a) * r)) for a in (math.tau * (i + 0.5) / 5 for i in range(5))] for r, up in ((0.066, 0.05), (0.08, 0.3))]
    for i in range(5):
        j = (i + 1) % 5
        shaft.faces.new((low[i], low[j], high[j], high[i]))
    piece.add(shaft, color, at=(x, y, z), vary=0.03, info=clean)
    for r, up, inside in ((0.08, 0.3, color), (0.055, 0.304, DARK)):
        rim = [(math.sin(a) * r, up, math.cos(a) * r) for a in (math.tau * (i + 0.5) / 5 for i in range(5))]
        piece.add(polygon(rim), inside, at=(x, y, z), vary=0, info=clean)
    foot = boss(0.13, 0.25, 0.09, 0.012)
    piece.add(foot, color, at=(x, y, z - 0.06), turn=(0, -math.pi / 2, 0), vary=0.03, info=clean)


def build_wall_stairs():
    """Stairs that lead into the wall, with a handrail that goes on inside it. Somebody took their boots
    off first."""
    piece = new_piece("wallStairs")
    add_body(piece, 2, (0.40, 0.42, 0.46), (0.45, 0.45, 0.50), joints=(-0.4,), front=False)
    half, high, deep = 0.6, 1.9, -0.46
    piece.add(panel(-1, 0, -half, COPING), BRICKS[1], vary=0)
    piece.add(panel(half, 0, 1, COPING), BRICKS[1], vary=0)
    piece.add(panel(-half, high, half, COPING), BRICKS[1], vary=0)
    # Inside, up to where it is bricked up.
    piece.add(polygon([(-half, 0, 0), (-half, 0, deep), (-half, high, deep), (-half, high, 0)]), (0.45, 0.43, 0.48), vary=0)
    piece.add(polygon([(half, 0, 0), (half, 0, deep), (half, high, deep), (half, high, 0)][::-1]), (0.45, 0.43, 0.48), vary=0)
    piece.add(panel(-half, 0, half, high, deep), MORTAR, vary=0)
    for row in range(3):
        y = 0.92 + row * 0.2
        joints = (-half, -0.2, 0.25, half) if row % 2 else (-half, 0.02, half)
        for a, b in zip(joints, joints[1:]):
            piece.add(panel(a + 0.01, y + 0.01, b - 0.01, y + 0.19, deep + 0.01), piece.random.choice(BRICKS), vary=0.06)
    # The steps. The lowest is a small landing.
    fronts = [0.15, -0.06, -0.14, -0.22, -0.30, -0.38]
    rise = 0.165
    for i, z in enumerate(fronts):
        y = i * rise
        behind = fronts[i + 1] if i + 1 < len(fronts) else deep
        wide = half if i else half + 0.06
        # Paler towards the top, where the light of the room doesn't reach.
        color = tuple(c * (1 + 0.06 * i) for c in (0.60, 0.62, 0.62))
        piece.add(panel(-wide, y, wide, y + rise, z), tuple(c * 0.66 for c in color), vary=0.03)
        piece.add(polygon([(-wide, y + rise, z), (wide, y + rise, z), (wide, y + rise, behind), (-wide, y + rise, behind)]), color, vary=0.05)
        if not i:
            for side in (-1, 1):
                x = wide * side
                points = [(x, y, z), (x, y, 0), (x, y + rise, 0), (x, y + rise, z)]
                piece.add(polygon(points if side > 0 else points[::-1]), color, vary=0)
    # Stones around the opening.
    stone = (0.53, 0.55, 0.57)
    for side in (-1, 1):
        for y, tall, wide in ((0.62, 0.52, 0.2), (1.1, 0.42, 0.26), (1.58, 0.52, 0.2)):
            piece.add(boss(wide, tall, 0.05, 0.014, bottom=False), stone, at=(side * (half + wide / 2 - 0.01), y, 0), vary=0.06)
    piece.add(boss(1.66, 0.24, 0.07, 0.015), stone, at=(0, high + 0.09, 0), vary=0.04)
    x = -half + 0.1
    rail = [(x, 0.18, 0.1), (x, 0.86, 0.1), (x, 1.68, deep - 0.02)]
    piece.add(line(rail, 0.03, 3), MUSTARD, vary=0, info={"rust": 0.2})
    for x, turn in ((0.24, 0.0), (0.42, 0.0)):
        add_boot(piece, x, rise, 0.06, MUSTARD)
    add_growth(piece, 2, gap=(-half - 0.06, half + 0.06))
    return piece


# The pillars, which can be walked around.


def add_mound(piece, inner, outer, count=11, buds=3):
    """The Bloom around the foot of a pillar."""
    rng = piece.random
    bm = bmesh.new()
    rows = []
    for i in range(count):
        a = math.tau * i / count
        out, tall = rng.uniform(inner + 0.05, outer), rng.uniform(0.08, 0.26)
        rows.append([
            bm.verts.new((math.sin(a) * r, y, math.cos(a) * r)) for r, y in ((out, 0), (inner * 0.8, tall))
        ])
    for i in range(count):
        a, b = rows[i], rows[(i + 1) % count]
        bm.faces.new((a[0], b[0], b[1], a[1]))
    piece.add(bm, MOSS, vary=0, info={"moss": True})
    for i in range(buds):
        a = rng.uniform(-1.6, 1.6)
        x, z, tall = math.sin(a) * (inner + 0.06), math.cos(a) * (inner + 0.06), rng.uniform(0.25, 0.42)
        piece.add(polygon([(-0.05, 0, 0), (0.05, 0, 0), (0, tall, 0)]), FRESH, at=(x, 0.03, z), turn=(a * 0.5, 0, 0), info={"moss": True})
        piece.add(cylinder(0.032, 0, 0.075, 3, chamfer=0), BUD, at=(x, tall + 0.03, z), glow=0.8)


def build_crane_leg():
    """The foot of a crane that isn't there. Its hook still hangs, from nothing."""
    piece = new_piece("craneLeg", PILLAR_LIFT)
    paint = 0xA69F7E
    height = 3.4
    wide, narrow = 0.48, 0.36

    def corner(i, y):
        reach = wide + (narrow - wide) * y / height
        return Vector(((-1, 1, 1, -1)[i % 4] * reach, y, (1, 1, -1, -1)[i % 4] * reach))

    piece.add(kit.box(1.14, 0.2, 1.14, chamfer=0.02), (0.47, 0.50, 0.53), at=(0, 0.1, 0))
    for i in range(4):
        beam(piece, corner(i, 0.18), corner(i, height), 0.1, paint, info={"rust": 0.35})
        foot = corner(i, 0.24)
        piece.add(kit.box(0.24, 0.08, 0.24, chamfer=0), STEEL, at=foot, info={"rust": 0.7})
    levels = [0.5, 1.45, 2.35, 3.25]
    for j, y in enumerate(levels):
        for i in range(4):
            beam(piece, corner(i, y), corner(i + 1, y), 0.06, paint, sides=3, info={"rust": 0.3})
    for j, (low, up) in enumerate(zip(levels, levels[1:])):
        for i in range(4):
            a, b = (i, i + 1) if (i + j) % 2 else (i + 1, i)
            beam(piece, corner(a, low), corner(b, up), 0.045, paint, sides=3, info={"rust": 0.3})
    # A plate with a number that isn't one.
    front = wide + (narrow - wide) * 1.9 / height
    piece.add(boss(0.5, 0.42, 0.03, 0.01), CREAM, at=(0, 1.9, front + 0.045), vary=0, info={"rust": 0.2})
    add_glyphs(piece, -0.12, 1.77, front + 0.08, 0.27, DARK, (ALMOST[0],))
    beam(piece, (0, 3.5, 0), (0, 1.32, 0), 0.03, IRON)
    piece.add(kit.box(0.2, 0.26, 0.16), CORAL, at=(0, 1.26, 0))
    hook = [(0, 1.14, 0), (0, 0.98, 0), (0.13, 0.86, 0), (0.04, 0.72, 0), (-0.11, 0.8, 0)]
    piece.add(line(hook, 0.04, 4), STEEL, vary=0)
    add_mound(piece, 0.6, 0.83)
    return piece


def add_drum(piece, x, y, z, color, turn=(0, 0, 0), rust=0.25, sides=8):
    radius, tall = 0.29, 0.86
    bm = bmesh.new()
    rows = []
    for height, reach in ((0, 1), (0.42, 1), (0.47, 1.07), (0.52, 1), (1, 1.03)):
        rows.append([
            bm.verts.new((math.sin(a) * radius * reach, height * tall, math.cos(a) * radius * reach))
            for a in (math.tau * i / sides for i in range(sides))
        ])
    for low, high in zip(rows, rows[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((low[i], low[j], high[j], high[i]))
    bm.faces.new(rows[-1])
    piece.add(bm, color, at=(x, y, z), turn=turn, vary=0.06, info={"rust": rust})


def add_duck(piece, x, y, z, turn):
    """Made of rubber, and properly moored."""
    yellow = 0xF2D562
    clean = {"clean": True}
    cos, sin = math.cos(turn), math.sin(turn)

    def put(shape, color, dx, dy, dz):
        piece.add(shape, color, at=(x + dx * cos + dz * sin, y + dy, z - dx * sin + dz * cos), turn=(turn, 0, 0), vary=0, info=clean)

    put(stretched(ball(1), 0.17, 0.13, 0.25), yellow, 0, 0.11, -0.03)
    put(ball(0.13), 0xF7DE78, 0, 0.32, 0.12)
    put(kit.box(0.12, 0.045, 0.13, chamfer=0), 0xE0703C, 0, 0.3, 0.27)
    for side in (-1, 1):
        eye = [(0, -0.022, 0.022), (0, -0.022, -0.022), (0, 0.022, -0.022), (0, 0.022, 0.022)]
        put(polygon(eye if side > 0 else eye[::-1]), DARK, side * 0.118, 0.36, 0.16)
    put(polygon([(-0.1, 0, 0), (0.1, 0, 0), (0, 0.06, -0.14)]), yellow, 0, 0.17, -0.18)


def build_drum_stack():
    """Three drums, two and one, and on top a rubber duck, moored with a rope as thick as itself."""
    piece = new_piece("drumStack", PILLAR_LIFT)
    slate, coral, teal = 0x6E7C88, CORAL, TEAL
    tall = 0.86
    for i, color in enumerate((teal, slate, coral)):
        a = math.tau * i / 3 + 0.5
        add_drum(piece, math.sin(a) * 0.36, 0, math.cos(a) * 0.36, color, (i * 0.4, 0, 0))
    for i, color in enumerate((slate, MUSTARD)):
        a = math.pi * i + 1.25
        add_drum(piece, math.sin(a) * 0.31, tall, math.cos(a) * 0.31, color, (i * 0.7, 0, 0))
    add_drum(piece, 0.03, 2 * tall, 0.02, teal, (0.2, 0, 0.03), rust=0.4, sides=9)
    top = 3 * tall
    add_duck(piece, 0.03, top, 0.02, 1.1)
    rope = [(0.13, top + 0.1, -0.04), (0.3, top + 0.06, 0.1), (0.37, top - 0.3, 0.17), (0.36, tall * 2 + 0.12, 0.12)]
    piece.add(line(rope, 0.03, 4), ROPE, vary=0)
    piece.add(ring(0.31, 0.032, 8, 3), ROPE, at=(0.03, tall * 2 + 0.16, 0.02), turn=(0, 0.06, 0.04), vary=0.03)
    add_mound(piece, 0.62, 0.83)
    return piece


def build_mooring_post():
    """As thick as a tree, with rope upon rope, for ships that never came. The thickest one holds a
    paper boat."""
    piece = new_piece("mooringPost", PILLAR_LIFT)
    rng = piece.random
    sides, height = 9, 2.55
    bm = bmesh.new()
    rows = []
    twist = [rng.uniform(0.92, 1.08) for _ in range(sides)]
    for y, reach in ((0, 0.56), (0.7, 0.5), (1.7, 0.46), (2.4, 0.48), (height, 0.4)):
        rows.append([
            bm.verts.new((math.sin(a) * reach * twist[i], y, math.cos(a) * reach * twist[i]))
            for i, a in ((i, math.tau * i / sides) for i in range(sides))
        ])
    for low, up in zip(rows, rows[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((low[i], low[j], up[j], up[i]))
    # Its top, with the heartwood in the middle.
    heart = [(v.co.x * 0.55, height, v.co.z * 0.55) for v in rows[-1]]
    inner = [bm.verts.new(p) for p in heart]
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((rows[-1][i], rows[-1][j], inner[j], inner[i]))
    piece.add(bm, (0.37, 0.35, 0.36), vary=0)
    piece.add(polygon(heart), (0.50, 0.44, 0.38), vary=0)
    ropes = (
        (2.12, 0.06, ROPE), (2.0, 0.06, ROPE), (1.86, 0.055, 0xB8A98A), (1.45, 0.05, 0x6E8C8C), (1.34, 0.05, 0x6E8C8C),
        (0.86, 0.075, 0xC9B896),
    )
    for y, thick, color in ropes:
        piece.add(ring(0.51, thick, 9, 3), color, at=(0, y, 0), turn=(rng.uniform(0, 1), piece.jitter(0.07), piece.jitter(0.07)), vary=0.05)
    # Loops that hang from the coils.
    for a, b, y, drop, color in ((-0.9, 0.15, 1.96, 0.42, ROPE), (0.1, 1.1, 1.4, 0.36, 0x6E8C8C), (0.5, 1.5, 2.04, 0.3, 0xB8A98A)):
        points = []
        for i in range(6):
            t = i / 5
            at = a + (b - a) * t
            points.append((math.sin(at) * 0.6, y - drop * 4 * t * (1 - t), math.cos(at) * 0.6))
        piece.add(line(points, 0.036, 3), color, vary=0.05)
    # The thickest, down to the paper boat.
    piece.add(line([(-0.3, 0.86, 0.5), (-0.2, 0.5, 0.64), (-0.16, 0.26, 0.7), (-0.06, 0.24, 0.7)], 0.05, 4), 0xC9B896, vary=0)
    paper = 0xF4F0E4
    x, y, z = 0.2, 0.1, 0.68
    long, wide, deep = 0.32, 0.11, 0.16
    hull = bmesh.new()
    left, right = hull.verts.new((-long, deep, 0)), hull.verts.new((long, deep, 0))
    keel = [hull.verts.new((dx, 0, 0)) for dx in (-long * 0.55, long * 0.55)]
    front, behind = hull.verts.new((0, deep * 0.7, wide)), hull.verts.new((0, deep * 0.7, -wide))
    for face in (
        (left, keel[0], front), (keel[0], keel[1], front), (keel[1], right, front),
        (keel[0], left, behind), (keel[1], keel[0], behind), (right, keel[1], behind),
    ):
        hull.faces.new(face)
    turn = (0.12, 0, 0.06)
    clean = {"clean": True}
    piece.add(hull, paper, at=(x, y, z), turn=turn, vary=0, info=clean)
    inside = polygon([(-long, deep, 0), (0, deep * 0.7, wide), (long, deep, 0), (0, deep * 0.7, -wide)])
    piece.add(inside, 0x9C9CA4, at=(x, y, z), turn=turn, vary=0, info=clean)
    # Its folded peak.
    peak = polygon([(-long * 0.5, deep * 0.8, 0.02), (long * 0.5, deep * 0.8, 0.02), (0, deep * 2.3, -0.05)])
    piece.add(peak, 0xFFFCF0, at=(x, y, z), turn=turn, vary=0, info=clean)
    add_mound(piece, 0.55, 0.8)
    return piece


PIECES = [
    build_wall_piling,
    build_wall_brick,
    build_wall_concrete,
    build_wall_timber,
    build_wall_containers,
    build_wall_warehouse,
    build_wall_door_too_high,
    build_wall_stairs,
    build_crane_leg,
    build_drum_stack,
    build_mooring_post,
]
