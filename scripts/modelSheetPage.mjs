// Runs in the browser for scripts/modelSheet.mjs: loads one model file at a time, gives its
// triangles to the script for scripts/meshReport.ts, and draws it. For the sheet, lit like the
// town, as it was delivered and the way the game shades its props. For an inspection, from all
// sides without the ground, our way under a light from the camera, and as a wireframe with what
// the mesh report found marked on it. three.js comes from node_modules through the script's
// server, and the page's import map names it 'three'.
//
// Our way, every face is flat, and the texture keeps only a few colours, picked from what the
// faces show. Averaging each face to one colour, as the game's props are coloured, was tried and
// smeared generated models: their faces don't follow the edges between colours, such as an
// awning's stripes.
//
// The game's renderer uses WebGPU and node materials. This uses WebGL and the standard material,
// which shade the same way, and leaves out what changes little here: the glow and darker corners
// of src/client/render/three/postProcessing.ts. The light map of the town's lanterns is one weak
// light instead.
import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Pixels on each side of a picture. */
export const TILE = 400;
/** As in threeRenderer.ts: where the camera is, from what it looks at, and how wide it sees. */
const CAMERA_OFFSET = new THREE.Vector3(0, 20, 13);
const FOV = 40;
/** Models are made this many units across, about the size of a crate or a small stall. */
const SIZE = 2;
/** Where the model stands: where the town's first stall was, lit from the side. */
const SPOT = new THREE.Vector3(11.5, 0, -1.5);
/** How many colours a texture keeps, like the few coloured parts that models of the game are. */
const PALETTE = 8;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(TILE, TILE);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1;

const scene = new THREE.Scene();
// The town's lights, as places.ts sets them outside the rift.
scene.add(new THREE.AmbientLight(0x90a0ff, 0.55));
const main = new THREE.PointLight(0xffc48c, 420, 46);
main.position.set(1, 9, 1);
main.castShadow = true;
main.shadow.mapSize.set(2048, 2048);
main.shadow.bias = -0.0005;
scene.add(main);
// A lantern at (9, 1.2) next to that stall, which lit it through the light map at about this
// strength: an eighth of its colour, mostly on the side that faces it. And the player, who carries
// a light, standing where photographs of the stall show them: a step to the camera's side of it.
// The game shares a few lights among actors, so whatever is near the player looks like this.
const near = new THREE.Group();
near.position.copy(SPOT);
const lantern = new THREE.DirectionalLight(0xffb860, 0.4);
lantern.position.set(9 - SPOT.x, 1.8, 1.2 - SPOT.z);
near.add(lantern, lantern.target);
// Briar's, the class that photographs use, at the height threeRenderer.ts gives actors' lights.
const player = new THREE.PointLight(0xd8ffa0, 12, 9);
player.position.set(-1, 3.2, 2);
near.add(player);
scene.add(near);
// Green, as the town's grass was and its sea is now, so that new sheets compare with old ones.
const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x34633f, roughness: 1 }),
);
ground.position.copy(SPOT);
ground.receiveShadow = true;
scene.add(ground);

const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
const loader = new GLTFLoader();

/** sRGB values from 0 to 255 in linear light, to average colours as light adds up. */
const toLinear = Array.from({ length: 256 }, (_, value) =>
    value / 255 < 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4,
);
const toSrgb = (value) =>
    value < 0.0031308 ? value * 12.92 : 1.055 * Math.max(value, 0) ** (1 / 2.4) - 0.055;

/** The pixels of a texture, read once. */
function readPixels(image) {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, image.width, image.height);
}

/** Where on a face its colour is read: the middle, and towards each corner and edge, but inside. */
const SAMPLES = [
    [1 / 3, 1 / 3, 1 / 3],
    ...[
        [4, 1, 1],
        [1, 4, 1],
        [1, 1, 4],
        [2.5, 2.5, 1],
        [1, 2.5, 2.5],
        [2.5, 1, 2.5],
    ].map((weights) => weights.map((weight) => weight / 6)),
];

/** Colours read from each face, in linear light, each weighing a share of the face's area. */
function sampleFaces(geometry, pixels) {
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    const faces = position.count / 3;
    const colors = new Float32Array(faces * SAMPLES.length * 3);
    const weights = new Float32Array(faces * SAMPLES.length);
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const { width, height, data } = pixels;
    const wrap = (value) => value - Math.floor(value);
    for (let face = 0; face < faces; face++) {
        const first = face * 3;
        a.fromBufferAttribute(position, first);
        b.fromBufferAttribute(position, first + 1);
        c.fromBufferAttribute(position, first + 2);
        const share = new THREE.Triangle(a, b, c).getArea() / SAMPLES.length;
        for (const [sample, corners] of SAMPLES.entries()) {
            let u = 0;
            let v = 0;
            for (let corner = 0; corner < 3; corner++) {
                u += uv.getX(first + corner) * corners[corner];
                v += uv.getY(first + corner) * corners[corner];
            }
            // glTF textures aren't flipped, so v counts down from the top row.
            const x = Math.min(width - 1, Math.floor(wrap(u) * width));
            const y = Math.min(height - 1, Math.floor(wrap(v) * height));
            const at = (y * width + x) * 4;
            const index = face * SAMPLES.length + sample;
            weights[index] = share;
            for (let channel = 0; channel < 3; channel++)
                colors[index * 3 + channel] = toLinear[data[at + channel]];
        }
    }
    return { colors, weights };
}

/**
 * A few sRGB colours that stand for all the given ones, found by k-means weighted by area, in sRGB
 * so that differences count as the eye sees them. Starts from the heaviest colour and then those
 * least like any colour so far, so the same model always gets the same palette.
 */
function findPalette({ colors, weights }, size) {
    const count = weights.length;
    const seen = new Float32Array(count * 3);
    for (let i = 0; i < seen.length; i++) seen[i] = toSrgb(colors[i]);
    const distance = (i, color) =>
        (seen[i * 3] - color[0]) ** 2 +
        (seen[i * 3 + 1] - color[1]) ** 2 +
        (seen[i * 3 + 2] - color[2]) ** 2;
    const colorOf = (i) => [seen[i * 3], seen[i * 3 + 1], seen[i * 3 + 2]];
    let heaviest = 0;
    for (let i = 1; i < count; i++) if (weights[i] > weights[heaviest]) heaviest = i;
    const palette = [colorOf(heaviest)];
    const closest = new Float32Array(count).fill(Infinity);
    while (palette.length < Math.min(size, count)) {
        let far = 0;
        for (let i = 0; i < count; i++) {
            closest[i] = Math.min(closest[i], distance(i, palette.at(-1)));
            if (closest[i] * weights[i] > closest[far] * weights[far]) far = i;
        }
        palette.push(colorOf(far));
    }
    const owner = new Uint8Array(count);
    for (let round = 0; round < 12; round++) {
        for (let i = 0; i < count; i++) owner[i] = findClosest(palette, colorOf(i));
        const sums = palette.map(() => [0, 0, 0, 0]);
        for (let i = 0; i < count; i++) {
            const sum = sums[owner[i]];
            for (let channel = 0; channel < 3; channel++)
                sum[channel] += seen[i * 3 + channel] * weights[i];
            sum[3] += weights[i];
        }
        for (const [i, sum] of sums.entries())
            if (sum[3] > 0) palette[i] = sum.slice(0, 3).map((value) => value / sum[3]);
    }
    return palette;
}

/** Which colour of the palette is most like this one. */
function findClosest(palette, [r, g, b]) {
    let best = 0;
    let bestDistance = Infinity;
    for (const [i, [pr, pg, pb]] of palette.entries()) {
        const distance = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
        if (distance < bestDistance) [best, bestDistance] = [i, distance];
    }
    return best;
}

/** The texture with every pixel in the closest colour of the palette. */
function posterize(pixels, palette) {
    const { width, height, data } = pixels;
    const out = new ImageData(width, height);
    const bytes = palette.map((color) => color.map((value) => Math.round(value * 255)));
    const known = new Map();
    for (let at = 0; at < data.length; at += 4) {
        const key = (data[at] << 16) | (data[at + 1] << 8) | data[at + 2];
        let index = known.get(key);
        if (index === undefined) {
            index = findClosest(palette, [data[at] / 255, data[at + 1] / 255, data[at + 2] / 255]);
            known.set(key, index);
        }
        out.data.set(bytes[index], at);
        out.data[at + 3] = 255;
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').putImageData(out, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false;
    return texture;
}

/** The model the way props are drawn: flat faces, as mergeParts makes them, in a few colours. */
function shadeOurWay(mesh) {
    const shape = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    shape.applyMatrix4(mesh.matrixWorld);
    const image = mesh.material.map?.image;
    shape.deleteAttribute('normal');
    // Without shared corners, every face is flat.
    shape.computeVertexNormals();
    // As createPartsMaterial in modelParts.ts.
    const material = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    if (image && shape.getAttribute('uv')) {
        const pixels = readPixels(image);
        material.map = posterize(pixels, findPalette(sampleFaces(shape, pixels), PALETTE));
    } else if (shape.getAttribute('color')) {
        // Coloured per face already, as models that `npm run models:fix` repaired are.
        material.vertexColors = true;
    } else {
        material.color.copy(mesh.material.color ?? new THREE.Color(0xffffff));
    }
    return new THREE.Mesh(shape, material);
}

/** Scales a model to SIZE across, and stands it on the ground at SPOT. */
function standOnSpot(object) {
    const box = new THREE.Box3().setFromObject(object);
    const size = box.getSize(new THREE.Vector3());
    const scale = SIZE / Math.max(size.x, size.y, size.z);
    const center = box.getCenter(new THREE.Vector3());
    const holder = new THREE.Group();
    object.position.set(-center.x, -box.min.y, -center.z);
    const scaled = new THREE.Group();
    scaled.scale.setScalar(scale);
    scaled.add(object);
    holder.add(scaled);
    holder.position.copy(SPOT);
    return holder;
}

/** A picture from the game's camera angle, near enough to fill the tile. */
function photograph(holder, turn) {
    holder.rotation.y = turn;
    holder.updateMatrixWorld(true);
    const sphere = new THREE.Box3().setFromObject(holder).getBoundingSphere(new THREE.Sphere());
    const distance = (sphere.radius * 1.08) / Math.sin(THREE.MathUtils.degToRad(FOV / 2));
    camera.position.copy(CAMERA_OFFSET).setLength(distance).add(sphere.center);
    camera.lookAt(sphere.center);
    scene.add(holder);
    renderer.render(scene, camera);
    scene.remove(holder);
    return renderer.domElement.toDataURL('image/png');
}

/** The model that loadModel loaded last, for the drawing functions. */
let loaded;

/** Frees what the last loaded model and its drawings hold. */
function disposeLoaded() {
    if (!loaded) return;
    for (const group of [loaded.model, loaded.ours]) {
        group.traverse((child) => {
            if (!child.isMesh) return;
            child.geometry.dispose();
            child.material.map?.dispose();
            child.material.dispose();
        });
    }
    loaded = undefined;
}

/**
 * Loads the model at this address for drawModel and drawInspection, and gives its triangles: nine
 * numbers to a triangle, its corners where the file puts them, in the order of its meshes.
 */
export async function loadModel(url) {
    disposeLoaded();
    const { scene: model } = await loader.loadAsync(url);
    model.updateMatrixWorld(true);
    const meshes = [];
    model.traverse((child) => child.isMesh && meshes.push(child));
    const parts = [];
    for (const mesh of meshes) {
        const shape = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        shape.applyMatrix4(mesh.matrixWorld);
        parts.push(shape.getAttribute('position').array);
        shape.dispose();
        mesh.castShadow = true;
        mesh.receiveShadow = true;
    }
    const ours = new THREE.Group();
    for (const mesh of meshes) {
        const shaded = shadeOurWay(mesh);
        shaded.castShadow = true;
        shaded.receiveShadow = true;
        ours.add(shaded);
    }
    const positions = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
        positions.set(part, at);
        at += part.length;
    }
    loaded = { model, ours, positions };
    return Array.from(positions);
}

/** Draws the loaded model from the game's angle and turned a quarter, as delivered and our way. */
export function drawModel() {
    renderer.setSize(TILE, TILE);
    const delivered = standOnSpot(loaded.model);
    const ourWay = standOnSpot(loaded.ours);
    const quarter = -Math.PI / 2;
    return {
        delivered: [photograph(delivered, 0), photograph(delivered, quarter)],
        ours: [photograph(ourWay, 0), photograph(ourWay, quarter)],
    };
}

/** Pixels on each side of a picture of an inspection, which has many. */
export const INSPECTION_TILE = 300;
const degrees = THREE.MathUtils.degToRad;
/**
 * Where an inspection looks from: around at eye level, from the front, which faces the game's
 * camera, to the right; diagonally from low down, looking up; and from straight above and below.
 */
const VIEWS = [
    ...[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => ({
        label: `eye level · ${turn}°${turn === 0 ? ', front' : ''}`,
        turn,
        rise: 0,
    })),
    ...[45, 135, 225, 315].map((turn) => ({ label: `low · ${turn}°`, turn, rise: -35 })),
    { label: 'above', turn: 0, rise: 90 },
    { label: 'below', turn: 0, rise: -90 },
];
/** The colours of the wireframe pictures, which the sheet's legend names. */
export const WIRE_COLORS = {
    fill: '#9aa0a6',
    back: '#3d5cc4',
    insideOut: '#2fd4b4',
    loose: '#e8922c',
    wire: '#1d2226',
    hidden: '#f2f4f8',
    open: '#ff3b30',
    nonManifold: '#ff4dff',
};
const BACKGROUND = 0x26302c;

// No ground, so that the model can be seen from below, and a light that comes from the camera, a
// little from above and the left, so that every side is lit when it is looked at. The town's blue
// ambient light stays.
const inspectionScene = new THREE.Scene();
inspectionScene.background = new THREE.Color(BACKGROUND);
inspectionScene.add(new THREE.AmbientLight(0x90a0ff, 0.55));
const inspectionCamera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 200);
const headlight = new THREE.DirectionalLight(0xfff0e0, 2.6);
headlight.position.set(-1, 1.2, 0);
headlight.target.position.set(0, 0, -4);
inspectionCamera.add(headlight, headlight.target);
inspectionScene.add(inspectionCamera);

/** The loaded model's triangles, in one colour, except for these faces in another. */
function createColoredShape(color, faces, faceColor) {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.BufferAttribute(loaded.positions, 3));
    const colors = new Float32Array(loaded.positions.length);
    const [most, marked] = [color, faceColor].map((each) => new THREE.Color(each).toArray());
    for (let corner = 0; corner < colors.length / 3; corner++) colors.set(most, corner * 3);
    for (const face of faces) for (let i = 0; i < 3; i++) colors.set(marked, (face * 3 + i) * 3);
    shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return shape;
}

/**
 * The loaded model's triangles as a wireframe: every edge over a flat grey fill, with the inside of
 * faces in blue, where a face is missing or seen from behind, and in green where meshReport.ts
 * found the face inside out. Edges hidden behind faces show faintly, to find faces inside the
 * model. Loose pieces are filled orange, and show faintly through the faces in front of them, as
 * they are often inside. The edges of holes and the edges of more than two faces are drawn thick.
 */
function createWireframe({ looseFaces, insideOutFaces, openEdges, nonManifoldEdges }) {
    const front = createColoredShape(WIRE_COLORS.fill, looseFaces, WIRE_COLORS.loose);
    const back = createColoredShape(WIRE_COLORS.back, insideOutFaces, WIRE_COLORS.insideOut);
    const offset = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
    const group = new THREE.Group();
    group.add(
        new THREE.Mesh(front, new THREE.MeshBasicMaterial({ vertexColors: true, ...offset })),
        new THREE.Mesh(
            back,
            new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, ...offset }),
        ),
    );
    if (looseFaces.length > 0) {
        const corners = new Float32Array(looseFaces.length * 9);
        for (const [i, face] of looseFaces.entries())
            corners.set(loaded.positions.subarray(face * 9, face * 9 + 9), i * 9);
        const shape = new THREE.BufferGeometry();
        shape.setAttribute('position', new THREE.BufferAttribute(corners, 3));
        const through = new THREE.Mesh(
            shape,
            new THREE.MeshBasicMaterial({
                color: WIRE_COLORS.loose,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.45,
                depthTest: false,
                depthWrite: false,
            }),
        );
        through.renderOrder = 1;
        group.add(through);
    }
    const edges = new THREE.WireframeGeometry(front);
    group.add(
        new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: WIRE_COLORS.wire })),
        new THREE.LineSegments(
            edges,
            new THREE.LineBasicMaterial({
                color: WIRE_COLORS.hidden,
                transparent: true,
                opacity: 0.07,
                depthFunc: THREE.GreaterDepth,
                depthWrite: false,
            }),
        ),
    );
    for (const [segments, color] of [
        [openEdges, WIRE_COLORS.open],
        [nonManifoldEdges, WIRE_COLORS.nonManifold],
    ]) {
        if (segments.length === 0) continue;
        const thick = new LineSegmentsGeometry().setPositions(segments);
        const material = new LineMaterial({ color, linewidth: 3 });
        material.resolution.set(INSPECTION_TILE, INSPECTION_TILE);
        group.add(new LineSegments2(thick, material));
    }
    return group;
}

/** A picture of a model standing at SPOT from a view of VIEWS, near enough to fill the tile. */
function photographView(holder, { turn, rise }) {
    holder.updateMatrixWorld(true);
    const sphere = new THREE.Box3().setFromObject(holder).getBoundingSphere(new THREE.Sphere());
    const distance = (sphere.radius * 1.08) / Math.sin(degrees(FOV / 2));
    const [around, up] = [degrees(turn), degrees(rise)];
    inspectionCamera.position
        .set(Math.sin(around) * Math.cos(up), Math.sin(up), Math.cos(around) * Math.cos(up))
        .multiplyScalar(distance)
        .add(sphere.center);
    // Straight above or below, the front is at the bottom of the picture.
    inspectionCamera.up.set(0, Math.abs(rise) === 90 ? 0 : 1, Math.abs(rise) === 90 ? -1 : 0);
    inspectionCamera.lookAt(sphere.center);
    inspectionScene.add(holder);
    renderer.render(inspectionScene, inspectionCamera);
    inspectionScene.remove(holder);
    return renderer.domElement.toDataURL('image/png');
}

/**
 * Draws the loaded model from every view of VIEWS, our way and as a wireframe with these marks of
 * meshReport.ts.
 */
export function drawInspection(marks) {
    renderer.setSize(INSPECTION_TILE, INSPECTION_TILE);
    const ourWay = standOnSpot(loaded.ours);
    const wireframe = createWireframe(marks);
    const wired = standOnSpot(wireframe);
    const views = VIEWS.map((view) => ({
        label: view.label,
        ours: photographView(ourWay, view),
        wire: photographView(wired, view),
    }));
    wireframe.traverse((child) => {
        child.geometry?.dispose();
        child.material?.dispose();
    });
    return views;
}
