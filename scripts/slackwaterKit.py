"""Builds the kit of Slackwater Row from code in Blender, and exports one GLB per piece, for
`npm run models:slackwater`:

    blender -b --factory-startup --python-exit-code 1 \
        --python scripts/slackwaterKit.py -- <folder>

Follows docs/artDirection.md: flat faces, one small chamfer on every hard edge, a muted colour per
part with a little variation from face to face, and ambient occlusion baked into the colours of the
face corners, from rays cast against the piece itself and the ground under it.

Pieces are written in the game's axes, in metres: x to the east, y up and z to the south, towards
the camera. The top of a deck is at y = 0, where everyone walks, and the sea is at y = -0.6.
Bits that shine have a `_glow` attribute, read by src/client/render/three/fileModels.ts. Empties
mark where a piece's light shines from (`light`) and where flames burn (`flame`).
"""

import colorsys
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

# The game's (x, y, z) to Blender's (x, -z, y), which the glTF export turns back.
TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
CHAMFER = 0.02
# Edges sharper than this get the chamfer. Above 60 degrees, so a six-sided post stays as it is.
SHARP = math.radians(61)
SEA = -0.6
# How far occlusion reaches, and how dark it gets at most.
REACH = 0.6
OCCLUSION = 0.75
FACE_VARIATION = 0.035

IRON = 0x3A3A40
ROPE = 0x8A7A5C
TAR = 0x4A4038
HULL = 0x3A3533
RUST = 0x5A3424


def rgb(color):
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

    def jitter(self, amount):
        return (self.random.random() * 2 - 1) * amount

    def add(self, shape, color, at=(0, 0, 0), turn=(0, 0, 0), glow=0.0, vary=0.06):
        """Puts a shape in place, with its colour a little off, so that no two parts match."""
        hue, light, saturation = colorsys.rgb_to_hls(*rgb(color))
        if glow == 0:
            light = min(1, light * (1 + self.jitter(vary)))
            hue = (hue + self.jitter(vary * 0.1)) % 1
        self.colors.append(colorsys.hls_to_rgb(hue, light, saturation))
        self.glows.append(glow)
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
        shape.free()

    def mark(self, name, at):
        self.markers[name] = at


def occlude(piece):
    """How much light reaches each face corner, from 0 to 1, in the order of faces and their corners."""
    bm = piece.bm
    bm.normal_update()
    tree = BVHTree.FromBMesh(bm)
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
            start = loop.vert.co.lerp(middle, 0.2) + normal * 0.004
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
            shades.append(max(0.25, 1 - OCCLUSION * blocked / count))
    return shades


def export(piece, folder):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    shades = occlude(piece)
    mesh = bpy.data.meshes.new(piece.name)
    piece.bm.to_mesh(mesh)
    paint = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    glow = mesh.attributes.new(name="_glow", type="FLOAT", domain="POINT")
    parts = [face[piece.layer] for face in piece.bm.faces]
    corner = 0
    for polygon, part in zip(mesh.polygons, parts):
        red, green, blue = piece.colors[part]
        lit = piece.glows[part] > 0
        shift = 1 + piece.jitter(FACE_VARIATION)
        for loop in polygon.loop_indices:
            shade = 1 if lit else shades[corner] * shift
            corner += 1
            paint.data[loop].color_srgb = (
                min(1, red * shade),
                min(1, green * shade),
                min(1, blue * shade),
                1.0,
            )
            glow.data[mesh.loops[loop].vertex_index].value = piece.glows[part]
        polygon.use_smooth = False
    mesh.color_attributes.active_color = paint
    # As createPartsMaterial in src/client/render/three/modelParts.ts.
    material = bpy.data.materials.new("painted")
    material.use_backface_culling = True
    mesh.materials.append(material)
    obj = bpy.data.objects.new(piece.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for name, at in piece.markers.items():
        marker = bpy.data.objects.new(name, None)
        marker.location = (TO_BLENDER @ Vector(at).to_4d()).to_3d()
        bpy.context.scene.collection.objects.link(marker)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(folder, f"{piece.name}.glb"),
        export_format="GLB",
        export_texcoords=False,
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


def build_plank_deck():
    """Tarred planks on a dark bed, of mismatched lengths, about 6 x 6 m, with its sides down past
    the water line."""
    piece = Piece("plankDeck", ground=None)
    size = 6.0
    pitch = 0.305
    columns = int(size / pitch)
    start = -pitch * (columns - 1) / 2
    piece.add(box(size - 0.04, 0.1, size - 0.04, chamfer=0), 0x1C1916, at=(0, -0.1, 0))
    for column in range(columns):
        x = start + column * pitch
        z = -size / 2
        while z < size / 2 - 0.3:
            length = min(size / 2 - z, piece.random.uniform(1.4, 3.6))
            if size / 2 - z - length < 0.6:
                length = size / 2 - z
            roll = piece.random.random()
            color = TAR if roll < 0.7 else 0x5E4E3E if roll < 0.88 else 0x2E2A27 if roll < 0.96 else 0x4E5E64
            height = piece.jitter(0.012)
            piece.add(
                box(0.28, 0.06, length - 0.025, chamfer=0.012),
                color,
                at=(x, -0.03 + height, z + length / 2),
                turn=(piece.jitter(0.006), 0, piece.jitter(0.015)),
                vary=0.1,
            )
            for end in (z + 0.07, z + length - 0.07):
                if piece.random.random() < 0.45:
                    add_bolts(piece, [(x - 0.08, 0.002 + height, end), (x + 0.08, 0.002 + height, end)])
            z += length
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


def build_pontoon():
    """A rusty steel box with welded plates on top, lower than the planks."""
    piece = Piece("pontoon", ground=None)
    top = -0.25
    piece.add(box(6, 0.75, 6, chamfer=0.03), 0x5C4038, at=(0, top - 0.375, 0))
    for i, x in enumerate((-2, 0, 2)):
        for j, z in enumerate((-1.5, 1.5)):
            color = (0x6A5048, 0x5E5450, 0x584540, 0x6E5A4A)[(i * 2 + j) % 4]
            piece.add(box(1.96, 0.025, 2.96, chamfer=0.01), color, at=(x, top + 0.012, z), vary=0.08)
            add_bolts(
                piece,
                [(x + dx, top + 0.03, z + dz) for dx in (-0.9, 0.9) for dz in (-1.35, 0, 1.35)],
                color=0x3E2C26,
                size=0.04,
            )
    # Rust where the paint has gone, in patches on the plates.
    for _ in range(9):
        x, z = piece.random.uniform(-2.7, 2.7), piece.random.uniform(-2.7, 2.7)
        width, length = piece.random.uniform(0.2, 0.7), piece.random.uniform(0.2, 0.9)
        piece.add(box(width, 0.008, length, chamfer=0), RUST, at=(x, top + 0.026, z), turn=(piece.jitter(0.5), 0, 0), vary=0.15)
    # A rub rail all round, and rust running down the sides.
    for x, z, width, length in ((0, 3.04, 6.1, 0.1), (0, -3.04, 6.1, 0.1), (3.04, 0, 0.1, 6.1), (-3.04, 0, 0.1, 6.1)):
        piece.add(box(width, 0.1, length), 0x40302A, at=(x, top - 0.1, z))
    for _ in range(14):
        along = piece.random.uniform(-2.8, 2.8)
        tall = piece.random.uniform(0.2, 0.55)
        if piece.random.random() < 0.5:
            piece.add(box(0.12, tall, 0.012, chamfer=0), RUST, at=(along, top - 0.16 - tall / 2, 3.01), vary=0.15)
        else:
            piece.add(box(0.012, tall, 0.12, chamfer=0), RUST, at=(3.01, top - 0.16 - tall / 2, along), vary=0.15)
    # A hatch with its handle, and a cleat.
    piece.add(box(0.9, 0.07, 0.9), 0x6E4A3A, at=(1.6, top + 0.035, 1.8))
    piece.add(line([(1.45, top + 0.07, 1.8), (1.45, top + 0.13, 1.8), (1.75, top + 0.13, 1.8), (1.75, top + 0.07, 1.8)], 0.015), IRON, vary=0)
    piece.add(box(0.5, 0.06, 0.12), IRON, at=(-2.4, top + 0.12, 2.6))
    piece.add(box(0.1, 0.1, 0.1), IRON, at=(-2.4, top + 0.05, 2.6))
    return piece


def build_gangplank():
    """A board across a gap of a metre and a half, from a deck at 0 down to one at -0.25, with rope
    rails. Runs east to west."""
    piece = Piece("gangplank", ground=-0.6)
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
    piece.add(line([(0.52, 2.95, 0), (0.52, 2.78, 0)], 0.012), IRON)
    piece.add(cylinder(0.2, 0.05, 0.14, 6), 0x2C2C30, at=(0.52, 2.72, 0))
    piece.add(box(0.22, 0.3, 0.22, chamfer=0), 0xFFC070, at=(0.52, 2.5, 0), glow=2.2)
    for dx in (-0.11, 0.11):
        for dz in (-0.11, 0.11):
            piece.add(box(0.025, 0.32, 0.025, chamfer=0), 0x2C2C30, at=(0.52 + dx, 2.5, dz))
    piece.add(box(0.26, 0.04, 0.26), 0x2C2C30, at=(0.52, 2.33, 0))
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
    piece.add(line(wire, 0.012), 0x1E1E20)
    colors = [0xFFD28A, 0xFFC070, 0xFFB060, 0xFFD28A, 0xFF9A60, 0xFFC070, 0xFFD28A, 0xFFB060, 0xFFC070]
    for i, color in enumerate(colors):
        at = wire[i + 1]
        dead = i == 5
        piece.add(line([at, at - Vector((0, 0.08, 0))], 0.008), 0x1E1E20)
        piece.add(ball(0.065), 0x5A5A58 if dead else color, at=at - Vector((0, 0.14, 0)), glow=0 if dead else 3.0)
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


def add_cloth(piece, x, line_y, width, length, color, wings=0.0):
    piece.add(box(width, length, 0.02, chamfer=0.005), color, at=(x, line_y - length / 2, 0), turn=(0, piece.jitter(0.12), piece.jitter(0.05)), vary=0.08)
    if wings:
        for side in (-1, 1):
            piece.add(box(wings, 0.18, 0.02, chamfer=0.005), color, at=(x + side * (width / 2 + wings / 2 - 0.02), line_y - 0.12, 0), turn=(0, 0, side * -0.5))
    for peg in (x - width / 2 + 0.04, x + width / 2 - 0.04):
        piece.add(box(0.02, 0.07, 0.03, chamfer=0), 0xB0A07A, at=(peg, line_y - 0.01, 0))


def build_washing_line():
    """Two posts 5 m apart along x, with clothes on the line."""
    piece = Piece("washingLine")
    for x in (-2.4, 2.4):
        piece.add(box(0.3, 0.05, 0.3), IRON, at=(x, 0.025, 0))
        piece.add(cylinder(0.045, 0.04, 2.2, 6), 0x5A5A5C, at=(x, 1.1, 0))
        piece.add(box(0.06, 0.05, 0.5), 0x5A5A5C, at=(x, 2.15, 0))
    wire = sag((-2.4, 2.12, 0), (2.4, 2.12, 0), 0.22, steps=10)
    piece.add(line(wire, 0.01), 0xB0A890)

    def height(x):
        return 2.12 - 0.22 * 4 * ((x + 2.4) / 4.8) * (1 - (x + 2.4) / 4.8)

    for x, width, length, color, wings in (
        (-1.7, 0.5, 0.6, 0x8A6A70, 0.22),
        (-0.95, 0.55, 0.75, 0xB0A890, 0),
        (-0.3, 0.22, 0.3, 0x5A6A4A, 0),
        (0.3, 0.5, 0.55, 0x6A7A8A, 0.2),
        (1.05, 0.42, 0.85, 0x5A5048, 0),
        (1.65, 0.2, 0.28, 0x8A6A70, 0),
    ):
        add_cloth(piece, x, height(x), width, length, color, wings)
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

if __name__ == "__main__":
    folder = os.path.abspath(sys.argv[sys.argv.index("--") + 1])
    os.makedirs(folder, exist_ok=True)
    for build in PIECES:
        export(build(), folder)
