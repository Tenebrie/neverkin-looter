import { expect, it } from 'vitest';
import {
    defineAffix,
    findTier,
    getAffixDef,
    getRarity,
    getRollRange,
    listAffixesFor,
    RARITIES,
    rollItem,
} from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { CraftOutcome } from '../sim/crafting.ts';
import { craft, listOutcomes } from '../sim/crafting.ts';
import type { Item } from '../sim/items.ts';
import { createRng, getNextFloat } from '../sim/rng.ts';
import { content } from './gameContent.ts';

const { items } = content;

/** An item after a memento was used on it, or undefined if it can't be. */
function use(kind: string, item: Item, affix: string | null = null, seed = 1): Item | undefined {
    const place = (x: number, one: Item) => ({ x, y: 0, turns: 0 as const, item: one });
    const bag = [place(0, { id: 2, kind }), place(1, item)];
    const action = { type: 'craft', tool: 2, item: item.id, affix } as const;
    return craft(content, createRng(seed), { bag, worn: {} }, action)?.inventory.bag[0]?.item;
}

it('makes a legendary with six affixes of any common item, one memento at a time', () => {
    const LADDER = [
        ['whiteThread', 'magic'],
        ['blueThread', 'magic'],
        ['blueThread', 'rare'],
        ['yellowThread', 'rare'],
        ['yellowThread', 'legendary'],
        ['orangeThread', 'legendary'],
    ] as const;
    const adders = [...new Set(LADDER.map(([kind]) => kind))];
    for (const [kind, def] of Object.entries(items)) {
        if (def.memento || listAffixesFor(content, def).length === 0) continue;
        let item: Item = { id: 1, kind, level: 8 };
        for (const [index, [memento, rarity]] of LADDER.entries()) {
            for (const other of adders)
                if (other !== memento)
                    expect(use(other, item), `${other} on ${kind}`).toBeUndefined();
            const next = use(memento, item, null, index);
            // Some have too few families for more, which drops can't have either.
            if (!next) {
                expect(index, `${memento} on ${kind}`).toBeGreaterThanOrEqual(4);
                break;
            }
            expect(getRarity(next), kind).toBe(rarity);
            expect(next.affixes?.slice(0, index)).toEqual(item.affixes ?? []);
            item = next;
        }
    }
});

/** How likely each place on a wheel of this size is, from the next one to the one before. */
function listChances(
    kind: 'windingKey' | 'mirroredWindingKey' | 'chaoticWindingKey',
    size: number,
) {
    const ids = Array.from({ length: size }, (_, index) => `ward${index}`);
    const ward = defineAffix({
        ...{ name: '', kind: 'prefix', family: 'ward', rollsOn: { torso: 'any' } },
        tiers: [{ level: 1, min: 1, max: 1 }],
    });
    const affixes = Object.fromEntries(ids.map((id) => [id, ward]));
    const item: Item = {
        id: 1,
        kind: 'quiltedVest',
        level: 60,
        affixes: [{ id: 'ward0', value: 1 }],
    };
    const outcomes = listOutcomes({ ...content, affixes }, { kind }, item, 'ward0');
    const isFor = (id: string) => (one: CraftOutcome) => one.affixes.some((made) => made.id === id);
    return ids.slice(1).map((id) => outcomes.find(isFor(id))?.chance ?? 0);
}

it('turns to the next or the previous one, whatever the size of the wheel', () => {
    expect(listChances('windingKey', 5)).toEqual([1, 0, 0, 0]);
    expect(listChances('mirroredWindingKey', 5)).toEqual([0, 0, 0, 1]);
    expect(listChances('windingKey', 2)).toEqual([1]);
    expect(listChances('mirroredWindingKey', 2)).toEqual([1]);
});

it('gives those next to it disadvantage, as with two dice, where there are others', () => {
    const [next = 0, second = 0, , , , , , previous = 0] = listChances('chaoticWindingKey', 9);
    expect(next + previous).toBeCloseTo((2 / 8) ** 2);
    expect(next).toBeCloseTo(previous);
    expect(second).toBeCloseTo((1 - (2 / 8) ** 2) / 6);
    expect(listChances('chaoticWindingKey', 3)).toEqual([0.5, 0.5]);
    expect(listChances('chaoticWindingKey', 2)).toEqual([1]);
});

it('levels all other affixes with the chosen one, and leaves alone what always rolls the same', () => {
    for (let seed = 0; seed < 200; seed++) {
        const item = {
            id: 1,
            ...rollItem(content, 'quiltedVest', 8, 'legendary', createRng(seed)),
        };
        for (const { id, value } of item.affixes ?? []) {
            const levelled = use('spiritLevel', item, id);
            if (!levelled) continue;
            expect(levelled.affixes?.map((one) => one.id)).toEqual(
                item.affixes?.map((one) => one.id),
            );
            expect(levelled.affixes?.find((one) => one.id === id)?.value).toBe(value);
            // Once is enough.
            expect(use('spiritLevel', levelled, id)).toBeUndefined();
        }
    }
});

it('takes every affix that grows to its best tier, one tier at a time', () => {
    for (let seed = 0; seed < 50; seed++) {
        const rolled = rollItem(content, 'quiltedVest', 10, 'legendary', createRng(seed));
        for (const { id } of rolled.affixes ?? []) {
            const def = getAffixDef(content, id);
            let item: Item = { id: 1, ...rolled };
            const rankOf = ({ affixes = [] }: Item) =>
                findTier(def, 10, affixes.find((one) => one.id === id)?.value ?? 0)?.rank ?? 0;
            for (let rank = rankOf(item); rank > 1; rank--) {
                item = use('elevatorButton', item, id, seed) ?? item;
                expect(rankOf(item), id).toBe(rank - 1);
            }
            expect(use('elevatorButton', item, id), id).toBeUndefined();
        }
    }
});

it('never climbs to a perfect item by levelling back and forth', () => {
    // One with many values, and one with two, which would round up.
    const ward = (family: string, max: number) =>
        defineAffix({
            ...{ name: '', kind: 'prefix', family, rollsOn: { torso: 'any' } },
            tiers: [{ level: 1, min: 1, max }],
        });
    const own = { ...content, affixes: { fine: ward('fine', 11), coarse: ward('coarse', 2) } };
    const affixes = [
        { id: 'fine', value: 6 },
        { id: 'coarse', value: 1 },
    ];
    const vest = { id: 1, kind: 'quiltedVest', level: 1, affixes };
    const [outcome] = listOutcomes(own, { kind: 'spiritLevel' }, vest, 'fine');
    expect(outcome).toBeUndefined();
    const lucky = {
        ...vest,
        affixes: [
            { id: 'fine', value: 10 },
            { id: 'coarse', value: 2 },
        ],
    };
    const [levelled] = listOutcomes(own, { kind: 'spiritLevel' }, lucky, 'fine');
    expect(levelled?.affixes).toEqual([
        { id: 'fine', value: 10 },
        { id: 'coarse', value: 1 },
    ]);
});

it('keeps items within the rules of rarities, families and limits, whatever is used on them', () => {
    const mementos = Object.keys(items).filter(
        (kind) => (items as Content['items'])?.[kind]?.memento,
    );
    let crafted = 0;
    for (const [kind, def] of Object.entries(items)) {
        if (def.memento) continue;
        for (const level of [1, 6, 20]) {
            const rng = createRng(level);
            const random = (count: number) => Math.floor(getNextFloat(rng) * count);
            let item: Item = { id: 1, ...rollItem(content, kind, level, 'magic', rng) };
            for (let step = 0; step < 40; step++) {
                const tool = mementos[random(mementos.length)] ?? '';
                const ids = [null, ...(item.affixes ?? []).map(({ id }) => id)];
                const next = use(tool, item, ids[random(ids.length)] ?? null, step);
                if (!next) continue;
                crafted++;
                const all = (next.affixes ?? []).map((one) => {
                    const affix = getAffixDef(content, one.id);
                    return { ...one, affix, range: getRollRange(affix, level) };
                });
                const families = all.map(({ affix }) => affix.family);
                expect(new Set(families).size, families.join()).toBe(families.length);
                const { ofEach } = RARITIES[getRarity(next)];
                for (const side of ['prefix', 'suffix'])
                    expect(
                        all.filter(({ affix }) => affix.kind === side).length,
                    ).toBeLessThanOrEqual(ofEach);
                for (const { id, value, range } of all) {
                    if (!range) throw new Error(`${id} has no tier at ${level}`);
                    expect(value, id).toBeGreaterThanOrEqual(range.min);
                    expect(value, id).toBeLessThanOrEqual(range.max);
                }
                item = next;
            }
        }
    }
    expect(crafted).toBeGreaterThan(500);
});
