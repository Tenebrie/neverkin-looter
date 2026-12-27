import * as THREE from 'three/webgpu';
import type { PieceShape } from './fallingApart.ts';

// Takes a model apart into the pieces it breaks into: wherever its surfaces don't touch, and across long ones.

/** Corners closer than this are the same, in metres. */
const SAME = 1e-3;
/** A piece longer than this breaks in two, in metres, and so do those halves. */
const LONGEST = 0.26;
/** Fewer faces than this are too small a piece. */
const FEWEST = 5;
/** How much darker it is on the inside. */
const INSIDE = 0.42;

/** The faces of a piece, by their number. */
type Faces = readonly number[];

/** Faces that hang together, as they share corners. */
export function findLoosePieces(positions: THREE.BufferAttribute): Faces[] {
    const count = positions.count / 3;
    const leaders = Array.from({ length: count }, (_, face) => face);
    const find = (face: number): number => {
        let at = face;
        while (leaders[at] !== at) at = leaders[at] = leaders[leaders[at]!]!;
        return at;
    };
    const seen = new Map<string, number>();
    for (let corner = 0; corner < positions.count; corner++) {
        const key = [positions.getX(corner), positions.getY(corner), positions.getZ(corner)]
            .map((value) => Math.round(value / SAME))
            .join();
        const face = Math.floor(corner / 3);
        const other = seen.get(key);
        if (other === undefined) seen.set(key, face);
        else leaders[find(face)] = find(other);
    }
    const pieces = new Map<number, number[]>();
    for (let face = 0; face < count; face++) {
        const leader = find(face);
        pieces.set(leader, [...(pieces.get(leader) ?? []), face]);
    }
    return [...pieces.values()];
}

const measure = (positions: THREE.BufferAttribute, faces: Faces): THREE.Box3 => {
    const box = new THREE.Box3();
    const corner = new THREE.Vector3();
    for (const face of faces)
        for (let i = 0; i < 3; i++)
            box.expandByPoint(corner.fromBufferAttribute(positions, face * 3 + i));
    return box;
};

/** Breaks a long piece across its middle, along the edges of its faces, so that the break is jagged. */
function breakLong(positions: THREE.BufferAttribute, faces: Faces): Faces[] {
    const box = measure(positions, faces);
    const size = box.getSize(new THREE.Vector3());
    const longest = Math.max(size.x, size.y, size.z);
    if (longest <= LONGEST || faces.length < FEWEST * 2) return [faces];
    const way = size.x === longest ? 'x' : size.y === longest ? 'y' : 'z';
    const middle = box.getCenter(new THREE.Vector3())[way];
    const corner = new THREE.Vector3();
    const isBeyond = (face: number) => {
        let sum = 0;
        for (let i = 0; i < 3; i++) sum += corner.fromBufferAttribute(positions, face * 3 + i)[way];
        return sum / 3 > middle;
    };
    const halves = [faces.filter(isBeyond), faces.filter((face) => !isBeyond(face))];
    if (halves.some(({ length }) => length < FEWEST)) return [faces];
    return halves.flatMap((half) => breakLong(positions, half));
}

export interface BrokenShape {
    /** All of it, with an inside, each piece around its own middle. */
    shape: THREE.BufferGeometry;
    pieces: readonly (PieceShape & {
        /** Which corners of the shape are its own. */
        from: number;
        count: number;
    })[];
}

/** Whole and in the world as `mergeParts` returns it, which stays as it is. */
export function breakShape(whole: THREE.BufferGeometry): BrokenShape {
    const positions = whole.getAttribute('position') as THREE.BufferAttribute;
    const pieces = findLoosePieces(positions).flatMap((faces) => breakLong(positions, faces));
    // Each face twice, the second time the other way round.
    const corners = pieces.flatMap((faces) => [
        ...faces.flatMap((face) => [face * 3, face * 3 + 1, face * 3 + 2]),
        ...faces.flatMap((face) => [face * 3 + 2, face * 3 + 1, face * 3]),
    ]);
    const source = whole.clone();
    source.setIndex(corners);
    const shape = source.toNonIndexed();
    source.dispose();
    const [position, normal, color, glow] = ['position', 'normal', 'color', 'glow'].map(
        (name) => shape.getAttribute(name) as THREE.BufferAttribute | undefined,
    );
    if (!position || !normal || !color) throw new Error('Only merged parts can break');
    let from = 0;
    const measured = pieces.map((faces) => {
        const box = measure(positions, faces);
        const middle = box.getCenter(new THREE.Vector3());
        const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
        const [start, count] = [from, faces.length * 6];
        from += count;
        for (let corner = start; corner < start + count; corner++) {
            position.setXYZ(
                corner,
                position.getX(corner) - middle.x,
                position.getY(corner) - middle.y,
                position.getZ(corner) - middle.z,
            );
            if (corner < start + count / 2) continue;
            normal.setXYZ(corner, -normal.getX(corner), -normal.getY(corner), -normal.getZ(corner));
            color.setXYZ(
                corner,
                color.getX(corner) * INSIDE,
                color.getY(corner) * INSIDE,
                color.getZ(corner) * INSIDE,
            );
            glow?.setX(corner, 0);
        }
        return { from: start, count, middle, half };
    });
    return { shape, pieces: measured };
}
