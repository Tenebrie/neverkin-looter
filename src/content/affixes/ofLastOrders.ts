import { defineAffix } from '../defineAffix.ts';
import { PRESENCE } from '../gameWords.ts';

/** Co-op: a round on the house. Everyone near the wearer drinks to their own killing blows. */
export const ofLastOrders = defineAffix({
    name: 'of Last Orders',
    kind: 'suffix',
    family: 'harvest',
    rollsOn: { hands: ['supporting'] },
    tiers: [{ level: 1, min: 2, max: 3 }],
    grows: true,
    describe: (value) =>
        `Allies in your [[presence]] restore ${value} health on landing a [[killing blow]]`,
    react: {
        allyKillingBlow(ctx, { by }) {
            if (ctx.friendsNear(ctx.wearer.position, PRESENCE).includes(by))
                ctx.heal(by, ctx.value);
        },
    },
});
