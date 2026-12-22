"""The props of the drowned harbour: its signal lamps, what lies in the corners of rooms, the Bloom
breaking through the ground, and the chest of a side room. Built with the shapes of
`slackwaterKit.py`, by `npm run models:harbour`. What the place is like is in docs/drownedHarbour.md.

In world metres, unlike the town. Nothing here shines amber or blue, because those two colours say
which way a passage leads: the lamp's glass is a neutral white, and the game gives it its colour.
"""

import math

import bmesh
from mathutils import Vector

from slackwaterConduit import BLOOM, BLOOM_LIT, Nest, bar, scaled
from slackwaterInnsmouth import lathe
from slackwaterKit import ROPE, Sway, ball, box, cut, cylinder, line, ring, sag
from slackwaterTrades import leaf, loft, slab
from slackwaterTrades import new_piece as new_town_piece

# Lighter than in the town: a corner has no lamp of its own, and mid-valued colours sink into its dark.
CORAL = 0xCE7C6A
MUSTARD = 0xD0B878
TEAL = 0x82BEBA
CREAM = 0xE2DAC4
CONCRETE = 0xA2ACB2
STEEL = 0x9CAAB4
TIMBER = 0xBCB0AE
DARK_TIMBER = 0xA0979A
FITTINGS = 0xE0CC98
GLASS = 0xFFF2DC
SEA_LIGHT = 0xBFDCCC


def new_piece(name):
    piece = new_town_piece(name)
    piece.occlusion = 0.42
    return piece


# Shapes that the kit doesn't have.


def strokes(lines, width):
    """Painted strokes (x0, y0, x1, y1), flat and facing +z."""
    bm = bmesh.new()
    for x0, y0, x1, y1 in lines:
        start, end = Vector((x0, y0, 0)), Vector((x1, y1, 0))
        along = (end - start).normalized() * width / 2
        across = Vector((-along.y, along.x, 0))
        corners = (start - along - across, end + along - across, end + along + across, start - along + across)
        bm.faces.new([bm.verts.new(corner) for corner in corners])
    return bm


# Almost letters, as strokes on a grid 4 wide and 6 high. The Bloom has seen writing, not read it.
ALMOST = (
    ((2, 0, 2, 6), (2, 6, 4, 6), (0, 4, 2, 4), (2, 2.4, 4, 2.4), (0, 0, 2, 0)),
    ((4, 1, 4, 6), (4, 6, 0, 6), (0, 6, 0, 3), (0, 3, 4, 3), (4, 1, 1, 0)),
    ((0, 6, 4, 6), (1, 6, 1, 0), (3, 6, 3, 2), (3, 2, 4, 2)),
    ((0, 0, 0, 6), (4, 0, 4, 6), (0, 1, 4, 1), (0, 5, 4, 5)),
    ((0, 0, 2, 6), (2, 6, 4, 0), (2, 0, 2, 3)),
)


def write(letters, height):
    """Almost letters in a row around the origin."""
    unit = height / 6
    left = -(len(letters) * 6 - 2) / 2
    lines = [
        tuple(((left + i * 6) if n % 2 == 0 else -3) * unit + value * unit for n, value in enumerate(stroke))
        for i, letter in enumerate(letters)
        for stroke in ALMOST[letter]
    ]
    return strokes(lines, unit * 0.9)


def add_chain(piece, points, link=0.12, color=STEEL, sway=None):
    """Large links along the points, lying flat and standing in turn."""
    path = [Vector(point) for point in points]
    lengths = [(b - a).length for a, b in zip(path, path[1:])]
    count = max(2, round(sum(lengths) / (link * 0.8)))
    for i in range(count):
        far = sum(lengths) * (i + 0.5) / count
        leg = 0
        while leg < len(lengths) - 1 and far > lengths[leg]:
            far -= lengths[leg]
            leg += 1
        way = (path[leg + 1] - path[leg]).normalized()
        at = path[leg] + way * far
        turn = (math.atan2(way.x, way.z), -math.asin(way.y), 0)
        wide, tall = (link * 0.62, link * 0.22) if i % 2 == 0 else (link * 0.22, link * 0.62)
        piece.add(box(wide, tall, link, chamfer=0), color, at=at, turn=turn, vary=0.14, sway=sway, info={"rust": 0.4})


def add_fish(piece, at, size, color, turn=(0, 0, 0), sway=None):
    """Small and round, swimming towards +x, as fish here do wherever they like."""
    nest = Nest(piece, at, turn)
    body = loft(((-0.36, 0, 0.05, 0.03), (-0.12, 0, 0.21, 0.1), (0.2, 0.01, 0.25, 0.12), (0.46, 0, 0.09, 0.05)), 6)
    nest.add(scaled(body, size, size, size), color, sway=sway)
    fin = slab(((-0.3, 0), (-0.66, 0.27), (-0.54, 0), (-0.66, -0.27)), 0.06)
    nest.add(scaled(fin, size, size, size), color, vary=0.2, sway=sway)
    for side in (-1, 1):
        eye = slab(((-0.05, -0.05), (0.05, -0.05), (0.05, 0.05), (-0.05, 0.05)), 0.02)
        nest.add(scaled(eye, size, size, size), 0x33383C, at=(size * 0.3, size * 0.07, side * size * 0.105), sway=sway)


# The lamp.


def build_signal_lamp():
    """A signal lamp of the harbour on its post, 2 m high. Its glass is a barrel that narrows towards a
    small cap, so that it shows from above. The steps up its side are for somebody very small."""
    piece = new_piece("signalLamp")
    piece.add(cylinder(0.15, 0.13, 0.09, 8), CONCRETE, at=(0, 0.045, 0))
    piece.add(cylinder(0.055, 0.045, 1.4, 6, chamfer=0), STEEL, at=(0, 0.77, 0), info={"rust": 0.35})
    for y in (0.95, 1.2):
        piece.add(cylinder(0.062, 0.06, 0.13, 6, chamfer=0), CREAM, at=(0, y, 0))
    for i in range(8):
        side = -1 if i % 2 else 1
        piece.add(box(0.07, 0.016, 0.02, chamfer=0), CREAM, at=(side * 0.075, 0.2 + i * 0.09, 0.01))
    piece.add(cylinder(0.07, 0.15, 0.09, 8, chamfer=0), STEEL, at=(0, 1.48, 0))
    piece.add(lathe(((0.115, 1.52), (0.135, 1.6), (0.135, 1.76)), 8), GLASS, glow=1.3)
    piece.add(lathe(((0.135, 1.76), (0.065, 1.91)), 8), 0xFFF8EC, glow=1.7)
    for y in (1.6, 1.76):
        piece.add(cylinder(0.147, 0.147, 0.022, 8, chamfer=0), STEEL, at=(0, y, 0))
    for i in range(4):
        a = math.tau * (i + 0.5) / 4
        out = Vector((math.cos(a), 0, math.sin(a)))
        points = [out * 0.142 + Vector((0, 1.52, 0)), out * 0.142 + Vector((0, 1.76, 0)), out * 0.07 + Vector((0, 1.92, 0))]
        piece.add(line(points, 0.011, 3), STEEL)
    piece.add(cylinder(0.085, 0.05, 0.06, 8, chamfer=0), CORAL, at=(0, 1.93, 0))
    piece.add(ring(0.04, 0.01, 6, 3), STEEL, at=(0, 1.985, 0), turn=(0, math.pi / 2, 0))
    piece.mark("light", (0, 1.7, 0))
    return piece


# Corners.


def add_net(piece, side, sway):
    """One half of a net over a pole, on the side of +z or -z, sagging inwards."""

    def spot(u, v):
        x = (u - 0.5) * 1.62 * (1 + 0.12 * v)
        hem = 0.22 + 0.1 * math.cos(u * math.tau * 2)
        return Vector((x, 1.44 - (1.44 - hem) * v, side * (0.05 + 0.62 * v * v * 0.6 + 0.2 * v)))

    rows, columns = 0.9, 7
    for i in range(-columns + 1, columns):
        for way in (1, -1):
            # Across the panel at a slant, from the pole to the hem, as far as the net is wide.
            start, end = i / columns, i / columns + rows
            low, high = max(0, -start / rows), min(1, (1 - start) / rows)
            if high - low < 0.12:
                continue
            bm = bmesh.new()
            points = []
            for step in range(3):
                v = low + (high - low) * step / 2
                u = start + (end - start) * v
                points.append(spot(u if way > 0 else 1 - u, v))
            pairs = [
                [bm.verts.new(point + Vector((dx, 0, side * 0.004 * way))) for dx in (-0.016, 0.016)]
                for point in points
            ]
            for (a, b), (c, d) in zip(pairs, pairs[1:]):
                bm.faces.new((a, c, d, b))
            back = bmesh.ops.duplicate(bm, geom=[*bm.verts, *bm.edges, *bm.faces])
            bmesh.ops.reverse_faces(bm, faces=[g for g in back["geom"] if isinstance(g, bmesh.types.BMFace)])
            piece.add(bm, 0xACD6CA, vary=0.1, sway=sway)
    return spot


def build_corner_nets():
    """A net hung over a pole to dry, with its floats along the hem. It never does dry, and it has
    caught the other sock of locker 13 in the town."""
    piece = new_piece("cornerNets")
    for x in (-0.9, 0.9):
        for z in (-0.32, 0.32):
            bar(piece, (x, 0, z), (x * 0.98, 1.58, -z * 0.12), 0.035, TIMBER, 4)
    bar(piece, (-1.0, 1.46, 0), (1.0, 1.47, 0), 0.035, TIMBER, 4)
    swing = Sway((0, 1.46, 0), 0.06, 0.5, along_x=True)
    front = add_net(piece, 1, swing)
    back = add_net(piece, -1, swing)
    for spot, u, color in ((front, 0.02, CORAL), (front, 0.27, MUSTARD), (front, 0.75, CORAL), (front, 0.98, CREAM), (back, 0.4, MUSTARD)):
        piece.add(ball(0.085), color, at=spot(u, 1), sway=swing)
    x, y, z = front(0.56, 0.42)
    for i in range(3):
        piece.add(box(0.12, 0.09, 0.03, chamfer=0), (0xD87848, 0xE8DCC0)[i % 2], at=(x, y - i * 0.09, z + 0.03 + i * 0.03), vary=0, sway=swing)
    piece.add(box(0.21, 0.1, 0.035, chamfer=0), 0xD87848, at=(x + 0.045, y - 0.27, z + 0.12), turn=(0, 0, -0.15), vary=0, sway=swing)
    return piece


def add_crate(piece, at, size, turn, color, letters=(), top=(), ink=CREAM):
    width, height, depth = size
    nest = Nest(piece, at, (turn, 0, 0))
    # Cut beside the slats, because shade goes by corners, and those under a slat are pitch dark.
    body = box(width, height, depth)
    cut(body, 0, (-width * 0.36 + 0.07, width * 0.36 - 0.07), lambda face: face.normal.y > 0.9)
    cut(body, 1, (-height / 2 + 0.14, height / 2 - 0.14), lambda face: abs(face.normal.y) < 0.1)
    nest.add(body, color, at=(0, height / 2, 0))
    for band in (0.07, height - 0.07):
        nest.add(box(width + 0.035, 0.08, depth + 0.035, chamfer=0), DARK_TIMBER, at=(0, band, 0))
    for x in (-width * 0.36, width * 0.36):
        nest.add(box(0.09, 0.03, depth + 0.03, chamfer=0), DARK_TIMBER, at=(x, height + 0.012, 0))
    if letters:
        nest.add(write(letters, height * 0.36), ink, at=(0, height * 0.5, depth / 2 + 0.004), vary=0)
        nest.add(write(letters, height * 0.36), ink, at=(0, height * 0.5, -depth / 2 - 0.004), turn=(math.pi, 0, 0), vary=0)
    if top:
        nest.add(write(top, depth * 0.38), ink, at=(0, height + 0.004, 0), turn=(0, -math.pi / 2, 0), vary=0)
    return nest


def build_corner_crates():
    """Freight that nobody will collect, addressed in almost-letters. Its arrows say which way is up:
    both."""
    piece = new_piece("cornerCrates")
    big = add_crate(piece, (-0.38, 0, -0.22), (0.95, 0.72, 0.8), 0.12, TIMBER)
    for x, way in ((-0.2, 1), (0.2, -1)):
        for face, turn in ((0.404, 0), (-0.404, math.pi)):
            nest = Nest(big, (x, 0.36, face), (turn, 0, 0))
            nest.add(strokes(((0, -0.1 * way, 0, 0.02 * way),), 0.07), CREAM, vary=0)
            head = [(-0.11, 0.02 * way), (0.11, 0.02 * way), (0, 0.17 * way)]
            bm = bmesh.new()
            bm.faces.new([bm.verts.new((*point, 0)) for point in head[::way]])
            nest.add(bm, CREAM, vary=0)
    add_crate(piece, (-0.42, 0.735, -0.24), (0.66, 0.52, 0.58), 0.55, TEAL, top=(1, 0))
    add_crate(piece, (0.56, 0, 0.26), (0.68, 0.5, 0.62), -0.3, 0xCFCBB8, letters=(4, 1), top=(2, 0), ink=0x5A7480)
    # A small one, that fell off and landed on a corner.
    small = Nest(piece, (-0.22, 0.17, 0.62), (0.5, 0.22, 0.2))
    small.add(box(0.34, 0.28, 0.3), TIMBER)
    small.add(box(0.36, 0.3, 0.07, chamfer=0), DARK_TIMBER)
    return piece


def build_corner_buoys():
    """Buoys put ashore for the winter. The small one still floats at the end of its chain, where the
    water used to be."""
    piece = new_piece("cornerBuoys")
    # A channel buoy that leans, with a cage and a topmark.
    nest = Nest(piece, (-0.42, 0.08, -0.22), (0, -0.26, 0.2))
    nest.add(lathe(((0.3, 0), (0.44, 0.14), (0.44, 0.4)), 9), CREAM, info={"rust": 0.3})
    nest.add(lathe(((0.44, 0.4), (0.17, 0.62)), 9), CORAL, info={"rust": 0.3})
    for i in range(3):
        a = math.tau * i / 3 + 0.4
        bar(nest, (math.cos(a) * 0.17, 0.6, math.sin(a) * 0.17), (math.cos(a) * 0.06, 1.1, math.sin(a) * 0.06), 0.022, STEEL, 3)
    nest.add(lathe(((0.17, 1.08), (0.02, 1.36)), 6), CORAL)
    # A round one on its side, with the eye it hangs from, and two floats that belong to nobody.
    nest = Nest(piece, (0.42, 0.33, -0.42), (0.5, 0.2, -1.1))
    nest.add(lathe(((0.13, -0.32), (0.31, -0.14), (0.31, 0.02)), 8), TEAL)
    nest.add(lathe(((0.31, 0.02), (0.31, 0.12), (0.12, 0.3)), 8), CREAM)
    nest.add(ring(0.07, 0.022, 6, 3), STEEL, at=(0, 0.35, 0), turn=(0, math.pi / 2, 0))
    for x, z, color in ((-0.52, 0.42, MUSTARD), (-0.28, 0.6, TEAL)):
        piece.add(ball(0.15), color, at=(x, 0.13, z), turn=(x, z, 0))
    piece.add(line([(-0.52, 0.2, 0.42), (-0.4, 0.03, 0.72), (-0.2, 0.03, 0.8), (-0.28, 0.22, 0.6)], 0.018, 3), ROPE)
    # The one that floats, moored to a sinker.
    foot = Vector((0.55, 0.16, 0.42))
    piece.add(box(0.34, 0.18, 0.34, chamfer=0), CONCRETE, at=(foot.x, 0.09, foot.z), turn=(0.4, 0, 0))
    swing = Sway(foot, 0.11, 0.45, stiff=True)
    add_chain(piece, (foot, foot + Vector((0, 0.8, 0))), 0.11, sway=swing)
    for profile, color in ((((0.05, 0), (0.19, 0.12)), CORAL), (((0.19, 0.12), (0.19, 0.24)), CREAM), (((0.19, 0.24), (0.06, 0.38)), CORAL)):
        piece.add(lathe(profile, 8), color, at=foot + Vector((0, 0.8, 0)), sway=swing)
    piece.add(ring(0.05, 0.015, 6, 3), STEEL, at=foot + Vector((0, 1.22, 0)), turn=(0.5, math.pi / 2, 0), sway=swing)
    return piece


def add_paper_boat(piece, at, turn, size):
    """Folded from one sheet, and lying over a little, so that the camera sees its side."""
    nest = Nest(piece, at, (turn, -0.3, 0))
    paper, shade = bmesh.new(), bmesh.new()
    bow, stern = (-0.55, 0.36, 0), (0.55, 0.36, 0)
    keel = ((-0.3, 0, 0), (0.3, 0, 0))

    def fold(bm, corners):
        bm.faces.new([bm.verts.new(Vector(corner) * size) for corner in corners])

    for side in (1, -1):
        rim = (0, 0.27, side * 0.17)
        for corners in ((bow, keel[0], rim), (keel[0], keel[1], rim), (keel[1], stern, rim)):
            fold(paper, corners[::side])
        fold(shade, [(x, y - 0.02, z) for x, y, z in (bow, rim, stern)][::side])
        # The peak in the middle.
        fold(paper, [(-0.27, 0.25, side * 0.04), (0.27, 0.25, side * 0.04), (0, 0.78, 0)][::side])
    nest.add(paper, 0xEAE2CC, vary=0)
    nest.add(shade, 0xB8B09C, vary=0)


def build_corner_anchor():
    """An anchor for something enormous, propped on its sinker, with a chain to match. It holds a
    paper boat, which has not drifted since."""
    piece = new_piece("cornerAnchor")
    nest = Nest(piece, (-0.2, 0.1, 0.2), (0.22, -0.72, 0))
    rusty = {"info": {"rust": 0.42}}
    nest.add(box(0.15, 1.4, 0.13), STEEL, at=(0, 0.72, 0), **rusty)
    outline = []
    for reach, order in ((0.72, 1), (0.54, -1)):
        arc = [math.radians(-90 + 68 * t / 3) for t in range(-3, 4)][::order]
        # Thicker at the crown, as the inner side is further up.
        up = 0.68 if order > 0 else 0.7
        outline += [(math.cos(a) * reach * 1.0, up + math.sin(a) * reach) for a in arc]
    nest.add(slab(outline, 0.13), STEEL, **rusty)
    for side in (-1, 1):
        fluke = slab(((-0.17, -0.1), (0.17, -0.1), (0.02 * side, 0.26)), 0.07)
        nest.add(fluke, 0xAAB6BE, at=(side * 0.6, 0.5, 0.05), turn=(0, 0, side * -0.32), **rusty)
    nest.add(box(0.92, 0.11, 0.11), TIMBER, at=(0, 1.2, 0.02))
    for side in (-1, 1):
        nest.add(box(0.07, 0.15, 0.15, chamfer=0), FITTINGS, at=(side * 0.42, 1.2, 0.02))
    nest.add(ring(0.13, 0.035, 8, 4), STEEL, at=(0, 1.5, 0.02), turn=(0, math.pi / 2, 0), **rusty)
    piece.add(box(0.8, 0.46, 0.42), CONCRETE, at=(-0.36, 0.23, -0.62), turn=(0.22, 0, 0))
    eye = nest.spot((0.02, 1.62, 0.02))
    boat = Vector((0.68, 0.0, 0.62))
    add_chain(piece, (eye, (0.1, 0.5, -0.86), (0.42, 0.05, -0.72), (0.86, 0.05, -0.35), (0.62, 0.05, 0.05), (0.84, 0.05, 0.3), (0.98, 0.2, 0.52)), 0.17)
    add_paper_boat(piece, boat, 0.3, 0.72)
    return piece


# The boat.

BOAT = 1.95


def hull_at(t, around):
    """A point on the hull of the boat, keel up: `t` from the stern to the bow, `around` from the
    gunwale (0) to the keel (1), on the side of +z."""
    wide = 0.5 * (1 - max(0, (t - 0.45) / 0.55) ** 2.2) * (0.8 + 0.2 * min(1, t / 0.4))
    tall = 0.56 - 0.12 * max(0, (t - 0.7) / 0.3) ** 2
    a = around * math.pi / 2
    return Vector(((t - 0.5) * BOAT, 0.03 + tall * math.sin(a) ** 0.9, wide * math.cos(a) ** 0.75 if around < 1 else 0))


def build_corner_boat():
    """A rowing boat moored upside down, with its oars out and its name the right way up. Whoever
    lives under it has left their boots at the door."""
    piece = new_piece("cornerBoat")
    nest = Nest(piece, (0, 0, -0.12), (0.2, 0, 0))
    colors = (TEAL, CREAM, CORAL, 0xC2705F)
    count, stations = len(colors), 7
    for side in (1, -1):
        for n, color in enumerate(colors):
            bm = bmesh.new()
            rows = []
            for i in range(stations + 1):
                t = i / stations
                # Each board stands out over the next, as they overlap.
                low, high = hull_at(t, n / count), hull_at(t, (n + 1) / count)
                lip = Vector((0, 0.01, 0.028 if t < 0.95 else 0.012))
                rows.append([bm.verts.new(Vector((p.x, p.y, p.z * side))) for p in (low, low + lip, high)])
            for here, there in zip(rows, rows[1:]):
                for j in range(2):
                    corners = (here[j], there[j], there[j + 1], here[j + 1])
                    bm.faces.new(corners[::side])
            nest.add(bm, color, vary=0.05)
    # The transom, the keel with its skeg, and the rail around the edge.
    ends = [hull_at(0, i / count) for i in range(count + 1)]
    outline = [(p.z, p.y) for p in ends] + [(-p.z, p.y) for p in ends[-2::-1]]
    nest.add(slab(outline, 0.05), CREAM, at=(-BOAT / 2, 0, 0), turn=(-math.pi / 2, 0, 0))
    for a, b in ((0.02, 0.5), (0.5, 0.8), (0.8, 0.99)):
        start, end = hull_at(a, 1), hull_at(b, 1)
        nest.add(line([start, end], 0.04), TIMBER)
    skeg = slab(((-0.95, 0.5), (-0.4, 0.5), (-0.55, 0.62), (-0.95, 0.74)), 0.05)
    nest.add(skeg, TIMBER)
    for side in (1, -1):
        rail = [hull_at(i / 5, 0) for i in range(6)]
        nest.add(line([(p.x, 0.045, side * (p.z + 0.03)) for p in rail], 0.035), TIMBER)
        # Oars, ready to row.
        lock, tip = Vector((0.05, 0.12, side * 0.55)), Vector((-0.3, 0.05, side * 0.86))
        nest.add(line([lock, tip], 0.024), 0xA8957A)
        nest.add(ring(0.045, 0.014, 6, 3), STEEL, at=lock, turn=(0.6, math.pi / 2, 0))
        way = tip - lock
        nest.add(box(0.13, 0.025, 0.3, chamfer=0), CREAM, at=tip + way.normalized() * 0.12, turn=(math.atan2(way.x, way.z), 0.1, 0))
    # Its name, on a board on its side, for people who stand on the ground.
    nest.add(box(0.62, 0.2, 0.03, chamfer=0), CREAM, at=(0.32, 0.28, 0.515), turn=(0.13, -0.32, 0))
    nest.add(write((3, 1, 4, 0), 0.11), 0x5A6A72, at=(0.323, 0.285, 0.535), turn=(0.13, -0.32, 0), vary=0)
    # Moored to a bollard, tightly.
    post = Vector((0.9, 0, 0.6))
    piece.add(cylinder(0.13, 0.1, 0.34, 8), STEEL, at=post + Vector((0, 0.17, 0)), info={"rust": 0.4})
    piece.add(cylinder(0.15, 0.13, 0.07, 8), STEEL, at=post + Vector((0, 0.37, 0)), info={"rust": 0.4})
    piece.add(ring(0.12, 0.028, 8, 3), ROPE, at=post + Vector((0, 0.26, 0)))
    piece.add(line([nest.spot((0.95, 0.2, 0)), post + Vector((0.02, 0.27, -0.1))], 0.024), ROPE)
    # Boots, side by side.
    for x in (-0.66, -0.5):
        piece.add(box(0.11, 0.24, 0.12), MUSTARD, at=(x, 0.12, 0.66), turn=(0.08, 0, 0), vary=0.02)
        piece.add(box(0.11, 0.1, 0.16, chamfer=0), MUSTARD, at=(x + 0.012, 0.05, 0.78), turn=(0.08, 0, 0), vary=0.02)
    return piece


# The Bloom.


def build_bloom_growth():
    """The Bloom breaking through the ground: slabs of the quay pushed up, fronds, and bulbs on
    stalks. One of the bulbs has been looking at the signal lamps."""
    piece = new_piece("bloomGrowth")
    rng = piece.random
    for i, (a, far, size) in enumerate(((0.3, 0.6, 0.42), (1.45, 0.56, 0.36), (2.6, 0.6, 0.44), (3.9, 0.58, 0.4), (5.2, 0.6, 0.38))):
        piece.add(box(size, 0.09, size * 0.75, chamfer=0), CONCRETE, at=(math.cos(a) * far, 0.09, math.sin(a) * far), turn=(math.pi / 2 - a, -0.42, rng.uniform(-0.1, 0.1)), vary=0.08)
    for x, z, size, n in ((0, 0, 0.42, 0), (0.28, 0.2, 0.26, 1), (-0.3, 0.12, 0.28, 1), (0.02, 0.36, 0.2, 2), (-0.05, -0.32, 0.27, 0)):
        piece.add(scaled(ball(size), 1, 0.6, 1), BLOOM[n], at=(x, 0.05, z), turn=(rng.uniform(0, 3), 0, 0), vary=0.08)
    for i in range(6):
        a = math.tau * i / 6 + rng.uniform(-0.2, 0.2)
        foot = (math.cos(a) * 0.15, 0.2, math.sin(a) * 0.15)
        frond = leaf(rng.uniform(0.55, 0.75), 0.22, 0.75)
        piece.add(frond, BLOOM[1 + i % 2], at=foot, turn=(math.pi / 2 - a, -0.5, 0), vary=0.1, sway=Sway(foot, 0.1, 0.5))
    for x, z, tall, size, copy in ((0.04, -0.1, 1.05, 0.15, False), (-0.34, 0.12, 0.72, 0.12, False), (0.36, 0.16, 0.8, 0.11, True)):
        foot = Vector((x * 0.3, 0.15, z * 0.3))
        sway = Sway(foot, 0.08, 0.45)
        tip = Vector((x, tall, z))
        piece.add(line([foot, Vector((x * 0.9, tall * 0.5, z * 0.6)), tip], 0.035, 4), BLOOM[0], sway=sway)
        if copy:
            piece.add(lathe(((size * 0.8, 0), (size, 0.06), (size, 0.18), (size * 0.5, 0.28)), 6), BLOOM_LIT, at=tip, glow=0.9, sway=sway)
            for y in (0.06, 0.18):
                piece.add(cylinder(size * 1.1, size * 1.1, 0.02, 6, chamfer=0), BLOOM[0], at=tip + Vector((0, y, 0)), sway=sway)
            piece.add(cylinder(size * 0.65, size * 0.35, 0.06, 6, chamfer=0), BLOOM[2], at=tip + Vector((0, 0.3, 0)), sway=sway)
        else:
            piece.add(lathe(((size * 0.5, -size * 0.7), (size, 0), (size * 0.72, size * 0.75), (0.01, size * 1.15)), 6), BLOOM_LIT, at=tip, glow=0.9, sway=sway)
            piece.add(lathe(((0.03, -size), (size * 0.85, -size * 0.3)), 5), BLOOM[2], at=tip, sway=sway)
    for x, z in ((0.5, 0.42), (-0.52, 0.36), (0.12, 0.6)):
        piece.add(ball(0.06), BLOOM_LIT, at=(x, 0.17, z), glow=0.8)
    piece.mark("light", (0, 0.9, 0.1))
    return piece


# The chest.

CHEST_WIDTH, CHEST_DEPTH, CHEST_HEIGHT = 1.3, 0.8, 0.48
LID_RISE = 0.33


def vault(length, grow=0.0, hollow=0.0):
    """The lid: half an oval along x. Hollow, it is a bent board without ends."""
    half, rise = CHEST_DEPTH / 2 + grow, LID_RISE + grow
    angles = [math.pi * i / 6 for i in range(7)]
    outline = [(math.cos(a) * half, math.sin(a) * rise) for a in angles]
    if hollow:
        outline += [(math.cos(a) * (half - hollow), math.sin(a) * (rise - hollow)) for a in angles[::-1]]
    return slab(outline, length)


def add_chest(piece, lid, hollow):
    """What the closed and the open chest have in common. `lid` is the lid's frame, from its hinge."""
    width, depth, height = CHEST_WIDTH, CHEST_DEPTH, CHEST_HEIGHT
    base = 0.08
    for x in (-0.5, 0.5):
        for z in (-0.27, 0.27):
            piece.add(cylinder(0.055, 0.085, 0.1, 6, chamfer=0), FITTINGS, at=(x, 0.05, z))
    for z in (-1, 1):
        for i, color in enumerate((0xC86450, 0xD4705C)):
            piece.add(box(width, height / 2 - 0.005, 0.07, chamfer=0.012), color, at=(0, base + height * (i + 0.5) / 2, z * (depth / 2 - 0.035)), vary=0.04)
    for x in (-1, 1):
        piece.add(box(0.07, height, depth - 0.14, chamfer=0), 0xCE6A58, at=(x * (width / 2 - 0.035), base + height / 2, 0))
        # A rope to carry it by.
        points = [(x * 0.65, 0.42, -0.16), (x * 0.72, 0.3, -0.08), (x * 0.72, 0.3, 0.08), (x * 0.65, 0.42, 0.16)]
        piece.add(line(points, 0.022, 3), ROPE)
    for x in (-0.45, 0.45):
        piece.add(box(0.11, height + 0.01, 0.03, chamfer=0), FITTINGS, at=(x, base + height / 2, depth / 2 + 0.008))
        lid.add(vault(0.11, 0.02, hollow and 0.05), FITTINGS, at=(x, 0, depth / 2), turn=(-math.pi / 2, 0, 0))
    lid.add(vault(width + 0.02, 0, hollow), 0xDA7864, at=(0, 0, depth / 2), turn=(-math.pi / 2, 0, 0), vary=0)
    lid.add(box(width + 0.05, 0.05, 0.03, chamfer=0), FITTINGS, at=(0, 0.02, depth + 0.012))
    piece.add(box(0.24, 0.24, 0.05), FITTINGS, at=(0, 0.42, depth / 2 + 0.02))
    piece.add(box(0.04, 0.1, 0.01, chamfer=0), 0x4A4A50, at=(0, 0.41, depth / 2 + 0.048))


def build_harbour_chest():
    """A sailor's chest that the sea never quite left: through the porthole in its lid one sees that
    it is still full, and that somebody lives there."""
    piece = new_piece("harbourChest")
    lid = Nest(piece, (0, 0.08 + CHEST_HEIGHT, -CHEST_DEPTH / 2))
    add_chest(piece, lid, 0)
    window = Nest(lid, (0, 0.27, CHEST_DEPTH / 2 + 0.2), (0, 0.5, 0))
    window.add(cylinder(0.27, 0.25, 0.09, 10, chamfer=0), FITTINGS, at=(0, 0.02, 0))
    window.add(cylinder(0.195, 0.195, 0.02, 10, chamfer=0), SEA_LIGHT, at=(0, 0.07, 0), glow=0.8)
    fish = Nest(window, (0.0, 0.085, 0.01), (0.25, -math.pi / 2, 0))
    add_fish(fish, (0.02, 0, 0), 0.3, CORAL)
    piece.mark("light", (0, 1.05, 0.35))
    return piece


def build_harbour_chest_open():
    """The same chest with its lid thrown back, full to the brim, and its tenant out for some air."""
    piece = new_piece("harbourChestOpen")
    lid = Nest(piece, (0, 0.08 + CHEST_HEIGHT, -CHEST_DEPTH / 2), (0, -1.75, 0))
    add_chest(piece, lid, 0.05)
    for x in (-1, 1):
        lid.add(vault(0.05, -0.03), 0xCE6A58, at=(x * 0.62, 0, CHEST_DEPTH / 2), turn=(-math.pi / 2, 0, 0))
    lid.add(cylinder(0.22, 0.22, 0.03, 10, chamfer=0), FITTINGS, at=(0, 0.24, CHEST_DEPTH / 2 + 0.1), turn=(0, 0.35, 0))
    top = 0.08 + CHEST_HEIGHT - 0.06
    piece.add(box(CHEST_WIDTH - 0.13, 0.02, CHEST_DEPTH - 0.13, chamfer=0), SEA_LIGHT, at=(0, top, 0), glow=0.6)
    for radius in (0.24, 0.13):
        piece.add(ring(radius, 0.014, 9, 3), 0xF2F6EA, at=(0.16, top + 0.012, 0.04), glow=1.0)
    swing = Sway((0.12, top, 0.05), 0.2, 0.5, stiff=True)
    add_fish(piece, (0.12, 0.98, 0.1), 0.42, CORAL, turn=(0.15, -0.75, 0.35), sway=swing)
    for x, y in ((0.0, 0.78), (0.05, 0.66)):
        piece.add(ball(0.028), 0xF4F2E2, at=(x, y, 0.08), glow=0.9, sway=swing)
    piece.mark("light", (0, 0.95, 0.3))
    return piece


PIECES = [
    build_signal_lamp,
    build_corner_nets,
    build_corner_crates,
    build_corner_buoys,
    build_corner_anchor,
    build_corner_boat,
    build_bloom_growth,
    build_harbour_chest,
    build_harbour_chest_open,
]
