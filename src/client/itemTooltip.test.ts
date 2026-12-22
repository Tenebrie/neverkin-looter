import { expect, it } from 'vitest';
import type { SlotDef } from '../sim/items.ts';
import { describeFit, placeCompared, placeItemTooltip } from './itemTooltip.ts';

const slot = (
    name: string,
    label: string,
    takes: string,
    itemNames?: readonly string[],
): SlotDef => ({
    name,
    label,
    takes,
    ...(itemNames && { itemNames }),
    at: { x: 0, y: 0 },
    size: { width: 1, height: 1 },
});
const inHand = ['One-Handed', 'Two-Handed'];
const body = {
    slots: [
        slot('front', 'Hooves', 'hooves'),
        slot('hind', 'Hooves', 'hooves'),
        slot('left', 'Left Hand', 'weapon', inHand),
        slot('right', 'Right Hand', 'weapon', inHand),
        slot('ear', 'Left Ear', 'ring'),
        slot('nose', 'Nose', 'ring'),
    ],
};
const otherBody = {
    slots: [
        slot('head', 'Hat', 'head'),
        slot('legs', 'Legs', 'legs'),
        slot('skirt', 'Skirt', 'legs'),
        slot('hand', 'Hand', 'weapon'),
    ],
};
const bodies = [body, otherBody];

it('names slots of the same label once', () => {
    expect(describeFit({ wornOn: 'hooves' }, body, bodies)).toEqual({
        text: 'Hooves',
        fits: true,
    });
});

it('names what goes in several slots as those say, by how many it fills, and otherwise each of them', () => {
    const nameOf = (def: Parameters<typeof describeFit>[0]) => describeFit(def, body, bodies).text;
    expect(nameOf({ wornOn: 'weapon' })).toBe('One-Handed');
    expect(nameOf({ wornOn: 'weapon', fills: 2 })).toBe('Two-Handed');
    expect(nameOf({ wornOn: 'ring' })).toBe('Left Ear or Nose');
    expect(nameOf({ wornOn: 'ring', fills: 2 })).toBe('Left Ear and Nose');
});

it('names what fits only one of the hands after that hand', () => {
    const hands = {
        slots: [
            slot('left', 'Left Hand', 'weapon', inHand),
            slot('right', 'Right Hand', 'shield', inHand),
        ],
    };
    expect(describeFit({ wornOn: 'shield' }, hands, [hands])).toEqual({
        text: 'Right Hand',
        fits: true,
    });
});

it('names the slot that the body lacks, as other bodies call it, as unmet', () => {
    expect(describeFit({ wornOn: 'head' }, body, bodies)).toEqual({ text: 'Hat', fits: false });
    expect(describeFit({ wornOn: 'hooves' }, otherBody, bodies)).toEqual({
        text: 'Hooves',
        fits: false,
    });
    expect(describeFit({ wornOn: ['head', 'legs'] }, body, bodies).text).toBe(
        'Hat or Legs or Skirt',
    );
    // Too few of them is the same as none, and those it takes at once are named together.
    expect(describeFit({ wornOn: 'weapon', fills: 2 }, otherBody, bodies)).toEqual({
        text: 'Two-Handed',
        fits: false,
    });
    // What no body has is named after what it takes.
    expect(describeFit({ wornOn: 'tail' }, body, bodies)).toEqual({ text: 'Tail', fits: false });
});

const room = { width: 1000, height: 600 };
const size = { width: 300, height: 200 };

it('places the tooltip below and left of the pointer, and elsewhere only without room', () => {
    expect(placeItemTooltip({ x: 900, y: 100 }, size, room)).toEqual({ x: 588, y: 112 });
    // As far left as it fits, and too low, it goes up to the edge.
    expect(placeItemTooltip({ x: 320, y: 500 }, size, room)).toEqual({ x: 8, y: 392 });
    expect(placeItemTooltip({ x: 319, y: 100 }, size, room)).toEqual({ x: 331, y: 112 });
    // Never past the left and top edges.
    expect(placeItemTooltip({ x: 200, y: 0 }, { width: 990, height: 700 }, room)).toEqual({
        x: 8,
        y: 8,
    });
});

it('keeps clear of what it explains, above it, or below it if there is no room above', () => {
    const label = { left: 80, right: 180, top: 290, bottom: 310 };
    // Beside the pointer across, and above the label, wherever on it the pointer is.
    expect(placeItemTooltip({ x: 100, y: 300 }, size, room, label)).toEqual({ x: 112, y: 86 });
    expect(placeItemTooltip({ x: 150, y: 309 }, size, room, label)).toEqual({ x: 162, y: 86 });
    const high = { left: 80, right: 180, top: 100, bottom: 120 };
    expect(placeItemTooltip({ x: 100, y: 110 }, size, room, high)).toEqual({ x: 112, y: 124 });
    // On the ground, it goes right wherever there is room.
    const far = { left: 860, right: 960, top: 290, bottom: 310 };
    expect(placeItemTooltip({ x: 900, y: 300 }, size, room, far)).toEqual({ x: 588, y: 86 });
});

it('goes above the pointer for what is low on the screen', () => {
    expect(placeItemTooltip({ x: 900, y: 500 }, size, room, undefined, true)).toEqual({
        x: 588,
        y: 500 - 12 - size.height,
    });
    expect(placeItemTooltip({ x: 900, y: 50 }, size, room, undefined, true).y).toBe(8);
});

it('compares to the left, or else to the right, and leaves out what has no room', () => {
    expect(placeCompared({ left: 700, right: 900 }, [300, 300], 1000)).toEqual([396, 92]);
    expect(placeCompared({ left: 200, right: 400 }, [300, 300], 1000)).toEqual([404, undefined]);
});
