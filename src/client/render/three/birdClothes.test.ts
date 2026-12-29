import { describe, expect, it, vi } from 'vitest';
import type { GarmentName } from '../renderer.ts';
import { GARMENT_NAMES, getGarment } from './garments/allGarments.ts';
import { BIRDS, createBird, live, MOVING } from './testBirds.ts';

// Whether the tail and the wings of the bird people stay over their clothes, whatever they wear and do.

// Nobody here looks at her neck or her crest. `birdNeck.test.ts` and `birdHead.test.ts` test those.
vi.mock('./birdNeck.ts', () => ({ growNeck: () => () => {} }));
vi.mock('./birdCrest.ts', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    growCrest: () => () => {},
}));

/** Whatever hangs from the hips of a person, by itself, and some of it over each other. */
const OUTFITS: readonly (readonly GarmentName[])[] = [
    [],
    ...GARMENT_NAMES.filter((name) => {
        const { cloth, slot } = getGarment(name, 0x808080);
        return cloth && slot !== 'back';
    }).map((name) => [name]),
    ['longCoat', 'patchworkSkirt'],
    ['uniformCoat', 'starSkirt', 'pouchBelt'],
    ['gown', 'hitchedSkirt', 'ropeBelt'],
];

function expectNothingCrossed({ under, cut, wings, legs, poke }: ReturnType<typeof live>): void {
    expect(under, 'clothes over tail or wings').toBeLessThan(0.03);
    expect(cut, 'clothes through tail or wings').toBeLessThan(0.025);
    expect(wings, 'wings through the tail').toBeLessThan(0.02);
    expect(legs, 'legs through tail or wings').toBeLessThan(0.02);
    // Silk is short and light, and in a run a sudden turn takes it across a leg for a frame or two.
    expect(poke, 'legs through clothes').toBeLessThan(0.1);
}

describe.each(BIRDS)('%s', (name) => {
    it.each(Object.keys(MOVING))('keeps clothes, tail, wings and legs apart while %s', (way) => {
        expectNothingCrossed(live(createBird(name, []), way, 2.2));
    });
});

it.each(OUTFITS.map((garments) => ({ garments, worn: garments.join(', ') || 'their own' })))(
    'does so in $worn',
    ({ garments }) => {
        for (const way of ['turning around before she has turned', 'turning around in a run'])
            expectNothingCrossed(live(createBird('birdWarden', garments), way, 1.1));
    },
);
