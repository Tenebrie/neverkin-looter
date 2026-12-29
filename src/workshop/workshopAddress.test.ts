import { expect, it } from 'vitest';
import type { Address } from './workshopAddress.ts';
import { formatAddress, parseAddress } from './workshopAddress.ts';
import { createId } from './workshopState.ts';

it('leads back to what was open', () => {
    const open: Address = {
        view: 'affixes',
        id: 'ofRest',
        search: 'gain & lose',
        within: 'Last orders',
        copy: 'weather',
        level: 7,
        rarity: 'legendary',
        seed: 12,
        wanted: ['sturdy', 'nimble'],
        on: 'coat',
        sort: '-armor',
        having: ['armor', 'might'],
        implicit: 'missing',
        from: 3,
        to: 12,
    };
    expect(parseAddress(formatAddress(open))).toEqual(open);
});

it('says only what differs from the start', () => {
    expect(formatAddress(parseAddress(''))).toBe('#/items');
    expect(formatAddress({ ...parseAddress('#/balance/head'), level: 3 })).toBe(
        '#/balance/head?level=3',
    );
});

it('makes the best of an address that makes no sense', () => {
    const start = parseAddress('');
    const odd = '#/nothing/../x?level=99&rarity=constructor&seed=-1';
    expect(parseAddress(odd)).toEqual(start);
});

it('names new things after what players call them, and never like another', () => {
    const isTaken = (id: string) => ['couriersCape', 'couriersCape2'].includes(id);
    expect(createId('of the Long Queue', isTaken)).toBe('ofTheLongQueue');
    expect(createId('Courier’s Cape', isTaken)).toBe('couriersCape3');
    expect(createId('Café 7', isTaken)).toBe('cafe7');
    expect(createId('7 & 8', isTaken)).toBe('new78');
    expect(createId('…', isTaken)).toBe('new2');
    expect(createId('constructor', isTaken)).toBe('constructor2');
});
