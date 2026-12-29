"""The three cabins of Home on Slackwater Row, for `npm run models:slackwater`. Each stands with its front to the south.

They are as old as each other, and one sees who lives in them:

- The container's gardener paints as far up as an arm reaches, and spends the rest of the day on the roof.
- Whoever lives behind the doors has never thrown one away, and when the walls were full, they went on with the roof.
- The deckhouse is still a ship to its owner: painted over and over, scrubbed, and with its draught marks touched up.
"""

import math

import bmesh
from mathutils import Matrix, Vector

from slackwaterConduit import CREAM, LEAVES, Nest, add_plant, bar, prism, scaled
from slackwaterKit import IRON, ball, box, cut, cylinder, facing_up, line, mix, ramp, ring, steps, value_noise
from slackwaterLuggageOffice import add_number
from wornBuildings import (
    GRIME,
    OAK,
    RUST,
    add_flat_boards,
    add_foot,
    add_runs,
    age_paint,
    block,
    drop_unseen,
    pin,
    quad,
    start_building,
)

WARM = 0xFFAA4E
FLAT = (0, math.pi / 2, 0)
BRASS = (0.66, 0.52, 0.30)
STEEL = (0.52, 0.55, 0.56)


def is_side(face):
    return abs(face.normal.y) < 0.5


def corrugated(width, height, wave=0.2, depth=0.045):
    """A sheet of ribbed steel facing south, ribs upright, around its middle, 4 cm thick behind."""
    count = max(1, round(width / wave))
    wave = width / count
    front = []
    for i in range(count):
        left = -width / 2 + i * wave
        for part, z in ((0, 0), (0.3, 0), (0.5, depth), (0.8, depth)):
            front.append((left + part * wave, z))
    front.append((width / 2, 0))
    bm = prism([*front, (width / 2, -0.04), (-width / 2, -0.04)], height, chamfer=0)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, -height / 2, 0))
    return bm


def weathering(piece, part, at, _normal):
    """Damp at the foot, where rain splashes up from the deck."""
    return piece.infos[part].get("strength", 1.0), 0.5 * ramp(0.3, 0.0, at.y)


# What all three have.


def add_window(piece, at, width, height, frame=CREAM, curtain=0xC06A50, turn=(0, 0, 0), open_part=0.5, bars=(1, 1)):
    """A lit window, its middle on the face of a wall, with curtains drawn as far as people like."""
    nest = Nest(piece, at, turn)
    nest.add(block(width, height, 0.03), WARM, glow=0.95)
    share = (1 - open_part) / 2
    for side in (-1, 1):
        for i in range(2):
            strip = width * share / 2
            x = side * (width / 2 - strip * (i + 0.5))
            nest.add(block(strip * 0.94, height - 0.01, 0.02), curtain, at=(x, 0, 0.022 + 0.012 * (i % 2)), glow=0.62 - 0.17 * i)
    look = {"surface": "wood", "info": {"strength": 0.7}}
    for x in (-width / 2, width / 2):
        nest.add(block(0.07, height + 0.07, 0.08), frame, at=(x, 0, 0.03), **look)
    nest.add(block(width + 0.1, 0.07, 0.084), frame, at=(0, height / 2, 0.034), turn=(0, 0, piece.jitter(0.012)), **look)
    nest.add(box(width + 0.2, 0.06, 0.15, chamfer=0.012), frame, at=(0, -height / 2 - 0.02, 0.06), turn=(0, 0, piece.jitter(0.015)), **look)
    across, up = bars
    for i in range(across):
        nest.add(block(0.035, height, 0.03), frame, at=(width * ((i + 1) / (across + 1) - 0.5), 0, 0.05))
    for i in range(up):
        nest.add(block(width, 0.035, 0.03), frame, at=(0, height * ((i + 1) / (up + 1) - 0.5), 0.052))


def add_tins(piece, at, width, blossoms, turn=0.0):
    """A shelf of flowers that grow in tins and paint pots, each of another make."""
    nest = Nest(piece, at, (turn, 0, piece.jitter(0.02)))
    nest.add(block(width, 0.045, 0.24), OAK[1], at=(0, 0, 0.12), surface="wood")
    nest.add(block(width, 0.05, 0.02), OAK[0], at=(0, 0.09, 0.24), surface="wood")
    tins = ((0.66, 0.35, 0.27), (0.66, 0.67, 0.64), (0.34, 0.50, 0.52), (0.74, 0.62, 0.34))
    for i, blossom in enumerate(blossoms):
        x = width * ((i + 0.5) / len(blossoms) - 0.5)
        radius = piece.random.uniform(0.08, 0.1)
        nest.add(pin(radius, 0.18, 8), tins[i % len(tins)], at=(x, 0.11, 0.12), surface="metal", smooth=True)
        add_plant(piece, nest.spot((x, 0.2, 0.12)), 0.13, blossom)


def add_boots(piece, at, turn, color):
    """A pair of rubber boots, one of which has fallen over."""
    for x, fallen in ((-0.1, False), (0.12, True)):
        nest = Nest(piece, (at[0] + x, at[1] + (0.07 if fallen else 0), at[2]), (turn, 0, math.pi / 2 if fallen else 0))
        nest.add(pin(0.065, 0.32, 7, 0.08), color, at=(0, 0.19, 0))
        nest.add(block(0.12, 0.1, 0.27), color, at=(0, 0.06, 0.07))
        nest.add(block(0.13, 0.03, 0.29), 0x4A4640, at=(0, 0.015, 0.07))
        nest.add(pin(0.055, 0.012, 7, 0.07), 0x2E2A28, at=(0, 0.35, 0))


def add_doormat(piece, at, color, stripe, turn=0.0):
    nest = Nest(piece, at, (turn, 0, 0))
    nest.add(block(0.8, 0.03, 0.48), color, at=(0, 0.015, 0), surface="canvas")
    for z in (-0.17, 0.17):
        nest.add(block(0.8, 0.004, 0.05), stripe, at=(0, 0.032, z), info={"lies": True}, surface="canvas")


def add_stovepipe(piece, at, top, elbow=0.03):
    """From the roof up to `top`, with a collar, a band of rust and a hat that a storm has bent."""
    x, y, z = at
    steel = (0.42, 0.41, 0.40)
    lean = (0, 0, elbow)
    piece.add(pin(0.17, 0.1, 8, 0.12), (0.49, 0.46, 0.41), at=(x, y + 0.04, z), surface="metal")
    piece.add(pin(0.09, top - y - 0.12, 8), steel, at=(x, (top + y - 0.12) / 2, z), turn=lean, surface="metal", smooth=True)
    piece.add(pin(0.1, 0.1, 8), RUST, at=(x, y + (top - y) * 0.55, z), turn=lean, surface="metal")
    for a in (0, 2.1, 4.2):
        away = (math.cos(a) * 0.08, math.sin(a) * 0.08)
        bar(piece, (x + away[0], top - 0.14, z + away[1]), (x + away[0], top - 0.02, z + away[1]), 0.01, IRON, sides=3)
    piece.add(pin(0.17, 0.11, 8, 0.03), steel, at=(x, top - 0.055, z), turn=(0, 0.08, -0.16), surface="metal")


def add_lamp(piece, at):
    """A bulkhead lamp over a door."""
    x, y, z = at
    piece.add(block(0.2, 0.1, 0.1), IRON, at=(x, y + 0.08, z + 0.04))
    piece.add(ball(0.09), 0xFFD28A, at=(x, y, z + 0.09), glow=2.4)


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


def add_cat(piece, at, turn, color=0x6A6672, white=0xE0DCD0):
    """Asleep, curled up around its white paws, wherever it is warm."""
    nest = Nest(piece, at, (turn, 0, 0))
    body = bmesh.new()
    bmesh.ops.create_icosphere(body, subdivisions=2, radius=0.28)
    nest.add(scaled(body, 1.1, 0.6, 0.8), color, at=(-0.03, 0.15, 0), vary=0)
    nest.add(scaled(ball(0.125), 1.1, 0.9, 1), color, at=(0.15, 0.14, 0.2), vary=0)
    for x in (0.08, 0.22):
        nest.add(cylinder(0.05, 0, 0.11, 4, chamfer=0), color, at=(x, 0.27, 0.18), vary=0)
    nest.add(scaled(ball(0.05), 1.2, 0.7, 1), white, at=(0.15, 0.11, 0.31), vary=0)
    tail = [(-0.33, 0.06, -0.02), (-0.3, 0.05, 0.19), (-0.14, 0.05, 0.29)]
    nest.add(line(tail, 0.045, 5), color, vary=0)
    nest.add(line([tail[-1], (0.0, 0.05, 0.31)], 0.042, 5), white, vary=0)


def add_life_ring(piece, at, turn, radius=0.27):
    nest = Nest(piece, at, turn)
    look = {"surface": "canvas", "info": {"lies": True}}
    nest.add(ring(radius, 0.065, 12, 5), (0.80, 0.76, 0.67), vary=0.02, smooth=True, **look)
    for i in range(4):
        a = math.tau * (i + 0.5) / 4
        nest.add(
            block(0.16, 0.145, 0.15), (0.70, 0.36, 0.25), at=(math.cos(a) * radius, 0, math.sin(a) * radius), turn=(-a, 0, 0), **look
        )


# The container.

FRESH = (0.47, 0.67, 0.78)
FADED = (0.52, 0.73, 0.85)
FRAME = (0.36, 0.54, 0.64)
# As far as an arm reaches with a brush.
REACH = 1.72


def paint_container(piece, part, at, normal, color, middle):
    info = piece.infos[part]
    kind = info.get("kind")
    if kind == "steel":
        # Whoever painted it didn't fetch a ladder.
        if middle.y < REACH:
            color = tuple(c * (1 + 0.05 * value_noise(at, 1.4, 3)) for c in FRESH)
        else:
            color = add_runs(age_paint(FADED, at, 2.5, 0.25), at, ((-1.3, 2.5, 0.8, 0.16), (-0.2, 2.5, 0.6, 0.2), (0.5, 2.5, 0.75, 0.13)))
        return add_foot(color, at, 0.45, 0.4)
    if kind == "roof":
        # Rain stands where it sags, and has eaten through the paint.
        away = math.hypot((at.x + 0.15) * 0.8, at.z + 0.1)
        rusty = 0.5 * ramp(0.6, 0.2, away + 0.35 * value_noise(at, 1.7, 8)) + 0.25 * ramp(0.75, 1.15, at.z)
        return mix(tuple(min(1, c * (1.08 + 0.1 * value_noise(at, 1.0, 4))) for c in FADED), RUST, rusty)
    if kind == "door":
        # Rubbed down to the wood around the knob, and by whoever opens it with a foot.
        worn = max(ramp(0.4, 0.1, math.hypot(at.x + 0.28, at.y - 1.02)), 0.7 * ramp(0.3, 0.1, at.y))
        return mix(color, OAK[2], 0.75 * worn)
    if kind == "planks":
        return add_foot(tuple(c * (1 + 0.1 * value_noise(at, 1.1, 6)) for c in color), at, 0.6, 0.55)
    return add_foot(color, at, 0.35, 0.35) if info.get("foot") else color


def brush_edge(sheet, rng, base):
    """Cuts a sheet at the height that the fresh paint reaches, which is another one on every rib."""
    cut(sheet, 1, [REACH - base], lambda face: face.normal.z > 0.1 or abs(face.normal.x) > 0.5)
    strokes = {}
    for vert in sheet.verts:
        if abs(vert.co.y - (REACH - base)) < 1e-4:
            stroke = round(vert.co.x / 0.2)
            vert.co.y += strokes.setdefault(stroke, rng.uniform(-0.09, 0.09))
    return sheet


def add_deck_chair(piece, at):
    chair = Nest(piece, at, (0.35, 0, 0))
    for side in (-0.27, 0.27):
        for low, high in (((0.02, 0.42), (0.5, -0.42)), ((0.02, -0.3), (0.36, 0.2))):
            chair.add(line([(side, *low), (side, *high)], 0.024, 4), OAK[0], surface="wood")
    # One cloth in stripes, which sags where somebody sits most evenings.
    seat = [(0.32, 0.32), (0.16, 0.14), (-0.08, 0.13), (-0.26, 0.31), (-0.4, 0.5)]
    for j in range(5):
        left, right = -0.25 + j * 0.1, -0.15 + j * 0.1
        strip = bmesh.new()
        rows = [[strip.verts.new((x, y, z)) for x in (left, right)] for z, y in seat]
        for here, there in zip(rows, rows[1:]):
            strip.faces.new((here[0], here[1], there[1], there[0]))
        chair.add(strip, (0.72, 0.38, 0.30) if j % 2 == 0 else (0.76, 0.70, 0.58), vary=0.02, surface="canvas", smooth=True)


def add_bean_wheel(piece, foot):
    """The front wheel of a bicycle on a pole, for beans to climb. The rest of it went for parts."""
    x, y, z = foot
    middle = Vector((x, y + 0.78, z))
    piece.add(line([(x, y, z), middle], 0.018, 4), OAK[1], surface="wood")
    piece.add(ring(0.33, 0.022, 14, 4), (0.46, 0.44, 0.42), at=middle, turn=(0.25, math.pi / 2 - 0.25, 0))
    wheel = Nest(piece, middle, (0.25, math.pi / 2 - 0.25, 0))
    for i in range(5):
        a = math.pi * i / 5
        wheel.add(line([(math.cos(a) * 0.32, 0, math.sin(a) * 0.32), (-math.cos(a) * 0.32, 0.003 * i, -math.sin(a) * 0.32)], 0.006, 3), STEEL)
    stem = [(x + 0.03, y + 0.05, z), (x - 0.04, y + 0.4, z + 0.03), (x + 0.12, y + 0.62, z + 0.05), (x + 0.28, y + 0.9, z + 0.02)]
    piece.add(line(stem, 0.012, 3), (0.36, 0.46, 0.26))
    for at in (*stem[1:], (x - 0.24, y + 0.6, z + 0.06), (x - 0.12, y + 1.06, z)):
        piece.add(scaled(ball(0.1), 1.2, 0.7, 0.8), piece.random.choice(LEAVES), at=at, turn=(piece.random.uniform(0, 6), 0.4, 0), vary=0.15)


def build_container_home():
    """Half a shipping container in pale blue, its cut end closed with planks. The piece cut out for the
    door is the awning over it, and somebody has a garden and a deck chair on the roof."""
    piece = start_building("containerHome", paint_container, weathering)
    rng = piece.random
    width, height, front, back = 3.3, 2.5, 1.1, -1.15
    left, right = -width / 2, width / 2
    # Planks close the last part on the right.
    seam = 0.78
    door = -0.62
    middle = (front + back) / 2
    piece.add(block(width - 0.12, height - 0.1, front - back - 0.16), (0.30, 0.26, 0.21), at=(0, height / 2, middle))

    def add_sheet(start, end, low, high):
        base = (low + high) / 2
        sheet = corrugated(end - start, high - low)
        if low < REACH < high:
            brush_edge(sheet, rng, base)
        cut(sheet, 1, [0.45 - base], lambda face: face.normal.z > 0.1)
        piece.add(sheet, FADED, at=((start + end) / 2, base, front - 0.05), info={"kind": "steel"}, vary=0, surface="metal")

    add_sheet(left + 0.1, door - 0.46, 0.12, height - 0.12)
    add_sheet(door - 0.46, door + 0.46, 2.14, height - 0.12)
    add_sheet(door + 0.46, seam, 0.12, height - 0.12)
    side = brush_edge(corrugated(front - back - 0.2, height - 0.24), rng, height / 2)
    piece.add(side, FADED, at=(left + 0.05, height / 2, middle), turn=(-math.pi / 2, 0, 0), info={"kind": "steel"}, vary=0, surface="metal")
    timber = {"info": {"kind": "planks"}, "surface": "wood"}
    add_flat_boards(piece, (right - 0.02, height / 2, middle), front - back - 0.1, height - 0.1, OAK, turn=(math.pi / 2, 0, 0), **timber)
    # The frame of the container, with its corner castings, up to where it was cut. The top one took a knock once.
    steel = {"info": {"foot": True}, "surface": "metal"}
    piece.add(box(seam - left, 0.14, 0.12, chamfer=0.015), FRAME, at=((left + seam) / 2, 0.07, front), **steel)
    knee = Vector((0.12, height - 0.1, front + 0.02))
    for start, end in (((left, height - 0.06, front), knee), (knee, (seam, height - 0.055, front))):
        start, end = Vector(start), Vector(end)
        rail = box((end - start).length + 0.03, 0.14, 0.12, chamfer=0.015)
        lean = math.atan2(end.y - start.y, end.x - start.x)
        piece.add(rail, FRAME, at=(start + end) / 2, turn=(-math.atan2(end.z - start.z, end.x - start.x), 0, lean), **steel)
    piece.add(box(0.14, height, 0.14, chamfer=0.015), FRAME, at=(left + 0.06, height / 2, front), **steel)
    for y in (0.08, height - 0.05):
        piece.add(box(0.2, 0.17, 0.2, chamfer=0.02), (0.30, 0.44, 0.52), at=(left + 0.06, y, front), **steel)
    # Teeth where the torch went through, still bare.
    for i in range(9):
        tooth = quad([(-0.05, -0.135, 0), (0.05 + rng.uniform(0, 0.07), -0.12, 0), (0.05 + rng.uniform(0, 0.07), 0.12, 0), (-0.05, 0.135, 0)])
        piece.add(tooth, RUST, at=(seam, 0.14 + i * 0.27, front + 0.03), vary=0.15, surface="metal")
    planks = 4
    for i in range(planks):
        wide = (right - seam) / planks
        tall = height + (0.1, -0.04, 0.14, 0.03)[i]
        plank = block(wide - 0.014, tall, 0.06)
        cut(plank, 1, [0.6 - tall / 2], lambda face: face.normal.z > 0.9)
        piece.add(plank, OAK[i], at=(seam + wide * (i + 0.5), tall / 2, front - 0.01 + 0.008 * (i % 2)), turn=(0, 0, piece.jitter(0.012)), vary=0.06, **timber)
    # The roof's ribs run from front to back, over a dent that many evenings have made.
    roof = corrugated(seam - left, front - back, wave=0.24, depth=0.05)
    roof.transform(Matrix.Rotation(-math.pi / 2, 4, "X"))
    cut(roof, 2, steps(front - middle, back - middle, 0.45), lambda face: face.normal.y > 0.1)
    for vert in roof.verts:
        vert.co.y -= 0.05 * ramp(1.1, 0.1, math.hypot(vert.co.x * 0.9, vert.co.z))
    piece.add(roof, FADED, at=((left + seam) / 2, height, middle), info={"kind": "roof"}, vary=0, surface="metal")
    tar = (0.36, 0.37, 0.40)
    piece.add(block(right - seam + 0.14, 0.06, front - back + 0.2), tar, at=((right + seam) / 2 + 0.03, height + 0.06, middle), turn=(0, 0.03, 0), surface="canvas")
    for i in range(3):
        at = ((right + seam) / 2 + 0.03, height + 0.1 - (i - 1) * 0.02, middle + (i - 1) * 0.8)
        piece.add(block(right - seam + 0.16 + piece.jitter(0.05), 0.02, 0.06), OAK[2], at=at, turn=(piece.jitter(0.04), 0, 0), surface="wood")
    top = height + 0.05
    # A wooden door from some other house, and the sheet that was cut out for it above.
    orange = (0.76, 0.52, 0.30)
    piece.add(block(1.0, 2.06, 0.08), (0.33, 0.28, 0.23), at=(door, 1.09, front - 0.08), surface="wood")
    leaf = box(0.84, 1.96, 0.07, chamfer=0.012)
    cut(leaf, 1, [-0.75, -0.25, 0.15], lambda face: face.normal.z > 0.9)
    cut(leaf, 0, [0.1], lambda face: face.normal.z > 0.9)
    piece.add(leaf, orange, at=(door, 1.07, front - 0.03), vary=0, info={"kind": "door"}, surface="wood")
    piece.add(block(0.5, 0.6, 0.02), WARM, at=(door, 1.52, front + 0.01), glow=1.2)
    piece.add(block(0.494, 0.25, 0.02), 0xE0D4B0, at=(door, 1.69, front + 0.022), glow=0.8)
    for y, w, h, z in ((1.52, 0.035, 0.6, 0.03), (1.52, 0.5, 0.035, 0.032)):
        piece.add(block(w, h, 0.03), orange, at=(door, y, front + z), surface="wood")
    piece.add(block(0.56, 0.5, 0.02), tuple(c * 0.86 for c in orange), at=(door, 0.62, front + 0.01), surface="wood")
    piece.add(ball(0.04), BRASS, at=(door + 0.34, 1.02, front + 0.05))
    awning = corrugated(1.15, 0.62)
    awning.transform(Matrix.Rotation(-1.15, 4, "X"))
    piece.add(awning, (0.66, 0.77, 0.81), at=(door, 2.32, front + 0.3), turn=(0.03, 0, -0.045), vary=0, surface="metal")
    for x in (-0.5, 0.5):
        bar(piece, (door + x, 2.44, front), (door + x, 2.2 - x * 0.045, front + 0.52), 0.014, IRON, sides=3)
    add_doormat(piece, (door, 0, front + 0.34), (0.38, 0.48, 0.36), (0.74, 0.71, 0.60), -0.05)
    add_window(piece, (0.32, 1.5, front + 0.02), 0.5, 0.62, (0.80, 0.77, 0.68), 0x4E7E9A, bars=(0, 1))
    add_window(piece, ((seam + right) / 2, 1.55, front + 0.03), 0.52, 0.8, (0.80, 0.77, 0.68), 0xC8A048, open_part=0.35)
    add_tins(piece, ((seam + right) / 2, 1.0, front + 0.03), 0.7, (0xE8E0D0, 0xB070A0))
    # Drawn with chalk as high as a child reaches: the sun, a boat on the waves, and a fish.
    chalk, z = 0xF0ECDC, front + 0.012
    x, y = 0.3, 0.62
    drawing = [
        [(-0.22, 0.08), (0.16, 0.08), (0.08, -0.04), (-0.14, -0.04), (-0.22, 0.08)],
        [(-0.03, 0.08), (-0.03, 0.34), (0.13, 0.13), (-0.03, 0.13)],
        [(-0.3, -0.12), (-0.2, -0.07), (-0.1, -0.13), (0.0, -0.08), (0.1, -0.13), (0.2, -0.07), (0.3, -0.12)],
    ]
    for points in drawing:
        piece.add(line([(x + a, y + b, z) for a, b in points], 0.014, 3), chalk, vary=0)
    piece.add(pin(0.07, 0.015, 8), 0xE8C050, at=(x + 0.24, y + 0.32, z), turn=FLAT, vary=0)
    # The roof: a deck chair, a garden in crates, and beans on what they found to climb.
    add_deck_chair(piece, (-0.95, top - 0.02, 0.25))
    for i, x in enumerate((-0.25, 0.1, 0.45)):
        piece.add(block(0.3, 0.2, 0.3), (OAK[1], (0.62, 0.35, 0.28), (0.34, 0.49, 0.51))[i], at=(x, top + 0.09, -0.75), turn=(piece.jitter(0.2), 0, 0), surface="wood")
        add_plant(piece, (x, top + 0.2, -0.75), 0.17, (0xC8402E, None, 0xE0C050)[i], 4)
    add_bean_wheel(piece, (0.1, top + 0.15, -0.85))
    add_stovepipe(piece, (1.25, height + 0.05, -0.55), 3.2)
    piece.mark("steam", (1.25, 3.2, -0.55))
    piece.mark("light", (door, 1.9, front + 0.5))
    drop_unseen(piece)
    return piece


# The doors.

ROSES = ((0.82, 0.60, 0.63), (0.69, 0.43, 0.49), (0.90, 0.82, 0.75), (0.74, 0.50, 0.55), (0.81, 0.65, 0.66))


def paint_doors(piece, part, at, _normal, color, _middle):
    info = piece.infos[part]
    if "knob" in info:
        # Every hand that ever opened it has left some of the paint behind, and so has the weather.
        x, y = info["knob"]
        worn = 0.8 * ramp(0.34, 0.08, math.hypot(at.x - x, at.y - y))
        bare = OAK[2] if sum(color) > 1.9 else OAK[0]
        color = mix(age_paint(color, at, 2.3, 0.25, x), bare, worn)
        return add_foot(color, at, 0.5, 0.5)
    if info.get("roof"):
        value = 1.04 + 0.1 * value_noise(at, 1.2, 4)
        return mix(tuple(c * value for c in color), GRIME, 0.3 * ramp(0.5, 1.2, at.z + 0.3 * value_noise(at, 1.8, 2)))
    return color


def add_old_door(piece, at, width, tall, color, knob, turn=(0, 0, 0)):
    leaf = block(width, tall, 0.07)
    if turn == (0, 0, 0):
        cut(leaf, 1, [0.4 - tall / 2, knob[1] - 0.22 - tall / 2, knob[1] + 0.2 - tall / 2], lambda face: face.normal.z > 0.9)
        cut(leaf, 0, [width * 0.12], lambda face: face.normal.z > 0.9)
    piece.add(leaf, color, at=at, turn=turn, info={"knob": knob}, vary=0.03, surface="wood")


def add_cat_flap(piece, x, z):
    """Somebody has just gone through it."""
    piece.add(block(0.3, 0.32, 0.03), (0.52, 0.40, 0.36), at=(x, 0.24, z), surface="wood")
    piece.add(block(0.22, 0.23, 0.01), WARM, at=(x, 0.24, z + 0.018), glow=1.0)
    piece.add(block(0.215, 0.22, 0.014), ROSES[1], at=(x, 0.255, z + 0.055), turn=(0, -0.35, 0), surface="wood")


def add_doors_roof(piece, low, high, front, back, slope, half):
    """Seen most of all: greenhouse windows on the left, and on the right the doors for which no wall was left."""
    roof = Nest(piece, (0, (low + high) / 2 + 0.02, (front + back) / 2), (0, slope, 0))
    length = math.hypot(front - back, high - low) + 0.3
    split = -0.1
    roof.add(box(half * 2 + 0.24, 0.06, length, chamfer=0.015), (0.50, 0.36, 0.39), info={"roof": True}, surface="wood")
    frames = ((0.78, 0.74, 0.64), ROSES[0], (0.51, 0.64, 0.65), (0.76, 0.72, 0.62))
    for i in range(2):
        for j in range(2):
            w, d = (split + half + 0.05) / 2, (length - 0.1) / 2
            cx, cz = -half - 0.02 + w * (i + 0.5), -length / 2 + 0.05 + d * (j + 0.5)
            look = {"info": {"roof": True}, "surface": "wood"}
            for n in range(4):
                bright = piece.random.uniform(0.7, 1.05)
                px, pz = (n % 2 - 0.5) * w * 0.46, (n // 2 - 0.5) * d * 0.46
                roof.add(block(w * 0.42, 0.02, d * 0.42), 0xFFA850, at=(cx + px, 0.045, cz + pz), glow=bright * 0.55)
            askew = piece.jitter(0.012)
            bars = ((-0.47, 0, 0.08, d - 0.01, 0), (0.47, 0, 0.08, d - 0.01, 0), (0, -0.47, w, 0.08, 1), (0, 0.47, w, 0.08, 1), (0, 0, 0.05, d, 2), (0, 0, w, 0.05, 3))
            for dx, dz, bw, bd, n in bars:
                at = (cx + dx * w, 0.056 + 0.0017 * n + 0.007 * (i + j % 2 * 0.5), cz + dz * d)
                roof.add(block(bw, 0.05, bd), frames[i + j * 2], at=at, turn=(askew, 0, 0), **look)
    # Plants press against the glass from inside.
    for px, pz, size in ((-1.5, 0.85, 0.16), (-1.32, 0.6, 0.11), (-0.45, -0.72, 0.15), (-0.3, -0.45, 0.1), (-0.62, 0.9, 0.1)):
        roof.add(pin(size, 0.008, 6), 0x4E7030, at=(px, 0.057, pz), glow=0.2)
    # Three doors, with their knobs still on, and one with its letter box. Rain has never minded.
    for i, (px, wide, long, color, panels) in enumerate(((0.26, 0.64, 2.1, ROSES[3], 2), (0.94, 0.68, 2.16, ROSES[2], 1), (1.6, 0.62, 2.06, ROSES[1], 2))):
        lift = 0.055 + 0.012 * (i % 2)
        leaf = Nest(piece)
        leaf.matrix = roof.matrix @ Matrix.Translation((px, lift, 0.17 + piece.jitter(0.04))) @ Nest.rotate((piece.jitter(0.025), 0, 0))
        slab = block(wide, 0.05, long)
        cut(slab, 2, [-0.3, 0.4], facing_up)
        leaf.add(slab, color, info={"roof": True}, vary=0.02, surface="wood")
        shade = tuple(c * 0.86 for c in color)
        for n in range(3):
            for m in range(panels):
                across = 0 if panels == 1 else (m - 0.5) * wide * 0.44
                panel = block(wide * (0.66 if panels == 1 else 0.34), 0.016, long * 0.25)
                leaf.add(panel, shade, at=(across, 0.028, (n - 1) * long * 0.31), info={"roof": True, "lies": True}, surface="wood")
        leaf.add(ball(0.05), BRASS, at=(wide * 0.4, 0.055, 0.1))
        if i == 1:
            leaf.add(block(0.26, 0.02, 0.07), BRASS, at=(0, 0.036, 0.16), surface="metal")
    # A sheet of steel above them, where the doors ended, and one across a joint that did leak.
    roof.add(block(2.02, 0.03, 0.42), (0.55, 0.53, 0.55), at=(0.965, 0.075, -length / 2 + 0.2), turn=(0.015, 0, 0), info={"roof": True}, surface="metal")
    roof.add(block(0.5, 0.02, 0.46), (0.43, 0.59, 0.63), at=(0.62, 0.115, -0.42), turn=(0.09, 0, 0), info={"roof": True}, surface="metal")
    for nx in (-0.21, 0.21):
        for nz in (-0.19, 0.19):
            roof.add(block(0.035, 0.012, 0.035), (0.33, 0.28, 0.26), at=(0.62 + nx, 0.129, -0.42 + nz), info={"lies": True})
    # A tyre and a brick keep them down when it blows.
    roof.add(ring(0.25, 0.085, 10, 5), (0.27, 0.28, 0.30), at=(1.32, 0.16, 0.62))
    roof.add(block(0.24, 0.1, 0.12), (0.60, 0.38, 0.30), at=(0.3, 0.15, 0.85), turn=(0.5, 0, 0), surface="canvas")
    return roof


def build_doors_home():
    """A cabin of doors and windows in every shade of rose, from houses that are gone. Half of its roof
    is windows too, lit from below, and the other half more doors. Only one of them opens, and the mat tells which."""
    piece = start_building("doorsHome", paint_doors, weathering)
    front, back = 1.05, -1.15
    half = 1.8
    low, high = 2.62, 3.05
    slope = math.atan2(high - low, front - back)
    # What is behind the doors, higher at the back.
    core = prism([(back + 0.05, 0), (front - 0.05, 0), (front - 0.05, low - 0.06), (back + 0.05, high - 0.06)], half * 2 - 0.1, 0)
    core.transform(Matrix(((0, 1, 0, -half + 0.05), (0, 0, 1, 0), (1, 0, 0, 0), (0, 0, 0, 1))))
    bmesh.ops.recalc_face_normals(core, faces=core.faces)
    piece.add(core, (0.40, 0.27, 0.26))
    doors = [(-1.42, 0.7, 2.1), (-0.7, 0.68, 2.16), (0.02, 0.7, 2.08), (0.74, 0.7, 2.12), (1.43, 0.64, 2.02)]
    # No house that is gone had its doors at the same height.
    real = 2
    for i, (x, width, tall) in enumerate(doors):
        color = ROSES[i]
        lit = i in (0, 3)
        knob = (x + width * 0.38, 1.02)
        add_old_door(piece, (x, tall / 2 + 0.04, front), width, tall, color, knob, (0, 0, 0))
        face = front + 0.04
        shade = tuple(c * 0.84 for c in color)
        panel = {"info": {"lies": True}, "surface": "wood", "vary": 0.03}
        if lit:
            glass = 0.6 if i == 0 else width * 0.66
            piece.add(block(glass, 0.9, 0.02), WARM, at=(x, 1.45, face), glow=1.15)
            if i == 0:
                # One clear pane, for whoever sits behind it.
                for y in (0.985, 1.915):
                    piece.add(block(glass + 0.06, 0.04, 0.05), color, at=(x, y, face + 0.02))
                for dx in (-glass / 2, glass / 2):
                    piece.add(block(0.04, 0.95, 0.056), color, at=(x + dx, 1.45, face + 0.02))
                add_shark(piece, (x, 1.4, face + 0.012))
            else:
                piece.add(block(glass - 0.012, 0.42, 0.02), 0x8A6A9A, at=(x, 1.21, face + 0.012), glow=0.75)
                piece.add(block(0.035, 0.9, 0.03), color, at=(x, 1.45, face + 0.026))
                for y in (1.2, 1.55):
                    piece.add(block(glass - 0.006, 0.035, 0.026), color, at=(x, y, face + 0.022))
            piece.add(block(width * 0.66, 0.5, 0.025), shade, at=(x, 0.55, face), **panel)
        elif i == 1:
            for px in (-0.15, 0.15):
                for y, h in ((0.5, 0.62), (1.15, 0.45), (1.72, 0.5)):
                    piece.add(block(0.21, h, 0.025), shade, at=(x + px, y, face), **panel)
            add_number(piece, 5, x, 2.0, face + 0.006, 0.14, (0.82, 0.68, 0.42))
        elif i == real:
            piece.add(pin(0.17, 0.025, 10), WARM, at=(x, 1.62, face), turn=FLAT, glow=1.3)
            piece.add(ring(0.17, 0.03, 10, 4), (0.62, 0.38, 0.41), at=(x, 1.62, face + 0.01), turn=FLAT, surface="wood")
            piece.add(block(0.44, 0.5, 0.025), shade, at=(x, 0.86, face), **panel)
            add_cat_flap(piece, x - 0.04, face)
        else:
            for y in (0.42, 0.85, 1.28, 1.7):
                piece.add(block(width * 0.7, 0.3, 0.025), shade, at=(x, y, face), **panel)
        piece.add(ball(0.045), BRASS, at=(*knob, face + 0.04))
        # Seams between them, stopped with laths.
        if i:
            piece.add(block(0.055, 2.1, 0.05), (0.48, 0.33, 0.29), at=(x - width / 2 - 0.02, 1.05, front + 0.035), turn=(0, 0, piece.jitter(0.012)), surface="wood")
    # Windows laid on their sides above the doors.
    x = -half + 0.05
    for i, width in enumerate((0.95, 0.6, 1.1, 0.75)):
        glass = (WARM, 0xFFC070, WARM, 0xF09060)[i]
        piece.add(block(width - 0.12, 0.26, 0.03), glass, at=(x + width / 2, 2.4, front + 0.01), glow=1.15)
        frame = ((0.80, 0.76, 0.66), (0.64, 0.38, 0.42), (0.78, 0.73, 0.62), (0.44, 0.56, 0.55))[i]
        for dx in (0.04, width - 0.04):
            piece.add(block(0.07, 0.4, 0.07), frame, at=(x + dx, 2.4, front + 0.02), surface="wood")
        for y in (2.235, 2.565):
            piece.add(block(width - 0.02, 0.06, 0.074), frame, at=(x + width / 2, y, front + 0.02), surface="wood")
        x += width + 0.02
    # The sides are doors too, taller towards the back.
    for side in (-1, 1):
        for i in range(3):
            z = back + 0.4 + i * 0.7
            tall = high - (z - back) * math.tan(slope) - 0.12
            color = ROSES[(i * 2 + side) % 5]
            spot = (side * half, tall / 2, z)
            add_old_door(piece, spot, 0.67, tall, color, (9, 1), (side * math.pi / 2, 0, 0))
            for y, h in ((0.55, 0.6), (1.5, 0.8)):
                piece.add(block(0.42, h, 0.02), tuple(c * 0.86 for c in color), at=(side * (half + 0.037), y, z), turn=(side * math.pi / 2, 0, 0), info={"lies": True}, surface="wood")
    roof = add_doors_roof(piece, low, high, front, back, slope, half)
    pipe = roof.spot((0.75, 0.09, -0.85))
    add_stovepipe(piece, pipe, 3.2 + 0.25)
    piece.mark("steam", (pipe.x, 3.45, pipe.z))
    # The real door: a mat, a step, a lamp, and slippers rather than boots.
    door = doors[real][0]
    add_doormat(piece, (door, 0, front + 0.38), (0.40, 0.50, 0.52), (0.80, 0.75, 0.62), 0.04)
    add_lamp(piece, (door, 2.2, front + 0.05))
    add_tins(piece, (-1.05, 0.34, front + 0.06), 1.2, (0xE8E0D0, 0xD87090, 0xE8E0D0, 0xD87090))
    add_boots(piece, (0.62, 0, front + 0.22), 0.2, 0x4E7A8A)
    # A rose, trained up the corner, and what it has dropped.
    stem = [(1.66, 0, front + 0.16), (1.72, 0.7, front + 0.12), (1.6, 1.4, front + 0.1), (1.7, 2.1, front + 0.1), (1.45, 2.62, front + 0.1)]
    piece.add(pin(0.17, 0.3, 9, 0.2), (0.68, 0.69, 0.66), at=(1.66, 0.15, front + 0.2), surface="metal", smooth=True)
    piece.add(line(stem, 0.025, 3), 0x5E5A38)
    for i, (px, y, z) in enumerate([*stem[1:], (1.62, 1.05, front + 0.12), (1.68, 1.78, front + 0.1), (1.05, 2.72, front + 0.08)]):
        add_plant(piece, (px, y - 0.08, z), 0.14 + 0.02 * (i % 2), 0xE07888, 2)
    for _ in range(9):
        a = piece.random.uniform(0, math.tau)
        x, z = 1.5 + piece.jitter(0.42), front + 0.42 + piece.jitter(0.22)
        petal = quad([(math.cos(a + t) * 0.032, 0, -math.sin(a + t) * 0.022) for t in (0, 1.6, 3.1, 4.7)])
        piece.add(petal, 0xE08894, at=(x, 0.008 + piece.random.uniform(0, 0.004), z), info={"lies": True})
    piece.mark("light", (door, 1.9, front + 0.5))
    drop_unseen(piece)
    return piece


# The deckhouse.

OCHRE = (0.88, 0.66, 0.33)
TRIM = (0.80, 0.75, 0.62)
OXBLOOD = (0.54, 0.33, 0.27)
SCRUBBED = (0.72, 0.78, 0.73)
ROOF_TOP = 2.45
# Along the rail of the roof: where its feet stand, and rust runs down from.
POSTS = [(-1.62, 1.0), (-1.62, -1.1), (1.62, -1.1), (1.62, 1.0)]


def paint_deckhouse(piece, part, at, normal, color, _middle):
    info = piece.infos[part]
    kind = info.get("kind")
    if kind == "wall":
        # Rust runs down wherever a foot of the rail is, on every side.
        along = at.x if abs(normal.z) > 0.7 else at.z
        color = add_runs(age_paint(color, at, 2.3, 0.2), Vector((along, at.y, 0)), ((0.95, 2.1, 0.7, 0.13), (-1.05, 2.1, 0.9, 0.15), (0.05, 2.1, 0.55, 0.12)), most=0.45)
        return add_foot(color, at, 0.55, 0.3, 0.2)
    if kind == "roof":
        # Trodden from the ladder to the hatch and to the warm pipe.
        path = min(abs(at.z - 0.55) + 0.4 * max(0, abs(at.x) - 1.2), math.hypot(at.x - 0.6, at.z + 0.1))
        color = mix(color, (0.84, 0.79, 0.68), 0.6 * ramp(0.7, 0.1, path + 0.2 * value_noise(at, 1.6, 3)))
        edge = min(1.79 - abs(at.x), 1.24 + at.z, 1.14 - at.z)
        return mix(tuple(c * (1 + 0.07 * value_noise(at, 1.1, 9)) for c in color), GRIME, 0.22 * ramp(0.4, 0.0, edge))
    if kind == "door":
        return mix(color, STEEL, 0.6 * ramp(0.3, 0.06, math.hypot(at.x - 0.38, at.y - 1.08)))
    return color


def add_draught_marks(piece, x, z):
    """How deep she lay in the water, on the side towards the camera, in feet, with the last one that counts painted over."""
    side = Nest(piece, (x, 0, z), (-math.pi / 2, 0, 0))
    for i, number in enumerate((4, 5, 6, 7)):
        y = 0.42 + i * 0.4
        for bars in DIGIT_BARS[number]:
            (ax, ay), (bx, by) = bars
            wide, tall = (0.11 + 0.028, 0.028) if ay == by else (0.028, 0.09)
            side.add(quad([(-wide / 2, -tall / 2, 0), (wide / 2, -tall / 2, 0), (wide / 2, tall / 2, 0), (-wide / 2, tall / 2, 0)]), (0.93, 0.89, 0.78), at=((ax + bx) / 2, y + (ay + by) / 2, 0.006 if ay == by else 0.003), vary=0, info={"lies": True})
        for k in range(1, 4):
            if y + k * 0.1 < 1.95:
                side.add(quad([(-0.03, -0.009, 0), (0.05, -0.009, 0), (0.05, 0.009, 0), (-0.03, 0.009, 0)]), (0.93, 0.89, 0.78), at=(0.17, y + k * 0.1, 0.004), vary=0, info={"lies": True})


def digit(bars):
    """The strokes of a digit 11 cm wide and 18 cm tall, by the letters that seven-segment displays use."""
    ends = {
        "a": ((0, 0.18), (0.11, 0.18)),
        "b": ((0.11, 0.09), (0.11, 0.18)),
        "c": ((0.11, 0), (0.11, 0.09)),
        "d": ((0, 0), (0.11, 0)),
        "e": ((0, 0), (0, 0.09)),
        "f": ((0, 0.09), (0, 0.18)),
        "g": ((0, 0.09), (0.11, 0.09)),
    }
    return [ends[letter] for letter in bars]


DIGIT_BARS = {4: digit("fgbc"), 5: digit("afgcd"), 6: digit("afgecd"), 7: digit("abc")}


def add_porthole(piece, at, size, turn, glow=1.3):
    nest = Nest(piece, at, turn)
    nest.add(pin(size, 0.03, 12), WARM, at=(0, 0, 0.01), turn=FLAT, glow=glow, info={"lies": True})
    # What it hides of the wall is no more than itself.
    nest.add(ring(size, 0.04, 12, 5), BRASS, at=(0, 0, 0.02), turn=FLAT, surface="metal", smooth=True, info={"strength": 0.4, "lies": True})
    nest.add(block(size * 2, 0.02, 0.02), BRASS, at=(0, 0, 0.035))


def build_deckhouse():
    """The deckhouse of a ship that needed it no longer, in ochre: portholes, a round-cornered door, a
    lit skylight and a rail on its roof, and a cat beside the warm stovepipe. It stands with its west side to the camera."""
    piece = start_building("deckhouse", paint_deckhouse, weathering)
    front = 1.05
    outline = [(-1.7, -1.15), (1.7, -1.15), (1.7, 0.7), (1.35, front), (-1.35, front), (-1.7, 0.7)]
    walls = prism(outline, 2.3, 0)
    cut(walls, 1, [0.5, 1.4, 1.95], is_side)
    cut(walls, 2, [-0.55, 0.1], lambda face: abs(face.normal.x) > 0.9)
    cut(walls, 0, [-0.45, 0.15, 1.1], lambda face: face.normal.z > 0.9)
    # Many coats, one over the other, so that little of the steel shows through.
    piece.add(walls, OCHRE, info={"kind": "wall", "strength": 0.6}, vary=0, surface="metal")

    def larger(by):
        return [(x + math.copysign(by, x), z + math.copysign(by, z)) for x, z in outline]

    steel = {"vary": 0.02, "surface": "metal"}
    piece.add(prism(larger(0.03), 0.22, 0), OXBLOOD, **steel)
    piece.add(prism(larger(0.04), 0.08, 0), TRIM, at=(0, 2.08, 0), info={"strength": 0.6}, **steel)
    piece.add(prism(larger(0.16), 0.11, 0.02), OXBLOOD, at=(0, 2.3, 0), **steel)
    roof = prism(larger(0.09), 0.05, 0)
    cut(roof, 0, steps(-1.8, 1.8, 0.7), facing_up)
    cut(roof, 2, [-0.55, 0.1, 0.6], facing_up)
    piece.add(roof, SCRUBBED, at=(0, 2.4, 0), info={"kind": "roof", "strength": 0.8}, vary=0, surface="canvas")
    top = ROOF_TOP
    # The door, with a sill to step over, and a porthole of its own.
    door = 0.62
    shape = [(-0.42, 0), (0.42, 0), (0.42, 1.75), (0.27, 1.95), (-0.27, 1.95), (-0.42, 1.75)]

    def upright(points, thick, color, y, z, **options):
        slab = prism(points, thick, 0.012)
        slab.transform(Matrix.Rotation(-math.pi / 2, 4, "X"))
        bmesh.ops.recalc_face_normals(slab, faces=slab.faces)
        piece.add(slab, color, at=(door, y, z), surface="metal", **options)

    upright([(x * 1.18, y * 1.04) for x, y in shape], 0.06, TRIM, 0.1, front + 0.05, info={"strength": 0.6})
    upright(shape, 0.06, (0.33, 0.50, 0.52), 0.14, front + 0.09, info={"kind": "door", "strength": 0.7})
    piece.add(box(1.05, 0.14, 0.2, chamfer=0.015), OXBLOOD, at=(door, 0.07, front + 0.1), surface="metal")
    add_porthole(piece, (door, 1.62, front + 0.09), 0.15, (0, 0, 0))
    add_porthole(piece, (-0.12, 1.5, front), 0.19, (0, 0, 0))
    piece.add(ring(0.09, 0.018, 8, 3), BRASS, at=(door - 0.24, 1.08, front + 0.13), turn=FLAT)
    add_lamp(piece, (door, 2.2, front + 0.06))
    add_doormat(piece, (door, 0, front + 0.46), (0.52, 0.31, 0.26), (0.74, 0.67, 0.52), 0.08)
    add_boots(piece, (door + 0.68, 0, front + 0.2), -0.3, 0xD8B040)
    add_window(piece, (-0.86, 1.45, front + 0.01), 0.72, 0.72, TRIM, 0xB85A48)
    add_tins(piece, (-0.86, 0.92, front + 0.02), 0.86, (0xD8583E, 0xE8C050, 0xD8583E))
    # The side that everyone sees from the fire.
    add_porthole(piece, (-1.7, 1.42, -0.2), 0.2, (-math.pi / 2, 0, 0), 1.1)
    add_draught_marks(piece, -1.704, -0.98)
    add_life_ring(piece, (-1.76, 1.3, 0.4), (0, 0, math.pi / 2), 0.22)
    # On the roof: a rail, a skylight with its two wings, the stovepipe, and who sleeps beside it.
    rail = {"surface": "metal", "info": {"strength": 0.5}}
    for x, z in [*POSTS, (-1.62, 0), (1.62, 0), (0, -1.1)]:
        # Somebody came aboard too fast.
        out = 0.1 if (x, z) == (-1.62, 0) else 0.0
        bar(piece, (x, top, z), (x - out, top + 0.36, z), 0.022, TRIM, **rail)
    tops = [Vector((x, top + 0.36, z)) for x, z in (POSTS[0], (-1.72, 0.0), *POSTS[1:])]
    piece.add(line(tops, 0.026, 4), TRIM, **rail)
    piece.add(box(1.0, 0.16, 0.8, chamfer=0.015), OAK[1], at=(-0.55, top + 0.08, -0.1), surface="wood")
    for side in (-1, 1):
        wing = Nest(piece, (-0.55, top + 0.26, -0.1 + side * 0.2), (0, side * 0.45, 0))
        wing.add(block(0.98, 0.04, 0.46), OAK[0], surface="wood")
        for i in range(3):
            wing.add(block(0.25, 0.012, 0.32), WARM, at=(-0.31 + i * 0.31, 0.024, 0), glow=0.6)
    add_stovepipe(piece, (0.95, top, -0.6), 3.2, 0.0)
    add_cat(piece, (0.86, top, 0.1), 0.35)
    add_life_ring(piece, (0.35, top + 0.05, -0.62), (0.4, 0, 0), 0.24)
    # A line, coiled as they teach it.
    for i in range(3):
        piece.add(ring(0.2 - i * 0.055, 0.026, 10, 4), (0.62, 0.56, 0.44), at=(-1.3, top + 0.024, 0.72), surface="canvas", smooth=True)
    piece.mark("light", (0.2, 1.9, front + 0.5))
    # In front of the wall between the window and the door, for whoever waters the flowers.
    piece.mark("person", (-0.86, 0, front + 0.85))
    drop_unseen(piece, (90,))
    return piece


PIECES = [build_deckhouse, build_container_home, build_doors_home]
