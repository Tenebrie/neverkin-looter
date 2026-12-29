"""What people of Slackwater Row carry up to their roofs, and never down again: boats, tubs, parasols, washing and whatever grows.
Its name doesn't begin with that of a kit, as it has no pieces of its own.

Each takes a `Piece`, or a `Nest` where a roof has a frame of its own, and stands at `at`.
"""

import math

import bmesh
from mathutils import Matrix, Vector

from slackwaterConduit import Nest
from slackwaterKit import CLOTH_SWAY, IRON, ROPE, Sway, line, ring, sag
from slackwaterTrades import loft, sheet
from wornBuildings import GREENS, OAK, add_bush, block, leaf_blade, pin, warped
from wornShapes import crooked

EARTH = (0.30, 0.23, 0.18)
ENAMEL = (0.88, 0.87, 0.82)
BRICKS = ((0.70, 0.42, 0.33), (0.64, 0.38, 0.31))


def add_brick(piece, at, turn=(0, 0, 0)):
    piece.add(block(0.24, 0.1, 0.12), piece.random.choice(BRICKS), at=at, turn=turn, vary=0.1, surface="canvas")


def add_parasol(piece, foot, top, radius, colors, tilt=(0.16, 0.1), patch=None):
    """Of eight panels that hang a little between their ribs. One has lost its seam, and one is of another cloth."""
    foot, top = Vector(foot), Vector(top)
    piece.add(line([foot, top + Vector((0, 0.1, 0))], 0.024, 4), OAK[2], surface="wood")
    piece.add(pin(0.03, 0.09, 5, 0.045), OAK[1], at=top + Vector((0, 0.12, 0)))
    crown = Matrix.Translation(top) @ Matrix.Rotation(tilt[0], 4, "X") @ Matrix.Rotation(tilt[1], 4, "Z")
    deep = radius * 0.42
    for i in range(8):
        if i == 5:
            continue
        a, b = math.tau * i / 8, math.tau * (i + 1) / 8
        loose = 0.07 if i == 2 else 0.0

        def place(angle, share, hang=0.0):
            return Vector((math.cos(angle) * radius * share, -deep * share**1.5 - hang, math.sin(angle) * radius * share))

        middle = (a + b) / 2
        rows = [[place(a, 0.04), place(b, 0.04)], [place(a, 0.55), place(middle, 0.53, 0.03), place(b, 0.55)], [place(a, 1.0), place(middle, 0.95, 0.05 + loose), place(b, 1.0, loose)]]
        hem = [point - Vector((0, 0.09, 0)) for point in rows[2]]
        for way in (1, -1):
            down = Vector((0, 0.006 * (way < 0), 0))
            panel = bmesh.new()
            made = [[panel.verts.new(point - down) for point in row] for row in (*rows, hem)]
            faces = [(made[0][0], made[1][1], made[1][0]), (made[0][0], made[0][1], made[1][1]), (made[0][1], made[1][2], made[1][1])]
            for here, there in zip(made[1:], made[2:]):
                faces += [(here[j], here[j + 1], there[j + 1], there[j]) for j in (0, 1)]
            for corners in faces:
                panel.faces.new(corners[::way])
            panel.transform(crown)
            piece.add(panel, patch if patch and i == 1 else colors[i % 2], vary=0.05, surface="canvas")


def add_upturned_boat(piece, at, turn, long, beam, deep, colors):
    """A rowing boat, keel up along x, pointed in the east. Its planks lie over each other like the boatbuilder left them."""
    nest = Nest(piece, at, turn)
    stations, arc = 7, 8

    def skin(i, j, out=0.0):
        t = i / stations * 2 - 1
        full = (1 - max(0, t) ** 2.4) * (1 - 0.3 * max(0, -t) ** 3)
        a = math.pi * j / arc
        return Vector((t * long / 2, math.sin(a) ** 0.8 * (deep * (0.45 + 0.55 * full) + out), math.cos(a) * (beam / 2 * max(full, 0.04) + out)))

    for j in range(arc):
        # The lower edge of each stands out over the next one down.
        low, high = (j, j + 1) if j < arc / 2 else (j + 1, j)
        strake = bmesh.new()
        for i in range(stations):
            edges = [skin(i, low, 0.022), skin(i + 1, low, 0.022), skin(i + 1, high), skin(i, high)]
            lip = [skin(i, low), skin(i + 1, low), edges[1], edges[0]]
            for corners in (edges, lip) if low not in (0, arc) else (edges,):
                face = strake.faces.new([strake.verts.new(corner) for corner in corners])
                face.normal_update()
                outside = face.calc_center_median() * Vector((0.2, 1, 1)) if corners is edges else Vector((0, -1, 0))
                if face.normal.dot(outside) < 0:
                    face.normal_flip()
        bmesh.ops.remove_doubles(strake, verts=strake.verts, dist=1e-4)
        nest.add(strake, colors[min(j, arc - 1 - j) % len(colors)], vary=0.07, surface="wood")
    # The transom, and the keel, which has seen many beaches.
    stern = [skin(0, j) for j in range(arc + 1)]
    end = bmesh.new()
    end.faces.new([end.verts.new(point) for point in stern])
    end.normal_update()
    for face in end.faces:
        if face.normal.x > 0:
            face.normal_flip()
    nest.add(end, OAK[0], surface="wood")
    keel = [skin(i, arc // 2) + Vector((0, 0.045, 0)) for i in range(stations + 1)]
    nest.add(line([*keel, keel[-1] + Vector((0.03, -deep * 0.5, 0))], 0.038, 3), OAK[1], surface="wood")
    # Ropes over her, as the wind has tried before.
    for t in (2, 5):
        rope = [skin(t, j, 0.035) + Vector((0, 0.05 if j == arc // 2 else 0, 0)) for j in range(arc + 1)]
        nest.add(line(rope, 0.014, 3), ROPE)
    return nest


def add_trailer(piece, points, size=0.12, blossom=None, every=0.17, stem=0.012):
    """Something that climbs, or has begun to hang: a stem through these points, with leaves all along."""
    rng = piece.random
    points = [Vector(point) for point in points]
    piece.add(line(points, stem, 3), (0.42, 0.44, 0.26))
    side = 1
    for a, b in zip(points, points[1:]):
        count = max(1, round((b - a).length / every))
        for i in range(count):
            at = a.lerp(b, (i + 0.5) / count)
            side = -side
            blade = leaf_blade(size * rng.uniform(0.8, 1.35), size * rng.uniform(0.6, 0.85), rng.uniform(0.1, 0.5))
            piece.add(blade, rng.choice(GREENS), at=at + Vector((0, 0.01, 0)), turn=(side * rng.uniform(0.5, 1.5), rng.uniform(-0.2, 0.7), 0), vary=0.14)
            if blossom and i % 2 == 0:
                piece.add(pin(size * 0.12, size * 0.35, 5, size * 0.42), blossom, at=at + Vector((0, size * 0.35, size * 0.2)), turn=(rng.uniform(0, 6), 0.6, 0), vary=0.1)


def add_sunflower(piece, at, tall, turn=0.0, size=0.17, sway=None):
    """It has turned to the moon, for want of anything better."""
    rng = piece.random
    foot = Vector(at)
    head = foot + Vector((math.sin(turn) * 0.16, tall, math.cos(turn) * 0.16))
    bend = foot + Vector((-0.03, tall * 0.7, -0.03))
    piece.add(line([foot, bend, head - Vector((0, 0.02, 0.03))], 0.02, 4), (0.42, 0.52, 0.26), sway=sway)
    for share, yaw in ((0.3, 0.8), (0.48, 3.4), (0.68, 1.9)):
        piece.add(leaf_blade(0.24, 0.17, 0.35), rng.choice(GREENS), at=foot.lerp(bend, share), turn=(turn + yaw, 0.1, 0), vary=0.12, sway=sway)
    face = Nest(piece, head, (turn, -0.7, 0))
    face.add(pin(size * 0.5, 0.05, 9), (0.38, 0.25, 0.16), at=(0, 0, 0.01), turn=(0, math.pi / 2, 0), sway=sway)
    for i in range(10):
        a = math.tau * i / 10 + piece.jitter(0.1)
        for way in (1, -1):
            petal = bmesh.new()
            corners = [(-0.034, size * 0.4, 0.0), (0.034, size * 0.4, 0.0), (0.03, size * 0.8, 0.03), (0, size * 1.12, 0.015), (-0.03, size * 0.8, 0.03)]
            petal.faces.new([petal.verts.new(Vector(corner) + Vector((0, 0, 0.002 * way))) for corner in corners[::way]])
            bmesh.ops.triangulate(petal, faces=petal.faces)
            petal.transform(Matrix.Rotation(a, 4, "Z"))
            face.add(petal, 0xF2BE3C, vary=0.1, sway=sway)


def add_tub(piece, at, turn, blossoms, long=1.25):
    """A bath, with lions' feet that nobody has seen since it was filled with earth."""
    nest = Nest(piece, at, turn)
    shell = loft([(long * (t - 0.5), y, tall, wide) for t, y, tall, wide in ((0, 0.34, 0.1, 0.12), (0.06, 0.28, 0.2, 0.23), (0.5, 0.26, 0.24, 0.29), (0.94, 0.28, 0.2, 0.23), (1, 0.34, 0.1, 0.12))], 12, 3, 9)
    nest.add(shell, ENAMEL, surface="metal", smooth=True, info={"strength": 0.5})
    rim, earth = [], bmesh.new()
    for i in range(14):
        a = math.tau * i / 14
        rim.append(Vector((math.cos(a) * long * 0.5, 0.33 + 0.03 * math.cos(a), math.sin(a) * 0.29)))
    nest.add(line([*rim, rim[0]], 0.035, 5), ENAMEL, surface="metal", smooth=True, info={"strength": 0.5})
    earth.faces.new([earth.verts.new(point - Vector((0, 0.03, 0))) for point in rim[::-1]])
    nest.add(earth, EARTH, surface="canvas")
    for x in (-0.36, 0.36):
        nest.add(block(0.09, 0.1, 0.5), OAK[1], at=(x * long, 0.03, 0), surface="wood")
    for i, blossom in enumerate(blossoms):
        x = ((i + 0.5) / len(blossoms) - 0.5) * long * 0.82
        add_bush(piece, nest.spot((x, 0.32, 0.05 * (-1) ** i)), 0.24, blossom, 9, 4)
    # Its tap, which is for birds now.
    nest.add(line([(-long / 2 - 0.02, 0.3, 0), (-long / 2 - 0.02, 0.52, 0), (-long / 2 + 0.1, 0.55, 0), (-long / 2 + 0.12, 0.47, 0)], 0.02, 5), (0.74, 0.58, 0.32), surface="metal", info={"strength": 0.4})


def add_crate_of_plants(piece, at, turn, size, color, blossoms, tilt=0.0):
    """Four boards that don't meet at the corners any more, and what grows out over them."""
    wide, tall, deep = size
    nest = Nest(piece, at, (turn, 0, tilt))
    rng = piece.random
    for side in (-1, 1):
        for y in (0.27, 0.77):
            nest.add(block(wide + rng.uniform(0.02, 0.09), tall * 0.44, 0.03), color, at=(piece.jitter(0.02), tall * y, side * deep / 2), turn=(0, 0, piece.jitter(0.04)), vary=0.1, surface="wood")
            nest.add(block(0.03, tall * 0.42, deep - 0.03), color, at=(side * (wide / 2 - 0.02), tall * y, 0), vary=0.1, surface="wood")
    nest.add(block(wide - 0.06, 0.02, deep - 0.04), EARTH, at=(0, tall * 0.8, 0), surface="canvas")
    for i, blossom in enumerate(blossoms):
        x = ((i + 0.5) / len(blossoms) - 0.5) * wide * 0.85
        add_bush(piece, nest.spot((x, tall * 0.8, piece.jitter(0.04))), min(0.26, deep * 0.6), blossom, 9, 4)


def add_ladder(piece, foot, top, wide=0.36, rungs=8, missing=5):
    foot, top = Vector(foot), Vector(top)
    along = top - foot
    side = Vector((along.z, 0, -along.x)) if abs(along.x) > abs(along.z) else Vector((1, 0, 0))
    side = side.normalized() * wide / 2
    for way in (-1, 1):
        piece.add(crooked(piece, foot + side * way, top + side * way * 0.88, 0.028, 0.015, 4), OAK[0], surface="wood")
    for i in range(rungs):
        if i != missing:
            at = foot.lerp(top, (i + 0.6) / rungs)
            lift = Vector((0, piece.jitter(0.02), 0))
            piece.add(line([at - side - lift, at + side + lift], 0.018, 4), OAK[2])


def add_washing(piece, start, end, clothes, deep=0.16):
    """A line with clothes, each `(share, kind, color)`, that swing together."""
    points = sag(start, end, deep, 9)
    start, end = Vector(start), Vector(end)
    swing = Sway((start + end) / 2 + Vector((0, 0.1, 0)), CLOTH_SWAY * 0.5, 0.7, along_x=True)
    piece.add(line(points, 0.009, 3), ROPE, sway=swing)
    yaw = -math.atan2(end.z - start.z, end.x - start.x)
    outlines = {
        "shirt": [(-0.13, 0), (0.13, 0), (0.3, -0.16), (0.23, -0.25), (0.15, -0.19), (0.16, -0.52), (-0.16, -0.52), (-0.15, -0.19), (-0.23, -0.25), (-0.3, -0.16)],
        "trousers": [(-0.15, 0), (0.15, 0), (0.18, -0.62), (0.05, -0.62), (0.0, -0.2), (-0.05, -0.62), (-0.18, -0.6)],
        "sock": [(-0.05, 0), (0.05, 0), (0.05, -0.17), (0.13, -0.24), (0.1, -0.29), (-0.05, -0.24)],
        "towel": [(-0.17, 0), (0.17, 0), (0.16, -0.46), (-0.17, -0.42)],
    }
    for share, kind, color in clothes:
        at = start.lerp(end, share) - Vector((0, deep * 4 * share * (1 - share), 0))
        for way in (1, -1):
            shape = bmesh.new()
            corners = [(x, y, 0.004 * way - 0.12 * y * y) for x, y in outlines[kind]]
            shape.faces.new([shape.verts.new(corner) for corner in corners])
            shape.normal_update()
            for face in shape.faces:
                if face.normal.z * way < 0:
                    face.normal_flip()
            bmesh.ops.triangulate(shape, faces=shape.faces)
            piece.add(shape, color, at=at, turn=(yaw + piece.random.uniform(-0.1, 0.1) * (way > 0), 0, 0), vary=0.02, sway=swing, surface="canvas")
            # The stripes of whoever has been to sea.
            for i in range(3 if kind == "shirt" else 0):
                band = bmesh.new()
                y = -0.24 - i * 0.09
                edge = [(-0.148, y), (0.148, y), (0.15, y - 0.04), (-0.15, y - 0.04)]
                band.faces.new([band.verts.new((x, h, 0.004 * way + 0.004 * way - 0.12 * h * h)) for x, h in edge[::-way]])
                piece.add(band, (0.28, 0.38, 0.56), at=at, turn=(yaw, 0, 0), vary=0.02, sway=swing, info={"lies": True}, surface="canvas")


def add_sail(piece, corners, colors, sink=0.18, stripes=6, patch=None, ropes=()):
    """A cloth between four corners, `(north-west, north-east, south-east, south-west)`, that hangs in the middle, sewn of stripes."""
    nw, ne, se, sw = (Vector(corner) for corner in corners)

    def cloth(u, v):
        flat = nw.lerp(ne, u).lerp(sw.lerp(se, u), v)
        return flat - Vector((0, sink * 16 * u * (1 - u) * v * (1 - v) * 0.75 + sink * 0.35 * 4 * (u * (1 - u) + v * (1 - v)) / 2, 0))

    for i in range(stripes):
        color = patch if patch and i == stripes // 2 else colors[i % len(colors)]
        piece.add(sheet(cloth, stripes, 6, 0.012, i, i + 1, rim=False), color, vary=0.04, surface="canvas", smooth=True)
    for at, corner in zip(ropes, (nw, ne, se, sw)):
        if at:
            piece.add(line([corner, at], 0.01, 3), ROPE)
            piece.add(ring(0.03, 0.01, 6, 3), IRON, at=corner)
    return cloth


def add_ship_wheel(piece, at, turn, radius=0.3):
    """It turns nothing, but somebody oils it."""
    wood = {"surface": "wood"}
    foot = Nest(piece, at, (turn, 0, 0))
    foot.add(warped(0.34, 0.05, 0.4, piece.random, 0.02), OAK[1], at=(0, 0.025, 0), **wood)
    foot.add(block(0.16, 0.5, 0.18), OAK[2], at=(0, 0.28, 0), **wood)
    wheel = Nest(piece, foot.spot((0, 0.58, 0.14)), (turn, math.pi / 2 - 0.4, 0.2))
    wheel.add(ring(radius * 0.8, 0.03, 12, 5), (0.62, 0.40, 0.24), **wood)
    wheel.add(pin(0.07, 0.09, 8), (0.76, 0.60, 0.34), surface="metal", info={"strength": 0.4})
    for i in range(4):
        a = math.pi * i / 4
        tip = Vector((math.cos(a), 0, math.sin(a))) * radius * 1.12
        wheel.add(line([-tip, tip], 0.018, 4), (0.62, 0.40, 0.24), at=(0, 0.002 * i, 0))
