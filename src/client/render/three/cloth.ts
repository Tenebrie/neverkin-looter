import * as THREE from 'three/webgpu';
import { profiler } from '../../profiler/profiler.ts';
import type { ClothSurface } from './clothSurface.ts';
import { createClothSurface, STRIPS } from './clothSurface.ts';
import { discardObject } from './discardObject.ts';

/** The longest step it takes at once, so that it stays steady when frames are slow. */
const MAX_STEP = 1 / 90;
/** Moved further than this between two frames, in metres, someone was put somewhere else. */
const TELEPORT = 1.6;
/**
 * How far to each side of a leg, and above and below a point on it, it pushes cloth away: as far as from one row of a skirt
 * to the next, or a knee would come out between them. `close` is for the rows of a drape, which are
 * closer, and for what is covered.
 */
const LEG = { width: 0.19, height: 0.24, close: 0.13 };
/**
 * How quickly the push of a point on a leg fades above and below it, for a drape: 1 is as quickly as to the
 * sides. Lower is smoother, and pushes from further away.
 */
const ROUND = 1.4;
/**
 * How far the hips reach, which cloth that lags behind would otherwise slip into, a little wider than they are in
 * `personBuild.ts`. Below `low` they end, over `fades` metres, and legs take over.
 */
const HIPS = { front: 0.14, back: 0.155, side: 0.18, low: -0.12, fades: 0.16 };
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

/** No hem is quite level: how far it hangs lower or higher, in metres, for every metre that it is long. */
const UNEVEN = 0.05;
export const getUneven = (around: number, long: number) =>
    long *
    UNEVEN *
    (Math.sin(around * 2 + long * 9) * 0.6 + Math.sin(around * 5 + long * 23) * 0.4);
/**
 * How legs lift a skirt: how far to either side of one and above and below it that reaches, in metres, how much of it goes
 * on to what is beside, and how soon it comes and goes, per second. `least` is how much of its length still hangs down, squared.
 */
const LIFT = { width: 0.24, height: 0.22, beside: 0.76, up: 45, down: 9, least: 0.1 };
/** Lifted this far, cloth has no folds left, in metres. */
const TAUT = 0.09;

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

/** A small light with four points that lies on the outside of a sheet and moves along with it. */
export interface ClothStar {
    /** The piece that it is on, as in `ClothSpec.paint`. */
    column: number;
    row: number;
    /** Where on that piece, from 0 to 1. */
    across: number;
    down: number;
    /** From its middle to its longest points, in metres. */
    size: number;
    color: THREE.Color;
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
    /**
     * How closely something lies over it at height `y`, from 0 to 1. There it has no folds, and gives way to a leg only right
     * where that is, or it would come out through what is over it.
     */
    covered?: (y: number) => number;
    /** The colour of a piece, by where it is, seen from outside or from inside. */
    paint: (column: number, row: number, isInside: boolean) => THREE.Color;
    /** What shines on it. */
    stars?: readonly ClothStar[];
}

export interface Cloth {
    mesh: THREE.Mesh;
    /** Where the outside of its corners is now, in the space of the mesh. */
    points: readonly Readonly<THREE.Vector3>[];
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
    /** Takes it off for good. */
    remove(): void;
}

/** How far stars are above their cloth, in metres, so that neither shows through the other. */
const STAR_LIFT = 0.006;
/** The outline of a star, by how far out its corners are: long and short in turns, and longest up and down. */
const STAR_POINTS = [1, 0.24, 0.62, 0.24, 1, 0.24, 0.62, 0.24];
/** What shines by itself, whatever light falls on it. */
const bright = new THREE.MeshBasicNodeMaterial({ vertexColors: true });

/** How far a star may reach to its sides, as a share of the strip that it is on, to stay on its half of that. */
const STAR_ROOM = 0.31;

/** All stars of a sheet, and how to put them where the corners of their pieces are now. */
function createStars(stars: readonly ClothStar[], readCorner: ClothSurface['readCorner']) {
    const points = STAR_POINTS.length;
    const position = new THREE.BufferAttribute(new Float32Array(stars.length * points * 9), 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', position);
    const colors = stars.flatMap(({ color: { r, g, b } }) =>
        Array.from({ length: points * 3 }, () => [r, g, b]).flat(),
    );
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.6);
    const mesh = new THREE.Mesh(geometry, bright);
    mesh.userData['castsShadow'] = false;
    const [start, end, turn, across, along, out, tip] = Array.from(
        { length: 7 },
        () => new THREE.Vector3(),
    ) as [
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3,
    ];
    /** Finds the edges of the half that a star is on, across the strip and down it, and which way that faces. */
    const readHalf = ({
        strip,
        row,
        isUpper,
    }: {
        strip: number;
        row: number;
        isUpper: boolean;
    }) => {
        readCorner(strip, row, start);
        readCorner(strip + 1, row + 1, end);
        readCorner(isUpper ? strip + 1 : strip, isUpper ? row : row + 1, turn);
        if (isUpper) {
            across.subVectors(turn, start);
            along.subVectors(end, turn);
        } else {
            along.subVectors(turn, start);
            across.subVectors(end, turn);
        }
        out.crossVectors(across, along).normalize();
    };
    // Each lies in the middle of its half of a strip, which is flat, and is stretched along with that.
    const printed = stars.map(({ column, row, across: far, down, size }) => {
        const strip = column * STRIPS + Math.floor(far * STRIPS);
        const half = { strip, row, isUpper: (far * STRIPS) % 1 > down };
        readHalf(half);
        const [wide, high] = [across.length(), along.length()];
        const fit = (reach: number) => Math.min(STAR_ROOM, Math.max(-STAR_ROOM, reach));
        const tips = STAR_POINTS.map((reach, point) => {
            const angle = (point / points) * Math.PI * 2;
            return {
                across: fit((Math.sin(angle) * reach * size) / wide),
                down: fit((-Math.cos(angle) * reach * size) / high),
            };
        });
        return { half, tips };
    });
    const MIDDLE = { across: 0, down: 0 };
    const write = () => {
        for (let index = 0; index < printed.length; index++) {
            const { half, tips } = printed[index]!;
            readHalf(half);
            // A third or two thirds of the way along either edge.
            start
                .addScaledVector(across, half.isUpper ? 2 / 3 : 1 / 3)
                .addScaledVector(along, half.isUpper ? 1 / 3 : 2 / 3)
                .addScaledVector(out, STAR_LIFT);
            const place = (corner: number, at: { across: number; down: number }) => {
                tip.copy(start).addScaledVector(across, at.across).addScaledVector(along, at.down);
                position.setXYZ(corner, tip.x, tip.y, tip.z);
            };
            for (let point = 0; point < points; point++) {
                const corner = (index * points + point) * 3;
                place(corner, MIDDLE);
                place(corner + 1, tips[point]!);
                place(corner + 2, tips[(point + 1) % points]!);
            }
        }
        position.needsUpdate = true;
    };
    return { mesh, write };
}

/**
 * Each corner of the sheet is pulled towards where it would hang at rest, and otherwise keeps its own
 * way through the world, so it trails, swings and settles. It isn't real cloth: corners know the one
 * above them, and their neighbours only where legs hold those out. `clothSurface.ts` draws it between them, in folds.
 */
export function createCloth(spec: ClothSpec, material: THREE.Material): Cloth {
    const {
        from,
        to,
        columns,
        rows,
        hem,
        stiffness = 1,
        legRoom = 0.1,
        covered,
        paint,
        place,
        stars = [],
    } = spec;
    const top = rows[0]?.y ?? 0;
    const isClosed = to - from > Math.PI * 2 - 0.001;
    const long = top - (rows.at(-1)?.y ?? top);
    const spots = rows.flatMap((row, index) =>
        Array.from({ length: columns }, (_, column) => {
            const around = from + ((to - from) * column) / (isClosed ? columns : columns - 1);
            const [ahead, aside] = [Math.cos(around), Math.sin(around)];
            const part = index / (rows.length - 1);
            // What rests on something is as long as that says.
            const uneven = place ? 0 : getUneven(around, long) * part ** 2;
            const y = row.y - (hem?.(around) ?? 0) * part - uneven;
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
                /** How far out the hips keep it. What is made to lie closer than that may. */
                hips: place
                    ? 0
                    : (ahead ** 2 * (ahead > 0 ? HIPS.front : HIPS.back) + aside ** 2 * HIPS.side) *
                      Math.min(1, Math.max(0, 1 - (HIPS.low - y) / HIPS.fades)),
                at: rest.clone(),
                velocity: new THREE.Vector3(),
                carried: new THREE.Vector3(),
                covered: covered?.(y) ?? 0,
                /** How far above and below a point on a leg that pushes it away. */
                reach: place
                    ? LEG.close
                    : LEG.height + (LEG.close - LEG.height) * (covered?.(y) ?? 0),
                /** How far legs have it hang further out than at rest, in metres, and how far they soon will. */
                lifted: 0,
                wanted: 0,
                /** Where it hangs over legs as they are now, which is where it is pulled to. */
                goal: rest.clone(),
                /** How far a leg right behind it holds it out, and how much that stretches it, from 0 to 1. */
                held: 0,
                taut: covered?.(y) ?? 0,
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

    const surface = createClothSurface({
        ...{ from, to, columns, rows: rows.length, isClosed, stiffness, paint },
        isHeld: place !== undefined,
        long,
    });
    const { geometry } = surface;
    surface.write(spots);
    const starry = stars.length > 0 ? createStars(stars, surface.readCorner) : undefined;
    starry?.write();
    const write = () => {
        surface.write(spots);
        starry?.write();
    };
    geometry.computeBoundingBox();
    // It moves, so it is drawn wherever it could be.
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), place ? 2.6 : 1.6);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'cloth';
    if (starry) mesh.add(starry.mesh);

    const last = new THREE.Matrix4();
    const moved = new THREE.Matrix4();
    const turned = new THREE.Matrix3();
    const was = new THREE.Vector3();
    const one = new THREE.Vector3();
    let isPlaced = false;
    /** Whether it rested along with a bent body in the last frame. */
    let isBent = false;
    /** What is beside cloth that is held out goes along with it, a little less. */
    const passOn = (first: number, from: number, to: number) => {
        const spot = spots[first + (to % columns)]!;
        const least = spots[first + (from % columns)]!.wanted * LIFT.beside;
        if (spot.wanted < least) spot.wanted = least;
    };
    /**
     * Finds how far out legs have all of it hang. What a leg holds away takes along what is beside it, and what is below it
     * hangs down from there, rather than coming back in under it. So a skirt goes along with its wearer's legs as a whole.
     */
    const liftOverLegs = (step: number, legs: readonly THREE.Vector3[]) => {
        for (let index = columns; index < spots.length; index++) {
            const spot = spots[index]!;
            const { rest, out } = spot;
            const own = rest.x * out.x + rest.z * out.z;
            let most = 0;
            for (let which = 0; which < legs.length; which++) {
                const leg = legs[which]!;
                const away = Math.abs(leg.y - rest.y) / LIFT.height;
                const aside =
                    Math.abs((rest.x - leg.x) * out.z - (rest.z - leg.z) * out.x) / LIFT.width;
                if (away > 1 || aside > 1) continue;
                const least = leg.x * out.x + leg.z * out.z + legRoom * (1 - aside * aside);
                // Hardly less up to the next row, as cloth is straight between two of them.
                most = Math.max(most, (least - own) * (1 - away ** 4));
            }
            spot.held = most;
            spot.wanted = Math.max(most, spots[index - columns]!.wanted);
        }
        // Twice around, so that it gets past where a closed one begins.
        const all = columns * (isClosed ? 2 : 1);
        for (let row = 1; row < rows.length; row++) {
            const first = row * columns;
            for (let along = 1; along < all; along++) passOn(first, along - 1, along);
            for (let along = all - 2; along >= 0; along--) passOn(first, along + 1, along);
        }
        for (let index = columns; index < spots.length; index++) {
            const spot = spots[index]!;
            spot.wanted *= 1 - spot.covered;
            const speed = spot.wanted > spot.lifted ? LIFT.up : LIFT.down;
            const soften = 1 - Math.exp(-step * speed);
            spot.lifted += (spot.wanted - spot.lifted) * soften;
            spot.taut +=
                (Math.min(1, Math.max(spot.covered, spot.held / TAUT)) - spot.taut) * soften;
            // Its length stays, so whatever is held further out hangs less far down.
            const above = spots[index - columns]!;
            spot.goal.copy(spot.rest).addScaledVector(spot.out, spot.lifted);
            const x = spot.goal.x - above.goal.x;
            const z = spot.goal.z - above.goal.z;
            const down = Math.max(LIFT.least, 1 - (x * x + z * z) / spot.length ** 2);
            spot.goal.y = above.goal.y - Math.sqrt(down) * spot.length;
        }
    };
    /** Finds where it is pulled to. What lies on something, or on thighs, is where that has it. */
    const hang = (step: number, legs: readonly THREE.Vector3[], isLaid: boolean) => {
        for (let index = 0; index < spots.length; index++)
            spots[index]!.goal.copy(spots[index]!.rest);
        if (place) return;
        if (!isLaid) return liftOverLegs(step, legs);
        for (let index = 0; index < spots.length; index++)
            spots[index]!.lifted = spots[index]!.taut = 0;
    };
    const simulate = (clock: number, step: number, legs: readonly THREE.Vector3[]) => {
        for (let index = 0; index < spots.length; index++) {
            const spot = spots[index];
            if (!spot) continue;
            const { at, velocity, rest, goal, carried, part, out, around, length, isLying, hips } =
                spot;
            if (index < columns) {
                at.copy(rest);
                continue;
            }
            // Softer towards the hem.
            const pull = (420 - 355 * Math.sqrt(part)) * stiffness;
            const drag = 0.85 * Math.sqrt(pull);
            const air = Math.sin(clock * 1.3 + around * 2.3) * 0.5 * part;
            // Written out, as this runs for every spot many times a frame, and whatever it made would be garbage.
            velocity.multiplyScalar(1 - drag * step);
            velocity.addScaledVector(goal, pull * step).addScaledVector(at, -pull * step);
            velocity
                .addScaledVector(carried, drag * CARRIED * step)
                .addScaledVector(out, air * step);
            // What the wearer moves by is taken off in `update`, all at once.
            at.addScaledVector(velocity, step);
            at.addScaledVector(carried, -step);
            let isOverLeg = false;
            // By index, as `for ... of` makes an object for each step in Firefox, many thousands a frame.
            for (let which = 0; which < legs.length; which++) {
                const leg = legs[which];
                if (!leg) continue;
                const away = Math.abs(leg.y - at.y) / spot.reach;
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
            if (hips > 0) {
                const short = Math.min(hips, rest.dot(out)) - at.dot(out);
                if (short > 0) at.addScaledVector(out, short);
            }
            // What holds it up is under it and inside it.
            if (place) {
                at.y = Math.max(at.y, rest.y - 0.02);
                const inwards = one.subVectors(rest, at).dot(out);
                if (inwards > 0) at.addScaledVector(out, inwards);
            }
            // Cloth folds, but it doesn't stretch.
            const above = spots[index - columns];
            if (!above) continue;
            one.subVectors(at, above.at);
            const now = one.length();
            const most = place && isOverLeg ? STRETCH.overLeg : STRETCH.usual;
            const wanted = Math.min(length * most, Math.max(length * 0.8, now));
            if (now > 0.0001) at.copy(above.at).addScaledVector(one, wanted / now);
            if (isLying) at.sub(rest).clampLength(0, LIFTED).add(rest);
        }
    };
    const move: Cloth['update'] = (clock, step, legs, follow) => {
        if (follow || isBent) {
            for (let index = 0; index < spots.length; index++) {
                const spot = spots[index];
                if (!spot) continue;
                spot.rest.copy(spot.straight);
                follow?.(spot.rest);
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
            hang(Infinity, legs, follow !== undefined);
            for (const { at, goal, velocity } of spots) {
                at.copy(goal);
                velocity.set(0, 0, 0);
            }
            write();
            return;
        }
        if (step <= 0) return;
        turned.setFromMatrix4(moved);
        for (let index = 0; index < spots.length; index++) {
            const spot = spots[index];
            if (!spot) continue;
            const { rest, carried, velocity } = spot;
            // How fast the place where it is sewn on moves through the world.
            carried.copy(rest).sub(was.copy(rest).applyMatrix4(moved)).divideScalar(step);
            carried.clampLength(0, 14);
            velocity.applyMatrix3(turned).clampLength(0, 16);
        }
        hang(step, legs, follow !== undefined);
        const steps = Math.ceil(step / MAX_STEP);
        for (let done = 0; done < steps; done++) simulate(clock, step / steps, legs);
        write();
    };
    return {
        mesh,
        points: surface.outside,
        update: (...given) => profiler.time('cloth', () => move(...given)),
        remove: () => discardObject(mesh),
    };
}
