import type { BuffDef } from '../../sim/api.ts';
import { definePlayerSkill, toRadians, CAST_PACE } from '../defineSkill.ts';
import { limitThrow } from '../limitThrow.ts';
import { costsSap, SAP_THEME } from '../treeSap.ts';
import { forBriar } from '../forestLook.ts';

const COST = 25;
/** Between two looks at who is in it. */
const STEP = 0.25;

const ICON =
    'M12 1 L17 7 L14.4 7 L19 13 L13.2 13 L13.2 17 L10.8 17 L10.8 13 L5 13 L9.6 7 L7 7 Z ' +
    'M1.5 16 L3.7 13.8 L5.9 16 L5.9 23 L1.5 23 Z M18.1 16 L20.3 13.8 L22.5 16 L22.5 23 L18.1 23 Z M6 18.6 L18 18.6 L18 20.6 L6 20.6 Z';

/** On enemies, for as long as they are in one and a moment after. */
export const trespassing: BuffDef = {
    name: 'Trespassing',
    description: 'Takes the thorns of whoever made the Nature Reserve with every hit it lands',
    icon: ICON,
    theme: SAP_THEME,
    seconds: STEP * 2,
};

/** Where nobody lays a hand on an ally unpunished. */
export const natureReserve = definePlayerSkill({
    name: 'Nature Reserve',
    description: ({ radius, seconds, thorns }) =>
        `Fence off a circle of ${radius} m for ${seconds} s. Enemies in it take ${thorns} damage from your [[Thorns]] whenever they hit an ally, from any distance.\nCosts ${COST} [[Tree Sap]].`,
    icon: ICON,
    ...forBriar('support'),
    isUnfinished: true,
    vfx: { pose: 'raise', flight: 'brambles', sound: 'bark' },

    adds: { radius: { spell: 0.015 }, thorns: { thorns: 1 } },
    windup: 0.26,
    recovery: 0.4,
    cooldown: 12,
    moveFactor: CAST_PACE,
    area: { range: 1, arc: toRadians(60) },
    values: { radius: 3.8, seconds: 8, thorns: 0, maxThrow: 9 },
    ...costsSap(COST, { hue: 14, light: -0.05 }),
    outlivesUser: true,
    async execute(ctx) {
        const { radius, seconds, thorns, maxThrow } = ctx.values;
        const spot = limitThrow(ctx, maxThrow);
        // Its fence stands for as long as the warning would.
        void ctx.telegraph(spot, radius, seconds, { from: spot });
        for (let left = seconds; left > 0; left -= STEP) {
            for (const target of ctx.opponents(spot, radius))
                ctx.give(target, 'trespassing', { thorns });
            await ctx.wait(STEP);
        }
    },
});
