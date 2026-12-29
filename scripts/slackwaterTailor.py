"""The tailor's barge of Slackwater Row, for `npm run models:slackwater`.

As old as the stalls across the water, and looked after by someone who can't leave a tear alone: its paint is faded but
whole, its roof is painted canvas with a neat patch and the chalk lines of the next coat on it, and its boards are swept.
What the water reaches is green all the same.
"""

import math

import bmesh
from mathutils import Matrix, Vector

from slackwaterKit import (
    CLOTH_SWAY,
    IRON,
    LAMP_SWAY,
    SEA,
    Sway,
    ball,
    bilinear,
    build_shirt,
    build_trousers,
    cloth,
    cut,
    folds,
    line,
    mix,
    ramp,
    rgb,
    ring,
    steps,
    value_noise,
)
from slackwaterTrades import WINDOW, box, cylinder, loft, new_piece, sheet, slab, tube, weather
from wornShapes import MENDED, POST, SAILCLOTH, crooked

CREAM = (0.68, 0.63, 0.52)
PLUM = (0.42, 0.26, 0.38)
TEAL = (0.25, 0.44, 0.44)
MUSTARD = (0.62, 0.50, 0.31)
MAUVE = (0.52, 0.34, 0.47)
MINT = (0.48, 0.62, 0.57)
ROSE = (0.60, 0.36, 0.44)
OXIDE = (0.46, 0.28, 0.23)
HULL = (0.36, 0.26, 0.35)
ROOF_PAINT = (0.60, 0.55, 0.47)
SWEPT = ((0.58, 0.50, 0.40), (0.54, 0.46, 0.37), (0.61, 0.53, 0.43))
BRASS = (0.60, 0.48, 0.28)
CHALK = (0.80, 0.79, 0.74)
WEED = (0.22, 0.30, 0.18)


def paint(piece, part, at, normal, color, middle):
    info = piece.infos[part]
    if info.get("gown"):
        color = gown_color(at)
        return tuple(c * (1 + 0.07 * value_noise(at, 1.8, 30)) for c in color)
    if info.get("cloth"):
        return tuple(c * (1.03 + 0.1 * value_noise(at, 2.7, 9)) for c in color)
    color = weather(piece, part, at, normal, color, middle)
    if info.get("faded"):
        # The sun takes paint from above, and hands and ropes along the edges.
        color = mix(color, (0.58, 0.55, 0.50), 0.3 * ramp(-0.1, 0.45, value_noise(at, 1.2, 18)))
    if info.get("hull"):
        color = mix(color, WEED, 0.75 * ramp(0.24, -0.02, at.y - SEA + 0.1 * value_noise(at, 2.2, 7)))
    if info.get("swept"):
        # Swept towards the sides, where some of it stays.
        side = half_beam(at.x) - abs(at.z)
        color = tuple(c * (0.76 + 0.26 * ramp(0.0, 0.45, side)) for c in color)
    return color


def weathering(piece, part, at, _normal):
    if piece.infos[part].get("hull"):
        return 1.0, ramp(0.5, 0.1, at.y - SEA)
    return piece.infos[part].get("strength", 1.0), 0.0


CABIN = (-3.3, 2.55)
ROOF = 1.0


def half_beam(x):
    if x < -3.2:
        return 1.08 * math.sqrt(max(0.0, 1 - ((-3.2 - x) / 1.8) ** 2.2)) + 0.02
    if x > 4.2:
        return 1.08 - 0.42 * ((x - 4.2) / 0.8) ** 2
    return 1.08


def add_narrowboat(piece):
    hull = HULL
    for side in (-1, 1):

        def wall(u, v, side=side):
            x = -5 + 10 * (u if side > 0 else 1 - u)
            sheer = 0.28 * ramp(-3.6, -5, x)
            return (x, 0.14 + sheer - (0.8 + sheer) * v, side * half_beam(x) * (1 - 0.1 * v))

        for top, bottom, color in ((0, 1, CREAM), (1, 3, hull), (3, 4, OXIDE)):
            info = {"rust": 0.25 if top else 0, "hull": True, "faded": True}
            piece.add(sheet(wall, 14, 4, 0.06, top=top, bottom=bottom, rim=False), color, vary=0.02, info=info, surface="metal" if top else "wood")
        tube(piece, [wall(i / 14, 0) for i in range(15)], 0.05, MENDED, sides=5, surface="wood")
    piece.add(box(0.07, 0.66, 1.3), hull, at=(4.97, -0.27, 0), info={"hull": True}, surface="metal")
    piece.add(box(0.09, 0.09, 1.34), MENDED, at=(4.98, 0.14, 0), surface="wood")
    # Boards along both open ends, level with the decks of the town.
    for start, end in ((-4.7, CABIN[0]), (CABIN[1], 4.92)):
        count = round((end - start) / 0.3)
        width = (end - start) / count
        for i in range(count):
            x = start + i * width
            wide = (half_beam(x) + half_beam(x + width)) - 0.1
            wood = piece.random.choice(SWEPT)
            plank = box(width - 0.012 - piece.random.uniform(0, 0.01), 0.06, wide, chamfer=0.01)
            cut(plank, 2, steps(-wide / 2, wide / 2, 0.3), lambda _face: True)
            at = (x + width / 2, -0.03 + piece.jitter(0.003), 0)
            piece.add(plank, wood, at=at, turn=(piece.jitter(0.006), 0, piece.jitter(0.008)), vary=0.08, info={"swept": True}, surface="wood")


def add_button_window(piece, x):
    """A porthole with a cross in it, like a button with four holes."""
    y, z = 0.55, 0.875
    flat = (0, math.pi / 2, 0)
    piece.add(cylinder(0.2, 0.2, 0.05, 12, chamfer=0), CREAM, at=(x, y, z), turn=flat)
    piece.add(ring(0.2, 0.035, 12, 4), BRASS, at=(x, y, z + 0.02), turn=flat, surface="metal", smooth=True, info={"strength": 0.5})
    for dx in (-0.065, 0.065):
        for dy in (-0.065, 0.065):
            hole = box(0.075, 0.075, 0.02, chamfer=0)
            piece.add(hole, WINDOW, at=(x + dx, y + dy, z + 0.03), glow=1.8)


def add_cabin(piece):
    left, right = CABIN
    middle, length = (left + right) / 2, right - left
    piece.add(box(length, 0.84, 1.7), TEAL, at=(middle, 0.5, 0), vary=0, info={"faded": True}, surface="wood")
    # Panels in plum with a cream line around them, as canal boats have. Only on the south side, as the
    # camera never sees the other.
    for i in range(3):
        x = left + length * (i + 0.5) / 3
        piece.add(box(length / 3 - 0.24, 0.56, 0.02, chamfer=0), CREAM, at=(x, 0.55, 0.852), info={"faded": True}, surface="wood")
        piece.add(box(length / 3 - 0.3, 0.5, 0.03, chamfer=0), PLUM, at=(x, 0.55, 0.855), vary=0.1, info={"faded": True}, surface="wood")
        if i != 1:
            for dx in (-0.45, 0.45):
                add_button_window(piece, x + dx)
    for i in (-1, 0, 1):
        y = ROOF - 0.05 + (0.02 if i == 0 else 0)
        # Boards under canvas that was painted many times.
        lid = box(length + 0.2, 0.08, 0.597)
        cut(lid, 0, steps(-length / 2, length / 2, 0.6), lambda _face: True)
        piece.add(lid, ROOF_PAINT, at=(middle, y, i * 0.6), turn=(0, i * 0.05, 0), vary=0.03, info={"faded": True}, surface="canvas")
    add_chalk(piece)
    # A rail along each edge of the roof, with a gap where the gown lies over it.
    for start, end, z in ((left, right, -0.82), (left, -1.3, 0.82), (1.2, right, 0.82)):
        tube(piece, [(start, ROOF + 0.07, z), ((start + end) / 2, ROOF + 0.062, z), (end, ROOF + 0.07, z)], 0.024, BRASS, sides=6, surface="metal", smooth=True, info={"strength": 0.5})
    for z in (-0.96, 0.96):
        piece.add(box(length + 0.1, 0.05, 0.24), MENDED, at=(middle, 0.09, z), info={"swept": True}, surface="wood")
    piece.add(box(0.05, 0.78, 0.62), PLUM, at=(right + 0.02, 0.48, 0), info={"faded": True}, surface="wood")
    piece.add(box(0.04, 0.3, 0.4), WINDOW, at=(right + 0.035, 0.62, 0), glow=1.3)
    piece.add(box(0.06, 0.32, 0.04, chamfer=0), PLUM, at=(right + 0.04, 0.62, 0))


def add_chalk(piece):
    """What is left on the roof of the last pattern that was drawn there, and a patch in its canvas."""
    top = ROOF + 0.0135
    sleeve = [(1.55, 0.1), (1.95, -0.2), (2.35, -0.14), (2.42, 0.12), (2.25, 0.27), (1.62, 0.27)]
    for (x0, z0), (x1, z1) in zip(sleeve, [*sleeve[1:], sleeve[0]]):
        long, yaw = math.hypot(x1 - x0, z1 - z0), math.atan2(-(z1 - z0), x1 - x0)
        # In strokes, as chalk skips.
        for share, wide in ((0.27, 0.42), (0.76, 0.36)):
            at = (x0 + (x1 - x0) * share, top, z0 + (z1 - z0) * share)
            piece.add(box(long * wide, 0.002, 0.018, chamfer=0), CHALK, at=at, turn=(yaw, 0, 0), info={"lies": True})
    piece.add(box(0.36, 0.008, 0.3, chamfer=0), (0.50, 0.50, 0.49), at=(-1.2, ROOF + 0.014, 0.02), turn=(0.12, 0, 0), info={"lies": True}, surface="canvas")


def recolour(garment, colors):
    """The same garment in other colours, given in the order in which its own appear."""
    panels, pegs, fold = garment
    found = []
    for *_, color, extra in panels:
        for used in [color, *(band[2] for band in extra.get("bands", ()))]:
            if used not in found:
                found.append(used)
    swap = {old: colors[min(i, len(colors) - 1)] for i, old in enumerate(found)}
    changed = []
    for shape, columns, rows, bend, color, extra in panels:
        if "bands" in extra:
            extra = {**extra, "bands": [(start, end, swap[band]) for start, end, band in extra["bands"]]}
        changed.append((shape, columns, rows, bend, swap[color], extra))
    return changed, pegs, fold


def build_skirt(seed, color, trim):
    swirl = folds(seed, 0.08, billow=0.05)
    shape = bilinear((-0.15, 0), (0.15, 0), (-0.36, -0.7), (0.36, -0.7))
    bands = [(0, 1, trim), (1, 5, color), (5, 6, trim)]
    return [(shape, 8, 6, swirl, color, {"bands": bands})], (-0.13, 0.13), swirl


def add_clothes(piece):
    """Work clothes on a line above the roof, blown towards the south, so that they show from above."""
    left, right, z, top = CABIN[0] + 0.15, CABIN[1] - 0.1, -0.5, 1.94
    for x in (left, right):
        piece.add(crooked(piece, (x, ROOF - 0.01, z), (x + piece.jitter(0.03), top + 0.05, z), 0.036, 0.03), POST, surface="wood")
    swing = Sway((0, top, z), CLOTH_SWAY * 0.6, 0.55, along_x=True)

    def height(x):
        t = (x - left) / (right - left)
        return top - 0.05 * 4 * t * (1 - t)

    def blown(bend):
        return lambda u, v, x, y: bend(u, v, x, y) + 0.6 * max(0, -y) ** 1.3

    points = [left + (right - left) * i / 12 for i in range(13)]
    piece.add(line([(x, height(x), z) for x in points], 0.01, 3), (0.64, 0.59, 0.49), sway=swing)
    for x, (panels, pegs, _) in (
        (1.95, recolour(build_shirt(11), (TEAL, MINT, (0.20, 0.36, 0.37)))),
        (1.32, recolour(build_trousers(12), ((0.36, 0.34, 0.47), (0.45, 0.43, 0.55)))),
        (0.85, recolour(build_shirt(16), (PLUM, (0.66, 0.52, 0.62), (0.34, 0.20, 0.31)))),
        (-1.55, recolour(build_shirt(13), ((0.56, 0.37, 0.48), (0.71, 0.58, 0.62), (0.46, 0.28, 0.40)))),
        (-2.2, build_skirt(14, TEAL, MUSTARD)),
        (-2.8, recolour(build_shirt(15), ((0.62, 0.58, 0.49), (0.70, 0.66, 0.57), (0.54, 0.50, 0.42)))),
    ):
        for shape, columns, rows, bend, color, extra in panels:
            for start, end, band in extra.get("bands") or [(0, rows, color)]:
                sewn = cloth(shape, columns, rows, blown(bend), start, end, extra.get("lift", 0.0))
                # Nobody sees their backs, which are the second half of the faces.
                bmesh.ops.delete(sewn, geom=list(sewn.faces)[len(sewn.faces) // 2 :], context="FACES")
                piece.add(
                    sewn,
                    band,
                    at=(x, height(x) - 0.005, z + 0.014),
                    vary=0.03,
                    sway=swing,
                    info={"cloth": True},
                    surface="canvas",
                    smooth=True,
                )
        for peg in pegs:
            piece.add(box(0.02, 0.08, 0.05, chamfer=0), MENDED, at=(x + peg, height(x), z), sway=swing)


# The gown from its shoulders to its hem: y, z, half its width, and how deep its folds are.
GOWN = (
    (1.80, -0.42, 0.13, 0.0),
    (1.66, -0.38, 0.17, 0.0),
    (1.50, -0.36, 0.115, 0.01),
    (1.38, -0.28, 0.24, 0.03),
    (1.24, -0.10, 0.44, 0.05),
    (1.16, 0.18, 0.62, 0.06),
    (1.14, 0.52, 0.80, 0.06),
    (1.10, 0.88, 0.95, 0.05),
    (0.86, 1.05, 1.06, 0.05),
    (0.56, 1.12, 1.14, 0.06),
    (0.30, 1.20, 1.22, 0.08),
)
# Plum at the top, with a sash, turning teal towards the hem.
GOWN_COLORS = (0x7E4678, 0x7E4678, 0xB8A268, 0x7E4678, 0x7C4A80, 0x745494, 0x6A64A4, 0x587CAC, 0x4E98AC, 0x5CB6AC)


def gown_color(at):
    """Dyed by hand, so one colour runs into the next."""
    nearest, along = 1e9, 0.0
    for i, (one, other) in enumerate(zip(GOWN, GOWN[1:])):
        dy, dz = other[0] - one[0], other[1] - one[1]
        t = min(1, max(0, ((at.y - one[0]) * dy + (at.z - one[1]) * dz) / (dy * dy + dz * dz)))
        away = math.hypot(at.y - one[0] - dy * t, at.z - one[1] - dz * t)
        if away < nearest - 1e-4:
            nearest, along = away, i + t
    dyes = [rgb(color) for i, color in enumerate(GOWN_COLORS) if i != 2]
    # From the middle of one band to the middle of the next.
    where = min(len(dyes) - 1, max(0, (along - 0.5) if along < 2.5 else along - 1.5))
    low = min(int(where), len(dyes) - 2)
    return mix(dyes[low], dyes[low + 1], where - low)


def add_gown(piece, x):
    """The gown that nobody has ordered: from a hanger on the line, over the roof, and down the side of
    the cabin."""
    rows = len(GOWN) - 1

    def point(u, v):
        i = min(int(v * rows), rows - 1)
        y, z, half, deep = (a + (b - a) * (v * rows - i) for a, b in zip(GOWN[i], GOWN[i + 1]))
        across = 2 * u - 1
        wave = math.cos(math.tau * 4.5 * u + 0.8 * v) * deep
        # Folds rise from the roof, and stand out from the cabin's side.
        lying = ramp(0.8, 1.1, y) * ramp(1.45, 1.2, y)
        # It sweeps to the east, as if it had just stopped turning.
        sweep = 0.45 * v**2.2
        return (x + across * half + sweep, y + wave * lying, z + wave * (1 - lying))

    # The sash apart, as its colour ends sharply.
    for top, bottom in ((0, 2), (2, 3), (3, rows)):
        shape = sheet(point, 20, rows, 0.012, top=top, bottom=bottom, back=False)
        color = GOWN_COLORS[2] if top == 2 else GOWN_COLORS[3]
        piece.add(shape, color, vary=0, info={"cloth": True} if top == 2 else {"gown": True, "strength": 0.45}, surface="canvas", smooth=True)
    # Beads that catch the light, more of them towards the hem.
    for i in range(26):
        u, v = 0.06 + 0.88 * ((i * 0.618) % 1), 0.36 + 0.6 * math.sqrt((i + 0.5) / 26)
        at = Vector(point(u, v)) + Vector((0, 0.02, 0.02))
        piece.add(box(0.028, 0.028, 0.028, chamfer=0), 0xE8F4FF, at=at, turn=(0.7, 0.6, 0), glow=1.1)
    piece.add(line([(x - 0.17, 1.8, -0.43), (x, 1.88, -0.45), (x + 0.17, 1.8, -0.43)], 0.018, 4), MENDED)
    piece.add(line([(x, 1.88, -0.45), (x, 1.93, -0.5)], 0.01, 3), IRON)


def add_cat(piece, at):
    """Asleep, curled up around its tail."""
    x, y, z = at
    white, ginger = (0.80, 0.75, 0.66), (0.70, 0.46, 0.26)
    body = [(-0.25, 0.0, 0.06, 0.1), (-0.17, 0.02, 0.12, 0.19), (0.02, 0.03, 0.15, 0.23), (0.2, 0.02, 0.12, 0.19), (0.27, 0.0, 0.06, 0.1)]
    piece.add(loft(body, 9), white, at=(x, y + 0.11, z))
    patch = [(-0.22, 0.02, 0.1, 0.165), (-0.12, 0.04, 0.146, 0.216), (0.0, 0.04, 0.156, 0.236)]
    piece.add(loft(patch, 9, -2, 2), ginger, at=(x, y + 0.112, z))
    head = Vector((x + 0.2, y + 0.16, z + 0.16))
    piece.add(ball(0.13), white, at=head)
    for dx in (-0.075, 0.075):
        piece.add(cylinder(0.05, 0.0, 0.11, 4), ginger, at=head + Vector((dx, 0.13, -0.02)))
        piece.add(box(0.045, 0.012, 0.012), 0x4A3A34, at=head + Vector((dx * 0.7, 0.045, 0.115)))
    tail = [(x - 0.26, y + 0.07, z + 0.02), (x - 0.26, y + 0.06, z + 0.22), (x - 0.08, y + 0.06, z + 0.3), (x + 0.06, y + 0.06, z + 0.3)]
    piece.add(line(tail, 0.042, 5), ginger)


def add_bolt(piece, at, color, length=0.8, radius=0.1, yaw=0.0):
    """A bolt of cloth, lying north to south unless turned."""
    lying = (yaw, math.pi / 2, 0)
    piece.add(cylinder(radius, radius * piece.random.uniform(0.94, 1.0), length, 11, chamfer=0), color, at=at, turn=lying, info={"cloth": True}, surface="canvas", smooth=True)
    for end in (-1, 1):
        away = Vector((math.sin(yaw), 0, math.cos(yaw))) * end * (length / 2 + 0.02)
        piece.add(cylinder(0.035, 0.035, 0.06, 6, chamfer=0), MENDED, at=Vector(at) + away, turn=lying)


# A dress form, from its hips to its neck: y, half its width and half its depth.
FORM = ((0.78, 0.2, 0.17), (0.95, 0.21, 0.16), (1.12, 0.145, 0.115), (1.32, 0.2, 0.15), (1.46, 0.19, 0.11), (1.53, 0.07, 0.06), (1.6, 0.06, 0.055))


def add_dress_form(piece, x, z):
    """In half a coat."""
    piece.add(cylinder(0.24, 0.05, 0.06, 7), POST, at=(x, 0.03, z), surface="wood")
    piece.add(cylinder(0.03, 0.03, 0.8, 6), POST, at=(x, 0.42, z), surface="wood")

    def around(grow, high):
        def point(u, v):
            t = (1 - v) * high * 6
            i = min(int(t), 5)
            y, wide, deep = (a + (b - a) * (t - i) for a, b in zip(FORM[i], FORM[i + 1]))
            a = math.tau * (u + 0.5)
            return (x + math.sin(a) * (wide + grow), y, z + math.cos(a) * (deep + grow))

        return point

    piece.add(sheet(around(0, 1), 8, 6, 0.01, rim=False), (0.66, 0.59, 0.49), vary=0, info={"cloth": True}, surface="canvas", smooth=True)
    piece.add(sheet(around(0.025, 0.8), 8, 5, 0.01, 0, 4, rim=False), PLUM, info={"cloth": True}, surface="canvas", smooth=True)
    piece.add(sheet(around(0.022, 0.8), 8, 5, 0.01, 4, 6, rim=False), MUSTARD, info={"cloth": True}, surface="canvas", smooth=True)
    piece.add(ball(0.045), BRASS, at=(x, 1.64, z))
    # The measuring tape around its neck.
    tape = [(0.09, 1.1, 0.17), (0.1, 1.4, 0.19), (0.07, 1.54, 0.05), (-0.07, 1.54, 0.05), (-0.1, 1.4, 0.19), (-0.12, 1.2, 0.18)]
    piece.add(line([(x + dx, y, z + dz) for dx, y, dz in tape], 0.014, 3), (0.70, 0.62, 0.36))


def add_paper_lantern(piece, hook, radius=0.25):
    x, y, z = hook
    swing = Sway(hook, LAMP_SWAY, 0.8)
    middle = y - radius - 0.1
    piece.add(line([(x, y, z), (x, middle + radius * 0.8, z)], 0.008, 3), IRON, sway=swing)
    levels = [(-0.85, 0.42), (-0.55, 0.84), (0, 1.0), (0.55, 0.84), (0.85, 0.42)]
    for (low, a), (high, b) in zip(levels, levels[1:]):
        shape = cylinder(a * radius, b * radius, (high - low) * radius, 10, chamfer=0)
        piece.add(shape, 0xFFB890, at=(x, middle + (low + high) / 2 * radius, z), glow=1.5, sway=swing)
    for level, wide in levels[1:4]:
        piece.add(ring(wide * radius, 0.009, 9, 3), (0.50, 0.32, 0.32), at=(x, middle + level * radius, z), sway=swing)
    for level in (-0.88, 0.88):
        cap = cylinder(0.1, 0.1, 0.03, 8, chamfer=0)
        piece.add(cap, (0.32, 0.20, 0.25), at=(x, middle + level * radius, z), sway=swing)
    piece.add(line([(x, middle - radius * 0.9, z), (x, middle - radius * 0.9 - 0.18, z)], 0.02, 4), PLUM, sway=swing)


def build_tailor_barge():
    """A narrowboat lying east to west, its roof full of clothes, its east deck free."""
    piece = new_piece("tailorBarge", ground=-0.6)
    piece.paint = paint
    piece.weathering = weathering
    piece.face_variation = 0.015
    add_narrowboat(piece)
    add_cabin(piece)
    add_clothes(piece)
    add_gown(piece, -0.3)
    # Bolts of cloth, with the cat on them.
    for i, color in enumerate((MUSTARD, PLUM, MAUVE, TEAL)):
        add_bolt(piece, (-3.0 + i * 0.27, ROOF + 0.136, 0.42), color, 0.68, 0.128)
    add_cat(piece, (-2.6, ROOF + 0.24, 0.4))
    add_bolt(piece, (1.95, ROOF + 0.12, 0.55), ROSE, 0.66, 0.115, 1.2)
    # Folded cloth, and the shears it is cut with.
    for x, z, colors in ((-1.75, 0.5, (TEAL, SAILCLOTH, MAUVE)), (-1.7, 0.08, (PLUM, MINT)), (1.3, 0.5, (MINT, PLUM, MUSTARD, TEAL)), (0.95, 0.3, (ROSE, (0.36, 0.34, 0.47)))):
        for i, color in enumerate(colors):
            size = (0.36 + piece.jitter(0.03), 0.055, 0.3 + piece.jitter(0.03))
            at = (x + piece.jitter(0.015), ROOF + 0.045 + i * 0.058, z)
            piece.add(box(*size, chamfer=0.012), color, at=at, turn=(piece.jitter(0.2), 0, piece.jitter(0.02)), info={"cloth": True}, surface="canvas")
    for side in (-1, 1):
        at, turn = (2.1, ROOF + 0.05, 0.05), (0.9 + side * 0.16, -math.pi / 2, 0)
        for shape, color, spot in (
            (slab([(-0.035, 0), (0.035, 0), (0, 0.36)], 0.02), (0.68, 0.71, 0.72), (0, 0, 0.012 * side)),
            (ring(0.07, 0.02, 7, 4), ROSE, (side * 0.06, -0.1, 0)),
        ):
            if color == ROSE:
                bmesh.ops.rotate(shape, verts=shape.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"))
            bmesh.ops.translate(shape, verts=shape.verts, vec=spot)
            piece.add(shape, color, at=at, turn=turn)
    add_dress_form(piece, -3.95, 0.05)
    # A reel for cable, wound with yarn.
    for y in (0.03, 0.4):
        piece.add(cylinder(0.25, 0.25, 0.05, 9), MENDED, at=(-3.6, y, -0.55), surface="wood")
    piece.add(cylinder(0.19, 0.19, 0.33, 11, chamfer=0), MUSTARD, at=(-3.6, 0.21, -0.55), surface="canvas")
    tube(piece, [(2.5, ROOF, -0.78), (2.52, 1.75, -0.78), (2.7, 1.95, -0.78), (2.95, 1.93, -0.78)], 0.025, POST, surface="wood")
    add_paper_lantern(piece, (2.95, 1.93, -0.78))
    piece.mark("light", (0, 1.9, 0))
    piece.mark("person", (3.9, 0, 0))
    return piece


PIECES = [build_tailor_barge]
