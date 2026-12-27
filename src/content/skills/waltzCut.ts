import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { findAlong, ROSE_THEME } from '../ribbons.ts';
import { pasDeDeux, WALTZ_CUT } from './pasDeDeux.ts';

/** How close partners have to stay. */
const IN_STEP_WITHIN = 7;

/** What the ribbon between two partners does, again and again. Nobody uses it themselves. */
export const waltzCut = definePlayerSkill({
    name: 'Waltz',
    description: () => 'Cuts whoever comes between two partners',
    icon: pasDeDeux.icon,
    theme: ROSE_THEME,
    vfx: { isCloth: true, explosion: 'snip' },

    scales: { damage: 'attack' },
    windup: 0,
    recovery: 0,
    moveFactor: 1,
    outlivesUser: true,
    area: { range: 1, arc: toRadians(360) },
    values: WALTZ_CUT,
    execute(ctx) {
        const { values } = ctx;
        for (const { kind, ends } of ctx.ties()) {
            const [from, to] = ends;
            if (kind !== 'waltz' || !from || !to) continue;
            const hits = { by: 'body', damage: values.damage } as const;
            const partners = ends.flatMap(({ actor }) => actor ?? []);
            const between = findAlong(ctx, from.position, to.position, hits);
            for (const target of between) {
                ctx.show(target.position, 0.6);
                void ctx.damage(target, values.damage, { direct: true });
            }
            // Once, however many it cut.
            if (between.length > 0)
                for (const one of partners) ctx.heal(one, values.healing * ctx.maxHealthOf(one));
            const [x, y] = [from.position.x - to.position.x, from.position.y - to.position.y];
            if (Math.hypot(x, y) > IN_STEP_WITHIN) continue;
            for (const one of partners) ctx.give(one, 'inStep');
        }
    },
});
