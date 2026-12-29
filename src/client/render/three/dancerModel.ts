import type { DressView } from '../renderer.ts';
import * as THREE from 'three/webgpu';
import type { CreateShape } from './actorModels.ts';
import type { DressCut } from './dancerDress.ts';
import { createDress, tuckUnderPetals, weaveSilk } from './dancerDress.ts';
import { getGarment } from './garments/allGarments.ts';
import { createBand, createTube } from './garments/garmentShapes.ts';
import type { Paint } from './loftShapes.ts';
import { createKnob, createLoft, createUpright, paintShape, ramp } from './loftShapes.ts';
import type { PersonBuild } from './personBuild.ts';
import type { AtRest, Doing } from './personModel.ts';
import { createPerson, HAIR_ROOT } from './personModel.ts';
import type { Garment, PersonLook } from './personShapes.ts';
import { JOINTS, paintPlain } from './personShapes.ts';
import type { Held } from './weaponHands.ts';

const color = (hex: number) => new THREE.Color(hex);
const MIDNIGHT = 0x2a3478;
const PEARL = color(0xdfe3ff);
const FACE = color(0xf6f4ff);
const HAIR = color(0xe6e8f6);
const HAIR_DARK = color(0x9aa1c6);
const LEGGINGS = color(0x151a3a);
const paint = new THREE.Color();

/** From her side in to the waist, and out again to the point of the bodice. */
const createThread = (side: number, ease: number): THREE.BufferGeometry =>
    paintShape(
        createLoft(
            [
                { at: [0.146, 0.43, side * 0.1], size: [0.006, 0.006] },
                { at: [0.156 + ease, 0.36, side * 0.07], size: [0.006, 0.006] },
                { at: [0.121 + ease, 0.25, side * 0.035], size: [0.006, 0.006] },
                { at: [0.137, 0.12, side * 0.008], size: [0.006, 0.006] },
            ],
            { up: [1, 0, 0], sides: 4, start: 0, end: 0 },
        ),
        () => paint.copy(PEARL),
        0,
    );

/**
 * A bodice that leaves her shoulders bare, with threads of pearl that run down to its point. Hers is close
 * at the waist, and `ease` lets it out there, in metres.
 */
export function createBodice(ease = 0): Garment {
    const main = color(MIDNIGHT);
    return {
        slot: 'torso',
        cover: {
            chest: (_corner, _normal, middle) => (middle.y < 0.43 ? paint.copy(main) : undefined),
            hips: (_corner, _normal, middle) => (middle.y > 0.1 ? paint.copy(main) : undefined),
        },
        add: {
            chest: [
                createTube(
                    [
                        [0.1, 0, 0.128, 0.122, 0.152],
                        [0.25, 0, 0.112 + ease, 0.106 + ease, 0.138 + ease],
                        [0.36, 0.01, 0.149 + ease, 0.122 + ease, 0.173 + ease],
                        [0.435, 0.005, 0.143, 0.124, 0.186],
                    ],
                    12,
                    paintPlain(main),
                ),
                createBand(0.437, 0.02, [0.15, 0.128, 0.192], PEARL, 12),
                createBand(0.125, 0.026, [0.134, 0.128, 0.158], PEARL, 12),
                ...[-1, 1].map((side) => createThread(side, ease)),
            ],
        },
    };
}

/** Slippers with ribbons that cross on their way up the calf. */
function createSlippers(): Garment {
    const heels = getGarment('heels', MIDNIGHT, 0xc3c9e8);
    const laces = [-0.31, -0.23, -0.15].map((y) =>
        createBand(y, 0.018, [0.05, 0.068, 0.056], PEARL, 7),
    );
    return { ...heels, add: { ...heels.add, shin: [...(heels.add?.shin ?? []), ...laces] } };
}

type Hair = PersonLook['hair'];

const HER_BUILD = { size: 1.09, shoulders: 0.92, waist: 1, hips: 0.95, belly: 0.94 };
const HIS_BUILD = { size: 1.14, shoulders: 1.12, waist: 1.05, hips: 0.9, belly: 0.94 };
const THEIR_BUILD = { size: 1.12, shoulders: 1, waist: 0.96, hips: 0.88, belly: 0.92 };

const paintHair: Paint = (corner, normal) =>
    paint
        .copy(HAIR_DARK)
        .lerp(HAIR, ramp(normal.y - normal.x * 0.3, -0.6, 0.5))
        .multiplyScalar(1 - 0.2 * ramp(corner.y, 0, -0.15));

const paintAll = (shapes: readonly THREE.BufferGeometry[]) =>
    shapes.map((one) => paintShape(one, paintHair, 0.05));

/** Where a face would be. */
function createMask(): THREE.BufferGeometry {
    // Smooth all over, just in front of what would have been a face.
    const mask = createUpright(
        [
            [-0.178, 0.055, 0.04, 0.03, 0.035],
            [-0.15, 0.045, 0.092, 0.07, 0.075],
            [-0.095, 0.02, 0.162, 0.1, 0.12],
            [-0.03, 0.015, 0.176, 0.1, 0.143],
            [0.04, 0.01, 0.166, 0.1, 0.148],
            [0.105, 0, 0.142, 0.1, 0.136],
            [0.14, -0.01, 0.1, 0.09, 0.1],
        ],
        20,
        { start: 0.012, end: 0.01 },
    );
    return paintShape(mask, (_corner, normal) =>
        paint.copy(FACE).multiplyScalar(1 - 0.32 * ramp(normal.y, 0.1, -0.9)),
    );
}

/** A knot on top of her head, and a tail that falls from it down to her hips. */
function createHerHair(): Hair {
    const cap = createUpright(
        [
            [-0.13, -0.085, 0.01, 0.05, 0.08],
            [-0.05, -0.07, 0.04, 0.115, 0.15],
            [0.04, -0.06, 0.07, 0.125, 0.163],
            [0.1, -0.055, 0.135, 0.125, 0.153],
            [0.145, -0.055, 0.135, 0.115, 0.125],
            [0.185, -0.07, 0.08, 0.08, 0.08],
        ],
        18,
        { start: 0.01, end: 0.02 },
    );
    const knot = createUpright(
        [
            [0.17, -0.09, 0.05, 0.05, 0.05],
            [0.205, -0.1, 0.082, 0.082, 0.085],
            [0.26, -0.105, 0.09, 0.09, 0.092],
            [0.31, -0.105, 0.06, 0.06, 0.062],
        ],
        9,
        { start: 0, end: 0.02 },
    );
    // It falls from the knot, all in one.
    const tail = createLoft(
        [
            { at: [-0.02, 0.19, 0], size: [0.04, 0.035] },
            { at: [-0.13, 0.12, 0], size: [0.045, 0.055] },
            { at: [-0.18, -0.08, 0.01], size: [0.045, 0.062] },
            { at: [-0.19, -0.34, -0.01], size: [0.04, 0.05] },
            { at: [-0.23, -0.6, 0.015], size: [0.022, 0.026] },
        ],
        { up: [-1, 0.3, 0], sides: 6, start: 0.02, end: 0.12 },
    );
    // Under a hat there is no room for the knot, so it is tied at the nape.
    const low = createLoft(
        [
            { at: [-0.03, -0.09, 0], size: [0.04, 0.045] },
            { at: [-0.1, -0.17, 0.005], size: [0.045, 0.06] },
            { at: [-0.13, -0.36, -0.01], size: [0.04, 0.05] },
            { at: [-0.18, -0.6, 0.015], size: [0.022, 0.026] },
        ],
        { up: [-1, 0.3, 0], sides: 6, start: 0.02, end: 0.12 },
    );
    const strands = [-1, 1].map((side) =>
        createLoft(
            [
                { at: [0.09, 0.1, side * 0.13], size: [0.018, 0.02] },
                { at: [0.1, -0.06, side * 0.158], size: [0.014, 0.02] },
                { at: [0.085, -0.22, side * 0.15], size: [0.008, 0.01] },
            ],
            { up: [0.4, 0, side], sides: 4, start: 0.01, end: 0.05 },
        ),
    );
    return {
        head: paintAll([cap, ...strands]),
        crest: paintAll([knot]),
        hair: paintAll([tail]),
        tuckedHair: paintAll([low]),
    };
}

/** In waves away from the forehead, and tied low with a bow, as for a ball long ago. */
function createHisHair(): Hair {
    const cap = createUpright(
        [
            [-0.13, -0.085, 0.01, 0.055, 0.08],
            [-0.06, -0.07, 0.045, 0.12, 0.15],
            [0.03, -0.06, 0.08, 0.13, 0.163],
            [0.1, -0.05, 0.135, 0.135, 0.153],
            [0.15, -0.045, 0.12, 0.12, 0.12],
            [0.185, -0.05, 0.07, 0.08, 0.07],
        ],
        18,
        { start: 0.01, end: 0.015 },
    );
    // From the forehead back over the head, side by side and leaning to one side, down to the bow.
    const waves = [-2, -1, 0, 1, 2].map((index) => {
        const z = index * 0.056;
        const low = Math.abs(index) * 0.028;
        return createLoft(
            [
                { at: [0.128 - low, 0.092 - low * 0.35, z * 1.05 - 0.012], size: [0.01, 0.024] },
                { at: [0.098 - low, 0.158 - low * 0.8, z * 1.12], size: [0.03, 0.044] },
                { at: [-0.02, 0.192 - low, z * 1.2 + 0.018], size: [0.03, 0.048] },
                { at: [-0.13, 0.14 - low, z * 1.15 + 0.012], size: [0.03, 0.046] },
                { at: [-0.158, 0.045, z * 0.85], size: [0.024, 0.038] },
                // Tucked into the hair below.
                { at: [-0.16, -0.035, z * 0.6], size: [0.012, 0.024] },
            ],
            { up: [0.3, 1, index * 0.35], sides: 6, start: 0.015, end: 0.01 },
        );
    });
    const sides = [-1, 1].map((side) =>
        createLoft(
            [
                { at: [0.065, 0.062, side * 0.142], size: [0.008, 0.03] },
                { at: [-0.03, 0.015, side * 0.164], size: [0.022, 0.056] },
                { at: [-0.13, -0.045, side * 0.09], size: [0.016, 0.036] },
            ],
            { up: [0, 0.2, side], sides: 6, start: 0.02, end: 0.04 },
        ),
    );
    const ribbon = paintPlain(color(MIDNIGHT));
    const bow = [
        ...[-1, 1].map((side) =>
            createLoft(
                [
                    { at: [-0.185, -0.075, side * 0.01], size: [0.02, 0.014] },
                    { at: [-0.2, -0.06, side * 0.085], size: [0.055, 0.02] },
                    { at: [-0.19, -0.055, side * 0.13], size: [0.045, 0.014] },
                ],
                { up: [0, 1, 0], sides: 5, start: 0, end: 0.004 },
            ),
        ),
        createKnob([-0.195, -0.075, 0], 0.026),
    ];
    const tail = createLoft(
        [
            { at: [-0.07, -0.09, 0], size: [0.032, 0.034] },
            { at: [-0.11, -0.16, 0], size: [0.048, 0.055] },
            { at: [-0.12, -0.29, 0], size: [0.038, 0.046] },
            { at: [-0.15, -0.38, 0], size: [0.02, 0.024] },
        ],
        { up: [-1, 0.3, 0], sides: 6, start: 0.02, end: 0.07 },
    );
    return {
        head: [
            ...paintAll([cap, ...waves, ...sides]),
            ...bow.map((one) => paintShape(one, ribbon)),
        ],
        hair: paintAll([tail]),
    };
}

/** Cut as a crescent moon: short at the nape, with two long points ahead of the jaw, and night inside. */
function createTheirHair(): Hair {
    const night = paintPlain(color(MIDNIGHT));
    const cap = createUpright(
        [
            [-0.05, -0.075, 0.04, 0.11, 0.145],
            [0.04, -0.06, 0.07, 0.13, 0.163],
            [0.1, -0.055, 0.137, 0.13, 0.155],
            [0.145, -0.055, 0.135, 0.12, 0.13],
            [0.19, -0.06, 0.08, 0.08, 0.08],
        ],
        18,
        { start: 0.01, end: 0.012 },
    );
    const nape = createUpright(
        [
            [-0.165, -0.09, 0.02, 0.03, 0.06],
            [-0.1, -0.08, 0.04, 0.085, 0.11],
            [-0.03, -0.075, 0.04, 0.12, 0.15],
        ],
        12,
        { start: 0.01, end: 0 },
    );
    // Panels side by side, from the crown out and down, all of them from one temple to the other.
    const [count, open] = [15, 0.8];
    const panels = Array.from({ length: count }, (_, index) => {
        const around = open + (index / (count - 1)) * 2 * (Math.PI - open);
        const [ahead, aside] = [Math.cos(around), Math.sin(around)];
        /** From 0 at the nape to 1 at the temples. */
        const front = Math.abs(around - Math.PI) / (Math.PI - open);
        const long = front ** 1.8;
        const at = (out: number, y: number) =>
            [-0.05 + ahead * out * 0.95 - HAIR_ROOT[0], y - HAIR_ROOT[1], aside * out] as const;
        const [x, y, z] = at(0.195 - 0.045 * long, -0.1 - 0.21 * long);
        const panel = createLoft(
            [
                { at: at(0.09, 0.175), size: [0.014, 0.026] },
                { at: at(0.165, 0.115), size: [0.02, 0.044] },
                { at: at(0.193, 0.0), size: [0.022, 0.052] },
                { at: at(0.205, -0.06 - 0.05 * long), size: [0.022, 0.05 - 0.008 * long] },
                { at: [x + 0.055 * long, y, z], size: [0.012, 0.042 - 0.028 * long] },
            ],
            { up: [ahead, 0.15, aside], sides: 6, start: 0.01, end: 0.004 + 0.04 * long },
        );
        return paintShape(
            panel,
            (corner, normal, middle) =>
                normal.x * ahead + normal.z * aside < -0.1 && middle.y < 0.05
                    ? night(corner, normal, middle)
                    : paintHair(corner, normal, middle),
            0.05,
        );
    });
    return { head: [...paintAll([cap]), paintShape(nape, night)], hair: panels };
}

function createLook(build: PersonBuild, hair: Hair, isHers = false): PersonLook {
    return {
        build,
        skin: color(0xd9dcf4),
        under: {
            hips: () => paint.copy(LEGGINGS),
            thigh: () => paint.copy(LEGGINGS),
            shin: () => paint.copy(LEGGINGS),
            chest: (_corner, _normal, middle) =>
                middle.y < 0.42 ? paint.copy(LEGGINGS) : undefined,
        },
        hair: { ...hair, head: [createMask(), ...(hair.head ?? [])] },
        clothes: [
            // Hers was sewn on her.
            isHers ? createBodice() : { ...createBodice(0.009), isUsual: true },
            createSlippers(),
            getGarment('operaGloves', MIDNIGHT, 0xc3c9e8),
        ],
    };
}

/** Built when the first one appears, and shared by all of them. */
const share = (create: () => PersonLook) => {
    let look: PersonLook | undefined;
    return () => (look ??= create());
};

/** A crescent on her brow, where others would have eyes. It is all that looks back. */
function createCrescent(): THREE.BufferGeometry {
    const points = Array.from({ length: 7 }, (_, index) => {
        const part = index / 6;
        const angle = Math.PI * (0.95 + part * 1.1);
        const [y, z] = [0.045 + Math.sin(angle) * 0.042, Math.cos(angle) * 0.05];
        return {
            at: [0.181 - z * z * 3 - Math.max(0, y) * 0.12, y, z] as const,
            size: [0.006, 0.002 + 0.011 * Math.sin(part * Math.PI)] as const,
        };
    });
    return paintShape(
        createLoft(points, { up: [1, 0, 0], sides: 4, start: 0.004, end: 0.004 }),
        () => paint.setHex(0xeef2ff),
        0,
    );
}

/** As long as a forearm. It stands along y, its eye up. */
const createNeedle = (): THREE.BufferGeometry =>
    paintShape(
        createLoft(
            [
                { at: [0, -0.42, 0], size: [0.002, 0.002] },
                { at: [0, -0.1, 0], size: [0.011, 0.011] },
                { at: [0, 0.12, 0], size: [0.014, 0.011] },
                { at: [0, 0.17, 0], size: [0.024, 0.009] },
                { at: [0, 0.2, 0], size: [0.012, 0.007] },
            ],
            { up: [1, 0, 0], sides: 6, start: 0.02, end: 0.01 },
        ),
        () => paint.setHex(0xe8ecff),
        0,
    );

/** Her own needle, which she fights with unless she holds something else. */
const NEEDLE: Held = { grip: 'needle', second: [-0.09, 0, 0], behind: 0.2 };

/** For wherever nobody says how much of it she wears. */
const WHOLE_DRESS: DressView = { worn: 1, isChanged: false };

const target = new THREE.Vector3();
const mixInto = (hand: THREE.Vector3, x: number, y: number, z: number, part: number) =>
    hand.lerp(target.set(x, y, z), part);

/** Standing, she sways to a waltz that only she hears: one long beat and two short ones. */
function waltz(now: AtRest): void {
    const { clock, pace, left, right } = now;
    const beat = clock * 2.1;
    const rest = 1 - pace;
    mixInto(
        left,
        0.13,
        0.13 + 0.035 * Math.sin(beat),
        -0.36 - 0.03 * Math.cos(beat),
        0.55 + 0.35 * rest,
    );
    mixInto(right, 0.05, -0.03 + 0.012 * Math.sin(beat + 1), 0.31, 0.7);
    now.turn += Math.sin(beat / 2) * 0.09 * rest;
    now.look += Math.sin(beat / 2 + 0.6) * 0.12 * rest;
    now.bow += 0.05 + Math.sin(beat) * 0.02;
}

/** Moiré: someone without a face, in a dress of six ribbons that come and go. */
export const createDancerOf =
    (getLook: () => PersonLook, cut?: DressCut): CreateShape =>
    (_model, _radius, createMaterial) => {
        const painted = createMaterial(0xffffff);
        painted.vertexColors = true;
        const silk = createMaterial(0xffffff);
        weaveSilk(silk, 'sheer');
        const denseSilk = createMaterial(0xffffff);
        weaveSilk(denseSilk, 'dense');
        const bright = new THREE.MeshBasicNodeMaterial({ vertexColors: true });

        const needle = new THREE.Mesh(createNeedle(), bright);
        needle.userData['castsShadow'] = false;
        // It is made standing up, with its eye at the top, and weapons point ahead.
        needle.rotation.z = Math.PI / 2;
        const inHand = new THREE.Group();
        inHand.add(needle);
        const after = ({ right, hands }: Doing) => {
            const { mainHand } = hands.places;
            inHand.position.copy(right);
            inHand.quaternion.copy(mainHand.quaternion);
            inHand.scale.copy(mainHand.scale);
            // A weapon in that hand is what they strike with.
            inHand.visible = mainHand.visible && !hands.held.main;
        };
        const person = createPerson(getLook(), painted, { idle: waltz, after, own: NEEDLE });
        const { body, hips, legs, stance, handSpace, headParts, anchors } = person;
        handSpace.add(inHand);
        // Only someone without a face of their own needs one.
        if (!getLook().anatomy) {
            const crescent = new THREE.Mesh(createCrescent(), bright);
            crescent.userData['castsShadow'] = false;
            headParts.all.add(crescent);
        }

        // Thighs that slant back are in the way of silk all along, and not only where they end.
        const thighs = getLook().anatomy ? [0, 0.3, 0.55, 0.8] : [0];
        const along = legs.map(({ thigh, shin }) => [
            ...thighs.map((down) => ({ part: thigh, down, at: new THREE.Vector3() })),
            ...[0, 0.5, 1].map((down) => ({ part: shin, down, at: new THREE.Vector3() })),
        ]);
        const points = along.map((leg) => leg.map(({ at }) => at));
        const dress = createDress(hips, { sheer: silk, dense: denseSilk }, cut);
        person.addDrape(dress.points);

        return {
            body,
            materials: [painted, silk, denseSilk],
            anchors,
            headParts,
            sit: person.sit,
            getSweep: person.getSweep,
            aim: person.aim,
            getFeetDown: person.getFeetDown,
            hold: person.hold,
            sway(clock, step, flash, given, _health, dressed = WHOLE_DRESS) {
                person.sway(clock, step, flash, given);
                body.updateWorldMatrix(true, true);
                for (const { part, down, at } of along.flat())
                    at.set(0, -JOINTS.leg * down, 0).applyMatrix4(part.matrixWorld);
                dress.update(clock, step, dressed, stance.flare, body.position.y, points);
                person.settle();
            },
            wear(garments) {
                // Her own skirt stays, and takes the colour of what she wears instead of it.
                const worn = garments.find(({ slot }) => slot === 'legs');
                const dyed = worn?.cloth?.[0]?.paint(0, 2, false);
                dress.dye(dyed?.clone());
                person.wear(
                    garments.map((one) => ({
                        ...one,
                        cloth:
                            one === worn
                                ? []
                                : (one.cloth ?? []).map((spec) => tuckUnderPetals(spec, cut)),
                    })),
                );
            },
        };
    };

export const createDancer = createDancerOf(
    share(() => createLook(HER_BUILD, createHerHair(), true)),
);
export const createDancerMan = createDancerOf(share(() => createLook(HIS_BUILD, createHisHair())));
export const createDancerEnby = createDancerOf(
    share(() => createLook(THEIR_BUILD, createTheirHair())),
);
