import { definePlayerSkill, toRadians, CAST_PACE } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { ROSE_THEME } from '../ribbons.ts';

/** A needle through two enemies. The best friends of anyone who hits hard. */
export const stitch = definePlayerSkill({
    name: 'Stitch',
    description: ({ damage }) =>
        `Throw a threaded needle for ${damage} damage. The first enemy it hits and the next one behind or beside it are Stitched together.\nA lone enemy is tied to you. If it misses, the ribbon stays on the ground.`,
    icon: 'M22.5 1.5 L10 16.5 L7.5 14 Z M6.8 14.8 L9.2 17.2 L6 18.5 C3 19.5 3 22 6.5 21 C10 20 13 19 15 21 C17 23 20 22.5 22 20 C20.5 24 15.5 24.5 13.5 22.5 C12 21 9.5 22 7 22.8 C1.5 24.5 -0.5 18 5.5 16.8 Z',
    theme: ROSE_THEME,
    vfx: { isCloth: true, cast: 'needle', pose: 'stitch', explosion: 'snip' },
    category: 'utility',
    isUnfinished: true,

    scales: { damage: 'attack' },
    adds: { damage: { spell: 0.1 } },
    windup: 0.1,
    recovery: 0.24,
    cooldown: { seconds: 4, charges: 3 },
    moveFactor: CAST_PACE,
    area: { range: 10, arc: toRadians(16) },
    values: { damage: 0.5, reach: 6 },
    execute(ctx) {
        const { damage, reach } = ctx.values;
        const { user } = ctx;
        const { x, y } = user.position;
        const [first] = ctx
            .targets({ by: 'projectile', damage, pierces: false })
            .map((target) => ({
                target,
                distance: Math.hypot(target.position.x - x, target.position.y - y),
            }))
            .sort((a, b) => a.distance - b.distance);
        if (!first) {
            const out = toVector(user.facing, 8);
            ctx.tie('laid', user, { x: x + out.x, y: y + out.y });
            return;
        }
        const { target } = first;
        // Those already stitched to it come last, so that a second needle finds a third enemy.
        const known = new Set(
            ctx
                .ties()
                .filter(({ ends }) => ends.some(({ actor }) => actor?.id === target.id))
                .flatMap(({ ends }) => ends.map(({ actor }) => actor?.id)),
        );
        const others = ctx.opponents(target.position, reach).filter(({ id }) => id !== target.id);
        const second = others.find(({ id }) => !known.has(id)) ?? others[0];
        ctx.show(target.position, 0.9);
        if (!second) {
            ctx.tie('held', user, target);
            void ctx.damage(target, damage);
            return;
        }
        // Which one it is depends on her other ribbons.
        ctx.show(second.position, 0.9, { unforeseen: true });
        // Tied first, so that both already feel each other's.
        ctx.tie('seam', target, second);
        void ctx.damage(target, damage, { direct: true });
        void ctx.damage(second, damage, { direct: true, unforeseen: true });
    },
});
