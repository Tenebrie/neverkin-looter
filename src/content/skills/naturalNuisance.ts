import { CAST_PACE, definePlayerSkill, toRadians } from '../defineSkill.ts';
import { forBriar } from '../forestLook.ts';
import { limitThrow } from '../limitThrow.ts';

/** How far out each wave of roots gets, as a share of the whole. */
const WAVES = [0.4, 0.7, 1];
/** Between two of them, in seconds. */
const GAP = 0.13;

/** The whole forest at once: thorny roots, wave after wave, that hold whoever they hit. Hooves tear them loose. */
export const naturalNuisance = definePlayerSkill({
    name: 'Natural Nuisance',
    description: ({ damage, bleed, radius }) =>
        `Thorny roots burst out of the ground in waves, up to ${radius} m from where you aim. Enemies hit take ${damage} damage, are Immobilized, and bleed for ${bleed} more.`,
    icon:
        'M11 23 C11 17 7 16 6 11 C5.4 8 6.5 5 9 2 C8.6 6 9 8.6 11 11 C12 7 14 5 18 4 C15 7 14 10 14.6 13 C16 11 18.4 10 21.5 10.4 C17.6 12 15.6 15 15 23 Z ' +
        'M3 13 L6.4 13.8 L6.9 15.2 Z M20 16 L16.4 17.2 L16.2 18.8 Z M2.5 20 L10 20.6 L10 22.6 L2.5 22 Z',
    ...forBriar('offense', { hue: 10, light: -0.06 }),
    vfx: { pose: 'castOnSelf', explosion: 'roots' },

    scales: { damage: 'attack' },
    adds: { damage: { thorns: 2 }, bleed: { attack: 3.5 }, radius: { spell: 0.0125 } },
    windup: 0.3,
    recovery: 0.4,
    cooldown: 20,
    moveFactor: CAST_PACE,
    area: { range: 1, arc: toRadians(60) },
    values: { damage: 6, bleed: 0, radius: 5.5, maxThrow: 9, warning: 0.3 },
    outlivesUser: true,
    async execute(ctx) {
        const { damage, bleed, radius, maxThrow, warning } = ctx.values;
        const spot = limitThrow(ctx, maxThrow);
        await ctx.telegraph(spot, radius, warning);
        /** Nobody is hit by a second wave, wherever the first one left them. */
        const met = new Set<number>();
        for (const [index, share] of WAVES.entries()) {
            if (index > 0) await ctx.wait(GAP);
            const reach = radius * share;
            ctx.show(spot, reach);
            for (const target of ctx.opponents(spot, reach, { hits: { by: 'body', damage } })) {
                if (met.has(target.id)) continue;
                met.add(target.id);
                void ctx.damage(target, damage, { direct: true }).then(({ landed }) => {
                    if (!landed) return;
                    ctx.give(target, 'immobilized');
                    ctx.give(target, 'wounded', { harm: bleed });
                });
            }
        }
    },
});
