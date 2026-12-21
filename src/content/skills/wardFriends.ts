import type { BuffDef } from '../../sim/api.ts';
import { toRadians, defineMonsterSkill } from '../defineSkill.ts';

const theme = { hot: 0xfff4d0, main: 0xffc83a, deep: 0x7a5008 };

export const warded: BuffDef = {
    name: 'Warded',
    icon: 'M12 2 L20.5 5 L20.5 11 C20.5 16.5 17 19.8 12 22.5 C7 19.8 3.5 16.5 3.5 11 L3.5 5 Z M12 5 L17.6 7 L17.6 11 C17.6 15 15.3 17.4 12 19.3 C8.7 17.4 6.4 15 6.4 11 L6.4 7 Z M12 8.5 L14.8 9.5 L14.8 11.5 C14.8 13.5 13.6 14.8 12 15.8 C10.4 14.8 9.2 13.5 9.2 11.5 L9.2 9.5 Z',
    description: 'Takes less damage while its leader is close and alive.',
    theme,
    vfx: { mark: 'bubble' },
    // A little longer than it takes to be given again.
    seconds: 0.8,
    damageTaken: 0.5,
};

/** Keeps the pack covered, but not itself. */
export const wardFriends = defineMonsterSkill({
    theme,
    vfx: {},

    windup: 0,
    recovery: 0,
    moveFactor: 1,
    area: { range: 7, arc: toRadians(360) },
    hitsAllAround: true,
    execute(ctx) {
        const { id, position } = ctx.user;
        for (const friend of ctx.friends(position, 7))
            if (friend.id !== id) ctx.give(friend, 'warded');
    },
});
