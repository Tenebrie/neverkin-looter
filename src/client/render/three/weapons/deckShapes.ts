import type * as THREE from 'three/webgpu';
import type { WornModel } from '../../renderer.ts';
import {
    BRASS,
    color,
    createBlock,
    darken,
    paintPlain,
    SQUARE,
} from '../garments/garmentShapes.ts';
import { createKnob, createLoft, mergeShapes, paintShape } from '../loftShapes.ts';
import type { WeaponShape } from './weaponParts.ts';

/** Tall cards, held by their lower ends: how far they reach from the hand, and half of how wide they are. */
const CARD = { from: -0.055, to: 0.27, half: 0.078 };
const CARDS = 5;

/** A plate with its corners cut off, `inset` smaller all around, along x and with its face to either side. */
function createCardPlate(inset: number, thick: number, one: THREE.Color): THREE.BufferGeometry {
    const [from, to] = [CARD.from + inset, CARD.to - inset];
    const half = CARD.half - inset;
    const cut = 0.022;
    return paintShape(
        createLoft(
            [
                [from, half - cut],
                [from + cut, half],
                [to - cut, half],
                [to, half - cut],
            ].map(([x = 0, wide = 0]) => ({
                at: [x, 0, 0] as const,
                size: [wide * Math.SQRT2, thick * Math.SQRT2] as const,
            })),
            { angles: SQUARE, start: 0, end: 0 },
        ),
        paintPlain(one, 0.15),
    );
}

/** A flat mark that shows on both faces, `corners` around a middle `x` along the card. */
const createMark = (
    [x, y]: readonly [number, number],
    [long, wide]: readonly [number, number],
    one: THREE.Color,
    sides = 4,
) =>
    paintShape(
        createLoft(
            [
                { at: [x, y, -0.0062], size: [wide, long] },
                { at: [x, y, 0.0062], size: [wide, long] },
            ],
            { sides, start: 0, end: 0 },
        ),
        paintPlain(one, 0),
        0,
    );

/**
 * One card of a dead screen by itself, as in a tarot deck, but with a light of its own. It stands along y, around its
 * middle, with a face to either side along x.
 */
export function createScreenCard(hex: number): {
    body: THREE.BufferGeometry;
    shine: THREE.BufferGeometry;
} {
    const [light, glass] = [color(hex), color(0x1b2030)];
    const middle = (CARD.from + CARD.to) / 2;
    const [top, bottom] = [CARD.to - 0.04, CARD.from + 0.04];
    const stand = (shape: THREE.BufferGeometry) =>
        shape
            .translate(-middle, 0, 0)
            .rotateZ(Math.PI / 2)
            .rotateY(Math.PI / 2)
            .scale(1, 0.84, 0.84);
    return {
        body: stand(
            mergeShapes([
                createCardPlate(0, 0.0036, color(0x9a7350)),
                createCardPlate(0.011, 0.005, glass),
                // A pane within the pane, where the sign is.
                createCardPlate(0.024, 0.0056, darken(glass, 1.7)),
            ]),
        ),
        shine: stand(
            mergeShapes([
                createMark([middle, 0], [0.052, 0.034], light),
                createMark([middle + 0.075, 0], [0.018, 0.012], light),
                createMark([middle - 0.075, 0], [0.018, 0.012], light),
                ...[top, bottom].flatMap((x) =>
                    [-1, 1].map((side) =>
                        createMark([x, side * 0.045], [0.009, 0.009], darken(light, 0.7)),
                    ),
                ),
            ]),
        ),
    };
}

interface DeckLook {
    glass: THREE.Color;
    edge: THREE.Color;
    ribbon: THREE.Color;
    /** What shines on every card. The one on top has the most to say. */
    marks: (index: number) => THREE.BufferGeometry[];
    /** What hangs from the ribbon. */
    hanging: readonly THREE.BufferGeometry[];
}

const createDeck = ({ glass, edge, ribbon, marks, hanging }: DeckLook): WeaponShape => ({
    // Tied around where the hand is, so that they can still spread.
    body: mergeShapes([
        createBlock([-0.012, 0, 0], [0.022, 0.166, 0.075], ribbon),
        createBlock([0.008, 0.02, 0.036], [0.026, 0.05, 0.012], darken(ribbon, 1.2), [0, 0, 0.5]),
        ...hanging,
    ]),
    fan: {
        angle: 1.5,
        cards: Array.from({ length: CARDS }, (_, index) => ({
            body: mergeShapes([
                createCardPlate(0, 0.0036, edge),
                createCardPlate(0.011, 0.005, darken(glass, 1 + (index % 2) * 0.35)),
            ]),
            shine: mergeShapes(marks(index)),
        })),
    },
});

/** Cut from the glass of dead screens, in worn copper, and tied with a frayed ribbon. */
export const createTarotDeck = ({ color: hex, trim = 0x9a7350 }: WornModel): WeaponShape => {
    const rose = color(0xb06a92);
    const pixels = [color(0x3fd0b0), color(0x7a8cf0), color(0x3fd0b0)];
    const ribbon = color(0xa08468);
    return createDeck({
        ...{ glass: color(hex), edge: color(trim), ribbon },
        marks: (index) => [
            createMark([0.17, 0], [0.026, 0.017], rose),
            createMark([0.115, 0], [0.018, 0.012], rose),
            createMark([0.215, 0], [0.012, 0.008], rose),
            // Something still flickers in a corner of each.
            createMark(
                [0.045 + (index % 3) * 0.075, index % 2 ? 0.042 : -0.042],
                [0.016, 0.012],
                pixels[index % 3] ?? rose,
                3,
            ),
        ],
        hanging: [
            createBlock([-0.05, -0.1, 0.03], [0.09, 0.03, 0.006], ribbon, [0, 0, 0.9]),
            createBlock(
                [-0.045, -0.085, 0.012],
                [0.07, 0.026, 0.006],
                darken(ribbon, 0.8),
                [0, 0, 1.3],
            ),
        ],
    });
};

/** Black mirrors with thick gilded edges, a sun and an eye, on a cord of purple silk with a tassel. */
export const createGildedArcana = ({ color: hex, trim = 0xc8963c }: WornModel): WeaponShape => {
    const gold = color(0xe8b860);
    const violet = color(0x8a4ad8);
    const silk = color(0x5a2f8a);
    return createDeck({
        ...{ glass: color(hex), edge: color(trim), ribbon: silk },
        marks: (index) => [
            createMark([0.15, 0], [0.034, 0.034], index % 2 ? violet : gold, 8),
            createMark([0.225, 0], [0.012, 0.016], gold, 3),
            createMark([0.07, 0], [0.01, 0.028], index % 2 ? gold : violet),
        ],
        hanging: [
            createBlock([-0.04, -0.095, 0.02], [0.07, 0.012, 0.012], silk, [0, 0, 1.1]),
            paintShape(createKnob([-0.06, -0.135, 0.02], 0.016), paintPlain(darken(BRASS, 1.4))),
            createBlock(
                [-0.075, -0.175, 0.02],
                [0.075, 0.03, 0.026],
                darken(silk, 1.25),
                [0, 0, 1.2],
            ),
        ],
    });
};
