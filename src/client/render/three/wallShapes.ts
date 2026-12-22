import * as THREE from 'three/webgpu';
import type { ModelFile, ModelFiles } from './modelFiles.ts';
import { mergeParts } from './modelParts.ts';
import type { PlacedWall } from './wallPieces.ts';

/** How high walls are, and how far pieces of them reach back from their front. */
export const WALL = { height: 2.3, depth: 0.5 };

/** How far in front of a wall the light is read that falls on it, because there is none inside. */
const IN_FRONT = 0.7;

/** Merged walls are drawn by areas this wide, so that those out of view aren't drawn at all. */
const AREA = 16;

/** Copied from a piece as they are, however it is turned. */
const PLAIN = { color: 3, glow: 1, sway: 3, surface: 2 };

/** What a wall is painted like while its model is missing. */
const PLAIN_COLOR = 0x5c6670;

/** A piece turned by quarters, as arrays that only need to be moved to where it stands. */
interface TurnedPiece {
    count: number;
    position: Float32Array;
    normal: Float32Array;
    /** What its bits hang from, see `Part.painted`. */
    pivot: Float32Array;
    plain: Record<keyof typeof PLAIN, Float32Array>;
}

const toFloats = (shape: THREE.BufferGeometry, name: string) =>
    new Float32Array(shape.getAttribute(name).array);

/** Tops are darker than the walls below them, on their way into the dark behind. */
const TOP = { from: WALL.height - 0.1, brightness: 0.45 };

function turnPiece({ shape }: Pick<ModelFile, 'shape'>, quarters: number): TurnedPiece {
    // Merging one part paints it, if it isn't, and works out its faces.
    const isPainted = shape.hasAttribute('color');
    const place = new THREE.Matrix4().makeRotationY((quarters * Math.PI) / 2);
    const turned = mergeParts([{ part: { shape, color: PLAIN_COLOR, painted: isPainted }, place }]);
    const piece = {
        count: turned.getAttribute('position').count,
        position: toFloats(turned, 'position'),
        normal: toFloats(turned, 'normal'),
        pivot: toFloats(turned, 'pivot'),
        plain: {
            color: toFloats(turned, 'color'),
            glow: toFloats(turned, 'glow'),
            sway: toFloats(turned, 'sway'),
            surface: toFloats(turned, 'surface'),
        },
    };
    turned.dispose();
    for (let i = 0; i < piece.count; i++) {
        const isTop = (piece.position[i * 3 + 1] ?? 0) > TOP.from;
        if (!isTop || (piece.normal[i * 3 + 1] ?? 0) < 0.7) continue;
        for (let c = i * 3; c < i * 3 + 3; c++)
            piece.plain.color[c] = (piece.plain.color[c] ?? 0) * TOP.brightness;
    }
    return piece;
}

/** Sorts what was placed into the areas that are drawn together. */
export function groupByArea(walls: readonly PlacedWall[]): PlacedWall[][] {
    const areas = new Map<string, PlacedWall[]>();
    for (const wall of walls) {
        const key = `${Math.floor(wall.x / AREA)},${Math.floor(wall.z / AREA)}`;
        const area = areas.get(key) ?? [];
        areas.set(key, area);
        area.push(wall);
    }
    return [...areas.values()];
}

/**
 * Merges walls into one shape. Turning a piece is done once per side it faces, so that merging many
 * only copies numbers.
 */
export function createWallMerger(files: ModelFiles, cell: number) {
    const turned = new Map<string, TurnedPiece>();
    const getTurned = ({ piece: { file, cells = 1 }, quarters }: PlacedWall): TurnedPiece => {
        const key = `${file} ${cells} ${quarters}`;
        let piece = turned.get(key);
        if (!piece) {
            const { height, depth } = WALL;
            const shape =
                files.get(file)?.shape ??
                new THREE.BoxGeometry(cells * cell, height, depth).translate(
                    0,
                    height / 2,
                    -depth / 2,
                );
            piece = turnPiece({ shape }, quarters);
            turned.set(key, piece);
        }
        return piece;
    };

    return (walls: readonly PlacedWall[]): THREE.BufferGeometry => {
        const pieces = walls.map((wall) => ({ wall, piece: getTurned(wall) }));
        const total = pieces.reduce((sum, { piece }) => sum + piece.count, 0);
        const position = new Float32Array(total * 3);
        const normal = new Float32Array(total * 3);
        const pivot = new Float32Array(total * 3);
        /** Where its light is read. Straight in front of each corner of a face, on the floor. */
        const before = new Float32Array(total * 2);
        const plain = {
            color: new Float32Array(total * PLAIN.color),
            glow: new Float32Array(total * PLAIN.glow),
            sway: new Float32Array(total * PLAIN.sway),
            surface: new Float32Array(total * PLAIN.surface),
        };
        let first = 0;
        for (const { wall, piece } of pieces) {
            const { x, z, quarters } = wall;
            const isAlongX = quarters % 2 === 0;
            const out = quarters < 2 ? IN_FRONT : -IN_FRONT;
            normal.set(piece.normal, first * 3);
            for (const name of ['color', 'glow', 'sway', 'surface'] as const)
                plain[name].set(piece.plain[name], first * PLAIN[name]);
            for (let i = 0; i < piece.count; i++) {
                const from = i * 3;
                const to = (first + i) * 3;
                const [ownX = 0, ownY = 0, ownZ = 0] = [
                    piece.position[from],
                    piece.position[from + 1],
                    piece.position[from + 2],
                ];
                position[to] = ownX + x;
                position[to + 1] = ownY;
                position[to + 2] = ownZ + z;
                pivot[to] = (piece.pivot[from] ?? 0) + x;
                pivot[to + 1] = piece.pivot[from + 1] ?? 0;
                pivot[to + 2] = (piece.pivot[from + 2] ?? 0) + z;
                before[(first + i) * 2] = isAlongX ? ownX + x : x + out;
                before[(first + i) * 2 + 1] = isAlongX ? z + out : ownZ + z;
            }
            first += piece.count;
        }
        const shape = new THREE.BufferGeometry();
        const add = (name: string, values: Float32Array, size: number) =>
            shape.setAttribute(name, new THREE.BufferAttribute(values, size));
        add('position', position, 3);
        add('normal', normal, 3);
        add('pivot', pivot, 3);
        add('before', before, 2);
        for (const name of ['color', 'glow', 'sway', 'surface'] as const)
            add(name, plain[name], PLAIN[name]);
        shape.computeBoundingSphere();
        return shape;
    };
}
