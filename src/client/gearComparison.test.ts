import { describe, expect, it } from 'vitest';
import type { AffixDef } from '../sim/affixes.ts';
import { defineAffix } from '../sim/affixes.ts';
import type { ActorDef, Content } from '../sim/content.ts';
import type { Item, ItemDef, SlotDef } from '../sim/items.ts';
import type { WeaponDef } from '../sim/weapons.ts';
import { getAttackDamage, getStats, getWeaponSpeed } from '../sim/stats.ts';
import { describeGearChanges } from './gearChangeText.ts';
import { compareGear } from './gearComparison.ts';

const slot = (name: string, takes = name): SlotDef => ({
    ...{ name, label: name, takes },
    ...{ at: { x: 0, y: 0 }, size: { width: 1, height: 1 } },
});
const slots = [
    ...[slot('main', 'weapon'), slot('off', 'weapon')],
    ...['torso', 'hands', 'head', 'belt'].map((name) => slot(name)),
];
const affix = (name: string, def: Partial<AffixDef> = {}) =>
    defineAffix({
        ...{ name, kind: 'prefix', family: name, rollsOn: { weapon: 'any' } },
        tiers: [
            { level: 1, min: 1, max: 5 },
            { level: 1, min: 6, max: 10 },
        ],
        ...def,
    });
const thing = (wornOn: string, def: Partial<ItemDef> = {}): ItemDef => ({
    ...{ name: wornOn, icon: '', shape: ['#'], wornOn },
    ...def,
});
const weapon = (min: number, max: number, def: Partial<WeaponDef> = {}, fills = 1): ItemDef =>
    thing('weapon', {
        fills,
        weapon: { kind: 'blade', fights: 'melee', power: 'attack', damage: { min, max }, ...def },
    });
const hero: ActorDef = {
    ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10 },
    ...{ skills: [], body: { slots, size: { width: 4, height: 4 } } },
};

const content: Content = {
    room: { width: 10, height: 10 },
    skills: {
        slash: {
            windup: 1,
            moveFactor: 1,
            recovery: 1,
            twoWeapons: 'inTurn',
            scales: { damage: 'attack' },
            values: { damage: 1 },
            area: { range: 1, width: 1 },
            execute: () => undefined,
        },
    },
    buffs: { braced: { strongestStays: true } },
    actors: { hero, other: hero },
    items: {
        sword: weapon(8, 12),
        club: weapon(4, 6, { speed: 0.5 }),
        pike: weapon(12, 14, {}, 2),
        shotgun: weapon(8, 12, { pellets: { count: 6, less: 0.75 } }, 2),
        foil: weapon(20, 20, { pairedShare: 0.5 }),
        staff: {
            ...weapon(1, 3, { power: 'spell' }, 2),
            stats: { spellPower: 16 },
        },
        coat: thing('torso', { stats: { armor: 10 } }),
        thickCoat: thing('torso', { stats: { armor: 12 } }),
        warmCoat: thing('torso', { stats: { armor: 10, health: 5 } }),
        cloak: thing('torso', { stats: { barrier: 20 } }),
        gloves: thing('hands'),
        belt: thing('belt'),
        ring: thing('hands', { effect: 'Glows' }),
        shyRing: thing('hands', {
            effect: 'Glows alone',
            needs: ({ isSingleWielding }) => isSingleWielding,
        }),
        smithsHat: thing('head', { outfit: 'Smith’s', implicit: { id: 'smiths', value: 3 } }),
        smithsCoat: thing('torso', { outfit: 'Smith’s' }),
        smithsGloves: thing('hands', { outfit: 'Smith’s' }),
        beesHat: thing('head', { outfit: 'Smith’s', implicit: { id: 'bees', value: 3 } }),
    },
    implicits: {
        smiths: { name: 'Smith’s Hat', pieces: 3, stats: (value) => ({ armor: value }) },
        bees: { name: 'Bees’ Hat', pieces: 3, describe: (value) => `Sting ${value} times` },
    },
    affixes: {
        tough: affix('tough', { stats: (value) => ({ armor: value }) }),
        healthy: affix('healthy', { stats: (value) => ({ health: value }) }),
        mighty: affix('Mighty', { stats: (value) => ({ might: value }) }),
        mightyTwoHanded: affix('Mighty', { stats: (value) => ({ might: value }) }),
        hasty: affix('hasty', { stats: (value) => ({ haste: value }) }),
        lined: affix('lined', { stats: (value) => ({ coldResistance: value }) }),
        stubborn: affix('stubborn', { stats: (value) => ({ fortitude: value / 100 }) }),
        careful: affix('careful', { stats: (value) => ({ lowHealthMargin: value / 100 }) }),
        exploiting: affix('exploiting', { stats: (value) => ({ moreDamage: value / 10 }) }),
        fiery: affix('fiery', { types: () => ({ fire: 0.3 }) }),
        foreign: affix('foreign', { onlyFor: 'other', stats: (value) => ({ armor: value }) }),
        alone: affix('alone', {
            when: {
                text: 'Alone: {stat}',
                holds: ({ isSingleWielding }) => isSingleWielding,
                stats: (value) => ({ haste: value }),
            },
        }),
        desperate: affix('desperate', {
            when: {
                text: '{stat} while on [[low health]]',
                holds: ({ isOnLowHealth }) => isOnLowHealth,
                stats: (value) => ({ armor: value }),
            },
        }),
        aloneAndDesperate: affix('aloneAndDesperate', {
            when: {
                text: '{stat} while alone and desperate',
                holds: ({ isOnLowHealth, isSingleWielding }) => isOnLowHealth && isSingleWielding,
                stats: (value) => ({ armor: value }),
            },
        }),
        fireman: affix('fireman', {
            against: {
                text: '{stat} against [[Burning]] enemies',
                holds: (target) => target.has('burning'),
                stats: (value) => ({ might: value }),
            },
        }),
        nimble: affix('nimble', {
            afterDodge: {
                ...{ text: '{stat} for 2 s after dodging', seconds: 2 },
                stats: (value) => ({ might: value }),
            },
        }),
        learned: affix('learned', {
            state: { hits: 4 },
            stats: (value, state) => ({ precision: value * Number(state.hits) }),
        }),
        harvest: affix('harvest', { describe: (value) => `Restore ${value} health after a kill` }),
        bracing: affix('bracing', {
            ownBuffs: ['braced'],
            describe: (value) => `Deal another ${value} damage after a hit`,
        }),
        honse: affix('honse', { describe: () => 'Honse' }),
        strong: affix('strong', {
            power: [{ text: '{power}', to: ['hands'], share: (value) => value / 10 }],
        }),
    },
};

let nextId = 1;
const make = (kind: string, affixes: Record<string, number> = {}): Item => ({
    ...{ id: nextId++, kind, level: 1 },
    affixes: Object.entries(affixes).map(([id, value]) => ({ id, value })),
});
type Worn = Readonly<Record<string, Item>>;
const wear = (worn: Worn) => ({ kind: 'hero', buffs: {}, inventory: { bag: [], worn } });
/** The list that someone reads, line by line. */
const list = (before: Worn, after: Worn): string[] =>
    describeGearChanges(content, compareGear(content, wear(before), after).changes).map(
        ({ amount, name, condition }) => [amount, name, condition].filter(Boolean).join(' '),
    );
const swapGloves = (before: Record<string, number>, after: Record<string, number>) =>
    list({ hands: make('gloves', before) }, { hands: make('gloves', after) });
const swap = (slotName: string, before: Item, after: Item) =>
    list({ [slotName]: before }, { [slotName]: after });
const inBoth = (item: Item) => ({ main: item, off: item });

describe('damage per second', () => {
    it('comes first, as the difference between the numbers on both weapons', () => {
        // 13 against 10, and 5 at half the speed.
        expect(list({ main: make('sword') }, inBoth(make('pike', { mighty: 2 })))).toEqual([
            '+3 DPS',
            '+2 Might',
        ]);
        expect(swap('main', make('sword'), make('club'))).toEqual(['−7.5 DPS']);
        // It is the weapon's own.
        expect(swap('main', make('sword', { hasty: 5 }), make('sword', { hasty: 5 }))).toEqual([]);
    });

    it('lets two weapons take turns, each as fast as it is, as the simulation does', () => {
        const [main, off] = [make('sword'), make('club')];
        // 15 damage in three times as long as one swing of the sword.
        expect(list({ main }, { main, off })).toEqual(['−5 DPS']);
        const actor = wear({ main, off });
        const turns = [0, 1].map((turn) => ({
            damage: getAttackDamage(content, actor, 0.5, turn, 'slash'),
            seconds: 1 / getWeaponSpeed(content, actor, 'slash', turn),
        }));
        const total = (key: 'damage' | 'seconds') => turns.reduce((sum, one) => sum + one[key], 0);
        const [{ after } = { after: 0 }] = compareGear(content, wear({ main }), {
            main,
            off,
        }).changes;
        expect(after).toBeCloseTo(total('damage') / total('seconds'));
    });

    it('counts a two-handed weapon in place of two, and back', () => {
        const [main, off, pike] = [make('sword'), make('club'), make('pike')];
        expect(list({ main, off }, inBoth(pike))).toEqual(['+8 DPS']);
        expect(list(inBoth(pike), { main, off })).toEqual(['−8 DPS']);
    });

    it('counts every pellet', () => {
        // Six of a quarter each.
        expect(list({ main: make('sword') }, inBoth(make('shotgun')))).toEqual(['+5 DPS']);
    });

    it('goes by what a weapon that wants the other hand empty deals beside the new one', () => {
        const [foil, sword] = [make('foil'), make('sword')];
        // Both deal 10 then.
        expect(list({ main: foil }, { main: foil, off: sword })).toEqual(['−10 DPS']);
        expect(list({ main: foil, off: sword }, { main: foil })).toEqual(['+10 DPS']);
    });

    it('is nothing without a weapon', () => {
        expect(list({}, { main: make('sword') })).toEqual(['+10 DPS']);
        expect(list({ torso: make('coat') }, { torso: make('thickCoat') })).toEqual(['+2 Armor']);
    });
});

describe('stats', () => {
    it('add up over base and affixes of all that is worn, in one line for each', () => {
        const [vest, coat] = [make('warmCoat', { healthy: 2 }), make('coat', { healthy: 10 })];
        expect(swap('torso', coat, vest)).toEqual(['−3 Health']);
        // As much from the base as from the affix.
        expect(swap('torso', make('coat', { healthy: 5 }), make('warmCoat'))).toEqual([]);
        const [main, off] = [make('sword', { mighty: 4 }), make('sword', { mighty: 4 })];
        expect(list({ main, off }, inBoth(make('pike', { mightyTwoHanded: 9 })))).toEqual([
            '+3 DPS',
            '+1 Might',
        ]);
    });

    it('that only the old item has are lost, also base stats beside gains', () => {
        expect(swap('torso', make('coat'), make('cloak'))).toEqual(['−10 Armor', '+20 Barrier']);
        expect(swap('torso', make('warmCoat'), make('coat'))).toEqual(['−5 Health']);
        expect(list(inBoth(make('staff')), { main: make('sword'), off: make('sword') })).toEqual([
            '+8 DPS',
            '−16 Spell Power',
        ]);
    });

    it('stay losses when an alignment is gained, which isn’t listed', () => {
        const before = { tough: 3, healthy: 4, mighty: 5, hasty: 6, lined: 7 };
        expect(swapGloves(before, { fiery: 1 })).toEqual([
            ...['−5 Might', '−6 Haste', '−4 Health', '−3 Armor', '−7% cold Resistance'],
        ]);
        expect(swapGloves({}, { fiery: 1 })).toEqual([]);
    });

    it('are the difference of what the simulation says', () => {
        const [before, after] = [
            { torso: make('warmCoat', { mighty: 3, exploiting: 2 }), hands: make('gloves') },
            { torso: make('cloak', { exploiting: 5 }), hands: make('gloves', { exploiting: 1 }) },
        ];
        const [had, has] = [before, after].map((worn) => getStats(content, wear(worn))) as [
            ReturnType<typeof getStats>,
            ReturnType<typeof getStats>,
        ];
        const { changes } = compareGear(content, wear(before), after);
        const found = changes.filter((one) => one.about === 'stat');
        expect(found.map(({ stat }) => stat)).toEqual([
            ...['might', 'moreDamage', 'health', 'armor', 'barrier'],
        ]);
        for (const { stat, ...one } of found)
            expect(one).toMatchObject({ before: had[stat], after: has[stat] });
    });

    it('come to less on something that stays, as what raised it goes', () => {
        const [hands, belt] = [make('gloves', { tough: 6 }), make('belt', { strong: 5 })];
        // The Affix Power itself isn't listed.
        expect(list({ hands, belt }, { hands, belt: make('belt', { healthy: 1 }) })).toEqual([
            '+1 Health',
            '−3 Armor',
        ]);
    });

    it('of an affix for another class are neither gained nor lost', () => {
        expect(swapGloves({ foreign: 5 }, { tough: 3 })).toEqual(['+3 Armor']);
        expect(swapGloves({ tough: 3 }, { tough: 3, foreign: 5 })).toEqual([]);
    });

    it('count with what an affix remembers now', () => {
        expect(swapGloves({ learned: 2 }, {})).toEqual(['−8 Precision']);
    });
});

describe('what only counts sometimes', () => {
    it('has a line of its own after the rest, never added to the plain stat', () => {
        expect(swapGloves({ tough: 5 }, { desperate: 5, tough: 6, fireman: 3 })).toEqual([
            '+1 Armor',
            '+3 Might against [[Burning]] enemies',
            '+5 Armor while on [[low health]]',
        ]);
        expect(swapGloves({ nimble: 2, fireman: 2 }, { nimble: 5, mighty: 1 })).toEqual([
            ...[
                '+1 Might',
                '+3 Might for 2 s after dodging',
                '−2 Might against [[Burning]] enemies',
            ],
        ]);
    });

    it('is a plain stat if the gear alone decides it, and nothing if that rules it out', () => {
        const [sword, off, lone] = [make('sword'), make('sword'), make('sword', { alone: 5 })];
        expect(list({ main: sword }, { main: lone })).toEqual(['+5 Haste']);
        expect(list({ main: sword, off }, { main: lone, off })).toEqual([]);
        // A second weapon ends it, though the first one stays.
        expect(list({ main: lone }, { main: lone, off })).toEqual(['−5 Haste']);
        const both = make('sword', { aloneAndDesperate: 4 });
        expect(list({ main: both }, { main: both, off })).toEqual([
            '−4 Armor while alone and desperate',
        ]);
    });
});

describe('what no number says', () => {
    it('is named, for as long as it works', () => {
        const [ring, shy, plain] = [make('ring'), make('shyRing'), make('gloves')];
        expect(swap('hands', plain, ring)).toEqual(['+ Effect of hands']);
        expect(swap('hands', ring, plain)).toEqual(['− Effect of hands']);
        const [main, off] = [make('sword'), make('sword')];
        expect(list({ main, off, hands: plain }, { main, off, hands: shy })).toEqual([]);
        expect(list({ main, hands: plain }, { main, hands: shy })).toEqual(['+ Effect of hands']);
    });

    it('of an implicit goes with the piece that it needs, as do its numbers', () => {
        const [torso, hands, plain] = [make('smithsCoat'), make('smithsGloves'), make('gloves')];
        const [hat, bees] = [make('smithsHat'), make('beesHat')];
        expect(list({ head: hat, torso, hands }, { head: hat, torso, hands: plain })).toEqual([
            '−3 Armor',
        ]);
        expect(list({ head: bees, torso, hands: plain }, { head: bees, torso, hands })).toEqual([
            '+ Effect of Bees’ Hat',
        ]);
    });

    it('of an affix is its text, for as much as there is more or less of it', () => {
        expect(swapGloves({}, { harvest: 5 })).toEqual(['+ Restore 5 health after a kill']);
        expect(swapGloves({ harvest: 5 }, { harvest: 3 })).toEqual([
            '− Restore 2 health after a kill',
        ]);
        expect(swapGloves({ harvest: 5 }, { harvest: 5 })).toEqual([]);
        expect(swapGloves({ honse: 1 }, { honse: 5 })).toEqual([]);
        expect(swapGloves({ honse: 1 }, {})).toEqual(['− Honse']);
    });

    it('adds up over several items, unless only the strongest counts', () => {
        const [belt, plain] = [make('belt', { harvest: 4, bracing: 6 }), make('gloves')];
        const hands = make('gloves', { harvest: 3, bracing: 2 });
        expect(list({ belt, hands: plain }, { belt, hands })).toEqual([
            '+ Restore 3 health after a kill',
        ]);
    });
});

it('reads as gains and losses, with a sign for each and percentages only for what is one by itself', () => {
    const after = { lined: 1, stubborn: 5, careful: 10 };
    const { changes } = compareGear(content, wear({ hands: make('gloves', { tough: 1 }) }), {
        hands: make('gloves', after),
    });
    expect(describeGearChanges(content, changes)).toEqual([
        { is: 'loss', amount: '−1', name: 'Armor' },
        { is: 'gain', amount: '+5%', name: 'Fortitude' },
        { is: 'gain', amount: '+1%', name: 'cold Resistance' },
        { is: 'gain', amount: '+10%', name: 'Low Health Threshold' },
    ]);
});

it('says which items come off, and finds nothing to say about wearing the same', () => {
    const [main, off, pike] = [make('sword', { tough: 3 }), make('foil'), make('pike')];
    const worn = { main, off };
    expect(compareGear(content, wear(worn), worn)).toEqual({ comesOff: [], changes: [] });
    expect(compareGear(content, wear(worn), inBoth(pike)).comesOff).toEqual([main.id, off.id]);
    expect(compareGear(content, wear(worn), { main, off: make('sword') }).comesOff).toEqual([
        off.id,
    ]);
    expect(compareGear(content, wear({}), worn).comesOff).toEqual([]);
});
