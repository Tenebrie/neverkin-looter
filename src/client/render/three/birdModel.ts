import * as THREE from 'three/webgpu';
import type { PlainActorModel } from '../../../sim/models.ts';
import type { CreateShape } from './actorModels.ts';
import { createArms, createSleeve } from './birdArms.ts';
import { createFan, createPlumes, createQuills, createTucked, growCrest } from './birdCrest.ts';
import { createGaze } from './birdGaze.ts';
import { createCirclet, createCollar, createHead, HAT_SEAT, HEAD_AT } from './birdHead.ts';
import {
    BARE_FROM,
    createShank,
    createThigh,
    createThighFeathers,
    growTalons,
    paintScales,
} from './birdLegs.ts';
import { growNeck } from './birdNeck.ts';
import type { BirdEyes, Plumage } from './birdPlumage.ts';
import { BIRD_GAIT } from './birdToes.ts';
import { CLAW, color } from './birdPlumage.ts';
import { growTail } from './birdTail.ts';
import { growWings } from './birdWings.ts';
import { createBodice, createDancerOf } from './dancerModel.ts';
import { getGarment } from './garments/allGarments.ts';
import { createUpright } from './loftShapes.ts';
import type { PersonBuild } from './personBuild.ts';
import { getTorso } from './personBuild.ts';
import { createPerson } from './personModel.ts';
import type { Garment, PersonLook } from './personShapes.ts';
import { createWitchOf } from './witchModel.ts';

// People who are birds: a raptor's head, wings folded behind the arms, a long tail, and talons. They share everything
// else with humans, so they fight and dress as those do.

const paint = new THREE.Color();

export const SECRETARY: Plumage = {
    ...{ pale: color(0xddd6cd), main: color(0x9b979a), dark: color(0x1c1b25) },
    ...{ thighs: color(0x1b1a22), legs: color(0xc9786a), hands: color(0x35313a) },
    beak: { root: color(0xdf8a34), tip: color(0x8d8a90) },
    ...{ lids: color(0xcd7c5c), iris: color(0x5a3320), raptorIris: color(0xf08a1e) },
    face: { kind: 'shadowed', brow: CLAW },
    ...{ crown: color(0xcfc8c1), nape: color(0xb1aaa8) },
    shimmer: [color(0x2b2a3c), color(0x5f6f9e), color(0xb9c6ee)],
    crest: createQuills(color(0x1c1b25), color(0xe2dcd3)),
};
export const GYRFALCON: Plumage = {
    ...{ pale: color(0xe4deea), main: color(0xb9adc6), dark: color(0x4a4258) },
    ...{ thighs: color(0xb9adc6), legs: color(0xb3a5bb), hands: color(0x53495f) },
    beak: { root: color(0x9ab2c0), tip: color(0x23212b) },
    ...{ lids: color(0x8d72a6), iris: color(0x8d7f86), raptorIris: color(0xe6b83a) },
    face: { kind: 'streaked', streaks: color(0x4f465f) },
    ...{ crown: color(0xa698b8), nape: color(0xbcb0ca) },
    shimmer: [color(0x7d6a96), color(0xa98fd6), color(0xe6d6ff)],
    isSpeckled: true,
    crest: createFan(color(0xb9a6d0), color(0x3d3350)),
    jewel: () => createCirclet(color(0xe3dcc4)),
};
export const HAWK: Plumage = {
    ...{ pale: color(0xe2dbd0), main: color(0x474a60), dark: color(0x20212e) },
    ...{ thighs: color(0x2a2b3a), legs: color(0x7d766f), hands: color(0x2c2d3a) },
    beak: { root: color(0x34343f), tip: color(0x14141a) },
    ...{ lids: color(0x2b2c39), iris: color(0x5c4334), raptorIris: color(0xc8341f) },
    face: { kind: 'capped', edge: color(0x1b1c27) },
    ...{ crown: color(0x474a62), nape: color(0x3d4056) },
    shimmer: [color(0x24352f), color(0x3f7f5f), color(0xb4d68a)],
    crest: createPlumes(color(0x3d4056), color(0x74788e)),
};

/** A head taller than a human, and narrower all over. */
const HER_BUILD: PersonBuild = {
    ...{ size: 1.24, shoulders: 0.78, waist: 0.72, hips: 0.72 },
    ...{ belly: 0.95, depth: 0.76 },
};
/** A human's up to the shoulders. The neck has a way of its own, see `growNeck`. */
const createChest = (build: PersonBuild) =>
    createUpright(
        getTorso(build).chest.filter(([y]) => y < 0.57),
        10,
        { start: 0, end: 0 },
    );

function createLook(plumage: Plumage, clothes: readonly Garment[], eyes: BirdEyes): PersonLook {
    const { pale, main, thighs, legs, hands, crest, jewel } = plumage;
    const paintScale = paintScales(legs);
    return {
        build: HER_BUILD,
        skin: pale,
        anatomy: {
            createHead: () => createHead(plumage, eyes),
            limbs: {
                chest: createChest(HER_BUILD),
                thigh: createThigh(false),
                shin: createShank(),
                ...createArms(),
            },
            down: {
                upperArm: createSleeve(plumage, false),
                lowerArm: createSleeve(plumage, true),
                thigh: createThighFeathers(thighs),
            },
            full: { thigh: createThigh(true) },
            posture: {
                crouch: 0.072,
                apart: 0.024,
                back: 0.05,
                lean: 0.3,
                swing: 0.45,
                handBehind: 0.24,
                // The leg on the side of her weapon is ahead, as that of a fencer.
                atEase: {
                    ...{ carries: -1, over: 0.08, lower: 0.04 },
                    ...{ hips: 0.12, shoulders: 0.18, proud: 0.12 },
                    free: { ahead: 0.11, out: 0.11, heel: 0.08 },
                },
                gait: BIRD_GAIT,
            },
            head: HEAD_AT,
            hat: HAT_SEAT,
            createGaze,
            growFoot: growTalons(plumage),
            grow(places, material) {
                const tail = growTail(plumage, places.pelvis, material);
                const moveWings = growWings(plumage, places, material, tail.edges);
                const bendNeck = growNeck(plumage, places, material);
                const moveCrest = growCrest(crest, places.crest, material);
                return (now) => {
                    bendNeck(now.torso);
                    moveCrest(now);
                    tail.move(now);
                    moveWings(now);
                };
            },
        },
        under: {
            hips: () => paint.copy(thighs),
            chest: (_corner, _normal, middle) => paint.copy(middle.x < -0.03 ? main : pale),
            thigh: (corner, normal, middle) =>
                middle.y > BARE_FROM ? paint.copy(thighs) : paintScale(corner, normal, middle),
            shin: paintScale,
            upperArm: () => paint.copy(main),
            lowerArm: (_corner, _normal, middle) => paint.copy(middle.y > 0.08 ? hands : main),
        },
        hair: {
            chest: [createCollar(plumage)],
            crest: jewel?.() ?? [],
            tuckedHair: createTucked(crest),
        },
        clothes,
    };
}

/** Built when the first one appears, and shared by all of them. */
const share = (create: () => PersonLook) => {
    let look: PersonLook | undefined;
    return () => (look ??= create());
};

/** How far a raised crest reaches over the rest of them, in metres. */
const CREST = 0.35;

/** Someone who has either kind of eyes, by what their model says. Each look is built when the first one appears. */
function createBirdOf(
    plumage: Plumage,
    getClothes: () => readonly Garment[],
    createBodyOf: (getLook: () => PersonLook) => CreateShape,
): CreateShape<PlainActorModel> {
    const createWith = (eyes: BirdEyes) =>
        createBodyOf(share(() => createLook(plumage, getClothes(), eyes)));
    const bodies = { lifelike: createWith('lifelike'), raptor: createWith('raptor') };
    return (model, ...given) => ({
        ...bodies[model.eyes ?? 'raptor'](model, ...given),
        crest: CREST,
    });
}

export const createBirdDancer = createBirdOf(
    SECRETARY,
    () => [{ ...createBodice(0.009), isUsual: true }],
    (getLook) =>
        createDancerOf(getLook, {
            // Short enough for everyone to see what she stands on.
            waist: [0.092, 0.112],
            length: 0.49,
            drape: { above: 0.16, wide: 0.3, from: 0.55, all: 0.7 },
        }),
);
export const createBirdHexdealer = createBirdOf(
    GYRFALCON,
    () => [
        getGarment('capedBodice', 0x4b3a5c, 0x94743f),
        getGarment('splitSkirt', 0x4b3a5c, 0x94743f),
        getGarment('deckBelt', 0x33261f, 0x74434f),
    ],
    createWitchOf,
);
/** The same garment with less cloth hanging from it, so that one sees what they stand on. */
const shorten = (garment: Garment, by: number): Garment => ({
    ...garment,
    cloth: (garment.cloth ?? []).map((sheet) => {
        const top = sheet.rows[0]?.y ?? 0;
        return {
            ...sheet,
            rows: sheet.rows.map((row) => ({ ...row, y: top - (top - row.y) * by })),
        };
    }),
});

export const createBirdWarden = createBirdOf(
    HAWK,
    () => [
        getGarment('capedBodice', 0x36503f, 0x8a7443),
        shorten(getGarment('kneeSkirt', 0x36503f, 0x8a7443), 0.76),
    ],
    (getLook) => (_model, _radius, createMaterial) => {
        const painted = createMaterial(0xffffff);
        painted.vertexColors = true;
        return { ...createPerson(getLook(), painted), materials: [painted] };
    },
);
