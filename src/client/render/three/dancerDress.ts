import * as THREE from 'three/webgpu';
import {
    abs,
    dot,
    mix,
    normalView,
    positionViewDirection,
    sin,
    smoothstep,
    uv,
    vec3,
    vertexColor,
} from 'three/tsl';
import type { DressView } from '../renderer.ts';
import type { ClothSpec } from './cloth.ts';
import { tint } from './instances.ts';
import { ramp } from './loftShapes.ts';
import { addSharedShine } from './sharedShine.ts';

export const PETALS = 6;
const COLUMNS = 7;
const ROWS = 9;
const SPOTS = COLUMNS * ROWS;
/** The petals in the order in which they leave, on alternating sides, so that it stays balanced. */
const LEAVING = [3, 0, 4, 1, 5, 2];
/** How long a petal takes to roll up or down, in seconds. */
const ROLL_SECONDS = 0.2;
/** From the hips up to where it is sewn on, and from there to its longest tip. */
const TOP = 0.13;
const LENGTH = 0.86;
/** Moved further than this in one frame, in metres, she was put somewhere else. */
const TELEPORT = 1.6;
const MAX_STEP = 1 / 90;
/**
 * How far a leg keeps silk away: around it, above and below it, and at most. From `free` on, in metres
 * from the hips, a leg is out in the open, as in a glide, and the silk falls away from it.
 */
const LEG_ROOM = { wide: 0.13, high: 0.3, most: 0.42, free: 0.78 };

/**
 * How silk lies over a raised leg: how far above its middle, and how far to either side it still does. A leg
 * counts as raised from the first share of its length that is level, and altogether from the second.
 */
interface Drape {
    above: number;
    wide: number;
    from: number;
    all: number;
}
const DRAPE: Drape = { above: 0.1, wide: 0.2, from: 0.55, all: 0.85 };

/** Between two of her colours, by where a petal is. */
const PEARL = new THREE.Color(0xf4f4ff);
const ROSE = new THREE.Color(0xffc4e6);
const SKY = new THREE.Color(0xb4d2ff);
/** Along the hem of her other dress. */
const DUSK = new THREE.Color(0x7f86e8);

/** How long a dress takes to turn into the other one, in seconds. */
const CHANGE_SECONDS = 0.45;

/** One node for every dancer, so that the shader is worked out once. */
const facing = abs(dot(normalView, positionViewDirection));
const edge = facing.oneMinus().max(0);
/**
 * What appears where two sheets of fine lines lie askew on each other: broad bands that run down the silk and wander as
 * it turns. The lines themselves would be stripes from up close, and shimmer from afar.
 */
const drift = sin(uv().y.mul(7).add(uv().x.mul(3))).mul(0.9);
const moire = sin(uv().x.mul(17).add(edge.mul(11)).add(drift))
    .mul(0.5)
    .add(0.5);
const silkColor = mix(
    vertexColor().xyz.mul(0.9),
    mix(tint(0xffa9d6), tint(0x86a6ff), moire),
    edge.mul(0.55).add(moire.mul(0.12)),
);
const silkOpacity = edge
    .max(0.001)
    .pow(1.4)
    .mul(0.5)
    .add(moire.mul(0.1))
    .add(uv().y.oneMinus().mul(0.18))
    .add(0.36)
    .clamp(0, 0.95);
/** Dense over the hips, and letting the ribbons and legs under it shine through towards the hem. */
const denseOpacity = smoothstep(0.2, 0.9, uv().y)
    .mul(-0.5)
    .add(0.96)
    .add(moire.mul(0.08))
    .add(edge.max(0.001).pow(1.4).mul(0.25))
    .clamp(0, 0.96);
const createGlow = () =>
    mix(tint(0xc4ccff), tint(0xff9fd4), moire)
        .mul(edge.max(0.001).pow(2).mul(0.7).add(moire.mul(0.2)).add(uv().y.mul(0.06)))
        .add(vec3(0.02, 0.022, 0.04));

/** Makes a plain material into silk, sheer like a ribbon or dense like what always covers her. */
export function weaveSilk(
    material: THREE.MeshStandardNodeMaterial,
    weave: 'sheer' | 'dense',
): void {
    material.colorNode = silkColor;
    material.opacityNode = weave === 'sheer' ? silkOpacity : denseOpacity;
    material.transparent = true;
    material.depthWrite = false;
    material.side = THREE.DoubleSide;
    material.roughness = 0.35;
    addSharedShine(material, 'silk', createGlow);
}

/** What a dress is cut to. */
export interface DressCut {
    /** How far its waist reaches ahead and back, and to the sides, in metres. */
    waist: readonly [ahead: number, aside: number];
    /** How long it is, as a share of what reaches a human's ankles. */
    length: number;
    /** How it lies over raised legs, if those aren't a human's. */
    drape?: Drape;
}
const USUAL_CUT: DressCut = { waist: [0.125, 0.155], length: 1 };

/** A row of petals around her skirt. */
interface Tier {
    /** How far its petals are turned against those of the long ones, as a share of one. */
    turned: number;
    /** How long they are, as a share of the long ones. */
    length: number;
    /** How far above the long ones they lie, in metres: at the waist, and how much more at the hem. */
    above: readonly [waist: number, hem: number];
    /** How much further out every other one lies towards the hem, in metres, so that neighbours don't cross. */
    apart: number;
    /** How wide they are, as a share of the long ones. */
    wide: number;
}
/** The ribbons that she dances with, which leave. */
const LONG: Tier = { turned: 0, length: 1, above: [0, 0], apart: 0, wide: 1 };
/**
 * Shorter ones over them, which never leave, so that she always wears a skirt. They hang by the same rules as what is
 * under them, so both swing as one.
 */
const OVER: Tier = { turned: 0.5, length: 0.56, above: [0.012, 0.09], apart: 0.07, wide: 1.12 };

interface Shape {
    flare: number;
    rolled: number;
    clock: number;
    /** From 0 for her first dress to 1 for her other one, whose petals are longer and come to a point, like a lily's. */
    changed: number;
}

/** Where a spot of a petal hangs at rest, as seen from the hips. `u` is from -1 to 1 across it. */
function hang(
    out: THREE.Vector3,
    petal: number,
    u: number,
    v: number,
    { flare, rolled, clock, changed }: Shape,
    { turned, length, above, apart, wide: widened }: Tier,
    { waist, length: cut }: DressCut,
): THREE.Vector3 {
    const middle = ((petal + 0.5 + turned) / PETALS) * Math.PI * 2;
    // Wide over the hips, and coming to a soft tip.
    const round = 1 - 0.5 * v ** 3.2;
    const pointed = 1.04 - 0.86 * v ** 2.4;
    const half = 0.74 * widened * (round + (pointed - round) * changed);
    const around = middle + u * half;
    const down = v * (1 - (0.17 - 0.09 * changed) * u * u + 0.05 * changed) * rolled * length * cut;
    const over = Math.min(1, down / 0.22);
    const fold = Math.sin(around * 11 + petal * 1.7) * 0.026 * down;
    const air = Math.sin(clock * 1.25 + petal * 1.05 + down * 2) * 0.03 * down;
    const wide =
        over * 0.055 +
        (0.46 + 0.4 * flare) * down ** (1.25 - 0.45 * flare) +
        fold +
        air +
        (petal % 2) * (0.012 + apart * down) +
        above[0] +
        above[1] * down;
    return out.set(
        Math.cos(around) * (waist[0] + wide),
        TOP - LENGTH * down * (1 - 0.4 * flare),
        Math.sin(around) * (waist[1] + wide),
    );
}

/** How much firmer cloth is under the petals, and from where to where these end, in metres up from their tips. */
const UNDER = { firmer: 2.4, from: 0.1, to: -0.1 };

/** Pulls in cloth that is worn under the petals and keeps it there, so that it doesn't show through them. */
export function tuckUnderPetals(spec: ClothSpec, cut: DressCut = USUAL_CUT): ClothSpec {
    // Everyone's coat has the same room at the waist, as thighs need that, however slim she is.
    const [ahead, aside] = USUAL_CUT.waist;
    const rows = spec.rows.map(({ y, front, back, side }) => {
        const down = Math.max(0, (TOP - y) / LENGTH);
        const wide = Math.min(1, down / 0.22) * 0.055 + 0.46 * down ** 1.25 - 0.02 - 0.06 * down;
        return {
            y,
            front: Math.min(front, ahead + wide),
            back: Math.min(back, ahead + wide),
            side: Math.min(side, aside + wide),
        };
    });
    const tips = TOP - LENGTH * cut.length;
    return {
        ...spec,
        rows,
        legRoom: Math.min(0.075, spec.legRoom ?? 0.1),
        // It trails less than the silk over it.
        stiffness: (spec.stiffness ?? 1) * UNDER.firmer,
        covered: (y) => ramp(y, tips + UNDER.to, tips + UNDER.from),
    };
}

function createIndex(): number[] {
    const index: number[] = [];
    for (let row = 0; row + 1 < ROWS; row++)
        for (let column = 0; column + 1 < COLUMNS; column++) {
            const a = row * COLUMNS + column;
            index.push(a, a + COLUMNS, a + COLUMNS + 1, a, a + COLUMNS + 1, a + 1);
        }
    return index;
}

const [one, two, wanted, moved] = Array.from({ length: 4 }, () => new THREE.Vector3()) as [
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
];

/** How far up a spot has to go to lie over a leg, if that is raised. */
function getDrape(at: THREE.Vector3, leg: DressLeg, drape: Drape): number {
    let most = 0;
    // Without arrays or `Math.hypot`, for which Chrome makes objects of numbers, as this runs thousands of times a frame.
    for (let index = 0; index + 1 < leg.length; index++) {
        const from = leg[index];
        const to = leg[index + 1];
        if (!from || !to) continue;
        const x = to.x - from.x;
        const z = to.z - from.z;
        const flat = Math.sqrt(x * x + z * z);
        const rise = to.y - from.y;
        const raised = ramp(flat / Math.sqrt(flat * flat + rise * rise), drape.from, drape.all);
        if (raised <= 0) continue;
        const along = ((at.x - from.x) * x + (at.z - from.z) * z) / (flat * flat);
        // In front of the hip and past the foot, it falls again.
        const part = Math.min(1, Math.max(0, along));
        const ahead = at.x - from.x - part * x;
        const aside = at.z - from.z - part * z;
        const away = Math.sqrt(ahead * ahead + aside * aside) / drape.wide;
        if (away >= 1) continue;
        const short = from.y + part * (to.y - from.y) + drape.above - at.y;
        most = Math.max(most, short * raised * (1 - away ** 4));
    }
    return most;
}

/** `Math.hypot` without what it leaves behind, see `getDrape`. */
const getFar = (x: number, z: number) => Math.sqrt(x * x + z * z);
const soften = (part: number) => part * part * (3 - 2 * part);

/** One petal of silk, whose spots each keep their own way through the world, and are pulled home. */
function createPetal(petal: number, material: THREE.Material, tier: Tier, cut: DressCut) {
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(new Float32Array(SPOTS * 3), 3);
    const normal = new THREE.BufferAttribute(new Float32Array(SPOTS * 3), 3);
    const colors = new THREE.BufferAttribute(new Float32Array(SPOTS * 3), 3);
    const uvs = new Float32Array(SPOTS * 2);
    const spots = Array.from({ length: SPOTS }, (_, index) => {
        const [column, row] = [index % COLUMNS, Math.floor(index / COLUMNS)];
        const [u, v] = [(column / (COLUMNS - 1)) * 2 - 1, row / (ROWS - 1)];
        uvs.set([(u + 1) / 2 + petal, v], index * 2);
        const at = hang(
            new THREE.Vector3(),
            petal,
            u,
            v,
            {
                flare: 0,
                rolled: 1,
                clock: 0,
                changed: 0,
            },
            tier,
            cut,
        );
        position.setXYZ(index, at.x, at.y, at.z);
        return {
            ...{ u, v, at },
            home: at.clone(),
            velocity: new THREE.Vector3(),
        };
    });
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    geometry.setAttribute('color', colors);
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(createIndex());
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
    geometry.computeBoundingBox();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'cloth';
    // Over whatever is behind it, and still under the light of effects.
    mesh.renderOrder = 1;

    const [paint, other] = [new THREE.Color(), new THREE.Color()];
    let dyed: THREE.Color | undefined;
    let changed = 0;
    /**
     * Pearl, with a hint of rose or blue that no neighbour shares, and dyed if she wears a colour. In her other dress,
     * rose and blue change places, and dusk lies along the hem.
     */
    const colour = () => {
        for (const [index, { v }] of spots.entries()) {
            const hint = 0.3 + 0.6 * v;
            paint.copy(PEARL).lerp(petal % 2 ? ROSE : SKY, hint);
            other
                .copy(PEARL)
                .lerp(petal % 2 ? SKY : ROSE, hint * 0.8)
                .lerp(DUSK, ramp(v, 0.55, 1) * 0.75);
            paint.lerp(other, changed);
            if (dyed) paint.lerp(dyed, 0.75);
            colors.setXYZ(index, paint.r, paint.g, paint.b);
        }
        colors.needsUpdate = true;
    };
    colour();

    /** Where its spots are, as seen from the hips. In the middle, where nothing reaches, while it is gone. */
    const points = spots.map(({ at }) => at.clone());

    const write = (toLocal: THREE.Matrix4) => {
        for (let index = 0; index < SPOTS; index++) {
            const spot = spots[index];
            if (!spot) continue;
            one.copy(spot.at).applyMatrix4(toLocal);
            position.setXYZ(index, one.x, one.y, one.z);
            points[index]?.copy(one);
        }
        const read = (row: number, column: number, into: THREE.Vector3) =>
            into.fromBufferAttribute(
                position,
                Math.min(ROWS - 1, Math.max(0, row)) * COLUMNS +
                    Math.min(COLUMNS - 1, Math.max(0, column)),
            );
        for (let index = 0; index < SPOTS; index++) {
            const column = index % COLUMNS;
            const row = Math.floor(index / COLUMNS);
            read(row + 1, column, one).sub(read(row - 1, column, moved));
            read(row, column + 1, two).sub(read(row, column - 1, moved));
            one.cross(two).normalize();
            normal.setXYZ(index, one.x, one.y, one.z);
        }
        position.needsUpdate = true;
        normal.needsUpdate = true;
    };

    let rolled = 1;
    let isPlaced = false;
    return {
        mesh,
        points,
        dye(color: THREE.Color | undefined) {
            dyed = color;
            colour();
        },
        update(
            clock: number,
            step: number,
            isWorn: boolean,
            flare: number,
            { toWorld, toLocal, ground, legs, knees, isChanged }: Around,
        ) {
            const change = Math.min(
                1,
                Math.max(0, changed + ((isChanged ? 1 : -1) * step) / CHANGE_SECONDS),
            );
            if (change !== changed) {
                changed = change;
                colour();
            }
            const way = (isWorn ? 1 : -1) * (step / ROLL_SECONDS);
            rolled = Math.min(1, Math.max(0, rolled + way));
            mesh.visible = rolled > 0;
            if (!mesh.visible) {
                if (isPlaced) for (const point of points) point.set(0, 0, 0);
                isPlaced = false;
                return;
            }
            const shape = { flare, rolled: soften(rolled), clock, changed: soften(changed) };
            const steps = Math.min(6, Math.max(1, Math.ceil(step / MAX_STEP)));
            const part = Math.min(step, steps * MAX_STEP) / steps;
            // As in `getDrape`, nothing in here makes objects.
            for (let index = 0; index < SPOTS; index++) {
                const spot = spots[index];
                if (!spot) continue;
                const { u, v, at, home, velocity } = spot;
                hang(wanted, petal, u, v, shape, tier, cut).applyMatrix4(toWorld);
                moved.subVectors(wanted, home);
                home.copy(wanted);
                if (!isPlaced || moved.length() > TELEPORT || v === 0 || step <= 0) {
                    at.copy(wanted);
                    velocity.set(0, 0, 0);
                    continue;
                }
                // Softer towards the hem. It keeps up with most of her speed, and trails the rest.
                const down = v * tier.length;
                const pull = 480 - 390 * Math.sqrt(down);
                const drag = 1.05 * Math.sqrt(pull);
                moved.multiplyScalar(0.66 / step).clampLength(0, 14);
                for (let done = 0; done < steps; done++) {
                    velocity.x += (pull * (home.x - at.x) - drag * (velocity.x - moved.x)) * part;
                    velocity.y += (pull * (home.y - at.y) - drag * (velocity.y - moved.y)) * part;
                    velocity.z += (pull * (home.z - at.z) - drag * (velocity.z - moved.z)) * part;
                    velocity.clampLength(0, 18);
                    at.addScaledVector(velocity, part);
                }
                one.subVectors(at, home).clampLength(0, 0.1 + 0.55 * down);
                at.addVectors(home, one);
                // A sudden turn swings it around her, rather than straight through her.
                const cx = toWorld.elements[12] ?? 0;
                const cz = toWorld.elements[14] ?? 0;
                const least = 0.85 * getFar(home.x - cx, home.z - cz);
                const reach = getFar(at.x - cx, at.z - cz);
                if (reach < least && reach > 0.001) {
                    at.x = cx + ((at.x - cx) * least) / reach;
                    at.z = cz + ((at.z - cz) * least) / reach;
                }
                // Legs lift it from inside. Only outwards, or a knee would push what is behind it in.
                for (let which = 0; which < knees.length; which++) {
                    const knee = knees[which];
                    if (!knee) continue;
                    const level = (knee.y - at.y) / LEG_ROOM.high;
                    const x = knee.x - cx;
                    const z = knee.z - cz;
                    const far = getFar(x, z);
                    if (Math.abs(level) >= 1 || far < 0.001 || far >= LEG_ROOM.free) continue;
                    const along = ((at.x - cx) * x + (at.z - cz) * z) / far;
                    const aside = ((at.x - cx) * z - (at.z - cz) * x) / far;
                    const inside = Math.min(1, (LEG_ROOM.free - far) / 0.15);
                    const room = LEG_ROOM.wide * (1 - level * level) * inside;
                    if (along <= 0 || Math.abs(aside) >= room) continue;
                    const over = far + Math.sqrt(room * room - aside * aside) - along;
                    if (over <= 0) continue;
                    // Softly up to the most, so that a deep lunge lifts the silk instead of folding it.
                    // Less at the edge of a leg, or silk there would be pushed, fall back and be pushed again.
                    const hold = ramp(1 - Math.abs(aside) / room, 0, 0.35);
                    const pushed =
                        (hold * LEG_ROOM.most * (1 - Math.exp(-over / LEG_ROOM.most))) / far;
                    at.x += x * pushed;
                    at.z += z * pushed;
                }
                // Over a leg that is raised, rather than under it, where it would hang through.
                for (let which = 0; which < legs.length; which++) {
                    const leg = legs[which];
                    if (leg) at.y += getDrape(at, leg, cut.drape ?? DRAPE);
                }
                at.y = Math.max(ground + 0.03 + 0.01 * petal, at.y);
            }
            isPlaced = true;
            write(toLocal);
        },
    };
}

/** Points along a leg in the world: the hip, the knee, halfway down the shin and the ankle. */
export type DressLeg = readonly THREE.Vector3[];

/** Where the petals are: how to get from the hips to the world and back, and what is in their way. */
interface Around {
    toWorld: THREE.Matrix4;
    toLocal: THREE.Matrix4;
    ground: number;
    legs: readonly DressLeg[];
    /** The same without the hips, of all legs. */
    knees: readonly THREE.Vector3[];
    isChanged: boolean;
}

/** Six petals of sheer silk around the hips, which can leave and return, and shorter ones of dense silk over them. */
export function createDress(
    hips: THREE.Object3D,
    { sheer, dense }: Record<'sheer' | 'dense', THREE.Material>,
    cut: DressCut = USUAL_CUT,
) {
    const create = (tier: Tier, silk: THREE.Material) =>
        Array.from({ length: PETALS }, (_, index) => createPetal(index, silk, tier, cut));
    const petals = create(LONG, sheer);
    const over = create(OVER, dense);
    for (const { mesh } of [...petals, ...over]) hips.add(mesh);
    // What is nearest of the dense ones is found first, and only that is drawn. Otherwise it would depend on where she
    // faces which of them show through each other.
    const nearest = new THREE.MeshBasicNodeMaterial({
        ...{ colorWrite: false, transparent: true, side: THREE.DoubleSide },
        ...{ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 },
        // Only depth, for which the order of backs and fronts makes no difference.
        forceSinglePass: true,
    });
    for (const { mesh } of over) {
        const finder = new THREE.Mesh(mesh.geometry, nearest);
        finder.userData['castsShadow'] = false;
        finder.renderOrder = 2;
        mesh.renderOrder = 3;
        hips.add(finder);
    }
    const toLocal = new THREE.Matrix4();
    return {
        /** All over its silk, as seen from the hips. */
        points: [...petals, ...over].flatMap(({ points }) => points),
        /** Takes a colour, or its own if there is none. */
        dye: (color: THREE.Color | undefined) =>
            [...petals, ...over].forEach((petal) => petal.dye(color)),
        /** `flare` is how far the petals fly out, from 0 to 1. */
        update(
            clock: number,
            step: number,
            { worn, isChanged }: DressView,
            flare: number,
            ground: number,
            legs: readonly DressLeg[],
        ) {
            hips.updateWorldMatrix(true, false);
            toLocal.copy(hips.matrixWorld).invert();
            const knees = legs.flatMap((leg) => leg.slice(1));
            const around = { toWorld: hips.matrixWorld, toLocal, ground, legs, knees, isChanged };
            const gone = PETALS - Math.round(worn * PETALS);
            petals.forEach((petal, index) =>
                petal.update(clock, step, LEAVING.indexOf(index) >= gone, flare, around),
            );
            for (const petal of over) petal.update(clock, step, true, flare, around);
        },
    };
}
