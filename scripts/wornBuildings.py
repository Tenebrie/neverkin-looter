"""What the buildings of Slackwater Row share besides `wornShapes.py`: flat boards, how walls and roofs age, and leaving out
what nobody ever sees. Its name doesn't begin with that of a kit, as it has no pieces of its own.

A wall, a roof or a floor is a few large, flat faces, and what is on it is in its surface. Triangles are for outlines, for
what is crooked and for what casts a shadow.
"""

import math

import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import slackwaterKit as kit
from slackwaterKit import TO_BLENDER, Piece, mix, ramp, value_noise

RUST = (0.46, 0.27, 0.17)
GRIME = (0.20, 0.18, 0.15)
BLEACHED = (0.74, 0.70, 0.62)
WEED = (0.24, 0.33, 0.20)
OAK = ((0.56, 0.45, 0.33), (0.50, 0.40, 0.30), (0.60, 0.49, 0.37), (0.46, 0.38, 0.30))


def block(width, height, depth):
    """A box with sharp edges. Only few edges are worth more: those of what is large, close and in the light."""
    return kit.box(width, height, depth, 0)


def pin(radius, height, sides=6, top=None):
    """An upright cylinder with sharp edges."""
    return kit.cylinder(radius, radius if top is None else top, height, sides, 0)


def quad(corners):
    """One flat face, from its corners counterclockwise as seen from its front."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(corner) for corner in corners])
    bm.normal_update()
    return bm


# How a building stands: its front is flat, towards +z. These lay the same thing down as a floor or a roof, whose north is up.
FLOOR = Matrix.Rotation(-math.pi / 2, 4, "X")


def add_flat_boards(piece, at, width, height, colors, wide=(0.2, 0.3), gap=0.014, uneven=0.0, lying=False, upright=True, place=None, **look):
    """Boards side by side, two triangles each, around the middle of an area that faces the south, or up if it is `lying`. With
    `upright`, they run along its height. `place` puts them somewhere at an angle. `uneven` is how far their ends are from being in line. Whatever is behind them shows in
    the gaps, so put something dark there."""
    rng = piece.random
    across, along = (width, height) if upright else (height, width)
    count = max(1, round(across / ((wide[0] + wide[1]) / 2)))
    shares = [rng.uniform(*wide) for _ in range(count)]
    scale = across / sum(shares)
    start = -across / 2
    for i, share in enumerate(shares):
        left, right = start + gap / 2, start + share * scale - gap / 2
        start += share * scale
        low, high = (-along / 2 - rng.uniform(0, uneven), along / 2 + rng.uniform(-uneven, uneven))
        skew = rng.uniform(-uneven, uneven) * 0.3
        corners = [(left, low), (right, low + skew), (right, high), (left, high + skew)]
        if not upright:
            # Turned by a quarter, with the same side in front.
            corners = [(-y, x) for x, y in corners]
        shape = quad([(x, y, 0) for x, y in corners])
        kit.cover(shape, piece.starts)
        if lying:
            shape.transform(FLOOR)
        if place:
            shape.transform(place)
        piece.add(shape, colors[i % len(colors)] if len(colors) < 3 else rng.choice(colors), at=at, **{"surface": "wood", "vary": 0.09, **look})


# How things age. Large and soft, in the colours of corners.


def age_paint(color, at, top, bleached=0.3, seed=0.0):
    """Old paint: the sun takes it from above, and in patches everywhere."""
    faded = bleached * (0.55 * ramp(-0.15, 0.4, value_noise(at, 0.9, 18 + seed)) + 0.45 * ramp(top - 1.1, top, at.y))
    value = 1 + 0.09 * value_noise(at, 1.2, 5 + seed)
    return tuple(min(1, c * value) for c in mix(color, BLEACHED, faded))


def add_foot(color, at, high=0.5, most=0.5, foot=0.0):
    """Grime that creeps up a wall from the deck."""
    return mix(color, GRIME, most * ramp(high, 0.0, at.y - foot + 0.14 * value_noise(at, 2.2, 5)))


def add_runs(color, at, runs, stain=RUST, most=0.7):
    """What water has washed down a wall: rust below each (x, y, long, wide), or anything else that is a `stain`."""
    worst = 0.0
    for x, y, long, wide in runs:
        down = (y - at.y) / long
        if -0.02 <= down <= 1:
            worst = max(worst, (1 - max(0, down)) * ramp(wide * (0.7 + 0.6 * down), wide * 0.2, abs(at.x - x)))
    return mix(color, stain, most * worst)


# What nobody sees.


def directions(azimuths, heights):
    """Unit vectors towards the south, in Blender's axes, turned by degrees to the east and up."""
    made = []
    for azimuth in azimuths:
        for height in heights:
            a, h = math.radians(azimuth), math.radians(height)
            made.append(TO_BLENDER.to_3x3() @ Vector((math.sin(a) * math.cos(h), math.sin(h), math.cos(a) * math.cos(h))))
    return made


# From where the game looks at a building, and the page where players choose who they are, which looks from low down.
EYES = directions((-60, -30, 0, 30, 60), (4, 22, 40, 57, 75))
# From where the moon shines on some building of the town, see `MOON` in src/client/render/three/places.ts.
MOONS = directions((-25, 15, 50), (45,)) + directions((0,), (85,))

# In square metres. What is smaller draws no shadow that anybody would miss.
LEAST_SHADOW = 0.008


def list_spots(face):
    """Points spread over a face, closer together than half a metre, and all along its edges, where most of it may be covered."""
    middle = face.calc_center_median()
    corners = [vert.co for vert in face.verts]
    spots = [middle]
    for corner in corners:
        far = max(1e-6, (corner - middle).length)
        spots.extend(corner.lerp(middle, share) for share in (min(0.06, 0.012 / far), 0.06))
    for corner, other in zip(corners, corners[1:] + corners[:1]):
        count = min(12, int((other - corner).length / 0.4) + 1)
        for i in range(1, count + 1):
            edge = corner.lerp(other, (i - 0.5) / count)
            rings = max(2, min(6, int((edge - middle).length / 0.4)))
            far = max(1e-6, (edge - middle).length)
            spots.append(edge.lerp(middle, min(0.06, 0.012 / far)))
            spots.extend(edge.lerp(middle, 0.06 + 0.94 * ring / rings) for ring in range(rings))
    return spots


def drop_unseen(piece, turns=(0,)):
    """Leaves out every face that no camera sees, however it stands: `turns` are the degrees by which places turn it, as in
    `town.ts`.

    The shadows of the game are those of the faces that are turned away from the moon, such as undersides and backs, so whatever
    draws one stays: a face behind which there is open space before the next thing. Call it last."""
    bm = piece.bm
    bm.normal_update()
    bm.verts.index_update()
    still = [face for face in bm.faces if not piece.sways[face[piece.layer]]]
    normals = [face.normal.copy() for face in still]
    tree = BVHTree.FromPolygons([vert.co for vert in bm.verts], [[vert.index for vert in face.verts] for face in still])
    # A model that is turned one way sees everything turned the other way.
    around = [Matrix.Rotation(math.radians(-turn), 3, "Z") for turn in turns]
    eyes = [turn @ eye for turn in around for eye in EYES]
    moons = [turn @ moon for turn in around for moon in MOONS]
    small = 0.003

    def is_seen(face, spots):
        looks = [eye for eye in eyes if face.normal.dot(eye) > 0.02]
        return any(tree.ray_cast(spot + face.normal * small, eye)[0] is None for eye in looks for spot in spots)

    def draws_shadow(face, spots):
        for moon in moons:
            if face.normal.dot(moon) >= -0.02:
                continue
            for spot in spots:
                start = spot + face.normal * small
                place, _, index, distance = tree.ray_cast(start, -moon)
                if piece.ground is not None:
                    down = (start.z - piece.ground) / moon.z
                    if down < (distance if distance is not None else math.inf):
                        place, index, distance = start, None, down
                if place is None:
                    return True
                # Into the back of something else, which draws the same shadow.
                if index is not None and normals[index].dot(moon) < 0:
                    continue
                if distance > 0.03:
                    return True
        return False

    unseen = []
    for face in bm.faces:
        spots = list_spots(face)
        if not is_seen(face, spots) and (face.calc_area() < LEAST_SHADOW or not draws_shadow(face, spots)):
            unseen.append(face)
    bmesh.ops.delete(bm, geom=unseen, context="FACES")
    print(f"{piece.name}: {len(unseen)} faces that nobody sees are left out")


def start_building(name, paint, weathering=None, ground=0.0):
    piece = Piece(name, ground=ground)
    piece.paint = paint
    piece.occlusion = 0.6
    piece.face_variation = 0.012
    if weathering:
        piece.weathering = weathering
    return piece
