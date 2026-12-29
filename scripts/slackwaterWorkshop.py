"""The workshop of Slackwater Row, in the stern of a small trawler, for `npm run models:slackwater`.

Its mechanic keeps the tools in better order than the place: everything has an outline to hang on, while oil soaks into the
deck, the bench stands on a jack where it lost a leg, and the hull rusts as it likes.

The game's camera looks down steeply from the south, so the tarp stays over the northern part, and the mechanic stands in the
open, marked with `person`. The deck is level with the one around it, so that players can walk in up to the workbench.
"""

import math

import bmesh
from mathutils import Matrix, Vector

from slackwaterFoodStall import add_gull
from slackwaterKit import IRON, ROPE, Sway, ball, box, cover, cut, disc, facing_up, line, mix, ramp, ring, sag, value_noise
from slackwaterTrades import WINDOW, beam, gear, loft, sheet, slab, tube, weather
from wornBuildings import GRIME, OAK, add_flat_boards, add_foot, add_moss, add_runs, age_paint, block, drop_unseen, get_strength, pin, quad, settle, start_building, warped
from wornShapes import SAILCLOTH, add_lashing, age_cloth, crooked

BONE = (0.70, 0.66, 0.58)
OXIDE = (0.56, 0.32, 0.26)
TARP = (0.86, 0.53, 0.28)
TEAL = (0.29, 0.51, 0.53)
ORANGE = (0.86, 0.50, 0.28)
RED = (0.68, 0.32, 0.26)
YELLOW = (0.76, 0.61, 0.29)
COPPER = (0.70, 0.45, 0.31)
BRASS = (0.68, 0.55, 0.33)
IRON_GREY = (0.47, 0.51, 0.53)
OIL = (0.35, 0.33, 0.31)
DECK = ((0.50, 0.48, 0.45), (0.47, 0.46, 0.43), (0.53, 0.50, 0.46), (0.49, 0.46, 0.42))


def paint(piece, part, at, normal, color, middle):
    info = piece.infos[part]
    if info.get("tarp"):
        # Bleached along the top, and dark where old rain stands in its belly.
        return age_cloth(color, at, ramp(-2.4, -1.0, at.z) * 0.6)
    if info.get("house"):
        color = age_paint(color, at, 2.3, 0.2)
        color = add_runs(color, at, ((1.8, 1.25, 0.8, 0.2), (3.05, 1.2, 0.9, 0.22), (2.5, 2.35, 0.8, 0.2)))
        return add_foot(color, at, 0.6, 0.5)
    if info.get("worn"):
        return age_paint(color, at, 2.0, 0.3)
    if "bench" in info:
        # Black where hot things were put down, and pale where arms lie.
        x, z = info["bench"]
        burnt = ramp(0.5, 0.15, math.hypot(at.x - x + 0.95, at.z - z))
        return mix(tuple(c * (1.02 + 0.08 * value_noise(at, 1.6, 2)) for c in color), GRIME, 0.4 * burnt)
    if piece.surfaces[part] == "metal":
        # From below, where it stands in water, and in streaks from its upper edge.
        rust = info.get("rust", 0.1)
        return add_foot(tuple(c * (1 + 0.06 * value_noise(at, 0.8, 4)) for c in color), at, 0.35, 0.3 + rust)
    return weather(piece, part, at, normal, color, middle)


def weathering(piece, part, at, _normal):
    return get_strength(piece, part), 0.6 * ramp(0.1, -0.4, at.y)


def stern(u):
    """The trawler's west side seen from above, from the north to the opening at the stern, and which
    way is out."""
    if u < 0.55:
        return Vector((-3.85, 0, -2.25 + 3.15 * u / 0.55)), Vector((-1, 0, 0))
    a = (u - 0.55) / 0.45 * math.pi / 2
    out = Vector((-math.cos(a), 0, math.sin(a)))
    return Vector((-2.65, 0, 0.9)) + out * 1.2, out


def add_trawler(piece):
    """Its deck, its bulwarks with an opening at the stern, and what is left of the wheelhouse."""
    # Flat, as people walk on it, and scrubbed at least once a year.
    for area, long in (((0, 5.2), 4.4), ((-3.2, 1.2), 3.3), ((3.2, 1.2), 3.3)):
        x, wide = area
        add_flat_boards(piece, (x, 0.02, -2.25 + long / 2), wide, long, DECK, wide=(0.4, 0.54), gap=0.02, lying=True, info={"strength": 0.55})
    # A sill where they end, and old spills.
    piece.add(block(5.2, 0.018, 0.09), IRON_GREY, at=(0, 0.013, 2.17), surface="metal")
    for x, z, size in ((-2.15, 1.4, 0.34), (1.45, 1.5, 0.24)):
        spill = disc(size, size * 0.62, 9, 0.024)
        for vert in spill.verts:
            vert.co.x *= piece.random.uniform(0.75, 1.1)
        piece.add(spill, OIL, at=(x, 0, z), info={"lies": True, "strength": 0.2}, vary=0, surface="metal")
    for side in (-1, 1):

        def wall(u, v, side=side):
            spot, out = stern(u if side < 0 else 1 - u)
            # Leans out towards the rail, and in where she has met other boats.
            spot = spot - out * (0.3 * v - 0.05 * math.sin(u * 17 + side) * math.sin(math.pi * v))
            y = 0.72 - 1.35 * v + 0.25 * ramp(0.6, -2.2, spot.z) * (1 - v)
            return (spot.x if side < 0 else -spot.x, y, spot.z)

        for top, bottom, color, rust in ((0, 1, TEAL, 0.25), (1, 3, BONE, 0.36), (3, 4, OXIDE, 0.4)):
            piece.add(sheet(wall, 7, 4, 0.1, top=top, bottom=bottom, rim=False), color, info={"rust": rust}, vary=0.02, surface="metal")
        rail = [Vector(wall(i / 7, 0)) + Vector((0, 0.03, 0)) for i in range(8)]
        add_rail(piece, rail, side)
        for u, v, inside, wide, tall, color in BULWARK_PLATES:
            u = u if side < 0 else 1 - u
            here, along, down = Vector(wall(u, v)), Vector(wall(u + 0.03, v)), Vector(wall(u, v + 0.08))
            right, up = (along - here).normalized(), (here - down).normalized()
            out = right.cross(up).normalized()
            outward = Vector((side, 0, 0.3)).dot(out) > 0
            if outward == inside:
                right, out = -right, -out
            place = Matrix.Translation(here + out * (0.115 if inside else 0.02)) @ Matrix((right, up, out)).transposed().to_4x4()
            plate = warped(wide, 0.022, tall, piece.random, 0.05, 0.0, 0.02)
            plate.transform(Matrix.Rotation(math.pi / 2, 4, "X"))
            cover(plate, piece.starts)
            plate.transform(place @ Matrix.Rotation(piece.jitter(0.06), 4, "Z"))
            piece.add(plate, color, info={"rust": 0.25, "strength": 0.5}, vary=0.05, surface="metal")
            for dx in (-0.42, 0.42):
                for dy in (-0.4, 0.4):
                    rivet = pin(0.022, 0.03, 5)
                    rivet.transform(place @ Matrix.Translation((dx * wide, dy * tall, 0.02)) @ Matrix.Rotation(math.pi / 2, 4, "X"))
                    piece.add(rivet, IRON_GREY, info={"lies": True})
        piece.add(box(0.2, 0.86, 0.16, chamfer=0.015), IRON_GREY, at=(2.6 * side, 0.36, 2.05), info={"rust": 0.4}, surface="metal")
        piece.add(ring(0.23, 0.085, 8, 4), 0x55555C, at=(3.5 * side, 0.12, 1.82), turn=(0.8 * side, math.pi / 2, 0))
    house = block(2.4, 2.35, 0.5)
    cut(house, 1, [-0.75, 0.55], lambda face: face.normal.z > 0.9)
    cut(house, 0, [-0.2, 0.75], lambda face: face.normal.z > 0.9)
    piece.add(house, BONE, at=(2.4, 1.17, -2.0), info={"house": True}, vary=0, surface="metal")
    add_wheelhouse_roof(piece)
    piece.add(block(0.8, 1.75, 0.06), OXIDE, at=(1.8, 0.9, -1.74), info={"rust": 0.2}, surface="metal")
    for x in (1.8, 3.05):
        piece.add(ring(0.2, 0.045, 10, 4), BRASS, at=(x, 1.4, -1.72), turn=(0, math.pi / 2, 0), info={"lies": True, "strength": 0.5}, surface="metal", smooth=True)
        piece.add(pin(0.18, 0.02, 10), WINDOW, at=(x, 1.4, -1.705), turn=(0, math.pi / 2, 0), glow=1.5, info={"lies": True})


# Riveted on where the bulwark has rusted through: how far along it and down, on the inside or not, its size and its colour.
BULWARK_PLATES = (
    (0.16, 0.3, True, 0.74, 0.5, (0.76, 0.60, 0.36)),
    (0.42, 0.34, True, 0.6, 0.42, (0.62, 0.70, 0.70)),
    (0.72, 0.28, False, 0.5, 0.42, (0.76, 0.60, 0.36)),
    (0.9, 0.42, False, 0.44, 0.5, (0.72, 0.44, 0.36)),
)


def add_rail(piece, points, side):
    """In lengths, as it broke wherever something heavy was hauled over it, mended with whatever tree was at hand."""
    wood = {"surface": "wood"}
    for i, (a, b) in enumerate(zip(points, points[1:])):
        way = (b - a).normalized()
        if i == (2 if side < 0 else 4):
            # Gone, and a branch tied across.
            aside = Vector((0, 0.05, 0))
            piece.add(crooked(piece, a - way * 0.34 + aside, b + way * 0.36 + aside * 1.4, 0.05, 0.05, 6), OAK[1], smooth=True, **wood)
            for at in (a - way * 0.16, b + way * 0.18):
                add_lashing(piece, at + aside * 0.6, 0.11, 3, (-math.atan2(way.z, way.x), 0, math.pi / 2))
            continue
        plank = warped(0.2, 0.085, (b - a).length + 0.05, piece.random, 0.03, 0.0, 0.03, 1, 2)
        yaw = math.atan2(way.x, way.z)
        piece.add(plank, OAK[(i * 2 + 1) % 4], at=(a + b) / 2 + Vector((0, piece.jitter(0.012), 0)), turn=(yaw, -math.asin(way.y), piece.jitter(0.06)), vary=0.12, **wood)


def add_wheelhouse_roof(piece):
    """Four sheets over each other, and what was put up there until somebody comes for it."""
    rng = piece.random
    y = 2.36
    for i, (x, wide, color) in enumerate(((1.42, 0.82, OXIDE), (2.1, 0.8, (0.70, 0.42, 0.33)), (2.76, 0.78, (0.46, 0.60, 0.62)), (3.4, 0.76, (0.62, 0.36, 0.28)))):
        plate = warped(wide, 0.035, 1.0 + rng.uniform(-0.08, 0.16), rng, 0.11, 0.02, 0.03)
        piece.add(plate, color, at=(x, y + 0.05 + 0.03 * (i % 2), -1.86), turn=(piece.jitter(0.03), 0.07, piece.jitter(0.03)), info={"rust": 0.25}, surface="metal")
    piece.add(warped(0.14, 0.07, 2.9, rng, 0.02, 0.05, 0.02, 1, 4), OAK[2], at=(2.4, y + 0.03, -1.4), turn=(math.pi / 2, 0, 0.012), surface="wood")
    # Ducts that never quite met.
    knees = [Vector((3.2, y, -2.0)), Vector((3.26, y + 0.5, -2.0)), Vector((3.12, y + 0.82, -1.98)), Vector((3.2, y + 1.3, -2.0))]
    for i, (low, high) in enumerate(zip(knees, knees[1:])):
        piece.add(line([low, high + (high - low).normalized() * 0.04], 0.12 - 0.008 * i, 6), (IRON_GREY, (0.66, 0.42, 0.30), (0.60, 0.62, 0.62))[i], info={"rust": 0.3}, surface="metal", smooth=True)
        piece.add(ring(0.122 - 0.008 * i, 0.02, 7, 3), IRON, at=high, turn=(0, 0.1, piece.jitter(0.2)))
    piece.add(pin(0.22, 0.14, 9, 0.04), IRON_GREY, at=(3.24, y + 1.42, -2.0), turn=(0, 0.1, 0.2), info={"rust": 0.4}, surface="metal")
    # A crate of floats, spare wheels, and her radar, which turns when the wind does.
    crate = Vector((1.62, y + 0.12, -1.9))
    for side in (-1, 1):
        for h in (0.08, 0.24):
            piece.add(block(0.72, 0.13, 0.03), OAK[0], at=crate + Vector((0, h, side * 0.22)), turn=(0, 0, piece.jitter(0.03)), vary=0.1, surface="wood")
            piece.add(block(0.03, 0.13, 0.42), OAK[2], at=crate + Vector((side * 0.34, h, 0)), vary=0.1, surface="wood")
    for dx, dz, color in ((-0.2, 0.05, (0.86, 0.50, 0.28)), (0.03, 0.0, (0.90, 0.86, 0.74)), (0.23, 0.07, (0.86, 0.50, 0.28))):
        piece.add(ball(0.13), color, at=crate + Vector((dx, 0.3, dz)), vary=0.1)
    for i, (dx, dz) in enumerate(((0, 0), (0.05, 0.03))):
        piece.add(ring(0.25, 0.085, 10, 4), (0.33, 0.33, 0.36), at=(2.42 + dx, y + 0.17 + 0.17 * i, -1.86 + dz), turn=(0, 0.05, 0.05 - 0.12 * i))
    piece.add(line([(2.9, y + 0.05, -2.1), (2.88, y + 0.62, -2.1)], 0.03, 5), IRON_GREY)
    piece.add(box(0.66, 0.12, 0.14, chamfer=0.02), (0.88, 0.86, 0.80), at=(2.88, y + 0.68, -2.08), turn=(0.5, 0, 0.1), surface="metal", info={"strength": 0.4})


def add_scrap(piece):
    """What will come in useful, along the back, in no order at all, as it isn't a tool yet."""
    wood = {"surface": "wood"}
    metal = {"surface": "metal", "info": {"rust": 0.35}}
    # Pipes, an oar and a mast that lean on the gantry's beam or on each other.
    for foot, top, radius, color in (
        ((-3.3, 0, -2.0), (-3.42, 2.75, -2.3), 0.05, (0.62, 0.42, 0.32)), ((-3.05, 0, -1.95), (-2.7, 2.45, -2.25), 0.035, (0.56, 0.62, 0.62)),
        ((-2.75, 0, -2.05), (-3.05, 2.95, -2.3), 0.04, COPPER), ((0.75, 0, -1.95), (0.95, 2.7, -2.3), 0.045, (0.56, 0.62, 0.62)),
    ):
        piece.add(line([foot, top], radius, 6), color, smooth=True, **metal)
    piece.add(crooked(piece, (0.98, 0, -1.95), (0.72, 2.5, -2.25), 0.04, 0.05), OAK[2], **wood)
    piece.add(warped(0.2, 0.03, 0.7, piece.random, 0.02), ORANGE, at=(-2.52, 2.5, -2.22), turn=(0.1, 1.45, 0.1), **wood)
    piece.add(line([(-2.45, 0, -1.95), (-2.52, 2.3, -2.2)], 0.028, 5), OAK[0], **wood)
    # A drum of offcuts, a cog as large as a table, and a propeller.
    piece.add(pin(0.3, 0.8, 11), (0.38, 0.56, 0.60), at=(-3.05, 0.42, -1.72), turn=(0, 0.02, 0.03), smooth=True, **metal)
    for y in (0.2, 0.62):
        piece.add(ring(0.305, 0.02, 9, 3), IRON_GREY, at=(-3.05, y, -1.72), turn=(0, 0.02, 0.03))
    for i in range(5):
        a = i * 1.3
        top = Vector((-3.05 + math.cos(a) * 0.26, 1.15 + 0.12 * (i % 3), -1.72 + math.sin(a) * 0.2))
        piece.add(line([(-3.05 + math.cos(a) * 0.1, 0.7, -1.72), top], 0.022, 4), (COPPER, IRON_GREY, RED, BRASS, IRON_GREY)[i])
    piece.add(gear(0.42), (0.66, 0.44, 0.32), at=(0.62, 0.46, -1.62), turn=(0.12, -0.2, 0.1), surface="metal", info={"strength": 0.7})
    # An engine on a pallet, that ran until it was taken apart.
    for i in range(3):
        piece.add(block(0.13, 0.06, 0.62), OAK[i], at=(-2.6 + 0.28 * i, 0.08, -1.74), turn=(piece.jitter(0.05), 0, 0), **wood)
    piece.add(box(0.66, 0.36, 0.42, chamfer=0.02), TEAL, at=(-2.32, 0.3, -1.74), turn=(0.08, 0, 0.03), **metal)
    for i in range(3):
        piece.add(pin(0.07, 0.2, 8), IRON_GREY, at=(-2.52 + i * 0.2, 0.56, -1.76), turn=(0, 0, 0.03), **metal)


def add_hangings(piece):
    """On the gantry and over the rail: chain, rope, a net with floats, and lamps for longer nights."""
    y, z = BEAM - 0.16, -0.75
    trolley = Vector((0.55, BEAM, z))
    piece.add(box(0.34, 0.42, 0.36, chamfer=0.015), YELLOW, at=trolley, surface="metal", info={"rust": 0.3})
    for dx, long in ((-0.08, 0.95), (0.08, 0.3)):
        for i in range(round(long / 0.09)):
            piece.add(block(0.055, 0.1, 0.018) if i % 2 else block(0.018, 0.1, 0.055), IRON_GREY, at=(trolley.x + dx, y - 0.12 - i * 0.088, z))
    piece.add(line([(0.47, y - 1.0, z), (0.47, y - 1.12, z), (0.55, y - 1.2, z), (0.63, y - 1.1, z)], 0.024, 4), YELLOW)
    # A log against the leg that bends.
    leg = (Vector((3.72, 0.02, -0.5)), Vector((3.12, 3.1, -0.62)))
    piece.add(crooked(piece, *leg, 0.075, 0.05, 7), OAK[1], surface="wood", smooth=True)
    for share in (0.42, 0.78):
        add_lashing(piece, leg[0].lerp(leg[1], share) + Vector((-0.07, 0, -0.04)), 0.17, 3, (0, 0, 0.18))
    # A cable with lamps, from leg to leg.
    cable = sag((-3.02, 3.55, -0.6), (2.98, 3.6, -0.6), 0.42, 13)
    piece.add(line(cable, 0.014, 3), IRON)
    for i in (2, 5, 9, 11):
        at = Vector(cable[i])
        piece.add(pin(0.12, 0.09, 8, 0.05), (YELLOW, TEAL, RED, YELLOW)[i % 4], at=at - Vector((0, 0.09, 0)), turn=(0, 0.1, piece.jitter(0.2)), surface="metal")
        piece.add(ball(0.055), 0xFFE0B0, at=at - Vector((0, 0.16, 0)), glow=1.6)
    # Ropes and a net over the bulwark, on the side that players walk past.
    for z, radius, color in ((0.35, 0.24, ROPE), (-0.35, 0.2, (0.52, 0.62, 0.60))):
        for i in range(3):
            coil = ring(radius - 0.012 * i, 0.03, 9, 3)
            piece.add(coil, color, at=(-4.22 + 0.05 * i, 0.66 - 0.02 * i, z + 0.02 * i), turn=(0, piece.jitter(0.1), 1.32), vary=0.1, surface="canvas", smooth=True)
    for i in range(6):
        z = -0.55 + i * 0.2
        for lean in (-0.22, 0.22):
            piece.add(line([(4.22, 0.8, z), (4.2, 0.1, z + lean)], 0.01, 3), (0.42, 0.52, 0.44))
        if i % 2 == 0:
            piece.add(ball(0.08), (0.86, 0.50, 0.28), at=(4.2, 0.8, z), vary=0.12)


BEAM = 3.95


def add_gantry(piece):
    blue = (0.44, 0.55, 0.61)
    for side in (-1, 1):
        beam(piece, (3.45 * side, 0, -0.55), (2.95 * side, BEAM, -0.75), 0.24, blue, info={"rust": 0.36}, surface="metal")
        beam(piece, (3.4 * side, 0, -1.7), (3.0 * side, 3.2, -0.72), 0.13, blue, info={"rust": 0.4}, surface="metal")
        piece.add(block(0.5, 0.1, 0.5), blue, at=(3.45 * side, 0.06, -0.55), info={"rust": 0.7}, surface="metal")
    piece.add(box(6.6, 0.28, 0.26), blue, at=(0, BEAM, -0.75), info={"rust": 0.35}, surface="metal")
    # Striped where somebody has hit it, after they did.
    for i in range(5):
        x = 2.2 + i * 0.2
        stripe = quad([(x, -0.125, 0), (x + 0.1, -0.125, 0), (x + 0.2, 0.125, 0), (x + 0.1, 0.125, 0)])
        piece.add(stripe, (0.78, 0.62, 0.28), at=(0, BEAM, -0.75 + 0.1325), info={"lies": True, "rust": 0.3}, surface="metal")


def add_tarp(piece):
    left, right = -3.8, 1.15
    ties = [0, 0.25, 0.5, 0.75, 1]

    def tarp(u, v):
        belly = math.sin(math.pi * ((u * 4) % 1))
        # Between its ties the edges hang in, and the middle sags with old rain.
        edge = abs(2 * v - 1)
        x = left + (right - left) * u + 0.05 * math.sin(v * 5)
        y = 3.8 - 0.75 * v - 0.16 * belly * (0.4 + 0.6 * edge) - 0.26 * math.sin(math.pi * v)
        z = -2.4 + 1.4 * v - 0.12 * belly * (2 * v - 1)
        return (x, y, z)

    def lifted(u, v):
        x, y, z = tarp(u, v)
        return (x, y + 0.018, z + 0.006)

    # Two old tarps sewn together, and patches of other cloth.
    sewn = {"info": {"tarp": True}, "surface": "canvas", "smooth": True}
    patch = {"info": {"tarp": True, "lies": True}, "surface": "canvas", "smooth": True}
    piece.add(sheet(tarp, 16, 7, 0.015, 0, 9, back=False), TARP, vary=0.02, **sewn)
    piece.add(sheet(tarp, 16, 7, 0.015, 9, 16, back=False), (0.84, 0.61, 0.37), vary=0.02, **sewn)
    piece.add(sheet(lifted, 16, 7, 0.01, 3, 5, 1, 3, back=False), (0.45, 0.57, 0.60), **patch)
    piece.add(sheet(lifted, 16, 7, 0.01, 12, 14, 0, 2, back=False), SAILCLOTH, **patch)
    # The seam between them, in stitches that one can see from the ground.
    for i in range(9):
        start, end = Vector(lifted(0.5625 + 0.012, (i + 0.25) / 9)), Vector(lifted(0.5625 - 0.012, (i + 0.55) / 9))
        piece.add(line([start, end], 0.012, 3), SAILCLOTH, info={"lies": True})
    # Along the front it is in rags, and in its belly stands last week's rain.
    for i in range(16):
        if i % 4 == 3:
            continue
        a, b = Vector(tarp(i / 16, 1)), Vector(tarp((i + 1) / 16, 1))
        deep = piece.random.uniform(0.07, 0.24)
        rag = bmesh.new()
        corners = [a, b, b + Vector((-0.05, -deep * 0.7, 0.03)), (a + b) / 2 + Vector((0.02, -deep, 0.05)), a + Vector((0.04, -deep * 0.5, 0.02))]
        for way in (1, -1):
            rag.faces.new([rag.verts.new(corner + Vector((0, 0, 0.003 * way))) for corner in corners[:: -way]])
        bmesh.ops.triangulate(rag, faces=rag.faces)
        piece.add(rag, TARP if i < 9 else (0.84, 0.61, 0.37), vary=0.08, info={"tarp": True}, surface="canvas")
    for u, size in ((0.36, 0.34), (0.86, 0.26)):
        x, y, z = tarp(u, 0.62)
        pool = disc(size, size * 0.7, 9, 0)
        piece.add(pool, (0.50, 0.66, 0.66), at=(x, y + 0.1, z), turn=(0, 0.12, 0), info={"lies": True}, vary=0)
        for dx, dz in ((-0.9, 0.3), (0.7, -0.5)):
            add_moss(piece, (x + dx * size, y + 0.08, z + dz * size), 0.06)
    for u in ties:
        front, back = Vector(tarp(u, 1)), Vector(tarp(u, 0))
        tube(piece, [front, (front.x * 0.99, BEAM - 0.05, -0.75)], 0.018, ROPE, sides=4)
        piece.add(ring(0.17, 0.022, 5, 3), ROPE, at=(front.x * 0.99, BEAM, -0.75), turn=(0, 0, math.pi / 2))
        if u in (0, 0.5, 1):
            piece.add(crooked(piece, (back.x, 0, -2.2), (back.x + piece.jitter(0.14), back.y + 0.3, -2.36), 0.05, 0.07, 6), OAK[1], surface="wood", smooth=True)
            add_lashing(piece, (back.x + 0.02, back.y + 0.06, -2.35), 0.065, 2)


def add_whale(piece, at):
    """A coin-operated whale that children rode, hoisted up to have its side mended."""
    x, y, z = at
    swing = Sway((x, BEAM, z), 0.025, 0.5, stiff=True)
    tilt = 0.1
    blue, belly = (0.30, 0.54, 0.72), (0.80, 0.77, 0.69)
    body = [
        (-0.78, 0.02, 0.10, 0.10),
        (-0.72, 0.03, 0.28, 0.28),
        (-0.5, 0.04, 0.42, 0.42),
        (-0.15, 0.04, 0.46, 0.45),
        (0.2, 0.05, 0.38, 0.37),
        (0.5, 0.14, 0.23, 0.22),
        (0.78, 0.32, 0.12, 0.10),
        (0.95, 0.5, 0.05, 0.07),
    ]

    def spot_of(spot):
        """Tilted as a whole around where it hangs."""
        dx, dy, dz = spot
        return Vector(at) + Vector(
            (dx * math.cos(tilt) - dy * math.sin(tilt), dx * math.sin(tilt) + dy * math.cos(tilt), dz)
        )

    def put(shape, color, spot=(0, 0, 0), turn=(0, 0, 0), **more):
        bmesh.ops.rotate(shape, verts=shape.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(turn[1], 3, "X"))
        bmesh.ops.rotate(shape, verts=shape.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(turn[0], 3, "Y"))
        piece.add(shape, color, at=spot_of(spot), turn=(0, 0, turn[2] + tilt), sway=swing, **more)

    coat = {"surface": "metal", "info": {"strength": 0.55}}
    put(loft(body, 12, -4, 4), blue, **coat)
    put(loft(body, 12, 4, 8), belly, **coat)
    put(ball(0.1), blue, (-0.76, 0.03, 0))
    for side in (-1, 1):
        fluke = [(0, -0.08), (0.18, 0.02), (0.42, 0.42), (0.2, 0.36), (0, 0.16)]
        put(slab(fluke, 0.06), blue, (0.95, 0.5 + 0.004 * side, 0), (0, math.pi / 2 * side, 0), **coat)
        fin = [(-0.1, 0), (0.14, 0), (0.3, -0.42), (0.14, -0.4)]
        put(slab(fin, 0.05), blue, (-0.2, -0.12, 0.42 * side), (0, -0.7 * side, 0), **coat)
        put(ball(0.06), 0xF0E8D8, (-0.52, 0.12, 0.38 * side))
        put(ball(0.038), 0x22242C, (-0.545, 0.13, 0.425 * side))
        smile = [(-0.74, -0.06, 0.2 * side), (-0.62, -0.13, 0.36 * side), (-0.45, -0.08, 0.435 * side)]
        put(line(smile, 0.014, 3), 0x2E4A66)
    # A saddle, with a bar to hold on to.
    saddle = [(-0.22, 0.42, 0.13, 0.26), (-0.1, 0.44, 0.09, 0.3), (0.1, 0.4, 0.09, 0.28), (0.24, 0.4, 0.15, 0.2)]
    put(loft(saddle, 8), RED, surface="canvas")
    put(line([(-0.34, 0.42, -0.2), (-0.36, 0.72, -0.2), (-0.36, 0.72, 0.2), (-0.34, 0.42, 0.2)], 0.022, 5), BRASS)
    # New copper riveted on where its side had rusted through, and what hangs out of its belly.
    put(block(0.36, 0.3, 0.04), COPPER, (0.1, 0.02, 0.405), (0.12, 0.05, 0.05), surface="metal", info={"strength": 0.4})
    for dx in (-0.14, 0.14):
        for dy in (-0.11, 0.11):
            put(block(0.03, 0.03, 0.03), BRASS, (0.1 + dx, 0.02 + dy, 0.43))
    for i, color in enumerate((0xC8503C, 0x5AA07A, 0xD8A848)):
        dx, low = -0.12 + i * 0.1, -0.66 - i * 0.07
        put(line([(dx, -0.36, 0.08), (dx + 0.03, low, 0.12), (dx + 0.12, low - 0.06, 0.1)], 0.015, 3), color)
    # Slings, up to the hook.
    for dx, radius in ((-0.42, 0.46), (0.3, 0.36)):
        put(ring(radius, 0.025, 10, 3), 0xD8B070, (dx, 0.05, 0), (0, 0, math.pi / 2))
        piece.add(line([spot_of((dx, 0.05 + radius, 0)), (x + dx * 0.04, y + 1.05, z)], 0.02, 4), 0xD8B070, sway=swing)
    piece.add(block(0.2, 0.26, 0.16), OXIDE, at=(x, y + 1.22, z), sway=swing, surface="metal")
    piece.add(line([(x, y + 1.3, z), (x, BEAM - 0.1, z)], 0.025, 4), IRON, sway=swing)
    # Its stand, and the box for the coins.
    stand = (0.15, 0, 0)
    piece.add(box(0.9, 0.3, 0.62), RED, at=(x + 0.05, 0.17, z + 0.15), turn=stand, info={"rust": 0.3}, surface="metal")
    piece.add(block(0.96, 0.07, 0.68), YELLOW, at=(x + 0.05, 0.34, z + 0.15), turn=stand, surface="metal")
    piece.add(pin(0.05, 0.25, 6), IRON_GREY, at=(x + 0.05, 0.48, z + 0.15))
    piece.add(block(0.24, 0.5, 0.2), BRASS, at=(x + 0.75, 0.27, z + 0.5), turn=(-0.2, 0, 0), surface="metal")
    piece.add(block(0.03, 0.14, 0.02), 0x2A2A2C, at=(x + 0.73, 0.38, z + 0.6), turn=(-0.2, 0, 0))


def spanner(length):
    end = length / 2
    return [
        (-0.03, -end), (0.03, -end), (0.035, end - 0.2), (0.1, end - 0.12), (0.08, end), (0.03, end - 0.1),
        (-0.03, end - 0.1), (-0.08, end), (-0.1, end - 0.12), (-0.035, end - 0.2),
    ]


def add_tool_board(piece, x, y, z):
    tilt = -0.25
    panel = block(2.9, 1.05, 0.05)
    cut(panel, 0, [-0.7, 0.3], lambda face: face.normal.z > 0.9)
    piece.add(panel, (0.50, 0.63, 0.60), at=(x, y, z), turn=(0, tilt, 0.012), info={"worn": True}, surface="wood")
    for side in (-1, 1):
        piece.add(block(0.08, 1.9, 0.08), OAK[3], at=(x + side * 1.3, 0.95, z - 0.1), surface="wood")
    tool = (0.66, 0.69, 0.70)

    def hang(shape, color, dx, dy, roll=0.0, lift=0.045):
        middle = Vector((x + dx, y + dy * math.cos(tilt), z + dy * math.sin(tilt)))
        middle += Vector((0, -math.sin(tilt), math.cos(tilt))) * lift
        piece.add(shape, color, at=middle, turn=(0, tilt, roll))

    hang(block(0.05, 0.42, 0.03), RED, -1.2, -0.08)
    hang(block(0.28, 0.11, 0.07), tool, -1.2, 0.2)
    hang(slab(spanner(0.72), 0.035), tool, -0.85, 0.0)
    hang(slab(spanner(0.5), 0.035), tool, -0.58, 0.08)
    hang(slab([(-0.3, 0.1), (0.3, 0.03), (0.3, -0.04), (-0.3, -0.13)], 0.02), tool, 0.0, 0.25)
    hang(block(0.16, 0.24, 0.05), OAK[2], -0.36, 0.23)
    # The outline of the one that isn't there, because it is in use.
    hang(slab(spanner(0.6), 0.008), SAILCLOTH, 0.0, -0.18, math.pi / 2, 0.03)
    # A child's drawing of a whale.
    hang(block(0.62, 0.48, 0.012), 0xE8E0CC, 0.85, 0.06, 0.06, 0.035)
    whale = [(-0.2, 0), (-0.14, 0.11), (0.02, 0.12), (0.14, 0.03), (0.24, 0.14), (0.23, 0.0), (0.12, -0.06), (-0.12, -0.1)]
    hang(slab(whale, 0.01), 0x3E7CB8, 0.85, 0.03, 0.06, 0.05)


def add_jack(piece, x, z, high):
    """Off a lorry, where the bench has lost a leg."""
    piece.add(pin(0.13, 0.06, 8), RED, at=(x, 0.05, z), surface="metal")
    piece.add(pin(0.085, 0.36, 8, 0.07), RED, at=(x, 0.26, z), surface="metal")
    piece.add(pin(0.035, high - 0.42, 6), (0.66, 0.68, 0.69), at=(x, 0.42 + (high - 0.42) / 2, z))
    piece.add(pin(0.075, 0.035, 8), IRON_GREY, at=(x, high - 0.018, z), surface="metal")
    tube(piece, [(x + 0.04, 0.4, z + 0.05), (x - 0.04, 0.47, z + 0.42)], 0.018, IRON_GREY, sides=4)


def add_workbench(piece, x, z):
    """Wide and pale, in the middle of the light, with the mechanic behind it."""
    top = 0.95
    width, depth = 2.7, 0.85
    for i in range(3):
        plank = box(width + piece.random.uniform(-0.08, 0.1), 0.08, depth / 3 - 0.012, chamfer=0.014)
        cut(plank, 0, [-0.9, -0.3, 0.35], facing_up)
        lean = piece.random.uniform(-0.1, 0.1)
        for vert in plank.verts:
            vert.co.x += lean * vert.co.z
        piece.add(plank, (0.74, 0.62, 0.46), at=(x + piece.jitter(0.02), top - 0.04, z + (i - 1) * depth / 3), vary=0.07, info={"bench": (x, z)}, surface="wood")
    for dx in (-width / 2 + 0.1, width / 2 - 0.1):
        for dz in (-depth / 2 + 0.08, depth / 2 - 0.08):
            if dx < 0 < dz:
                add_jack(piece, x + dx, z + dz, top - 0.08)
                continue
            piece.add(block(0.1, top - 0.08, 0.1), OAK[3], at=(x + dx, (top - 0.08) / 2, z + dz), surface="wood")
    # Drawers below, one of them pulled out.
    cabinet = {"surface": "metal", "info": {"rust": 0.3}}
    piece.add(block(0.8, 0.6, 0.6), (0.40, 0.52, 0.55), at=(x + 0.8, 0.55, z), **cabinet)
    for i in range(3):
        out = 0.16 if i == 1 else 0.0
        at = (x + 0.8, 0.36 + i * 0.19, z + 0.32 + out / 2)
        piece.add(block(0.72, 0.17, 0.06 + out), (0.50, 0.62, 0.64), at=at, turn=(0, 0, piece.jitter(0.02)), **cabinet)
        piece.add(block(0.16, 0.03, 0.04), BRASS, at=(x + 0.8, 0.36 + i * 0.19, z + 0.37 + out))
    piece.add(block(1.68, 0.05, 0.6), OAK[0], at=(x - 0.45, 0.25, z), surface="wood")
    for dx, color in ((-0.9, RED), (-0.5, (0.50, 0.63, 0.60)), (-0.05, YELLOW)):
        piece.add(block(0.36, 0.24, 0.42), color, at=(x + dx, 0.4, z + 0.05), turn=(piece.jitter(0.1), 0, 0), surface="metal")
    # The vice, at the corner.
    vice = (0.27, 0.48, 0.60)
    vx, vz = x - 1.1, z + 0.12
    piece.add(pin(0.16, 0.12, 8, 0.13), vice, at=(vx, top + 0.06, vz), surface="metal", info={"strength": 0.6})
    piece.add(block(0.2, 0.16, 0.46), vice, at=(vx, top + 0.18, vz + 0.06), surface="metal", info={"strength": 0.6})
    piece.add(block(0.38, 0.2, 0.1), vice, at=(vx, top + 0.33, vz - 0.08), surface="metal", info={"strength": 0.6})
    piece.add(block(0.38, 0.26, 0.1), vice, at=(vx, top + 0.3, vz + 0.18), surface="metal", info={"strength": 0.6})
    tube(piece, [(vx, top + 0.2, vz + 0.2), (vx, top + 0.2, vz + 0.48)], 0.028, IRON_GREY)
    tube(piece, [(vx - 0.2, top + 0.25, vz + 0.46), (vx + 0.2, top + 0.15, vz + 0.46)], 0.018, IRON_GREY)
    tube(piece, [(vx, top + 0.34, vz + 0.05), (vx + 0.16, top + 0.7, vz + 0.02)], 0.035, COPPER)
    # A work lamp on an arm, plans, gears and tins.
    lamp = Vector((x + 0.95, top + 0.62, z + 0.02))
    tube(piece, [(x + 1.22, top, z - 0.3), (x + 1.28, top + 0.5, z - 0.34), lamp + Vector((0.03, 0.12, 0))], 0.022, IRON_GREY)
    piece.add(pin(0.19, 0.18, 8, 0.07), YELLOW, at=lamp, turn=(0, 0.3, -0.25), surface="metal")
    piece.add(pin(0.16, 0.05, 8, 0.14), 0xFFF0D0, at=lamp - Vector((0.02, 0.09, -0.02)), turn=(0, 0.3, -0.25), glow=3)
    piece.add(block(0.74, 0.012, 0.5), (0.38, 0.53, 0.70), at=(x + 0.02, top + 0.009, z + 0.05), turn=(0.12, 0, 0), info={"lies": True}, surface="canvas")
    for dx, dz, w, d in ((-0.1, 0, 0.3, 0.02), (-0.1, 0.12, 0.3, 0.02), (0.05, 0.06, 0.02, 0.14), (-0.25, 0.06, 0.02, 0.14), (0.2, 0.0, 0.12, 0.12)):
        piece.add(block(w, 0.006, d), 0xE0E4DC, at=(x + 0.02 + dx, top + 0.018, z + 0.02 + dz), turn=(0.12, 0, 0), info={"lies": True})
    piece.add(gear(0.17), BRASS, at=(x + 0.58, top + 0.03, z + 0.2), turn=(0, math.pi / 2, 0), surface="metal", info={"strength": 0.6})
    piece.add(gear(0.12), COPPER, at=(x + 0.62, top + 0.03, z - 0.13), turn=(0, math.pi / 2, 0.3), surface="metal", info={"strength": 0.6})
    piece.add(gear(0.09), IRON_GREY, at=(x + 0.8, top + 0.03, z + 0.28), turn=(0, math.pi / 2, 0.1), surface="metal", info={"strength": 0.6})
    for dx, dz, color in ((-0.62, -0.28, RED), (-0.48, -0.31, YELLOW), (1.18, 0.22, (0.50, 0.63, 0.60))):
        piece.add(pin(0.06, 0.14, 7), color, at=(x + dx, top + 0.07, z + dz), vary=0.12, surface="metal")


def add_anvil(piece, x, z):
    piece.add(pin(0.32, 0.5, 9, 0.28), OAK[3], at=(x, 0.27, z), surface="wood")
    iron = (0.50, 0.53, 0.56)
    forged = {"surface": "metal", "info": {"strength": 0.7}}
    piece.add(block(0.46, 0.1, 0.28), iron, at=(x, 0.57, z), **forged)
    piece.add(block(0.24, 0.14, 0.18), iron, at=(x, 0.68, z), **forged)
    piece.add(box(0.6, 0.15, 0.26), iron, at=(x + 0.06, 0.82, z), **forged)
    piece.add(pin(0.12, 0.36, 7, 0.02), iron, at=(x - 0.41, 0.83, z), turn=(0, 0, math.pi / 2), smooth=True, **forged)
    # A hook, still hot, and the hammer.
    hook = [(x - 0.14, 0.92, z), (x + 0.06, 0.92, z), (x + 0.14, 0.92, z + 0.05), (x + 0.07, 0.92, z + 0.1)]
    piece.add(line(hook, 0.022, 4), 0xFF7A30, glow=1.8)
    piece.add(block(0.05, 0.05, 0.46), OAK[2], at=(x + 0.3, 0.95, z + 0.14), turn=(0.5, 0.1, 0), surface="wood")
    piece.add(block(0.24, 0.1, 0.1), 0x5A626A, at=(x + 0.2, 0.95, z - 0.06), turn=(0.5, 0, 0))


def add_welding(piece, x, z):
    """Gas bottles, and an old arm that welds a ship's propeller by itself."""
    bottles = z - 1.1
    for dx, color in ((-0.17, TEAL), (0.17, (0.62, 0.32, 0.27))):
        piece.add(pin(0.14, 1.05, 9), color, at=(x + dx, 0.6, bottles), surface="metal", smooth=True)
        piece.add(pin(0.13, 0.12, 9, 0.05), color, at=(x + dx, 1.18, bottles), surface="metal", smooth=True)
        piece.add(pin(0.05, 0.12, 6), BRASS, at=(x + dx, 1.28, bottles))
    piece.add(block(0.74, 0.08, 0.4), IRON_GREY, at=(x, 0.06, bottles), surface="metal")
    tube(piece, [(x - 0.34, 0.87, bottles + 0.16), (x + 0.34, 0.87, bottles + 0.16)], 0.02, IRON)
    piece.add(pin(0.3, 0.4, 9), (0.48, 0.42, 0.35), at=(x, 0.22, z), info={"rust": 0.6}, surface="metal")
    for i in range(3):
        blade = [(0.05, -0.07), (0.3, -0.2), (0.5, -0.12), (0.52, 0.08), (0.36, 0.17), (0.05, 0.08)]
        shape = slab(blade, 0.035)
        bmesh.ops.rotate(shape, verts=shape.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2 + 0.35, 3, "X"))
        piece.add(shape, BRASS, at=(x, 0.54, z), turn=(math.tau * i / 3 + 0.4, 0, 0), surface="metal", info={"strength": 0.6})
    piece.add(pin(0.12, 0.24, 8, 0.07), BRASS, at=(x, 0.56, z))
    # The arm, bolted to the bulwark's side.
    arm = {"surface": "metal", "info": {"rust": 0.25}}
    joints = [Vector((x - 0.45, 0.2, z - 0.5)), Vector((x - 0.5, 1.05, z - 0.45)), Vector((x + 0.05, 1.2, z - 0.25))]
    tip = Vector((x + 0.2, 0.68, z + 0.08))
    piece.add(block(0.3, 0.2, 0.3), YELLOW, at=(x - 0.45, 0.12, z - 0.5), **arm)
    beam(piece, joints[0], joints[1], 0.1, YELLOW, **arm)
    beam(piece, joints[1], joints[2], 0.085, YELLOW, **arm)
    for joint in joints[1:]:
        piece.add(ball(0.09), IRON_GREY, at=joint)
    beam(piece, joints[2], tip + Vector((-0.01, 0.06, -0.03)), 0.045, IRON_GREY)
    tube(piece, [joints[2], (x + 0.1, 0.9, z - 0.6), (x + 0.1, 0.95, bottles + 0.1)], 0.016, RED, sides=4)
    # Sparks fly up and out from the tip.
    piece.add(ball(0.07), 0xD8ECFF, at=tip, glow=6)
    for i in range(16):
        a = i * 2.4
        way = Vector((math.cos(a), piece.random.uniform(-0.2, 0.9), math.sin(a))).normalized()
        near, far = piece.random.uniform(0.1, 0.2), piece.random.uniform(0.28, 0.6)
        fall = Vector((0, far * far * 0.4, 0))
        color = 0x9FD0FF if i % 3 else 0xFFE0A0
        piece.add(line([tip + way * near, tip + way * far - fall], 0.009, 3), color, glow=4)


def build_workshop():
    """The stern of a small trawler, open to the south, with a tarp from its gantry."""
    piece = start_building("workshop", paint, weathering, ground=-0.6)
    add_trawler(piece)
    add_gantry(piece)
    add_tarp(piece)
    add_tool_board(piece, -0.95, 1.5, -1.75)
    add_workbench(piece, -0.75, 0.45)
    add_scrap(piece)
    add_hangings(piece)
    add_whale(piece, (2.05, 1.9, -0.6))
    add_anvil(piece, 1.25, 0.95)
    add_welding(piece, -2.95, 0.75)
    # A toolbox left open.
    piece.add(block(0.55, 0.24, 0.28), RED, at=(2.95, 0.14, 1.1), turn=(-0.35, 0, 0), surface="metal")
    piece.add(block(0.55, 0.05, 0.26), RED, at=(3.02, 0.34, 0.88), turn=(-0.35, -1.1, 0), surface="metal")
    for i in range(3):
        piece.add(block(0.04, 0.05, 0.3), IRON_GREY, at=(2.82 + i * 0.12, 0.28 + i * 0.008, 1.08 + i * 0.03), turn=(1.3 + i * 0.4, 0, 0))
    piece.mark("light", (0, 2.6, 0))
    piece.mark("person", (-0.75, 0, -0.5))
    add_gull(piece, (2.5, BEAM + 0.14, -0.75), 2.2)
    settle(piece, (0.018, -0.008), (0.012, 0))
    drop_unseen(piece, (-1,))
    return piece


PIECES = [build_workshop]
