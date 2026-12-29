"""The shapes that the kit of Slackwater Row is built from in Blender, and its first pieces. Exported by
`buildKit.py`, for `npm run models:slackwater`.

Follows docs/artDirection.md: flat faces, one small chamfer on every hard edge, a muted colour per
part with a little variation from face to face, and ambient occlusion baked into the colours of the
face corners, from rays cast against the piece itself and the ground under it.

Pieces are written in the game's axes, in metres: x to the east, y up and z to the south, towards
the camera. The top of a deck is at y = 0, where everyone walks, and the sea is at y = -0.6.
Bits that shine have a `_glow` attribute, read by src/client/render/three/modelFiles.ts. Steel has `_metal`. Bits that
sway in the wind have `_sway` (how far, in radians), `_pace` (how fast), `_ripple` (0 if stiff) and `_pivot` (what they hang
from, in the game's axes). `_wet` says how wet each face corner gets in the rain: 1 in puddles.
`_glass` is 1 for panes that one sees through.
A part can be made of a shared surface, by its name, such as `surface="wood"`: worn wood, aged metal or canvas, see
src/client/render/three/surfaces.ts. Its colour is still the part's own, and the surface adds what is too small to model.
`_strength` says how much of that shows, from 0 to 1, and `_damp` how damp it is.
Empties mark where a piece's light shines from (`light`) and where flames burn (`flame`).
"""

import colorsys
import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

# The game's (x, y, z) to Blender's (x, -z, y), which the glTF export turns back.
TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
CHAMFER = 0.02
# Edges sharper than this get the chamfer. Above 60 degrees, so a six-sided post stays as it is.
SHARP = math.radians(61)
# Edges of smooth parts that are gentler than this are rounded off.
ROUNDED = math.radians(50)
SEA = -0.6
# How far occlusion reaches, and how dark it gets at most.
REACH = 0.6
OCCLUSION = 0.75
FACE_VARIATION = 0.035
# How far lanterns and clothes swing in the wind, in radians.
LAMP_SWAY = 0.07
CLOTH_SWAY = 0.12

IRON = 0x3A3A40
ROPE = 0x8A7A5C
TAR = 0x4A4038
HULL = 0x3A3533
RUST = 0x5A3424


def rgb(color):
    """A colour as 0xRRGGBB, or already as (r, g, b) from 0 to 1."""
    if isinstance(color, tuple):
        return color
    return ((color >> 16 & 255) / 255, (color >> 8 & 255) / 255, (color & 255) / 255)


# Shapes, each a bmesh of its own around the origin, at its final size so the chamfer stays small.


def bevel(bm, width):
    width = min(width, CHAMFER)
    if width < 0.003:
        return bm
    edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > SHARP]
    if edges:
        verts = list({v for e in edges for v in e.verts})
        bmesh.ops.bevel(
            bm,
            geom=edges + verts,
            offset=width,
            offset_type="OFFSET",
            segments=1,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
    return bm


def box(width, height, depth, chamfer=CHAMFER):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(width, height, depth), verts=bm.verts)
    return bevel(bm, min(chamfer, 0.2 * min(width, height, depth)))


def cylinder(bottom, top, height, segments=8, chamfer=CHAMFER):
    """Upright, from -height / 2 to height / 2."""
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segments, radius1=bottom, radius2=top, depth=height
    )
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.pi / 2, 4, "X"))
    return bevel(bm, min(chamfer, 0.2 * min(max(bottom, top), height)))


def ball(radius):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=radius)
    return bm


def ring(radius, thickness, segments=10, sides=5):
    """Lying flat, around the up axis."""
    bm = bmesh.new()
    rings = []
    for i in range(segments):
        a = 2 * math.pi * i / segments
        rings.append(
            [
                bm.verts.new(
                    (
                        (radius + thickness * math.cos(b)) * math.cos(a),
                        thickness * math.sin(b),
                        (radius + thickness * math.cos(b)) * math.sin(a),
                    )
                )
                for b in (2 * math.pi * j / sides for j in range(sides))
            ]
        )
    for i in range(segments):
        here, there = rings[i], rings[(i + 1) % segments]
        for j in range(sides):
            k = (j + 1) % sides
            bm.faces.new((here[j], there[j], there[k], here[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def line(points, radius=0.022, sides=4):
    """A rope or wire through the points, with closed ends."""
    bm = bmesh.new()
    points = [Vector(p) for p in points]
    rings = []
    for i, point in enumerate(points):
        along = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        side = along.cross(Vector((0, 1, 0)) if abs(along.y) < 0.9 else Vector((1, 0, 0))).normalized()
        # Where it turns steep, that would jump around it, and the length in between be wrung.
        if i and side.dot(last) < 0.7:
            side = (last - along * last.dot(along)).normalized()
        last = side
        up = side.cross(along)
        rings.append(
            [
                bm.verts.new(point + (side * math.cos(a) + up * math.sin(a)) * radius)
                for a in (2 * math.pi * (j + 0.5) / sides for j in range(sides))
            ]
        )
    for here, there in zip(rings, rings[1:]):
        for j in range(sides):
            k = (j + 1) % sides
            bm.faces.new((here[j], here[k], there[k], there[j]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def sag(start, end, depth, steps=8):
    """Points along a rope that hangs between two points."""
    start, end = Vector(start), Vector(end)
    return [
        start.lerp(end, t) - Vector((0, depth * 4 * t * (1 - t), 0))
        for t in (i / steps for i in range(steps + 1))
    ]


def cut(bm, axis, positions, pick):
    """Splits the faces that `pick` chooses by planes across the axis (0 to 2) at these positions, so
    that colours can change across them."""
    for position in positions:
        bm.normal_update()
        faces = [face for face in bm.faces if pick(face)]
        if not faces:
            continue
        edges = list({edge for face in faces for edge in face.edges})
        verts = list({vert for face in faces for vert in face.verts})
        point, normal = [0, 0, 0], [0, 0, 0]
        point[axis], normal[axis] = position, 1
        bmesh.ops.bisect_plane(bm, geom=faces + edges + verts, dist=1e-5, plane_co=point, plane_no=normal)
    return bm


def cover(shape, rng):
    """Lays a surface over a shape, in metres: its grain runs along the longest side, and starts anywhere, so that no two
    parts look the same. Before the shape is turned, or the grain won't follow it."""
    layer = shape.loops.layers.uv.active or shape.loops.layers.uv.new("uv")
    shape.normal_update()
    size = [max(v.co[i] for v in shape.verts) - min(v.co[i] for v in shape.verts) for i in range(3)]
    order = sorted(range(3), key=lambda i: -size[i])
    start = (rng.uniform(0, 8), rng.uniform(0, 8))
    for face in shape.faces:
        out = max(range(3), key=lambda i: abs(face.normal[i]))
        along, across = (i for i in order if i != out)
        for loop in face.loops:
            loop[layer].uv = (start[0] + loop.vert.co[along], start[1] + loop.vert.co[across])
    return shape


def facing_up(face):
    return face.normal.y > 0.9


def steps(start, end, size):
    """Positions between start and end, about size apart, without the ends."""
    count = max(1, round((end - start) / size))
    return [start + (end - start) * i / count for i in range(1, count)]


def ramp(start, end, value):
    """0 at start, 1 at end, smoothly, either way round."""
    t = min(1, max(0, (value - start) / (end - start)))
    return t * t * (3 - 2 * t)


def value_noise(at, scale, offset=0.0):
    """From -1 to 1, smooth across the world."""
    return noise.noise(Vector(at) * scale + Vector((offset, offset * 0.7, offset * 1.3)))


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def desaturate(color, amount):
    hue, light, saturation = colorsys.rgb_to_hls(*color)
    return colorsys.hls_to_rgb(hue, light, saturation * (1 - amount))


class Sway:
    """How a part moves in the wind: it turns around `pivot` by up to `amount` radians, `pace` times
    as fast as the lamps. With `along_x`, the pivot follows each corner along x, for things that hang
    from a line, such as clothes and bulbs. It ripples like cloth unless it is `stiff`."""

    def __init__(self, pivot, amount, pace, along_x=False, stiff=False):
        self.pivot = Vector(pivot)
        self.amount = amount
        self.pace = pace
        self.along_x = along_x
        self.stiff = stiff

    def pivot_for(self, at):
        return Vector((at.x, self.pivot.y, self.pivot.z)) if self.along_x else self.pivot


# A piece of the kit: parts with their colours, merged into one mesh.


class Piece:
    def __init__(self, name, ground=0.0):
        self.name = name
        self.bm = bmesh.new()
        self.layer = self.bm.faces.layers.int.new("part")
        self.colors = []
        self.glows = []
        # Where occlusion sees a floor under the piece, or None.
        self.ground = ground
        self.random = random.Random(name)
        self.markers = {}
        # Per part: what it hangs from and how it sways, and anything paint() wants to know.
        self.sways = []
        self.infos = []
        self.face_variation = FACE_VARIATION
        # paint(piece, part, at, normal, rgb) -> rgb, for each face corner, in the game's axes.
        self.paint = None
        # wet(piece, part, at, normal) -> 0 to 1, for each face corner, in the game's axes.
        self.wet = None
        # Per part: the shared surface it is made of, or None.
        self.surfaces = []
        self.uv = self.bm.loops.layers.uv.new("uv")
        # Where surfaces start, apart from `random`, so that covering a part changes nothing else.
        self.starts = random.Random(f"{name} surfaces")
        # weathering(piece, part, at, normal) -> how strongly the surface shows and how damp it is, both from 0 to 1.
        self.weathering = lambda *_: (1.0, 0.0)
        # How dark occlusion gets at most.
        self.occlusion = OCCLUSION
        # Tops whose colours flow from face to face, without steps from occlusion.
        self.smooth_tops = False
        # 1 for metal, which the game makes a little metallic and shiny.
        self.metal = 0.0

    def jitter(self, amount):
        return (self.random.random() * 2 - 1) * amount

    def add(self, shape, color, at=(0, 0, 0), turn=(0, 0, 0), glow=0.0, vary=0.06, sway=None, info=None, surface=None, smooth=False):
        """Puts a shape in place, with its colour a little off, so that no two parts match.

        `sway` is a Sway, for parts that move in the wind. `info` is for the piece's paint(). `surface` is the name of
        what it is made of, and `smooth` rounds off its gentle edges, both see above."""
        if glow and surface:
            raise ValueError("What shines has no surface")
        if smooth and not surface:
            raise ValueError("Only what has a surface keeps its smooth edges")
        self.surfaces.append(surface)
        if surface and not shape.loops.layers.uv.active:
            cover(shape, self.starts)
        laid = shape.loops.layers.uv.active
        hue, light, saturation = colorsys.rgb_to_hls(*rgb(color))
        if glow == 0:
            light = min(1, light * (1 + self.jitter(vary)))
            hue = (hue + self.jitter(vary * 0.1)) % 1
        self.colors.append(colorsys.hls_to_rgb(hue, light, saturation))
        self.glows.append(glow)
        self.sways.append(sway)
        self.infos.append(info or {})
        # A turn is (around y, then around x, then around z), as yaw, pitch and roll.
        rotation = (
            Matrix.Rotation(turn[0], 4, "Y")
            @ Matrix.Rotation(turn[1], 4, "X")
            @ Matrix.Rotation(turn[2], 4, "Z")
        )
        matrix = TO_BLENDER @ Matrix.Translation(at) @ rotation
        made = {vertex: self.bm.verts.new(matrix @ vertex.co) for vertex in shape.verts}
        for face in shape.faces:
            new = self.bm.faces.new([made[vertex] for vertex in face.verts])
            new[self.layer] = len(self.colors) - 1
            new.smooth = smooth
            if surface:
                for loop, old in zip(new.loops, face.loops):
                    loop[self.uv].uv = old[laid].uv
        shape.free()

    def mark(self, name, at):
        self.markers[name] = at


def occlude(piece):
    """How much light reaches each face corner, from 0 to 1, in the order of faces and their corners."""
    bm = piece.bm
    bm.normal_update()
    # What lies flat on something, such as a patch on cloth, would darken whole faces of it around its edge.
    lying = {part for part, info in enumerate(piece.infos) if info.get("lies")}
    bm.verts.index_update()
    solid = [[vert.index for vert in face.verts] for face in bm.faces if face[piece.layer] not in lying]
    tree = BVHTree.FromPolygons([vert.co for vert in bm.verts], solid) if lying else BVHTree.FromBMesh(bm)
    count = 20
    golden = math.pi * (3 - math.sqrt(5))
    # Cosine-weighted directions around +z, the same for every corner.
    rays = []
    for i in range(count):
        radius = math.sqrt((i + 0.5) / count)
        angle = i * golden
        rays.append(
            Vector((radius * math.cos(angle), radius * math.sin(angle), math.sqrt(1 - radius**2)))
        )
    shades = []
    for face in bm.faces:
        normal = face.normal
        middle = face.calc_center_median()
        side = normal.orthogonal().normalized()
        other = normal.cross(side)
        directions = [side * r.x + other * r.y + normal * r.z for r in rays]
        for loop in face.loops:
            inset = 0.0 if piece.smooth_tops and normal.z > 0.9 else 0.2
            start = loop.vert.co.lerp(middle, inset) + normal * 0.004
            blocked = 0.0
            for direction in directions:
                hit = tree.ray_cast(start, direction, REACH)
                distance = hit[3] if hit[0] is not None else None
                if piece.ground is not None and direction.z < -1e-3:
                    down = (piece.ground - start.z) / direction.z
                    if 0 <= down < REACH:
                        distance = min(distance if distance is not None else REACH, down)
                if distance is not None:
                    blocked += 1 - distance / REACH
            shades.append(max(0.25, 1 - piece.occlusion * blocked / count))
    return shades


def export(piece, folder):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    shades = occlude(piece)
    covered = [name for name in dict.fromkeys(piece.surfaces) if name]
    for edge in piece.bm.edges:
        edge.smooth = len(edge.link_faces) == 2 and edge.calc_face_angle(0) < ROUNDED
    if not covered:
        piece.bm.loops.layers.uv.remove(piece.uv)
    mesh = bpy.data.meshes.new(piece.name)
    piece.bm.to_mesh(mesh)
    paint = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    glow = mesh.attributes.new(name="_glow", type="FLOAT", domain="POINT")
    swaying = any(piece.sways)
    if swaying:
        sway = mesh.attributes.new(name="_sway", type="FLOAT", domain="POINT")
        pace = mesh.attributes.new(name="_pace", type="FLOAT", domain="POINT")
        ripple = mesh.attributes.new(name="_ripple", type="FLOAT", domain="POINT")
        pivot = mesh.attributes.new(name="_pivot", type="FLOAT_VECTOR", domain="POINT")
    wet = mesh.attributes.new(name="_wet", type="FLOAT", domain="CORNER") if piece.wet else None
    if piece.metal:
        metal = mesh.attributes.new(name="_metal", type="FLOAT", domain="POINT")
        metal.data.foreach_set("value", [piece.metal] * len(mesh.vertices))
    # Panes that one sees through, which the game draws apart from the rest.
    panes = None
    if any(info.get("glass") for info in piece.infos):
        panes = mesh.attributes.new(name="_glass", type="FLOAT", domain="POINT")
    parts = [face[piece.layer] for face in piece.bm.faces]
    if covered:
        strength = mesh.attributes.new(name="_strength", type="FLOAT", domain="CORNER")
        damp = mesh.attributes.new(name="_damp", type="FLOAT", domain="CORNER")
    corner = 0
    for polygon, part in zip(mesh.polygons, parts):
        lit = piece.glows[part] > 0
        shift = 1 + piece.jitter(piece.face_variation)
        # In the game's axes from here on.
        normal = Vector((polygon.normal.x, polygon.normal.z, -polygon.normal.y))
        middle = Vector((polygon.center.x, polygon.center.z, -polygon.center.y))
        for loop in polygon.loop_indices:
            vertex = mesh.loops[loop].vertex_index
            co = mesh.vertices[vertex].co
            at = Vector((co.x, co.z, -co.y))
            color = piece.colors[part]
            fade = piece.infos[part].get("fade")
            if piece.paint and not lit:
                color = piece.paint(piece, part, at, normal, color, middle)
            shade = 1 if lit else shades[corner] * shift
            corner += 1
            paint.data[loop].color_srgb = tuple(min(1, value * shade) for value in color) + (1.0,)
            glow.data[vertex].value = piece.glows[part]
            if fade:
                # A light on a wall, which is gone at its edge: how much of it is left here, and what is behind it.
                left, behind = fade(at)
                behind = piece.paint(piece, part, at, normal, behind, middle) if piece.paint else behind
                paint.data[loop].color_srgb = (*mix(behind, piece.colors[part], left), 1.0)
                glow.data[vertex].value = piece.glows[part] * left
            if panes:
                panes.data[vertex].value = 1 if piece.infos[part].get("glass") else 0
            if wet:
                wet.data[loop].value = piece.wet(piece, part, at, normal)
            if piece.surfaces[part]:
                strength.data[loop].value, damp.data[loop].value = piece.weathering(piece, part, at, normal)
            moves = piece.sways[part]
            if moves:
                sway.data[vertex].value = moves.amount
                pace.data[vertex].value = moves.pace
                ripple.data[vertex].value = 0 if moves.stiff else 1
                pivot.data[vertex].vector = moves.pivot_for(at)
        if piece.surfaces[part]:
            polygon.material_index = 1 + covered.index(piece.surfaces[part])
    mesh.color_attributes.active_color = paint
    # As createPartsMaterial in src/client/render/three/modelParts.ts.
    material = bpy.data.materials.new("painted")
    material.use_backface_culling = True
    mesh.materials.append(material)
    # The game knows surfaces by the names of their materials.
    for name in covered:
        surface = bpy.data.materials.new(name)
        surface.use_backface_culling = True
        mesh.materials.append(surface)
    obj = bpy.data.objects.new(piece.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for name, at in piece.markers.items():
        marker = bpy.data.objects.new(name, None)
        marker.location = (TO_BLENDER @ Vector(at).to_4d()).to_3d()
        bpy.context.scene.collection.objects.link(marker)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(folder, f"{piece.name}.glb"),
        export_format="GLB",
        export_texcoords=bool(covered),
        export_normals=True,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_attributes=True,
        export_yup=True,
    )
    mesh.calc_loop_triangles()
    print(f"{piece.name}: {len(mesh.loop_triangles)} triangles")


# The pieces.


def add_bolts(piece, spots, color=0x2A2826, size=0.035):
    for at in spots:
        piece.add(box(size, 0.014, size, chamfer=0), color, at=at, vary=0.1)


# Where rain collects on the decks, as (x, z, radius) around their middles.
PLANK_PUDDLES = ((-0.7, 0.4, 0.6), (1.4, -1.0, 0.42), (-1.5, -1.5, 0.5), (0.9, 2.1, 0.32))
PONTOON_PUDDLES = ((-1.1, 1.3, 0.55), (1.9, -0.5, 0.38), (-0.4, -1.0, 0.42), (2.2, 2.3, 0.3))


def puddle(puddles, at):
    """1 inside a puddle, fading to 0 at its ragged edge."""
    deepest = 0.0
    for x, z, radius in puddles:
        edge = radius * (1 + 0.35 * value_noise(at, 2.2, x * 3))
        away = math.hypot(at.x - x, at.z - z)
        deepest = max(deepest, ramp(edge, edge - 0.22, away))
    return deepest


def wet_deck(puddles):
    """Tops wet, puddles wetter, sides a little."""

    def wet(_piece, _part, at, normal):
        if normal.y > 0.9:
            return 0.6 + 0.4 * puddle(puddles, at)
        return 0.45 if normal.y > 0.2 else 0.15

    return wet


def wear_edges(color, normal, amount):
    """Chamfers along the tops are worn lighter, where feet and weather rub the corners off."""
    if 0.2 < normal.y < 0.95:
        return mix(color, (0.78, 0.74, 0.66), amount)
    return color


# Weathered wood, from warm brown to grey, a darker one, and a tarred one now and then.
# Close to each other, so the deck reads as one weathered surface; the last two are the odd ones out.
WOODS = ((0.42, 0.32, 0.23), (0.40, 0.31, 0.23), (0.39, 0.32, 0.26), (0.35, 0.27, 0.20), (0.31, 0.26, 0.21))
NEW_WOOD = (0.50, 0.41, 0.31)
ROT = (0.17, 0.16, 0.11)
PLANK_HEIGHT = 0.06


def to_plank(info, at):
    """A point in the plank's own frame: across it, and along it from its middle."""
    x, z = at.x - info["x"], at.z - info["z"]
    cos, sin = math.cos(info["yaw"]), math.sin(info["yaw"])
    return x * cos - z * sin, x * sin + z * cos


def paint_planks(piece, part, at, normal, color, _middle):
    info = piece.infos[part].get("plank")
    if not info:
        return color
    across, along = to_plank(info, at)
    half_width, half_length = info["width"] / 2, info["length"] / 2
    # Grain: a shade at each cut across the plank, flowing smoothly from one to the next, and
    # streaks that come and go along it. Corners in the same place get the same colour.
    grain = info["grain"]
    band = grain[0][1]
    for (left, shade), (right, next_shade) in zip(grain, grain[1:]):
        if left <= across <= right:
            band = shade + (next_shade - shade) * (across - left) / max(right - left, 1e-6)
    if across > grain[-1][0]:
        band = grain[-1][1]
    seed = info["seed"]
    streak = 1 + 0.07 * value_noise(Vector((across * 9, seed, along * 0.6)), 1)
    value = band * streak * (1 + 0.05 * value_noise(at, 0.5, 7))
    color = tuple(c * value for c in color)
    # Rot gathers along the seams and towards the deck's edge, and grime towards the plank's ends.
    toSeam = half_width - abs(across)
    toEdge = 3 - max(abs(at.x), abs(at.z))
    rot = 0.15 * ramp(0.025, 0.0, toSeam) * ramp(-0.4, 0.3, value_noise(at, 1.3, seed)) + 0.35 * ramp(0.6, 0.0, toEdge)
    color = mix(color, ROT, min(0.7, rot))
    grime = 0.18 * ramp(0.35, 0.0, half_length - abs(along))
    color = tuple(c * (1 - grime) for c in color)
    return wear_edges(color, normal, 0.04)


def bow(info, along):
    """How far a warped plank rises at a point along it."""
    t = along / info["length"] + 0.5
    return info["warp"] * math.sin(math.pi * min(1, max(0, t)))


def disc(radius_x, radius_z, sides, height):
    """A flat shape facing up, such as a knot or a nail head on a plank."""
    bm = bmesh.new()
    # Clockwise seen from above in these axes, so that it faces up.
    verts = [
        bm.verts.new((math.cos(-a) * radius_x, height, math.sin(-a) * radius_z))
        for a in (math.tau * (i + 0.5) / sides for i in range(sides))
    ]
    bm.faces.new(verts)
    return bm


def add_plank(piece, x, z, width, length, color, yaw=0.0, lift=0.0, joists=(), knots=True):
    """A wooden plank at (x, z), its length along z unless turned: grain, splintered ends, maybe
    warped or tilted, with knots and nails."""
    rng = piece.random
    info = {
        "x": x,
        "z": z,
        "yaw": yaw,
        "width": width,
        "length": length,
        "seed": rng.uniform(0, 100),
        "warp": rng.uniform(0.006, 0.016) if rng.random() < 0.18 else 0.0,
    }
    # Grain: three to five bands across, at random places, some light, some dark.
    edges = sorted(rng.uniform(-width / 2 + 0.02, width / 2 - 0.02) for _ in range(rng.randint(4, 6)))
    # Gentle shades at the cuts and at both sides, so the grain is soft streaks, not stripes.
    info["grain"] = [(position, rng.uniform(0.9, 1.08)) for position in [-width / 2, *edges, width / 2]]
    plank = box(width, PLANK_HEIGHT, length, chamfer=0.009)
    cut(plank, 2, steps(-length / 2, length / 2, 0.3), facing_up)
    cut(plank, 0, edges, facing_up)
    ends = rng.uniform(0, 10)
    for vert in plank.verts:
        # Splintered ends, never longer than the plank, and the warp.
        if abs(vert.co.z) > length / 2 - 0.012:
            vert.co.z -= math.copysign(0.022 * abs(math.sin(vert.co.x * 47 + ends)), vert.co.z)
        vert.co.y += bow(info, vert.co.z)
    tilted = rng.random() < 0.15
    turn = (yaw + piece.jitter(0.005), 0, piece.jitter(0.03 if tilted else 0.008))
    at = (x, -PLANK_HEIGHT / 2 + lift + piece.jitter(0.006), z)
    piece.add(plank, color, at=at, turn=turn, vary=0.03, info={"plank": info})
    top = PLANK_HEIGHT / 2 + 0.0012
    if knots and rng.random() < 0.3:
        along = rng.uniform(-length / 2 + 0.2, length / 2 - 0.2)
        across = rng.uniform(-width / 3, width / 3)
        for radius, shade in ((0.032, 0.62), (0.018, 0.4)):
            knot = disc(radius, radius * 1.7, 7, top + bow(info, along) + (0.0004 if shade < 0.5 else 0))
            bmesh.ops.translate(knot, verts=knot.verts, vec=(across, 0, along))
            piece.add(knot, tuple(c * shade for c in color), at=at, turn=turn, vary=0)
    for joist in joists:
        along = joist - z if yaw == 0 else joist - x
        if abs(along) > length / 2 - 0.05:
            continue
        for across in (-width * 0.28, width * 0.28):
            nail = disc(0.009, 0.009, 4, top + bow(info, along))
            bmesh.ops.translate(nail, verts=nail.verts, vec=(across, 0, along))
            piece.add(nail, 0x2E2A26, at=at, turn=turn, vary=0.15)


JOISTS = (-2.6, -1.3, 0.0, 1.3, 2.6)
# Joists under the old boards, where the planks are nailed. Where a plank is missing, and where
# newer ones are nailed over, around the deck's middle.
MISSING = (-1.3, -2.2, -1.2)
PATCH = (1.05, 1.15)
CRACKED = (0.6, -0.6)


def build_plank_deck():
    """Weathered planks on joists, of different widths and lengths, about 6 x 6 m, with its sides
    down past the water line: grain and knots, splintered ends, a few warped or tilted, rot along
    the seams, a cracked plank, a missing one, and a patch of newer planks nailed over."""
    piece = Piece("plankDeck", ground=None)
    piece.face_variation = 0
    piece.smooth_tops = True
    piece.occlusion = 0.35
    piece.paint = paint_planks
    piece.wet = wet_deck(PLANK_PUDDLES)
    size = 6.0
    rng = piece.random
    # Under the planks, boards of the old deck: what shows in the seams and where a plank is
    # missing, a little darker than the planks rather than black.
    piece.add(box(size - 0.1, 0.03, size - 0.1, chamfer=0), (0.27, 0.21, 0.16), at=(0, -PLANK_HEIGHT - 0.016, 0))
    patched = []
    x = -size / 2 + 0.01
    while x < size / 2 - 0.15:
        width = min(rng.uniform(0.2, 0.34), size / 2 - x - 0.01)
        middle = x + width / 2
        color = rng.choice(WOODS[:3]) if rng.random() < 0.8 else rng.choice(WOODS[3:])
        holes = []
        if abs(middle - MISSING[0]) < width / 2:
            holes.append(MISSING[1:])
        if abs(middle - PATCH[0]) < 0.35:
            holes.append((PATCH[1] - 0.3, PATCH[1] + 0.3))
            patched.append((x, x + width))
        z = -size / 2
        while z < size / 2 - 0.2:
            length = min(size / 2 - z, rng.uniform(0.9, 3.0))
            if size / 2 - z - length < 0.5:
                length = size / 2 - z
            hole = next((h for h in holes if z < h[1] and z + length > h[0]), None)
            if hole:
                # Up to the hole, or on from it.
                if z < hole[0] - 0.12:
                    length = hole[0] - z
                else:
                    z = hole[1]
                    continue
            gap = rng.uniform(0.003, 0.007)
            if abs(middle - CRACKED[0]) < width / 2 and z < CRACKED[1] < z + length:
                # Split along its length, one half sunk a little.
                for side in (-1, 1):
                    add_plank(
                        piece,
                        middle + side * (width / 4 + 0.002),
                        z + length / 2,
                        width / 2 - 0.006,
                        length - gap,
                        color,
                        lift=-0.008 if side > 0 else 0,
                        joists=JOISTS,
                        knots=False,
                    )
            else:
                add_plank(piece, middle, z + length / 2, width - gap, length - gap, color, joists=JOISTS)
            z += length
        x += width
    # A patch of newer, paler planks laid across, flush with the old ones, where those were cut out.
    left, right = min(a for a, _ in patched), max(b for _, b in patched)
    for i in range(3):
        add_plank(
            piece,
            (left + right) / 2,
            PATCH[1] + (i - 1) * 0.2,
            0.19,
            right - left - 0.012,
            NEW_WOOD,
            yaw=math.pi / 2,
            joists=(left + 0.07, right - 0.07),
        )
    # The sides, from the deck down past the water line.
    depth = 0.9
    for x, z, width, length in (
        (0, -size / 2, size, 0.1),
        (0, size / 2, size, 0.1),
        (-size / 2, 0, 0.1, size),
        (size / 2, 0, 0.1, size),
    ):
        piece.add(box(width, depth, length), HULL, at=(x, -depth / 2 - 0.02, z))
    return piece


PONTOON_TOP = -0.25
PONTOON_PAINT = (0.40, 0.44, 0.40)
STEEL = (0.27, 0.24, 0.22)
RUSTY = (0.32, 0.19, 0.13)
STRIPE = (0.55, 0.48, 0.30)
ALGAE = (0.16, 0.22, 0.16)
# Where rust runs down the sides from the rub rail, along each side.
SIDE_STREAKS = (-2.3, -1.5, -0.4, 0.5, 1.2, 2.4)


def streak(along, across, length, width):
    """Rust that runs from a point, widening and fading as it goes."""
    if along < 0 or along > length:
        return 0.0
    t = along / length
    return (1 - t) ** 1.5 * ramp(width * (0.5 + t), 0, abs(across))


def paint_pontoon(piece, part, at, normal, color, _middle):
    info = piece.infos[part]
    plate = info.get("plate")
    if plate:
        x, z, width, depth, bias = plate
        toSeam = min(width / 2 - abs(at.x - x), depth / 2 - abs(at.z - z))
        # Grey-green deck paint, mostly flaked off some plates, bare rusty steel under it.
        painted = ramp(-0.08, 0.12, value_noise(at, 0.8, bias * 10) + bias)
        bare = mix(STEEL, RUSTY, 0.7 * ramp(0.0, 0.5, value_noise(at, 1.7, 3)))
        color = mix(bare, PONTOON_PAINT, painted)
        # A worn yellow stripe along the outer edge.
        toOuter = 3 - max(abs(at.x), abs(at.z))
        stripe = ramp(0.2, 0.16, toOuter) * ramp(0.03, 0.07, toOuter) * ramp(-0.4, 0.1, value_noise(at, 2.5, 5))
        color = mix(color, STRIPE, 0.8 * stripe)
        # Rust runs from the bolts towards the south, where the water drains, and bleeds from seams.
        rust = 0.0
        for boltX, boltZ in info["bolts"]:
            rust = max(rust, streak(at.z - boltZ, at.x - boltX, info["runs"][(boltX, boltZ)], 0.09))
        rust = max(rust, 0.45 * ramp(0.12, 0.0, toSeam) * ramp(-0.3, 0.4, value_noise(at, 3, 9)))
        color = mix(color, RUSTY, 0.85 * rust)
        # Grime gathers towards the seams, and noise breaks up the rest.
        value = (1 + 0.07 * value_noise(at, 2.1, 13)) * (1 - 0.16 * ramp(0.35, 0, toSeam))
        return wear_edges(tuple(c * value for c in color), normal, 0.25)
    if info.get("side"):
        # Black hull paint, rust streaks down from the rub rail, and green weed at the water line.
        along = at.x if abs(normal.z) > 0.5 else at.z
        rust = max(streak(PONTOON_TOP - 0.15 - at.y, along - x, 0.6, 0.12) for x in SIDE_STREAKS)
        color = mix(color, RUSTY, 0.75 * rust)
        weed = ramp(SEA + 0.12, SEA - 0.05, at.y)
        value = 1 + 0.08 * value_noise(at, 1.5, 21)
        return tuple(c * value for c in mix(color, ALGAE, 0.8 * weed))
    return desaturate(color, 0.3)


def add_vent(piece, x, z):
    """A mushroom vent, welded to the deck."""
    piece.add(cylinder(0.07, 0.07, 0.3, 8), 0x4A4E4A, at=(x, PONTOON_TOP + 0.15, z))
    piece.add(cylinder(0.15, 0.05, 0.08, 8), 0x4A4E4A, at=(x, PONTOON_TOP + 0.34, z))
    piece.add(cylinder(0.11, 0.11, 0.02, 8, chamfer=0.005), RUST, at=(x, PONTOON_TOP + 0.01, z), vary=0.12)


def add_chain(piece, points, link=0.075):
    """Links of chain along the deck, through the points."""
    path = [Vector(p) for p in points]
    for start, end in zip(path, path[1:]):
        count = max(1, int((end - start).length / link))
        heading = math.atan2(end.x - start.x, end.z - start.z)
        for i in range(count):
            at = start.lerp(end, (i + 0.5) / count)
            standing = i % 2 == 1
            piece.add(
                ring(0.03, 0.009, 6, 3),
                0x3A3634,
                at=(at.x, at.y + (0.03 if standing else 0.009), at.z),
                turn=(heading, math.pi / 2 if standing else 0, 0),
                vary=0.15,
            )


def build_pontoon():
    """A rusty steel box with welded plates on top, lower than the planks. Weathered: paint flaking
    off the plates, rust running from bolts and seams, weed at the water line, puddles."""
    piece = Piece("pontoon", ground=None)
    piece.face_variation = 0.012
    piece.paint = paint_pontoon
    piece.wet = wet_deck(PONTOON_PUDDLES)
    piece.metal = 1.0
    top = PONTOON_TOP
    body = box(6, 0.75, 6, chamfer=0.03)

    def is_side(face):
        return abs(face.normal.y) < 0.1

    cut(body, 0, steps(-3, 3, 0.2), lambda face: is_side(face) and abs(face.normal.z) > 0.9)
    cut(body, 2, steps(-3, 3, 0.2), lambda face: is_side(face) and abs(face.normal.x) > 0.9)
    cut(body, 1, [SEA + 0.05 - (top - 0.375)], is_side)
    piece.add(body, 0x34322F, at=(0, top - 0.375, 0), vary=0.02, info={"side": True})
    for i, x in enumerate((-2, 0, 2)):
        for j, z in enumerate((-1.5, 1.5)):
            bolts = [(x + dx, z + dz) for dx in (-0.9, 0.9) for dz in (-1.35, 0, 1.35)]
            runs = {bolt: piece.random.uniform(0.25, 0.75) for bolt in bolts}
            plate = box(1.985, 0.025, 2.985, chamfer=0.008)
            cut(plate, 0, steps(-1, 1, 0.09), facing_up)
            cut(plate, 2, steps(-1.5, 1.5, 0.16), facing_up)
            piece.add(
                plate,
                0x6A5048,
                at=(x, top + 0.012, z),
                vary=0,
                info={
                    "plate": (x, z, 1.985, 2.985, piece.random.uniform(-0.35, 0.35)),
                    "bolts": bolts,
                    "runs": runs,
                },
            )
            add_bolts(piece, [(bx, top + 0.03, bz) for bx, bz in bolts], color=0x3E2C26, size=0.04)
    # A rub rail all round.
    for x, z, width, length in ((0, 3.04, 6.1, 0.1), (0, -3.04, 6.1, 0.1), (3.04, 0, 0.1, 6.1), (-3.04, 0, 0.1, 6.1)):
        piece.add(box(width, 0.1, length), 0x3A302C, at=(x, top - 0.1, z))
    # A hatch with its handle, a cleat with a chain from it, and two vents.
    piece.add(box(0.9, 0.07, 0.9), 0x5A4A40, at=(1.6, top + 0.035, 1.8))
    piece.add(line([(1.45, top + 0.07, 1.8), (1.45, top + 0.13, 1.8), (1.75, top + 0.13, 1.8), (1.75, top + 0.07, 1.8)], 0.015), IRON, vary=0)
    piece.add(box(0.5, 0.06, 0.12), IRON, at=(-2.4, top + 0.12, 2.6))
    piece.add(box(0.1, 0.1, 0.1), IRON, at=(-2.4, top + 0.05, 2.6))
    add_chain(piece, [(-2.3, top + 0.025, 2.55), (-1.9, top + 0.025, 2.2), (-1.3, top + 0.025, 2.35), (-1.0, top + 0.025, 2.0)])
    add_vent(piece, -2.5, -2.3)
    add_vent(piece, 2.55, 0.6)
    return piece


def build_gangplank():
    """A board across a gap of a metre and a half, from a deck at 0 down to one at -0.25, with rope
    rails. Runs east to west."""
    piece = Piece("gangplank", ground=-0.6)
    piece.wet = wet_deck(())
    high, low, half = 0.04, -0.21, 1.25
    slope = math.atan2(high - low, 2 * half)
    middle = (high + low) / 2
    piece.add(box(2 * half + 0.1, 0.06, 0.8), 0x6A5844, at=(0, middle, 0), turn=(0, 0, -slope))
    for i in range(7):
        x = -half + 0.25 + i * 0.35
        piece.add(box(0.05, 0.035, 0.74, chamfer=0.008), 0x4E4032, at=(x, middle + 0.045 - x * math.tan(slope), 0), turn=(0, 0, -slope))
    for z in (-0.37, 0.37):
        tops = []
        for x in (-half + 0.05, half - 0.05):
            floor = middle - x * math.tan(slope)
            piece.add(cylinder(0.035, 0.03, 0.95, 6), 0x5A4A3A, at=(x, floor + 0.47, z))
            tops.append((x, floor + 0.9, z))
        piece.add(line(sag(*tops, 0.12), 0.022), ROPE, vary=0.03)
        for x, y, _ in tops:
            piece.add(ring(0.05, 0.02, 6, 4), ROPE, at=(x, y, z))
    return piece


def build_hull_edge():
    """The side of a barge along a deck's edge, 6 m long, facing south: a cap rail, rubbing strakes
    and old tyres as fenders. Its back is at the deck's edge."""
    piece = Piece("hullEdge", ground=SEA)
    piece.wet = wet_deck(())
    piece.add(box(6, 0.1, 0.24), 0x5A4A3C, at=(0, 0.03, 0.06))
    piece.add(box(6, 0.92, 0.07), HULL, at=(0, -0.44, 0.07))
    for y, broken in ((-0.17, False), (-0.52, True)):
        if broken:
            piece.add(box(3.6, 0.13, 0.11), 0x4E4236, at=(-1.2, y, 0.16))
            piece.add(box(2.35, 0.12, 0.1), 0x6A5844, at=(1.8, y + 0.01, 0.16))
        else:
            piece.add(box(6, 0.13, 0.11), 0x4E4236, at=(0, y, 0.16))
    for x in (-2.6, -1.4, -0.3, 0.9, 2.2):
        tall = piece.random.uniform(0.25, 0.5)
        piece.add(box(0.1, tall, 0.012, chamfer=0), RUST, at=(x, -0.25 - tall / 2, 0.112), vary=0.2)
        add_bolts(piece, [(x, -0.17, 0.225)], color=IRON, size=0.04)
    for x, tilt in ((-1.9, 0.12), (0.45, -0.08), (2.05, 0.18)):
        piece.add(ring(0.27, 0.1, 10, 5), 0x262628, at=(x, -0.36, 0.3), turn=(0, math.pi / 2, tilt), vary=0.08)
        piece.add(line([(x - 0.08, 0.08, 0.12), (x - 0.06, -0.05, 0.3), (x, -0.12, 0.3)], 0.018), ROPE)
    return piece


def build_bollard():
    piece = Piece("bollard")
    piece.add(box(0.75, 0.06, 0.4), IRON, at=(0, 0.03, 0))
    for x in (-0.19, 0.19):
        piece.add(cylinder(0.11, 0.1, 0.42, 8), 0x2E2E32, at=(x, 0.27, 0))
        piece.add(cylinder(0.14, 0.14, 0.05, 8), 0x2E2E32, at=(x, 0.5, 0))
    add_bolts(piece, [(x, 0.065, z) for x in (-0.31, 0.31) for z in (-0.14, 0.14)], color=0x4A3A30)
    piece.add(ring(0.13, 0.03, 8, 4), ROPE, at=(-0.19, 0.2, 0))
    piece.add(line([(-0.08, 0.2, 0.08), (0.3, 0.05, 0.5), (0.7, 0.02, 0.75)], 0.03), ROPE)
    return piece


def build_coiled_rope():
    piece = Piece("coiledRope")
    for i, (radius, y) in enumerate(((0.34, 0.045), (0.3, 0.12), (0.26, 0.19))):
        piece.add(ring(radius, 0.045, 12, 4), ROPE, at=(0.01 * i, y, -0.01 * i), turn=(i * 0.4, 0, 0), vary=0.05)
    piece.add(line([(0.26, 0.2, 0.02), (0.42, 0.05, 0.25), (0.7, 0.04, 0.32), (0.85, 0.04, 0.2)], 0.04), ROPE)
    return piece


def build_lamp_post():
    """A pipe with an arm, and a lantern hanging from it to the east."""
    piece = Piece("lampPost")
    piece.add(box(0.36, 0.05, 0.36), IRON, at=(0, 0.025, 0))
    add_bolts(piece, [(x, 0.055, z) for x in (-0.13, 0.13) for z in (-0.13, 0.13)], color=0x4A3A30)
    piece.add(cylinder(0.06, 0.05, 3.0, 6), 0x34343A, at=(0, 1.5, 0))
    piece.add(box(0.62, 0.05, 0.05), 0x34343A, at=(0.28, 2.95, 0))
    piece.add(line([(0, 2.6, 0), (0.42, 2.93, 0)], 0.02), 0x34343A)
    # The lantern swings from its hook.
    swing = Sway((0.52, 2.95, 0), LAMP_SWAY, 1)
    piece.add(line([(0.52, 2.95, 0), (0.52, 2.78, 0)], 0.012), IRON, sway=swing)
    piece.add(cylinder(0.2, 0.05, 0.14, 6), 0x2C2C30, at=(0.52, 2.72, 0), sway=swing)
    piece.add(box(0.22, 0.3, 0.22, chamfer=0), 0xFFC070, at=(0.52, 2.5, 0), glow=2.2, sway=swing)
    for dx in (-0.11, 0.11):
        for dz in (-0.11, 0.11):
            piece.add(box(0.025, 0.32, 0.025, chamfer=0), 0x2C2C30, at=(0.52 + dx, 2.5, dz), sway=swing)
    piece.add(box(0.26, 0.04, 0.26), 0x2C2C30, at=(0.52, 2.33, 0), sway=swing)
    # A cable taped down the post.
    piece.add(line([(0.07, 2.9, 0.02), (0.08, 1.5, 0.05), (0.06, 0.3, 0.05), (0.3, 0.02, 0.3)], 0.014), 0x1E1E20)
    piece.mark("light", (0.52, 2.5, 0))
    return piece


def build_string_lights():
    """Two old masts in buckets of concrete, 5 m apart along x, with bulbs on a sagging wire."""
    piece = Piece("stringLights")
    tops = []
    for x in (-2.5, 2.5):
        piece.add(cylinder(0.24, 0.21, 0.36, 8), 0x6A6660, at=(x, 0.18, 0))
        piece.add(cylinder(0.075, 0.06, 3.2, 6), 0x4E4032, at=(x, 1.75, 0), turn=(0, 0, -x * 0.006))
        piece.add(box(0.36, 0.05, 0.06), 0x4E4032, at=(x, 3.05, 0))
        tops.append((x, 3.05, 0))
        out = 1 if x > 0 else -1
        piece.add(line([(x, 3.0, 0), (x + out * 0.9, 0.02, 0.5)], 0.012), ROPE)
    wire = sag(*tops, 0.55, steps=10)
    # The wire swings around the line between the masts, and the bulbs with it.
    swing = Sway((0, 3.05, 0), LAMP_SWAY * 0.8, 0.9, along_x=True)
    piece.add(line(wire, 0.012), 0x1E1E20, sway=swing)
    colors = [0xFFD28A, 0xFFC070, 0xFFB060, 0xFFD28A, 0xFF9A60, 0xFFC070, 0xFFD28A, 0xFFB060, 0xFFC070]
    for i, color in enumerate(colors):
        at = wire[i + 1]
        dead = i == 5
        # Each bulb hangs from the wire above it.
        bulb = Sway((at.x, 3.05, 0), LAMP_SWAY * 0.8, 0.9)
        piece.add(line([at, at - Vector((0, 0.08, 0))], 0.008), 0x1E1E20, sway=bulb)
        piece.add(
            ball(0.065),
            0x5A5A58 if dead else color,
            at=at - Vector((0, 0.14, 0)),
            glow=0 if dead else 3.0,
            sway=bulb,
        )
    piece.mark("light", (0, 2.6, 0))
    return piece


def add_crate(piece, at, size, turn, color=0x7A6448):
    width, height, depth = size
    x, y, z = at
    piece.add(box(width, height, depth), color, at=(x, y + height / 2, z), turn=(turn, 0, 0))
    for band in (0.12, height - 0.12):
        piece.add(box(width + 0.03, 0.07, depth + 0.03, chamfer=0.01), 0x5C4A36, at=(x, y + band, z), turn=(turn, 0, 0))


def build_crates():
    """Three crates, stacked as they were left, with bottles on top."""
    piece = Piece("crates")
    add_crate(piece, (0, 0, 0), (0.95, 0.85, 0.95), 0.1)
    add_crate(piece, (0.05, 0.85, 0.02), (0.7, 0.6, 0.7), 0.45, color=0x8A7050)
    add_crate(piece, (0.95, 0, 0.25), (0.75, 0.55, 0.6), -0.2, color=0x6A5A44)
    for i, (x, z, color) in enumerate(((0.95, 0.15, 0x3E5A3A), (1.1, 0.35, 0x5A4A2A), (0.8, 0.4, 0x3E5A3A))):
        piece.add(cylinder(0.045, 0.045, 0.2, 6), color, at=(x, 0.65, z))
        piece.add(cylinder(0.02, 0.018, 0.08, 6, chamfer=0), color, at=(x, 0.79, z))
    piece.add(cylinder(0.05, 0.05, 0.1, 6), 0x7A7A78, at=(0.15, 1.5, 0.1))
    return piece


def add_drum(piece, at, color, height=0.88):
    x, y, z = at
    piece.add(cylinder(0.3, 0.3, height, 10), color, at=(x, y + height / 2, z))
    for band in (0.3, height - 0.3):
        piece.add(cylinder(0.315, 0.315, 0.035, 10, chamfer=0.006), color, at=(x, y + band, z))
    piece.add(cylinder(0.31, 0.31, 0.12, 10, chamfer=0.008), RUST, at=(x, y + 0.06, z), vary=0.12)


def build_barrel():
    piece = Piece("barrel")
    add_drum(piece, (0, 0, 0), 0x4A5A64)
    piece.add(cylinder(0.04, 0.04, 0.03, 6, chamfer=0), IRON, at=(0.15, 0.895, 0.05))
    return piece


def build_fire_barrel():
    """A drum with holes punched in, on two bricks, embers in its mouth, tins beside it."""
    piece = Piece("fireBarrel")
    for x in (-0.15, 0.15):
        piece.add(box(0.22, 0.1, 0.42), 0x6E4A3E, at=(x, 0.05, 0), turn=(x, 0, 0))
    add_drum(piece, (0, 0.1, 0), 0x3E3A38, height=0.85)
    for i in range(7):
        angle = i / 7 * math.tau + 0.2
        y = 0.35 if i % 2 else 0.6
        piece.add(
            box(0.08, 0.06, 0.02, chamfer=0),
            0xFF7A30,
            at=(math.sin(angle) * 0.303, y, math.cos(angle) * 0.303),
            turn=(angle, 0, 0),
            glow=1.6,
        )
    piece.add(cylinder(0.28, 0.28, 0.04, 10, chamfer=0), 0xFF6A20, at=(0, 0.965, 0), glow=1.2)
    for i in range(5):
        angle = i / 5 * math.tau
        piece.add(ball(0.06), 0xFF9A40, at=(math.cos(angle) * 0.13, 0.99, math.sin(angle) * 0.13), glow=2.5)
    for x, z, color in ((0.5, 0.25, 0x8A8A86), (0.58, 0.05, 0x7A4A3A), (0.42, -0.2, 0x8A8A86)):
        piece.add(cylinder(0.05, 0.05, 0.11, 6, chamfer=0.006), color, at=(x, 0.055, z), vary=0.15)
    piece.mark("light", (0, 1.4, 0))
    piece.mark("flame", (0, 0.9, 0))
    return piece


# Clothes: panels of cloth, each a grid between four corners (or any shape), bent into folds.

CLOTH = 0.006


def bilinear(top_left, top_right, bottom_left, bottom_right):
    """A panel's shape: (u, v) from 0 to 1, across and down, to (x, y)."""

    def at(u, v):
        top = Vector(top_left).lerp(Vector(top_right), u)
        bottom = Vector(bottom_left).lerp(Vector(bottom_right), u)
        return top.lerp(bottom, v)

    return at


def cloth(shape, columns, rows, fold, rows_from=0, rows_to=None, lift=0.0):
    """A sheet of cloth, front and back, over the panel's rows from `rows_from` to `rows_to`.

    `fold(u, v, x, y)` says how far forward (+z) the cloth bulges there."""
    rows_to = rows if rows_to is None else rows_to
    bm = bmesh.new()
    for side in (1, -1):
        grid = {}
        for r in range(rows_from, rows_to + 1):
            for c in range(columns + 1):
                u, v = c / columns, r / rows
                point = shape(u, v)
                depth = fold(u, v, point.x, point.y) + lift + (0 if side > 0 else -CLOTH)
                grid[c, r] = bm.verts.new((point.x, point.y, depth))
        for r in range(rows_from, rows_to):
            for c in range(columns):
                corners = [grid[c, r + 1], grid[c + 1, r + 1], grid[c + 1, r], grid[c, r]]
                # Counter-clockwise from the front for the front, from the back for the back.
                a, b, d = (corners[i].co for i in (0, 1, 3))
                facing = (b - a).cross(d - a).z
                if (facing < 0) == (side > 0):
                    corners.reverse()
                bm.faces.new(corners)
    return bm


def folds(seed, amount, count=3, billow=0.03):
    """Soft vertical folds that deepen towards the hem, and a little billow in the middle."""
    picker = random.Random(seed)
    waves = [(picker.uniform(1.2, 3.2), picker.uniform(0, math.tau), picker.uniform(0.5, 1)) for _ in range(count)]

    def fold(u, v, _x, _y):
        depth = sum(weight * math.sin(math.tau * often * u + phase) for often, phase, weight in waves)
        return amount * depth * (0.3 + 0.7 * v) / count + billow * math.sin(math.pi * u) * v

    return fold


def add_peg(piece, x, y, sway):
    """A wooden peg, its two legs either side of the line, with a spring between."""
    for z in (-0.016, 0.034):
        piece.add(box(0.016, 0.085, 0.012, chamfer=0.003), 0xA8946A, at=(x, y - 0.015, z), vary=0.12, sway=sway)
    piece.add(box(0.02, 0.012, 0.06, chamfer=0), 0x5A5A5C, at=(x, y - 0.01, 0.009), sway=sway)


def add_garment(piece, x, line_y, roll, panels, sway, pegs):
    """Panels of one garment, hanging from the line at x, tilted to follow it."""
    for shape, columns, rows, fold, color, extra in panels:
        bands = extra.get("bands") or [(0, rows, color)]
        for start, end, band_color in bands:
            piece.add(
                cloth(shape, columns, rows, fold, start, end, extra.get("lift", 0.0)),
                band_color,
                at=(x, line_y, 0.014),
                turn=(0, 0, roll),
                vary=0.04,
                sway=sway,
            )
    for peg in pegs:
        add_peg(piece, x + peg * math.cos(roll), line_y + peg * math.sin(roll), sway)


def build_shirt(seed):
    body = folds(seed, 0.05, billow=0.035)

    def sleeve_fold(u, v, x, y):
        return body(0.0, v, x, y) + 0.012 + 0.02 * math.sin(math.pi * u) * v

    color, collar = 0x7E8A94, 0x9CA4A6
    panels = [
        (bilinear((-0.2, 0), (0.2, 0), (-0.19, -0.64), (0.19, -0.64)), 6, 6, body, color, {}),
    ]
    for side in (-1, 1):
        panels.append(
            (
                bilinear((side * 0.19, -0.005), (side * 0.19, -0.22), (side * 0.43, -0.4), (side * 0.33, -0.49)),
                2,
                3,
                sleeve_fold,
                color,
                {"lift": 0.003, "bands": [(0, 2, color), (2, 3, 0x76828C)]},
            )
        )
        panels.append(
            (
                bilinear((side * 0.085, 0.012), (side * 0.005, 0.0), (side * 0.065, -0.05), (side * 0.012, -0.09)),
                1,
                1,
                lambda u, v, x, y: body(0.5, 0, x, y) + 0.01,
                collar,
                {"lift": 0.004},
            )
        )
    # A pocket on the chest.
    panels.append(
        (bilinear((-0.15, -0.13), (-0.06, -0.13), (-0.15, -0.23), (-0.06, -0.23)), 1, 1, lambda u, v, x, y: body((x + 0.2) / 0.4, (-y) / 0.64, x, y) + 0.004, 0x76828C, {})
    )
    return panels, (-0.16, 0.16), body


def build_trousers(seed):
    hips = folds(seed, 0.03, billow=0.02)

    def leg_fold(offset):
        legs = folds(seed + offset, 0.05, count=2, billow=0.01)
        return lambda u, v, x, y: hips((x + 0.2) / 0.4, 1, x, y) + legs(u, v, x, y) - legs(u, 0, x, y)

    color, band = 0x56606E, 0x4A525E
    panels = [
        (bilinear((-0.19, 0.0), (0.19, 0.0), (-0.19, -0.05), (0.19, -0.05)), 4, 1, hips, band, {"lift": 0.002}),
        (bilinear((-0.19, -0.05), (0.19, -0.05), (-0.2, -0.3), (0.2, -0.3)), 4, 2, hips, color, {}),
    ]
    for side, offset in ((-1, 1), (1, 2)):
        panels.append(
            (
                bilinear((side * 0.2, -0.3), (side * 0.008, -0.3), (side * 0.18, -0.93), (side * 0.035, -0.93)),
                2,
                6,
                leg_fold(offset),
                color,
                {"bands": [(0, 5, color), (5, 6, band)]},
            )
        )
    return panels, (-0.16, 0.16), hips


def build_towel(seed):
    """Pegged at its corners, so the top sags between them in a swag."""
    hang = folds(seed, 0.035, billow=0.04)

    def shape(u, v):
        sag = 0.1 * math.sin(math.pi * u) * (1 - v * 0.6)
        return Vector((-0.33 + 0.66 * u, -sag - 0.74 * v))

    def swag(u, v, x, y):
        # Folds that hang in U shapes from the pegs, deepest at the top in the middle.
        top = 0.03 * math.sin(math.pi * u) * math.cos(math.tau * 2 * u) * (1 - v)
        return hang(u, v, x, y) + top

    color, stripe = 0x9A6E68, 0xB8AC92
    bands = [(0, 6, color), (6, 7, stripe), (7, 8, color)]
    return [(shape, 7, 8, swag, color, {"bands": bands})], (-0.31, 0.31), swag


def build_sock(seed, color, cuff):
    leg = folds(seed, 0.012, count=2, billow=0.01)
    panels = [
        (bilinear((-0.045, 0), (0.045, 0), (-0.04, -0.21), (0.04, -0.21)), 1, 4, leg, color, {"bands": [(0, 1, cuff), (1, 4, color)]}),
        (
            bilinear((-0.04, -0.21), (0.04, -0.21), (0.06, -0.31), (0.15, -0.26)),
            1,
            3,
            lambda u, v, x, y: leg(u, 1, x, y) + 0.01 * v,
            color,
            {"bands": [(0, 2, color), (2, 3, cuff)]},
        ),
    ]
    return panels, (0.0,), leg


def build_washing_line():
    """Two posts 5 m apart along x, with clothes on a line that sags under them: a shirt, trousers,
    a towel and a pair of odd socks, all moving slowly in the wind."""
    piece = Piece("washingLine")
    post = 2.12
    for x in (-2.4, 2.4):
        piece.add(box(0.3, 0.05, 0.3), IRON, at=(x, 0.025, 0))
        piece.add(cylinder(0.045, 0.04, 2.2, 6), 0x5A5A5C, at=(x, 1.1, 0))
        piece.add(box(0.06, 0.05, 0.5), 0x5A5A5C, at=(x, 2.15, 0))
    clothes = [
        (-1.55, *build_shirt(1), 1.0),
        (-0.62, *build_trousers(2), 1.3),
        (0.42, *build_towel(3), 1.1),
        (1.28, *build_sock(4, 0x8A5A4E, 0xB0A890), 0.2),
        (1.52, *build_sock(5, 0x667264, 0x8A5A4E), 0.2),
    ]

    def height(x):
        """The line sags a little by itself, and more under each piece of clothing."""
        t = (x + 2.4) / 4.8
        y = post - 0.14 * 4 * t * (1 - t)
        # Each peg pulls the line down into a kink, with straight line between.
        for at, _panels, pegs, _fold, weight in clothes:
            for peg in pegs:
                middle = (at + peg + 2.4) / 4.8
                tent = t / middle if t < middle else (1 - t) / (1 - middle)
                y -= 0.05 * weight / len(pegs) * tent
        return y

    swing = Sway((0, post, 0), CLOTH_SWAY, 0.55, along_x=True)
    stops = sorted({-2.4, 2.4, *steps(-2.4, 2.4, 0.3), *(at + peg for at, _, pegs, _, _ in clothes for peg in pegs)})
    piece.add(line([(x, height(x), 0) for x in stops], 0.008), 0xB0A890, sway=swing)
    for at, panels, pegs, _fold, _weight in clothes:
        left, right = at + pegs[0], at + pegs[-1]
        roll = math.atan2(height(right) - height(left), right - left) if right > left else 0
        add_garment(piece, at, (height(left) + height(right)) / 2 - 0.005, roll, panels, swing, pegs)
    return piece


def build_clutter():
    """What collects on a deck: a bucket, tins, bottles, a rope end, a toolbox."""
    piece = Piece("clutter")
    piece.add(cylinder(0.13, 0.16, 0.3, 8), 0x5A6E6A, at=(0, 0.15, 0))
    piece.add(line(sag((-0.15, 0.3, 0), (0.15, 0.3, 0), -0.12, 5), 0.01), IRON)
    for x, z, color in ((0.3, 0.1, 0x8A8A86), (0.36, -0.12, 0x9A6A3A), (0.22, -0.25, 0x6A7A6A)):
        piece.add(cylinder(0.05, 0.05, 0.12, 6, chamfer=0.006), color, at=(x, 0.06, z), vary=0.15)
    piece.add(cylinder(0.045, 0.045, 0.22, 6), 0x3E5A3A, at=(-0.35, 0.045, 0.2), turn=(0.7, 0, math.pi / 2))
    piece.add(cylinder(0.04, 0.04, 0.2, 6), 0x5A4A2A, at=(-0.3, 0.1, -0.2))
    piece.add(box(0.5, 0.2, 0.25), 0x7A3A30, at=(-0.1, 0.1, -0.5), turn=(0.3, 0, 0))
    piece.add(box(0.2, 0.04, 0.04), IRON, at=(-0.1, 0.23, -0.5), turn=(0.3, 0, 0))
    piece.add(ring(0.16, 0.03, 8, 4), ROPE, at=(0.35, 0.03, 0.35))
    piece.add(line([(0.48, 0.03, 0.4), (0.7, 0.03, 0.55), (0.8, 0.03, 0.45)], 0.03), ROPE)
    return piece


PIECES = [
    build_plank_deck,
    build_pontoon,
    build_gangplank,
    build_hull_edge,
    build_bollard,
    build_coiled_rope,
    build_lamp_post,
    build_string_lights,
    build_crates,
    build_barrel,
    build_fire_barrel,
    build_washing_line,
    build_clutter,
]
