import type { EntityDef } from '../../sim/api.ts';
import { actors } from '../allActors.ts';
import type { items } from '../allItems.ts';
import type { Wearable } from '../defineItem.ts';

type ItemKind = keyof typeof items;

/** What it gives for each kind of slot. */
const GEAR: Record<Wearable, readonly ItemKind[]> = {
    head: ['pointedHat'],
    torso: ['quiltedVest'],
    waist: ['ropeBelt'],
    legs: ['patchworkSkirt'],
    hands: ['workGloves'],
    feet: ['softBoots'],
    back: ['saddlebags'],
    weapon: ['paringKnife', 'hatchet'],
};

const gold = { hot: 0xfff4c8, main: 0xffc65a, deep: 0x9a6a10 };

/** How close to it what it gave counts as still lying there. */
const NEAR = 5;

/**
 * For trying things on. It never runs out: one of everything that fits whoever opens it, once they
 * have taken what it gave them before.
 */
export const fancyChest: EntityDef = {
    model: {
        name: 'chest',
        color: gold.main,
        light: { color: gold.main, intensity: 10, range: 6 },
    },
    vfx: { use: { style: 'nova', theme: gold, radius: 2.2 } },
    solid: 0.8,
    reach: 2.4,
    prompt: () => 'Open the chest',
    interact(ctx) {
        const { entity, user } = ctx;
        const isLeft = ctx.drops.some(
            ({ owner, position }) =>
                owner === user.id &&
                Math.hypot(position.x - entity.position.x, position.y - entity.position.y) < NEAR,
        );
        if (isLeft) return;
        const slots = actors[user.kind as keyof typeof actors]?.body?.slots ?? [];
        const given = new Map<string, number>();
        const kinds = slots.flatMap(({ takes }) => {
            const count = given.get(takes) ?? 0;
            given.set(takes, count + 1);
            const gear = (GEAR as Record<string, readonly ItemKind[] | undefined>)[takes] ?? [];
            // Slots that take the same get the next one, or the same again, such as boots for
            // the hind hooves.
            return gear[count % gear.length] ?? [];
        });
        ctx.dropItems([...kinds, 'ashSpear']);
    },
};
