"""The food stall of Slackwater Row's market, for `npm run models:slackwater`: the first piece made of the shared surfaces,
see `cover` in `slackwaterKit.py`.

What changes its outline or casts a shadow is modelled: an awning that sags between its ropes, posts that were never
quite straight, boards of all lengths. What lies on it is the surface's. Nothing of it moves in the wind.
"""

import math

import bmesh
from mathutils import Vector

from slackwaterKit import IRON, ROPE, ball, cut, cylinder, line, mix, ramp, ring, sag, value_noise
from slackwaterTrades import (
    AWNING,
    BULB,
    COUNTER,
    COUNTER_Z,
    KEEPER,
    box,
    fish,
    loft,
    new_piece,
    sheet,
    slab,
    tube,
    weather,
)

# Everything around people is a little muted, so that they stand out from it.
BRICK = (0.53, 0.29, 0.25)
SAILCLOTH = (0.66, 0.61, 0.51)
PATCH = (0.36, 0.44, 0.48)
POST = (0.43, 0.35, 0.27)
MENDED = (0.52, 0.43, 0.32)
TOP = (0.56, 0.45, 0.33)
BOARDS = ((0.50, 0.30, 0.23), (0.46, 0.27, 0.21), (0.53, 0.34, 0.26))
SOOT = (0.12, 0.11, 0.10)
TIN = (0.56, 0.60, 0.61)

BACK, FRONT = 2.72, 2.4
WIDTH = 2.7
STRIPES = 9


def awning(u, v):
    """Tied up at its corners and halfway along the back. In between it hangs."""
    tied = ramp(0.75, 0.2, v)
    between = abs(math.sin(math.tau * u)) * tied + math.sin(math.pi * u) * (1 - tied)
    hem = 0.17 * math.sin(math.pi * u) ** 0.8 * ramp(0.3, 1, v)
    ridge = 0.06 * abs(math.sin(math.tau * u)) * ramp(0.6, 0, v)
    belly = 0.09 * math.sin(math.pi * v) * (0.55 + 0.45 * between)
    y = BACK + (FRONT - BACK) * v - hem - ridge - belly
    deep = AWNING[1] - AWNING[0] + 0.1
    # Drawn in where nothing holds it.
    drawn = 0.05 * math.sin(math.pi * u) * (v - 0.5)
    x = (u - 0.5) * (WIDTH - 0.07 * math.sin(math.pi * v))
    return (x, y, AWNING[0] - 0.03 + deep * v - drawn)


def paint(piece, part, at, normal, color, middle):
    info = piece.infos[part]
    if "stripes" in info:
        stripe = int((middle.x / WIDTH + 0.5) * STRIPES)
        color = SAILCLOTH if stripe % 2 else BRICK
    if "stripes" in info or info.get("cloth"):
        # Bleached where it lies open to the sky, and grimy where water runs down to and stands.
        down = ramp(AWNING[0], AWNING[1], at.z)
        value = 1.06 + 0.1 * value_noise(at, 1.3, 9)
        value *= 1 - 0.2 * ramp(0.55, 1.05, down + 0.25 * value_noise(at, 2.0, 3))
        value *= 1 - 0.14 * ramp(0.12, 0.0, down)
        color = mix(color, (0.62, 0.56, 0.46), 0.16 * ramp(-0.1, 0.4, value_noise(at, 1.1, 21)))
        return tuple(c * value for c in color)
    color = weather(piece, part, at, normal, color, middle)
    # Grime creeps up from the deck, and soot spreads around the fire.
    color = mix(color, (0.16, 0.14, 0.12), 0.55 * ramp(0.42, 0.0, at.y + 0.12 * value_noise(at, 3, 5)))
    away = math.hypot(at.x - POT[0], (at.z - POT[1]) * 1.2)
    if info.get("sooty"):
        color = mix(color, SOOT, 0.6 * ramp(0.62, 0.28, away))
    return color


def weathering(_piece, _part, at, _normal):
    """Damp at its feet."""
    return 1.0, 0.6 * ramp(0.22, 0.0, at.y)


def add_awning(piece):
    piece.add(sheet(awning, STRIPES * 2, 7, 0.012, rim=False), SAILCLOTH, info={"stripes": True}, vary=0, surface="canvas", smooth=True)
    # Its hem: a flap for each stripe, no two as long, and one torn off.
    rng = piece.random
    half = WIDTH / STRIPES / 2
    for i in range(STRIPES):
        long = 0.05 if i == 6 else rng.uniform(0.15, 0.23)
        left, right = Vector(awning(i / STRIPES, 1)), Vector(awning((i + 1) / STRIPES, 1))
        middle = (left + right) / 2
        lean = math.atan2(right.y - left.y, right.x - left.x)
        skew = rng.uniform(-0.03, 0.03)
        shape = slab(
            [(-half, 0.015), (-half, -long * 0.6), (-half * 0.55 + skew, -long), (half * 0.45 + skew, -long * rng.uniform(0.85, 1.05)), (half, -long * 0.62), (half, 0.015)],
            0.012,
        )
        color = SAILCLOTH if i % 2 else BRICK
        piece.add(shape, color, at=middle, turn=(0, rng.uniform(-0.12, 0.05), lean), info={"cloth": True}, vary=0.05, surface="canvas")

    def patch(u, v):
        x, y, z = awning(0.27 + 0.15 * u + 0.02 * v, 0.3 + 0.42 * v - 0.05 * u)
        return (x, y + 0.012, z)

    piece.add(sheet(patch, 4, 4, 0.008), PATCH, info={"cloth": True, "lies": True}, vary=0, surface="canvas", smooth=True)
    # A few big stitches at its corners.
    for u, v, yaw in ((0.06, 0.06, 0.8), (0.94, 0.05, -0.8), (0.05, 0.94, -0.7), (0.95, 0.95, 0.8), (0.5, 0.02, 0.1)):
        x, y, z = patch(u, v)
        piece.add(box(0.016, 0.006, 0.06, chamfer=0), (0.50, 0.46, 0.38), at=(x, y + 0.003, z), turn=(yaw, 0.3, 0), vary=0.1, info={"lies": True})


def crooked(piece, start, end, thick, bend):
    """A pole from one point to another, a little bent, and thinner at its end."""
    start, end = Vector(start), Vector(end)
    side = Vector((piece.jitter(bend), 0, piece.jitter(bend)))
    count = 5
    shape = line([start.lerp(end, i / count) + side * math.sin(math.pi * i / count) for i in range(count + 1)], thick, 6)
    long = (end - start).normalized()
    for vert in shape.verts:
        t = max(0, min(1, (vert.co - start).dot(long) / (end - start).length))
        middle = start.lerp(end, t) + side * math.sin(math.pi * t)
        vert.co = middle + (vert.co - middle) * (1.12 - 0.24 * t)
    return shape


def add_lashing(piece, at, radius, turns=3, turn=(0, 0, 0)):
    for i in range(turns):
        shape = ring(radius + 0.004 * (i % 2), 0.013, 6, 3)
        bmesh.ops.translate(shape, verts=shape.verts, vec=(0, (i - (turns - 1) / 2) * 0.024, 0))
        piece.add(shape, ROPE, at=at, turn=(turn[0], turn[1] + piece.jitter(0.12), turn[2]), vary=0.12)


def add_frame(piece):
    """Four thin poles that reach above the cloth, which is tied to them."""
    corners = {}
    for x, z, high, lean_x, lean_z in (
        (-1.27, AWNING[0], BACK + 0.2, -0.05, 0.02),
        (1.27, AWNING[0], BACK + 0.12, 0.03, -0.03),
        (-1.27, AWNING[1] - 0.05, FRONT + 0.13, 0.02, 0.04),
        (1.27, AWNING[1] - 0.05, FRONT + 0.22, 0.05, 0.02),
    ):
        foot, top = (x, 0, z), (x + lean_x, high, z + lean_z)
        piece.add(crooked(piece, foot, top, 0.037, 0.035), POST, vary=0.14, surface="wood")
        corners[x > 0, z > -1] = Vector(top)
        add_lashing(piece, Vector(foot).lerp(Vector(top), 0.93 if z < -1 else 0.92), 0.047)
    # Under the cloth, resting in the lashings.
    for ends, thick in ((((-1.33, BACK - 0.02, AWNING[0]), (1.33, BACK - 0.06, AWNING[0])), 0.03),):
        piece.add(crooked(piece, *ends, thick, 0.02), POST, vary=0.1, surface="wood")
    for side in (-1, 1):
        piece.add(crooked(piece, (side * 1.27, BACK - 0.06, AWNING[0] - 0.05), (side * 1.29, FRONT - 0.05, AWNING[1] + 0.02), 0.024, 0.01), POST, vary=0.1, surface="wood")
    # One was broken once: a splint, tied on twice.
    x, z = 1.27, AWNING[0]
    piece.add(box(0.05, 0.85, 0.035), MENDED, at=(x + 0.052, 0.92, z - 0.03), turn=(0.5, 0, 0.05), surface="wood")
    for y in (0.62, 1.2):
        add_lashing(piece, (x + 0.024, y, z - 0.012), 0.064, 4)
    # A brace, where it leans the most.
    piece.add(crooked(piece, (-1.29, 1.55, AWNING[0] + 0.02), (-0.8, BACK - 0.13, AWNING[0] + 0.01), 0.02, 0.01), MENDED, surface="wood")
    # The front hangs from a rope, as nobody found a fourth pole.
    left, right = corners[False, True], corners[True, True]
    tube(piece, sag(left - Vector((0, 0.08, 0)), right - Vector((0, 0.16, 0)), 0.14, 8), 0.011, ROPE, sides=3)


def board(length, height, depth, rng, along_x=True):
    """A board whose ends were never sawn straight."""
    shape = box(length, height, depth, chamfer=0.012)
    left, right = rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12)
    for vert in shape.verts:
        lean = left if vert.co.x < 0 else right
        vert.co.x += lean * vert.co.z
    return shape


def add_counter(piece, width=2.5, depth=0.76):
    rng = piece.random
    # Its top: three boards that don't end together, the middle one worn down.
    deep = (0.27, 0.22, 0.25)
    z = COUNTER_Z - depth / 2
    for i, one in enumerate(deep):
        long = width + (0.02, -0.12, 0.05)[i]
        shape = board(long, 0.055, one - 0.012, rng)
        cut(shape, 0, [long * t for t in (-0.36, -0.22, -0.08, 0.08, 0.22, 0.36)], lambda _face: True)
        for vert in shape.verts:
            vert.co.y -= 0.018 * math.cos(math.pi * vert.co.x / long) + (0.004 if i == 1 else 0)
        at = ((0.0, 0.03, -0.02)[i], COUNTER - 0.024, z + one / 2)
        piece.add(shape, TOP, at=at, turn=(piece.jitter(0.008), 0, piece.jitter(0.006)), vary=0.12, info={"sooty": True}, surface="wood")
        z += one
    # Towards customers, boards of all heights, and one from somewhere else.
    count = 9
    for i in range(count):
        wide = width / count
        low, high = rng.uniform(0.02, 0.08), COUNTER - rng.uniform(0.06, 0.1)
        at = ((i + 0.5 - count / 2) * wide, (low + high) / 2, COUNTER_Z + depth / 2 - 0.05 + piece.jitter(0.008))
        color = PATCH if i == 6 else rng.choice(BOARDS)
        shape = box(wide - rng.uniform(0.012, 0.03), high - low, 0.03)
        slant = rng.uniform(-0.12, 0.12)
        for vert in shape.verts:
            vert.co.y += slant * vert.co.x
        piece.add(shape, color, at=at, turn=(0, 0, piece.jitter(0.02)), vary=0.1, surface="wood")
    # Legs and a rail, seen from behind.
    for x in (-1.16, 0.02, 1.15):
        for dz in (-0.3, 0.24):
            shape = box(0.065, COUNTER - 0.06, 0.065, chamfer=0.01)
            piece.add(shape, POST, at=(x, (COUNTER - 0.06) / 2, COUNTER_Z + dz), turn=(piece.jitter(0.2), piece.jitter(0.03), piece.jitter(0.04)), vary=0.1, surface="wood")
    piece.add(board(width - 0.1, 0.09, 0.03, rng), MENDED, at=(0, 0.3, COUNTER_Z - 0.28), turn=(0, 0, 0.025), surface="wood")
    # A shelf with a sack of onions and a crate.
    piece.add(board(width - 0.24, 0.03, 0.4, rng), TOP, at=(0, 0.372, COUNTER_Z - 0.04), vary=0.1, surface="wood")
    sack = [(-0.2, 0, 0.09, 0.1), (-0.12, 0, 0.15, 0.15), (0.06, 0, 0.16, 0.16), (0.17, 0.0, 0.1, 0.1), (0.21, 0.0, 0.04, 0.04), (0.28, 0.02, 0.06, 0.07)]
    piece.add(loft(sack, 9), (0.52, 0.45, 0.34), at=(-0.72, 0.53, COUNTER_Z - 0.08), turn=(0.3, 0, 0), surface="canvas", smooth=True)


POT = (0.72, COUNTER_Z)


def add_pot(piece):
    """Soup, on a drum with a fire in it."""
    x, z = POT
    piece.add(cylinder(0.33, 0.33, 0.2, 14), (0.36, 0.33, 0.31), at=(x, COUNTER + 0.1, z), surface="metal", smooth=True, info={"rust": 0.5})
    for i in range(5):
        a = -0.9 + i * 0.45
        hole = box(0.08, 0.09, 0.03, chamfer=0)
        at = (x + math.sin(a) * 0.325, COUNTER + 0.1, z + math.cos(a) * 0.325)
        piece.add(hole, 0xFF7A30, at=at, turn=(a, 0, 0), glow=2)
    rim = COUNTER + 0.58
    piece.add(cylinder(0.33, 0.4, 0.38, 16), TIN, at=(x, rim - 0.19, z), surface="metal", smooth=True)
    shape = ring(0.4, 0.028, 16, 4)
    piece.add(shape, mix(TIN, (0.8, 0.8, 0.76), 0.35), at=(x, rim, z), turn=(0, 0, 0.012), surface="metal", smooth=True)
    piece.add(cylinder(0.375, 0.375, 0.03, 16, chamfer=0), (0.74, 0.46, 0.25), at=(x, rim - 0.005, z))
    for i, color in enumerate(((0.80, 0.72, 0.52), (0.44, 0.54, 0.31), (0.66, 0.31, 0.24), (0.80, 0.72, 0.52), (0.44, 0.54, 0.31), (0.76, 0.56, 0.33), (0.66, 0.31, 0.24))):
        a, away = i * 2.4, 0.08 + 0.035 * i
        at = (x + math.cos(a) * away, rim + 0.015, z + math.sin(a) * away)
        piece.add(box(0.08, 0.03, 0.07, chamfer=0), color, at=at, turn=(a, 0, 0))
    for side in (-1, 1):
        piece.add(ring(0.07, 0.018, 6, 4), IRON, at=(x + 0.43 * side, rim - 0.1, z), turn=(0, math.pi / 2, 0.15 * side))
    tube(piece, [(x + 0.1, rim - 0.03, z + 0.05), (x + 0.4, rim + 0.34, z + 0.2)], 0.018, MENDED, sides=5, surface="wood")
    piece.mark("steam", (x, rim - 0.05, z))


def add_drying_things(piece):
    """Fish, peppers and garlic on a string along the edge of the awning, above the keeper."""
    y, z = 2.24, AWNING[1] + 0.09
    string = sag((-1.22, y + 0.03, z), (1.22, y - 0.02, z), 0.12, 12)
    piece.add(line(string, 0.01, 3), ROPE)
    for i, (x, high, _) in enumerate(string[1:-1]):
        if i == 7:
            continue
        lean = piece.jitter(0.12)
        if i % 3 == 0:
            piece.add(fish(0.4 + piece.jitter(0.06)), (0.66, 0.54, 0.38), at=(x, high - 0.21, z), turn=(piece.jitter(0.5), 0, math.pi / 2 + lean))
        elif i % 3 == 1:
            for j in range(6):
                at = (x + (j % 2 - 0.5) * 0.09, high - 0.08 - j * 0.055, z + (j % 3 - 1) * 0.02)
                piece.add(cylinder(0.0, 0.036, 0.15, 4), (0.62, 0.22, 0.16), at=at, turn=(0, 0, (j % 2 - 0.5) * 0.9 + lean), vary=0.14)
        else:
            for j in range(4):
                at = (x + (j % 2 - 0.5) * 0.07, high - 0.08 - j * 0.085, z)
                piece.add(ball(0.058), (0.78, 0.75, 0.66), at=at, vary=0.1)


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


def build_market_stall_food():
    """Soup from a big pot, things that dry on a string, and a gull with an eye on them."""
    piece = new_piece("marketStallFood")
    piece.paint = paint
    piece.weathering = weathering
    piece.face_variation = 0.015
    add_frame(piece)
    add_awning(piece)
    add_counter(piece)
    add_pot(piece)
    add_drying_things(piece)
    # Bowls, a board with a fish and a knife, and one bowl put aside for somebody, with a lid on.
    for i, color in enumerate(((0.38, 0.50, 0.56), (0.74, 0.68, 0.56), (0.62, 0.42, 0.32), (0.74, 0.68, 0.56))):
        at = (0.06 + piece.jitter(0.015), COUNTER + 0.02 + i * 0.045, COUNTER_Z + 0.16)
        piece.add(cylinder(0.07, 0.13, 0.06, 11, chamfer=0.008), color, at=at, turn=(0, piece.jitter(0.05), piece.jitter(0.05)))
    piece.add(board(0.66, 0.04, 0.36, piece.random), (0.62, 0.53, 0.38), at=(-0.55, COUNTER + 0.008, COUNTER_Z + 0.08), turn=(0.1, 0, 0), surface="wood")
    piece.add(fish(0.54), (0.44, 0.57, 0.64), at=(-0.57, COUNTER + 0.046, COUNTER_Z + 0.04), turn=(0.15, -math.pi / 2, 0))
    piece.add(box(0.2, 0.012, 0.05, chamfer=0), (0.70, 0.73, 0.74), at=(-0.42, COUNTER + 0.04, COUNTER_Z + 0.19), turn=(0.4, 0, 0))
    piece.add(box(0.12, 0.03, 0.035, chamfer=0), POST, at=(-0.57, COUNTER + 0.045, COUNTER_Z + 0.255), turn=(0.4, 0, 0))
    lidded = (0.1, COUNTER_Z - 0.2)
    piece.add(cylinder(0.08, 0.13, 0.08, 11), (0.32, 0.43, 0.56), at=(lidded[0], COUNTER + 0.03, lidded[1]))
    piece.add(cylinder(0.14, 0.03, 0.05, 11), (0.32, 0.43, 0.56), at=(lidded[0], COUNTER + 0.095, lidded[1]))
    add_gull(piece, awning(0.72, 0.6), -2.4)
    x, y, z = 1.08, 2.36, -0.36
    piece.add(line([(x, y, z), (x, y - 0.22, z)], 0.008, 3), 0x3A3A3C)
    piece.add(cylinder(0.03, 0.022, 0.05, 6, chamfer=0), 0x4A4A4C, at=(x, y - 0.22, z))
    piece.add(ball(0.06), BULB, at=(x, y - 0.28, z), glow=3.0)
    piece.mark("light", (0, 2.0, 0))
    piece.mark("person", (-0.3, 0, KEEPER))
    return piece


PIECES = [build_market_stall_food]
