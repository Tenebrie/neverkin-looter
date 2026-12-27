import { defineActor } from '../defineActor.ts';

/** One of three that the diva sings through. Its part of the song is gone once it is broken. */
export const loudspeaker = defineActor({
    name: 'Loudspeaker',
    model: { name: 'loudspeaker', color: 0xff5cc0, height: 2.2 },
    team: 'monsters',
    unitSize: 1,
    radius: 0.6,
    moveSpeed: 0,
    acceleration: 0,
    fixed: true,
    maxHealth: 175,
    skills: [],
});
