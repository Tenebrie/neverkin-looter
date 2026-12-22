import { toRadians, defineMonsterSkill } from '../defineSkill.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';

/** A quick bite from a rat that came with a dozen others. Each one hardly hurts. */
export const nip = defineMonsterSkill({
    theme: BLOOM_THEME,
    vfx: { cast: 'claw', pose: 'rear' },

    windup: 0.4,
    recovery: 0.5,
    moveFactor: 0,
    area: { range: 1.2, arc: toRadians(60) },
    values: { damage: 3 },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage);
    },
});
