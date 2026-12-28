import { describe, expect, it } from 'vitest';
import { getItemAlignment } from '../client/alignmentBar.ts';
import { describeAffix } from '../client/statText.ts';
import type { AffixDef, Rarity } from './affixes.ts';
import {
    alterDef,
    canRollOn,
    getAlteredDef,
    getRarity,
    listAffixesFor,
    RARITIES,
    rollItem,
} from './affixes.ts';
import type { Content } from './content.ts';
import type { Item, ItemDef } from './items.ts';
import { getItemTags } from './itemTags.ts';
import { createRng } from './rng.ts';
import { getDamageMix } from './stats.ts';
import { pickWeapons } from './weapons.ts';

// Affixes that alter the item they are on, and those that nothing rolls. Fixed test affixes, so that
// live ones can change without these tests.

const sword: ItemDef = {
    ...{ name: 'Sword', wornOn: 'hand', shape: ['#'], icon: '' },
    weapon: {
        ...{ kind: 'blade', fights: 'melee', power: 'attack' },
        damage: { min: 1, max: 1 },
    },
    weakType: 'physical',
};
const glove: ItemDef = { name: 'Glove', wornOn: 'glove', shape: ['#'], icon: '' };

const affix = (kind: AffixDef['kind'], family: string, rest: Partial<AffixDef> = {}): AffixDef => ({
    ...{ name: family, kind, family, rollsOn: { hand: 'any', glove: 'any' } },
    tiers: [{ level: 1, min: 1, max: 5 }],
    ...rest,
});
const listPlain = (kind: AffixDef['kind'], count: number) =>
    Object.fromEntries(
        Array.from({ length: count }, (_, index) => [
            `${kind}${index}`,
            affix(kind, `${kind}${index}`),
        ]),
    );
const kindly = affix('prefix', 'altered', { alters: { tags: ['kind'] } });
const burning = affix('prefix', 'altered', { alters: { weakType: 'fire' } });
const askers = {
    helping: affix('prefix', 'help', { rollsOn: { hand: ['kind'], glove: ['kind'] } }),
    ofHelp: affix('suffix', 'helpful', { rollsOn: { hand: ['kind'], glove: ['kind'] } }),
    ofFlames: affix('suffix', 'flames', { rollsOn: { hand: ['fire'] } }),
    ofIron: affix('suffix', 'iron', { rollsOn: { hand: ['physical'] } }),
};

const toContent = (affixes: Record<string, AffixDef>): Content => ({
    ...{ room: { width: 20, height: 20 }, skills: {}, affixes, items: { sword, glove } },
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50 },
            ...{ maxHealth: 10, skills: [] },
            body: {
                slots: [
                    ...['main', 'off'].map((name) => ({
                        ...{ name, label: name, takes: 'hand' },
                        ...{ at: { x: 0, y: 0 }, size: { width: 1, height: 1 } },
                    })),
                    {
                        ...{ name: 'glove', label: 'glove', takes: 'glove' },
                        ...{ at: { x: 0, y: 0 }, size: { width: 1, height: 1 } },
                    },
                ],
                size: { width: 1, height: 1 },
            },
        },
    },
});
const both = {
    ...{ kindly, burning },
    ...{ ...listPlain('prefix', 4), ...listPlain('suffix', 4), ...askers },
};

const ROLLS = 8000;
const rollMany = (
    content: Content,
    rarity: Rarity,
    kind = 'sword',
    options?: Parameters<typeof rollItem>[5],
) => {
    const rng = createRng(7);
    return Array.from({ length: ROLLS }, () => rollItem(content, kind, 1, rarity, rng, options));
};
const idsOf = ({ affixes = [] }: Pick<Item, 'affixes'>) => affixes.map(({ id }) => id);
/** The share of these that something holds for. */
const getShare = <T>(all: readonly T[], holds: (one: T) => boolean) =>
    all.filter(holds).length / all.length;

/** The same affixes, of which none alters anything and nothing asks for what that would give. */
const withoutAltering = (affixes: Record<string, AffixDef>) =>
    Object.fromEntries(
        Object.entries(affixes)
            .filter(([, { rollsOn }]) => rollsOn.hand !== undefined && rollsOn.hand[0] !== 'kind')
            .map(([id, def]) => {
                const plain = { ...def };
                delete plain.alters;
                return [id, plain];
            }),
    );

describe('an affix that alters its item', () => {
    it.each(['magic', 'rare', 'legendary'] as const)(
        'is on as many %s items as if it altered nothing',
        (rarity) => {
            const isAltered = (item: Pick<Item, 'affixes'>) =>
                idsOf(item).some((id) => id === 'kindly' || id === 'burning');
            const now = getShare(rollMany(toContent(both), rarity), isAltered);
            const before = getShare(rollMany(toContent(withoutAltering(both)), rarity), isAltered);
            expect(before).toBeGreaterThan(0.05);
            expect(Math.abs(now - before)).toBeLessThan(0.02);
        },
    );

    it('is as often next to one of another such family as if neither altered anything', () => {
        const affixes = {
            ...both,
            holy: affix('prefix', 'other', { alters: { tags: ['holy'] } }),
        };
        const count = (some: Record<string, AffixDef>) => {
            const all = rollMany(toContent(some), 'rare').map(idsOf);
            const has = (ids: string[], family: string) =>
                ids.some((id) => some[id]?.family === family);
            return [
                getShare(all, (ids) => has(ids, 'altered') && has(ids, 'other')),
                getShare(all, (ids) => has(ids, 'altered') || has(ids, 'other')),
            ];
        };
        const [now, before] = [count(affixes), count(withoutAltering(affixes))];
        for (const [index, share] of now.entries())
            expect(Math.abs(share - (before[index] ?? 0))).toBeLessThan(0.02);
    });

    it('opens the item to what asks for what it gives, and closes it to what no longer fits', () => {
        const all = rollMany(toContent(both), 'rare').map(idsOf);
        const [kind, hot, plain] = [
            all.filter((ids) => ids.includes('kindly')),
            all.filter((ids) => ids.includes('burning')),
            all.filter((ids) => !ids.includes('kindly') && !ids.includes('burning')),
        ];
        const has = (id: string) => (ids: string[]) => ids.includes(id);
        for (const id of ['helping', 'ofHelp']) {
            expect(getShare(kind, has(id))).toBeGreaterThan(0.1);
            expect(getShare([...hot, ...plain], has(id))).toBe(0);
        }
        expect(getShare(hot, has('ofFlames'))).toBeGreaterThan(0.1);
        expect(getShare(hot, has('ofIron'))).toBe(0);
        expect(getShare([...kind, ...plain], has('ofFlames'))).toBe(0);
        expect(getShare(plain, has('ofIron'))).toBeGreaterThan(0.1);
    });

    it.each(['magic', 'rare', 'legendary'] as const)(
        'leaves a %s item what its rarity says',
        (rarity) => {
            const content = toContent(both);
            const { least, most, ofEach } = RARITIES[rarity];
            for (const options of [{}, { affixCount: most }])
                for (const item of rollMany(content, rarity, 'sword', options)) {
                    const defs = idsOf(item).flatMap((id) => content.affixes?.[id] ?? []);
                    const kinds = defs.map(({ kind }) => kind);
                    expect(getRarity(item)).toBe(rarity);
                    expect(defs.length).toBeGreaterThanOrEqual(
                        'affixCount' in options ? most : least,
                    );
                    expect(new Set(defs.map(({ family }) => family)).size).toBe(defs.length);
                    // Prefixes first, as on any item.
                    expect(kinds).toEqual(kinds.toSorted());
                    for (const kind of ['prefix', 'suffix'])
                        expect(kinds.filter((one) => one === kind).length).toBeLessThanOrEqual(
                            ofEach,
                        );
                }
        },
    );

    it('fills up what its item had too few affixes for', () => {
        const few = {
            ...{ kindly, helping: askers.helping, ofHelp: askers.ofHelp },
            ...{ ...listPlain('prefix', 1), ...listPlain('suffix', 1) },
        };
        const all = rollMany(toContent(few), 'rare', 'sword', { affixCount: 4 }).map(idsOf);
        expect(new Set(all.map((ids) => ids.toSorted().join()))).toEqual(
            // The two prefixes there are, of which one alters it, and what that opens.
            new Set(['kindly,ofHelp,prefix0,suffix0', 'helping,kindly,ofHelp,suffix0']),
        );
    });

    it('leaves a guaranteed family on the item, also one that only it opens', () => {
        const sure = {
            ...both,
            striding: affix('prefix', 'stride', { guaranteed: true }),
        };
        for (const item of rollMany(toContent(sure), 'rare'))
            expect(idsOf(item)).toContain('striding');
        const opened = { ...both, helping: { ...askers.helping, guaranteed: true } };
        const [some] = rollMany(toContent(opened), 'legendary', 'sword', {
            ...{ affixCount: 6, wanted: ['kindly'] },
        });
        expect(some && idsOf(some)).toContain('helping');
    });

    it('makes room for what is wanted next to it, whichever is named first', () => {
        const content = toContent(both);
        const rng = createRng(3);
        for (const wanted of [
            ['kindly', 'helping', 'ofHelp'],
            ['ofHelp', 'helping', 'kindly'],
        ])
            for (let roll = 0; roll < 200; roll++)
                expect(idsOf(rollItem(content, 'sword', 1, 'rare', rng, { wanted }))).toEqual(
                    expect.arrayContaining(wanted),
                );
        // By itself, it is only for an item that something altered.
        const alone = rollItem(content, 'sword', 1, 'rare', rng, { wanted: ['burning', 'ofHelp'] });
        expect(idsOf(alone)).toContain('burning');
        expect(idsOf(alone)).not.toContain('ofHelp');
    });

    it('changes nothing about how items roll that it isn’t for', () => {
        const elsewhere = { ...kindly, rollsOn: { feet: 'any' } } as const;
        const others = { ...listPlain('prefix', 4), ...listPlain('suffix', 4) };
        expect(rollMany(toContent({ ...others, elsewhere }), 'rare')).toEqual(
            rollMany(toContent(others), 'rare'),
        );
    });
});

it('never lets one that nobody asked for push out one that is wanted', () => {
    const affixes = { burning, ...listPlain('suffix', 3), ofIron: askers.ofIron };
    const all = rollMany(toContent(affixes), 'rare', 'sword', { wanted: ['ofIron'] });
    expect(getShare(all, (item) => idsOf(item).includes('ofIron'))).toBe(1);
});

describe('what an item is with what alters it', () => {
    const content = toContent(both);
    const hot = { id: 1, kind: 'sword', level: 1, affixes: [{ id: 'burning', value: 1 }] };
    const wear = (worn: Record<string, Item>) => ({
        ...{ kind: 'hero', buffs: {}, inventory: { bag: [], worn } },
    });

    it('has a tag for how many hands a weapon takes', () => {
        expect(getItemTags(sword)).toContain('oneHanded');
        expect(getItemTags({ ...sword, fills: 2 })).toContain('twoHanded');
        expect(getItemTags({ ...sword, fills: 2 })).not.toContain('oneHanded');
        expect(getItemTags({ ...glove, fills: 2 })).toEqual([]);
    });

    it('never rolls a type that it has already, but keeps one', () => {
        const honing = affix('prefix', 'altered', { alters: { weakType: 'physical' } });
        const content = toContent({ burning, honing });
        const listOn = (def: ItemDef) => listAffixesFor(content, def).map(([id]) => id);
        expect(listOn(sword)).toEqual(['burning']);
        expect(listOn({ ...sword, weakType: 'fire' })).toEqual(['honing']);
        const honed = { kind: 'sword', affixes: [{ id: 'honing', value: 1 }] };
        expect(getAlteredDef(content, honed).weakType).toBe('physical');
        // A tag that it has already comes with something else.
        const twice = toContent({ kindly });
        expect(listAffixesFor(twice, { ...sword, tags: ['kind'] })).toHaveLength(1);
    });

    it('has the type of its weapon as a tag, which changes with it', () => {
        expect(getItemTags(sword)).toEqual(['blade', 'melee', 'attack', 'oneHanded', 'physical']);
        expect(getItemTags(getAlteredDef(content, hot))).toEqual([
            ...['blade', 'melee', 'attack', 'oneHanded', 'fire'],
        ]);
        expect(canRollOn(askers.ofFlames, alterDef(sword, burning))).toBe(true);
    });

    it('deals the new type wherever that shows', () => {
        expect(getDamageMix(content, wear({ main: hot }))).toEqual({ fire: 1 });
        expect(getItemAlignment(getAlteredDef(content, hot)).weak).toEqual({ fire: 1 });
        const plain = { id: 2, kind: 'sword', level: 1 };
        expect(getDamageMix(content, wear({ main: hot, off: plain }))).toEqual({
            ...{ fire: 0.5, physical: 0.5 },
        });
    });

    it('stays nobody’s damage on what is no weapon', () => {
        const warm = { ...hot, kind: 'glove' };
        const plain = { id: 2, kind: 'sword', level: 1 };
        expect(getItemTags(getAlteredDef(content, warm))).toEqual([]);
        expect(getDamageMix(content, wear({ main: plain, glove: warm }))).toEqual({ physical: 1 });
    });

    it('is of the same use to skills, which go by its kind', () => {
        const { weapon, weakType } = sword;
        if (!weapon || !weakType) throw new Error('The sword of these tests has changed');
        const held = [{ weapon, weakType }];
        expect(pickWeapons(content, held, 'physical')).toEqual(held);
        expect(pickWeapons(content, held, 'fire')).toBeUndefined();
    });
});

describe('a shelved affix', () => {
    const prefix0 = affix('prefix', 'prefix0', { shelved: true });
    const content = toContent({ ...both, prefix0 });

    it('never rolls, not even if it is wanted', () => {
        expect(listAffixesFor(content, sword).map(([id]) => id)).not.toContain('prefix0');
        const all = rollMany(content, 'legendary', 'sword', { wanted: ['prefix0'] });
        expect(all.some((item) => idsOf(item).includes('prefix0'))).toBe(false);
    });

    it('works as ever on an item that has it', () => {
        const affixes = {
            sharp: affix('prefix', 'edge', {
                ...{ shelved: true, types: () => ({ cold: 1 }) },
                describe: (value: number) => `Cuts ${value}`,
            }),
        };
        const item = { id: 1, kind: 'sword', level: 1, affixes: [{ id: 'sharp', value: 3 }] };
        const old = toContent(affixes);
        expect(getDamageMix(old, wearAlone(item))).toEqual({ cold: 1 });
        expect(describeAffix(old, item, { id: 'sharp', value: 3 }).at(-1)?.text).toBe('Cuts 3');
    });
});

const wearAlone = (item: Item) => ({
    ...{ kind: 'hero', buffs: {}, inventory: { bag: [], worn: { main: item } } },
});

it('gives each line of an affix one of its own, without empty ones', () => {
    const affixes = {
        two: affix('prefix', 'two', { describe: (value) => `Gain ${value}\n\nLose ${value}\n \n` }),
        held: affix('prefix', 'held', {
            when: {
                text: '{stat}\nwhile tall',
                holds: () => true,
                stats: () => ({ armor: 2 }),
            },
        }),
    };
    const item = { id: 1, kind: 'sword', level: 1 };
    expect(describeAffix(toContent(affixes), item, { id: 'two', value: 4 })).toEqual([
        { text: 'Gain 4', conditional: false },
        { text: 'Lose 4', conditional: false },
    ]);
    expect(describeAffix(toContent(affixes), item, { id: 'held', value: 1 })).toEqual([
        { text: 'Gain +2 armor', conditional: true },
        { text: 'while tall', conditional: true },
    ]);
});
