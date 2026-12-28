import * as THREE from 'three/webgpu';
import type { CreateShape } from './actorModels.ts';
import { ramp } from './loftShapes.ts';
import type { AtRest } from './personModel.ts';
import { createPerson } from './personModel.ts';
import { getGarment } from './garments/allGarments.ts';
import type { PersonBuild } from './personBuild.ts';
import type { Cover, PersonLook } from './personShapes.ts';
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

/** Striped stockings, and the clothes that a witch comes in. */
function createLook(build: PersonBuild, hair: Hair): PersonLook {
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

const getHerLook = share(() => createLook(HER_BUILD, createHerHair()));
const getHisLook = share(() => createLook(HIS_BUILD, createHisHair()));
const getTheirLook = share(() => createLook(THEIR_BUILD, createTheirHair()));
export const createWitch = createWitchOf(getHerLook);
export const createWitchMan = createWitchOf(getHisLook);
export const createWitchEnby = createWitchOf(getTheirLook);
export const createHumanWarden = createCardlessOf(getHerLook);
export const createHumanWardenMan = createCardlessOf(getHisLook);
export const createHumanWardenEnby = createCardlessOf(getTheirLook);
