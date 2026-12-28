import { toRadians, defineBasicAttack } from '../defineSkill.ts';

export const claw = defineBasicAttack({
    theme: { hot: 0xffd8b8, main: 0xff3418, deep: 0x780a04 },
    vfx: { pose: 'swipe', cast: 'claw' },

    windup: 0.15,
    recovery: 1.05,
    // It stays at the heels of whoever walks on.
    moveFactor: 0.5,
    area: { range: 1.7, arc: toRadians(70) },
    aims: 'strike',
    values: { damage: 6 },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage);
    },
});
