import { readFileSync } from 'node:fs';
import type { PaintedMesh } from './surfaceFights.ts';

// Reads the triangles and colours of our own kits, which are plain GLB files: one buffer, indices, and
// colours at the corners. Not for models with textures.

interface Gltf {
    nodes: { mesh?: number; translation?: number[] }[];
    meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
    accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number }[];
    bufferViews: { byteOffset?: number; byteStride?: number }[];
}

/** By the number that glTF gives each type: how wide it is, and how to read it as a number. */
const TYPES: Readonly<Record<number, [number, (data: DataView, at: number) => number]>> = {
    5121: [1, (data, at) => data.getUint8(at) / 255],
    5123: [2, (data, at) => data.getUint16(at, true)],
    5125: [4, (data, at) => data.getUint32(at, true)],
    5126: [4, (data, at) => data.getFloat32(at, true)],
};

/** Opens a kit's piece, to read the numbers of its accessors. */
function openPiece(path: string) {
    const file = readFileSync(path);
    const headerLength = file.readUInt32LE(12);
    const gltf = JSON.parse(file.toString('utf8', 20, 20 + headerLength)) as Gltf;
    const start = 20 + headerLength + 8;
    const data = new DataView(file.buffer, file.byteOffset + start, file.length - start);
    const createReader = (index: number, parts: number) => {
        const { bufferView = 0, byteOffset = 0, componentType = 0 } = gltf.accessors[index] ?? {};
        const { byteOffset: from = 0, byteStride } = gltf.bufferViews[bufferView] ?? {};
        const [width, read] = TYPES[componentType] ?? [];
        if (!width || !read) throw new Error(`${path} has numbers of an unknown type`);
        const step = byteStride ?? width * parts;
        return {
            scale: componentType === 5123 ? 65535 : 1,
            read: (item: number, part: number) =>
                read(data, from + byteOffset + item * step + part * width),
        };
    };
    return { gltf, createReader };
}

/** The triangles of a kit's piece where they stand, and the colour of each. */
export function readPaintedMesh(path: string): PaintedMesh {
    const { gltf, createReader } = openPiece(path);
    const [positions, colors]: [number[], number[]] = [[], []];
    for (const { mesh, translation = [0, 0, 0] } of gltf.nodes) {
        for (const { attributes, indices } of gltf.meshes[mesh ?? -1]?.primitives ?? []) {
            const place = createReader(attributes.POSITION ?? -1, 3);
            const color = createReader(attributes.COLOR_0 ?? -1, 4);
            const order = createReader(indices, 1);
            for (let at = 0; at < (gltf.accessors[indices]?.count ?? 0); at++) {
                const corner = order.read(at, 0);
                for (let axis = 0; axis < 3; axis++) {
                    positions.push(place.read(corner, axis) + (translation[axis] ?? 0));
                    if (at % 3 === 0) colors.push(color.read(corner, axis) / color.scale);
                }
            }
        }
    }
    return { positions, colors };
}

/** What the corners of a kit's piece say in one of its attributes, triangle after triangle. Nothing if it has none of that name. */
export function readCorners(path: string, attribute: string, parts: number): number[][] {
    const { gltf, createReader } = openPiece(path);
    return gltf.meshes.flatMap(({ primitives }) =>
        primitives.flatMap(({ attributes, indices }) => {
            const from = attributes[attribute];
            if (from === undefined) return [];
            const [values, order] = [createReader(from, parts), createReader(indices, 1)];
            return Array.from({ length: gltf.accessors[indices]?.count ?? 0 }, (_, at) =>
                Array.from({ length: parts }, (_part, part) =>
                    values.read(order.read(at, 0), part),
                ),
            );
        }),
    );
}
