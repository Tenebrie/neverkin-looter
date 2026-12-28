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
        `Restore ${value} health to allies in your [[presence]] after they land a [[killing blow]]`,
    react: {
        allyKillOrAssist(ctx, { ally }) {
            if (ctx.friendsNear(ctx.self.position, PRESENCE).includes(ally))
                ctx.heal(ally, ctx.value);
        },
    },
});
