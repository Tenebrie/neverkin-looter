import { expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import type { ItemDef, SlotDef } from '../sim/items.ts';
import { getSilhouetteUrl } from './inventoryPanel.ts';

const slot = (name: string, label: string, takes: string): SlotDef => ({
    name,
    label,
    takes,
    at: { x: 0, y: 0 },
    size: { width: 1, height: 1 },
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
    hat.image = { alt: 'A hat.', style: 'facetedFantasy', seed: { pc: 7 } };
    expect(getSilhouetteUrl(content, { ...head, silhouette: 'hat' })).toBe(
        '/images/items/hat.webp?facetedFantasy-pc7',
    );
    expect(getSilhouetteUrl(content, { ...head, silhouette: 'plainHat' })).toBeUndefined();
    expect(getSilhouetteUrl(content, head)).toBeUndefined();
});
