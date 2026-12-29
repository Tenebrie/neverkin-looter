"""What thirty years as a bar have added to the ferry of `slackwaterInnsmouth.py`: what was carried up, tied on, torn off and
nailed over. Its name doesn't begin with that of a kit, as it has no pieces of its own.

`add` puts a shape in place as `Piece.add` does, but leaning with the ferry. The decks are at `top`.
"""

import math

import bmesh
from mathutils import Matrix, Vector

from slackwaterKit import CLOTH_SWAY, IRON, ROPE, Sway, ball, box, line, ring, sag
from slackwaterTrades import loft, sheet
from wornBuildings import OAK, RUST, add_bush, add_moss, block, gutter, pin, warped
from wornShapes import SAILCLOTH, crooked

BRASS = (0.74, 0.58, 0.32)
WINE = (0.66, 0.30, 0.38)
TEAL = (0.34, 0.56, 0.58)
MUSTARD = (0.84, 0.66, 0.34)
ORANGE = (0.86, 0.50, 0.28)
WHITE = (0.84, 0.81, 0.73)
TORN = (0.60, 0.38, 0.27)
STEEL = (0.50, 0.53, 0.55)


def add_plates(add, rng, west, east, low, high, z, count, turn=(0, 0, 0), colors=(WHITE,)):
    """Sheets riveted over older ones, each over the edge of the last, with a corner or two that the frost has lifted."""
    wide = (east - west) / count
    for i in range(count):
        shape = warped(wide + 0.07, 0.022, high - low + rng.uniform(-0.05, 0.06), rng, 0.03, 0.0, 0.015, 2, 2)
        shape.transform(Matrix.Rotation(math.pi / 2, 4, "X"))
        spot = Vector((west + (i + 0.5) * wide, (low + high) / 2 + rng.uniform(-0.03, 0.03), 0))
        spot = Matrix.Rotation(turn[0], 4, "Y") @ spot + Vector((0, 0, 0))
        out = Vector((math.sin(turn[0]), 0, math.cos(turn[0]))) * (0.014 + 0.027 * (i % 2))
        at = spot + out + Vector(z)
        add(shape, colors[i % len(colors)], at=at, turn=(turn[0], 0, rng.uniform(-0.02, 0.02)), vary=0.05, info={"look": "plate", "strength": 0.3, "lies": True}, surface="metal")
        for side in (-1, 1):
            for y in (low + 0.07, high - 0.07):
                rivet = Matrix.Rotation(turn[0], 4, "Y") @ Vector((west + (i + 0.5) * wide + side * wide * 0.44, y, 0.0))
                add(pin(0.02, 0.036, 4), (0.52, 0.42, 0.36), at=rivet + out * 1.9 + Vector(z), turn=(turn[0], math.pi / 2, 0), info={"lies": True})


def add_lid(add, x, y, z, radius, open_by):
    """The storm cover of a porthole, which has not been needed since she stopped going anywhere."""
    hinge = Matrix.Translation((x - radius - 0.03, y, z)) @ Matrix.Rotation(open_by, 4, "Y") @ Matrix.Translation((-radius, 0, 0))
    for shape, color, dz in ((pin(radius * 0.95, 0.03, 14), (0.62, 0.50, 0.32), 0), (ring(radius * 0.92, 0.028, 14, 4), BRASS, 0.012)):
        shape.transform(hinge @ Matrix.Translation((0, 0, dz)) @ Matrix.Rotation(math.pi / 2, 4, "X"))
        add(shape, color, surface="metal", info={"strength": 0.5, "lies": True})


# Out in the sun all year.
DRY = ((0.70, 0.58, 0.44), (0.64, 0.52, 0.39), (0.75, 0.63, 0.49))


def add_boards_on_deck(add, rng, top):
    """Laid over the steel, as it gets slippery, by somebody who ran out of boards."""
    for x, z, long, yaw in (
        (-3.75, 1.74, 1.9, 0.02), (-3.5, 1.93, 2.2, -0.015), (-3.7, 2.12, 1.5, 0.03),
        (-4.3, 1.42, 0.5, 0.05), (-4.35, 1.2, 0.62, -0.06), (-2.62, 1.45, 0.42, 0.04), (-2.6, 1.24, 0.46, -0.03), (-2.66, 0.98, 0.5, 0.08), (-3.5, 0.44, 1.7, -0.02),
    ):
        shape = warped(0.17, 0.035, long, rng, 0.035, 0.0, 0.03, 1, 2)
        add(shape, rng.choice(DRY), at=(x, top + 0.022, z), turn=(math.pi / 2 + yaw, 0, 0), vary=0.12, surface="wood")


def keg(radius, length):
    """Lying along x."""
    return loft([(length * (t - 0.5), 0, radius * wide, radius * wide) for t, wide in ((0, 0.8), (0.2, 0.95), (0.8, 0.95), (1, 0.8))], 10)


def add_keg(add, at, turn, radius=0.2, length=0.5, color=OAK[1]):
    place = Matrix.Translation(at) @ Matrix.Rotation(turn[0], 4, "Y") @ Matrix.Rotation(turn[1], 4, "Z")
    shape = keg(radius, length)
    shape.transform(place)
    add(shape, color, surface="wood", smooth=True, vary=0.08)
    for t, wide in ((-0.34, 0.96), (0.0, 1.0), (0.34, 0.96)):
        hoop = ring(radius * wide, 0.014, 10, 3)
        hoop.transform(place @ Matrix.Translation((t * length, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, "Z"))
        add(hoop, STEEL)


STORE = (-4.85, -2.55)


def add_store(piece, add, top):
    """What the bar will need by Friday, in front of the bridge, under a cloth that has been mended with whatever was there."""
    rng = piece.random
    left, right = STORE
    back, front = -0.46, 0.5

    def cloth(u, v):
        between = abs(math.sin(math.pi * 1.5 * u))
        hem = 0.13 * between * v + 0.05 * math.sin(math.pi * u)
        y = top + 0.5 - 0.1 * v - hem - 0.07 * math.sin(math.pi * v)
        return (left + (right - left) * u, y, back + (front - back) * v + 0.04 * between * v)

    count = 8
    for i in range(count):
        color = WINE if i % 2 else SAILCLOTH
        color = TEAL if i == 5 else color
        add(sheet(cloth, count * 2, 5, 0.012, i * 2, i * 2 + 2, rim=False), color, vary=0.04, info={"look": "cloth"}, surface="canvas", smooth=True)
        # A flap below each stripe, no two as long.
        deep = 0.04 if i == 3 else rng.uniform(0.09, 0.17)
        a, b = Vector(cloth(i / count, 1)), Vector(cloth((i + 1) / count, 1))
        flap = bmesh.new()
        corners = [a, b, b - Vector((0.02, deep * 0.8, -0.02)), (a + b) / 2 - Vector((0, deep, -0.03)), a - Vector((-0.02, deep * 0.7, -0.02))]
        for way in (1, -1):
            flap.faces.new([flap.verts.new(corner) for corner in corners[:: -way]])
        add(flap, color, vary=0.05, info={"look": "cloth"}, surface="canvas")
    for u in (0.0, 0.34, 0.67, 1.0):
        x, y, z = cloth(u, 1)
        foot = Vector((x + piece.jitter(0.05), top, z + 0.02))
        add(crooked(piece, foot, (x, y + 0.14, z + 0.01), 0.026, 0.02, 5), OAK[1], surface="wood")
        add(line(sag((x, y + 0.05, z), (x + piece.jitter(0.1), top + 0.02, z + 0.36), 0.0, 1), 0.007, 3), ROPE)
    for i, (x, size, color) in enumerate(((-4.55, 0.32, OAK[0]), (-3.1, 0.36, TEAL), (-2.75, 0.26, OAK[2]))):
        add(box(size + 0.08, size * 0.75, size, chamfer=0.012), color, at=(x, top + size * 0.375, 0.24 + 0.05 * i), turn=(piece.jitter(0.2), 0, 0), surface="wood")
    add_keg(add, (-3.95, top + 0.18, 0.3), (math.pi / 2 + 0.06, 0), 0.17, 0.4)
    add_keg(add, (-3.58, top + 0.18, 0.32), (math.pi / 2 - 0.05, 0), 0.17, 0.4, OAK[3])


def add_kegs(add, top):
    """Empty ones, waiting for whoever brings the full ones, stopped by a brick."""
    for z, y, x in ((1.0, 0.2, -4.66), (0.58, 0.2, -4.72), (0.8, 0.54, -4.7)):
        add_keg(add, (x, top + y, z), (0.05 * z, 0), 0.2, 0.52, OAK[1] if y > 0.3 else OAK[0])
    add(block(0.2, 0.09, 0.11), (0.68, 0.40, 0.32), at=(-4.6, top + 0.045, 1.27), turn=(0.3, 0, 0), surface="canvas")
    add(line([(-4.6, top + 0.02, 0.33), (-4.62, top + 0.4, 0.5), (-4.6, top + 0.77, 0.82), (-4.58, top + 0.42, 1.12), (-4.56, top + 0.02, 1.32)], 0.012, 3), ROPE)


def add_lifeboat(piece, add, top):
    """The last one. It still hangs over her side, lower at one end, and is let down for whoever has had enough."""
    x, long, beam, deep = -6.2, 2.5, 0.92, 0.46
    middle = Matrix.Translation((x, top - 0.1, -0.75)) @ Matrix.Rotation(0.075, 4, "X") @ Matrix.Rotation(0.07, 4, "Z")
    stations, arc = 10, 6

    def skin(i, j, inset=0.0):
        t = 2 * i / stations - 1
        full = max(0.05, (1 - abs(t) ** 2.6))
        a = math.pi * j / arc
        side = math.cos(a)
        up = 0.16 * abs(t) ** 2.4
        return Vector((math.copysign(abs(side) ** 0.75, side) * (beam / 2 * full - inset), up - (deep - inset) * math.sin(a) ** 0.85 * (0.55 + 0.45 * full), t * (long / 2 - inset * 0.7)))

    for j in range(arc):
        strake = bmesh.new()
        for i in range(stations):
            for inset, way in ((0.0, 1), (0.05, -1)):
                corners = [skin(i, j, inset), skin(i + 1, j, inset), skin(i + 1, j + 1, inset), skin(i, j + 1, inset)]
                # In two, as they are far from flat at her ends.
                for three in (corners[:3], (corners[0], corners[2], corners[3])):
                    if (three[1] - three[0]).cross(three[2] - three[0]).length < 1e-5:
                        continue
                    face = strake.faces.new([strake.verts.new(corner) for corner in three])
                    face.normal_update()
                    outside = face.calc_center_median() - Vector((0, 0.05, face.calc_center_median().z * 0.6))
                    if face.normal.dot(outside) * way < 0:
                        face.normal_flip()
        strake.transform(middle)
        add(strake, ORANGE if j in (0, arc - 1) else WHITE, vary=0.05, info={"look": "plate", "strength": 0.6}, surface="wood")
    for j in (0, arc):
        rail = line([skin(i, j) + Vector((0, 0.015, 0)) for i in range(stations + 1)], 0.032, 5)
        rail.transform(middle)
        add(rail, OAK[1], surface="wood")
    for z in (-0.55, 0.05, 0.62):
        bench = block(beam * 0.88, 0.035, 0.17)
        bench.transform(middle @ Matrix.Translation((0, -0.07, z)))
        add(bench, OAK[2], surface="wood")

    # A cover over her southern half, that sags with rain.
    def cover(u, v):
        t = v * 0.93
        full = max(0.05, 1 - t**2.6)
        across = (2 * u - 1) * (beam / 2 * full + 0.05)
        return middle @ Vector((across, 0.07 + 0.16 * t**2.4 - 0.13 * (1 - (2 * u - 1) ** 2) * (0.6 + 0.4 * math.sin(v * 7)), t * long / 2))

    add(sheet(lambda u, v: cover(u, v), 6, 6, 0.012, rim=False), TEAL, info={"look": "cloth"}, surface="canvas", smooth=True)
    for side in (-1, 1):
        oar = line([(side * 0.16, 0.12, -1.35), (side * 0.12, 0.02, 0.4)], 0.02, 5)
        oar.transform(middle)
        add(oar, OAK[2], surface="wood")
        blade = block(0.13, 0.02, 0.36)
        blade.transform(middle @ Matrix.Translation((side * 0.165, 0.13, -1.48)) @ Matrix.Rotation(-0.05, 4, "X"))
        add(blade, ORANGE, surface="wood")
    # The two arms that hold her.
    for z, end in ((-1.72, -1.02), (0.22, 1.02)):
        hook = middle @ Vector((0, 0.1, end))
        arm = [(-5.42, top - 0.05, z), (-5.42, top + 0.62, z), (-5.56, top + 0.92, z), (-5.85, top + 1.06, z), (x, top + 1.0, z)]
        add(line(arm, 0.05, 6), WHITE, surface="metal", smooth=True, info={"strength": 0.7})
        add(pin(0.12, 0.05, 8), STEEL, at=(-5.42, top + 0.02, z), surface="metal")
        block_at = Vector((x, top + 0.88, z))
        add(ball(0.065), RUST, at=block_at)
        for dx in (-0.025, 0.025):
            add(line([block_at + Vector((dx, 0, 0)), hook + Vector((dx, 0, 0))], 0.009, 3), ROPE)
        add(line(sag(block_at, (-5.42, top + 0.2, z), 0.12, 5), 0.009, 3), ROPE)


def tongue(rng, wide, long, curl):
    """A strip of steel that the torch left hanging, along +z, bent down by `curl`, or up."""
    bm = bmesh.new()
    rows = []
    ends = (rng.uniform(0.5, 1.0), rng.uniform(0.7, 1.15), rng.uniform(0.45, 1.0))
    for r in range(4):
        t = r / 3
        row = []
        for c, end in enumerate(ends):
            far = long * end * t
            row.append(Vector(((c - 1) * wide / 2 * (1 - 0.18 * t), -curl * t * t, far)))
        rows.append(row)
    for skin, way in ((0.0, 1), (-0.018, -1)):
        made = [[bm.verts.new(p + Vector((0, skin, 0))) for p in row] for row in rows]
        for here, there in zip(made, made[1:]):
            for c in range(2):
                corners = (here[c], there[c], there[c + 1], here[c + 1])
                bm.faces.new(corners[::way])
    return bm


def add_torn_edge(piece, add, west, east, back, roof):
    """Where her side and the deck above were cut open with a torch, in one night, by people who were thirsty."""
    rng = piece.random
    width = east - west
    count = 10
    for i in range(count):
        x = west + (i + 0.5) * width / count
        shape = tongue(rng, width / count * rng.uniform(1.0, 1.35), rng.uniform(0.1, 0.24), rng.uniform(0.03, 0.16))
        add(shape, TORN, at=(x, roof + 0.05 + 0.004 * (i % 2), back), turn=(piece.jitter(0.2), 0, 0), vary=0.12, surface="metal")
    for x, side in ((west, 1), (east, -1)):
        for i in range(6):
            z = back + 0.32 + i * 0.47
            curl = rng.uniform(-0.2, -0.02) if i % 3 else rng.uniform(0.05, 0.16)
            shape = tongue(rng, rng.uniform(0.42, 0.62), rng.uniform(0.16, 0.36), curl)
            add(shape, TORN, at=(x - side * 0.05, roof + 0.09 + 0.004 * (i % 2), z), turn=(side * math.pi / 2 + piece.jitter(0.2), 0, 0), vary=0.12, surface="metal")
    # The beams under that deck, each cut where it was easiest.
    for i, long in enumerate((0.34, 0.12, 0.42, 0.2, 0.3)):
        x = west + 0.55 + i * (width - 1.1) / 4
        for y, wide, tall in ((roof - 0.07, 0.11, 0.025), (roof - 0.14, 0.03, 0.13), (roof - 0.21, 0.11, 0.025)):
            add(block(wide, tall, long + (0.3 if wide > 0.1 else 0.27)), (0.52, 0.36, 0.33), at=(x, y, back + long / 2 - 0.15), surface="metal")
    # Wires that led somewhere.
    for x, long in ((-1.75, 0.5), (-0.5, 0.28), (0.45, 0.38), (2.2, 0.55), (3.1, 0.3)):
        start = Vector((x, roof, back + 0.05))
        path = [start, start + Vector((0.03, -long * 0.4, 0.08)), start + Vector((-0.03, -long * 0.8, 0.07)), start + Vector((0.05, -long, 0.13))]
        add(line(path, 0.012, 3), (0.20, 0.20, 0.23) if long < 0.4 else (0.66, 0.30, 0.24))


def add_beam_with_mugs(piece, add, west, east, roof):
    """A mast that was left over, across the opening, for all that has no other place, such as mugs and onions."""
    rng = piece.random
    z, y = 1.16, roof + 0.2
    add(crooked(piece, (west - 0.42, y + 0.02, z), (east + 0.35, y - 0.04, z + 0.05), 0.055, 0.07, 7), OAK[1], surface="wood", smooth=True)
    for x in (west - 0.2, east + 0.15):
        for i in range(4):
            add(ring(0.075, 0.016, 6, 3), ROPE, at=(x + i * 0.034, y, z), turn=(0, piece.jitter(0.1), math.pi / 2), vary=0.12)
    colors = ((0.80, 0.76, 0.66), TEAL, WINE, (0.80, 0.76, 0.66), MUSTARD, (0.44, 0.56, 0.66))
    for i, color in enumerate(colors):
        x = -2.0 + i * 0.19
        lean = piece.jitter(0.25)
        cup = pin(0.055, 0.13, 8, 0.06)
        add(cup, color, at=(x, y - 0.24, z + 0.02), turn=(rng.uniform(0, 3), 0.15, lean), vary=0.05)
        add(ring(0.04, 0.012, 6, 3), color, at=(x, y - 0.15, z + 0.02), turn=(0.4, math.pi / 2, 0))
        add(line([(x, y - 0.03, z), (x, y - 0.13, z + 0.02)], 0.008, 3), IRON)
    for i in range(9):
        a = i * 2.2
        add(ball(0.055), (0.78, 0.52, 0.32) if i % 3 else (0.68, 0.36, 0.38), at=(1.85 + math.cos(a) * 0.045, y - 0.12 - i * 0.05, z + math.sin(a) * 0.045), vary=0.1)


def add_porch(piece, west, east, z):
    """A roof over the way in, level like the rest of it, of shingles split from pallets."""
    rng = piece.random
    back, front = z - 1.0, z - 0.04
    high, low = 2.86, 2.5
    slope = math.atan2(high - low, front - back)
    middle = (west + east) / 2
    for x in (west + 0.02, east - 0.04):
        piece.add(crooked(piece, (x, 0.2, back + 0.08), (x + piece.jitter(0.05), high - 0.05, back + 0.08), 0.05, 0.05, 6), OAK[1], surface="wood", smooth=True)
        piece.add(block(0.08, 0.08, 1.15), OAK[3], at=(x, (high + low) / 2 - 0.06, (back + front) / 2), turn=(piece.jitter(0.03), slope, 0), surface="wood")
    piece.add(crooked(piece, (west - 0.2, high - 0.02, back + 0.05), (east + 0.25, high - 0.07, back + 0.04), 0.045, 0.04, 6), OAK[1], surface="wood")
    width = east - west + 0.42
    rows = 4
    for row in range(rows):
        share = (row + 0.62) / rows
        x = middle - width / 2
        while x < middle + width / 2 - 0.05:
            wide = min(rng.uniform(0.17, 0.3), middle + width / 2 - x)
            sunk = 0.06 * (1 - ((x + wide / 2 - middle) / width * 2) ** 2)
            at = (x + wide / 2, high + (low - high) * share + 0.055 - sunk + rng.uniform(0, 0.012), back + (front - back) * share)
            color = TEAL if rng.random() < 0.1 else WINE if rng.random() < 0.1 else rng.choice((*DRY, OAK[0]))
            shape = warped(wide - 0.012, 0.028, 0.37 + rng.uniform(-0.05, 0.08), rng, 0.05, 0.0, 0.03, 2, 1)
            piece.add(shape, color, at=at, turn=(piece.jitter(0.06), slope - 0.09, piece.jitter(0.03)), vary=0.12, surface="wood")
            x += wide
    ridge = warped(0.15, 0.03, width + 0.1, rng, 0.03, 0.05, 0.02, 1, 4)
    piece.add(ridge, STEEL, at=(middle, high + 0.09, back - 0.02), turn=(math.pi / 2, 0, 0.02), surface="metal")
    for x, share in ((-0.5, 0.35), (0.1, 0.8), (0.55, 0.55), (-0.2, 0.95), (0.62, 0.95)):
        add_moss(piece, (middle + x, high + (low - high) * share + 0.06, back + (front - back) * share), rng.uniform(0.05, 0.08))
    piece.add(gutter([(west - 0.24, low - 0.03, front + 0.13), (middle, low - 0.07, front + 0.14), (east + 0.2, low - 0.02, front + 0.12)], 0.05), STEEL, surface="metal")


def add_new_letter(add, x, y, z, stroke):
    """Too large for its crate, and in no hurry."""
    lay = Matrix.Translation((x, y, z)) @ Matrix.Rotation(-0.12, 4, "Y") @ Matrix.Rotation(-0.8, 4, "X") @ Matrix.Rotation(-0.14, 4, "Z") @ Matrix.Scale(0.66, 4)
    bars = ((0.5, 1, 0, 1), (0, 1, 0, 0.5), (0, 0.5, 0.5, 0.5), (0.5, 0.5, 0.5, 0), (0.5, 0, 0, 0))
    for j, (a, b, c, d) in enumerate(bars):
        for thick, deep, color, dz in ((0.21 + j * 0.008, 0.12, WINE, 0), (0.13, 0, (0.96, 0.90, 0.76), 0.082)):
            bar = stroke((a, b), (c, d), thick, deep)
            bar.transform(lay @ Matrix.Translation((-0.25, 0, dz + j * 0.005)))
            add(bar, color, vary=0)


def add_flags(piece, start, end, count=13):
    """Every signal she still had, which together mean nothing, or something very rude."""
    colors = (MUSTARD, WINE, WHITE, TEAL, ORANGE, (0.36, 0.48, 0.68))
    rope = sag(start, end, 0.42, count + 1)
    middle = (Vector(start) + Vector(end)) / 2
    swing = Sway(middle + Vector((0, 0.3, 0)), CLOTH_SWAY * 0.5, 0.7, along_x=True)
    piece.add(line(rope, 0.012, 3), ROPE, sway=swing)
    for i, at in enumerate(rope[1:-1]):
        if i == 9:
            continue
        long = piece.random.uniform(0.26, 0.38)
        for way in (1, -1):
            flag = bmesh.new()
            corners = [(-0.13, 0, 0), (0.13, 0, 0), (0.1, -long * 0.6, 0.05), (0.0, -long, 0.09)] if i % 3 else [(-0.14, 0, 0), (0.14, 0, 0), (0.13, -long * 0.8, 0.07), (-0.13, -long * 0.85, 0.07)]
            flag.faces.new([flag.verts.new(Vector(c) + Vector((0, 0, 0.003 * way))) for c in corners[::-way]])
            piece.add(flag, colors[(i * 5) % 6], at=at, turn=(piece.jitter(0.25), 0, 0), vary=0.05, sway=swing, surface="canvas")


def add_towels(add, rail_y, z):
    """Over the railing, as the bar has run out of dry ones."""
    for x, wide, long, color in ((-3.75, 0.34, 0.42, (0.86, 0.82, 0.72)), (-3.32, 0.3, 0.5, (0.44, 0.60, 0.68))):

        def hang(u, v, x=x, wide=wide, long=long):
            around = (v - 0.42) * (long + 0.3)
            drop = max(0.0, abs(around) - 0.03)
            return (x + (u - 0.5) * wide, rail_y + 0.045 - drop, z + math.copysign(min(0.045, abs(around)), around) + 0.02 * math.sin(u * 9) * drop * 4)

        add(sheet(hang, 4, 8, 0.01, rim=False), color, info={"look": "cloth"}, surface="canvas", smooth=True)
        add(sheet(lambda u, v, hang=hang: tuple(Vector(hang(u, v)) + Vector((0, 0.004, 0.008))), 4, 8, 0.006, top=6, bottom=7, rim=False), WINE, info={"look": "cloth", "lies": True}, surface="canvas", smooth=True)


def add_tyre(add, x, y, z, yaw):
    add(ring(0.27, 0.1, 13, 6), (0.29, 0.30, 0.33), at=(x, y, z), turn=(yaw, math.pi / 2, 0.1))
    out = Vector((math.sin(yaw), 0, math.cos(yaw)))
    for dx in (-0.06, 0.06):
        side = Vector((math.cos(yaw), 0, -math.sin(yaw))) * dx
        add(line([Vector((x, y + 0.2, z)) + side + out * 0.02, Vector((x, y + 0.55, z)) + side * 0.4 - out * 0.06], 0.016, 4), ROPE)


def add_kitchen_pipe(add, top, x, z):
    """Around a corner twice, because of the smell."""
    knees = [Vector((x, top - 0.02, z)), Vector((x + 0.02, top + 0.55, z)), Vector((x - 0.3, top + 0.72, z + 0.04)), Vector((x - 0.27, top + 1.25, z + 0.02))]
    add(pin(0.17, 0.07, 9, 0.13), STEEL, at=knees[0] + Vector((0, 0.04, 0)), surface="metal")
    for i, (low, high) in enumerate(zip(knees, knees[1:])):
        add(line([low, high + (high - low).normalized() * 0.04], 0.085, 9), (STEEL, RUST, STEEL)[i], surface="metal", smooth=True)
        add(ring(0.092, 0.018, 9, 4), IRON, at=high, turn=(0, 0.2, 0.3 * (i - 1)))
    add(pin(0.18, 0.09, 9, 0.03), STEEL, at=knees[-1] + Vector((0.02, 0.16, 0)), turn=(0, 0.1, -0.2), surface="metal")
    for a in (0.4, 2.5, 4.6):
        out = Vector((math.cos(a) * 0.07, 0, math.sin(a) * 0.07))
        add(line([knees[-1] + out, knees[-1] + out + Vector((0, 0.15, 0))], 0.009, 3), IRON)


def add_ladder(add, foot, top, wide=0.32, rungs=7):
    foot, top = Vector(foot), Vector(top)
    side = Vector((wide / 2, 0, 0))
    for way in (-1, 1):
        add(line([foot + side * way, top + side * way * 0.9], 0.026, 4), OAK[0], surface="wood")
    for i in range(rungs):
        t = (i + 0.6) / rungs
        if i == 5:
            continue
        add(block(wide, 0.03, 0.045), OAK[2], at=foot.lerp(top, t), turn=(0, 0, 0.06 * math.sin(i * 2.3)), surface="wood")


def add_flower_box(piece, at, width, blossoms):
    """In half a gutter, where the bridge gets the morning sun."""
    x, y, z = at
    piece.add(box(width, 0.14, 0.17, chamfer=0.01), OAK[3], at=at, turn=(0, 0, piece.jitter(0.03)), surface="wood")
    for i, blossom in enumerate(blossoms):
        add_bush(piece, (x + ((i + 0.5) / len(blossoms) - 0.5) * width, y + 0.07, z + 0.02), 0.15, blossom, 8, 3)
