import { expect, it } from 'vitest';
import type { SlotDef } from '../sim/items.ts';
import { describeFit } from './inventoryPanel.ts';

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

it('names slots of the same label once', () => {
    expect(describeFit({ wornOn: 'hooves' }, body)).toEqual({
        text: 'Worn as Hooves',
        fits: true,
    });
});

it('names every slot of another label, and those that something fills at once', () => {
    expect(describeFit({ wornOn: 'weapon' }, body).text).toBe('Worn as Left hand or Right hand');
    expect(describeFit({ wornOn: 'weapon', fills: 2 }, body).text).toBe(
        'Takes Left hand and Right hand',
    );
});

it('says when the body has no place for it', () => {
    expect(describeFit({ wornOn: 'head' }, body)).toEqual({
        text: 'Your body can’t wear this',
        fits: false,
    });
});
