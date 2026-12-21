"""Repairs generated models in Blender for scripts/modelFix.mjs, which runs it twice, headless:

    blender -b --factory-startup --python-exit-code 1 \
        --python scripts/modelFixWorker.py -- <step> <jobs.json>

with the steps prepare and finish, each for all the models. Between them,
scripts/modelFixPlan.ts decides which faces go and turn, and the colour of each.

prepare: imports the GLB, joins its meshes, makes every face a triangle and welds corners in the
same place, a hundred-thousandth of the model's size apart, as scripts/meshReport.ts does. Saves
that as a .blend file, and writes a JSON file of its corners and faces, of the colours its
texture has at the given points of each face, and of the triangles as delivered.

finish: colours each face, deletes the faces that go and turns those that are inside out.
Simplifies to about the planned triangles with Blender's decimate, which keeps the silhouette by
collapsing edges where that changes the shape least. Meanwhile each colour is a material, which
faces keep whole, and the corners where clearly different colours meet stay in place, so that
those borders stay where they were. Thin pieces that it flattened into faces back to back go.
Then the colours become a colour per face corner, with one plain material, and the model stands
with its bottom at 0 and its middle above the origin, at its size. Exports a GLB without texture
or UVs, and writes a JSON file of what was done and of the final triangles.

Points are with y up, as in glTF, in all JSON. Colours are sRGB from 0 to 1.
"""

import json
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

# Corners closer than this share of the model's diagonal are one, as in scripts/meshReport.ts.
WELD = 1e-5
# How much more it costs to move a corner where colours meet while simplifying: the most that
# Blender's decimate allows, which in effect holds it in place.
BORDER_COST = 1000.0
BORDERS = "colour borders"
# Colours this far apart in sRGB, from 0 to 1 a channel, make a border worth holding. Borders
# between shades of the same wood, closer than this, may move, or simplifying would stop short.
BORDER_CONTRAST = 0.15


def to_srgb(linear):
    linear = np.clip(linear, 0, None)
    return np.where(linear < 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)


def y_up(point):
    """Blender's z up to glTF's y up."""
    return [point[0], point[2], -point[1]]


def load_scene(path):
    """An empty scene with the GLB's meshes in it, and nothing else."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"No meshes in {path}")
    return meshes


def open_model(path):
    """Opens a .blend file that prepare saved, and gives its model."""
    bpy.ops.wm.open_mainfile(filepath=path)
    return next(obj for obj in bpy.context.scene.objects if obj.type == "MESH")


def read_triangles(objects):
    """The triangles of these objects where they stand, nine numbers to a triangle."""
    positions = []
    for obj in objects:
        mesh = obj.data
        mesh.calc_loop_triangles()
        matrix = obj.matrix_world
        for triangle in mesh.loop_triangles:
            for vertex in triangle.vertices:
                positions += y_up(matrix @ mesh.vertices[vertex].co)
    return positions


def join_meshes(meshes):
    """One object of all the meshes, its transform applied, and no other objects."""
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    if len(meshes) > 1:
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    for obj in list(bpy.context.scene.objects):
        if obj != joined:
            bpy.data.objects.remove(obj)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return joined


def read_paint(material):
    """A material's texture as rows of sRGB pixels, from the bottom up, or its colour as one."""
    if material and material.node_tree:
        nodes = material.node_tree.nodes
        bsdf = next((node for node in nodes if node.type == "BSDF_PRINCIPLED"), None)
        image = None
        if bsdf and bsdf.inputs["Base Color"].is_linked:
            source = bsdf.inputs["Base Color"].links[0].from_node
            if source.type == "TEX_IMAGE":
                image = source.image
        if image is None:
            image = next(
                (node.image for node in nodes if node.type == "TEX_IMAGE" and node.image), None
            )
        if image is not None and image.size[0] > 0:
            width, height = image.size
            pixels = np.empty(width * height * image.channels, dtype=np.float32)
            image.pixels.foreach_get(pixels)
            pixels = pixels.reshape(height, width, image.channels)[:, :, :3]
            # Byte images give their values as stored, in sRGB, and float images in linear light.
            return to_srgb(pixels) if image.is_float else pixels
        if bsdf:
            return to_srgb(np.array(bsdf.inputs["Base Color"].default_value[:3])).reshape(1, 1, 3)
    return np.ones((1, 1, 3))


def sample_faces(bm, obj, samples):
    """The colours of each face at the given shares of its corners: faces × samples × 3."""
    paints = [read_paint(slot.material) for slot in obj.material_slots] or [read_paint(None)]
    uv_layer = bm.loops.layers.uv.active
    weights = np.array(samples)
    colors = np.empty((len(bm.faces), len(samples), 3))
    for index, face in enumerate(bm.faces):
        paint = paints[min(face.material_index, len(paints) - 1)]
        height, width, _ = paint.shape
        if uv_layer is None:
            colors[index] = paint[0, 0]
            continue
        at = weights @ np.array([loop[uv_layer].uv[:] for loop in face.loops])
        at -= np.floor(at)
        x = np.minimum(width - 1, (at[:, 0] * width).astype(int))
        y = np.minimum(height - 1, (at[:, 1] * height).astype(int))
        colors[index] = paint[y, x]
    return colors


def list_geometry(bm):
    """The corners and triangles of a mesh, as in the JSON files."""
    bm.verts.index_update()
    bm.faces.index_update()
    return (
        [value for vertex in bm.verts for value in y_up(vertex.co)],
        [loop.vert.index for face in bm.faces for loop in face.loops],
    )


def write_model(path, bm, colors, **more):
    points, faces = list_geometry(bm)
    with open(path, "w") as file:
        samples = colors.reshape(-1).tolist()
        json.dump({"points": points, "faces": faces, "samples": samples, **more}, file)


def measure_diagonal(bm):
    corners = np.array([vertex.co[:] for vertex in bm.verts])
    return float(np.linalg.norm(corners.max(axis=0) - corners.min(axis=0))) or 1.0


def prepare(job, samples):
    meshes = load_scene(job["input"])
    delivered = read_triangles(meshes)
    obj = join_meshes(meshes)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=measure_diagonal(bm) * WELD)
    colors = sample_faces(bm, obj, samples)
    write_model(job["prepared"], bm, colors, delivered=delivered)
    bm.to_mesh(obj.data)
    bm.free()
    bpy.ops.wm.save_as_mainfile(filepath=job["blend"])


def mark_borders(obj, palette):
    """A vertex group of the corners where faces of clearly different colours meet."""
    seen = {}
    for polygon in obj.data.polygons:
        for vertex in polygon.vertices:
            seen.setdefault(vertex, set()).add(polygon.material_index)
    palette = np.array(palette)
    differ = np.linalg.norm(palette[:, None] - palette[None, :], axis=2) >= BORDER_CONTRAST
    group = obj.vertex_groups.new(name=BORDERS)
    for vertex, colors in seen.items():
        if differ[np.ix_(list(colors), list(colors))].any():
            group.add([vertex], 1.0, "REPLACE")


def simplify(obj, triangles, palette):
    """Collapses edges until about this many triangles are left, holding borders between colours."""
    if len(obj.data.polygons) <= triangles:
        return
    mark_borders(obj, palette)
    decimate = obj.modifiers.new("simplify", "DECIMATE")
    decimate.decimate_type = "COLLAPSE"
    decimate.ratio = triangles / len(obj.data.polygons)
    decimate.use_collapse_triangulate = True
    # Decimate collapses corners of the group freely, and those outside it at a cost.
    decimate.vertex_group = BORDERS
    decimate.invert_vertex_group = True
    decimate.vertex_group_factor = BORDER_COST
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=decimate.name)
    obj.vertex_groups.clear()


def delete_flattened(bm):
    """Deletes faces on the same corners as another, back to back: thin pieces that simplifying
    flattened, which the GLB exporter would leave one face of. And corners and edges without
    faces, which would count for where the model stands. Gives how many faces there were."""
    bm.verts.index_update()
    by_corners = {}
    for face in bm.faces:
        by_corners.setdefault(frozenset(vertex.index for vertex in face.verts), []).append(face)
    doubled = [face for faces in by_corners.values() if len(faces) > 1 for face in faces]
    bmesh.ops.delete(bm, geom=doubled, context="FACES")
    loose = [vertex for vertex in bm.verts if not vertex.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bmesh.ops.delete(bm, geom=[edge for edge in bm.edges if not edge.link_faces], context="EDGES")
    return len(doubled)


def paint_corners(obj, palette):
    """Gives each face its material's colour of the palette as a colour per face corner, and one
    plain material."""
    mesh = obj.data
    paint = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    for polygon in mesh.polygons:
        red, green, blue = palette[polygon.material_index]
        for loop in polygon.loop_indices:
            paint.data[loop].color_srgb = (red, green, blue, 1.0)
        polygon.material_index = 0
        polygon.use_smooth = False
    mesh.color_attributes.active_color = paint
    mesh.materials.clear()
    # As createPartsMaterial in src/client/render/three/modelParts.ts.
    material = bpy.data.materials.new("painted")
    material.use_nodes = True
    # One-sided, as the game draws its props.
    material.use_backface_culling = True
    bsdf = material.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (1, 1, 1, 1)
    bsdf.inputs["Metallic"].default_value = 0
    bsdf.inputs["Roughness"].default_value = 0.85
    mesh.materials.append(material)
    while mesh.uv_layers:
        mesh.uv_layers.remove(mesh.uv_layers[0])


def stand(obj):
    """Moves the model so that its bottom is at 0 and its middle above the origin."""
    corners = np.array([vertex.co[:] for vertex in obj.data.vertices])
    low, high = corners.min(axis=0), corners.max(axis=0)
    shift = Vector((-(low[0] + high[0]) / 2, -(low[1] + high[1]) / 2, -low[2]))
    for vertex in obj.data.vertices:
        vertex.co += shift


def finish(job):
    with open(job["plan"]) as file:
        plan = json.load(file)
    obj = open_model(job["blend"])
    mesh = obj.data
    mesh.materials.clear()
    for index in range(len(plan["palette"])):
        mesh.materials.append(bpy.data.materials.new(f"colour {index}"))
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    for face in bm.faces:
        face.material_index = plan["colors"][face.index]
    for index in plan["turned"]:
        bm.faces[index].tag = True
    bmesh.ops.delete(bm, geom=[bm.faces[index] for index in plan["removed"]], context="FACES")
    bmesh.ops.reverse_faces(bm, faces=[face for face in bm.faces if face.tag])
    kept = len(bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    simplify(obj, plan["triangles"], plan["palette"])
    bm = bmesh.new()
    bm.from_mesh(mesh)
    flattened = delete_flattened(bm)
    bm.to_mesh(mesh)
    bm.free()
    paint_corners(obj, plan["palette"])
    stand(obj)
    for image in list(bpy.data.images):
        bpy.data.images.remove(image)
    bpy.ops.export_scene.gltf(
        filepath=job["output"],
        export_format="GLB",
        export_texcoords=False,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="NONE",
        export_vertex_color="ACTIVE",
        export_yup=True,
    )
    with open(job["result"], "w") as file:
        json.dump({"kept": kept, "flattened": flattened, "triangles": read_triangles([obj])}, file)


def main():
    step, jobs_file = sys.argv[sys.argv.index("--") + 1 :]
    with open(jobs_file) as file:
        jobs = json.load(file)
    for job in jobs["jobs"]:
        if step == "prepare":
            prepare(job, jobs["samples"])
        else:
            finish(job)


if __name__ == "__main__":
    main()
