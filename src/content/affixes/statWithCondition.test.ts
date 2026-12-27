import { describe, expect, it } from 'vitest';
import { canRollOn } from '../../sim/affixes.ts';
import { listTurns } from '../../sim/crafting.ts';
import { getItemDef } from '../../sim/items.ts';
import { getStats } from '../../sim/stats.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content } from '../gameContent.ts';
import { statsWithCondition } from './statWithCondition.ts';

/** One for each slot that has any of them. */
const ITEMS = {
    ...{ torso: 'quiltedVest', waist: 'ropeBelt', legs: 'patchworkSkirt' },
    ...{ back: 'saddlebags', feet: 'softBoots' },
} as const;

/** What a winding key makes of an affix, one turn after another, until it is back where it began. */
function turnAround(kind: string, first: string): string[] {
    const round: string[] = [];
    for (let id = first; !round.includes(id) && round.length < 20;) {
        round.push(id);
        const affix = { id, value: 5 };
        const item = { id: 1, kind, level: 1, affixes: [affix] };
        const [next] = listTurns(content, item, affix, (steps) => (steps === 1 ? 1 : 0));
        id = next?.affixes[0]?.id ?? id;
    }
    return round;
}

const textOf = (id: string) => {
    const def = statsWithCondition[id];
    return def?.when?.text ?? def?.afterDodge?.text ?? '';
};
const statsOf = (id: string) => {
    const def = statsWithCondition[id];
    return Object.keys((def?.when ?? def?.afterDodge)?.stats(10, {}) ?? {});
};
const listOn = (kind: string) =>
    Object.entries(statsWithCondition).flatMap(([id, def]) =>
        canRollOn(def, getItemDef(content, kind)) ? [id] : [],
    );

describe('a stat with a condition', () => {
    it.each(Object.entries(ITEMS))('keeps its stat on %s when a key turns it', (_slot, kind) => {
        const all = listOn(kind);
        expect(all.length).toBeGreaterThan(2);
        for (const id of all) {
            const round = turnAround(kind, id);
            expect(round.length).toBeGreaterThan(1);
            for (const other of round) expect(statsOf(other)).toEqual(statsOf(id));
            expect(new Set(round.map(textOf)).size).toBe(round.length);
        }
    });

    it('has conditions of one theme on each slot, in the same order for every stat', () => {
        for (const kind of Object.values(ITEMS)) {
            const orders = listOn(kind).map((id) => {
                const texts = turnAround(kind, id).map(textOf);
                const first = [...texts].sort()[0] ?? '';
                const at = texts.indexOf(first);
                return [...texts.slice(at), ...texts.slice(0, at)].join(' > ');
            });
            expect(new Set(orders).size).toBe(1);
        }
    });

    it('counts haste and armor for a short while after a dodge', () => {
        const world = createWorld(1);
        const hero = spawnActor(world, content, 'hexdealer', { x: 0, y: 0 });
        const armorAt = (sinceDodge?: number) => {
            const { inventory } = hero;
            if (!inventory) throw new Error('No inventory');
            const feet = {
                id: 1,
                kind: 'softBoots',
                level: 1,
                affixes: [{ id: 'ofTheNearMiss', value: 12 }],
            };
            const actor = {
                ...hero,
                inventory: { ...inventory, worn: { ...inventory.worn, feet } },
            };
            if (sinceDodge === undefined) delete actor.sinceDodge;
            else actor.sinceDodge = sinceDodge;
            return getStats(content, actor).armor;
        };
        expect(armorAt(60) - armorAt()).toBeCloseTo(12);
        expect(armorAt(121)).toBe(armorAt());
    });
});
