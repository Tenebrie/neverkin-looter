import { expect, it } from 'vitest';
import type { AffixDef } from '../sim/affixes.ts';
import { defineAffix } from '../sim/affixes.ts';
import type { ActorDef, Content } from '../sim/content.ts';
import type { Item, ItemDef, SlotDef } from '../sim/items.ts';
import type { WeaponDef } from '../sim/weapons.ts';
import type { GearComparison } from './gearComparison.ts';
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
    skills: {},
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
        ring: thing('hands', { effect: 'Glows' }),
        shyRing: thing('hands', {
            effect: 'Glows alone',
            needs: ({ isSingleWielding }) => isSingleWielding,
        }),
        smithsHat: thing('head', { outfit: 'Smith’s', implicit: { id: 'smiths', value: 3 } }),
        smithsCoat: thing('torso', { outfit: 'Smith’s' }),
        smithsGloves: thing('hands', { outfit: 'Smith’s' }),
    },
    implicits: { smiths: { name: 'Smith’s Hat', stats: (value) => ({ armor: value }) } },
    affixes: {
        tough: affix('tough'),
        hardy: affix('hardy'),
        quick: affix('quick'),
        // One family, of which one only goes on weapons for two hands and reads the same.
        warm: affix('warm', { family: 'weather' }),
        cool: affix('cool', { family: 'weather' }),
        coolSuffix: affix('coolest', { family: 'weather', kind: 'suffix' }),
        mighty: affix('Mighty', { family: 'might' }),
        mightyTwoHanded: affix('Mighty', { family: 'might' }),
        fiery: affix('fiery', { family: 'type', types: () => ({ fire: 0.3 }) }),
        icy: affix('icy', { family: 'type', types: () => ({ cold: 0.3 }) }),
        foreign: affix('foreign', { onlyFor: 'other' }),
        alone: affix('alone', {
            when: {
                text: '{stat} alone',
                holds: ({ isSingleWielding }) => isSingleWielding,
                stats: (value) => ({ armor: value }),
            },
        }),
        desperate: affix('desperate', {
            when: {
                text: '{stat} on low health',
                holds: ({ isOnLowHealth }) => isOnLowHealth,
                stats: (value) => ({ armor: value }),
            },
        }),
        strong: affix('strong', {
            power: [{ text: '{power}', to: ['hands'], share: (value) => value / 10 }],
        }),
    },
};

let nextId = 1;
const make = (kind: string, affixes: Record<string, number> = {}, level = 1): Item => ({
    ...{ id: nextId++, kind, level },
    affixes: Object.entries(affixes).map(([id, value]) => ({ id, value })),
});
const compare = (before: Record<string, Item>, after: Record<string, Item>): GearComparison =>
    compareGear(content, { kind: 'hero', inventory: { bag: [], worn: before } }, after);
/** The signs of the lines of one item, by those lines, without `affix:`. */
const signsOn = ({ lines }: GearComparison, { id }: Item) =>
    Object.fromEntries(
        lines
            .filter(({ item }) => item.id === id)
            .map(({ line, sign }) => [line.replace('affix:', ''), sign]),
    );
const arrowsOn = ({ stats }: GearComparison, { id }: Item) =>
    Object.fromEntries(
        stats.filter(({ item }) => item.id === id).map(({ stat, sign }) => [stat, sign]),
    );
/** The signs on two pairs of gloves with these affixes, first on those that come off. */
const swapGloves = (
    before: Record<string, number>,
    after: Record<string, number>,
    levels: readonly [number, number] = [1, 1],
) => {
    const [old, now] = [make('gloves', before, levels[0]), make('gloves', after, levels[1])];
    const found = compare({ hands: old }, { hands: now });
    return [signsOn(found, old), signsOn(found, now)];
};

it('has an arrow up or down for the same affix with another roll, and nothing for an equal one', () => {
    expect(swapGloves({ tough: 3 }, { tough: 4 })).toEqual([{}, { tough: 'better' }]);
    expect(swapGloves({ tough: 4 }, { tough: 3 })).toEqual([{}, { tough: 'worse' }]);
    expect(swapGloves({ tough: 4 }, { tough: 4 })).toEqual([{}, {}]);
});

it('has a slanted arrow for another affix of the family, by its tier', () => {
    expect(swapGloves({ warm: 5 }, { cool: 6 })).toEqual([{}, { cool: 'higherTier' }]);
    expect(swapGloves({ warm: 6 }, { cool: 5 })).toEqual([{}, { cool: 'lowerTier' }]);
    // Whatever it rolled within that.
    expect(swapGloves({ warm: 6 }, { cool: 10 })).toEqual([{}, { cool: 'sameTier' }]);
});

it('takes a prefix and a suffix for two families, as no winding key turns one into the other', () => {
    expect(swapGloves({ warm: 5 }, { coolSuffix: 5 })).toEqual([
        { warm: 'swapped' },
        { coolSuffix: 'swapped' },
    ]);
});

it('compares tiers of items of different levels on one scale', () => {
    const grown: Content['affixes'] = {
        warm: affix('warm', {
            family: 'weather',
            grows: true,
            tiers: [{ level: 1, min: 3, max: 5 }],
        }),
        cool: affix('cool', {
            family: 'weather',
            grows: true,
            tiers: [{ level: 1, min: 3, max: 5 }],
        }),
    };
    const [old, now] = [make('gloves', { warm: 5 }, 1), make('gloves', { cool: 30 }, 30)];
    const wearer = { kind: 'hero', inventory: { bag: [], worn: { hands: old } } };
    const found = compareGear({ ...content, affixes: grown }, wearer, { hands: now });
    // The best of level 1, and one of the worst of level 30.
    expect(signsOn(found, now)).toEqual({ cool: 'higherTier' });
});

it('has a plus for what is gained and a minus for what is lost, unless both happen', () => {
    expect(swapGloves({}, { tough: 3, quick: 3 })).toEqual([
        {},
        { tough: 'extra', quick: 'extra' },
    ]);
    expect(swapGloves({ tough: 3, quick: 3 }, {})).toEqual([{ tough: 'lost', quick: 'lost' }, {}]);
    expect(swapGloves({ tough: 3 }, { tough: 4, quick: 3 })).toEqual([
        {},
        { tough: 'better', quick: 'extra' },
    ]);
    // Nobody can say which of the two that are gained takes the place of the one that is lost.
    expect(swapGloves({ tough: 3, warm: 3 }, { hardy: 9, quick: 3, cool: 3 })).toEqual([
        { tough: 'swapped' },
        { hardy: 'swapped', quick: 'swapped', cool: 'sameTier' },
    ]);
});

it('calls no element better than another', () => {
    expect(swapGloves({ fiery: 1 }, { icy: 9 })).toEqual([
        { fiery: 'swapped' },
        { icy: 'swapped' },
    ]);
    // It is a matter between those two.
    expect(swapGloves({ fiery: 1 }, { icy: 9, tough: 3 })[1]).toEqual({
        icy: 'swapped',
        tough: 'extra',
    });
    expect(swapGloves({ fiery: 1 }, { fiery: 9 })).toEqual([{}, {}]);
});

it('says nothing about an affix of another class, whether it comes or goes', () => {
    expect(swapGloves({ tough: 3 }, { tough: 4, foreign: 5 })).toEqual([{}, { tough: 'better' }]);
    expect(swapGloves({ foreign: 5 }, { tough: 3 })).toEqual([{}, { tough: 'extra' }]);
});

it('counts a condition that waits for its moment, but not one that the gear rules out', () => {
    expect(swapGloves({}, { desperate: 3, alone: 3 })).toEqual([{}, { desperate: 'extra' }]);
    const [foil, sword] = [make('foil', { alone: 3 }), make('sword')];
    // The second weapon ends it, though the first one stays, and halves what that deals.
    const paired = compare({ main: foil }, { main: foil, off: sword });
    expect(signsOn(paired, foil)).toEqual({ alone: 'lost', paired: 'worse' });
    // Each weapon says what becomes of itself: the new one is a gain, and the old one is what loses.
    expect(arrowsOn(paired, foil)).toEqual({ weaponDamage: 'worse', damagePerSecond: 'worse' });
    expect(arrowsOn(paired, sword)).toMatchObject({ weaponDamage: 'better' });
    const alone = compare({ main: foil, off: sword }, { main: foil });
    expect(signsOn(alone, foil)).toEqual({ alone: 'extra', paired: 'better' });
});

it('compares a one-handed weapon with the one that comes off, and not with the one that stays', () => {
    const [main, off, now] = [
        make('sword', { tough: 3 }),
        make('sword', { quick: 9 }),
        make('club', { quick: 3 }),
    ];
    const found = compare({ main, off }, { main: now, off });
    expect(found.comesOff).toEqual([main.id]);
    expect(signsOn(found, now)).toEqual({ quick: 'swapped' });
    expect(signsOn(found, main)).toEqual({ tough: 'swapped' });
    expect(signsOn(found, off)).toEqual({});
    expect(arrowsOn(found, now)).toEqual({
        ...{ weaponDamage: 'worse', attackSpeed: 'worse', damagePerSecond: 'worse' },
    });
});

it('compares a two-handed weapon with both others: affixes add up, and what they deal is an average', () => {
    const [main, off] = [
        make('sword', { mighty: 4, warm: 2 }),
        make('club', { mighty: 4, cool: 2 }),
    ];
    const pike = make('pike', { mightyTwoHanded: 9, tough: 3 });
    const found = compare({ main, off }, { main: pike, off: pike });
    expect(found.comesOff).toEqual([main.id, off.id]);
    // 9 instead of 4 and 4, under the same name.
    expect(signsOn(found, pike)).toEqual({ mightyTwoHanded: 'better', tough: 'swapped' });
    expect(signsOn(found, main)).toEqual({ warm: 'swapped' });
    expect(signsOn(found, off)).toEqual({ cool: 'swapped' });
    // 13 against 10 and 5, whose sum is more. A speed of 1 against 1 and 0.5.
    expect(arrowsOn(found, pike)).toEqual({
        ...{ weaponDamage: 'better', attackSpeed: 'better', damagePerSecond: 'better' },
    });
    const weak = make('pike', { mightyTwoHanded: 7 });
    expect(signsOn(compare({ main, off }, { main: weak, off: weak }), weak)).toEqual({
        mightyTwoHanded: 'worse',
    });
});

it('compares two weapons, or one, with the two-handed one that comes off for them', () => {
    const [main, off] = [make('sword', { mighty: 4 }), make('sword', { mighty: 4 })];
    const pike = make('pike', { mightyTwoHanded: 7 });
    const both = compare({ main: pike, off: pike }, { main, off });
    expect(signsOn(both, main)).toEqual({ mighty: 'better' });
    expect(signsOn(both, off)).toEqual({ mighty: 'better' });
    expect(arrowsOn(both, main)).toEqual({ weaponDamage: 'worse', damagePerSecond: 'worse' });
    const one = compare({ main: pike, off: pike }, { main });
    expect(signsOn(one, main)).toEqual({ mighty: 'worse' });
});

it('counts all pellets of a weapon, and has a sign for them', () => {
    const [sword, shotgun] = [make('sword'), make('shotgun')];
    const found = compare({ main: sword }, { main: shotgun, off: shotgun });
    // As much for each shot, but six of them deal a quarter.
    expect(arrowsOn(found, shotgun)).toEqual({ damagePerSecond: 'better' });
    expect(signsOn(found, shotgun)).toEqual({ pellets: 'extra' });
});

it('makes no exception for a staff: little damage, and spell power as a gain', () => {
    const [main, off, staff] = [make('sword'), make('sword'), make('staff')];
    const worn = { main, off };
    const held = { main: staff, off: staff };
    expect(arrowsOn(compare(worn, held), staff)).toEqual({
        ...{ weaponDamage: 'worse', damagePerSecond: 'worse', spellPower: 'better' },
    });
    const back = compare(held, worn);
    expect(arrowsOn(back, main)).toEqual({ weaponDamage: 'better', damagePerSecond: 'better' });
    expect(arrowsOn(back, staff)).toEqual({ spellPower: 'worse' });
});

it('compares base stats that both have, and calls others a gain only if none is lost for them', () => {
    const swapCoats = (before: string, after: string) => {
        const [old, now] = [make(before), make(after)];
        const found = compare({ torso: old }, { torso: now });
        return [arrowsOn(found, old), arrowsOn(found, now)];
    };
    expect(swapCoats('coat', 'thickCoat')).toEqual([{}, { armor: 'better' }]);
    expect(swapCoats('thickCoat', 'coat')).toEqual([{}, { armor: 'worse' }]);
    expect(swapCoats('coat', 'coat')).toEqual([{}, {}]);
    expect(swapCoats('coat', 'warmCoat')).toEqual([{}, { health: 'better' }]);
    expect(swapCoats('warmCoat', 'coat')).toEqual([{ health: 'worse' }, {}]);
    // One in the place of the other.
    expect(swapCoats('coat', 'cloak')).toEqual([{}, {}]);
    expect(swapCoats('cloak', 'warmCoat')).toEqual([{}, {}]);
});

it('calls everything in an empty slot a gain', () => {
    const [coat, sword, other] = [make('coat', { tough: 3 }), make('sword'), make('club')];
    const found = compare({ main: sword }, { main: sword, torso: coat });
    expect(found.comesOff).toEqual([]);
    expect(signsOn(found, coat)).toEqual({ tough: 'extra' });
    expect(arrowsOn(found, coat)).toEqual({ armor: 'better' });
    // Also in a free hand.
    expect(arrowsOn(compare({ main: sword }, { main: sword, off: other }), other)).toEqual({
        ...{ weaponDamage: 'better', attackSpeed: 'better', damagePerSecond: 'better' },
    });
});

it('loses an implicit that a swap breaks, also on a piece that stays on', () => {
    const [head, torso, hands] = [make('smithsHat'), make('smithsCoat'), make('smithsGloves')];
    const [plain, good] = [make('gloves'), make('gloves', { tough: 3 })];
    const worn = { head, torso, hands };
    expect(signsOn(compare(worn, { ...worn, hands: plain }), head)).toEqual({
        'implicit:smiths': 'lost',
    });
    const swapped = compare(worn, { ...worn, hands: good });
    expect(signsOn(swapped, head)).toEqual({ 'implicit:smiths': 'lost' });
    expect(signsOn(swapped, good)).toEqual({ tough: 'extra' });
    // The third piece makes it work, and without that, nothing is lost with it.
    const back = compare({ ...worn, hands: plain }, worn);
    expect(signsOn(back, head)).toEqual({ 'implicit:smiths': 'extra' });
    const other = make('coat');
    expect(compare({ head, torso }, { head, torso: other }).lines).toEqual([]);
});

it('says when something that stays on comes to less, as what raised it goes', () => {
    const [gloves, belt] = [make('gloves', { tough: 5 }), make('belt', { strong: 5 })];
    const belted: Content = { ...content, items: { ...content.items, belt: thing('belt') } };
    const wearer = { kind: 'hero', inventory: { bag: [], worn: { hands: gloves, belt } } };
    const found = compareGear(belted, wearer, { hands: gloves });
    expect(signsOn(found, gloves)).toEqual({ tough: 'worse' });
    expect(found.lines.find(({ item }) => item.id === gloves.id)?.value).toBe(5);
});

it('has signs for what a unique does, as long as it does it', () => {
    const [ring, shy, plain, sword, other] = [
        ...[make('ring'), make('shyRing'), make('gloves')],
        ...[make('sword'), make('sword')],
    ] as [Item, Item, Item, Item, Item];
    expect(signsOn(compare({ hands: plain }, { hands: ring }), ring)).toEqual({ effect: 'extra' });
    const armed = { main: sword, off: other };
    expect(compare({ ...armed, hands: plain }, { ...armed, hands: shy }).lines).toEqual([]);
    expect(signsOn(compare({ main: sword }, { main: sword, hands: shy }), shy)).toEqual({
        effect: 'extra',
    });
});

it('finds nothing to say about wearing the same', () => {
    const worn = { main: make('foil', { tough: 3 }), torso: make('coat') };
    expect(compare(worn, worn)).toEqual({ comesOff: [], lines: [], stats: [] });
});
