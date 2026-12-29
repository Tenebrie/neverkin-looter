import * as THREE from 'three/webgpu';
import { createDryadOf } from './dryadModel.ts';
import type { AntleredLook, Hide } from './dryadLooks.ts';
import { HANGING, HER_LOOK, HIS_LOOK, THEIR_LOOK } from './dryadLooks.ts';
import type { EyeColors } from './eyes.ts';
import { getGarment } from './garments/allGarments.ts';
import type { PersonLook } from './personShapes.ts';
import { BROW_COLOR, createHerHair, createHisHair, createTheirHair } from './witchHair.ts';

// The Hexdealer on four legs: a doe the colour of ash, with the hair, the stockings and the cards of the others.

const color = (hex: number) => new THREE.Color(hex);
const ASH = color(0x86705f);
const SOOT = color(0x3a2d33);
const LINEN = color(0xb8ab98);
const PLUM = 0x4b3a5c;
const BRASS = 0x94743f;

const HIDE: Hide = {
    coat: {
        ...{ fur: ASH, dark: SOOT, under: LINEN, rump: LINEN },
        socks: [LINEN, color(0x43324d)],
        isSpotted: true,
    },
    skin: color(0xc89a7a),
    bark: color(PLUM),
    tip: color(0xc9a4ff),
};

/** The violet of her antlers. */
export const DEER_WITCH_COLORS: EyeColors = {
    dark: color(0x140d16),
    iris: color(0x5a3390),
    lid: color(0x8f6455),
};

/** The build and the antlers of a dryad, and a head of copper hair instead of leaves. */
const createLook = (
    { build, antlers, eyes }: AntleredLook,
    createHair: () => PersonLook['hair'],
): AntleredLook => ({
    ...{ build, antlers, hide: HIDE },
    eyes: { cut: eyes.cut, colors: DEER_WITCH_COLORS, brow: BROW_COLOR },
    clothes: [getGarment('capedBodice', PLUM, BRASS), getGarment('deckBelt', 0x33261f, 0x74434f)],
    crown: () => {
        const { head = [], crest = [] } = createHair();
        return [...head, ...crest];
    },
    // It is laid out as it hangs, and turned back to where it swings from.
    hair: () => createHair().hair?.map((lock) => lock.clone().rotateZ(-HANGING)) ?? [],
});

const cards = { hasCards: true };
export const createWitchDeer = createDryadOf(createLook(HER_LOOK, createHerHair), cards);
export const createWitchDeerMan = createDryadOf(createLook(HIS_LOOK, createHisHair), cards);
export const createWitchDeerEnby = createDryadOf(createLook(THEIR_LOOK, createTheirHair), cards);
