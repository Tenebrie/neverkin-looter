import type { EntityDef } from '../../sim/api.ts';
import { actors } from '../allActors.ts';
import type { items } from '../allItems.ts';
import type { Wearable } from '../defineItem.ts';

type ItemKind = keyof typeof items;

/** What it gives for each kind of slot. */
const GEAR: Record<Wearable, readonly ItemKind[]> = {
    head: ['pointedHat'],
    torso: ['quiltedVest', 'firefightersCoat'],
    waist: ['ropeBelt', 'emitterBelt'],
    legs: ['patchworkSkirt'],
    hands: ['workGloves', 'frostMittens', 'weldingGloves'],
    feet: ['softBoots'],
    back: ['saddlebags'],
    weapon: ['paringKnife', 'hatchet', 'flarePistol', 'tarotDeck', 'ashSpear'],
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
        const counts = new Map<string, number>();
        for (const { takes } of slots) counts.set(takes, (counts.get(takes) ?? 0) + 1);
        // Everything of each kind, and the same again where there are more slots than that, such as
        // boots for the hind hooves.
        const kinds = [...counts].flatMap(([takes, count]) => {
            const gear = (GEAR as Record<string, readonly ItemKind[] | undefined>)[takes] ?? [];
            const times = gear.length === 0 ? 0 : Math.max(gear.length, count);
            return Array.from({ length: times }, (_, index) => gear[index % gear.length]!);
        });
        ctx.dropItems(kinds);
    },
};
