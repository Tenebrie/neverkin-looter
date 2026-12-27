import type { Vec2 } from '../../sim/api.ts';
import { definePlayerSkill, toRadians, CAST_PACE } from '../defineSkill.ts';
import { SILK_THEME } from '../ribbons.ts';
import {
    describeTip,
    isAtTip,
    LASH_ICON,
    LASH_RANGE,
    THIRD_ADDS,
    THIRD_DAMAGE,
} from '../ribbonTip.ts';

/** One, two… */
export const ribbonLash = definePlayerSkill({
    name: 'Ribbon Lash',
    description: ({ damage, tip, third }) =>
        `Lash out with a ribbon for ${damage} damage, or ${describeTip(damage, tip)} with its tip.\nEvery third lash is wider, deals ${third} and ties ribbons to the two who are furthest away, or both to the only one.`,
    icon: LASH_ICON,
    theme: SILK_THEME,
    vfx: {
        cast: 'lash',
        isCloth: true,
        castFollows: true,
        pose: { melee: 'slash', ranged: 'quickShot', otherwise: 'lash' },
        explosion: 'snip',
    },
    category: 'basic',

    scales: { damage: 'attack', third: 'attack' },
    adds: { damage: { spell: 0.15 }, third: THIRD_ADDS },
    windup: 0.3,
    recovery: 0.32,
    moveFactor: CAST_PACE,
    area: { range: LASH_RANGE, arc: toRadians(30) },
    values: { damage: 0.6, tip: 2, third: THIRD_DAMAGE },
    followUp: { skill: 'thirdBeat', buff: 'beat', stacks: 2 },
    changeSelf: (self) => self.give('beat'),
    execute(ctx) {
        const { damage, tip } = ctx.values;
        const { position } = ctx.user;
        const damageAt = (at: Readonly<Vec2>) => damage * (isAtTip(position, at) ? tip : 1);
        for (const target of ctx.targets({ by: 'body', damage: damageAt })) {
            void ctx.damage(target, damageAt(target.position));
            if (isAtTip(position, target.position)) ctx.show(target.position, 0.7);
        }
    },
});
