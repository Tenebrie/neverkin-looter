import type { BuffDef } from '../../sim/api.ts';
import { toRadians, defineMonsterSkill } from '../defineSkill.ts';

const palette = { hot: 0xe4fff8, main: 0x3fe0c0, deep: 0x0a5a50 };

export const shielded: BuffDef = {
    name: 'Shielded',
    description: 'Takes less damage.',
    look: { palette, mark: 'bubble' },
    seconds: 3.5,
    damageTaken: 0.4,
};

/** Covers a few friends for a while, and leaves gaps in between to strike in. */
export const shieldFriends = defineMonsterSkill({
    look: { palette, explosion: 'bloom', pose: 'spit' },

    windup: 0.6,
    recovery: 0.4,
    cooldown: 5.5,
    moveFactor: 0.4,
    area: { range: 9, arc: toRadians(360) },
    values: { friends: 4 },
    execute(ctx) {
        const { user, values } = ctx;
        const others = ctx.friends(user.position, 9).filter(({ kind }) => kind !== user.kind);
        for (const friend of others.slice(0, values.friends)) ctx.give(friend, 'shielded');
        if (others.length > 0) ctx.show(user.position, 1);
    },
});
