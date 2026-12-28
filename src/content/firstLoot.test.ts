import { describe, expect, it } from 'vitest';
import { getRarityFor, openFor } from '../sim/affixes.ts';
import { getActorDef } from '../sim/content.ts';
import { fitsSlot, getItemDef } from '../sim/items.ts';
import { findRecipeProblem } from '../sim/lootQueue.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

const everyone = Object.entries(content.classes).flatMap(([kind, { bodies }]) =>
    bodies.map((body) => [kind, body] as const),
);

describe.each(everyone)('the first loot of a %s who is a %s', (kind, body) => {
    const actor = spawnActor(createWorld(1), content, kind, { x: 0, y: 0 }, { body });
    const { lootQueue = [] } = actor;
    const defs = lootQueue.map((recipe) => getItemDef(content, recipe.kind));

    it('can all drop in the first rift', () => {
        for (const recipe of lootQueue)
            expect(findRecipeProblem(openFor(content, kind), recipe, 1)).toBeUndefined();
    });

    it('has something for every slot, one weapon, and nothing that is left over', () => {
        const { slots = [] } = getActorDef(content, actor).body ?? {};
        const clothes = slots.filter(({ takes }) => takes !== 'weapon');
        for (const slot of clothes) {
            const alike = clothes.filter(({ takes }) => takes === slot.takes);
            const fitting = defs.filter((def) => fitsSlot(def, slot));
            expect(fitting, slot.name).toHaveLength(alike.length);
        }
        expect(defs.filter(({ weapon }) => weapon)).toHaveLength(1);
        expect(defs).toHaveLength(clothes.length + 1);
    });

    it('is common, or magic with one affix that needs no condition', () => {
        for (const { affixes = [] } of lootQueue) {
            expect(['common', 'magic']).toContain(getRarityFor(affixes.length));
            expect(affixes.length).toBeLessThanOrEqual(1);
            for (const one of affixes) {
                const affix = 'id' in one ? openFor(content).affixes?.[one.id] : undefined;
                expect(affix, 'named by its id').toBeDefined();
                for (const part of ['when', 'against', 'afterDodge', 'needs'])
                    expect(Object.keys(affix ?? {})).not.toContain(part);
            }
        }
    });

    it('finishes no outfit', () => {
        const outfits = Map.groupBy(
            [...new Set(defs)].filter(({ outfit }) => outfit !== undefined),
            ({ outfit }) => outfit,
        );
        for (const [name, pieces] of outfits) expect(pieces.length, name).toBeLessThanOrEqual(3);
    });
});
