import { toRadians, defineBasicAttack } from '../defineSkill.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';

/** Up on its hind legs for a blink, and down with its teeth. */
export const bite = defineBasicAttack({
    theme: BLOOM_THEME,
    vfx: { cast: 'claw', pose: 'rear' },

    windup: 0.15,
    recovery: 1.15,
    // It stays at the heels of whoever walks on.
    moveFactor: 0.5,
    area: { range: 1.4, arc: toRadians(70) },
    aims: 'strike',
    values: { damage: 6 },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage);
    },
});
