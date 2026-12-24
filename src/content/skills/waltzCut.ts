import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { findAlong, ROSE_THEME } from '../ribbons.ts';
import { CUT_DAMAGE, pasDeDeux } from './pasDeDeux.ts';

/** How close partners have to stay. */
const IN_STEP_WITHIN = 7;

/** What the ribbon between two partners does, again and again. Nobody uses it themselves. */
export const waltzCut = definePlayerSkill({
    name: 'Waltz',
    description: () => 'Cuts whoever comes between two partners.',
    icon: pasDeDeux.icon,
    theme: ROSE_THEME,
    vfx: { explosion: 'snip' },

    scales: { damage: 'attack' },
    windup: 0,
    recovery: 0,
    moveFactor: 1,
    outlivesUser: true,
    area: { range: 1, arc: toRadians(360) },
    values: { damage: CUT_DAMAGE },
    execute(ctx) {
        const { user, values } = ctx;
        for (const { kind, ends } of ctx.ties()) {
            const [from, to] = ends;
            if (kind !== 'waltz' || !from || !to) continue;
            const hits = { by: 'body', damage: values.damage } as const;
            for (const target of findAlong(ctx, from.position, to.position, hits)) {
                ctx.show(target.position, 0.6);
                void ctx.damage(target, values.damage, { direct: true });
            }
            const [x, y] = [from.position.x - to.position.x, from.position.y - to.position.y];
            if (Math.hypot(x, y) > IN_STEP_WITHIN) continue;
            ctx.give(user, 'inStep');
            for (const { actor } of ends)
                if (actor && actor.id !== user.id) ctx.give(actor, 'inStep');
        }
    },
});
