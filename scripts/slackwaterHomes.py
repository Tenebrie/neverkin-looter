"""Two of the three cabins of Home on Slackwater Row, for `npm run models:slackwater`, and what all three have. The third is in
`slackwaterDoorsHome.py`. Each stands with its front to the south.

They are as old as each other, and one sees who lives in them:

- The container's gardener paints as far up as an arm reaches, and spends the rest of the day on the roof.
- The deckhouse is still a ship to its owner: painted over and over, scrubbed, and with its draught marks touched up.
"""

import math

import bmesh
from mathutils import Matrix, Vector

from slackwaterConduit import Nest, bar, prism, scaled
from slackwaterKit import IRON, Sway, ball, box, cut, cylinder, facing_up, line, mix, ramp, ring, sag, steps, value_noise
from slackwaterTrades import loft, sheet
from wornBuildings import (
    GRIME,
    OAK,
    RUST,
    add_bush,
    add_flat_boards,
    add_foot,
    add_moss,
    add_runs,
    age_paint,
    block,
    drop_unseen,
    get_strength,
    pin,
    quad,
    settle,
    start_building,
    warped,
)
from wornRoofs import (
    add_brick,
    add_crate_of_plants,
    add_ladder,
    add_parasol,
    add_sail,
    add_ship_wheel,
    add_sunflower,
    add_trailer,
    add_tub,
    add_upturned_boat,
)
from wornShapes import add_lashing, crooked

WARM = 0xFFAA4E
CREAM = 0xCFC4A4
FLAT = (0, math.pi / 2, 0)
BRASS = (0.66, 0.52, 0.30)
STEEL = (0.52, 0.55, 0.56)


def is_side(face):
    return abs(face.normal.y) < 0.5


def corrugated(width, height, wave=0.2, depth=0.045, ends=True):
    """A sheet of ribbed steel facing south, ribs upright, around its middle, 4 cm thick behind. Without `ends` it is open above
    and below, for walls, where nobody sees them."""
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
    bm.normal_update()
    bmesh.ops.delete(bm, geom=[face for face in bm.faces if abs(face.normal.y) > 0.9], context="FACES")
    # Its ends from step to step, as one long face would fall into needles.
    for (left, z), (right, next_z) in zip(front, front[1:]) if ends else ():
        for y, way in ((height / 2, -1), (-height / 2, 1)):
            corners = [(left, y, -0.04), (right, y, -0.04), (right, y, next_z), (left, y, z)]
            bm.faces.new([bm.verts.new(corner) for corner in corners[::way]])
    return bm


def weathering(piece, part, at, _normal):
    """Damp at the foot, where rain splashes up from the deck."""
    return get_strength(piece, part), 0.5 * ramp(0.3, 0.0, at.y)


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
        nest.add(block(0.07, height + 0.05, 0.08), frame, at=(x, 0, 0.03), **look)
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
        add_bush(piece, nest.spot((x, 0.19, 0.13)), 0.14, blossom, 7, 3)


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


def add_stovepipe(piece, at, top, ties=()):
    """From the roof up to `top`, in three lengths that never quite met, with a hat that a storm has bent, and wires to wherever
    `ties` are."""
    x, y, z = at
    steel = (0.52, 0.52, 0.52)
    piece.add(pin(0.18, 0.11, 9, 0.12), (0.56, 0.53, 0.48), at=(x, y + 0.03, z), surface="metal")
    tall = top - 0.12 - y
    knees = [Vector((x, y, z)), Vector((x + 0.035, y + tall * 0.38, z)), Vector((x - 0.03, y + tall * 0.7, z + 0.02)), Vector((x + 0.015, top - 0.12, z))]
    for i, (low, high) in enumerate(zip(knees, knees[1:])):
        shape = line([low, high + (high - low).normalized() * 0.04], 0.1 - 0.008 * i, 9)
        piece.add(shape, (steel, RUST, (0.60, 0.61, 0.61))[i], surface="metal", smooth=True)
        piece.add(ring(0.103 - 0.008 * i, 0.018, 9, 4), IRON, at=high, turn=(0, 0.08, piece.jitter(0.2)))
    for a in (0.3, 2.4, 4.5):
        out = Vector((math.cos(a) * 0.08, 0, math.sin(a) * 0.08))
        bar(piece, knees[-1] + out, knees[-1] + out + Vector((0, 0.13, 0)), 0.01, IRON, sides=3)
    piece.add(pin(0.2, 0.11, 9, 0.03), steel, at=(x + 0.03, top + 0.04, z), turn=(0, 0.1, -0.22), surface="metal")
    for end in ties:
        piece.add(line([knees[-1] - Vector((0, 0.05, 0)), end], 0.007, 3), IRON)
        piece.add(ring(0.03, 0.01, 6, 3), IRON, at=end)


def add_lamp(piece, at):
    """A bulkhead lamp over a door."""
    x, y, z = at
    piece.add(block(0.2, 0.1, 0.1), IRON, at=(x, y + 0.08, z + 0.04))
    piece.add(ball(0.09), 0xFFD28A, at=(x, y, z + 0.09), glow=2.4)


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
        # Rain runs off its lower end, and has eaten through the paint there.
        rusty = 0.55 * ramp(1.0, 1.3, at.z + 0.15 * value_noise(at, 1.7, 8))
        return mix(tuple(min(1, c * (1.12 + 0.08 * value_noise(at, 1.0, 4))) for c in color), RUST, 0.7 * rusty)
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
        for low, high, x in (((0.02, 0.42), (0.5, -0.42), side), ((0.02, -0.3), (0.36, 0.2), side * 1.13)):
            chair.add(line([(x, *low), (x, *high)], 0.024, 4), OAK[0], surface="wood")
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
        add_bush(piece, at, 0.14, None, 5)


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
        sheet = corrugated(end - start, high - low, ends=False)
        if low < REACH < high:
            brush_edge(sheet, rng, base)
        cut(sheet, 1, [0.45 - base], lambda face: face.normal.z > 0.1)
        piece.add(sheet, FADED, at=((start + end) / 2, base, front - 0.05), info={"kind": "steel"}, vary=0, surface="metal")

    add_sheet(left + 0.1, door - 0.46, 0.12, height - 0.12)
    add_sheet(door - 0.46, door + 0.46, 2.14, height - 0.12)
    add_sheet(door + 0.46, seam, 0.12, height - 0.12)
    side = brush_edge(corrugated(front - back - 0.2, height - 0.24, ends=False), rng, height / 2)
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
    # Four sheets with ribs from front to back, lapped, over a dent that many evenings have made. None is as long as the next.
    lengths = ((0.16, 0.0), (0.34, 0.09), (0.05, -0.03), (0.24, 0.05))
    for i, (past, aside) in enumerate(lengths):
        wide, long = 0.7, front - back + past
        roof = corrugated(wide, long, wave=0.23, depth=0.06)
        roof.transform(Matrix.Rotation(-math.pi / 2, 4, "X"))
        cut(roof, 2, steps(long / 2, -long / 2, 0.4), lambda face: face.normal.y > 0.1)
        x = left + 0.04 + 0.605 * i + wide / 2
        for vert in roof.verts:
            u, v = vert.co.x / wide * 2, vert.co.z / long * 2
            vert.co.y -= 0.06 * ramp(1.1, 0.1, math.hypot((x + vert.co.x + 0.4) * 0.9, vert.co.z))
            # The storm has had hold of one corner of each.
            vert.co.y += (0.05, 0.2, 0.03, 0.12)[i] * max(0, (u * (1, -1, 1, 1)[i] + 1) / 2 * (v - 0.35) / 0.65) ** 1.6
        color = ((0.44, 0.71, 0.92), (0.52, 0.78, 0.97), (0.40, 0.67, 0.89), (0.48, 0.74, 0.95))[i]
        piece.add(roof, color, at=(x, height + 0.03 + 0.03 * (i % 2), middle + aside), turn=(piece.jitter(0.025), 0, 0.012 * (-1) ** i), info={"kind": "roof"}, vary=0, surface="metal")
    # What was over the hole once it had rusted through, and what was over that.
    for size, color, at, yaw in (((0.8, 0.66), (0.80, 0.62, 0.38), (0.12, height + 0.15, 0.38), 0.16), ((0.46, 0.5), (0.42, 0.62, 0.52), (0.34, height + 0.19, 0.55), -0.3)):
        piece.add(warped(size[0], 0.02, size[1], rng, 0.07, 0.0, 0.02), color, at=at, turn=(yaw, 0.02, 0.01), info={"strength": 0.7}, surface="metal")
    add_brick(piece, (-0.16, height + 0.22, 0.2), (0.4, 0, 0))
    add_brick(piece, (0.42, height + 0.27, 0.62), (-0.5, 0, 0))
    # Over the planks, tarred felt in laps, held down by what was at hand.
    tar = (0.58, 0.60, 0.66)
    for i, z in enumerate((-0.86, -0.42, 0.04, 0.5, 0.92)):
        felt = warped(right - seam + 0.24, 0.022, 0.62, rng, 0.05, 0.0, 0.04, 3, 2)
        color = (tar, (0.66, 0.64, 0.68), (0.56, 0.70, 0.68), tar, (0.67, 0.64, 0.64))[i]
        piece.add(felt, color, at=((right + seam) / 2 + 0.05, height + 0.195 - 0.012 * i, z), turn=(piece.jitter(0.03), 0.05, piece.jitter(0.02)), surface="canvas")
    for z, x in ((-0.62, 0.0), (0.25, -0.03), (0.72, 0.04)):
        lath = warped(0.08, 0.035, right - seam + 0.36, rng, 0.03, 0.0, 0.0, 1, 2)
        piece.add(lath, OAK[2], at=((right + seam) / 2 + x, height + 0.24, z), turn=(math.pi / 2 + piece.jitter(0.09), 0, 0), surface="wood")
    top = height + 0.09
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
    awning = corrugated(1.15, 0.72)
    awning.transform(Matrix.Rotation(-1.15, 4, "X"))
    piece.add(awning, (0.66, 0.77, 0.81), at=(door, 2.32, front + 0.3), turn=(0.03, 0, -0.045), vary=0, surface="metal")
    for x in (-0.5, 0.5):
        bar(piece, (door + x, 2.44, front), (door + x, 2.2 - x * 0.045, front + 0.52), 0.014, IRON, sides=3)
    add_doormat(piece, (door, 0, front + 0.34), (0.38, 0.48, 0.36), (0.74, 0.71, 0.60), -0.05)
    add_window(piece, (0.32, 1.5, front + 0.02), 0.5, 0.62, (0.80, 0.77, 0.68), 0x4E7E9A, bars=(0, 1))
    add_window(piece, ((seam + right) / 2 - 0.006, 1.55, front + 0.03), 0.52, 0.8, (0.88, 0.84, 0.72), 0xC8A048, open_part=0.35)
    # One shutter is left, and hangs by one hinge.
    shutter = Nest(piece, (right - 0.12, 1.5, front + 0.07), (-0.55, 0, -0.14))
    shutter.add(block(0.28, 0.85, 0.03), (0.42, 0.62, 0.64), at=(0.14, 0, 0), surface="wood")
    for n in range(6):
        shutter.add(block(0.22, 0.02, 0.07), (0.42, 0.62, 0.64), at=(0.14, -0.34 + n * 0.135, 0.02), turn=(0, 0.6, 0), vary=0.12, surface="wood")
    add_tins(piece, ((seam + right) / 2, 1.0, front + 0.03), 0.7, (0xE8E0D0, 0xB070A0))
    # Drawn with chalk as high as a child reaches: the sun, a boat on the waves, and a fish.
    chalk, z = 0xF0ECDC, front + 0.012
    x, y = 0.3, 0.62
    drawing = [
        [(-0.22, 0.08), (0.16, 0.08), (0.08, -0.04), (-0.14, -0.04), (-0.22, 0.08)],
        [(-0.03, 0.08), (-0.03, 0.34), (0.13, 0.13), (-0.03, 0.13)],
        [(-0.3, -0.12), (-0.2, -0.07), (-0.1, -0.13), (0.0, -0.08), (0.1, -0.13), (0.2, -0.07), (0.3, -0.12)],
    ]
    for i, points in enumerate(drawing):
        piece.add(line([(x + a, y + b, z + i * 0.004) for a, b in points], 0.014, 3), chalk, vary=0)
    piece.add(pin(0.07, 0.015, 8), 0xE8C050, at=(x + 0.24, y + 0.32, z), turn=FLAT, vary=0)
    # The roof: a deck chair in the shade, and a garden that has begun to look for a way down.
    add_deck_chair(piece, (-0.92, top + 0.02, 0.3))
    add_parasol(piece, (-1.44, top, -0.3), (-1.36, top + 1.3, -0.24), 0.66, ((0.95, 0.80, 0.46), (0.93, 0.89, 0.78)), patch=(0.44, 0.68, 0.62))
    add_tub(piece, (-0.42, top + 0.02, -0.72), (0.07, 0, 0.03), (0xF0E8DC, 0xE0563E, 0xF0C850, 0xE0563E))
    add_crate_of_plants(piece, (0.5, top + 0.02, -0.8), 0.16, (0.46, 0.3, 0.36), (0.74, 0.42, 0.33), (None, 0xF0C850))
    add_crate_of_plants(piece, (0.62, top + 0.02, 0.05), -0.24, (0.36, 0.24, 0.62), (0.40, 0.58, 0.60), (0xB878C8, None), 0.04)
    add_bean_wheel(piece, (0.42, top + 0.2, -0.85))
    for x, z, tall, turn in ((-0.9, -0.78, 0.95, 0.25), (-0.06, -0.86, 1.2, -0.2), (0.68, -0.7, 0.8, 0.5)):
        add_sunflower(piece, (x, top + 0.25, z), tall, turn)
    # Down over the edge, along the seam, to the shelf.
    add_trailer(piece, [(0.62, top + 0.22, 0.3), (0.7, top + 0.1, 0.75), (0.72, top + 0.02, 1.2), (0.7, 2.2, 1.27), (0.78, 1.85, 1.24), (0.72, 1.5, 1.22), (0.8, 1.2, 1.22)], 0.15, 0xF0A0B0)
    add_trailer(piece, [(0.66, top + 0.2, 0.2), (0.9, top + 0.18, 0.62), (1.2, top + 0.14, 0.9), (1.35, top + 0.08, 1.26), (1.38, 2.25, 1.3), (1.3, 2.02, 1.26)], 0.14)
    # The can, and the ladder that it goes up by.
    can = Nest(piece, (-0.38, top + 0.06, 0.62), (0.6, 0, 0))
    can.add(pin(0.11, 0.2, 9, 0.09), (0.50, 0.66, 0.60), at=(0, 0.1, 0), surface="metal", smooth=True)
    can.add(line([(0.08, 0.07, 0), (0.24, 0.23, 0)], 0.018, 4), (0.50, 0.66, 0.60))
    can.add(line([(-0.09, 0.16, 0), (-0.17, 0.2, 0), (-0.1, 0.03, 0)], 0.012, 4), (0.50, 0.66, 0.60))
    add_ladder(piece, (-1.46, 0.02, front + 0.36), (-1.42, height + 0.62, front + 0.04))
    add_stovepipe(piece, (1.25, height + 0.14, -0.45), 3.34, ((1.6, height + 0.18, 0.3), (0.85, height + 0.16, 0.4)))
    piece.mark("steam", (1.27, 3.4, -0.45))
    piece.mark("light", (door, 1.9, front + 0.5))
    settle(piece, (-0.025, 0.012), (0.024, 0))
    drop_unseen(piece)
    return piece


# The deckhouse.

OCHRE = (0.88, 0.66, 0.33)
TRIM = (0.80, 0.75, 0.62)
OXBLOOD = (0.54, 0.33, 0.27)
SCRUBBED = (0.56, 0.62, 0.60)
ROOF_TOP = 2.45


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
        color = mix(color, (0.66, 0.63, 0.55), 0.6 * ramp(0.7, 0.1, path + 0.2 * value_noise(at, 1.6, 3)))
        edge = min(1.79 - abs(at.x), 1.24 + at.z, 1.14 - at.z)
        return mix(tuple(min(1, c * (1.07 + 0.07 * value_noise(at, 1.1, 9))) for c in color), GRIME, 0.1 * ramp(0.4, 0.0, edge))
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


def add_deck_cloths(piece):
    """Sailcloth over the steel, a strip at a time, each lapped over the last, and patched where the hatch was dragged across. It has
    greyed, as a white roof is the first thing that one sees from above, before anyone who stands beside it."""
    rng = piece.random
    y = ROOF_TOP + 0.012
    for i, (z, long, x) in enumerate(((-0.95, 3.46, 0.02), (-0.42, 3.56, 0.0), (0.12, 3.44, 0.05), (0.66, 3.2, 0.08))):
        strip = warped(0.62, 0.02, long, rng, 0.05, 0.0, 0.035, 2, 6)
        for vert in strip.verts:
            vert.co.y += 0.014 * math.sin(vert.co.z * 4.3 + i * 1.7) + 0.014
        color = ((0.55, 0.63, 0.63), (0.61, 0.65, 0.62), (0.53, 0.64, 0.66), (0.59, 0.64, 0.63))[i]
        piece.add(strip, color, at=(x, y + 0.012 * (i % 2), z), turn=(math.pi / 2 + piece.jitter(0.014), 0, 0), info={"kind": "roof"}, surface="canvas")
    for x, z, size, color, yaw in ((0.95, 0.66, 0.42, (0.42, 0.62, 0.62), 0.2), (-1.42, -0.32, 0.36, (0.86, 0.66, 0.36), -0.25), (-0.62, 0.86, 0.32, (0.80, 0.46, 0.36), 0.1)):
        piece.add(warped(size, 0.014, size * 0.8, rng, 0.02), color, at=(x, y + 0.06, z), turn=(yaw, 0, 0), info={"lies": True}, surface="canvas")


def add_bridge_deck(piece, top):
    """The roof, which is the bridge as far as its owner is concerned."""
    rng = piece.random
    rail = {"surface": "metal", "info": {"strength": 0.5}}
    tall = 0.42
    # The rail: bent where somebody came aboard too fast, and gone where they did it again. A rope does as well.
    feet = {"south-east": (-1.62, 0.98), "south": (-1.62, 0.1), "south-west": (-1.62, -1.1), "west": (0.0, -1.12), "north-west": (1.62, -1.1), "north": (1.62, 0), "north-east": (1.62, 0.98)}
    tops = {}
    for name, (x, z) in feet.items():
        out = {"south": (-0.14, 0.03), "north": (0.05, 0), "south-east": (0.03, 0.05)}.get(name, (0, 0))
        tops[name] = Vector((x + out[0], top + tall - (0.07 if name == "south" else 0), z + out[1]))
        piece.add(crooked(piece, (x, top, z), tops[name] + Vector((0, 0.03, 0)), 0.026, 0.02, 5), TRIM, **rail)
    order = list(feet)
    for a, b in zip(order, order[1:]):
        if a != "south-west":
            piece.add(line([tops[a], tops[b]], 0.026, 5), TRIM, **rail)
    piece.add(line(sag(tops["south-west"], tops["west"], 0.13, 6), 0.02, 4), (0.72, 0.62, 0.46), surface="canvas")
    # Cloth laced to it against the wind, on the side where it comes from.
    a, b = tops["south"], tops["south-west"]

    def screen(u, v):
        pinch = 0.035 * abs(math.sin(math.pi * 3 * u))
        low = Vector((-1.63, top + 0.06, a.z + (b.z - a.z) * u))
        return a.lerp(b, u).lerp(low, v) + Vector((-0.02 - 0.05 * math.sin(math.pi * v), -0.03 - pinch * (1 - v), 0))

    for i in range(6):
        piece.add(sheet(screen, 6, 3, 0.012, i, i + 1, rim=False), (0.84, 0.46, 0.36) if i % 2 else (0.92, 0.87, 0.74), surface="canvas", smooth=True)
    # The skylight, one wing open on a stick.
    piece.add(box(1.0, 0.16, 0.76, chamfer=0.015), OAK[1], at=(-0.6, top + 0.08, 0.1), turn=(0.04, 0, 0), surface="wood")
    for side in (-1, 1):
        lift = 0.5 if side > 0 else 0.0
        wing = Nest(piece, (-0.6, top + 0.35, 0.1), (0.04, side * (0.45 - lift), 0))
        for z in (0.03, 0.44):
            wing.add(block(1.06, 0.055, 0.07), OAK[0], at=(0, 0, side * z), surface="wood")
        for i in range(4):
            wing.add(block(0.06, 0.05, 0.4), OAK[0], at=(-0.49 + i * 0.327, 0, side * 0.235), surface="wood")
        for i in range(3):
            wing.add(block(0.28, 0.012, 0.36), WARM, at=(-0.327 + i * 0.327, 0.0, side * 0.235), glow=0.7 - 0.1 * (i % 2))
    piece.add(block(0.94, 0.03, 0.66), 0xE08838, at=(-0.6, top + 0.17, 0.1), glow=0.7)
    piece.add(line([(-0.3, top + 0.14, 0.44), (-0.28, top + 0.37, 0.52)], 0.014, 4), OAK[2])
    # Her last boat, keel up on two blocks.
    for x in (-1.15, 0.25):
        piece.add(block(0.12, 0.1, 0.7), OAK[3], at=(x, top + 0.06, -0.74), turn=(0.05, 0, 0), surface="wood")
    add_upturned_boat(piece, (-0.48, top + 0.09, -0.76), (0.06, 0, 0), 2.15, 0.82, 0.44, ((0.44, 0.68, 0.76), (0.96, 0.95, 0.90), (0.95, 0.93, 0.87), (0.86, 0.48, 0.40)))
    # A wheel to steer by, and a mast, with a light for whoever is still out.
    add_ship_wheel(piece, (-1.24, top + 0.03, 0.62), -math.pi / 2 + 0.25)
    mast = Vector((0.02, top, 0.74))
    head = mast + Vector((0.1, 1.95, 0.04))
    piece.add(crooked(piece, mast, head, 0.05, 0.05, 7), OAK[2], surface="wood", smooth=True)
    yard = head - Vector((0.02, 0.38, 0))
    piece.add(crooked(piece, yard + Vector((-0.45, -0.05, -0.12)), yard + Vector((0.5, 0.07, 0.12)), 0.026, 0.03, 5), OAK[0], surface="wood")
    add_lashing(piece, yard, 0.055, 4)
    hook = yard + Vector((-0.4, -0.05, -0.1))
    swing = Sway(hook, 0.12, 1)
    piece.add(line([hook, hook - Vector((0, 0.16, 0))], 0.008, 3), IRON, sway=swing)
    piece.add(pin(0.075, 0.05, 6, 0.03), BRASS, at=hook - Vector((0, 0.17, 0)), sway=swing)
    piece.add(ball(0.06), 0xFFD28A, at=hook - Vector((0, 0.24, 0)), glow=1.8, sway=swing)
    for end in ((-1.55, top + 0.1, 1.0), (1.6, top + 0.1, 0.9), (0.0, top + 0.1, -1.1)):
        piece.add(line([head - Vector((0, 0.12, 0)), end], 0.009, 3), (0.72, 0.62, 0.46))
    piece.add(ball(0.05), BRASS, at=head + Vector((0, 0.03, 0)))
    pennant = Sway(head, 0.12, 1.2)
    for way in (1, -1):
        flag = bmesh.new()
        corners = [(0, 0.0, 0), (0, -0.24, 0), (0.3, -0.19, 0.05), (0.62, -0.17, -0.02), (0.3, -0.06, 0.05)]
        flag.faces.new([flag.verts.new(Vector(corner) + Vector((0, 0, 0.004 * way))) for corner in corners[::way]])
        bmesh.ops.triangulate(flag, faces=flag.faces)
        piece.add(flag, (0.86, 0.42, 0.34), vary=0, at=head - Vector((0, 0.02, 0)), turn=(1.2, 0, 0), sway=pennant, surface="canvas")
    add_stovepipe(piece, (0.98, top, -0.62), 3.3, ((1.5, top + 0.02, -0.1),))
    add_cat(piece, (0.98, top + 0.03, 0.05), 0.35)
    life = (1.32, top + 0.09, 0.62)
    add_life_ring(piece, life, (0.4, 0.1, 0), 0.24)
    # A line, coiled as they teach it.
    for i in range(3):
        piece.add(ring(0.2 - i * 0.055, 0.026, 10, 4), (0.72, 0.65, 0.50), at=(-0.42, top + 0.05 + 0.02 * i, 0.84), surface="canvas", smooth=True)
    for x, z in ((1.68, -0.6), (-1.7, 0.5), (0.7, 1.08), (1.66, 0.3), (-0.4, -1.18)):
        add_moss(piece, (x, top + 0.03, z), rng.uniform(0.04, 0.07))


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
    add_deck_cloths(piece)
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
    add_bridge_deck(piece, top)
    # Fenders, in case somebody comes alongside after all.
    for z, y in ((-0.62, 1.2), (0.72, 1.42)):
        x = -1.86 if z < 0 else -1.78
        piece.add(line([(x + 0.1, 2.36, z), (x, y + 0.3, z)], 0.014, 4), (0.72, 0.62, 0.46))
        fender = loft([(-0.3, 0, 0.04, 0.04), (-0.22, 0, 0.1, 0.1), (0.22, 0, 0.1, 0.1), (0.3, 0, 0.04, 0.04)], 9)
        fender.transform(Matrix.Rotation(math.pi / 2, 4, "Z"))
        piece.add(fender, (0.90, 0.86, 0.74) if z < 0 else (0.84, 0.46, 0.34), at=(x, y, z), turn=(0, 0, 0.05), surface="canvas", smooth=True)
    # An old foresail keeps the rain off whoever looks for the key.
    beam = [(0.02, 2.4, front + 0.12), (1.28, 2.42, front + 0.08), (1.2, 2.28, front + 0.44), (0.08, 2.2, front + 0.46)]
    add_sail(piece, beam, ((0.92, 0.86, 0.72), (0.84, 0.46, 0.36)), 0.07, 5, (0.44, 0.64, 0.66))
    for x, y in ((0.08, 2.2), (1.2, 2.28)):
        piece.add(crooked(piece, (x, y - 0.42, front + 0.06), (x, y + 0.03, front + 0.49), 0.022, 0.02, 5), OAK[0], surface="wood")
    piece.mark("light", (0.2, 1.9, front + 0.5))
    # In front of the wall between the window and the door, for whoever waters the flowers.
    piece.mark("person", (-0.86, 0, front + 0.85))
    settle(piece, (0.012, 0.022), (0.02, -0.022))
    drop_unseen(piece, (90,))
    return piece


PIECES = [build_deckhouse, build_container_home]
