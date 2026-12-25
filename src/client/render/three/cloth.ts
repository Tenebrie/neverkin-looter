import * as THREE from 'three/webgpu';
import { profiler } from '../../profiler/profiler.ts';

/** The longest step it takes at once, so that it stays steady when frames are slow. */
const MAX_STEP = 1 / 90;
/** Moved further than this between two frames, in metres, someone was put somewhere else. */
const TELEPORT = 1.6;
/** How far to each side of a leg, and above and below a point on it, it pushes cloth away. */
const LEG = { width: 0.19, height: 0.13 };
/**
 * How quickly the push of a point on a leg fades above and below it, for a drape: 1 is as quickly as to the
 * sides. Lower is smoother, and pushes from further away.
 */
const ROUND = 1.4;
/** How firmly a leg pushes, by how far from it cloth is, where 1 is out of its reach. */
const letGo = (away: number) => Math.min(1, (1 - away) / 0.35);
/** How much of the wearer's speed cloth keeps up with by itself. The rest makes it trail behind. */
const CARRIED = 0.62;
/** How far cloth slides or lifts from where it lies on something, in metres. Its weight keeps it there. */
const LIFTED = 0.015;
/**
 * How much longer than at rest cloth gets, and how much where a leg pushes a drape out, so that it rises
 * over a knee rather than being cut by it.
 */
const STRETCH = { usual: 1.04, overLeg: 1.5 };

/** One row of a sheet around the body: its height, and how far it is from the middle. */
export interface ClothRow {
    y: number;
    front: number;
    back: number;
    side: number;
}

/** Where a corner of a sheet rests, and which way is out from the body there, level. */
export interface ClothPlace {
    at: THREE.Vector3;
    out: THREE.Vector3;
    /** On top of something, rather than hanging beside it. */
    isLying: boolean;
}

/** A sheet of cloth around a body, such as a skirt or the tails of a coat. */
export interface ClothSpec {
    /** From where to where it goes around, in radians from straight ahead to the right. */
    from: number;
    to: number;
    columns: number;
    /** From the top, which is sewn on, to the hem. */
    rows: readonly ClothRow[];
    /**
     * Where cloth rests instead, `down` metres from the top along it, if something holds it up, such
     * as the back of a deer. Then it never sinks below that. The rows only say how long it is.
     */
    place?: (around: number, down: number) => ClothPlace;
    /** How much lower the hem hangs at `around`, in metres. */
    hem?: (around: number) => number;
    /** How firmly the hem keeps its place, 1 for the usual. Leather is stiffer than cotton. */
    stiffness?: number;
    /** How far a leg keeps it away, in metres. More for what is worn over something else. */
    legRoom?: number;
    /** The colour of a piece, by where it is, seen from outside or from inside. */
    paint: (column: number, row: number, isInside: boolean) => THREE.Color;
}

export interface Cloth {
    mesh: THREE.Mesh;
    /**
     * Moves it by one frame. `legs` are points along the wearer's legs in the space of the mesh,
     * which push it out. `follow` moves a point at rest along with the body under it, for a body that
     * bends under its cloth, or sits.
     */
    update(
        clock: number,
        step: number,
        legs: readonly THREE.Vector3[],
        follow?: (point: THREE.Vector3) => void,
    ): void;
}

/**
 * Each corner of the sheet is pulled towards where it would hang at rest, and otherwise keeps its own
 * way through the world, so it trails, swings and settles. It isn't real cloth: corners know the one
 * above them, and not their neighbours.
 */
export function createCloth(spec: ClothSpec, material: THREE.Material): Cloth {
    const { from, to, columns, rows, hem, stiffness = 1, legRoom = 0.1, paint, place } = spec;
    const top = rows[0]?.y ?? 0;
    const isClosed = to - from > Math.PI * 2 - 0.001;
    const spots = rows.flatMap((row, index) =>
        Array.from({ length: columns }, (_, column) => {
            const around = from + ((to - from) * column) / (isClosed ? columns : columns - 1);
            const [ahead, aside] = [Math.cos(around), Math.sin(around)];
            const part = index / (rows.length - 1);
            const y = row.y - (hem?.(around) ?? 0) * part;
            const {
                at: rest,
                out,
                isLying,
            } = place?.(around, top - y) ?? {
                at: new THREE.Vector3(
                    ahead * (ahead > 0 ? row.front : row.back),
                    y,
                    aside * row.side,
                ),
                out: new THREE.Vector3(ahead, 0, aside),
                isLying: false,
            };
            return {
                around,
                part,
                /** Where it rests on a body that stands straight, and on the body as it is now. */
                straight: rest.clone(),
                rest,
                out,
                isLying,
                at: rest.clone(),
                velocity: new THREE.Vector3(),
                carried: new THREE.Vector3(),
                /** How far below the one above it hangs. */
                length: 0,
            };
        }),
    );
    const measure = () =>
        spots.forEach((spot, index) => {
            const above = spots[index - columns];
            if (above) spot.length = spot.rest.distanceTo(above.rest);
        });
    measure();

    /** Two triangles for every piece, seen from outside, and two more from inside. */
    const corners: number[] = [];
    const colors: number[] = [];
    for (let row = 0; row + 1 < rows.length; row++)
        for (let column = 0; column < (isClosed ? columns : columns - 1); column++) {
            const next = (column + 1) % columns;
            const [a, b] = [row * columns + column, row * columns + next];
            const [c, d] = [a + columns, b + columns];
            for (const isInside of [false, true]) {
                corners.push(...(isInside ? [a, c, d, a, d, b] : [a, d, c, a, b, d]));
                const { r, g, b: blue } = paint(column, row, isInside);
                for (let corner = 0; corner < 6; corner++) colors.push(r, g, blue);
            }
        }
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(new Float32Array(corners.length * 3), 3);
    const normal = new THREE.BufferAttribute(new Float32Array(corners.length * 3), 3);
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const [one, two, face] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const placeCorner = (index: number) => {
        const at = spots[corners[index] ?? 0]?.at;
        if (at) position.setXYZ(index, at.x, at.y, at.z);
        return at;
    };
    const write = () => {
        for (let index = 0; index < corners.length; index += 3) {
            const a = placeCorner(index);
            const b = placeCorner(index + 1);
            const c = placeCorner(index + 2);
            if (!a || !b || !c) continue;
            face.crossVectors(one.subVectors(b, a), two.subVectors(c, a)).normalize();
            for (let corner = 0; corner < 3; corner++)
                normal.setXYZ(index + corner, face.x, face.y, face.z);
        }
        position.needsUpdate = true;
        normal.needsUpdate = true;
    };
    write();
    geometry.computeBoundingBox();
    // It moves, so it is drawn wherever it could be.
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), place ? 2.6 : 1.6);
    const mesh = new THREE.Mesh(geometry, material);

    const last = new THREE.Matrix4();
    const moved = new THREE.Matrix4();
    const turned = new THREE.Matrix3();
    const was = new THREE.Vector3();
    let isPlaced = false;
    /** Whether it rested along with a bent body in the last frame. */
    let isBent = false;
    const simulate = (clock: number, step: number, legs: readonly THREE.Vector3[]) => {
        spots.forEach((spot, index) => {
            const { at, velocity, rest, carried, part, out, around, length, isLying } = spot;
            if (index < columns) {
                at.copy(rest);
                return;
            }
            // Softer towards the hem.
            const pull = (420 - 355 * Math.sqrt(part)) * stiffness;
            const drag = 0.85 * Math.sqrt(pull);
            const air = Math.sin(clock * 1.3 + around * 2.3) * 0.5 * part;
            for (const axis of ['x', 'y', 'z'] as const)
                velocity[axis] +=
                    (pull * (rest[axis] - at[axis]) -
                        drag * (velocity[axis] - carried[axis] * CARRIED) +
                        air * out[axis]) *
                    step;
            // What the wearer moves by is taken off in `update`, all at once.
            at.addScaledVector(velocity, step);
            at.addScaledVector(carried, -step);
            let isOverLeg = false;
            for (const leg of legs) {
                const away = Math.abs(leg.y - at.y) / LEG.height;
                const aside = Math.abs((at.x - leg.x) * out.z - (at.z - leg.z) * out.x) / LEG.width;
                // Round for a drape, so that a leg never lets go of it all at once.
                if (place ? away + aside > 4 : away > 1 || aside > 1) continue;
                const round = place ? (away * ROUND) ** 2 : 0;
                const least = leg.x * out.x + leg.z * out.z + legRoom * (1 - aside ** 2 - round);
                // It lets go gradually, or cloth at its edge would be pushed, fall back and be pushed again.
                const hold = place ? 1 : letGo(away) * letGo(aside);
                const short = (least - (at.x * out.x + at.z * out.z)) * hold;
                if (short <= 0) continue;
                isOverLeg = true;
                at.addScaledVector(out, short);
            }
            // What holds it up is under it and inside it.
            if (place) {
                at.y = Math.max(at.y, rest.y - 0.02);
                const inwards = one.subVectors(rest, at).dot(out);
                if (inwards > 0) at.addScaledVector(out, inwards);
            }
            // Cloth folds, but it doesn't stretch.
            const above = spots[index - columns];
            if (!above) return;
            one.subVectors(at, above.at);
            const now = one.length();
            const most = place && isOverLeg ? STRETCH.overLeg : STRETCH.usual;
            const wanted = Math.min(length * most, Math.max(length * 0.8, now));
            if (now > 0.0001) at.copy(above.at).addScaledVector(one, wanted / now);
            if (isLying) at.sub(rest).clampLength(0, LIFTED).add(rest);
        });
    };
    const move: Cloth['update'] = (clock, step, legs, follow) => {
        if (follow || isBent) {
            for (const { rest, straight } of spots) {
                rest.copy(straight);
                follow?.(rest);
            }
            measure();
            isBent = follow !== undefined;
        }
        mesh.updateWorldMatrix(true, false);
        // Where everything of the last frame is now, as seen from the mesh.
        moved.copy(mesh.matrixWorld).invert().multiply(last);
        last.copy(mesh.matrixWorld);
        const jump = was.setFromMatrixPosition(moved).length();
        if (!isPlaced || jump > TELEPORT || !Number.isFinite(jump)) {
            isPlaced = true;
            for (const { at, rest, velocity } of spots) {
                at.copy(rest);
                velocity.set(0, 0, 0);
            }
            write();
            return;
        }
        if (step <= 0) return;
        turned.setFromMatrix4(moved);
        for (const { rest, carried, velocity } of spots) {
            // How fast the place where it is sewn on moves through the world.
            carried.copy(rest).sub(was.copy(rest).applyMatrix4(moved)).divideScalar(step);
            carried.clampLength(0, 14);
            velocity.applyMatrix3(turned).clampLength(0, 16);
        }
        const steps = Math.ceil(step / MAX_STEP);
        for (let done = 0; done < steps; done++) simulate(clock, step / steps, legs);
        write();
    };
    return {
        mesh,
        update: (...given) => profiler.time('cloth', () => move(...given)),
    };
}
