import { toRadians, defineBasicAttack } from '../defineSkill.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';

/** A quick bite from a rat that came with a dozen others. Each one hardly hurts. */
export const nip = defineBasicAttack({
    theme: BLOOM_THEME,
    vfx: { cast: 'claw', pose: 'rear' },

    windup: 0.1,
    recovery: 0.8,
    // It stays at the heels of whoever walks on.
    moveFactor: 0.5,
    area: { range: 1.2, arc: toRadians(60) },
    aims: 'strike',
    values: { damage: 2 },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage);
    },
});
