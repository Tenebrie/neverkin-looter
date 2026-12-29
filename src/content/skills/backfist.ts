import { defineWarnedAttack, toRadians } from '../defineSkill.ts';
import { getWarnedDamage } from '../warnedAttacks.ts';

/**
 * For whoever feels safe at its back: it comes round with its whole body and both arms out. That takes them less far than its
 * smash, and it needs a while until it does so again.
 */
export const backfist = defineWarnedAttack({
    theme: { hot: 0xffe0b8, main: 0xff6a28, deep: 0x7a2408 },
    vfx: { windup: 'area', cast: 'slam', pose: 'swingRound', strike: { material: 'blunt' } },

    windup: 1,
    recovery: 1.2,
    cooldown: 6,
    moveFactor: 0,
    area: { range: 2.9, arc: toRadians(360) },
    hitsAllAround: true,
    values: { damage: getWarnedDamage(1) },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage);
    },
});
