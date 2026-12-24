import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { gainSap, LEAF_THEME } from '../treeSap.ts';

/** Up on her hind legs, boxing one enemy with her front hooves. Best with spears stuck in them. */
export const hoofboop = definePlayerSkill({
    name: 'Hoofboop',
    description: ({ damage, deeper, sap, tapped }) =>
        `Boop one enemy with a hoof for ${damage} damage, and get ${sap} sap.\nEach spear they are Impaled by is driven deeper, for another ${deeper} damage and ${tapped} more sap.`,
    // A cloven hoof from the front, and what it does to a nose.
    icon:
        'M8.6 9 Q4.6 13 5 18.4 Q5.6 22 8.8 22 Q11.2 21.8 11.2 19.4 L11.2 11.6 Q10.6 9.4 8.6 9 Z ' +
        'M15.4 9 Q19.4 13 19 18.4 Q18.4 22 15.2 22 Q12.8 21.8 12.8 19.4 L12.8 11.6 Q13.4 9.4 15.4 9 Z ' +
        'M11.2 1 L12.8 1 L12.8 6.4 L11.2 6.4 Z M3.8 3.6 L5 2.6 L8.4 6.4 L7.2 7.4 Z M20.2 3.6 L19 2.6 L15.6 6.4 L16.8 7.4 Z',
    theme: LEAF_THEME,
    vfx: { cast: 'boop', pose: 'boop' },

    scales: { damage: 'attack', deeper: 'attack' },
    adds: { damage: { spell: 0.4 }, sap: { spell: 0.02 } },
    windup: 0.17,
    recovery: 0.21,
    moveFactor: 0.65,
    area: { range: 3.2, arc: toRadians(80) },
    values: { damage: 1.15, deeper: 0.3, sap: 1, tapped: 1, push: 0.15, seconds: 0.06 },
    async execute(ctx) {
        const { damage, deeper, sap, tapped, push, seconds } = ctx.values;
        const { user } = ctx;
        const distanceTo = ({ position }: { position: { x: number; y: number } }) =>
            Math.hypot(position.x - user.position.x, position.y - user.position.y);
        const [target] = ctx
            .targets({ by: 'projectile', damage, pierces: false })
            .toSorted((a, b) => distanceTo(a) - distanceTo(b));
        if (!target) return;
        const spears = target.buffs.impaled?.stacks ?? 0;
        const { landed } = await ctx.damage(target, damage + deeper * spears);
        if (landed) ctx.push(target, toVector(user.facing, push), seconds, { interrupts: false });
        gainSap(ctx, sap + tapped * spears, [landed]);
    },
});
