import { expect, it } from 'vitest';
import type { SlotDef } from '../sim/items.ts';
import { describeFit, placeItemTooltip } from './itemTooltip.ts';

const slot = (name: string, label: string, takes: string): SlotDef => ({
    name,
    label,
    takes,
    at: { x: 0, y: 0 },
    size: { width: 1, height: 1 },
});
const body = {
    slots: [
        slot('front', 'Hooves', 'hooves'),
        slot('hind', 'Hooves', 'hooves'),
        slot('left', 'Left hand', 'weapon'),
        slot('right', 'Right hand', 'weapon'),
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
        text: 'Worn as Hooves',
        fits: true,
    });
});

it('names every slot of another label, and those that something fills at once', () => {
    expect(describeFit({ wornOn: 'weapon' }, body, bodies).text).toBe(
        'Worn as Left hand or Right hand',
    );
    expect(describeFit({ wornOn: 'weapon', fills: 2 }, body, bodies).text).toBe(
        'Takes Left hand and Right hand',
    );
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
        text: 'Left hand and Right hand',
        fits: false,
    });
    // What no body has is named after what it takes.
    expect(describeFit({ wornOn: 'tail' }, body, bodies)).toEqual({ text: 'Tail', fits: false });
});

const room = { width: 1000, height: 600 };
const size = { width: 300, height: 200 };

it('places the tooltip below and right of the pointer, or on the side that has room', () => {
    expect(placeItemTooltip({ x: 100, y: 100 }, size, room)).toEqual({ x: 112, y: 112 });
    // Too near the right edge, it goes left of the pointer, and too low, it goes up to the edge.
    expect(placeItemTooltip({ x: 900, y: 500 }, size, room)).toEqual({ x: 588, y: 392 });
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
});
