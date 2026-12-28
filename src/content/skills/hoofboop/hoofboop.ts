import { definePlayerSkill, toRadians } from '../../defineSkill.ts';
import { toVector } from '../../direction.ts';
import { findBoxed } from '../../hooves.ts';
import { forBriar } from '../../forestLook.ts';

/** Just one, right on the nose. */
export const hoofboop = definePlayerSkill({
    name: 'Hoofboop',
    description: ({ damage }) =>
        `Rear up and boop the closest enemy on the nose, just once, for ${damage} damage. They are Stunned.`,
    // A cloven hoof from the front, and what it does to a nose.
    icon:
        'M8.6 9 Q4.6 13 5 18.4 Q5.6 22 8.8 22 Q11.2 21.8 11.2 19.4 L11.2 11.6 Q10.6 9.4 8.6 9 Z ' +
        'M15.4 9 Q19.4 13 19 18.4 Q18.4 22 15.2 22 Q12.8 21.8 12.8 19.4 L12.8 11.6 Q13.4 9.4 15.4 9 Z ' +
        'M11.2 1 L12.8 1 L12.8 6.4 L11.2 6.4 Z M3.8 3.6 L5 2.6 L8.4 6.4 L7.2 7.4 Z M20.2 3.6 L19 2.6 L15.6 6.4 L16.8 7.4 Z',
    ...forBriar('utility', { hue: 26, light: 0.02 }),
    vfx: { cast: 'custom', strike: { material: 'hoof' }, pose: 'boop' },

    scales: { damage: 'attack' },
    windup: 0.38,
    recovery: 0.32,
    cooldown: 7,
    moveFactor: 0.4,
    area: { range: 3.2, arc: toRadians(80) },
    values: { damage: 2.85, push: 0.4, seconds: 0.1 },
    async execute(ctx) {
        const { damage, push, seconds } = ctx.values;
        const target = findBoxed(ctx, damage);
        if (!target) return;
        const { landed } = await ctx.damage(target, damage);
        if (!landed) return;
        ctx.push(target, toVector(ctx.user.facing, push), seconds);
        ctx.give(target, 'stunned');
    },
});
