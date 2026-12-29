"""What the buildings of Slackwater Row share besides `wornShapes.py`: flat boards, how walls and roofs age, and leaving out
what nobody ever sees. Its name doesn't begin with that of a kit, as it has no pieces of its own.

A wall or a floor is a few large, flat faces, and what is on it is in its surface. Triangles are for outlines, for roofs, for
what is crooked and for what casts a shadow.
"""

import math

import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import slackwaterKit as kit
from slackwaterKit import CLOTH_SWAY, TO_BLENDER, Piece, Sway, mix, ramp, value_noise
from slackwaterTrades import loft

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
    draws one stays: a face behind which there is open space before the next thing. Call it last, as it also leaves the mesh
    ready for the export."""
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
    split_bent_edges(bm)


def split_bent_edges(bm):
    """Where only one side of a wall was cut, its neighbours have corners in the middle of an edge. Left to the export, some of
    their triangles would have no area, and so no normal, which shows as a flash."""
    bm.normal_update()

    def is_straight(loop):
        before, after = loop.vert.co - loop.link_loop_prev.vert.co, loop.link_loop_next.vert.co - loop.vert.co
        return before.angle(after, 0) < 1e-3

    bent = [face for face in bm.faces if len(face.verts) > 3 and any(is_straight(loop) for loop in face.loops)]
    bmesh.ops.triangulate(bm, faces=bent, quad_method="BEAUTY", ngon_method="BEAUTY")


# As much as metal shows of its surface at most. More of it covers what is large in blotches, like camouflage.
QUIET = 0.2


def get_strength(piece, part, usual=1.0):
    """How strongly a part shows its surface: what its `info` says, or else as `usual`. Metal is one quiet colour, and its rust is
    painted where there is a reason for it, such as along seams and where water runs."""
    strength = piece.infos[part].get("strength", usual)
    return min(strength, QUIET) if piece.surfaces[part] == "metal" else strength


def start_building(name, paint, weathering=None, ground=0.0):
    piece = Piece(name, ground=ground)
    piece.paint = paint
    piece.occlusion = 0.6
    piece.face_variation = 0.012
    if weathering:
        piece.weathering = weathering
    return piece


# What makes an old roof: nothing on it is flat, and nothing ends where the next thing does.


def warped(width, thick, length, rng, lift=0.03, sag=0.0, uneven=0.0, columns=2, rows=3):
    """A board or a sheet that lies flat, its length along z, but no longer quite: its corners have come up by at most `lift`, its
    middle has sunk by `sag`, and its ends are out of square by `uneven`."""
    shape = kit.box(width, thick, length, 0.008 if thick > 0.03 else 0)
    everywhere = lambda _face: True
    kit.cut(shape, 0, [width * (i / columns - 0.5) for i in range(1, columns)], everywhere)
    kit.cut(shape, 2, [length * (i / rows - 0.5) for i in range(1, rows)], everywhere)
    corners = {(a, b): rng.uniform(0, lift) for a in (-1, 1) for b in (-1, 1)}
    skew = {-1: rng.uniform(-uneven, uneven), 1: rng.uniform(-uneven, uneven)}
    for vert in shape.verts:
        u, v = vert.co.x / width * 2, vert.co.z / length * 2
        vert.co.y += sum(up * ((1 + a * u) * (1 + b * v) / 4) ** 2 for (a, b), up in corners.items()) - sag * (1 - v * v)
        vert.co.z += skew[1 if v > 0 else -1] * u * abs(v)
    return shape


def leaf_blade(length, width, droop):
    """A leaf along +z from the origin, folded along its middle. Both sides, eight triangles."""
    bm = bmesh.new()
    spine = [(0, 0), (length * 0.5, length * 0.16), (length, length * (0.12 - droop))]
    for way in (1, -1):
        (a, low), (b, high), (c, end) = spine
        root, middle, tip = (bm.verts.new((0, y - 0.002 * (way < 0), z)) for z, y in ((a, low), (b, high), (c, end)))
        for side in (-1, 1):
            edge = bm.verts.new((side * width / 2, high + width * 0.16 - 0.002 * (way < 0), b * 0.92))
            for corners in ((root, middle, edge), (middle, tip, edge)):
                face = bm.faces.new(corners)
                face.normal_update()
                if face.normal.y * way < 0:
                    face.normal_flip()
    return bm


GREENS = ((0.38, 0.56, 0.28), (0.46, 0.61, 0.30), (0.32, 0.50, 0.29))


def add_bush(piece, at, size, blossom=None, leaves=9, flowers=3, colors=GREENS, sway=None):
    """Leaves in all directions out of one place, and flowers above them, where the camera sees them."""
    rng = piece.random
    x, y, z = at
    for i in range(leaves):
        turn = (i * 2.4 + rng.uniform(-0.3, 0.3), rng.uniform(-0.75, 0.15), 0)
        blade = leaf_blade(size * rng.uniform(0.85, 1.35), size * rng.uniform(0.5, 0.7), rng.uniform(0.2, 0.6))
        piece.add(blade, rng.choice(colors), at=(x, y + size * rng.uniform(0.0, 0.5), z), turn=turn, vary=0.12, sway=sway)
    for i in range(flowers if blossom else 0):
        a = 0.6 + math.tau * i / flowers + rng.uniform(-0.4, 0.4)
        spot = (x + math.cos(a) * size * 0.55, y + size * rng.uniform(0.65, 1.0), z + math.sin(a) * size * 0.55)
        piece.add(pin(size * 0.09, size * 0.24, 5, size * 0.35), blossom, at=spot, turn=(rng.uniform(0, 6), rng.uniform(0.2, 0.8), 0), vary=0.1, sway=sway)


MOSS = ((0.36, 0.45, 0.21), (0.42, 0.50, 0.25), (0.30, 0.40, 0.21))


def add_moss(piece, at, radius):
    """A cushion of it, where water stays."""
    rng = piece.random
    shape = pin(radius, radius * 0.6, 6, radius * 0.45)
    for vert in shape.verts:
        vert.co.x *= rng.uniform(0.7, 1.3)
        vert.co.z *= rng.uniform(0.7, 1.3)
    piece.add(shape, rng.choice(MOSS), at=at, turn=(rng.uniform(0, 6), piece.jitter(0.15), piece.jitter(0.15)), vary=0.15, info={"lies": True}, surface="canvas", smooth=True)


def gutter(points, radius=0.06, sides=5):
    """Half a pipe through these points, open above."""
    bm = bmesh.new()
    points = [Vector(p) for p in points]
    rows = []
    for i, point in enumerate(points):
        along = points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]
        across = Vector((-along.z, 0, along.x)).normalized()
        angles = [math.pi * j / sides for j in range(sides + 1)]
        rows.append([[bm.verts.new(point + across * math.cos(a) * r - Vector((0, math.sin(a) * r, 0))) for a in angles] for r in (radius, radius * 0.8)])
    for here, there in zip(rows, rows[1:]):
        for skin, way in ((0, 1), (1, -1)):
            for j in range(sides):
                corners = (here[skin][j], here[skin][j + 1], there[skin][j + 1], there[skin][j])
                bm.faces.new(corners[::way])
        for j in (0, sides):
            corners = (here[0][j], there[0][j], there[1][j], here[1][j])
            face = bm.faces.new(corners)
            face.normal_update()
            if face.normal.y < 0:
                face.normal_flip()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def settle(piece, lean=(0, 0), sink=(0, 0)):
    """Lets a finished building give way with the deck below it: `lean` is how far it goes east and south per metre of height, and
    `sink` how much taller it is per metre east and south, so that its eaves slope. All that is on its walls goes with them."""

    def move(at):
        return Vector((at.x + lean[0] * at.y, at.y * (1 + sink[0] * at.x + sink[1] * at.z), at.z + lean[1] * at.y))

    back = TO_BLENDER.inverted()
    for vert in piece.bm.verts:
        vert.co = TO_BLENDER @ move(back @ vert.co)
    for sway in {id(sway): sway for sway in piece.sways if sway}.values():
        sway.pivot = move(sway.pivot)
    for name, at in piece.markers.items():
        piece.markers[name] = move(Vector(at))


def move_since(piece, count, matrix):
    """Moves everything added since the piece had `count` corners, in the game's axes, for what is built upright and then leans."""
    move = TO_BLENDER @ matrix @ TO_BLENDER.inverted()
    piece.bm.verts.ensure_lookup_table()
    for vert in piece.bm.verts[count:]:
        vert.co = move @ vert.co


def bend_since(piece, count, low, high, by):
    """Bends everything added since the piece had `count` corners, between two heights, by at most the vector `by` in the middle,
    as masts do that have carried too much."""
    back = TO_BLENDER.inverted()
    piece.bm.verts.ensure_lookup_table()
    for vert in piece.bm.verts[count:]:
        at = back @ vert.co
        share = min(1.0, max(0.0, (at.y - low) / (high - low)))
        vert.co = TO_BLENDER @ (at + Vector(by) * math.sin(math.pi * share))


SACKING = ((0.72, 0.62, 0.44), (0.66, 0.57, 0.41), (0.76, 0.67, 0.50))


def add_sandbags(piece, at, spots, turn=0.0):
    """Each of `spots` is one, by how far east, up and south it lies, and its turn. They sag into whatever is below."""
    place = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Y")
    for x, y, z, yaw in spots:
        bag = loft([(-0.21, 0.02, 0.03, 0.07), (-0.15, 0, 0.075, 0.12), (0.13, 0, 0.08, 0.125), (0.19, 0.01, 0.04, 0.08), (0.25, 0.05, 0.035, 0.05)], 7)
        for vert in bag.verts:
            vert.co.y = max(vert.co.y, -0.05) - 0.12 * vert.co.x**2
        bag.transform(place @ Matrix.Translation((x, y + 0.05, z)) @ Matrix.Rotation(yaw, 4, "Y"))
        piece.add(bag, piece.random.choice(SACKING), vary=0.08, surface="canvas", smooth=True)


def add_ribbons(piece, spots, colors, long=0.34):
    """Tied on by those who stay, one for each who goes: every spot is where a knot is, and the way that it hangs out."""
    rng = piece.random
    for i, (at, out) in enumerate(spots):
        knot, out = Vector(at), Vector(out).normalized()
        across = Vector((out.z, 0, -out.x))
        tall = long * rng.uniform(0.7, 1.35)
        sway = Sway(knot, CLOTH_SWAY, rng.uniform(0.8, 1.2))
        rows = [knot + out * o - Vector((0, tall * d, 0)) + across * a for o, d, a in ((0.02, 0, 0), (0.08, 0.35, 0.02), (0.07, 0.7, -0.02), (0.12, 1.0, 0.02))]
        wide = [0.012, 0.03, 0.032, 0.028]
        for way in (1, -1):
            strip = bmesh.new()
            made = [[strip.verts.new(row + across * s * w + out * 0.003 * way) for s in (-1, 1)] for row, w in zip(rows, wide)]
            for here, there in zip(made, made[1:]):
                strip.faces.new((here[0], here[1], there[1], there[0])[::way])
            piece.add(strip, colors[i % len(colors)], vary=0.05, sway=sway, surface="canvas")
