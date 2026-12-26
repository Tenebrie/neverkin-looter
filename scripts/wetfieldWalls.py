"""The walls and pool edges of Wetfield, the drowned shopping mall, see docs/lastSale.md. Built with the shapes of
`slackwaterKit.py`, by `npm run models:wetfield`.

A wall's front is at z = 0 and faces +z, and it reaches back to z = -0.5, as the harbour's do. Its slabs are cut into
large shards of slightly different tones, which is what this place looks like more than anything. Every wall goes
on below the floor down to the water, as it may stand in it.
"""

import math

import bmesh
from mathutils import Vector

from harbourWalls import BACK, polygon, panel, boss, extrusion, beam
from slackwaterKit import Piece, box, cylinder, line, mix, ramp, steps, value_noise

# Where the water is, as WATER_LEVEL in src/client/render/three/stillWater.ts, and how far things reach below it.
WATER, BELOW = -1.1, -1.25
COPING, OVERHANG, TOP, TOP_BACK = 2.14, 0.05, 2.3, 2.26

ROSE = ((0.52, 0.445, 0.466), (0.6, 0.518, 0.532), (0.44, 0.379, 0.406), (0.56, 0.485, 0.485))
SAGE = ((0.394, 0.45, 0.436), (0.457, 0.52, 0.499), (0.331, 0.38, 0.373), (0.421, 0.47, 0.47))
LILAC = ((0.44, 0.41, 0.44), (0.5, 0.47, 0.492), (0.372, 0.35, 0.38), (0.47, 0.432, 0.455))
COPPER = (0.47, 0.38, 0.33)
FRAME = (0.46, 0.376, 0.402)
STEEL = (0.424, 0.473, 0.48)
SEAM = (0.17, 0.15, 0.19)
PANE = ((0.055, 0.085, 0.095), (0.075, 0.115, 0.125), (0.045, 0.065, 0.075), (0.10, 0.15, 0.155))
VOID = (0.02, 0.025, 0.03)
ALGAE = (0.35, 0.39, 0.15)
LIME = (0.50, 0.56, 0.21)
PINK, PINK_CORE = 0xFF5FB4, 0xFFC4E4
MINT, MINT_CORE = 0x4FF0B8, 0xC8FFE8

# How much lighter than their colours above the pieces are painted, because the rift is a dark place.
LIFT = 1.2
# How far the light of a tube reaches on the wall behind it, and in how many steps to each side it is made.
HALO, HALO_STEPS = 0.34, 3
# How dark the wall is there, as its slabs are shaded where they meet and a strip in front of them isn't.
SHADED = 0.9


def paint(piece, part, at, normal, color, middle):
    """What the sea did: darker and greener towards the floor, and more so below it."""
    info = piece.infos[part]
    if info.get("clean"):
        return color
    if info.get("algae"):
        return tuple(c * (0.85 + 0.35 * value_noise(at, 2.4, 7)) for c in mix(ALGAE, LIME, info["algae"]))
    if info.get("top") and normal.y > 0.9:
        color = tuple(c * (0.7 + 0.3 * ramp(BACK, -0.1, at.z)) for c in color)
    wet = ramp(0.9, 0.0, at.y) * 0.22 + ramp(0.0, WATER, at.y) * 0.4
    color = mix(color, (0.20, 0.24, 0.17), wet)
    value = LIFT * (1 + 0.04 * value_noise(at, 1.1, 4))
    return tuple(min(0.95, c * value) for c in color)


def new_piece(name):
    piece = Piece(name)
    piece.paint = paint
    piece.occlusion = 0.5
    piece.face_variation = 0.02
    return piece


# Shards.


def split(points, start, end):
    """A flat shape on both sides of a line through two points, as (left, right). Either may be empty."""
    (ax, ay), (bx, by) = start, end

    def side(p):
        return (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax)

    left, right = [], []
    for p, q in zip(points, [*points[1:], points[0]]):
        a, b = side(p), side(q)
        if a >= -1e-9:
            left.append(p)
        if a <= 1e-9:
            right.append(p)
        if (a > 1e-9 and b < -1e-9) or (a < -1e-9 and b > 1e-9):
            t = a / (a - b)
            cross = (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
            left.append(cross)
            right.append(cross)
    return [part for part in (left, right) if len(part) > 2]


def add_shards(piece, left, bottom, right, top, colors, cuts=(), z=0.0, info=None, order=0):
    """A slab from corner to corner, cut into shards by lines, each as four numbers from 0 to 1 across it: from x, y
    to x, y. Neighbours have different colours."""
    wide, tall = right - left, top - bottom
    shapes = [[(left, bottom), (right, bottom), (right, top), (left, top)]]
    for x0, y0, x1, y1 in cuts:
        start = (left + x0 * wide, bottom + y0 * tall)
        end = (left + x1 * wide, bottom + y1 * tall)
        shapes = [part for shape in shapes for part in split(shape, start, end)]
    for i, shape in enumerate(shapes):
        face = polygon([(x, y, z) for x, y in shape])
        piece.add(face, colors[(i + order) % len(colors)], vary=0.03, info=info)


def add_slabs(piece, xs, ys, colors, cuts, z=0.012, gap=0.012):
    """Slabs in a grid with dark seams between them. `cuts` says which are cut, by (column, row)."""
    for i, (left, right) in enumerate(zip(xs, xs[1:])):
        for j, (low, high) in enumerate(zip(ys, ys[1:])):
            # Up to the very end of the wall, where the next one goes on.
            x0 = left + (gap if i else 0)
            x1 = right - (gap if i < len(xs) - 2 else 0)
            palette = colors[(i + j) % len(colors)] if isinstance(colors[0][0], tuple) else colors
            add_shards(piece, x0, low + gap, x1, high - gap, palette, cuts.get((i, j), ()), z, order=i * 2 + j)


def add_ragged(piece, left, right, at, reach, z, tone=0.4, step=0.16, ends=(0.25, 0.25), seed=None):
    """The Bloom as a flat ragged film on a wall, from `at` up by about `reach`, or down if that is negative."""
    rng = piece.random
    xs = [left, *(x + rng.uniform(-0.05, 0.05) for x in steps(left, right, step)), right]
    bm = bmesh.new()
    rows = []
    for i, x in enumerate(xs):
        isEnd = i in (0, len(xs) - 1)
        far = reach * (ends[0 if i == 0 else 1] if isEnd else rng.choice((0.3, 0.5, 0.65, 0.9, 1.15)))
        rows.append((bm.verts.new((x, at, z)), bm.verts.new((x, at + far, z))))
    for (a, b), (c, d) in zip(rows, rows[1:]):
        bm.faces.new((a, c, d, b) if reach > 0 else (b, d, c, a))
    piece.add(bm, ALGAE, vary=0, info={"algae": tone})


def add_drips(piece, spots, top, z, tone=0.6):
    """Strands that hang down, each (x, how long, how wide)."""
    for x, length, width in spots:
        lean = piece.random.uniform(-0.05, 0.05)
        half = width / 2
        face = polygon([(x - half, top, z), (x + lean, top - length, z), (x + half, top, z)])
        piece.add(face, ALGAE, vary=0, info={"algae": tone})


# What all walls have.


def add_body(piece, width, coping, back=SEAM, joints=(), front=True, below=ROSE):
    """What is behind the slabs, the coping, and the foot that reaches down to the water."""
    half = width / 2
    section = [(0, 0), (BACK, 0), (BACK, COPING), (0, COPING)]
    skip = (0, 2) if front else (0, 2, 3)
    piece.add(extrusion(section, (-half, half), 0.06, skip=skip), back, vary=0)
    profile = [
        (BACK, COPING), (OVERHANG, COPING), (OVERHANG, TOP - 0.03), (OVERHANG - 0.03, TOP), (BACK, TOP_BACK),
    ][::-1]
    piece.add(extrusion(profile, (-half, *joints, half), 0.02), coping, vary=0.03, info={"top": True})
    piece.add(panel(-half, BELOW, half, 0, 0.0), below[2], vary=0)


def add_tube(piece, points, color, core, z=0.0, radius=0.032, glow=2.6, halo=None):
    """A bent neon tube through points in front of a wall, with sockets at its ends and its light on
    the wall behind, whose colour is `halo`."""
    path = [(x, y, z + 0.09) for x, y in points]
    piece.add(line(path, radius, 5), core, glow=glow, info={"clean": True})
    for x, y in (points[0], points[-1]):
        piece.add(box(0.1, 0.1, 0.12, chamfer=0), STEEL, at=(x, y, z + 0.06), vary=0)
    if halo is None:
        return
    # A strip along the tube, brightest in its middle and gone at its edges, over what is behind it.
    flat = [Vector((x, y, 0)) for x, y in points]
    ways = [(b - a).normalized() for a, b in zip(flat, flat[1:])]
    flat = [flat[0] - ways[0] * HALO, *flat, flat[-1] + ways[-1] * HALO]
    ways = [ways[0], ways[0], *ways, ways[-1], ways[-1]]
    bm = bmesh.new()
    left, rows = {}, []
    for i, point in enumerate(flat):
        before, after = ways[i], ways[i + 1]
        along = (before + after).normalized()
        # Wider in a bend, so that it is as wide on both sides of it.
        wide = HALO / max(0.6, along.dot(after))
        across = Vector((-along.y, along.x, 0)) * wide
        row = []
        for j in range(-HALO_STEPS, HALO_STEPS + 1):
            aside = j / HALO_STEPS
            at = point + across * aside + Vector((0, 0, z + 0.006))
            row.append(bm.verts.new(at))
            left[tuple(round(c, 3) for c in at)] = 0 if i in (0, len(flat) - 1) else (1 - abs(aside)) ** 2
        rows.append(row)
    for low, high in zip(rows, rows[1:]):
        for (a, b), (c, d) in zip(zip(low, low[1:]), zip(high, high[1:])):
            bm.faces.new((a, c, d, b))

    def fade(at):
        # Pieces that are moved keep their depth and nothing else, so only that is left out.
        near = min(left, key=lambda one: (one[0] - at.x) ** 2 + (one[1] - at.y) ** 2)
        return left[near], tuple(c * SHADED for c in halo)

    piece.add(bm, color, glow=0.5, info={"fade": fade})


# The walls.


def build_wall_rose():
    """Large rose slabs, cut into shards."""
    piece = new_piece("wallRose")
    add_body(piece, 2, LILAC[1], joints=(0.35,))
    cuts = {(0, 0): ((0.0, 0.9, 1.0, 0.25),), (1, 0): ((0.1, 0.0, 0.75, 1.0),), (0, 1): ((0.35, 0.0, 1.0, 0.8),)}
    add_slabs(piece, (-1, 0.35, 1), (0, 1.3, COPING), (ROSE, LILAC), cuts)
    add_ragged(piece, -1, 1, 0.0, 0.2, 0.03, 0.25)
    add_drips(piece, ((0.55, 0.5, 0.2), (0.75, 0.3, 0.16)), COPING, 0.027)
    return piece


def build_wall_sage():
    """The same in grey-green, with a rose foot."""
    piece = new_piece("wallSage")
    add_body(piece, 2, LILAC[1], joints=(-0.3,))
    cuts = {(0, 1): ((0.0, 0.0, 0.8, 1.0),), (1, 1): ((0.0, 0.75, 1.0, 0.1), (0.3, 0.0, 0.62, 1.0)), (1, 0): ((0.2, 1.0, 1.0, 0.2),)}
    add_slabs(piece, (-1, -0.3, 1), (0, 0.55, COPING), (SAGE, SAGE), cuts)
    add_ragged(piece, -1, 1, 0.0, 0.26, 0.03, 0.4)
    return piece


def add_header(piece, left, right, low, colors, cuts):
    """The band above a shop, which stands out a little and throws a shadow on what is below."""
    middle = (left + right) / 2
    piece.add(box(right - left, COPING - low + 0.01, 0.1, chamfer=0), colors[2], at=(middle, (low + COPING) / 2, 0.02), vary=0)
    add_shards(piece, left, low, right, COPING, colors, cuts, z=0.075)


def add_window(piece, left, right, low, high, cuts, bars=()):
    """Dark glass in a frame, with the reflections of a hall that isn't lit."""
    z = -0.16
    add_shards(piece, left, low, right, high, PANE, cuts, z, info={"clean": True})
    for x in (left, right):
        side = [(x, low, z), (x, low, 0.012), (x, high, 0.012), (x, high, z)]
        piece.add(polygon(side if x == right else side[::-1]), FRAME, vary=0)
    piece.add(polygon([(left, low, 0.012), (right, low, 0.012), (right, low, z), (left, low, z)]), FRAME, vary=0)
    for x in bars:
        piece.add(box(0.045, high - low, 0.05, chamfer=0), FRAME, at=(x, (low + high) / 2, z + 0.03), vary=0)


def build_wall_shop():
    """A shop front of 4 m. Nothing is behind the window. Above it runs a mint band."""
    piece = new_piece("wallShop")
    add_body(piece, 4, LILAC[1], joints=(-0.7, 0.9), front=False)
    piece.add(panel(-2, 0, 2, COPING, -0.2), VOID, vary=0, info={"clean": True})
    low, high = 0.34, 1.58
    for x0, x1, order in ((-2, -1.72, 0), (0.62, 0.86, 1), (1.76, 2, 0)):
        add_shards(piece, x0, 0, x1, high, ROSE, ((0.0, 0.2, 1.0, 0.5),), 0.012, order=order)
    piece.add(panel(-1.72, 0, 0.62, low, 0.012), SAGE[2], vary=0)
    add_window(piece, -1.72, 0.62, low, high, ((0.12, 0.0, 0.5, 1.0), (0.24, 0.0, 0.62, 1.0), (0.7, 1.0, 1.0, 0.3)), bars=(-0.55,))
    # The door, which never opens.
    add_window(piece, 0.86, 1.76, 0.02, high, ((0.0, 0.3, 0.8, 1.0), (0.2, 0.0, 1.0, 0.7)), bars=(1.31,))
    for x in (1.23, 1.39):
        beam(piece, (x, 0.7, -0.08), (x, 1.05, -0.08), 0.02, COPPER, sides=3)
    add_header(piece, -2, 2, high, SAGE, ((0.18, 0.0, 0.3, 1.0), (0.42, 1.0, 0.55, 0.0), (0.7, 0.0, 0.9, 1.0)))
    piece.add(panel(-2, high + 0.02, 2, high + 0.1, 0.082), 0x7FE0BC, glow=0.35, vary=0, info={"clean": True})
    add_ragged(piece, -2, -1.2, 0.0, 0.4, 0.03, 0.5, ends=(0.4, 0.05))
    add_ragged(piece, 1.2, 2, COPING, -0.34, 0.085, 0.6, ends=(0.05, 0.4))
    return piece


def build_shutter(name, gap):
    piece = new_piece(name)
    add_body(piece, 2, LILAC[1], joints=(0,), front=False)
    left, right, high = -0.84, 0.84, 1.68
    for x0, x1 in ((-1, left), (right, 1)):
        add_shards(piece, x0, 0, x1, high, ROSE, ((0.0, 0.7, 1.0, 0.4),), 0.012)
    piece.add(panel(left, 0, right, high, -0.3), VOID, vary=0, info={"clean": True})
    slats = 8
    size = (high - gap) / slats
    profile = []
    for i in range(slats):
        y = gap + i * size
        profile += [(-0.12, y), (-0.055, y + size * 0.3), (-0.055, y + size * 0.72)]
    profile.append((-0.12, high))
    bm = bmesh.new()
    rows = [[bm.verts.new((x, y, z)) for z, y in profile] for x in (left, -0.25 * (1 if gap else -1), right)]
    for a, b in zip(rows, rows[1:]):
        for i in range(len(profile) - 1):
            bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
    piece.add(bm, LILAC[1], vary=0)
    piece.add(box(right - left, 0.06, 0.06, chamfer=0), COPPER, at=(0, gap + 0.02, -0.06), vary=0)
    for x in (left, right):
        piece.add(box(0.05, high, 0.09, chamfer=0), STEEL, at=(x, high / 2, -0.03), vary=0)
    add_header(piece, -1, 1, high, ROSE, ((0.3, 0.0, 0.5, 1.0),))
    if not gap:
        add_ragged(piece, -1, 0.2, 0.0, 0.42, 0.03, 0.35, ends=(0.3, 0.05))
    return piece


def build_wall_shutter():
    """A shop that is closed."""
    return build_shutter("wallShutter", 0.0)


def build_wall_shutter_stuck():
    """One that never closed the last hand's width."""
    return build_shutter("wallShutterStuck", 0.2)


def build_neon(name, colors, points, color, core, light_at):
    piece = new_piece(name)
    add_body(piece, 4, LILAC[1], joints=(-0.9, 0.6), front=False)
    cuts = {
        (0, 0): ((0.0, 0.3, 1.0, 0.8),), (1, 0): ((0.15, 0.0, 0.6, 1.0), (0.5, 1.0, 1.0, 0.35)), (2, 0): ((0.0, 0.75, 1.0, 0.2),),
        (1, 1): ((0.0, 0.0, 0.55, 1.0),), (2, 1): ((0.35, 0.0, 0.8, 1.0),),
    }
    add_slabs(piece, (-2, -1.05, 1.05, 2), (0, 0.6, COPING), (colors, colors), {
        (i, 1 - j): value for (i, j), value in cuts.items()
    })
    # Before the slabs, not between them.
    add_tube(piece, points, color, core, 0.012, halo=colors[0])
    piece.mark("light", light_at)
    add_ragged(piece, -2, 2, 0.0, 0.24, 0.03, 0.35)
    add_drips(piece, ((-1.63, 0.7, 0.24), (-1.38, 0.4, 0.16), (1.75, 0.45, 0.2)), COPING, 0.027)
    return piece


def build_wall_neon_pink():
    """One pink tube, bent into something that was a word or a wave."""
    points = [(-1.6, 1.05), (-0.85, 1.05), (-0.62, 1.35), (-0.3, 1.66), (0.1, 1.72), (0.45, 1.55), (0.66, 1.2), (0.8, 1.0), (1.6, 1.22)]
    return build_neon("wallNeonPink", ROSE, points, PINK, PINK_CORE, (0, 1.3, 0.8))


def build_wall_neon_mint():
    """A mint one, in the shape of a shelf with nothing on it."""
    points = [(-1.3, 1.75), (-1.3, 1.02), (0.4, 0.9), (0.4, 1.6), (1.45, 1.6)]
    return build_neon("wallNeonMint", SAGE, points, MINT, MINT_CORE, (0, 1.3, 0.8))


# The edges of the water. Their fronts face it, and the railing stands on the floor behind.

# As `glass` in src/content/places/wetfield.ts.
RAIL, PANE_LOW, PANE_HIGH = 0.075, 0.14, 0.95


def add_edge(piece, width, cuts, colors):
    half = width / 2
    # The pool's own wall, which one sees below the far side.
    add_shards(piece, -half, BELOW, half, -0.1, colors, cuts)
    lip = [(0.045, -0.12), (0.045, 0.02), (0.02, 0.045), (-0.15, 0.045), (-0.15, 0.0)]
    piece.add(extrusion(lip[::-1], (-half, half), 0.0, closed=False), ROSE[1], vary=0)
    rail = [(-RAIL + 0.045, 0.97), (-RAIL + 0.045, 1.02), (-RAIL + 0.02, 1.045), (-RAIL - 0.03, 1.045), (-RAIL - 0.045, 1.02), (-RAIL - 0.045, 0.97)]
    piece.add(extrusion(rail[::-1], (-half, half), 0.0), COPPER, vary=0)
    for i in range(width):
        x = -half + 0.5 + i
        piece.add(box(0.045, 0.95, 0.045, chamfer=0), STEEL, at=(x, 0.51, -RAIL), vary=0)
        piece.add(box(0.12, 0.05, 0.12, chamfer=0), STEEL, at=(x, 0.06, -RAIL), vary=0)


def build_pool_edge():
    """2 m of railing, with the wall of the pool below."""
    piece = new_piece("poolEdge")
    add_edge(piece, 2, ((0.2, 0.0, 0.55, 1.0), (0.6, 1.0, 1.0, 0.2)), ROSE)
    add_ragged(piece, -1, 1, BELOW, 0.36, 0.012, 0.35)
    return piece


def build_pool_edge_grown():
    """The same where the Bloom climbs over it, down to the water and up again."""
    piece = new_piece("poolEdgeGrown")
    add_edge(piece, 2, ((0.0, 0.8, 0.8, 0.0),), SAGE)
    add_ragged(piece, -1, 1, BELOW, 0.55, 0.012, 0.5)
    add_ragged(piece, -0.75, 0.6, 0.03, -0.62, 0.052, 0.7, ends=(0.05, 0.1))
    bm = polygon([(-0.75, 0.05, 0.02), (0.6, 0.05, 0.02), (0.42, 0.05, -0.3), (0.05, 0.05, -0.2), (-0.3, 0.05, -0.42), (-0.6, 0.05, -0.18)])
    piece.add(bm, ALGAE, vary=0, info={"algae": 0.7})
    return piece


def build_edge_neon(name, colors, color, core):
    piece = new_piece(name)
    add_edge(piece, 4, ((0.1, 0.0, 0.3, 1.0), (0.45, 1.0, 0.7, 0.0), (0.8, 0.0, 1.0, 0.8)), colors)
    add_tube(piece, [(-1.75, -0.4), (1.75, -0.4)], color, core, halo=colors[0])
    piece.mark("light", (0, 0.4, 0.9))
    add_ragged(piece, -2, 2, BELOW, 0.34, 0.012, 0.35)
    return piece


def build_pool_neon_pink():
    """4 m with a tube under the lip, for the water more than for anyone."""
    return build_edge_neon("poolNeonPink", ROSE, PINK, PINK_CORE)


def build_pool_neon_mint():
    return build_edge_neon("poolNeonMint", SAGE, MINT, MINT_CORE)


# The pillars.


def build_column(name, colors, color, core):
    """A square column with its corners cut off, and a tube up two of them, so that one always shows."""
    piece = new_piece(name)
    half, corner, high = 0.44, 0.15, 3.0
    outline = [
        (half, -half + corner), (half, half - corner), (half - corner, half), (-half + corner, half),
        (-half, half - corner), (-half, -half + corner), (-half + corner, -half), (half - corner, -half),
    ]
    for i, (a, b) in enumerate(zip(outline, [*outline[1:], outline[0]])):
        # Counterclockwise from above, so that faces look outwards.
        for low, up, tone in ((0.0, 0.95 + 0.25 * (i % 3), i), (0.95 + 0.25 * (i % 3), high, i + 1)):
            face = polygon([(b[0], low, b[1]), (a[0], low, a[1]), (a[0], up, a[1]), (b[0], up, b[1])])
            piece.add(face, colors[tone % len(colors)], vary=0.03)
    piece.add(polygon([(x, high, z) for x, z in outline][::-1]), tuple(c * 0.35 for c in colors[2]), vary=0, info={"clean": True})
    piece.add(box(1.0, 0.16, 1.0), colors[2], at=(0, 0.08, 0), vary=0)
    for sign in (1, -1):
        out = Vector((sign, 0, sign)).normalized()
        middle = half - corner / 2
        at = Vector((sign * middle, 0, sign * middle)) + out * 0.07
        tube = [at + Vector((0, y, 0)) for y in (0.55, 2.62)]
        piece.add(line(tube, 0.036, 5), core, glow=2.6, info={"clean": True})
        for y in (0.5, 2.66):
            piece.add(box(0.12, 0.1, 0.12, chamfer=0), STEEL, at=at + Vector((0, y, 0)), turn=(math.pi / 4, 0, 0), vary=0)
        # Its light on the corner behind it.
        side = Vector((out.z, 0, -out.x)) * (corner * 0.68)
        base = Vector((sign * middle, 0, sign * middle)) + out * 0.006
        low, up = Vector((0, 0.5, 0)), Vector((0, 2.7, 0))
        piece.add(polygon([base - side + low, base + side + low, base + side + up, base - side + up]), color, glow=0.45, info={"clean": True})
    piece.mark("light", (0, 1.7, 0))
    for turn in range(4):
        a = turn * math.pi / 2
        width = piece.random.uniform(0.2, 0.4)
        points = [(-0.5, 0, 0.51), (0.5, 0, 0.51), (0.3, width, 0.505), (0.05, width * 0.4, 0.505), (-0.25, width * 1.3, 0.505)]
        turned = [(x * math.cos(a) + z * math.sin(a), y, z * math.cos(a) - x * math.sin(a)) for x, y, z in points]
        piece.add(polygon(turned), ALGAE, vary=0, info={"algae": 0.4})
    return piece


def build_column_pink():
    return build_column("columnPink", ROSE, PINK, PINK_CORE)


def build_column_mint():
    return build_column("columnMint", SAGE, MINT, MINT_CORE)


PIECES = [
    build_wall_rose,
    build_wall_sage,
    build_wall_shop,
    build_wall_shutter,
    build_wall_shutter_stuck,
    build_wall_neon_pink,
    build_wall_neon_mint,
    build_pool_edge,
    build_pool_edge_grown,
    build_pool_neon_pink,
    build_pool_neon_mint,
    build_column_pink,
    build_column_mint,
]
