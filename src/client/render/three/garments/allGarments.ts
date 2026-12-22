import type { GarmentName, WornModel } from '../../renderer.ts';
import type { Garment } from '../personShapes.ts';
import {
    createDeckBelt,
    createEmitterBelt,
    createFlaskBelt,
    createPouchBelt,
    createRopeBelt,
} from './beltGarments.ts';
import {
    createClimbingBoots,
    createClogs,
    createHeels,
    createLacedBoots,
    createRubberBoots,
    createRunners,
    createShoes,
    createSneakers,
    createSoftBoots,
} from './footGarments.ts';
import type { Dyes } from './garmentShapes.ts';
import { color, darken } from './garmentShapes.ts';
import {
    createFingerlessGloves,
    createGauntlets,
    createLongGloves,
    createMittens,
    createOperaGloves,
    createSleeveGarters,
    createWorkGloves,
} from './handGarments.ts';
import {
    createHitchedSkirt,
    createKneeSkirt,
    createPaddedTrousers,
    createPatchworkSkirt,
    createSplitSkirt,
    createTrousers,
    createWaders,
} from './legGarments.ts';
import {
    createApron,
    createCapedBodice,
    createGown,
    createJacket,
    createLongCoat,
    createSmock,
    createVest,
    createWaistcoat,
    createWiredVest,
} from './torsoGarments.ts';

/** How to sew each garment. Items choose one by name, and bring their colours. */
const GARMENTS: Readonly<Record<GarmentName, (dyes: Dyes) => Garment>> = {
    capedBodice: createCapedBodice,
    vest: createVest,
    wiredVest: createWiredVest,
    longCoat: createLongCoat,
    apron: createApron,
    splitSkirt: createSplitSkirt,
    patchworkSkirt: createPatchworkSkirt,
    trousers: createTrousers,
    lacedBoots: createLacedBoots,
    softBoots: createSoftBoots,
    sneakers: createSneakers,
    workGloves: createWorkGloves,
    longGloves: createLongGloves,
    mittens: createMittens,
    gauntlets: createGauntlets,
    deckBelt: createDeckBelt,
    ropeBelt: createRopeBelt,
    emitterBelt: createEmitterBelt,
    pouchBelt: createPouchBelt,
    flaskBelt: createFlaskBelt,
    waistcoat: createWaistcoat,
    jacket: createJacket,
    smock: createSmock,
    gown: createGown,
    sleeveGarters: createSleeveGarters,
    fingerlessGloves: createFingerlessGloves,
    operaGloves: createOperaGloves,
    paddedTrousers: createPaddedTrousers,
    waders: createWaders,
    kneeSkirt: createKneeSkirt,
    hitchedSkirt: createHitchedSkirt,
    shoes: createShoes,
    runners: createRunners,
    rubberBoots: createRubberBoots,
    heels: createHeels,
    clogs: createClogs,
    climbingBoots: createClimbingBoots,
};

const isGarment = (name: string): name is GarmentName => Object.hasOwn(GARMENTS, name);

/** Kept for the next one who wears the same in the same colours. */
const sewn = new Map<string, Garment>();

export function getGarment(name: GarmentName, main: number, trim?: number): Garment {
    const key = `${name}:${main}:${trim}`;
    const dyes = {
        main: color(main),
        trim: trim === undefined ? darken(color(main), 0.65) : color(trim),
    };
    const garment = sewn.get(key) ?? GARMENTS[name](dyes);
    sewn.set(key, garment);
    return garment;
}

/** Those of the things worn that take the shape of a body. */
export const getGarments = (worn: readonly WornModel[]): Garment[] =>
    worn.flatMap(({ name, color: main, trim }) =>
        isGarment(name) ? [getGarment(name, main, trim)] : [],
    );
