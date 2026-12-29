import { shadeTheme } from '../../shadeTheme.ts';
import { CAST_PACE, definePlayerSkill, toRadians } from '../../defineSkill.ts';
import { costsRibbon, listSpendable, RIBBONS, ROSE_THEME } from '../../ribbons.ts';

/** For those who would rather keep their dress on. */
export const fanDance = definePlayerSkill({
    name: 'Fan Dance',
    description: ({ damage, more }) =>
        `Throw your skirt open for ${damage} damage to everyone in front of you, and another ${more} for each ribbon you wear.\nCosts a ribbon, and calls it home first.`,
    // A fan, with the ribs between its folds left out.
    icon: 'M12 22.5 L1 10.5 C2 8.6 3.2 7.2 4.8 6 L11 19 Z M11.8 18.4 L6.2 5 C7.8 4.1 9.6 3.6 11.3 3.5 Z M12.4 18.4 L12.7 3.5 C14.4 3.6 16.2 4.1 17.8 5 Z M13 19 L19.2 6 C20.8 7.2 22 8.6 23 10.5 Z',
    theme: shadeTheme(ROSE_THEME, { hue: 18, light: -0.03 }),
    vfx: {
        isCloth: true,
        cast: 'custom',
        castFollows: true,
        pose: { melee: 'whirl', otherwise: 'wideLash' },
        explosion: 'snip',
    },
    category: 'secondary',
    isUnfinished: true,

    scales: { damage: 'spell', more: 'spell' },
    adds: { damage: { attack: 0.3 } },
    windup: 0.18,
    recovery: 0.34,
    moveFactor: CAST_PACE,
    area: { range: 4.6, arc: toRadians(120) },
    values: { damage: 0.4, more: 0.06 },
    ...costsRibbon,
    execute(ctx) {
        const { damage, more } = ctx.values;
        // Also the one that comes home for it.
        const worn = Math.min(RIBBONS, (ctx.stacks['dressed'] ?? 0) + 1);
        const amount = damage + more * worn;
        for (const target of ctx.targets({ by: 'body', damage: amount }))
            void ctx.damage(target, amount);
        const [tie] = listSpendable(ctx);
        if (tie) ctx.untie(tie);
    },
});
