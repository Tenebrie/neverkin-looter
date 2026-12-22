import { toRadians, defineMonsterSkill } from '../defineSkill.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';

/** Up on its hind legs first, for long enough to step away, and then down with its teeth. */
export const bite = defineMonsterSkill({
    theme: BLOOM_THEME,
    vfx: { windup: 'area', cast: 'claw', pose: 'rear' },

    windup: 0.7,
    recovery: 0.6,
    moveFactor: 0,
    area: { range: 1.4, arc: toRadians(70) },
    values: { damage: 7 },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage);
    },
});
