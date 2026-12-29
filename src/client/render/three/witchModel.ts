import * as THREE from 'three/webgpu';
import type { CreateShape } from './actorModels.ts';
import { ramp } from './loftShapes.ts';
import type { AtRest } from './personModel.ts';
import { createPerson } from './personModel.ts';
import { getGarment } from './garments/allGarments.ts';
import type { PersonBuild } from './personBuild.ts';
import type { BrowCut, EyeCut } from './eyes.ts';
import { createBrows, createEyes } from './eyes.ts';
import type { Cover, PersonLook } from './personShapes.ts';
import { getPersonFace } from './personShapes.ts';
import { createFloatingCards } from './floatingCards.ts';
import { createHerHair, createHisHair, createTheirHair } from './witchHair.ts';

/** Muted colours: the light around her brings the rest, see docs/artDirection.md. */
const color = (hex: number) => new THREE.Color(hex);
const PLUM = 0x4b3a5c;
const BRASS = 0x94743f;
const BLOUSE = color(0xb9ab96);
const SHORTS = color(0x2b2134);
const STRIPES = [color(0xb8ab98), color(0x43324d)] as const;
const paint = new THREE.Color();

type Hair = PersonLook['hair'];

const HER_BUILD = { size: 1.06, shoulders: 1, waist: 1, hips: 1, belly: 1 };
const HIS_BUILD = { size: 1.12, shoulders: 1.17, waist: 1.1, hips: 0.92, belly: 0.98 };
const THEIR_BUILD = { size: 1.03, shoulders: 1.06, waist: 1.04, hips: 0.96, belly: 1 };

/** Smaller than a deer's, level and wide open. */
const HER_EYES: EyeCut = {
    ...{ around: 0.42, y: 0.004, half: 0.029, top: 0.025, bottom: 0.021, tilt: -0.03 },
    ...{ iris: 0.021, rise: 0.001, glint: 0.007 },
    lid: { inner: 1, outer: 0.84 },
    line: 0.0045,
};
const HIS_EYES: EyeCut = {
    ...HER_EYES,
    ...{ half: 0.028, top: 0.022, bottom: 0.019, iris: 0.019 },
    lid: { inner: 0.92, outer: 0.76 },
};
const THEIR_EYES: EyeCut = {
    ...HER_EYES,
    ...{ half: 0.03, top: 0.026, bottom: 0.022, iris: 0.022 },
    lid: { inner: 1, outer: 0.8 },
};
const BROW: BrowCut = {
    points: [
        [-0.024, 0.045],
        [0.01, 0.05],
        [0.04, 0.038],
    ],
    thick: 0.009,
};
const BROW_COLOR = color(0x4a2417);
/** The Hexdealer's are green as felt, and the Warden's grey as a river. */
export const HUMAN_IRIS = { hexdealer: color(0x33241f), warden: color(0x2c2a33) };

const createFace = (cut: EyeCut, iris: THREE.Color): THREE.BufferGeometry[] => [
    ...createEyes(getPersonFace(), cut, {
        dark: color(0x1c1218),
        iris,
        lid: color(0x96694f),
    }),
    ...createBrows(getPersonFace(), cut, BROW, BROW_COLOR),
];

/** Striped stockings, and the clothes that a witch comes in. */
function createLook(build: PersonBuild, hair: Hair, cut: EyeCut, iris: THREE.Color): PersonLook {
    // Striped, one ring of the leg after the other.
    const paintStocking =
        (offset: number): Cover =>
        (_corner, normal, middle) => {
            const stripe = STRIPES[(Math.floor((offset - middle.y) / 0.085) & 1) as 0 | 1];
            return paint.copy(stripe).multiplyScalar(1 - 0.25 * ramp(normal.y, 0, -0.8));
        };
    const stocking = paintStocking(0);
    return {
        build,
        skin: color(0xc89a7a),
        eyes: createFace(cut, iris),
        under: {
            // Shorts, and a blouse with sleeves down to the wrist.
            hips: () => paint.copy(SHORTS),
            chest: (_corner, _normal, middle) => (middle.y < 0.55 ? paint.copy(BLOUSE) : undefined),
            upperArm: () => paint.copy(BLOUSE),
            lowerArm: (_corner, _normal, middle) =>
                middle.y < 0.1 ? paint.copy(BLOUSE) : undefined,
            thigh: (corner, normal, middle) =>
                middle.y > -0.13 ? paint.copy(SHORTS) : stocking(corner, normal, middle),
            shin: paintStocking(0.43),
        },
        hair,
        clothes: [
            getGarment('capedBodice', PLUM, BRASS),
            getGarment('splitSkirt', PLUM, BRASS),
            getGarment('lacedBoots', 0x3a2b23, 0x5a4435),
            getGarment('deckBelt', 0x33261f, 0x74434f),
        ],
    };
}

/** Built when the first one appears, and shared by all of them. */
const share = (create: () => PersonLook) => {
    let look: PersonLook | undefined;
    return () => (look ??= create());
};

/** The Hexdealer: a person whose left hand holds cards that float, and whose right hand deals them. */
export const createWitchOf =
    (getLook: () => PersonLook): CreateShape =>
    (_model, _radius, createMaterial) => {
        const painted = createMaterial(0xffffff);
        painted.vertexColors = true;
        const cards = createFloatingCards(createMaterial);

        const idle = ({ clock, pace, left }: AtRest) => {
            // Her left palm is up in front of her, under her cards.
            cards.palm.set(0.27 - pace * 0.03, 0.27 + Math.sin(clock * 1.7) * 0.005, -0.2);
            left.copy(cards.palm);
        };
        const { handSpace, ...person } = createPerson(getLook(), painted, {
            idle,
            after: cards.update,
            isLeftBusy: true,
        });
        handSpace.add(cards.object);
        return { ...person, materials: [painted, ...cards.materials] };
    };

/** The same people without any cards, for a class that has no look of its own on this body yet. */
const createCardlessOf =
    (getLook: () => PersonLook): CreateShape =>
    (_model, _radius, createMaterial) => {
        const painted = createMaterial(0xffffff);
        painted.vertexColors = true;
        return { ...createPerson(getLook(), painted), materials: [painted] };
    };

const shareLooks = (iris: THREE.Color) => ({
    hers: share(() => createLook(HER_BUILD, createHerHair(), HER_EYES, iris)),
    his: share(() => createLook(HIS_BUILD, createHisHair(), HIS_EYES, iris)),
    theirs: share(() => createLook(THEIR_BUILD, createTheirHair(), THEIR_EYES, iris)),
});
const [hexdealer, warden] = [shareLooks(HUMAN_IRIS.hexdealer), shareLooks(HUMAN_IRIS.warden)];
export const createWitch = createWitchOf(hexdealer.hers);
export const createWitchMan = createWitchOf(hexdealer.his);
export const createWitchEnby = createWitchOf(hexdealer.theirs);
export const createHumanWarden = createCardlessOf(warden.hers);
export const createHumanWardenMan = createCardlessOf(warden.his);
export const createHumanWardenEnby = createCardlessOf(warden.theirs);
