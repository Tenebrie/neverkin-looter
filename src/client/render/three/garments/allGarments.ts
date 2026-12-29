import type { GarmentName, WornView } from '../../renderer.ts';
import {
    createBarding,
    createBaskets,
    createCableSaddle,
    createCaparison,
    createFalconPerch,
    createHiveSaddle,
    createStarCaparison,
    createPanniers,
    createPortableBar,
    createRidingSaddle,
    createSignalSaddle,
    createTankSaddle,
    createWeatherSaddle,
} from './beastGarments.ts';
import {
    createHoofCovers,
    createHoofGuards,
    createHoofJesses,
    createHoofRibbons,
    createHoofSocks,
    createHoofSpikes,
    createHoofWraps,
} from './hoofGarments.ts';
import type { Garment } from '../personShapes.ts';
import {
    createDeckBelt,
    createEmitterBelt,
    createFlaskBelt,
    createLanternBelt,
    createPouchBelt,
    createRopeBelt,
    createSashBelt,
    createWeightBelt,
} from './beltGarments.ts';
import {
    createClimbingBoots,
    createClogs,
    createHeels,
    createLacedBoots,
    createLacedKneeBoots,
    createLeadBoots,
    createRubberBoots,
    createRunners,
    createShoes,
    createSneakers,
    createSoftBoots,
} from './footGarments.ts';
import type { Dyes } from './garmentShapes.ts';
import { color, darken } from './garmentShapes.ts';
import {
    createDivingGloves,
    createFalconryGlove,
    createFingerlessGloves,
    createGauntlets,
    createLongGloves,
    createMittens,
    createOperaGloves,
    createSleeveGarters,
    createWeldingGauntlets,
    createWorkGloves,
} from './handGarments.ts';
import {
    createHitchedSkirt,
    createJodhpurs,
    createKneeSkirt,
    createPaddedTrousers,
    createPatchworkSkirt,
    createSplitSkirt,
    createStarSkirt,
    createStripedTrousers,
    createTrousers,
    createWaders,
} from './legGarments.ts';
import {
    createDivingSuit,
    createApronCoat,
    createFeatheredCoat,
    createFlightJacket,
    createQuiltedCoat,
    createStarMantle,
    createUniformCoat,
} from './laterTorsoGarments.ts';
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
    hoofCovers: createHoofCovers,
    hoofWraps: createHoofWraps,
    hoofGuards: createHoofGuards,
    hoofRibbons: createHoofRibbons,
    hoofSocks: createHoofSocks,
    hoofSpikes: createHoofSpikes,
    panniers: createPanniers,
    baskets: createBaskets,
    portableBar: createPortableBar,
    cableSaddle: createCableSaddle,
    ridingSaddle: createRidingSaddle,
    barding: createBarding,
    caparison: createCaparison,
    starCaparison: createStarCaparison,
    divingGloves: createDivingGloves,
    uniformCoat: createUniformCoat,
    starMantle: createStarMantle,
    divingSuit: createDivingSuit,
    flightJacket: createFlightJacket,
    stripedTrousers: createStripedTrousers,
    starSkirt: createStarSkirt,
    jodhpurs: createJodhpurs,
    lanternBelt: createLanternBelt,
    weightBelt: createWeightBelt,
    leadBoots: createLeadBoots,
    signalSaddle: createSignalSaddle,
    tankSaddle: createTankSaddle,
    weatherSaddle: createWeatherSaddle,
    apronCoat: createApronCoat,
    quiltedCoat: createQuiltedCoat,
    weldingGauntlets: createWeldingGauntlets,
    hiveSaddle: createHiveSaddle,
    featheredCoat: createFeatheredCoat,
    sashBelt: createSashBelt,
    falconryGlove: createFalconryGlove,
    lacedKneeBoots: createLacedKneeBoots,
    hoofJesses: createHoofJesses,
    falconPerch: createFalconPerch,
};

export const GARMENT_NAMES = Object.keys(GARMENTS) as GarmentName[];
const isGarment = (name: string): name is GarmentName => Object.hasOwn(GARMENTS, name);

/** Kept for the next one who wears the same in the same colours. */
const sewn = new Map<string, Garment>();

export function getGarment(name: GarmentName, main: number, trim?: number): Garment {
    const key = `${name}:${main}:${trim}`;
    const dyes = {
        main: color(main),
        trim: trim === undefined ? darken(color(main), 0.65) : color(trim),
    };
    const garment = sewn.get(key) ?? { ...GARMENTS[name](dyes), isUsual: true };
    sewn.set(key, garment);
    return garment;
}

/** Those of the things worn that take the shape of a body. */
export const getGarments = (worn: readonly WornView[]): Garment[] =>
    worn.flatMap(({ name, color: main, trim, slot }) =>
        isGarment(name) ? [{ ...getGarment(name, main, trim), place: slot }] : [],
    );
