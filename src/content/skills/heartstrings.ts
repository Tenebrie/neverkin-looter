import { shadeTheme } from '../shadeTheme.ts';
import type { TieInUse } from '../../sim/api.ts';
import { CAST_PACE, definePlayerSkill, toRadians } from '../defineSkill.ts';
import { costsRibbon, findAlong, getFarEnds, listSpendable, SILK_THEME } from '../ribbons.ts';

/** One ribbon after another, each straight through whoever stands in its way. */
export const heartstrings = definePlayerSkill({
    name: 'Heartstrings',
    description: ({ damage, torn }) =>
        `Hold to pull your ribbons home one by one, the closest to where you aim first. Each cuts everyone on its way for ${damage} damage, and whoever it was tied to for another ${torn}.\nCosts a ribbon that is out.`,
    // A heart, and the thread that comes out of it.
    icon: 'M9 5.2 C10.4 1.6 16.6 2 16.6 7 C16.6 11 12.4 14 9 17 C5.6 14 1.4 11 1.4 7 C1.4 2 7.6 1.6 9 5.2 Z M10.6 17 L12 15.6 C14.6 18.4 17 14.6 19 16.4 C21 18.2 19.4 20.6 22.6 21.4 L22.2 23.2 C17.4 22.4 19 19 17.8 18 C16.4 17 14 21 10.6 17 Z',
    theme: shadeTheme(SILK_THEME, { hue: 10, light: 0.02 }),
    vfx: { isCloth: true, pose: 'pull', explosion: 'snip' },
    category: 'secondary',

    scales: { damage: 'attack', torn: 'attack' },
    adds: { damage: { spell: 0.3 } },
    windup: 0.12,
    recovery: 0.28,
    moveFactor: CAST_PACE,
    area: { range: 1, arc: toRadians(60) },
    values: { damage: 0.65, torn: 0.3 },
    ...costsRibbon,
    execute(ctx) {
        const { damage, torn } = ctx.values;
        const { user, aim } = ctx;
        const measure = (tie: TieInUse) =>
            // A partner is let go of last, wherever they are.
            (tie.kind === 'waltz' ? 1000 : 0) +
            Math.min(
                ...getFarEnds(tie, user).map(({ position }) =>
                    Math.hypot(position.x - aim.x, position.y - aim.y),
                ),
            );
        const [tie] = listSpendable(ctx).sort((a, b) => measure(a) - measure(b));
        if (!tie) return;
        const far = getFarEnds(tie, user);
        const met = new Set<number>();
        const hits = { by: 'body', damage, met, unforeseen: true } as const;
        const cut = new Set(
            far.flatMap(({ position }) => findAlong(ctx, position, user.position, hits)),
        );
        for (const target of cut) {
            const isHeld = far.some(({ actor }) => actor?.id === target.id);
            ctx.show(target.position, 0.9, { unforeseen: true });
            void ctx.damage(target, damage + (isHeld ? torn : 0), {
                direct: true,
                unforeseen: true,
            });
        }
        ctx.untie(tie, { snaps: true });
    },
});
