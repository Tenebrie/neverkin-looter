"""The house of doors on Slackwater Row, the third cabin of Home, for `npm run models:slackwater`.

Whoever lives here has never thrown a door away. When the walls were full, they went on with the roof, where doors lie over each
other like shingles, and when there was no more room at all, they stood up the windows they had left as a glasshouse. Every
winter some of it slides a little further, and gets a prop.
"""

import math

import bmesh
from mathutils import Matrix, Vector

from slackwaterConduit import Nest, bar, prism
from slackwaterHomes import FLAT, WARM, add_boots, add_doormat, add_lamp, weathering
from slackwaterKit import IRON, ball, box, cut, line, mix, ramp, ring, value_noise
from slackwaterLuggageOffice import add_number
from wornBuildings import (
    GRIME,
    OAK,
    RUST,
    add_bush,
    add_foot,
    add_moss,
    age_paint,
    block,
    drop_unseen,
    gutter,
    leaf_blade,
    pin,
    quad,
    start_building,
    warped,
)
from wornShapes import add_lashing, crooked

BRASS = (0.74, 0.58, 0.32)
TARNISH = (0.36, 0.46, 0.41)
# Every shade of rose, and those that turned up in between.
ROSES = ((0.86, 0.60, 0.64), (0.74, 0.43, 0.50), (0.92, 0.83, 0.76), (0.80, 0.51, 0.57), (0.85, 0.67, 0.68))
TEAL = (0.42, 0.62, 0.64)
MUSTARD = (0.84, 0.66, 0.36)
FRAMES = ((0.82, 0.78, 0.68), ROSES[0], (0.52, 0.68, 0.69), (0.80, 0.75, 0.64), (0.70, 0.42, 0.46))
FRONT, BACK, HALF = 1.05, -1.15, 1.8
LOW, HIGH = 2.62, 3.05
SLOPE = math.atan2(HIGH - LOW, FRONT - BACK)


def roof_height(z):
    return LOW + (FRONT - z) / (FRONT - BACK) * (HIGH - LOW)


def paint(piece, part, at, normal, color, _middle):
    info = piece.infos[part]
    if "knob" in info:
        # Every hand that ever opened it has left some of the paint behind, and so has the weather.
        x, y = info["knob"]
        worn = 0.8 * ramp(0.34, 0.08, math.hypot(at.x - x, at.y - y))
        bare = OAK[2] if sum(color) > 1.9 else OAK[0]
        return add_foot(mix(age_paint(color, at, 2.3, 0.22, x), bare, worn), at, 0.5, 0.45)
    if info.get("roof"):
        # Bleached where it lies open, and dark at the lower end, where water runs off.
        color = tuple(min(1, c * (1.24 + 0.1 * value_noise(at, 1.2, 4))) for c in color)
        return mix(color, GRIME, 0.15 * ramp(0.75, 1.5, at.z + 0.3 * value_noise(at, 1.8, 2)))
    return color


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


# The front.


def add_leaf_of_door(nest, width, tall, color, knob, **look):
    """A door standing on its lower edge, thick enough to see that it is one."""
    leaf = box(width, tall, 0.07, chamfer=0.01)
    cut(leaf, 1, [0.4 - tall / 2, 0.8 - tall / 2, 1.22 - tall / 2], lambda face: face.normal.z > 0.9)
    cut(leaf, 0, [width * 0.12], lambda face: face.normal.z > 0.9)
    nest.add(leaf, color, at=(0, tall / 2, 0), info={"knob": knob}, vary=0.03, surface="wood", **look)


def add_panel(nest, x, y, width, tall, shade):
    """Sunk into its door, behind a moulding that throws a shadow."""
    nest.add(block(width, tall, 0.012), shade, at=(x, y, 0.036), info={"lies": True}, vary=0.03, surface="wood")
    for side in (-1, 1):
        nest.add(block(0.028, tall + 0.04, 0.03), shade, at=(x + side * width / 2, y, 0.046), info={"lies": True}, surface="wood")
        nest.add(block(width + 0.024, 0.028, 0.034), shade, at=(x, y + side * tall / 2, 0.046), info={"lies": True}, surface="wood")


def add_cat_flap(nest, x):
    """Somebody has just gone through it."""
    nest.add(block(0.32, 0.34, 0.05), (0.58, 0.44, 0.40), at=(x, 0.21, 0.04), surface="wood")
    nest.add(block(0.22, 0.23, 0.01), WARM, at=(x, 0.21, 0.066), glow=1.0)
    nest.add(block(0.215, 0.22, 0.016), ROSES[1], at=(x, 0.235, 0.115), turn=(0, -0.45, 0), surface="wood")


# Each with its middle, its width and its height, how far it leans, and how far it stands out from its neighbours.
DOORS = (
    (-1.42, 0.7, 2.1, 0.0, 0.05),
    (-0.71, 0.68, 2.2, 0.03, 0.0),
    (0.02, 0.7, 2.08, -0.018, 0.07),
    (0.74, 0.7, 2.14, 0.024, 0.01),
    (1.45, 0.64, 1.98, -0.035, 0.06),
)
REAL = 2


def add_front(piece):
    for i, (x, width, tall, lean, out) in enumerate(DOORS):
        color = ROSES[i]
        shade = tuple(c * 0.84 for c in color)
        door = Nest(piece, (x, 0.04, FRONT + out), (0, 0, lean))
        add_leaf_of_door(door, width, tall, color, (x + width * 0.38, 1.02))
        face = 0.036
        if i == 0:
            add_shark_window(piece, x, FRONT + out + face, color)
            add_panel(door, 0, 0.5, width * 0.66, 0.5, shade)
        elif i == 3:
            glass = width * 0.66
            door.add(block(glass, 0.9, 0.02), WARM, at=(0, 1.41, face), glow=1.15)
            door.add(block(glass - 0.012, 0.42, 0.02), 0x8A6A9A, at=(0, 1.17, face + 0.012), glow=0.75)
            door.add(block(0.04, 0.9, 0.04), color, at=(0, 1.41, face + 0.03), surface="wood")
            for y in (1.16, 1.51):
                door.add(block(glass - 0.006, 0.04, 0.034), color, at=(0, y, face + 0.028), surface="wood")
            for y in (0.95, 1.87):
                door.add(block(glass + 0.1, 0.06, 0.06), color, at=(0, y, face + 0.025), surface="wood")
            add_panel(door, 0, 0.5, width * 0.66, 0.5, shade)
            # Its one shutter, which has let go of its upper hinge.
            shutter = Nest(piece, (x + width / 2 + 0.03, 1.45, FRONT + out + 0.07), (-0.5, 0, -0.13))
            shutter.add(block(0.36, 0.95, 0.03), TEAL, at=(0.18, 0, 0), surface="wood")
            for n in range(7):
                shutter.add(block(0.29, 0.02, 0.075), TEAL, at=(0.18, -0.39 + n * 0.13, 0.02), turn=(0, 0.6, 0), vary=0.12, surface="wood")
        elif i == 1:
            for px in (-0.16, 0.16):
                for y, h in ((0.48, 0.6), (1.13, 0.45), (1.68, 0.48)):
                    add_panel(door, px, y, 0.2, h, shade)
            add_number(piece, 5, x - 0.06, 2.03, FRONT + out + face + 0.006, 0.13, (0.90, 0.74, 0.44))
        elif i == REAL:
            door.add(pin(0.17, 0.025, 12), WARM, at=(0, 1.58, face), turn=FLAT, glow=1.3)
            door.add(ring(0.17, 0.035, 12, 4), (0.70, 0.40, 0.45), at=(0, 1.58, face + 0.01), turn=FLAT, surface="wood", smooth=True)
            add_panel(door, 0, 0.84, 0.44, 0.5, shade)
            add_cat_flap(door, -0.04)
        else:
            for y in (0.4, 0.82, 1.24, 1.66):
                add_panel(door, 0, y, width * 0.7, 0.3, shade)
        door.add(ball(0.05), BRASS, at=(width * 0.38, 0.98, face + 0.05))
        # What stops the draught between them, nailed on wherever it blew.
        if i:
            lath = crooked(piece, (x - width / 2 - 0.02, 0.05, FRONT + 0.125), (x - width / 2 - 0.02 + piece.jitter(0.04), 2.12, FRONT + 0.13), 0.034, 0.015, 4)
            piece.add(lath, OAK[i % 4], vary=0.1, surface="wood")
    # Windows laid on their sides above the doors, each as it fitted.
    x = -HALF + 0.05
    for i, width in enumerate((0.95, 0.6, 1.1, 0.75)):
        glass = (WARM, 0xFFC070, WARM, 0xF09060)[i]
        lying = Nest(piece, (x + width / 2, 2.4 + (0.02, -0.015, 0.0, -0.03)[i], FRONT + (0.05, 0.02, 0.07, 0.03)[i]), (0, 0, (0.02, -0.035, 0.012, -0.03)[i]))
        lying.add(block(width - 0.12, 0.26, 0.03), glass, glow=1.15)
        frame = FRAMES[i]
        for dx in (-width / 2 + 0.04, width / 2 - 0.04):
            lying.add(block(0.08, 0.4, 0.1), frame, at=(dx, 0, 0.02), surface="wood")
        for y in (-0.165, 0.165):
            lying.add(block(width + 0.03, 0.065, 0.11), frame, at=(0, y, 0.02), surface="wood")
        lying.add(block(0.035, 0.26, 0.04), frame, at=(piece.jitter(0.12), 0, 0.02), surface="wood")
        x += width + 0.02


def add_shark_window(piece, x, z, color):
    """One clear pane, for whoever sits behind it, in a frame of its own, with a little roof so that the view is never wet."""
    piece.add(block(0.6, 0.9, 0.02), WARM, at=(x, 1.45, z), glow=1.15)
    for y in (0.985, 1.915):
        piece.add(block(0.7, 0.06, 0.09), FRAMES[0], at=(x, y, z + 0.035), turn=(0, 0, piece.jitter(0.012)), surface="wood")
    for dx in (-0.31, 0.31):
        piece.add(block(0.05, 0.95, 0.084), FRAMES[0], at=(x + dx, 1.45, z + 0.034), surface="wood")
    add_shark(piece, (x, 1.4, z + 0.012))
    piece.add(warped(0.84, 0.025, 0.2, piece.random, 0.02), TEAL, at=(x, 1.985, z + 0.09), turn=(0.02, 0.35, 0.03), surface="wood")


def add_flower_shelf(piece, at, width, blossoms):
    """It has come down at one end, as flowers grow heavier than one thinks."""
    nest = Nest(piece, at, (0, 0, -0.045))
    nest.add(block(width, 0.045, 0.26), OAK[1], at=(0, 0, 0.13), surface="wood")
    nest.add(block(width + 0.04, 0.05, 0.022), OAK[0], at=(0, 0.1, 0.26), turn=(0, 0, 0.02), surface="wood")
    tins = ((0.74, 0.37, 0.28), (0.70, 0.71, 0.68), (0.34, 0.54, 0.57), (0.82, 0.68, 0.36))
    for i, blossom in enumerate(blossoms):
        x = width * ((i + 0.5) / len(blossoms) - 0.5)
        radius = piece.random.uniform(0.085, 0.105)
        nest.add(pin(radius * 0.9, 0.2, 9, radius), tins[i % 4], at=(x, 0.12, 0.13), turn=(0, piece.jitter(0.06), piece.jitter(0.06)), surface="metal", smooth=True)
        add_bush(piece, nest.spot((x, 0.21, 0.14)), 0.15, blossom, 6, 3)


def add_sides(piece):
    """Doors too, taller towards the back, and three more that wait there for a wall."""
    for side in (-1, 1):
        for i in range(3):
            z = BACK + 0.4 + i * 0.7
            tall = roof_height(z) - 0.14 - 0.06 * i
            color = ROSES[(i * 2 + side) % 5]
            out = side * (HALF + (0.0, 0.05, 0.02)[i])
            wall = Nest(piece, (out, 0, z), (side * math.pi / 2, 0, (0.015, -0.025, 0.02)[i]))
            if side < 0:
                wall.add(block(0.67, tall, 0.07), color, at=(0, tall / 2, 0), info={"knob": (9, 1)}, surface="wood")
            else:
                add_leaf_of_door(wall, 0.67, tall, color, (9, 1))
            # The west side is against the next cabin.
            if side > 0:
                for y, h in ((0.55, 0.6), (1.5, 0.8)):
                    add_panel(wall, 0, y, 0.42, h, tuple(c * 0.86 for c in color))
                wall.add(ball(0.045), BRASS, at=(0.25, 1.02, 0.07))
    for i, (color, tall) in enumerate(((TEAL, 1.9), (ROSES[2], 2.0), (MUSTARD, 1.75))):
        lean = Nest(piece, (HALF + 0.17 + i * 0.09, 0, -0.62 + i * 0.12), (math.pi / 2, -0.075 - 0.015 * i, piece.jitter(0.03)))
        lean.add(box(0.66, tall, 0.05, chamfer=0.01), color, at=(0, tall / 2, 0), surface="wood")
        for y in (0.5, 1.3):
            lean.add(block(0.4, 0.5, 0.012), tuple(c * 0.85 for c in color), at=(0, y, 0.03), info={"lies": True}, surface="wood")
        lean.add(ball(0.04), BRASS, at=(0.26, 0.95, 0.06))


# The roof.


def add_rafters(piece):
    """Under everything, sticking out below the eaves, as nobody ever sawed them off."""
    for i in range(8):
        x = -HALF + 0.12 + i * (2 * HALF - 0.24) / 7
        out = (0.2, 0.3, 0.16, 0.27, 0.22, 0.34, 0.18, 0.28)[i]
        long = (FRONT - BACK + out + 0.12) / math.cos(SLOPE)
        z = (FRONT + out + BACK - 0.12) / 2
        piece.add(block(0.07, 0.09, long), OAK[i % 4], at=(x + piece.jitter(0.02), roof_height(z) - 0.07, z), turn=(piece.jitter(0.02), SLOPE, 0), vary=0.12, surface="wood")
    # Boards across them, which have sunk between the walls.
    deck = warped(2 * HALF + 0.2, 0.05, 2.5, piece.random, 0.0, 0.05, 0.02, 4, 4)
    z = (FRONT + BACK) / 2
    piece.add(deck, (0.52, 0.37, 0.38), at=(0, roof_height(z) + 0.03, z), turn=(0, SLOPE, 0), info={"roof": True}, surface="wood")


def add_roof_door(piece, x, z, wide, long, color, lift, turn, panels=2, letters=False, thick=0.05):
    """A door that keeps out the rain: with its panels, its knob, and corners that no longer lie flat."""
    rng = piece.random
    nest = Nest(piece, (x, roof_height(z) + lift, z), turn)
    look = {"info": {"roof": True}, "surface": "wood"}
    nest.add(warped(wide, thick, long, rng, 0.05, 0.02, 0.025, 2, 3), color, vary=0.03, **look)
    shade = tuple(c * 0.84 for c in color)
    for n in range(3):
        for m in range(panels):
            across = 0 if panels == 1 else (m - 0.5) * wide * 0.44
            w, d = wide * (0.62 if panels == 1 else 0.32), long * 0.24
            at = Vector((across, thick / 2 + 0.014, (n - 1) * long * 0.31))
            nest.add(block(w, 0.02, d), shade, at=at, info={"roof": True, "lies": True}, surface="wood")
            for side in (-1, 1) if x < 1.6 or z > 0 else ():
                nest.add(block(0.026, 0.035, d + 0.03), color, at=at + Vector((side * w / 2, 0.006, 0)), **look)
                nest.add(block(w + 0.02, 0.031, 0.026), color, at=at + Vector((0, 0.006, side * d / 2)), **look)
    nest.add(ball(0.055), BRASS, at=(wide * 0.4, thick / 2 + 0.05, long * 0.03))
    # Its hinges, bent open.
    for end in (-0.36, 0.36):
        nest.add(block(0.1, 0.012, 0.12), RUST, at=(-wide / 2 - 0.02, thick / 2 + 0.006, end * long), turn=(0, 0, 0.5), surface="metal")
    if letters:
        nest.add(block(0.28, 0.03, 0.09), BRASS, at=(0, thick / 2 + 0.028, 0.11), surface="metal", info={"strength": 0.5})
        nest.add(block(0.2, 0.012, 0.13), (0.92, 0.90, 0.84), at=(0.01, thick / 2 + 0.05, 0.17), turn=(0.12, 0.2, 0), info={"lies": True})
    return nest


def add_doors_on_roof(piece):
    """Lapped, the upper ones over the heads of the lower ones, which end wherever they end."""
    s = SLOPE
    add_roof_door(piece, 0.22, 0.42, 0.66, 1.9, ROSES[3], 0.075, (0.035, s - 0.02, 0.015))
    add_roof_door(piece, 0.93, 0.34, 0.68, 1.95, ROSES[2], 0.115, (-0.05, s - 0.03, -0.03), 1, True)
    # The last one has slid over the edge, and stands on two poles now.
    add_roof_door(piece, 1.62, 0.66, 0.7, 2.05, ROSES[1], 0.095, (0.075, s - 0.045, -0.02))
    # Above them, one across, one short one off a cupboard, and a sheet of steel under both.
    piece.add(warped(1.9, 0.02, 0.7, piece.random, 0.05, 0.0, 0.03, 4, 2), (0.60, 0.60, 0.62), at=(0.95, roof_height(-0.72) + 0.112, -0.72), turn=(0.03, s, 0), info={"roof": True}, surface="metal")
    add_roof_door(piece, 0.62, -0.82, 0.62, 1.62, ROSES[0], 0.15, (math.pi / 2 - 0.05, 0.02, s + 0.03))
    add_roof_door(piece, 1.62, -0.72, 0.58, 1.0, TEAL, 0.17, (-0.09, s - 0.07, 0.02), 1)
    # A patch across the joint that did leak, held down by bricks and a tyre when it blows.
    patch = Nest(piece, (0.58, roof_height(0.12) + 0.19, 0.12), (0.14, s, 0.0))
    patch.add(warped(0.56, 0.018, 0.5, piece.random, 0.06), (0.44, 0.64, 0.69), info={"roof": True}, surface="metal")
    for nx in (-0.22, 0.22):
        for nz in (-0.19, 0.19):
            patch.add(pin(0.022, 0.03, 6), (0.40, 0.34, 0.31), at=(nx, 0.03, nz), info={"lies": True})
    tyre = Vector((1.3, roof_height(0.62) + 0.24, 0.62))
    piece.add(ring(0.27, 0.095, 12, 5), (0.29, 0.30, 0.33), at=tyre, turn=(0, s, -0.03))
    piece.add(block(0.24, 0.1, 0.12), (0.70, 0.42, 0.33), at=(0.3, roof_height(0.98) + 0.17, 0.98), turn=(0.5, s, 0), surface="canvas")
    piece.add(block(0.24, 0.1, 0.12), (0.64, 0.38, 0.31), at=(0.13, roof_height(-0.42) + 0.17, -0.42), turn=(-0.3, s, 0), surface="canvas")
    for foot, top in (((1.42, 0, 1.6), (1.38, 2.5, 1.6)), ((1.93, 0, 1.4), (1.95, 2.55, 1.56))):
        piece.add(crooked(piece, foot, top, 0.042, 0.05), OAK[1], vary=0.12, surface="wood", smooth=True)
        add_lashing(piece, Vector(foot).lerp(Vector(top), 0.94), 0.052, 4)


def add_glasshouse(piece):
    """The windows that were left over, leaning on each other over a hole in the roof, full of plants and light."""
    left, right = -1.86, -0.2
    foot_z, ridge_z, back_z = 1.2, 0.02, -1.08
    ridge = 3.62
    foot = roof_height(foot_z) + 0.07
    middle = (left + right) / 2
    # What shines through every gap.
    inside = bmesh.new()
    outline = [(foot_z - 0.1, foot), (ridge_z, ridge - 0.12), (back_z + 0.1, roof_height(back_z) + 0.05)]
    ends = [[inside.verts.new((x, y, z)) for z, y in outline] for x in (left + 0.1, right - 0.1)]
    inside.faces.new(ends[0])
    inside.faces.new(ends[1][::-1])
    for i in range(3):
        j = (i + 1) % 3
        inside.faces.new((ends[0][i], ends[1][i], ends[1][j], ends[0][j]))
    bmesh.ops.recalc_face_normals(inside, faces=inside.faces)
    piece.add(inside, 0xD87830, glow=0.35, vary=0)
    slope = math.atan2(ridge - foot, foot_z - ridge_z)
    back_slope = math.atan2(ridge - roof_height(back_z), ridge_z - back_z)
    wood = {"surface": "wood", "info": {"roof": True}}

    def add_window(x, wide, long, color, past, roll, open_by=0.0, bars=(1, 2)):
        """On the south side, `past` the ridge at its top. Its origin is at the ridge."""
        nest = Nest(piece, (x, ridge, ridge_z), (roll, slope - open_by, 0))
        centre = long / 2 - past
        columns, rows = bars[0] + 1, bars[1] + 1
        for i in range(columns):
            for j in range(rows):
                w, d = (wide - 0.1) / columns, (long - 0.1) / rows
                at = ((i - (columns - 1) / 2) * w, 0.0, centre + (j - (rows - 1) / 2) * d)
                nest.add(block(w - 0.02, 0.018, d - 0.02), 0xFFAC62, at=at, glow=piece.random.uniform(0.5, 0.74))
        for side in (-1, 1):
            nest.add(box(0.085, 0.085, long, chamfer=0.01), color, at=(side * (wide / 2 - 0.03), 0.02, centre), vary=0.05, **wood)
            nest.add(block(wide - 0.02, 0.07, 0.085), color, at=(0, 0.02, centre + side * (long / 2 - 0.035)), vary=0.05, **wood)
        for i in range(bars[0]):
            nest.add(block(0.036, 0.05, long - 0.1), color, at=((i + 1) * wide / columns - wide / 2, 0.016, centre), **wood)
        for j in range(bars[1]):
            nest.add(block(wide - 0.1, 0.044, 0.036), color, at=(0, 0.016, centre + ((j + 1) / rows - 0.5) * long), **wood)
        return nest

    add_window(-1.56, 0.64, 1.72, (0.94, 0.90, 0.80), 0.16, 0.03)
    # Open, on a stick, as it gets hot in there.
    lifted = add_window(-0.98, 0.52, 1.5, (0.32, 0.60, 0.63), 0.05, -0.02, 0.36)
    add_window(-0.47, 0.6, 1.62, (0.80, 0.36, 0.45), 0.24, -0.045, 0.0, (1, 1))
    hem = lifted.spot((0.1, -0.02, 1.36))
    piece.add(crooked(piece, (hem.x, foot + 0.02, foot_z - 0.08), hem, 0.02, 0.02, 5), OAK[0], surface="wood")
    # The north side, only its frames and their glow, and both ends in boards.
    for x, wide, color in ((-1.45, 0.8, FRAMES[3]), (-0.6, 0.78, FRAMES[4])):
        nest = Nest(piece, (x, ridge - 0.02, ridge_z), (piece.jitter(0.03), -back_slope, 0))
        for side in (-1, 1):
            nest.add(block(0.07, 0.06, 1.35), color, at=(side * wide / 2, 0.01, -0.62), **wood)
        for z in (0.05, -0.62, -1.28):
            nest.add(block(wide, 0.056, 0.06), color, at=(0, 0.01, z), **wood)
    for x, side in ((left + 0.04, -1), (right - 0.02, 1)):
        for i in range(8):
            z = back_z + 0.12 + i * 0.29
            slant = (foot_z - z) / (foot_z - ridge_z) * (ridge - foot) + foot if z > ridge_z else ridge - (ridge_z - z) / (ridge_z - back_z) * (ridge - roof_height(back_z))
            low = roof_height(z) - 0.05
            tall = max(0.12, slant - low + piece.random.uniform(-0.06, 0.05))
            piece.add(block(0.035, tall, 0.26), ROSES[i % 5], at=(x + side * piece.random.uniform(0, 0.03), low + tall / 2, z), turn=(0, piece.jitter(0.03), 0), vary=0.08, surface="wood")
    # A board to walk on along the ridge, which has sunk in the middle.
    spine = warped(0.13, 0.05, right - left + 0.3, piece.random, 0.02, 0.05, 0.0, 1, 5)
    piece.add(spine, OAK[2], at=(middle, ridge + 0.1, ridge_z - 0.03), turn=(math.pi / 2, 0, 0.015), **wood)
    # What has found the way out.
    for i in range(3):
        add_bush(piece, (-1.14 + i * 0.16, foot + 0.36 - 0.05 * i, foot_z - 0.2 + 0.06 * (i % 2)), 0.24, 0xF0C850 if i == 1 else None, 6, 3)
    for x, share in ((-1.72, 0.2), (-1.38, 0.62), (-0.6, 0.72), (-0.35, 0.3)):
        spot = Vector((x, foot + (ridge - foot) * share + 0.05, foot_z - (foot_z - ridge_z) * share))
        for j in range(4):
            shade = (0.24, 0.40, 0.12)
            piece.add(leaf_blade(0.17, 0.11, 0.0), shade, at=spot + Vector((0, 0.012 + 0.004 * j, 0)), turn=(j * 1.6 + x, slope * 0.9, 0), glow=0.16)
    # The gutter below it has come off its last hook.
    points = [(left - 0.1, foot - 0.13, foot_z + 0.13), (-1.4, foot - 0.16, foot_z + 0.14), (-0.8, foot - 0.17, foot_z + 0.13), (right + 0.02, foot - 0.3, foot_z + 0.17)]
    piece.add(gutter(points, 0.065), (0.62, 0.64, 0.62), surface="metal")
    for x in (-1.75, -1.1, -0.5):
        bar(piece, (x, foot - 0.02, foot_z - 0.02), (x, foot - 0.2, foot_z + 0.16), 0.012, IRON, sides=3)


def add_key(piece, x, y, z):
    """The largest one they ever found, which fits none of the doors, and shows where the wind comes from. It has gone green, as gold
    is what loot looks like."""
    bar(piece, (x, y, z), (x + 0.03, y + 0.72, z), 0.018, IRON, sides=5)
    key = Nest(piece, (x + 0.03, y + 0.74, z), (0.35, -0.35, 0.04))
    old = {"surface": "metal", "info": {"strength": 0.35}}
    key.add(line([(-0.28, 0, 0), (0.36, 0, 0)], 0.028, 6), TARNISH, **old)
    key.add(ring(0.12, 0.03, 10, 5), TARNISH, at=(-0.4, 0, 0), turn=FLAT, **old)
    for dx, tall in ((0.32, 0.15), (0.22, 0.1), (0.13, 0.13)):
        key.add(block(0.055, tall, 0.036), TARNISH, at=(dx, -tall / 2, 0), **old)


def add_chimney(piece, at):
    """In three lengths of three makes, none of which goes on where the last one ended, held up by wires."""
    x, y, z = at
    soot = (0.46, 0.45, 0.45)
    piece.add(pin(0.2, 0.12, 10, 0.13), (0.56, 0.53, 0.49), at=(x, y + 0.03, z), turn=(0, SLOPE, 0), surface="metal")
    knees = [Vector((x, y, z)), Vector((x + 0.03, y + 0.3, z)), Vector((x - 0.035, y + 0.55, z + 0.02)), Vector((x + 0.02, 3.42, z))]
    for i, (low, high) in enumerate(zip(knees, knees[1:])):
        shape = line([low, high + (high - low).normalized() * 0.05], 0.1 - 0.008 * i, 9)
        piece.add(shape, (soot, RUST, (0.58, 0.60, 0.61))[i], surface="metal", smooth=True)
        piece.add(ring(0.105 - 0.008 * i, 0.018, 10, 4), IRON, at=high, turn=(0, 0.1, piece.jitter(0.2)))
    top = knees[-1]
    for a in (0.3, 2.4, 4.5):
        out = Vector((math.cos(a) * 0.08, 0, math.sin(a) * 0.08))
        bar(piece, top + out, top + out * 1.3 + Vector((0, 0.13, 0)), 0.01, IRON, sides=3)
    piece.add(pin(0.21, 0.1, 10, 0.03), soot, at=top + Vector((0.02, 0.17, 0)), turn=(0, 0.12, -0.24), surface="metal")
    for end in ((x + 0.85, roof_height(-1.0) + 0.1, -1.0), (x - 0.75, roof_height(0.1) + 0.12, 0.1), (x + 0.5, roof_height(0.25) + 0.15, 0.25)):
        piece.add(line([top - Vector((0, 0.06, 0)), end], 0.007, 3), IRON)
        piece.add(ring(0.03, 0.01, 6, 3), IRON, at=end)


def add_forgotten_chair(piece, x, z):
    """Carried up for a moment, three summers ago."""
    chair = Nest(piece, (x, roof_height(z) + 0.2, z), (0.45, SLOPE + 0.02, 0.03))
    for dx in (-0.15, 0.15):
        for dz in (-0.15, 0.15):
            chair.add(block(0.035, 0.36 if dz > 0 else 0.76, 0.035), MUSTARD, at=(dx, 0.18 if dz > 0 else 0.38, dz), turn=(0, 0.05 if dz < 0 else 0, 0), surface="wood")
    chair.add(block(0.36, 0.035, 0.36), MUSTARD, at=(0, 0.36, 0), surface="wood")
    for y in (0.52, 0.66):
        chair.add(block(0.32, 0.06, 0.022), MUSTARD, at=(0, y, -0.17), surface="wood")
    # Something has moved in.
    nest = chair.spot((0, 0.4, 0))
    piece.add(ring(0.1, 0.04, 9, 4), (0.56, 0.45, 0.30), at=nest, surface="canvas")
    for dx, dz in ((-0.03, 0.02), (0.035, 0.0), (0.0, -0.035)):
        piece.add(ball(0.03), (0.80, 0.86, 0.84), at=nest + Vector((dx, 0.02, dz)))


def add_rose(piece):
    """Planted at the corner once, then up the pole, over the eaves, and by now it holds the last door as much as the pole does."""
    rng = piece.random
    piece.add(pin(0.17, 0.32, 10, 0.21), (0.70, 0.72, 0.69), at=(1.72, 0.16, FRONT + 0.34), turn=(0, 0.03, -0.04), surface="metal", smooth=True)
    path = [Vector((1.72, 0.3, FRONT + 0.34))]
    for i in range(11):
        t = (i + 1) / 11
        a = 2.4 + t * 8
        path.append(Vector((1.72 + 0.24 * t + math.cos(a) * 0.09, 0.3 + 2.25 * t, FRONT + 0.36 + 0.13 * t + math.sin(a) * 0.09)))
    over = [Vector((1.88, 2.74, 1.5)), Vector((1.72, 2.82, 1.2)), Vector((1.8, 2.9, 0.86)), Vector((1.55, 2.95, 0.52)), Vector((1.66, 3.02, 0.2))]
    piece.add(line([*path, *over], 0.028, 5), (0.44, 0.40, 0.27), surface="wood", smooth=True)
    side = [Vector((1.8, 2.62, 1.52)), Vector((1.45, 2.56, 1.62)), Vector((1.05, 2.6, 1.52)), Vector((0.75, 2.56, 1.46))]
    piece.add(line(side, 0.018, 4), (0.44, 0.40, 0.27))
    for i, at in enumerate([*path[2:], *over, *side[1:]]):
        size = rng.uniform(0.15, 0.2) if i > 4 else rng.uniform(0.1, 0.14)
        add_bush(piece, at - Vector((0, size * 0.3, 0)), size, 0xE87890 if i % 3 else 0xF4B4B8, 6, 2 if i % 2 else 3)
    # What it has dropped.
    for i in range(12):
        a = rng.uniform(0, math.tau)
        x, z = 1.45 + piece.jitter(0.55), FRONT + 0.62 + piece.jitter(0.3)
        petal = quad([(math.cos(a + t) * 0.036, 0, -math.sin(a + t) * 0.025) for t in (0, 1.6, 3.1, 4.7)])
        piece.add(petal, 0xE88C9A, at=(x, 0.006 + i * 0.002, z), info={"lies": True})


def build_doors_home():
    """A cabin of doors and windows in every shade of rose, from houses that are gone, under a roof of more doors and a
    glasshouse of the windows that were left. Only one of the doors opens, and the mat tells which."""
    piece = start_building("doorsHome", paint, weathering)
    # What is behind the doors, higher at the back.
    core = prism([(BACK + 0.05, 0), (FRONT - 0.05, 0), (FRONT - 0.05, LOW - 0.1), (BACK + 0.05, HIGH - 0.1)], HALF * 2 - 0.1, 0)
    core.transform(Matrix(((0, 1, 0, -HALF + 0.05), (0, 0, 1, 0), (1, 0, 0, 0), (0, 0, 0, 1))))
    bmesh.ops.recalc_face_normals(core, faces=core.faces)
    piece.add(core, (0.42, 0.28, 0.27))
    add_front(piece)
    add_sides(piece)
    add_rafters(piece)
    add_glasshouse(piece)
    add_doors_on_roof(piece)
    add_key(piece, -1.72, 3.66, 0.0)
    pipe = (0.98, roof_height(-0.5) + 0.12, -0.5)
    add_chimney(piece, pipe)
    piece.mark("steam", (1.0, 3.62, pipe[2]))
    add_forgotten_chair(piece, 1.55, -0.72)
    rng = piece.random
    for x, z in ((0.56, 1.1), (0.58, 0.78), (1.27, 1.2), (1.27, 0.2), (0.2, -0.5), (1.0, -0.42), (1.9, -0.3), (0.05, 1.28)):
        add_moss(piece, (x + piece.jitter(0.03), roof_height(z) + 0.12, z), rng.uniform(0.045, 0.085))
    # The real door: a mat, a step, a lamp, and slippers rather than boots.
    door = DOORS[REAL][0]
    piece.add(warped(0.95, 0.07, 0.3, rng, 0.01), OAK[2], at=(door, 0.035, FRONT + 0.24), turn=(0.02, 0, 0), surface="wood")
    add_doormat(piece, (door, 0, FRONT + 0.66), (0.42, 0.56, 0.58), (0.84, 0.79, 0.66), 0.07)
    add_lamp(piece, (door, 2.2, FRONT + 0.14))
    add_flower_shelf(piece, (-1.05, 0.36, FRONT + 0.11), 1.25, (0xF0E8DC, 0xE87898, 0xF0C850, 0xE87898))
    add_boots(piece, (0.62, 0, FRONT + 0.3), 0.2, 0x4E7A8A)
    add_rose(piece)
    piece.mark("light", (door, 1.9, FRONT + 0.5))
    drop_unseen(piece)
    return piece


PIECES = [build_doors_home]
