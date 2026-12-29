"""The stall with electronics and pipes on Slackwater Row's market, for `npm run models:slackwater`.

Its owner never throws anything away and mends everything with what is on the counter: a frame of water pipes and
couplings, tape over a tear, a steel plate over a hole, a counter of ship's plating and the front of a washing
machine. All of it is a little rusty, and oil runs down wherever it can.
"""

import math

import bmesh
from mathutils import Vector

from slackwaterKit import IRON, LAMP_SWAY, Sway, ball, cut, cylinder, line, mix, ramp, ring, sag, value_noise
from slackwaterTrades import add_bulb, box, gear, new_piece, sheet, slab, tube, weather
from wornShapes import (
    AWNING,
    AWNING_WIDTH,
    COUNTER,
    COUNTER_Z,
    KEEPER,
    MENDED,
    SAILCLOTH,
    add_awning_cloth,
    add_grime,
    add_lashing,
    age_cloth,
    board,
    lay_on,
    pick_stripe,
)

BLUE = (0.33, 0.46, 0.62)
OTHER_BLUE = (0.25, 0.38, 0.44)
PIPE = (0.42, 0.45, 0.48)
COUPLING = (0.52, 0.42, 0.30)
STEEL = (0.50, 0.54, 0.57)
PLATING = ((0.50, 0.66, 0.80), (0.44, 0.60, 0.75), (0.56, 0.69, 0.79))
ENAMEL = (0.66, 0.65, 0.60)
TAPE = (0.64, 0.66, 0.67)
COPPER = (0.62, 0.38, 0.25)
VERDIGRIS = (0.36, 0.52, 0.46)
BRASS = (0.58, 0.46, 0.27)
OIL = (0.09, 0.08, 0.09)
WIRE = (0.13, 0.13, 0.15)

BACK, FRONT = 2.5, 2.42
STRIPES = [BLUE, SAILCLOTH, BLUE, SAILCLOTH, BLUE, SAILCLOTH, OTHER_BLUE, SAILCLOTH, BLUE]
# Where it is held up by a bent pipe, from its west end to its east end.
HOOPS = (0.02, 0.34, 0.66, 0.98)


def awning(u, v):
    """Over four bent pipes, whose bows show through, and sunken between them."""
    between = 0.0
    for left, right in zip(HOOPS, HOOPS[1:]):
        if left < u < right:
            between = math.sin(math.pi * (u - left) / (right - left)) ** 0.8
    bow = math.sin(math.pi * v)
    y = BACK + (FRONT - BACK) * v + 0.32 * bow - between * (0.03 + 0.055 * bow + 0.05 * ramp(0.6, 1, v))
    return ((u - 0.5) * AWNING_WIDTH, y, AWNING[0] + (AWNING[1] - AWNING[0]) * v)


def paint(piece, part, at, normal, color, middle):
    info = piece.infos[part]
    if "stripes" in info or info.get("cloth"):
        color = pick_stripe(info, middle) if "stripes" in info else color
        v = ramp(AWNING[0], AWNING[1], at.z)
        # It runs off on both sides.
        color = age_cloth(color, at, abs(2 * v - 1))
        # Someone has reached up with black hands.
        return mix(color, OIL, 0.12 * ramp(0.12, 0.4, value_noise(at, 2.6, 14)) * ramp(0.75, 1.0, v))
    color = weather(piece, part, at, normal, color, middle)
    if info.get("copper"):
        # Green where water stays.
        color = mix(color, VERDIGRIS, 0.6 * ramp(0.05, 0.35, value_noise(at, 5.5, 33)))
    if info.get("oily"):
        color = mix(color, OIL, 0.4 * oil_at(at))
    return add_grime(color, at, 0.3, 0.26)


# Where oil was spilled on the counter, and runs down its front.
SPILLS = ((-0.12, 0.09), (0.3, 0.06), (-1.0, 0.05))


def oil_at(at):
    if at.y > COUNTER - 0.02:
        return max(ramp(0.3, 0.12, math.hypot(at.x - x, (at.z - 0.72) * 1.3) + 0.08 * value_noise(at, 6, 2)) for x, _ in SPILLS)
    return max(ramp(wide * 2, wide * 0.7, abs(at.x - x + 0.03 * math.sin(at.y * 9))) * ramp(0.12, 0.6, at.y) for x, wide in SPILLS)


def weathering(piece, part, at, _normal):
    info = piece.infos[part]
    damp = 0.6 * ramp(0.2, 0.0, at.y)
    if info.get("oily"):
        damp = max(damp, oil_at(at))
    return info.get("strength", 1.0), damp


def pipe(piece, points, radius, color=PIPE, **more):
    piece.add(line(points, radius, 6), color, surface="metal", smooth=True, vary=0.08, **more)


def add_coupling(piece, at, radius, turn=(0, 0, 0)):
    """Where two pipes were screwed together."""
    piece.add(cylinder(radius, radius, 0.09, 6, chamfer=0), COUPLING, at=at, turn=turn, surface="metal", vary=0.12)


def add_frame(piece):
    for x, z, high, lean, joint in (
        (-1.25, AWNING[0], BACK, 0.02, 0.9),
        (1.25, AWNING[0], BACK, -0.03, 1.5),
        (-1.25, AWNING[1] - 0.05, FRONT, -0.03, 1.35),
        (1.25, AWNING[1] - 0.05, FRONT, 0.02, 0.6),
    ):
        # Two lengths that aren't quite in line.
        knee = Vector((x + lean, joint, z + piece.jitter(0.02)))
        pipe(piece, [(x, 0, z), knee], 0.036)
        pipe(piece, [knee, (x, high, z)], 0.031, (0.47, 0.49, 0.50))
        add_coupling(piece, knee, 0.05)
        piece.add(cylinder(0.1, 0.1, 0.025, 8, chamfer=0), PIPE, at=(x, 0.0125, z), surface="metal")
    for u in HOOPS:
        points = [Vector(awning(u, 0.05 + 0.9 * v / 8)) - Vector((0, 0.037, 0)) for v in range(9)]
        pipe(piece, points, 0.02)
    for z, y in ((AWNING[0], BACK - 0.05), (AWNING[1] - 0.02, FRONT - 0.05)):
        pipe(piece, [(-1.33, y, z), (0.1, y - 0.012, z), (1.33, y + 0.006, z)], 0.024)
        add_coupling(piece, (0.1, y - 0.012, z), 0.036, (0, 0, math.pi / 2))
    # A length of pipe across the back, tied on with wire, where it wobbled.
    pipe(piece, [(-1.29, 0.75, AWNING[0] + 0.03), (0.2, 2.42, AWNING[0] + 0.03)], 0.019, COUPLING)
    add_lashing(piece, (-1.23, 0.85, AWNING[0] + 0.012), 0.055, 3, color=WIRE)


def add_awning(piece):
    add_awning_cloth(piece, awning, STRIPES, rows=7, torn=(2,), long=(0.13, 0.2))
    # A plate over a hole, with a rivet in each corner.
    plate = lay_on(awning, 0.69, 0.87, 0.3, 0.66, lift=0.016, skew=0.02)
    piece.add(sheet(plate, 2, 3, 0.01), STEEL, info={"rust": 0.15, "lies": True}, surface="metal")
    for u in (0.1, 0.9):
        for v in (0.1, 0.9):
            piece.add(cylinder(0.02, 0.014, 0.014, 6, chamfer=0), (0.34, 0.33, 0.33), at=plate(u, v), info={"lies": True})
    # Tape over a tear.
    for left, right, top, bottom, skew, lift in ((0.2, 0.225, 0.22, 0.78, 0.03, 0.014), (0.165, 0.265, 0.34, 0.41, 0.01, 0.019), (0.17, 0.27, 0.58, 0.65, -0.014, 0.019)):
        piece.add(sheet(lay_on(awning, left, right, top, bottom, lift, skew), 2, 4, 0.004), TAPE, info={"lies": True}, vary=0.08)


def dented(width, height, depth, rng, amount, columns=6, rows=2):
    """A plate that things have been dropped on. Its face is towards +z."""
    shape = box(width, height, depth, chamfer=0)
    cut(shape, 0, [width * (i / columns - 0.5) for i in range(1, columns)], lambda _face: True)
    cut(shape, 1, [height * (i / rows - 0.5) for i in range(1, rows)], lambda _face: True)
    dents = {}
    for vert in shape.verts:
        spot = (round(vert.co.x, 3), round(vert.co.y, 3))
        inside = abs(vert.co.x) < width / 2 - 0.01 and abs(vert.co.y) < height / 2 - 0.01
        dents.setdefault(spot, rng.uniform(-amount, amount * 0.3) if inside else 0)
        vert.co.z += dents[spot]
    # Nobody sees what is behind it.
    shape.normal_update()
    bmesh.ops.delete(shape, geom=[face for face in shape.faces if face.normal.z < -0.9], context="FACES")
    return shape


def add_counter(piece, width=2.5, depth=0.76):
    rng = piece.random
    # Its top was the side of a boat, with an edge bent over the front.
    top = dented(width + 0.04, depth, 0.03, rng, 0.012, 8, 4)
    piece.add(top, STEEL, at=(0, COUNTER - 0.015, COUNTER_Z), turn=(0, -math.pi / 2, 0), vary=0.03, info={"oily": True, "rust": 0.3}, surface="metal")
    lip = box(width + 0.05, 0.075, 0.025, chamfer=0)
    cut(lip, 0, [width * (i / 12 - 0.5) for i in range(1, 12)], lambda _face: True)
    for vert in lip.verts:
        if vert.co.y < 0:
            vert.co.y += 0.02 * math.sin(vert.co.x * 7) * math.sin(vert.co.x * 2.3)
    piece.add(lip, STEEL, at=(0, COUNTER - 0.034, COUNTER_Z + depth / 2 + 0.012), info={"oily": True, "rust": 0.35}, surface="metal")
    # The front: plates of other boats, no two as wide, over each other's edges.
    front = COUNTER_Z + depth / 2 - 0.05
    x = -width / 2
    for i, wide in enumerate((0.44, 0.58, 0.33, 0.62, 0.53)):
        middle = x + wide / 2
        x += wide
        low, high = rng.uniform(0.03, 0.07), COUNTER - 0.045
        z = front + (0.014 if i % 2 else 0)
        if i == 3:
            add_washing_machine(piece, middle, wide - 0.02, high, z)
            continue
        plate = dented(wide + 0.02, high - low, 0.02, rng, 0.012, 4, 5)
        info = {"rust": 0.2, "oily": True, "strength": 0.6}
        piece.add(plate, PLATING[i % 3], at=(middle, (low + high) / 2, z), turn=(0, 0, piece.jitter(0.012)), vary=0.08, info=info, surface="metal")
        for dx in (-wide / 2 + 0.05, wide / 2 - 0.05):
            for y in (low + 0.07, high - 0.1):
                piece.add(cylinder(0.014, 0.014, 0.012, 5, chamfer=0), (0.36, 0.33, 0.31), at=(middle + dx, y, z + 0.014), turn=(0, math.pi / 2, 0), info={"lies": True})
    for side in (-1, 1):
        plate = dented(depth - 0.1, COUNTER - 0.1, 0.03, rng, 0.008, 3, 4)
        piece.add(plate, PLATING[1], at=(side * (width / 2 - 0.03), COUNTER / 2, COUNTER_Z), turn=(side * math.pi / 2, 0, 0), vary=0.1, info={"rust": 0.24, "strength": 0.6}, surface="metal")
    # A plank to put things down on, behind it.
    piece.add(board(width - 0.2, 0.035, 0.42, rng), MENDED, at=(0, 0.42, COUNTER_Z - 0.05), surface="wood")


def add_washing_machine(piece, x, width, high, z):
    """Only its front. The door still opens."""
    piece.add(box(width, high - 0.04, 0.04, chamfer=0), ENAMEL, at=(x, high / 2 + 0.02, z), info={"rust": 0.36}, surface="metal", vary=0.02)
    flat = (0, math.pi / 2, 0)
    y = 0.36
    piece.add(ring(0.19, 0.03, 14, 4), (0.54, 0.56, 0.56), at=(x, y, z + 0.03), turn=flat, surface="metal", smooth=True)
    piece.add(cylinder(0.17, 0.17, 0.02, 14, chamfer=0), (0.13, 0.17, 0.21), at=(x, y, z + 0.022), turn=flat, info={"strength": 0.3}, surface="metal")
    piece.add(box(0.05, 0.1, 0.03, chamfer=0), IRON, at=(x + 0.2, y, z + 0.045))
    piece.add(box(width - 0.08, 0.09, 0.02, chamfer=0), (0.42, 0.46, 0.49), at=(x, high - 0.09, z + 0.022), surface="metal")
    for dx, color in ((-0.2, (0.60, 0.33, 0.26)), (-0.1, (0.28, 0.29, 0.31)), (0.18, (0.28, 0.29, 0.31))):
        piece.add(cylinder(0.024, 0.024, 0.03, 7, chamfer=0), color, at=(x + dx, high - 0.09, z + 0.04), turn=flat)


def add_coil(piece, at, radius, turns, color=COPPER, turn=(0, 0, 0), thick=0.028, sway=None):
    for i in range(turns):
        # Wound by hand, so that no turn lies quite on the last.
        shape = ring(radius * piece.random.uniform(0.96, 1.03), thick, 9, 4)
        bmesh.ops.translate(shape, verts=shape.verts, vec=(piece.jitter(0.006), (i + 0.5) * thick * 1.9, piece.jitter(0.006)))
        piece.add(shape, color, at=at, turn=turn, vary=0.1, sway=sway, info={"copper": True, "strength": 0.35}, surface="metal", smooth=True)


def add_circuit_board(piece, at, turn, broken, width=0.36, depth=0.24):
    parts = ((-0.07, 0.03, 0.12, 0.09, (0.17, 0.18, 0.20)), (0.1, -0.05, 0.07, 0.07, (0.62, 0.48, 0.24)), (0.08, 0.06, 0.11, 0.03, (0.62, 0.58, 0.49)), (-0.1, -0.07, 0.05, 0.05, (0.56, 0.27, 0.21)))
    plate = box(width, 0.015, depth, chamfer=0)
    if broken:
        for vert in plate.verts:
            if vert.co.x > 0 and vert.co.z > 0:
                vert.co.x -= 0.09
    piece.add(plate, (0.24, 0.42, 0.31), at=at, turn=turn, vary=0.14)
    for i, (dx, dz, wide, deep, color) in enumerate(parts):
        if broken and i == 2:
            continue
        shape = box(wide, 0.03, deep, chamfer=0)
        bmesh.ops.translate(shape, verts=shape.verts, vec=(dx, 0.022, dz))
        piece.add(shape, color, at=at, turn=turn)


def add_tray(piece):
    """Of boards, tipped towards the customer."""
    tilt = 0.35
    x, y, z = -0.72, COUNTER + 0.14, COUNTER_Z
    for (long, high, deep), at in (
        ((1.0, 0.035, 0.68), (0, 0, 0)),
        ((0.035, 0.12, 0.7), (-0.495, 0.052, 0)),
        ((0.035, 0.1, 0.66), (0.5, 0.045, 0)),
        ((1.03, 0.12, 0.035), (0, 0.05, 0.34)),
    ):
        shape = box(long, high, deep, chamfer=0)
        bmesh.ops.translate(shape, verts=shape.verts, vec=at)
        piece.add(shape, MENDED, at=(x, y, z), turn=(0, tilt, 0), vary=0.12, surface="wood")
    for i in range(4):
        dx, dz = (i % 2 - 0.5) * 0.45, (i // 2 - 0.5) * 0.3
        at = (x + dx, y + 0.045 - dz * math.sin(tilt), z + dz * math.cos(tilt))
        add_circuit_board(piece, at, (piece.jitter(0.22), tilt, 0), i == 2)
    # What props it up.
    piece.add(box(0.9, 0.2, 0.1, chamfer=0), (0.30, 0.28, 0.27), at=(x, COUNTER + 0.12, z - 0.22), surface="wood")


def add_screen(piece, at, turn):
    """A screen from before the water, which still smiles. Its case has yellowed, and one side is held on with tape."""

    def put(shape, color, spot=(0, 0, 0), **more):
        bmesh.ops.translate(shape, verts=shape.verts, vec=spot)
        piece.add(shape, color, at=at, turn=turn, **more)

    case = (0.62, 0.55, 0.42)
    # Old plastic stains as cloth does.
    put(box(0.66, 0.54, 0.4), case, vary=0.02, surface="canvas")
    put(box(0.5, 0.42, 0.16), (0.46, 0.41, 0.33), (0, 0, -0.26), surface="canvas")
    for dy in (-0.225, 0.245):
        put(box(0.62, 0.035, 0.03, chamfer=0), (0.50, 0.45, 0.35), (0, dy, 0.205))
    put(box(0.54, 0.4, 0.02, chamfer=0), 0x2F9C90, (-0.02, 0.02, 0.21), glow=0.7)
    for dx in (-0.12, 0.08):
        put(box(0.05, 0.11, 0.02, chamfer=0), 0xF0FFE8, (dx, 0.09, 0.225), glow=2.4)
    smile = [(-0.16, -0.03, 0.225), (-0.09, -0.1, 0.225), (0.05, -0.1, 0.225), (0.12, -0.03, 0.225)]
    put(line(smile, 0.022, 4), 0xF0FFE8, glow=2.4)
    for dy in (0.1, -0.06):
        put(cylinder(0.02, 0.02, 0.03, 6, chamfer=0), IRON, (0.29, 0.215, -dy))
    put(box(0.08, 0.012, 0.36, chamfer=0), TAPE, (0.22, 0.274, 0.0), info={"lies": True})
    # One antenna is a coat hanger.
    put(line([(0, 0.27, -0.05), (-0.24, 0.6, -0.12)], 0.013, 4), PIPE)
    put(ball(0.032), (0.60, 0.28, 0.22), (-0.24, 0.6, -0.12))
    put(line([(0, 0.27, -0.05), (0.16, 0.5, -0.1), (0.29, 0.5, -0.1), (0.2, 0.62, -0.12), (0.11, 0.53, -0.1)], 0.009, 3), PIPE)


def add_hanging_things(piece):
    """Beside the keeper: a fan, a gear and coils."""
    for x, drop, kind in ((-1.05, 0.3, "fan"), (-0.62, 0.38, "coil"), (0.6, 0.26, "gear"), (1.0, 0.36, "coil")):
        hook = Vector((x, 2.3, -0.46))
        swing = Sway(hook, LAMP_SWAY, 0.8)
        piece.add(line([hook, hook - Vector((0, drop, 0))], 0.008, 3), IRON, sway=swing)
        middle = hook - Vector((0, drop + 0.16, 0))
        if kind == "coil":
            add_coil(piece, middle, 0.15, 3, COPPER, (0, math.pi / 2, 0), 0.024, swing)
        elif kind == "gear":
            piece.add(gear(0.17), BRASS, at=middle, sway=swing, info={"strength": 0.7}, surface="metal")
        else:
            piece.add(ring(0.18, 0.02, 11, 4), (0.50, 0.55, 0.57), at=middle, turn=(0, math.pi / 2, 0), sway=swing, surface="metal", smooth=True)
            for i in range(4):
                blade = slab([(0.02, -0.02), (0.15, -0.06), (0.16, 0.03), (0.02, 0.03)], 0.012)
                # One is bent.
                piece.add(blade, (0.62, 0.59, 0.52), at=middle, turn=(0.5 if i == 1 else 0, 0, i * math.pi / 2 + 0.4), vary=0.1, sway=swing)


def add_reel(piece, x, z):
    """A reel of cable, whose end has come loose."""
    for dz in (-0.12, 0.12):
        piece.add(cylinder(0.27, 0.27, 0.045, 11, chamfer=0), MENDED, at=(x, 0.27, z + dz), turn=(0, math.pi / 2, 0), vary=0.12, surface="wood")
    piece.add(cylinder(0.18, 0.18, 0.2, 11, chamfer=0), (0.52, 0.27, 0.22), at=(x, 0.27, z), turn=(0, math.pi / 2, 0))
    piece.add(line([(x + 0.17, 0.2, z), (x + 0.3, 0.05, z + 0.03), (x + 0.42, 0.016, z + 0.1), (x + 0.6, 0.016, z + 0.03), (x + 0.68, 0.016, z + 0.1)], 0.015, 4), (0.52, 0.27, 0.22))


def add_bucket(piece, x, z):
    piece.add(cylinder(0.13, 0.17, 0.42, 10, chamfer=0), (0.42, 0.50, 0.53), at=(x, 0.21, z), turn=(0, 0, 0.03), surface="metal", smooth=True, info={"rust": 0.4})
    piece.add(ring(0.17, 0.013, 10, 4), (0.50, 0.55, 0.57), at=(x - 0.006, 0.42, z), surface="metal", smooth=True)
    for i in range(5):
        a = i * 1.26
        foot = (x + math.cos(a) * 0.04, 0.1, z + math.sin(a) * 0.04)
        tip = (x + math.cos(a) * 0.17, 0.72 + 0.11 * (i % 3), z + math.sin(a) * 0.14)
        points = [foot, tip] if i != 3 else [foot, tip, (tip[0] + 0.1, tip[1] + 0.05, tip[2] + 0.02)]
        piece.add(line(points, 0.026, 6), COPPER if i % 2 else (0.55, 0.32, 0.22), vary=0.12, info={"copper": True, "strength": 0.35}, surface="metal")


def build_market_stall_parts():
    """Copper, coils and circuit boards from the drowned cities, and a screen that still smiles."""
    piece = new_piece("marketStallParts")
    piece.paint = paint
    piece.weathering = weathering
    piece.face_variation = 0.015
    # Its awning already keeps the light off, so what stands under it isn't darkened much more.
    piece.occlusion = 0.35
    add_frame(piece)
    add_awning(piece)
    add_counter(piece)
    add_tray(piece)
    add_coil(piece, (0.1, COUNTER, COUNTER_Z + 0.14), 0.18, 4)
    add_coil(piece, (0.08, COUNTER, COUNTER_Z - 0.22), 0.11, 5, (0.66, 0.43, 0.29))
    add_coil(piece, (0.42, COUNTER, COUNTER_Z + 0.24), 0.1, 3, (0.66, 0.43, 0.29))
    add_screen(piece, (0.86, COUNTER + 0.27, COUNTER_Z - 0.05), (-0.18, -0.12, 0.02))
    # The screen has its power from somewhere up there, through two cables in one plug.
    corner = Vector((1.24, 2.05, AWNING[1] - 0.03))
    tube(piece, [*sag(corner, (0.95, 1.05, 0.12), 0.12, 6)], 0.013, WIRE, sides=3)
    tube(piece, sag((-1.24, 2.2, AWNING[1] - 0.03), corner, 0.22, 10), 0.01, WIRE, sides=3)
    add_bucket(piece, 1.05, 1.12)
    add_reel(piece, -0.95, 1.14)
    add_hanging_things(piece)
    add_bulb(piece, (0.35, 2.36, -0.5), color=0xFFE6B8)
    piece.mark("light", (0, 2.0, 0))
    piece.mark("person", (0, 0, KEEPER))
    return piece


PIECES = [build_market_stall_parts]
