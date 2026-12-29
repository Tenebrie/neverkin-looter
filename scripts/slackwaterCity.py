"""The rest of the Barges around Slackwater Row, for `npm run models:slackwater`: neighbouring blocks of
one large floating city, across canals choked with the Bloom. Vessels that were moored side by side for
so long that they grew together, decked over, with homes stacked on them.

Nobody walks there. The stretches are quieter than the town: greyer and darker, with windows as their
light. What shows from across the water is large: storeys that lean on each other, ridges that sag, and walls that are damp
below and bleached above. Each reaches from edge to edge with its hulls, so that they stand side by side as one city. The
origin is in the middle of the footprint, with the deck of the town at y = 0.
"""

import math

import bmesh
from mathutils import Matrix, Vector

from slackwaterConduit import Nest, bar, prism, scaled
from slackwaterDecks import BLOOM, add_bloom, blot, wet_deck_edge
from slackwaterKit import (
    IRON,
    ROPE,
    Piece,
    Sway,
    ball,
    cover,
    cut,
    facing_up,
    line,
    mix,
    ramp,
    ring,
    rgb,
    sag,
    steps,
    value_noise,
)
from slackwaterTrades import loft
from wornBuildings import add_bush, add_moss, add_ribbons, block, drop_unseen, get_strength, pin, quad, start_building, warped
from wornFerry import add_plates
from wornRoofs import add_crate_of_plants, add_parasol, add_upturned_boat
from wornShapes import add_lashing, crooked

KEEL = -1.0

# Walls, roofs and decks, all of them greyer than anything in the town.
SLATE = 0x6D7D8E
MOSS = 0x6F7F74
CLAY = 0x8F7165
SAND = 0x988D7B
PLUM = 0x7D6E82
FOG = 0x8D98A1
TEAL = 0x5F8489
WALLS = (SLATE, MOSS, CLAY, SAND, PLUM, FOG, TEAL)
TIN = 0x8A97A5
TARPAPER = 0x737686
RUSTED = 0x916E5F
BOARDS = (0x847A70, 0x8C8074, 0x7C7874)
TRIM = 0x9D9886
LEAF = (0x5A8658, 0x6A9260, 0x4E7A58)
# Greener than what grows in the shade, as it is next to a lit window.
BRIGHT_LEAF = ((0.38, 0.56, 0.32), (0.45, 0.61, 0.35), (0.33, 0.50, 0.32))
BLOSSOMS = (0xD8705C, 0xE0B850, 0xD8D0C0, 0xB080B8, None)
LIGHTS = (0xFFAA4E, 0xFFB868, 0xF09448)


def paint_city(piece, part, at, normal, color, _middle):
    """Large patches of old paint, bleached towards the eaves, with damp that rises from below."""
    info = piece.infos[part]
    if "eaves" in info:
        # Water stays along the lower edge of every sheet.
        low, high = info["eaves"]
        share = (at - low).dot(high - low) / (high - low).length_squared
        color = tuple(min(1, c * (1 + 0.08 * value_noise(at, 0.5, 8))) for c in color)
        return mix(color, rgb(RUSTED), 0.55 * ramp(0.45, 0.0, share) * info["worn"])
    if "wall" not in info:
        return color
    foot = info["wall"]
    color = tuple(min(1, c * (1.03 + 0.24 * value_noise(at, 0.6, 5))) for c in color)
    if foot > -1:
        color = tuple(min(1, c * (0.9 + 0.2 * ramp(foot + 0.4, foot + 2.2, at.y))) for c in color)
    return mix(color, rgb(0x3C4444), 0.45 * ramp(foot + 0.9, foot, at.y + 0.3 * value_noise(at, 0.9, 2)))


def weather_city(piece, part, at, _normal):
    foot = piece.infos[part].get("wall", -9)
    return get_strength(piece, part, 0.6), 0.5 * ramp(foot + 0.8, foot, at.y) if foot > -5 else 0.0


# What each colour is on: sheets of steel, or boards. Roofs are of steel, or of cloth that was tarred.
STEEL_WALLS = (SLATE, FOG, TEAL)
CLOTH_ROOFS = (TARPAPER,)


def get_wall(color):
    return "metal" if color in STEEL_WALLS else "wood"


def get_cover(color):
    return "canvas" if color in CLOTH_ROOFS else "metal"


HULLS = ((0.46, 0.56, 0.60), (0.72, 0.68, 0.60), (0.68, 0.63, 0.55), (0.62, 0.42, 0.36))
PARASOL = ((0.74, 0.62, 0.40), (0.72, 0.68, 0.60))
CREAM_BOARD = (0.62, 0.55, 0.44)


def start(name):
    return start_building(name, paint_city, weather_city, ground=None)


def brighten(color, by):
    return tuple(min(1, c * by) for c in rgb(color))


def open_below(shape):
    """A sheet without its underside, for what lies on a roof that draws its shadow."""
    shape.normal_update()
    bmesh.ops.delete(shape, geom=[face for face in shape.faces if face.normal.y < -0.7], context="FACES")
    return shape


def give_way(width, across, deep=0.09):
    """How far a roof has sunk at a place across its width."""
    return deep * max(0.0, 1 - (2 * across / width) ** 2)


# The ground: hulls side by side, decked over.


def add_hull_deck(piece, left, right, back, front, top, hull, deck, along_x=True, tyres=()):
    """A vessel's hull with straight sides, and boards or plates on it, up to `top`."""
    width, depth = right - left, front - back
    x, z = (left + right) / 2, (back + front) / 2
    side = block(width, top - KEEL, depth)
    cut(side, 0, steps(-width / 2, width / 2, 2.4), lambda face: abs(face.normal.z) > 0.9)
    cut(side, 1, [0.25], lambda face: abs(face.normal.y) < 0.1)
    piece.add(side, hull, at=(x, (top + KEEL) / 2, z), info={"wall": -0.75}, vary=0.04, surface="metal")
    # A rubbing strake along the canal, on both sides, for those that get turned around.
    for edge in (front + 0.03, back - 0.03):
        piece.add(block(width - 0.05, 0.12, 0.08), TRIM if hull != SAND else CLAY, at=(x, top - 0.14, edge), vary=0.1, surface="wood")
    # In a few wide strips, each of its own boards.
    count = 3
    for i in range(count):
        share = (i + 0.5) / count - 0.5
        strip = block(width - 0.02, 0.05, depth / count - 0.012) if along_x else block(width / count - 0.012, 0.05, depth - 0.02)
        at = (x, top + 0.015, z + share * (depth - 0.02)) if along_x else (x + share * width, top + 0.015, z)
        piece.add(strip, deck, at=at, vary=0.06, info={"wall": -9}, surface="wood")
    for tyre in tyres:
        piece.add(ring(0.27, 0.095, 7, 3), 0x35363C, at=(tyre, top - 0.42, front + 0.1), turn=(0, math.pi / 2, 0.1))
        bar(piece, (tyre, top - 0.18, front + 0.1), (tyre, top + 0.04, front - 0.02), 0.016, ROPE, sides=3)


# Homes.


def pane(width, height):
    """What lies on something else, and is only ever seen from the front."""
    return quad([(-width / 2, -height / 2, 0), (width / 2, -height / 2, 0), (width / 2, height / 2, 0), (-width / 2, height / 2, 0)])


def plank(width, height, depth):
    """On a wall: a box without its back."""
    shape = block(width, height, depth)
    bmesh.ops.delete(shape, geom=[face for face in shape.faces if face.normal.z < -0.9], context="FACES")
    return shape


def add_window(nest, x, y, z, width=0.55, height=0.6, lit=True):
    """A window on a wall that faces south at `z`: a frame, a pane, and a bar or a curtain."""
    rng = nest.piece.random
    nest.add(plank(width + 0.13, height + 0.13, 0.05), TRIM, at=(x, y, z + 0.02))
    color = rng.choice(LIGHTS) if lit else 0x2C3844
    nest.add(pane(width, height), color, at=(x, y, z + 0.06), glow=rng.uniform(0.6, 1.0) if lit else 0)
    if lit and rng.random() < 0.5:
        side = rng.choice((-1, 1))
        cloth = rng.choice((0xA8644C, 0xA88A5C, 0x7C6A84))
        nest.add(pane(width * 0.36, height - 0.01), cloth, at=(x + side * width * 0.31, y, z + 0.072), glow=0.4)
    else:
        nest.add(pane(0.045, height - 0.01), TRIM, at=(x, y, z + 0.07))
    nest.add(plank(width + 0.2, 0.05, 0.13), TRIM, at=(x, y - height / 2 - 0.05, z + 0.068), turn=(0, 0, rng.uniform(-0.02, 0.02)))
    if width > 0.45:
        add_to_window(nest, x, y, z, width, height)


SHUTTERS = (0x5F8E92, 0x9A6A58, 0x8A9A6C, 0xA8905C, 0x7F8FA6)


def add_to_window(nest, x, y, z, width, height):
    """What people have around it: shutters, of which one has come loose, a box of flowers, or a scrap of steel against the rain."""
    rng = nest.piece.random
    color, kind = rng.choice(SHUTTERS), rng.random()
    if kind < 0.36:
        for side in (-1, 1) if kind < 0.2 else (rng.choice((-1, 1)),):
            loose = rng.uniform(0.05, 0.16) if side > 0 else rng.uniform(-0.03, 0.03)
            hinge = Nest(nest.piece)
            hinge.matrix = nest.matrix @ Nest(None, (x + side * (width / 2 + 0.07), y, z + 0.05), (side * -rng.uniform(0.15, 0.7), 0, -loose)).matrix
            hinge.add(plank(width * 0.46, height + 0.1, 0.035), color, at=(side * width * 0.23, 0, 0), vary=0.08, surface="wood")
            for h in (-0.28, 0.24):
                hinge.add(pane(width * 0.42, 0.06), TRIM, at=(side * width * 0.23, h * height, 0.022), vary=0.1)
    if 0.36 < kind < 0.58:
        nest.add(plank(width + 0.1, 0.13, 0.18), BOARDS[1], at=(x, y - height / 2 - 0.02, z + 0.17), turn=(0, 0, rng.uniform(-0.05, 0.05)), surface="wood")
        for dx in (-0.25, 0.25):
            add_bush(nest.piece, nest.spot((x + dx * width, y - height / 2 + 0.04, z + 0.18)), 0.18, rng.choice(BLOSSOMS), 3, 1, BRIGHT_LEAF)
    if kind > 0.72:
        nest.add(warped(width + 0.35, 0.025, 0.42, rng, 0.06, 0.0, 0.03, 2, 1), rng.choice((*SHUTTERS, TIN)), at=(x, y + height / 2 + 0.16, z + 0.2), turn=(0, 0.45, rng.uniform(-0.07, 0.07)), surface="metal")


def add_balcony(nest, x, y, z, width):
    """Boards on two beams that nobody has asked about, a rail that ends early, and whatever has no room inside."""
    rng = nest.piece.random
    deep = 0.62
    for side in (-1, 1):
        nest.add(block(0.08, 0.1, deep + 0.12), BOARDS[0], at=(x + side * (width / 2 - 0.15), y - 0.07, z + deep / 2), surface="wood")
        nest.add(line([(x + side * (width / 2 - 0.15), y - 0.08, z + deep), (x + side * (width / 2 - 0.15), y - 0.55, z + 0.02)], 0.03, 3), BOARDS[2])
    for i in range(2):
        nest.add(warped(deep / 2 - 0.012, 0.045, width + rng.uniform(-0.05, 0.22), rng, 0.03, 0.02, 0.02, 1, 2), rng.choice(BOARDS), at=(x + rng.uniform(-0.05, 0.05), y, z + deep * (i + 0.5) / 2), turn=(math.pi / 2, 0, 0), vary=0.12, surface="wood")
    posts = [x - width / 2 + 0.05, x + rng.uniform(-0.1, 0.1), x + width / 2 - 0.05]
    tops = []
    for post in posts:
        tops.append(Vector((post + rng.uniform(-0.05, 0.05), y + rng.uniform(0.62, 0.78), z + deep + rng.uniform(-0.03, 0.05))))
        nest.add(line([(post, y, z + deep - 0.05), tops[-1]], 0.03, 3), BOARDS[0])
    nest.add(line([tops[0] - Vector((0.1, 0, 0)), tops[1], tops[2] + Vector((0.12, 0.02, 0))], 0.032, 3), TRIM)
    kind = rng.random()
    if kind < 0.55:
        cloth = rng.choice((0xB8664E, 0x5F8E92, 0xC09A58, 0x8E7AA0))
        a, b = tops[0].lerp(tops[1], 0.15), tops[0].lerp(tops[1], 0.9)
        for way in (1, -1):
            rug = bmesh.new()
            corners = [a, b, b + Vector((0.02, -0.52, 0.08)), a + Vector((-0.02, -0.44, 0.08))]
            rug.faces.new([rug.verts.new(corner + Vector((0, 0.03, 0.035 + 0.004 * way))) for corner in corners[:: -way]])
            nest.add(rug, cloth, surface="canvas")
    if kind > 0.3:
        nest.add(pin(0.13, 0.24, 7, 0.16), CLAY, at=(x + width * 0.3, y + 0.14, z + deep * 0.5), surface="canvas")
        add_bush(nest.piece, nest.spot((x + width * 0.3, y + 0.26, z + deep * 0.5)), 0.24, rng.choice(BLOSSOMS), 5, 2, BRIGHT_LEAF)


def add_door(nest, x, y, z, color, lit=False):
    nest.add(block(0.96, 2.0, 0.05), TRIM, at=(x, y + 1.0, z + 0.02))
    nest.add(block(0.8, 1.9, 0.05), color, at=(x, y + 0.95, z + 0.04), surface="wood")
    if lit:
        nest.add(block(0.42, 0.42, 0.02), LIGHTS[0], at=(x, y + 1.45, z + 0.07), glow=0.9)
    nest.add(block(0.06, 0.06, 0.05), 0xC0AC74, at=(x + 0.29, y + 0.92, z + 0.09))


def add_wall_windows(nest, width, y, height, z, count, lit, door=None, faces=1):
    """`count` places along a wall, with windows in them, lit where `lit` says so, and a door at one."""
    face = Nest(nest.piece)
    face.matrix = nest.matrix if faces > 0 else nest.matrix @ Nest.rotate((math.pi, 0, 0))
    for i in range(count):
        x = width * ((i + 0.5) / count - 0.5)
        if i == door:
            add_door(face, x, y, z, nest.piece.random.choice((TEAL, CLAY, 0x86704C)), lit=i in lit)
        else:
            add_window(face, x, y + min(1.45, height * 0.58), z, lit=i in lit, width=min(0.75, width / count * 0.55))


def add_house(piece, x, z, width, depth, y, storeys, color, roof, turn=0.0, both=False):
    """Storeys on top of each other, each `(height, windows, lit, door)`, and a roof. Returns the frame of
    the roof, its floor at 0."""
    top = Nest(piece, (x, y, z), (turn, 0, 0))
    rng = piece.random
    up = 0.0
    for level, (height, count, lit, door) in enumerate(storeys):
        # Every storey was added by somebody else, and leans its own way, on what was there.
        nest = Nest(piece)
        nest.matrix = top.matrix @ Nest.rotate((0, 0, rng.uniform(0.014, 0.034) * rng.choice((-1, 1))))
        w, d = width - 0.12 * level, depth - 0.12 * level
        shade = color if level == 0 else rng.choice(WALLS)
        # A little into the one below, so that no gap opens where they lean apart.
        wall = block(w, height + 0.06, d)
        cut(wall, 0, [0], lambda face: abs(face.normal.z) > 0.9)
        cut(wall, 1, [-height * 0.2], lambda face: abs(face.normal.y) < 0.1)
        nest.add(wall, shade, at=(0, height / 2 - 0.03, 0), info={"wall": y + up}, vary=0.05, surface=get_wall(shade))
        for corner in (-1, 1):
            nest.add(plank(0.09, height - 0.012, 0.11), TRIM, at=(corner * w / 2, height / 2 - 0.006, d / 2), surface="wood")
        add_wall_windows(nest, w, 0, height, d / 2, count, lit, door)
        if both:
            add_wall_windows(nest, w, 0, height, d / 2, max(1, count - 2), lit[:1], None, faces=-1)
        up += height
        if level < len(storeys) - 1:
            nest.add(block(w + 0.12, 0.1, d + 0.12), TRIM, at=(0, height, 0), vary=0.12, surface="wood")
        elif level and w > 2.6:
            wide = rng.uniform(1.2, 1.7)
            add_balcony(nest, rng.choice((-1, 1)) * (w - wide) * rng.uniform(0.2, 0.45), 0.2, d / 2, wide)
        # Boards over what the winter broke.
        for i in range(1):
            board = warped(0.16, 0.03, rng.uniform(0.6, 1.1), rng, 0.03, 0.0, 0.03, 1, 1)
            board.transform(Matrix.Rotation(math.pi / 2, 4, "X"))
            board.transform(Matrix.Rotation(math.pi / 2 + rng.uniform(-0.2, 0.2), 4, "Z"))
            side = rng.choice((-1, 1))
            nest.add(board, rng.choice(BOARDS), at=(side * w * 0.3, height * (0.26 if i else 0.9) + rng.uniform(-0.04, 0.04), d / 2 + 0.035 + 0.02 * i), vary=0.12, surface="wood")
        top.matrix = nest.matrix @ Matrix.Translation((0, height, 0))
    kind, cover = roof
    ROOFS[kind](top, width - 0.12 * (len(storeys) - 1), depth - 0.12 * (len(storeys) - 1), cover)
    return top


def add_flat_roof(top, width, depth, color):
    """Tarred sheets behind a low edge, where people keep what has no other place. They are the largest flat things in sight, so
    they stay darker and calmer than any floor in town."""
    slab = block(width + 0.16, 0.08, depth + 0.16)
    cut(slab, 0, steps(-width / 2, width / 2, 1.7), facing_up)
    cut(slab, 2, [0], facing_up)
    top.add(slab, color, at=(0, 0.04, 0), info={"wall": -9}, vary=0.04, surface=get_cover(color))
    rng = top.piece.random
    count = max(2, round(width / 1.15))
    for i in range(count):
        strip = open_below(warped(width / count + 0.1, 0.022, depth + rng.uniform(-0.12, 0.02), rng, 0.09, 0.0, 0.03, 1, 3))
        shade = brighten(color, rng.uniform(0.8, 0.98)) if rng.random() < 0.75 else brighten(rng.choice((TEAL, MOSS, SAND)), 0.8)
        top.add(strip, shade, at=(width * ((i + 0.5) / count - 0.5), 0.1 + 0.052 * (i % 2), 0), turn=(rng.uniform(-0.02, 0.02), 0, 0), info={"wall": -9, "strength": 0.25}, surface=get_cover(color))
    for side in (-1, 1):
        # A low edge of whatever boards there were.
        share = rng.uniform(0.35, 0.65)
        for part, (start, end) in enumerate(((0, share), (share, 1))):
            long = (end - start) * (width + 0.24)
            top.add(warped(0.09, 0.2 + rng.uniform(-0.04, 0.09), long + 0.05, rng, 0.05, 0.0, 0.0, 1, 2), TRIM, at=((start + end - 1) / 2 * (width + 0.24), 0.11, side * (depth / 2 + 0.06 + 0.012 * part)), turn=(math.pi / 2, 0, rng.uniform(-0.02, 0.02)), vary=0.12, surface="wood")
        top.add(block(0.09, 0.19, depth + 0.02), TRIM, at=(side * (width / 2 + 0.06), 0.1, 0), vary=0.1, surface="wood")
    for _ in range(2):
        add_moss(top.piece, top.spot((rng.uniform(-0.45, 0.45) * width, 0.12, rng.choice((-0.44, 0.42)) * depth)), rng.uniform(0.05, 0.09))


def add_slope(top, width, near, far, color):
    """A sheet of roof between two edges, as (y, z), with ribs, and a patch of another colour."""
    (ay, az), (by, bz) = near, far
    long = math.hypot(ay - by, az - bz) + 0.12
    slope = math.atan2(by - ay, az - bz)
    sheet = Nest(top.piece)
    sheet.matrix = top.matrix @ Nest(None, (0, (ay + by) / 2, (az + bz) / 2), (0, slope, 0)).matrix

    def lay(shape, shade, at=(0, 0, 0), yaw=0.0, **look):
        """On the slope, sunk with it: most at the ridge, and not at all along the eaves, where walls carry it."""
        if look.get("surface"):
            cover(shape, top.piece.starts)
        shape.transform(Matrix.Translation(at) @ Matrix.Rotation(yaw, 4, "Y"))
        for vert in shape.verts:
            share = min(1.0, max(0.0, vert.co.z / long + 0.5))
            up = (share if ay > by else 1 - share) if ay != by else 0.0
            vert.co.y -= give_way(width, vert.co.x) * up
        sheet.add(shape, shade, **look)

    rng = top.piece.random
    slab = block(width - 0.06, 0.05, long - 0.06)
    cut(slab, 0, [-width / 4, 0, width / 4], lambda _face: True)
    lay(slab, BOARDS[0], surface="wood")
    # Sheets in two courses, the upper one over the lower one, each with its corners up, and none of them ends at the same place.
    down = 1 if ay < by else -1
    count = max(2, round(width / 1.0))
    for row in (0, 1):
        for i in range(count):
            wide, tall = width / count + 0.07, long / 2 + 0.12
            shape = open_below(warped(wide, 0.024, tall, rng, 0.08, 0.0, 0.03, 1, 2))
            shape.transform(Matrix.Rotation(down * -0.035, 4, "X"))
            past = rng.uniform(-0.02, 0.13) if row == 0 else rng.uniform(-0.03, 0.06)
            at = (width * ((i + 0.5) / count - 0.5), 0.055 + 0.052 * (i % 2) + 0.05 * row, down * (long / 4 * (1 if row == 0 else -1) + past))
            odd = rng.random() < 0.12
            shade = rng.choice((RUSTED, FOG, TEAL)) if odd else color
            shade = brighten(shade, rng.uniform(1.05, 1.3) if shade != RUSTED else rng.uniform(1.12, 1.5))
            low, high = (sheet.spot(Vector(at) + Vector((0, 0, down * way * tall / 2))) for way in (1, -1))
            look = {"info": {"eaves": (low, high), "worn": rng.uniform(0.3, 1.0)}, "surface": get_cover(color)}
            lay(shape, shade, at, rng.uniform(-0.03, 0.03), vary=0.1, **look)
    spot = (rng.uniform(-0.3, 0.3) * width, 0.21, rng.uniform(-0.2, 0.2) * long)
    lay(warped(0.75, 0.03, long * 0.45, rng, 0.07, 0.0, 0.0, 1, 1), rng.choice((RUSTED, FOG, TEAL)), spot, top.piece.jitter(0.14), surface="metal")
    # Held down where it rattles.
    lay(block(0.22, 0.1, 0.12), CLAY, (rng.uniform(-0.4, 0.4) * width, 0.17, rng.uniform(-0.3, 0.3) * long), rng.uniform(-1, 1), vary=0.15, surface="canvas")
    return sheet


def sink(shape, width, rise):
    """What is under a roof gives way with it, and stays below it."""
    cut(shape, 0, [-width / 4, 0, width / 4], lambda _face: True)
    for vert in shape.verts:
        vert.co.y -= (give_way(width, vert.co.x) + 0.03) * max(0.0, vert.co.y) / rise


def add_gable_roof(top, width, depth, color, rise=0.85):
    """A ridge from west to east, whose near side faces the camera."""
    ends = prism([(-depth / 2, 0), (depth / 2, 0), (0, rise)], width - 0.1, 0)
    # The outline is (z, y), stood up along x.
    ends.transform(AXES_FROM_SIDE)
    bmesh.ops.translate(ends, verts=ends.verts, vec=(-(width - 0.1) / 2, 0, 0))
    bmesh.ops.recalc_face_normals(ends, faces=ends.faces)
    sink(ends, width, rise)
    top.add(ends, SAND, vary=0.05, surface="wood")
    out = depth / 2 + 0.16
    low = -0.16 * rise / (depth / 2)
    add_slope(top, width + 0.24, (low, out), (rise + 0.03, 0), color)
    # Not as wide, as the two cross in the ridge.
    add_slope(top, width + 0.12, (rise + 0.03, 0), (low, -out), color)
    ridge = block(width + 0.42, 0.07, 0.16)
    cut(ridge, 0, [-width / 4, 0, width / 4], lambda _face: True)
    for vert in ridge.verts:
        vert.co.y -= give_way(width + 0.24, vert.co.x)
    top.add(ridge, TRIM, at=(0, rise + 0.15, 0), turn=(0, 0, top.piece.jitter(0.012)), surface="wood")


def add_shed_roof(top, width, depth, color, rise=0.5):
    """Falls to the south, so that the camera sees all of it."""
    body = prism([(-depth / 2, 0), (depth / 2, 0), (-depth / 2, rise)], width - 0.1, 0)
    body.transform(AXES_FROM_SIDE)
    bmesh.ops.translate(body, verts=body.verts, vec=(-(width - 0.1) / 2, 0, 0))
    bmesh.ops.recalc_face_normals(body, faces=body.faces)
    sink(body, width, rise)
    top.add(body, SAND, vary=0.05, surface="wood")
    add_slope(top, width + 0.22, (0.0, depth / 2 + 0.14), (rise + 0.06, -depth / 2 - 0.1), color)


def add_boat_roof(top, width, depth, color, rise=1.15):
    """A boat, keel up, that has been a roof for longer than it was a boat."""
    stations, arc = 9, 6
    bm = bmesh.new()
    rows = []
    long = width + 0.9
    for i in range(stations + 1):
        t = i / stations * 2 - 1
        # Blunt in the west, pointed in the east.
        full = (1 - max(0, t) ** 2.4) * (1 - 0.25 * max(0, -t) ** 4)
        row = []
        for j in range(arc + 1):
            a = math.pi * j / arc
            row.append(bm.verts.new((t * long / 2, math.sin(a) ** 0.8 * rise * (0.35 + 0.65 * full), math.cos(a) * (depth / 2 + 0.25) * max(full, 0.03))))
        rows.append(row)
    # Planks in strakes, each of its own shade.
    for j in range(arc):
        strake = bmesh.new()
        for here, there in zip(rows, rows[1:]):
            corners = [strake.verts.new(v.co) for v in (here[j], there[j], there[j + 1], here[j + 1])]
            strake.faces.new(corners)
        strake.normal_update()
        for face in list(strake.faces):
            if face.normal.dot(face.calc_center_median() - Vector((face.calc_center_median().x, -0.3, 0))) < 0:
                face.normal_flip()
        top.add(strake, color, info={"wall": -9}, vary=0.1, surface="wood")
    end = bmesh.new()
    corners = [end.verts.new(v.co) for v in rows[0]]
    end.faces.new(corners)
    end.normal_update()
    for face in end.faces:
        if face.normal.x > 0:
            face.normal_flip()
    top.add(end, BOARDS[1], surface="wood")
    keel = [(row[arc // 2].co.x, row[arc // 2].co.y + 0.04, 0) for row in rows]
    top.add(line(keel, 0.07, 4), TRIM, surface="wood")
    bm.free()


# From a side view, (z, y) drawn as an outline and pulled up, to the same thing lying along x.
AXES_FROM_SIDE = Matrix(((0, 1, 0, 0), (0, 0, 1, 0), (1, 0, 0, 0), (0, 0, 0, 1)))
ROOFS = {"flat": add_flat_roof, "gable": add_gable_roof, "shed": add_shed_roof, "boat": add_boat_roof}


# Life on the roofs. Everything stands on a frame's floor, at y = 0.


def add_pipe(top, x, z, y=0.0, tall=0.8):
    """In three lengths, none of which goes on where the last one ended."""
    rng = top.piece.random
    knees = [Vector((x, y, z))]
    for share in (0.4, 0.72, 1.0):
        knees.append(Vector((x + rng.uniform(-0.06, 0.06), y + (tall + 0.25) * share, z + rng.uniform(-0.03, 0.03))))
    for i, (low, high) in enumerate(zip(knees, knees[1:])):
        top.add(line([low, high + (high - low).normalized() * 0.03], 0.095 - 0.008 * i, 6), (0x74747A, 0x8A6A58, 0x84888C)[i], surface="metal", smooth=True)
    top.add(pin(0.18, 0.12, 7, 0.03), 0x8A7A70, at=knees[-1] + Vector((0.02, 0.1, 0)), turn=(0, 0.1, rng.uniform(-0.25, 0.25)), surface="metal")


def add_tank(top, x, z, color=TEAL):
    """Rain water, on legs."""
    for dx in (-0.36, 0.36):
        for dz in (-0.36, 0.36):
            top.add(block(0.07, 0.5, 0.07), IRON, at=(x + dx, 0.25, z + dz))
    top.add(pin(0.55, 0.85, 10), color, at=(x, 0.92, z), surface="metal", smooth=True)
    top.add(pin(0.57, 0.05, 10), RUSTED, at=(x, 0.95, z))
    top.add(pin(0.6, 0.22, 10, 0.06), TIN, at=(x, 1.45, z), surface="metal")


def add_beds(top, x, z, count, turn=0.0):
    """Boxes of vegetables."""
    rng = top.piece.random
    bed = Nest(top.piece)
    bed.matrix = top.matrix @ Nest(None, (x, 0, z), (turn, 0, 0)).matrix
    for i in range(count):
        at = (i - (count - 1) / 2) * 0.62
        bed.add(block(0.52, 0.24, 1.0), rng.choice(BOARDS), at=(at, 0.2, 0), turn=(rng.uniform(-0.08, 0.08), 0, rng.uniform(-0.03, 0.03)), vary=0.12, surface="wood")
        for dz in (-0.26, 0.24):
            add_bush(top.piece, bed.spot((at + rng.uniform(-0.06, 0.06), 0.28, dz)), rng.uniform(0.25, 0.33), rng.choice(BLOSSOMS) if dz > 0 else None, 4, 1, BRIGHT_LEAF)


def add_washing(top, start, end, tall=1.5):
    """A line between two poles, with sheets and shirts in washed-out colours."""
    rng = top.piece.random
    a, b = Vector((start[0], tall, start[1])), Vector((end[0], tall, end[1]))
    for foot in (a, b):
        top.add(line([(foot.x, 0, foot.z), foot], 0.03, 4), IRON)
    top.add(line(sag(a, b, 0.1, 4), 0.012, 3), ROPE)
    heading = math.atan2(-(b.z - a.z), b.x - a.x)
    length = (b - a).length
    count = max(2, int(length / 0.62))
    for i in range(count):
        at = a.lerp(b, (i + 0.5) / count) - Vector((0, 0.09, 0))
        high = rng.uniform(0.45, 0.8)
        pivot = top.spot(at)
        top.add(
            block(rng.uniform(0.34, 0.5), high, 0.015),
            rng.choice((0x9C9688, 0x747E8C, 0x8A6A68, 0x6C7C70)),
            at=at - Vector((0, high / 2 + 0.004, 0.014 + i % 2 * 0.005)),
            turn=(heading, 0, 0),
            sway=Sway(pivot, 0.12, 0.55),
            vary=0.08,
        )


def add_skylight(top, x, z, width=0.9, depth=0.7):
    top.add(block(width + 0.14, 0.18, depth + 0.14), TRIM, at=(x, 0.17, z))
    for side in (-1, 1):
        top.add(block(width / 2 - 0.05, 0.03, depth), LIGHTS[0], at=(x + side * width / 4, 0.27, z), glow=0.35)
    for dz in (-depth / 6, depth / 6):
        top.add(block(width, 0.04, 0.04), TRIM, at=(x, 0.29, z + dz))


def add_antenna(top, x, z, tall=1.5):
    top.add(line([(x, 0, z), (x, tall, z)], 0.02, 3), 0x7E8288)
    for i in range(3):
        top.add(line([(x - 0.3 + i * 0.06, tall - 0.12 - i * 0.18, z), (x + 0.3 - i * 0.06, tall - 0.12 - i * 0.18, z)], 0.013, 3), 0x7E8288)


def add_gulls(top, spots):
    """Asleep in a row."""
    for x, y, z in spots:
        body = loft([(-0.17, 0.02, 0.02, 0.02), (-0.03, 0, 0.09, 0.085), (0.1, 0.02, 0.07, 0.07), (0.15, 0.05, 0.02, 0.03)], 6)
        top.add(body, 0xB4B6B4, at=(x, y + 0.14, z), vary=0.03)
        top.add(loft([(-0.05, 0, 0.03, 0.03), (0.0, 0, 0.055, 0.05), (0.06, -0.01, 0.015, 0.015)], 5), 0xC4C4BE, at=(x + 0.11, y + 0.25, z), vary=0.02)


def add_panels(top, x, z, count):
    """Solar panels, tilted at a sun that seldom comes."""
    for i in range(count):
        top.add(block(0.72, 0.04, 1.0), 0x7E868E, at=(x + i * 0.8, 0.32, z), turn=(0, 0.38, 0))
        top.add(block(0.64, 0.02, 0.92), 0x3E568A, at=(x + i * 0.8, 0.345, z + 0.005), turn=(0, 0.38, 0))


def add_clutter(top, x, z):
    """A barrel, a crate, and a tarp over something."""
    top.add(pin(0.25, 0.7, 8), 0x566470, at=(x, 0.35, z), surface="metal", smooth=True)
    top.add(block(0.55, 0.45, 0.5), BOARDS[1], at=(x + 0.6, 0.25, z - 0.05), turn=(0.3, 0, 0), surface="wood")
    top.add(pin(0.42, 0.42, 6, 0.2), 0x5C6C64, at=(x + 0.25, 0.21, z + 0.6), turn=(0.4, 0, 0), surface="canvas")


def add_ladder(top, x, z, low, high, lean=0.3):
    for dx in (-0.18, 0.18):
        top.add(line([(x + dx, low, z + lean), (x + dx, high + 0.25, z)], 0.025, 4), BOARDS[1])
    count = int((high - low) / 0.34)
    for i in range(count):
        t = (i + 0.7) / count
        top.add(block(0.36, 0.03, 0.045), BOARDS[1], at=(x, low + (high - low) * t, z + lean * (1 - t)))


def add_quay_lamp(piece, x, z, y, mark=True):
    """On the edge of the canal, for everyone who lives along it."""
    bar(piece, (x, y, z), (x, y + 2.3, z), 0.045, IRON, sides=5)
    bar(piece, (x, y + 2.25, z), (x + 0.35, y + 2.25, z), 0.03, IRON)
    piece.add(pin(0.17, 0.12, 6, 0.05), IRON, at=(x + 0.35, y + 2.18, z))
    piece.add(ball(0.1), LIGHTS[1], at=(x + 0.35, y + 2.05, z), glow=2)
    if mark:
        piece.mark("light", (x + 0.35, y + 2.0, z))


def add_quay_rail(piece, start, end, z, y):
    count = max(1, round((end - start) / 1.3))
    for i in range(count + 1):
        x = start + (end - start) * i / count
        piece.add(block(0.06, 0.75, 0.06), IRON, at=(x, y + 0.37, z))
    bar(piece, (start, y + 0.74, z), (end, y + 0.72, z), 0.026, ROPE, sides=3)


def add_wires(piece, spans):
    for a, b, depth in spans:
        piece.add(line(sag(a, b, depth, 6), 0.014, 3), 0x2C2E34)


def add_roof_bridge(piece, a, b, width=0.7):
    """A plank from one roof to the next."""
    a, b = Vector(a), Vector(b)
    middle, way = (a + b) / 2, b - a
    piece.add(
        block(way.length + 0.3, 0.06, width),
        BOARDS[1],
        surface="wood",
        at=middle,
        turn=(math.atan2(-way.z, way.x), 0, math.asin(way.y / way.length)),
    )
    for side in (-1, 1):
        off = Vector((0, 0, side * width / 2))
        piece.add(line([a + off + Vector((0, 0.5, 0)), middle + off + Vector((0, 0.42, 0)), b + off + Vector((0, 0.5, 0))], 0.016, 3), ROPE)


# The stretches to the north: 14 m wide, 9 m deep, with their quay along the south.


def add_north_base(piece, hulls, tops=(0.1, 0.1, 0.1)):
    """Three hulls from edge to edge. The outer ones end at the same height, wherever they meet."""
    bounds = (-7, *hulls[0], 7)
    colors = hulls[1]
    for i, (left, right) in enumerate(zip(bounds, bounds[1:])):
        front = 4.5 - (0.0, 0.22, 0.08, 0.0)[i % 4]
        add_hull_deck(
            piece, left, right, -4.5, front, tops[i % len(tops)], colors[i], BOARDS[i % 3], along_x=i % 2 == 0,
            tyres=[left + (right - left) * t for t in (0.22, 0.75)],
        )


def build_city_north_plain():
    """The one to use most: homes in two rows, containers, a garden and washing, no landmark."""
    piece = start("cityNorthPlain")
    add_north_base(piece, ((-2.5, 2.3), (0x4C5866, 0x5C5048, 0x66544E)))
    # Along the quay.
    garden = add_house(piece, -5.15, 1.62, 3.5, 3.0, 0.12, [(2.45, 4, (2, 3), 1)], MOSS, ("flat", TARPAPER))
    add_beds(garden, -0.6, -0.2, 3)
    add_pipe(garden, 1.3, -1.0)
    add_ladder(Nest(piece), -6.48, 3.19, 0.12, 2.6)
    stacked = add_house(piece, -1.45, 1.55, 2.9, 2.7, 0.12, [(2.35, 3, (2,), 0), (2.1, 2, (0,), None)], SLATE, ("flat", TIN), turn=0.03)
    add_washing(stacked, (-1.1, 0.5), (1.1, 0.7))
    gable = add_house(piece, 3.2, 1.7, 3.5, 3.0, 0.12, [(2.4, 3, (0, 1), 2)], CLAY, ("gable", TIN))
    add_gulls(gable, [(-1.1, 1.0, 0), (-0.5, 1.0, 0)])
    add_pipe(gable, 1.1, -0.7, 0.4)
    shed = add_house(piece, 6.05, 1.5, 1.85, 2.5, 0.12, [(2.1, 1, (0,), None)], FOG, ("shed", RUSTED))
    add_pipe(shed, 0.5, -0.8, 0.4, 0.6)
    # Behind them, higher.
    west = add_house(piece, -4.66, -2.3, 4.4, 3.4, 0.12, [(2.3, 2, (), None), (2.0, 4, (1, 3), None)], SAND, ("shed", TARPAPER))
    add_pipe(west, -1.3, -0.6, 0.35, 0.8)
    middle = add_house(piece, 0.15, -2.5, 3.5, 3.2, 0.12, [(2.4, 2, (), None), (2.0, 2, (0,), None)], PLUM, ("flat", TARPAPER), turn=-0.02)
    add_tank(middle, -0.9, -0.5)
    add_panels(middle, 0.35, 0.3, 2)
    east = add_house(piece, 4.65, -2.4, 4.5, 3.2, 0.12, [(2.2, 2, (), None), (1.9, 4, (0, 2), None)], TEAL, ("gable", RUSTED))
    add_antenna(east, -1.6, 0.0, 2.0)
    add_quay_lamp(piece, 1.0, 4.0, 0.12)
    add_quay_rail(piece, -6.8, -3.0, 4.3, 0.12)
    add_clutter(Nest(piece, (0.6, 0.12, 2.6)), 0, 0)
    # What stands along the quay because there is nowhere else.
    add_upturned_boat(piece, (5.35, 0.2, 3.62), (0.05, 0, 0), 2.1, 0.8, 0.42, HULLS)
    add_parasol(piece, stacked.spot((-0.95, 0, -0.5)), stacked.spot((-0.85, 1.35, -0.45)), 0.75, PARASOL, patch=(0.44, 0.62, 0.60))
    add_washing(middle, (-1.4, 1.2), (1.4, 1.0), 1.3)
    add_roof_bridge(piece, (-3.35, 2.65, 1.9), (-3.0, 2.7, 1.9))
    add_wires(piece, (((-3.0, 4.8, 1.2), (-4.7, 4.9, -0.8), 0.2), ((1.35, 2.35, 4.0), (3.0, 3.2, 1.7), 0.25), ((-0.2, 4.7, 1.5), (3.0, 6.0, -2.4), 0.5)))
    drop_unseen(piece)
    return piece


def build_city_north_boat():
    """A hall whose roof is a boat, keel up, between crooked homes. Use it once."""
    piece = start("cityNorthBoat")
    add_north_base(piece, ((-3.1, 3.4), (0x5C5048, 0x46545C, 0x4C5866)))
    hall = add_house(piece, 0.1, 0.9, 5.4, 3.3, 0.12, [(2.7, 5, (0, 1, 3, 4), 2)], SAND, ("boat", BOARDS[1]))
    add_gulls(hall, [(-0.4, 1.2, 0), (0.0, 1.2, 0)])
    crooked = add_house(piece, -5.1, 1.75, 3.4, 2.8, 0.12, [(2.3, 3, (1,), 0), (2.0, 3, (0, 2), None)], TEAL, ("gable", TARPAPER), turn=-0.03)
    add_pipe(crooked, 1.0, -0.6, 0.4)
    low = add_house(piece, 5.16, 1.8, 3.3, 2.9, 0.12, [(2.3, 3, (0, 2), 1)], PLUM, ("flat", TIN))
    add_washing(low, (-1.3, 0.8), (1.3, 0.5))
    add_beds(low, 0.6, -0.65, 2, 0.1)
    add_house(piece, -4.8, -2.4, 4.2, 3.2, 0.12, [(2.3, 2, (), None), (2.1, 3, (2,), None)], FOG, ("flat", TARPAPER))
    tower = add_house(piece, 0.2, -3.0, 3.3, 2.6, 0.12, [(2.4, 2, (), None), (2.1, 3, (0, 1), None)], CLAY, ("shed", TIN))
    add_antenna(tower, 1.1, -0.9, 1.4)
    back = add_house(piece, 4.76, -2.3, 4.2, 3.3, 0.12, [(2.3, 2, (), None), (1.9, 4, (1, 2), None)], MOSS, ("gable", TIN))
    add_pipe(back, -1.2, 0.6, 0.4)
    add_quay_lamp(piece, -3.2, 4.0, 0.12)
    add_quay_rail(piece, 3.6, 6.8, 4.3, 0.12)
    # What stands along the quay because there is nowhere else.
    add_upturned_boat(piece, (-1.45, 0.2, 3.5), (-0.06, 0, 0), 2.0, 0.78, 0.4, HULLS)
    # Its owner has the best view of all, and a shade to have it from.
    add_parasol(piece, low.spot((-0.9, 0, -0.7)), low.spot((-0.8, 1.35, -0.6)), 0.75, PARASOL[::-1], patch=(0.72, 0.40, 0.34))
    # A bench by the hall's door.
    piece.add(block(1.4, 0.07, 0.34), BOARDS[1], at=(1.7, 0.55, 2.85), turn=(0, 0, 0.02), surface="wood")
    for x in (1.2, 2.2):
        piece.add(block(0.08, 0.4, 0.3), BOARDS[0], at=(x, 0.32, 2.85))
    add_wires(piece, (((-3.4, 4.6, 1.8), (-1.5, 3.8, 0.9), 0.2), ((2.6, 3.7, 0.9), (4.3, 5.2, -2.3), 0.3)))
    drop_unseen(piece)
    return piece


def build_city_north_tug():
    """An old tug between the homes: her wheelhouse and her funnel stand above the roofs. Use it once."""
    piece = start("cityNorthTug")
    add_north_base(piece, ((-2.2, 3.0), (0x66544E, 0x3E4C5A, 0x5C5048)))
    # Her house, her bridge with windows all around, and the funnel behind it.
    cream, red = 0x9A968A, 0x84504A
    house = Nest(piece, (0.4, 0.12, 0.9))
    house.add(prism([(-2.1, -2.2), (2.1, -2.2), (2.1, 1.3), (1.4, 2.0), (-1.4, 2.0), (-2.1, 1.3)], 2.2, 0.03), cream, info={"wall": 0.1}, surface="metal")
    for x in (-0.9, 0.0, 0.9):
        house.add(pin(0.2, 0.04, 8), LIGHTS[1] if x else 0x2C3844, at=(x, 1.35, 2.01), turn=(0, math.pi / 2, 0), glow=0.9 if x else 0)
        house.add(ring(0.21, 0.045, 8, 3), 0x8E7A50, at=(x, 1.35, 2.03), turn=(0, math.pi / 2, 0))
    house.add(prism([(-2.25, -2.3), (2.25, -2.3), (2.25, 1.4), (1.5, 2.15), (-1.5, 2.15), (-2.25, 1.4)], 0.12, 0), TIN, at=(0, 2.2, 0), surface="metal")
    bridge = Nest(piece, (0.4, 2.44, 0.95))
    bridge.add(prism([(-1.4, -1.1), (1.4, -1.1), (1.4, 0.6), (0.9, 1.1), (-0.9, 1.1), (-1.4, 0.6)], 1.7, 0.03), cream, info={"wall": 2.4}, surface="metal")
    for i, x in enumerate((-0.6, 0.0, 0.6)):
        bridge.add(block(0.5, 0.62, 0.04), LIGHTS[i % 2], at=(x, 1.1, 1.11), glow=0.85)
    for side in (-1, 1):
        bridge.add(block(0.5, 0.62, 0.04), LIGHTS[0], at=(side * 1.16, 1.1, 0.86), turn=(side * math.pi / 4, 0, 0), glow=0.7)
    bridge.add(prism([(-1.6, -1.25), (1.6, -1.25), (1.6, 0.7), (1.0, 1.35), (-1.0, 1.35), (-1.6, 0.7)], 0.12, 0), red, at=(0, 1.7, 0), surface="metal")
    bridge.add(line([(0.9, 1.8, -0.6), (0.9, 3.2, -0.6)], 0.035, 5), TRIM)
    bridge.add(line([(0.5, 2.7, -0.6), (1.3, 2.7, -0.6)], 0.025, 3), TRIM)
    add_washing(house, (-2.0, 1.2), (-1.3, -1.8), 3.4)
    funnel = Nest(piece, (0.4, 2.44, -2.05), (0, -0.08, 0))
    funnel.add(pin(0.62, 2.6, 12, 0.56), red, at=(0, 1.2, 0), surface="metal", smooth=True)
    funnel.add(pin(0.61, 0.4, 12, 0.6), cream, at=(0, 1.75, 0), surface="metal", smooth=True)
    funnel.add(pin(0.62, 0.14, 10), 0x34363C, at=(0, 2.52, 0))
    # Somebody grows a tree in it, since it smokes no longer.
    for x, y, z, size in ((0, 3.05, 0, 0.55), (0.35, 2.85, 0.25, 0.36), (-0.32, 2.9, 0.2, 0.38)):
        funnel.add(scaled(ball(size), 1, 0.85, 1), piece.random.choice(LEAF), at=(x, y, z), turn=(x * 5, 0, 0), vary=0.1)
    # Plates over plates, a ring, a rail with washing, and stores under a cloth.
    white = ((0.70, 0.68, 0.62), (0.64, 0.63, 0.58), (0.52, 0.62, 0.62))
    add_plates(house.add, piece.random, -1.35, 1.35, 1.68, 2.16, (0, 0, 2.012), 3, colors=white)
    add_plates(house.add, piece.random, -1.3, 0.3, 0.3, 0.92, (0, 0, 2.012), 2, colors=white[::-1])
    house.add(ring(0.27, 0.07, 11, 5), (0.80, 0.50, 0.36), at=(0.95, 0.72, 2.07), turn=(0, math.pi / 2, 0), surface="canvas", smooth=True)
    posts = [(-2.05, 1.35), (-1.45, 1.98), (-0.5, 2.0), (0.5, 2.0), (1.45, 1.98), (2.05, 1.35), (2.08, 0.0), (2.06, -1.2)]
    tops = [Vector((x * 1.02, 2.92 + piece.jitter(0.05), z)) for x, z in posts]
    for (x, z), head in zip(posts, tops):
        house.add(line([(x, 2.3, z - 0.02), head - Vector((0, 0.01, 0.02))], 0.024, 4), TRIM)
    house.add(line([head for i, head in enumerate(tops) if i != 3], 0.028, 4), TRIM)
    add_crate_of_plants(piece, house.spot((1.62, 2.33, 0.3)), 0.1, (0.4, 0.26, 0.8), CREAM_BOARD, (0xD8705C, None))
    add_upturned_boat(piece, house.spot((-1.72, 2.4, -0.5)), (math.pi / 2 + 0.04, 0, 0), 1.9, 0.62, 0.36, HULLS)
    roof = Nest(piece, bridge.spot((0, 1.82, 0)))
    for i, x in enumerate((-0.98, -0.32, 0.36, 1.0)):
        roof.add(warped(0.74, 0.024, 2.0 + 0.1 * (i % 2), piece.random, 0.09, 0.0, 0.03, 2, 3), ((0.62, 0.36, 0.32), (0.68, 0.42, 0.35), (0.50, 0.60, 0.60), (0.60, 0.35, 0.31))[i], at=(x, 0.03 + 0.02 * (i % 2), -0.1), surface="metal", info={"strength": 0.2})
    # The base under the funnel, and homes around her.
    piece.add(block(3.4, 2.3, 1.7), cream, at=(0.4, 1.27, -2.0), info={"wall": 0.1}, surface="metal")
    west = add_house(piece, -4.75, 1.6, 4.0, 3.0, 0.12, [(2.4, 4, (0, 3), 2)], SLATE, ("gable", RUSTED))
    add_pipe(west, -1.3, 0.5, 0.45)
    behind = add_house(piece, -4.8, -2.4, 4.1, 3.2, 0.12, [(2.3, 2, (), None), (2.0, 3, (1, 2), None)], CLAY, ("flat", TARPAPER))
    add_tank(behind, -1.1, -0.4, MOSS)
    add_skylight(behind, 0.7, 0.3)
    east = add_house(piece, 5.15, 1.5, 3.4, 2.9, 0.12, [(2.3, 3, (1,), 0), (1.9, 2, (1,), None)], FOG, ("shed", TIN))
    add_pipe(east, 1.0, -0.8, 0.45, 0.7)
    corner = add_house(piece, 4.9, -2.5, 4.0, 3.1, 0.12, [(2.3, 2, (), None), (2.3, 3, (0, 2), None)], MOSS, ("flat", TARPAPER))
    add_beds(corner, 0.2, 0.2, 3)
    add_quay_lamp(piece, 3.0, 4.0, 0.12)
    add_quay_rail(piece, -6.8, -2.4, 4.3, 0.12)
    add_wires(piece, (((1.3, 5.6, 0.35), (-3.6, 4.5, -1.2), 0.4), ((1.3, 5.6, 0.35), (4.6, 4.6, 1.2), 0.3)))
    drop_unseen(piece)
    return piece


# The stretches to the sides: 9 m wide, 14 m deep. Windows in the north too, so that they can be turned.


def build_city_side():
    """Homes in three rows with alleys between, for the east and, turned by 180 degrees, for the west."""
    piece = start("citySide")
    for i, (back, front, hull) in enumerate(((-7, -2.3, 0x5C5048), (-2.3, 2.6, 0x4C5866), (2.6, 7, 0x66544E))):
        inset = (0.0, 0.18, 0.0)[i]
        add_hull_deck(piece, -4.5 + inset, 4.5 - inset, back, front, 0.106, hull, BOARDS[i], along_x=i != 1)
        for side in (-1, 1):
            for z in ((back + front) / 2 + (0.9 if i != 1 else -0.7) * side,):
                piece.add(ring(0.27, 0.095, 7, 3), 0x35363C, at=(side * (4.6 - inset), -0.32, z), turn=(math.pi / 2, math.pi / 2, 0.1))
    # From the north to the south.
    first = add_house(piece, -1.7, -5.1, 4.2, 2.7, 0.12, [(2.3, 3, (1,), None), (2.0, 4, (0, 2), None)], CLAY, ("flat", TARPAPER), both=True)
    add_tank(first, 1.2, -0.4)
    add_washing(first, (-1.7, 0.6), (0.4, 0.4))
    add_house(piece, 2.5, -4.9, 2.9, 3.0, 0.12, [(2.4, 2, (0,), 1)], FOG, ("gable", TIN), both=True)
    third = add_house(piece, 1.4, -0.3, 4.6, 3.0, 0.12, [(2.4, 4, (0, 3), 1), (1.9, 3, (1,), None)], TEAL, ("gable", TARPAPER), turn=0.03, both=True)
    add_gulls(third, [(0.4, 1.0, 0)])
    add_pipe(third, -1.4, 0.6, 0.35)
    fourth = add_house(piece, -2.75, 0.1, 2.6, 2.8, 0.12, [(2.3, 2, (1,), 0)], SAND, ("flat", TIN), both=True)
    add_beds(fourth, 0, 0.1, 3)
    fifth = add_house(piece, -1.9, 4.7, 3.9, 2.8, 0.12, [(2.3, 4, (0, 1), 2)], SLATE, ("gable", RUSTED), turn=-0.02, both=True)
    add_pipe(fifth, 1.2, 0.6, 0.35)
    sixth = add_house(piece, 2.4, 4.6, 3.1, 3.0, 0.12, [(2.2, 3, (2,), 0), (1.9, 2, (0,), None)], PLUM, ("flat", TARPAPER), both=True)
    add_panels(sixth, -0.7, -0.2, 2)
    add_antenna(sixth, 1.2, -1.0)
    add_clutter(Nest(piece, (3.3, 0.12, 2.1), (0.6, 0, 0)), 0, 0)
    add_wires(piece, (((-3.4, 4.9, -5.0), (-3.4, 3.4, 0.1), 0.4), ((3.2, 5.2, -0.3), (3.4, 4.7, 4.5), 0.4), ((-0.4, 5.0, -0.3), (-1.9, 3.7, 4.7), 0.3)))
    add_upturned_boat(piece, (-0.35, 0.2, 2.62), (0.08, 0, 0), 2.1, 0.76, 0.4, HULLS)
    add_parasol(piece, fourth.spot((0.75, 0, -0.95)), fourth.spot((0.68, 1.3, -0.9)), 0.7, PARASOL, patch=(0.44, 0.62, 0.60))
    add_washing(sixth, (-1.2, 1.1), (1.2, 1.0), 1.2)
    piece.mark("light", (0.1, 2.3, 2.3))
    bar(piece, (0.1, 2.45, 2.75), (0.1, 2.45, 2.3), 0.02, IRON)
    bar(piece, (0.1, 0.1, 2.75), (0.1, 2.6, 2.75), 0.045, IRON, sides=5)
    piece.add(ball(0.1), LIGHTS[1], at=(0.1, 2.3, 2.3), glow=2)
    drop_unseen(piece, (0, 180))
    return piece


# The stretches to the south: 14 m wide, 6 m deep. The camera looks over them at the town, so they are
# low, lowest along the canal, which is their north.


def add_low_cabin(piece, x, z, width, depth, height, color, roof, y=0.12):
    """A deckhouse, sunk into its hull, with little windows towards the camera."""
    nest = Nest(piece, (x, y, z))
    wall = block(width, height, depth)
    cut(wall, 1, [-height * 0.15], lambda face: abs(face.normal.y) < 0.1)
    nest.add(wall, color, at=(0, height / 2, 0), info={"wall": y}, surface=get_wall(color))
    count = max(1, round(width / 0.9))
    for i in range(count):
        at = width * ((i + 0.5) / count - 0.5)
        lit = piece.random.random() < 0.5
        nest.add(block(0.44, 0.34, 0.04), TRIM, at=(at, height * 0.58, depth / 2 + 0.01))
        nest.add(block(0.34, 0.24, 0.04), LIGHTS[i % 3] if lit else 0x2C3844, at=(at, height * 0.58, depth / 2 + 0.025), glow=0.8 if lit else 0)
    top = Nest(piece, (x, y + height, z))
    add_flat_roof(top, width, depth, roof)
    return top


def add_hold(piece, x, z, width, depth, color):
    """Hatch boards over a hold, some under a tarp."""
    piece.add(block(width, 0.4, depth), RUSTED, at=(x, 0.3, z), info={"wall": 0.1}, surface="metal")
    count = max(2, round(width / 0.6))
    for i in range(count):
        at = x + width * ((i + 0.5) / count - 0.5)
        tarp = i in (1, 2)
        piece.add(warped(width / count - 0.03, 0.07, depth + piece.random.uniform(0.0, 0.35), piece.random, 0.06, 0.0, 0.03, 1, 3), color if tarp else piece.random.choice(BOARDS), at=(at, 0.54 + piece.jitter(0.012), z), turn=(piece.jitter(0.05), 0, 0), vary=0.08, surface="canvas" if tarp else "wood")


def build_city_south_decks():
    """Barges side by side: hatch covers, gardens in their holds and low cabins."""
    piece = start("citySouthDecks")
    for i, (left, right, hull) in enumerate(((-7, -2.4, 0x4C5866), (-2.4, 2.6, 0x66544E), (2.6, 7, 0x5C5048))):
        inset = (0, 0.15, 0)[i]
        add_hull_deck(piece, left, right, -3 + inset, 3, 0.1, hull, BOARDS[i], along_x=i != 1)
    add_hold(piece, -4.8, -1.0, 3.2, 2.0, TEAL)
    cabin = add_low_cabin(piece, -4.7, 1.7, 3.6, 1.9, 1.5, SLATE, TARPAPER)
    add_pipe(cabin, 1.3, -0.4, tall=0.55)
    add_skylight(cabin, -0.7, 0.0)
    # A hold without its cover, where somebody grows vegetables.
    ground = Nest(piece, (0.1, 0.12, -0.7))
    ground.add(block(3.7, 0.3, 2.6), CLAY, at=(0, 0.12, 0), surface="wood")
    ground.add(block(3.4, 0.04, 2.3), 0x4A4038, at=(0, 0.28, 0))
    for row in range(4):
        for i in range(6):
            size = piece.random.uniform(0.14, 0.24)
            add_bush(piece, ground.spot((-1.4 + i * 0.56, 0.3, -0.85 + row * 0.56)), size * 1.35, 0xE0B850 if (i + row) % 4 == 0 else None, 5, 2, BRIGHT_LEAF)
    middle = add_low_cabin(piece, 0.3, 2.0, 2.6, 1.5, 1.3, SAND, TIN)
    add_beds(middle, 0.0, 0.0, 2)
    last = add_low_cabin(piece, 4.9, 0.9, 3.2, 2.6, 1.6, MOSS, RUSTED)
    add_panels(last, -0.8, 0.1, 2)
    add_gulls(last, [(1.2, 0.2, -0.9), (0.8, 0.2, -1.1)])
    deck = Nest(piece, (0, 0.12, 0))
    add_washing(deck, (3.2, -1.7), (6.2, -1.5), 1.2)
    add_clutter(Nest(piece, (-6.3, 0.12, -2.2)), 0, 0)
    add_clutter(Nest(piece, (2.9, 0.12, 2.3)), 0, 0)
    for start_x, end_x in ((-6.8, -2.8), (3.0, 6.8)):
        add_quay_rail(piece, start_x, end_x, -2.85, 0.12)
    add_upturned_boat(piece, (-4.7, 0.62, -1.1), (0.1, 0, 0), 2.3, 0.85, 0.44, HULLS)
    add_parasol(piece, middle.spot((0.95, 0, -0.4)), middle.spot((0.9, 1.2, -0.4)), 0.7, PARASOL, patch=(0.44, 0.62, 0.60))
    piece.mark("light", (2.2, 1.4, 0.9))
    bar(piece, (2.2, 0.1, 0.9), (2.2, 1.5, 0.9), 0.035, IRON, sides=5)
    piece.add(ball(0.1), LIGHTS[1], at=(2.2, 1.45, 0.9), glow=2)
    drop_unseen(piece, (0, 180))
    return piece


# Between the blocks.


def add_mat(piece, x, z, long, wide, level, turn=0.0):
    """The Bloom, grown into a mat with a ragged edge that glows a little."""
    sides = 10
    outline = blot(piece.random, 0, 0, long, wide, sides)
    for scale, lift, color, glow in ((1.0, 0.0, (0.15, 0.50, 0.38), 0.26), (0.86, 0.035, BLOOM, 0.09)):
        mat = bmesh.new()
        rim = [mat.verts.new((px * scale, lift, pz * scale)) for px, pz in outline]
        foot = [mat.verts.new((px * scale * 1.03, lift - (0.25 if lift == 0 else 0.03), pz * scale * 1.03)) for px, pz in outline]
        middle = mat.verts.new((piece.jitter(0.2) * long, lift + 0.05, piece.jitter(0.2) * wide))
        for i in range(sides):
            k = (i + 1) % sides
            mat.faces.new((rim[k], rim[i], middle))
            mat.faces.new((rim[i], rim[k], foot[k], foot[i]))
        piece.add(mat, color, at=(x, level, z), turn=(turn, 0, 0), glow=glow, vary=0.1)


def build_canal_bloom():
    """The Bloom, which has filled a canal from side to side, 12 x 2.6 m along x, with a few gaps where
    the sea shows. Put them 12 m apart."""
    piece = Piece("canalBloom", ground=None)
    piece.wet = wet_deck_edge
    # Overlapping, each at a level of its own, so that they read as one growth.
    mats = (
        (-5.2, -0.55, 1.15, 0.66), (-4.4, 0.6, 1.3, 0.62), (-3.1, -0.35, 1.1, 0.8), (-1.95, 0.7, 0.9, 0.5), (-0.1, -0.7, 1.2, 0.52),
        (0.75, 0.35, 1.25, 0.8), (2.2, -0.45, 0.95, 0.72), (2.6, 0.75, 0.8, 0.45), (4.35, 0.5, 1.15, 0.7), (5.15, -0.6, 1.0, 0.6),
        (-1.55, -0.85, 0.4, 0.3), (3.45, -0.9, 0.36, 0.28), (5.75, 0.65, 0.42, 0.42), (-5.75, 0.45, 0.32, 0.36),
    )
    for i, (x, z, long, wide) in enumerate(mats):
        add_mat(piece, x, z, long, wide, -0.52 + 0.022 * (i * 3 % 5), piece.jitter(0.12))
    spots = ((-4.6, 0.3, 0.32), (-2.7, -0.1, 0.26), (0.5, 0.0, 0.36), (3.9, 0.7, 0.24))
    buds = ((-4.65, 0.3, 0.24), (-4.4, 0.45, 0.14), (-5.4, -0.6, 0.12), (-2.75, -0.1, 0.2), (0.45, 0.0, 0.26), (0.7, 0.15, 0.15), (0.3, -0.75, 0.1), (3.85, 0.7, 0.2), (4.9, -0.55, 0.13), (2.1, -0.4, 0.12))
    add_bloom(piece, spots, buds, y=-0.4)
    return piece


def build_closed_bridge():
    """A footbridge over a canal of 3 m, along z, 4.2 m long. The gate at its south end is shut, with a
    chain around it, under a lamp: the city goes on, but not for us."""
    piece = start("closedBridge")
    rng = piece.random
    for x in (-0.68, 0.68):
        piece.add(block(0.12, 0.2, 4.2), RUSTED, at=(x, -0.088, 0), surface="metal")
        heads = []
        for z in (-1.95, -0.65, 0.65, 1.93):
            heads.append(Vector((x + rng.uniform(-0.04, 0.09) * (1 if x > 0 else -1), 0.98 + rng.uniform(-0.05, 0.03), z)))
            piece.add(crooked(piece, (x, 0, z), heads[-1] + Vector((0, 0.05, 0)), 0.036, 0.02, 5), IRON)
        for low in (0.0, 0.43):
            gone = 1 if x > 0 and low == 0 else None
            for i, (a, b) in enumerate(zip(heads, heads[1:])):
                drop = Vector((0, -low, 0))
                if i == gone:
                    # A branch instead, as the pipe was good for something else.
                    way = (b - a).normalized() * 0.2
                    piece.add(crooked(piece, a - way, b + way, 0.04, 0.05), BOARDS[1], surface="wood", smooth=True)
                    for at in (a, b):
                        add_lashing(piece, at, 0.055, 3, (0, math.pi / 2, 0))
                    continue
                piece.add(line([a + drop, (a + b) / 2 + drop + Vector((rng.uniform(-0.03, 0.03), -0.03, 0)), b + drop], 0.024, 4), IRON)
    for i in range(12):
        if i == 4:
            continue
        board = warped(0.31, 0.05, 1.42 + rng.uniform(-0.06, 0.16), rng, 0.05, 0.02, 0.03, 1, 2)
        piece.add(board, rng.choice(BOARDS), at=(piece.jitter(0.05), 0.035, -1.92 + i * 0.349), turn=(math.pi / 2 + piece.jitter(0.06), 0, 0), vary=0.14, surface="wood")
    gate = 2.0
    for x in (-0.78, 0.78):
        piece.add(block(0.16, 2.3, 0.16), 0x5C6A78, at=(x, 1.12, gate), surface="metal")
    piece.add(block(1.86, 0.14, 0.2), 0x5C6A78, at=(0, 2.3, gate), turn=(0, 0, -0.012), surface="metal")
    for side in (-1, 1):
        x = side * 0.36
        for y in (0.2, 1.1, 1.85):
            piece.add(block(0.66, 0.07, 0.05), 0x7A8890, at=(x, y, gate))
        for i in range(5):
            # Somebody has tried to squeeze through, and one bar shows it.
            bend = 0.05 if side < 0 and i in (2, 3) else 0.0
            foot, head = (x + (i - 2) * 0.15, 0.17, gate), (x + (i - 2) * 0.15, 1.89, gate)
            knee = (foot[0] + (bend if i == 3 else -bend), 0.75, gate)
            piece.add(line([foot, knee, head] if bend else [foot, head], 0.022, 4), 0x7A8890)
    # A chain with its lock, and a plate that says no in any language.
    piece.add(line([(-0.2, 1.2, gate + 0.06), (0, 1.08, gate + 0.09), (0.2, 1.2, gate + 0.06)], 0.03, 4), 0x9A9488)
    piece.add(block(0.13, 0.15, 0.06), 0xB09048, at=(0, 1.0, gate + 0.11))
    piece.add(pin(0.24, 0.03, 12), 0xA84C40, at=(0.36, 1.5, gate + 0.06), turn=(0, math.pi / 2, 0), surface="metal")
    piece.add(block(0.32, 0.08, 0.02), 0xC8C0AC, at=(0.36, 1.5, gate + 0.085))
    # Tied to the bars by those who had somebody on the other side, and flowers, which are fresh.
    knots = [((x, 1.24 + 0.05 * (i % 3), gate + 0.03), (0.1 * (-1) ** i, 0, 1)) for i, x in enumerate((-0.62, -0.5, -0.34, 0.1, 0.24, 0.5))]
    add_ribbons(piece, knots, ((0.78, 0.44, 0.38), (0.80, 0.77, 0.68), (0.44, 0.60, 0.66), (0.80, 0.66, 0.38)), 0.3)
    piece.add(pin(0.07, 0.16, 7, 0.085), 0x7A9A96, at=(-0.5, 0.14, gate + 0.16), surface="metal")
    add_bush(piece, (-0.5, 0.2, gate + 0.16), 0.16, 0xE8C860, 7, 4, BRIGHT_LEAF)
    piece.add(line([(-0.78, 2.35, gate), (-0.78, 2.75, gate), (-0.5, 2.85, gate + 0.12)], 0.03, 4), IRON)
    piece.add(pin(0.18, 0.13, 6, 0.05), IRON, at=(-0.5, 2.8, gate + 0.14))
    piece.add(ball(0.1), LIGHTS[1], at=(-0.5, 2.68, gate + 0.14), glow=2.2)
    piece.mark("light", (-0.5, 2.6, gate + 0.2))
    drop_unseen(piece)
    return piece


PIECES = [
    build_city_north_plain,
    build_city_north_boat,
    build_city_north_tug,
    build_city_side,
    build_city_south_decks,
    build_canal_bloom,
    build_closed_bridge,
]
