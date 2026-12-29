import { defineWeaponSkill } from '../defineWeaponSkill.ts';
import { forBriar } from '../forestLook.ts';

/** How far out each wave of roots gets, as a share of the whole. */
const WAVES = [0.4, 0.7, 1];
/** Between two of them, in seconds. */
const GAP = 0.13;
/** How wide the dent is where the blow meets the ground, in metres. */
const DENT = 1.3;

/** A blow with whatever is in her hands that wakes the whole forest: thorny roots, wave after wave, that hold whoever they hit. Hooves tear them loose. */
export const naturalNuisance = defineWeaponSkill('naturalNuisance', 'spear', {
    name: 'Natural Nuisance',
    description: ({ roots, bleed, radius }) =>
        `Roots burst out of the ground up to ${radius} m from where it lands. Enemies hit take ${roots} damage, lose another ${bleed} health to [[Bleeding]], and are left Immobilized.`,
    icon:
        'M11 23 C11 17 7 16 6 11 C5.4 8 6.5 5 9 2 C8.6 6 9 8.6 11 11 C12 7 14 5 18 4 C15 7 14 10 14.6 13 C16 11 18.4 10 21.5 10.4 C17.6 12 15.6 15 15 23 Z ' +
        'M3 13 L6.4 13.8 L6.9 15.2 Z M20 16 L16.4 17.2 L16.2 18.8 Z M2.5 20 L10 20.6 L10 22.6 L2.5 22 Z',
    ...forBriar('offense', { hue: 10, light: -0.06 }),
    vfx: { variants: { roots: { explosion: 'roots' }, lands: { explosion: 'slam' } } },

    scales: { damage: 'attack', roots: 'attack' },
    adds: { roots: { thorns: 2 }, bleed: { attack: 3.5 }, radius: { spell: 0.0125 } },
    pace: { windup: 0.3, recovery: 0.4 },
    combo: 'heavy',
    cooldown: 20,
    values: { damage: 1.5, roots: 4.5, bleed: 0, radius: 5.5 },
    // The roots go on without her.
    outlivesUser: true,
    async onLand(ctx, at, isSlam) {
        const { roots, bleed, radius } = ctx.values;
        if (!isSlam) ctx.show(at, DENT, { variant: 'lands' });
        /** Nobody is hit by a second wave, wherever the first one left them. */
        const met = new Set<number>();
        for (const [index, share] of WAVES.entries()) {
            if (index > 0) await ctx.wait(GAP);
            const reach = radius * share;
            ctx.show(at, reach, { variant: 'roots' });
            for (const target of ctx.opponents(at, reach, {
                hits: { by: 'body', damage: roots },
            })) {
                if (met.has(target.id)) continue;
                met.add(target.id);
                void ctx.damage(target, roots, { direct: true }).then(({ landed }) => {
                    if (!landed) return;
                    ctx.give(target, 'immobilized');
                    ctx.give(target, 'wounded', { harm: bleed });
                });
            }
        }
    },
});
