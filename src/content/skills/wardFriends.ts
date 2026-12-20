import type { BuffDef } from '../../sim/api.ts';
import { toRadians, defineMonsterSkill } from '../defineSkill.ts';

const palette = { hot: 0xfff4d0, main: 0xffc83a, deep: 0x7a5008 };

export const warded: BuffDef = {
    name: 'Warded',
    description: 'Takes less damage while its leader is close and alive.',
    look: { palette, mark: 'bubble' },
    // A little longer than it takes to be given again.
    seconds: 0.8,
    damageTaken: 0.5,
};

/** Keeps the pack covered, but not itself. */
export const wardFriends = defineMonsterSkill({
    look: { palette },

    windup: 0,
    recovery: 0,
    moveFactor: 1,
    area: { range: 7, arc: toRadians(360) },
    execute(ctx) {
        const { id, position } = ctx.user;
        for (const friend of ctx.friends(position, 7))
            if (friend.id !== id) ctx.give(friend, 'warded');
    },
});
