import { defineActor } from '../defineActor.ts';

/** It stops losing health here, so that there is always something to heal and never a reason to hurry. */
const LEAST_HEALTH = 0.25;

/**
 * A patient ally for trying out what heals. It slowly loses health and never dies, whoever hits it. The
 * terminal's `friend` brings it. Being with it counts as being in a group, so that one can also try alone
 * what asks for that.
 */
export const practiceFriend = defineActor({
    name: 'Practice Friend',
    model: { name: 'dummy', color: 0x9fd8b8, height: 2.3 },
    team: 'players',
    unplayed: true,
    neverDies: true,
    radius: 0.5,
    fixed: true,
    moveSpeed: 0,
    acceleration: 0,
    maxHealth: 100,
    skills: [],

    react: {
        update(ctx) {
            if (ctx.self.health > practiceFriend.maxHealth * LEAST_HEALTH)
                ctx.give(ctx.self, 'ailing');
        },
    },
});

export const practiceFriendBuffs = {
    /** Given again and again while there is health left to lose. */
    ailing: { seconds: 0.5, wear: 1 },
};
