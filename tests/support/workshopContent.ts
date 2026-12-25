import { defineAffix } from '../../src/sim/affixes.ts';
import type { Content } from '../../src/sim/content.ts';
import type { ItemDef } from '../../src/sim/items.ts';

/** A piece of clothing with a picture, a model and these. */
const wear = (name: string, wornOn: ItemDef['wornOn'], rest: Partial<ItemDef> = {}): ItemDef => ({
    ...{ name, wornOn, shape: ['##', '##'], icon: 'M0 0 L10 10 Z', drop: 1 },
    image: { alt: `${name}, seen from the front.`, style: 'plain', seed: 1 },
    wornModel: { name: 'longCoat', color: 0x808080 },
    ...rest,
});

const slot = (takes: string) => ({
    ...{ name: takes, label: takes, takes },
    ...{ at: { x: 0, y: 0 }, size: { width: 2, height: 2 } },
});

/** A few items and affixes of its own, for tests of the item workshop. */
export const workshopContent: Content = {
    room: { width: 20, height: 20 },
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50 },
            ...{ maxHealth: 10, skills: [] },
            body: { slots: [slot('chest'), slot('head')], size: { width: 2, height: 4 } },
        },
    },
    skills: {},
    glossary: {
        armor: { name: 'Armor', description: 'Takes damage off hits.' },
        health: { name: 'Health', description: 'What hits take.', onlyWhereMarked: true },
    },
    items: {
        coat: wear('Coat', 'chest', { stats: { armor: 4 }, flavor: 'Warm.' }),
        vest: wear('Vest', 'chest', { stats: { armor: 4 } }),
        robe: wear('Robe', 'chest', { stats: { armor: 5 } }),
        hat: wear('Hat', 'head', { stats: { health: 5 } }),
        relic: wear('Relic', 'head', { flavor: 'Old.', react: { kill() {} } }),
        blade: wear('Blade', 'hand', {
            weapon: {
                ...{ kind: 'sword', fights: 'melee', power: 'attack' },
                ...{ damage: { min: 4, max: 8 }, speed: 1.5 },
            },
        }),
    },
    affixes: {
        sturdy: defineAffix({
            ...{
                name: 'Sturdy',
                kind: 'prefix',
                family: 'guard',
                rollsOn: { chest: 'any', head: 'any' },
            },
            tiers: [{ level: 1, min: 10, max: 20 }],
            describe: (value) => `Blocks ${value} damage every 6 s, with [[armor]].`,
        }),
        nimble: defineAffix({
            ...{ name: 'Nimble', kind: 'prefix', family: 'speed', rollsOn: { chest: 'any' } },
            tiers: [{ level: 1, min: 5, max: 5 }],
            stats: (value) => ({ haste: value }),
        }),
        ofRest: defineAffix({
            ...{ name: 'of Rest', kind: 'suffix', family: 'rest', rollsOn: { chest: 'any' } },
            tiers: [{ level: 5, min: 1, max: 3 }],
            stats: (value) => ({ health: value }),
        }),
    },
};
