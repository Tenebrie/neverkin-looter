import type { Reward } from '../../src/sim/collection.ts';
import type { ClassBodyDef, Content } from '../../src/sim/content.ts';

// Fixed content with something to collect, so that the live game can change without its tests.

const scrap = (amount: number): Reward[] => [{ type: 'scrap', amount }];
const piece = { icon: '', shape: ['#'], drop: 1 } as const;
const createBody = (name: string, slots: readonly string[]): ClassBodyDef => ({
    ...{ radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, height: 2, name },
    size: { width: 1, height: slots.length },
    slots: slots.map((takes, y) => ({
        ...{ name: takes, label: takes, takes },
        ...{ at: { x: 0, y }, size: { width: 1, height: 1 } },
    })),
});

/** The sailor's outfit has 3 pieces, of which a body of either kind can wear 2. */
export const collectionContent = {
    room: {
        ...{ width: 40, height: 40 },
        entities: [{ kind: 'tailor', position: { x: 0, y: -3 } }],
    },
    actors: {},
    classes: {
        mage: {
            ...{ name: 'Mage', team: 'players', skills: [], bodies: ['small', 'hoofed'] },
            look: { color: 0xffffff, light: { color: 0xffffff, intensity: 1, range: 1 } },
        },
    },
    bodies: {
        small: createBody('Small', ['head', 'torso', 'feet']),
        hoofed: createBody('Hoofed', ['head', 'torso', 'hooves']),
    },
    items: {
        coat: {
            ...{ ...piece, name: 'Sailor’s Coat', wornOn: 'torso' },
            dropLevels: { from: 1, to: 2 },
            wornModel: { name: 'crown', color: 0x100804 },
        },
        boots: {
            ...{ ...piece, name: 'Sailor’s Boots', wornOn: 'feet' },
            dropLevels: { from: 1, to: 2 },
        },
        irons: {
            ...{ ...piece, name: 'Sailor’s Irons', wornOn: 'hooves' },
            dropLevels: { from: 1, to: 2 },
        },
        helmet: { ...piece, name: 'Helmet', wornOn: 'head', dropLevels: { from: 3 } },
        cap: { ...piece, name: 'Cap', wornOn: 'head' },
        crown: {
            ...{ ...piece, name: 'Crown of Eels', wornOn: 'head', react: {} },
            hint: 'Slippery.',
        },
        heirloom: { ...piece, name: 'Heirloom', wornOn: 'head', drop: 0 },
    },
    skills: {},
    entities: {
        tailor: {
            reach: 6,
            interact: {
                ...{ name: 'Tailor', greeting: 'Yes?' },
                offers: [{ label: 'Collection', opens: 'collection' }],
            },
        },
    },
    collection: {
        tiers: [
            { ...{ from: 1, to: 2 }, body: scrap(10), outfit: scrap(30) },
            { ...{ from: 3, to: 4 }, body: scrap(20), outfit: scrap(60) },
        ],
        outfits: { sailors: { name: 'Sailor’s', kinds: ['coat', 'boots', 'irons'] } },
        piece: (level) => scrap(level),
        uniques: { crown: scrap(500) },
    },
} satisfies Content;
