import { toRadians, defineWarnedAttack } from '../defineSkill.ts';
import { getWarnedDamage } from '../warnedAttacks.ts';

/** Both fists on the ground in front of it. It hurts, but everyone sees it coming. */
export const smash = defineWarnedAttack({
    theme: { hot: 0xffe0b8, main: 0xff6a28, deep: 0x7a2408 },
    vfx: { windup: 'area', cast: 'slam', pose: 'smash' },

    windup: 1,
    recovery: 0.9,
    moveFactor: 0,
    area: { range: 4.4, arc: toRadians(85) },
    aims: 'heavyStrike',
    values: { damage: getWarnedDamage(1) },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage);
    },
});
