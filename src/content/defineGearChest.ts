import type { EntityDef, Rarity, Theme } from '../sim/api.ts';
import { fitsSlot } from '../sim/api.ts';
import { actors } from './allActors.ts';
import { items } from './allItems.ts';

type ItemKind = keyof typeof items;

/** How close to it what it gave counts as still lying there. */
const NEAR = 5;

/** What a chest rolls what it gives at: one level, and rarities in turn. */
export interface ChestRolls {
    level: number;
    rarities: readonly Rarity[];
}

/**
 * A chest for trying things on. It never runs out: one of everything that it holds and that fits
 * whoever opens it, once they have taken what it gave them before. With `rolls`, each is rolled
 * anew, at the rarities in turn.
 */
export function defineGearChest(
    gear: readonly ItemKind[],
    theme: Theme,
    rolls?: ChestRolls,
): EntityDef {
    return {
        model: {
            name: 'chest',
            color: theme.main,
            light: { color: theme.main, intensity: 10, range: 6 },
        },
        vfx: { use: { style: 'nova', theme, radius: 2.2 } },
        solid: 0.8,
        reach: 2.4,
        prompt: () => 'Open the chest',
        interact(ctx) {
            const { entity, user } = ctx;
            const isLeft = ctx.drops.some(
                ({ owner, position }) =>
                    owner === user.id &&
                    Math.hypot(position.x - entity.position.x, position.y - entity.position.y) <
                        NEAR,
            );
            if (isLeft) return;
            const slots = actors[user.kind as keyof typeof actors]?.body?.slots ?? [];
            const counts = new Map<string, number>();
            for (const { takes } of slots) counts.set(takes, (counts.get(takes) ?? 0) + 1);
            // Everything that each kind of slot takes, and the same again where there are more
            // slots than that, such as boots for the hind hooves.
            const kinds = [...counts].flatMap(([takes, count]) => {
                const held = gear.filter((kind) => fitsSlot(items[kind], { takes }));
                const times = held.length === 0 ? 0 : Math.max(held.length, count);
                return Array.from({ length: times }, (_, index) => held[index % held.length]!);
            });
            if (!rolls) {
                ctx.dropItems(kinds);
                return;
            }
            const { level, rarities } = rolls;
            ctx.dropItems(
                kinds.map((kind, index) =>
                    ctx.rollItem(kind, level, rarities[index % rarities.length] ?? 'common'),
                ),
            );
        },
    };
}
