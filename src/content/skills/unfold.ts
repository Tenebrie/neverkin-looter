import { defineWarnedAttack, toRadians } from '../defineSkill.ts';
import { IN_THE_WAY_SECONDS } from '../obstacles.ts';
import { getWarnedDamage } from '../warnedAttacks.ts';

/**
 * Rears up and slams down at full length, as a bed. Until it has folded itself up again it can do nothing else, and
 * whatever comes rolling along runs into it.
 */
export const unfold = defineWarnedAttack({
    theme: { hot: 0xffe0b8, main: 0xff6a28, deep: 0x7a2408 },
    vfx: { windup: 'area', cast: 'slam', pose: 'unfold', strike: { material: 'blunt' } },

    windup: 1,
    recovery: IN_THE_WAY_SECONDS,
    moveFactor: 0,
    area: { range: 4.5, arc: toRadians(75) },
    aims: 'heavyStrike',
    values: { damage: getWarnedDamage(1) },
    execute(ctx) {
        ctx.give(ctx.user, 'inTheWay');
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage);
    },
});
