import { defineAffix } from '../defineAffix.ts';

/** How far friends may be, in world units. */
const REACH = 8;

/** Co-op: a round on the house. Kills heal friends nearby, but not the one who made them. */
export const ofLastOrders = defineAffix({
    name: 'of Last Orders',
    kind: 'suffix',
    family: 'lastOrders',
    rollsOn: { waist: 'any', torso: 'any', back: 'any', head: 'any' },
    tiers: [{ level: 1, min: 3, max: 3 }],
    grows: true,
    describe: (value) => `Your kills heal other players within ${REACH} m for ${value}.`,
    react: {
        kill(ctx) {
            for (const friend of ctx.friendsNear(ctx.wearer.position, REACH))
                if (friend !== ctx.wearer) ctx.heal(friend, ctx.value);
        },
    },
});
