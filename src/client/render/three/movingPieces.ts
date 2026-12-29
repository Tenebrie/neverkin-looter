import * as THREE from 'three/webgpu';

// Many small rigid things in one mesh, each of which moves by itself, such as the feathers of a crest. One mesh for all of
// them is drawn at once, and as its corners are where they are seen, outlines and ghosts of a body follow by themselves.

export interface Piece {
    /** In the space of its place, painted. */
    shape: THREE.BufferGeometry;
    /** Which of the places it moves along with, or which one each of its corners does. */
    place: number | readonly number[];
}

export interface MovingPieces {
    mesh: THREE.Mesh;
    /** Where each place is, as seen from the mesh, turned and moved but never sized. Call `write` after changing them. */
    places: readonly THREE.Matrix4[];
    /** Gives one of the pieces another form, with as many corners. */
    reshape(which: number, piece: Piece): void;
    write(): void;
}

/** `reach` is how far from the middle of the mesh any of them gets, in metres. */
export function createMovingPieces(
    pieces: readonly Piece[],
    count: number,
    reach: number,
    material: THREE.Material,
): MovingPieces {
    const gather = (name: string) =>
        new Float32Array(pieces.flatMap(({ shape }) => Array.from(shape.getAttribute(name).array)));
    const [points, ways] = [gather('position'), gather('normal')];
    const owners = new Uint8Array(
        pieces.flatMap(({ shape, place }) =>
            Array.from({ length: shape.getAttribute('position').count }, (_, index) =>
                typeof place === 'number' ? place : (place[index] ?? 0),
            ),
        ),
    );
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(points.slice(), 3);
    const normal = new THREE.BufferAttribute(ways.slice(), 3);
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    geometry.setAttribute('color', new THREE.BufferAttribute(gather('color'), 3));
    // They move, so they are drawn wherever they could be.
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), reach);
    const places = Array.from({ length: count }, () => new THREE.Matrix4());
    const [at, facing] = [position.array, normal.array];
    return {
        mesh: new THREE.Mesh(geometry, material),
        places,
        reshape(which, { shape, place }) {
            const first = pieces
                .slice(0, which)
                .reduce((sum, one) => sum + one.shape.getAttribute('position').count, 0);
            const count = shape.getAttribute('position').count;
            if (count !== pieces[which]?.shape.getAttribute('position').count)
                throw new Error('A piece keeps its corners');
            points.set(shape.getAttribute('position').array, first * 3);
            ways.set(shape.getAttribute('normal').array, first * 3);
            for (let corner = 0; corner < count; corner++)
                owners[first + corner] = typeof place === 'number' ? place : (place[corner] ?? 0);
        },
        write() {
            // Written out, as this runs for every corner in every frame, and whatever it made would be garbage.
            for (let corner = 0; corner < owners.length; corner++) {
                const place = places[owners[corner]!]!.elements;
                const index = corner * 3;
                const i = index;
                const j = index + 1;
                const k = index + 2;
                const x = points[i]!;
                const y = points[j]!;
                const z = points[k]!;
                at[i] = place[0] * x + place[4] * y + place[8] * z + place[12];
                at[j] = place[1] * x + place[5] * y + place[9] * z + place[13];
                at[k] = place[2] * x + place[6] * y + place[10] * z + place[14];
                const ahead = ways[i]!;
                const up = ways[j]!;
                const aside = ways[k]!;
                facing[i] = place[0] * ahead + place[4] * up + place[8] * aside;
                facing[j] = place[1] * ahead + place[5] * up + place[9] * aside;
                facing[k] = place[2] * ahead + place[6] * up + place[10] * aside;
            }
            position.needsUpdate = true;
            normal.needsUpdate = true;
        },
    };
}
