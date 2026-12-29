"""The walls and pillars of the Long Waltz, a sunken ocean liner, see docs/longWaltz.md. Built with the shapes of
`slackwaterKit.py`, by `npm run models:liner`.

A wall's front is at z = 0 and faces +z, and it reaches back to z = -0.5, as the harbour's do. All of them have the same
panelling below, brass rail at hip height and cornice, so that any two fit together. Where nobody can see it, a face is
left out. Nothing here shines but the sea behind glass.
"""

import math

import bmesh
from mathutils import Vector

from harbourWalls import BACK, boss, extrusion, frond, panel, polygon
from slackwaterConduit import Nest
from slackwaterInnsmouth import lathe
from slackwaterKit import Piece, box, cylinder, line, mix, ramp, value_noise
from wetfieldWalls import split

COPING, OVERHANG, TOP, TOP_BACK = 2.12, 0.115, 2.3, 2.26
# The panelling: the top of the skirting, of the panels below the rail, and of the rail.
SKIRTING, WAINSCOT, RAIL = 0.13, 0.7, 0.8

WOOD = ((0.375, 0.285, 0.30), (0.425, 0.32, 0.325), (0.325, 0.245, 0.27), (0.40, 0.30, 0.30))
DARK_WOOD = ((0.29, 0.215, 0.24), (0.325, 0.24, 0.26), (0.255, 0.19, 0.215))
PILASTER = ((0.48, 0.375, 0.35), (0.435, 0.335, 0.325), (0.52, 0.41, 0.375))
BRASS = ((0.57, 0.46, 0.30), (0.67, 0.55, 0.36), (0.47, 0.38, 0.265), (0.61, 0.50, 0.32))
BURGUNDY = ((0.37, 0.155, 0.20), (0.42, 0.18, 0.225), (0.31, 0.125, 0.175), (0.395, 0.16, 0.19))
VOID = (0.02, 0.025, 0.03)
VERDIGRIS = (0.30, 0.44, 0.37)
ALGAE = (0.20, 0.31, 0.22)
# The sea behind glass, from its darkest shard to its brightest.
SEA = ((0.05, 0.27, 0.30), (0.08, 0.40, 0.42), (0.13, 0.55, 0.54), (0.25, 0.74, 0.68))
FISH = (0.03, 0.13, 0.17)
KELP = ((0.22, 0.44, 0.25), (0.40, 0.62, 0.28), (0.12, 0.29, 0.22), (0.58, 0.76, 0.34))

# How much lighter than their colours above the pieces are painted, because the rift is a dark place.
LIFT = 1.24


def paint(piece, part, at, normal, color, middle):
    """What the sea did: darker towards the floor, and brass that turns green where it is wet."""
    info = piece.infos[part]
    if info.get("clean"):
        return color
    if info.get("kelp"):
        # Dark at the root, and bright where it reaches the light.
        return tuple(c * (0.7 + 0.5 * ramp(0.0, info["kelp"], at.y)) for c in color)
    if info.get("top") and normal.y > 0.9:
        color = tuple(c * (0.7 + 0.3 * ramp(BACK, -0.1, at.z)) for c in color)
    if info.get("brass"):
        color = mix(color, VERDIGRIS, 0.6 * ramp(0.12, 0.5, value_noise(at, 1.9, 5) + info["brass"] * ramp(0.9, 0, at.y)))
    else:
        color = mix(color, ALGAE, 0.3 * ramp(0.5, 0.0, at.y))
    value = LIFT * (1 + 0.05 * value_noise(at, 1.1, 4))
    return tuple(min(0.95, c * value) for c in color)


CLEAN = {"clean": True}
METAL = {"brass": 0.3}


def new_piece(name):
    piece = Piece(name)
    piece.paint = paint
    piece.occlusion = 0.5
    piece.face_variation = 0.03
    return piece


# Shapes.


def oval(cx, cy, rx, ry, count, start=0.0):
    """Points around an oval, counterclockwise as seen from the front."""
    return [
        (cx + rx * math.cos(a), cy + ry * math.sin(a))
        for a in (math.tau * (i + start) / count for i in range(count))
    ]


def add_holed(piece, left, bottom, right, top, hole, colors, z=0.0):
    """A slab with a round hole in it, in large shards that lead away from the hole."""
    cx, cy = sum(x for x, _ in hole) / len(hole), sum(y for _, y in hole) / len(hole)

    def reach(x, y):
        """Where a ray from the middle through a point meets the edge of the slab."""
        dx, dy = x - cx, y - cy
        far = min(
            (right - cx) / dx if dx > 1e-6 else (left - cx) / dx if dx < -1e-6 else 1e9,
            (top - cy) / dy if dy > 1e-6 else (bottom - cy) / dy if dy < -1e-6 else 1e9,
        )
        return (cx + dx * far, cy + dy * far)

    corners = [(left, bottom), (right, bottom), (right, top), (left, top)]
    angle = lambda p: math.atan2(p[1] - cy, p[0] - cx)
    for i, (a, b) in enumerate(zip(hole, [*hole[1:], hole[0]])):
        a0, a1 = angle(a), angle(b)
        if a1 < a0:
            a1 += math.tau
        between = sorted(
            ((t, c) for c in corners for t in (angle(c), angle(c) + math.tau) if a0 < t < a1), key=lambda one: one[0]
        )
        outer = [reach(*a), *(c for _, c in between), reach(*b)]
        face = [(x, y, z) for x, y in (b, a, *outer)]
        piece.add(polygon(face), colors[(i // 2) % len(colors)], vary=0.03)


def add_ring(piece, cx, cy, rx, ry, width, count=14, front=0.12, back=-0.12, colors=BRASS, info=METAL):
    """A brass ring around a window: flat in front, and slanted on both sides."""
    profile = ((0.0, back), (0.0, front - 0.05), (width * 0.3, front), (width * 0.75, front), (width, 0.02))
    loops = [[(x, y, z) for x, y in oval(cx, cy, rx + out, ry + out, count, 0.5)] for out, z in profile]
    for i in range(count):
        j = (i + 1) % count
        for k, (inner, outer) in enumerate(zip(loops, loops[1:])):
            face = polygon([inner[i], outer[i], outer[j], inner[j]])
            tone = colors[2] if k == 0 else colors[(i * 2 + k // 2) % len(colors)]
            piece.add(face, tone, vary=0.05, info=info)


def add_sea(piece, cx, cy, rx, ry, cuts, order, count=14, z=-0.12, glow=0.62):
    """What one sees through a window: the sea in large shards, brighter towards the top."""
    shapes = [oval(cx, cy, rx + 0.02, ry + 0.02, count, 0.5)]
    for x0, y0, x1, y1 in cuts:
        start, end = (cx + x0 * rx, cy + y0 * ry), (cx + x1 * rx, cy + y1 * ry)
        shapes = [part for shape in shapes for part in split(shape, start, end)]
    for i, shape in enumerate(shapes):
        color = SEA[order[i % len(order)]]
        piece.add(polygon([(x, y, z) for x, y in shape]), color, glow=glow, vary=0, info=CLEAN)


def add_fish(piece, x, y, size, z=-0.1, way=1):
    """The shadow of a fish on its way past."""
    body = [(-0.5, 0.0), (-0.1, -0.16), (0.32, -0.09), (0.5, 0.03), (0.3, 0.12), (-0.1, 0.14)]
    tail = [(-0.42, 0.0), (-0.72, 0.17), (-0.62, 0.0), (-0.72, -0.17)]
    for shape in (body, tail[::-1] if way > 0 else tail[::-1]):
        points = [(x + px * size * way, y + py * size, z) for px, py in shape]
        face = polygon(points if way > 0 else points[::-1])
        face.normal_update()
        for one in face.faces:
            if one.normal.z < 0:
                one.normal_flip()
        piece.add(face, FISH, glow=0.35, vary=0, info=CLEAN)


def add_bolts(piece, cx, cy, rx, ry, count, z=0.122, size=0.05):
    for x, y in oval(cx, cy, rx, ry, count, 0.0):
        piece.add(boss(size, size, 0.02, 0.012), BRASS[1], at=(x, y, z), turn=(0, 0, math.pi / 4), vary=0.05, info=METAL)


def add_kelp(piece, x, z, height, width, tone=0, lean=0.0, depth=0.0, glow=0.0):
    """A blade that winds up from the floor to a tip, in facets that are bright and dark in turns, and leans away by `lean` and
    `depth`. Seen from both sides."""
    rng = piece.random
    count = max(4, round(height / 0.3))
    side = rng.choice((-1, 1))
    rows = []
    for i in range(count):
        t = i / count
        wave = side * (1 if i % 2 else -1) * width * 0.42 * min(1, 0.4 + t)
        half = width / 2 * (0.75 + 0.9 * math.sin(math.pi * min(1, 0.12 + t * 0.9)))
        middle = Vector((x + wave + lean * t**1.6, height * t * (1 - 0.12 * t), z + depth * t**1.6))
        # It turns a little on its way up.
        turn = 0.5 * math.sin(i * 0.9 + x * 7)
        out = Vector((math.cos(turn) * half, 0, math.sin(turn) * half))
        rows.append((middle - out, middle + out))
    tip = Vector((x + lean * 1.12, height * 0.94, z + depth * 1.12))
    base, other = KELP[tone % len(KELP)], KELP[(tone + 2) % len(KELP)]
    info = {"kelp": height * 0.8}
    for i in range(count):
        low = rows[i]
        up = rows[i + 1] if i < count - 1 else None
        # Cut from corner to corner, the other way each time, as a strip that is folded would be.
        if up is None:
            faces = [(low[0], low[1], tip)]
        elif i % 2:
            faces = [(low[0], low[1], up[1]), (low[0], up[1], up[0])]
        else:
            faces = [(low[0], low[1], up[0]), (low[1], up[1], up[0])]
        for k, face in enumerate(faces):
            color = mix(base, other, 0.75 if (i + k) % 2 else 0.0)
            for order in (1, -1):
                piece.add(polygon(face[::order]), color, vary=0.05, info=info)
    if glow:
        piece.add(cylinder(0.035, 0.0, 0.1, 4, chamfer=0), 0xA8E070, at=tip, glow=glow)


# What all walls have.


def add_body(piece, width, joints=(), front=True):
    """The wall behind what covers it, with its cornice."""
    half = width / 2
    section = [(0, 0), (BACK, 0), (BACK, COPING), (0, COPING)]
    piece.add(extrusion(section, (-half, half), 0.06, skip=(0, 2) if front else (0, 2, 3)), DARK_WOOD[2], vary=0)
    # A cornice in two steps, with brass between them, and the top behind it.
    profile = [
        (BACK, COPING), (OVERHANG, COPING), (OVERHANG, TOP - 0.05), (OVERHANG - 0.04, TOP), (BACK, TOP_BACK),
    ][::-1]
    piece.add(extrusion(profile, (-half, *joints, half), 0.02), PILASTER[1], vary=0.03, info={"top": True})
    frieze = [(0, 1.96), (0.035, 1.98), (0.05, COPING), (0, COPING)]
    piece.add(extrusion(frieze, (-half, *joints, half), skip=(2, 3)), WOOD[1], vary=0.03)
    trim = [(0.0, 1.935), (0.045, 1.94), (0.045, 1.975), (0.0, 1.98)]
    piece.add(extrusion(trim, (-half, half), skip=(3,)), BRASS[1], vary=0, info=METAL)


def add_wainscot(piece, left, right, panels, order=0):
    """The panelling below, with its skirting and the brass rail on top of it."""
    piece.add(extrusion([(0, 0), (0.06, 0), (0.06, SKIRTING - 0.03), (0.03, SKIRTING), (0, SKIRTING)], (left, right), skip=(0, 4)), DARK_WOOD[0], vary=0.02)
    piece.add(panel(left, SKIRTING, right, WAINSCOT, 0.012), WOOD[2], vary=0)
    wide = (right - left) / panels
    for i in range(panels):
        middle = left + wide * (i + 0.5)
        high = WAINSCOT - SKIRTING - 0.12
        shape = boss(wide - 0.14, high, 0.032, 0.05)
        piece.add(shape, WOOD[(i + order) % 2], at=(middle, SKIRTING + 0.06 + high / 2, 0.012), vary=0.04)
    ledge = [(0.0, WAINSCOT), (0.05, WAINSCOT + 0.02), (0.085, WAINSCOT + 0.045), (0.085, RAIL - 0.02), (0.06, RAIL), (0, RAIL)]
    piece.add(extrusion(ledge, (left, right), skip=(5,)), BRASS[0], vary=0, info=METAL)


def add_pilaster(piece, x, half, side=0):
    """A flat column with a brass capital. At the end of a wall only half of it, which goes on in the next."""
    left, right = (x if side > 0 else x - half), (x if side < 0 else x + half)
    middle, wide = (left + right) / 2, right - left
    slope = 0.03

    def block(low, high, depth, color, grow=0.0, info=None):
        l, r = left - (grow if side <= 0 else 0), right + (grow if side >= 0 else 0)
        il, ir = l + (slope if side <= 0 else 0), r - (slope if side >= 0 else 0)
        faces = [[(il, low, depth), (ir, low, depth), (ir, high, depth), (il, high, depth)]]
        faces.append([(il, high, depth), (ir, high, depth), (r, high, 0), (l, high, 0)])
        faces.append([(l, low, 0), (r, low, 0), (ir, low, depth), (il, low, depth)])
        if side <= 0:
            faces.append([(l, low, 0), (il, low, depth), (il, high, depth), (l, high, 0)])
        if side >= 0:
            faces.append([(ir, low, depth), (r, low, 0), (r, high, 0), (ir, high, depth)])
        bm = bmesh.new()
        for face in faces:
            bm.faces.new([bm.verts.new(p) for p in face])
        piece.add(bm, color, vary=0.03, info=info)

    # None of it stands out further than the cornice, or it would show over the walls that one sees from behind.
    block(0, 0.2, 0.11, DARK_WOOD[1], 0.03)
    block(0.2, 1.2, 0.085, PILASTER[1])
    block(1.2, 1.7, 0.085, PILASTER[2])
    block(1.7, 1.79, 0.105, BRASS[2], 0.02, METAL)
    block(1.79, 1.93, 0.095, BRASS[0], 0.0, METAL)
    block(1.93, COPING, 0.11, BRASS[3], 0.03, METAL)


def add_upper(piece, left, right, cuts, order=0, low=RAIL, high=1.935):
    """The wall above the rail: one panel in a frame, cut into large shards."""
    piece.add(panel(left, low, right, high, 0.012), WOOD[2], vary=0)
    x0, x1, y0, y1 = left + 0.1, right - 0.1, low + 0.09, high - 0.09
    # A thin brass line around it.
    for a, b, c, d in ((x0, y0, x1, y0 + 0.02), (x0, y1 - 0.02, x1, y1), (x0, y0 + 0.02, x0 + 0.02, y1 - 0.02), (x1 - 0.02, y0 + 0.02, x1, y1 - 0.02)):
        piece.add(panel(a, b, c, d, 0.02), BRASS[2], vary=0.05, info=METAL)
    wide, tall = x1 - x0 - 0.12, y1 - y0 - 0.12
    shapes = [[(x0 + 0.06, y0 + 0.06), (x1 - 0.06, y0 + 0.06), (x1 - 0.06, y1 - 0.06), (x0 + 0.06, y1 - 0.06)]]
    for a, b, c, d in cuts:
        start, end = (x0 + 0.06 + a * wide, y0 + 0.06 + b * tall), (x0 + 0.06 + c * wide, y0 + 0.06 + d * tall)
        shapes = [part for shape in shapes for part in split(shape, start, end)]
    for i, shape in enumerate(shapes):
        piece.add(polygon([(x, y, 0.024) for x, y in shape]), WOOD[(i + order) % len(WOOD)], vary=0.03)


# The walls.


def build_wall_panel():
    """Dark wood in frames, a brass rail at hip height."""
    piece = new_piece("wallPanel")
    add_body(piece, 2, (0.2,))
    add_wainscot(piece, -1, 1, 2)
    add_upper(piece, -1, 1, ((0.0, 0.75, 0.62, 0.0), (0.45, 1.0, 1.0, 0.3)))
    return piece


def build_wall_pilaster():
    """The same with a column in its middle, for the rhythm of a long wall."""
    piece = new_piece("wallPilaster")
    add_body(piece, 2)
    add_wainscot(piece, -1, 1, 2, 1)
    add_upper(piece, -1, -0.12, ((0.0, 0.2, 1.0, 0.85),), 1)
    add_upper(piece, 0.12, 1, ((0.0, 0.9, 1.0, 0.1),), 2)
    add_pilaster(piece, 0, 0.17)
    return piece


HOLE = (0, 1.3, 0.56, 0.62)


def add_porthole_wall(piece, sea, order):
    add_body(piece, 2, front=False)
    add_wainscot(piece, -1, 1, 2, 1)
    cx, cy, rx, ry = HOLE
    add_holed(piece, -1, 0.012, 1, 1.94, oval(cx, cy, rx + 0.05, ry + 0.05, 14, 0.5), (WOOD[0], WOOD[1], WOOD[3], WOOD[2]), 0.02)
    add_sea(piece, cx, cy, rx, ry, sea, order)
    add_ring(piece, cx, cy, rx, ry, 0.15, front=0.15)
    add_bolts(piece, cx, cy, rx + 0.08, ry + 0.08, 8, 0.15)
    for side in (-1, 1):
        add_pilaster(piece, side, 0.15, -side)


def build_wall_porthole():
    """A round window in a brass ring, with two fish on their way past."""
    piece = new_piece("wallPorthole")
    add_porthole_wall(piece, ((-1, 0.35, 1, -0.5), (-0.5, 1, 0.35, -1), (0.1, 1, 1, 0.1)), (1, 0, 2, 1, 3, 2))
    cx, cy, rx, ry = HOLE
    add_fish(piece, 0.12, 1.42, 0.3)
    add_fish(piece, -0.2, 1.16, 0.22)
    add_bars(piece, cx, cy, rx, ry)
    piece.mark("light", (0, 1.35, 0.8))
    return piece


def build_wall_porthole_jelly():
    """One where a jellyfish has stopped to look in."""
    piece = new_piece("wallPortholeJelly")
    add_porthole_wall(piece, ((-1, 0.1, 1, 0.55), (-0.4, 1, 0.1, -1), (-1, -0.7, 1, -0.3)), (1, 0, 0, 1, 2, 1))
    cx, cy, rx, ry = HOLE
    x, y = 0.2, 1.42
    bell = [(-0.19, 0.0), (-0.07, -0.035), (0.07, -0.035), (0.19, 0.0), (0.15, 0.14), (0.0, 0.21), (-0.15, 0.14)]
    piece.add(polygon([(x + a, y + b, -0.1) for a, b in bell]), (0.62, 0.86, 0.80), glow=0.7, vary=0, info=CLEAN)
    piece.add(polygon([(x + a, y + b, -0.097) for a, b in ((-0.1, 0.03), (0.02, 0.01), (0.03, 0.17), (-0.09, 0.12))]), (0.80, 0.96, 0.90), glow=0.8, vary=0, info=CLEAN)
    for a, long, way in ((-0.13, 0.3, 1), (-0.05, 0.42, -1), (0.04, 0.36, 1), (0.12, 0.27, -1)):
        points = [(x + a, y - 0.045, -0.104), (x + a + way * 0.025, y - long * 0.4, -0.104), (x + a - way * 0.025, y - long * 0.75, -0.104), (x + a, y - long, -0.104)]
        piece.add(frond(points, 0.035), (0.45, 0.76, 0.72), glow=0.6, vary=0, info=CLEAN)
    add_bars(piece, cx, cy, rx, ry)
    piece.mark("light", (0, 1.35, 0.8))
    return piece


def add_bars(piece, cx, cy, rx, ry):
    piece.add(box(0.045, ry * 2 + 0.04, 0.04, chamfer=0), BRASS[2], at=(cx, cy, -0.06), vary=0, info=METAL)
    piece.add(box(rx * 2 + 0.04, 0.045, 0.04, chamfer=0), BRASS[2], at=(cx, cy + ry * 0.12, -0.065), vary=0, info=METAL)


def build_wall_porthole_grown():
    """One where the kelp outside has found the window, and a crack in that."""
    piece = new_piece("wallPortholeGrown")
    add_porthole_wall(piece, ((-1, -0.1, 1, 0.45), (0.2, 1, -0.3, -1)), (0, 1, 2, 3))
    cx, cy, rx, ry = HOLE
    for x, top, wide, tone in ((-0.3, 1.52, 0.17, 0), (-0.05, 1.75, 0.2, 1), (0.22, 1.45, 0.15, 2)):
        points = [(x - wide / 2, 0.86, -0.1), (x + wide / 2, 0.86, -0.1), (x + wide * 0.1, 1.15, -0.1), (x + wide * 0.75, 1.3, -0.1), (x, top, -0.1), (x - wide * 0.5, 1.22, -0.1)]
        face = polygon([(px, max(py, cy - ry * math.sqrt(max(0, 1 - ((px - cx) / rx) ** 2)) + 0.01), z) for px, py, z in points])
        piece.add(face, KELP[tone], glow=0.55, vary=0, info=CLEAN)
    add_bars(piece, cx, cy, rx, ry)
    # What has come through, down over the panelling.
    for x, long, tone in ((-0.42, 0.7, 0), (-0.2, 1.0, 1), (0.3, 0.55, 2), (0.46, 0.85, 3)):
        top = cy - ry * math.sqrt(1 - (x / (rx + 0.1)) ** 2) + 0.06
        points = [(x, top, 0.17), (x - 0.05, top - long * 0.35, 0.16), (x + 0.04, top - long * 0.7, 0.15), (x, max(0.03, top - long), 0.14)]
        piece.add(frond(points, 0.13), KELP[tone], vary=0.08, info=CLEAN)
    piece.mark("light", (0, 1.35, 0.8))
    return piece


def build_wall_gallery():
    """The widest window of the promenade, 4 m, with a whole shoal behind it."""
    piece = new_piece("wallGallery")
    add_body(piece, 4, front=False)
    add_wainscot(piece, -2, 2, 4)
    cx, cy, rx, ry = 0, 1.32, 1.45, 0.62
    count = 20
    add_holed(piece, -2, 0.012, 2, 1.94, oval(cx, cy, rx + 0.05, ry + 0.05, count, 0.5), (WOOD[0], WOOD[3], WOOD[1], WOOD[2]), 0.02)
    cuts = ((-1, 0.6, -0.1, -1), (-0.6, 1, 0.3, -1), (0.0, 1, 1, -0.6), (0.5, 1, 1, 0.2), (-1, -0.2, 1, 0.1))
    add_sea(piece, cx, cy, rx, ry, cuts, (0, 1, 1, 2, 3, 2, 1, 2, 0, 3), count)
    for x, y, size in ((-0.85, 1.5, 0.3), (-0.5, 1.28, 0.36), (-0.2, 1.56, 0.26), (0.16, 1.36, 0.32), (0.42, 1.62, 0.22), (0.75, 1.42, 0.3), (0.5, 1.12, 0.24), (-0.1, 1.06, 0.22)):
        add_fish(piece, x, y, size)
    add_ring(piece, cx, cy, rx, ry, 0.15, count, front=0.15)
    add_bolts(piece, cx, cy, rx + 0.08, ry + 0.08, 14, 0.15)
    for x in (-0.55, 0.55):
        tall = ry * math.sqrt(1 - (x / rx) ** 2)
        piece.add(box(0.05, tall * 2 + 0.04, 0.05, chamfer=0), BRASS[2], at=(x, cy, -0.06), vary=0, info=METAL)
    for side in (-1, 1):
        add_pilaster(piece, side * 2, 0.15, -side)
    piece.mark("light", (0, 1.35, 0.8))
    return piece


def add_door(nest, flipped=False):
    """A cabin door, 0.92 x 1.78 m from its lower left corner, in its frame."""
    wide, tall = 0.92, 1.78
    frame = 0.1
    # Set back into the wall, dark around its edges.
    nest.add(boss(wide + frame * 2, tall + frame, 0.075, 0.03), PILASTER[2], at=(wide / 2, (tall + frame) / 2, 0.0), vary=0.02)
    nest.add(boss(wide + 0.05, tall + 0.02, 0.012, 0.004), BRASS[0], at=(wide / 2, tall / 2, 0.075), vary=0.02, info=METAL)
    left, right = 0.0, wide
    shapes = [[(left, 0.0), (right, 0.0), (right, tall - 0.02), (left, tall - 0.02)]]
    for start, end in (((0, 1.25), (wide, 0.55)), ((0.2, tall), (wide, 1.05))):
        shapes = [part for shape in shapes for part in split(shape, start, end)]
    for i, shape in enumerate(shapes):
        nest.add(polygon([(x, y, 0.094) for x, y in shape]), BURGUNDY[i % 4], vary=0.02)
    # A lower panel with a thin brass line, and a small oval window that nobody can see through.
    nest.add(boss(wide - 0.3, 0.5, 0.02, 0.02), BRASS[2], at=(wide / 2, 0.42, 0.094), vary=0, info=METAL)
    nest.add(boss(wide - 0.36, 0.44, 0.012, 0.03), BURGUNDY[2], at=(wide / 2, 0.42, 0.114), vary=0)
    add_ring(nest, wide / 2, 1.27, 0.12, 0.19, 0.05, 10, front=0.15, back=0.1)
    nest.add(polygon([(x, y, 0.1) for x, y in oval(wide / 2, 1.27, 0.13, 0.2, 10, 0.5)]), (0.10, 0.16, 0.17), vary=0, info=CLEAN)
    nest.add(boss(0.09, 0.26, 0.022, 0.012), BRASS[1], at=(wide - 0.12, 0.92, 0.094), vary=0, info=METAL)
    nest.add(line([(wide - 0.12, 0.94, 0.12), (wide - 0.12, 0.94, 0.17), (wide - 0.26, 0.92, 0.17)], 0.022, 4), BRASS[1], vary=0, info=METAL)


def build_wall_cabin():
    """A burgundy door with a brass handle, and its number: an almost-number, as the whale never saw it."""
    piece = new_piece("wallCabin")
    add_body(piece, 2)
    add_wainscot(piece, -1, -0.62, 1)
    add_wainscot(piece, 0.62, 1, 1, 1)
    piece.add(panel(-0.62, 0, 0.62, 1.94, 0.008), WOOD[2], vary=0)
    for side in (-1, 1):
        left, right = (-1, -0.62) if side < 0 else (0.62, 1)
        piece.add(panel(left, RAIL, right, 1.94, 0.012), WOOD[0 if side < 0 else 3], vary=0.02)
    add_door(Nest(piece, (-0.46, 0, 0.0)))
    # A wall lamp of brass, which nobody has lit.
    for y, radius in ((1.42, 0.05), (1.56, 0.07)):
        piece.add(cylinder(radius * 0.7, radius, 0.09, 6, chamfer=0), BRASS[1], at=(0.8, y, 0.11), vary=0, info=METAL)
    piece.add(line([(0.8, 1.3, 0.02), (0.8, 1.3, 0.1), (0.8, 1.42, 0.11)], 0.018, 3), BRASS[0], vary=0, info=METAL)
    piece.add(cylinder(0.055, 0.075, 0.13, 6, chamfer=0), (0.45, 0.42, 0.36), at=(0.8, 1.68, 0.11), vary=0)
    return piece


def build_wall_wrong_door():
    """The same door on its side, 4 m. It sounds the same from outside. The mat is where a mat belongs: in front of its sill."""
    piece = new_piece("wallWrongDoor")
    add_body(piece, 4)
    add_wainscot(piece, -2, -1.1, 1)
    add_wainscot(piece, 1.1, 2, 1, 1)
    add_upper(piece, -2, -1.1, ((0.0, 0.2, 1.0, 0.8),))
    add_upper(piece, 1.1, 2, ((0.0, 0.8, 1.0, 0.3),), 2)
    piece.add(panel(-1.1, 0, 1.1, 1.94, 0.008), WOOD[3], vary=0)
    # Turned to the left, so that its sill is a post on the right.
    add_door(Nest(piece, (0.9, 0.56, 0), (0, 0, math.pi / 2)))
    piece.add(boss(0.09, 0.8, 0.13, 0.01), VERDIGRIS, at=(1.04, 1.02, 0.0), vary=0)
    for side in (-1, 1):
        add_pilaster(piece, side * 1.35, 0.14)
    return piece


# The pillars.


def build_saloon_column():
    """An eight-sided column of dark wood with brass at its foot and its head."""
    piece = new_piece("saloonColumn")
    high = 3.0
    piece.add(cylinder(0.62, 0.6, 0.2, 8), DARK_WOOD[1], at=(0, 0.1, 0), turn=(math.pi / 8, 0, 0))
    piece.add(cylinder(0.56, 0.47, 0.12, 8), BRASS[2], at=(0, 0.26, 0), turn=(math.pi / 8, 0, 0), info=METAL)
    outline = [(math.cos(a), math.sin(a)) for a in (math.tau * (i + 0.5) / 8 for i in range(8))]
    for i, (a, b) in enumerate(zip(outline, [*outline[1:], outline[0]])):
        middle = 1.1 + 0.35 * ((i * 3) % 4) / 3
        for low, up, tone in ((0.3, middle, 0), (middle, 2.4, 2 if i % 2 else 1)):
            r0, r1 = (0.44 - 0.05 * y / high for y in (low, up))
            face = [(b[0] * r0, low, b[1] * r0), (a[0] * r0, low, a[1] * r0), (a[0] * r1, up, a[1] * r1), (b[0] * r1, up, b[1] * r1)]
            piece.add(polygon(face), PILASTER[tone], vary=0.05)
    for y, r0, r1, tall, tone in ((2.44, 0.45, 0.45, 0.08, 1), (2.6, 0.4, 0.56, 0.24, 0), (2.78, 0.6, 0.6, 0.12, 3)):
        piece.add(cylinder(r0, r1, tall, 8, chamfer=0.01), BRASS[tone], at=(0, y, 0), turn=(math.pi / 8, 0, 0), info=METAL)
    piece.add(cylinder(0.5, 0.5, 0.16, 8, chamfer=0), (0.10, 0.075, 0.08), at=(0, 2.92, 0), turn=(math.pi / 8, 0, 0), vary=0, info=CLEAN)
    for i in range(3):
        a = i * 2.2 + 0.5
        add_kelp(piece, math.cos(a) * 0.68, math.sin(a) * 0.68, 0.5 + 0.2 * i, 0.13, i)
    return piece


CANDLE = 0xFFE9CC


def build_fallen_chandelier():
    """It has come down, and burns on, as the whale remembers its light. A wide ring of brass with crystals all around it."""
    piece = new_piece("fallenChandelier")
    tilt = Nest(piece, (0, 0.34, 0), (0.0, 0.16, 0.2))
    for radius, y, thick, count in ((0.86, 0.0, 0.05, 12), (0.5, 0.36, 0.04, 10)):
        for i in range(count):
            a, b = (math.tau * k / count for k in (i, i + 1))
            start, end = ((math.cos(t) * radius, y, math.sin(t) * radius) for t in (a, b))
            tilt.add(line([start, end], thick, 5), BRASS[(i * 3) % 4], vary=0.06, info=METAL)
    tilt.add(lathe(((0.05, -0.2), (0.2, -0.08), (0.15, 0.12), (0.07, 0.3), (0.1, 0.5), (0.04, 0.8)), 8), BRASS[0], vary=0.04, info=METAL)
    for i in range(6):
        a = math.tau * (i + 0.5) / 6
        out = Vector((math.cos(a), 0, math.sin(a)))
        tilt.add(line([out * 0.12, out * 0.5 + Vector((0, -0.1, 0)), out * 0.86], 0.028, 4), BRASS[2], vary=0.05, info=METAL)
        tilt.add(line([out * 0.07 + Vector((0, 0.45, 0)), out * 0.5 + Vector((0, 0.36, 0))], 0.02, 3), BRASS[2], vary=0.05, info=METAL)
        foot = out * 0.86
        tilt.add(cylinder(0.05, 0.1, 0.06, 6, chamfer=0), BRASS[1], at=foot + Vector((0, 0.08, 0)), vary=0, info=METAL)
        if i == 4:
            # The one that has gone out.
            tilt.add(cylinder(0.04, 0.035, 0.14, 5, chamfer=0), (0.62, 0.58, 0.5), at=foot + Vector((0, 0.17, 0)), vary=0)
            continue
        tilt.add(cylinder(0.042, 0.038, 0.2, 5, chamfer=0), (0.80, 0.75, 0.64), at=foot + Vector((0, 0.2, 0)), vary=0)
        tilt.add(lathe(((0.02, 0), (0.05, 0.06), (0.0, 0.2)), 5), CANDLE, at=foot + Vector((0, 0.3, 0)), glow=2.0)
    # Crystals between the two rings, and those that have come off.
    for i in range(12):
        a = math.tau * (i + 0.5) / 12
        for t in (0.25, 0.7):
            radius = 0.5 + 0.36 * t
            at = Vector((math.cos(a) * radius, 0.36 - 0.36 * t - 0.03, math.sin(a) * radius))
            tilt.add(lathe(((0.0, -0.1), (0.035, 0), (0.0, 0.05)), 4), (0.80, 0.78, 0.70), at=at, glow=0.35, vary=0)
    rng = piece.random
    for i in range(11):
        a = rng.uniform(0, math.tau)
        far = rng.uniform(0.95, 1.6)
        size = rng.uniform(0.7, 1.4)
        shape = lathe(((0.0, -0.09 * size), (0.04 * size, 0), (0.0, 0.05 * size)), 4)
        piece.add(shape, (0.84, 0.80, 0.72), at=(math.cos(a) * far, 0.03, math.sin(a) * far), turn=(a, math.pi / 2, 0), glow=0.4, vary=0)
    piece.mark("light", (0, 1.5, 0))
    return piece


PIECES = [
    build_wall_panel,
    build_wall_pilaster,
    build_wall_porthole,
    build_wall_porthole_grown,
    build_wall_porthole_jelly,
    build_wall_gallery,
    build_wall_cabin,
    build_wall_wrong_door,
    build_saloon_column,
    build_fallen_chandelier,
]
