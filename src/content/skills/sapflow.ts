import type { BuffDef } from '../../sim/api.ts';
import { definePlayerSkill, toRadians, CAST_PACE } from '../defineSkill.ts';
import { limitThrow } from '../limitThrow.ts';
import { costsSap, SAP_THEME } from '../treeSap.ts';
import { forBriar } from '../forestLook.ts';

const COST = 40;
/** A share of the maximum health of whoever is healed. */
const HEALING = 0.3;
const percent = (share: number) => `${Math.round(share * 100)}%`;
const SECONDS = 6;
const ICON =
    'M12 2 C16 8 19 11.5 19 15 A7 7 0 0 1 5 15 C5 11.5 8 8 12 2 Z M11 11 L11 14 L8 14 L8 16 L11 16 L11 19 L13 19 L13 16 L16 16 L16 14 L13 14 L13 11 Z';

/** Using it again adds to what is still to come. */
export const sapflowing: BuffDef = {
    name: 'Sapflow',
    description: `Restores health over ${SECONDS} s`,
    // The skill has the same name.
    onlyWhereMarked: true,
    icon: ICON,
    theme: SAP_THEME,
    vfx: { mark: 'sprouts' },
    seconds: SECONDS,
};

/** Heals friends at a distance, and always herself. */
export const sapflow = definePlayerSkill({
    name: 'Sapflow',
    description: ({ healing, now }) =>
        `Restore ${percent(healing * now)} of maximum health to yourself and to allies where you aim, and another ${percent(healing * (1 - now))} over ${SECONDS} s. Using it again adds to that.\nCosts ${COST} [[Tree Sap]].`,
    icon: ICON,
    ...forBriar('support'),
    vfx: { cast: 'throw', pose: 'castOnSelf', flight: 'orb', explosion: 'bloom' },

    windup: 0.14,
    recovery: 0.28,
    cooldown: 1,
    moveFactor: CAST_PACE,
    area: { range: 1, arc: toRadians(60) },
    values: { healing: HEALING, now: 0.3, radius: 3, maxThrow: 12, flight: 0.3 },
    outlivesUser: true,
    ...costsSap(COST, { hue: -6, light: 0.03 }),
    // Once she is hurt enough that none of it is wasted, and has the sap for it.
    shines: (self) => self.stacksOf('sap') >= COST && self.healthLeft <= 1 - HEALING,
    async execute(ctx) {
        const { healing, now, radius, maxThrow, flight } = ctx.values;
        const { user } = ctx;
        const spot = limitThrow(ctx, maxThrow);
        await ctx.telegraph(spot, radius, flight, { from: { ...user.position } });
        ctx.show(spot, radius);
        const others = ctx.friends(spot, radius).filter(({ id }) => id !== user.id);
        const self = ctx.friends(user.position, 0).filter(({ id }) => id === user.id);
        for (const friend of [...self, ...others]) {
            ctx.show(friend.position, 1.3);
            const amount = healing * ctx.maxHealthOf(friend);
            ctx.heal(friend, amount * now);
            ctx.give(friend, 'sapflowing', { healing: amount * (1 - now) });
        }
    },
});
