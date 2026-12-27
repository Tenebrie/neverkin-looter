import type { Vec2 } from '../../sim/api.ts';
import { definePlayerSkill, toRadians, CAST_PACE } from '../defineSkill.ts';
import { isTied, SILK_THEME } from '../ribbons.ts';
import {
    describeTip,
    isAtTip,
    LASH_ICON,
    LASH_RANGE,
    THIRD_ADDS,
    THIRD_DAMAGE,
} from '../ribbonTip.ts';

/** …and three. */
export const thirdBeat = definePlayerSkill({
    name: 'Third Beat',
    description: ({ damage, tip }) =>
        `Lash out wide for ${damage} damage, or ${describeTip(damage, tip)} with the tip, and tie ribbons to the two who are furthest away, or both to the only one`,
    icon: LASH_ICON,
    theme: SILK_THEME,
    vfx: {
        cast: 'wideLash',
        isCloth: true,
        castFollows: true,
        pose: { melee: 'whirl', ranged: 'wideShot', otherwise: 'wideLash' },
        explosion: 'snip',
    },

    scales: { damage: 'attack' },
    adds: { damage: THIRD_ADDS },
    windup: 0.36,
    recovery: 0.6,
    moveFactor: CAST_PACE,
    area: { range: LASH_RANGE + 0.4, arc: toRadians(110) },
    values: { damage: THIRD_DAMAGE, tip: 2 },
    changeSelf: (self) => self.take('beat'),
    async execute(ctx) {
        const { damage, tip } = ctx.values;
        const { position } = ctx.user;
        const damageAt = (at: Readonly<Vec2>) => damage * (isAtTip(position, at) ? tip : 1);
        const hits = await Promise.all(
            ctx.targets({ by: 'body', damage: damageAt }).map(async (target) => {
                if (isAtTip(position, target.position)) ctx.show(target.position, 0.7);
                const { landed } = await ctx.damage(target, damageAt(target.position));
                const { x, y } = target.position;
                const distance = Math.hypot(x - position.x, y - position.y);
                return landed && target.health > 0 ? [{ target, distance }] : [];
            }),
        );
        // Rather someone new than another one on the same.
        const rank = ({
            target,
            distance,
        }: {
            target: (typeof hits)[0][0]['target'];
            distance: number;
        }) => distance - (isTied(ctx, target) ? 100 : 0);
        const [furthest, next = furthest] = hits.flat().sort((a, b) => rank(b) - rank(a));
        for (const one of [furthest, next]) if (one) ctx.tie('held', ctx.user, one.target);
    },
});
