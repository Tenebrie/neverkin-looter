import { expect, it } from 'vitest';
import { collectionContent as content } from '../../tests/support/collectionContent.ts';
import type { PageId } from './collectionPages.ts';
import { describePages, getPageOf, lighten } from './collectionPages.ts';
import { mixColors } from './mixColors.ts';

const describePage = (id: PageId, ...kinds: string[]) => {
    const page = describePages(content, { kinds, rewarded: [] }).find((one) => one.id === id);
    if (!page) throw new Error('No page');
    return page;
};

it('says nothing about a missing unique but its hint', () => {
    const page = describePage('uniques', 'cap');
    const [piece] = page.sections[0]?.pieces ?? [];
    expect(piece).toEqual({
        type: 'secret',
        hint: 'Slippery.',
        gives: [{ type: 'scrap', amount: 500 }],
    });
    expect(JSON.stringify(page)).not.toMatch(/crown|eel/i);
    const [found] = describePage('uniques', 'crown').sections[0]?.pieces ?? [];
    expect(found).toMatchObject({ type: 'known', name: 'Crown of Eels', isCollected: true });
});

it('puts everything on one page, below where it drops', () => {
    const pages = describePages(content, { kinds: ['cap', 'coat'], rewarded: [] });
    expect(pages.map(({ id, progress: { have, all } }) => [id, have, all])).toEqual([
        ['outfits', 1, 3],
        ['weapons', 0, 0],
        ['singles', 1, 2],
        ['uniques', 0, 1],
    ]);
    expect(describePage('singles').sections.map(({ label }) => label)).toEqual([
        'Rifts 3–4',
        'Any rift',
    ]);
    expect(['coat', 'cap', 'crown'].map((kind) => getPageOf(content, kind))).toEqual([
        'outfits',
        'singles',
        'uniques',
    ]);
});

it('shows an outfit with its goals, and its pieces without its name', () => {
    const [outfit] = describePage('outfits', 'coat', 'irons').sections[0]?.outfits ?? [];
    expect(outfit?.progress).toEqual({ have: 2, all: 3 });
    expect(outfit?.goals.map(({ isReached }) => isReached)).toEqual([true, false]);
    expect(outfit?.pieces).toMatchObject([
        { name: 'Coat', isCollected: true },
        { name: 'Boots', isCollected: false },
        { name: 'Irons', isCollected: true },
    ]);
});

it('paints with colours that are light enough', () => {
    expect(lighten(0x100804)).toBe(0xc86432);
    expect(lighten(0)).toBe(0);
    expect(mixColors(0x000000, 0x8040ff, 0.5)).toBe(0x402080);
});
