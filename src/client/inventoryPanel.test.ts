import { expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import { BAG } from '../sim/inventory.ts';
import type { ItemDef, SlotDef } from '../sim/items.ts';
import { describeFit, getSilhouetteUrl, getSpotUnder, isBagUnder } from './inventoryPanel.ts';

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

it('shows where what is held goes in the bag only while a click would put it there', () => {
    const bag = { left: 100, top: 300, right: 400, bottom: 500 };
    const panel = { left: 80, top: 0, right: 420, bottom: 560 };
    const cell = 25;
    // Over the bag, and a little past its edge on the panel.
    expect(isBagUnder({ x: 101, y: 499 }, bag, panel, cell, false)).toBe(true);
    expect(isBagUnder({ x: 90, y: 400 }, bag, panel, cell, false)).toBe(true);
    expect(isBagUnder({ x: 250, y: 540 }, bag, panel, cell, false)).toBe(true);
    // Not over a slot, which takes it instead.
    expect(isBagUnder({ x: 250, y: 280 }, bag, panel, cell, true)).toBe(false);
    // Off the panel, where it would be dropped, even next to the bag.
    expect(isBagUnder({ x: 70, y: 400 }, bag, panel, cell, false)).toBe(false);
    expect(isBagUnder({ x: 250, y: 570 }, bag, panel, cell, false)).toBe(false);
    // On the panel, but far from the bag.
    expect(isBagUnder({ x: 250, y: 100 }, bag, panel, cell, false)).toBe(false);
});

it('places what is held by its middle on the cells nearest to where it is drawn', () => {
    // One cell wide: the cell under the pointer, anywhere in it.
    expect(getSpotUnder({ x: 3.1, y: 2.1 }, { width: 1, height: 3 }, 0)).toEqual({
        x: 3,
        y: 1,
        turns: 0,
    });
    expect(getSpotUnder({ x: 3.9, y: 2.9 }, { width: 1, height: 3 }, 0)).toMatchObject({
        x: 3,
        y: 1,
    });
    // Two cells wide: the line between its columns nearest the pointer.
    expect(getSpotUnder({ x: 4.4, y: 2.5 }, { width: 2, height: 3 }, 1)).toEqual({
        x: 3,
        y: 1,
        turns: 1,
    });
    expect(getSpotUnder({ x: 4.6, y: 2.6 }, { width: 2, height: 3 }, 1)).toMatchObject({
        x: 4,
        y: 1,
    });
});

it('keeps what is held a little past an edge of the bag inside it', () => {
    expect(getSpotUnder({ x: -0.4, y: 0.2 }, { width: 2, height: 2 }, 0)).toMatchObject({
        x: 0,
        y: 0,
    });
    expect(getSpotUnder({ x: BAG.width - 0.1, y: 99 }, { width: 2, height: 1 }, 0)).toMatchObject({
        x: BAG.width - 2,
        y: BAG.height - 1,
    });
});

it('outlines an empty slot with the picture of the item its body names, if it has one', () => {
    const hat: ItemDef = {
        name: 'Hat',
        wornOn: 'head',
        shape: ['#'],
        icon: '',
        image: { alt: 'A hat.', style: 'facetedFantasy', seed: 7, size: 512 },
    };
    const content: Content = {
        room: { width: 10, height: 10 },
        actors: {},
        skills: {},
        items: { hat, plainHat: { ...hat, image: { alt: 'A hat.' } } },
    };
    const head = slot('head', 'Hat', 'head');
    expect(getSilhouetteUrl(content, { ...head, silhouette: 'hat' })).toBe(
        '/images/items/hat.webp?facetedFantasy-7',
    );
    expect(getSilhouetteUrl(content, { ...head, silhouette: 'plainHat' })).toBeUndefined();
    expect(getSilhouetteUrl(content, head)).toBeUndefined();
});
