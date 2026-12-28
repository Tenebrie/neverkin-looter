import { toRadians, defineMonsterSkill } from '../defineSkill.ts';
import { EARSHOT } from '../actors/fountainDiva/divaStage.ts';

/** The loudspeakers of the diva go with her. Whoever came late for her show is still there. */
export const silence = defineMonsterSkill({
    windup: 0,
    recovery: 0,
    moveFactor: 1,
    area: { range: EARSHOT, arc: toRadians(360) },
    outlivesUser: true,
    execute(ctx) {
        for (const friend of ctx.friends(ctx.user.position, EARSHOT))
            if (friend.kind === 'loudspeaker') ctx.give(friend, 'divaSilenced');
    },
});
