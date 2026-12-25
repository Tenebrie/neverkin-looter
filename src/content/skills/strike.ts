import { toRadians, definePlayerSkill, CAST_PACE } from '../defineSkill.ts';

export const strike = definePlayerSkill({
    name: 'Strike',
    description: ({ damage }) => `Slash everything in front of you for ${damage} damage.`,
    icon: 'M4 20 C9 19 18 13 20 3 C22 12 16 21 4 20 Z M3 14 C7 13 12 9 13 3 C15 9 11 15 3 14 Z',
    theme: { hot: 0xe4fbff, main: 0x2fb4ff, deep: 0x1436b8 },
    vfx: { cast: 'slash' },
    category: 'basic',

    scales: { damage: 'attack' },
    windup: 0.08,
    recovery: 0.24,
    moveFactor: CAST_PACE,
    area: { range: 2.2, arc: toRadians(100) },
    values: { damage: 1.5 },
    execute(ctx) {
        const { damage } = ctx.values;
        for (const target of ctx.targets({ by: 'body', damage })) ctx.damage(target, damage);
    },
});
