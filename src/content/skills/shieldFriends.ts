import type { BuffDef } from '../../sim/api.ts';
import { toRadians, defineMonsterSkill } from '../defineSkill.ts';

const theme = { hot: 0xe4fff8, main: 0x3fe0c0, deep: 0x0a5a50 };

export const shielded: BuffDef = {
    name: 'Shielded',
    icon: 'M12 2 A10 10 0 1 1 11.99 2 Z M12 4.3 A7.7 7.7 0 1 0 12.01 4.3 Z M7 11 C7 8.2 8.8 6.6 11.2 6.3 L11 7.9 C9.6 8.2 8.6 9.3 8.6 11 Z',
    description: 'Takes less damage.',
    theme,
    vfx: { mark: 'bubble' },
    seconds: 3.5,
    damageTaken: 0.4,
};

/** Covers a few friends for a while, and leaves gaps in between to strike in. */
export const shieldFriends = defineMonsterSkill({
    theme,
    vfx: { explosion: 'bloom', pose: 'spit' },

    windup: 0.6,
    recovery: 0.4,
    cooldown: 5.5,
    moveFactor: 0.4,
    area: { range: 9, arc: toRadians(360) },
    hitsAllAround: true,
    values: { friends: 4 },
    execute(ctx) {
        const { user, values } = ctx;
        const others = ctx.friends(user.position, 9).filter(({ kind }) => kind !== user.kind);
        for (const friend of others.slice(0, values.friends)) ctx.give(friend, 'shielded');
        if (others.length > 0) ctx.show(user.position, 1);
    },
});
