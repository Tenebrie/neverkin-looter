import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { gainSap } from '../treeSap.ts';
import { findBoxed } from '../hooves.ts';
import { forBriar } from '../forestLook.ts';

/** Between two hits, in seconds. */
const BEAT = 0.12;

/** Up on her hind legs, with both front hooves going like on a punching bag, for as long as it is held. */
export const hoofboxing = definePlayerSkill({
    name: 'Hoofboxing',
    description: ({ damage, deeper, sap, tapped }) =>
        `Hold to box the closest enemy with both front hooves. Each of many hits deals ${damage} damage and gives ${sap} sap.\nEach spear they are Impaled by is driven deeper, for another ${deeper} damage and ${tapped} more sap a hit.`,
    // A hoof, and what is left to see of the others.
    icon:
        'M14.4 7 Q19.6 8.4 21.4 13 Q22 16.6 18.8 17.4 Q16.4 17.6 15.4 15.4 L12.6 9.2 Q12.6 7.2 14.4 7 Z ' +
        'M12 14 L14 17.6 Q12.4 19.4 10 18.8 L8 15 Q9.4 13 12 14 Z ' +
        'M1.5 5 L10 6.2 L10 7.4 L1.5 6.6 Z M3.5 9.4 L9.6 10 L9.6 11.2 L3.5 11 Z M1 13.6 L6.4 13.8 L6.4 15 L1 15.2 Z M3 18 L7 17.4 L7.4 18.6 L3 19.6 Z',
    ...forBriar('basic', { hue: -14, light: 0.03 }),
    vfx: { trail: 'boxing', beat: BEAT, strike: { material: 'hoof' }, pose: 'hoofDrum' },

    scales: { damage: 'attack', deeper: 'attack' },
    adds: { damage: { spell: 0.03 }, sap: { spell: 0.002 } },
    windup: 0.22,
    // The shortest she can box.
    recovery: 0.36,
    moveFactor: 0.25,
    area: { range: 3.2, arc: toRadians(80) },
    values: { damage: 0.11, deeper: 0.02, sap: 1.2, tapped: 0.2 },
    channel: { every: 1, pay: () => true },
    async execute(ctx) {
        const { damage, deeper, sap, tapped } = ctx.values;
        do {
            const target = findBoxed(ctx, damage);
            if (target) {
                const spears = target.buffs.impaled?.stacks ?? 0;
                void ctx
                    .damage(target, damage + deeper * spears)
                    .then(({ landed }) => gainSap(ctx, sap + tapped * spears, [landed]));
            }
            await ctx.waitForNextAttack(BEAT);
        } while (ctx.isInUse());
    },
});
