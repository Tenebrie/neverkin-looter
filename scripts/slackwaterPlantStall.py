"""The stall with vegetables on Slackwater Row's market, for `npm run models:slackwater`.

It stands right at the water and is watered every day, and its owner lets things grow where they like: poles that still
have their forks, a vine up one of them and along the awning, moss on every edge that stays wet, and a pool of rain in
the cloth that nobody has poured out, as something drinks from it.
"""

import math

import bmesh
from mathutils import Matrix, Vector

from slackwaterKit import ROPE, Sway, ball, cut, cylinder, line, mix, ramp, rgb, value_noise
from slackwaterTrades import add_bulb, box, leaf, loft, new_piece, tube, weather
from wornShapes import (
    AWNING,
    AWNING_WIDTH,
    COUNTER_Z,
    KEEPER,
    MENDED,
    SAILCLOTH,
    add_awning_cloth,
    add_grime,
    add_lashing,
    age_cloth,
    board,
    crooked,
    pick_stripe,
)

GREEN = (0.44, 0.56, 0.28)
BARK = (0.40, 0.35, 0.27)
SHELF = (0.45, 0.38, 0.28)
MOSS = ((0.33, 0.40, 0.19), (0.38, 0.44, 0.22), (0.28, 0.36, 0.19))
GREENS = ((0.38, 0.55, 0.27), (0.46, 0.59, 0.29), (0.32, 0.48, 0.28))
EARTH = (0.29, 0.22, 0.17)
RED = (0.58, 0.29, 0.23)
WATER_BLUE = (0.32, 0.46, 0.54)
YELLOW = (0.62, 0.50, 0.27)
OLIVE = (0.45, 0.48, 0.32)
POOL = (0.40, 0.50, 0.50)

# Its lower edge is at the back, over the water.
BACK, FRONT = 2.34, 2.64
STRIPES = [SAILCLOTH if i % 2 else GREEN for i in range(9)]
POOL_AT = (0.43, 0.42)


def awning(u, v):
    """Tied to four poles, and pulled down by the rain that stands in it."""
    free = max(0.0, math.sin(math.pi * u)) ** 0.8
    hem = 0.1 * free * ramp(0.35, 1, v) + 0.12 * free * ramp(0.65, 0, v)
    away = math.hypot((u - POOL_AT[0]) * 2.4, (v - POOL_AT[1]) * 0.95)
    y = BACK + (FRONT - BACK) * v - hem - 0.2 * math.exp(-((away / 0.42) ** 2)) - 0.05 * math.sin(math.pi * v) * free
    drawn = 0.06 * free * (v - 0.5)
    return ((u - 0.5) * AWNING_WIDTH, y, AWNING[0] - 0.02 + (AWNING[1] - AWNING[0] + 0.08) * v - drawn)


def paint(piece, part, at, normal, color, middle):
    info = piece.infos[part]
    if "stripes" in info or info.get("cloth"):
        color = pick_stripe(info, middle) if "stripes" in info else color
        low = ramp(AWNING[1], AWNING[0], at.z)
        color = age_cloth(color, at, low)
        # Green creeps in from the edge that drips, and around the pool.
        pool = Vector(awning(*POOL_AT))
        near = ramp(0.75, 0.3, math.hypot(at.x - pool.x, (at.z - pool.z) * 1.3) + 0.2 * value_noise(at, 3.1, 6))
        grown = max(near, ramp(0.55, 1.05, low + 0.45 * value_noise(at, 2.3, 27)))
        return mix(color, (0.27, 0.33, 0.17), 0.42 * grown)
    if info.get("alive"):
        return color
    color = add_grime(weather(piece, part, at, normal, color, middle), at)
    if info.get("mossy"):
        # On what faces up, and wherever it is close to the deck.
        grown = ramp(0.0, 0.4, value_noise(at, 3.4, 15) + 0.35 * max(normal.y, 0) + 0.5 * ramp(0.7, 0, at.y))
        color = mix(color, MOSS[0], 0.6 * grown)
    return color


def weathering(piece, part, at, _normal):
    """Damp at its feet, and dark with water wherever it was watered."""
    info = piece.infos[part]
    if "pool" in info:
        return 0.0, 1.0
    damp = 0.75 * ramp(0.5, 0.0, at.y)
    if info.get("watered"):
        damp = max(damp, 0.8 * ramp(-0.15, 0.3, value_noise(at, 1.8, 40)))
    return 1.0, damp


def add_moss(piece, at, radius):
    """A cushion of it."""
    rng = piece.random
    shape = cylinder(radius, radius * 0.45, radius * 0.6, 5, chamfer=0)
    for vert in shape.verts:
        vert.co.x *= rng.uniform(0.75, 1.25)
        vert.co.z *= rng.uniform(0.75, 1.25)
    turn = (rng.uniform(0, 6), piece.jitter(0.15), piece.jitter(0.15))
    piece.add(shape, rng.choice(MOSS), at=at, turn=turn, vary=0.15, info={"alive": True, "lies": True}, surface="canvas", smooth=True)


def add_leaf(piece, at, size, color, turn, sway=None, droop=0.5):
    piece.add(leaf(size, size * 0.62, droop), color, at=at, turn=turn, vary=0.12, sway=sway, info={"alive": True})


def add_frame(piece):
    """Four branches as they grew. The cloth hangs from poles that lie in their forks."""
    tops = {}
    for x, z, high, lean_x, lean_z, thick in (
        (-1.25, AWNING[0], BACK - 0.08, 0.03, 0.03, 0.05),
        (1.25, AWNING[0], BACK - 0.1, -0.05, 0.0, 0.045),
        (-1.25, AWNING[1] - 0.05, FRONT - 0.09, -0.04, 0.03, 0.045),
        (1.25, AWNING[1] - 0.05, FRONT - 0.07, 0.05, -0.02, 0.052),
    ):
        foot, top = Vector((x - lean_x, 0, z - lean_z)), Vector((x, high, z))
        piece.add(crooked(piece, foot, top, thick, 0.07, 6), BARK, vary=0.12, surface="wood", smooth=True, info={"mossy": True})
        for side, long in ((-1, 0.24), (1, 0.19)):
            tip = top + Vector((side * 0.02, long, side * 0.09))
            piece.add(crooked(piece, top - Vector((0, 0.05, 0)), tip, thick * 0.55, 0.01, 5), BARK, vary=0.12, surface="wood", info={"mossy": True})
        # A stump of a twig.
        knot = foot.lerp(top, piece.random.uniform(0.35, 0.6))
        piece.add(crooked(piece, knot, knot + Vector((piece.jitter(0.09), 0.09, 0.09)), thick * 0.45, 0, 5), BARK, surface="wood")
        tops[x > 0, z > -1] = top
        for _ in range(3):
            a = piece.random.uniform(0, math.tau)
            add_moss(piece, foot + Vector((math.cos(a) * 0.07, 0.012, math.sin(a) * 0.07)), piece.random.uniform(0.04, 0.075))
    for back in (False, True):
        left, right = tops[False, back], tops[True, back]
        piece.add(crooked(piece, left + Vector((-0.12, 0.04, 0)), right + Vector((0.12, 0.04, 0)), 0.03, 0.03), BARK, vary=0.12, surface="wood", smooth=True)
        for at in (left, right):
            add_lashing(piece, at + Vector((0, -0.03, 0)), 0.056, 3)
    return tops


def add_vine(piece, tops):
    """Up the pole that is closest to customers, and along the front of the awning."""
    rng = piece.random
    top = tops[True, True]
    path = []
    for i in range(12):
        t = i / 11
        a = 1.3 + t * 9
        path.append(Vector((top.x - 0.05 * (1 - t) + math.cos(a) * 0.06, 0.05 + t * (top.y + 0.02), top.z + 0.02 * (1 - t) + math.sin(a) * 0.06)))
    for i in range(1, 9):
        u = 0.96 - i * 0.062
        path.append(Vector(awning(u, 1 - 0.09 * abs(math.sin(i * 1.7)))) + Vector((0, 0.025, 0)))
    piece.add(line(path, 0.014, 3), (0.36, 0.36, 0.20), info={"alive": True})
    for i, at in enumerate(path[2:]):
        for _ in range(1 + i % 2):
            size = rng.uniform(0.12, 0.2)
            add_leaf(piece, at, size, rng.choice(GREENS), (rng.uniform(0, math.tau), rng.uniform(-0.4, 0.2), 0))
    # Its flowers are as pale as the cloth.
    for i in (5, 9, 14, 17):
        at = path[i] + Vector((0.02, 0.05, 0.05))
        piece.add(cylinder(0.02, 0.055, 0.06, 6, chamfer=0), (0.74, 0.66, 0.70), at=at, turn=(0, 0.7, piece.jitter(0.5)), info={"alive": True})


def add_awning(piece):
    add_awning_cloth(piece, awning, STRIPES, torn=(4,), long=(0.13, 0.22))
    # The pool lies level, so its edge is where the cloth comes up through it. As smooth as metal, without any of its rust.
    x, y, z = awning(*POOL_AT)
    piece.add(cylinder(0.23, 0.23, 0.004, 12, chamfer=0), POOL, at=(x, y + 0.045, z), vary=0, info={"pool": True, "alive": True, "lies": True}, surface="metal")
    for dx, dz, yaw in ((-0.08, 0.05, 0.4), (0.1, -0.06, 2.5)):
        add_leaf(piece, (x + dx, y + 0.053, z + dz), 0.12, (0.52, 0.42, 0.22), (yaw, 0.5, 0), droop=0.5)
    # Moss and leaves where it drips.
    rng = piece.random
    for u in (0.08, 0.13, 0.27, 0.36, 0.55, 0.62, 0.71, 0.9, 0.95):
        v = rng.uniform(0.02, 0.12)
        add_moss(piece, Vector(awning(u, v)) + Vector((0, 0.012, 0)), rng.uniform(0.045, 0.095))
    for u, v in ((0.2, 0.2), (0.8, 0.3), (0.68, 0.75), (0.57, 0.12)):
        add_leaf(piece, Vector(awning(u, v)) + Vector((0, 0.012, 0)), 0.13, (0.54, 0.41, 0.21), (rng.uniform(0, 6), 0.45, 0))


LEVELS = ((0.78, 0.3), (0.42, 0.72))


def sagging(length, height, depth, rng, amount):
    shape = board(length, height, depth, rng)
    cut(shape, 0, [length * t for t in (-0.25, 0, 0.25)], lambda _face: True)
    for vert in shape.verts:
        # Held up in the middle too, so it hangs down twice.
        vert.co.y -= amount * abs(math.sin(math.tau * vert.co.x / length))
    return shape


def add_shelves(piece):
    """Steps instead of a counter: planks over logs, that never get dry."""
    rng = piece.random
    for height, z in LEVELS:
        for dz in (-0.1, 0.1):
            shape = sagging(2.45 + piece.jitter(0.1), 0.05, 0.19, rng, 0.022)
            piece.add(shape, SHELF, at=(piece.jitter(0.03), height - 0.025, z + dz), turn=(piece.jitter(0.012), 0, 0), vary=0.16, info={"mossy": True, "watered": True}, surface="wood")
        for x in (-1.1, 0.02, 1.1):
            for dz in (-0.11, 0.1):
                foot, top = (x + piece.jitter(0.04), 0, z + dz), (x, height - 0.05, z + dz * 0.8)
                piece.add(crooked(piece, foot, top, 0.045, 0.02, 5), BARK, vary=0.14, info={"mossy": True}, surface="wood", smooth=True)
        for _ in range(5):
            add_moss(piece, (rng.uniform(-1.15, 1.15), height + 0.004, z + rng.choice((-0.185, 0.185))), rng.uniform(0.03, 0.06))
    # Something has come up at the foot of one log.
    for dx, dz, tall in ((0, 0, 0.13), (0.07, 0.03, 0.09), (0.03, 0.08, 0.07)):
        x, z = -1.2 + dx, 0.93 + dz
        piece.add(cylinder(0.012, 0.01, tall, 5, chamfer=0), (0.70, 0.66, 0.56), at=(x, tall / 2, z), info={"alive": True})
        piece.add(cylinder(0.045, 0.012, 0.035, 7, chamfer=0), (0.60, 0.42, 0.30), at=(x, tall + 0.01, z), info={"alive": True})


def add_plant(piece, at, kind):
    x, y, z = at
    rng = piece.random
    alive = {"alive": True}
    if kind == "lettuce":
        for layer, (count, length, color) in enumerate(((6, 0.25, (0.33, 0.49, 0.27)), (4, 0.18, (0.47, 0.60, 0.30)), (3, 0.11, (0.62, 0.69, 0.40)))):
            for i in range(count):
                shape = leaf(length * rng.uniform(0.88, 1.12), 0.2, 0.28 - 0.1 * layer)
                turn = (math.tau * (i + rng.uniform(-0.15, 0.15)) / count + layer * 0.5, 0, 0)
                piece.add(shape, color, at=(x, y + layer * 0.035, z), turn=turn, vary=0.14, info=alive)
    elif kind == "chard":
        for i in range(6):
            a = math.tau * i / 6 + rng.random()
            tip = Vector((x + math.sin(a) * 0.09, y + rng.uniform(0.14, 0.2), z + math.cos(a) * 0.09))
            piece.add(line([(x, y, z), tip], 0.014, 3), (0.66, 0.26, 0.36), info=alive)
            piece.add(leaf(0.26, 0.17, 0.25), rng.choice(GREENS), at=tip, turn=(a, -0.3, 0), vary=0.1, info=alive)
    elif kind == "tomato":
        # Tied to a stick that has given in a little.
        lean = piece.jitter(0.07)
        piece.add(line([(x, y, z), (x + lean, y + 0.64, z)], 0.015, 4), MENDED, info=alive)
        for i in range(9):
            t = i / 9
            turn = (i * 2.4 + piece.jitter(0.3), piece.jitter(0.2), 0)
            piece.add(leaf(0.25, 0.17, 0.6), rng.choice(GREENS), at=(x + lean * t, y + 0.08 + 0.06 * i, z), turn=turn, vary=0.1, info=alive)
        for i in range(5):
            a = i * 0.9 - 1.7
            at = (x + math.sin(a) * 0.16, y + 0.12 + 0.1 * i, z + math.cos(a) * 0.16)
            piece.add(ball(0.055 + 0.008 * (i % 2)), (0.68, 0.50, 0.26) if i == 3 else (0.70, 0.28, 0.21), at=at, info=alive)
    else:
        for i in range(8):
            shape = leaf(0.28 * rng.uniform(0.8, 1.15), 0.08, -0.4 + 0.1 * (i % 4))
            piece.add(shape, rng.choice(GREENS), at=(x, y, z), turn=(i * 2.4, 0, 0), vary=0.1, info=alive)


def add_jerrycan(piece, at, color, yaw, size=(0.52, 0.22, 0.34), sway=None):
    """On its side, cut open and filled with earth, with the cross that is pressed into jerrycans. Faded, and rusty below."""
    x, y, z = at
    width, height, depth = size
    turn = (yaw, 0, piece.jitter(0.015))
    more = {"turn": turn, "sway": sway}
    rust = {"rust": 0.45, "watered": True}
    piece.add(box(width, height, depth), color, at=(x, y + height / 2, z), vary=0.06, info=rust, surface="metal", **more)
    # The earth is heaped up, and spills over the edge.
    heap = cylinder(0.5, 0.3, 0.05, 8, chamfer=0)
    bmesh.ops.scale(heap, vec=((width - 0.03), 1, (depth - 0.03)), verts=heap.verts)
    piece.add(box(width - 0.05, 0.02, depth - 0.05, chamfer=0), EARTH, at=(x, y + height + 0.004, z), info={"alive": True}, **more)
    piece.add(heap, EARTH, at=(x, y + height + 0.033, z), info={"alive": True}, vary=0.1, **more)
    along = Vector((math.cos(yaw), 0, -math.sin(yaw)))
    if sway:
        return
    front = Vector((x, y + height / 2, z)) + Vector((math.sin(yaw), 0, math.cos(yaw))) * (depth / 2 + 0.004)
    spout = Vector((x, y + height * 0.6, z)) + along * (width / 2 + 0.03)
    piece.add(cylinder(0.045, 0.045, 0.08, 6), (0.26, 0.26, 0.27), at=spout, turn=(yaw, 0, math.pi / 2))
    lighter = mix(rgb(color), (0.72, 0.67, 0.58), 0.25)
    for side in (-1, 1):
        roll = side * math.atan2(height * 0.7, width * 0.7)
        cross = box(width * 0.7, 0.03, 0.01, chamfer=0)
        # One bar of it lies over the other.
        bmesh.ops.translate(cross, verts=cross.verts, vec=(0, 0, 0.002 * side))
        piece.add(cross, lighter, at=front, turn=(yaw, 0, roll), info={"lies": True})


def add_squash(piece, x, y, z):
    """The biggest of the year, on a cushion, with its rosette."""
    cushion = [(-0.37, 0, 0.02, 0.2), (-0.32, 0, 0.055, 0.235), (0, 0.0, 0.062, 0.25), (0.32, 0, 0.055, 0.235), (0.37, 0, 0.02, 0.2)]
    piece.add(loft(cushion, 8), (0.46, 0.25, 0.28), at=(x, y + 0.055, z), turn=(0.05, 0, 0), surface="canvas", smooth=True)
    rib = [(-0.02, 0.0, 0.02, 0.04), (0.06, 0.0, 0.17, 0.1), (0.2, 0, 0.19, 0.12), (0.3, 0, 0.1, 0.07)]
    for i in range(8):
        color = (0.72, 0.46, 0.22) if i % 2 else (0.66, 0.40, 0.19)
        # It lay on one side while it grew.
        grown = [(far * (1 + 0.1 * math.cos(math.tau * i / 8)), up, tall, wide) for far, up, tall, wide in rib]
        piece.add(loft(grown, 7), color, at=(x, y + 0.27, z), turn=(math.tau * i / 8, 0, 0), vary=0.03, info={"alive": True}, surface="canvas", smooth=True)
    tube(piece, [(x, y + 0.42, z), (x + 0.02, y + 0.5, z), (x + 0.09, y + 0.54, z + 0.02)], 0.03, (0.40, 0.44, 0.26), sides=5, info={"alive": True})
    # Tipped up, so that it can be read from above.
    pin = Vector((x + 0.06, y + 0.35, z + 0.29))
    tilt = -0.7
    for i in range(10):
        a = math.tau * i / 10
        petal = box(0.06, 0.06, 0.02, chamfer=0)
        bmesh.ops.translate(petal, verts=petal.verts, vec=(0.08, 0, 0.0016 * (i % 2)))
        bmesh.ops.rotate(petal, verts=petal.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(a, 3, "Z"))
        piece.add(petal, (0.74, 0.70, 0.60) if i % 2 else (0.30, 0.42, 0.62), at=pin, turn=(0, tilt, 0))
    piece.add(cylinder(0.055, 0.055, 0.03, 8, chamfer=0), (0.72, 0.60, 0.32), at=pin, turn=(0, math.pi / 2 + tilt, 0))
    for dx in (-0.04, 0.04):
        at = pin + Vector((dx, -0.15, 0.05))
        piece.add(box(0.05, 0.2, 0.012, chamfer=0), (0.30, 0.42, 0.62), at=at, turn=(0, -0.3, dx * 5))


def add_hanging_cans(piece):
    """Beside the keeper, with trailing leaves."""
    rng = piece.random
    for x, color, long in ((-0.9, RED, 0.48), (0.93, WATER_BLUE, 0.6)):
        hook = Vector((x, 2.48, -0.5))
        swing = Sway(hook, 0.05, 0.7)
        y = hook.y - long
        for dx in (-0.13, 0.13):
            piece.add(line([hook, (x + dx, y, hook.z)], 0.008, 3), ROPE, sway=swing)
        add_jerrycan(piece, (x, y - 0.2, hook.z), color, 0.0, (0.38, 0.2, 0.24), swing)
        for i in range(9):
            at = (x + (i % 5 - 2) * 0.08, y + 0.01, hook.z + 0.05 + 0.04 * (i % 2))
            add_leaf(piece, at, rng.uniform(0.18, 0.28), GREENS[i % 3], ((i - 4) * 0.45, 0, 0), swing, 1.1)


def build_market_stall_greens():
    """Vegetables in cut-open jerrycans, and the squash that won."""
    piece = new_piece("marketStallGreens")
    piece.paint = paint
    piece.weathering = weathering
    piece.face_variation = 0.015
    tops = add_frame(piece)
    add_awning(piece)
    add_vine(piece, tops)
    add_shelves(piece)
    # The tall ones at the sides, so that they don't hide the keeper.
    for (height, z), cans in zip(
        LEVELS,
        (
            ((-0.94, WATER_BLUE, "tomato"), (-0.31, RED, "lettuce"), (0.31, OLIVE, "herbs"), (0.94, YELLOW, "tomato")),
            ((-0.94, YELLOW, "lettuce"), (-0.31, WATER_BLUE, "chard")),
        ),
    ):
        for x, color, kind in cans:
            add_jerrycan(piece, (x, height - 0.006, z), color, piece.jitter(0.12))
            for dx in (0.0,) if kind == "tomato" else (-0.13, 0.13):
                add_plant(piece, (x + dx, height + 0.25, z), kind)
    add_squash(piece, 0.68, LEVELS[1][0] - 0.004, LEVELS[1][1] + 0.03)
    add_hanging_cans(piece)
    add_bulb(piece, (0.4, 2.44, -0.5))
    piece.mark("light", (0, 2.0, 0))
    piece.mark("person", (0, 0, KEEPER))
    return piece


PIECES = [build_market_stall_greens]
